// Electron entry: tray, full window, small panel, check-in server.
const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, Tray, Menu, ipcMain, screen } = require('electron');

// Pin userData to the real %APPDATA% path. A sandboxed start can redirect storage.
// DAC_DATA_DIR is only for tests (a separate folder for fake sources).
const DATA_DIR = process.env.DAC_DATA_DIR || path.join(process.env.APPDATA, 'DiscordActivityController');
app.setPath('userData', DATA_DIR);

const { Controller } = require('../core/controller');
const { loadSettings, saveSettings } = require('../core/settings');
const { createCheckinServer } = require('../core/server');
const { createDiscordWatch } = require('./discord-watch');
const { trayIcon } = require('./icons');

const PANEL_MS = 8000;
const RENDERER = path.join(__dirname, '..', 'renderer');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

const argv = process.argv;
const flag = (name) => argv.includes(name);
const flagValue = (name) => (argv.indexOf(name) >= 0 ? argv[argv.indexOf(name) + 1] : null);
const CAPTURE_DIR = flagValue('--capture');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => openFull());
  app.whenReady().then(start);
}

let controller, tray, full, panel, watch;
let quitting = false;
let panelTimer = null;
let discordOpen = false;

function broadcast(snap) {
  for (const w of [full, panel]) if (w && !w.isDestroyed()) w.webContents.send('state', snap);
}

function stateForUi() {
  return { ...controller.snapshot(), discordOpen };
}

function start() {
  app.setAppUserModelId('DiscordActivityController');
  const settings = loadSettings(SETTINGS_FILE);
  controller = new Controller({ settings });

  let saveTimer = null;
  controller.on('settings', () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveSettings(SETTINGS_FILE, controller.settings), 300);
  });
  controller.on('change', () => refresh());
  setInterval(() => controller.tick(), 500);

  createCheckinServer({ controller })
    .start()
    .catch((err) => controller.setServerError(err.code || 'ERROR'));

  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: settings.startAtLogin !== false, args: ['--hidden'] });
  }

  tray = new Tray(trayIcon('grey'));
  tray.on('click', () => openFull());
  refresh();

  watch = createDiscordWatch();
  watch.on('open', () => {
    discordOpen = true;
    refresh();
    showPanel();
  });
  watch.on('close', () => {
    discordOpen = false;
    refresh();
  });
  watch.start();

  if (!flag('--hidden')) openFull();
  if (CAPTURE_DIR) capture();
}

// --- tray -----------------------------------------------------------------

function refresh() {
  const snap = stateForUi();
  broadcast(snap);
  if (!tray) return;
  const showing = snap.rows.find((r) => r.status === 'showing');
  tray.setImage(trayIcon(!discordOpen ? 'grey' : showing ? 'green' : 'white'));
  tray.setToolTip(
    `Activity Controller\n${!discordOpen ? 'Discord is closed' : showing ? `${showing.name} shows` : 'Nothing shows'}`,
  );
  tray.setContextMenu(
    Menu.buildFromTemplate([
      ...snap.rows.map((r) => ({
        label: `${r.rank}  ${r.name}`,
        type: 'checkbox',
        checked: r.enabled,
        click: (item) => controller.setEnabled(r.id, item.checked),
      })),
      ...(snap.rows.length ? [{ type: 'separator' }] : []),
      { label: 'Open', click: () => openFull() },
      { label: 'Quit', click: () => quit() },
    ]),
  );
}

function quit() {
  quitting = true;
  app.quit();
}

// --- windows --------------------------------------------------------------

const webPreferences = {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
};

function openFull() {
  if (full && !full.isDestroyed()) {
    full.show();
    full.focus();
    return;
  }
  full = new BrowserWindow({
    width: 440,
    height: 560,
    minWidth: 360,
    minHeight: 360,
    title: 'Activity Controller',
    backgroundColor: '#313338',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1e1f22', symbolColor: '#dbdee1', height: 36 },
    show: false,
    webPreferences,
  });
  full.loadFile(path.join(RENDERER, 'index.html'));
  full.once('ready-to-show', () => full.show());
  full.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      full.hide();
    }
  });
}

function showPanel() {
  if (!panel || panel.isDestroyed()) {
    panel = new BrowserWindow({
      width: 320,
      height: 116,
      frame: false,
      resizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: '#2b2d31',
      webPreferences,
    });
    panel.loadFile(path.join(RENDERER, 'panel.html'));
    panel.once('ready-to-show', () => placeAndShowPanel());
  } else {
    placeAndShowPanel();
  }
}

function placeAndShowPanel() {
  const area = screen.getPrimaryDisplay().workArea;
  const [w, h] = panel.getSize();
  panel.setPosition(area.x + area.width - w - 12, area.y + area.height - h - 12);
  panel.showInactive();
  startPanelTimer();
}

function startPanelTimer() {
  clearTimeout(panelTimer);
  panelTimer = setTimeout(() => panel && !panel.isDestroyed() && panel.hide(), PANEL_MS);
}

// --- IPC ------------------------------------------------------------------

ipcMain.handle('state:get', () => stateForUi());
ipcMain.on('source:enable', (_e, id, on) => controller.setEnabled(String(id), !!on));
ipcMain.on('source:order', (_e, ids) => Array.isArray(ids) && controller.setOrder(ids.map(String)));
ipcMain.on('window:openFull', () => {
  if (panel && !panel.isDestroyed()) panel.hide();
  openFull();
});
ipcMain.on('panel:hover', (_e, inside) => {
  if (inside) clearTimeout(panelTimer);
  else startPanelTimer();
});

app.on('window-all-closed', () => {}); // stay in the tray
app.on('before-quit', () => (quitting = true));

// --- dev: screenshots -----------------------------------------------------

function capture() {
  const wait = Number(flagValue('--capture-wait') || 5000);
  setTimeout(async () => {
    fs.mkdirSync(CAPTURE_DIR, { recursive: true });
    if (!panel) showPanel();
    await new Promise((r) => setTimeout(r, 800));
    for (const [name, w] of [['full', full], ['panel', panel]]) {
      if (!w || w.isDestroyed()) continue;
      const img = await w.webContents.capturePage();
      fs.writeFileSync(path.join(CAPTURE_DIR, `${name}.png`), img.toPNG());
    }
    fs.writeFileSync(path.join(CAPTURE_DIR, 'state.json'), JSON.stringify(stateForUi(), null, 2));
    if (!flag('--capture-keep')) quit();
  }, wait);
}

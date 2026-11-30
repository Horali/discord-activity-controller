// Electron entry: tray, full window, small panel, check-in server.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { app, BrowserWindow, Tray, Menu, ipcMain, screen } = require('electron');

// Pin userData to the real %APPDATA% path. A sandboxed start can redirect storage.
// DAC_DATA_DIR is only for tests (a separate folder for fake sources).
const DATA_DIR = process.env.DAC_DATA_DIR || path.join(process.env.APPDATA, 'DiscordActivityController');
app.setPath('userData', DATA_DIR);

const { Controller } = require('../core/controller');
const { loadSettings, saveSettings, ensureDiscordDefaults } = require('../core/settings');
const { createCheckinServer } = require('../core/server');
const { createHorayaSync, readHorayaConfig } = require('../core/horaya');
const { createDiscordWatch } = require('./discord-watch');
const { createProcessScan } = require('./process-scan');
const { trayIcon } = require('./icons');

const PANEL_MS = 8000;
const RENDERER = path.join(__dirname, '..', 'renderer');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const HORAYA_FILE = path.join(DATA_DIR, 'horaya.json'); // { url, activityKey, mystarKey }: local only, never in git
const LOG_FILE = path.join(DATA_DIR, 'controller.log');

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

let controller, tray, full, panel, watch, horaya, horayaConfig;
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
  const seeded = ensureDiscordDefaults(settings) | seedStartCommands(settings);
  try {
    horayaConfig = readHorayaConfig(fs.readFileSync(HORAYA_FILE, 'utf8'));
  } catch {
    horayaConfig = null;
  }
  controller = new Controller({ settings, twoWay: twoWayMode });
  controller.on('ownwrite', ({ id, on }) => writeOwnSwitch(id, on));
  if (seeded) saveSettings(SETTINGS_FILE, settings);

  let saveTimer = null;
  controller.on('settings', () => {
    seedStartCommands(controller.settings); // a new project row gets its start command
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveSettings(SETTINGS_FILE, controller.settings), 300);
  });
  controller.on('change', () => refresh());
  setInterval(() => controller.tick(), 500);

  // DAC_PORT is only for tests, next to a running controller.
  createCheckinServer({ controller, port: Number(process.env.DAC_PORT) || 47400 })
    .start()
    .catch((err) => controller.setServerError(err.code || 'ERROR'));

  applyLoginItem();

  // Phone control through Horaya (only with horaya.json).
  if (horayaConfig) {
    horaya = createHorayaSync({ config: horayaConfig, controller, getState: stateForUi, log: logLine, onWindow: remoteWindow });
    horaya.start();
  }

  tray = new Tray(trayIcon('grey'));
  tray.on('click', () => openFull());
  refresh();

  // One process scan feeds the Discord watcher and the Discord sources.
  let lastTasklist = '';
  watch = createDiscordWatch({ exec: async () => lastTasklist });
  const scan = createProcessScan();
  scan.on('scan', ({ text, images, spotify }) => {
    lastTasklist = text;
    watch.check();
    for (const [id, src] of Object.entries(controller.settings.sources)) {
      if (src.kind !== 'discord') continue;
      if (src.detect === 'spotify') {
        const [artist, ...song] = (spotify || '').split(' - ');
        controller.reportDiscord(id, {
          online: !!spotify,
          preview: spotify ? { headline: 'Listening to Spotify', details: song.join(' - '), state: `by ${artist}` } : null,
        });
      } else if (src.exe) {
        const on = images.has(src.exe.toLowerCase());
        controller.reportDiscord(id, { online: on, preview: on ? { headline: `Playing ${src.name}` } : null });
      }
    }
  });
  watch.on('open', () => {
    discordOpen = true;
    refresh();
    showPanel();
  });
  watch.on('close', () => {
    discordOpen = false;
    refresh();
  });
  scan.start();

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
      {
        label: 'Start at login',
        type: 'checkbox',
        checked: controller.settings.startAtLogin !== false,
        click: (item) => {
          controller.settings.startAtLogin = item.checked;
          saveSettings(SETTINGS_FILE, controller.settings);
          applyLoginItem();
        },
      },
      { label: 'Open', click: () => openFull() },
      { label: 'Quit', click: () => quit() },
    ]),
  );
}

// Start at login (Windows Run key). Not for test runs with a separate data folder.
function applyLoginItem() {
  if (process.env.DAC_DATA_DIR || CAPTURE_DIR) return;
  const openAtLogin = controller.settings.startAtLogin !== false;
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] });
  else app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: [app.getAppPath(), '--hidden'] });
}

// Start commands for the 3 projects, added once when their start files exist.
function seedStartCommands(settings) {
  const startup = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
  const known = {
    mlbb: { file: path.join(startup, 'mlbb_presence.vbs') },
    mystar: { file: path.join(startup, 'MyStarActivity.vbs') },
    'claude-code': { cwd: path.join(os.homedir(), 'PROJECTS', 'DiscordCustomActivity'), command: 'node src/cli.js start' },
  };
  let changed = false;
  // Two-way switches: claude-rpc pause / resume (a year = "off until I turn it on"), My Star through Horaya.
  const writes = {
    'claude-code': { on: 'node src/cli.js resume', off: 'node src/cli.js pause 8760h' },
    mystar: 'horaya',
  };
  for (const [id, w] of Object.entries(writes)) {
    const src = settings.sources[id];
    if (!src || src.switchWrite !== undefined) continue;
    src.switchWrite = w;
    changed = true;
  }
  for (const [id, k] of Object.entries(known)) {
    const src = settings.sources[id];
    if (!src || src.startCommand) continue;
    if (k.file && fs.existsSync(k.file)) src.startCommand = `wscript.exe "${k.file}"`;
    else if (k.cwd && fs.existsSync(k.cwd)) Object.assign(src, { startCommand: k.command, startCwd: k.cwd });
    else continue;
    changed = true;
  }
  return changed;
}

// --- two-way switches (PLAN.md 5) -------------------------------------------

function logLine(text) {
  try {
    fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${text}
`);
  } catch {}
}

// 'local': the project reports its switch in the check-in and we write it with a command.
// 'remote': Horaya keeps the switch (My Star). null: no two-way switch.
function twoWayMode(id, src) {
  const w = src?.switchWrite;
  if (w === 'horaya') return horayaConfig?.mystarKey ? 'remote' : null;
  if (w && typeof w.on === 'string' && typeof w.off === 'string') return 'local';
  return null;
}

function writeOwnSwitch(id, on) {
  const src = controller.settings.sources[id];
  const w = src?.switchWrite;
  logLine(`switch write ${id} ${on ? 'on' : 'off'}`);
  if (w === 'horaya') {
    horaya?.setMystar(on);
    return;
  }
  const command = on ? w?.on : w?.off;
  if (typeof command !== 'string') return;
  try {
    const child = spawn(command, { shell: true, windowsHide: true, stdio: 'ignore', cwd: src.startCwd || undefined });
    child.on('error', (err) => logLine(`switch write ${id} failed: ${err.message}`));
    child.on('exit', (code) => code && logLine(`switch write ${id} exit ${code}`));
  } catch (err) {
    logLine(`switch write ${id} failed: ${err.message}`);
  }
}

// Runs a source's start command from the local settings file, hidden and detached.
function startSource(id) {
  const src = controller.settings.sources[id];
  if (!src?.startCommand) return;
  try {
    spawn(src.startCommand, { shell: true, detached: true, windowsHide: true, stdio: 'ignore', cwd: src.startCwd || undefined }).unref();
  } catch {}
}

function rowMenu(id) {
  const row = controller.snapshot().rows.find((r) => r.id === id);
  if (!row) return;
  const menu = Menu.buildFromTemplate([
    row.pinnedUntil
      ? { label: 'Unpin', click: () => controller.setPin(null) }
      : { label: 'Pin for 1 hour', click: () => controller.setPin(id) },
    { label: 'Idle cards wait', type: 'checkbox', checked: row.idleWaits, click: (i) => controller.setIdleWaits(id, i.checked) },
    { label: 'Start', enabled: row.canStart, click: () => startSource(id) },
    ...(row.removable ? [{ type: 'separator' }, { label: 'Remove', click: () => controller.removeSource(id) }] : []),
  ]);
  menu.popup({ window: full });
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

// /activity window:open|close from the phone. Close only hides the window: the app stays in the tray,
// so the next "open" can still reach it.
function remoteWindow(value) {
  logLine(`phone: window ${value}`);
  if (value === 'open') openFull();
  else if (full && !full.isDestroyed()) full.hide();
}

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
ipcMain.handle('source:addGame', (_e, name, exe) => controller.addGame(String(name), String(exe)));
ipcMain.on('source:start', (_e, id) => startSource(String(id)));
ipcMain.on('row:menu', (_e, id) => rowMenu(String(id)));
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

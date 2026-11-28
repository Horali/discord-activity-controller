// Saved settings: %APPDATA%\DiscordActivityController\settings.json
const fs = require('node:fs');
const path = require('node:path');

function defaultSettings() {
  return { version: 1, order: [], sources: {}, pin: null, startAtLogin: true };
}

function normalize(raw) {
  const s = { ...defaultSettings(), ...(raw && typeof raw === 'object' ? raw : {}) };
  if (!Array.isArray(s.order)) s.order = [];
  s.order = s.order.filter((id) => typeof id === 'string');
  if (!s.sources || typeof s.sources !== 'object' || Array.isArray(s.sources)) s.sources = {};
  if (s.pin && (typeof s.pin.id !== 'string' || typeof s.pin.until !== 'number')) s.pin = null;
  return s;
}

// Adds Spotify and Genshin Impact once. Returns true when it changed something.
function ensureDiscordDefaults(settings) {
  if (settings.discordSeeded) return false;
  const add = (id, src) => {
    if (settings.sources[id]) return;
    settings.sources[id] = { enabled: true, idleWaits: false, kind: 'discord', ...src };
    if (!settings.order.includes(id)) settings.order.push(id);
  };
  add('spotify', { name: 'Spotify', detect: 'spotify' });
  add('game-genshinimpact', { name: 'Genshin Impact', detect: 'process', exe: 'GenshinImpact.exe' });
  settings.discordSeeded = true;
  return true;
}

function loadSettings(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return defaultSettings();
  }
  if (text.trim() === '') return defaultSettings();
  try {
    return normalize(JSON.parse(text));
  } catch {
    try {
      fs.copyFileSync(file, file + '.bad');
    } catch {}
    return defaultSettings();
  }
}

function saveSettings(file, settings) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
  fs.renameSync(tmp, file);
}

module.exports = { defaultSettings, loadSettings, saveSettings, ensureDiscordDefaults };

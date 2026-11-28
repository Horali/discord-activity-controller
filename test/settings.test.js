const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { defaultSettings, loadSettings, saveSettings } = require('../src/core/settings');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dac-'));

test('missing file gives defaults', () => {
  assert.deepEqual(loadSettings(path.join(tmp(), 'settings.json')), defaultSettings());
});

test('broken file gives defaults and is kept as .bad', () => {
  const file = path.join(tmp(), 'settings.json');
  fs.writeFileSync(file, '{ not json');
  assert.deepEqual(loadSettings(file), defaultSettings());
  assert.equal(fs.readFileSync(file + '.bad', 'utf8'), '{ not json');
});

test('empty file gives defaults', () => {
  const file = path.join(tmp(), 'settings.json');
  fs.writeFileSync(file, '');
  assert.deepEqual(loadSettings(file), defaultSettings());
});

test('save then load returns the same data, and creates the folder', () => {
  const file = path.join(tmp(), 'deep', 'settings.json');
  const s = defaultSettings();
  s.order = ['a', 'b'];
  s.sources = { a: { name: 'A', enabled: true, idleWaits: false }, b: { name: 'B', enabled: false, idleWaits: true } };
  saveSettings(file, s);
  assert.deepEqual(loadSettings(file), s);
  assert.equal(fs.existsSync(file + '.tmp'), false);
});

test('unknown keys from a newer file are kept, bad shapes are fixed', () => {
  const file = path.join(tmp(), 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ version: 1, order: 'x', sources: null, future: 42 }));
  const s = loadSettings(file);
  assert.equal(s.future, 42);
  assert.deepEqual(s.order, []);
  assert.deepEqual(s.sources, {});
});

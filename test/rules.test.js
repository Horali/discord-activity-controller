const test = require('node:test');
const assert = require('node:assert/strict');
const { pickWinner } = require('../src/core/rules');

function rows(spec) {
  // spec: [[id, {overrides}], ...] in priority order
  return spec.map(([id, o = {}]) => ({
    id,
    kind: id === 'spotify' ? 'discord' : 'custom',
    on: true,
    online: true,
    idle: false,
    idleWaits: false,
    ...o,
  }));
}
const NOW = 1_000_000;
const pick = (r, pin = null) => pickWinner(r, { pin, now: NOW });

test('offline top source is skipped', () => {
  assert.equal(pick(rows([['mlbb', { online: false }], ['mystar'], ['claude'], ['spotify']])), 'mystar');
});

test('highest online source wins', () => {
  assert.equal(pick(rows([['mlbb'], ['mystar'], ['claude'], ['spotify']])), 'mlbb');
});

test('drag to top changes the winner', () => {
  assert.equal(pick(rows([['claude'], ['mlbb'], ['mystar'], ['spotify']])), 'claude');
});

test('discord source wins when custom ones are off', () => {
  const r = rows([['mlbb', { online: false }], ['mystar', { on: false }], ['claude', { on: false }], ['spotify']]);
  assert.equal(pick(r), 'spotify');
});

test('nothing on and online gives null', () => {
  assert.equal(pick(rows([['a', { on: false }], ['b', { online: false }]])), null);
  assert.equal(pick([]), null);
});

test('pin wins while it is valid and online', () => {
  const r = rows([['mlbb'], ['mystar'], ['claude']]);
  assert.equal(pick(r, { id: 'claude', until: NOW + 1 }), 'claude');
  assert.equal(pick(r, { id: 'claude', until: NOW }), 'mlbb');
  const off = rows([['mlbb'], ['claude', { online: false }]]);
  assert.equal(pick(off, { id: 'claude', until: NOW + 1 }), 'mlbb');
});

test('idle cards wait only when the row setting is on', () => {
  assert.equal(pick(rows([['claude', { idle: true, idleWaits: true }], ['spotify']])), 'spotify');
  assert.equal(pick(rows([['claude', { idle: true, idleWaits: false }], ['spotify']])), 'claude');
  assert.equal(
    pick(rows([['a', { idle: true, idleWaits: true }], ['b', { idle: true, idleWaits: true }]])),
    'a',
  );
});

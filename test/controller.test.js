const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller } = require('../src/core/controller');
const { defaultSettings } = require('../src/core/settings');

function setup() {
  const clock = { t: 1_000_000 };
  const c = new Controller({ settings: defaultSettings(), now: () => clock.t });
  const ci = (id, o = {}) =>
    c.checkin({ id, name: id.toUpperCase(), ownSwitch: 'on', online: true, idle: false, showing: false, ...o });
  const advance = (ms) => {
    clock.t += ms;
    c.tick();
  };
  const status = (id) => c.snapshot().rows.find((r) => r.id === id).status;
  return { c, ci, advance, status, clock };
}

test('first source in the order gets green, the second red', () => {
  const { ci } = setup();
  assert.equal(ci('a').light, 'green');
  assert.equal(ci('b').light, 'red');
  assert.equal(ci('a', { showing: true }).light, 'green');
});

test('clean change waits until the old winner says hidden', () => {
  const { c, ci, status } = setup();
  ci('a');
  ci('b');
  ci('a', { showing: true });
  c.setOrder(['b', 'a']);
  assert.equal(ci('a', { showing: true }).light, 'red');
  assert.equal(ci('b').light, 'red'); // a still shows
  assert.equal(ci('a', { showing: false }).light, 'red');
  assert.equal(ci('b').light, 'green');
  assert.equal(status('b'), 'ready'); // green, but not yet showing
  ci('b', { showing: true });
  assert.equal(status('b'), 'showing');
  assert.equal(status('a'), 'ready');
});

test('clean change gives green after 3 s when the old winner never hides', () => {
  const { c, ci, advance } = setup();
  ci('a');
  ci('b');
  ci('a', { showing: true });
  c.setOrder(['b', 'a']);
  advance(2999);
  assert.equal(ci('a', { showing: true }).light, 'red');
  assert.equal(ci('b').light, 'red');
  advance(1);
  assert.equal(ci('b').light, 'green');
});

test('a source with no check-in for 10 s is offline and the next one wins', () => {
  const { ci, advance, status } = setup();
  ci('a', { showing: true });
  ci('b');
  for (let i = 0; i < 5; i++) {
    advance(2000);
    ci('b');
  }
  assert.equal(status('a'), 'offline');
  assert.equal(ci('b').light, 'green');
});

test('a flapping source does not change the winner', () => {
  const { ci, advance, c } = setup();
  ci('a', { showing: true });
  ci('b');
  const winners = new Set();
  for (let i = 0; i < 6; i++) {
    advance(1000);
    ci('a', { online: i % 2 === 1, showing: true });
    ci('b');
    winners.add(c.snapshot().winner);
  }
  assert.deepEqual([...winners], ['a']);
});

test('a source must stay offline for 3 s before it loses', () => {
  const { ci, advance, c } = setup();
  ci('a', { showing: true });
  ci('b');
  ci('a', { online: false });
  advance(2900);
  assert.equal(c.snapshot().winner, 'a');
  advance(100);
  assert.equal(c.snapshot().winner, 'b');
});

test('own switch off and controller switch off', () => {
  const { c, ci, status } = setup();
  assert.equal(ci('a', { ownSwitch: 'off' }).light, 'red');
  assert.equal(status('a'), 'ownoff');
  ci('b');
  c.setEnabled('b', false);
  const ans = ci('b');
  assert.deepEqual(ans, { light: 'red', switch: 'off' });
  assert.equal(status('b'), 'off');
  assert.equal(c.snapshot().winner, null);
});

test('an unknown id adds a row and emits settings', () => {
  const { c, ci } = setup();
  let saved = 0;
  c.on('settings', () => saved++);
  ci('newone');
  assert.equal(saved, 1);
  assert.deepEqual(c.settings.order, ['newone']);
  assert.equal(c.settings.sources.newone.name, 'NEWONE');
  ci('newone');
  assert.equal(saved, 1);
});

test('setOrder keeps unknown ids out and missing ids at the end', () => {
  const { c, ci } = setup();
  ci('a');
  ci('b');
  ci('c');
  c.setOrder(['c', 'zzz', 'a']);
  assert.deepEqual(c.settings.order, ['c', 'a', 'b']);
});

test('change event fires with the snapshot', () => {
  const { c, ci } = setup();
  const seen = [];
  c.on('change', (s) => seen.push(s.winner));
  ci('a');
  ci('a');
  assert.deepEqual(seen, ['a']);
});

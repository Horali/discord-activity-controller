const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller } = require('../src/core/controller');
const { defaultSettings } = require('../src/core/settings');

function setup(modes = { cc: 'local', mystar: 'remote' }) {
  const clock = { t: 1_000_000 };
  const c = new Controller({ settings: defaultSettings(), now: () => clock.t, twoWay: (id) => modes[id] ?? null });
  const writes = [];
  c.on('ownwrite', (w) => writes.push(w));
  const ci = (id, ownSwitch = 'on') => c.checkin({ id, name: id, ownSwitch, online: true, idle: false, showing: false });
  const enabled = (id) => c.settings.sources[id].enabled;
  return { c, ci, writes, enabled, clock };
}

test('a cli pause turns the controller switch off and writes nothing', () => {
  const { ci, writes, enabled } = setup();
  ci('cc');
  ci('cc', 'off');
  assert.equal(enabled('cc'), false);
  assert.deepEqual(writes, []);
  ci('cc', 'on'); // the pause ended
  assert.equal(enabled('cc'), true);
  assert.deepEqual(writes, []);
});

test('first sight follows the project switch', () => {
  const { ci, enabled, writes } = setup();
  ci('cc', 'off');
  assert.equal(enabled('cc'), false);
  assert.deepEqual(writes, []);
});

test('a user switch writes the project switch', () => {
  const { c, ci, writes, enabled } = setup();
  ci('cc');
  c.setEnabled('cc', false);
  assert.deepEqual(writes, [{ id: 'cc', on: false }]);
  assert.equal(enabled('cc'), false);
});

test('the old value is ignored until the write arrives', () => {
  const { c, ci, enabled } = setup();
  ci('cc');
  c.setEnabled('cc', false);
  ci('cc', 'on'); // still the old value
  assert.equal(enabled('cc'), false);
  ci('cc', 'off'); // our write arrived
  ci('cc', 'on'); // a real change after that (cli resume)
  assert.equal(enabled('cc'), true);
});

test('on then off within the echo window: the late on does not win', () => {
  const { c, ci, enabled, writes } = setup();
  ci('cc', 'off');
  c.setEnabled('cc', true);
  c.setEnabled('cc', false);
  assert.deepEqual(writes, [{ id: 'cc', on: true }, { id: 'cc', on: false }]);
  ci('cc', 'on'); // the resume ran, the pause not yet
  assert.equal(enabled('cc'), false);
  ci('cc', 'off'); // the pause arrived
  assert.equal(enabled('cc'), false);
});

test('a write that never arrives: the switch stays as the user set it', () => {
  const { c, ci, enabled, clock } = setup();
  ci('cc');
  c.setEnabled('cc', false);
  clock.t += 61_000;
  ci('cc', 'on');
  assert.equal(enabled('cc'), false);
  assert.equal(c.snapshot().rows[0].status, 'off');
});

test('remote sources ignore the check-in switch and write on a change', () => {
  const { c, ci, writes, enabled } = setup();
  ci('mystar', 'off');
  assert.equal(enabled('mystar'), true); // Horaya decides, not the check-in
  c.setEnabled('mystar', false);
  c.setEnabled('mystar', false);
  assert.deepEqual(writes, [{ id: 'mystar', on: false }]);
  c.adoptRemote('mystar', true);
  assert.equal(enabled('mystar'), true);
  assert.equal(writes.length, 1);
});

test('sources without a two-way switch keep the old rule', () => {
  const { c, ci, writes, enabled } = setup({});
  ci('mlbb', 'off');
  assert.equal(enabled('mlbb'), true);
  assert.equal(c.snapshot().rows[0].status, 'ownoff');
  c.setEnabled('mlbb', false);
  ci('mlbb', 'on');
  assert.equal(enabled('mlbb'), false);
  assert.deepEqual(writes, []);
});

test('phone changes: power, pin, move', () => {
  const { c, ci, enabled, writes } = setup();
  for (const id of ['a', 'b', 'cc']) ci(id);
  assert.equal(c.applyRemote({ source: 'cc', action: 'power', value: 'off' }), true);
  assert.equal(enabled('cc'), false);
  assert.deepEqual(writes, [{ id: 'cc', on: false }]);
  c.applyRemote({ source: 'cc', action: 'move', value: 'top' });
  assert.deepEqual(c.settings.order, ['cc', 'a', 'b']);
  c.applyRemote({ source: 'cc', action: 'move', value: 'down' });
  assert.deepEqual(c.settings.order, ['a', 'cc', 'b']);
  c.applyRemote({ source: 'a', action: 'move', value: 'up' });
  assert.deepEqual(c.settings.order, ['a', 'cc', 'b']);
  c.applyRemote({ source: 'b', action: 'move', value: 'down' });
  assert.deepEqual(c.settings.order, ['a', 'cc', 'b']);
  c.applyRemote({ source: 'b', action: 'pin', value: '1h' });
  assert.equal(c.settings.pin.id, 'b');
  c.applyRemote({ source: 'a', action: 'pin', value: 'off' }); // not the pinned one
  assert.equal(c.settings.pin.id, 'b');
  c.applyRemote({ source: 'b', action: 'pin', value: 'off' });
  assert.equal(c.settings.pin, null);
  assert.equal(c.applyRemote({ source: 'zz', action: 'power', value: 'on' }), false);
  assert.equal(c.applyRemote({ source: 'a', action: 'power', value: 'maybe' }), false);
});

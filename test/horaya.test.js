const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller } = require('../src/core/controller');
const { defaultSettings } = require('../src/core/settings');
const { createHorayaSync, readHorayaConfig } = require('../src/core/horaya');

const config = { url: 'https://horaya.example', activityKey: 'ak', mystarKey: 'mk' };

function setup(answers = {}) {
  const c = new Controller({ settings: defaultSettings(), twoWay: (id) => (id === 'mystar' ? 'remote' : null) });
  for (const id of ['mlbb', 'mystar']) c.checkin({ id, name: id, ownSwitch: 'on', online: true, showing: false });
  const calls = [];
  const fetch = async (url, opts) => {
    calls.push({ url, headers: opts.headers, body: JSON.parse(opts.body) });
    const a = answers[url.replace(config.url, '')];
    const v = typeof a === 'function' ? await a(opts) : a;
    if (v instanceof Error) throw v;
    return { ok: true, json: async () => v };
  };
  const sync = createHorayaSync({ config, controller: c, getState: () => c.snapshot(), fetch });
  return { c, sync, calls };
}

test('config: needs a url and an activity key', () => {
  assert.equal(readHorayaConfig('nope'), null);
  assert.equal(readHorayaConfig('{"url":"ftp://x","activityKey":"a"}'), null);
  assert.equal(readHorayaConfig('{"url":"https://x/","activityKey":""}'), null);
  assert.deepEqual(readHorayaConfig('{"url":"https://x/","activityKey":"a"}'), { url: 'https://x', activityKey: 'a', mystarKey: '' });
});

test('sync sends the list with the key and applies the changes', async () => {
  const { c, sync, calls } = setup({
    '/activity/sync': { changes: [{ source: 'mlbb', action: 'power', value: 'off' }, { source: 'mystar', action: 'move', value: 'top' }] },
  });
  assert.equal(await sync.syncNow(), 2);
  assert.equal(calls[0].headers['X-Activity-Key'], 'ak');
  assert.deepEqual(calls[0].body.rows.map((r) => r.id), ['mlbb', 'mystar']);
  assert.equal(c.settings.sources.mlbb.enabled, false);
  assert.deepEqual(c.settings.order, ['mystar', 'mlbb']);
});

test('a second sync while one runs is skipped', async () => {
  let release;
  const { sync, calls } = setup({ '/activity/sync': () => new Promise((r) => (release = () => r({ changes: [] }))) });
  const first = sync.syncNow();
  assert.equal(await sync.syncNow(), false);
  release();
  await first;
  assert.equal(calls.length, 1);
});

test('horaya down: no throw, status says so', async () => {
  const { sync } = setup({ '/activity/sync': new Error('offline') });
  assert.equal(await sync.syncNow(), false);
  assert.equal(sync.status.ok, false);
});

test('a newer my star switch on horaya wins, an old one does not', async () => {
  let mystar = { on: false, at: 100 };
  const { c, sync } = setup({ '/activity/sync': () => ({ changes: [], mystar }) });
  await sync.syncNow();
  assert.equal(c.settings.sources.mystar.enabled, false); // first sync: Horaya is the store
  c.setEnabled('mystar', true, { from: 'project' });
  await sync.syncNow(); // same "at": nothing new
  assert.equal(c.settings.sources.mystar.enabled, true);
  mystar = { on: false, at: 200 };
  await sync.syncNow();
  assert.equal(c.settings.sources.mystar.enabled, false);
});

test('a failed my star write is sent again on the next sync', async () => {
  let fail = true;
  const { c, sync, calls } = setup({
    '/mystar': () => (fail ? new Error('down') : { on: false, at: 500 }),
    '/activity/sync': { changes: [], mystar: { on: true, at: 400 } },
  });
  await sync.setMystar(false);
  fail = false;
  await sync.syncNow();
  const sets = calls.filter((x) => x.url.endsWith('/mystar'));
  assert.equal(sets.length, 2);
  assert.equal(sets[1].headers['X-Mystar-Key'], 'mk');
  assert.deepEqual(sets[1].body, { on: false });
  assert.equal(c.settings.sources.mystar.enabled, true); // the old "on" at 400 was not adopted
  await sync.syncNow();
  assert.equal(c.settings.sources.mystar.enabled, true); // 400 < 500: still not adopted
});

test('a window change goes to onWindow, not to the controller', async () => {
  const c = new Controller({ settings: defaultSettings(), twoWay: () => null });
  const seen = [];
  const fetch = async () => ({
    ok: true,
    json: async () => ({ changes: [
      { source: '_app', action: 'window', value: 'open' },
      { source: '_app', action: 'window', value: 'shake' },
      { source: '_app', action: 'power', value: 'off' },
    ] }),
  });
  const sync = createHorayaSync({ config, controller: c, getState: () => c.snapshot(), fetch, onWindow: (v) => seen.push(v) });
  assert.equal(await sync.syncNow(), 0);
  assert.deepEqual(seen, ['open']);
});

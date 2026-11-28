const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller } = require('../src/core/controller');
const { defaultSettings } = require('../src/core/settings');
const { createCheckinServer } = require('../src/core/server');

async function boot() {
  const controller = new Controller({ settings: defaultSettings() });
  const server = createCheckinServer({ controller, port: 0 });
  const port = await server.start();
  const url = `http://127.0.0.1:${port}`;
  return { controller, server, port, url };
}

const body = (o = {}) =>
  JSON.stringify({ id: 'fake-a', name: 'Fake A', ownSwitch: 'on', online: true, idle: false, showing: false, ...o });
const post = (url, data, headers = {}) =>
  fetch(url + '/v1/checkin', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: data });

test('check-in returns light and switch', async (t) => {
  const { server, url } = await boot();
  t.after(() => server.stop());
  const res = await post(url, body());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { light: 'green', switch: 'on' });
  const st = await (await fetch(url + '/v1/status')).json();
  assert.equal(st.winner, 'fake-a');
});

test('bad requests are refused and add no source', async (t) => {
  const { server, url, controller } = await boot();
  t.after(() => server.stop());
  assert.equal((await post(url, body(), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(url, body(), { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await post(url, '{ bad')).status, 400);
  assert.equal((await post(url, body({ id: 'Bad ID!' }))).status, 400);
  assert.equal((await post(url, body({ id: '' }))).status, 400);
  assert.equal((await post(url, '[1,2]')).status, 400);
  assert.equal((await post(url, body({ name: 'x'.repeat(17000) }))).status, 413);
  assert.equal((await fetch(url + '/nope')).status, 404);
  assert.deepEqual(controller.settings.order, []);
});

test('a used port gives EADDRINUSE', async (t) => {
  const { server, port, controller } = await boot();
  t.after(() => server.stop());
  const second = createCheckinServer({ controller, port });
  await assert.rejects(second.start(), { code: 'EADDRINUSE' });
});

test('a check-in with a discord source id gets 409', async (t) => {
  const { server, url, controller } = await boot();
  t.after(() => server.stop());
  require('../src/core/settings').ensureDiscordDefaults(controller.settings);
  assert.equal((await post(url, body({ id: 'spotify' }))).status, 409);
});

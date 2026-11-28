const test = require('node:test');
const assert = require('node:assert/strict');
const { Controller } = require('../src/core/controller');
const { defaultSettings } = require('../src/core/settings');
const { createCheckinServer } = require('../src/core/server');

const state = () => ({ ownSwitch: 'on', online: true, idle: false, showing: false, preview: null });

function waitFor(fn, ms = 3000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const iv = setInterval(() => {
      const v = fn();
      if (v) {
        clearInterval(iv);
        resolve(v);
      } else if (Date.now() - start > ms) {
        clearInterval(iv);
        reject(new Error('timeout'));
      }
    }, 20);
  });
}

test('client reports none when the controller is closed', async () => {
  const { createControllerClient } = await import('../clients/controller-client.mjs');
  const lights = [];
  const client = createControllerClient({
    id: 'fake-a', name: 'Fake A', url: 'http://127.0.0.1:1', intervalMs: 100000,
    getState: state, onLight: (l) => lights.push(l),
  });
  client.start();
  await waitFor(() => lights.length);
  client.stop();
  assert.deepEqual(lights, ['none']);
});

test('client gets green from a live controller', async (t) => {
  const { createControllerClient } = await import('../clients/controller-client.mjs');
  const controller = new Controller({ settings: defaultSettings() });
  const server = createCheckinServer({ controller, port: 0 });
  const port = await server.start();
  t.after(() => server.stop());
  const lights = [];
  const client = createControllerClient({
    id: 'fake-a', name: 'Fake A', url: `http://127.0.0.1:${port}`, intervalMs: 50,
    getState: state, onLight: (l, sw) => lights.push(`${l}/${sw}`),
  });
  client.start();
  await waitFor(() => lights.length);
  await new Promise((r) => setTimeout(r, 200)); // more check-ins, same light
  client.stop();
  assert.deepEqual(lights, ['green/on']);
});

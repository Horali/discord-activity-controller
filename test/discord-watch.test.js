const test = require('node:test');
const assert = require('node:assert/strict');
const { isDiscordRunning, createDiscordWatch } = require('../src/main/discord-watch');

const RUNNING = 'Discord.exe                   2200 Console                    1    200,300 K\r\n';
const NONE = 'INFO: No tasks are running which match the specified criteria.\r\n';

test('tasklist output is read the right way', () => {
  assert.equal(isDiscordRunning(RUNNING), true);
  assert.equal(isDiscordRunning(RUNNING.toLowerCase()), true);
  assert.equal(isDiscordRunning('"Discord.exe","2200","Console","1","200,300 K"' + String.fromCharCode(13, 10)), true);
  assert.equal(isDiscordRunning('"DiscordPTB.exe","1","Console","1","1 K"'), false);
  assert.equal(isDiscordRunning(NONE), false);
  assert.equal(isDiscordRunning(''), false);
  assert.equal(isDiscordRunning('DiscordPTB.exe   12 Console 1 1 K'), false);
});

test('watch emits open and close only on change', async () => {
  const outputs = [NONE, RUNNING, RUNNING, NONE];
  const events = [];
  const watch = createDiscordWatch({ exec: async () => outputs.shift() ?? NONE, intervalMs: 100000 });
  watch.on('open', () => events.push('open'));
  watch.on('close', () => events.push('close'));
  for (let i = 0; i < 4; i++) await watch.check();
  assert.deepEqual(events, ['close', 'open', 'close']);
  assert.equal(watch.running, false);
});

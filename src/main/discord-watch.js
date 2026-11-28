// Watches if Discord.exe runs. Emits 'open' and 'close'.
const { EventEmitter } = require('node:events');
const { execFile } = require('node:child_process');

function isDiscordRunning(tasklistOutput) {
  // Plain tasklist output, or CSV output ("Discord.exe","2200",...).
  return /^"?discord\.exe["\s]/im.test(tasklistOutput || '');
}

function tasklist() {
  return new Promise((resolve) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq Discord.exe', '/NH'], { windowsHide: true }, (err, out) =>
      resolve(err ? '' : out),
    );
  });
}

function createDiscordWatch({ exec = tasklist, intervalMs = 3000 } = {}) {
  const watch = new EventEmitter();
  watch.running = null; // unknown until the first check
  let timer = null;
  watch.check = async () => {
    const now = isDiscordRunning(await exec());
    if (now !== watch.running) {
      watch.running = now;
      watch.emit(now ? 'open' : 'close');
    }
  };
  watch.start = () => {
    if (timer) return;
    watch.check();
    timer = setInterval(watch.check, intervalMs);
  };
  watch.stop = () => {
    clearInterval(timer);
    timer = null;
  };
  return watch;
}

module.exports = { isDiscordRunning, createDiscordWatch };

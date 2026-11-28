// Phase 0 Discord test script (PLAN.md section 11).
// It uses the normal Discord IPC link (no user token).
//
//   node tools/phase0/rpc-test.mjs show <appId> [label]
//   node tools/phase0/rpc-test.mjs swap <appIdA> <appIdB> [--hold 20] [--no-clear]
import { Client } from '@xhayper/discord-rpc';

const USAGE = `Usage:
  node tools/phase0/rpc-test.mjs show <appId> [label]
      Show one test card. Press Ctrl+C to clear it and stop.
  node tools/phase0/rpc-test.mjs swap <appIdA> <appIdB> [--hold 20] [--no-clear]
      Show card A, wait <hold> seconds, clear A, then show card B.
      --no-clear: set B without a clear of A first (A stays connected).`;

function stamp() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}
const log = (msg) => console.log(`[${stamp()}] ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(appId) {
  const client = new Client({ clientId: appId, transport: { type: 'ipc' } });
  await client.login();
  log(`connected to Discord with app ${appId}`);
  return client;
}

function card(label) {
  return {
    details: label,
    state: 'Phase 0 test',
    startTimestamp: new Date(),
    largeImageText: 'Activity Controller test',
  };
}

async function show(appId, label = 'Test card') {
  const client = await connect(appId);
  await client.user.setActivity(card(label));
  log(`card "${label}" is set. Press Ctrl+C to stop.`);
  process.on('SIGINT', async () => {
    await client.user.clearActivity().catch(() => {});
    log('card cleared');
    await client.destroy().catch(() => {});
    process.exit(0);
  });
  setInterval(() => {}, 1 << 30);
}

async function swap(idA, idB, holdS, clear) {
  const a = await connect(idA);
  await a.user.setActivity(card('Card A'));
  log(`STEP 1: card A is set. It changes in ${holdS} s.`);
  await sleep(holdS * 1000);
  if (clear) {
    await a.user.clearActivity();
    log('STEP 2: card A cleared. Start the stopwatch now.');
  } else {
    log('STEP 2: no clear (--no-clear). Card A stays.');
  }
  const b = await connect(idB);
  await b.user.setActivity(card('Card B'));
  log('STEP 3: card B is set. Stop the stopwatch when your profile shows "Card B".');
  log('Press Ctrl+C to clear both cards and stop.');
  process.on('SIGINT', async () => {
    for (const c of [a, b]) {
      await c.user.clearActivity().catch(() => {});
      await c.destroy().catch(() => {});
    }
    log('both cards cleared');
    process.exit(0);
  });
  setInterval(() => {}, 1 << 30);
}

const [cmd, ...rest] = process.argv.slice(2);
const flags = { hold: 20, clear: true };
const args = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--hold') flags.hold = Number(rest[++i]);
  else if (rest[i] === '--no-clear') flags.clear = false;
  else args.push(rest[i]);
}
const isId = (s) => /^\d{17,20}$/.test(s ?? '');

try {
  if (cmd === 'show' && isId(args[0])) await show(args[0], args.slice(1).join(' ') || undefined);
  else if (cmd === 'swap' && isId(args[0]) && isId(args[1]) && flags.hold > 0) await swap(args[0], args[1], flags.hold, flags.clear);
  else {
    console.error(USAGE);
    process.exit(1);
  }
} catch (err) {
  log(`error: ${err.message}`);
  log('Is Discord open? Is the app ID right?');
  process.exit(2);
}

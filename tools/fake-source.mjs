// A fake source for tests. It acts like a project with a card.
//   node tools/fake-source.mjs --id fake-a --name "Fake A" [--offline] [--idle] [--ownoff]
//        [--headline ..] [--details ..] [--state ..] [--image https://..]
//        [--url http://127.0.0.1:47401]
// Keys (in a terminal): o = online, i = idle, s = own switch, q = quit.
import { createControllerClient } from '../clients/controller-client.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const has = (name) => args.includes(`--${name}`);

const id = opt('id', 'fake-a');
const name = opt('name', id);
const st = {
  ownSwitch: has('ownoff') ? 'off' : 'on',
  online: !has('offline'),
  idle: has('idle'),
  showing: false,
  preview: {
    headline: opt('headline', `Playing ${name}`),
    details: opt('details', 'Fake details'),
    state: opt('state', 'Fake state'),
    image: opt('image', ''),
  },
};
const log = (m) => console.log(`[${new Date().toLocaleTimeString()}] ${id}: ${m}`);

let wantShow = false;
let cardTimer = null;
function setCard(on) {
  clearTimeout(cardTimer);
  // A real card needs some time to reach Discord.
  cardTimer = setTimeout(() => {
    if (st.showing !== on) {
      st.showing = on;
      log(on ? 'card is set' : 'card is cleared');
      client.poke();
    }
  }, 300);
}
function update() {
  // Same logic as a real project: show only when online, own switch on, and the light allows it.
  setCard(wantShow && st.online && st.ownSwitch === 'on');
}

const client = createControllerClient({
  id,
  name,
  url: opt('url', 'http://127.0.0.1:47400'),
  getState: () => ({ ...st }),
  onLight: (light, sw) => {
    log(`light ${light}${sw ? `, switch ${sw}` : ''}`);
    // 'none': no controller, the project works alone.
    wantShow = light === 'green' || light === 'none';
    update();
  },
});
client.start();
log(`started (online ${st.online}, idle ${st.idle}, own switch ${st.ownSwitch})`);

if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.on('data', (b) => {
    const k = b.toString();
    if (k === 'o') st.online = !st.online;
    else if (k === 'i') st.idle = !st.idle;
    else if (k === 's') st.ownSwitch = st.ownSwitch === 'on' ? 'off' : 'on';
    else if (k === 'q' || k === '\u0003') process.exit(0);
    else return;
    log(`online ${st.online}, idle ${st.idle}, own switch ${st.ownSwitch}`);
    update();
    client.poke();
  });
}

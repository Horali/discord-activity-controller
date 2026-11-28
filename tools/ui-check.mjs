// UI check for development. It drives the running app through the
// DevTools protocol with real mouse events, and saves screenshots.
// Start the app first: npx electron . --remote-debugging-port=9333
//   node tools/ui-check.mjs <outDir> <step...>
// Steps: shot:<name>  drag:<fromRow>:<toRow>  switch:<row>  wait:<ms>  (rows start at 1)
//        type:<css id>:<text>  click:<css selector>
// DAC_DEBUG_PORT sets the port (default 9333).
import fs from 'node:fs';
import path from 'node:path';

const [outDir, ...steps] = process.argv.slice(2);
if (!outDir) {
  console.error('Usage: node tools/ui-check.mjs <outDir> <step...>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

const targets = await (await fetch(`http://127.0.0.1:${process.env.DAC_DEBUG_PORT || 9333}/json`)).json();
const page = targets.find((t) => t.type === 'page' && t.url.endsWith('index.html'));
if (!page) throw new Error('full window not found');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const waiting = new Map();
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && waiting.has(msg.id)) {
    waiting.get(msg.id)(msg);
    waiting.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const center = (sel) =>
  evalJs(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height }; })()`);
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });

for (const step of steps) {
  const [kind, a, b] = step.split(':');
  if (kind === 'shot') {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(outDir, `${a}.png`), Buffer.from(data, 'base64'));
    console.log('saved', a);
  } else if (kind === 'type') {
    const text = step.split(':').slice(2).join(':');
    await evalJs(`document.getElementById(${JSON.stringify(a)}).focus()`);
    await send('Input.insertText', { text });
    console.log('type', a);
  } else if (kind === 'click') {
    const p = await center(step.slice(6));
    await mouse('mousePressed', p.x, p.y);
    await mouse('mouseReleased', p.x, p.y);
    console.log('click', step.slice(6));
  } else if (kind === 'wait') {
    await sleep(Number(a));
  } else if (kind === 'switch') {
    const p = await center(`.row:nth-child(${a}) .switch span`);
    await mouse('mousePressed', p.x, p.y);
    await mouse('mouseReleased', p.x, p.y);
    console.log('switch', a);
  } else if (kind === 'drag') {
    const from = await center(`.row:nth-child(${a}) .handle`);
    const to = await center(`.row:nth-child(${b}) .handle`);
    const dy = to.y < from.y ? -to.h / 3 : to.h / 3;
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
    await mouse('mousePressed', from.x, from.y);
    for (let i = 1; i <= 12; i++) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y + ((to.y + dy - from.y) * i) / 12, buttons: 1, button: 'left' });
      await sleep(30);
    }
    await mouse('mouseReleased', from.x, to.y + dy);
    console.log('drag', a, '->', b);
  }
}
ws.close();

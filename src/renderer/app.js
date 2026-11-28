// The full window: the profile card and the priority list.
const list = document.getElementById('list');
const nowBox = document.getElementById('now');
const banners = document.getElementById('banners');
const discordDot = document.getElementById('discordDot');

let dragging = false;
let latest = null;

function render(snap) {
  latest = snap;
  if (dragging) return; // do not rebuild the list under the mouse

  discordDot.classList.toggle('on', !!snap.discordOpen);
  discordDot.title = snap.discordOpen ? 'Discord is open' : 'Discord is closed';

  banners.replaceChildren();
  if (snap.serverError) {
    banners.append(
      el('div', { class: 'banner', text: `Check-in server error (${snap.serverError}). Projects cannot reach the controller. Is port 47400 in use?` }),
    );
  }

  renderNow(nowBox, snap);

  list.replaceChildren();
  if (snap.rows.length === 0) {
    const e = el('li', { class: 'empty-list' });
    e.textContent = 'No sources yet. A source shows here after its first check-in.';
    list.append(e);
    return;
  }
  for (const r of snap.rows) {
    const input = el('input', { type: 'checkbox', 'aria-label': `${r.name} on or off` });
    input.checked = r.enabled;
    input.addEventListener('change', () => window.dac.setEnabled(r.id, input.checked));
    list.append(
      el(
        'li',
        { class: 'row', 'data-id': r.id },
        el('span', { class: 'handle', text: '⠿', title: 'Drag to change the rank' }),
        el('span', { class: 'rank', text: String(r.rank) }),
        el(
          'span',
          { class: 'name', title: r.id },
          r.name,
          r.kind === 'discord' ? el('span', { class: 'tag', text: 'Discord' }) : null,
          r.pinnedUntil ? el('span', { class: 'tag pin', text: `Pinned until ${clock(r.pinnedUntil)}` }) : null,
          r.idleWaits ? el('span', { class: 'tag', text: 'Idle waits', title: 'Idle cards wait is on' }) : null,
        ),
        r.status === 'offline' && r.canStart ? startButton(r.id) : null,
        el('span', { class: `status ${r.status}` }, el('span', { class: 'd' }), STATUS_WORDS[r.status] ?? r.status),
        el('label', { class: 'switch' }, input, el('span')),
      ),
    );
  }
}

function clock(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function startButton(id) {
  const b = el('button', { class: 'start', type: 'button', text: 'Start', title: 'Start this program' });
  b.addEventListener('click', () => {
    window.dac.start(id);
    b.disabled = true;
    b.textContent = 'Starting…';
  });
  return b;
}

list.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('.row');
  if (!row) return;
  e.preventDefault();
  window.dac.rowMenu(row.dataset.id);
});

document.getElementById('addGame').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('gameName');
  const exe = document.getElementById('gameExe');
  const msg = document.getElementById('addMsg');
  window.dac.addGame(name.value.trim(), exe.value.trim()).then((id) => {
    if (id) {
      msg.textContent = `Added ${name.value.trim()}.`;
      name.value = '';
      exe.value = '';
    } else {
      msg.textContent = 'Not added. Use a program name that ends in .exe, and do not add a game two times.';
    }
  });
});

Sortable.create(list, {
  handle: '.handle',
  animation: 150,
  ghostClass: 'ghost',
  chosenClass: 'drag',
  onStart: () => (dragging = true),
  onEnd: () => {
    dragging = false;
    const ids = [...list.querySelectorAll('.row')].map((li) => li.dataset.id);
    window.dac.setOrder(ids);
    if (latest) render(latest);
  },
});

window.dac.onState(render);
window.dac.getState().then(render);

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
        el('span', { class: 'name', text: r.name, title: r.id }),
        el('span', { class: `status ${r.status}` }, el('span', { class: 'd' }), STATUS_WORDS[r.status] ?? r.status),
        el('label', { class: 'switch' }, input, el('span')),
      ),
    );
  }
}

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

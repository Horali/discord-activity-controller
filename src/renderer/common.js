// Shared by the full window and the panel.
const STATUS_WORDS = {
  showing: 'Showing',
  ready: 'Ready',
  offline: 'Offline',
  off: 'Off',
  ownoff: 'Own switch off',
};

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k) e.append(k);
  return e;
}

// Fills the "now on your profile" card.
function renderNow(box, snap) {
  box.replaceChildren();
  const row = snap.rows.find((r) => r.status === 'showing');
  if (!snap.discordOpen) {
    box.append(el('div', { class: 'avatar', text: '–' }), el('div', { class: 'lines' }, el('div', { class: 'empty', text: 'Discord is closed' })));
    return;
  }
  if (!row) {
    box.append(el('div', { class: 'avatar', text: '–' }), el('div', { class: 'lines' }, el('div', { class: 'empty', text: 'Nothing shows now' })));
    return;
  }
  const p = row.preview || {};
  const avatar = el('div', { class: 'avatar' });
  if (p.image) avatar.style.backgroundImage = `url("${encodeURI(p.image)}")`;
  else avatar.textContent = row.name.slice(0, 1).toUpperCase();
  box.append(
    avatar,
    el(
      'div',
      { class: 'lines' },
      el('div', { class: 'headline', text: p.headline || row.name }),
      p.details ? el('div', { class: 'details', text: p.details }) : null,
      p.state ? el('div', { class: 'state', text: p.state }) : null,
    ),
  );
}

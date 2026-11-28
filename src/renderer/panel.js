// The small panel: it shows what is on the profile, and hides after 8 s
// (main runs the timer). The mouse on the panel stops the timer.
const nowBox = document.getElementById('now');

window.dac.onState((snap) => renderNow(nowBox, snap));
window.dac.getState().then((snap) => renderNow(nowBox, snap));

document.body.addEventListener('mouseenter', () => window.dac.panelHover(true));
document.body.addEventListener('mouseleave', () => window.dac.panelHover(false));
document.body.addEventListener('click', () => window.dac.openFull());

// Tray icons drawn in code: a filled circle in grey, white or green.
const { nativeImage } = require('electron');

const COLORS = {
  grey: [128, 132, 142], // Discord is closed
  white: [242, 243, 245], // nothing shows
  green: [35, 165, 90], // a card shows
};

const cache = new Map();

function trayIcon(color) {
  if (cache.has(color)) return cache.get(color);
  const [r, g, b] = COLORS[color] ?? COLORS.grey;
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  const radius = 12;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const a = Math.max(0, Math.min(1, radius + 0.5 - d)); // soft edge
      const i = (y * size + x) * 4;
      // BGRA, premultiplied alpha
      buf[i] = Math.round(b * a);
      buf[i + 1] = Math.round(g * a);
      buf[i + 2] = Math.round(r * a);
      buf[i + 3] = Math.round(255 * a);
    }
  }
  const img = nativeImage.createFromBitmap(buf, { width: size, height: size, scaleFactor: 2 });
  cache.set(color, img);
  return img;
}

module.exports = { trayIcon };

// One process scan every 3 s: which programs run, and what Spotify plays.
const { EventEmitter } = require('node:events');
const { execFile } = require('node:child_process');

// tasklist /fo csv: every field is in double quotes; "" is a quote inside a field.
function parseCsvRows(text) {
  const rows = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.startsWith('"')) continue;
    const fields = [];
    let i = 0;
    while (i < line.length) {
      if (line[i] !== '"') break;
      let j = i + 1;
      let val = '';
      while (j < line.length) {
        if (line[j] === '"' && line[j + 1] === '"') {
          val += '"';
          j += 2;
        } else if (line[j] === '"') {
          break;
        } else {
          val += line[j++];
        }
      }
      fields.push(val);
      i = j + 2; // skip the closing quote and the comma
    }
    rows.push(fields);
  }
  return rows;
}

function imageSet(rows) {
  return new Set(rows.map((r) => (r[0] || '').toLowerCase()).filter(Boolean));
}

// Spotify plays when one of its windows has the title "<artist> - <song>".
function spotifyTitle(verboseRows) {
  for (const r of verboseRows) {
    const title = r[r.length - 1] || '';
    if (/^(N\/A|Spotify( Premium| Free)?)$/i.test(title)) continue;
    if (/\S - \S/.test(title)) return title;
  }
  return null;
}

function tasklist(args) {
  return new Promise((resolve, reject) => {
    execFile('tasklist', args, { windowsHide: true, timeout: 10000 }, (err, out) => (err ? reject(err) : resolve(out)));
  });
}

function createProcessScan({ exec = tasklist, intervalMs = 3000 } = {}) {
  const scan = new EventEmitter();
  let timer = null;
  let busy = false;
  scan.scanOnce = async () => {
    if (busy) return; // never stack slow calls
    busy = true;
    try {
      const text = await exec(['/fo', 'csv', '/nh']);
      const images = imageSet(parseCsvRows(text));
      let spotify = null;
      if (images.has('spotify.exe')) {
        spotify = spotifyTitle(parseCsvRows(await exec(['/v', '/fi', 'IMAGENAME eq Spotify.exe', '/fo', 'csv', '/nh'])));
      }
      scan.emit('scan', { text, images, spotify });
    } catch {
      // keep the last result; try again next time
    } finally {
      busy = false;
    }
  };
  scan.start = () => {
    if (timer) return;
    scan.scanOnce();
    timer = setInterval(scan.scanOnce, intervalMs);
  };
  scan.stop = () => {
    clearInterval(timer);
    timer = null;
  };
  return scan;
}

module.exports = { parseCsvRows, imageSet, spotifyTitle, createProcessScan };

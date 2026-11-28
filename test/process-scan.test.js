const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsvRows, imageSet, spotifyTitle, createProcessScan } = require('../src/main/process-scan');

const LIST = [
  '"System Idle Process","0","Services","0","8 K"',
  '"Discord.exe","2200","Console","1","200,300 K"',
  '"GenshinImpact.exe","900","Console","1","2,000,300 K"',
  '',
].join('\r\n');

const verbose = (title) =>
  `"Spotify.exe","1","Console","1","90,000 K","Running","PC\\me","0:00:01","${title}"\r\n` +
  '"Spotify.exe","2","Console","1","50,000 K","Running","PC\\me","0:00:00","N/A"\r\n';

test('csv rows and image names', () => {
  const rows = parseCsvRows(LIST);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['Discord.exe', '2200', 'Console', '1', '200,300 K']);
  assert.deepEqual([...imageSet(rows)].sort(), ['discord.exe', 'genshinimpact.exe', 'system idle process']);
  assert.deepEqual(parseCsvRows('INFO: No tasks are running which match the specified criteria.\r\n'), []);
});

test('csv with a comma and a quote inside a field', () => {
  assert.deepEqual(parseCsvRows('"a.exe","1","x","1","1 K","Running","u","0","Artist, Band - Song ""Live"""'), [
    ['a.exe', '1', 'x', '1', '1 K', 'Running', 'u', '0', 'Artist, Band - Song "Live"'],
  ]);
});

test('spotify title: a song is playing, paused is not', () => {
  assert.equal(spotifyTitle(parseCsvRows(verbose('Daft Punk - One More Time'))), 'Daft Punk - One More Time');
  for (const t of ['Spotify', 'Spotify Premium', 'Spotify Free', 'N/A', 'GDI+ Window (Spotify.exe)']) {
    assert.equal(spotifyTitle(parseCsvRows(verbose(t))), null, t);
  }
  assert.equal(spotifyTitle([]), null);
});

test('scan emits images and asks for the spotify title only when it runs', async () => {
  const calls = [];
  const exec = async (args) => {
    calls.push(args.join(' '));
    if (args.includes('/v')) return verbose('A - B');
    return calls.length === 1 ? LIST : LIST + '"Spotify.exe","1","Console","1","9 K"\r\n';
  };
  const scan = createProcessScan({ exec });
  const seen = [];
  scan.on('scan', (s) => seen.push(s));
  await scan.scanOnce();
  await scan.scanOnce();
  assert.equal(seen[0].spotify, null);
  assert.equal(seen[1].spotify, 'A - B');
  assert.ok(seen[0].images.has('genshinimpact.exe'));
  assert.equal(calls.filter((c) => c.includes('/v')).length, 1);
});

test('a failing tasklist does not throw and emits nothing', async () => {
  const scan = createProcessScan({ exec: async () => { throw new Error('boom'); } });
  let n = 0;
  scan.on('scan', () => n++);
  await scan.scanOnce();
  assert.equal(n, 0);
});

// The check-in server (PLAN.md section 7). Only this PC can reach it.
const http = require('node:http');

const MAX_BODY = 16384;
const ID_RE = /^[a-z0-9_-]{1,32}$/;

function send(res, code, obj) {
  const text = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(text);
}

function createCheckinServer({ controller, host = '127.0.0.1', port = 47400 }) {
  const server = http.createServer((req, res) => {
    // A web page in a browser always sends Origin. Projects never do.
    if (req.headers.origin) return send(res, 403, { error: 'origin not allowed' });

    if (req.method === 'GET' && req.url === '/v1/status') return send(res, 200, controller.snapshot());
    if (req.method !== 'POST' || req.url !== '/v1/checkin') return send(res, 404, { error: 'not found' });

    const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') return send(res, 415, { error: 'use application/json' });

    let size = 0;
    const chunks = [];
    let tooBig = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) tooBig = true;
      else chunks.push(c);
    });
    req.on('end', () => {
      if (tooBig) return send(res, 413, { error: 'body too big' });
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return send(res, 400, { error: 'bad json' });
      }
      if (!body || typeof body !== 'object' || Array.isArray(body) || !ID_RE.test(body.id ?? '')) {
        return send(res, 400, { error: 'bad id' });
      }
      try {
        const ans = controller.checkin(body);
        if (!ans) return send(res, 409, { error: 'this id belongs to a discord source' });
        send(res, 200, ans);
      } catch (err) {
        send(res, 500, { error: 'internal' });
      }
    });
    req.on('error', () => {});
  });

  return {
    start() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve(server.address().port);
        });
      });
    },
    stop() {
      return new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    },
  };
}

module.exports = { createCheckinServer };

// Phone control through the Horaya bot (PLAN.md 9.1). No Electron here.
// Every 15 s: POST <url>/activity/sync with the list. The answer has the changes from /activity
// and Horaya's My Star switch. A change with source '_app' and action 'window' (open | close)
// goes to onWindow(value), not to the controller.
// setMystar(on) is the My Star "set" call (POST <url>/mystar).

// Reads horaya.json: { url, activityKey, mystarKey }. Returns null when it is missing or wrong.
function readHorayaConfig(text) {
  try {
    const c = JSON.parse(text);
    if (!/^https?:\/\/[^\s]+$/.test(c?.url ?? '') || typeof c.activityKey !== 'string' || !c.activityKey) return null;
    return { url: c.url.replace(/\/+$/, ''), activityKey: c.activityKey, mystarKey: typeof c.mystarKey === 'string' ? c.mystarKey : '' };
  } catch {
    return null;
  }
}

function syncBody(snap) {
  return {
    winner: snap.winner,
    discordOpen: !!snap.discordOpen,
    rows: snap.rows.map((r) => ({
      id: r.id,
      rank: r.rank,
      name: r.name,
      status: r.status,
      enabled: r.enabled,
      pinnedUntil: r.pinnedUntil,
    })),
  };
}

function createHorayaSync({
  config,
  controller,
  getState,
  fetch = globalThis.fetch,
  intervalMs = 15000,
  timeoutMs = 8000,
  mystarId = 'mystar',
  onWindow = () => {},
  log = () => {},
}) {
  let timer = null;
  let busy = false;
  let pendingMystar = null; // true / false: a My Star write that has not reached Horaya yet
  let mystarAt = null; // Horaya's time of the last My Star power change that we know
  const status = { ok: null, lastSync: 0, error: null };

  async function post(path, key, header, body) {
    const res = await fetch(config.url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [header]: key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function flushMystar() {
    if (pendingMystar === null || !config.mystarKey) return;
    const on = pendingMystar;
    try {
      const ans = await post('/mystar', config.mystarKey, 'X-Mystar-Key', { on });
      if (pendingMystar === on) pendingMystar = null;
      if (Number.isFinite(ans?.at)) mystarAt = ans.at;
    } catch (err) {
      log(`mystar set failed: ${err.message}`);
    }
  }

  async function syncNow() {
    if (busy) return false;
    busy = true;
    try {
      const ans = await post('/activity/sync', config.activityKey, 'X-Activity-Key', syncBody(getState()));
      status.ok = true;
      status.error = null;
      status.lastSync = Date.now();
      const changes = Array.isArray(ans?.changes) ? ans.changes : [];
      let applied = 0;
      for (const ch of changes) {
        if (ch?.source === '_app') {
          if (ch.action === 'window' && ['open', 'close'].includes(ch.value)) onWindow(ch.value);
        } else if (controller.applyRemote(ch)) applied++;
      }

      if (pendingMystar !== null) await flushMystar();
      else if (ans?.mystar && typeof ans.mystar.on === 'boolean' && Number.isFinite(ans.mystar.at)) {
        if (mystarAt === null || ans.mystar.at > mystarAt) {
          mystarAt = ans.mystar.at;
          if (controller.settings.sources[mystarId]) controller.adoptRemote(mystarId, ans.mystar.on);
        }
      }
      return applied;
    } catch (err) {
      status.ok = false;
      status.error = err.message;
      log(`sync failed: ${err.message}`);
      return false;
    } finally {
      busy = false;
    }
  }

  async function loop() {
    const applied = await syncNow();
    if (applied) await syncNow(); // send the new list at once, so /activity shows it
    if (timer !== null) timer = setTimeout(loop, intervalMs);
  }

  return {
    status,
    start() {
      if (timer !== null) return;
      timer = setTimeout(loop, 0);
    },
    stop() {
      clearTimeout(timer);
      timer = null;
    },
    syncNow,
    async setMystar(on) {
      pendingMystar = !!on;
      await flushMystar();
    },
  };
}

module.exports = { createHorayaSync, readHorayaConfig, syncBody };

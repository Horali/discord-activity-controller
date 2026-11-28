// The controller: keeps the state of each source, runs the rule (4.2)
// and makes a clean change of winner (4.3). No Electron here.
const { EventEmitter } = require('node:events');
const { pickWinner } = require('./rules');

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

function cleanPreview(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    headline: str(p.headline, 128),
    details: str(p.details, 128),
    state: str(p.state, 128),
    image: /^https:\/\//.test(p.image ?? '') ? str(p.image, 512) : '',
  };
}

class Controller extends EventEmitter {
  // twoWay(id, src): 'local' (the project reports its own switch in the check-in, the controller writes it),
  // 'remote' (Horaya keeps it, see horaya.js) or null (no two-way switch).
  constructor({ settings, now = Date.now, stableMs = 3000, offlineMs = 10000, handoffMs = 3000, echoMs = 60000, twoWay = () => null }) {
    super();
    this.echoMs = echoMs;
    this.twoWay = twoWay;
    this.echo = new Map(); // id -> { value, until }: our own write of the project switch, on the way
    this.settings = settings;
    this.now = now;
    this.stableMs = stableMs;
    this.offlineMs = offlineMs;
    this.handoffMs = handoffMs;
    this.live = new Map(); // id -> live state from check-ins
    this.holder = null; // the one source with green
    this.pending = null; // { id, since }: the next winner, waiting for a clean change
    this.winner = null;
    this.serverError = null;
    this._last = '';
  }

  // --- input -------------------------------------------------------------

  checkin(body) {
    const t = this.now();
    const id = body.id;
    const name = str(body.name, 64) || id;
    const src = this.settings.sources[id];
    if (src && src.kind === 'discord') return null; // a project may not speak for Spotify or a game
    if (!src) {
      this.settings.sources[id] = { name, enabled: true, idleWaits: false };
      if (!this.settings.order.includes(id)) this.settings.order.push(id);
      this.emit('settings', this.settings);
    } else if (src.name !== name) {
      src.name = name;
      this.emit('settings', this.settings);
    }

    this._record(id, body, t);
    this.tick();
    return {
      light: this.holder === id ? 'green' : 'red',
      switch: this.settings.sources[id].enabled ? 'on' : 'off',
    };
  }

  _record(id, body, t) {
    const online = body.online === true;
    let s = this.live.get(id);
    if (!s) {
      s = { raw: online, rawSince: t, stable: online };
      this.live.set(id, s);
    } else if (s.raw !== online) {
      s.raw = online;
      s.rawSince = t;
    }
    s.lastSeen = t;
    const own = body.ownSwitch === 'off' ? 'off' : 'on';
    const first = s.ownSwitch === undefined;
    const changed = !first && s.ownSwitch !== own;
    s.ownSwitch = own;
    if (this.twoWay(id, this.settings.sources[id]) === 'local') this._followOwn(id, own === 'on', first || changed, t);
    s.idle = body.idle === true;
    s.showing = body.showing === true;
    s.preview = cleanPreview(body.preview);
  }

  // Two-way switch, "last change wins": a change of the project's own switch (a CLI pause) is the newest change,
  // so the controller switch follows it. While our own write is on the way, the old value is not a change.
  _followOwn(id, on, isNews, t) {
    const echo = this.echo.get(id);
    if (echo) {
      if (echo.value === on || t >= echo.until) this.echo.delete(id);
      else return; // the old value, before our write arrived
      if (echo.value === on) return;
    }
    if (isNews) this.setEnabled(id, on, { from: 'project' });
  }

  // Horaya has a newer My Star switch than ours (phone /mystar or /activity).
  adoptRemote(id, on) {
    this.setEnabled(id, on, { from: 'project' });
  }

  // A change from the phone (Horaya /activity): { source, action, value }.
  applyRemote(change) {
    const id = change?.source;
    if (typeof id !== 'string' || !this.settings.sources[id]) return false;
    if (change.action === 'power' && ['on', 'off'].includes(change.value)) this.setEnabled(id, change.value === 'on');
    else if (change.action === 'pin' && change.value === '1h') this.setPin(id, 1);
    else if (change.action === 'pin' && change.value === 'off') {
      if (this.settings.pin?.id === id) this.setPin(null);
    } else if (change.action === 'move' && ['top', 'up', 'down'].includes(change.value)) this.moveSource(id, change.value);
    else return false;
    return true;
  }

  moveSource(id, where) {
    const order = [...this.settings.order];
    const i = order.indexOf(id);
    if (i < 0) return;
    order.splice(i, 1);
    const j = where === 'top' ? 0 : where === 'up' ? Math.max(0, i - 1) : Math.min(order.length, i + 1);
    order.splice(j, 0, id);
    this.setOrder(order);
  }

  // Spotify and games: the controller watches them itself (process scan).
  reportDiscord(id, { online, preview = null }) {
    const src = this.settings.sources[id];
    if (!src || src.kind !== 'discord') return;
    this._record(id, { online, preview, ownSwitch: 'on', idle: false, showing: false }, this.now());
    this.tick();
  }

  addGame(name, exe) {
    name = str(name, 64).trim();
    exe = str(exe, 68).trim();
    if (!name || !/^[\w .()-]{1,64}\.exe$/i.test(exe)) return null;
    const lower = exe.toLowerCase();
    const id = ('game-' + lower.replace(/\.exe$/, '').replace(/[^a-z0-9_-]/g, '')).slice(0, 32);
    const taken = Object.values(this.settings.sources).some((s) => (s.exe || '').toLowerCase() === lower);
    if (id === 'game-' || taken || this.settings.sources[id]) return null;
    this.settings.sources[id] = { name, kind: 'discord', detect: 'process', exe, enabled: true, idleWaits: false };
    this.settings.order.push(id);
    this.emit('settings', this.settings);
    this.tick();
    return id;
  }

  removeSource(id) {
    const src = this.settings.sources[id];
    if (!src || src.detect !== 'process') return false; // only games can be removed
    delete this.settings.sources[id];
    this.settings.order = this.settings.order.filter((x) => x !== id);
    this.live.delete(id);
    if (this.settings.pin?.id === id) this.settings.pin = null;
    this.emit('settings', this.settings);
    this.tick();
    return true;
  }

  // from: 'user' (window, tray, phone) also writes the project's own switch ('ownwrite');
  // 'project' only follows a change the project made itself.
  setEnabled(id, on, { from = 'user' } = {}) {
    const src = this.settings.sources[id];
    if (!src) return;
    on = !!on;
    if (from === 'user' && this.twoWay(id, src)) {
      const s = this.live.get(id);
      const echo = this.echo.get(id);
      // What the project switch will be: our last write while it is on the way, else what the project said.
      const expected = echo ? echo.value : s?.ownSwitch !== 'off';
      if (this.twoWay(id, src) === 'local') {
        if (s && expected !== on) this.echo.set(id, { value: on, until: this.now() + this.echoMs });
        if (!s || expected !== on) this.emit('ownwrite', { id, on });
      } else if (src.enabled !== on) this.emit('ownwrite', { id, on });
    }
    if (src.enabled === on) {
      this.tick();
      return;
    }
    src.enabled = on;
    this.emit('settings', this.settings);
    this.tick();
  }

  // Pin: this source wins for 1 hour (PLAN.md section 9). null = unpin.
  setPin(id, hours = 1) {
    if (id !== null && !this.settings.sources[id]) return;
    this.settings.pin = id === null ? null : { id, until: this.now() + hours * 3600 * 1000 };
    this.emit('settings', this.settings);
    this.tick();
  }

  setIdleWaits(id, on) {
    const src = this.settings.sources[id];
    if (!src || !!src.idleWaits === !!on) return;
    src.idleWaits = !!on;
    this.emit('settings', this.settings);
    this.tick();
  }

  setOrder(ids) {
    const known = this.settings.order;
    const next = [...new Set(ids)].filter((id) => known.includes(id));
    for (const id of known) if (!next.includes(id)) next.push(id);
    if (next.join() === known.join()) return;
    this.settings.order = next;
    this.emit('settings', this.settings);
    this.tick();
  }

  setServerError(code) {
    this.serverError = code;
    this.tick();
  }

  // --- the work ------------------------------------------------------------

  reachable(s, t) {
    return !!s && t - s.lastSeen < this.offlineMs;
  }

  tick() {
    const t = this.now();
    if (this.settings.pin && this.settings.pin.until <= t) {
      this.settings.pin = null;
      this.emit('settings', this.settings);
    }
    for (const s of this.live.values()) {
      if (s.stable !== s.raw && t - s.rawSince >= this.stableMs) s.stable = s.raw;
    }

    const rows = this.settings.order.map((id) => {
      const src = this.settings.sources[id] ?? {};
      const s = this.live.get(id);
      const reach = this.reachable(s, t);
      return {
        id,
        kind: src.kind === 'discord' ? 'discord' : 'custom',
        on: src.enabled !== false && (!reach || s.ownSwitch !== 'off'),
        online: reach && s.stable,
        idle: reach && s.idle,
        idleWaits: !!src.idleWaits,
      };
    });
    const winner = pickWinner(rows, { pin: this.settings.pin, now: t });
    this.winner = winner;
    const winnerIsCustom = winner && rows.find((r) => r.id === winner).kind === 'custom';

    // Clean change of winner (4.3).
    if (this.holder !== winner) {
      this.holder = null;
      if (winnerIsCustom) {
        if (!this.pending || this.pending.id !== winner) {
          this.pending = { id: winner, since: this.pending?.since ?? t };
        }
      } else {
        this.pending = null;
      }
    }
    if (this.pending) {
      const othersHidden = [...this.live.entries()].every(
        ([id, s]) => id === this.pending.id || !this.reachable(s, t) || !s.showing,
      );
      if (othersHidden || t - this.pending.since >= this.handoffMs) {
        this.holder = this.pending.id;
        this.pending = null;
      }
    }

    const snap = this.snapshot();
    const json = JSON.stringify(snap);
    if (json !== this._last) {
      this._last = json;
      this.emit('change', snap);
    }
  }

  statusOf(id, t) {
    const src = this.settings.sources[id] ?? {};
    const s = this.live.get(id);
    const reach = this.reachable(s, t);
    if (src.enabled === false) return 'off';
    if (reach && s.ownSwitch === 'off') return 'ownoff';
    if (!reach || !s.stable) return 'offline';
    if (src.kind === 'discord') return this.winner === id ? 'showing' : 'ready';
    if (this.holder === id && s.showing) return 'showing';
    return 'ready';
  }

  snapshot() {
    const t = this.now();
    const rows = this.settings.order.map((id, i) => {
      const src = this.settings.sources[id] ?? {};
      const s = this.live.get(id);
      return {
        id,
        rank: i + 1,
        name: src.name ?? id,
        kind: src.kind === 'discord' ? 'discord' : 'custom',
        enabled: src.enabled !== false,
        idleWaits: !!src.idleWaits,
        idle: !!(this.reachable(s, t) && s.idle),
        pinnedUntil: this.settings.pin?.id === id ? this.settings.pin.until : null,
        canStart: typeof src.startCommand === 'string' && src.startCommand.length > 0,
        removable: src.detect === 'process',
        status: this.statusOf(id, t),
        preview: this.reachable(s, t) ? s.preview : null,
      };
    });
    return { winner: this.winner, holder: this.holder, rows, serverError: this.serverError };
  }
}

module.exports = { Controller };

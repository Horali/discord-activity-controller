# Phase 5: Phone Control and Two-Way Switches — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Horaya's `/activity` shows and changes the controller list from the phone, and each controller switch also sets the project's own switch.

**Architecture:** The controller posts its list to Horaya every 15 s (`POST /activity/sync`) and gets back the waiting changes in the same answer. Horaya keeps the last list and a short queue on disk. The controller switch writes the project switch (claude-rpc CLI `pause`/`resume`, Horaya `POST /mystar`). "Last change wins": the controller adopts a change of the project switch, but ignores the old value while its own write is on the way.

**Tech Stack:** Controller: Node, Electron, `node:test`. Horaya: Python 3.12, discord.py 2.6, Flask 3, pytest.

**Spec:** `PLAN.md` sections 5 and 9.1.

## Global Constraints

- Never use a Discord user token. Never commit `.env` or the Horaya key file.
- Each project must still work alone when the controller is closed. Horaya must still work when the controller never connects.
- Secrets: Horaya `ACTIVITY_SECRET` (new) and `MYSTAR_SECRET` (old). Without `ACTIVITY_SECRET`, `/activity/*` routes return 404 and `/activity` says the link is off.
- Controller key file: `%APPDATA%\DiscordActivityController\horaya.json` = `{ "url", "activityKey", "mystarKey" }`. No file = no phone sync, no My Star write. Nothing else changes.
- Sync every 15000 ms, plus one sync right after the controller applies phone changes. Request timeout 8000 ms.
- Horaya says "offline" when the last sync is older than 45 s. Queued changes older than 120 s are dropped.
- `/activity` is owner only (`OWNER_ID`). Other users get "Sorry, i only serve rara".
- Claude Code off = `node src/cli.js pause 8760h`, on = `node src/cli.js resume`, cwd = the source's `startCwd`.
- My Star power from `/activity` sets Horaya's My Star state at once (the same state as `/mystar`); it does not wait for the PC.
- Echo window: after the controller writes a project switch, it ignores project-switch values that differ from the written value for 60 s, or until the written value comes back.

## Review Focus

1. The user pauses Claude Code in the CLI while the controller shows "on". The controller row goes off and stays off; the controller never runs `resume` by itself. Controller test.
2. The controller turns My Star on, then off within 15 s. The late "on" echo from My Star must not turn the switch back on. Controller test (echo window).
3. The PC is off and the user runs `/activity source:mlbb power:off`. Horaya says offline, shows the last list, queues nothing. Python test.
4. A wrong or missing key on `/activity/sync` or `POST /mystar`. 404, state unchanged. Python test.
5. Horaya is down or slow. The controller keeps working, does not stack syncs, and retries a failed My Star write on the next sync. Node test with a fake fetch.

---

### Task 1: Horaya `activity.py` (web route, queue, `/activity`) and the My Star set call

**Files:**
- Create: `DiscordBot/activity.py`, `DiscordBot/tests/test_activity.py`, `DiscordBot/tests/test_mystar.py`
- Modify: `DiscordBot/mystar.py` (add `POST /mystar`, add `set_power()`), `DiscordBot/bot.py` (register), `.gitignore`, `.env.example`, `README.md`

**Interfaces:**
- `mystar.set_power(state_file, on: bool) -> dict` saves `{on, rev(+1 when on), status, at}`; `at` = server epoch ms of the last power change. `GET /mystar` now also returns `at`.
- `POST /mystar` JSON `{"on": bool}`, header `X-Mystar-Key` → `200 {on, rev, status, at}`; bad key → 404; bad body → 400.
- `POST /activity/sync`, header `X-Activity-Key`, JSON `{rows:[{id,rank,name,status,enabled,pinnedUntil}], winner, discordOpen}` → `200 {changes:[{id, source, action, value, at}], mystar:{on, at}}`. Collected changes leave the queue.
- `activity.register_web(app, state_file, mystar_file)`, `activity.setup(tree, owner_id, state_file, mystar_file)`.
- `activity.queue_change(state, source, action, value, now)` and `activity.is_online(state, now)` (pure, for tests).

- [ ] Write tests: sync with good key stores the list and returns queued changes once; bad key → 404; old changes (>120 s) dropped; `is_online` false after 45 s; `POST /mystar` sets on/off, bumps `rev` on on, bad key → 404.
- [ ] Run `python -m pytest -q tests` → fail. Implement. Run → pass.
- [ ] `/activity` command: options `source` (autocomplete from the last list), `power` (on/off), `pin` (1h/off), `move` (top/up/down). No options = list. Offline = "The controller is offline." + last list, no queue. `source:mystar power:*` calls `mystar.set_power` directly.
- [ ] Commit: `feat(activity): add controller sync route and /activity command`, `feat(mystar): add a set call for the controller`.

### Task 2: Controller Horaya sync (`src/core/horaya.js`)

**Files:** Create `src/core/horaya.js`, `test/horaya.test.js`. Modify `src/main/main.js`.

**Interfaces:**
- `createHorayaSync({ config, controller, fetch, intervalMs = 15000, onMystar })` → `{ start(), stop(), syncNow(), setMystar(on) }`.
- `controller.applyRemote(change)` → applies `{source, action, value}`: power → `setEnabled(id, on, { user: true })`; pin `1h` → `setPin(id)`, pin `off` → `setPin(null)` only when that id is pinned; move → `moveSource(id, 'top'|'up'|'down')`.
- `controller.moveSource(id, where)` uses `setOrder`.

- [ ] Tests: sync posts rows with the key header; changes in the answer are applied; a second sync while one runs is skipped; a fetch error does not throw; `setMystar` failure retries on the next sync.
- [ ] Implement, run `npm test` → pass. Commit `feat(core): sync the list with horaya and apply phone changes`.

### Task 3: Two-way switches (`src/core/switch-sync.js`)

**Files:** Modify `src/core/controller.js`, create `test/switch-sync.test.js`, modify `src/main/main.js` (writers), `src/main/own-switch.js` (create).

**Interfaces:**
- `setEnabled(id, on, { user = true } = {})`: when `user`, emits `'ownwrite', { id, on }` and starts the echo window `{ value, until }` for that id.
- In `_record`: first sight of a source with `ownSwitch` ≠ `enabled` → adopt (`enabled = own`). Later: a change of `ownSwitch` → adopt, unless the echo window is open and the value differs from the written value.
- `controller.adoptRemote(id, on)` for Horaya's `mystar.at` newer than the last known `at`.
- Writers (`own-switch.js`): `claude-code` → run the CLI; `mystar` → `horaya.setMystar(on)`; others → nothing.

- [ ] Tests: CLI pause adopted (row off, no `ownwrite`); user switch emits `ownwrite`; echo window ignores the old value, accepts the new one; first sight adopts.
- [ ] Implement, run `npm test` → pass. Commit `feat(core): sync the controller switch with each project switch`.

### Task 4: Live check, docs, handoff

- [ ] Write `horaya.json` from MyStarActivity's `.env` and a new `ACTIVITY_SECRET`. Restart the controller.
- [ ] Ask the user before the Horaya push and the Wispbyte restart. They add `ACTIVITY_SECRET` to the host `.env`.
- [ ] Phone check: `/activity`, `power:off` on MLBB, `pin:1h`, `move:up`. CLI pause → row off. Controller switch My Star → `/mystar` shows the new state.
- [ ] Update README, HANDOFF, task file. Commit `docs(handoff): ...`.

# Phase 2: Connect the Projects — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** My Star, Claude Code and MLBB ask the controller for a light before they show a card, and still work alone when the controller is closed.

**Architecture:** Each project gets a copy of the check-in helper (`clients/controller-client.mjs` or `clients/controller_client.py`) and a small gate: card shown = (old rule) AND light ≠ `red`. The light `none` (no controller) keeps the old behavior. The light `wait` (before the first answer, max 1.5 s) shows nothing, so a card does not flash at start.

**Tech Stack:** Node 26 (My Star, Claude Code), Python 3.12 + pypresence (MLBB), `node:test`, pytest.

**Spec:** `PLAN.md` sections 4, 5, 7, 8.

## Global Constraints

- Ids: `mystar`, `claude-code`, `mlbb`. Names: `My Star`, `Claude Code`, `Mobile Legends`.
- Check-in every 2 s and at once after the card changes. Timeout 1.5 s → `none`.
- Never use a Discord user token. Each project must work alone (`none` = old behavior).
- No two-way switch yet: the controller switch never writes the project's own switch (the CLI pause, Horaya). Own switch off → `ownSwitch: 'off'`. Controller switch off → `red`. Two-way sync comes in Phase 5.
- Claude Code is a fork: keep the change in one new file plus a few lines in `src/daemon.js`.
- Before a repo is edited, add a pointer line to its "Active tasks" list.

## Review Focus

1. The controller closes while a project has `red`. The next failed check-in gives `none`, and the card comes back. Test: Python client against a closed port → `none`; Node client test exists.
2. MLBB's 15 s debounce must not delay a `red` clear. A light change sends at once. Test in `test_sender_light.py`.
3. Claude Code paused by the CLI reports `ownSwitch: 'off'` and does not resume because of the controller. Test of `checkinState`.
4. A project starts while the controller runs and is not the winner: no card flash. `wait` gates the first push.
5. The check-in thread in Python must never crash the bridge loop (all errors → `none`).

---

### Task 1: Python check-in helper

**Files:** Create `clients/controller_client.py`, test `test/test_controller_client.py` (pytest, in this repo).

**Produces:** `class ControllerClient(id, name, url='http://127.0.0.1:47400', interval=2.0, timeout=1.5)`: `start()`, `stop()`, `poke()`, `update(*, online, idle=False, showing, own_switch='on', preview=None)`, property `light -> 'wait'|'green'|'red'|'none'`, `switch -> 'on'|'off'|None`. Background daemon thread, `urllib.request`, `Content-Type: application/json`, no `Origin`.

Tests: closed port → `none` within 3 s; a tiny `http.server` that answers `{"light":"red","switch":"off"}` → `red`/`off`, and the posted body has `id`, `online`, `showing`.

### Task 2: My Star

**Files:** Create `MyStarActivity/controller-client.mjs` (copy). Modify `MyStarActivity/index.js`.

- `let light = 'wait'`. `const allowed = () => wantOn && (light === 'green' || light === 'none')`. `applyNow` uses `allowed()` in place of `wantOn`.
- Client state: `ownSwitch: wantOn ? 'on' : 'off'`, `online: connected`, `idle: false`, `showing: shown`, preview: headline `Playing with my_star`, details = friend display name, state = status text, image = avatar URL.
- `onLight` → set `light`, `apply()`. After `applyNow` changes `shown` → `poke()`.
- Verify: `npm run dry` style start is unchanged; `node --check index.js`.

### Task 3: Claude Code

**Files:** Create `src/controller-client.mjs` (copy), `src/controller-light.js`, `test/controller-light.test.js`. Modify `src/daemon.js` (`pushPresence` only, plus start).

**Produces (`controller-light.js`):** `checkinState({ pausedUntil, privacyHidden, stale, hideWhenStale, status, activity, shown }) -> { ownSwitch, online, idle, showing, preview }` (pure); `lightBlocks(light) -> boolean` (`wait`/`red` → true); `startControllerLight({ getState, onChange }) -> { light(): string, poke() }`.

- `idle` = status is `idle` or `chatting`. `online` = not privacy-hidden and not stale-hidden. Preview: headline `Claude Code`, details/state from the built activity.
- In `pushPresence`: `suppressed ||= lightBlocks(light)`, reason `controller says ${light}`. Record the inputs for `getState`. `onChange` → `pushPresence()`.
- Tests: paused → `ownSwitch 'off'`; stale → `online false`; chatting → `idle true`; `lightBlocks` table.

### Task 4: MLBB

**Files:** Create `mlbb_presence/controller_client.py` (copy). Modify `mlbb_presence/sender.py`, `mlbb_presence/__main__.py`. Test `tests/test_sender_light.py`.

- `Sender(app_id, controller=None)`. In `push`: `light = controller.light if controller else 'none'`; `gated = None if light in ('red','wait') else payload`; a light change forces a send (skip `due`). Report `online = payload is not None`, `showing = debounce.sent not in (None, _UNSET)`, preview from payload; `poke()` after a send.
- `__main__`: build `ControllerClient('mlbb', 'Mobile Legends')`, start it, pass to `Sender`; stop it in `finally`.
- Tests with a fake rpc and a fake controller: red clears at once even inside 15 s; `none` keeps old debounce; green after red sends at once.

### Task 5: Check and ship

- Run each repo's tests. Commit and push each repo. Update the handoffs. Do not restart the running programs while the user plays; tell the user how to restart them.

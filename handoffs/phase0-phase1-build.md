Status: waiting
Needs user: yes. Run the Phase 0 test evening (docs/phase0-test-evening.md) and give the results.
Updated: 2026-11-28 13:15
Agent: Claude desktop app (Code tab), Opus 5.5, side session "Phase 0 + 1 build"

## Goal and why

Phase 0: learn how Discord acts with 2+ activities (decides PLAN.md 3 and 4.3).
Phase 1: the controller core runs with fake sources.

## Current state

- Build plan: `docs/plans/2026-11-28-phase0-phase1.md`.
- Phase 0: script `tools/phase0/rpc-test.mjs` and steps `docs/phase0-test-evening.md` are done. `docs/phase0-results.md` is empty: the user did not test yet.
- Phase 1: done and pushed. 29 tests pass (`npm test`). Tried live with 2 fake sources: drag, switch, clean change and offline all work. Screenshots in `screenshots/` (git-ignored).

## Next steps

1. Get the Phase 0 results from the user. Write them in `docs/phase0-results.md`. Do not guess.
2. If the results change timings (the 3 s handoff wait), change `handoffMs` in `src/core/controller.js`.
3. Then Phase 2 (connect My Star first) in a fresh session.

## Open problems

- Not tested by hand yet: the tray menu, the tray icon colors, and the 8 s panel hide with a real mouse.
- `npm install` on this PC skips Electron's download. Fix: `node node_modules/electron/install.js` (in README).
- Two-way switch sync (controller switch vs project switch) is Phase 2/5. The fake source only logs the switch.

## Decisions and lessons (keep)

- Clean change: the new winner gets green when every other reachable source says `showing: false`, or after 3 s.
- The first check-in of a source sets its online state at once. Later changes need 3 s stable.
- The server refuses requests with an `Origin` header (blocks web pages) and non-JSON bodies.
- Start at login is set only when the app is packaged (`app.isPackaged`).
- `DAC_DATA_DIR` env var is a test-only settings folder. The default stays `%APPDATA%\DiscordActivityController`.

## Where to look

- Core: `src/core/` (rules, controller, settings, server). Shell: `src/main/`. UI: `src/renderer/`.
- Fake source: `tools/fake-source.mjs`. UI driver: `tools/ui-check.mjs`.

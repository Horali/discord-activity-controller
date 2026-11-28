Status: waiting
Needs user: yes. Restart the 3 card programs when you are not playing, with the controller running (see Next steps).
Updated: 2026-11-28 14:10
Agent: Claude desktop app (Code tab), Opus 5.5, side session "Phase 0 + 1 build"
Touches: MyStarActivity, DiscordCustomActivity, MlbbCustomActivity

## Goal and why

Each card project asks the controller for a light before it shows a card (PLAN.md section 8).
Each project must still work alone when the controller is closed.

## Current state

- Plan: `docs/plans/2026-11-28-phase2-connect-projects.md`.
- Built, tested and pushed in all 3 repos. Ids: `mystar`, `claude-code`, `mlbb`.
  - My Star: `index.js` + `controller-client.mjs`. Check-in tested with a fake app ID.
  - Claude Code: `src/controller-light.js` + a few lines in `pushPresence`. 683 tests pass.
  - MLBB: `sender.py` gate, `__main__.py` start, `controller_client.py`. 48 tests pass.
- Python client tested against the real controller server: green.
- NOT done: a live run with real Discord. The running programs still use the old code until a restart.
- On 2026-11-28 the Claude Code card was paused by hand until 15:15 so MLBB shows.

## Next steps

1. When the user is not playing: start the controller (`npm start`), then restart each program:
   Claude Code `node src/cli.js restart`; My Star and MLBB: stop and start them the usual way.
2. Check the controller window: 3 rows, the right one "Showing", drag works on the real profile.
3. Then Phase 3 (Spotify and games) in a fresh session.

## Open problems

- Not tested by hand: the tray menu, tray icon colors, the 8 s panel hide.
- MLBB loop polls every 5 s; a light change wakes it at once.

## Where to look

- `clients/` (both helpers), `src/core/controller.js`, the 3 project files above.

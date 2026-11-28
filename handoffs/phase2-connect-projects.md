Status: active
Needs user: no
Updated: 2026-11-28 14:25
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
- Live run done 2026-11-28 14:20: controller started, all 3 programs restarted (VBS files in the Startup folder; Claude Code `node src/cli.js restart`). MLBB showed with green; My Star and Claude Code reported "Own switch off" (Horaya off, CLI pause). Screenshot `screenshots/phase2-live.jpg`.
- The controller is not packaged, so it does not start at login. Start it by hand: `npm start` in this repo.
- On 2026-11-28 the Claude Code card was paused by hand until 15:15 so MLBB shows.

## Next steps

1. Watch a real change of winner: after 15:15 the Claude Code pause ends; with MLBB closed, Claude Code or My Star must show.
2. Package the app (or add a Startup-folder start) so it runs at login.
3. Then Phase 3 (Spotify and games) in a fresh session.

## Open problems

- Not tested by hand: the tray menu, tray icon colors, the 8 s panel hide.
- MLBB loop polls every 5 s; a light change wakes it at once.

## Where to look

- `clients/` (both helpers), `src/core/controller.js`, the 3 project files above.

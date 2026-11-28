Status: waiting
Needs user: yes. Approve the Horaya push + Wispbyte restart, and add ACTIVITY_SECRET to the host .env.
Updated: 2026-11-28 14:05
Agent: Claude desktop app (Code tab), Opus 5.5, side session "Phase 5 phone control"
Touches: DiscordBot (Horaya-Bot)

## Goal and why

Phone control (PLAN.md 9.1): Horaya `/activity` shows the list and changes it.
Two-way switches (PLAN.md 5): the controller switch also sets the project's own switch.
Plan: `docs/plans/2026-11-28-phase5-phone-control.md`.

## Current state

- Built and tested (59 Node tests, 15 pytest). Controller commits pushed to `main`.
- Horaya: 4 commits on local `main`, NOT pushed (a push + Restart is a deploy). `activity.py`, `POST /mystar`, `HANDOFF.md`.
- Live controller restarted with the new code at 13:55. `horaya.json` is written in `%APPDATA%\DiscordActivityController`
  (url from MyStarActivity `.env`, new `activityKey`, `mystarKey` = MYSTAR_SECRET). Sync gets 404 until the deploy.
- Live check done: the CLI pause (until 15:15) turned the Claude Code row off; the controller did not resume it.
- Test instance check done: the switch wrote and removed the claude-rpc pause file (own TEMP folder).
- Local HTTP check done: real Horaya modules on Flask + controller core: list, queue, apply, My Star both ways.

## Next steps

1. The user copies `activityKey` from `horaya.json` into the Wispbyte `.env` as `ACTIVITY_SECRET`.
2. With the user's OK: `git push` in `C:\Users\child\PROJECTS\DiscordBot`, then Restart on Wispbyte.
3. Check `controller.log`: no more "sync failed". Phone: `/activity`, `source:mlbb power:off` then `on`, `pin:1h`, `move:up`.
4. Controller window: My Star off, then `/mystar` on the phone shows off. `/mystar power:on` turns the row on.
5. Then: Status done, move lessons to HANDOFF, delete this file, remove the pointer in DiscordBot HANDOFF.

## Open problems

- Not watched yet: a real change of winner between 2 live cards.
- Spotify detection not tested with Spotify playing.

## Decisions and lessons (keep)

- Two-way only for sources with `switchWrite` (claude-code: CLI commands, mystar: `horaya`). MLBB has no own switch,
  so first-sight adoption would undo a controller "off" there.
- claude-code ('local'): first check-in and later changes of `ownSwitch` win; 60 s echo window after our write.
  A second fast flip compares to the last written value, not the old project value.
- mystar ('remote'): Horaya's `at` (server ms of the last power change) decides; the check-in value is not used.
  A failed set is sent again on the next sync. `/activity` My Star power sets Horaya at once (works when PC is off).
- Horaya offline = no sync for 45 s; then `/activity` changes nothing (except My Star power). Changes expire in 120 s.
- claude-rpc pause file is `%TEMP%\claude-rpc\pause.json`; a test instance with its own TEMP is safe.

## Where to look

- `src/core/horaya.js`, `src/core/controller.js` (`_followOwn`, `setEnabled`, `applyRemote`), `src/main/main.js`.
- Horaya: `activity.py`, `mystar.py`, `tests/`.

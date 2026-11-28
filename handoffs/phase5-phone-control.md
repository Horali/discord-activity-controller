Status: waiting
Needs user: yes. Start Phase 5 in a fresh session (it changes the Horaya bot and needs a deploy).
Updated: 2026-11-28 14:55
Agent: Claude desktop app (Code tab), Opus 5.5, side session "Phase 0 + 1 build"
Touches: DiscordBot (Horaya-Bot), MyStarActivity

## Goal and why

Phone control (PLAN.md 9.1): Horaya `/activity` shows the list and changes it.
Two-way switches (PLAN.md 5): the controller switch also sets the project's own switch (Horaya My Star "set" call, claude-rpc pause file).

## Current state

- Phases 1-4 are built, tested and live. Phase 0 live tests are skipped for now.
- The controller runs from source and starts at login (Run key `DiscordActivityController`, `--hidden`). The tray has a "Start at login" check item.
- Live 2026-11-28: MLBB shows. My Star (Horaya off) and Claude Code (CLI pause until 15:15) show "Own switch off". Spotify and Genshin are in the list.
- Screenshots: `screenshots/phase2-live.jpg`, `phase4-live.jpg`, `phase4-row-menu.jpg` (git-ignored).

## Next steps

1. Fresh session: write the Phase 5 plan (superpowers:writing-plans) from PLAN.md 5 and 9.1.
2. Horaya: new web route for the controller list (secret key), `/activity` command, My Star "set" call. Read the `C:\Users\child\PROJECTS\DiscordBot` handoff first (`mystar.py`).
3. Controller: send the list every 15 s, collect waiting changes, apply them.
4. Two-way switch with "last change wins" (do not undo a CLI pause by accident).

## Open problems

- Not watched yet: a real change of winner between 2 live cards (after the 15:15 pause ends, close MLBB).
- Spotify detection reads the window title; not tested with Spotify playing.
- Not tested by hand: the tray icon colors, the 8 s panel hide, a Start button click.

## Where to look

- `docs/plans/` (all phase plans), `src/main/main.js` (scan, row menu, start commands, login item).

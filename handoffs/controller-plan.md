Status: waiting
Needs user: no (plan complete; build starts in a fresh session)
Updated: 2026-11-28 07:35
Agent: Claude desktop app (Code tab), Opus 5.5, first planning thread
Touches: none yet (later: DiscordCustomActivity, MyStarActivity, MlbbCustomActivity, DiscordBot/Horaya-Bot)

## Goal and why

Discord shows only one activity card at a time and picks it by itself.
The user has 3 custom cards (Claude Code, My Star, MLBB) plus Spotify and Genshin.
The user wants one app with a switch per source and a drag-and-drop priority list.
The highest source that is on and online shows. All others hide.

## Current state

- PLAN.md draft 2 has the user's answers (section 12) and the extras (section 9). No code.
- All questions answered. When Discord opens: the small panel that hides after 8 seconds.

## Next steps

1. Write the build plan for Phase 0 and Phase 1 (superpowers:writing-plans).
4. Run Phase 0 (the Discord test script) in a fresh session.

## Open problems

- Unknown: what Discord shows when a detected game and a custom card are both on. Phase 0 answers this.
- My Star's switch lives on the Horaya bot server. Two-way sync needs a new Horaya "set" call (Phase 5).

## Decisions and lessons (keep)

- Traffic light picked over card relay, switches-only and a fake Discord pipe (PLAN.md 4.5).
- "Off" for Spotify and games means "never wins". The user asked to replay Discord's settings call; refused, because it needs the user token (PLAN.md 3.1).
- Extras approved: pin, idle cards wait (off by default per row), start missing programs, phone control through Horaya `/activity`.
- Nothing online: show nothing. Default card is for later.

## Where to look

- `PLAN.md`
- Project toggles: claude-rpc `src/pause.js`, MyStar `index.js` (`checkToggle`, `applyNow`), MLBB `mlbb_presence/sender.py` (`push`).
- Horaya bot: `C:\Users\child\PROJECTS\DiscordBot` (`mystar.py`: Flask route `/mystar` and the `/mystar` command).

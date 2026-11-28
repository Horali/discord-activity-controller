Status: waiting
Needs user: review PLAN.md and answer the 4 questions in PLAN.md section 12
Updated: 2026-11-28 07:05
Agent: Claude desktop app (Code tab), Opus 5.5, first planning thread
Touches: none yet (later: DiscordCustomActivity, MyStarActivity, MlbbCustomActivity)

## Goal and why

Discord shows only one activity card at a time and picks it by itself.
The user has 3 custom cards (Claude Code, My Star, MLBB) plus Spotify and Genshin.
The user wants one app with a switch per source and a drag-and-drop priority list.
The highest source that is on and online shows. All others hide.

## Current state

- PLAN.md draft 1 is written (design, mockup, approaches, phases). No code.
- The user has not answered the questions yet.

## Next steps

1. Get the user's answers to PLAN.md section 12. Update PLAN.md.
2. Get the user's approval of PLAN.md.
3. Write the build plan for Phase 0 and Phase 1 (superpowers:writing-plans).
4. Run Phase 0 (the Discord test script) in a fresh session.

## Open problems

- Unknown: what Discord shows when a detected game and a custom card are both on. Phase 0 answers this.
- My Star's switch lives on the Horaya bot server. Two-way sync needs a Horaya "set" call (question 2).

## Decisions and lessons (keep)

- Traffic light picked over card relay, switches-only and a fake Discord pipe (PLAN.md 4.5).
- "Off" for Spotify and games can only mean "never wins", without a user token.

## Where to look

- `PLAN.md`
- Project toggles: claude-rpc `src/pause.js`, MyStar `index.js` (`checkToggle`, `applyNow`), MLBB `mlbb_presence/sender.py` (`push`).

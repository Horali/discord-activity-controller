# Handoff: DiscordActivityController

One Windows tray app that picks which Discord activity card shows on the profile.
It has an on/off switch for each source and a drag-and-drop priority list.
Read `PLAN.md` first. Phase 1 (the controller core) is built. Phase 0 waits for the user's test results.

## Active tasks

- Plan review and first build plan: `handoffs/controller-plan.md`
- Phase 0 + Phase 1 build: `handoffs/phase0-phase1-build.md`

## Key facts

- Discord shows only one activity at a time. It has no priority setting.
- Sources: 3 custom card projects (below) + Discord sources (Spotify, detected games).
- The controller cannot hide Spotify or detected games. Only Discord settings can.
- Picked design: the "traffic light" (PLAN.md section 4). Projects keep their own Discord link and ask for green or red.

## Related projects

- Claude Code card: `C:\Users\child\PROJECTS\DiscordCustomActivity` (claude-rpc fork, Node). Read `MY-NOTES.md`.
- My Star card: `C:\Users\child\PROJECTS\MyStarActivity` (Node). Read `HANDOFF.md`.
- MLBB card: `C:\Users\child\PROJECTS\MlbbCustomActivity` (Python). Read `HANDOFF.md`.
- Before you edit one of them, add a pointer line to its "Active tasks" list.

## Rules

- Never use a Discord user token (self-bot). Never commit `.env`.
- Each project must still work alone when the controller is closed.
- Electron: pin `userData` to the real `%APPDATA%` path.
- Commits: small Conventional Commits to `main`, GitHub `Horali`, private repo, zero AI attribution.

## Where to look

- `PLAN.md`: the design, the mockup, the open questions (section 12).
- `README.md`: how to run and test. `docs/plans/`: build plans.

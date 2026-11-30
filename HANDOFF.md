# Handoff: DiscordActivityController

One Windows tray app that picks which Discord activity card shows on the profile.
It has an on/off switch for each source and a drag-and-drop priority list.
Read `PLAN.md` first. Phases 1-5 are built and run live (it starts at login).
Phase 0 live tests are skipped for now. All build phases in PLAN.md section 11 are done.

## Active tasks

- (none)

## Key facts

- Discord shows only one activity at a time. It has no priority setting.
- Sources: 3 custom card projects (below) + Discord sources (Spotify, detected games).
- The controller cannot hide Spotify or detected games. Only Discord settings can.
- Picked design: the "traffic light" (PLAN.md section 4). Projects keep their own Discord link and ask for green or red.

## Decisions and lessons (keep)

- Clean change: the new winner gets green when every other reachable source says `showing: false`, or after 3 s.
- The first check-in sets a source's online state at once. Later changes need 3 s stable.
- The server refuses requests with an `Origin` header (web pages) and non-JSON bodies.
- Lights in the projects: `wait` (no answer yet) and `red` hide the card; `green` and `none` (no controller) show it.
- Phone: Horaya `/activity` (repo DiscordBot, `activity.py`). Sync every 15 s; Horaya says offline after 45 s.
- `/activity window:open|close`: change with source `_app`, goes to `onWindow` in `horaya.js`. Close only hides
  the window (the app stays in the tray, so "open" still works). The app starts `--hidden`: tray icon only.
- Two-way switches only for sources with `switchWrite` (claude-code: CLI `pause 8760h`/`resume`, mystar: `horaya`).
  MLBB has no own switch: adopting its "on" would undo a controller "off".
- claude-code: a change of `ownSwitch` in the check-in wins; 60 s echo window after our own write.
  mystar: Horaya's `at` (server time of the last power change) wins; a failed set is sent again on the next sync.
- claude-rpc pause file: `%TEMP%\claude-rpc\pause.json`. A test instance with its own TEMP does not touch it.
- Horaya deploy: Wispbyte server `horaya-backup` (it is the main bot). Push, then Restart. Secrets only in its `.env`.
- Phone control needs `%APPDATA%\DiscordActivityController\horaya.json` (never in git). Without it, no sync.
- 2026-11-29: Wispbyte incident, Romania servers on a temporary network. Horaya's new address is
  `143.20.185.206:14797` (set in the real `horaya.json`; the old one was `78.154.103.20:14797`).
  Only game ports accept incoming connections, so the sync times out until Wispbyte opens the port.
  If the old IP comes back, change `url` back and restart with `tools\start-live.ps1`.
- Start at login: Run key with electron.exe + the repo path + `--hidden` (not packaged). Not set when `DAC_DATA_DIR` is set.
- The Claude desktop app is an MSIX package (`Claude_pzs8sxrjxfjjc`). Programs it starts get a private copy
  of HKCU\Software and AppData (`%LOCALAPPDATA%\Packages\Claude_pzs8sxrjxfjjc\LocalCache`). The login entry
  and data written from a Claude session never reach Windows. Start the live app only with
  `tools\start-live.ps1` (WMI, real registry and AppData). To read real files, run commands through WMI too.
  Fixed 2026-11-29: real Run key added, data copied to the real `%APPDATA%` and `%LOCALAPPDATA%\mlbb_presence`.
- Test runs next to the live app: set `DAC_DATA_DIR`, `DAC_PORT=47401`, `DAC_DEBUG_PORT` and use `--url` on fake sources.
- Discord sources: one `tasklist` scan every 3 s. Spotify is online when its window title is `<artist> - <song>`.
- Start commands live in settings (`startCommand`, `startCwd`); seeded for the 3 projects.
- `npm install` here skips Electron's download. Fix: `node node_modules/electron/install.js`.
- Phase 0 is skipped: run `docs/phase0-test-evening.md` if a card change looks wrong, then tune `handoffMs`.

## Not checked by hand yet

- A real change of winner between 2 live cards on the Discord profile (for example, close MLBB while Claude Code runs).
- Spotify detection with Spotify playing.
- The tray icon colors, the 8 s panel hide, a Start button click.
- `/activity window:open|close` from the phone (needs the Horaya deploy and a working sync).
- Checked live 2026-11-28: phone `/activity`, CLI pause end turns the Claude Code row on by itself.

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

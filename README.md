# Discord Activity Controller

A Windows tray app that picks which Discord activity card shows on your profile.
Each project asks the controller for a green or red light (PLAN.md section 4).
The design is in `PLAN.md`. The build plan is in `docs/plans/`.

## Run it

1. Run `npm install`.
2. If `npm start` says "Electron failed to install correctly", run `node node_modules/electron/install.js`.
3. Run `npm start`.

The app lives in the tray. Left-click the tray icon to open the window. Right-click for the menu and "Quit".
Settings are in `%APPDATA%\DiscordActivityController\settings.json`.

## Test it

- Unit tests: `npm test`.
- Fake sources: start the app, then run each line in its own terminal:

```powershell
node tools/fake-source.mjs --id fake-a --name "Fake A"
```

```powershell
node tools/fake-source.mjs --id fake-b --name "Fake B"
```

In a fake source window, press `o` (online), `i` (idle), `s` (own switch) or `q` (quit).

CAUTION: Fake sources add rows to your real settings. To keep them apart, set `$env:DAC_DATA_DIR` to a test folder before `npm start`.

## Dev tools

- `npx electron . --capture <dir>`: save `full.png`, `panel.png` and `state.json` after 5 s, then quit.
- `npx electron . --remote-debugging-port=9333`, then `node tools/ui-check.mjs <dir> drag:2:1 shot:name`: drive the window with mouse events and save screenshots.
- `tools/phase0/rpc-test.mjs`: the Discord test script for Phase 0 (`docs/phase0-test-evening.md`).

## Phone control and two-way switches (Phase 5)

- Phone: Horaya's `/activity` shows the list and changes it (`power`, `pin`, `move`). A change takes up to 15 s.
- Set-up: `%APPDATA%\DiscordActivityController\horaya.json` = `{ "url", "activityKey", "mystarKey" }`.
  `activityKey` = `ACTIVITY_SECRET` and `mystarKey` = `MYSTAR_SECRET` in Horaya's host `.env`. Never commit this file.
  Without the file, the app works as before, with no phone control.
- Two-way switches (setting `switchWrite` per source):
  - Claude Code: the switch runs `node src/cli.js pause 8760h` or `resume`. A pause from the CLI turns the row off.
  - My Star: the switch calls Horaya's `POST /mystar`. A change from `/mystar` turns the row on or off.
  - "Last change wins". The old value is ignored for 60 s while the controller's own write is on the way.
- Log: `%APPDATA%\DiscordActivityController\controller.log` (sync errors, switch writes).

## Check-in for projects

Copy `clients/controller-client.mjs` into a Node project. The answer `none` means no controller runs, so the project works alone.

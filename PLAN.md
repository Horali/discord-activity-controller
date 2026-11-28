# Discord Activity Controller: plan (draft 1)

Status: rough plan for review. Nothing is built yet.
Updated: 2026-11-28

## 1. The problem

You have 3 custom Discord cards (Rich Presence):

| Card | Project folder | Language | How it talks to Discord |
|---|---|---|---|
| Claude Code | `DiscordCustomActivity` (claude-rpc fork) | Node.js | Own daemon, own Discord app ID |
| My Star | `MyStarActivity` | Node.js | `@xhayper/discord-rpc`, own app ID |
| Mobile Legends | `MlbbCustomActivity` | Python | `pypresence`, own app ID |

Discord also shows its own activities: games that it detects (for example Genshin Impact) and Spotify.

Discord shows only one activity on your profile at a time.
When 2 or more programs send a card, Discord picks one. You cannot choose which one.
Discord has no priority setting. Forum posts confirm this (see section 14).

## 2. The goal

One small app that:

1. Starts by itself, and is ready when Discord opens.
2. Shows all your activities in one list.
3. Has an on/off switch for each activity.
4. Has a priority list that you change with drag and drop.
5. Shows the highest activity that is online, and hides all the others.
6. Works together with the on/off switches that your projects already have.
7. Lets you add new projects and new games later.

**Not goals**

- Show 2 or more cards at the same time. Discord does not allow it.
- Change Discord settings for you.

**Anti-goals** (these make it a failure, even if it works)

- It uses your Discord user token (a self-bot). Discord can ban the account for this. Your projects already forbid it.
- Your projects stop working when the controller is closed.
- Cards flicker on and off.

## 3. The big catch: Discord's own activities

The controller has full control of your own cards. It has only part control of Spotify and detected games.

- The controller **can see** them. It checks if `GenshinImpact.exe` runs, and if Spotify plays a song.
- The controller **can let them win**. It hides all your custom cards, so Discord shows Genshin or Spotify.
- The controller **cannot hide them**. Only Discord settings can do that.
  A program can change those settings only with your user token, and that is not allowed (see anti-goals).

So for Spotify and games, "off" means: "this one never wins".
To hide Spotify fully, turn it off in Discord: Settings > Connections > Spotify > "Display Spotify as your status".

Forum reports say that a running game takes the status line before Spotify.
Nobody knows what Discord shows when a detected game and a custom card are both on. Phase 0 tests this.

## 4. How it works: the traffic light

Each project keeps its own link to Discord. Before it shows its card, it asks the controller.
The controller gives one answer to each project:

- **Green:** show your card.
- **Red:** hide your card now.

Only one project gets green at a time: the winner.

```
   your projects                      controller
 ┌───────────────┐   check-in    ┌──────────────────┐
 │ Claude Code   │ ────────────> │ priority list    │
 │ My Star       │ <──────────── │ on/off switches  │
 │ Mobile Legends│  green / red  │ the rule (4.2)   │
 └───────┬───────┘               └────────┬─────────┘
         │ card, only when green          │ watches programs
         v                                v
   ┌───────────┐                 Spotify.exe, GenshinImpact.exe
   │  Discord  │
   └───────────┘
```

### 4.1 Words in this plan

- **Source:** one thing that can show on your profile: a project, a game, or Spotify.
- **Custom source:** your own project. The controller controls it fully.
- **Discord source:** Spotify, or a game that Discord detects. The controller only watches it.
- **Online:** the source has something to show now. For example, MLBB is online only while the game runs on your phone.
- **Winner:** the highest source in the list that is on and online.

### 4.2 The priority rule

1. Remove the sources that are off.
2. Remove the sources that are offline.
3. The highest source that is left is the winner.
4. The winner gets green. All other custom sources get red.
5. If the winner is a Discord source, all custom sources get red. Discord then shows the Discord source.
6. If no source is left, all custom sources get red. Your profile shows nothing (or a default card, see section 9).

Examples, with the list `1 Mobile Legends, 2 My Star, 3 Claude Code, 4 Spotify`:

- MLBB is closed. My Star and Claude Code are online. Result: My Star shows.
- You start MLBB on your phone. Result: MLBB shows, and My Star hides.
- You drag Claude Code to the top. Result: Claude Code shows in about 3 seconds.
- You turn off My Star and Claude Code, and Spotify plays. Result: Spotify shows.

### 4.3 A clean change of winner

When the winner changes from A to B:

1. The controller sends red to A.
2. It waits until A says "my card is hidden" (max 3 seconds).
3. It sends green to B.

This stops the moment when Discord has 2 cards and picks the wrong one.

A source must stay online (or offline) for 3 seconds before the winner changes. This stops flicker.
Discord also limits how fast one card can change, so fewer changes are safer.

### 4.4 When the controller is closed

A project that gets no answer works alone, as it does today.
Then the old problem comes back, but nothing breaks.

### 4.5 Other ways that I looked at

| Way | How it works | Why not |
|---|---|---|
| **A. Traffic light (my pick)** | Projects keep their Discord link and ask for green or red. | Small change in each project. Each project still works alone. |
| B. Card relay | Projects send their card data to the controller. The controller holds all Discord links. | Bigger change in each project. It copies each project's Discord fixes (My Star's GIF care, reconnect fixes). |
| C. Switches only | The controller only flips each project's existing switch. No project change. | The controller cannot know who has something to show. MLBB has no switch. |
| D. Fake Discord pipe | The controller pretends to be Discord and filters the cards. | Fragile. A Discord update can break it at any time. |

## 5. The on/off switches

Your projects already have switches.
The goal is one switch that you can see in 2 places: in the project and in the controller.
When you change it in one place, the other place changes too.

| Source | Its own switch today | Plan |
|---|---|---|
| Claude Code | `claude-rpc pause` / `resume` (a pause file) | Two-way. The controller writes or removes the pause file. A pause from the CLI shows "off" in the controller. |
| My Star | Horaya's `/mystar power:on` / `power:off` (on the bot server) | First: the controller shows Horaya's state, and both must be on. Later: two-way, if Horaya gets a "set" call. See question 2. |
| Mobile Legends | No switch. The card shows while MLBB runs. | The controller switch becomes its switch. |
| Spotify, games | Discord settings only | "Off" means "never wins" (see section 3). |

## 6. How the app looks

```
┌──────────────────────────────────────────────┐
│ Activity Controller                 ⚙  —  ✕ │
├──────────────────────────────────────────────┤
│ NOW ON YOUR PROFILE                          │
│ ┌────────┐  Playing with my_star             │
│ │ avatar │  Miyabi                           │
│ └────────┘  Pouring moonlight over Nod-Krai  │
├──────────────────────────────────────────────┤
│ PRIORITY (drag to change)                    │
│ ⠿ 1  Mobile Legends    ○ Offline      [ on ] │
│ ⠿ 2  My Star           ● Showing      [ on ] │
│ ⠿ 3  Claude Code       ◐ Ready        [ on ] │
│ ⠿ 4  Spotify           ◐ Ready        [ on ] │
│ ⠿ 5  Genshin Impact    ○ Offline      [off ] │
├──────────────────────────────────────────────┤
│ + Add a source                               │
└──────────────────────────────────────────────┘
```

- Drag a row by `⠿` to change its rank.
- Click the switch to turn a source on or off.
- The top card shows what your profile shows now.

Status words:

- **Showing:** this card is on your profile now.
- **Ready:** it is online, but a higher source wins.
- **Offline:** its program is not running, or it has nothing to show.
- **Off:** you turned it off.
- **Own switch off:** the project's own switch is off (for example `/mystar power:off`).

**The tray icon**

- The app lives in the Windows tray, next to the clock.
- Left-click: open the window.
- Right-click: a quick menu with a check mark for each source, "Open" and "Quit".
- Icon color: grey = Discord is closed, white = nothing shows, green = a card shows.

**When Discord opens**

- Discord cannot start other programs. So the app starts at Windows login, hidden in the tray, and waits for `Discord.exe`.
- When Discord opens, the app opens a small panel near the tray.
  The panel hides again after 8 seconds if you do not touch it.
  A full window every time Discord opens can get annoying. See question 1.

## 7. The check-in (how a project talks to the controller)

The controller listens on `http://127.0.0.1:47400`. Only this PC can reach it.

Each custom source sends a check-in every 2 seconds, and at once after a change:

```jsonc
// POST /v1/checkin
{
  "id": "mystar",
  "name": "My Star",
  "ownSwitch": "on",     // the project's own switch
  "online": true,        // it has a card to show now
  "showing": false,      // its card is on Discord now
  "preview": {           // only for the controller window
    "headline": "Playing with my_star",
    "details": "Miyabi",
    "state": "Pouring moonlight over Nod-Krai",
    "image": "https://cdn.discordapp.com/avatars/..."
  }
}
```

The answer:

```json
{ "light": "green", "switch": "on" }
```

- `light`: `green` = show your card. `red` = clear your card now.
- `switch`: the switch that you set in the controller. The project copies it to its own switch (two-way).
- No check-in for 10 seconds means: the source is offline.

A small helper file does the check-in for each language:
`clients/controller-client.mjs` (Node) and `clients/controller_client.py` (Python).
A new project copies the file and adds about 10 lines.

The controller watches the Discord sources itself. It checks the running programs every 3 seconds.
Spotify is online when its window title shows a song. When Spotify pauses, the title is only "Spotify Premium" or "Spotify Free".
You add a game by its program name, for example `GenshinImpact.exe`.

## 8. Changes in each project

All changes are small. Each project still works alone.

- **MyStarActivity** (`index.js`): `wantOn` becomes "Horaya says on AND the light is green".
  The light check runs every 2 seconds. The Horaya check stays at 15 seconds.
- **DiscordCustomActivity** (`src/daemon.js`): before each push, check the light.
  Red clears the card, the same way the pause does. The controller switch maps to the pause file.
  This repo is a fork, so keep the change in one new small file. Upstream merges then stay easy.
- **MlbbCustomActivity** (`mlbb_presence/sender.py`): in `push()`, check the light. Red sends `rpc.clear()`.

## 9. Ideas to make it better (your call)

- **Pin for 1 hour:** right-click a row and click "Pin". It wins for 1 hour, then the normal order comes back. Good for a stream or a call.
- **Idle cards wait:** a source can say "I am idle" (for example Claude Code when you do not work).
  An idle source ranks below all active sources. Then an idle Claude Code card does not hide Spotify.
- **Default card:** one card that shows when nothing else is online.
- **Start missing programs:** when a project does not run, its row shows a "Start" button.
- **Phone switch:** later, Horaya can switch the controller from your phone.

## 10. Tech choice (my call)

- **Electron + plain JavaScript.** Your projects use Node. Electron makes the tray, the window and drag and drop easy.
  Cost: about 100 MB of RAM while it runs.
- Drag and drop: SortableJS.
- Settings: `%APPDATA%\DiscordActivityController\settings.json`.
  Electron `userData` is pinned to this real path, because a sandboxed start can redirect storage.
- Start at login: the Windows Run key (Electron `setLoginItemSettings`).
- Other options: Tauri (about 10 times less RAM, but it needs Rust),
  or a Node tray program with a browser window (lightest, but it feels less like an app).

## 11. Build steps

**Phase 0: test Discord (1 evening, a script, no app).**

1. Turn on My Star and Claude Code at the same time. Write down which card shows, and where (status line, profile, member list).
2. Do the same test with Genshin + one card, and with Spotify + one card.
3. Clear card A, then set card B. Measure how fast the profile changes.

The results decide the details of sections 3 and 4.3.

**Phase 1: the controller core.** Tray, window, list, drag, switches, the priority rule, the check-in server, saved settings. Test with 2 fake sources.

**Phase 2: connect your projects.** My Star first (smallest), then Claude Code, then MLBB.

**Phase 3: Discord sources.** Spotify, and games by program name.

**Phase 4: extras.** Pick from section 9.

## 12. Questions for you

1. When Discord opens: open the full window, a small panel that hides after 8 seconds, or the tray icon only?
2. My Star: do you still want `/mystar` from your phone? If yes, Horaya needs a small change for two-way.
3. Spotify and games: is "off = never wins" OK? A true hide needs a Discord setting that you change by hand.
4. When nothing is online: show nothing, or a default card?

## 13. Left to the builder

- The exact JSON fields, timings and port, if a test shows a better value.
- The look of the window (colors, icons), close to Discord's dark theme.
- How the controller reads Spotify's window title (for example `tasklist /v`).

## 14. Sources

- [Displaying multiple rich presences at the same time](https://support.discord.com/hc/en-us/community/posts/360052165293) (Discord community)
- [Game/Spotify Activity Priority](https://support.discord.com/hc/en-us/community/posts/4408797016087) (Discord community)
- [Rich Presence Priorities](https://support.discord.com/hc/en-us/community/posts/360045758192) (Discord community)

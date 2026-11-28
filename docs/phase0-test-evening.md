# Phase 0: the test evening

These tests show how Discord acts when 2 or more activities are on.
The results decide the details of PLAN.md sections 3 and 4.3.
Write each result in `docs/phase0-results.md`, or tell the agent in chat.

## What you need

- Discord open on the PC. A second device (phone, or a friend) that looks at your profile.
- A stopwatch (the phone clock app).
- 2 Discord app IDs. Use the IDs of your own projects:
  - Claude Code: `1506443909406920948` (in `DiscordCustomActivity/src/default-config.js`).
  - My Star: the ID in your `MyStarActivity` settings.
- Look in 3 places for each test:
  1. **Status line:** the short line under your name in the member list.
  2. **Profile:** click your avatar. Look at the activity cards.
  3. **Member list:** the right side of a server, from the second device.

## Before you start

1. Open a PowerShell window in this folder.
2. Run `npm install` one time.
3. Stop all card programs (Claude Code card, My Star, MLBB) for tests 3 and 4.

## Test 1: two custom cards at the same time

1. Start My Star and the Claude Code card in the normal way.
2. Wait 30 seconds.
3. Write down which card shows in each of the 3 places.
4. Stop the program that shows. Write down if the other card shows now, and after how long.

## Test 2: Discord sources with one custom card

1. Start Genshin Impact. Start one custom card (for example My Star).
2. Write down what shows in the 3 places.
3. Close Genshin. Play a song on Spotify. Keep the custom card on.
4. Write down what shows in the 3 places.
5. Pause Spotify. Write down if the custom card comes back.

## Test 3: clear card A, then set card B

CAUTION: Stop the real card programs first. Two programs with the same app ID can push each other out.

1. Run this command. Use your 2 app IDs:

```powershell
node tools/phase0/rpc-test.mjs swap 1506443909406920948 <MyStarAppId> --hold 20
```

2. Look at your profile on the second device. "Card A" shows.
3. When the script prints `STEP 2`, start the stopwatch.
4. Stop the stopwatch when your profile shows "Card B". Write down the time.
5. Press Ctrl+C. Both cards clear.
6. Do the test 2 more times. Write down all 3 times.

## Test 4: set card B without a clear of A

1. Run the same command with `--no-clear` at the end.
2. Write down which card shows after 30 seconds: A or B.
3. Press Ctrl+C.

## One test card only

To show one test card, run `node tools/phase0/rpc-test.mjs show <appId> My label`.
Press Ctrl+C to clear it.

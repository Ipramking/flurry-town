# Lane C: Games

This lane lives in `client/src/games/`. Read the Runs and rewards contract in `../README.md` first.

## C1 Gates and flow (M3)
- [ ] walk into a gate → prompt (game name, your best, reward) → confirm
- [ ] load the game in its own contained scene (the "box"), then come back to town fast
- [ ] results → respawn at that gate
- [ ] Mystery gate picks a random unlocked game

## C2 Avalanche Dash, the endless runner (M3)
- [ ] contained ice canyon with three lanes, recycled chunks
- [ ] controls: lane left/right, jump, slide (keys and swipes)
- [ ] obstacles from a seeded pattern generator: ice blocks, logs, crevasses, rolling snowballs
- [ ] flakes to collect, rising speed, an avalanche chasing from behind
- [ ] ghost of your best run (recorded inputs)
- [ ] score = distance + flakes. Results and reward go through `/runs`

## C3 Snow Race, snowboarding (M4)
- [ ] downhill track from a spline: snow banks, trees, ramps, boost pads
- [ ] board physics: carving, speed, air, landing, with the board prop on the feet
- [ ] checkpoints, respawn, timer
- [ ] ghosts: your best run and the top player's run
- [ ] live multiplayer race (Could)

## C4 Snowball Showdown (M6, first to cut)
- [ ] small arena with snow-wall cover
- [ ] charge-and-throw arcs, three hits and you're frozen, round timer
- [ ] bots fill up to four players. Live players join through D8

## C5 Shared
- [ ] run start/finish client per the contract
- [ ] ghost format (compact, versioned)
- [ ] results screen data for F6

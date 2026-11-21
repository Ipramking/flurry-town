# Lane B: Client (three.js)

This lane lives in `client/`. Read the Look and Day/night contracts in `../README.md` first.
The viewer (`viewer.html`) stays as an art tool. The game gets its own entry.

## B1 App shell (M1)
- [ ] `index.html` + `src/main.js` game entry
- [ ] loading screen with progress, model cache
- [ ] quality tier auto-detect (High / Low) with an override in settings
- [ ] resize handling, pixel ratio cap, pause when the tab is hidden

## B2 Rendering (M1)
- [ ] move the toon setup into `src/render/`, shared by the viewer and the game
- [ ] outline width scales with camera distance (no hairlines far away)
- [ ] sky gradient dome + fog with day/night colours
- [ ] snowfall particles (fewer on the Low tier)

## B3 Player (M1)
- [ ] third-person camera: mouse/drag orbit, stays out of walls
- [ ] keys: WASD/arrows move, Shift run, Space jump, 1–6 emotes
- [ ] touch: left virtual stick, right-side drag for the camera, jump and emote buttons
- [ ] animation state machine with crossfades (idle/walk/run/jump + emotes)
- [ ] simple collision against town shapes (circles and boxes)

## B4 Town, built in code (M1 greybox, M2 real)
- [ ] greybox layout: plaza, paths, four gate spots, board spot, cabin, edges
- [ ] snow ground, mountain backdrop, instanced pine forest
- [ ] gates: Avalanche Dash, Snow Race, Snowball Showdown, Mystery (random)
- [ ] leaderboard board (canvas texture), wardrobe stall, Coding HQ cabin with a sit-and-type spot
- [ ] lamps and windows using `Emit*` materials for night
- [ ] collectible flake spawn points

## B5 Day/night (M1)
- [ ] phase from UTC per the contract, driving sun/moon, sky, ambient, key and rim
- [ ] night: lamps on, stars; aurora is a stretch

## B6 Audio (M3+)
- [ ] wind ambience (day/night), footsteps on snow, UI clicks, collect chime
- [ ] music (owner: both): our own generated lo-fi loop plus CC0 tracks, credited in the README

## B7 Performance (every milestone)
- [ ] debug overlay: fps, draw calls, triangles (toggle key)
- [ ] LOD swap for other players, culling for town props
- [ ] test on the owner's laptop and one phone at every milestone

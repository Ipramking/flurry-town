# Lane B: Client (three.js)

This lane lives in `client/`. Read the Look and Day/night contracts in `../README.md` first.
The viewer (`viewer.html`) stays as an art tool. The game gets its own entry.

**PC only** (owner, 2026-11-21): no touch controls, no phone layouts, no phone-driven quality cuts.

## B1 App shell (M1)
- [x] `index.html` + `src/main.js` game entry
- [x] loading screen (simple; progress bar later)
- [x] auto quality: shadow maps drop to 1024 only if a PC stays under 40 fps (bloom is opt-in, see B2)
- [x] resize handling, pixel ratio cap

## B2 Rendering (M1)
- [x] toon pipeline shared by the viewer and the game (`src/toon.js`)
- [x] outline width scales with camera distance (no hairlines far away)
- [x] sky gradient dome + fog with day/night colours, stars, sun and moon
- [x] snowfall particles
- [x] real-time cel shadows following the player (cheap: still 60 fps)
- [x] glow halos on lamps, windows, portals, ornaments (one draw call). Full-screen bloom halved fps on the laptop, so it's opt-in via `?bloom=1`
- [x] night aurora, glinting snow, chimney smoke, snow drifts

## B3 Player (M1)
- [x] third-person camera: mouse drag orbit, wheel zoom
- [x] camera avoids walls, lamp posts and tree crowns
- [x] keys: WASD/arrows move, Shift run, Space jump, 1–6 emotes
- [x] animation state machine with crossfades (idle/walk/run/jump + emotes)
- [x] simple collision against town shapes (circles and boxes)

## B4 Town, built in code (M1 greybox, M2 real)
- [x] layout: plaza with a festive pine, paths, four gates, eight cabins, edges marked by snowbanks
- [x] snow ground, mountain backdrop, instanced pine forest (~300 trees), rocks, snowmen, benches
- [x] gates: Avalanche Dash, Snow Race, Snowball Showdown, Mystery (glowing portals, name boards, "opening soon" prompt)
- [x] leaderboard board (placeholder rows), wardrobe stall, Coding HQ cabin
- [ ] sit-and-type spot in the Coding HQ (needs an interior)
- [x] lamps and windows using `Emit*` materials for night
- [ ] collectible flake spawn points (M2, with the server ledger)

## B5 Day/night (M1)
- [x] phase from UTC per the contract, driving sun/moon, sky, ambient, key and rim
- [x] night: lamps on, stars, moon, aurora

## B6 Audio (M3+)
- [ ] wind ambience (day/night), footsteps on snow, UI clicks, collect chime
- [ ] music (owner: both): our own generated lo-fi loop plus CC0 tracks, credited in the README

## B7 Performance (every milestone)
- [ ] debug overlay: fps, draw calls, triangles (toggle key)
- [ ] LOD swap for other players, culling for town props
- [ ] test on the owner's laptop at every milestone (`node tools/play.mjs --fps`)

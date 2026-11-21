# Lane C: Games

This lane lives in `client/src/games/`. Read the Runs and rewards contract in `../README.md` first.

## C1 Gates and flow (M3)
- [x] walk up to a gate → "Press E · Avalanche Dash" (closed gates say "opening soon"); your best/reward in the prompt: later
- [x] the game runs in its own scene (`games/dash.js`), the town keeps its connection, back to town instantly
- [x] results → back where you stood, at that gate. Guests get one run per visit
- [x] Mystery gate: a one-off random track (picks among unlocked games once Snow Race opens)

## C2 Avalanche Dash, the endless runner (M3)
- [x] walled ice canyon (crystal cliffs, snow banks, far peaks), three lanes, streamed 24 m chunks; every prop is an
  instanced pool, so the canyon costs about 40 draw calls
- [x] controls: A/D or arrows for lanes, W/Space jump, S/Down slide (slam while airborne), Esc pause (PC only, no swipes)
- [x] obstacles from the seeded generator in `shared/dash-track.js` (also used by the server): ice spikes, logs, slab arches,
  crevasses (falling in ends the run), rolling snowballs; difficulty grows with distance
- [x] Flakes, speed 10 → 21 m/s, an avalanche: a hit lets it close in, a second hit within 6 s and you're caught
- [x] today's track is the same for everyone (daily seed); your best run of the day races you as a ghost (10 Hz positions)
- [x] finales: the camera arcs over the yeti to watch the wave arrive; crevasse falls; countdown orbit camera
- [x] score = distance + 10 × Flakes. Results and reward go through `/runs`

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
- [x] run start/finish client per the contract (`postJSON` with the session token; offline runs aren't saved)
- [x] ghost format: `{v: 1, score, samples: [[t, x, y, slide, dist], ...]}` in localStorage, one per daily track
- [x] results screen data for F6
- [x] test tool: `node tools/dash.mjs` (autopilot, `--bot 0|crevasse`, `--visits 2` ghost, `--god --sample 30` soak)

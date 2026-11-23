# Lane A: nothing floats

**Goal:** every building, camp and prop sits on the snow, from any angle. The measurements are in AUDIT.md section 1.

## Parts

- [x] **A1 Terrain pads for the new places.**
  - Add pads to `PADS` in shared/worldmap.js for:
    - the bandit camps (r 11);
    - the wolf dens (r 6);
    - the rogue snowmen's fields (r 7);
    - the Ski Lodge, Finish Tower, Summit Hut, both lift stations and the start gate (each r 4 to 6).
  - The terrain flattens under each one and blends back out over 7 m (that's how the Outskirts camps already work).
    `heightAt` is shared, so the server's foes and the client agree.
  - **Mountain care.** A pad on the mountain mustn't flatten a ski course. Check every pad edge with `onRuns()` and shrink
    or move any that touches a run.
  - **Done when** the float check (A4) reads under 15 cm for all of them.
- [x] **A2 The cave sits in the mountainside.**
  - The rogue yeti's cave is on a slope that rises 7 m across it, so a flat pad would carve a pit.
  - Instead, cut a level shelf: a pad at the downhill edge height on the uphill side only. The arch's back wall goes into
    the slope, and a snow apron covers the front.
- [x] **A3 Every piece on its own ground.**
  - Multi-part spots are batched at the centre's height: tents, crates, banners, the chest and the seat logs in the bandit
    camps, and the den boulders. After A1 most are flat; anything still more than 5 m from the centre takes its own
    ground height.
  - Same rule for anything new in later lanes (garages, the Patrol post, bus stops).
- [x] **A4 The float check, as a test.**
  - `tools/float-check.mjs`, from the audit script.
  - It walks every placement list in shared/ (village, camps, wilds, mountain, and later the Patrol post, garages, bus
    stops and collectibles) and fails if anything floats more than 15 cm or sinks more than 40 cm.
  - Run it with the server tests.
- [x] **A5 Snow skirts.** A low snow mound round the base of the lodge, cabins and the Summit Hut, to hide any small
  leftover gap and look snowed-in.
- [x] **A6 Feet on slopes.**
  - On a slope, a yeti's feet hover on the downhill side because the root sits at the centre's height.
  - Drop the root by about slope × 0.25 m (capped) for the local player, others and townsfolk.
  - Vehicles already tilt to the slope.

## Files

shared/worldmap.js, client/src/game/wilds.js, client/src/game/mountain.js, client/src/game/world.js (skirts),
client/src/game/player.js and remotes.js (A6), tools/float-check.mjs (new).

## Checks

- The float check passes.
- A screenshot of each Wilds spot and each mountain building from low down, by day.
- The ski courses' times are unchanged: rerun the runs bot (descent about 97 to 106 s, downhill about 45 to 49 s).

## Done (2026-11-23, commit 1c47346)

- Pads under the bandit camps, wolf dens, rogue snowmen's fields, the cave, the Ski Lodge, the Summit Hut and both lift
  stations. Near the runs the pads ease back out over 2.5 m (a pad option), so both courses keep their exact shape
  (checked: 0 m of either course changed).
- No pads at the Finish Tower or the start gate (either would put a step in the runs): their posts each reach their own
  ground instead.
- The cave moved from a 53° cliff to a 27° hillside at 160, -145, its mouth facing down the hill, with a tunnel into
  the slope.
- Snow drifts banked against the lodge, the Summit Hut and the Outskirts cabins.
- Feet on slopes: players, others and townsfolk on foot drop by up to 16 cm on a slope (not when seated or on a board).
- `tools/float-check.mjs`: nothing floats (worst 0.00 m). The e2e, Wilds, campfires and mountain-runs tests pass.

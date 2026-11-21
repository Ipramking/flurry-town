# Lane A: Art (Blender scripts only)

The `art/` folder holds this lane. Read the Assets contract in `../README.md` first.

Workflow:
1. Edit `art/scripts/*.py`.
2. Rebuild headless: `& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup --python art/scripts/build_yeti.py -- --out art/out`
3. In `client/`, run `node tools/shot.mjs ...` and look at the screenshots.
4. Tick the box.

## A1 Hero yeti ✅ (M0)
- [x] body, hood, rounded-rectangle mask, face details, fingers, feet
- [x] fur teeth (mantle, elbows, cuffs, hem, hood rim) and tapered ink creases
- [x] rig: 26 bones (jaw, gaze eyes, blinking lids)
- [x] 11 clips: idle walk run jump wave cheer dance sit throw board talk
- [x] accessories: headset, bandana, halo, LOFI jersey

## A2 More cosmetics for the wardrobe (M2–M5)
- [ ] beanie with pompom
- [ ] long scarf
- [ ] snow goggles pushed up on the hood
- [ ] sherpa backpack (nod to the Lofi merch)
- [ ] shades
- [ ] each one: own builder function, `accessory` tag, `outline` width, checked in the lineup shot

## A3 Variants
- [ ] eight fur swatches for the wardrobe (the data lives in the client)
- [ ] face tint per colour, yes or no (owner)

## A4 Game props
- [x] flake collectible (glowing ice crystal) for the town and the runner (in code: instanced octahedra)
- [x] snowboard (`art/scripts/build_board.py`): twin tip with sidecut and rocker, glowing cyan edge, banded top sheet
  with a snowflake, bindings with highbacks and straps. In game it sits under the feet bones in any pose, and its parts
  are baked to vertex colours (2 draw calls)
- [ ] snowball and splat
- [x] runner obstacles (in code, M3): ice spikes, log, crevasse crack, rolling snowball, slab arch, crystal canyon walls
- [ ] trophy (leaderboard art and Sui trophy image)

## A5 Bots
- [ ] presets: tint + accessories + name list

## A6 Animation polish and new clips
- [ ] jump: arms in a V at the peak, tucked legs
- [ ] throw follow-through
- [x] board stance turned sideways (M4): regular stance, knees bent over the bindings, arms out, head toward the nose
- [ ] new clips:
  - [x] hit/fall (M3)
  - [x] grab (M4): knees tucked, toe-edge grab, leading arm out (Snow Race air tricks)
  - [ ] victory
  - [ ] laugh
  - [ ] point
  - [ ] sit_floor
  - [ ] carve_left/right
  - [x] slide (runner, M3)
- [ ] idle variety for bots (look around, stretch)

## A7 Delivery
- [ ] real crowd LOD (≤4k tris: fewer segments, mitten hands, merged face)
- [ ] meshopt or Draco export with a matching client decoder
- [ ] budget check script (tris and size per GLB) run before every commit

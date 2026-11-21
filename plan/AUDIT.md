# Audit: what exists (2026-11-21)

## Art (`art/`)
- `scripts/ftlib.py`: shared Blender library for every asset:
  - palette and materials, `Builder` (spheres, tubes, cones, polytubes, tufts, text, mesh import)
  - `Probe` (ray-cast placement and weight inheritance), `Rig` (bones, posing, clip baking), GLB export
- `scripts/build_yeti.py`: yeti v3.
  - 7 body objects: body, fur, torso fur, skin, mask, face, ink.
  - 4 accessories: headset, bandana, halo, LOFI jersey.
  - 26 bones, including jaw, eyes and lids.
  - 11 clips: idle walk run jump wave cheer dance sit throw board talk.
- `scripts/render_yeti.py`: legacy Blender Workbench previews. The client screenshot tool replaces it.
- `out/yeti.glb` (809 KB, ~11.8k tris + ~5k accessories), `out/yeti_lod1.glb` (647 KB), `out/yeti.blend`.
- `refs/`: official Lofi art and crops. **Don't put these in a public repo** (brand art, rights unclear).

## Client (`client/`)
- Vite 8, three 0.187, Playwright (drives the installed Edge, no browser download).
- `src/toon.js` has the cel shading:
  - 3-step ramp, fur breakup, cyan rim.
  - Inverted-hull ink outlines that follow skinning, with comic line weight.
  - Fur tint.
- `src/lighting.js` has the day/night light rigs. `src/viewer.js` has the viewer:
  - views and clips
  - `acc`, `fur`, `lineup`, `moves` and `snow` options
- `tools/shot.mjs` makes headless screenshots and contact sheets in about 6–8 s. `tools/sync-art.mjs` copies the models.
- Scripts: `npm run dev`, `npm run viewer`, `npm run shot`, `npm run sync-art`.

## Not started
Git repo, game app shell, controller, town, server, wallet, Move package, games, UI, audio, deploys, video.

## Known issues to carry
- The jump's peak pose (hands meeting overhead) looks balletic. Throw and board are first-pass animations.
- `yeti_lod1.glb` is still heavy for crowds (~9.7k tris). It needs a real low-detail version (A7).
- Compression: GLBs aren't meshopt/Draco compressed yet (A7, B7).
- The LOFI print uses Blender's default font. A brand font needs its font file.
- Coloured variants keep the blue face. Face tints are an open option (A3).
- Ink outline width is in world units, so distant characters get hairline outlines. Scale with distance (B2).
- Deployer key for the Move package: generate a new one, keep it out of git (E6). No wallet was ever on the dev PC.

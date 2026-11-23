# Lane H: refine (runs alongside the other lanes)

## Parts

- [ ] **H1 Plaza frame rate (do before lane E).**
  - **The problem:** the plaza is about 824 draw calls (AUDIT section 4).
  - **Merge:** combine the static village batches per area (a few big chunks per material instead of one per building).
  - **Signs:** put the text signs in one texture.
  - **Shadows:** only from things near the camera.
  - **Target:** under 450 draw calls in the plaza, with no visible change.
- [ ] **H2 Vehicle radio.** On a vehicle, R cycles three stations made from the game's own synth music:
  - lofi;
  - folk jig;
  - "Flurry FM" (NPC news lines as subtitles, with jingles).
- [ ] **H3 Camera.**
  - Smoother pull-in when a wall gets in the way.
  - Mouse sensitivity and invert settings.
  - A cinematic vehicle cam (lane B4).
- [ ] **H4 Animation pass.**
  - Run start and stop.
  - Turning on the spot.
  - Heavier landings.
  - Idle variations (look around, stretch, shiver when cold).
  - Smoother getting on and off vehicles.
- [ ] **H5 Sound pass.**
  - Footsteps by surface (snow, road, wood, ice).
  - Engine pitch by speed.
  - Vehicles passing you get louder then fade.
  - A Patrol siren, birds by day and owls at night.
- [ ] **H6 Save what you carry.** Wilds items and carried logs are lost on reload; keep them in the ledger (an items
  table).
- [ ] **H7 Known gaps from R1 to R8.**
  - A host NPC at the ski lodge.
  - Organisation standing.
  - The second sled style (lane B6).
  - Rooms inside bigger igloos.
  - Snow Patrol bounties (lane D5).
- [ ] **H8 Settings menu.**
  - Graphics level (the auto-quality rungs, chosen by hand).
  - Volume.
  - Keys.
  - Mouse.

## Checks

- Draw-call counts at the same six spots as the R9 audit, before and after.
- The server tests stay green throughout.

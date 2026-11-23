# The GTA pass (plan only)

The owner's brief (word for word in BRIEF.md):
- fix the floating buildings;
- fix riders spinning on vehicles;
- add a health bar;
- refine a lot of things;
- add what makes Flurry Town play more like GTA.

**Planning only: no code until the owner says go.** AUDIT.md lists what exists and what was measured. CHECKLIST.md tracks every
part. Each lane has its own file.

## Ground rules (carried over)

- **Family-friendly, cartoon mischief.** No guns, no blood, nobody dies. You get knocked out (not killed) and caught (not
  arrested at gunpoint).
- **GTA's loop, our own game.** Free roam, driving, heat and chases, missions, side jobs, collectibles and stunts are the
  inspiration. Every name, character, map, UI and look is ours; nothing is copied from GTA.
- **Flakes** come from missions, jobs and games (and Wilds loot, agreed in R8). Fines and repairs spend Flakes.
- **Real-time clock** per player; PC only; the server decides anything that pays or hurts.
- **Pushing and deploying** still need the owner's OK each time.

## Lanes

| Lane | What | Needs | Size |
|---|---|---|---|
| [A Ground](lane-a-ground.md) | Nothing floats: terrain pads, every piece on its own ground, a float check | nothing | S |
| [B Vehicles](lane-b-vehicles.md) | Steering without the spin, handbrake drifts, vehicle health, new rides | nothing | M |
| [C Health and HUD](lane-c-health-hud.md) | A health bar (and padding), Warmth as the cold meter, a GTA-style HUD cluster, knockout screen | nothing | M |
| [G Gear and scuffles](lane-g-gear.md) | Gear wheel, aiming with lock-on, melee, dodge, hit reactions | C | M |
| [D Heat and the Snow Patrol](lane-d-heat.md) | Heat stars for mischief, Patrol chases, losing them, getting caught | C, B | L |
| [E Streets](lane-e-streets.md) | Traffic, pedestrians who react, borrowing vehicles, the snow bus, the garage | B, D | L |
| [F Missions](lane-f-missions.md) | Mission framework, story arcs, the phone, side jobs, collectibles, stunt jumps, big map and GPS | C, D, E | L |
| [H Refine](lane-h-refine.md) | Frame rate, radio, camera, animation, sound, saving items, known gaps | runs alongside | M |

## Order

1. **A and B first.** They're the bugs the owner sees now, both small and self-contained.
2. **C.** Health underpins everything after it.
3. **G**, then **D**: you need ways to scuffle before the Patrol has something to chase you for.
4. **E**, then **F**: traffic and borrowing feed the missions.
5. **H** alongside, a slice per step. H1 (plaza frame rate) goes before E adds traffic.

## Contracts between lanes (agree before building)

- **Damage and healing (C), one entry point on the server.**
  - `hurt(p, n, { by, kind })` takes every source: foes, vehicle hits, falls, crashes, freezing.
  - `heal(p, n, why)` for food, the clinic and sleep.
  - The R8 `knockout()` pipeline stays (wake at the clinic or at your campfire).
  - Client messages: `{ t: 'hp', hp, pad, hit?, by? }` for health and padding; `{ t: 'warmth', w }` stays, for the cold only.
- **Heat (D).**
  - `addHeat(p, n, why)` on the server, only when the mischief is seen.
  - `{ t: 'heat', stars, why, search: { x, z, r } }` to the client.
  - Patrol units are server NPCs (ids 5000 and up), like the Wilds foes.
- **Vehicles (B and E).**
  - `{ t: 'vehhp', id, hp }` for damage, and a `broken` state that respawns the vehicle at its home or garage.
  - Town vehicles (borrowable) are told apart from players' own (locked) by `owner`.
- **Missions (F).**
  - Data in `shared/missions.js`; the server tracks each player's step.
  - The client gets one `{ t: 'mission', id, step, text, blips }` and draws the objective line, blips and the route.
- **Blips.** One list (missions, shops, waypoint, Patrol search circle) feeds the minimap and the big map.
- **HUD slots (C5).**
  - Bottom left: minimap with Health, Padding and Warmth.
  - Top right: Flakes, heat stars, clock and weather.
  - Bottom centre: the objective line, with prompts above it.

## Defaults I've picked (the owner can change any)

1. **Health and Warmth split** into two bars. Health is the knockout meter. Warmth is the cold, and at zero it drains
   Health slowly.
2. **Padding**, a padded vest from the outfitters, is the armour bar.
3. **Heat** goes up to 5 snowflake stars. The **Snow Patrol** chases, and getting **caught** means a Flakes fine and 30
   seconds in "the Cooler".
4. **Borrowing** a townsfolk's vehicle is allowed (they grumble; +1 heat if seen). Players' own vehicles stay locked.
5. **Keys:**
   - Tab: gear wheel.
   - Right mouse: aim.
   - G and 6: throw.
   - Q: shove.
   - Ctrl: dodge.
   - Space on a vehicle: handbrake.
   - N: big map (M stays mute).
6. **Minimap** moves to the bottom left, inside the HUD cluster.

## Conflicts with earlier decisions

- **R8 made Warmth the health bar.** Default 1 splits them. Every R8 hit becomes Health damage, and Toasty halves the
  cold, not the hits.
- **R5 locked every vehicle to its owner.** Players' vehicles stay locked; only town vehicles can be borrowed.
- **The minimap moves** from the bottom right.
- **Space is jump on foot** and becomes the handbrake on a vehicle (no clash: you can't jump while riding).

## Open questions for the owner

1. Split Health and Warmth (default), or one bar called Health?
2. Is a wanted level with a cartoon Snow Patrol and "the Cooler" OK for the family-friendly brief?
3. Is borrowing townsfolk's vehicles OK?
4. Which story arcs first? Default: the Grumble Gang, the Snow Patrol rookie, and the Lucky Igloo caper.
5. A phone ("Frostphone") for contacts, missions and the map: yes or no? Default yes, kept small.
6. Do new Flakes sources (missions, side jobs) share the 600-a-day cap, or get their own?

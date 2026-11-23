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
| [I Belongings](lane-i-belongings.md) | Town vehicles beside their owners' homes, buy-and-ride, the world remembers where you left things | B | M |
| [C Health and HUD](lane-c-health-hud.md) | A health bar (and padding), Warmth as the cold meter, a GTA-style HUD cluster, knockout screen | nothing | M |
| [G Gear and scuffles](lane-g-gear.md) | Gear wheel, aiming with lock-on, melee, dodge, hit reactions | C | M |
| [D Heat and the Snow Patrol](lane-d-heat.md) | Heat stars for mischief, Patrol chases, losing them, getting caught | C, B | L |
| [E Streets](lane-e-streets.md) | Traffic, pedestrians who react, borrowing a ride by asking, the snow bus, the garage | B, D | L |
| [F Missions](lane-f-missions.md) | Mission framework, story arcs, the phone, side jobs, collectibles, stunt jumps, big map and GPS | C, D, E | L |
| [H Refine](lane-h-refine.md) | Frame rate, radio, camera, animation, sound, saving items, known gaps | runs alongside | M |

## Order

1. **A and B first.** They're the bugs the owner sees now, both small and self-contained.
2. **I** next: vehicles at home, buy-and-ride, and saving where things are. Traffic and borrowing (lane E) build on it.
3. **C.** Health underpins everything after it.
4. **G**, then **D**: you need ways to scuffle before the Patrol has something to chase you for.
5. **E**, then **F**: traffic and borrowing feed the missions.
6. **H** alongside, a slice per step. H1 (plaza frame rate) goes before E adds traffic.

## Contracts between lanes (agree before building)

- **Damage and healing (C), one entry point on the server.**
  - `hurt(p, n, { by, kind })` takes every source: foes, vehicle hits, falls, crashes, freezing.
  - `heal(p, n, why)` for food, the clinic and sleep.
  - The R8 `knockout()` pipeline stays (wake at the clinic or at your campfire).
  - Client messages: `{ t: 'hp', hp, pad, hit?, by? }` for health and padding; `{ t: 'warmth', w }` stays, for the cold only.
- **Heat (D).**
  - `addHeat(p, n, why)` on the server, only when the mischief is seen.
  - `{ t: 'heat', stars, why, search: { x, z, r } }` to the client.
  - Patrol units are server NPCs (ids 7000 and up), like the Wilds foes. Owned vehicles get stable ids from their owner
    (lane I6), so the old 5000 range is free of clashes.
- **Vehicles (B and E).**
  - `{ t: 'vehhp', id, hp }` for damage, and a `broken` state that respawns the vehicle at its home or garage.
  - Every vehicle has an owner: a townsfolk (borrow by asking) or a player (locked). Town vehicles have a home spot
    beside their owner's house.
- **Belongings (I).** One `belongings` table in the ledger for anything a player owns that has a place in the world.
  Every lane that adds such a thing saves it there.
- **Missions (F).**
  - Data in `shared/missions.js`; the server tracks each player's step.
  - The client gets one `{ t: 'mission', id, step, text, blips }` and draws the objective line, blips and the route.
- **Blips.** One list (missions, shops, waypoint, Patrol search circle) feeds the minimap and the big map.
- **HUD slots (C5).**
  - Bottom left: minimap with Health, Padding and Warmth.
  - Top right: Flakes, heat stars, clock and weather.
  - Bottom centre: the objective line, with prompts above it.

## Decisions (the owner, 2026-11-23)

1. **Health and Warmth are two bars** (the owner left it to me). Health is the knockout meter. Warmth is the cold, and
   at zero it drains Health slowly.
2. **Heat, the Snow Patrol and the Cooler: yes.** Up to 5 snowflake stars. Getting caught costs a Flakes fine and 30
   seconds in the Cooler.
3. **Borrowing a ride: yes, but only by asking.** You walk up, talk to the townsfolk and ask. There's no taking a
   vehicle without asking. Whether they say yes depends on how you've treated them (lane E3). Players' own vehicles
   stay locked.
4. **Story arcs: my pick.** The Grumble Gang, the Snow Patrol rookie, and the Snowglobe Rescue (lane F2).
5. **Phone: yes** (the Frostphone, lane F3).
6. **Missions and side jobs get their own daily cap**, separate from the 600 for games and NPC jobs.

## The Flakes rule (the owner's words: "i dont want them to get flakes without earning it or doing something bad for it")

- **Flakes are only ever earned by real effort:** finishing a mission, doing a side job's work, winning or placing in a
  game, an NPC job, beating Wilds foes. Nothing pays just for showing up, waiting, or repeating something trivial.
- **Mischief never pays.** Snowballing or shoving townsfolk, earning heat, running from the Patrol, borrowing a ride:
  none of it gives Flakes, ever. No mission pays you to do something bad. (That's why the Lucky Igloo "caper" became a
  rescue.) Getting caught costs Flakes.
- **The server checks the work** before paying. A taxi fare needs the real distance driven with the passenger aboard. A
  delivery needs the parcel picked up and dropped off. A bounty needs the foe beaten by you.
- **Story missions pay once.** Replaying one is for fun, with no pay.
- **Side jobs get their own daily cap** (default 400 Flakes a day, separate from the 600). Each job pays a little less
  each time you repeat it on the same day, so a mix of jobs pays best.
- **No other way in.** The phone only shows your balance; Flakes can't be bought or passed between players (as now).

## Defaults I've picked (the owner can change any)

1. **Padding**, a padded vest from the outfitters, is the armour bar.
2. **Keys:**
   - Tab: gear wheel.
   - Right mouse: aim.
   - G and 6: throw.
   - Q: shove.
   - Ctrl: dodge.
   - Space on a vehicle: handbrake.
   - N: big map (M stays mute).
   - Up arrow: phone.
3. **Minimap** moves to the bottom left, inside the HUD cluster.
4. **Side-job cap:** 400 Flakes a day.

## Conflicts with earlier decisions

- **R8 made Warmth the health bar.** Decision 1 splits them. Every R8 hit becomes Health damage, and Toasty halves the
  cold, not the hits.
- **R5 locked every vehicle to its owner.** Players' vehicles stay locked; town vehicles can be borrowed by asking.
- **R5 parked your vehicles by your igloo or the inn** each visit. Now they stay where you left them (lane I3).
- **The minimap moves** from the bottom right.
- **Space is jump on foot** and becomes the handbrake on a vehicle (no clash: you can't jump while riding).

## Open questions

None right now. New ones go here as the lanes are built.

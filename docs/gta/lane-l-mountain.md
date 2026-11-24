# Lane L: Mount Frosty, upgraded

**The owner's brief (2026-11-23):**
- gliding with a glider from the mountain top;
- the mountain games upgraded a lot;
- NPCs who work there, guide and direct;
- the cabins accessible;
- shops on the mountain top;
- and more.

## What's there now (audited, R7)

- **Getting up and down:** a chairlift (base and top stations) and two courses, Frosty Descent (with an Avalanche mode)
  and Downhill.
- **Rides:** your own board or skis, or a lent board.
- **Runs:** ghosts, medals and pay.
- **Buildings:** the Ski Lodge, the Finish Tower with its clock board, the Summit Hut and the start gate. None can be
  entered.
- **People:** nobody works on the mountain. There's no host at the lodge (a known gap).

## Parts

- [ ] **L1 Mountain staff, with routines** (they come to work in the morning, local time, and go home at night):

  | Who | Where | What they do |
  |---|---|---|
  | Lift operators (2) | Base and top stations | Greet you, help you on ("Bar down!"), close the lift in a blizzard |
  | The starter | The start gate | Counts you down, announces records over a speaker |
  | Ski instructor | By the lodge | Lessons that teach boarding and skiing (the tutorial) |
  | Mountain guide | Around the slopes | Gives directions, walks you to hidden spots and viewpoints |
  | Ski patrol (2) | On the slopes | After a big wipeout, they come and sled you to the lodge (a cute rescue) |
  | Lodge staff | The lodge | A chef at the café, a clerk at the rental desk |
  | Summit shopkeeper | The Summit Hut | Runs the shop |
  | Glider instructor | The summit launch | Lessons, and keeps the launch safe |

  They all give directions when asked ("Where's the halfpipe?" sets a route, lane J4).
- [ ] **L2 Walk-in cabins** (the R2 interior system, extended).

  The Ski Lodge:
  - a café counter (food heals, lane C2);
  - a fireplace to sit at and warm up;
  - the rental desk (boards, skis, gliders);
  - a trophy wall with today's best times on every course;
  - lockers for your gear (lane I);
  - a big trail map.

  The Summit Hut:
  - a small café;
  - the souvenir shop (L3);
  - a viewpoint with a telescope that zooms across the whole valley (spot Golden Flakes and friends);
  - the door out to the glider launch.
- [ ] **L3 Shops on the mountain.**

  | Shop | Sells |
  |---|---|
  | Summit Shop | Hot cocoa and snacks (healing); goggles, hats, gloves; board wax (a small speed upgrade for a day); glider rental and purchase; postcards (a collection) |
  | Base rental hut | Board, ski and sled rental by the hour |

- [ ] **L4 Gliding.**
  - **Taking off:** rent or buy a glider (a cartoon fabric wing). Run down the summit's launch ramp and you're off.
  - **Flying:**
    - **Turn** by banking (A/D).
    - **Pitch** with W/S: nose down to speed up, nose up to slow down. Too slow and you stall: a wobble and a drop.
    - **Lift:** it sinks slowly all the time. Rising air keeps you up:
      - **thermals** over sunny slopes, shown by circling birds and swirling sparkles;
      - **ridge lift** along the mountain's windward face;
      - **wind** from the weather system: a tailwind carries you, a blizzard grounds the gliders.
  - **Landing:**
    - **Targets:** a bullseye at the lodge, the plaza in town, the frozen lake, the Ridge. A softer landing nearer the
      middle scores better.
    - **A bad landing** is a tumble in the snow (a little Health, lane C).
  - **Challenges:**
    - **Sky Slalom:** rings in the air, against the clock.
    - **Longest glide.**
    - **Land in the plaza.**
  - **Lessons:** the instructor's lesson is the tutorial.
  - **Why it matters:** flying over the whole valley is the best shot in the demo video.
- [ ] **L5 More to ride.**

  | Run | What it is |
  |---|---|
  | Terrain park | Kickers, rails, boxes and a halfpipe. Trick scoring (spins, grabs, flips, combos) and a "Big Air" contest |
  | Slalom | Tight gates, short and sharp |
  | Boardercross | Race NPC riders (and live players and ghosts) on a banked course with jumps |
  | Ski jump | Distance plus style marks from NPC judges in a little tower |
  | Night run | Lit with torches; only after dark, local time |
  | Freeride | Off-piste lines with hidden spots (Golden Flakes, a secret cave) |
  | Sledding hill | Tubes and sleds for everyone, no skill needed, by the lodge |

  **Events:** "First Tracks" at sunrise local time (the first run of the day is worth extra medal points), and a weekly
  Mountain Cup across all courses with a leaderboard.
- [ ] **L6 Mountain jobs for players** (lane M rules: real work, checked by the server).

  | Job | What you do |
  |---|---|
  | Lift attendant | Help NPC skiers onto the chairs: a timing game |
  | Piste groomer | Drive the snowcat (a new vehicle) to groom the runs |
  | Ski patrol rescue | Find crashed NPC skiers and sled them down |
  | Mountain guide | Lead a group of NPC tourists to three viewpoints without losing anyone |
  | Avalanche control | At dawn, knock down risky snow with snowballs at marked spots |

- [ ] **L7 Getting about.**
  - Chairs seat two (ride up with a friend).
  - A second, smaller lift to the peak for the glider launch and the freeride lines.
  - Signposts and trail maps at every junction.
  - The guide's directions (L1).
- [ ] **L8 Floor work.** Every new building gets terrain pads (lane A); new runs keep clear of the old ones (`onRuns`).

## Files

shared/mountain.js (staff, runs, shops, glider zones), client/src/game/mountain.js, runs.js, a new glider.js,
client/src/game/interior.js (lodge and hut rooms), shared/townsfolk.js (mountain staff routines), server/src/town.js
(staff, jobs, events), server/src/ledger.js (new courses' bests, glide records).

## Checks

- Each new course has a bot run and a server-checked result (like R7's runs test).
- Gliding: a bot flies the Sky Slalom; thermals measurably extend a glide.
- Staff are at their posts by day and gone at night (routines test).
- Screenshots of the lodge and hut interiors.

## Status (2026-11-24): L1 to L4 built and checked; L5 to L8 next, after lane Q

- **L1 The staff** (shared/townsfolk.js, server/src/npcs.js, shared/mountain.js POSTS). They live in the Ski Lodge and
  the Summit Hut, are at their posts from six till half past eight, and go in at night:
  - Chip, at the bottom of the chairlift;
  - Tilly, at the top;
  - Coach Powder's ski school;
  - Ridge the guide, by the trail map;
  - Medic Mitts of the ski patrol, by the Finish Tower;
  - Chef Fondue, at the lodge door;
  - Peaks, at the Summit Shop;
  - Captain Gale, at the glider launch;
  - Starter Flagg, a snowman behind the start gate.

  **Directions:** every townsfolk now answers "Can you point me somewhere?" with the six places nearest them (or the
  big map), and sets the route.
- **L2 Walk-in Ski Lodge and Summit Hut** (client/src/game/interior.js: a timber room on the igloo's round footprint).
  - **The lodge:** a stone fireplace with two armchairs, Chef Fondue's café counter, the rental desk with boards on the
    wall, a table, today's best times on the courses, and a hand-drawn trail map.
  - **The hut:** the Summit Shop's counter and shelves, a stove, an armchair, the trail map, and a sign to the launch.
  - **The hut has turned round:** its door faced the world's back edge, and now faces the start gate.
  - *Not yet:* the telescope, and lockers.
- **L3 Shops:**
  - **The lodge café:** cocoa, pancakes, fondue, chili.
  - **The rental desk:** a pro board or skis for an hour, a glider for half an hour.
  - **The Summit Shop:** cocoa, trail mix, board wax (3% quicker runs for four hours), glider rental, and a glider of
    your own (400 Flakes).
  - **Lasting:** rentals last through a reconnect while the town is up.
  - *Not yet:* the base rental hut as its own building (the lodge's desk does the job), goggles and hats, postcards.
- **L4 Gliding** (shared/glider.js, client/src/game/glider.js, server/src/glide.js).
  - **The ramp:** off the crest just west of the lift's top station, inside the 300 m world (it first went on the far
    crest, out of reach).
  - **The flying:**
    - bank with A/D, dive with W, slow with S;
    - stalls;
    - thermals (with birds circling over them) and ridge lift along the south face;
    - the cloud base at 215 m;
    - the valley's edge turns you back.
  - **Landing:**
    - a soft landing, or a tumble (Health);
    - trees and roofs are crashes;
    - four bullseye targets (the Ski Lodge, the plaza, the Frozen Lake, the Ridge) pay 12, 7 or 4 Flakes.
  - **The Sky Slalom:** nine rings down the valley's west side to the plaza. Gold under 30 s pays 25 Flakes.
  - **What the server checks:**
    - you have a glider (your own or rented);
    - you launch at the ramp;
    - no flying in a blizzard;
    - a speed allowance while flying;
    - the rings by your track on the map, in order;
    - targets where it last saw you;
    - the pay goes through the daily cap.
  - **Others see you in the air,** wing and all.
  - **A flight hands-off** from the top lasts about two minutes; a dive brings you down in about thirty seconds.
- **Checks:**
  - server/test/glide.mjs (16 checks: the staff at work, renting, waxing, launching, a cheat's jump ignored, a Gold
    slalom and a bullseye, a hard landing);
  - the npc test counts Starter Flagg;
  - headless Edge: the ramp, the hut, both rooms, a flight through the first rings, a dive, a hands-off flight to a
    soft landing.
- **Fixed along the way:** the launch and the hut's door were past the edge of the walkable world. Lane Q replaces that
  edge with the endless ice.

## Status (2026-11-24, later): L5 and L7 started

- **The Slalom:** nine tight gates down the east flank (173 m, a 134 m drop, the target time is 11 s).
  - **Where:** its own start arch at the top, reached by a walk east along the crest from the summit, and a finish
    banner at the bottom.
  - **The rules:** server-checked like the other runs, at half pay (it's a fifth of the descent's length).
  - **Maps:** its line on the minimap and the trail maps, and "Slalom start" on the big map.
- **The Night Run:** after dark, the start gate offers Frosty Descent by torchlight. Torches line the descent all
  the way down, and their flames glow at night.
- **Signposts (L7):**
  - **At the summit:** the start gate, the Summit Hut, the glider launch, the Slalom, the chairlift down.
  - **At the foot of the lift:** the chairlift, the Ski Lodge, the Finish Tower, the village.
  - **At the slalom start:** the way back to the summit.
- **Every run's pay can be scaled per course** (`pay` in COURSES).
- **Not checked in the game yet:** the dev servers were stopped by the system (low memory).
- **Still to do:**
  - **L5:** a sledding hill (the slope by the lift is too steep: it wants a gentler spot), the ski jump, the terrain park,
    boardercross, freeride and hidden spots, First Tracks and the Mountain Cup.
  - **L6:** mountain jobs, after lane M's shift-job framework (issue #6).
  - **L7:** two-seat chairs.

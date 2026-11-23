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

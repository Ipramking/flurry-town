# Lane N: the Frozen Lake, the rink and Ice Brawl

**The owner's brief (2026-11-23):** an ice skating competition, with ice fighting.

The Frozen Lake (shared/worldmap.js `LAKE`: centre 115, 150, radius 58 m, south-east of the village) becomes the second
big destination after the mountain. It has a proper rink, skating you can learn and get good at, competitions with
judges and crowds, and Ice Brawl: a slippery, silly, family-friendly fight to knock everyone off the ice.

## The place

- [ ] **N1 Frostbite Rink.**
  - **The rink:** an oval about 60 × 30 m on the lake's east half, clear of the fish huts on the west shore. It has low
    boards round it, painted lines, and a centre circle with a yeti-paw logo.
  - **Around it:**
    - stands on the east shore for NPC fans and players;
    - a judges' table;
    - a big scoreboard;
    - string lights and floodlights for night;
    - a skate rental hut;
    - a cocoa cart (healing, lane C2);
    - benches to lace up.
  - **Safety:**
    - **Move bandit camp 3.** It's at 170, 196, only about 14 m off the north-east shore, so its bandits would chase
      skaters. Move it to about 230, 120.
    - **No foes on the ice.** The lake joins the village as a place foes never enter.
  - **Pads:** the shore buildings get terrain pads (lane A).
- [ ] **N2 Rink staff** (routines by the local clock, like lane M):

  | Who | What they do |
  |---|---|
  | Rink manager | Runs the events and the schedule board |
  | Coach Glide | Lessons (the skating tutorial) and practice drills |
  | Three judges | Hold up score cards, with personalities: one generous, one strict, one who only cares about style |
  | DJ | Picks the music for programs and Brawl nights |
  | Cocoa vendor | Runs the cart |
  | Ice polisher driver | Resurfaces the ice between events; players can take the job, see N9 |

## Skating

- [ ] **N3 Skating that feels good.** Put on skates (rented, or your own) on the ice.
  - **Moving:** you glide with momentum. Strides push you on (tap W in rhythm for speed; a good rhythm pushes harder).
    You carve to turn.
  - **Stopping:** a hockey stop throws a spray of ice (S plus a direction).
  - **Backwards:** skate backwards (hold S while moving).
  - **Moves:**
    - **Jumps:** Space, with spins in the air while you hold A or D. A clean landing needs your edge lined up, or you
      tumble.
    - **Spins on the spot:** hold Q.
    - **Spirals:** a glide on one leg, holding E.
    - **Footwork:** quick left-right sequences.
  - **Our own move names:** Flurry Spin, Yeti Loop, Double Snowflake, the Belly Glide, the Aurora Twirl.
  - **Off the rink:** the whole frozen lake is skateable for free roam, with the crack-free zone marked.
- [ ] **N4 Skates as gear.**

  | Skates | Stats | How you get them |
  |---|---|---|
  | Rental | Basic | The rental hut |
  | Club | Better speed | Shop, with Flakes |
  | Pro | Better spins | Shop, with Flakes |
  | Golden | Best | Win the Frost Cup |

  Your own skates are saved with your things (lane I).

## Competitions

- [ ] **N5 Figure skating: "Frost Cup Artistic".**
  - **A 90-second program to music** (the game's own synth tracks: waltz, lofi, jig).
  - **Elements:** perform at least one jump, one spin, one spiral and one footwork sequence. Rhythm cues on screen
    reward doing them on the beat.
  - **Scoring:**
    - **Technical:** difficulty and clean landings.
    - **Artistry:** timing to the music, flow (no stops), using the whole rink, and variety.
  - **The judges** hold up cards one by one, with a reaction each. The crowd's cheer meter (N8) adds a little.
  - **When:** practice any time; the contest runs at set local times (afternoon and evening).
- [ ] **N6 Speed skating.**
  - Oval races of 2 and 5 laps against NPC racers, live players and ghosts.
  - Draft behind someone to save energy. Watch out for the tight turns.
  - Medals, records and pay (README, the Flakes rule: paid for placing, checked by the server).
- [ ] **N7 Ice Brawl (the ice fight).**
  - **The goal:** last yeti standing on the ice. Knock everyone else out of the ring into the snowbanks (a cartoon
    "ring-out"). Nobody's hurt; they pop back up in the stands, shivering and cheering.
  - **Moves:**
    - **Shove:** Q, a quick push.
    - **Belly Slide charge:** hold then release; a big hit, but you slide on past if you miss.
    - **Spin Attack:** spin to bounce off anyone who touches you.
    - **Brace:** hold S to dig in your edges and resist a shove.
  - **Momentum is everything.** The ice makes every hit send you skidding, so position and timing win.
  - **Power-ups on the ice:**

    | Power-up | Effect |
    |---|---|
    | Grip boots | You barely slide |
    | Super wax | You fly |
    | Frost Puff | Freezes a rival for a moment |
    | Snowball | A ranged bump |
    | Big Mittens | Your shoves hit twice as hard |

  - **The arena shrinks:** cracks spread from the edges as the round goes on. Cracked ice gives way with a splash, and
    you pop out on the bank, shivering.
  - **Modes:** free-for-all (up to 8), 2v2 teams, and "King of the Floe" (hold the centre).
  - **Brawl Night:** every evening, local time. A bracket tournament with the DJ, lights and an NPC commentator, with
    spectators cheering in the stands.
  - **Reuses** the sumo game's knock-out logic (client/src/games/sumo.js), with skating momentum.
  - **Pay:** only for placing in Brawl Night or the Frost Cup, checked by the server.
- [ ] **N8 Spectators matter.**
  - Players in the stands cheer with emotes, which fills a crowd "hype" meter. Hype adds a small bonus to performers'
    artistry and to the commentator's excitement.
  - Spectators can't bet anything: no betting, ever.
  - The stands have a live camera view of the action.
- [ ] **N9 More on the ice.**

  | Activity | What it is |
  |---|---|
  | Curling: "Stone Slide" | Slide a stone at the target while teammates sweep (a quick rhythm game). 2v2. Calm, social, great for parties. |
  | Snow Puck | 3v3 mini hockey with a snowball puck, quick 3-minute matches |
  | Pairs ice dance | With a friend: mirror each other's moves in time for a pairs score |
  | Ice polisher job | Drive the resurfacing machine in neat stripes between events (lane M) |
  | Ice yacht | A little sail sled that runs on wind across the open lake, with a regatta round buoys |
  | Aurora skate party | On aurora nights, the rink lights go low, music plays, and everyone skates under the sky |

- [ ] **N10 Lake and fishing together.** The fish huts stay on the quiet west shore (ice fishing, IDEAS). The rink takes
  the east; skaters and fishers share the lake.

## Files

shared/lake.js (new: the rink, staff, events, scoring, power-ups), client/src/game/skates.js (new: skating physics on the
existing Player), client/src/games/brawl.js (new; reuses sumo.js), client/src/games/figure.js (new), shared/wilds.js
(move bandit camp 3), shared/worldmap.js (pads, the lake as a safe zone), server/src/town.js (events, brackets, results,
pay).

## Checks

- A skating physics bot: strides, turns, a stop, a clean jump.
- Brawl: a bot bracket runs to a winner, with ring-outs counted by the server.
- Figure: a scripted program scores the same every time (deterministic judges, plus small seeded personality swings).
- No foes ever enter the lake (a wilds test).

## Status (2026-11-24): N1, N3, N5 and N7 built, N2 in part

- **N1 Frostbite Rink** (shared/lake.js, client/src/game/rink.js).
  - **The rink:** an oval on the lake's east half (30 × 60 m) with painted lines and a yeti-paw centre circle, inside
    low boards with gates west and east.
  - **Round it:** the stands on the east shore, the judges' table by the east gate, a scoreboard over the north end,
    four floodlights that glow at night, the skate rental hut and a cocoa cart (on level pads).
  - **Safety:** bandit camp 3 moved from the shore to 250, 175. Foes never go onto the lake or near its shore, and
    never chase anyone there (the server pushes them back out).
  - **The big map:** the rink, the rental hut, the cocoa cart and the stands are on it.
  - **The glider's Frozen Lake target** moved to open ice south-west of the rink.
  - **Not yet:** the cocoa cart's menu, string lights, the rink staff (N2).
- **N3 Skating** (client/src/game/skates.js).
  - **Skates:** borrow a pair at the rental hut (free).
  - **The moves:**
    - W strides, harder when tapped in rhythm;
    - A/D carve, tighter when slow;
    - S is a hockey stop with a spray of ice, or skating backwards when slow;
    - Space jumps, and A/D spin you in the air. Whole turns land clean (Flurry Spin, Yeti Loop, Double Snowflake);
      anything else is a tumble.
    - hold Q to spin on the spot.
  - **The boards** bounce you back.
  - **Everyone sees** the skating stride.
  - **Checked offline:** 6.5 m/s from standing in 2.5 s, carving, a stop from 6 to 0.6 m/s, a half-turn jump that
    tumbles.
  - **Not yet:** skate tiers to buy (N4), crack-free zone markings.
- **Next:**
  - N7 Ice Brawl: a new arena mode on top of Ice Sumo's physics, with the belly-slide charge, the spin attack, power-ups
    and a shrinking circle.
  - Then N5 the Frost Cup, N2 the staff, and N6 speed skating.
- **N7 Ice Brawl: built and checked** (server/test/brawl.mjs: 11 checks, all passing; played in a headless browser).
  - **The files:** shared/brawl.js, an arena mode `brawl` in server/src/arena.js, and the Ice Sumo client given a
    `brawl` variant.
  - **The moves:** shove, brace, the Belly Slide (hold F to wind up, let go to launch; a big hit, but you slide on past
    if you miss) and the Spin (E: bounces anyone who touches you).
  - **Power-ups** turn up on the ice: Big Mittens, Super Wax, Grip Boots, Frost Puff (freezes the nearest rival).
  - **The circle** cracks and shrinks; off the edge and you're out. Last yeti standing wins; places are paid as Ice
    Sumo's are.
  - **The look:** the circle sits in the rink, with the outer ice, the boards, a crowd bobbing in the stands and
    floodlights.
  - **Where to play:** from the rink's west gate (E), or the Games Hall.
  - **Checked so far:** 20 simulated bot rounds (19 with a winner, 55 to 94 s each; every move and power-up used).
  - **Checked on the server:** a brawl room, bots filling it, the stick, the Belly Slide, the Spin, the shove, power-ups,
    sliding out, and places at the end.
- **N5 The Frost Cup: built and checked** (server/test/figure.mjs: 7 checks, all passing; a whole program skated in a
  headless browser, and clean single jumps landed after the jump tuning).
  - **Where:** on skates, press E at the judges' table. You start in the middle of the rink and skate a one-minute
    program to the beat of the town's music (shared/figure.js, client/src/game/frostcup.js).
  - **The elements:**
    - jumps: Space, then A/D to spin in the air. Whole turns land clean. A faster skater jumps higher, so a double
      fits at full speed.
    - the spin: hold Q;
    - the spiral: hold Shift at speed;
    - footwork: quick A/D.
    - Each one started on the beat scores more; a fall costs 1.5.
  - **The judges:** three snowmen hold up their cards one by one, each with a reaction: Judge Ivy (generous), Judge
    Frostbite (strict) and Judge Velour (only cares about style). The cards come from the technical score, the
    artistry (timing, flow, using the whole rink, variety) and the run's own seed.
  - **The Flakes rule:** the server
    - scores the elements again itself;
    - refuses a program that ends early, or one a minute couldn't hold;
    - counts artistry as 10 at most;
    - pays by the total: 15, 10, 6 or 3 Flakes, double for the day's first.
  - **Not yet:**
    - the 90-second program and a choice of tracks (waltz, lofi, jig);
    - contests at set local times;
    - the crowd's cheer meter (N8);
    - a double jump checked in the browser.
- **N2 Rink staff: built in part** (shared/lake.js RINK_POSTS and JUDGE_SEATS, shared/townsfolk.js, server/src/npcs.js;
  the npc, routines and walkers tests pass).
  - **Four yetis** stay at the Snowdrift Inn and walk over to the lake each morning: Coach Glide (on the ice by the
    west gate), Manager Blades (under the scoreboard), DJ Drift (by the stands) and Mugsy (at the cocoa cart).
  - **The three judges** are snowmen who keep their seats behind the judges' table.
  - **Not yet:**
    - Coach Glide's lessons and drills;
    - the manager's schedule board;
    - the DJ choosing the music;
    - the ice polisher (N9).
- **Next:** N6 speed skating. Then the coach's lessons (N2), skate tiers (N4), the crowd (N8) and the extras (N9).

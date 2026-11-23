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

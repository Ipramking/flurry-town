# Lane F: missions, the phone, side jobs, collectibles

**Goal:** the things to do that make an open world: story missions with characters, repeatable side jobs, things to find,
and a map that gets you there.

**Builds on what exists:** daily NPC jobs (`jobFor`), accept/turn-in quests, the dialogue system, and NPC memory (Engram).

## Parts

- [ ] **F1 The mission framework.**
  - Missions are data in `shared/missions.js`, a list of steps:

    | Step | Meaning |
    |---|---|
    | goto | Reach a place |
    | talk | Speak to someone |
    | collect | Pick something up |
    | deliver | Take it somewhere |
    | escort | Keep someone safe on the way |
    | chase | Catch someone |
    | race | Beat a time or a rival |
    | survive | Hold out for a while |
    | defend | Protect a spot |

  - Steps can have timers, checkpoints (fail and retry from the last one), and fail conditions (lose the target, vehicle
    breaks, knocked out).
  - The server tracks each player's step and pays on completion, after checking the work was really done (README, the
    Flakes rule).
  - **Pay rules.** Story missions pay once; replays are for fun. Side jobs share their own daily cap (default 400
    Flakes, separate from the 600) and pay a little less each repeat on the same day. No mission pays for mischief.
  - The client shows the objective line (lane C5), blips, and a route on the roads.
- [ ] **F2 Story arcs.** Three to start, four to six missions each, written by us, cartoon tone, using existing NPCs where
  they fit:
  - **The Grumble Gang:** from being robbed on the road, to sneaking into their camps, to facing their boss with the rogue
    yeti.
  - **Snow Patrol rookie:** ride-alongs, a chase, and catching a bandit, for the Chief. Ties into lane D.
  - **The Snowglobe Rescue:** the Lucky Igloo's prize snowglobe is stolen. Find clues round town, pick helpers from
    the townsfolk you're friends with, track it to the thief's hideout, and win it back in a sled chase. (It started as
    a heist; the owner's Flakes rule means no mission pays you to do something bad, so it's a rescue.)
- [ ] **F3 The Frostphone.** Up arrow opens a small phone:
  - **contacts** who call and text with missions;
  - **the map** (F6);
  - **your Flakes**;
  - **missions**, active and done;
  - **a camera** for photo mode (screenshot, hide the HUD).
- [ ] **F4 Side jobs (repeatable).**

  | Job | What you do | Pay |
  |---|---|---|
  | Sled taxi | Carry townsfolk to where they want to go | Fare by the real distance driven with them aboard, tips for no crashes |
  | Plough driver | After a blizzard, clear the roads in the plough (lane B6) | Per road cleared |
  | Doc Cozy rescues | Bring frozen yetis from the Wilds to the clinic before they're too cold | Per rescue |
  | Patrol bounties | Bring in bandits and the rogue yeti (lane D5) | Per bounty |
  | Parcel rounds | Post office deliveries round the village | Per parcel |

- [ ] **F5 Things to find.**
  - 50 hidden Golden Flakes.
  - 20 stunt jumps: slow-mo camera on a clean landing, a "stunt jump!" banner.
  - Photo spots.
  - Milestone rewards: a unique paint job, an outfit, a sled style.
- [ ] **F6 The big map and GPS.**
  - N opens a full-screen map with districts, a legend and blips.
  - Click to set a waypoint; a route line follows the roads on the minimap and the big map.
  - Districts you haven't visited stay misty until you've been there.

## Files

shared/missions.js (new), server/src/missions.js (new, mixed into TownRoom like camps.js), client/src/ui (objective line,
phone, big map), client/src/game (blips, route line, stunt cam), shared/collectibles.js (new).

## Checks

- A mission framework test: each step type, fail and retry, pay once.
- A playthrough of each arc's first mission by a bot.
- A collectible and stunt-jump test.

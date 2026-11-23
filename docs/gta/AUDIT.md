# Audit (2026-11-23, dev at 827364b)

What already exists, so the plan builds on it instead of redoing it, and the problems measured for this brief.

## Systems already in the game

| Area | What's there | Where |
|---|---|---|
| Open world | 640 m map, round walkable edge at 300 m, districts, roads, lake, Mount Frosty ridge, forest | shared/worldmap.js, client/src/game/terrain.js, forest.js |
| Village | Round fenced village, 4 gates, 13 services with keepers, 16 homes, 24 plots for sale | shared/village.js, game/world.js, igloos.js |
| Townsfolk | ~31 NPCs with daily routines, homes, shelter from snow and night, bench sitting, greeting, dodging riders | shared/townsfolk.js, server/src/town.js (stepBot) |
| NPC jobs and quests | Daily job per NPC (jobFor), accept/turn-in quests, dialogue with choices, NPC long-term memory through Engram | server/src/town.js, ui/dialogue.js, server/src/memory.js |
| Vehicles | Snowmobile and sled, fixed-step physics, tilt to the slope, paint jobs, owned vehicles (locked to their owner), parking | game/vehicles.js, server/src/town.js |
| Money | Flakes in a SQLite ledger, daily earning cap 600, shops (gear, paint, wardrobe), homes for sale | server/src/ledger.js, shared/shop.js |
| Wilds | Bandits, wolves (night), rogue snowmen, rogue yeti; snowballs (G/6), shove (Q); loot bags; knockouts to the clinic | shared/wilds.js, game/wilds.js |
| Warmth | 0 to 100; it's the health bar today (R8); fires, indoors and the village refill it | shared/wilds.js, server/src/camps.js |
| Campfires | Live fires, logs, sit (wake-up spot), roast (Toasty), cocoa, tents | shared/camps.js, game/campfires.js |
| Mountain | Chairlift, two board/ski courses, ghosts, medals | shared/mountain.js, game/mountain.js, runs.js |
| Games | Avalanche Dash, race, sumo, snowball fight, Lucky Igloo | client/src/games/ |
| Clock and weather | Real local time per player, events (aurora, blizzard), weather | shared/events.js, weather.js |
| HUD | Flakes, clock and weather top-right, minimap bottom-right, Warmth meter top-left, prompts, toasts | ui/hud.js, ui/style.css |

## Problems measured for this brief

### 1. Floating structures

Ground drop under each structure's footprint when it's placed at the height of its centre (tools: a script over every placement list in shared/):

| Group | Count | Floating > 25 cm | Worst |
|---|---|---|---|
| Village services, homes, plots | 53 | 0 | 0 m |
| Outskirts camps, cabins, fish huts, Ridge igloos | 16 | 0 | 0 m (these have terrain pads) |
| Bandit camps | 3 | 2 | 1.8 m |
| Wolf dens | 2 | 1 | 0.8 m |
| Rogue snowmen's fields | 2 | 1 | 0.3 m |
| Rogue yeti's cave | 1 | 1 | 5.9 m (on the mountainside) |
| Mountain: lodge, Finish Tower, Summit Hut, lift stations, start gate | 6 | 6 | 2.3 m (the lodge) |

Cause: these were added in R7 and R8 without terrain pads (shared/worldmap.js `PADS`), and each is batched at its centre's
height, so its tents, crates and walls hang over any slope. Small props placed one by one (flags, kickers, lamps) follow
the ground and are fine.

### 2. Riders spinning on vehicles

Steering (game/vehicles.js `Ride.step`) turns at a fixed radius while a direction is held. The radius goes from `rMin` at a
crawl to `rMax` at top speed: snowmobile 3.5 m to 14 m, sled 5 m to 17 m. Nothing limits how fast you turn or how long you
keep turning: hold a direction and you circle forever, a full circle in about 4 s at low speed. That's the "it can rotate
360" the owner describes. Still to check in B0: remote riders flipping when the heading crosses 180 degrees, and the
crash tumble.

### 3. Health

There's no health bar: Warmth does both jobs since R8. Foe hits, knockouts, the clinic and campfire wake-ups are in place
and can be kept.

### 4. Frame rate

Triangles are under 1M everywhere. Draw calls are the cost: plaza 824, north gate 590, outskirts 482, summit 281 (after the
R9 outline LOD). The plaza is the worst: ~55 town groups and 16 igloo groups each drawn per material, plus outlines and
shadows.

### 5. Persistence gaps

Wilds items (`p.pack`) and carried logs are session-only: lost on reload.

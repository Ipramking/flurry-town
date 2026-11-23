# Lane M: jobs for everything

**The owner's brief (2026-11-23):** "npcs have jobs for everything". Every place in the world is staffed, and every place
has work a player can do.

## What's there now (audited)

- About 31 townsfolk with routines, homes and workplaces. 13 village services have keepers.
- One daily job per NPC (`jobFor`): lost items, lamplighting, a Dash run, and so on.
- Accept/turn-in quests, and NPC standing per player in the ledger (`npc_standing`).

## Parts

- [ ] **M1 Every building staffed.**
  - Every shop, service, cabin and mountain building has the right people at the right times (local clock):

    | Shift | Who |
    |---|---|
    | Day | Shopkeepers |
    | Day and night | The clinic (Doc Cozy and a night nurse) |
    | All day | The Patrol post |
    | Delivery runs | The post office |
    | Garage hours | The garage mechanic |
    | The bus loop | The bus driver |
    | After blizzards | The plough driver |
    | Mountain hours | The mountain staff (lane L1) |

  - New townsfolk fill the gaps, each with a home (and a vehicle beside it, lane I1).
- [ ] **M2 Player shift jobs.** Each is a short game, paid for real work and checked by the server (README, the Flakes
  rule), within the side-job cap:

  | Job | Where | The game |
  |---|---|---|
  | Café barista | The inn | Take orders, make cocoa and snacks in the right order |
  | Post sorting and rounds | Post office | Sort parcels by district, then deliver them (F4) |
  | Ice fishing | The fish huts | Catch fish (IDEAS: fishing); sell to the fishmonger |
  | Baker | The bakery | Knead, shape, bake on time |
  | Lamplighter | The village | Exists; it becomes a shift |
  | Snow sculptor | The plaza | Build the requested sculpture from parts |
  | Garage hand | The garage | Fix a vehicle's dents in a quick game |
  | Taxi, plough, rescues, bounties | Around the map | F4 |
  | Mountain jobs | The mountain | L6 |

- [ ] **M3 Asked for help.**
  - Townsfolk message you on the phone or wave you down: "My scarf blew onto the roof!", "Can you take this pie to my
    mum at the Ridge?"
  - Small, varied, from their own lives and routines.
  - They build standing; they pay Flakes only when it's real work (a delivery across the map, not a hello).
- [ ] **M4 Standing pays off.**
  - Townsfolk you've helped greet you by name, lend you their vehicle (lane E3), give discounts at their shops, and
    offer better jobs.
  - Organisations (the shops' guilds, the Patrol, the mountain crew) track standing too, which closes the known gap.
- [ ] **M5 The Jobs app.** Who's hiring now, where, and roughly what it pays; "Show on map" routes you there (lane J).

## Checks

- Every building has at least one staff member during its open hours (a routines test over the clock).
- Each shift job pays only after the server checks the work (server tests).
- The side-job cap holds across all jobs.

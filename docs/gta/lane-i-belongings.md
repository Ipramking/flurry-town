# Lane I: vehicles at home, buying, and a world that remembers

**The owner's brief (2026-11-23):** every vehicle sits beside its townsfolk owner's house; when you buy one you can ride it
straight away; and the world remembers where you left things.

## What's there now (audited)

- **Town vehicles:** 11 at fixed spots (shared/vehicles.js `SPAWNS`): by the gates, the plaza and the mountain. Nobody
  owns them.
- **Buying:** a bought snowmobile or sled is parked by your igloo's door, or by the Snowdrift Inn if you have no igloo
  (server/src/town.js `parkSpot`, `parkGear`). It's not next to you at the shop.
- **Logging off:** your vehicle disappears (`unparkGear`). Next time it's back at your igloo or the inn, wherever you
  actually left it.
- **Your own position:** forgotten too. You always start at the village spawn.
- **Saved:** nothing about positions. The ledger keeps what you own (`owned`), homes, standing with each townsfolk
  (`npc_standing`: helped, hurt, gifts) and profiles.
- **Room state:** fires, woodpiles and loot bags live in memory only, and reset when the server restarts.

## Parts

- [ ] **I1 Town vehicles live at their owners' homes.**
  - Every town vehicle belongs to a townsfolk: about 16 home owners, the cabin folk and some shopkeepers.
  - It's parked in a spot beside their house: side of the door, facing the road, on a flattened pad (lane A).
  - The 11 loose spawns at the gates, plaza and mountain go. Shared stands stay only for the bus and the Patrol.
  - Owners use their vehicle in their routine (lane E1). They drive to work in the morning and park beside the shop,
    drive home in the evening and park beside the house, and leave it at home in bad weather.
  - Wherever it is, it's theirs, and borrowing it means asking them (lane E3).
- [ ] **I2 Buy it, ride it.**
  - Buying at the gear shop puts your new vehicle right outside the shop door, facing the road, with a prompt:
    "Your new snowmobile is outside: hop on!"
  - It's yours from that moment: locked to everyone else, in your paint, on your minimap.
- [ ] **I3 The world remembers where you left things.** Saved in the ledger, so it survives logging off, reloading,
  changing towns and server restarts.

  | Thing | What's remembered |
  |---|---|
  | Your vehicles | Exactly where you got off: position, heading, paint, vehicle health (lane B5). Next time it's right there. |
  | You | Log back in where you logged out. Exceptions: mid-fight in the Wilds puts you at the nearest campfire or the gate; mid-game or mid-run puts you at its door. |
  | What you carry | Logs, Wilds items, gear (this replaces lane H6). |
  | A borrowed ride | If you leave it away from its owner, it stays there. The owner notices, walks over, and drives it home. They remember you didn't bring it back (their standing with you drops, lane E3). |
  | The town's state | Fires (how long they'll burn), woodpiles, and knocked-over snowmen are saved with each town, so a restart doesn't reset them. Loot bags still melt away as now. |

  **Positions, not towns.** Every town is the same map. Your things are where you left them in whichever town you join
  (towns are picked by time zone).

  **While you're offline**, your vehicles aren't shown to others. Default: they appear when you're in that town. That
  keeps empty vehicles of offline players from piling up.
- [ ] **I4 Finding your things.**
  - Your vehicles show on the minimap and the big map.
  - The Frostphone has a "My things" page (lane F3): where they are, and "Bring it to me".
  - "Bring it to me": the garage drives it to the nearest road near you in about 30 seconds. It's free, but not while
    you have heat (lane D).
- [ ] **I5 Keeping the town tidy.**
  - A vehicle left blocking a door, a gate, a road crossing or the plaza is moved to the nearest proper parking spot
    after you log off, still close to where you left it.
  - One left inside places where vehicles don't belong (the ski runs, inside a building's footprint, the Games Hall) is
    moved to the nearest legal spot.
  - You'll find it nearby, with a note on the phone: "Moved off the gate, it's just round the side."
- [ ] **I6 Server and ledger.**
  - A `belongings` table: owner, kind, sku, x, z, heading, paint, health, updated-at.
  - Your last spot goes on your profile (x, z, heading).
  - Saved when you get off, when you leave, and every 30 seconds while you ride.
  - Town state (fires, woodpiles, snowmen) goes in the town's own storage, saved every minute and on shutdown.
  - **Stable vehicle ids.** Owned vehicles use an id from the owner and the kind, not the session's player number
    (today it's 5000 + player id × 2, which changes every visit). The Patrol (lane D) takes ids from 7000 so nothing
    clashes.

## Conflicts with earlier decisions

- **R5 parked your vehicles** by your igloo or the inn each visit. They now stay where you left them; the igloo or inn
  spot is only used if something can't be placed.
- **Lane B5 respawned a broken vehicle** at its home after 3 minutes. Unchanged, and "home" for yours means where you
  last parked it safely.
- **Lane E6's parking stands** shrink to the bus and the Patrol. Town vehicles live beside their owners' homes (I1).

## Files

shared/vehicles.js (fleet: owner, home spot), shared/townsfolk.js (who drives), server/src/town.js (vehicles, buying,
leave and join), server/src/ledger.js (belongings, last spot), Durable Object storage for town state, client/src/game
(minimap icons), client/src/ui (phone "My things").

## Checks

- **Remembered across a reconnect and a restart:** ride somewhere, get off, disconnect, reconnect, and it's there,
  facing the same way. The same after restarting the server.
- **Buying:** buy, and it's outside the shop, rideable at once.
- **Borrowed rides:** left out, the owner fetches it.
- **Tidying:** blocked spots get moved.
- **Town vehicles:** every one is parked beside its owner's house at night (screenshot of a home with its sled).

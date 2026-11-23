# Lane E: streets that feel alive

**Goal:** a town that moves round you. Townsfolk drive the roads, people react to what you do, you can borrow a ride, a
bus links the map, and a garage fixes things.

## Parts

- [ ] **E1 Traffic.**
  - Townsfolk drive snowmobiles and sleds along the road graph: the village rings, gate roads and Outskirts roads.
  - They keep to their side, slow at the plaza crossings, give way, honk at you, and swerve or stop for people.
  - **Density follows the local clock:** busy 8 to 9 and 17 to 18, quiet at night, none in a blizzard.
  - **Run by the server** on the existing road graph (server/src/townmap.js), like the walkers.
  - **Cheap to draw:** far drivers use the low-detail model (lane H1 must land first).
- [ ] **E2 Pedestrians react.**
  - **Vehicles:** they dodge or jump out of the way of a speeding one, and shout after it.
  - **Fights and stunts:** they back off from a scuffle and cheer a stunt jump.
  - **Calling the Patrol:** if they saw mischief, they call (lane D) with a phone-to-ear pose.
  - **Running people over:** they tumble and get up grumpy; nobody's hurt for long.
- [ ] **E3 Borrowing a ride: only by asking (owner's decision).** No taking a vehicle without asking.
  - **Asking.**
    - Walk up to a townsfolk on (or by) their vehicle and talk to them (E). "Could I borrow your sled?" is one of the
      dialogue choices.
    - They stop and listen first: a driver pulls over when you wave them down.
  - **Their answer depends on you.** Each townsfolk remembers how you've treated them (the NPC memory and the
    organisation standing gap, lane H7):
    - **Yes:** you've helped them (finished their job or quest, rescued them), or they're in a good mood. They hop off,
      hand it over, and say when they want it back.
    - **"Do me a favour first":** a small task (fetch something, deliver a note), then yes.
    - **No:** you've snowballed or shoved them lately, or have heat. "Not after what you did!"
    - **Never:** a few won't lend at all ("Nobody rides Old Moss's sled").
  - **Bringing it back.** Return it to them, or park it back beside their house, before the time they gave. That's a small boost to how they
    feel about you (no Flakes: lending is a kindness, not a job). Late, or broken (lane B5): they're cross and won't lend
    again for a while.
  - Players' own vehicles stay locked (R5). There are no free-to-take parked vehicles: every town vehicle has an owner
    to ask, and it's parked beside their house or with them (lane I1).
  - **Asking uses their standing with you,** already in the ledger (`npc_standing`: helped, hurt, gifts).
- [ ] **E4 The snow bus.**
  - A bus loop: plaza, west gate, Campfire Flats, the lake, the ski lodge, the Ridge.
  - Hop on at a stop, then either ride along watching the scenery or skip to the next stop.
  - It's how fast travel works, for a few Flakes (or free; owner's call).
- [ ] **E5 The garage, "Snow & Spray".**
  - Repair vehicle health (lane B5), repaint (the R5 paint jobs move here), and clear heat (lane D3).
  - One building near the east gate, with a terrain pad (lane A).
- [ ] **E6 Stands for the bus and the Patrol.** Town vehicles don't use stands: they live beside their owners' homes
  (lane I1).

## Files

server/src/town.js and a new server/src/traffic.js, shared/vehicles.js (town fleet, stands), server/src/townmap.js (lane
rules on the road graph), client/src/game/vehicles.js (NPC riders), shared/village.js (garage, stands, bus stops).

## Checks

- A server test: traffic follows its lanes and never drives through buildings; borrowing (heat, grumble, return); bus stops.
- A frame-rate check in the plaza at rush hour (lane H1 target).

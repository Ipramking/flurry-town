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
- [ ] **E3 Borrowing a ride.**
  - Walk up to a townsfolk on a vehicle and press E. They hop off grumbling ("Oi, that's my sled!") and you take it.
  - +1 heat if anyone saw it. They might chase you a bit on foot.
  - Parked town vehicles (marked unlocked) are free to borrow.
  - Players' own vehicles stay locked (R5).
  - A borrowed vehicle goes back to its stand 3 min after you leave it.
- [ ] **E4 The snow bus.**
  - A bus loop: plaza, west gate, Campfire Flats, the lake, the ski lodge, the Ridge.
  - Hop on at a stop, then either ride along watching the scenery or skip to the next stop.
  - It's how fast travel works, for a few Flakes (or free; owner's call).
- [ ] **E5 The garage, "Snow & Spray".**
  - Repair vehicle health (lane B5), repaint (the R5 paint jobs move here), and clear heat (lane D3).
  - One building near the east gate, with a terrain pad (lane A).
- [ ] **E6 Parking stands.** Town vehicle stands at the gates and the lodge, where borrowed and broken town vehicles return.

## Files

server/src/town.js and a new server/src/traffic.js, shared/vehicles.js (town fleet, stands), server/src/townmap.js (lane
rules on the road graph), client/src/game/vehicles.js (NPC riders), shared/village.js (garage, stands, bus stops).

## Checks

- A server test: traffic follows its lanes and never drives through buildings; borrowing (heat, grumble, return); bus stops.
- A frame-rate check in the plaza at rush hour (lane H1 target).

# Lane J: the Frostphone and a proper map

**The owner's brief (2026-11-23):** a map on the phone, directions, auto-drive to the place, and an upgraded map. This
lane takes over F3 (the phone) and F6 (the big map) from lane F.

## The phone

- [ ] **J1 The Frostphone.** Up arrow, or the phone icon in the HUD: a phone slides up from the bottom right. Its apps:

  | App | What it does | Lane |
  |---|---|---|
  | Map | The big map, directions, auto-drive and auto-walk | J2 to J5 |
  | Wallet | Your real Sui wallet: balance, your Flurry items, sign-in | K |
  | My things | Your vehicles and what you carry; "Bring it to me" | I4 |
  | Missions | Active and done, with a "Show on map" button | F |
  | Messages | Texts and calls from contacts (mission offers, a townsfolk asking for help) | F, M |
  | Jobs | Who's hiring right now and where (every NPC job, lane M) | M |
  | Friends | Who's online, which town, and "Meet up" (sets a route to them) | IDEAS |
  | Camera | Photo mode: hide the HUD, pose, frame, save | H |
  | Settings | Graphics, sound, keys | H8 |

  The game carries on while the phone is open. You can walk and use it; on a vehicle you can only glance at it.

## The map, upgraded

- [ ] **J2 A real map.**
  - **Drawn from the world.** The map is rendered from the real terrain, roads, lake, forest and buildings, top-down,
    once at load time, in the game's cel style: a painted map, not a sketch.
  - **Zoom and pan:** from the whole valley down to one street.
  - **Labels:** district names, roads (the Market Ring, the Igloo Ring) and places.
  - **Layers you can toggle:**
    - shops and services;
    - jobs (lane M);
    - games and runs;
    - missions;
    - friends;
    - your things;
    - campfires;
    - the Wilds danger areas (shaded red);
    - Patrol search circles (lane D);
    - the bus route (lane E4).
  - **Search:** type "bakery", "lift" or "Ana" and it finds them.
  - **Discovery:** places you haven't been are misty until you go there. Discovering every district is a collection.
  - **Live markers:** you, friends, your vehicles, the bus.
- [ ] **J3 The minimap, upgraded.**
  - It turns with the camera, and zooms out while you drive fast.
  - It shows your route as a line, the next turn as an arrow, and the distance to go.
- [ ] **J4 Directions.**
  - **Pick a destination:** click the map, pick a search result, or tap "Show on map" anywhere (a mission, a job, a
    friend, your sled).
  - **Your route.** It follows the roads and paths (A* over the road graph, with footpaths for walking), avoids the
    Wilds unless the destination is in them, and picks walking or driving by whether you're on a vehicle.
  - **Following it:**
    - a glowing trail of snowflake arrows on the ground ahead of you;
    - turn hints ("Left at the Market Ring");
    - an arrival chime.
  - **Off-road destinations** (a camp, a cave): the route takes the road as close as it gets, then a straight dotted line
    for the last stretch.
- [ ] **J5 Auto-drive and auto-walk.**
  - With a route set, press X (or "Go there" on the phone) and your yeti takes you there:
    - **on a vehicle, it drives:** the same physics as you, keeping to the road, slowing for corners, stopping for people
      and traffic, and parking at the destination;
    - **on foot, it walks or runs** along the paths.
  - The camera can be turned freely meanwhile.
  - **Any steering or movement key takes back control** instantly.
  - **Not available:** in mini-games, mountain runs or chases (heat 2 or more), or on the last off-road stretch (it stops
    at the road's end and tells you).
- [ ] **J6 Call a taxi.**
  - From the phone: a townsfolk sled-taxi driver comes to the nearest road, you hop in the back, and they drive you along
    the route (you can watch or skip ahead).
  - It costs a few Flakes (spending is fine; nobody earns from it except the player taxi drivers in F4).

## Files

client/src/ui/phone.js (new), client/src/ui/map.js (new: big map), client/src/game/route.js (new: A* on the road graph,
trail, hints), client/src/game/autopilot.js (new: auto-drive and auto-walk on the existing Ride and Player), the minimap
in client/src/ui/hud.js, shared/worldmap.js and server/src/townmap.js (the road and path graph, shared).

## Checks

- **Routes:** from every district to every other, each one stays on roads and paths and never crosses a building (a
  test over the graph).
- **Auto-drive:** drives the plaza to the ski lodge and parks without hitting anything (a bot run).
- **Speed:** the map renders in under 1 s at load on the laptop.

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

## Status (2026-11-24): done and checked in the game

**Checked in a browser (headless Edge, the dev servers):**
- The big map opens on N. Search "garage" finds the Powder Garage, a click sets the route and the route draws on the map.
- **Auto-walk:**
  - from the plaza to the garage (60 m) and to the Frozen Lake (223 m): arrives, and says so;
  - the phone's "Show the way" to a borrowed snowmobile: walks there in 8 to 10 s and stops 2 m from it.
- **Auto-drive:** that snowmobile to the Frozen Lake (145 m) in about 25 s, top speed 12.4 m/s. It doesn't touch anything
  and the ride ends on health 100.
- The phone's home screen, My things, Messages and photo mode (on, and off with Esc) all work.
- "Bring it to me" is in the belongings test: the sled comes to the road nearest you in half a minute, and asking twice
  gets "It's on its way!".

**Fixed along the way:**
- **The rider rolling over on a long turn** (from lane B, which auto-drive made easy to see). three.js only writes a bone
  when its animated value changes, so the riding pose's still hips and head kept each frame's lean and added the next.
  After 20 s of curve the yeti lay on its side. Each frame now starts from the pose as the animation left it. The
  townsfolk riders had it too.
- **Turn hints:** no "Carry on onto Frosty Road" for a half-metre sliver of road. A bend with no road change says "Turn
  right", not "Right onto the plaza" while you're already on it. Steps a few metres apart read as one. Ring names take
  "the" ("Continue onto the Market Ring").
- **Toasts** drop below the route hint instead of covering it.
- **The camera** eases round behind you on auto-walk, so you see where you're going (move the mouse and it's yours).
- **The phone's apps** have picture icons instead of letters.
- **The camps test** no longer expects every fire lit at the start, now that the town remembers its fires.

**Left for lane H:**
- On the big map, place labels in the middle of the village overlap at the widest zoom. They separate when you zoom in.
- The chase camera can end up behind a lamp post for a moment.

### Earlier: built, waiting for a test run

- **J4 directions:** done and checked.
  - `shared/routes.js`: the roads as a graph, found where they cross and join, plus a path round the plaza.
  - On foot it also takes footpaths through the gaps between the village's domes (52 of them, found automatically),
    and walks straight across open snow outside the fence when the roads would wander.
  - Routes never cut through a building or the fence (only through a gate).
  - `tools/route-check.mjs`: 2,070 routes between every kind of place, all fine (the most roundabout on foot is 1.9
    times the straight line).
- **J5 auto-drive:** built, not yet tested in the game (client/src/game/guide.js and main.js).
  - A trail of gold arrows on the snow, the next turn ("80 m: Left onto the Market Ring"), re-routing when you wander.
  - X: on a ride it steers, slows for bends and for anyone in front, and parks; on foot it runs the route, tries a
    fresh way when stuck, and gives up politely after three tries. Any movement key takes over.
- **J2 big map:** built (client/src/ui/bigmap.js; N).
  - The painted world with road and district names, every place, and the Wilds' dangers.
  - Wheel zoom, drag, search, layers. Click to set a destination, right-click to clear. Mist over districts you
    haven't visited yet.
- **J1 Frostphone:** built (client/src/ui/phone.js; P, or the button bottom right).
  - **My things:** your rides, "Show the way", "Bring it to me" (the server brings it to the nearest road in 30 s), and
    what you carry.
  - **Messages:** what the townsfolk and the town told you.
  - **Friends:** who's in town; meet up.
  - **Jobs:** your current job; show the way.
  - **Wallet:** placeholder for lane K.
  - **Camera:** photo mode (Space saves a PNG).
  - **Settings.**
- **J3 minimap:** the route line and a wider view at speed. *Not yet:* turning with the camera (a setting for H8).
- **J6 taxi:** moved to lane E (it needs townsfolk drivers).

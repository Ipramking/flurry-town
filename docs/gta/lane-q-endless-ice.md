# Lane Q: the Endless Ice (no wall at the edge of the world)

**The owner's brief (2026-11-24):**
- No boundary at the edge of the map that you can't walk past.
- Past the mountains, a sheet of ice. Once you've strayed far enough from land, the ice goes on forever. Really you're
  in a box that makes it seem endless.
- **Getting home, way one:** open the map, it opens big, click your house. Your character takes over and travels home
  on whatever you were using, and you can't steer until it gets there.
- **Getting home, way two:** a fish riding a ski slides up to you and follows you until you ride it. It takes you to the
  village gate, and you carry on from there.

## Why it matters

- **Today:** at 300 m from the middle an invisible wall stops you. It found the glider launch out on the crest, which
  had to move.
- **After:** the valley sits in a frozen sea that never ends. Walking out onto it is a small adventure, a little eerie,
  and getting home is part of the fun.

## Parts

- [ ] **Q1 The shore.**
  - **The rim:** the hills round the valley stay; they frame it. There are passes through them on the east, south and
    west, where a trail runs down to the shore.
  - **The north:** the mountain's back face drops straight down onto the ice. You can glide off the crest onto it.
  - **The shore** is at about 380 m from the middle. Past it is flat sea ice with snowdrifts, cracks and pressure
    ridges.
  - **Floor work (lane A):** the land meets the ice on a beach of snow with no gap, so nothing floats.
- [ ] **Q2 The ice that never ends (the box).**
  - **Near the land:** the ice is real ground, out to about 600 m.
  - **Further out:** a band of ice from 600 to 800 m, the box. Cross its outer edge and you're quietly moved back
    200 m.
    - What's on the ice is laid out on the same 200 m repeat, so nothing on screen jumps.
    - Fog hides the land well before the box, so the shift is invisible.
    - Turn back and the box lets you out once you've undone the distance you went.
  - **How far out you are:** a running distance from the shore that only grows while you head out ("2.3 km out on
    the ice"). It goes on the HUD, the minimap and the big map.
  - **Out there:**
    - ice floes, cracks you can hear, pressure ridges;
    - now and then something to find: a ship frozen into the ice, a seal colony, an old fishing hut with a Golden
      Flake;
    - the aurora at night.
    - Nothing out there gives Flakes, except a rare find (the Flakes rule).
  - **The cold:** Warmth drains on the open ice as it does in a blizzard, twice that at night (lane C). You can't stay
    out for ever, which is what the ways home are for.
- [ ] **Q3 "Take me home" (the map).**
  - **Asking:** on the big map (N) or the phone's Map app, click your home (or the "Take me home" button).
  - **The trip:** your yeti takes over and travels home on whatever you're on:
    - on foot it runs;
    - a snowmobile or a sled drives (lane J5's auto-drive);
    - on skates it skates (lane N).
    - Gliding: you land first.
  - **The route:** straight back to the shore first (the distance counts down), then along the roads (lane J4) to your
    door.
  - **Home** is your igloo if you own one (Igloo Estates), otherwise your room at the Snowdrift Inn. It walks you in.
  - **No steering until you're home** (the owner's rule). You can still:
    - turn the camera;
    - use the phone and the map;
    - chat.
  - **Anywhere:** it works on land too, from anywhere in the valley.
- [ ] **Q4 The ski fish.**
  - **When it comes:** you're out on the open ice past the shore, and either your Warmth is getting low or you've been
    out a minute and a half. A fish on skis slides up to you: a big blue cartoon fish in a bobble hat, standing on its
    skis.
  - **Following you:** it stays a few metres off, does little spins and hops, and waits when you stop. "Need a lift?"
  - **Riding it:** press E to climb on. It whisks you back over the ice:
    - fast;
    - the ice blurs past;
    - the distance counts down;
    - a spray of snow at every turn.
  - **The drop-off:** the nearest village gate. A spin and a wave goodbye, and you carry on.
  - **It's yours alone:** each player gets their own fish, and others see you riding it.
- [ ] **Q5 Multiplayer and the server.**
  - **Where you can be:** you can go out onto the ice as far as the box's outer edge, and no further.
  - **The box shift** is a message the server checks (the right size, at the right edge).
  - **Both trips home** are journeys the server runs at a set pace, so nobody can pretend to ride the fish to teleport
    somewhere else.
  - **Other players on the ice:** you see them when they're really near you.
- [ ] **Q6 The map.** The big map and the minimap:
  - draw the shore and the sea ice beyond, fading to "the endless ice";
  - out there, a marker at the map's edge points your way, with the distance;
  - "Take me home" is the first thing on the map while you're out.

## Files

- `shared/worldmap.js`: the shore, the passes, the ice, the box band, where you may go (in place of BOUND as a hard
  wall).
- `client/src/game/terrain.js` and a new `client/src/game/ice.js`: the endless ice, which follows the camera, its
  repeating features and the fog.
- `client/src/game/fish.js` (new): the ski fish and its ride.
- `client/src/main.js`: the box shift, the trip home, locked controls.
- `client/src/ui/bigmap.js` and `minimap.js`: the shore, the distance, "Take me home".
- `server/src/town.js` and a new `server/src/ice.js`: where you may go, the shift, the journeys.

## Checks

- **The box:** a bot walks 3 km straight out. It never sees the land, a jump or a seam, and the frame rate holds.
- **Take me home:** from 2 km out, on foot and on a snowmobile.
  - It arrives at the right door: an igloo, or the inn.
  - Movement keys do nothing on the way.
- **The ski fish:** it turns up on the open ice, follows, carries you to the nearest gate, and leaves.
- **The server:** refuses positions past the box, shifts that aren't the right size, and fish rides that end anywhere but
  a gate.

## Status (2026-11-24): built and checked

- **Q1 The shore** (shared/worldmap.js).
  - **The rim** dips to three passes: east and west either side of z = 0, and south beyond the lake.
  - **The shore:** past the rim the land runs down to it at 385 m out (measured square-on, like the rim).
  - **The north:** the mountain's back is a cliff onto the ice.
  - **Inside the valley** nothing moved; the float check passes.
- **Q2 The endless ice** (client/src/game/ice.js).
  - **The sheet:** sea ice to the horizon, with a 40 m pattern of cracks and windblown snow.
  - **What's out there:** pressure ridges, drifts, floes and dozing seals; now and then a frozen ship or an old fishing
    hut. They're laid out on the ice's own map, and you bump into the ridges, the seals and the wreck.
  - **The box:** past 900 m you're moved back 200 m. Before and after look the same (checked frame by frame), and
    the fog closes in from about 500 m out, so the land never shows.
  - **How far out you are** is on the HUD and counts the box's shifts. Turning back undoes them one at a time.
  - **Vehicles** slide on the sea ice like on the lake.
  - **Gliders** turn back 90 m past the shore (they don't go into the box).
  - **The cold** bites like a blizzard out there, twice that at night.
- **Q3 Take me home** (the big map's button).
  - **The trip:** your yeti heads straight in for the shore (the box lets it back out), then follows the roads to your
    igloo, or your room at the Snowdrift Inn, and walks you in. On a ride it drives, then hops off at the door.
  - **No steering on the way:** movement keys, X, E and snowballs do nothing.
  - **If it can't get through** (tried round five times), it hands you back control rather than leave you stuck.
  - **Checked:** from 517 m out, one shift deep in the box, on foot to the inn, in about three and a half minutes.
- **Q4 The ski fish** (client/src/game/fish.js).
  - **When it comes:** after 75 s out on the open ice, or sooner when you're cold.
  - **What it does:** slides over, keeps about 3 m off you (and waits when you come to it), and hops and spins now
    and then.
  - **The ride:** E, and it lies forward like a bobsled with you on its back. 20 m/s over the ice, then 14 m/s along
    the roads to the nearest village gate; a spin and a wave, and it slides back out.
  - **Everyone else** sees you riding it.
  - **Checked:** from 215 m out to the east gate in 30 s.
- **Q5 The server** (server/src/ice.js).
  - **The edge of the world** is the box's outer edge, for moves and for rejoining.
  - **Each shift is checked:**
    - one axis only;
    - exactly 200 m;
    - made at the box's edge;
    - only out of a box you went into.
  - **The ski fish:** only out on the open ice, and it lets you go snowmobile-fast for up to two and a half minutes.
- **Q6 The maps.**
  - **Both maps** paint the sea, and the minimap shows ice past its edge.
  - **The big map:** your marker sits where you'd be without the box, with "you: 1.2 km out on the ice", and the
    "Take me home" button.
- **Tests:**
  - server/test/ice.mjs: 9 checks (out on the ice, the edge, five kinds of refused shift, both real shifts, the cold);
  - headless Edge: the pass, the sea, a shift frame by frame, the cliff, the trip home, the ski fish;
  - the full server suite passes, plus the route check and the float check.
- **Fixed on the way:** the homes test ran out of small plots (every run kept the ones it bought). A local-only
  `/dev/homes` hook now puts them back on the market first.

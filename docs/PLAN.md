# Flurry Town 2.0: the plan

**An open-world game in the style of GTA, set in a snowy yeti town, in the browser.**
- You roam a big, living town and take story missions and side jobs.
- You hop on any snowmobile or board, stir up trouble and outrun the Snow Patrol.
- You earn Flakes, then buy and design your own igloo and businesses.
- You walk up to the townsfolk to play, watch or bet on their games.

The mini-games are activities inside that world, the way GTA has races and side jobs; they are not the
whole game.

We take GTA's *kind* of game (open world, missions, vehicles, wanted level, property, radio, phone), never
its name, characters, map or look. The town, story and yetis are our own. The trouble you cause is cartoon
mischief (snowballs, pranks, cocoa heists), which keeps it on Lofi's brand.

Written 2026-11-22 from the owner's voice brief. Phases 1 and 2 are built in the dev copy (not merged yet). The refine pass (section 10) comes next;
Phase 3 waits for it. Each phase ends in a playable
build that is merged into the owner's copy only when the owner says so.

**On hold until the owner says go:** going online (Sui testnet, Walrus testnet, Cloudflare) and the co-op
Avalanche Alarm (it comes near the end).

---

## 1. What changes

| Today | Flurry Town 2.0 |
|---|---|
| Small plaza; games start from gates and portals | Big town with districts; every game has a **host** who runs it from their igloo or venue |
| You can only play | Walk up to a host: **Play**, **Watch** or **Bet** on any game being played right now |
| Diamond "flakes" lying on the ground to pick up | Gone. Flakes are **earned by working** (jobs, games, fishing, trophies). Falling snow uses real six-armed snowflakes |
| Yeti and snowman made in Blender | **New yeti and snowman built entirely in code**: tall, long arms, a designed face; snowmen walk around |
| No marks in the snow | **Footprints**, snowman slide trails and board carve lines that slowly fill back in |
| Ordinary-looking houses | **Igloos everywhere**, many of them enterable, with interiors |
| No homes | **Buy your own igloo** and design it: start from a preset, then place furniture, colours and lights |
| Outfits change colours only | **Real accessories** on the body: beanies, scarves, goggles, earmuffs, backpacks, mittens, jackets and more |
| NPCs stop when you choose to talk | NPCs **notice you**, pause, and offer *Talk* or *Walk away*; they wait while you talk and carry on if you leave |
| Snowboard only inside Snow Race | **Own boards**: buy them, design them, ride them anywhere on the slopes, carry them on your back |
| Fixed weather events | **Weather system**: light snow, heavy snow, blizzard, whiteout, clear nights with aurora, and avalanches on the mountain |
| - | **In-game phone**: map, jobs, live games to watch or bet on, messages from NPCs, camera, Flakes balance |
| - | **Brawl Ring** for 1v1, 2v2 and free-for-all, and **Whiteout Royale**: 1 vs 49 on its own island map (bots first, real players later) |

The Lucky Igloo, trophies, on-chain boards, Engram memory and the wardrobe on chain all stay and move into
the new town.

---

## 2. The GTA-style core

| Pillar | In Flurry Town |
|---|---|
| **Open world** | One big seamless town and mountain, free to roam from the first second, with no loading screens outdoors |
| **Story missions** | A main story told in chapters, with cutscenes played in the game itself. You arrive as a new yeti in town and work your way up from odd jobs to running the place. Mission givers show on the map. Example missions: *The Great Cocoa Heist* (win back Coco's secret recipe from the Blizzard Crew), *Whiteout Getaway*, *The Mayor's Golden Globe* |
| **Side jobs** | Courier Rush, snowplow driver, ice-block cutter, sled taxi, fishing, lost and found |
| **Vehicles** | Get on any snowmobile, sled, dog sled, snowplow or ice boat; snowboards and the ski lift too. Hop on someone's parked snowmobile and they chase you |
| **Heat** (wanted level) | Mischief raises your Heat, shown as 1 to 5 snowflake stars. It comes from hitting townsfolk with snowballs, borrowing vehicles, knocking over snowmen or crashing through stalls. The **Snow Patrol** comes after you on foot, then on snowmobiles. Lose them by breaking line of sight, hiding in an igloo, or changing your look at the barber. Getting caught means a Flakes fine and a walk home from the station |
| **Living streets** | Besides the named NPCs, townsfolk walk about and snowmobiles and sleds use the roads. They react to you: they duck from snowballs, honk, chase you and gossip about what you did |
| **Radio** | Stations in every vehicle and in your igloo. Flurry FM plays original lofi beats made for the game, and a host talks about the town: the last Sumo winner, the weather, your Heat |
| **Phone** | Contacts you can call for missions, texts from NPCs, a GPS route drawn on the road to your waypoint, a camera, Live games and your bank |
| **Property and businesses** | Buy igloos, and buy businesses (cocoa stand, fishing hut, board rental) that earn Flakes while you're away |
| **Look and style** | Outfits, fur style and dye at the barber, board designs |
| **Physics fun** | Slip on ice, tumble when you crash a board or a snowmobile, knock things flying |
| **Online free roam** | Everyone shares the town, as now: ride together, race, brawl, bet and visit each other's igloos. Story missions are solo first; playing them with friends comes later |

---

## 3. The map

One big town split into districts, with trails between them. Fog and falling snow hide the far edge.

| District | What's there |
|---|---|
| **Old Town** (the current plaza, rebuilt) | Town square, champion statue, Lucky Igloo, Coco's cocoa, Sir Flake's notice board |
| **Igloo Hills** | Rows of igloo plots for players to buy, and NPC homes |
| **Market Row** | Outfit shop, board shop, furniture shop, fishmonger, bank |
| **Frozen Lake** | Ice fishing huts, Stone Slide (curling) lanes, skating, Fox and Geese field |
| **Mount Frosty** | Ski lift, snowboard trails, Downhill, Slopestyle park, Frosty Descent. Avalanches happen here |
| **Arena Quarter** | Ice Sumo ring, Snowball fields, Brawl Ring, stands for spectators |
| **Pine Woods** | Trails, hidden snow globes, Juniper's cabin |
| **Whiteout Island** (separate map) | Whiteout Royale only; you take a boat or sled from the docks |

### Far away looks simple, close up looks real (LOD)

Like GTA: from far away a building is a simple block shape; walk closer and it swaps to the full detailed
model; walk away and it drops back. This is done in three steps:

1. **Far:** a simple block with the right colour and shape.
2. **Middle:** a simplified model.
3. **Near:** the full model with ink outlines.

The swaps fade between levels so you don't see them pop. The world is cut into squares that load as you
approach and unload behind you. Repeated things (igloos, trees, rocks, lamp posts) are drawn in batches.
The owner's laptop (UHD 620, about 30 fps today) is the yardstick: every phase is measured on it, and a
"low graphics" setting cuts the near distance and shadows.

---

## 4. Characters (no Blender)

**The new yeti.**
- Built entirely in code from shapes, with its own skeleton.
- Tall, long arms that hang past the knees, and a big soft head.
- A face designed from scratch: brow, eyes with highlights, mouth shapes for talking, blinking, and
  expressions for happy, surprised, grumpy and sleepy.
- Shaggy fur made from layered clumps along the body, with cel shading and ink outlines to match the town.
- It stays recognisably a yeti, so it still fits Lofi's mini-game track, but the design is our own.

**The new snowman.**
- Three stacked snowballs with a scarf and a carrot nose; stick arms that wave.
- It **slides around town**, leaving a smooth trail and little puffs of snow.
- If a snowball hits it, it wobbles and loses its hat.

**Animations, all in code:**
- Walking about: idle, walk, run, jump, land, slip on ice, wave, talk with gestures, sit.
- Snowboarding: carry the board on your back, strap in, ride, carve, jump, grab tricks, crash.
- Fighting and throwing: throw, scoop snow, shove, the brawl moves, KO.
- Activities: use the phone, take a selfie, fish (cast, wait, reel), dig.

**Outfit sockets.** Fixed points on the skeleton (head, face, neck, back, hands and feet) hold accessories,
so a beanie sits on the head and moves with it.

---

## 5. Snow that reacts

- **Footprints:**
  - yetis leave paw prints, snowmen leave a slide trail and boards leave carve lines;
  - they fade over about a minute, so busy paths show where everyone walks;
  - the Fox and Geese game uses the same marks: you trample the wheel into the snow yourself.
- **Real snowflakes:** falling snow uses proper six-armed flakes, close up and in the light.
- **Snow puffs:** when you land, crash or run.
- **Weather that changes:**
  - light snow, heavy snow, blizzard (less visibility, wind pushes you), whiteout, clear skies, and
    aurora nights;
  - the server picks the weather so everyone shares it.
- **Smart avalanches on Mount Frosty:**
  - snow builds up on the slopes during heavy weather; loud things (crashes, many riders) add risk;
  - when a slope is ready: warning signs, a rumble, cracks in the snow, then the slide follows the
    slope's gully;
  - anyone caught is buried and has to dig out, or a friend digs them out;
  - this powers **Frosty Descent** and later the co-op **Avalanche Alarm**.

---

## 6. NPCs

- **Notice, pause, offer:** walk up and they turn to you, stop, and show *Talk* or *Walk away*. Talk and
  they wait as long as the chat lasts. Walk away and they carry on with their day.
- **Daily routines:** home in the morning, work in the day, cocoa in the evening, lights out at night.
  They remember you through Engram, as they do now.
- **More of them, but not a crowd:** from 10 today to about 16, each with a job and a home igloo. New ones
  are mostly game hosts and shopkeepers.
- **Hosts:** each game has one. Old Bucket already guards the Dash, so he becomes its host; Pebble, the
  future champion, runs the Brawl Ring; and so on.

### Play, Watch, Bet

Walk up to a host and pick:
- **Play:** join the next round, or start your own run.
- **Watch:** jump into a spectator camera on a live round. In solo games you follow another player's
  live run, or watch the best replay.
- **Bet:** put Flakes on the outcome before the round starts.
  - Live games (Sumo, Snowball, Brawl, Boardercross, Stone Slide): bet on who wins.
  - Solo games (Dash, Downhill, Slopestyle): bet over or under the host's target score.
  - Everyone's stakes go into one pot and the winners share it.
  - You can bet on yourself to win, but never against yourself.

The phone's **Live** tab lists every game being played right now, so you can watch or bet from anywhere.

**Money rule:** bets use Flakes only. Flakes can't be bought with money and can't be cashed out. If a real
token comes later, betting stays on Flakes; betting a real token would make it gambling.

---

## 7. Money, homes, outfits, boards

- **Earning Flakes:**
  - NPC jobs (lost items, deliveries, lighting lanterns, shovelling paths, cutting ice blocks);
  - game rewards, fishing catches sold at the fishmonger, trophies and winning bets;
  - daily limits stop farming;
  - guests can play everything but earn nothing, as now.
- **Spending Flakes:** igloo plots, furniture, outfits, boards, bets and Lucky Igloo spins.
- **Your igloo:**
  - buy a plot on Igloo Hills; you own it as a Sui object, a "deed", since this is a Sui hackathon;
  - inside, pick a preset (Cosy, Modern, Fisher's Hut, Party) or design it yourself: place furniture on
    a grid, choose wall colours and lights, and decorate the outside;
  - friends can visit;
  - interiors load as their own small scene behind a door transition, so they cost nothing while you're
    outside.
- **Outfits:** real accessories in several colours; bought ones are minted to your wallet, as the
  wardrobe does now.
- **Snowboards:**
  - buy them at the board shop, or design one: shape, base colour, graphic, bindings;
  - your board rides on your back when you walk;
  - press a key on any slope to strap in;
  - the ski lift takes you up Mount Frosty.

---

## 8. Games

What people play in real snowy places, and how each could work here.

### Real snow and ice games

| Game | Where it's from | How it plays | Flurry Town version |
|---|---|---|---|
| Yukigassen | Japan (Sobetsu, Hokkaido, 1989) | Two teams of seven, walls for cover; win by taking the other flag or hitting every player | **Snow Fort** mode for Snowball Showdown |
| Snow snake | Haudenosaunee and other First Nations | Throw a wooden "snake" down a long ice trough for distance | **Snow Snake**: a quick skill throw, good to bet on |
| Fox and Geese | Old North American and European snow tag | Trample a wheel with spokes into fresh snow; the fox may only run on the paths | **Fox and Geese** on the Frozen Lake, using real footprints |
| Curling / ice stock | Scotland / Bavaria and Austria | Slide stones (or stocks) closest to a target | **Stone Slide**: turn-based 1v1, great to watch and bet on |
| Gorodki | Russia and Belarus | Throw a bat to knock pin figures out of a square | **Log Toss** |
| Blanket toss | Inuit (nalukataq) | A group tosses one person high off a walrus-hide blanket | **Blanket Toss**: time your jump for height |
| Alaskan high kick | Arctic Winter Games | Balance on one hand and kick a hanging target | **Yeti High Kick**: a timing mini-game |
| Snow golf | Greenland, and the Kalash people of Pakistan (crackgar) | Golf on snow with bright balls | **Snow Golf** around the Pine Woods (later) |
| Skijoring | Scandinavia | A skier is pulled by a dog or horse | Later, with huskies |
| Bandy, shinny, broomball | Nordic countries, Russia, Canada | Hockey styles on ice | **Shinny 3v3** (later: needs team netcode) |
| Dog sledding, kicksled racing | Alaska and the Nordic countries | Racing on runners | Later, as rides around town |
| Ice fishing | Everywhere cold | Drill a hole, wait, reel | **Ice Fishing** (in the plan) |
| Snow sculpture | Harbin, Sapporo | Carve big snow art | **Snow Sculpture contest**, voted by players (later) |

### Our own games

| Game | Idea |
|---|---|
| **Frosty Descent** | Board or ski from the Summit Hut down Mount Frosty to the Finish Tower (about 1 km), dodging obstacles; in Avalanche mode a real avalanche chases you |
| **Slopestyle** | A trick park on the mountain: grabs, spins and rails, scored by the host |
| **Boardercross** | A live 4 to 6 player snowboard race with bumps and banked turns |
| **Downhill** | The current Snow Race moved onto the mountain, with Walrus ghost replays as now |
| **Brawl Ring** | 1v1, 2v2 or free-for-all cartoon brawling: shove, belly bump, snow pie, block, dodge, grab; win by ring-out or three knockdowns |
| **Whiteout Royale** | 1 vs 49 on Whiteout Island; a closing blizzard shrinks the map; snowballs, ice slingshots and snow forts; anyone hit enough is frozen out and becomes a spectator. Bots first, real players later |
| **Igloo Build-off** | Race to stack ice blocks into an igloo before the timer runs out |
| **Snowman Roundup** | Runaway snowmen are loose in town; herd them back into the yard |
| **Courier Rush** | A GTA-style job: deliver parcels across town on your board against the clock |
| **Snow Globe Hunt** | Not a game: collectible globes hidden around the map, each showing a tiny scene of the town |
| **Avalanche Alarm** | **Co-op** (later, when the owner says): the whole town digs out buried snowmen and clears the roads together |

Ice Sumo, Snowball Showdown and Avalanche Dash (the endless runner) stay and move to their hosts. The
mountain run is a new game of its own, Frosty Descent (10.7).

---

## 9. Sign-in

- **Passkey (first):** sign in with the fingerprint, face or Windows Hello you already use. It makes a Sui
  account with no wallet app and no seed phrase. Sui supports passkey accounts natively, and the Sui
  library this project uses already includes passkey support.
- **zkLogin (second):** sign in with Google to get a Sui address. It needs a Google sign-in app and a
  proving service, so it comes after passkeys.
- Wallet connect and guest play stay.

---

## 10. The refine pass (before Phase 3)

Asked for on 2026-11-22 after playing Phases 1 and 2: fix and deepen what's built before adding story,
Heat and the phone. Where this section and an earlier one disagree, this one wins.

### 10.1 What I checked, and why it happens

| What the owner saw | What's actually going on (checked in the dev game) |
|---|---|
| Riding, the yeti "spins round the vehicle" when you turn | The rider is fixed to the seat properly: the hips stayed on the same spot of the seat through every turn. The problem is the driving. A or D turns the vehicle on the spot even when stopped (86 degrees in 3 seconds at a standstill). At full speed it turns just as sharply: a full circle about every 3 seconds, in a ring about 10 m across. It turns about its middle, and the direction of travel snaps straight to where it points, with no slide. The camera swings round behind you slowly, so for those seconds you watch the vehicle turn like a turntable with the yeti pinned on it |
| The sled "floats" and has nothing to hold | The sled's side rails are thin strips the hands barely reach, and the tow rope's ring at the front is tied to nothing. The hands hold points in the air |
| The snowmobile looks boxy | It's built from about 20 boxes and cylinders |
| Going into a house leaves you at the entrance | The room loads with you standing just inside the door, facing in, and nothing moves you further |
| You can't sit on chairs or use the bed | The furniture is scenery and walls you bump into; there are no interactions yet |
| A townsperson walks to the front of a gate, turns and walks back | Their walking network is the plaza ring plus four short paths that dead-end about 5 m in front of each gate. At the end they stop, turn and go back |
| The game gates are still there | Moving games to hosts was planned for Phase 4. It moves into this pass |
| Slow motion when the laptop is busy | Each frame's time step is capped, so below 20 fps time itself slows. I measured 1.3 fps in the test tab today |

### 10.2 Vehicles: driving that feels right, and better-looking vehicles

**Driving (snowmobile, sled, and later the snowboard):**
- You can only turn while moving: turning is tied to speed, so stopped means no turning.
- The faster you go, the wider you turn: about 4 m at low speed, about 15 m at top speed.
- Steering eases in and back to centre, so a tap of A or D is a small turn, not instant full lock.
- The snowmobile turns about its rear track and the sled about its tail, like real ones, not about the
  middle.
- Grip and slide:
  - the direction you travel follows where you point, with a short lag;
  - hard turns at speed drift a little and throw a spray of snow;
  - the lake ice is slipperier.
- A big crash at speed throws you off in a cartoon tumble, and the vehicle stops where it hit.
- Physics runs at a fixed 60 steps a second, so a slow frame no longer slows the game down.
- Camera:
  - it stays close behind and swings round with you faster the faster you go;
  - it looks a little into the turn;
  - when you stop it stops swinging, so you can look round with the mouse.
- The rider leans with how hard the turn pulls, not with the key you press.
- Townsfolk drivers point where they're going, so traffic never slides sideways.

**New-look vehicles** (built in code, merged into a few pieces as now):
- **Snowmobile:**
  - curved bodywork from proper side-on shapes, not boxes: hood, cowling, tinted windscreen, side
    panels with stripes;
  - a padded seat with a grab bar behind it, a rear bumper and tail light;
  - a real track unit with wheels inside it, and two front skis with curled tips on suspension arms;
  - handlebars with hand guards and a thumb throttle, mirrors, a headlight with a chrome rim, an
    exhaust;
  - a few paint jobs.
- **Sled:**
  - a proper toboggan with a high curled front and two curved wooden handrails along the sides, which
    the hands grip;
  - a tow rope tied to the front curl that hangs back to the rider;
  - it sits in the snow: the runners sink in a little and throw snow at speed.
- **Second sled style:** a steerable sled with a front steering bar, for the shop.
- **Snowboard check:**
  - in Snow Race, make sure the rider stands on the middle of the board and turns with it;
  - spins in the air happen only as tricks;
  - boards in the open world use the same carving model.

### 10.3 Igloos: walk straight in, and use everything

- **Going in:**
  - at the door the yeti walks into the tunnel and the screen fades;
  - inside, it's already a few steps in and walks on into the middle of the room;
  - the camera settles on the room, not the doorway;
  - going out plays the same in reverse.
- **Furniture you use** (walk up and press E):
  - **Sit:** chairs, stools, the sofa, benches. Sit down, lean back, sip cocoa; any key stands you up.
  - **Sleep:** lie in bed with a Zzz.
    - The town clock is shared, so sleeping can't skip the night.
    - You wake up "Rested", a bonus on job pay for a while.
    - Your bed becomes where you start next time.
  - **Stove or fireplace:** warm up and make cocoa, which refills Warmth (10.8).
  - **Wardrobe:** change your outfit. It moves off the main screen and into your home.
  - Also a **mirror**, a **radio** (Flurry FM, Phase 3), the **mailbox**, a **storage chest** for loot,
    a **trophy shelf** with your trophies and a **board rack** with your boards.
- **No igloo yet?**
  - you get a free room at the **Snowdrift Inn**, with a bed and a wardrobe;
  - the outfit shop has a changing room.
- **Others see you go in:** you vanish from the street and the window lights up, instead of you
  standing at the door.

### 10.4 Flurry Village: one round, fenced, well-organised village

**The shape:**
- A round village about 230 m across in the middle of the map.
- A white picket fence and a low snow wall run all the way round.
- Four gates (north, east, south, west) with arches, lamps and signposts. The roads run out through them:
  - north to Mount Frosty;
  - east to the Ridge;
  - south to the Frozen Lake;
  - west to the Pine Woods.
- The minimap shows the fence and the gates.

**Inside, in rings:**
- **Centre, the Plaza:** the festive tree, the statue, Sir Flake, Coco's cocoa stand, benches, and a
  notice board for jobs and bounties.
- **Ring 1, shops and services**, each with a keeper:
  - food: the Bakery, the Cocoa Cafe and the Fishmonger;
  - shops: the Outfit shop, the **Powder Garage** (boards, skis, sleds, snowmobiles) and **Igloo
    Estates** (homes);
  - the **Games Hall**;
  - services: the Snow Patrol post, the Warm-up Clinic, the Post office, the Town Hall and the
    Snowdrift Inn.
- **Ring 2, townsfolk homes** along a ring road. Each is a real townsperson's home, with their name on
  the mailbox.
- **Ring 3, plots for players:** small, medium and large igloo plots with yards.
- Lamps, benches, little parks, signposts at every junction, and paths that join it all up.

**The game gates go.** Their games move to hosts (10.5).

**Outside the fence, the Outskirts:**
- fewer igloos: trapper huts, tents and campfires with logs to sit on;
- fishing huts on the lake;
- a ski lodge at the foot of Mount Frosty;
- folk who live out there: a trapper, a hermit and a ranger.

**Further out, the Wilds:**
- bandit camps, wolf dens, fields where rogue snowmen roam, and a rogue yeti's cave up the mountain
  (10.8);
- the further from the fence, and the later at night, the more dangerous it gets.

### 10.5 Smarter townsfolk, more of them, and organisations

- **Everyone has a home and a job:**
  - each has a home igloo, a workplace (a shop, a venue or a post) and an area round it;
  - they stay round their work and do work things: sweep, stock shelves, shovel, serve customers;
  - they don't wander the map.
- **Daily routine:** walk to work in the morning, work, lunch at the cafe or the plaza, an evening chat
  and cocoa, home at night.
- **They walk the village paths:**
  - over a walking network laid on the real paths: no straight lines across everything, no dead ends;
  - through doors: walk up, step in, disappear inside, and the window lights up;
  - lights go out at bedtime, and they come out in the morning.
- **Weather and danger:**
  - in heavy snow or a blizzard, most hurry to the nearer of work or home, holding their hats, and come
    back out when it calms;
  - when the avalanche siren sounds, everyone near the mountain heads for the village;
  - at night about 7 in 10 go home. The rest are night owls: the lamplighter, the night patrol, the
    innkeeper, folk at the campfires.
- **They notice you:**
  - they look at you as you pass;
  - they wave, or greet you by name if they know you;
  - they jump out of the way of vehicles;
  - they shake off snowballs and get cross.
  - *Talk or Walk away* comes in Phase 3.
- **More townsfolk:** from 10 to about 24.
  - Game hosts: Pebble and Old Bucket at the Games Hall, a host at the ski lodge, a referee at the arena.
  - Shopkeepers: the outfit shop, the garage, Igloo Estates, the fishmonger, the inn and the post office.
  - Three of the Snow Patrol.
  - The trapper, the hermit and the ranger.
  - A few plain neighbours.
- **Organisations:** each has a base, members and jobs for you, and a standing with you that unlocks
  discounts, outfits and missions:
  - the **Town Council** (the mayor; the story);
  - the **Snow Patrol** (the law; bounties);
  - the **Board Riders Club** (boards; the mountain runs);
  - the **Ice Fishers' Guild**;
  - **Cocoa Co.** (the cafes and the bakery);
  - the **Explorers' Society** (the Wilds, maps, snow globes);
  - outside the fence, the **Grumble Gang**, the bandits.
- **Game hosts, not gates:**
  - walk up to a host and a board shows the game: how it plays, your best, today's leaderboard, and
    **Play** (Watch and Bet come in Phase 4);
  - one or two hosts can run several games: the Games Hall has Avalanche Dash, Sumo, Snowball and the Lucky Igloo, and
    the ski lodge has the mountain runs.

### 10.6 Money: Flakes only from work, and what things cost

Flakes come only from:
- jobs;
- story missions;
- finishing games (paid at the end, never picked up);
- bounties and loot in the Wilds.

No Flakes lie anywhere, inside games included.

**Earning** (the aim is about 150 to 200 Flakes for an hour of good play):

| Source | Pays | Notes |
|---|---|---|
| Odd jobs | 10 to 30 | 2 to 6 minutes each; Aurora Hour doubles them, as now |
| Story missions | 60 to 150 | once each; chapter 1 pays about 350 in all |
| Games | 10 to 40 a finish | by time or placing; the first finish of the day pays double |
| The Wilds | 5 to 25 a knockout, 40 to 80 a camp chest | plus items |
| Daily cap | 600 | jobs, games and loot count; missions and first-time rewards don't. Guests earn nothing, as now |

**Spending:**

| Item | Flakes | Why that price |
|---|---|---|
| Small igloo (1 room, 6 furniture spots) | 400 | about 2 hours of play, or the end of story chapter 1 |
| Medium igloo (2 rooms, garage for 1, 14 spots) | 1,200 | about a week of casual play |
| Large igloo (2 rooms and a loft, garage for 2, yard, 24 spots) | 3,000 | a long-term goal |
| Furniture | 20 to 150 | |
| Snowboards | 150 / 450 / 900 | starter, all-mountain, pro (faster, more grip) |
| Skis | 300 | |
| Sled | 120 | |
| Snowmobile | 1,500 | a big goal: yours, kept in your garage |
| Custom paint or board graphic | 40 to 60 | |
| Outfits | 30 to 120 | as now |
| Lucky Igloo spin | 10 | as now |
| Clinic after a knockout | 15 | GTA's hospital bill, made cartoon |

**Buying a home:**
- At Igloo Estates:
  - see the free plots on a map of the village;
  - walk round a show home of each size;
  - pick one and pay.
- You get the keys:
  - your door opens only for you and the friends you invite;
  - the wardrobe is inside.
- Plots are limited in each town: 12 small, 8 medium, 4 large.
- The Sui deed and the full igloo editor stay in Phase 5.

**Powder Garage:**
- Buy boards, skis, sleds and snowmobiles, and customise them: colours, graphic, stripes.
- What you own lives in your garage, or on your back for boards and skis.
- The town's parked snowmobiles can still be borrowed for free, the GTA way. Taking one inside the fence
  raises Heat once Phase 3 adds it.

### 10.7 Avalanche Dash gets a real chase, and Frosty Descent is new

#### Avalanche Dash: outrun the avalanche and dodge everything in the way

The endless runner stays, hosted at the Games Hall by Old Bucket. Today the avalanche is mostly a meter
and a puff of snow: it only shows up after you hit something. In the new version it's always there,
right behind you, and the whole game is escaping two things at once: the obstacles in front and the
avalanche behind.

**The avalanche is a real thing chasing you:**
- A rolling wall of snow at a real distance behind you (the *gap*, in metres). It starts 60 m back.
- It has its own speed:
  - when you're faster, the gap grows;
  - when it's faster, the gap shrinks;
  - when the gap reaches zero, you're caught.
- The canyon runs downhill, so you see the snow pouring down the slope after you. It's full of tumbling
  ice blocks, broken trees and the odd surprised snowman.
- During the countdown the camera shows the slope above crack and start to slide before you set off.

**You can always see it coming:**
- **Chase bar** at the top of the screen:
  - your yeti on one side, the wave on the other, and the gap between them in metres;
  - it turns from blue to orange to red as the wave closes in.
- **The camera opens up:** inside about 25 m it rises and pulls back so the wave shows behind you at the
  bottom of the screen. Inside 10 m the wave fills the bottom of the screen.
- **Look back:** hold Q for a quick glance back at the wave. Your yeti keeps running, so it's a risk.
- **You feel it:**
  - a rumble that grows louder;
  - screen shake;
  - frost creeping in at the edges of the screen;
  - powder blowing past you;
  - a heartbeat when it's very close.
- **Breaking away:** the gap number climbs and the rumble fades. Past 50 m a "Breaking away!" banner
  shows.

**Rush: hold Shift to go faster:**
- Your yeti dives onto its belly and toboggans head-first, arms out in front, about 40% faster.
- You visibly pull away: the gap climbs, the wave drops back down the screen, the frost clears.
- There's a catch, so you can't just hold it forever:
  - **The Rush meter:** a full meter lasts about 4 seconds and refills in about 8 seconds while you run.
    Without a limit you could hold Shift all the way and the avalanche could never catch you.
  - **On your belly you can't jump.** Letting go of Shift pops you back up in a quarter of a second. Press
    jump while on your belly and you pop up and jump, a fraction later than usual.
  - **Lane changes are a little slower** on your belly: you skid across.
  - **You slide under ice arches** without ducking.
- **Near misses fill the meter:** passing close by an obstacle tops it up a little, which rewards brave
  play.

**It gets harder as you go** (a banner shows each new stage):

| Stage | From | What's new |
|---|---|---|
| 1 Warm-up | 0 m | Ice blocks and logs. The avalanche is slower than you. A hit makes you stumble and slow down |
| 2 The Gorge | 400 m | Rolling snowballs, crevasses and ice arches. The avalanche speeds up |
| 3 Snowman Alley | 1,000 m | **Moving snowmen** (below). Icy patches that make lane changes slide |
| 4 No Second Chances | 1,800 m | **One hit ends the run.** Faster again. Obstacles come in tighter patterns |
| 5 and on | 2,800 m | Everything speeds up a little more each stage. Every so often the avalanche **surges** ("It's speeding up!") |

**Moving snowmen:**
- **Drifters** slide slowly from one lane to the next and back.
- **Hoppers** wobble as a warning, then hop into your lane when you're close.
- **Snowman walls:** three snowmen across the canyon with one gap that moves.
- **Rollers** stay as they are: giant snowballs rolling at you.

**How the numbers work:**
- Your running speed rises from 10 to 21 m/s, as now. Rush adds about 40%.
- A stumble in stages 1 to 3 slows you for about a second, so the wave gains on you. The avalanche also
  surges about 10 m closer.
- The avalanche starts at about 90% of your speed. It catches up with your running speed around stage 3
  and passes it by stage 4. From then on, only good use of Rush keeps you ahead.
- Even with perfect Rush use, its speed keeps rising slowly, so every run ends. A good run lasts 3 to 5
  minutes.

**The end:**
- You're caught by the wave, hit something in stage 4 or later, or fall into a crevasse.
- The results card shows:
  - your distance and your best;
  - the stage you reached;
  - your closest call, the smallest gap;
  - the Flakes earned, by distance (the first run of the day pays double).
- **No Flakes in the canyon.**

**Kept from today:**
- the daily canyon everyone runs, from the same seed;
- the ghost of your best run (it belly-slides too).

**Fair scores:** Rush means your speed now depends on you, so the server re-runs your run from your key
presses and the day's seed, and checks the distance.

**New animations:** dive onto the belly, the belly slide (with spray and a trail), pop up, pop up and
jump, stumble, look back over the shoulder, and get swallowed by the wave.

#### Frosty Descent: a mountain run with an end

- Take the ski lift (or ride up) to the Summit Hut at the top of Mount Frosty.
- Ride down a marked course of about 800 m to 1 km, about a minute and a half, on your own board or skis
  or a lent starter board.
- Finish under the **Finish Tower** at the ski lodge: a tall timber tower with flags and a big clock.
- Obstacles to avoid:
  - trees, rocks, logs and crevasses;
  - wandering snowmen;
  - ice arches to duck under;
  - in Avalanche mode, the avalanche chasing you down.
- Checkpoints with split times, and a ghost of your best run.

**No pickups.** At the end a card says, for example: **"Congratulations! 1:24.6, a new best (was
1:27.1). Silver. +22 Flakes."** Times also go up on the tower's board.

**Two courses on Frosty:**
- **Frosty Descent:** down the north face; Avalanche mode puts the avalanche behind you.
- **Downhill:** Snow Race's time trial moved onto the mountain, with gates and jumps.

Snow Race's ghosts and the server's time check carry over.

**Fallback:** if the open-world mountain is too heavy for the laptop, the runs load as their own scene of
the same mountain. I'll decide after a frame-rate test.

### 10.8 The Wilds: bandits, wolves, rogue snowmen and rogue yetis

Outside the fence it gets wild, GTA-style, but in cartoon.

**Who's out there:**
- **Grumble Gang bandits:** yetis in masks, at tent camps round campfires. They throw snowballs and steal
  from you if they knock you down.
- **Wolf packs** in the woods, mostly at night. They never cross the fence.
- **Rogue snowmen** that throw snowballs and gang up.
- A **rogue yeti** brute in a cave up the mountain, the toughest of all.

**Fighting:**
- snowballs (as now, plus packed ice balls);
- up close: shoves, belly bumps and a snow-shovel swing;
- the same system the Brawl Ring uses later.

**Warmth is your health:**
- hits chill you, and the fire, the stove and cocoa warm you back up;
- at zero you're knocked out;
- you wake at the Warm-up Clinic, pay 15 Flakes and lose some of what you were carrying.

**Beating them:**
- no blood and no death: a beaten enemy gets dizzy stars, then puffs into snow (wolves run off yelping);
- they leave a loot bag. Walk up and press E to search it, the GTA way.

**Loot:**
- Flakes;
- wolf tufts and fur scraps, for dyes and crafting later;
- coal, carrots and hats from snowmen;
- map scraps that lead to a chest;
- now and then a rare accessory.

**Camps:**
- clear a bandit camp to open its chest;
- camps come back after a while;
- Snow Patrol bounties on the notice board send you to them.

**Safe inside:** no enemies come inside the fence. Fighting townsfolk in there raises Heat in Phase 3.

### 10.9 Animation and physics check

A pass over everything that moves.

**Feet:**
- walking and running speed match the steps, so feet don't slide;
- turning on the spot steps the feet round;
- starting and stopping take a step, and landings squash.

**Slopes and ground:**
- you slow climbing steep slopes and slide down very steep ones;
- deep snow slows you;
- the lake ice is slippery.

**Townsfolk:**
- they walk at their animation's speed and turn smoothly;
- no moonwalking at low frame rates;
- more idles: shivering in a blizzard, warming their hands at fires, chatting in pairs.

**New moves:**
- sit on chairs and benches, lie in bed, open doors;
- carry a board on your back;
- search loot, shovel;
- get knocked down, get dizzy, get back up.

**Riding:** getting on and off, holding on and leaning stay as now. The crash tumble and the drift are
added.

### 10.10 Order to build it

Each step ends in something to play, in my copy first.

- [x] **R1 Riding:**
  - the driving model, the camera and fixed-step physics;
  - the new snowmobile and sled;
  - the snowboard check.
- [x] **R2 Igloos:**
  - walk straight in;
  - sit, sleep and the stove;
  - the wardrobe at home and the inn room;
  - hide players who are inside.
- [x] **R3 Flurry Village:**
  - the round fenced village with its rings, gates, shops and plots;
  - the game gates removed;
  - the Outskirts.
- [x] **R4 Townsfolk:**
  - homes, jobs and routines;
  - shelter from weather and at night;
  - the walking networks;
  - about 14 new townsfolk and the organisations;
  - hosts with game boards.
- [x] **R5 Money and shops:**
  - Flakes only from work;
  - Igloo Estates (small, medium, large);
  - the Powder Garage;
  - the prices above.
- [x] **R6 Avalanche Dash chase:**
  - the avalanche you can see, the chase bar and the camera;
  - Rush (Shift) with its meter, and the belly-slide animations;
  - the stages, moving snowmen and one-hit-ends;
  - pay at the end;
  - the server re-runs each run.
- [x] **R7 Mountain runs:**
  - the ski lift and the Summit Hut;
  - Frosty Descent and Downhill;
  - the Finish Tower and the results card.
- [x] **R8 The Wilds:**
  - Warmth;
  - camps, bandits, wolves, rogue snowmen and the rogue yeti;
  - knockouts and loot.
- [x] **R9 The check:** animation and physics, and frame rate on the laptop.
  - Walk and run no longer skid (the knee bends a beat late, hips level); playback speed matches ground speed (walk / 2, run / 5).
  - Others see your board or skis under you on the mountain.
  - Draw calls (the real cost; triangles are under 1M everywhere): far buildings drop their ink outlines, far snowmen hide. Summit 518 to 281 draws, north gate 751 to 590, plaza 905 to 824. Auto-quality gains two rungs for slow PCs: outlines only within 40 m, then no shadows from tiny props.
  - The Wilds moved inside the world edge (a bandit camp and the rogue yeti cave were at or past 300 m).
- [x] **Campfires (owner request, after R8):** every camp (and each bandit camp) has a live fire that burns down in real time (a log = 6 min, 4 at most); cel flames, embers, sparks, a light pool, smoke and crackle; a kettle on a tripod, a woodpile that restocks, lanterns by the tents. Warm your hands, sit on a log (your wake-up spot after a knockout, no clinic fee), roast a marshmallow (golden = Toasty: the cold bites half as hard for 3 min), pour a cocoa (+30 Warmth), take logs and stoke or relight it, nap in a tent. Bandit fires are theirs (they lounge on the logs) until the camp is cleared. shared/camps.js, server/src/camps.js, client/src/game/campfires.js, test server/test/camps.mjs.

### 10.11 More ideas (my suggestions)

- **Bandit raids:**
  - now and then, at night, the Grumble Gang raids a gate;
  - everyone online can help drive them off;
  - it's a small taste of the co-op still to come.
- **Your garage:**
  - your snowmobile parks at your igloo, and later the phone can call it to you;
  - crash dents get fixed at the Powder Garage, a small Flakes sink.
- **Weather on the road:** blizzards cut how far you see, fresh powder slows vehicles, and ice makes them
  slide.
- **Village days:** a market day with stalls in the plaza, a snowman-building contest, a lantern festival
  at night.
- **A husky pup** to adopt at the trapper's hut: it follows you, and later pulls a dog sled (Phase 6).
- **Photo mode:** pause, move the camera, take a picture.
- **Finding your way:**
  - a village map board at each gate;
  - shop icons on the minimap;
  - a compass strip at the top of the screen out in the Wilds.

---

**Next, planned 2026-11-23 (no code yet): the GTA pass** — nothing floats, vehicles without the spin, a health bar, heat and the Snow Patrol, traffic, missions and more. Plan, lanes and checklist: [docs/gta/README.md](gta/README.md).

## 11. Build order

Each phase ends with a build the owner can play. Phases are merged into the owner's copy when the owner
says so. This is more than the five weeks left before the hackathon closes if everything is done well, so
it's ordered so that wherever we stop, the game is complete. Anything not done by the deadline carries on
afterwards.

### Phase 1: the new look
- [x] New yeti in code: body, long arms, face and expressions, fur, ink outlines
- [x] Animation system in code (idle, walk, run, jump, talk, wave, throw, phone)
- [x] New snowman in code that slides around town and leaves trails
- [x] Footprints, slide trails and snow puffs
- [x] Real six-armed snowflakes; remove the diamond pickups from town
- [x] Outfit sockets plus the first 10 accessories
- [x] Measure frame rate on the owner's laptop

### Phase 2: the open world
- [x] Ground with real slopes, shared by client and server
- [x] Districts, roads and trails; igloo houses replace the current buildings
- [x] LOD and loading the world in squares, with batched drawing
- [x] Weather system (snowfall levels, blizzard, whiteout, aurora)
- [x] Enterable igloos: NPC homes and the Lucky Igloo, with door transitions
- [x] Vehicles v1: a snowmobile and a sled you can get on and off anywhere
- [x] Living streets: townsfolk walking about, sleds and snowmobiles on the roads
- [x] Low graphics setting

### Phase 2R: refine what's built (next; Phase 3 waits)
- [ ] Steps R1 to R9 in section 10.10

### Phase 3: story, Heat and the phone
- [ ] Story chapter 1 (about 5 missions), with in-game cutscenes and mission givers on the map
- [ ] Heat (wanted level) and the Snow Patrol: chases on foot and by snowmobile, losing them, fines
- [ ] NPCs notice you, pause, and offer Talk or Walk away; daily routines; they react to mischief; about six more NPCs
- [ ] Phone v1: contacts, texts, GPS route on the road, Live games, jobs, Flakes balance
- [ ] Radio: Flurry FM with original lofi tracks and a host who talks about the town

### Phase 4: hosts, watching, betting
- Hosts for every game and removing the gates: moved to Phase 2R (R3, R4)
- [ ] Play / Watch / Bet menu; spectator camera; shared betting pots

### Phase 5: money, homes and businesses
- [ ] More jobs and shops (Flakes from work, Igloo Estates and the Powder Garage moved to Phase 2R)
- [ ] Your igloo as a Sui deed; igloo editor with presets, furniture, colours and lights; visit friends
- [ ] Buy businesses that earn Flakes while you're away
- [ ] Outfit shop with real accessories; barber for fur style and dye

### Phase 6: snowboards and more vehicles
- [ ] Full board designer (shape, graphic, bindings); ride on any slope (buying boards and the ski lift moved to Phase 2R)
- [ ] Slopestyle and smart avalanches (Downhill and Frosty Descent moved to Phase 2R)
- [ ] Dog sled, snowplow and ice boat

### Phase 7: fights
- [ ] Brawl Ring: 1v1, 2v2, free-for-all (built on the knockouts from R8)
- [ ] Snowball Showdown tune-up and the Snow Fort mode
- [ ] Whiteout Royale on its own map, single player against 49 bots

### Phase 8: calm things and more story
- [ ] Ice fishing (fish types, rare catches, sell to the fishmonger)
- [ ] Snow globes hidden around the map
- [ ] Stone Slide, Snow Snake, Fox and Geese
- [ ] Story chapters 2 and 3

### Phase 9: sign-in and polish
- [ ] Passkey sign-in, then zkLogin
- [ ] A polish pass: first minute for a new player, sounds, menus, frame rate

### Later (when the owner says)
- [ ] Co-op Avalanche Alarm
- [ ] Story missions with friends (co-op heists)
- [ ] Whiteout Royale with real players, Shinny 3v3, Boardercross with more players
- [ ] Going online: Sui testnet, Walrus testnet, Cloudflare
- [ ] Demo video and the public repo

---

## 12. Choices I've made (the owner can change any of them)

1. **No collecting anywhere, games included** (changed 2026-11-22): no Flakes lie in town or in any game.
   A game pays when you finish, on the results card.
2. **Igloo plots:** there's a limited number in the village's outer ring (12 small, 8 medium, 4 large), so a plot means something; owning one is a
   Sui object.
3. **Brawl style:** cartoon slapstick (shoves, belly bumps, snow pies), not punches, to fit Lofi's tone.
4. **Sign-in:** passkey first, zkLogin second.
5. **Trouble is cartoon mischief, not guns or crime:** snowballs, pranks, borrowed snowmobiles and cocoa
   heists. It keeps the game on Lofi's brand.
6. **Beaten enemies puff into snow:** dizzy stars, a puff of snow and a loot bag. No blood and no death,
   so the Wilds stay on brand.
7. **Sleeping doesn't skip time:** the town clock is shared by everyone. A night in bed gives you
   "Rested" instead.
8. **Town snowmobiles stay free to borrow:** the GTA way. The ones you buy are yours: customised and kept
   in your garage.
9. **Rogue "cages"** in the voice note is read as **rogue yetis**.
10. **The clock is real time, on your own clock** (owner, 2026-11-22): one game day is a real day, and each
    player's sky follows their own time zone (night where you are is night in your game). Players are sent to a
    town in their own time zone, so everyone in a town shares its day and night and its townsfolk keep its
    hours. Aurora Hour is 10 to 11 every night; the mini-games follow the same clock.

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

Written 2026-11-22 from the owner's voice brief. Nothing here is built yet. Each phase ends in a playable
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
| **Mount Frosty** | Ski lift, snowboard trails, Downhill, Slopestyle park, Avalanche Run. Avalanches happen here |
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
  - this powers **Avalanche Run** and later the co-op **Avalanche Alarm**.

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
| **Avalanche Run** | Board down Mount Frosty with a real avalanche chasing you; choose shortcuts and jumps; it speeds up if you crash |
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

The current Dash, Ice Sumo and Snowball Showdown stay. They just move to their hosts.

---

## 9. Sign-in

- **Passkey (first):** sign in with the fingerprint, face or Windows Hello you already use. It makes a Sui
  account with no wallet app and no seed phrase. Sui supports passkey accounts natively, and the Sui
  library this project uses already includes passkey support.
- **zkLogin (second):** sign in with Google to get a Sui address. It needs a Google sign-in app and a
  proving service, so it comes after passkeys.
- Wallet connect and guest play stay.

---

## 10. Build order

Each phase ends with a build the owner can play. Phases are merged into the owner's copy when the owner
says so. This is more than the five weeks left before the hackathon closes if everything is done well, so
it's ordered so that wherever we stop, the game is complete. Anything not done by the deadline carries on
afterwards.

### Phase 1: the new look
- [ ] New yeti in code: body, long arms, face and expressions, fur, ink outlines
- [ ] Animation system in code (idle, walk, run, jump, talk, wave, throw, phone)
- [ ] New snowman in code that slides around town and leaves trails
- [ ] Footprints, slide trails and snow puffs
- [ ] Real six-armed snowflakes; remove the diamond pickups from town
- [ ] Outfit sockets plus the first 10 accessories
- [ ] Measure frame rate on the owner's laptop

### Phase 2: the open world
- [ ] Ground with real slopes, shared by client and server
- [ ] Districts, roads and trails; igloo houses replace the current buildings
- [ ] LOD and loading the world in squares, with batched drawing
- [ ] Weather system (snowfall levels, blizzard, whiteout, aurora)
- [ ] Enterable igloos: NPC homes and the Lucky Igloo, with door transitions
- [ ] Vehicles v1: a snowmobile and a sled you can get on and off anywhere
- [ ] Living streets: townsfolk walking about, sleds and snowmobiles on the roads
- [ ] Low graphics setting

### Phase 3: story, Heat and the phone
- [ ] Story chapter 1 (about 5 missions), with in-game cutscenes and mission givers on the map
- [ ] Heat (wanted level) and the Snow Patrol: chases on foot and by snowmobile, losing them, fines
- [ ] NPCs notice you, pause, and offer Talk or Walk away; daily routines; they react to mischief; about six more NPCs
- [ ] Phone v1: contacts, texts, GPS route on the road, Live games, jobs, Flakes balance
- [ ] Radio: Flurry FM with original lofi tracks and a host who talks about the town

### Phase 4: hosts, watching, betting
- [ ] A host for every game at their venue; remove the gates and portals
- [ ] Play / Watch / Bet menu; spectator camera; shared betting pots

### Phase 5: money, homes and businesses
- [ ] Jobs pay Flakes, with daily limits; shops on Market Row
- [ ] Buy an igloo plot (Sui deed); igloo editor with presets, furniture, colours and lights; visit friends
- [ ] Buy businesses that earn Flakes while you're away
- [ ] Outfit shop with real accessories; barber for fur style and dye

### Phase 6: snowboards and more vehicles
- [ ] Board shop and board designer; board on your back; ride on any slope; ski lift
- [ ] Downhill on the mountain, Slopestyle, Avalanche Run (with smart avalanches)
- [ ] Dog sled, snowplow and ice boat

### Phase 7: fights
- [ ] Brawl Ring: 1v1, 2v2, free-for-all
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

## 11. Choices I've made (the owner can change any of them)

1. **Collecting inside games:** the diamonds go from town. Inside Dash and Downhill, picking things up is
   part of the score, so those become real snowflake shapes rather than disappearing.
2. **Igloo plots:** there's a limited number on Igloo Hills, so a plot means something; owning one is a
   Sui object.
3. **Brawl style:** cartoon slapstick (shoves, belly bumps, snow pies), not punches, to fit Lofi's tone.
4. **Sign-in:** passkey first, zkLogin second.
5. **Trouble is cartoon mischief, not guns or crime:** snowballs, pranks, borrowed snowmobiles and cocoa
   heists. It keeps the game on Lofi's brand.

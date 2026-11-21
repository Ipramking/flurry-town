<p align="center"><img src="docs/media/logo.png" alt="Flurry Town" width="280"></p>

# Flurry Town

**A cozy, cel-shaded yeti town on Sui.** Hang out with other players, meet townsfolk who remember you, play
mini-games, collect Flakes, and own what you earn. Built for **CLAY Hackathon III** (Lofi the Yeti).

> Status: playable locally end to end. The Move package runs on a local Sui network; testnet publishing comes next.
> Nothing here is an official Lofi product: it's an original fan entry. All art, models and music are made from scratch.

| | |
|---|---|
| ![The town at night, Aurora Hour](docs/media/town-aurora.jpg) | ![Sir Flake, pleased with you](docs/media/npc.jpg) |
| ![Avalanche Dash](docs/media/dash.jpg) | ![Snow Race on Flurry Peak](docs/media/race.jpg) |
| ![Ice Sumo](docs/media/sumo.jpg) | ![Snowball Showdown](docs/media/snowball.jpg) |
| ![Lucky Igloo, drawn on Sui](docs/media/lucky.jpg) | ![The Wardrobe](docs/media/wardrobe.jpg) |

## What you can do

| | |
|---|---|
| **The town** | A snowy plaza with a giant tree, cabins, lamps and a forest. Real-time day and night (a 24-minute cycle everyone shares), an aurora after dark, chimney smoke, falling snow. Walk, run, jump, emote, chat. |
| **Townsfolk who remember you** | Six yetis and four snowmen, each with a voice and a role. They hand out daily jobs (find a lost scarf, rush hot cocoa across town before it cools, light the lanterns at dusk, beat a Dash score). Help them and they warm to you; hit one with a snowball and they hold a grudge. Their long-term memories live on **Walrus** through Engram. |
| **Avalanche Dash** | An endless runner down an ice canyon with an avalanche at your heels. Everyone races the same canyon each day, against the ghost of their best run. |
| **Snow Race** | A 1.2 km snowboard time trial down Flurry Peak: kickers, boost pads, spins and grabs, splits, ghosts of the fastest runs. |
| **Yeti Arena** | *Ice Sumo*: up to eight yetis on a melting ice floe; shove, brace, be the last one dry. *Snowball Showdown*: two teams, snow forts, aim with the mouse, three hits freeze, first to 12 wins. Townsfolk fill empty spots. |
| **Lucky Igloo** | A prize wheel where **every spin is drawn on Sui with on-chain randomness**. The odds are public on-chain and on the wheel itself. Prizes are Flakes and looks, never money. |
| **Wardrobe** | Free basic looks, plus premium furs and accessories bought with Flakes and **minted to your wallet** as objects you own. |
| **World events** | *Aurora Hour* every night (golden Flakes rain down) and the odd *Blizzard* (whiteout, wind, Flakes everywhere). |
| **Trophies** | Fourteen to collect: records and podiums on every board, your first win in each arena, Snowball MVP, helping the townsfolk, making friends, a Lucky Igloo jackpot. Each one is **minted to your wallet** the moment you earn it, soulbound. Press **T** for your collection. |
| **Champion statue** | The Avalanche Dash record holder stands in gold in the plaza, wearing their own look. |
| **Sound** | An original lo-fi soundtrack, made in code, with day and night arrangements that crossfade with the sky. |

## How it uses Sui, Walrus and Engram

Real-time play can't be a transaction per footstep, so Flurry Town is a **hybrid**. The game server is the referee
for real-time play; what matters is settled on Sui; memory lives on Walrus.

```mermaid
flowchart LR
  P[Player in the browser] -- WebSocket --> T[Town room<br/>Cloudflare Durable Object]
  P -- runs, spins, buys --> L[Ledger<br/>Durable Object, SQLite]
  T --> L
  L -- verified results, batched,<br/>server pays gas --> S[(Sui<br/>move/flurry)]
  L -- every spin --> R[lucky::spin<br/>Sui Random 0x8]
  T -- NPC diary and<br/>notable moments --> E[Engram] --> W[(Walrus)]
  S -. anyone can read .-> X[Boards, trophies,<br/>cosmetics, odds]
```

**On Sui** (`move/flurry`, 10 Move unit tests):
- `town`: player profiles, a Flakes mirror (credits and in-game spends), and how each NPC feels about each player.
- `board`: per-game leaderboards (Dash points, Race times, Ice Sumo and Snowball Showdown wins). Each Snow Race entry links its replay on Walrus.
- `trophy`: soulbound trophies (`key` only, so they can't be transferred), minted the moment they're earned:
  records, podiums, first arena wins, Snowball MVP, helping the town, friendships, jackpots (`shared/trophies.js`).
- `cosmetic`: furs and accessories as owned objects, with a shop catalogue; wallets show them through Display V2.
- `lucky`: the prize wheel. `spin` is a private `entry` function using `sui::random`, so nothing can wrap it and
  throw away results it doesn't like.

Players sign in with any Sui wallet (a free signed message, no gas). They never pay gas: the server's `GameCap`
key batches verified results into one transaction every few seconds and pays for it.

**Replays on Walrus:** when a Snow Race run makes the on-chain board, the server stores its replay on Walrus
and only then posts the board entry, with the blob id in it. Other players' ghosts are read straight from a Walrus
aggregator (the server's copy is the fallback), so anyone can fetch and check a record run.

**On Walrus, through Engram:** NPCs keep a diary. Notable firsts ("Mochi helped me for the first time…",
"…hit me with a snowball. I won't forget it.") and a daily digest per NPC are saved to Engram, the team-scoped
memory layer on Walrus. When you walk up to an NPC, the server recalls what it remembers about you, so it can
quote its diary. Writes are queued in the background and capped well under the free plan's daily limit.

## Fair play

- The server rebuilds each Dash canyon and Snow Race course from shared code (`shared/`) and rejects runs that are
  faster than physics allows or collect more Flakes than the track holds.
- Town movement is speed-checked (no teleporting), and Flake pickups are distance-checked.
- Daily caps on Flakes earned and on Lucky Igloo spins. The wheel's average payout is a little under the spin cost,
  so it's a Flakes sink, not a faucet.
- Flakes have no cash value and can't be withdrawn.

## Tech

- **Client:** three.js with a custom cel-shading pipeline (toon ramps, fur breakup, ink outlines that follow
  skinning), Vite. PC browsers (Chrome or Edge).
- **Characters and props:** scripted in **Blender** (`art/scripts/`): the yeti (26-bone rig, 14 animations,
  4 accessories), snowmen (4 hats, 10 animations) and the snowboard. No hand-edited models.
- **Server:** Cloudflare Workers + Durable Objects (town rooms, arenas, a SQLite ledger), free tier.
- **Chain:** Sui Move 2024, `@mysten/sui` (gRPC), Sui Random, Display V2.
- **Memory:** Engram on Walrus.
- **Music and sound:** generated in the browser with the Web Audio API.

## Run it locally

You need Node 20+ and, for the chain parts, the [Sui CLI](https://docs.sui.io/guides/developer/getting-started/sui-install).

```bash
# 1. server (Cloudflare Worker, local)
cd server && npm install
printf 'TOKEN_SECRET=%s\n' "$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")" > .dev.vars
npx wrangler dev --port 8787

# 2. client
cd client && npm install && npm run dev     # http://localhost:5173

# 3. optional: the chain, on a local Sui network
sui start --with-faucet --force-regenesis
cd server && node chain/keys.mjs && node chain/publish.mjs --network localnet
# then restart the server: it picks up the deployment from .dev.vars
# a board added later (e.g. snowball) opens on an existing deployment with: node chain/boards.mjs --network localnet
```

Optional: `WALRUS_PUBLISHER` and `WALRUS_AGGREGATOR` in `server/.dev.vars` store board-making replays on Walrus
(testnet: `https://publisher.walrus-testnet.walrus.space`, `https://aggregator.walrus-testnet.walrus.space`; blobs
there are public). `node tools/walrus-mock.mjs` in `server/` is a local stand-in for both, for testing.
`PUBLIC_URL` in `server/.dev.vars` is where wallets fetch trophy art (default `http://localhost:5173`; set it
to the deployed site). `ENGRAM_API_KEY` in `server/.dev.vars` (a team key that can only save and recall) turns on NPC memories.

**Tests:** `server/test/*.mjs` (sign-in and anti-cheat, NPCs, arenas, shop, Lucky Igloo) run against
`wrangler dev`. `client/tools/*.mjs` play the game headless and take screenshots. Run `sui move test` in `move/flurry`.

## Layout

```
art/      Blender scripts (yeti, snowman, snowboard) and exported models
client/   the game (three.js): town, games, UI, sound
server/   Cloudflare Worker: town rooms, arenas, ledger, chain writer, NPC brain
shared/   code the client and server both run: tracks, physics, prize table, catalogue, events
move/     the Sui Move package
plan/     the work plan, checklist and the owner's brief
```

## Credits

Made for CLAY Hackathon III. Inspired by Lofi the Yeti; no official artwork is used or included.

# CLAY Hackathon III submission: Flurry Town

Everything the form asks for, ready to paste. Items marked **TODO** need the owner (links and the testnet publish).

## Title

**Flurry Town**

## Tagline (one line)

A cozy, cel-shaded yeti town on Sui where the townsfolk remember you, every game result is settled on-chain, and
every prize wheel spin is drawn with Sui's own randomness.

## Short description (under 300 characters)

Flurry Town is a 3D multiplayer yeti town on Sui. Meet townsfolk who remember you (memories on Walrus), play
Avalanche Dash, Snow Race, Ice Sumo and Snowball Showdown, spin a provably fair prize wheel, and own the looks you earn.

## Long description

Flurry Town is a cozy, cel-shaded multiplayer town for yetis, built for CLAY Hackathon III. You walk a snowy plaza
with other players under a real-time day and night sky, collect Flakes, chat, emote, and step through gates into
mini-games:

- **Avalanche Dash:** an endless runner down an ice canyon with an avalanche at your heels. Everyone runs the same
  canyon each day, against the ghost of their best run.
- **Snow Race:** a snowboard time trial down Flurry Peak, with tricks, boost pads and ghosts of the fastest riders.
- **Yeti Arena:** *Ice Sumo* (shove everyone off a melting ice floe) and *Snowball Showdown* (team snowball fights
  with forts, aiming and freezes).
- **Lucky Igloo:** a prize wheel where every spin is a Sui transaction using on-chain randomness, with public odds.

The town is alive. Six yetis and four snowmen give out daily jobs, gossip about the leaderboards, and **remember
you**: help them and they warm to you, hit one with a snowball and they hold a grudge. Their long-term memories are
saved to Walrus through Engram, so an NPC can quote its diary back to you days later. Aurora Hour rains golden
Flakes every night, blizzards roll in, and the Avalanche Dash record holder stands in gold in the plaza.

**On Sui:** real-time play is refereed by the game server; what matters is settled on-chain. The Move package keeps
player profiles and a Flakes mirror, per-game leaderboards (each entry can link a Walrus replay), soulbound trophies,
cosmetics minted to the player's wallet, how each NPC feels about each player, and the Lucky Igloo wheel (a private
`entry` function using `sui::random`). Players sign in with any Sui wallet and never pay gas: the server batches
verified results and pays for them.

Everything is original: the characters are modelled from Blender scripts, the town and games are built in code, and
the lo-fi soundtrack is generated in the browser. Flakes have no cash value; chance games pay Flakes and looks only.

## Track

Build a mini-game featuring Lofi (a town of mini-games starring a yeti).

## Links

- **Logo (1:1):** `docs/media/logo.png`
- **GitHub repo (public):** TODO (owner: which account, and OK to push)
- **Demo video (3 to 5 min):** TODO (script in `docs/VIDEO.md`)
- **Website (playable):** TODO (owner: OK to deploy the client and the Worker)
- **Sui Package ID (testnet):** TODO (owner: OK to publish; `node server/chain/publish.mjs --network testnet`)

## Tech in one breath

three.js (custom cel shading, ink outlines), Blender (scripted models and animations), Cloudflare Workers and Durable
Objects (rooms, arenas, ledger), Sui Move 2024 (`sui::random`, Display V2), `@mysten/sui` over gRPC, Engram on
Walrus, Web Audio.

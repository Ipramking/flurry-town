# Flurry Town: work plan

Working title. A 3D, cel-shaded multiplayer yeti town on Sui for **CLAY Hackathon III** (Lofi the Yeti).
Players connect a Sui wallet, walk around a snowy starter town with other players, and enter gates
to mini-games (endless runner, snowboard race, snowball fight, random gate). They earn in-game currency and
spend it on looks. There's a day/night cycle and leaderboards in town. The characters are built in Blender and
match the Lofi ink-art style.

Owner briefs are saved word for word in [`briefs/`](briefs/). Progress lives in [`CHECKLIST.md`](CHECKLIST.md).
What already exists is in [`AUDIT.md`](AUDIT.md). Each lane has its own file in [`lanes/`](lanes/).

## Hackathon facts (from the event page and announcement)
- Prize pool across all tracks: $1,500 / $700 / $250. Track: "Build a mini-game featuring Lofi".
- Kicked off 2026-11-16 and runs "through the end of the year". **The exact cutoff isn't published. Confirm it (open question 1).**
- Submission needs: title, description, 1:1 logo, **public GitHub repo**, **3–5 min demo video**. A website is
  "highly recommended". A Sui Package ID is optional.
- Judged by the Lofi team. No published rubric.

## Scope and cut line
| Must (the entry) | Should | Could |
|---|---|---|
| Wallet sign-in, town with other players + bots, day/night, leaderboard board, collectible currency, **Avalanche Dash** (endless runner) end to end, deployed site, demo video, public repo | **Snow Race** (snowboard time trial vs ghosts), wardrobe (fur colours + accessories bought with currency), Sui package with trophies | **Snowball Showdown** (live arena), more mini-games, live multiplayer race, holder perks, music |

Rule: nothing from a right-hand column starts until everything to its left works "perfectly" (owner's words) on the owner's laptop.

## Lanes
| Lane | What | Lives in | Depends on |
|---|---|---|---|
| [A. Art](lanes/A-art.md) | Characters, accessories, game props, animations (Blender scripts only) | `art/` | nothing |
| [B. Client](lanes/B-client.md) | three.js app: rendering, controller, camera, town, day/night, audio, performance | `client/` | A (models) |
| [C. Games](lanes/C-games.md) | Gates, Avalanche Dash, Snow Race, Snowball Showdown, results/rewards | `client/src/games/` | B, D |
| [D. Server](lanes/D-server.md) | Node server: auth, town room, bots, economy ledger, leaderboards, hosting | `server/` | E (auth) |
| [E. Sui](lanes/E-sui.md) | Wallet connect, sign-in, Move package (trophies), gas, holder perks | `client/src/sui/`, `move/` | nothing |
| [F. UI/UX](lanes/F-ui.md) | Title/wallet gate, HUD, wardrobe/shop, leaderboards, settings, mobile controls | `client/src/ui/` | B, D |
| [G. Ship](lanes/G-ship.md) | Repo, deploys, README, demo video, logo, submission, organizer comms | repo root | all |

Lanes are separable so several AIs or people can work at once. Read the contracts below before touching another lane's interface.

## Order (milestones)
| # | Milestone | Dates (2026) | Done means |
|---|---|---|---|
| M0 | Art pipeline + hero yeti | Nov 20–21 | **done**: yeti v3, toon viewer, screenshot tool |
| M1 | Core feels right | Nov 22–28 | You walk your yeti around the town in Chrome on PC, with day/night, shadows and glow, ≥30 fps on the owner's laptop, after a wallet sign-in or as a guest |
| M2 | Town alive | Nov 29–Dec 5 | Other players and bots visible, emotes, chat bubbles, collectible currency saved on the server, leaderboard board, gates with prompts |
| M3 | Game 1: Avalanche Dash | Dec 6–12 | Gate → run → score → reward → leaderboard → back to town, with a ghost of your best run |
| M4 | Game 2: Snow Race | Dec 13–18 | Snowboard time trial vs ghosts, rewards, leaderboard |
| M5 | Economy + Sui | Dec 14–24 (parallel) | Wardrobe purchases work. Trophy package on testnet, Package ID in README |
| M6 | Game 3: Snowball Showdown | Dec 19–23 | Arena with bots, plus live players when online |
| M7 | Ship | Dec 24–29 | Deployed, demo video, README, logo, submitted by **Dec 29** (buffer to Dec 31, pending the real cutoff) |

## Contracts (interfaces between lanes)
**Assets (A → B, C).**
- Blender is Z-up with the front at −Y. Export via `ftlib.export_glb` gives glTF Y-up with the front at +Z. 1 unit = 1 m.
- Assets are scripts in `art/scripts/`. Never hand-edit a GLB.
- Materials come only from `ftlib.PALETTE`. Names drive behaviour:
  - `Fur` gets fur breakup and is the runtime tint target.
  - `Ink*` is never outlined.
  - `Emit*` glows and is not outlined.
- Object custom props are exported as glTF extras:
  - `outline` is the ink width in metres. 0 means no outline.
  - `accessory` is a tag, and the object is hidden unless equipped.
  - The `jersey` accessory hides `Yeti_FurTorso`.
- Yeti bones (26): root, hips, chest, neck, head, jaw, eye_L/R, lid_L/R, and upper_arm/forearm/hand/thigh/shin/foot _L/_R.
- Clips:
  - Loops: idle, walk, run, wave, cheer, dance, sit, board, talk.
  - One-shot: jump, throw.
- `npm run sync-art` copies `art/out/*.glb` to `client/public/models/`.

**Look (B).** `client/src/toon.js` is the only place that defines cel shading, fur breakup, rim and ink outlines.
New scenes call `applyToon()`. `client/src/lighting.js` holds the day/night rigs.

**Day/night (B, D).** No network sync is needed. Every client computes
`phase = (Date.now() / 1000 % 1440) / 1440` (a 24-minute cycle from UTC), so everyone sees the same sky.

**Auth (E ↔ D).**
1. `GET /auth/nonce?addr=` returns `{nonce}`.
2. The wallet signs `Flurry Town sign-in: <nonce>` with signPersonalMessage. This costs no gas.
3. `POST /auth/verify {addr, signature}` returns `{token}` (24 h). The server verifies with the Sui TS SDK.

No private keys or seed phrases ever leave the wallet.

**Town room (B/C ↔ D), draft.**
- Client → server:
  - `hello{token}`
  - `move{x,z,ry,anim}` at 10 Hz
  - `emote{name}`
  - `chat{text ≤ 80}`
  - `collect{id}`
- Server → client:
  - `state{players[{id, name, fur, acc[], x, z, ry, anim}]}`
  - `flakes[{id,x,z}]`
  - `balance{flakes}`
  - `chat{id,text}`
- Up to 30 players per room. Extra rooms open automatically.

**Runs and rewards (C ↔ D).**
1. `POST /runs/start {game, mode}` returns `{runId, seed}`. `mode` is `daily` (today's shared track) or `random`.
2. `POST /runs/finish {runId, durationMs, ...claim}` returns `{score, reward, capped, best, rank, balance}`.
   Dash claims `{distance, flakes}`. Snow Race claims `{timeMs, splits, flakes, ghost}`.
3. `GET /ghosts?game=race&n=3` returns the fastest runs' replays to race against.

The server rebuilds the track from the run's seed (code shared with the client in `shared/`), checks the time
window, the speed curve and what the track actually holds, recomputes the score, and applies daily earn caps.

**Economy (D, F).**
- Currency is "Flakes" (working name). It's off-chain, server-authoritative and keyed by wallet address.
- Earn: town collectibles, game rewards, daily caps.
- Spend: fur colours and accessories.
- **No real $LOFI payouts and no cash value.**

**Sui package (E → G).** `move/flurry`. A `Trophy` object (key only, so it can't be transferred) is minted by
an `AdminCap` holder to weekly winners. It goes on testnet first. Mainnet is decided in M5.

## Defaults and decisions
- **Client:** Vite 8 + three 0.187, Chrome on PC **only**. The owner dropped the mobile version on 2026-11-21, so there are
  no touch controls, no phone layouts and no phone-driven quality cuts.
- **Server:** Cloudflare Workers + Durable Objects. One Durable Object per town room (WebSockets with hibernation)
  plus SQLite storage for the ledger and leaderboards. Free tier, no sleeping, no budget needed.
- **Wallets:** Sui Wallet Standard via dapp-kit, so Slush and other Sui wallets work through one button.
- **Art:** characters and accessories in Blender (owner's rule). Environment and town in code, which the owner allowed.
- **Performance:** ≥30 fps at 1280×720 on the owner's laptop (Intel UHD 620, 8 GB). Under 300 draw calls and
  under 300k triangles on screen. Distant yetis use `yeti_lod1.glb`.
- **Graphics (PC, upgraded after mobile was dropped):** real-time cel shadows, bloom on glowing things, night aurora,
  glinting snow, chimney smoke, dense forest, full-detail yetis up close. **Auto quality:** if a PC holds under 40 fps,
  bloom turns off first, then shadow resolution drops. No manual "low" mode is needed.

## Changes from earlier ideas
- The first proposal built Snow Race first. The owner's brief puts the endless runner first, and it needs no netcode, so **Avalanche Dash is game 1**.
- "High-poly characters" became **cel-shaded low-poly that reads as HD** (owner agreed: "won't take much").
- Unity was floated and dropped for three.js. Reasons: weak laptop, no GUI access for Claude, slow WebGL loads.
- The owner wants a wallet required to play. A guest "try one run" for judges without a wallet was suggested and is **still open**.

## Owner decisions (2026-11-21)
1. Deadline and likeness permission: **parked for now**. Keep building and revisit before M7.
2. Guest "try one run" without a wallet: **yes**. Guests can walk the town and play one run per session. Nothing is saved.
3. Names: **Flakes** (currency) and **Flurry Town** (game).
4. Sui: **testnet first**. Mainnet is decided later.
5. Hosting budget: **none**. So the server runs on the **Cloudflare free tier (Workers + Durable Objects with SQLite)**,
   which doesn't sleep like other free hosts. The client goes on Cloudflare Pages (free). Check the free-tier limits when D1 starts.
6. Music: **both**. A lo-fi loop we generate ourselves, plus CC0 tracks (credited in the README).

## Rules for anyone working on this
- Visual work isn't done until you've looked at `node tools/shot.mjs` screenshots (in `client/`).
- No push or deploy without the owner's explicit OK each time. No AI attribution lines in commits.
- No secrets in the repo. Generate a new Sui deployer key for the Move package and keep keystores out of git.
  (No wallet was ever logged in on the dev PC, owner confirmed 2026-11-21.)
- Tick boxes in the lane file and `CHECKLIST.md` as you go. Pass the audit gate before marking a milestone done.

# Checklist

Each milestone has three gates:
- **Start:** what must be true before work begins.
- **Done:** what you can demonstrate.
- **Audit:** the review that must pass before the milestone counts.

Tick parts in the lane files. This page tracks gates.

## M0: Art pipeline + hero yeti (Nov 20–21) ✅
- [x] Start: Blender installed, references collected
- [x] Done: yeti v3 GLB (26 bones, 11 clips, 4 accessories) + cel-shaded viewer + screenshot tool
- [x] Audit: face, body, lineup and move-set screenshots reviewed (`client/shots/`)

## M1: Core feels right (Nov 22–28)
- [x] Start: plan agreed by owner (2026-11-21, "go")
- [x] Start: git repo created (G1, local only)
- [x] B1 app shell · B2 toon + shadows + glow halos (bloom opt-in) + aurora · B3 controller + camera · B4 town · B5 day/night
- [x] E1 wallet connect · E2 sign-in (client side; the server verifies from M2) · F1 title / wallet gate + guest
- [ ] Done: sign in (or play as guest), then walk the yeti round the town on PC and watch day turn to night. Guest path verified headless. **Real wallet sign-in needs the owner's browser (Slush on testnet)**
- [ ] Audit: ≥30 fps on the owner's laptop. **Measured 56–60 fps** in headless Edge on the UHD 620, no console errors. Still needs the owner to try the controls

## M2: Town alive (Nov 29–Dec 5)
- [x] Start: M1 audit passed (owner said "go", owner's own control test still welcome)
- [x] D1 server scaffold · D2 auth verify · D3 town room · D4 bots · D5 ledger · D6 board API (Flakes today; per-game boards come with M3)
- [x] B4 town + gates · F2 HUD (online, chat, toasts) · F4 live leaderboard board · A2 extra cosmetics (moved to M5)
- [x] Done: two browsers see each other move, emote and chat (tools/multi.mjs). Signed-in Flakes are saved in the Ledger. Six bots fill an empty town
- [x] Audit: 20 simulated players + 6 bots = **31 fps** on the owner's laptop (frustum culling, draw cap of 16 yetis, 3 full-detail). Server tests pass: forged signature, fake nonce, double collect, teleport (server/test/e2e.mjs)

## M3: Game 1, Avalanche Dash (Dec 6–12)
- [x] Start: M2 audit passed
- [x] C1 gate flow · C2 runner · C5 results/rewards · A4 runner props (procedural, instanced) · F6 results screen
- [x] Done: gate → run → score → reward → leaderboard → back to town, with a ghost of your best run
  (tools/dash.mjs: full flow, both finales, Mystery gate, ghost on a second visit, 60 fps headless; rewards in e2e)
- [x] Audit: scripted fake scores are rejected (e2e: impossible distance, more Flakes than the track holds, a run finished
  twice, someone else's run). 5-minute soak (`tools/dash.mjs --god --sample 30`): 60 fps throughout, JS heap flat at
  39–57 MB, GPU geometry/texture counts constant, 120–125 draw calls; the 5.6 km run was accepted by the server

## M4: Game 2, Snow Race (Dec 13–18)
- [x] Start: M3 audit passed
- [x] C3 track, snowboard physics, checkpoints, ghosts · A4 snowboard prop · A6 board stance + grab clip
- [x] Done: a full time trial against ghosts (your best + the server's fastest), rewards, leaderboard page on the town
  board (tools/race.mjs: two visits, 0:58.97 beat 1:00.09; server e2e: 25/25 incl. 6 race checks)
- [x] Audit: corduroy piste, poles and banners read at 130 km/h; the rider moves on the analytic surface, so it can't
  fall through; 60 fps headless, 185–203 draw calls, 128–149k triangles (was 370 calls before instancing the obstacles,
  baking the board and culling static props)

## M5: On-chain core (Nov 22–Dec 1)
- [x] Start: M2 ledger live, owner chose the hybrid chain layer (2026-11-21)
- [x] E3 Move package `move/flurry` (Town, Board, Trophy, Cosmetic, GameCap, Display V2) with `sui move test` (8/8). **Testnet publish waits for the owner's OK**
- [x] D9 chain writer: batched, server-paid (credits, debits, NPC standing, board posts, cosmetic mints), verified on a local Sui network · [x] D10 Walrus replay upload (board-making Snow Race runs; ghosts read from the aggregator; server/test/walrus.mjs against tools/walrus-mock.mjs; the real testnet publisher waits for the owner's OK)
- [x] F3 wardrobe/shop minting Cosmetic objects to the buyer (server pays gas, so no sponsored player tx needed) · [ ] E5 zkLogin (could)
- [ ] Done: a verified Dash/Race result shows on the on-chain board with a replay link; a cosmetic bought with Flakes is owned on testnet
- [ ] Audit: Move tests pass, fresh deployer key never printed or committed, owner OK'd the testnet publish, Package ID in README

## M6: NPCs, missions, memory (Dec 2–9)
- [x] Start: standing lives in the Ledger now; the on-chain mirror (town::record) follows the M5 publish
- [x] A7 snowman NPC model (Blender) · H1 NPC agents in the town room · H2 jobs (lost items, cocoa runs, Dash challenges, lanterns at dusk; daily per NPC)
- [x] H3 reputation (help/hurt/gift/jobs) · H4 Engram memory (queued saves, prefetched recalls; verified live) · H5 templates (Workers AI flavour coded, binding added at deploy)
- [x] H6 gossip from the boards (top, richest, most determined) · [x] H7 champion statue in the plaza
- [ ] Done: help an NPC, leave, come back: it remembers you by name and says so; hurt one and it holds a grudge
- [ ] Audit: Engram saves stay under the daily limit; no NPC line leaks a full address or anything unkind

## M7: Arenas (Dec 10–16)
- [x] Start: M6 done (2026-11-21)
- [x] C4 Ice Sumo (shrinking floe, knock-outs; tools/sumo.mjs 60 fps, server/test/arena.mjs 12/12) · [x] D8 arena rooms + bots · [x] C6 Snowball Showdown (teams, forts, mouse aim, freezes; 13/13 server checks, tools/snowball.mjs 45 fps) · [ ] F7 spectate + predict (should)
- [x] Done: a round vs bots in each arena (a second browser joins the same room: same code path as bots)
- [x] Audit: hits feel fair at 150 ms simulated latency (throws predicted, hits judged against the thrower's screen: server/test/aim-sim.mjs 150 ms 45% -> 51%, ~flat 0-250 ms; tools/aim.mjs via server/tools/lagproxy.mjs: every throw drawn at once, none refused); results reach the on-chain board (server/test/snowball-chain.mjs)

## M8: Lucky Igloo + world events (Dec 17–21), cut first if late
- [x] C7 Lucky Igloo wheel (`sui::random`, Flakes/cosmetics only, odds shown on the wheel and on-chain, 20 spins a day) · [ ] ice fishing · [ ] snow globes
- [x] H8 Aurora Hour + Blizzard (shared clock, golden Flakes, whiteout) · [ ] Avalanche Alarm (co-op)
- [ ] Done: a provably fair spin on testnet, paid in Flakes, prize visible in the wardrobe
- [ ] Audit: no cash value anywhere; odds match the Move code

## M9: Ship (Dec 22–29)
- [ ] Start: Must column of the cut line complete
- [ ] G2 deploy · [x] G3 README (draft) · G4 demo video · G5 logo + description + submit · G6 organizer comms closed
- [ ] Done: submitted, links work in a fresh browser with a fresh wallet
- [ ] Audit: owner watched the video and clicked through the live site

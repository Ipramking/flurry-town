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

## M5: Economy + Sui (Dec 14–24, parallel)
- [ ] Start: M2 ledger live
- [ ] F3 wardrobe/shop · E3 Move package on testnet · E4 gasless trophies · D5 spend
- [ ] Done: buy a colour or accessory with Flakes and see it on other players. Trophy minted on testnet. Package ID in README
- [ ] Audit: Move tests pass, no secrets committed, fresh deployer key used

## M6: Game 3, Snowball Showdown (Dec 19–23), cut first if late
- [ ] Start: M3 audit passed, M4 done or dropped
- [ ] C4 arena + D8 room + bots
- [ ] Done: a round vs bots, and vs a second browser
- [ ] Audit: hits feel fair at 150 ms simulated latency

## M7: Ship (Dec 24–29)
- [ ] Start: Must column of the cut line complete
- [ ] G2 deploy · G3 README · G4 demo video · G5 logo + description + submit · G6 organizer comms closed
- [ ] Done: submitted, links work in a fresh browser with a fresh wallet
- [ ] Audit: owner watched the video and clicked through the live site

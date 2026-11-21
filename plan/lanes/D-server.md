# Lane D: Server (Node)

This lane lives in `server/`. Read the Auth, Town room, Runs and Economy contracts in `../README.md` first.

**Decided (2026-11-21):** the owner has no hosting budget, so the server is Cloudflare Workers + Durable Objects
(free tier, SQLite-backed, WebSocket hibernation). Develop with `wrangler dev`. Deploys need the owner's OK.

## D1 Scaffold (M2)
- [x] Worker project (`server/`), wrangler config, Durable Objects: `TownRoom` (one per room) + `Ledger` (one)
- [x] `/health`, CORS (allow-list; any localhost origin only when the Worker itself runs locally)
- [ ] check the current free-tier limits before deploying and note them here

## D2 Auth
- [x] `/auth/nonce` (stateless HMAC, 10 min) and `/auth/verify` (Sui signature check, zkLogin via testnet GraphQL), 24 h HMAC token
- [ ] rate limits on auth and runs

## D3 Town room
- [x] join with token (or guest), presence, 10 Hz state, server speed check (teleports ignored)
- [x] chat (≤80 chars, control characters stripped, 0.7 s spam gap), names from a short address
- [x] room directory in the Ledger, new room at 30 players
- [ ] word filter for chat

## D4 Bots
- [x] six bots walk a waypoint graph (plaza ring + gate paths), stop for emotes
- [ ] fill empty arenas (M6)

## D5 Economy ledger
- [x] balances, earn log, daily cap (300 Flakes/day), guests get session-only Flakes
- [x] town Flakes spawn and respawn (25–50 s); the server checks distance before granting a `collect`
- [ ] spend (wardrobe, M5)

## D6 Leaderboards
- [x] "Flakes collected today" top 5 on the town board
- [x] Avalanche Dash: `/runs/start` (daily seed or random) and `/runs/finish`; the server rebuilds the track from the seed
  (`shared/dash-track.js`) and rejects claims faster than the speed curve or with more Flakes than that stretch holds;
  all-time best per wallet, rank, rewards (score/60, max 40) under the daily cap; guests score but earn nothing
- [x] Snow Race (M4): every checkpoint split is checked against a perfect run computed from the shared course (always
  tucked, every boost and trick bonus); faster than 85% of it is rejected, as are splits out of order or more Flakes than
  the course holds; fastest time per wallet, lower is better; reward 6 + Flakes/2 + a bonus under par (max 40)
- [x] ghosts: the best run's replay per wallet (10 Hz, checked and size-capped), `GET /ghosts?game=race&n=3`
- [ ] daily and weekly boards per game

## D7 Persistence and hosting
- [x] Durable Object SQLite tables (balances, earn_log)
- [ ] Cloudflare deploy (free tier), `wrangler secret put TOKEN_SECRET`, never in the repo (needs the owner's OK)

## D8 Snowball room (M6)
- [ ] server-authoritative hits, lag compensation, bots

# Lane D: Server (Node)

This lane lives in `server/`. Read the Auth, Town room, Runs and Economy contracts in `../README.md` first.

**Decided (2026-11-21):** the owner has no hosting budget, so the server is Cloudflare Workers + Durable Objects
(free tier, SQLite-backed, WebSocket hibernation). Develop with `wrangler dev`. Deploys need the owner's OK.

## D1 Scaffold (M2, a stub is enough for M1)
- [ ] Worker project (`server/`), wrangler config, one Durable Object class per town room
- [ ] `/health`, CORS for the client origin, check the current free-tier limits and note them here

## D2 Auth
- [ ] `/auth/nonce` and `/auth/verify` (Sui signature check), 24 h token
- [ ] rate limits on auth and runs

## D3 Town room
- [ ] join with token, presence, 10 Hz relay (clients interpolate)
- [ ] emotes, chat (≤80 chars, basic filter), names from a short address or nickname
- [ ] open a new room at 30 players

## D4 Bots
- [ ] wander graph around the town, idle emotes, fill empty arenas

## D5 Economy ledger
- [ ] balances, earn events, daily caps, spend, audit log
- [ ] town flakes spawn and respawn. The server checks distance before granting a `collect`

## D6 Leaderboards
- [ ] per game: daily, weekly, all-time. Run validation. Top-N API

## D7 Persistence and hosting
- [ ] Durable Object SQLite schema and migrations (ledger, leaderboards, runs)
- [ ] Cloudflare deploy (free tier), secrets via `wrangler secret`, never in the repo

## D8 Snowball room (M6)
- [ ] server-authoritative hits, lag compensation, bots

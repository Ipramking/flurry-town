# Lane P: betting and buying power

**The owner's decision (2026-11-23):** "i want betting and buying power". It overrides the brainstorm's "no betting and
no buying power" rule. Everything else in BRAINSTORM.md section 13 stays.

## Default: Flakes only (the owner confirms or changes)

Both are planned with **Flakes** (the in-game currency, earned by playing), not SUI or any real money.

**Why Flakes by default:**
- **Real-money betting is gambling.** Betting SUI or any token needs gambling licences, 18+ age checks and blocking whole
  countries. It doesn't fit a family-friendly game, or a hackathon entry.
- **Buying power with real money** brings back the "Flakes can be bought" rule the owner already turned down (lane K
  safety rules) and makes competitions pay-to-win.

**The earned-only rule is bent once, on purpose.** "No Flakes without earning them" stays true for everything except
betting:
- a winning bet pays out Flakes you didn't work for;
- but those Flakes come only from other players' stakes, so betting never creates new Flakes;
- every stake was earned by real work first.

## P1 Betting

- [ ] **P1a What you can bet on.**
  - Brawl Night brackets, the Frost Cup, speed skating, the Mountain Cup, boardercross, sled and snowmobile races,
    snowball arena matches.
  - Duels you set up with a friend (P1d).
  - **Not** anything decided by votes (the Snowman Showdown) or by luck alone.
- [ ] **P1b How it works: a shared pool, not a bookmaker.**
  - Every stake on an event goes into one pool. When the result is in, the winners split the pool in proportion to what
    they put in.
  - A small fee (5%) is burned: those Flakes are removed from the game, which keeps prices steady.
  - Live odds come from the pool and are shown as it fills.
  - The server holds the stakes and pays out automatically when the result is final.
- [ ] **P1c Where.** The **Flurry Tote** booth at the rink and at the ski lodge (staffed, lane M), and a "Bets" page in
  the phone (lane J1).
- [ ] **P1d Duels.**
  - Challenge another player to a 1v1 (a Brawl, a race, a snowball duel) and each puts in the same stake.
  - The server holds both stakes until the result; the winner takes both, minus the 5% fee.
  - Both players must accept. Either can cancel before the start.
- [ ] **P1e Fair play.**
  - **No betting on an event you're in,** except a duel, where you can only back yourself (that stops anyone losing on
    purpose).
  - **Townsfolk racers' results** are worked out by the server with seeded randomness, which can be checked afterwards.
    That could use Sui's on-chain randomness, as the Lucky Igloo wheel does.
  - **Every result comes from the server,** never the client.
  - **Anyone caught fixing a duel** (two accounts passing Flakes back and forth) loses betting access.
- [ ] **P1f Limits that protect players.**
  - A daily cap on stakes (default 100 Flakes) and a per-bet cap (default 25).
  - Guests and brand-new players can't bet (default: from level 5, or 3 days of play).
  - "Take a break from betting" in settings: 1 day, 1 week or 1 month, and it can't be undone early.
  - A clear history in the phone: what you staked, won and lost.

## P2 Buying power

- [ ] **P2a Gear with real stats,** bought with Flakes at the right shop:

  | Gear | Stats |
  |---|---|
  | Boards and skis | Speed, grip |
  | Skates | Speed, spin |
  | Gliders | Glide, turning |
  | Vehicles | Top speed, handling |
  | Brawl mittens | Shove power |
  | Slingshots | Range |
  | Padding | Armour |
  | Sled dogs | Stamina |

  Tiers go Basic, Club, Pro, then Legend.
- [ ] **P2b Tuning and upgrades.** The garage and the workshop tune what you own (+speed, +grip, and so on), in steps that
  cost more each time.
- [ ] **P2c Consumables.**
  - Board wax: speed for a day.
  - Grip spray: for a Brawl.
  - Energy snacks: stamina.
  - Hot drinks: Warmth.
- [ ] **P2d Competitions stay winnable by skill.**
  - Ranked events (Frost Cup, Mountain Cup, Brawl Night) run two classes: **Open** (any gear) and **Equal** (everyone on
    the same gear).
  - Each class has its own leaderboard and its own bets, so money can buy an edge in Open, and skill alone wins Equal.
- [ ] **P2e Real money? Not by default.** Selling stats gear for SUI would be pay-to-win for real money and would undo
  the owner's "Flakes can't be bought" rule. If the owner wants it, premium gear could be sold for SUI through the
  player's own wallet (approved in their wallet, lane K), kept out of the Equal class.

## Open questions for the owner

1. **Betting:** with Flakes only (default), or with real SUI? Real money needs licences and 18+ checks.
2. **Buying power:** with Flakes only (default), or also gear sold for real SUI?
3. Are the default limits OK? 100 Flakes a day, 25 a bet, the 5% fee, level 5 to start.

## Files

shared/betting.js (new: events, pools, limits), server/src/betting.js (new: stakes, pools, payouts, duels; mixed into
TownRoom), server/src/ledger.js (stakes, holds, history, limits), shared/shop.js (stats gear tiers, consumables),
client/src/ui (Tote booth, phone Bets page).

## Checks

- **Pools:** every pool pays out exactly what went in minus the fee; the sum of all players' Flakes before and after an
  event differs only by the fee.
- **Limits:** caps and the break setting can't be got round, including through duels between two accounts (server
  tests).
- **Classes:** Equal-class results use only the standard gear.

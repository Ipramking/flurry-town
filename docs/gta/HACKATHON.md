# Giving us the best chance at CLAY Hackathon III

**Honest note:** nobody can guarantee a win. The Lofi team judges, with no published rubric. What we can do is make the
entry the most fun, most polished and most "Lofi" thing they see, and make it effortless to judge.

## What we know (from earlier notes, 2026-11-20)

- **Run by** Lofi the Yeti (Sui).
- **Prizes:** one pool across all tracks ($1,500 / $700 / $250).
- **Tracks:** Lofi mini-game, AI product, open.
- **To submit:**
  - title and description;
  - a 1:1 logo;
  - a public GitHub;
  - a 3 to 5 minute demo video;
  - a website (recommended);
  - a Sui package id (optional).
- **Timing:** runs to the end of 2026. The exact cutoff wasn't on the site.
- **The deadline:** still not confirmed. The owner decided not to contact the Lofi team, so we watch the hackathon page
  and plan for an early-to-mid December finish to be safe. Using Lofi's likeness stays the owner's call.

## What wins with a team judging by feel

1. **It's unmistakably Lofi.** The yeti look, the lofi music vibe, the cosy snow world. A town built for their
   community.
2. **It's fun in the first minute.** No wallet needed to start (guest, passkey or Google), something to do straight away,
   a town that's never empty (bots and townsfolk).
3. **It's polished, not just big.** No floating buildings, no spinning riders, no crashes, a steady frame rate on a
   normal laptop. One rough edge in the video costs more than one missing feature.
4. **It uses Sui for real.**
   - your wallet in the phone;
   - trophies and looks you actually own;
   - on-chain randomness for the prize wheel;
   - Walrus for NPC memory (and replays and photos);
   - sponsored gas so nobody needs SUI to start.
5. **It has an AI story.** Townsfolk who remember you, through Engram on Walrus. That touches the AI track too.
6. **The video sells it.** Three minutes, one smooth path (below), real gameplay, music, no dead air.

## The demo path (the video, and what must be perfect)

1. Sign in with a passkey in seconds. Your yeti walks out into the snowy village at golden hour.
2. A townsfolk greets you by name and remembers last time. They lend you their snowmobile when you ask.
3. Drive to the mountain with auto-drive from the phone map. The ride is smooth and the turns don't spin.
4. Chairlift up. Talk to the glider instructor, take off, ride a thermal, and soar over the whole valley. Land on the
   bullseye.
5. A quick terrain-park run with a trick combo, and a medal.
6. Evening at the Frozen Lake: Brawl Night on the rink, sliding rivals into the snowbanks while the crowd cheers.
7. Night falls (real time). The aurora at a campfire: roast a golden marshmallow with friends.
8. Open the phone wallet: the trophy you just earned, owned in your real Sui wallet.
9. End on the town from above, the logo and the URL.

## What to build first, for the deadline (my recommended cut line)

| Tier | What |
|---|---|
| **Must, for the demo** | **A** floating fixes; **B** steering fix; **C** health bar and HUD; **J** phone, map, directions, auto-drive; **K** wallet in the phone (K1, K2); **L** mountain staff, walk-in lodge and hut, the summit shop, **gliding**; **N** the rink, skating and **Ice Brawl** (N1, N3, N7); **I** buy-and-ride, vehicles at homes, remembering where you left things; sign-in with passkey; H1 frame rate |
| **Should** | One story arc (the Grumble Gang); the side jobs taxi and post (F4); ice fishing; emotes with others; daily tasks; the terrain park; NPC memory made visible; the Frost Cup figure skating (N5); aurora night, Solstice and New Year events; tour mode |
| **Could, after** | Heat and the Snow Patrol (D); traffic (E1); the gear wheel (G); the full mountain list (L5); seasons, clubs, pets, decorating |

The GTA-style systems (heat, traffic, gear) are the biggest lanes. They're great for the long game, but they're also the
riskiest to polish before a deadline, so they sit under the cut line unless time allows.

## A note on betting (lane P)

Flakes-only betting with limits is fine for a demo. Anything that looks like real-money gambling would likely hurt with
a judged, family-friendly entry, so I'd keep betting out of the demo video, or show only a friendly duel.

## Shipping checklist (needs the owner's OK to deploy)

- [ ] The deadline checked on the hackathon page (no contact with the Lofi team, owner's decision).
- [ ] A live URL. This means lifting the Cloudflare deploy hold.
- [ ] The testnet package published. This means lifting the testnet publish hold; the package id goes in the submission.
- [ ] A public GitHub repo with a README and GIFs. The repo is private today; making it public is the owner's call.
  `art/refs` stays out of it.
- [ ] A one-page website.
- [ ] The 3 to 5 minute video, following the demo path.
- [ ] A 1:1 logo.
- [ ] Feature freeze 10 days before the deadline, then only bug fixes and polish.
- [ ] A bug bash on the low-end laptop: full demo path three times with no issues.

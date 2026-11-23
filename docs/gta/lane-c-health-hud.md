# Lane C: a health bar, and a HUD like a proper open-world game

**Goal:** a real health bar (plus armour-style padding), Warmth back to being the cold, and a clean HUD cluster round the
minimap, with clear feedback when you're hurt and a proper knocked-out moment.

## Parts

- [x] **C1 Health (0 to 100, kept on the server).**

  Everything that hurts goes through one `hurt()`:

  | Source | Damage |
  |---|---|
  | Bandit snowball | 8 |
  | Rogue snowball | 6 |
  | Wolf bite | 7 |
  | Rogue yeti slam | 18 |
  | Hit by a vehicle | by speed, up to 35 |
  | Falls over 4 m | by height |
  | Big crash while riding | by impact |
  | Freezing (Warmth at 0) | 1 a second |

  At 0 you're knocked out, through the R8 pipeline: wake at the clinic, or by your campfire.
- [x] **C2 Healing.**
  - **On its own:** after 8 s without a hit, Health creeps back up, but only to 60.
  - **Food and drink:**
    - cocoa: +10 Health (and its +30 Warmth);
    - a golden marshmallow: +15;
    - new snacks at the inn and a snack stall: hot soup +40, fish stew +60.
  - **Doc Cozy** at the clinic: full Health for a fee.
  - **Sleeping** at home or in a tent: full Health.
- [x] **C3 Padding (the armour bar).**
  - A padded vest from the outfitters (a wardrobe item).
  - It soaks up half of each hit until its 100 points are worn through, then shows as torn.
  - It's mended at the outfitters.
- [x] **C4 Warmth is the cold again.**
  - It drains outside the fence: faster at night, in a blizzard, and if you fall through the lake ice (a later idea).
  - Fires, indoors and the village refill it, as now. Toasty halves the drain.
  - At 0, it drains Health (C1).
- [x] **C5 The HUD cluster.**
  - **Bottom left:** the minimap, with Health (pink-red) and Padding (blue) as bars along its bottom edge, and Warmth as a
    thin orange arc round it.
  - **Top right:** Flakes, heat stars (lane D), and the clock and weather.
  - **Bottom centre:** the current objective line (lane F), with prompts above it.
  - **Hidden when they don't matter:** full Health and Warmth fade out after a few seconds. Padding only shows when you
    wear it.
- [x] **C6 Feeling hurt.**
  - A hit flashes the screen edges (frost-blue for cold, warm red for hits) and nudges the bar.
  - Below 25 Health: a soft heartbeat, slight desaturation, and a slower run.
- [x] **C7 Knocked out, and caught.**
  - **Knocked out:** a short slow-mo, colour drains, a big stamped "KNOCKED OUT" in our own style, then the wake-up scene.
  - **Caught** (lane D): the same frame, stamped "CAUGHT".
- [x] **C8 Their health.**
  - Foes, Patrol officers and vehicles show a small bar overhead once they've been hit, then fade it out.
  - Players in mini-games keep the existing game UI.

## Files

server/src/town.js (hurt, heal, regen, freezing, falls), server/src/camps.js (cocoa and marshmallow healing),
shared/wilds.js (damage table), shared/shop.js (padding, snacks), client/src/ui/hud.js and style.css (cluster),
client/src/game/wilds.js (Warmth meter moves into the cluster), client/src/main.js (feedback, knocked-out screen).

## Checks

- A server test covering: hits per source, padding soak, regen to 60, food healing, freezing at 0 Warmth, knockout at 0.
- Screenshots of the HUD cluster: full, hurt, low, padded, and the knocked-out screen.
- The wilds and camps tests updated and passing.

## Done (2026-11-23)

- **Health** (shared/health.js, server/src/health.js): one `hurt()` for the Wilds' hits, being run over (a vehicle over
  5 m/s knocks you aside), falls over 4 m, crashes that throw you off, and freezing. The R8 knockout keeps working: you
  wake at the clinic with full Health, or by your campfire at 60.
- **Healing:**
  - on its own, back to 60 after 8 s without a hit (not while half frozen);
  - indoors, slowly all the way;
  - a sleep: full;
  - the campfire's cocoa +10 and a golden marshmallow +15;
  - the Cocoa Cafe: cocoa, a bun, soup, stew;
  - Doc Cozy: a full patch-up for 15 Flakes, free if you can't pay.
- **Padding:** a padded vest (120 Flakes, a wallet buy) at the Snow Patrol post soaks half of every hit until it wears
  through; mending costs 20. *Not yet:* a vest on the yeti model (later, with the character style ideas).
- **Warmth is the cold:** out past the fence it drains (0.15 a second by day, 0.35 at night, 0.8 in a blizzard; Toasty
  halves it). At 0 it takes 1 Health a second.
- **HUD:** the minimap is bottom left, with Health (and Padding) under it and Warmth as a ring round it. Full bars fade.
  A hit flashes the edges (red, or frost blue for the cold). Below 25 Health the world greys, your heart thumps and you
  run slower. Knocked out: a stamped "KNOCKED OUT" in slow motion (CAUGHT is ready for lane D).
- **Foes** show a small Health bar for a few seconds after a hit.
- **Tests:** `server/test/health.mjs` (falls, mending, freezing, the clinic, the cafe, being run over); the Wilds test
  now reads Health. Test hooks: `/dev/vitals`.
- **Checked in Chrome:** the HUD, low Health and freezing, the knockout stamp, the clinic menu. Not checked yet: the
  foe bars on screen.

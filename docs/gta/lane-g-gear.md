# Lane G: gear and scuffles (family-friendly)

**Goal:** fights feel like an open-world game (a gear wheel, aiming with a soft lock-on, melee, dodging) but stay snowball
silly.

## Parts

- [ ] **G1 Gear wheel.** Hold Tab: a radial wheel, slow-mo while it's open, pick with the mouse.

  | Gear | Range | Effect | Ammo |
  |---|---|---|---|
  | Snowball | 12 m | 1 hit | Scoop more: hold G with an empty hand, up to 10 |
  | Snowball slingshot | 25 m | 1 hit, faster | Snowballs |
  | Shovel | Melee | Bigger knockback | none |
  | Ice boomerang | 18 m, comes back | Hits on the way out and back | 1 |
  | Patrol net | Patrol only (lane D) | Holds you 2 s | none |

  Gear is bought at the gear shop (R5). Your choice is kept between sessions.
- [ ] **G2 Aiming.**
  - Hold right mouse: the camera moves over your shoulder, a reticle appears, and it softly locks on to the nearest target
    in front (foes first, then townsfolk).
  - Left click throws or swings. Tapping right mouse switches target.
  - Without aiming, G and 6 throw at whoever you face (as now).
- [ ] **G3 Melee.**
  - Q shove becomes a three-hit combo: shove, shove, belly bump (bigger knockback).
  - The shovel adds a swing.
- [ ] **G4 Dodge.** Ctrl: a quick roll (0.4 s, untouchable for 0.2 s), with a short cooldown.
- [ ] **G5 Hit reactions.**
  - Light hits stagger. Heavy hits (belly bump, shovel, rogue yeti slam, being run over) knock you down; you get up after
    1 s.
  - Townsfolk who are hit react by mood: throw one back, run off, or call the Patrol (lane D).
- [ ] **G6 Server rules.**
  - The server checks range, facing and cooldown for every throw and swing (as `throwAt` does now) and applies damage
    through `hurt()` (lane C).
  - Players can't hurt each other outside the mini-games and the Wilds (default; it can become a setting).

## Files

client/src/ui (gear wheel), client/src/main.js (aim camera, inputs), client/src/game/yeti-model.js (clips: aim, swing,
roll, knockdown, get-up), server/src/town.js (throws, swings, hits), shared/shop.js (gear).

## Checks

- A server test for each gear piece's range, cooldown and damage, and townsfolk reactions.
- A GIF of aim-lock-throw, the combo, and a dodge.

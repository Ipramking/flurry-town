# Lane D: heat and the Snow Patrol

**Goal:** the open-world chase loop. Mischief people see earns heat stars. The Snow Patrol comes after you; lose them, or
get caught. Kept light and funny.

## Parts

- [ ] **D1 Heat, 0 to 5 snowflake stars.** It only rises if a townsfolk or officer sees it (uses the NPCs' existing sight
  check).

  | Mischief | Heat |
  |---|---|
  | Third snowball at townsfolk | +1 |
  | Shoving or belly-bumping townsfolk | +1 |
  | Running someone over | +1 |
  | Speeding through the plaza | +1 |
  | Knocking over town snowmen | +1 |
  | Hitting an officer | +1 each |

  Stars decay when no one's chasing you. Borrowing a ride is always asked for (lane E3), so it never earns heat.
  Heat never pays: no Flakes for anything on this list (README, the Flakes rule).
- [ ] **D2 The Snow Patrol.**
  - Officers are yetis in Patrol hats with badges, run by the server like the Wilds foes.
  - Response by stars:

    | Stars | Response |
    |---|---|
    | 1 | One officer on foot |
    | 2 | Two officers |
    | 3 | A Patrol snowmobile |
    | 4 | Two snowmobiles and a roadblock at the nearest gate |
    | 5 | The Patrol plough |

  - They chase, throw nets (hold you 2 s) and try to tag you: next to you for 2 s, or while you're netted.
- [ ] **D3 Losing them.**
  - **Escaping the search:** break line of sight and leave the search circle on the minimap. Stars flash, then drop.
  - **Hiding:** a tent, an igloo or your home.
  - **"Snow & Spray"** at the garage: a quick repaint clears heat if you drive in (Flakes).
  - **Waiting it out**, unseen.
- [ ] **D4 Caught.**
  - The "CAUGHT" screen (lane C7), then a fine of 10 Flakes per star (never more than you have).
  - 30 seconds in the Cooler: a little ice cell at the Patrol post, with a chatty officer who teases you.
  - Then you walk out with no heat.
- [ ] **D5 The Patrol post and the Chief.**
  - A building in the village (an empty service slot, or by the north gate), with pads (lane A).
  - The Chief gives bounties: beat a bandit camp, bring in the rogue yeti. This is the known "Snow Patrol bounties" gap.
- [ ] **D6 Fair play.**
  - No heat inside mini-games or the mountain runs.
  - Heat clears when you log out.
  - Heat is per player; others nearby see your stars over your head.

## Files

server/src/town.js and a new server/src/patrol.js (heat, units, chase, tag, cooler), shared/patrol.js (numbers, post,
cooler), client/src/game/remotes.js (officers, nets), client/src/ui (stars, search circle), shared/village.js (the post).

## Checks

- A server test: earn each kind of heat, the response per star, losing them, getting caught (fine and cooler), decay.
- A GIF of a 3-star chase lost by hiding in a tent.

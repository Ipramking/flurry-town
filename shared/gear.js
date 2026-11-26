// Gear and scuffles (lane G): what you can hold and use, snowball-silly and family-friendly. Shared by the client (the
// gear wheel, aiming, the combo, the dodge) and the server (range, facing, cooldown and damage for every throw and
// swing: server/src/combat.js). Gear other than snowballs is bought at the Powder Garage (shared/shop.js).

// foe: what it takes off one of the Wilds (they have 2 to 8); pvp: Health off another player (out in the Wilds only)
export const TOOLS = {
  snowball: { name: 'Snowballs', icon: 'snowball', range: 12, cd: 800, cone: 0.6, ammo: true, foe: 1, pvp: 5 },
  slingshot: { name: 'Snowball slingshot', icon: 'slingshot', range: 25, cd: 1100, cone: 0.35, ammo: true, foe: 1, pvp: 5, sku: 'gear:slingshot' },
  shovel: { name: 'Shovel', icon: 'shovel', range: 2.9, cd: 850, cone: 0.5, melee: true, heavy: true, knock: 2.2, foe: 2, pvp: 9, sku: 'gear:shovel' },
  boomerang: { name: 'Ice boomerang', icon: 'boomerang', range: 18, cd: 2400, cone: 0.45, back: true, foe: 1, pvp: 4, sku: 'gear:boomerang' },
};
// the wheel, clockwise from the top
export const WHEEL = ['snowball', 'slingshot', 'shovel', 'boomerang'];
export const TOOL_OF_SKU = Object.fromEntries(Object.entries(TOOLS).filter(([, t]) => t.sku).map(([k, t]) => [t.sku, k]));

// snowballs: you carry up to ten; scoop more (hold G with none left: SCOOP_MS) a handful at a time
export const AMMO_MAX = 10;
export const SCOOP_MS = 900;
export const SCOOP_N = 5;

// the boomerang comes back BACK_MS after it hits (and hits again on the way)
export const BACK_MS = 650;

// Q: shove, shove, belly bump. A hit within COMBO_MS of the last carries the combo on
export const COMBO = [
  { anim: 'shove', range: 2.6, foe: 1, pvp: 3, knock: 1.4 },
  { anim: 'shove', range: 2.6, foe: 1, pvp: 3, knock: 1.4 },
  { anim: 'bellybump', range: 2.9, foe: 2, pvp: 7, knock: 3, heavy: true },
];
export const COMBO_MS = 900;
export const SHOVE_GAP = 320; // between hits of a combo
export const COMBO_REST = 700; // after the belly bump

// the dodge roll: DODGE_MS long, untouchable for the first SAFE_MS, then a cooldown
export const DODGE = { ms: 400, safe: 200, cd: 1100, speed: 10.5 };

// knocked down by a heavy hit (belly bump, shovel, the rogue yeti's slam, being run over): up again after this
export const DOWN_MS = 1000;

// aiming: the soft lock-on reaches this far for melee gear (thrown gear: its range)
export const MELEE_LOCK = 5;

// townsfolk hit by a snowball react by mood: throw one back, run off, or call the Snow Patrol. Each has a temper
// (steady from their name); the Snow Patrol always calls it in; a second hit in a minute from the same player gets
// the Patrol called whoever they are
export const TEMPERS = ['playful', 'timid', 'stern'];
export function temperOf(key, role = '') {
  if (/patrol|chief|officer|medic/i.test(role)) return 'stern';
  let h = 2166136261;
  for (const c of String(key)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return TEMPERS[(h >>> 0) % TEMPERS.length];
}
export const REACT = { backDamage: 3, fleeMs: 3200, fleeSpeed: 3.8, grudgeMs: 60000 };

// players can't hurt each other in the village: only when both are out past the fence (the Wilds), or in the games
export const PVP_R = 110; // (shared/village.js VILLAGE_R)
export const pvpOk = (a, b) => Math.hypot(a.x, a.z) > PVP_R && Math.hypot(b.x, b.z) > PVP_R;

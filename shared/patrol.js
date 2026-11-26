// Heat and the Snow Patrol (lane D): mischief somebody sees earns snowflake stars; the Patrol comes after you, more of
// them the more stars; lose them (out of sight and out of the search circle, hiding, or waiting it out) or get caught
// (a fine and half a minute in the Cooler). Kept light and funny, and heat never pays. Shared by the server
// (server/src/patrol.js) and the client (the stars, the search circle, the Cooler, the officers).

export const HEAT_MAX = 5;

// what earns a star (if a townsfolk or an officer sees it)
export const MISCHIEF = {
  snowballs: 'snowballing townsfolk', // every third snowball that hits townsfolk
  shove: 'shoving townsfolk about',
  runover: 'running someone over',
  speeding: 'speeding through the plaza',
  snowman: 'knocking over a town snowman',
  officer: 'hitting a Snow Patrol officer',
  report: 'a townsfolk called it in',
};
export const SNOWBALLS_PER_STAR = 3;
export const SHOVE_GAP_MS = 4000; // one star for a scuffle, not one per shove
export const SPEED_GAP_MS = 15000;
export const PLAZA_SPEED = 8; // riding faster than this through the plaza
export const WITNESS_R = 22; // townsfolk and officers see this far

// no heat up on the mountain (the runs), nor in the games (their own rooms)
export const noHeatAt = (x, z) => Math.hypot(x, z + 296) < 200;

// who comes, by stars
export const RESPONSE = [
  null,
  { foot: 1 },
  { foot: 2 },
  { foot: 2, mobile: 1 },
  { foot: 2, mobile: 2, roadblock: true },
  { foot: 2, mobile: 2, roadblock: true, plough: true },
];

// the officers: on foot, on Patrol snowmobiles, and the Patrol plough
export const UNITS = {
  officer: { name: 'Snow Patrol officer', speed: 4.4, sight: 30, tag: 1.6, net: true },
  patrolmobile: { name: 'Snow Patrol rider', speed: 12, sight: 40, tag: 2.6 },
  ploughcop: { name: 'Snow Patrol plough', speed: 10, sight: 40, tag: 2.8 },
};
export const UNIT_LOOK = { fur: '2f6bd1', acc: ['patrolcap', 'badge'] };
export const SPAWN_R = { officer: 38, patrolmobile: 60, ploughcop: 70 };

// nets: an officer on foot throws one from up to NET_R; it holds you NET_MS
export const NET_R = 9;
export const NET_CD = 4500;
export const NET_HIT = 0.65;
export const NET_MS = 2000;

// tagged: an officer beside you for TAG_MS (TAG_NET_MS while you're netted)
export const TAG_MS = 2000;
export const TAG_NET_MS = 900;

// losing them: unseen and out of the search circle for LOSE_MS; hiding (indoors, napping in a tent) for HIDE_MS;
// unseen inside the circle, a star fades every WAIT_MS
export const searchR = (stars) => 30 + stars * 10;
export const LOSE_MS = 5000;
export const HIDE_MS = 8000;
export const WAIT_MS = 20000;

// caught: a fine for each star (never more than you have), then the Cooler
export const FINE_PER_STAR = 10;
export const COOLER_MS = 30000;
export const COOLER = { x: -31, z: 0, r: 1.9 }; // a little ice cell beside the Snow Patrol post
export const COOLER_LINES = [
  "Comfy in there? It's the coolest room in town. Get it? Cool-er?",
  "Snowballs at the townsfolk. Tut tut. Mochi's still picking ice out of her bun.",
  "Don't lick the walls. Everybody licks the walls.",
  "Thirty seconds. Use them to think about what you've done. Or to hum. Humming's fine.",
  "You know, you've got a good arm. Ever thought about the Patrol?",
  "Nearly done. Stay frosty out there, and keep the snowballs friendly.",
];

// the roadblock: Patrol barriers across the gate nearest you (four stars and up)
export const GATE_R = 110; // (the fence: shared/village.js VILLAGE_R)

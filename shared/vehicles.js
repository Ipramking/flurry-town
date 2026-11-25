// Vehicles: snowmobiles and sleds. Shared so the server knows who's riding what and where each was left, and the
// client can draw them all.
//
// GTA pass, lane I: every town vehicle belongs to a townsfolk and is parked beside their igloo. Borrowing one means
// asking its owner (server/src/belongings.js; a couple never lend theirs). Players' own vehicles are remembered where
// they were left.
import { HOMES, SERVICES, GATES, PLAZA_R } from './village.js';
import { doorOf } from './townsfolk.js';
import { onRuns } from './mountain.js';
import { PLOUGH_AT } from './plough.js';

export const KINDS = {
  snowmobile: { name: 'snowmobile', max: 19, reverse: 4, seat: 0.95 },
  sled: { name: 'sled', max: 24, reverse: 0, seat: 0.32 },
  plough: { name: 'plough', max: 13, reverse: 4, seat: 0.95 }, // the town plough (lane F4): slow, heavy, a big blade
};

export const MOUNT_RANGE = 3.2; // how close you need to be to hop on
export const LEND_MS = 10 * 60 * 1000; // a borrowed ride is wanted back within ten minutes

// the townsfolk's own: [owner (a townsfolk key), kind, lends it out?]
export const FLEET = [
  ['hailey', 'snowmobile'],
  ['brr', 'snowmobile'],
  ['sprocket', 'snowmobile'],
  ['postie', 'snowmobile'],
  ['doc', 'snowmobile'],
  ['sleet', 'snowmobile'],
  ['juniper', 'snowmobile'],
  ['mayor', 'snowmobile', false],
  ['mochi', 'sled'],
  ['biscuit', 'sled'],
  ['nana', 'sled'],
  ['pebble', 'sled'],
  ['velvet', 'sled'],
  ['gill', 'sled'],
  ['frosty', 'sled'],
  ['mortimer', 'sled', false],
];

// beside its owner's igloo: a little out from the door and to one side, lined up with the ring road
function parkBeside(home) {
  const d = doorOf(home, 2.4);
  const rx = Math.cos(home.ry);
  const rz = -Math.sin(home.ry);
  return { x: d.x + rx * 3.6, z: d.z + rz * 3.6, ry: home.ry + Math.PI / 2 };
}

// (the town plough, lane F4: Sprocket's, kept outside the Powder Garage, only out on the plough job)
// where each one lives: { id, kind, npc (its owner, a townsfolk key), npcName, lends, x, z, ry }
export const SPAWNS = FLEET.map(([npc, kind, lends = true], i) => {
  const home = HOMES.find((h) => h.npc === npc);
  return { id: i + 1, kind, npc, npcName: home.owner, lends, ...parkBeside(home) };
});
SPAWNS.push({ id: SPAWNS.length + 1, kind: 'plough', npc: 'sprocket', npcName: 'Sprocket', lends: false, town: true, ...PLOUGH_AT });

// a player's own vehicle keeps the same id every visit (from who owns it and what it is)
export function vehicleId(addr, kind) {
  let h = 2166136261;
  for (const c of `${addr}:${kind}`) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return 100000 + ((h >>> 0) % 800000);
}

// somewhere tidy to leave it: not across a door, a gate, the plaza or a ski run. Returns { x, z, moved }
const DOORS = [...SERVICES, ...HOMES].map((s) => doorOf(s, 1.2));
const blocking = (x, z) => Math.hypot(x, z) < PLAZA_R + 2 || DOORS.some((d) => Math.hypot(x - d.x, z - d.z) < 3.5) || GATES.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 8) || onRuns(x, z, 3);
export function tidySpot(x, z) {
  if (!blocking(x, z)) return { x, z, moved: false };
  for (let r = 2; r <= 16; r += 2) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (!blocking(px, pz) && Math.hypot(px, pz) < 295) return { x: px, z: pz, moved: true };
    }
  }
  return { x, z, moved: false };
}

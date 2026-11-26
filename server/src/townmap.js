import { BOUND } from '../../shared/worldmap.js';
import { PLAZA_R, RING_A, RING_B, VILLAGE_R, GATE_HALF, SERVICES, HOMES, PLOTS, PLOT_SIZES, LAMPS, GATE_ANGLES } from '../../shared/village.js';

// Server-side knowledge of Flurry Village (R3; the layout itself is shared/village.js, built by
// client/src/game/world.js and igloos.js): a walking network for the townsfolk (a ring round the plaza, the Market
// Ring and the Igloo Ring, joined by the four main roads: every node has at least two ways on, so nobody walks to a
// dead end and turns round), the places lost things turn up, the lamps, and the fixed things to steer round.
// Metres, x east, z south.
export const WALK_RADIUS = BOUND; // the whole open world (shared/worldmap.js)

const ringNodes = (r, n, from = 0) => Array.from({ length: n }, (_, k) => [Math.cos(((k + from) / n) * Math.PI * 2) * r, Math.sin(((k + from) / n) * Math.PI * 2) * r]);
export const WAYPOINTS = [];
export const EDGES = [];
const link = (a, b) => {
  if (!EDGES[a].includes(b)) EDGES[a].push(b);
  if (!EDGES[b].includes(a)) EDGES[b].push(a);
};
// a ring of n nodes (node 0 on the east road, so every n/4-th sits on one of the four main roads)
const ring = (r, n) => {
  const first = WAYPOINTS.length;
  for (const p of ringNodes(r, n)) {
    WAYPOINTS.push(p);
    EDGES.push([]);
  }
  for (let k = 0; k < n; k++) link(first + k, first + ((k + 1) % n));
  return first;
};
const PL = ring(12.6, 8); // round the plaza: between the benches round the tree and the Lucky Igloo
const RA = ring(RING_A, 24); // the Market Ring
const RB = ring(RING_B, 32); // the Igloo Ring
// the four main roads join them (along each road: plaza ring -> a node half way -> Market Ring -> Igloo Ring)
for (let q = 0; q < 4; q++) {
  const a = (q * Math.PI) / 2;
  const mid = WAYPOINTS.length;
  WAYPOINTS.push([Math.cos(a) * (PLAZA_R + 5), Math.sin(a) * (PLAZA_R + 5)]);
  EDGES.push([]);
  link(PL + q * 2, mid);
  link(mid, RA + q * 6);
  link(RA + q * 6, RB + q * 8);
}

// where a lost thing can turn up: round the plaza, along both ring roads
export const FLAKE_SPOTS = [...ringNodes(PLAZA_R - 4, 12, 0.5), ...ringNodes(RING_A + 1.5, 16, 0.5), ...ringNodes(RING_B - 1.5, 20, 0.5)];

export const BOT_NAMES = ['Frosty', 'Mochi', 'Pebble', 'Juniper', 'Sleet', 'Biscuit'];
export const FURS = ['eef3fa', 'e8761c', '8657da', '1da78c', 'e58bd3', '38bdf8', 'f4c84a', '5c6c88'];
export const ACCS = ['beanie', 'scarf', 'goggles', 'headset', 'earmuffs', 'backpack', 'shades', 'bandana']; // the townsfolk yetis wear these
export const EMOTES = ['wave', 'cheer', 'dance', 'sit', 'talk'];
export const ANIMS = new Set(['idle', 'walk', 'run', 'jump', 'wave', 'cheer', 'dance', 'sit', 'throw', 'board', 'talk', 'slide', 'hit', 'grab', 'ride', 'sled', 'mount', 'dismount', 'sitdown', 'standup', 'rideidle', 'sledidle', 'chairsit', 'chair', 'chairup', 'sleep', 'warm', 'inside', 'bellyslide', 'lookback', 'shove', 'roast', 'pickup', 'glide', 'skate', 'spiral', 'roll', 'knockdown', 'getup', 'swing', 'bellybump', 'aim', 'scoop']);

// lamp posts (the lamplighter's job: light three of them before dark)
export const LAMP_SPOTS = LAMPS.map(([x, z]) => [x, z]);

// fixed things the townsfolk steer round, [x, z, radius] (the same things the client collides with)
export const STATIC_OBSTACLES = [
  [0, 0, 3.0], // the plaza tree
  [-4.4, -16.4, 1.3], // the champion's statue
  [9.5, -13.5, 2.3], // the board sign
  [10.5, 12.5, 2.7], // the Lucky Igloo
  ...[0.55, 2.1, 3.7, 5.3].map((a) => [Math.cos(a) * 8.2, Math.sin(a) * 8.2, 1.2]), // benches round the tree
  ...[30, 60, 120, 150, 210, 240, 300, 330].map((d) => [Math.cos((d * Math.PI) / 180) * 21.5, Math.sin((d * Math.PI) / 180) * 21.5, 1.2]), // benches at the plaza's edge
  ...LAMP_SPOTS.map(([x, z]) => [x, z, 0.3]),
  ...[...SERVICES, ...HOMES].map((s) => [s.x, s.z, 4.6 * (s.scale ?? 1)]), // the igloos' domes
  ...PLOTS.map((p) => [p.x, p.z, 4.6 * PLOT_SIZES[p.size].scale]), // the plots (kept clear for the igloos to come)
  // the gate pillars
  ...GATE_ANGLES.flatMap((a) => [-1, 1].map((s) => [Math.cos(a) * VILLAGE_R - Math.sin(a) * s * (GATE_HALF + 0.55), Math.sin(a) * VILLAGE_R + Math.cos(a) * s * (GATE_HALF + 0.55), 0.8])),
];

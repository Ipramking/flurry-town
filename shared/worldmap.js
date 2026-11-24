// The open world: one big snowy map round Flurry Village (R3: a round, fenced village of igloos in rings,
// shared/village.js). Shared by the client (terrain, scenery, the player's feet) and the server (bounds, traffic and
// townsfolk routes), so both agree on the ground. Metres, x east, z south (north is -z). The village is flat.
//
//                         Mount Frosty (north)
//                               |
//   Pine Woods ------ [ Flurry Village ] ------ the Ridge
//                      /        |
//          Campfire Flats    Frozen Lake (south-east)
import { VILLAGE_R, VILLAGE_ROADS, CAMPS, CABINS, RIDGE } from './village.js';
import { BANDIT_CAMPS, WOLF_DENS, ROGUE_FIELDS, BRUTE_CAVE } from './wilds.js';
import { LAKE_PADS } from './lake.js';
import { LODGE, SUMMIT_HUT, LIFT } from './mountain.js';

export const HALF = 448; // the map (and its painted ground) is x, z in [-HALF, HALF]: the valley, its rim, the shore
export const BOUND = 300; // the valley's rim (the forest, the townsfolk and the roads all stay inside it)

// past the rim (lane Q): the land runs down to the shore of a frozen sea that never ends. Distances out here are
// measured square-on (max(|x|, |z|): edgeOf), like the rim. Past BOX_IN you're in the box: cross BOX_OUT and you're
// quietly moved back BOX_SHIFT towards the land (client/src/game/ice.js), so the ice goes on for ever
export const SHORE = 385; // where the sea ice starts
export const ICE_Y = -1.0; // its surface
export const BOX_IN = 700;
export const BOX_OUT = 900;
export const BOX_SHIFT = 200; // (a whole number of the ice's 40 m pattern)
export const edgeOf = (x, z) => Math.max(Math.abs(x), Math.abs(z));
export const TOWN_R = VILLAGE_R + 2; // the village is flat inside this

// Mount Frosty (R7): a broad ridge along the north of the map, its crest at z = -296 with the summit in the middle.
// Its south face is a long, even slope down to just past the north gate, so ski runs can zig-zag all the way down it
// (a cone only has room for one short run straight down); its ends fall away to the woods and the Ridge.
export const MOUNTAIN = { x: 0, z: -296, foot: -112, h: 178, half: 110, edge: 190, r: 190 };
export const LAKE = { x: 115, z: 150, r: 58, y: -0.35 }; // the Frozen Lake (its ice surface)

// roads and trails: polylines of [x, z], w = width (m). The four main roads run from the plaza out through the
// village's gates; the two ring roads go round the village (shared/village.js)
export const ROADS = [
  { id: 'north', name: 'Frosty Road', w: 7, pts: [[0, -27], [0, -110], [0, -135], [-8, -165], [4, -195]] },
  { id: 'east', name: 'Ridge Road', w: 7, pts: [[27, 0], [110, 0], [125, 0], [150, 4], [178, 0]] },
  { id: 'south', name: 'Lake Road', w: 7, pts: [[0, 27], [0, 110], [6, 130], [30, 148], [56, 152]] },
  { id: 'west', name: 'Woods Road', w: 7, pts: [[-27, 0], [-110, 0], [-145, 2]] },
  { id: 'camps', name: 'Campfire Lane', w: 5, pts: [[-122, 1], [-130, 40], [-128, 70], [-112, 100], [-104, 132]] },
  { id: 'woods', name: 'Pine Trail', w: 4, pts: [[-145, 2], [-170, -40], [-160, -95], [-126, -112]] },
  { id: 'hills', name: 'Ridge Loop', w: 5, pts: [[150, 4], [152, -40], [178, -30], [178, 0]] },
  ...VILLAGE_ROADS,
];

export const DISTRICTS = [
  { id: 'village', name: 'Flurry Village', x: 0, z: 0, r: VILLAGE_R },
  { id: 'hills', name: 'The Ridge', x: 165, z: -10, r: 45 },
  { id: 'lake', name: 'Frozen Lake', x: LAKE.x, z: LAKE.z, r: LAKE.r + 15 },
  { id: 'camps', name: 'Campfire Flats', x: -135, z: 90, r: 50 },
  { id: 'mountain', name: 'Mount Frosty', x: 0, z: -225, r: 100 },
  { id: 'woods', name: 'Pine Woods', x: -185, z: -95, r: 80 },
];

export function districtAt(x, z) {
  let best = null;
  for (const d of DISTRICTS) {
    const k = Math.hypot(x - d.x, z - d.z) / d.r;
    if (k < 1 && (!best || k < best.k)) best = { ...d, k };
  }
  return best;
}

// ---------------------------------------------------------------- terrain
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// smooth value noise, about -1..1
export function noise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
}

// distance from (x, z) to a road's centre line, and where along it
function roadDist(road, x, z) {
  let best = Infinity;
  let bx = 0;
  let bz = 0;
  const p = road.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i];
    const [cx, cz] = p[i + 1];
    const dx = cx - ax;
    const dz = cz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      bx = px;
      bz = pz;
    }
  }
  return { d: best, x: bx, z: bz };
}

// the land before roads and the lake press it flat
function land(x, z) {
  let h = noise(x / 70, z / 70) * 5 + noise(x / 23 + 7, z / 23 - 3) * 1.4;
  // Mount Frosty: steeper near the crest, easing out at the foot; full height across the middle, falling away at the ends
  const up = Math.min(1, Math.max(0, (MOUNTAIN.foot - z) / (MOUNTAIN.foot - MOUNTAIN.z)));
  if (up > 0) {
    const width = 1 - smooth(MOUNTAIN.half, MOUNTAIN.edge, Math.abs(x - MOUNTAIN.x));
    // a rounded crest with a flat top along it (the Summit Hut and the start sit on it)
    const over = Math.max(0, Math.min(up, 0.98) - 0.88);
    const top = Math.min(up, 0.88) + over - (over * over) / 0.2;
    h += MOUNTAIN.h * (top / 0.93) ** 1.1 * width * (0.975 + 0.025 * noise(x / 18, z / 18));
  }
  // the valley's rim rises into hills (gently on the mountain: its summit stays flat), dipping to a saddle at the
  // three passes down to the shore
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(BOUND - 20, BOUND + 20, edge) * (z < MOUNTAIN.foot ? 6 : 28) * (1 - 0.88 * passAt(x, z));
  // past the rim the land runs down to the frozen sea (the mountain's back is a cliff straight down onto it)
  h += (ICE_Y - 1.2 - h) * smooth(SHORE - 50, SHORE, edge);
  // Old Town is flat, easing into the hills
  return h * smooth(TOWN_R, TOWN_R + 35, Math.hypot(x, z));
}

// the passes through the rim (lane Q): east and west either side of z = 0, south beyond the lake: 1 in the middle of
// one, 0 away from them
function passAt(x, z) {
  if (Math.abs(x) >= Math.abs(z)) return Math.exp(-((z / 24) ** 2));
  if (z > 0) return Math.exp(-(((x - 30) / 24) ** 2));
  return 0; // the north is the mountain
}

// out on the frozen sea (where the ice is the ground)
export const onSea = (x, z) => edgeOf(x, z) > SHORE - 40 && heightAt(x, z) < ICE_Y;

// the ground before building pads: snow, roads, the lake bed
function baseHeight(x, z) {
  let h = land(x, z);
  // roads: flat across their width, following the land along their length
  for (const r of ROADS) {
    const q = roadDist(r, x, z);
    const half = r.w / 2;
    if (q.d < half + 8) h += (land(q.x, q.z) - h) * smooth(half + 8, half, q.d);
  }
  // the lake: a shallow bowl under the ice
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (ld < LAKE.r + 18) h += (LAKE.y - 0.5 - h) * smooth(LAKE.r + 18, LAKE.r - 2, ld);
  return h;
}

// how much of a road is at (x, z): 1 on the packed surface, fading at the edges (for colouring the ground)
export function roadAt(x, z) {
  let k = 0;
  for (const r of ROADS) {
    const q = roadDist(r, x, z);
    k = Math.max(k, smooth(r.w / 2 + 0.8, r.w / 2 - 0.6, q.d));
  }
  return k;
}

export const onLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r;

// how far (x, z) is from the edge of the nearest road (negative: on it)
export function distToRoad(x, z) {
  let best = Infinity;
  for (const r of ROADS) best = Math.min(best, roadDist(r, x, z).d - r.w / 2);
  return best;
}

// everything built out in the Outskirts gets a level pad pressed into the hillside, so nothing hangs off a slope
// (the village inside the fence is flat already). [x, z, radius, height, blend (how far it eases back out; 7 m)]
const PADS = [
  ...CAMPS.map(([x, z]) => [x, z, 9, baseHeight(x, z)]),
  ...CABINS.map(([x, z]) => [x, z, 6, baseHeight(x, z)]),
  ...RIDGE.map((p) => [p.x - Math.sin(p.ry) * -1.5, p.z - Math.cos(p.ry) * -1.5, 8.5, baseHeight(p.x, p.z)]),
  // the Wilds (R8) and Mount Frosty's buildings (R7) came after the pads: theirs too, so none of them floats (not the
  // Finish Tower or the start gate: a pad there would put a step in the runs; their posts reach their own ground)
  ...BANDIT_CAMPS.map(([x, z]) => [x, z, 10, baseHeight(x, z)]),
  // the rink's buildings on the Frozen Lake's east shore (lane N)
  ...LAKE_PADS.map(([x, z, r]) => [x, z, r, baseHeight(x, z)]),
  ...WOLF_DENS.map(([x, z]) => [x, z, 5.5, baseHeight(x, z)]),
  ...ROGUE_FIELDS.map(([x, z]) => [x, z, 12, baseHeight(x, z)]),
  ...BRUTE_CAVE.map(([x, z]) => [x, z, 6, baseHeight(x, z)]), // a shelf cut into the hillside: the slope behind is its back wall
  [LODGE.x, LODGE.z, 7, baseHeight(LODGE.x, LODGE.z)],
  // by the start the runs pass close: these ease back out over 2.5 m (a short bank under the snow skirt) so the courses
  // keep their shape; the start gate's posts stand on their own ground instead
  [SUMMIT_HUT.x, SUMMIT_HUT.z, 5.5, baseHeight(SUMMIT_HUT.x, SUMMIT_HUT.z), 2.5],
  [LIFT.base.x, LIFT.base.z, 4.5, baseHeight(LIFT.base.x, LIFT.base.z)],
  [LIFT.top.x, LIFT.top.z, 4.5, baseHeight(LIFT.top.x, LIFT.top.z), 2.5],
];

// height of the ground (snow, roads, the lake bed, building pads) at (x, z)
export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const [px, pz, r, y, b = 7] of PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r + b) h += (y - h) * smooth(r + b, r, d);
  }
  return h;
}

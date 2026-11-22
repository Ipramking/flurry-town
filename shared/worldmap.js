// The open world (Phase 2): one big snowy map round Old Town. Shared by the client (terrain, scenery, the player's
// feet) and the server (bounds, and later traffic and townsfolk routes), so both agree on the ground.
// Metres, x east, z south (north is -z). Old Town's plaza is at the origin and stays flat.
//
//                 Mount Frosty (north)
//                        |
//   Pine Woods ---- Market Row --- Old Town --- Igloo Hills
//                        |              \
//                  Arena Quarter      Frozen Lake (south-east)

export const HALF = 320; // the map is x, z in [-HALF, HALF]
export const BOUND = 300; // how far you can walk
export const TOWN_R = 50; // Old Town is flat inside this

export const MOUNTAIN = { x: 0, z: -300, r: 230, h: 135 }; // Mount Frosty
export const LAKE = { x: 115, z: 150, r: 58, y: -0.35 }; // the Frozen Lake (its ice surface)

// roads and trails: polylines of [x, z], w = width (m). They start at Old Town's gates.
export const ROADS = [
  { id: 'north', name: 'Frosty Road', w: 7, pts: [[0, -22], [0, -55], [-10, -90], [-4, -125], [8, -150]] },
  { id: 'east', name: 'Igloo Lane', w: 7, pts: [[22, 0], [55, 3], [90, -4], [125, 6], [170, 0]] },
  { id: 'south', name: 'Lake Road', w: 7, pts: [[0, 22], [6, 55], [30, 85], [62, 112]] },
  { id: 'west', name: 'Market Row', w: 8, pts: [[-22, 0], [-60, 0], [-100, -2], [-145, 2]] },
  { id: 'arena', name: 'Arena Lane', w: 6, pts: [[-62, 0], [-75, 35], [-100, 70], [-112, 92]] },
  { id: 'woods', name: 'Pine Trail', w: 4, pts: [[-145, 2], [-170, -40], [-160, -95], [-120, -130]] },
  { id: 'hills', name: 'Hillside Loop', w: 5, pts: [[90, -4], [100, -45], [140, -55], [175, -25], [170, 0]] },
];

export const DISTRICTS = [
  { id: 'oldtown', name: 'Old Town', x: 0, z: 0, r: 48 },
  { id: 'hills', name: 'Igloo Hills', x: 135, z: -20, r: 60 },
  { id: 'lake', name: 'Frozen Lake', x: LAKE.x, z: LAKE.z, r: LAKE.r + 15 },
  { id: 'market', name: 'Market Row', x: -100, z: 0, r: 45 },
  { id: 'arena', name: 'Arena Quarter', x: -112, z: 100, r: 40 },
  { id: 'mountain', name: 'Mount Frosty', x: 0, z: -200, r: 110 },
  { id: 'woods', name: 'Pine Woods', x: -175, z: -100, r: 85 },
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
  // Mount Frosty: a broad peak to the north with ridges
  const md = Math.hypot(x - MOUNTAIN.x, (z - MOUNTAIN.z) * 0.85) / MOUNTAIN.r;
  if (md < 1) {
    const t = 1 - md;
    h += MOUNTAIN.h * t * t * (3 - 2 * t) * (0.88 + 0.12 * noise(x / 18, z / 18));
  }
  // the edge of the world rises into hills
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(BOUND - 20, HALF, edge) * 28;
  // Old Town is flat, easing into the hills
  return h * smooth(TOWN_R, TOWN_R + 35, Math.hypot(x, z));
}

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

// ---------------------------------------------------------------- building sites
// walk a road's centre line in steps, calling fn(x, z, nx, nz) with the left-hand normal
function along(road, step, from, fn) {
  let carry = from;
  const p = road.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i];
    const [bx, bz] = p[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    for (let t = carry; t < len; t += step) fn(ax + dx * t, az + dz * t, -dz, dx);
    carry = (carry - len) % step;
    if (carry < 0) carry += step;
  }
}

function sites(roadIds, { step, from, offset, minGap, keep = () => true }) {
  const out = [];
  for (const id of roadIds) {
    const road = ROADS.find((r) => r.id === id);
    along(road, step, from, (x, z, nx, nz) => {
      for (const side of [1, -1]) {
        const px = x + nx * offset * side;
        const pz = z + nz * offset * side;
        if (Math.abs(px) > BOUND - 15 || Math.abs(pz) > BOUND - 15) continue;
        if (Math.hypot(px, pz) < TOWN_R + 8 || Math.hypot(px - LAKE.x, pz - LAKE.z) < LAKE.r + 10) continue;
        if (distToRoad(px, pz) < offset - 8) continue; // too close to another road
        const slope = Math.abs(baseHeight(px + 3, pz) - baseHeight(px - 3, pz)) + Math.abs(baseHeight(px, pz + 3) - baseHeight(px, pz - 3));
        if (slope > 3.2 || out.some((o) => Math.hypot(o.x - px, o.z - pz) < minGap) || !keep(px, pz)) continue;
        out.push({ x: px, z: pz, ry: Math.atan2(-nx * side, -nz * side) }); // the door faces the road
      }
    });
  }
  return out;
}

// igloo plots for players to buy (Phase 5), along Igloo Lane and the Hillside Loop
const ROW1 = sites(['east', 'hills'], { step: 20, from: 12, offset: 13, minGap: 15 });
const ROW2 = sites(['east'], { step: 22, from: 40, offset: 32, minGap: 15, keep: (x, z) => !ROW1.some((o) => Math.hypot(o.x - x, o.z - z) < 16) });
export const PLOTS = [...ROW1, ...ROW2].map((p, i) => ({ id: i + 1, ...p }));

// shop igloos on Market Row (they open in Phase 5)
export const SHOP_NAMES = ['Outfits', 'Boards', 'Furniture', 'Fishmonger', 'Bank', 'Bakery', 'Toys', 'Post Office'];
export const SHOPS = sites(['west'], { step: 17, from: 45, offset: 11.5, minGap: 13 })
  .slice(0, SHOP_NAMES.length)
  .map((p, i) => ({ id: i + 1, name: SHOP_NAMES[i], ...p }));

// every building site gets a level pad pressed into the hillside (the dome and the tunnel in front of it), so no
// igloo hangs off a slope. [x, z, radius, height]
const PADS = [...PLOTS, ...SHOPS].map((p) => [p.x - Math.sin(p.ry) * -1.5, p.z - Math.cos(p.ry) * -1.5, 8.5, baseHeight(p.x, p.z)]);

// height of the ground (snow, roads, the lake bed, building pads) at (x, z)
export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (const [px, pz, r, y] of PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r + 7) h += (y - h) * smooth(r + 7, r, d);
  }
  return h;
}

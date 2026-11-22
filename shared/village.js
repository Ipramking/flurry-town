// Flurry Village (R3): one round village in the middle of the map, laid out in rings and fenced, with a gate at
// each point of the compass. Shared by the client (what's built where) and the server (where the townsfolk live,
// work and walk), so both agree.
//
//   the plaza (r 0-27): the festive tree, the statue, the Lucky Igloo, the cocoa stand, benches
//   ring 1 (r 36): shops and services, doors onto the plaza
//   Market Ring (road, r 47)
//   ring 2 (r 61): the townsfolk's homes, doors onto the Market Ring, a name on each mailbox
//   Igloo Ring (road, r 78)
//   ring 3 (r 94): plots for players (small, medium, large), doors onto the Igloo Ring
//   the fence (r 110): a white picket fence and a snow bank, gates east, south, west and north
//
// Angles: x = cos(a) * r, z = sin(a) * r, so 0 deg is east, 90 south, 180 west and 270 north (north is -z).

export const VILLAGE_R = 110; // the fence
export const GATE_HALF = 5.5; // half a gate's width (m)
export const GATE_ANGLES = [0, 90, 180, 270].map((d) => (d * Math.PI) / 180); // east, south, west, north
export const PLAZA_R = 27;
export const RING_A = 47; // the Market Ring (road)
export const RING_B = 78; // the Igloo Ring (road)
const R1 = 36;
const R2 = 61;
const R3 = 94;

const rad = (d) => (d * Math.PI) / 180;
// a building on a ring, door facing the middle of the village
function site(deg, r, extra = {}) {
  const a = rad(deg);
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  return { x, z, ry: Math.atan2(-x, -z), a: deg, ...extra };
}

// ring 1: who runs what (keepers are townsfolk keys: shared/townsfolk.js)
export const SERVICES = [
  site(15, R1, { key: 'fish', title: 'Fishmonger', room: 'shop', keeper: 'gill', awning: 'Cyan' }),
  site(35, R1, { key: 'cafe', title: 'Cocoa Cafe', room: 'shop', keeper: 'biscuit', awning: 'Orange' }),
  site(55, R1, { key: 'bakery', title: 'Bakery', room: 'bakery', keeper: 'mochi', awning: 'Pink', owner: 'Mochi' }),
  site(75, R1, { key: 'inn', title: 'Snowdrift Inn', room: 'inn', keeper: 'nana', inn: true }),
  site(105, R1, { key: 'clinic', title: 'Warm-up Clinic', room: 'shop', keeper: 'doc', awning: 'Red' }),
  site(125, R1, { key: 'post', title: 'Post Office', room: 'shop', keeper: 'postie', awning: 'Gold' }),
  site(145, R1, { key: 'hall', title: 'Town Hall', room: 'shop', keeper: 'mayor', blocks: 'Glacier', scale: 1.15 }),
  site(165, R1, { key: 'patrol', title: 'Snow Patrol', room: 'shop', keeper: 'hailey', awning: 'Jersey' }),
  site(197, R1, { key: 'games', title: 'Games Hall', room: 'shop', keeper: 'pebble', blocks: 'Frost', awning: 'Purple', scale: 1.3 }),
  site(224, R1, { key: 'hq', title: 'Coding HQ', room: 'hq', blocks: 'Glacier' }),
  site(250, R1, { key: 'outfits', title: 'Outfit Shop', room: 'shop', keeper: 'velvet', awning: 'Pink' }),
  site(292, R1, { key: 'garage', title: 'Powder Garage', room: 'shop', keeper: 'sprocket', awning: 'Orange' }),
  site(316, R1, { key: 'estates', title: 'Igloo Estates', room: 'shop', keeper: 'mortimer', awning: 'Teal' }),
].map((s) => ({ ...s, sign: s.title, name: s.title }));

// ring 2: the townsfolk's homes, four to a quarter
const HOME_OWNERS = [
  ['frosty', 'Frosty'], ['mochi', 'Mochi'], ['biscuit', 'Biscuit'], ['nana', 'Nana Quilt'],
  ['doc', 'Doc Cozy'], ['postie', 'Postie'], ['mayor', 'Mayor Plume'], ['hailey', 'Chief Hailey'],
  ['pebble', 'Pebble'], ['sleet', 'Sleet'], ['velvet', 'Velvet'], ['brr', 'Officer Brr'],
  ['sprocket', 'Sprocket'], ['mortimer', 'Mortimer'], ['juniper', 'Juniper'], ['gill', 'Gill'],
];
const RUGS = ['Red', 'Pink', 'Lime', 'Cyan', 'Orange', 'Gold', 'Purple', 'Teal'];
export const HOMES = HOME_OWNERS.map(([key, name], i) =>
  site(12 + 22 * (i % 4) + 90 * Math.floor(i / 4), R2, {
    key: `home:${key}`,
    npc: key,
    owner: name,
    title: `${name}'s igloo`,
    room: 'home',
    rug: RUGS[i % RUGS.length],
    blanket: RUGS[(i + 3) % RUGS.length],
    mailbox: true,
    blocks: i % 5 === 2 ? 'Frost' : 'Snow',
  }),
);

// ring 3: plots for players, six to a quarter (small, medium, small, large, medium, small)
export const PLOT_SIZES = {
  S: { name: 'Small', scale: 1, price: 400, about: 'a cosy room: your bed, your wardrobe, a stove and an armchair' },
  M: { name: 'Medium', scale: 1.25, price: 1200, about: 'a bigger igloo, with a table and shelves too' },
  L: { name: 'Large', scale: 1.55, price: 3000, about: 'the biggest igloo, with the most furniture' },
};
const PLOT_PATTERN = [['S', 14], ['M', 25.5], ['S', 37], ['L', 50], ['M', 64.5], ['S', 76]];
export const PLOTS = [0, 1, 2, 3]
  .flatMap((q) => PLOT_PATTERN.map(([size, a]) => ({ size, a: a + 90 * q })))
  .map((p, i) => ({ id: i + 1, ...site(p.a, R3, { size: p.size }) }));

// roads: the two rings (closed loops) and the four roads from the plaza out through the gates
const loop = (r, n) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);
export const VILLAGE_ROADS = [
  { id: 'ringA', name: 'Market Ring', w: 6, pts: loop(RING_A, 32) },
  { id: 'ringB', name: 'Igloo Ring', w: 6, pts: loop(RING_B, 48) },
];

// lamp posts: round the plaza, inside the Market Ring and inside the Igloo Ring (clear of the roads and doors)
export const LAMPS = [
  ...Array.from({ length: 12 }, (_, k) => 15 + 30 * k).map((d) => [Math.cos(rad(d)) * 25.5, Math.sin(rad(d)) * 25.5]),
  ...Array.from({ length: 12 }, (_, k) => 25 + 30 * k).map((d) => [Math.cos(rad(d)) * 43, Math.sin(rad(d)) * 43]),
  ...Array.from({ length: 16 }, (_, k) => 11.25 + 22.5 * k).map((d) => [Math.cos(rad(d)) * 74, Math.sin(rad(d)) * 74]),
];

// the gates: [x, z, angle] where each road goes through the fence
export const GATES = GATE_ANGLES.map((a) => [Math.cos(a) * VILLAGE_R, Math.sin(a) * VILLAGE_R, a]);

// is (x, z) in the gap of a gate?
export function inGate(x, z) {
  return GATE_ANGLES.some((a) => {
    const along = x * Math.cos(a) + z * Math.sin(a);
    const across = Math.abs(-x * Math.sin(a) + z * Math.cos(a));
    return along > 0 && across < GATE_HALF;
  });
}

// ---------------------------------------------------------------- outside the fence: the Outskirts
// campfires with tents round them, [x, z, tents]
export const CAMPS = [
  [-138, 62, 3],
  [-152, 112, 2],
  [-104, 142, 3],
  [146, -62, 2],
  [62, -146, 2],
  [-74, -146, 3],
];
// cabins: [x, z, facing, who lives there]
export const CABINS = [
  [-178, 28, Math.PI / 2, 'Tundra the trapper'],
  [-212, -62, 0.4, 'Old Moss the hermit'],
  [-126, -118, -0.6, 'Ranger Fern'],
];
// ice-fishing huts out on the Frozen Lake, near its west shore
export const FISH_HUTS = [200, 225, 250, 275].map((d) => [115 + Math.cos(rad(d)) * 44, 150 + Math.sin(rad(d)) * 44]);
// a few igloos up on the Ridge, east of the village
export const RIDGE = [
  { x: 168, z: -18, owner: 'Hollis' },
  { x: 182, z: 14, owner: 'Fenna' },
  { x: 158, z: 26, owner: 'Brisk' },
].map((r) => ({ ...r, ry: Math.atan2(150 - r.x, 4 - r.z), key: `ridge:${r.owner}`, title: `${r.owner}'s igloo`, room: 'home', mailbox: true, rug: 'Teal', blanket: 'Gold' }));

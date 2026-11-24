// The townsfolk of Flurry Village (R4): where each one lives and works, who stays out at night, who hosts the games,
// and the organisations they belong to. Their days run on the world's clock (shared/events.js: real time), so the
// server decides where they are and every client sees the same. Their words and jobs are server/src/npcs.js.
import { SERVICES, HOMES, CABINS, CAMPS, PLAZA_R } from './village.js';
import { POSTS, LODGE_DOOR, HUT_DOOR } from './mountain.js';
import { RINK_POSTS } from './lake.js';

const R = 4.5; // an igloo's dome (game/igloos.js)

// just outside a building's door (where someone stands to go in or come out)
export function doorOf(site, out = 0.8) {
  const k = site.scale ?? 1;
  const d = (R * 0.82 + 0.75) * k + out;
  return { x: site.x + Math.sin(site.ry) * d, z: site.z + Math.cos(site.ry) * d, ry: site.ry };
}
const service = (key) => SERVICES.find((s) => s.key === key);
const homeOf = (key) => HOMES.find((h) => h.npc === key);

const POST_LABELS = { liftBase: 'the chairlift', liftTop: 'the top of the chairlift', lodge: 'the Ski Lodge', lessons: 'the ski school', trailhead: 'the trail map', patrol: 'the Finish Tower', hut: 'the Summit Hut', launch: 'the glider launch', start: 'the start gate' };
// a place: { x, z, door (can go inside), area (m to potter about in), label }. Someone working at a building stands
// beside its door, not on the doorstep (so they never block it)
const at = (site, label) => {
  const d = doorOf(site, 1.2);
  const side = 2.6 * (site.scale ?? 1);
  return { x: d.x + Math.cos(site.ry) * side, z: d.z - Math.sin(site.ry) * side, ry: site.ry, door: true, area: 1.8, label };
};
export const PLACES = {
  plaza: { x: 0, z: PLAZA_R - 9, door: false, area: 7, label: 'the plaza' },
  stars: { x: 3, z: 15, door: false, area: 3, label: 'stargazing by the tree' },
  cocoa: { x: -7.6, z: -3.6, door: false, area: 2.5, label: "Coco's cocoa stand" },
  beat: { beat: true, label: 'on the beat' }, // walking the rings (the Snow Patrol)
  ...Object.fromEntries(SERVICES.map((s) => [s.key, at(s, s.title)])),
  ...Object.fromEntries(CABINS.map(([x, z, face], i) => [`cabin${i}`, { x: x + Math.sin(face) * 3.4, z: z + Math.cos(face) * 3.4, ry: face + Math.PI, door: true, area: 3, out: true, label: 'the cabin' }])),
  ...Object.fromEntries(CAMPS.map(([x, z], i) => [`camp${i}`, { x: x + 2.6, z, door: false, area: 3, out: true, label: 'the campfire' }])),
  // Mount Frosty (lane L1): the staff's posts, and the Ski Lodge and Summit Hut they live in
  ...Object.fromEntries(Object.entries(POSTS).map(([k, [x, z, ry]]) => [`mt_${k}`, { x, z, ry, door: false, area: k === 'trailhead' || k === 'lessons' ? 2.5 : 1.2, out: true, label: POST_LABELS[k] ?? k }])),
  lodgeIn: { ...LODGE_DOOR, door: true, area: 1, out: true, label: 'the Ski Lodge' },
  // Frostbite Rink (lane N2): its staff's posts
  ...Object.fromEntries(Object.entries(RINK_POSTS).map(([k, [x, z, ry]]) => [`rk_${k}`, { x, z, ry, door: false, area: k === 'coach' ? 3 : 1.4, out: true, label: { coach: 'the rink', manager: 'the scoreboard', dj: 'the stands', cocoa: 'the cocoa cart' }[k] }])),
  hutIn: { ...HUT_DOOR, door: true, area: 1, out: true, label: 'the Summit Hut' },
};

// who's who: home (a village home, or an Outskirts place), work, where they go at night if they stay out (owl)
export const TOWNSFOLK = {
  frosty: { work: 'plaza', owl: 'plaza' }, // lost & found: wanders the plaza looking for mittens, even at night
  mochi: { work: 'bakery' },
  pebble: { work: 'games', host: true },
  juniper: { work: 'plaza', owl: 'stars' }, // the forest keeper loves the aurora
  sleet: { work: 'hall' },
  biscuit: { work: 'cafe' },
  nana: { work: 'inn', owl: 'inn' }, // the innkeeper keeps the door for late visitors
  doc: { work: 'clinic' },
  postie: { work: 'post' },
  mayor: { work: 'hall' },
  hailey: { work: 'patrol' },
  brr: { work: 'beat', owl: 'beat' }, // the night patrol
  velvet: { work: 'outfits' },
  sprocket: { work: 'garage' },
  mortimer: { work: 'estates' },
  gill: { work: 'fish' },
  // out past the fence (they don't commute: they live and work where they are)
  tundra: { home: 'cabin0', work: 'camp0', owl: 'camp0' },
  moss: { home: 'cabin1', work: 'cabin1' },
  fern: { home: 'cabin2', work: 'cabin2', owl: 'cabin2' },
  // Mount Frosty's staff (lane L1): up at the Ski Lodge or the Summit Hut, at their posts from six till half past eight
  chip: { home: 'lodgeIn', work: 'mt_liftBase' },
  tilly: { home: 'hutIn', work: 'mt_liftTop' },
  coach: { home: 'lodgeIn', work: 'mt_lessons' },
  ridge: { home: 'lodgeIn', work: 'mt_trailhead' },
  mitts: { home: 'lodgeIn', work: 'mt_patrol' },
  fondue: { home: 'lodgeIn', work: 'mt_lodge' },
  peaks: { home: 'hutIn', work: 'mt_hut' },
  gale: { home: 'hutIn', work: 'mt_launch' },
  // Frostbite Rink's staff (lane N2): they stay at the Snowdrift Inn and walk over to the lake each morning
  glide: { home: 'inn', work: 'rk_coach' },
  blades: { home: 'inn', work: 'rk_manager' },
  drift: { home: 'inn', work: 'rk_dj' },
  mugsy: { home: 'inn', work: 'rk_cocoa' },
};
export const HOSTS = new Set(['pebble', 'bucket']); // talk to them and they open the Games Hall's board

// where someone lives (a place)
export function homePlace(key) {
  const t = TOWNSFOLK[key];
  if (t?.home) return PLACES[t.home];
  const h = homeOf(key);
  return h ? { ...doorOf(h), door: true, area: 2, label: 'home' } : PLACES.plaza;
}

// a stable 0..1 per name (so not everyone moves on the same minute)
function h01(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

// where someone should be at this hour (0..24) in this weather (storm 0..1):
// { place, inside: go in once there, why }
export function plan(key, hour, storm = 0) {
  const t = TOWNSFOLK[key];
  if (!t) return { place: PLACES.plaza, inside: false, why: 'about' };
  const work = PLACES[t.work] ?? PLACES.plaza;
  const home = homePlace(key);
  const off = h01(key) * 0.9; // a little early or late
  const h = (hour - off + 24) % 24;
  if (storm >= 0.3 && !t.home) {
    // heavy snow or a blizzard: in, to whichever is handier (the night patrol keeps going)
    if (t.work === 'beat') return { place: work, inside: false, why: 'beat' };
    return { place: work.door ? work : home, inside: true, why: 'shelter' };
  }
  if (h >= 22 || h < 6) return t.owl ? { place: PLACES[t.owl], inside: false, why: 'owl' } : { place: home, inside: true, why: 'sleep' };
  if (t.home) return { place: h >= 20.5 && !t.owl ? home : work, inside: h >= 20.5 && !t.owl, why: 'out' };
  if (h < 8) return { place: work, inside: false, why: 'work' };
  if (h < 12) return { place: work, inside: false, why: 'work' };
  if (h < 13) return { place: t.work === 'cafe' ? work : h01(`${key}lunch`) < 0.5 ? PLACES.cafe : PLACES.cocoa, inside: false, why: 'lunch' };
  if (h < 17) return { place: work, inside: false, why: 'work' };
  if (h < 20.5) return { place: PLACES.plaza, inside: false, why: 'evening' };
  return { place: home, inside: true, why: 'home' };
}

// organisations: a base, members, and (later) a standing with you that unlocks discounts, outfits and missions
export const ORGS = {
  council: { name: 'Town Council', base: 'hall', members: ['mayor', 'sleet'] },
  patrol: { name: 'Snow Patrol', base: 'patrol', members: ['hailey', 'brr'] },
  riders: { name: 'Board Riders Club', base: 'garage', members: ['sprocket', 'pebble'] },
  fishers: { name: "Ice Fishers' Guild", base: 'fish', members: ['gill', 'tundra'] },
  cocoa: { name: 'Cocoa Co.', base: 'cafe', members: ['biscuit', 'mochi', 'nana', 'coco'] },
  explorers: { name: "Explorers' Society", base: 'cabin2', members: ['fern', 'juniper', 'moss', 'frosty'] },
  grumble: { name: 'Grumble Gang', base: null, members: [] }, // the bandits out in the Wilds (R8)
};
export const orgOf = (key) => Object.entries(ORGS).find(([, o]) => o.members.includes(key))?.[0] ?? null;

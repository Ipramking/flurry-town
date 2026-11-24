// Shift jobs (lane M2): short games at the townsfolk's workplaces, paid for the work done, checked by the server (the
// Flakes rule) and kept within the side-job cap. A shift is dealt from its run's seed, so the client and the server
// see the same tickets, dents and bites, and the server checks every one the player says they did:
//   counter jobs (barista, baker, post sorter, snow sculptor): a ticket comes in and you pick its items in order,
//     before the customer's patience runs out;
//   the garage hand: dents pop up on a sled, and you knock each one out before it sets;
//   ice fishing: the float dips, and you strike while the fish is on.
export const SIDE_CAP = 400; // Flakes a day from shifts and side jobs (the owner's decision 6), apart from the 600 for games
export const SHIFT_S = 90; // a shift lasts a minute and a half
export const MIN_TAP = 320; // ms: nobody reads a ticket and picks an item faster than this
const MIN_HIT = 150; // ms between two knocks with the mallet
const REACT = 150; // ms: nobody reacts to a dent or a bite faster than this

// a small seeded generator (mulberry32): the same numbers on both sides
export function rng(seed) {
  let a = Number(seed) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// the counter jobs: what's on the counter (id: [name, emoji]) and the tickets that come in ([name, items in order])
export const COUNTER = {
  barista: {
    title: 'Barista',
    at: 'cafe',
    boss: 'biscuit',
    pitch: 'The Cocoa Cafe is busy! Make the orders, in order, before the customers get grumpy.',
    items: { cup: ['Mug', '☕'], cocoa: ['Cocoa', '🍫'], milk: ['Warm milk', '🥛'], cream: ['Cream', '🍦'], mallow: ['Marshmallows', '☁️'], cinnamon: ['Cinnamon', '🌰'], plate: ['Plate', '🍽️'], cookie: ['Cookie', '🍪'], bun: ['Snow bun', '🥯'] },
    tickets: [
      ['Hot cocoa', ['cup', 'cocoa', 'milk']],
      ['Marshmallow cocoa', ['cup', 'cocoa', 'milk', 'mallow']],
      ['Cream cocoa', ['cup', 'cocoa', 'milk', 'cream']],
      ['Spiced cocoa', ['cup', 'cocoa', 'milk', 'cinnamon']],
      ['Warm milk', ['cup', 'milk']],
      ['Cookie plate', ['plate', 'cookie', 'cookie']],
      ['Bun and cocoa', ['plate', 'bun', 'cup', 'cocoa', 'milk']],
    ],
  },
  baker: {
    title: 'Baker',
    at: 'bakery',
    boss: 'mochi',
    pitch: "The ovens are hot! Mix, knead, shape and bake each loaf the way the ticket says.",
    items: { flour: ['Flour', '🌾'], water: ['Water', '💧'], yeast: ['Yeast', '🫧'], sugar: ['Sugar', '🧂'], knead: ['Knead', '👐'], round: ['Shape round', '⚪'], plait: ['Plait', '🥨'], oven: ['Bake', '🔥'], glaze: ['Glaze', '🍯'], berries: ['Berries', '🫐'] },
    tickets: [
      ['Snow bun', ['flour', 'water', 'yeast', 'knead', 'round', 'oven']],
      ['Sweet bun', ['flour', 'sugar', 'yeast', 'knead', 'round', 'oven', 'glaze']],
      ['Plaited loaf', ['flour', 'water', 'yeast', 'knead', 'plait', 'oven']],
      ['Berry tart', ['flour', 'sugar', 'knead', 'round', 'berries', 'oven']],
      ['Honey plait', ['flour', 'yeast', 'knead', 'plait', 'oven', 'glaze']],
    ],
  },
  sorter: {
    title: 'Post sorter',
    at: 'post',
    boss: 'stamp',
    pitch: "Sacks of post to sort! Put each parcel in its district's bag. Fragile ones get a sticker first.",
    items: { fragile: ['Fragile sticker', '🏷️'], plaza: ['Plaza', '🎄'], north: ['North Ring', '⬆️'], east: ['East Ring', '➡️'], south: ['South Ring', '⬇️'], west: ['West Ring', '⬅️'], mountain: ['Mount Frosty', '🏔️'], lake: ['Frozen Lake', '⛸️'], wilds: ['The Wilds', '🌲'] },
    tickets: [
      ['A parcel for the plaza', ['plaza']],
      ['Letters for the North Ring', ['north']],
      ['A parcel for the East Ring', ['east']],
      ['A box for the South Ring', ['south']],
      ['Letters for the West Ring', ['west']],
      ['Skis for the Ski Lodge', ['mountain']],
      ['Skates for Frostbite Rink', ['lake']],
      ['A map for the cabins', ['wilds']],
      ['Fragile: a snow globe for the plaza', ['fragile', 'plaza']],
      ['Fragile: teacups for the North Ring', ['fragile', 'north']],
      ['Fragile: a lamp for the Summit Hut', ['fragile', 'mountain']],
      ['Fragile: a trophy for the rink', ['fragile', 'lake']],
    ],
  },
  sculptor: {
    title: 'Snow sculptor',
    at: 'plaza',
    boss: 'frosty',
    pitch: 'Visitors want snow sculptures! Build each one from the bottom up.',
    items: { big: ['Big snowball', '⚪'], mid: ['Middle snowball', '◽'], small: ['Small snowball', '▫️'], carrot: ['Carrot nose', '🥕'], coal: ['Coal eyes', '⚫'], twigs: ['Twig arms', '🌿'], hat: ['Hat', '🎩'], ice: ['Ice block', '🧊'], icicle: ['Icicle', '🔹'] },
    tickets: [
      ['A snowman', ['big', 'mid', 'small', 'carrot', 'coal']],
      ['A dapper snowman', ['big', 'mid', 'small', 'coal', 'carrot', 'hat']],
      ['A waving snowman', ['big', 'mid', 'twigs', 'small', 'carrot']],
      ['A little igloo', ['ice', 'ice', 'ice', 'ice']],
      ['An ice tower', ['ice', 'ice', 'icicle']],
      ['A snow yeti', ['big', 'big', 'mid', 'coal', 'twigs']],
    ],
  },
};
export const OTHER = {
  mechanic: { title: 'Garage hand', at: 'garage', boss: 'sprocket', pitch: 'Dented sleds everywhere! Knock each dent out with the mallet before it sets.' },
  fishing: { title: 'Ice fishing', at: 'fish', boss: 'gill', pitch: 'Sit by the hole and watch the float. When it dips, strike! I buy the whole catch.' },
};
export const SHIFTS = { ...COUNTER, ...OTHER };
export const BOSSES = Object.fromEntries(Object.entries(SHIFTS).map(([k, s]) => [s.boss, k])); // who hires for what

// ---- counter jobs
const ticketCount = 40;
export const patience = (steps) => 7000 + steps * 1500; // ms a customer waits
// the shift's tickets, in order: [{ name, steps }]
export function tickets(job, seed) {
  const def = COUNTER[job];
  const r = rng(seed);
  return Array.from({ length: ticketCount }, () => {
    const [name, steps] = def.tickets[Math.floor(r() * def.tickets.length)];
    return { name, steps };
  });
}
// the claim: log = [[ticket index, ms since the start, done 1 | missed 0], ...] in order
export function checkCounter(job, claim, elapsed, seed) {
  const list = tickets(job, seed);
  const log = claim?.log;
  if (!Array.isArray(log) || log.length > list.length) throw new Error('bad shift');
  let shown = 0;
  let done = 0;
  log.forEach((e, i) => {
    if (!Array.isArray(e) || e.length !== 3 || e[0] !== i || !Number.isFinite(e[1])) throw new Error('bad shift');
    const steps = list[i].steps.length;
    const t = e[1];
    if (e[2] === 1) {
      if (t - shown < steps * MIN_TAP) throw new Error('faster than hands can go');
      if (t > shown + patience(steps) + 250) throw new Error('the customer had gone');
      done++;
    } else if (e[2] === 0) {
      if (Math.abs(t - (shown + patience(steps))) > 250) throw new Error('bad shift');
    } else throw new Error('bad shift');
    shown = t;
  });
  if (shown > SHIFT_S * 1000 + 500 || shown > elapsed + 3000) throw new Error('longer than the shift');
  return { score: done, reward: done + Math.floor(done / 5) }; // a Flake a ticket, and a tip for every five
}

// ---- the garage hand: [{ at, life, x, y }] (x, y: where on the sled, 0..1)
export function dents(seed) {
  const r = rng(seed);
  const out = [];
  for (let t = 1200; t < SHIFT_S * 1000 - 2500; t += 1700 + r() * 1300) out.push({ at: Math.round(t), life: Math.round(2200 + r() * 1200), x: 0.12 + r() * 0.76, y: 0.2 + r() * 0.6 });
  return out;
}
// the claim: hits = [[dent index, ms], ...] in time order
export function checkDents(claim, elapsed, seed) {
  const list = dents(seed);
  const hits = claim?.hits;
  if (!Array.isArray(hits) || hits.length > list.length) throw new Error('bad shift');
  const seen = new Set();
  let last = -Infinity;
  for (const h of hits) {
    if (!Array.isArray(h) || h.length !== 2) throw new Error('bad shift');
    const [i, t] = h;
    const d = list[i];
    if (!d || seen.has(i) || !Number.isFinite(t)) throw new Error('bad shift');
    if (t < d.at + REACT || t > d.at + d.life + 100) throw new Error('no dent there then');
    if (t - last < MIN_HIT) throw new Error('faster than a mallet swings');
    if (t > elapsed + 3000) throw new Error('longer than the shift');
    seen.add(i);
    last = t;
  }
  return { score: hits.length, reward: Math.floor(hits.length / 2) };
}

// ---- ice fishing: [{ at, window, fish }]: the float dips at `at` and the fish stays on for `window` ms
export const FISH = [
  { key: 'minnow', name: 'Minnow', pay: 1, w: 50 },
  { key: 'trout', name: 'Snow trout', pay: 2, w: 30 },
  { key: 'pike', name: 'Ice pike', pay: 3, w: 15 },
  { key: 'carp', name: 'Golden carp', pay: 6, w: 5 },
];
export function bites(seed) {
  const r = rng(seed);
  const out = [];
  const total = FISH.reduce((a, f) => a + f.w, 0);
  for (let t = 3500 + r() * 2500; t < SHIFT_S * 1000 - 2000; t += 4500 + r() * 4000) {
    let roll = r() * total;
    const fish = FISH.findIndex((f) => (roll -= f.w) < 0);
    out.push({ at: Math.round(t), window: Math.round(1100 - fish * 120 - r() * 150), fish });
  }
  return out;
}
// the claim: catches = [[bite index, ms], ...] in time order
export function checkFishing(claim, elapsed, seed) {
  const list = bites(seed);
  const catches = claim?.catches;
  if (!Array.isArray(catches) || catches.length > list.length) throw new Error('bad shift');
  const seen = new Set();
  let pay = 0;
  let last = -Infinity;
  for (const c of catches) {
    if (!Array.isArray(c) || c.length !== 2) throw new Error('bad shift');
    const [i, t] = c;
    const b = list[i];
    if (!b || seen.has(i) || !Number.isFinite(t) || t <= last) throw new Error('bad shift');
    if (t < b.at + REACT || t > b.at + b.window + 100) throw new Error('no fish on the line then');
    if (t > elapsed + 3000) throw new Error('longer than the shift');
    seen.add(i);
    last = t;
    pay += FISH[b.fish].pay;
  }
  return { score: pay, reward: pay };
}

// any shift's check, by job
export function checkShift(job, claim, elapsed, seed) {
  if (COUNTER[job]) return checkCounter(job, claim, elapsed, seed);
  if (job === 'mechanic') return checkDents(claim, elapsed, seed);
  if (job === 'fishing') return checkFishing(claim, elapsed, seed);
  throw new Error('no such job');
}

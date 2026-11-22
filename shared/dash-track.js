// Avalanche Dash track (R6: a real chase): pure and deterministic, shared by the client (to build the run) and the
// server (to check a finished run). No three.js, no Math.random.
//
// You run down a canyon with an avalanche behind you. It gets harder the further you go, in stages: ice blocks and
// logs; then rolling snowballs, crevasses and ice arches; then moving snowmen and icy patches; then one hit ends the
// run; then everything keeps speeding up. Hold Shift to Rush (dive onto your belly, about 40% faster) while the Rush
// meter lasts. No Flakes lie in the canyon: a run pays at the end, by distance (docs/PLAN.md 10.7).
export const LANES = [-1.9, 0, 1.9];
export const CHUNK = 24; // metres per chunk; chunk i spans z in [-(i + 1) * CHUNK, -i * CHUNK]
export const JUMP_V = 10;
export const GRAVITY = 28;

export function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// run speed (m/s) after t seconds: 10 at the start, easing up towards 21 (about 16 after a minute)
export const speedAt = (t) => 10 + 11 * (1 - Math.exp(-t / 70));
// the farthest anyone can get in t seconds running (integral of speedAt, no hits)
export const maxDistance = (t) => 21 * t - 770 * (1 - Math.exp(-t / 70));

// Rush: hold Shift to belly-slide, this much faster, while the meter lasts (it drains in DRAIN s, refills in FILL s;
// near misses top it up)
export const RUSH = { boost: 1.4, drain: 4, fill: 8, nearMiss: 0.06, min: 0.15 };
// the most Rush can add over a whole run: never more than Rushing the whole way (the meter allows about a third
// of the time, near misses more for a skilled player, up to about 1.3): what the server allows on top of running
export const RUSH_BOUND = 1.4;

// the stages: [from (m), name]. Each one brings something new (see chunk below)
export const STAGES = [
  [0, 'Warm-up'],
  [400, 'The Gorge'],
  [1000, 'Snowman Alley'],
  [1800, 'No Second Chances'],
  [2800, 'Avalanche Country'],
];
export function stageAt(dist) {
  let k = 0;
  for (let i = 0; i < STAGES.length; i++) if (dist >= STAGES[i][0]) k = i;
  // past the last one, a new stage every kilometre (they keep getting faster)
  if (dist >= STAGES[STAGES.length - 1][0]) k += Math.floor((dist - STAGES[STAGES.length - 1][0]) / 1000);
  return k;
}
export const stageName = (k) => (k < STAGES.length ? STAGES[k][1] : `${STAGES[STAGES.length - 1][1]} ${k - STAGES.length + 2}`);

// the avalanche's speed, as a share of your running speed: slower than you at first, as quick by Snowman Alley,
// quicker by stage 4, and creeping up from there (so even perfect Rushing gets caught in the end)
export function avalancheFactor(dist) {
  if (dist < 1000) return 0.9 + 0.1 * (dist / 1000);
  if (dist < 1800) return 1 + 0.08 * ((dist - 1000) / 800);
  return Math.min(1.35, 1.08 + 0.035 * ((dist - 1800) / 1000));
}
export const START_GAP = 60; // how far back the avalanche starts (m)
export const MAX_GAP = 95; // it never falls further behind than this (it's always coming)

const R = (seed, i) => mulberry32((seed * 31 + i * 7919) | 0);

// Everything in chunk i: scenery choices and obstacles (absolute z, metres; negative = ahead of the start).
// Obstacle types: block (switch lanes), log (jump), arch (slide or belly-slide under), crevasse (jump or switch;
// falling in ends the run), roller (a giant snowball rolling at you), snowman (drifts between lanes, or hops into
// yours: wobbles first), wall (three snowmen across, one gap that moves), ice (a slippery patch: lane changes slide)
export function chunk(seed, i) {
  const r = R(seed, i);
  const z0 = -i * CHUNK;
  const out = { i, wall: Math.floor(r() * 2), flip: r() < 0.5, trees: [], obstacles: [], flakes: [] };
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) out.trees.push([side * (9 + r() * 9), z0 - r() * CHUNK, 0.8 + r() * 0.7, r() * 6.28]);
  }
  if (i < 2) return out; // a calm start
  const stage = stageAt(-z0);
  const rows = stage >= 3 ? [4, 12, 20] : stage >= 1 ? [6, 18] : [12];
  for (const off of rows) {
    const z = z0 - off;
    const roll = r();
    // what can turn up: stage 0 blocks and logs; 1 adds rollers, crevasses, arches; 2 snowmen and ice
    const kinds = ['block', 'block', 'log'];
    if (stage >= 1) kinds.push('arch', 'crevasse', 'roller');
    if (stage >= 2) kinds.push('snowman', 'snowman', 'wall', 'ice');
    if (stage >= 3) kinds.push('snowman', 'block');
    const kind = kinds[Math.floor(roll * kinds.length)];
    if (kind === 'block') {
      // ice blocks in one or two lanes, never all three
      const open = Math.floor(r() * 3);
      const two = r() < 0.25 + stage * 0.15;
      const single = (open + 1 + Math.floor(r() * 2)) % 3;
      for (let lane = 0; lane < 3; lane++) if (lane !== open && (two || lane === single)) out.obstacles.push({ type: 'block', lane, z });
    } else if (kind === 'log' || kind === 'arch') out.obstacles.push({ type: kind, lane: 1, z });
    else if (kind === 'crevasse') {
      const open = Math.floor(r() * 3);
      for (let lane = 0; lane < 3; lane++) if (lane !== open && (lane === (open + 1) % 3 || r() < 0.6)) out.obstacles.push({ type: 'crevasse', lane, z });
    } else if (kind === 'roller') out.obstacles.push({ type: 'roller', lane: Math.floor(r() * 3), z: z - 26 });
    else if (kind === 'snowman') out.obstacles.push({ type: 'snowman', lane: Math.floor(r() * 3), z, move: r() < 0.5 ? 'drift' : 'hop', phase: r() * 6.28 });
    else if (kind === 'wall') out.obstacles.push({ type: 'wall', lane: Math.floor(r() * 3), z, phase: r() * 6.28 });
    else out.obstacles.push({ type: 'ice', lane: Math.floor(r() * 3), z, len: 8 + r() * 6 });
  }
  return out;
}

// no Flakes lie in the canyon any more (kept for old callers)
export function flakesWithin() {
  return 0;
}

// today's shared track (UTC): everyone races the same canyon, so ghosts and the board are fair
export function dailySeed(day, salt = '') {
  let h = 0x811c9dc5;
  const s = `dash:${day}:${salt}`;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 0x01000193);
  return (h >>> 0) % 2147483647;
}

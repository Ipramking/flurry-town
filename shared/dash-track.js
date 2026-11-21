// Avalanche Dash track: pure and deterministic, shared by the client (to build the run) and the server
// (to check a finished run against the same track). No three.js, no Math.random.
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
// the farthest anyone can get in t seconds (integral of speedAt, no hits)
export const maxDistance = (t) => 21 * t - 770 * (1 - Math.exp(-t / 70));

const difficulty = (i) => Math.min(1, (i * CHUNK) / 2600);

// Everything in chunk i: scenery choices, obstacles and Flakes (absolute z, metres; negative = ahead of the start).
// Obstacle types: block (switch lanes), log (jump), arch (slide), crevasse (jump or switch; falling in ends the run),
// roller (a giant snowball rolling at you: switch lanes).
export function chunk(seed, i) {
  const r = mulberry32((seed * 31 + i * 7919) | 0);
  const z0 = -i * CHUNK;
  const out = {
    i,
    wall: Math.floor(r() * 2),
    flip: r() < 0.5,
    trees: [],
    obstacles: [],
    flakes: [],
  };
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) out.trees.push([side * (9 + r() * 9), z0 - r() * CHUNK, 0.8 + r() * 0.7, r() * 6.28]);
  }
  const flake = (lane, z, y = 0.9) => out.flakes.push([lane, z, y]);
  const line = (lane, z, n) => {
    for (let k = 0; k < n; k++) flake(lane, z - k * 1.6);
  };
  if (i < 2) {
    // a calm start: just a trail of Flakes to follow
    if (i === 1) line(1, z0 - 6, 8);
    return out;
  }
  const d = difficulty(i);
  const rows = d > 0.6 ? [4, 12, 20] : [6, 18];
  for (const off of rows) {
    const z = z0 - off;
    const roll = r();
    if (roll < 0.34) {
      // ice blocks in one or two lanes, never all three
      const open = Math.floor(r() * 3);
      const two = r() < 0.3 + d * 0.45;
      const single = (open + 1 + Math.floor(r() * 2)) % 3;
      for (let lane = 0; lane < 3; lane++) {
        if (lane === open || (!two && lane !== single)) continue;
        out.obstacles.push({ type: 'block', lane, z });
      }
      line(open, z + 3, 4);
    } else if (roll < 0.54) {
      out.obstacles.push({ type: 'log', lane: 1, z });
      const lane = Math.floor(r() * 3);
      flake(lane, z + 1.4, 1.25);
      flake(lane, z, 1.75);
      flake(lane, z - 1.4, 1.25);
    } else if (roll < 0.72) {
      out.obstacles.push({ type: 'arch', lane: 1, z });
      line(Math.floor(r() * 3), z + 3.5, 4);
    } else if (roll < 0.85) {
      const open = Math.floor(r() * 3);
      for (let lane = 0; lane < 3; lane++) if (lane !== open && (lane === (open + 1) % 3 || r() < 0.6)) out.obstacles.push({ type: 'crevasse', lane, z });
      line(open, z + 2, 3);
    } else if (roll < 0.94 && d > 0.12) {
      out.obstacles.push({ type: 'roller', lane: Math.floor(r() * 3), z: z - 26 });
      line(Math.floor(r() * 3), z, 3);
    } else {
      line(Math.floor(r() * 3), z + 2, 6);
    }
  }
  return out;
}

// how many Flakes exist on this track within the first `dist` metres (an upper bound on an honest claim)
export function flakesWithin(seed, dist) {
  let n = 0;
  for (let i = 0; i * CHUNK <= dist + 2; i++) for (const f of chunk(seed, i).flakes) if (-f[1] <= dist + 2) n++;
  return n;
}

// today's shared track (UTC): everyone races the same canyon, so ghosts and the board are fair
export function dailySeed(day, salt = '') {
  let h = 0x811c9dc5;
  const s = `dash:${day}:${salt}`;
  for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 0x01000193);
  return (h >>> 0) % 2147483647;
}

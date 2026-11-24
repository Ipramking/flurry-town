// Mount Frosty's runs (R7): the ski lodge and the Finish Tower at its foot (just past the north gate), a chairlift
// up to the Summit Hut on the crest, and two marked courses down the south face. Shared by the client (what's built,
// the runs themselves) and the server (each finished run's times are checked against the fastest anyone could go).
//
// - Frosty Descent: about a kilometre of wide switchbacks (about a minute), with rocks, logs and wandering snowmen
//   to dodge. Avalanche mode puts an avalanche behind you, coming down the course.
// - Downhill: a shorter, steeper, straighter line with jumps (Snow Race's time trial, on the real mountain).
// No Flakes on the courses: a run pays at the end, by medal.

export const SUMMIT = { x: 0, z: -293 }; // the start, outside the Summit Hut
export const FINISH = { x: 0, z: -126 }; // under the Finish Tower, on Frosty Road
export const SUMMIT_HUT = { x: 16, z: -295, ry: -Math.PI / 2 }; // its door faces the start gate (west)
export const LODGE = { x: 26, z: -124, ry: -Math.PI / 2 }; // the ski lodge, by the road, its door facing it
export const LIFT = { base: { x: -30, z: -121 }, top: { x: -30, z: -289 }, speed: 8, height: 7 }; // the chairlift
// the glider launch (lane L4): a timber ramp off the crest just west of the lift's top station, heading west-south-
// west (clear of both courses) where the slope steepens below it; inside the 300 m you can walk
export const LAUNCH = { x: -48, z: -288, ry: -Math.PI / 3, length: 15 };
const LF = [Math.sin(LAUNCH.ry), Math.cos(LAUNCH.ry)]; // the way it points
const LS = [Math.cos(LAUNCH.ry), -Math.sin(LAUNCH.ry)]; // its left (local +x)

// in front of a mountain building's door: depth (its local z size), out (m past the wall), side (m along it)
const doorFront = (b, depth, out = 0.8, side = 0) => ({
  x: b.x + Math.sin(b.ry) * (depth / 2 + out) + Math.cos(b.ry) * side,
  z: b.z + Math.cos(b.ry) * (depth / 2 + out) - Math.sin(b.ry) * side,
  ry: b.ry,
});
export const LODGE_SIZE = [11, 7]; // width, depth (client/src/game/mountain.js builds them)
export const HUT_SIZE = [8, 6];
export const LODGE_DOOR = doorFront(LODGE, LODGE_SIZE[1]);
export const HUT_DOOR = doorFront(SUMMIT_HUT, HUT_SIZE[1]);

// where the mountain's staff work (lane L1): [x, z, facing]
export const POSTS = {
  liftBase: [LIFT.base.x + 3.2, LIFT.base.z + 2.6, Math.PI * 0.75], // Chip, at the bottom of the chairlift
  liftTop: [LIFT.top.x + 3.2, LIFT.top.z - 2.6, Math.PI * 0.25], // Tilly, helping riders off at the top
  lodge: [doorFront(LODGE, LODGE_SIZE[1], 1.2, 2.6).x, doorFront(LODGE, LODGE_SIZE[1], 1.2, 2.6).z, LODGE.ry], // Chef Fondue
  lessons: [12, -116, -Math.PI / 2], // Coach Powder's ski school, between the finish and the lodge
  trailhead: [-37, -116, Math.PI / 2], // Ridge the guide, by the trail map at the foot of the lift
  patrol: [8, -120, Math.PI], // Medic Mitts, by the Finish Tower
  hut: [doorFront(SUMMIT_HUT, HUT_SIZE[1], 1.2, 2.6).x, doorFront(SUMMIT_HUT, HUT_SIZE[1], 1.2, 2.6).z, SUMMIT_HUT.ry], // Peaks
  launch: [LAUNCH.x - LF[0] * 2.5 - LS[0] * 3.2, LAUNCH.z - LF[1] * 2.5 - LS[1] * 3.2, LAUNCH.ry], // Captain Gale, at the top of the ramp
  start: [SUMMIT.x - 4, SUMMIT.z - 5.5, 0.4], // Starter Flagg (a snowman), behind the start gate (off both courses)
};

// a course: gates [x, z] from the start to the finish (you ride between each gate's two flags), its width there
export const COURSES = {
  descent: {
    name: 'Frosty Descent',
    blurb: 'A kilometre of switchbacks down the south face. Dodge the rocks, logs and snowmen.',
    gates: [[SUMMIT.x, SUMMIT.z], [65, -266], [-65, -239], [65, -212], [-65, -185], [65, -158], [-30, -138], [FINISH.x, FINISH.z]],
    width: 12,
    par: 85, // seconds: a gold medal (silver 1.2 x, bronze 1.45 x)
    obstacles: true,
  },
  downhill: {
    name: 'Downhill',
    blurb: 'Short, steep and fast, with jumps. Tuck (W) and hold your line.',
    gates: [[SUMMIT.x, SUMMIT.z], [-60, -262], [55, -226], [-55, -190], [45, -158], [FINISH.x, FINISH.z]],
    width: 11,
    par: 40,
    kickers: [0.3, 0.55, 0.8], // jumps at these fractions of the way down
    obstacles: false,
  },
  // lane L5: short and sharp down the east flank, its own start at the top (a walk east along the crest from the
  // summit): nine tight gates, left and right
  slalom: {
    name: 'Slalom',
    blurb: 'Nine tight gates down the east flank. Carve hard, left, right, left.',
    gates: [[110, -284], ...Array.from({ length: 9 }, (_, i) => [110 + (i % 2 ? -6 : 6), -270.5 + i * 13.5]), [110, -150]],
    width: 7,
    par: 11,
    pay: 0.5, // (a fifth of the descent's length: half the pay)
    obstacles: false,
  },
};

// the fastest anything can go on a board (m/s): no honest run can beat its distance at this speed
export const VMAX = 34;
export const MEDALS = [
  ['Gold', 1],
  ['Silver', 1.2],
  ['Bronze', 1.45],
];
export function medalFor(course, seconds) {
  const par = COURSES[course]?.par ?? 60;
  return MEDALS.find(([, k]) => seconds <= par * k)?.[0] ?? null;
}
// Flakes for a finish, by medal (no Flakes lie on the courses)
export const PAY = { Gold: 30, Silver: 20, Bronze: 12, none: 8 };

// the course as a line: cumulative distance to each gate
export function courseLine(course) {
  const g = COURSES[course].gates;
  const at = [0];
  for (let i = 1; i < g.length; i++) at.push(at[i - 1] + Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]));
  return { gates: g, at, length: at[at.length - 1] };
}

// how far down a course (x, z) is (metres along it), and how far off its line
export function progress(course, x, z) {
  const { gates, at } = courseLine(course);
  let best = { s: 0, off: Infinity, leg: 0 };
  for (let i = 0; i < gates.length - 1; i++) {
    const [ax, az] = gates[i];
    const [bx, bz] = gates[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const L = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L)));
    const off = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (off < best.off) best = { s: at[i] + t * L, off, leg: i };
  }
  return best;
}

// a point (and the way the course runs there) s metres down a course
export function pointAt(course, s) {
  const { gates, at, length } = courseLine(course);
  const d = Math.max(0, Math.min(length, s));
  let i = 0;
  while (i < at.length - 2 && at[i + 1] < d) i++;
  const [ax, az] = gates[i];
  const [bx, bz] = gates[i + 1];
  const t = (d - at[i]) / (at[i + 1] - at[i] || 1);
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dir: Math.atan2(bx - ax, bz - az) };
}

// the slowest an honest run can have reached each gate is no limit; the fastest is its distance at VMAX
export function minSplits(course) {
  return courseLine(course).at.slice(1).map((d) => (d / VMAX) * 1000);
}

// a little deterministic random
function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// things on a course to dodge: rocks and logs (fixed), snowmen (wander across it). [{ type, x, z, ry, s }]
export const OBSTACLES = (() => {
  const out = {};
  for (const [key, c] of Object.entries(COURSES)) {
    out[key] = [];
    if (!c.obstacles) continue;
    const r = rng(key.length * 977 + 13);
    const { length } = courseLine(key);
    for (let s = 70; s < length - 60; s += 26 + r() * 22) {
      const p = pointAt(key, s);
      const side = (r() - 0.5) * c.width * 1.2; // somewhere across the course
      const roll = r();
      const type = roll < 0.45 ? 'rock' : roll < 0.7 ? 'log' : 'snowman';
      out[key].push({ type, x: p.x + Math.cos(p.dir) * side, z: p.z - Math.sin(p.dir) * side, ry: p.dir + (type === 'log' ? Math.PI / 2 : r() * 6), s, across: p.dir + Math.PI / 2, phase: r() * 6.28 });
    }
  }
  return out;
})();

// is (x, z) on a course, the lift line or by a hut? (the forest keeps clear)
export function onRuns(x, z, pad = 0) {
  for (const key of Object.keys(COURSES)) if (progress(key, x, z).off < COURSES[key].width + 4 + pad) return true;
  const { base, top } = LIFT;
  const t = Math.max(0, Math.min(1, (z - base.z) / (top.z - base.z)));
  if (Math.hypot(x - (base.x + (top.x - base.x) * t), z - (base.z + (top.z - base.z) * t)) < 5 + pad) return true;
  for (const p of [SUMMIT_HUT, LODGE, FINISH, LIFT.base, LIFT.top]) if (Math.hypot(x - p.x, z - p.z) < 14 + pad) return true;
  // the glider launch and the first stretch below it (no trees in a glider's way off the ramp)
  for (let k = 0; k <= 3; k++) if (Math.hypot(x - (LAUNCH.x + LF[0] * k * 12), z - (LAUNCH.z + LF[1] * k * 12)) < 12 + pad) return true;
  return false;
}

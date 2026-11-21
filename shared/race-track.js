// Snow Race course: "Flurry Peak", a hand-laid downhill run. Pure and deterministic, shared by the client (to build
// and ride it) and the server (to check a finished run). No three.js.
//
// The rider moves in track coordinates: s = metres along the centre line, u = metres right of it (looking downhill).
// Steering turns the board relative to the track (phi), so following the curves is automatic and the skill is in the
// line: boosts, Flakes, trees, kickers and clean landings.

// centre line (x, z), downhill toward -z; a Catmull-Rom spline through these
const POINTS = [
  [0, 40], [0, 0], [0, -70], [22, -150], [8, -235], [-28, -300], [-34, -390], [-6, -460], [30, -520], [38, -610],
  [10, -690], [-26, -760], [-30, -850], [0, -930], [24, -1000], [16, -1080], [0, -1160], [0, -1240],
];
// slope in degrees at s (keyframes, linear between)
const SLOPE = [[0, 5], [50, 9], [150, 15], [270, 12], [300, 6], [330, 18], [450, 14], [560, 8], [600, 17], [700, 16],
  [820, 12], [860, 7], [900, 17], [1000, 14], [1060, 9], [1110, 16], [1180, 6], [1300, 2]];
// half-width of the flat floor (m); banks rise beyond it
const WIDTH = [[0, 7], [80, 9], [300, 11], [360, 8.5], [560, 11], [620, 9], [850, 11], [920, 9], [1100, 11], [1250, 9]];

export const START_S = 40; // the start gate stands 40 m down the first straight
export const BANK = 4; // banks rise over 4 m beyond the floor
export const PHYS = {
  g: 9.8,
  airG: 18, // a snappier fall than real gravity: arcade airtime
  drag: 0.0042,
  tuck: 0.62, // drag multiplier while tucking (W)
  friction: 0.25,
  carve: 2.2, // m/s^2 lost per unit sin(phi) when carving
  brake: 7,
  steer: 2.6, // rad/s
  relax: 3.5, // phi returns toward 0 when you let go
  maxPhi: 0.9,
  boost: 7,
  vmax: 36,
  ollie: 5,
  lip: 0.42, // launch: vy = v * lip at a kicker
  spin: 8, // rad/s in the air
};

// kickers: [s at the lip, length, height, uMin, uMax]
export const KICKERS = [
  [322, 9, 1.5, -99, 99],
  [168, 6, 1.0, 1, 99],
  [592, 9, 1.6, -99, 99],
  [705, 6, 1.0, -99, -1.5],
  [884, 9, 1.6, -99, 99],
  [1045, 6, 1.1, 0.5, 99],
  [1180, 10, 1.9, -99, 99],
];
// boost pads: [s, u]
export const BOOSTS = [[110, -3], [215, 4], [450, 0], [480, -4], [640, 3], [760, -3], [930, 0], [1010, 4], [1125, -2]];
// trees, rocks and snowmen standing in the run: [s, u, radius, kind]
export const OBSTACLES = [
  [132, 2.5, 0.9, 'tree'], [240, -3, 1.0, 'rock'], [276, 3.5, 0.9, 'tree'], [420, -2.5, 0.8, 'snowman'], [505, 4.5, 0.9, 'tree'],
  [546, -1, 1.1, 'rock'], [662, -4, 0.9, 'tree'], [730, 2.5, 0.8, 'snowman'], [800, 0, 1.2, 'rock'], [962, -3, 0.9, 'tree'],
  [992, 3.5, 0.9, 'tree'], [1072, 0, 0.8, 'snowman'], [1132, 3.5, 1.0, 'rock'], [455, 4, 0.9, 'tree'], [830, -5, 0.9, 'tree'],
];
// checkpoints (split times; respawn points); the last one is the finish line
export const CHECKPOINTS = [300, 560, 820, 1060, 1215];
export const FINISH = CHECKPOINTS[CHECKPOINTS.length - 1];

const lerpKeys = (keys, s) => {
  if (s <= keys[0][0]) return keys[0][1];
  for (let k = 1; k < keys.length; k++) {
    if (s <= keys[k][0]) {
      const [s0, v0] = keys[k - 1];
      const [s1, v1] = keys[k];
      return v0 + ((v1 - v0) * (s - s0)) / (s1 - s0);
    }
  }
  return keys[keys.length - 1][1];
};
export const slopeAt = (s) => (lerpKeys(SLOPE, s) * Math.PI) / 180;
export const widthAt = (s) => lerpKeys(WIDTH, s);

// ---- the centre line, resampled every metre: x, y, z and heading
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
const dense = [];
for (let i = 0; i < POINTS.length - 1; i++) {
  const p0 = POINTS[Math.max(0, i - 1)];
  const p1 = POINTS[i];
  const p2 = POINTS[i + 1];
  const p3 = POINTS[Math.min(POINTS.length - 1, i + 2)];
  for (let k = 0; k < 200; k++) {
    const t = k / 200;
    dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
  }
}
dense.push(POINTS[POINTS.length - 1]);
const arc = [0];
for (let k = 1; k < dense.length; k++) arc.push(arc[k - 1] + Math.hypot(dense[k][0] - dense[k - 1][0], dense[k][1] - dense[k - 1][1]));
export const LENGTH = Math.floor(arc[arc.length - 1]);
const N = LENGTH + 1;
export const TRACK = { x: new Float64Array(N), y: new Float64Array(N), z: new Float64Array(N), hx: new Float64Array(N), hz: new Float64Array(N) };
{
  let j = 0;
  for (let s = 0; s < N; s++) {
    while (j < arc.length - 2 && arc[j + 1] < s) j++;
    const f = (s - arc[j]) / Math.max(1e-9, arc[j + 1] - arc[j]);
    TRACK.x[s] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f;
    TRACK.z[s] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
    TRACK.y[s] = s === 0 ? 0 : TRACK.y[s - 1] - Math.tan(slopeAt(s - 0.5));
  }
  for (let s = 0; s < N; s++) {
    const a = Math.max(0, s - 2);
    const b = Math.min(N - 1, s + 2);
    const dx = TRACK.x[b] - TRACK.x[a];
    const dz = TRACK.z[b] - TRACK.z[a];
    const l = Math.hypot(dx, dz) || 1;
    TRACK.hx[s] = dx / l;
    TRACK.hz[s] = dz / l;
  }
}

// sample the centre line at any s (linear between metres)
export function frame(s, out = {}) {
  const c = Math.min(LENGTH - 1e-6, Math.max(0, s));
  const i = Math.floor(c);
  const f = c - i;
  const j = Math.min(N - 1, i + 1);
  const L = (arr) => arr[i] + (arr[j] - arr[i]) * f;
  out.x = L(TRACK.x);
  out.y = L(TRACK.y);
  out.z = L(TRACK.z);
  let hx = L(TRACK.hx);
  let hz = L(TRACK.hz);
  const l = Math.hypot(hx, hz) || 1;
  hx /= l;
  hz /= l;
  out.hx = hx; // downhill direction (unit, horizontal)
  out.hz = hz;
  out.rx = -hz; // right of the direction of travel
  out.rz = hx;
  return out;
}

// snow banks at the sides of the floor, then shoulders rising into hills (the run sits in a valley)
export function bankLift(s, u) {
  const w = widthAt(s);
  const a = Math.abs(u);
  if (a <= w) return 0;
  const k = Math.min(1, (a - w) / BANK);
  let h = 2.6 * k * k;
  const out = a - w - BANK;
  if (out > 0) h += Math.min(out, 30) * 0.15 + Math.max(0, out - 30) * 0.4;
  return h;
}
// kicker ramp height at (s, u): rises over its length and ends at the lip
export function kickerLift(s, u) {
  for (const [lip, len, height, u0, u1] of KICKERS) {
    if (s > lip - len && s <= lip && u >= u0 && u <= u1) return height * Math.pow((s - (lip - len)) / len, 1.6);
  }
  return 0;
}
// extra height of the snow at (s, u): banks at the sides, kickers in the run
export const surfaceLift = (s, u) => bankLift(s, u) + kickerLift(s, u);
export const surfaceY = (s, u) => frame(s).y + surfaceLift(s, u);

// Flakes along the run: lines on good lines, arcs over the kickers. [s, u, height above the snow]
export const FLAKES = (() => {
  const out = [];
  const line = (s0, u0, s1, u1, n, h = 0.9) => {
    for (let k = 0; k < n; k++) {
      const t = n === 1 ? 0 : k / (n - 1);
      out.push([s0 + (s1 - s0) * t, u0 + (u1 - u0) * t, h]);
    }
  };
  line(60, 0, 100, -3, 5);
  line(180, 3, 205, 4, 4);
  line(250, -2, 280, 1, 4);
  for (const [lip, , height, u0, u1] of KICKERS) {
    const u = Math.max(u0, Math.min(u1, 0)) + (u0 > -99 ? 1.5 : u1 < 99 ? -1.5 : 0);
    for (let k = 1; k <= 5; k++) out.push([lip + k * 3.6, u, 1.2 + height + Math.sin((k / 6) * Math.PI) * 2.2]);
  }
  line(380, -4, 420, -4, 5);
  line(470, 2, 500, -1, 4);
  line(620, -3, 650, 3, 5);
  line(740, 0, 780, -4, 5);
  line(840, 4, 870, 2, 4);
  line(940, -2, 975, 2, 5);
  line(1090, -3, 1120, 0, 4);
  line(1140, 3, 1170, 0, 4);
  return out;
})();

// A perfect rider down the centre: always tucked, every boost, every trick bonus, no drag from carving and no lost
// airtime. Real runs can't beat these split times; the server allows a margin below them on top.
export const IDEAL = (() => {
  const dt = 1 / 120;
  let s = START_S;
  let v = 0;
  let t = 0;
  const splits = [];
  const boosts = [...BOOSTS.map(([b]) => b), ...KICKERS.map(([lip]) => lip)].sort((a, b) => a - b);
  let bi = 0;
  for (const cp of CHECKPOINTS) {
    while (s < cp) {
      const a = PHYS.g * Math.sin(slopeAt(s)) - PHYS.drag * PHYS.tuck * v * v - PHYS.friction;
      v = Math.min(PHYS.vmax, Math.max(0, v + a * dt));
      while (bi < boosts.length && boosts[bi] <= s) {
        v = Math.min(PHYS.vmax, v + PHYS.boost + 9);
        bi++;
      }
      s += v * dt;
      t += dt;
    }
    splits.push(Math.floor(t * 1000));
  }
  return { splits, time: splits[splits.length - 1] };
})();
// a good time: finishing under par pays a bonus
export const PAR = Math.round(IDEAL.time * 1.6);

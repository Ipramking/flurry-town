// The Flurry Town yeti, built entirely in code (owner, 2026-11-22: no more Blender). Tall and a little hunched,
// with long arms that hang to the knees, big flat feet, shaggy fur fringes, and a face with a blue mask across
// big eyes, a bear nose and two little bottom fangs. Brows and eyelids carry the expressions.
//
// buildYeti() returns a glTF-shaped asset ({ scene, animations }) so makeYeti() and every game use it the way
// they used the Blender model: the same bone names (feet for the snowboard, hands, head), the same 14 clips,
// the same accessory tags. Accessories are skinned to the same skeleton and switched by dress().
// attachFace() adds the live face on top of the clips: blinks, glances, and moods that follow the clip.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './palette.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// small seeded random, so every yeti gets the same fur
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- skeleton
// Bind pose: standing, arms hanging straight down, facing +z. Every bone's rest rotation is identity, so a clip's
// angles read directly: on a hanging limb +x swings it back, -x forward; +z lifts a left limb outward.
// [parent, x, y, z] in model space.
const JOINTS = {
  root: [null, 0, 0, 0],
  hips: ['root', 0, 0.92, 0],
  chest: ['hips', 0, 1.22, -0.01],
  neck: ['chest', 0, 1.72, 0.03],
  head: ['neck', 0, 1.66, 0.05],
  jaw: ['head', 0, 1.79, 0.18],
  chin: ['jaw', 0, 1.79, 0.18], // the face's own jaw offset (moods), on top of the clip's jaw
  hat: ['head', 0, 2.2, 0.02], // socket: top of the head
  back: ['chest', 0, 1.48, -0.4], // socket: between the shoulder blades (a board, a backpack)
};
for (const [s, k] of [
  ['L', 1],
  ['R', -1],
]) {
  Object.assign(JOINTS, {
    [`eye_${s}`]: ['head', 0.105 * k, 1.955, 0.315],
    [`lid_${s}`]: ['head', 0.105 * k, 1.955, 0.315],
    [`brow_${s}`]: ['head', 0.11 * k, 2.055, 0.305],
    [`upper_arm_${s}`]: ['chest', 0.53 * k, 1.64, -0.02],
    [`forearm_${s}`]: [`upper_arm_${s}`, 0.53 * k, 1.15, -0.02],
    [`hand_${s}`]: [`forearm_${s}`, 0.53 * k, 0.65, -0.02],
    [`grip_${s}`]: [`hand_${s}`, 0.5 * k, 0.47, 0.0], // socket: something held (a phone, a snowball)
    [`thigh_${s}`]: ['hips', 0.19 * k, 0.88, 0],
    [`shin_${s}`]: [`thigh_${s}`, 0.19 * k, 0.5, 0],
    [`foot_${s}`]: [`shin_${s}`, 0.19 * k, 0.14, 0],
  });
}

// The head (and everything on it: face, hats, headsets) is designed around HEAD_FROM, then placed at HEAD_AT and
// scaled, so its size and height can change without touching a single face coordinate.
const HEAD_BONES = new Set(['head', 'jaw', 'chin', 'hat', 'eye_L', 'eye_R', 'lid_L', 'lid_R', 'brow_L', 'brow_R']);
const HEAD_FROM = [0, 1.92, 0.02];
const HEAD_AT = [0, 2.03, 0.07];
const HEAD_SCALE = 0.88;
const HEAD_M = new THREE.Matrix4()
  .makeTranslation(HEAD_AT[0], HEAD_AT[1], HEAD_AT[2])
  .multiply(new THREE.Matrix4().makeScale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE))
  .multiply(new THREE.Matrix4().makeTranslation(-HEAD_FROM[0], -HEAD_FROM[1], -HEAD_FROM[2]));
const headPoint = (p) => p.map((v, i) => HEAD_AT[i] + (v - HEAD_FROM[i]) * HEAD_SCALE);

function makeBones(joints) {
  const bones = {};
  for (const [name, [, x, y, z]] of Object.entries(joints)) {
    const b = new THREE.Bone();
    b.name = name;
    b.userData.at = HEAD_BONES.has(name) ? headPoint([x, y, z]) : [x, y, z];
    bones[name] = b;
  }
  let top = null;
  for (const [name, [parent]] of Object.entries(joints)) {
    const b = bones[name];
    const [x, y, z] = b.userData.at;
    if (parent) {
      const [px, py, pz] = bones[parent].userData.at;
      b.position.set(x - px, y - py, z - pz);
      bones[parent].add(b);
    } else {
      b.position.set(x, y, z);
      top = b;
    }
  }
  const list = Object.values(bones);
  return { bones, list, top, index: Object.fromEntries(list.map((b, i) => [b.name, i])) };
}

// ---------------------------------------------------------------- shapes
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const ONE = V(1, 1, 1);

export function xf(g, p = [0, 0, 0], r = [0, 0, 0]) {
  _m.compose(V(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), ONE);
  return g.applyMatrix4(_m);
}

export const ball = (q, rx, ry = rx, rz = rx) => new THREE.SphereGeometry(1, q.ws, q.hs).scale(rx, ry, rz);

// a tapered capsule hanging from y = 0 (radius r1) down to y = -len (radius r2)
export function limb(q, r1, r2, len) {
  const pts = [];
  for (let i = 0; i <= q.cap; i++) {
    const a = -Math.PI / 2 + (i / q.cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r2, -len + Math.sin(a) * r2));
  }
  for (let i = 1; i <= q.cap; i++) {
    const a = (i / q.cap) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r1, Math.sin(a) * r1));
  }
  return new THREE.LatheGeometry(pts, q.radial);
}

// a fur clump: a flattened cone from base b toward d, lying flat against a surface whose outward normal is n
export function spike(q, b, d, n, len, r, flat = 0.5) {
  const g = new THREE.LatheGeometry([new THREE.Vector2(r * 0.8, 0), new THREE.Vector2(r, len * 0.28), new THREE.Vector2(r * 0.62, len * 0.66), new THREE.Vector2(0, len)], q.spikeSeg).scale(1, 1, flat);
  const y = d.clone().normalize();
  let z = n.clone().addScaledVector(y, -n.dot(y));
  if (z.lengthSq() < 1e-6) z = Math.abs(y.x) < 0.9 ? V(1, 0, 0).cross(y) : V(0, 1, 0).cross(y);
  z.normalize();
  const x = y.clone().cross(z);
  _m.makeBasis(x, y, z).setPosition(b);
  return g.applyMatrix4(_m);
}

// a ring of fur clumps around (cx, cy, cz), hanging down (droop 1) or sticking out (droop 0)
function fringe(q, add, [cx, cy, cz], rx, rz, count, len, r, droop, rand) {
  const n = Math.max(4, Math.round(count * q.fur));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.25;
    const out = V(Math.cos(a) / rx, 0, Math.sin(a) / rz).normalize();
    const b = V(cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz).addScaledVector(out, -0.025);
    const d = out.clone().multiplyScalar(1 - droop).addScaledVector(DOWN, droop);
    add(spike(q, b, d, out, len * (0.8 + rand() * 0.4), r * (0.85 + rand() * 0.3)));
  }
}

// clumps scattered over part of an ellipsoid; keep(nx, ny, nz) picks the region (unit-sphere direction)
function scatter(q, add, [cx, cy, cz], [rx, ry, rz], count, len, r, rand, keep, droop = 0.7) {
  const n = Math.round(count * q.fur);
  for (let made = 0, tries = 0; made < n && tries < n * 40; tries++) {
    const u = rand() * 2 - 1;
    const th = rand() * TAU;
    const s = Math.sqrt(1 - u * u);
    const nx = s * Math.cos(th);
    const nz = s * Math.sin(th);
    if (!keep(nx, u, nz)) continue;
    const out = V(nx / rx, u / ry, nz / rz).normalize();
    const b = V(cx + nx * rx * 0.96, cy + u * ry * 0.96, cz + nz * rz * 0.96);
    const d = out.clone().multiplyScalar(1 - droop).addScaledVector(DOWN, droop);
    add(spike(q, b, d, out, len * (0.75 + rand() * 0.5), r * (0.8 + rand() * 0.4)));
    made++;
  }
}

// one smooth torso, crotch to neck: a barrel chest that slopes into the shoulders, narrower at the hips.
// [radius, height] profile, turned and flattened front to back. from/to cut a band (the jersey).
const TORSO = [[0.0, 0.79], [0.2, 0.8], [0.3, 0.88], [0.34, 1.0], [0.36, 1.15], [0.39, 1.3], [0.41, 1.45], [0.45, 1.57], [0.44, 1.66], [0.34, 1.76], [0.2, 1.82], [0.1, 1.845], [0.0, 1.85]];
function torsoShape(q, grow = 1, from = 0, to = 9) {
  const pts = TORSO.filter(([, y]) => y >= from && y <= to).map(([r, y]) => new THREE.Vector2(Math.max(r * grow, 1e-4), y));
  return new THREE.LatheGeometry(pts, q.radial * 2).scale(1, 1, 0.8).translate(0, 0, -0.02);
}

// geometry grouped by material, each vertex skinned to one bone (or blended between two)
export class Parts {
  // head: place geometry on the yeti's head bones with HEAD_M (the yeti only)
  constructor(index, { head = false } = {}) {
    this.index = index;
    this.head = head;
    this.by = new Map();
  }

  // blend(x, y, z) -> [otherBone, weightOnOther]
  add(material, geo, bone, blend = null) {
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    const pos = geo.attributes.position;
    const n = pos.count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    const b0 = this.index[bone];
    if (b0 === undefined) throw new Error(`no bone ${bone}`);
    if (this.head && HEAD_BONES.has(bone)) geo.applyMatrix4(HEAD_M);
    for (let i = 0; i < n; i++) {
      si[i * 4] = b0;
      sw[i * 4] = 1;
      if (blend) {
        const [b1, w] = blend(pos.getX(i), pos.getY(i), pos.getZ(i));
        si[i * 4 + 1] = this.index[b1];
        sw[i * 4] = 1 - w;
        sw[i * 4 + 1] = w;
      }
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    if (!this.by.has(material)) this.by.set(material, []);
    this.by.get(material).push(geo);
    return this;
  }

  meshes(prefix, outline = {}) {
    const out = [];
    for (const [name, geos] of this.by) {
      const m = new THREE.SkinnedMesh(mergeGeometries(geos, false), mat(name));
      m.name = `${prefix}_${name}`;
      m.userData.outline = outline[name] ?? 0.011;
      out.push(m);
    }
    return out;
  }
}

const OUTLINE = { Fur: 0.011, FurLight: 0.01, Face: 0.008, Muzzle: 0.008, EyeWhite: 0.005 };

// ---------------------------------------------------------------- the body
function body(q, P, Tf, Crest, rand) {
  const fur = (bone, blend) => (g) => P.add('Fur', g, bone, blend);
  const torso = (x, y) => ['chest', smooth(1.08, 1.46, y)];

  // torso: one barrel-chested shape, a pot belly, and a hunched upper back rising into the head
  P.add('Fur', torsoShape(q), 'hips', torso);
  P.add('Fur', xf(ball(q, 0.3, 0.28, 0.26), [0, 1.1, 0.06]), 'hips', torso);
  P.add('Fur', xf(ball(q, 0.34, 0.18, 0.26), [0, 1.74, -0.08]), 'chest');
  // a paler belly patch and the shag on the back (both hide under a jersey)
  Tf.add('FurLight', xf(ball(q, 0.22, 0.26, 0.15), [0, 1.12, 0.2]), 'hips', torso);
  scatter(q, (g) => Tf.add('Fur', g, 'chest'), [0, 1.45, -0.02], [0.44, 0.3, 0.35], 16, 0.18, 0.085, rand, (x, y, z) => z < -0.3 && y > -0.6, 0.8);
  // shaggy fringe at the hips, and a collar ruff round the neck
  fringe(q, fur('hips'), [0, 0.84, 0.0], 0.28, 0.23, 18, 0.17, 0.085, 0.8, rand);
  fringe(q, fur('chest'), [0, 1.79, -0.01], 0.26, 0.22, 14, 0.15, 0.085, 0.35, rand);

  for (const [s, k] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const X = 0.53 * k;
    const ua = `upper_arm_${s}`;
    const fa = `forearm_${s}`;
    const ha = `hand_${s}`;
    // broad shoulders are part of the torso; the arm (a thick drumstick, tapering to the elbow) swings out of
    // its side from a joint inside it.
    // Long arms (a touch thicker at the wrist), a fringe where the arm leaves the shoulder, elbow tufts, wrist cuffs.
    fringe(q, fur(ua), [X, 1.52, -0.02], 0.15, 0.15, 10, 0.15, 0.075, 0.84, rand);
    P.add('Fur', xf(limb(q, 0.155, 0.105, 0.49), [X, 1.64, -0.02]), ua);
    for (let i = 0; i < 3; i++) fur(fa)(spike(q, V(X + (i - 1) * 0.045, 1.19 - Math.abs(i - 1) * 0.02, -0.1), V((i - 1) * 0.3, -0.55, -1), V(0, 0, -1), 0.15 - Math.abs(i - 1) * 0.03, 0.06));
    P.add('Fur', xf(limb(q, 0.11, 0.13, 0.5), [X, 1.15, -0.02]), fa);
    fringe(q, fur(fa), [X, 0.72, -0.02], 0.13, 0.13, 9, 0.12, 0.065, 0.86, rand);
    // hand: a furry back, a bare palm, three fat fingers and a thumb
    P.add('Fur', xf(ball(q, 0.1, 0.12, 0.095), [X, 0.57, -0.02]), ha);
    P.add('Face', xf(ball(q.small, 0.04, 0.075, 0.065), [X - 0.07 * k, 0.56, -0.01]), ha);
    for (let i = 0; i < 3; i++) P.add('Face', xf(limb(q, 0.041, 0.036, 0.1), [X - 0.01 * k, 0.49, -0.072 + i * 0.05], [0, 0, 0.06 * k]), ha);
    P.add('Face', xf(limb(q, 0.038, 0.033, 0.09), [X - 0.06 * k, 0.54, 0.06], [-0.55, 0, -0.35 * k]), ha);

    // long legs: thighs, shins, an ankle fringe over big flat feet with toe beans
    const LX = 0.19 * k;
    P.add('Fur', xf(limb(q, 0.17, 0.12, 0.38), [LX, 0.88, 0]), `thigh_${s}`);
    fringe(q, fur(`thigh_${s}`), [LX, 0.56, 0.0], 0.135, 0.135, 10, 0.13, 0.065, 0.86, rand);
    P.add('Fur', xf(limb(q, 0.12, 0.115, 0.36), [LX, 0.5, 0]), `shin_${s}`);
    fringe(q, fur(`shin_${s}`), [LX, 0.21, 0.01], 0.14, 0.14, 10, 0.12, 0.065, 0.86, rand);
    P.add('Fur', xf(ball(q, 0.14, 0.09, 0.22), [LX, 0.085, 0.07]), `foot_${s}`);
    P.add('Face', xf(ball(q.small, 0.11, 0.022, 0.18), [LX, 0.014, 0.07]), `foot_${s}`);
    for (let i = -1; i <= 1; i++) P.add('Face', xf(ball(q.small, 0.04, 0.032, 0.036), [LX + i * 0.068, 0.036, 0.275]), `foot_${s}`);
  }

  // ---- head (designed around HEAD_FROM; Parts places it at HEAD_AT): round, low between the shoulders
  P.add('Fur', xf(ball(q, 0.32, 0.3, 0.3), [0, 1.92, 0.02]), 'head');
  for (const k of [1, -1]) P.add('Fur', xf(ball(q, 0.16, 0.14, 0.15), [0.2 * k, 1.82, 0.1]), 'head');
  // the face: a blue mask across the eyes, a pale muzzle, a bear nose, a dark mouth behind the chin
  P.add('Face', xf(ball(q, 0.255, 0.15, 0.13), [0, 1.96, 0.21]), 'head');
  P.add('Muzzle', xf(ball(q, 0.15, 0.085, 0.11), [0, 1.84, 0.29]), 'head');
  P.add('InkMouth', xf(ball(q, 0.105, 0.045, 0.07), [0, 1.765, 0.3]), 'head');
  P.add('Ink', xf(ball(q, 0.072, 0.048, 0.05), [0, 1.885, 0.383], [-0.2, 0, 0]), 'head');
  P.add('EmitWhite', xf(ball(q.small, 0.02, 0.012, 0.01), [0.024, 1.906, 0.426]), 'head');
  // chin (moves with the jaw), two little bottom fangs and a goatee
  P.add('Muzzle', xf(ball(q, 0.125, 0.055, 0.095), [0, 1.74, 0.29]), 'chin');
  for (const k of [1, -1]) P.add('EyeWhite', spike(q, V(0.06 * k, 1.765, 0.372), V(0, 1, 0.15), V(0, 0, 1), 0.05, 0.018, 0.85), 'chin');
  for (let i = -1; i <= 1; i++) fur('chin')(spike(q, V(i * 0.045, 1.7, 0.31), V(i * 0.25, -1, 0.4), V(0, -0.3, 1), 0.1 - Math.abs(i) * 0.025, 0.045));
  for (const [s, k] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const ex = 0.105 * k;
    // big oval eyes; the pupil and its glint move with the eye bone, the lid with the lid bone
    P.add('EyeWhite', xf(ball(q, 0.072, 0.088, 0.045), [ex, 1.955, 0.315]), 'head');
    P.add('Ink', xf(ball(q.small, 0.04, 0.052, 0.022), [ex - 0.006 * k, 1.948, 0.352]), `eye_${s}`);
    P.add('EmitWhite', xf(ball(q.small, 0.013), [ex + 0.012, 1.972, 0.371]), `eye_${s}`);
    const lid = new THREE.SphereGeometry(1, q.ws, Math.max(4, q.hs >> 1), 0, TAU, 0, Math.PI / 2).scale(0.083, 0.099, 0.057);
    P.add('Face', xf(lid, [ex, 1.955, 0.315], [-1.0, 0, 0]), `lid_${s}`);
    // white brows over the mask
    P.add('Fur', xf(ball(q, 0.092, 0.03, 0.046), [0.112 * k, 2.06, 0.305], [0.1, 0, -0.2 * k]), `brow_${s}`);
    // ear tufts and sideburns
    for (let i = 0; i < 2; i++) fur('head')(spike(q, V(0.27 * k, 1.99 - i * 0.05, -0.02 - i * 0.03), V(0.75 * k, 0.6 - i * 0.3, -0.1), V(0, 0, 1), 0.17 - i * 0.04, 0.075, 0.55));
    for (let i = 0; i < 3; i++) fur('head')(spike(q, V(0.29 * k, 1.77 + i * 0.05, 0.09 - i * 0.02), V(0.9 * k, -0.45, 0.15), V(0, 0, 1), 0.12, 0.06));
  }
  // a swept crest on top (hidden under a beanie) and shag down the back of the head
  const crest = (g) => Crest.add('Fur', g, 'head');
  crest(spike(q, V(0, 2.16, 0.1), V(0, 0.75, 0.66), V(1, 0, 0), 0.21, 0.1, 0.6));
  crest(spike(q, V(0.075, 2.15, 0.03), V(0.35, 0.9, 0.25), V(1, 0, 0), 0.15, 0.08, 0.6));
  crest(spike(q, V(-0.075, 2.15, 0.03), V(-0.35, 0.9, 0.25), V(1, 0, 0), 0.15, 0.08, 0.6));
  scatter(q, fur('head'), [0, 1.92, 0.02], [0.32, 0.3, 0.3], 12, 0.13, 0.07, rand, (x, y, z) => z < -0.35 && y > -0.5, 0.72);
}

// ---------------------------------------------------------------- accessories (one per slot: see shared/cosmetics.js)
function accessories(q, index) {
  const out = [];
  const make = (tag, build, outline) => {
    const P = new Parts(index, { head: true });
    build(P);
    for (const m of P.meshes(`Acc_${tag}`, outline)) {
      m.userData.accessory = tag;
      out.push(m);
    }
  };
  const torso = (x, y) => ['chest', smooth(1.08, 1.46, y)];
  const ring = (r, tube, arc = TAU, rs = 6, ts = 28) => new THREE.TorusGeometry(r, tube, rs, ts, arc);

  // Lo-fi headset: a band over the head, glowing ear cups
  make('headset', (P) => {
    P.add('Ink', xf(ring(0.335, 0.024, Math.PI, 6, 24), [0, 1.93, 0.0]), 'head');
    for (const k of [1, -1]) {
      P.add('Ink', xf(new THREE.CylinderGeometry(0.095, 0.1, 0.075, q.radial + 4), [0.33 * k, 1.93, 0.0], [0, 0, Math.PI / 2]), 'head');
      P.add('EmitCyan', xf(new THREE.CylinderGeometry(0.06, 0.06, 0.02, q.radial + 4), [0.372 * k, 1.93, 0.0], [0, 0, Math.PI / 2]), 'head');
    }
  });
  // red bandana tied round the head, knot tails at the back
  make('bandana', (P) => {
    P.add('Red', xf(ring(0.262, 0.038).scale(1, 0.95, 1), [0, 2.1, 0.03], [Math.PI / 2 - 0.14, 0, 0]), 'head');
    for (const k of [1, -1]) P.add('Red', spike(q, V(0.03 * k, 2.08, -0.24), V(0.35 * k, -0.8, -0.5), V(0, 0, -1), 0.17, 0.05, 0.35), 'head');
  });
  // halo floating over the head
  make('halo', (P) => P.add('EmitWarm', xf(ring(0.2, 0.026, TAU, 6, 32), [0, 2.44, 0.02], [Math.PI / 2, 0, 0]), 'head'));
  // LOFI jersey: a tank top over the torso, white hem and a white badge on the chest
  make('jersey', (P) => {
    P.add('Jersey', torsoShape(q, 1.07, 0.87, 1.73), 'hips', torso);
    P.add('Jersey', xf(ball(q, 0.315, 0.295, 0.275), [0, 1.1, 0.06]), 'hips', torso);
    P.add('Snow', xf(ring(0.33, 0.035, TAU, 5, 30).scale(1, 0.82, 1), [0, 0.89, 0.0], [Math.PI / 2, 0, 0]), 'hips');
    P.add('Snow', xf(ball(q, 0.12, 0.12, 0.03), [0, 1.46, 0.345]), 'chest');
  });
  // knit beanie with a pompom
  make('beanie', (P) => {
    P.add('Scarf', xf(new THREE.SphereGeometry(1, q.ws, q.hs, 0, TAU, 0, Math.PI * 0.56).scale(0.34, 0.31, 0.325), [0, 1.95, 0.02]), 'head');
    P.add('Scarf', xf(ring(0.3, 0.05, TAU, 6, 28).scale(1, 0.98, 1), [0, 2.03, 0.02], [Math.PI / 2 - 0.05, 0, 0]), 'head');
    P.add('Snow', xf(ball(q, 0.085), [0, 2.29, 0.0]), 'head');
  });
  // long teal scarf: a wrap round the neck and a tail down the front
  make('scarf', (P) => {
    P.add('Teal', xf(ring(0.25, 0.075, TAU, 7, 28).scale(1, 0.86, 1), [0, 1.8, 0.0], [Math.PI / 2 + 0.08, 0, 0]), 'chest');
    P.add('Teal', xf(limb(q, 0.075, 0.07, 0.42).scale(1, 1, 0.42), [0.13, 1.8, 0.26], [-0.3, 0, 0.08]), 'chest');
    for (let i = -1; i <= 1; i++) P.add('Teal', spike(q, V(0.163 + i * 0.04, 1.41, 0.39), V(i * 0.2, -1, 0.25), V(0, 0, 1), 0.07, 0.025, 0.5), 'chest');
  });
  // snow goggles pushed up on the forehead
  make('goggles', (P) => {
    P.add('Ink', xf(ring(0.3, 0.02).scale(1, 0.96, 1), [0, 2.1, 0.02], [Math.PI / 2 - 0.2, 0, 0]), 'head');
    P.add('Ink', xf(new THREE.SphereGeometry(0.335, 20, 5, Math.PI * 0.31, Math.PI * 0.38, Math.PI * 0.21, Math.PI * 0.16), [0, 1.92, 0.02]), 'head');
    P.add('Ice', xf(new THREE.SphereGeometry(0.345, 20, 5, Math.PI * 0.33, Math.PI * 0.34, Math.PI * 0.225, Math.PI * 0.13), [0, 1.92, 0.02]), 'head');
  }, { Ink: 0.006, Ice: 0.006 });
  // fluffy earmuffs on a gold band
  make('earmuffs', (P) => {
    P.add('Gold', xf(ring(0.33, 0.016, Math.PI, 5, 24), [0, 1.95, 0.0]), 'head');
    for (const k of [1, -1]) P.add('Pink', xf(ball(q, 0.075, 0.11, 0.1), [0.33 * k, 1.95, 0.0]), 'head');
  });
  // explorer's backpack: a rounded pack, a flap, straps over the shoulders
  make('backpack', (P) => {
    P.add('Orange', xf(ball(q, 0.25, 0.28, 0.13), [0, 1.46, -0.44]), 'chest');
    P.add('WoodDark', xf(ball(q, 0.23, 0.09, 0.12), [0, 1.64, -0.45]), 'chest');
    P.add('Gold', xf(ball(q, 0.035), [0, 1.58, -0.575]), 'chest');
    for (const k of [1, -1]) P.add('WoodDark', xf(ring(0.21, 0.022, Math.PI, 4, 12), [0.24 * k, 1.62, -0.05], [0, Math.PI / 2, 0]), 'chest');
  });
  // cool shades over the eyes
  make('shades', (P) => {
    for (const k of [1, -1]) {
      P.add('Ink', xf(ball(q, 0.085, 0.07, 0.025), [0.105 * k, 1.958, 0.375]), 'head');
      P.add('EmitWhite', xf(ball(q, 0.018, 0.01, 0.006), [0.105 * k + 0.03, 1.985, 0.4]), 'head');
    }
    P.add('Ink', xf(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 5), [0, 1.975, 0.37], [0, 0, Math.PI / 2]), 'head');
  }, { Ink: 0.006 });
  // the Snow Patrol's peaked cap (a blue crown, a dark band and brim, a gold badge on the front) and the star badge
  // on the chest (lane D)
  make('patrolcap', (P) => {
    P.add('Jersey', xf(new THREE.SphereGeometry(1, q.ws, q.hs, 0, TAU, 0, Math.PI * 0.5).scale(0.35, 0.24, 0.35), [0, 2.03, 0.02]), 'head');
    P.add('Ink', xf(ring(0.33, 0.04, TAU, 6, 28), [0, 2.04, 0.02], [Math.PI / 2, 0, 0]), 'head');
    P.add('Ink', xf(ball(q, 0.22, 0.025, 0.15), [0, 2.03, 0.33]), 'head');
    P.add('Gold', xf(ball(q, 0.055, 0.055, 0.02), [0, 2.13, 0.33]), 'head');
  });
  make('badge', (P) => {
    P.add('Gold', xf(ball(q, 0.08, 0.08, 0.022), [0.15, 1.5, 0.37]), 'chest');
    P.add('EmitWarm', xf(ball(q, 0.025, 0.025, 0.01), [0.15, 1.5, 0.392]), 'chest');
  });
  return out;
}

// ---------------------------------------------------------------- clips
const BODY = ['hips', 'chest', 'neck', 'head', 'jaw'];
for (const n of ['upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot']) BODY.push(`${n}_L`, `${n}_R`);
const HIPS_Y = 0.92;
const S = Math.sin;
const C = Math.cos;

// mirror a pose for the right side: {thigh: [x, y, z]} -> thigh_L [x, y, z], thigh_R [x, -y, -z]
function sym(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    out[`${k}_L`] = v;
    out[`${k}_R`] = [v[0], -v[1], -v[2]];
  }
  return out;
}

// relaxed standing; b is the breath (-1..1)
function stand(b = 0) {
  return {
    hipsPos: [0, HIPS_Y - 0.005 + 0.006 * b, 0],
    hips: [0.04, 0, 0],
    chest: [0.1 + 0.025 * b, 0, 0],
    neck: [0, 0, 0],
    head: [-0.12 - 0.02 * b, 0, 0],
    jaw: [0, 0, 0],
    ...sym({ upper_arm: [-0.1, 0, 0.13 + 0.03 * b], forearm: [-0.22 - 0.03 * b, 0, 0], hand: [-0.08, 0, 0], thigh: [-0.06, 0.04, 0.03], shin: [0.12, 0, 0], foot: [-0.1, 0, -0.03] }),
  };
}

function blend(a, b, w) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const z = k === 'hipsPos' ? [0, HIPS_Y, 0] : [0, 0, 0];
    const x = a[k] ?? z;
    const y = b[k] ?? z;
    out[k] = x.map((v, i) => v + (y[i] - v) * w);
  }
  return out;
}

// key poses at times 0..1 (each laid over the standing pose), eased between
function keys(list) {
  const full = list.map(([t, p]) => [t, { ...stand(0), ...p }]);
  return (t) => {
    let i = 0;
    while (i < full.length - 2 && t > full[i + 1][0]) i++;
    const [t0, a] = full[i];
    const [t1, b] = full[i + 1];
    return blend(a, b, smooth(0, 1, (t - t0) / Math.max(1e-6, t1 - t0)));
  };
}

function ridePose(t) {
  const s = S(t * TAU);
  return {
    hipsPos: [0, 0.98 + 0.012 * s, -0.25],
    hips: [-0.1, 0, 0],
    chest: [0.32, 0, 0.02 * s],
    neck: [0, 0, 0],
    head: [-0.28, 0.06 * s, 0],
    jaw: [0, 0, 0],
    ...sym({ thigh: [-1.35, 0, 0.18], shin: [1.25, 0, 0], foot: [0.1, 0, -0.1], upper_arm: [-1.05, 0, 0.32], forearm: [-0.5, 0, 0], hand: [0.2, 0, 0] }),
  };
}

function sledPose(t) {
  const s = S(t * TAU);
  return {
    hipsPos: [0, 0.42 + 0.01 * s, -0.2],
    hips: [-0.2, 0, 0],
    chest: [0.3, 0, 0],
    neck: [0, 0, 0],
    head: [-0.25, 0.08 * s, 0],
    jaw: [0.05, 0, 0],
    ...sym({ thigh: [-1.45, 0, 0.12], shin: [0.35, 0, 0], foot: [-0.3, 0, 0], upper_arm: [-0.35, 0, 0.42], forearm: [-0.35, 0, 0], hand: [0.1, 0, 0] }),
  };
}

// halfway onto a snowmobile: the right leg swung high over the seat, leaning to the bars
const MOUNT_LIFT = {
  hipsPos: [0, HIPS_Y + 0.06, -0.12],
  chest: [0.38, 0.22, 0],
  head: [-0.3, -0.2, 0],
  thigh_R: [-1.55, 0, -0.75],
  shin_R: [1.3, 0, 0],
  foot_R: [0.2, 0, 0],
  thigh_L: [0.05, 0, 0.05],
  shin_L: [0.25, 0, 0],
  ...sym({ upper_arm: [-1.0, 0, 0.3], forearm: [-0.4, 0, 0] }),
};
// a squat on the way down onto a sled
// sat on a chair: feet on the floor, hands resting on the knees, breathing, glancing about now and then
function chairPose(t) {
  const p = t * TAU;
  return {
    hipsPos: [0, 0.6 + 0.005 * S(2 * p), -0.08],
    hips: [-0.06, 0, 0],
    chest: [0.12 + 0.02 * S(2 * p), 0.05 * S(p), 0],
    neck: [0, 0, 0],
    head: [-0.06, 0.32 * S(p) * Math.abs(S(p)), 0],
    jaw: [0, 0, 0],
    ...sym({ thigh: [-1.5, 0, 0.14], shin: [1.45, 0, 0], foot: [0.05, 0, -0.1], upper_arm: [-0.55, 0, 0.3], forearm: [-0.85, 0, 0], hand: [0.25, 0, 0] }),
  };
}

const SQUAT = { hipsPos: [0, 0.6, -0.1], chest: [0.45, 0, 0], head: [-0.35, 0, 0], ...sym({ thigh: [-1.3, 0, 0.12], shin: [1.7, 0, 0], foot: [-0.4, 0, 0], upper_arm: [-0.5, 0, 0.35], forearm: [-0.3, 0, 0] }) };

const run = (t) => {
  const p = t * TAU;
  const s = S(p);
  const c = C(p);
  const thL = -0.2 - 0.7 * s;
  const thR = -0.2 + 0.7 * s;
  // the knee bends a beat late, so a foot only comes down once it has finished reaching forward (no skid on landing);
  // planted, it travels back at ~5 m/s: player.js plays this at speed / 5
  const shL = 0.3 + 1.0 * Math.max(0, C(p - 0.4));
  const shR = 0.3 + 1.0 * Math.max(0, -C(p - 0.4));
  return {
    hipsPos: [0, HIPS_Y - 0.065 + 0.02 * C(2 * p), 0],
    hips: [0.12, -0.16 * s, 0],
    chest: [0.3, 0.26 * s, 0],
    neck: [-0.05, 0, 0],
    head: [-0.36 + 0.04 * C(2 * p), -0.12 * s, 0],
    jaw: [0.06, 0, 0],
    thigh_L: [thL, 0, 0.03],
    thigh_R: [thR, 0, -0.03],
    shin_L: [shL, 0, 0],
    shin_R: [shR, 0, 0],
    foot_L: [-(0.12 + thL + shL) * 0.6, 0, 0],
    foot_R: [-(0.12 + thR + shR) * 0.6, 0, 0],
    upper_arm_L: [0.8 * s - 0.42, 0, 0.22],
    upper_arm_R: [-0.8 * s - 0.42, 0, -0.22],
    forearm_L: [-1.0 - 0.25 * Math.max(0, -s), 0, 0],
    forearm_R: [-1.0 - 0.25 * Math.max(0, s), 0, 0],
    hand_L: [-0.2, 0, 0],
    hand_R: [-0.2, 0, 0],
  };
};

const walk = (t) => {
  const p = t * TAU;
  const s = S(p);
  const c = C(p);
  const thL = -0.44 * s;
  const thR = 0.44 * s;
  // as in the run: a late knee, level hips (a bob lifts the planted foot and it skids); ~2 m/s planted, played at speed / 2
  const shL = 0.1 + 0.6 * Math.max(0, C(p - 0.6));
  const shR = 0.1 + 0.6 * Math.max(0, -C(p - 0.6));
  return {
    ...stand(0),
    hipsPos: [0, HIPS_Y - 0.02, 0],
    hips: [0.05, -0.12 * s, 0.035 * c],
    chest: [0.13, 0.2 * s, -0.035 * c],
    head: [-0.18 + 0.025 * C(2 * p), -0.1 * s, 0.02 * c],
    thigh_L: [thL, 0, 0.02],
    thigh_R: [thR, 0, -0.02],
    shin_L: [shL, 0, 0],
    shin_R: [shR, 0, 0],
    foot_L: [-(0.05 + thL + shL) * 0.8, 0, 0],
    foot_R: [-(0.05 + thR + shR) * 0.8, 0, 0],
    upper_arm_L: [0.45 * s - 0.18, 0, 0.15],
    upper_arm_R: [-0.45 * s - 0.18, 0, -0.15],
    forearm_L: [-0.25 - 0.3 * Math.max(0, -s), 0, 0],
    forearm_R: [-0.25 - 0.3 * Math.max(0, s), 0, 0],
    hand_L: [0.15 * S(p - 0.8) - 0.05, 0, 0],
    hand_R: [-0.15 * S(p - 0.8) - 0.05, 0, 0],
  };
};

// [name, seconds, pose(t), loop]
const CLIPS = [
  [
    'idle',
    3.2,
    (t) => {
      const b = S(t * TAU);
      return { ...stand(b), head: [-0.12 - 0.02 * b, 0.14 * S(t * TAU + 0.6), 0.03 * S(t * TAU + 1.2)] };
    },
    true,
  ],
  ['walk', 1.0, walk, true],
  ['run', 0.64, run, true],
  [
    'jump',
    0.8,
    keys([
      [0, { hipsPos: [0, HIPS_Y - 0.075, 0], hips: [0.1, 0, 0], chest: [0.3, 0, 0], head: [-0.35, 0, 0], ...sym({ thigh: [-0.45, 0, 0.04], shin: [0.75, 0, 0], foot: [-0.4, 0, 0], upper_arm: [0.7, 0, 0.15], forearm: [-0.3, 0, 0] }) }],
      [0.15, { hipsPos: [0, HIPS_Y + 0.02, 0], hips: [0, 0, 0], chest: [-0.05, 0, 0], head: [-0.05, 0, 0], ...sym({ thigh: [0.05, 0, 0.04], shin: [0.05, 0, 0], foot: [0.45, 0, 0], upper_arm: [-2.6, 0, 0.35], forearm: [-0.25, 0, 0] }) }],
      [0.45, { hipsPos: [0, HIPS_Y + 0.02, 0], hips: [0, 0, 0], chest: [0.15, 0, 0], head: [-0.15, 0, 0], ...sym({ thigh: [-1.0, 0, 0.12], shin: [1.4, 0, 0], foot: [0.15, 0, 0], upper_arm: [-0.5, 0, 1.2], forearm: [-0.6, 0, 0] }) }],
      [0.75, { hipsPos: [0, HIPS_Y, 0], chest: [0.12, 0, 0], head: [-0.15, 0, 0], ...sym({ thigh: [-0.3, 0, 0.06], shin: [0.35, 0, 0], foot: [-0.05, 0, 0], upper_arm: [-0.4, 0, 0.7], forearm: [-0.4, 0, 0] }) }],
      [1, { hipsPos: [0, HIPS_Y, 0], chest: [0.12, 0, 0], head: [-0.15, 0, 0], ...sym({ thigh: [-0.3, 0, 0.06], shin: [0.35, 0, 0], foot: [-0.05, 0, 0], upper_arm: [-0.4, 0, 0.7], forearm: [-0.4, 0, 0] }) }],
    ]),
    false,
  ],
  [
    'throw',
    0.75,
    keys([
      [0, {}],
      [0.3, { hips: [0.04, -0.2, 0], chest: [0.02, -0.45, 0], head: [-0.1, 0.4, 0], upper_arm_R: [-3.2, 0, -0.35], forearm_R: [-1.4, 0, 0], upper_arm_L: [-1.2, 0, 0.3], forearm_L: [-0.3, 0, 0], thigh_L: [-0.35, 0, 0.04], thigh_R: [0.2, 0, -0.04], shin_L: [0.25, 0, 0], shin_R: [0.2, 0, 0] }],
      [0.48, { hips: [0.06, 0.2, 0], chest: [0.28, 0.4, 0], head: [-0.32, -0.32, 0], upper_arm_R: [-1.6, 0, -0.2], forearm_R: [-0.15, 0, 0], upper_arm_L: [0.3, 0, 0.25], forearm_L: [-0.3, 0, 0], thigh_L: [-0.35, 0, 0.04], thigh_R: [0.25, 0, -0.04], shin_L: [0.3, 0, 0], shin_R: [0.2, 0, 0] }],
      [0.68, { chest: [0.32, 0.45, 0], head: [-0.36, -0.36, 0], upper_arm_R: [-0.5, 0, 0.35], forearm_R: [-0.3, 0, 0] }],
      [1, {}],
    ]),
    false,
  ],
  [
    'wave',
    1.2,
    (t) => {
      const p = t * TAU;
      return { ...stand(S(p)), chest: [0.08, 0, -0.07], head: [-0.1, 0.12, 0.1], upper_arm_L: [0.3, 0, 2.5], forearm_L: [-0.2, 0, 0.45 * S(2 * p)], hand_L: [0, 0, 0.25 * S(2 * p - 0.6)] };
    },
    true,
  ],
  [
    'cheer',
    0.9,
    (t) => {
      const p = t * TAU;
      const h = Math.abs(S(p));
      const th = -0.25 * (1 - h);
      const sh = 0.5 * (1 - h);
      return {
        ...stand(0),
        hipsPos: [0, HIPS_Y - 0.045 + 0.1 * h, 0],
        chest: [-0.06, 0, 0],
        head: [-0.2, 0, 0],
        jaw: [0.15, 0, 0],
        ...sym({ thigh: [th, 0, 0.05], shin: [sh, 0, 0], foot: [-(th + sh) * 0.9 + 0.3 * h, 0, 0], upper_arm: [0.2 + 0.2 * S(2 * p), 0, 2.75], forearm: [-0.35 - 0.2 * S(2 * p), 0, 0] }),
      };
    },
    true,
  ],
  [
    'dance',
    1.6,
    (t) => {
      const p = t * TAU;
      const s = S(p);
      const th = -0.25 - 0.1 * C(2 * p);
      const sh = 0.45 + 0.15 * C(2 * p);
      return {
        hipsPos: [0, HIPS_Y - 0.05 + 0.025 * C(2 * p), 0],
        hips: [0.05, 0.15 * s, 0.07 * s],
        chest: [0.08, -0.2 * s, -0.14 * s],
        neck: [0, 0, 0],
        head: [-0.12 + 0.1 * S(2 * p), 0.25 * s, 0.15 * s],
        jaw: [0.08, 0, 0],
        upper_arm_L: [-0.4 - 0.5 * s, 0, 1.0 + 0.5 * s],
        upper_arm_R: [-0.4 + 0.5 * s, 0, -1.0 + 0.5 * s],
        ...sym({ forearm: [-1.3 + 0.3 * S(2 * p), 0, 0], hand: [0.2 * S(2 * p), 0, 0], thigh: [th, 0, 0.1], shin: [sh, 0, 0], foot: [-(0.05 + th + sh), 0, -0.1] }),
      };
    },
    true,
  ],
  [
    'sit',
    3.0,
    (t) => {
      const b = S(t * TAU);
      return {
        hipsPos: [0, 0.27, 0],
        hips: [-0.25, 0, 0],
        chest: [0.35 + 0.02 * b, 0, 0],
        neck: [0, 0, 0],
        head: [-0.18 - 0.02 * b, 0.3 * S(t * TAU), 0],
        jaw: [0, 0, 0],
        ...sym({ thigh: [-1.95, 0, 0.25], shin: [1.7, 0, 0], foot: [0.5, 0, -0.1], upper_arm: [-0.7, 0, 0.15], forearm: [-0.55, 0, 0], hand: [-0.2, 0, 0] }),
      };
    },
    true,
  ],
  [
    'talk',
    2.0,
    (t) => {
      const p = t * TAU;
      return {
        ...stand(S(p)),
        head: [-0.12 + 0.07 * S(4 * p), 0.1 * S(p), 0.04 * S(2 * p)],
        jaw: [0.16 * (0.5 + 0.5 * S(8 * p)) * (0.6 + 0.4 * S(3 * p)), 0, 0],
        upper_arm_L: [-0.35 - 0.1 * S(2 * p), 0, 0.2],
        forearm_L: [-0.9 + 0.25 * S(2 * p), 0, 0],
        hand_L: [0.3 * S(2 * p + 1), 0, 0.2],
        upper_arm_R: [-0.2 + 0.1 * S(p), 0, -0.15],
        forearm_R: [-0.5 - 0.3 * Math.max(0, S(2 * p + 2)), 0, 0],
      };
    },
    true,
  ],
  [
    'hit',
    0.6,
    keys([
      [0, {}],
      [0.16, { hipsPos: [0, HIPS_Y - 0.05, -0.04], hips: [-0.15, 0, 0], chest: [-0.4, 0, 0.1], head: [-0.35, 0, -0.15], jaw: [0.3, 0, 0], ...sym({ upper_arm: [0.3, 0, 1.1], forearm: [-0.4, 0, 0], thigh: [-0.25, 0, 0.05], shin: [0.4, 0, 0], foot: [-0.15, 0, 0] }) }],
      [0.5, { chest: [-0.15, 0, 0.04], head: [-0.2, 0, 0], ...sym({ upper_arm: [0.1, 0, 0.55], forearm: [-0.3, 0, 0] }) }],
      [1, {}],
    ]),
    false,
  ],
  [
    // a belly slide (Dash ducks, slippery ice): lying flat, arms out front like a superhero
    'slide',
    0.8,
    (t) => {
      const p = t * TAU;
      return {
        hipsPos: [0, 0.36, 0],
        hips: [1.35, 0, 0.04 * S(p)],
        chest: [0.1, 0, 0],
        neck: [-0.35, 0, 0],
        head: [-0.95, 0.1 * S(p), 0],
        jaw: [0.12, 0, 0],
        ...sym({ upper_arm: [-2.75, 0, 0.32], forearm: [0.1, 0, 0], hand: [0, 0, 0] }),
        thigh_L: [0.15 + 0.12 * S(2 * p), 0, 0.08],
        thigh_R: [0.15 - 0.12 * S(2 * p), 0, -0.08],
        ...sym({ shin: [0.25, 0, 0], foot: [0.6, 0, 0] }),
      };
    },
    true,
  ],
  [
    // snowboard stance: feet spread along the board (left foot to the nose, +x), knees bent, looking down the hill
    'board',
    1.6,
    (t) => {
      const s = S(t * TAU);
      return {
        hipsPos: [0, 0.78 + 0.012 * s, 0],
        hips: [0.15, 0, 0],
        chest: [0.3, 0.45, 0],
        neck: [0, 0.15, 0],
        head: [-0.32, 0.45, 0.08],
        jaw: [0, 0, 0],
        thigh_L: [-0.62, 0, 0.42],
        thigh_R: [-0.62, 0, -0.42],
        shin_L: [1.0, 0, 0],
        shin_R: [1.0, 0, 0],
        foot_L: [-0.53, 0, -0.42],
        foot_R: [-0.53, 0, 0.42],
        upper_arm_L: [-0.25, 0, 1.15 + 0.06 * s],
        forearm_L: [-0.4, 0, 0],
        upper_arm_R: [0.15, 0, -0.85 - 0.06 * s],
        forearm_R: [-0.55, 0, 0],
        hand_L: [0, 0, 0.1],
        hand_R: [0, 0, -0.1],
      };
    },
    true,
  ],
  // on a snowmobile: sat on the seat (the root is the vehicle's floor), feet on the boards, hands on the bars
  ['ride', 1.2, ridePose, true],
  // on a sled: sat low, legs out in front, hands gripping the sides
  ['sled', 1.2, sledPose, true],
  // stopped on a snowmobile: sat up, looking about, the right hand resting on the knee
  // hanging under a glider's wing (lane L4): hands on the control bar overhead, legs together, a gentle sway
  [
    'glide',
    2.8,
    (t) => {
      const p = t * TAU;
      return { ...stand(0), hipsPos: [0, HIPS_Y, 0], hips: [0.05 * S(p), 0, 0.04 * S(p + 1)], chest: [0.08, 0, 0], head: [-0.32, 0.14 * S(p), 0], ...sym({ upper_arm: [-2.85, 0, 0.32], forearm: [-0.2, 0, 0], thigh: [0.16 + 0.05 * S(p), 0, 0.03], shin: [0.22, 0, 0], foot: [0.4, 0, 0] }) };
    },
    true,
  ],
  // a spiral on skates (lane N5): gliding on the left leg, the right raised behind, arms out like wings
  [
    'spiral',
    3.0,
    (t) => {
      const s = S(t * TAU);
      return { ...stand(0), hipsPos: [0, HIPS_Y - 0.02, 0], hips: [0.28, 0, 0], chest: [0.42 + 0.03 * s, 0, 0], head: [-0.62, 0, 0], thigh_L: [0.04, 0, 0.03], shin_L: [0.08, 0, 0], foot_L: [-0.05, 0, 0], thigh_R: [1.2 + 0.05 * s, 0, -0.12], shin_R: [0.06, 0, 0], foot_R: [0.65, 0, 0], upper_arm_L: [-0.1, 0, 1.3 + 0.05 * s], upper_arm_R: [-0.1, 0, -1.3 - 0.05 * s], forearm_L: [-0.12, 0, 0], forearm_R: [-0.12, 0, 0] };
    },
    true,
  ],
  // skating (lane N3): crouched and leaning on, pushing off one leg then the other, arms swinging
  [
    'skate',
    1.0,
    (t) => {
      const p = t * TAU;
      const s = S(p);
      return {
        ...stand(0),
        hipsPos: [0, HIPS_Y - 0.07, 0],
        hips: [0.14, 0.08 * s, 0.06 * s],
        chest: [0.34, 0.14 * s, 0],
        head: [-0.34, -0.12 * s, 0],
        thigh_L: [-0.2 + 0.32 * s, 0, 0.14 + 0.12 * Math.max(0, s)],
        thigh_R: [-0.2 - 0.32 * s, 0, -0.14 - 0.12 * Math.max(0, -s)],
        shin_L: [0.38 + 0.18 * Math.max(0, -s), 0, 0],
        shin_R: [0.38 + 0.18 * Math.max(0, s), 0, 0],
        foot_L: [-0.12, 0, 0],
        foot_R: [-0.12, 0, 0],
        upper_arm_L: [0.55 * s, 0, 0.28],
        upper_arm_R: [-0.55 * s, 0, -0.28],
        forearm_L: [-0.45, 0, 0],
        forearm_R: [-0.45, 0, 0],
      };
    },
    true,
  ],
  [
    'rideidle',
    4.0,
    (t) => {
      const p = t * TAU;
      const P = ridePose(t);
      return { ...P, hipsPos: [0, 0.98 + 0.01 * S(2 * p), -0.3], chest: [0.12 + 0.02 * S(2 * p), 0.1 * S(p), 0], head: [-0.12, 0.55 * S(p), 0.05 * S(2 * p)], upper_arm_R: [-0.3, 0, -0.18], forearm_R: [-1.0, 0, 0], hand_R: [0.3, 0, 0] };
    },
    true,
  ],
  // stopped on a sled: looking about, breathing
  [
    'sledidle',
    4.0,
    (t) => {
      const p = t * TAU;
      const P = sledPose(t);
      return { ...P, chest: [0.2 + 0.02 * S(2 * p), 0.12 * S(p), 0], head: [-0.15, 0.5 * S(p), 0.04 * S(2 * p)] };
    },
    true,
  ],
  // getting on a snowmobile: a leg swung over the seat, hands to the bars; and back off again (to the left)
  ['mount', 0.7, keys([[0, {}], [0.45, MOUNT_LIFT], [1, ridePose(0)]]), false],
  ['dismount', 0.6, keys([[0, ridePose(0)], [0.5, { ...MOUNT_LIFT, ...sym({}), thigh_L: [-1.55, 0, 0.75], shin_L: [1.3, 0, 0], thigh_R: [0.1, 0, -0.05], shin_R: [0.2, 0, 0] }], [1, {}]]), false],
  // sitting down onto a sled, and getting up off it
  ['sitdown', 0.6, keys([[0, {}], [0.5, SQUAT], [1, sledPose(0)]]), false],
  // roasting a marshmallow: down on one knee by the fire, the stick held out in the right hand, turning it now and then
  [
    'roast',
    2.4,
    (t) => {
      const b = S(t * TAU);
      return {
        hipsPos: [0, 0.62, -0.05],
        hips: [0.1, 0, 0],
        chest: [0.3, 0.1, 0],
        head: [-0.32 + 0.03 * b, -0.06, 0],
        thigh_L: [-1.4, 0, 0.12],
        shin_L: [1.5, 0, 0],
        foot_L: [-0.1, 0, 0],
        thigh_R: [-0.3, 0, -0.1],
        shin_R: [1.9, 0, 0],
        foot_R: [0.6, 0, 0],
        upper_arm_R: [-1.25, 0, -0.15],
        forearm_R: [-0.25, 0, 0],
        hand_R: [0.2 * b, 0, 0],
        upper_arm_L: [-0.5, 0, 0.3],
        forearm_L: [-0.9, 0, 0],
      };
    },
    true,
  ],
  // bending down for something (a log off the woodpile, a loot bag) and straight back up
  ['pickup', 0.7, keys([[0, {}], [0.45, { ...SQUAT, ...sym({ upper_arm: [-0.9, 0, 0.2], forearm: [-0.4, 0, 0] }) }], [1, {}]]), false],
  // a shove: both hands thrust out in front, a step into it (the Wilds: Q)
  ['shove', 0.5, keys([[0, {}], [0.3, { chest: [0.35, 0, 0], head: [-0.2, 0, 0], hipsPos: [0, HIPS_Y - 0.06, 0.08], ...sym({ upper_arm: [-1.45, 0, 0.2], forearm: [-0.1, 0, 0], hand: [0.6, 0, 0], thigh: [-0.5, 0, 0.05], shin: [0.4, 0, 0] }) }], [1, {}]]), false],
  // scuffles (lane G): a belly bump (the third hit of Q's combo: lean back, then the belly out), a shovel swing (both
  // hands, over the shoulder and down), a dodge roll (tucked into a ball, once round), knocked flat on your back and
  // up again, and aiming (the throwing arm cocked, the other pointing the way)
  [
    'bellybump',
    0.65,
    keys([
      [0, {}],
      [0.3, { hipsPos: [0, HIPS_Y - 0.05, -0.08], hips: [0.25, 0, 0], chest: [0.35, 0, 0], head: [-0.3, 0, 0], ...sym({ upper_arm: [0.5, 0, 0.5], forearm: [-0.6, 0, 0], thigh: [-0.3, 0, 0.05], shin: [0.5, 0, 0] }) }],
      [0.5, { hipsPos: [0, HIPS_Y + 0.02, 0.24], hips: [-0.32, 0, 0], chest: [-0.4, 0, 0], head: [0.12, 0, 0], jaw: [0.2, 0, 0], ...sym({ upper_arm: [0.2, 0, 1.4], forearm: [-0.2, 0, 0], thigh: [-0.6, 0, 0.05], shin: [0.2, 0, 0] }) }],
      [1, {}],
    ]),
    false,
  ],
  [
    'swing',
    0.6,
    keys([
      [0, {}],
      [0.35, { hips: [0, -0.25, 0], chest: [-0.15, -0.5, 0], head: [-0.1, 0.4, 0], upper_arm_R: [-2.9, 0, -0.4], forearm_R: [-0.8, 0, 0], upper_arm_L: [-2.6, 0, 0.4], forearm_L: [-0.9, 0, 0], thigh_L: [-0.3, 0, 0.05], shin_L: [0.3, 0, 0] }],
      [0.55, { hips: [0.1, 0.25, 0], chest: [0.45, 0.4, 0], head: [-0.4, -0.3, 0], upper_arm_R: [-1.1, 0, 0.1], forearm_R: [-0.1, 0, 0], upper_arm_L: [-1.0, 0, -0.1], forearm_L: [-0.2, 0, 0], thigh_L: [-0.55, 0, 0.05], shin_L: [0.4, 0, 0], thigh_R: [0.25, 0, -0.04] }],
      [1, {}],
    ]),
    false,
  ],
  [
    'roll',
    0.42,
    (t) => {
      const tuck = S(Math.PI * Math.min(1, t * 1.1));
      const turn = TAU * smooth(0.08, 0.9, t);
      return {
        ...stand(0),
        hipsPos: [0, HIPS_Y - 0.42 * tuck, 0.05 * tuck],
        hips: [turn, 0, 0],
        chest: [0.9 * tuck, 0, 0],
        neck: [0.3 * tuck, 0, 0],
        head: [0.4 * tuck, 0, 0],
        ...sym({ upper_arm: [-0.7 * tuck, 0, 0.35], forearm: [-1.5 * tuck, 0, 0], thigh: [-1.7 * tuck, 0, 0.1], shin: [2.1 * tuck, 0, 0], foot: [-0.3 * tuck, 0, 0] }),
      };
    },
    false,
  ],
  [
    'knockdown',
    0.6,
    keys([
      [0, {}],
      [0.3, { hipsPos: [0, HIPS_Y - 0.12, -0.18], hips: [-0.55, 0, 0], chest: [-0.3, 0, 0], head: [0.25, 0, 0], jaw: [0.3, 0, 0], ...sym({ upper_arm: [0.4, 0, 1.4], forearm: [-0.3, 0, 0], thigh: [-0.7, 0, 0.1], shin: [0.5, 0, 0] }) }],
      [0.75, { hipsPos: [0, 0.27, -0.45], hips: [-1.5, 0, 0], chest: [0, 0, 0], neck: [0.1, 0, 0], head: [0.15, 0, 0], ...sym({ upper_arm: [0.1, 0, 1.55], forearm: [-0.15, 0, 0], thigh: [-0.3, 0, 0.12], shin: [0.2, 0, 0], foot: [0.25, 0, 0] }) }],
      [1, { hipsPos: [0, 0.27, -0.45], hips: [-1.5, 0, 0], chest: [0, 0, 0], neck: [0.1, 0, 0], head: [0.15, 0, 0], ...sym({ upper_arm: [0.1, 0, 1.55], forearm: [-0.15, 0, 0], thigh: [-0.3, 0, 0.12], shin: [0.2, 0, 0], foot: [0.25, 0, 0] }) }],
    ]),
    false,
  ],
  [
    'getup',
    0.55,
    keys([
      [0, { hipsPos: [0, 0.27, -0.45], hips: [-1.5, 0, 0], chest: [0, 0, 0], neck: [0.1, 0, 0], head: [0.15, 0, 0], ...sym({ upper_arm: [0.1, 0, 1.55], forearm: [-0.15, 0, 0], thigh: [-0.3, 0, 0.12], shin: [0.2, 0, 0], foot: [0.25, 0, 0] }) }],
      [0.45, { ...SQUAT, hips: [0.25, 0, 0], ...sym({ thigh: [-1.3, 0, 0.12], shin: [1.7, 0, 0], foot: [-0.4, 0, 0], upper_arm: [-0.4, 0, 0.5], forearm: [-0.3, 0, 0] }) }],
      [1, {}],
    ]),
    false,
  ],
  [
    'aim',
    1.4,
    (t) => {
      const b = S(t * TAU);
      return { ...stand(b), chest: [0.08, -0.28, 0], head: [-0.1, 0.28, 0], upper_arm_R: [-2.6, 0, -0.5], forearm_R: [-1.5, 0, 0], hand_R: [-0.2, 0, 0], upper_arm_L: [-1.45, 0, 0.25], forearm_L: [-0.12, 0, 0] };
    },
    true,
  ],
  // Avalanche Dash: tobogganing on your belly, head first (the game lays the body down), arms out in front, legs
  // together behind, chin up to see where you're going; and running while looking back over your shoulder
  [
    'bellyslide',
    0.7,
    (t) => {
      const s = S(t * TAU);
      return {
        hipsPos: [0, HIPS_Y, 0],
        hips: [0, 0, 0.04 * s],
        chest: [-0.12, 0, -0.04 * s],
        neck: [-0.35, 0, 0],
        head: [-0.55, 0.08 * s, 0],
        jaw: [0.12, 0, 0],
        ...sym({ upper_arm: [-2.75, 0, 0.18], forearm: [-0.15, 0, 0], hand: [-0.2, 0, 0], thigh: [0.08, 0, 0.04], shin: [0.12, 0, 0], foot: [0.9, 0, 0] }),
      };
    },
    true,
  ],
  [
    'lookback',
    0.64,
    (t) => {
      const P = run(t);
      return { ...P, chest: [(P.chest?.[0] ?? 0.2) * 0.6, 0.75, 0], neck: [0, 0.35, 0], head: [-0.15, 0.6, 0] };
    },
    true,
  ],
  // a chair: sitting down onto it, sat (looping), and getting up
  ['chairsit', 0.55, keys([[0, {}], [0.5, { ...SQUAT, hipsPos: [0, 0.68, -0.05] }], [1, chairPose(0)]]), false],
  ['chair', 6.0, chairPose, true],
  ['chairup', 0.5, keys([[0, chairPose(0)], [0.45, { ...SQUAT, hipsPos: [0, 0.7, -0.05] }], [1, {}]]), false],
  // asleep on your back (the whole body is laid down by the code that puts you in bed): slow breaths, head to one side
  [
    'sleep',
    4.5,
    (t) => {
      const b = S(t * TAU);
      return {
        hipsPos: [0, HIPS_Y, 0],
        hips: [0, 0, 0],
        chest: [-0.04 + 0.035 * b, 0, 0],
        neck: [0, 0, 0],
        head: [0.08, 0.38, 0.08],
        jaw: [0.05 + 0.02 * b, 0, 0],
        ...sym({ upper_arm: [0.05, 0, 0.3], forearm: [-0.3, 0, 0], hand: [0, 0, 0], thigh: [0, 0, 0.06], shin: [0.1, 0, 0], foot: [0.35, 0, 0] }),
      };
    },
    true,
  ],
  // warming your hands at a stove: palms out to the heat, rubbing them
  [
    'warm',
    1.6,
    (t) => {
      const p = t * TAU;
      return {
        ...stand(S(p)),
        chest: [0.14, 0, 0],
        head: [-0.05, 0.05 * S(p), 0],
        upper_arm_L: [-1.1 + 0.07 * S(2 * p), 0, 0.3],
        upper_arm_R: [-1.1 - 0.07 * S(2 * p), 0, -0.3],
        ...sym({ forearm: [-0.4, 0, 0], hand: [0.5, 0, 0] }),
      };
    },
    true,
  ],
  ['standup', 0.55, keys([[0, sledPose(0)], [0.45, SQUAT], [1, {}]]), false],
  [
    // a grab in the air: knees tucked, the front hand reaching for the board's edge
    'grab',
    0.83,
    (t) => {
      const s = S(t * TAU);
      return {
        hipsPos: [0, HIPS_Y - 0.1, 0],
        hips: [0.3, 0, 0],
        chest: [0.55, 0.35, 0],
        neck: [0, 0.15, 0],
        head: [-0.6, 0.45, 0.1],
        jaw: [0.18, 0, 0],
        thigh_L: [-1.15, 0, 0.35],
        thigh_R: [-1.15, 0, -0.35],
        shin_L: [1.6, 0, 0],
        shin_R: [1.6, 0, 0],
        foot_L: [-0.45, 0, -0.35],
        foot_R: [-0.45, 0, 0.35],
        upper_arm_L: [-0.8, 0, 0.35],
        forearm_L: [-0.3, 0, 0],
        upper_arm_R: [0.2, 0, -1.4 - 0.08 * s],
        forearm_R: [-0.4, 0, 0],
        hand_L: [0, 0, 0],
        hand_R: [0, 0, 0],
      };
    },
    true,
  ],
];

function makeClip(name, dur, pose, loop) {
  const frames = Math.max(2, Math.round(dur * 30));
  const times = new Float32Array(frames + 1);
  const rot = Object.fromEntries(BODY.map((b) => [b, new Float32Array((frames + 1) * 4)]));
  const hp = new Float32Array((frames + 1) * 3);
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  for (let f = 0; f <= frames; f++) {
    const t = f / frames;
    times[f] = t * dur;
    const P = pose(loop && f === frames ? 0 : t);
    for (const b of BODY) {
      const r = P[b] ?? [0, 0, 0];
      q.setFromEuler(e.set(r[0], r[1], r[2])).toArray(rot[b], f * 4);
    }
    hp.set(P.hipsPos ?? [0, HIPS_Y, 0], f * 3);
  }
  const tracks = BODY.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, rot[b]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, hp));
  return new THREE.AnimationClip(name, dur, tracks);
}

// ---------------------------------------------------------------- the asset
const cache = new Map();

export function buildYeti({ lod = 0 } = {}) {
  if (cache.has(lod)) return cache.get(lod);
  const small = { ws: 8, hs: 6 };
  const q = lod ? { ws: 10, hs: 7, radial: 7, cap: 3, spikeSeg: 4, fur: 0.55, small } : { ws: 14, hs: 10, radial: 10, cap: 4, spikeSeg: 4, fur: 1, small };
  const rand = rng(11);
  const { list, top, index } = makeBones(JOINTS);
  const P = new Parts(index, { head: true });
  const Tf = new Parts(index, { head: true });
  const Crest = new Parts(index, { head: true });
  body(q, P, Tf, Crest, rand);

  const scene = new THREE.Group();
  scene.name = 'YetiRig';
  scene.userData.codeYeti = true;
  scene.add(top);
  const torsoFur = new THREE.Group();
  torsoFur.name = 'Yeti_FurTorso'; // dress() hides it under the jersey
  const crest = new THREE.Group();
  crest.name = 'Yeti_Crest'; // ...and the crest under a beanie
  const meshes = [...P.meshes('Yeti', OUTLINE)];
  const torsoMeshes = Tf.meshes('Yeti_Torso', OUTLINE);
  const crestMeshes = Crest.meshes('Yeti_Crest', OUTLINE);
  const accs = accessories(q, index);
  scene.add(...meshes, torsoFur, crest, ...accs);
  torsoFur.add(...torsoMeshes);
  crest.add(...crestMeshes);
  scene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  for (const m of [...meshes, ...torsoMeshes, ...crestMeshes, ...accs]) m.bind(skeleton);

  const asset = { scene, animations: CLIPS.map(([name, dur, pose, loop]) => makeClip(name, dur, pose, loop)) };
  cache.set(lod, asset);
  return asset;
}

// ---------------------------------------------------------------- the live face
// brow: lift (m), tilt: inner ends up (+) or down (-), lid: 0 open .. 2.57 shut, jaw: open (rad)
const MOODS = {
  neutral: { brow: 0, tilt: 0, lid: 0.12, jaw: 0 },
  happy: { brow: 0.012, tilt: 0.14, lid: 0.55, jaw: 0.08 },
  joy: { brow: 0.022, tilt: 0.16, lid: 0.4, jaw: 0.22 },
  surprised: { brow: 0.03, tilt: 0.05, lid: -0.3, jaw: 0.3 },
  hurt: { brow: -0.008, tilt: 0.3, lid: 2.0, jaw: 0.25 },
  grumpy: { brow: -0.014, tilt: -0.38, lid: 0.75, jaw: 0 },
  asleep: { brow: -0.002, tilt: 0.05, lid: 2.0, jaw: 0.03 },
  sleepy: { brow: -0.004, tilt: 0.1, lid: 1.35, jaw: 0 },
  focus: { brow: -0.008, tilt: -0.22, lid: 0.5, jaw: 0 },
};
const CLIP_MOOD = { bellyslide: 'joy', lookback: 'surprised', sleep: 'asleep', warm: 'happy', chair: 'happy', wave: 'happy', cheer: 'joy', dance: 'happy', hit: 'hurt', sit: 'sleepy', jump: 'surprised', throw: 'focus', board: 'focus', slide: 'joy', grab: 'joy', run: 'focus', talk: 'happy' };
const X_AXIS = V(1, 0, 0);
const Z_AXIS = V(0, 0, 1);
const _fq = new THREE.Quaternion();

export function attachFace(root, mixer) {
  const get = (n) => root.getObjectByName(n);
  const B = { lidL: get('lid_L'), lidR: get('lid_R'), browL: get('brow_L'), browR: get('brow_R'), eyeL: get('eye_L'), eyeR: get('eye_R'), chin: get('chin') };
  if (!B.lidL || !B.chin) return null;
  const base = { browL: B.browL.position.clone(), browR: B.browR.position.clone(), eyeL: B.eyeL.position.clone(), eyeR: B.eyeR.position.clone() };
  const cur = { ...MOODS.neutral, lx: 0, ly: 0 };
  let mood = MOODS.neutral;
  let blink = 0; // 0..1 of a blink in progress
  let nextBlink = 1 + Math.random() * 3;
  let nextLook = 0.5 + Math.random() * 2;
  let look = [0, 0];
  const face = {
    set(name) {
      mood = MOODS[name] ?? MOODS.neutral;
    },
    clip(name) {
      this.set(CLIP_MOOD[name] ?? 'neutral');
    },
    // pupils: x -1..1 (to the yeti's left), y -1..1 (up); null goes back to glancing around
    lookAt(x, y) {
      this.held = x === null ? null : [x, y];
    },
    update(dt) {
      if (!(dt > 0)) return;
      const k = 1 - Math.exp(-dt * 12);
      for (const key of ['brow', 'tilt', 'lid', 'jaw']) cur[key] += (mood[key] - cur[key]) * k;
      if (!this.still) nextBlink -= dt;
      if (nextBlink <= 0) {
        blink += dt / 0.16;
        if (blink >= 1) {
          blink = 0;
          nextBlink = 2 + Math.random() * 3.5;
        }
      }
      if (!this.still) nextLook -= dt;
      if (nextLook <= 0) {
        nextLook = 1 + Math.random() * 2.8;
        look = Math.random() < 0.45 ? [0, 0] : [Math.random() * 2 - 1, Math.random() * 1.4 - 0.7];
      }
      const want = this.held ?? look;
      cur.lx += (want[0] - cur.lx) * Math.min(1, dt * 18);
      cur.ly += (want[1] - cur.ly) * Math.min(1, dt * 18);
      const shut = blink > 0 ? Math.sin(blink * Math.PI) * 2.57 : 0;
      const lid = Math.max(cur.lid, shut);
      B.lidL.rotation.set(lid, 0, 0);
      B.lidR.rotation.set(lid, 0, 0);
      B.browL.position.set(base.browL.x, base.browL.y + cur.brow, base.browL.z);
      B.browR.position.set(base.browR.x, base.browR.y + cur.brow, base.browR.z);
      B.browL.quaternion.setFromAxisAngle(Z_AXIS, -cur.tilt);
      B.browR.quaternion.setFromAxisAngle(Z_AXIS, cur.tilt);
      const ex = cur.lx * 0.02;
      const ey = cur.ly * 0.016 - Math.max(0, lid - 0.6) * 0.006;
      B.eyeL.position.set(base.eyeL.x + ex, base.eyeL.y + ey, base.eyeL.z);
      B.eyeR.position.set(base.eyeR.x + ex, base.eyeR.y + ey, base.eyeR.z);
      B.chin.quaternion.copy(_fq.setFromAxisAngle(X_AXIS, cur.jaw));
    },
  };
  const step = mixer.update.bind(mixer);
  mixer.update = (dt) => {
    step(dt);
    face.update(dt);
    return mixer;
  };
  return face;
}

// The Flurry Town snowman, built entirely in code: three stacked snowballs, coal eyes with a shine, a carrot nose,
// a coal-pebble mouth that smiles or frowns, twig brows and twig arms with little fingers, a scarf (tinted per
// townsfolk) and one hat each. buildSnowman() returns a glTF-shaped asset ({ scene, animations }) with the clips
// the server cues (idle talk wave happy sad grumpy hop knocked down rebuild), plus slide for when it moves.
import * as THREE from 'three';
import { Parts, ball, limb, xf, spike } from '../game/yeti-model.js';

const TAU = Math.PI * 2;
const S = Math.sin;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// [parent, x, y, z] in model space; rest rotations are identity
const JOINTS = {
  root: [null, 0, 0, 0],
  body: ['root', 0, 0.42, 0],
  mid: ['body', 0, 0.84, 0],
  scarf: ['mid', 0, 1.24, 0],
  arm_L: ['mid', 0.29, 1.04, 0],
  arm_R: ['mid', -0.29, 1.04, 0],
  head: ['mid', 0, 1.26, 0],
  hat: ['head', 0, 1.68, 0],
  mouth: ['head', 0, 1.375, 0.215],
  brow_L: ['head', 0.085, 1.595, 0.21],
  brow_R: ['head', -0.085, 1.595, 0.21],
};

function makeBones() {
  const bones = {};
  for (const [name, [, x, y, z]] of Object.entries(JOINTS)) {
    const b = new THREE.Bone();
    b.name = name;
    b.userData.at = [x, y, z];
    bones[name] = b;
  }
  for (const [name, [parent]] of Object.entries(JOINTS)) {
    const b = bones[name];
    const [x, y, z] = b.userData.at;
    if (!parent) {
      b.position.set(x, y, z);
      continue;
    }
    const [px, py, pz] = bones[parent].userData.at;
    b.position.set(x - px, y - py, z - pz);
    bones[parent].add(b);
  }
  const list = Object.values(bones);
  return { bones, list, top: bones.root, index: Object.fromEntries(list.map((b, i) => [b.name, i])) };
}

// a straight twig from a along direction d
function twig(q, a, d, len, r1, r2) {
  const g = limb(q, r1, r2, len); // hangs along -y
  const dir = d.clone().normalize();
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dir));
  return g.applyMatrix4(m).translate(a.x, a.y, a.z);
}

function build(q, index) {
  const P = new Parts(index);
  // the snowballs, and a soft skirt of snow round the bottom (it slides about on it)
  P.add('Snow', xf(ball(q, 0.5, 0.07, 0.5), [0, 0.05, 0]), 'root');
  P.add('Snowball', xf(ball(q, 0.44, 0.4, 0.44), [0, 0.42, 0]), 'body');
  P.add('Snowball', xf(ball(q, 0.32, 0.3, 0.32), [0, 0.98, 0]), 'mid');
  P.add('Snowball', xf(ball(q, 0.25, 0.24, 0.25), [0, 1.46, 0]), 'head');
  for (const y of [1.1, 0.98, 0.86]) P.add('RockDark', xf(ball(q.small, 0.034, 0.034, 0.02), [0, y, 0.305 + (y === 0.98 ? 0.015 : 0)]), 'mid');
  // face: coal eyes with a shine, a carrot nose, a pebble smile, twig brows
  for (const k of [1, -1]) {
    P.add('RockDark', xf(ball(q.small, 0.04, 0.046, 0.028), [0.085 * k, 1.52, 0.226]), 'head');
    P.add('EmitWhite', xf(ball(q.small, 0.012), [0.085 * k + 0.013, 1.536, 0.251]), 'head');
    const brow = limb(q, 0.013, 0.011, 0.095).translate(0, 0.0475, 0).rotateZ(Math.PI / 2 + 0.12 * k);
    P.add('WoodDark', xf(brow, [0.085 * k, 1.595, 0.21]), k > 0 ? 'brow_L' : 'brow_R');
  }
  const nose = new THREE.ConeGeometry(0.045, 0.22, 7, 2).translate(0, 0.11, 0);
  nose.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0, -0.15, 1).normalize())));
  P.add('Orange', nose.translate(0, 1.46, 0.215), 'head');
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.045;
    const y = 1.375 + 0.02 * (x / 0.09) ** 2 - 0.006;
    const z = 0.25 * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2 - ((y - 1.46) / 0.24) ** 2));
    P.add('RockDark', xf(ball(q.small, 0.02), [x, y, z]), 'mouth');
  }
  // twig arms, angled up and out, with three little fingers and a side twig
  for (const [s, k] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const a = V(0.27 * k, 1.03, 0);
    const d = V(0.909 * k, 0.416, 0);
    P.add('Wood', twig(q, a, d, 0.5, 0.028, 0.02), `arm_${s}`);
    const tip = a.clone().addScaledVector(d, 0.5);
    for (const t of [-0.5, 0, 0.5]) P.add('Wood', twig(q, tip, V(0.9 * k, 0.42 + t, t * 0.6), 0.1, 0.014, 0.01), `arm_${s}`);
    const mid = a.clone().addScaledVector(d, 0.28);
    P.add('Wood', twig(q, mid, V(0.5 * k, 1, -0.2), 0.12, 0.014, 0.01), `arm_${s}`);
  }
  // the scarf: a wrap round the neck and a tail over the chest (material "Scarf" is tinted per townsfolk)
  P.add('Scarf', xf(new THREE.TorusGeometry(0.245, 0.065, 7, 26).scale(1, 0.96, 1), [0, 1.245, 0.0], [Math.PI / 2 + 0.06, 0, 0]), 'scarf');
  P.add('Scarf', xf(limb(q, 0.065, 0.06, 0.3).scale(1, 1, 0.4), [0.12, 1.23, 0.24], [-0.4, 0, 0.12]), 'scarf');
  for (let i = -1; i <= 1; i++) P.add('Scarf', spike(q, V(0.15 + i * 0.035, 0.96, 0.355), V(i * 0.2, -1, 0.3), V(0, 0, 1), 0.06, 0.022, 0.5), 'scarf');
  return P;
}

// one hat per townsfolk; snowmen.js shows the one in its record
function hats(q, index) {
  const out = [];
  const make = (tag, fn) => {
    const P = new Parts(index);
    fn(P);
    for (const m of P.meshes(`Acc_${tag}`)) {
      m.userData.accessory = tag;
      out.push(m);
    }
  };
  make('tophat', (P) => {
    P.add('Ink', xf(new THREE.CylinderGeometry(0.15, 0.16, 0.27, q.radial + 6), [0.02, 1.83, -0.01], [0, 0, -0.12]), 'hat');
    P.add('Ink', xf(new THREE.CylinderGeometry(0.25, 0.25, 0.025, q.radial + 8), [0.0, 1.69, 0.0], [0, 0, -0.12]), 'hat');
    P.add('Red', xf(new THREE.CylinderGeometry(0.163, 0.165, 0.05, q.radial + 6), [0.008, 1.735, -0.003], [0, 0, -0.12]), 'hat');
  });
  make('beanie', (P) => {
    P.add('Purple', xf(new THREE.SphereGeometry(1, q.ws, q.hs, 0, TAU, 0, Math.PI * 0.55).scale(0.265, 0.24, 0.265), [0, 1.5, 0]), 'hat');
    P.add('Pink', xf(new THREE.TorusGeometry(0.245, 0.045, 6, 26), [0, 1.565, 0], [Math.PI / 2 - 0.05, 0, 0]), 'hat');
    P.add('Pink', xf(ball(q, 0.075), [0, 1.77, -0.01]), 'hat');
  });
  make('bucket', (P) => {
    P.add('Rock', xf(new THREE.CylinderGeometry(0.16, 0.22, 0.25, q.radial + 6, 1, true), [0, 1.77, 0], [0.1, 0, 0.06]), 'hat');
    P.add('Rock', xf(new THREE.CylinderGeometry(0.16, 0.16, 0.02, q.radial + 6), [0.008, 1.895, -0.012], [0.1, 0, 0.06]), 'hat');
    P.add('RockDark', xf(new THREE.TorusGeometry(0.22, 0.02, 5, 26), [-0.008, 1.646, 0.013], [Math.PI / 2 + 0.1, 0, 0.06]), 'hat');
    P.add('RockDark', xf(new THREE.TorusGeometry(0.2, 0.01, 4, 16, Math.PI), [0, 1.72, 0.0], [0.1, 0, 0.06]), 'hat');
  });
  make('earmuffs', (P) => {
    P.add('Gold', xf(new THREE.TorusGeometry(0.255, 0.015, 5, 20, Math.PI), [0, 1.47, 0]), 'hat');
    for (const k of [1, -1]) P.add('Pink', xf(ball(q, 0.065, 0.085, 0.08), [0.25 * k, 1.47, 0]), 'hat');
  });
  return out;
}

// ---------------------------------------------------------------- clips
const ROT = ['body', 'mid', 'head', 'hat', 'mouth', 'brow_L', 'brow_R', 'arm_L', 'arm_R', 'scarf'];
const MOVE = ['body', 'mid', 'head', 'mouth', 'brow_L', 'brow_R'];
const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

// pose: { bone: [rx, ry, rz], off: { bone: [dx, dy, dz] }, mouthY: scale }
function lerpPose(a, b, w) {
  const out = { off: {} };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'off' || k === 'mouthY') continue;
    const x = a[k] ?? [0, 0, 0];
    const y = b[k] ?? [0, 0, 0];
    out[k] = x.map((v, i) => v + (y[i] - v) * w);
  }
  for (const k of new Set([...Object.keys(a.off ?? {}), ...Object.keys(b.off ?? {})])) {
    const x = a.off?.[k] ?? [0, 0, 0];
    const y = b.off?.[k] ?? [0, 0, 0];
    out.off[k] = x.map((v, i) => v + (y[i] - v) * w);
  }
  out.mouthY = (a.mouthY ?? 1) + ((b.mouthY ?? 1) - (a.mouthY ?? 1)) * w;
  return out;
}
const keys = (list) => (t) => {
  let i = 0;
  while (i < list.length - 2 && t > list[i + 1][0]) i++;
  const [t0, a] = list[i];
  const [t1, b] = list[i + 1];
  return lerpPose(a, b, smooth((t - t0) / Math.max(1e-6, t1 - t0)));
};

const SMILE = [0, 0, 0];
const FROWN = [0, 0, Math.PI];
const FALLEN = { body: [-1.45, 0, 0.1], mid: [-0.15, 0, 0.1], head: [-0.6, 0.3, 0.5], arm_L: [0, 0, 0.8], arm_R: [0, 0, -0.3], mouth: SMILE, brow_L: [0, 0, -0.25], brow_R: [0, 0, 0.25], off: { body: [0, -0.02, 0], mid: [0.02, -0.03, -0.12], head: [0.22, -0.1, -0.22] }, mouthY: 1.6 };

const CLIPS = [
  ['idle', 3.0, (t) => {
    const p = t * TAU;
    return { body: [0, 0, 0.025 * S(p)], mid: [0, 0, -0.02 * S(p)], head: [0.03 * S(2 * p), 0.15 * S(p), 0.04 * S(p + 1)], arm_L: [0, 0, 0.1 * S(p)], arm_R: [0, 0, -0.1 * S(p + 1)], mouth: SMILE };
  }, true],
  ['slide', 1.0, (t) => {
    const p = t * TAU;
    return { body: [0.12, 0, 0.05 * S(2 * p)], mid: [0.05, 0, -0.03 * S(2 * p)], head: [-0.1, 0, -0.05 * S(2 * p)], arm_L: [0, 0.5, -0.2 + 0.1 * S(2 * p)], arm_R: [0, -0.5, 0.2 - 0.1 * S(2 * p)], scarf: [0, 0.1 * S(2 * p), 0], mouth: SMILE, off: { body: [0, 0.02 * Math.abs(S(2 * p)), 0] } };
  }, true],
  ['talk', 2.0, (t) => {
    const p = t * TAU;
    return { body: [0, 0, 0.02 * S(p)], head: [0.06 * S(4 * p), 0.1 * S(p), 0.05 * S(2 * p)], arm_L: [0, -0.3, 0.3 + 0.25 * S(2 * p)], arm_R: [0, 0, -0.1], mouth: SMILE, mouthY: 1 + 1.4 * Math.abs(S(8 * p)), off: { brow_L: [0, 0.01 * S(2 * p), 0], brow_R: [0, 0.01 * S(2 * p), 0] } };
  }, true],
  ['wave', 1.2, (t) => {
    const p = t * TAU;
    return { head: [0, 0.12, 0.1], arm_L: [0, -0.2, 0.9 + 0.35 * S(2 * p)], arm_R: [0, 0, -0.1], mouth: SMILE, off: { brow_L: [0, 0.012, 0], brow_R: [0, 0.012, 0] } };
  }, true],
  ['happy', 1.0, (t) => {
    const p = t * TAU;
    const h = Math.abs(S(p));
    return { body: [0, 0, 0.04 * S(p)], head: [-0.1, 0, 0.1 * S(p)], arm_L: [0, 0, 0.7 + 0.2 * S(2 * p)], arm_R: [0, 0, -0.7 - 0.2 * S(2 * p)], mouth: SMILE, mouthY: 1.5, brow_L: [0, 0, -0.15], brow_R: [0, 0, 0.15], off: { body: [0, 0.07 * h, 0], brow_L: [0, 0.015, 0], brow_R: [0, 0.015, 0] } };
  }, true],
  ['sad', 3.0, (t) => {
    const p = t * TAU;
    return { body: [0, 0, 0.015 * S(p)], mid: [0.08, 0, 0], head: [0.35, 0, 0.1], arm_L: [0, 0, -0.9], arm_R: [0, 0, 0.9], mouth: FROWN, brow_L: [0, 0, -0.32], brow_R: [0, 0, 0.32] };
  }, true],
  ['grumpy', 2.0, (t) => {
    const p = t * TAU;
    return { body: [0, 0, 0.02 * S(4 * p)], head: [0.05, 0.4, 0], arm_L: [0, 0.6, -1.1], arm_R: [0, -0.6, 1.1], mouth: FROWN, mouthY: 0.6, brow_L: [0, 0, 0.38], brow_R: [0, 0, -0.38], off: { brow_L: [0, -0.01, 0], brow_R: [0, -0.01, 0] } };
  }, true],
  ['hop', 0.7, (t) => {
    const p = t * TAU;
    const h = Math.abs(S(p / 2));
    return { arm_L: [0, 0, 0.5 * h], arm_R: [0, 0, -0.5 * h], mouth: SMILE, mouthY: 1.4, off: { body: [0, 0.16 * h, 0] } };
  }, true],
  ['knocked', 1.3, keys([
    [0, { mouth: SMILE }],
    [0.25, { body: [-0.4, 0, 0.05], arm_L: [0, 0, 1.0], arm_R: [0, 0, -1.0], mouth: SMILE, mouthY: 2.2, off: { brow_L: [0, 0.02, 0], brow_R: [0, 0.02, 0] } }],
    [0.6, FALLEN],
    [1, FALLEN],
  ]), false],
  ['down', 2.0, (t) => {
    const p = t * TAU;
    return { ...FALLEN, body: [-1.45, 0, 0.1 + 0.03 * S(p)], head: [-0.6, 0.3 + 0.08 * S(p), 0.5] };
  }, true],
  ['rebuild', 1.1, keys([
    [0, FALLEN],
    [0.6, { body: [0.1, 0, 0], head: [-0.1, 0, 0], arm_L: [0, 0, 0.6], arm_R: [0, 0, -0.6], mouth: SMILE, mouthY: 1.5, off: { body: [0, 0.08, 0] } }],
    [1, { mouth: SMILE }],
  ]), false],
];

function makeClip(name, dur, pose, loop, rest) {
  const frames = Math.max(2, Math.round(dur * 30));
  const times = new Float32Array(frames + 1);
  const rot = Object.fromEntries(ROT.map((b) => [b, new Float32Array((frames + 1) * 4)]));
  const pos = Object.fromEntries(MOVE.map((b) => [b, new Float32Array((frames + 1) * 3)]));
  const mouthS = new Float32Array((frames + 1) * 3);
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  for (let f = 0; f <= frames; f++) {
    const t = f / frames;
    times[f] = t * dur;
    const P = pose(loop && f === frames ? 0 : t);
    for (const b of ROT) {
      const r = P[b] ?? [0, 0, 0];
      q.setFromEuler(e.set(r[0], r[1], r[2])).toArray(rot[b], f * 4);
    }
    for (const b of MOVE) {
      const o = P.off?.[b] ?? [0, 0, 0];
      pos[b].set([rest[b].x + o[0], rest[b].y + o[1], rest[b].z + o[2]], f * 3);
    }
    mouthS.set([1, P.mouthY ?? 1, 1], f * 3);
  }
  const tracks = ROT.map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, rot[b]));
  for (const b of MOVE) tracks.push(new THREE.VectorKeyframeTrack(`${b}.position`, times, pos[b]));
  tracks.push(new THREE.VectorKeyframeTrack('mouth.scale', times, mouthS));
  return new THREE.AnimationClip(name, dur, tracks);
}

let cached = null;
export function buildSnowman() {
  if (cached) return cached;
  const q = { ws: 18, hs: 13, radial: 8, cap: 3, spikeSeg: 5, fur: 1, small: { ws: 8, hs: 6 } };
  const { list, top, index, bones } = makeBones();
  const P = build(q, index);
  const scene = new THREE.Group();
  scene.name = 'SnowmanRig';
  scene.add(top);
  const meshes = P.meshes('Snowman', { Snowball: 0.013, Snow: 0.008, RockDark: 0.006, Wood: 0.007, WoodDark: 0.006, Orange: 0.008 });
  const acc = hats(q, index);
  scene.add(...meshes, ...acc);
  scene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  for (const m of [...meshes, ...acc]) m.bind(skeleton);
  const rest = Object.fromEntries(MOVE.map((b) => [b, bones[b].position.clone()]));
  cached = { scene, animations: CLIPS.map(([name, dur, pose, loop]) => makeClip(name, dur, pose, loop, rest)) };
  return cached;
}

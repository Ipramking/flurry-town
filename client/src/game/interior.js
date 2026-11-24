// Inside an igloo (Phase 2, refined in R2): press E at a door and your yeti walks in, through the doorway and on into
// the middle of a warm round room: ice-block walls, a rug, a stove with a fire, a lantern, a window, and furniture to
// suit whose igloo it is (the townsfolk's homes, Mochi's bakery, the Coding HQ's desks and screens, the Snowdrift Inn's
// room for visitors, a bare plot with a for-sale board, a shop with a counter).
// The furniture is for using: walk up and press E to sit on a chair, warm your hands at the stove, open the wardrobe
// (the inn and your own home), or sleep in the bed (only yours: wake up rested, and you start there next time).
// A room camera frames you; E at the doorway walks you back out. Works like the mini-games: its own scene, drawn
// instead of the town while you're in.
import * as THREE from 'three';
import { applyToon, tintFur } from '../toon.js';
import { makeYeti, dress } from './yeti.js';
import { Player } from './player.js';
import { M, textTexture } from './world.js';
import { mat } from './palette.js';
import { COURSES, LIFT, LODGE, SUMMIT_HUT, LAUNCH } from '../../../shared/mountain.js';

const R = 4.3; // the room's radius (in its own units: the whole room is then scaled up by S)
const H = 3.95; // its height
const DOOR_Z = R - 0.25; // the doorway, on the +z wall
// yeti-sized: the room is built at a human scale and scaled up, so a 2.3 m yeti and its furniture fit (bigger
// inside than out, as igloos in games are)
const S = 1.5;
const ROAM = (R - 0.75) * S; // how far from the middle you can walk (m)
const DOOR = DOOR_Z * S; // the doorway (m)
const TAU = Math.PI * 2;

function flipped(g) {
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

const add = (group, geo, name, matrix, outline = 0.012) => {
  const m = new THREE.Mesh(geo, mat(name));
  if (matrix) m.applyMatrix4(matrix);
  m.userData.outline = outline;
  m.castShadow = false;
  m.receiveShadow = true;
  group.add(m);
  return m;
};

function sign(group, text, matrix, w = 2.2, h = 0.55, opts = {}) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(text, { size: 100, ...opts }) }));
  s.applyMatrix4(matrix);
  s.userData.outline = 0;
  group.add(s);
}

// the shell every igloo shares: walls, floor, joints, doorway, window, lantern
function shell(g, colliders) {
  add(g, flipped(new THREE.SphereGeometry(R, 32, 12, 0, TAU, 0, Math.PI / 2)).scale(1, H / R, 1), 'Snow', null, 0);
  add(g, new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), 'SnowShade', M(0, 0.01, 0), 0);
  for (const f of [0.25, 0.5, 0.72, 0.88]) {
    const h = f * H;
    const r = R * Math.sqrt(1 - f * f) - 0.02;
    add(g, new THREE.TorusGeometry(r, 0.035, 3, 48), 'Frost', M(0, h, 0, 0, 1, 1, 1, Math.PI / 2), 0);
  }
  // the doorway out: a dark arch with a rim
  add(g, new THREE.CircleGeometry(0.95, 20, 0, Math.PI).scale(1, 2.3, 1), 'Ink', M(0, 0, DOOR_Z - 0.05, Math.PI), 0);
  add(g, new THREE.TorusGeometry(0.98, 0.08, 6, 20, Math.PI).scale(1, 2.3, 1), 'SnowShade', M(0, 0, DOOR_Z - 0.08, Math.PI));
  // a round window glowing with the light outside
  const wa = -1.1;
  const wx = Math.sin(wa) * (R - 0.35);
  const wz = Math.cos(wa) * (R - 0.35);
  add(g, new THREE.CircleGeometry(0.5, 20), 'EmitWindow', M(wx, 1.8, wz, wa + Math.PI), 0);
  add(g, new THREE.TorusGeometry(0.52, 0.07, 5, 20), 'WoodDark', M(wx, 1.8, wz - 0.01, wa + Math.PI));
  // a lantern hanging from the top
  add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), 'Ink', M(0, H - 0.45, 0), 0);
  add(g, new THREE.SphereGeometry(0.2, 12, 8), 'EmitWarm', M(0, H - 1.0, 0), 0);
  add(g, new THREE.ConeGeometry(0.25, 0.18, 8), 'RockDark', M(0, H - 0.84, 0));
  colliders.length = 0;
}

// a timber room (the Ski Lodge, the Summit Hut: lane L2): log walls under a low beamed roof and a plank floor, on the
// same round footprint as an igloo (so walking about, the camera and the doorway all work the same)
const CABIN_N = 14;
const WALL = R * Math.cos(Math.PI / CABIN_N) - 0.06; // where things hang on the walls (inside the flat faces)
function rod(g, a, b, r, name) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  add(g, new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), name, new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}
function cabinShell(g, colliders) {
  const wallH = 2.9;
  const roofH = 1.7;
  add(g, flipped(new THREE.CylinderGeometry(R, R, wallH, CABIN_N, 1, true)), 'Wood', M(0, wallH / 2, 0), 0);
  for (let k = 0; k < 7; k++) add(g, new THREE.TorusGeometry(WALL + 0.02, 0.07, 4, CABIN_N), 'WoodDark', M(0, 0.2 + k * 0.42, 0, Math.PI / CABIN_N, 1, 1, 1, Math.PI / 2), 0);
  add(g, flipped(new THREE.ConeGeometry(R + 0.05, roofH, CABIN_N, 1, true)), 'WoodDark', M(0, wallH + roofH / 2, 0), 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.2;
    rod(g, [Math.sin(a) * (WALL - 0.1), wallH - 0.05, Math.cos(a) * (WALL - 0.1)], [0, wallH + roofH - 0.25, 0], 0.09, 'Wood');
  }
  add(g, new THREE.CircleGeometry(R, CABIN_N).rotateX(-Math.PI / 2), 'Wood', M(0, 0.01, 0), 0);
  for (let i = -3; i <= 3; i++) {
    const half = Math.sqrt(Math.max(0, (WALL - 0.1) ** 2 - (i * 1.15) ** 2));
    add(g, new THREE.BoxGeometry(0.035, 0.012, half * 2), 'WoodDark', M(i * 1.15, 0.02, 0), 0);
  }
  // the doorway out: dark, in a timber frame
  add(g, new THREE.PlaneGeometry(1.5, 2.3), 'Ink', M(0, 1.15, WALL - 0.01, Math.PI), 0);
  for (const sx of [-0.8, 0.8]) add(g, new THREE.BoxGeometry(0.14, 2.45, 0.14), 'WoodDark', M(sx, 1.22, WALL - 0.06));
  add(g, new THREE.BoxGeometry(1.75, 0.16, 0.16), 'WoodDark', M(0, 2.42, WALL - 0.06));
  // windows bright with the snow outside, and two lanterns
  for (const a of [-1.2, 1.2]) {
    const wx = Math.sin(a) * WALL;
    const wz = Math.cos(a) * WALL;
    add(g, new THREE.PlaneGeometry(1.0, 0.8), 'EmitWindow', M(wx, 1.75, wz, a + Math.PI), 0);
    add(g, new THREE.BoxGeometry(1.15, 0.09, 0.08), 'WoodDark', M(wx, 1.75, wz, a + Math.PI));
    add(g, new THREE.BoxGeometry(0.09, 0.92, 0.08), 'WoodDark', M(wx, 1.75, wz, a + Math.PI));
  }
  for (const [lx, lz] of [[-1.5, -0.4], [1.5, -0.4]]) {
    add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), 'Ink', M(lx, wallH - 0.1, lz), 0);
    add(g, new THREE.SphereGeometry(0.17, 12, 8), 'EmitWarm', M(lx, wallH - 0.62, lz), 0);
    add(g, new THREE.ConeGeometry(0.22, 0.16, 8), 'RockDark', M(lx, wallH - 0.47, lz));
  }
  colliders.length = 0;
}
// something hung flat on a timber wall at angle a (0 is the doorway's side), at height y
const onWall = (a, y) => M(Math.sin(a) * (WALL - 0.03), y, Math.cos(a) * (WALL - 0.03), a + Math.PI);

// the mountain's trail map (the lodge and the hut): both courses, the lift and the launch, drawn on parchment
function trailMap() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#f3ead4';
  x.fillRect(0, 0, 640, 512);
  x.strokeStyle = '#8a6a3e';
  x.lineWidth = 10;
  x.strokeRect(5, 5, 630, 502);
  const px = (wx) => 320 + wx * 2.1;
  const py = (wz) => 470 + (wz + 120) * 2.0;
  const line = (pts, color, width, dash = []) => {
    x.strokeStyle = color;
    x.lineWidth = width;
    x.setLineDash(dash);
    x.lineJoin = 'round';
    x.beginPath();
    pts.forEach(([wx, wz], i) => (i ? x.lineTo(px(wx), py(wz)) : x.moveTo(px(wx), py(wz))));
    x.stroke();
    x.setLineDash([]);
  };
  line(COURSES.descent.gates, '#2f6bd1', 9);
  line(COURSES.downhill.gates, '#d9453d', 7);
  line(COURSES.slalom.gates, '#c99a24', 6);
  line([[LIFT.base.x, LIFT.base.z], [LIFT.top.x, LIFT.top.z]], '#24324f', 4, [10, 8]);
  line([[LAUNCH.x, LAUNCH.z], [LAUNCH.x + Math.sin(LAUNCH.ry) * LAUNCH.length, LAUNCH.z + Math.cos(LAUNCH.ry) * LAUNCH.length]], '#8657da', 8);
  const label = (text, wx, wz, color = '#24324f', size = 24) => {
    x.font = `900 ${size}px Nunito, sans-serif`;
    x.fillStyle = color;
    x.textAlign = 'center';
    x.fillText(text, px(wx), py(wz));
  };
  label('TRAIL MAP', 0, -322, '#8a6a3e', 34);
  label('Summit Hut', SUMMIT_HUT.x + 32, SUMMIT_HUT.z + 2);
  label('Glider launch', LAUNCH.x - 22, LAUNCH.z - 6, '#8657da');
  label('Chairlift', LIFT.base.x - 22, -205, '#24324f', 20);
  label('Frosty Descent', 72, -232, '#2f6bd1', 22);
  label('Downhill', -66, -212, '#d9453d', 22);
  label('Slalom', 136, -215, '#c99a24', 22);
  label('Ski Lodge', LODGE.x + 26, LODGE.z + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function framed(g, tex, matrix, w, h) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'Sign', map: tex }));
  s.applyMatrix4(matrix);
  s.userData.outline = 0;
  g.add(s);
  add(g, new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.04), 'WoodDark', matrix.clone().multiply(M(0, 0, -0.03)));
}

// a point in front of a piece of furniture (its local +z), in the room
const front = (x, z, ry, d) => [x + Math.sin(ry) * d, z + Math.cos(ry) * d];

// spots: the things in a room you can use (filled by the room builders; in room units, scaled with the room)
let SPOTS = [];

function stove(g, colliders, x, z, ry) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(1.1, 0.9, 0.8), 'RockDark', at(0, 0.45, 0));
  add(g, new THREE.BoxGeometry(0.6, 0.4, 0.05), 'EmitWarm', at(0, 0.45, 0.41), 0);
  add(g, new THREE.CylinderGeometry(0.12, 0.12, H, 8), 'RockDark', at(0, 0.9 + H / 2 - 0.5, -0.15));
  colliders.push({ type: 'c', x, z, r: 0.75 });
  SPOTS.push({ kind: 'warm', x, z, ry: ry + Math.PI, use: front(x, z, ry, 1.25), label: 'Warm up by the stove' });
}

// a chair facing ry (its back behind the sitter), with a cushion
function chair(g, colliders, x, z, ry, cushion = 'Red', wood = 'Wood') {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(0.62, 0.07, 0.6), wood, at(0, 0.34, 0));
  add(g, new THREE.BoxGeometry(0.56, 0.06, 0.52), cushion, at(0, 0.4, 0.02));
  for (const [lx, lz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]]) add(g, new THREE.BoxGeometry(0.06, 0.34, 0.06), 'WoodDark', at(lx, 0.17, lz));
  add(g, new THREE.BoxGeometry(0.62, 0.6, 0.07), wood, at(0, 0.67, -0.28));
  colliders.push({ type: 'c', x, z, r: 0.34 });
  SPOTS.push({ kind: 'sit', x, z, ry, use: front(x, z, ry, 0.62), label: 'Sit down' });
}

// a deep armchair, padded all round
function armchair(g, colliders, x, z, ry, color = 'Teal') {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(0.9, 0.36, 0.8), color, at(0, 0.18, 0));
  add(g, new THREE.BoxGeometry(0.66, 0.08, 0.66), 'Snow', at(0, 0.4, 0.05));
  add(g, new THREE.BoxGeometry(0.9, 0.62, 0.18), color, at(0, 0.6, -0.33));
  for (const sx of [-0.4, 0.4]) add(g, new THREE.BoxGeometry(0.14, 0.26, 0.76), color, at(sx, 0.5, 0.0));
  colliders.push({ type: 'c', x, z, r: 0.46 });
  SPOTS.push({ kind: 'sit', x, z, ry, use: front(x, z, ry, 0.72), label: 'Sit in the armchair' });
}

// a tall wardrobe with two doors, a mirror on one; ry is the way its doors face
function wardrobeCab(g, colliders, x, z, ry) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(1.4, 2.2, 0.6), 'Wood', at(0, 1.1, 0));
  add(g, new THREE.BoxGeometry(1.5, 0.1, 0.66), 'WoodDark', at(0, 2.24, 0));
  for (const sx of [-0.34, 0.34]) add(g, new THREE.BoxGeometry(0.62, 1.9, 0.04), 'WoodDark', at(sx, 1.1, 0.31));
  add(g, new THREE.BoxGeometry(0.42, 1.3, 0.02), 'Ice', at(-0.34, 1.2, 0.335), 0);
  for (const sx of [-0.06, 0.06]) add(g, new THREE.SphereGeometry(0.04, 8, 6), 'Gold', at(sx, 1.1, 0.35), 0);
  colliders.push({ type: 'b', x, z, hw: 0.72, hd: 0.34, ry });
  SPOTS.push({ kind: 'wardrobe', x, z, ry: ry + Math.PI, use: front(x, z, ry, 1.1), label: 'Open the wardrobe' });
}

// a stone fireplace against the wall, a fire in it, a mantel (warm your hands at it)
function fireplace(g, colliders, x, z, ry) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(2.2, 1.5, 0.9), 'Rock', at(0, 0.75, 0));
  add(g, new THREE.BoxGeometry(1.2, 0.85, 0.1), 'Ink', at(0, 0.52, 0.42), 0);
  add(g, new THREE.BoxGeometry(0.9, 0.5, 0.05), 'EmitWarm', at(0, 0.4, 0.45), 0);
  for (const s of [-0.22, 0.22]) add(g, new THREE.CylinderGeometry(0.08, 0.08, 0.8, 6), 'WoodDark', at(0, 0.2, 0.3).multiply(M(s, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2 + s)));
  add(g, new THREE.BoxGeometry(2.5, 0.14, 1.0), 'WoodDark', at(0, 1.56, 0.05));
  add(g, new THREE.BoxGeometry(1.1, 2.2, 0.7), 'Rock', at(0, 2.7, -0.1));
  for (const s of [-0.7, 0.7]) add(g, new THREE.CylinderGeometry(0.09, 0.07, 0.24, 10), s < 0 ? 'Gold' : 'Teal', at(s, 1.75, 0.05));
  colliders.push({ type: 'b', x, z, hw: 1.15, hd: 0.5, ry });
  SPOTS.push({ kind: 'warm', x, z, ry: ry + Math.PI, use: front(x, z, ry, 1.35), label: 'Warm up by the fire', say: 'Toasty! The fire warms you right through.' });
}

// a counter along its local x, served from behind, customers at its front (+z); key: whose menu it opens
function counter(g, colliders, x, z, ry, key, label, len = 2.2, goods = ['Orange', 'Gold', 'Red']) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(len, 1.0, 0.75), 'Wood', at(0, 0.5, 0));
  add(g, new THREE.BoxGeometry(len + 0.1, 0.08, 0.85), 'WoodDark', at(0, 1.04, 0));
  goods.forEach((col, i) => add(g, new THREE.CylinderGeometry(0.11, 0.09, 0.22, 10), col, at(-len / 3 + (i * len) / 3, 1.19, -0.12)));
  colliders.push({ type: 'b', x, z, hw: len / 2 + 0.05, hd: 0.42, ry });
  SPOTS.push({ kind: 'counter', key, x, z, ry: ry + Math.PI, use: front(x, z, ry, 0.95), label });
}

// boards and skis leaning on the wall behind the rental desk
function boardRack(g, colliders, x, z, ry) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz, rz = 0) => b.clone().multiply(M(px, py, pz, 0, 1, 1, 1, 0, rz));
  add(g, new THREE.BoxGeometry(1.9, 0.08, 0.3), 'WoodDark', at(0, 0.2, 0));
  ['Teal', 'Purple', 'Red', 'Gold', 'Lime'].forEach((col, i) => add(g, new THREE.BoxGeometry(0.28, 1.55, 0.05), col, at(-0.76 + i * 0.38, 0.95, 0.06, 0.08)));
  colliders.push({ type: 'b', x, z, hw: 0.95, hd: 0.2, ry });
}

function rug(g, color = 'Red') {
  add(g, new THREE.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2), color, M(0, 0.02, 0.2), 0);
  add(g, new THREE.RingGeometry(1.2, 1.32, 32).rotateX(-Math.PI / 2), 'Gold', M(0, 0.025, 0.2), 0);
}

// a bed along its local x (pillow at -x); spec.mine: you may sleep in it
function bed(g, colliders, x, z, ry, blanket = 'Teal', owner = null) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(2.3, 0.35, 1.3), 'Wood', at(0, 0.18, 0));
  add(g, new THREE.BoxGeometry(2.0, 0.22, 1.22), blanket, at(0.12, 0.45, 0));
  add(g, new THREE.BoxGeometry(0.5, 0.2, 0.9), 'Snow', at(-0.85, 0.5, 0));
  colliders.push({ type: 'b', x, z, hw: 1.2, hd: 0.7, ry });
  // you use it from its long side (local +z)
  SPOTS.push({ kind: 'sleep', x, z, ry: ry + Math.PI, bedRy: ry, use: front(x, z, ry, 1.25), owner, label: owner ? `${owner}'s bed` : 'Sleep' });
}

// a round table with chairs round it (angles in radians round the table)
function table(g, colliders, x, z, extras, seats = [0.6, 2.6], cushion = 'Red') {
  add(g, new THREE.CylinderGeometry(0.7, 0.7, 0.08, 20), 'Wood', M(x, 0.8, z));
  add(g, new THREE.CylinderGeometry(0.1, 0.16, 0.8, 8), 'WoodDark', M(x, 0.4, z));
  for (const a of seats) {
    const cx = x + Math.cos(a) * 1.12;
    const cz = z + Math.sin(a) * 1.12;
    chair(g, colliders, cx, cz, Math.atan2(x - cx, z - cz), cushion);
  }
  extras?.(x, z);
  colliders.push({ type: 'c', x, z, r: 0.8 });
}

function shelf(g, colliders, x, z, ry, items = ['Ice', 'Orange', 'Lime', 'Pink']) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  for (const y of [0.6, 1.25]) add(g, new THREE.BoxGeometry(1.6, 0.08, 0.4), 'WoodDark', at(0, y, 0));
  for (const s of [-0.78, 0.78]) add(g, new THREE.BoxGeometry(0.08, 1.4, 0.4), 'WoodDark', at(s, 0.7, 0));
  items.forEach((c, i) => add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.25, 10), c, at(-0.55 + (i % 4) * 0.36, i < 4 ? 0.77 : 1.42, 0)));
  colliders.push({ type: 'b', x, z, hw: 0.85, hd: 0.3, ry });
}

// the NFTs from your wallet, framed on your igloo's wall (lane K3): read-only pictures, loaded from where each NFT
// keeps its image and shrunk to 512 px. One that won't load (or whose host won't share it with the game) shows its
// name instead.
const PIC_SLOTS = [2.62, -1.71, 1.88, 0.91, -0.56, 0.56]; // round the wall, clear of the door, window, stove, bed and wardrobe
const PIC_Y = 1.85;
const PIC_TILT = 0.5; // the dome leans in at this height, and so do the frames
const PIC = 0.95;
let picTextures = []; // the last room's pictures (freed when the next one is built)
function pictures(g, picks = []) {
  for (const t of picTextures) t.dispose();
  picTextures = [];
  const r = R * Math.sqrt(1 - (PIC_Y / H) ** 2) - 0.16;
  picks.slice(0, PIC_SLOTS.length).forEach((p, i) => {
    const a = PIC_SLOTS[i];
    const holder = new THREE.Group();
    holder.position.set(Math.sin(a) * r, PIC_Y, Math.cos(a) * r);
    holder.rotation.set(PIC_TILT, a + Math.PI, 0, 'YXZ'); // facing the middle, its top leaning in with the wall
    const label = textTexture([{ text: String(p.name ?? 'NFT').slice(0, 28), size: 46, y: 160 }], { w: 512, h: 320, bg: '#24324f' });
    picTextures.push(label);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: label, color: 0xe2e2e2 }));
    pic.scale.set(PIC, PIC, 1);
    pic.userData.keepMaterial = true; // the picture keeps its own colours (no toon bands)
    pic.userData.outline = 0;
    const frame = add(holder, new THREE.BoxGeometry(1, 1, 0.04), 'WoodDark', M(0, 0, -0.03));
    frame.scale.set(PIC + 0.14, PIC + 0.14, 1);
    holder.add(pic);
    g.add(holder);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      const k = img.naturalWidth / img.naturalHeight || 1;
      const c = document.createElement('canvas');
      c.width = k >= 1 ? 512 : Math.max(1, Math.round(512 * k));
      c.height = k >= 1 ? Math.max(1, Math.round(512 / k)) : 512;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      picTextures.push(tex);
      const w = k >= 1 ? PIC : PIC * k;
      const h = k >= 1 ? PIC / k : PIC;
      pic.scale.set(w, h, 1);
      frame.scale.set(w + 0.14, h + 0.14, 1);
      pic.material.map = tex;
      pic.material.needsUpdate = true;
    };
    img.src = p.image;
  });
}

// whose igloo, and what's in it
const ROOMS = {
  home(g, c, spec) {
    rug(g, spec.rug ?? 'Red');
    stove(g, c, -2.6, -1.7, 0.95);
    bed(g, c, 2.1, -1.9, -0.55, spec.blanket, spec.owner ?? 'Somebody');
    table(g, c, -0.9, 1.4, null, [0.6, 2.6], spec.rug ?? 'Red');
    shelf(g, c, 0.4, -3.4, 0);
  },
  // the Snowdrift Inn's room for visitors: yours to use (a bed to sleep in, the wardrobe, an armchair by the stove)
  inn(g, c, spec) {
    rug(g, 'Purple');
    stove(g, c, -2.6, -1.7, 0.95);
    armchair(g, c, -1.0, -0.2, -2.2, 'Teal');
    bed(g, c, 2.1, -1.9, -0.55, 'Gold', spec.owner ?? null);
    wardrobeCab(g, c, 0.2, -3.55, 0);
    table(g, c, 1.6, 1.3, (x, z) => add(g, new THREE.CylinderGeometry(0.1, 0.08, 0.2, 10), 'Orange', M(x, 0.94, z)), [2.9], 'Purple');
    sign(g, [{ text: 'Snowdrift Inn', size: 110, y: 80 }, { text: 'a free room for every visitor', size: 60, y: 185, color: '#ffd27a' }], M(-2.35, 2.55, -2.95, 0.65), 2.0, 0.6, { w: 1024, h: 300, bg: '#24324f' });
  },
  // your own igloo (bought from Igloo Estates): your bed, your wardrobe, and more furniture the bigger it is
  own(g, c, spec) {
    const size = spec.size?.name ?? 'Small';
    rug(g, spec.rug ?? 'Purple');
    stove(g, c, -2.6, -1.7, 0.95);
    armchair(g, c, -1.0, -0.2, -2.2, 'Teal');
    bed(g, c, 2.1, -1.9, -0.55, spec.blanket ?? 'Gold', spec.mine ? null : spec.owner);
    wardrobeCab(g, c, 0.2, -3.55, 0);
    if (size !== 'Small') {
      table(g, c, 1.6, 1.3, null, [2.9, 4.4], 'Purple');
      shelf(g, c, -3.1, 1.2, 1.9, ['Gold', 'Red', 'Teal', 'Ice']);
    }
    if (size === 'Large') {
      armchair(g, c, 2.9, -0.1, -1.4, 'Red');
      shelf(g, c, 3.2, 0.9, -1.7, ['Pink', 'Lime', 'Orange', 'Cyan', 'Gold', 'Ice']);
    }
    sign(g, [{ text: spec.mine ? 'Home sweet igloo' : spec.title, size: 100, y: 128 }], M(-2.35, 2.55, -2.95, 0.65), 2.0, 0.5, { w: 1024, h: 256, bg: '#24324f' });
    pictures(g, spec.gallery);
  },
  bakery(g, c) {
    rug(g, 'Orange');
    stove(g, c, -2.6, -1.7, 0.95);
    stove(g, c, -1.1, -3.3, 0.3);
    table(g, c, 0.8, 0.2, (x, z) => {
      for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.7, 1), 'Orange', M(x + Math.cos(i) * 0.4, 0.9, z + Math.sin(i) * 0.4));
    }, [1.2, 2.9, 4.6], 'Orange');
    bed(g, c, 2.3, -1.6, -0.6, 'Pink', 'Mochi');
  },
  hq(g, c) {
    rug(g, 'Cyan');
    for (const [x, z, ry] of [[-2.2, -1.9, 0.85], [0, -3.1, 0], [2.2, -1.9, -0.85]]) {
      const b = M(x, 0, z, ry);
      const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
      add(g, new THREE.BoxGeometry(1.5, 0.08, 0.7), 'Wood', at(0, 0.78, 0));
      for (const s of [-0.65, 0.65]) add(g, new THREE.BoxGeometry(0.08, 0.78, 0.6), 'WoodDark', at(s, 0.39, 0));
      add(g, new THREE.BoxGeometry(0.9, 0.55, 0.06), 'Ink', at(0, 1.18, -0.2));
      add(g, new THREE.PlaneGeometry(0.8, 0.45), 'EmitCyan', at(0, 1.18, -0.165), 0);
      c.push({ type: 'b', x, z, hw: 0.8, hd: 0.4, ry });
      const [cx, cz] = front(x, z, ry, 0.85);
      chair(g, c, cx, cz, ry + Math.PI, 'Cyan', 'WoodDark');
    }
    stove(g, c, -1.4, 2.4, 2.4);
  },
  plot(g, c, spec) {
    sign(g, [{ text: `Plot ${spec.id}`, size: 120, y: 80 }, { text: 'empty, and for sale soon', size: 64, y: 190, color: '#ffd27a' }], M(0, 1.6, -R + 0.45), 2.6, 1.0, { w: 1024, h: 300, bg: '#24324f' });
    add(g, new THREE.BoxGeometry(0.12, 1.2, 0.12), 'WoodDark', M(0, 0.6, -R + 0.5));
  },
  // the Ski Lodge (lane L2): a stone fireplace with armchairs, Chef Fondue's café counter, the rental desk with its
  // boards, a table, today's best times on the courses and the trail map
  lodge(g, c, spec) {
    rug(g, 'Red');
    fireplace(g, c, 0, -3.3, 0);
    const face = (x, z) => Math.atan2(0 - x, -3.3 - z);
    armchair(g, c, -1.45, -1.45, face(-1.45, -1.45), 'Red');
    armchair(g, c, 1.45, -1.45, face(1.45, -1.45), 'Teal');
    counter(g, c, -2.75, 0.5, Math.PI / 2, 'lodge', 'The Lodge café: something hot?', 2.0);
    shelf(g, c, -3.62, 0.5, Math.PI / 2, ['Orange', 'Gold', 'Red', 'Ice']);
    counter(g, c, 2.75, 0.5, -Math.PI / 2, 'rental', 'The rental desk: boards, skis and gliders', 2.0, ['Teal', 'Purple', 'Lime']);
    boardRack(g, c, 3.62, 0.5, -Math.PI / 2);
    table(g, c, -1.5, 2.3, null, [0.3, 2.4], 'Red');
    const rows = spec.board?.length ? spec.board : [{ course: 'Frosty Descent', line: 'No runs yet today' }, { course: 'Downhill', line: 'No runs yet today' }];
    const lines = [{ text: "Today's best", size: 74, y: 70, color: '#ffd27a' }];
    rows.slice(0, 2).forEach((r, i) => {
      lines.push({ text: r.course, size: 56, y: 160 + i * 150, color: '#7cd8ff' });
      lines.push({ text: r.line, size: 48, y: 220 + i * 150 });
    });
    sign(g, lines, onWall(Math.PI + 0.72, 1.85), 1.7, 1.15, { w: 768, h: 520, bg: '#24324f' });
    framed(g, trailMap(), onWall(Math.PI - 0.72, 1.85), 1.6, 1.28);
    sign(g, [{ text: 'Ski Lodge', size: 120, y: 92 }, { text: 'café · rentals · a warm fire', size: 60, y: 200, color: '#ffd27a' }], onWall(0.62, 2.45), 1.6, 0.48, { w: 1024, h: 300, bg: '#24324f' });
  },
  // the Summit Hut (lane L2): Peaks's shop (cocoa, snacks, board wax, gliders), a stove, an armchair by the window,
  // the trail map, and the way to the glider launch
  hut(g, c) {
    rug(g, 'Teal');
    counter(g, c, 0, -2.5, 0, 'summit', 'The Summit Shop: cocoa, snacks, wax and gliders', 2.4, ['Orange', 'Lime', 'Purple']);
    shelf(g, c, -1.25, -3.6, 0, ['Gold', 'Red', 'Teal', 'Ice']);
    shelf(g, c, 1.25, -3.6, 0, ['Purple', 'Lime', 'Orange', 'Pink']);
    stove(g, c, -2.9, 0.4, Math.PI / 2);
    armchair(g, c, 2.4, 0.9, -2.2, 'Purple');
    framed(g, trailMap(), onWall(-Math.PI / 2 - 0.15, 1.8), 1.4, 1.12);
    sign(g, [{ text: 'Summit Shop', size: 110, y: 90 }, { text: 'the highest shop in the valley', size: 56, y: 195, color: '#ffd27a' }], onWall(Math.PI, 2.45), 1.6, 0.48, { w: 1024, h: 300, bg: '#24324f' });
    sign(g, [{ text: 'Glider launch', size: 96, y: 90 }, { text: 'out of the door and west, past the chairlift', size: 50, y: 190, color: '#ffd27a' }], onWall(0.55, 2.3), 1.3, 0.4, { w: 1024, h: 300, bg: '#3b2f57' });
  },
  shop(g, c, spec) {
    rug(g, 'Purple');
    add(g, new THREE.BoxGeometry(3.0, 1.0, 0.8), 'Wood', M(0, 0.5, -1.6));
    add(g, new THREE.BoxGeometry(3.1, 0.08, 0.9), 'WoodDark', M(0, 1.04, -1.6));
    c.push({ type: 'b', x: 0, z: -1.6, hw: 1.55, hd: 0.45, ry: 0 });
    // the counter: walk up and see what's on sale
    SPOTS.push({ kind: 'counter', x: 0, z: -1.6, ry: Math.PI, use: [0, -0.3], label: `${spec.name ?? 'Shop'}: what's for sale?` });
    shelf(g, c, -1.5, -3.25, 0.2);
    shelf(g, c, 1.5, -3.25, -0.2, ['Gold', 'Red', 'Teal', 'Ice']);
    sign(g, [{ text: spec.name ?? 'Shop', size: 120, y: 90 }, { text: OPEN_SHOPS.has(spec.key) ? 'open' : 'opens soon', size: 70, y: 200, color: '#ffd27a' }], M(0, 2.5, -R + 0.9), 2.4, 0.75, { w: 1024, h: 320 });
  },
};

// the shops with something to sell (the rest open later)
export const OPEN_SHOPS = new Set(['estates', 'garage', 'outfits', 'cafe', 'clinic', 'patrol', 'lodge', 'rental', 'summit']); // (the last three: shared/health.js COUNTERS)

// a pretend keyboard that walks you forward (walking yourself in through the door and back out)
const FORWARD = { axis: () => ({ x: 0, y: 1 }), consume: () => false, running: () => false };
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const HINT = 'WASD to walk about · <kbd>E</kbd> to use things · <kbd>E</kbd> at the doorway to go back out';

export class Interior {
  // hooks: onWardrobe() opens the wardrobe; onRest() you slept in your own bed; onCounter(spec) a shop's counter;
  // say(text) a line on screen
  constructor(renderer, gltf, { ui, onWardrobe = null, onRest = null, onCounter = null, say = null }) {
    this.renderer = renderer;
    this.gltf = gltf;
    this.hooks = { onWardrobe, onRest, onCounter, say };
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1f33);
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 50);
    this.scene.add(new THREE.HemisphereLight(0xfff1dc, 0x6a7fae, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(1, 4, 2);
    this.scene.add(key);
    this.fire = new THREE.PointLight(0xffa24a, 22, 14, 1.4);
    this.fire.position.set(-3.3, 1.5, -1.8);
    this.scene.add(this.fire);
    this.room = null;
    this.colliders = [];
    this.spots = [];
    this.active = false;
    this.ui = document.createElement('div');
    this.ui.className = 'interior-label';
    this.ui.style.display = 'none';
    ui.appendChild(this.ui);
    this.fade = document.createElement('div');
    this.fade.className = 'scene-fade';
    ui.appendChild(this.fade);
    this.zzz = new THREE.Group(); // little Zs floating up while you sleep
    for (let i = 0; i < 3; i++) {
      const z = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: textTexture('z', { size: 220, w: 256, h: 256, fg: '#ffffff', bg: 'rgba(0,0,0,0)' }), transparent: true, depthWrite: false }));
      this.zzz.add(z);
    }
    this.zzz.visible = false;
    this.scene.add(this.zzz);
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  async blackout(on) {
    this.fade.classList.toggle('on', on);
    await new Promise((r) => setTimeout(r, 260));
  }

  // the wardrobe changed your look: your yeti in here wears it too
  restyle(prefs) {
    if (!this.yeti) return;
    tintFur(this.yeti.root, `#${prefs.fur}`);
    dress(this.yeti.root, prefs.acc ?? []);
    this.look = JSON.stringify([prefs.fur, prefs.acc]);
  }

  // a shop's panel closed: step back from the counter
  shopDone() {
    this.mirror = false;
    this.seat = null;
    this.setHint(HINT);
  }

  // the wardrobe closed: the camera goes back to the room
  mirrorOff() {
    this.mirror = false;
    this.stand();
  }

  setHint(text) {
    if (this.hintText === text) return;
    this.hintText = text;
    this.ui.querySelector('span').innerHTML = text;
  }

  // spec: { kind: 'town' | 'plot' | 'shop', room?, title, owner?, ... }; resolves when you walk back out
  async visit(spec, prefs) {
    await this.blackout(true);
    this.spec = spec;
    if (this.room) this.scene.remove(this.room);
    this.room = new THREE.Group();
    (spec.shell === 'cabin' ? cabinShell : shell)(this.room, this.colliders);
    SPOTS = [];
    (ROOMS[spec.room] ?? ROOMS.home)(this.room, this.colliders, spec);
    applyToon(this.room);
    this.room.scale.setScalar(S);
    for (const c of this.colliders) for (const k of ['x', 'z', 'r', 'hw', 'hd']) if (c[k] !== undefined) c[k] *= S;
    this.spots = SPOTS.map((p) => ({ ...p, x: p.x * S, z: p.z * S, use: [p.use[0] * S, p.use[1] * S] }));
    this.scene.add(this.room);
    const look = JSON.stringify([prefs.fur, prefs.acc]);
    if (!this.yeti || this.look !== look) {
      if (this.yeti) this.scene.remove(this.yeti.root);
      this.yeti = makeYeti(this.gltf, prefs);
      this.look = look;
      this.scene.add(this.yeti.root);
      this.player = new Player(this.yeti);
    }
    // in through the doorway, and on into the room by yourself
    this.player.root.position.set(0, 0, DOOR - 0.5);
    this.player.root.rotation.set(0, Math.PI, 0);
    this.player.vel.set(0, 0, 0);
    this.player.to('walk', { fade: 0 });
    this.walkIn = 2.6;
    this.walkOut = 0;
    this.seat = null;
    this.mirror = false;
    this.zzz.visible = false;
    this.ui.innerHTML = `<b>${spec.title}</b><span></span>`;
    this.hintText = null;
    this.setHint(HINT);
    this.ui.style.display = '';
    this.active = true;
    this.resize();
    this.update(0, null);
    await this.blackout(false);
    return new Promise((resolve) => (this.done = resolve));
  }

  async leave() {
    if (!this.active || this.leaving) return;
    this.leaving = true;
    await this.blackout(true);
    this.active = false;
    this.ui.style.display = 'none';
    this.zzz.visible = false;
    this.leaving = false;
    this.done?.();
    setTimeout(() => this.blackout(false), 30);
  }

  // the thing you're by, if any
  nearSpot(p) {
    let best = null;
    for (const s of this.spots) {
      const d = Math.hypot(p.x - s.use[0], p.z - s.use[1]);
      if (d < 1.15 && (!best || d < best.d)) best = { s, d };
    }
    return best?.s ?? null;
  }

  // use it: sit, warm up, open the wardrobe, sleep
  async use(spot) {
    const pl = this.player;
    const r = pl.root;
    pl.vel.set(0, 0, 0);
    if (spot.kind === 'sleep' && spot.owner) {
      this.hooks.say?.(`That's ${spot.owner}'s bed! Sleep in your own (the Snowdrift Inn has one for you).`);
      return;
    }
    if (spot.kind === 'sit') {
      this.seat = { spot, t: 0, from: [r.position.x, r.position.z] };
      r.rotation.set(0, spot.ry, 0);
      pl.to('chairsit', { once: true, fade: 0.08 });
    } else if (spot.kind === 'warm') {
      this.seat = { spot, t: 0 };
      r.position.set(spot.use[0], 0, spot.use[1]);
      r.rotation.set(0, spot.ry, 0);
      pl.to('warm', { fade: 0.25 });
      this.hooks.say?.(spot.say ?? 'Toasty. The stove warms you right through.');
    } else if (spot.kind === 'counter') {
      r.position.set(spot.use[0], 0, spot.use[1]);
      r.rotation.set(0, spot.ry, 0);
      pl.to('idle', { fade: 0.2 });
      const key = spot.key ?? this.spec?.key;
      if (OPEN_SHOPS.has(key)) {
        this.seat = { spot, t: 0 };
        this.mirror = key === 'outfits'; // the changing room has a mirror
        this.hooks.onCounter?.({ ...this.spec, key });
      } else this.hooks.say?.(`The ${this.spec?.name ?? 'shop'} opens soon. Come back later!`);
      if (!this.seat) return;
    } else if (spot.kind === 'wardrobe') {
      this.seat = { spot, t: 0 };
      r.position.set(spot.use[0], 0, spot.use[1]);
      r.rotation.set(0, spot.ry + Math.PI, 0); // turned round to face you, as in a mirror
      pl.to('idle', { fade: 0.2 });
      this.mirror = true;
      this.hooks.onWardrobe?.();
    } else if (spot.kind === 'sleep') {
      // a quick dim while you climb in, then you're lying on your back with your head on the pillow
      this.seat = { spot, t: 0, sleeping: true, rested: false };
      this.fade.classList.add('on');
      await new Promise((res) => setTimeout(res, 260));
      const head = spot.bedRy; // the pillow is at the bed's local -x
      const hx = -Math.cos(head);
      const hz = Math.sin(head);
      const yaw = Math.atan2(-hx, -hz); // the yeti's head (its local up, laid back) points at the pillow
      r.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
      r.position.set(spot.x - hx * 1.05, 0.62 * S - 0.18, spot.z - hz * 1.05);
      pl.to('sleep', { fade: 0 });
      this.zzz.visible = true;
      this.fade.classList.remove('on');
    }
    this.setHint('Any move key or <kbd>E</kbd> to get up');
  }

  // get up again
  async stand() {
    const seat = this.seat;
    if (!seat) return;
    const pl = this.player;
    const r = pl.root;
    if (seat.sleeping) {
      this.fade.classList.add('on');
      await new Promise((res) => setTimeout(res, 260));
      r.rotation.set(0, seat.spot.ry, 0, 'XYZ');
      r.position.set(seat.spot.use[0], 0, seat.spot.use[1]);
      pl.to('idle', { fade: 0 });
      this.zzz.visible = false;
      this.fade.classList.remove('on');
      this.seat = null;
    } else if (seat.spot.kind === 'sit') {
      this.seat = { ...seat, up: 0 };
      pl.to('chairup', { once: true, fade: 0.08 });
      return;
    } else {
      pl.to('idle', { fade: 0.2 });
      this.seat = null;
    }
    this.setHint(HINT);
  }

  update(dt, input) {
    const pl = this.player;
    const p = pl.root.position;
    const seat = this.seat;
    if (input && dt > 0) {
      if (this.walkIn > 0) {
        // walking yourself in: straight on into the middle of the room
        this.walkIn -= dt;
        pl.update(dt, FORWARD, 0, this.colliders);
        if (p.z < 1.2) this.walkIn = 0;
      } else if (this.walkOut > 0) {
        this.walkOut -= dt;
        pl.update(dt, FORWARD, Math.PI, this.colliders);
        if (this.walkOut <= 0) this.leave();
      } else if (seat) {
        seat.t += dt;
        if (seat.up !== undefined) {
          // getting up off a chair: stepping forward off it
          seat.up += dt;
          const k = Math.min(1, seat.up / 0.5);
          p.x = seat.spot.x + (seat.spot.use[0] - seat.spot.x) * k;
          p.z = seat.spot.z + (seat.spot.use[1] - seat.spot.z) * k;
          pl.yeti.mixer.update(dt);
          if (k >= 1) {
            this.seat = null;
            pl.to('idle', { fade: 0.15 });
            this.setHint(HINT);
          }
        } else {
          if (seat.spot.kind === 'sit') {
            // sitting down: onto the chair
            const k = Math.min(1, seat.t / 0.45);
            p.x = seat.from[0] + (seat.spot.x - seat.from[0]) * k;
            p.z = seat.from[1] + (seat.spot.z - seat.from[1]) * k;
            if (seat.t > 0.55 && pl.activeName === 'chairsit') pl.to('chair', { fade: 0.15 });
          }
          if (seat.sleeping && !seat.rested && seat.t > 4) {
            seat.rested = true;
            this.hooks.onRest?.();
          }
          pl.yeti.mixer.update(dt);
          const moved = MOVE_KEYS.some((k) => input.keys.has(k));
          if (!this.mirror && (moved || input.consume('KeyE') || input.consume('Escape'))) this.stand();
        }
      } else {
        // walk about: the camera looks in from the doorway, so "forward" is into the room
        pl.update(dt, input, 0, this.colliders);
        const d = Math.hypot(p.x, p.z);
        if (d > ROAM) {
          p.x *= ROAM / d;
          p.z *= ROAM / d;
        }
        const atDoor = p.z > DOOR - 2.3 && Math.abs(p.x) < 1.6;
        const spot = atDoor ? null : this.nearSpot(p);
        this.ui.classList.toggle('door', atDoor || !!spot);
        this.setHint(atDoor ? '<kbd>E</kbd> · Go back out' : spot ? `<kbd>E</kbd> · ${spot.label}` : HINT);
        if (input.consume('KeyE')) {
          if (atDoor) {
            // out you go: turn to the door and walk through it
            this.walkOut = 0.5;
            pl.root.rotation.y = 0;
          } else if (spot) this.use(spot);
        }
        if (input.consume('Escape')) this.leave();
      }
    }
    // the Zs drift up off the pillow
    if (this.zzz.visible) {
      const t = performance.now() / 1000;
      const head = (this._head ??= new THREE.Vector3());
      pl.yeti.root.getObjectByName('head')?.getWorldPosition(head);
      this.zzz.children.forEach((z, i) => {
        const k = (t * 0.45 + i / 3) % 1;
        z.position.set(head.x + k * 0.5, head.y + 0.4 + k * 1.1, head.z);
        z.scale.setScalar(0.6 + k * 0.7);
        z.material.opacity = 1 - k;
        z.quaternion.copy(this.camera.quaternion);
      });
    }
    if (this.mirror) {
      // the wardrobe's mirror: the camera in front of you, so you see each look as you try it
      const ry = pl.root.rotation.y;
      const want = new THREE.Vector3(p.x + Math.sin(ry) * 3.2, 1.7, p.z + Math.cos(ry) * 3.2);
      this.camera.position.lerp(want, dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
      this.camera.lookAt(p.x, 1.3, p.z);
    } else {
      // the room camera: up by the doorway, leaning in after you
      const cx = p.x * 0.5;
      const cz = Math.min(R * S - 0.5, p.z + 5.2);
      this.camera.position.lerp(new THREE.Vector3(cx, 4.4, cz), dt > 0 ? 1 - Math.exp(-dt * 5) : 1);
      this.camera.lookAt(p.x, 1.1, p.z - 1.2);
    }
    this.fire.intensity = 20 + Math.sin(performance.now() / 90) * 2.2 + Math.sin(performance.now() / 37) * 1.1;
  }
}

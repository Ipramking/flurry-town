// The starter town, built in code (owner allowed code-built environments; characters stay in Blender).
// Static scenery is merged per material (few draw calls) and inked by the toon pipeline.
import * as THREE from 'three';
import { flakeGeometry } from './flake-shape.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './palette.js';

export const GATES = [
  { id: 'dash', name: 'Avalanche Dash', x: 0, z: -24, ry: 0, theme: 'Ice', glow: 0x7cd8ff, opens: 'M3' },
  { id: 'race', name: 'Snow Race', x: 24, z: 0, ry: -Math.PI / 2, theme: 'Orange', glow: 0xffa24a, opens: 'M4' },
  { id: 'snowball', name: 'Yeti Arena', x: -24, z: 0, ry: Math.PI / 2, theme: 'Red', glow: 0xff6a5c, opens: 'M6' },
  { id: 'mystery', name: 'Mystery Gate', x: 0, z: 24, ry: Math.PI, theme: 'Purple', glow: 0xb48cff, opens: 'M3' },
];
export const WALK_RADIUS = 44;
export const LUCKY_AT = { x: 10.5, z: 12.5 }; // the Lucky Igloo (prize wheel)

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function M(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
}

class Batcher {
  constructor(outline) {
    this.outline = outline;
    this.parts = new Map();
  }
  add(geo, name, matrix) {
    let g = geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (g.index) g = g.toNonIndexed();
    if (matrix) g.applyMatrix4(matrix);
    if (!this.parts.has(name)) this.parts.set(name, []);
    this.parts.get(name).push(g);
  }
  build() {
    const group = new THREE.Group();
    for (const [name, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat(name));
      mesh.name = `town_${name}`;
      mesh.userData.outline = this.outline;
      group.add(mesh);
    }
    return group;
  }
}

export function textTexture(lines, opts = {}) {
  const c = document.createElement('canvas');
  c.width = opts.w ?? 1024;
  c.height = opts.h ?? 256;
  paint(c, lines, opts);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.opts = opts;
  return t;
}

// live leaderboard: today's top Flake collectors from the server
export function drawBoard(tex, rows, { title = 'TOP YETIS', sub = 'Flakes collected today' } = {}) {
  const lines = [
    { text: title, size: title.length > 12 ? 74 : 92, y: 80, color: '#7cd8ff' },
    { text: sub, size: 46, y: 150 },
  ];
  const list = rows?.length ? rows : [{ name: 'be the first!', n: '' }];
  list.slice(0, 5).forEach((r, i) => lines.push({ text: `${i + 1}. ${String(r.name).slice(0, 14)}  ${r.n}`, size: 48, y: 225 + i * 62, align: 'left', color: i === 0 ? '#ffd27a' : undefined }));
  paint(tex.image, lines, tex.userData.opts);
  tex.needsUpdate = true;
}

function paint(c, lines, { bg = '#7b5339', fg = '#fdf6e3', size = 120, align = 'center' } = {}) {
  const w = c.width;
  const h = c.height;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const rows = Array.isArray(lines) ? lines : [lines];
  rows.forEach((row, i) => {
    const s = row.size ?? size;
    const text = row.text ?? row;
    g.font = `800 ${s}px Gluten, "Nunito", sans-serif`;
    g.textAlign = row.align ?? align;
    g.textBaseline = 'middle';
    const x = (row.align ?? align) === 'left' ? 40 : w / 2;
    const y = row.y ?? ((i + 0.5) * h) / rows.length + 6;
    g.lineJoin = 'round';
    g.lineWidth = Math.max(6, s * 0.12);
    g.strokeStyle = '#0b1226';
    g.strokeText(text, x, y);
    g.fillStyle = row.color ?? fg;
    g.fillText(text, x, y);
  });
}

export function buildTown({ quality = 'high' } = {}) {
  const rnd = mulberry32(7);
  const root = new THREE.Group();
  root.name = 'Town';
  const colliders = [];
  const T = new Batcher(0.025); // buildings and props
  const F = new Batcher(0.02); // flat ground marks
  const FAR = new Batcher(0.08); // mountains

  // cam: how big it is to the camera ({ crown, tall }); without it the camera assumes a tree (or a lamp, if thin)
  const circle = (x, z, r, cam = null) => colliders.push({ type: 'c', x, z, r, ...(cam ?? {}) });
  const box = (x, z, hw, hd, ry) => colliders.push({ type: 'b', x, z, hw, hd, ry });
  const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));

  // ground, plaza and paths
  const ground = new THREE.Mesh(new THREE.CircleGeometry(170, 72).rotateX(-Math.PI / 2), mat('Snow'));
  ground.userData.outline = 0;
  ground.receiveShadow = true;
  root.add(ground);
  const chimneys = [];
  const glows = []; // [x, y, z, colour, size in metres] for the halo sprites
  const glowAt = (v, hex, s) => glows.push([v.x, v.y, v.z, hex, s]);
  F.add(new THREE.CylinderGeometry(10, 10, 0.06, 56), 'SnowShade', M(0, 0.03, 0));
  for (const g of GATES) {
    const d = V(g.x, 0, g.z).normalize();
    F.add(new THREE.BoxGeometry(3.4, 0.05, 12.6), 'SnowShade', M(d.x * 16, 0.03, d.z * 16, g.ry));
  }

  // festive pine in the plaza: star, ornaments, snow tips
  T.add(new THREE.CylinderGeometry(0.35, 0.45, 1.6, 8), 'WoodDark', M(0, 0.8, 0));
  [[3.0, 2.8, 2.2], [2.4, 2.5, 3.8], [1.8, 2.2, 5.2], [1.15, 1.8, 6.4]].forEach(([r, h, y]) => {
    T.add(new THREE.ConeGeometry(r, h, 10), 'Pine', M(0, y, 0));
    T.add(new THREE.ConeGeometry(r * 0.42, h * 0.32, 10), 'Snow', M(0, y + h * 0.36, 0));
  });
  T.add(flakeGeometry(0.55, 0.08), 'EmitWarm', M(0, 7.7, 0, 0, 1, 1, 1)); // a golden snowflake on top
  glowAt(V(0, 7.65, 0), 0xffd27a, 3.2);
  const LAYERS = [[3.0, 2.8, 2.2], [2.4, 2.5, 3.8], [1.8, 2.2, 5.2]];
  for (let i = 0; i < 24; i++) {
    const [r, h, y] = LAYERS[i % 3];
    const yy = y - h * 0.5 + h * (0.18 + 0.22 * ((i * 7) % 3)); // low on each cone layer
    const rr = r * (1 - (yy - (y - h / 2)) / h) * 0.97; // sit on the cone surface
    const a = (i / 24) * Math.PI * 2 * 3 + (i % 3);
    T.add(new THREE.SphereGeometry(0.17, 8, 6), ['EmitCyan', 'EmitWarm', 'Red'][i % 3], M(Math.cos(a) * rr, yy, Math.sin(a) * rr));
    if (i % 3 !== 2) glowAt(V(Math.cos(a) * rr, yy, Math.sin(a) * rr), i % 3 ? 0xffb347 : 0x38bdf8, 0.85);
  }
  circle(0, 0, 3.0, { crown: 3.25, tall: 6.6 });

  // the champion's statue stands here (world/statue.js); keep drifts and trees off the spot
  circle(-6.3, -9.0, 1.3, { crown: 1.4, tall: 4.2 });
  // the snowman townsfolk's home posts: they keep trees and drifts off the spot while the town is laid out, then
  // go (the snowmen wander now, and their bodies are colliders that move with them: world/snowmen.js)
  for (const [x, z] of [[7.6, 6.9], [-9.3, -2.4], [5.4, -16.2], [-5.6, 16.5]]) circle(x, z, 0.9, { post: true });
  // benches round the plaza (the snowmen beside them are townsfolk now: world/snowmen.js)
  for (const a of [0.55, 2.1, 3.7, 5.3]) {
    const x = Math.cos(a) * 8.2;
    const z = Math.sin(a) * 8.2;
    const ry = Math.atan2(-x, -z);
    const base = M(x, 0, z, ry);
    T.add(new THREE.BoxGeometry(2.2, 0.16, 0.6), 'Wood', at(base, 0, 0.55, 0));
    T.add(new THREE.BoxGeometry(2.2, 0.5, 0.12), 'Wood', at(base, 0, 0.9, -0.3));
    for (const s of [-0.9, 0.9]) T.add(new THREE.BoxGeometry(0.14, 0.5, 0.5), 'WoodDark', at(base, s, 0.25, 0));
    box(x, z, 1.15, 0.4, ry);
  }

  // gates to the games, each with a glowing arched portal and a name board
  const portals = [];
  for (const g of GATES) {
    const base = M(g.x, 0, g.z, g.ry);
    for (const sx of [-1, 1]) {
      T.add(new THREE.BoxGeometry(0.9, 4.4, 0.9), 'WoodDark', at(base, sx * 2.6, 2.2, 0));
      T.add(new THREE.BoxGeometry(1.2, 0.35, 1.2), 'Snow', at(base, sx * 2.6, 4.55, 0));
      T.add(new THREE.BoxGeometry(1.2, 0.5, 1.2), 'RockDark', at(base, sx * 2.6, 0.25, 0));
      const p = V(sx * 2.6, 0, 0).applyMatrix4(base);
      circle(p.x, p.z, 0.8, { crown: 0.85, tall: 4.9 });
    }
    T.add(new THREE.TorusGeometry(2.6, 0.34, 10, 28, Math.PI), g.theme, at(base, 0, 4.4, 0));
    T.add(new THREE.BoxGeometry(4.2, 1.0, 0.25), 'Wood', at(base, 0, 7.45, 0));
    const shape = new THREE.Shape();
    shape.moveTo(-2.15, 0);
    shape.lineTo(2.15, 0);
    shape.lineTo(2.15, 4.4);
    shape.absarc(0, 4.4, 2.15, 0, Math.PI, false);
    shape.lineTo(-2.15, 0);
    const portal = new THREE.Mesh(
      new THREE.ShapeGeometry(shape, 16),
      new THREE.MeshStandardMaterial({ name: 'EmitPortal', color: g.glow, emissive: g.glow, emissiveIntensity: 0.8, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    );
    portal.applyMatrix4(base);
    portal.userData.outline = 0;
    root.add(portal);
    portals.push(portal);
    glowAt(V(0, 3.4, 0.3).applyMatrix4(base), g.glow, 7.5);
    for (const face of [0, Math.PI]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.85), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(g.name, { size: g.name.length > 14 ? 96 : 118 }) }));
      sign.applyMatrix4(at(base, 0, 7.45, face ? -0.135 : 0.135, face));
      sign.userData.outline = 0;
      root.add(sign);
    }
  }

  // cabins round the edge, facing the plaza (one is the Coding HQ)
  for (const deg of [30, 60, 120, 150, 210, 240, 300, 330]) {
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * 33;
    const z = Math.sin(a) * 33;
    const ry = Math.atan2(-x, -z);
    const hq = deg === 240;
    const base = M(x, 0, z, ry);
    T.add(new THREE.BoxGeometry(5.4, 0.4, 4.4), 'RockDark', at(base, 0, 0.2, 0));
    T.add(new THREE.BoxGeometry(5, 3, 4), hq ? 'IceDeep' : 'Wood', at(base, 0, 1.9, 0));
    const gable = new THREE.CylinderGeometry(1.55, 1.55, 4.9, 3).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
    T.add(gable, hq ? 'IceDeep' : 'Wood', at(base, 0, 4.17, 0, 0, 1, 1, 1.49));
    for (const s of [-1, 1]) T.add(new THREE.BoxGeometry(5.6, 0.3, 3.5), 'Snow', at(base, 0, 4.35, s * 1.05, 0, 1, 1, 1, s * 0.86));
    T.add(new THREE.BoxGeometry(1.1, 1.9, 0.14), 'WoodDark', at(base, 0, 1.35, 2.02));
    for (const s of [-1.55, 1.55]) {
      T.add(new THREE.BoxGeometry(0.95, 0.85, 0.12), hq ? 'EmitCyan' : 'EmitWindow', at(base, s, 2.2, 2.02));
      glowAt(V(s, 2.2, 2.15).applyMatrix4(base), hq ? 0x38bdf8 : 0xffc56b, 2.0);
    }
    T.add(new THREE.BoxGeometry(0.6, 1.7, 0.6), 'RockDark', at(base, 1.5, 4.9, -0.8));
    T.add(new THREE.BoxGeometry(0.75, 0.22, 0.75), 'Snow', at(base, 1.5, 5.8, -0.8));
    chimneys.push(V(1.5, 6.0, -0.8).applyMatrix4(base));
    box(x, z, 2.7, 2.2, ry);
    if (hq) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.8), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture('Coding HQ', { bg: '#0b1530', fg: '#7cd8ff', size: 110 }) }));
      sign.applyMatrix4(at(base, 0, 3.15, 2.09));
      sign.userData.outline = 0;
      root.add(sign);
    }
  }

  // leaderboard board (fills with real scores in M2/M3)
  const lbBase = M(9.5, 0, -13.5, Math.atan2(-9.5, 13.5));
  for (const s of [-1.9, 1.9]) T.add(new THREE.BoxGeometry(0.25, 3.6, 0.25), 'WoodDark', at(lbBase, s, 1.8, 0));
  T.add(new THREE.BoxGeometry(4.2, 2.8, 0.22), 'Wood', at(lbBase, 0, 2.3, 0));
  T.add(new THREE.BoxGeometry(4.5, 0.25, 0.5), 'Snow', at(lbBase, 0, 3.8, 0));
  const boardTex = textTexture(
    [
      { text: 'TOP YETIS', size: 92, y: 90, color: '#7cd8ff' },
      { text: 'Avalanche Dash', size: 54, y: 170 },
      { text: '1.  ???', size: 50, y: 260, align: 'left' },
      { text: '2.  ???', size: 50, y: 330, align: 'left' },
      { text: '3.  ???', size: 50, y: 400, align: 'left' },
      { text: 'opens soon', size: 44, y: 480, color: '#ffd27a' },
    ],
    { w: 768, h: 540, bg: '#24324f' },
  );
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 2.55), new THREE.MeshStandardMaterial({ name: 'Sign', map: boardTex }));
  board.applyMatrix4(at(lbBase, 0, 2.3, 0.12));
  board.userData.outline = 0;
  root.add(board);
  circle(9.5, -13.5, 2.3, { crown: 2.3, tall: 4 });

  // wardrobe stall
  const wbBase = M(-10.5, 0, 12.5, Math.atan2(10.5, -12.5));
  T.add(new THREE.BoxGeometry(3.4, 1.1, 1.2), 'Wood', at(wbBase, 0, 0.55, 0));
  for (const [sx, sz] of [[-1.6, -0.5], [1.6, -0.5], [-1.6, 0.6], [1.6, 0.6]]) T.add(new THREE.BoxGeometry(0.14, 2.8, 0.14), 'WoodDark', at(wbBase, sx, 1.4, sz));
  for (let i = 0; i < 6; i++) T.add(new THREE.BoxGeometry(0.62, 0.12, 1.9), i % 2 ? 'Snow' : 'Red', at(wbBase, -1.55 + i * 0.62, 2.85, 0.15, 0, 1, 1, 1, -0.25));
  const wsign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.62), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture('Wardrobe', { size: 120 }) }));
  wsign.applyMatrix4(at(wbBase, 0, 1.35, 0.62));
  wsign.userData.outline = 0;
  root.add(wsign);
  box(-10.5, 12.5, 1.8, 0.9, Math.atan2(10.5, -12.5));

  // the Lucky Igloo: a snow-block dome with a prize wheel over the door and string lights (glow at night)
  const lgBase = M(LUCKY_AT.x, 0, LUCKY_AT.z, Math.atan2(-LUCKY_AT.x, -LUCKY_AT.z));
  T.add(new THREE.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(lgBase, 0, 0, -0.4));
  for (const [h, r] of [[0.8, 2.37], [1.55, 1.97], [2.15, 1.28]]) T.add(new THREE.TorusGeometry(r, 0.045, 5, 40), 'SnowShade', at(lgBase, 0, h, -0.4, 0, 1, 1, 1, Math.PI / 2));
  T.add(new THREE.BoxGeometry(1.9, 1.5, 1.4), 'Snow', at(lgBase, 0, 0.75, 2.3));
  T.add(new THREE.SphereGeometry(0.98, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(lgBase, 0, 1.48, 2.3, 0, 1, 0.55, 0.72));
  T.add(new THREE.BoxGeometry(1.0, 1.22, 0.05), 'Ink', at(lgBase, 0, 0.61, 3.01));
  T.add(new THREE.BoxGeometry(0.16, 1.5, 0.16), 'WoodDark', at(lgBase, 0, 2.15, 1.75));
  T.add(new THREE.CylinderGeometry(0.98, 0.98, 0.14, 28).rotateX(Math.PI / 2), 'Gold', at(lgBase, 0, 3.05, 1.9));
  ['Red', 'Cyan', 'Purple', 'Gold', 'Pink', 'Ice', 'Lime', 'Orange'].forEach((mat, k) => {
    T.add(new THREE.CircleGeometry(0.84, 6, (k * Math.PI) / 4, Math.PI / 4), mat, at(lgBase, 0, 3.05, 1.98));
  });
  T.add(new THREE.SphereGeometry(0.12, 10, 8), 'Ink', at(lgBase, 0, 3.05, 2.0));
  T.add(new THREE.ConeGeometry(0.13, 0.3, 8).rotateX(Math.PI), 'Red', at(lgBase, 0, 4.12, 1.98));
  const lsign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.4), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture('Lucky Igloo', { size: 96 }) }));
  lsign.applyMatrix4(at(lgBase, 0, 1.36, 3.02));
  lsign.userData.outline = 0;
  root.add(lsign);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const p = V(Math.cos(a) * 2.36, 0.95 + 0.12 * Math.sin(a * 3), Math.sin(a) * 2.36 - 0.4).applyMatrix4(lgBase);
    T.add(new THREE.SphereGeometry(0.07, 6, 5), k % 2 ? 'EmitWarm' : 'EmitCyan', M(p.x, p.y, p.z));
    if (k % 2 === 0) glowAt(p, k % 4 ? 0x7cd8ff : 0xffbf66, 0.9);
  }
  circle(LUCKY_AT.x, LUCKY_AT.z, 2.7, { crown: 2.9, tall: 4.6 });

  // lamps along the paths (glow at night)
  for (const g of GATES) {
    const d = V(g.x, 0, g.z).normalize();
    const side = V(-d.z, 0, d.x);
    for (const t of [12.5, 19]) {
      for (const s of [-1, 1]) {
        const p = d.clone().multiplyScalar(t).addScaledVector(side, s * 2.5);
        T.add(new THREE.CylinderGeometry(0.07, 0.1, 2.8, 8), 'RockDark', M(p.x, 1.4, p.z));
        T.add(new THREE.SphereGeometry(0.24, 10, 8), 'EmitWarm', M(p.x, 2.95, p.z));
        glowAt(V(p.x, 2.95, p.z), 0xffbf66, 1.9);
        T.add(new THREE.ConeGeometry(0.3, 0.25, 8), 'RockDark', M(p.x, 3.25, p.z));
        circle(p.x, p.z, 0.25);
      }
    }
  }

  // snowbank ring marks the edge of town
  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI * 2;
    const r = WALK_RADIUS + 1.6 + rnd() * 0.8;
    T.add(new THREE.SphereGeometry(1, 10, 7), 'Snow', M(Math.cos(a) * r, 0.1, Math.sin(a) * r, rnd() * 6, 1.6 + rnd() * 0.8, 0.55 + rnd() * 0.35, 1.3 + rnd() * 0.6));
  }

  // soft snow drifts so open ground isn't flat (walk-through, no colliders)
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 12 + rnd() * 31;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const onPath = GATES.some((g) => {
      const d = V(g.x, 0, g.z).normalize();
      return x * d.x + z * d.z > 8 && Math.abs(-x * d.z + z * d.x) < 3.2;
    });
    if (onPath || colliders.some((c) => Math.hypot(c.x - x, c.z - z) < (c.type === 'b' ? 4.5 : c.r + 1.2))) continue;
    F.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', M(x, -0.02, z, rnd() * 6, 1.6 + rnd() * 2.4, 0.22 + rnd() * 0.3, 1.2 + rnd() * 1.6));
  }

  // rocks
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 15 + rnd() * 27;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (GATES.some((g) => Math.abs(Math.atan2(g.z, g.x) - Math.atan2(z, x)) < 0.22)) continue;
    const s = 0.5 + rnd() * 0.7;
    T.add(new THREE.DodecahedronGeometry(1), 'Rock', M(x, s * 0.5, z, rnd() * 6, s, s * 0.8, s));
    T.add(new THREE.DodecahedronGeometry(0.75), 'Snow', M(x, s * 1.05, z, rnd() * 6, s, s * 0.35, s));
    circle(x, z, s + 0.2, { crown: s + 0.25, tall: s * 1.3 + 0.2 });
  }

  // mountains far away
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.2;
    const r = 120 + rnd() * 30;
    const rad = 30 + rnd() * 18;
    const h = 30 + rnd() * 26; // low enough that the night aurora shows above the ridges
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    FAR.add(new THREE.ConeGeometry(rad, h, 7), 'Rock', M(x, h / 2, z, rnd() * 3));
    FAR.add(new THREE.ConeGeometry(rad * 0.42, h * 0.42, 7), 'Snow', M(x, h * 0.79 + 0.5, z, rnd() * 3));
  }

  const town = T.build();
  town.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  const flat = F.build();
  flat.traverse((o) => o.isMesh && (o.receiveShadow = true));
  root.add(town, flat, FAR.build());

  // pine forest (instanced: three draw calls for every tree)
  const trees = [];
  const nForest = quality === 'low' ? 120 : 280;
  for (let i = 0; i < nForest; i++) {
    const a = rnd() * Math.PI * 2;
    const r = WALK_RADIUS + 4 + rnd() * 32;
    trees.push([Math.cos(a) * r, Math.sin(a) * r, 0.9 + rnd() * 0.8]);
  }
  for (let i = 0; i < 40 && trees.length < nForest + 18; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 13 + rnd() * 28;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const nearGateAxis = GATES.some((g) => {
      const d = V(g.x, 0, g.z).normalize();
      const along = x * d.x + z * d.z;
      const across = Math.abs(-x * d.z + z * d.x);
      return along > 8 && across < 5.5;
    });
    const nearSomething = colliders.some((c) => Math.hypot(c.x - x, c.z - z) < (c.type === 'b' ? 5.5 : c.r + 2.5));
    if (nearGateAxis || nearSomething) continue;
    trees.push([x, z, 0.8 + rnd() * 0.5]);
    circle(x, z, 0.9);
  }
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 1.2, 7).translate(0, 0.6, 0);
  const crown = mergeGeometries([
    new THREE.ConeGeometry(1.9, 2.6, 9).translate(0, 2.4, 0).toNonIndexed(),
    new THREE.ConeGeometry(1.5, 2.2, 9).translate(0, 3.5, 0).toNonIndexed(),
    new THREE.ConeGeometry(1.05, 1.8, 9).translate(0, 4.5, 0).toNonIndexed(),
  ]);
  const caps = mergeGeometries([
    new THREE.ConeGeometry(0.72, 1.05, 9).translate(0, 5.0, 0).toNonIndexed(),
    new THREE.ConeGeometry(0.75, 0.5, 9).translate(0, 3.95, 0).toNonIndexed(),
  ]);
  const parts = [
    [trunk, 'WoodDark'],
    [crown, 'Pine'],
    [caps, 'Snow'],
  ].map(([geo, name]) => {
    const im = new THREE.InstancedMesh(geo, mat(name), trees.length);
    im.userData.outline = 0.03;
    im.name = `trees_${name}`;
    im.castShadow = true;
    im.receiveShadow = true;
    return im;
  });
  trees.forEach(([x, z, s], i) => {
    const m = M(x, 0, z, rnd() * 6, s, s * (0.9 + rnd() * 0.25), s);
    for (const p of parts) p.setMatrixAt(i, m);
  });
  root.add(...parts);

  for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].post) colliders.splice(i, 1);

  // the top of the ground at (x, z): the plaza disc and the gate paths sit a few centimetres proud of the snow
  const groundAt = (x, z) => {
    if (x * x + z * z < 10 * 10) return 0.06;
    for (const g of GATES) {
      const d = V(g.x, 0, g.z).normalize();
      const dx = x - d.x * 16;
      const dz = z - d.z * 16;
      const lx = dx * Math.cos(g.ry) - dz * Math.sin(g.ry);
      const lz = dx * Math.sin(g.ry) + dz * Math.cos(g.ry);
      if (Math.abs(lx) < 1.7 && Math.abs(lz) < 6.3) return 0.055;
    }
    return 0;
  };
  return { root, colliders, gates: GATES, portals, chimneys, glows, spawn: V(0, 0, 7), boardTex, groundAt };
}

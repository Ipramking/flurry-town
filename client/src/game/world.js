// Flurry Village, built in code (R3): the plaza in the middle (the festive tree, the champion's statue, the Lucky
// Igloo, benches and the board), lamps round the plaza and along the two ring roads, little groves, a white picket
// fence all the way round with a snow bank and an arched gate at each point of the compass, and out in the Outskirts
// the campfires with tents, the cabins and the ice-fishing huts. The igloos themselves (shops, homes, plots) are
// game/igloos.js; where everything goes is shared/village.js. The ground, the mountains and the forest beyond are
// game/terrain.js and game/forest.js. Static scenery is merged per material (few draw calls) and inked by the toon
// pipeline.
import * as THREE from 'three';
import { flakeGeometry } from './flake-shape.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './palette.js';
import { BOUND, distToRoad, heightAt } from '../../../shared/worldmap.js';
import { VILLAGE_R, GATE_HALF, GATE_ANGLES, PLAZA_R, RING_A, RING_B, SERVICES, HOMES, PLOTS, PLOT_SIZES, LAMPS, CAMPS, CABINS, FISH_HUTS, RIDGE, inGate } from '../../../shared/village.js';

export const WALK_RADIUS = BOUND; // the valley (its rim)
export { BOX_OUT } from '../../../shared/worldmap.js'; // where the world really ends: the endless ice's box (lane Q)
export const LUCKY_AT = { x: 10.5, z: 12.5 }; // the Lucky Igloo (prize wheel)

// the village's igloos with doors: ring 1's shops and services, ring 2's homes, and a few up on the Ridge
export const TOWN_IGLOOS = [...SERVICES, ...HOMES, ...RIDGE];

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
export function M(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(sx, sy, sz));
}

export class Batcher {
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
  const W = Array.from({ length: 8 }, () => new Batcher(0.014)); // the fence, in eight arcs (so off-screen ones aren't drawn)

  // cam: how big it is to the camera ({ crown, tall }); without it the camera assumes a tree (or a lamp, if thin)
  const circle = (x, z, r, cam = null) => colliders.push({ type: 'c', x, z, r, ...(cam ?? {}) });
  const box = (x, z, hw, hd, ry) => colliders.push({ type: 'b', x, z, hw, hd, ry });
  const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));
  const details = []; // signs: each its own draw, so hidden when too far to read (main.js)
  const signMesh = (text, w, h, matrix, opts = {}) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(text, opts) }));
    s.applyMatrix4(matrix);
    s.userData.outline = 0;
    details.push({ mesh: s, x: s.position.x, z: s.position.z, far: w > 3 ? 120 : 45 });
    return s;
  };

  const chimneys = [];
  const glows = []; // [x, y, z, colour, size in metres] for the halo sprites
  const glowAt = (v, hex, s) => glows.push([v.x, v.y, v.z, hex, s]);

  // the plaza: a packed-snow disc with a ring of darker paving at its edge
  F.add(new THREE.CylinderGeometry(PLAZA_R, PLAZA_R, 0.06, 72), 'SnowShade', M(0, 0.03, 0));
  F.add(new THREE.RingGeometry(PLAZA_R - 1.2, PLAZA_R, 72).rotateX(-Math.PI / 2), 'Frost', M(0, 0.065, 0));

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
  circle(-4.4, -16.4, 1.3, { crown: 1.4, tall: 4.2 });
  // the snowman townsfolk's home posts: they keep trees and drifts off the spot while the town is laid out, then
  // go (the snowmen wander now, and their bodies are colliders that move with them: world/snowmen.js)
  for (const [x, z] of [[7.6, 6.9], [-9.3, -2.4], [-24.85, -10.55], [-5.6, 16.5]]) circle(x, z, 0.9, { post: true });
  // benches: round the tree, and in pairs round the plaza's edge
  const bench = (x, z, ry) => {
    const base = M(x, 0, z, ry);
    T.add(new THREE.BoxGeometry(2.2, 0.16, 0.6), 'Wood', at(base, 0, 0.55, 0));
    T.add(new THREE.BoxGeometry(2.2, 0.5, 0.12), 'Wood', at(base, 0, 0.9, -0.3));
    for (const s of [-0.9, 0.9]) T.add(new THREE.BoxGeometry(0.14, 0.5, 0.5), 'WoodDark', at(base, s, 0.25, 0));
    box(x, z, 1.15, 0.4, ry);
  };
  for (const a of [0.55, 2.1, 3.7, 5.3]) bench(Math.cos(a) * 8.2, Math.sin(a) * 8.2, Math.atan2(-Math.cos(a), -Math.sin(a)));
  for (const d of [30, 60, 120, 150, 210, 240, 300, 330]) {
    const a = (d * Math.PI) / 180;
    bench(Math.cos(a) * 21.5, Math.sin(a) * 21.5, Math.atan2(-Math.cos(a), -Math.sin(a)));
  }

  // a packed path from each home's door to the Market Ring, and from each plot to the Igloo Ring
  const frontPath = (site, from, to) => {
    const a = Math.atan2(site.z, site.x);
    const mid = (from + to) / 2;
    F.add(new THREE.BoxGeometry(2.4, 0.04, to - from), 'SnowShade', M(Math.cos(a) * mid, 0.02, Math.sin(a) * mid, Math.atan2(Math.cos(a), Math.sin(a))));
  };
  for (const h of HOMES) frontPath(h, RING_A + 3, Math.hypot(h.x, h.z) - 4.44);
  for (const p of PLOTS) frontPath(p, RING_B + 3, Math.hypot(p.x, p.z) - 4.44 * PLOT_SIZES[p.size].scale);

  // every igloo and plot keeps the drifts, rocks and trees off its spot while the town is laid out
  for (const ig of TOWN_IGLOOS) circle(ig.x, ig.z, 4.5 * (ig.scale ?? 1) + 3.5, { post: true });
  for (const p of PLOTS) circle(p.x, p.z, 4.5 * PLOT_SIZES[p.size].scale + 3.5, { post: true });

  // leaderboard board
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

  // the Lucky Igloo: a snow-block dome with a prize wheel over the door and string lights (glow at night)
  const lgBase = M(LUCKY_AT.x, 0, LUCKY_AT.z, Math.atan2(-LUCKY_AT.x, -LUCKY_AT.z));
  T.add(new THREE.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(lgBase, 0, 0, -0.4));
  for (const [h, r] of [[0.8, 2.37], [1.55, 1.97], [2.15, 1.28]]) T.add(new THREE.TorusGeometry(r, 0.045, 5, 40), 'SnowShade', at(lgBase, 0, h, -0.4, 0, 1, 1, 1, Math.PI / 2));
  T.add(new THREE.BoxGeometry(1.9, 1.5, 1.4), 'Snow', at(lgBase, 0, 0.75, 2.3));
  T.add(new THREE.SphereGeometry(0.98, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(lgBase, 0, 1.48, 2.3, 0, 1, 0.55, 0.72));
  T.add(new THREE.BoxGeometry(1.0, 1.22, 0.05), 'Ink', at(lgBase, 0, 0.61, 3.01));
  T.add(new THREE.BoxGeometry(0.16, 1.5, 0.16), 'WoodDark', at(lgBase, 0, 2.15, 1.75));
  T.add(new THREE.CylinderGeometry(0.98, 0.98, 0.14, 28).rotateX(Math.PI / 2), 'Gold', at(lgBase, 0, 3.05, 1.9));
  ['Red', 'Cyan', 'Purple', 'Gold', 'Pink', 'Ice', 'Lime', 'Orange'].forEach((m, k) => {
    T.add(new THREE.CircleGeometry(0.84, 6, (k * Math.PI) / 4, Math.PI / 4), m, at(lgBase, 0, 3.05, 1.98));
  });
  T.add(new THREE.SphereGeometry(0.12, 10, 8), 'Ink', at(lgBase, 0, 3.05, 2.0));
  T.add(new THREE.ConeGeometry(0.13, 0.3, 8).rotateX(Math.PI), 'Red', at(lgBase, 0, 4.12, 1.98));
  root.add(signMesh('Lucky Igloo', 1.8, 0.4, at(lgBase, 0, 1.36, 3.02), { size: 96 }));
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    const p = V(Math.cos(a) * 2.36, 0.95 + 0.12 * Math.sin(a * 3), Math.sin(a) * 2.36 - 0.4).applyMatrix4(lgBase);
    T.add(new THREE.SphereGeometry(0.07, 6, 5), k % 2 ? 'EmitWarm' : 'EmitCyan', M(p.x, p.y, p.z));
    if (k % 2 === 0) glowAt(p, k % 4 ? 0x7cd8ff : 0xffbf66, 0.9);
  }
  circle(LUCKY_AT.x, LUCKY_AT.z, 2.7, { crown: 2.9, tall: 4.6 });

  // lamps round the plaza and along the ring roads (glow at night)
  const lamp = (x, z, tall = 2.8) => {
    T.add(new THREE.CylinderGeometry(0.07, 0.1, tall, 8), 'RockDark', M(x, tall / 2, z));
    T.add(new THREE.SphereGeometry(0.24, 10, 8), 'EmitWarm', M(x, tall + 0.15, z));
    glowAt(V(x, tall + 0.15, z), 0xffbf66, 1.9);
    T.add(new THREE.ConeGeometry(0.3, 0.25, 8), 'RockDark', M(x, tall + 0.45, z));
    circle(x, z, 0.25);
  };
  for (const [x, z] of LAMPS) lamp(x, z);

  // ---- the fence: white pickets between posts, two rails, a snow bank along the outside; gates at the compass points
  const STEP = 2.4 / VILLAGE_R; // a post every 2.4 m
  const gateGap = (a) => GATE_ANGLES.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) * VILLAGE_R < GATE_HALF + 0.9);
  for (let a = 0; a < Math.PI * 2 - STEP / 2; a += STEP) {
    if (gateGap(a) || gateGap(a + STEP)) continue;
    const B = W[Math.floor((a / (Math.PI * 2)) * 8) % 8];
    const x0 = Math.cos(a) * VILLAGE_R;
    const z0 = Math.sin(a) * VILLAGE_R;
    B.add(new THREE.BoxGeometry(0.16, 1.35, 0.16), 'Snow', M(x0, 0.67, z0, -a));
    B.add(new THREE.ConeGeometry(0.13, 0.16, 4), 'Snow', M(x0, 1.43, z0, Math.PI / 4));
    const mid = a + STEP / 2;
    const xm = Math.cos(mid) * VILLAGE_R;
    const zm = Math.sin(mid) * VILLAGE_R;
    const ry = -mid - Math.PI / 2; // along the fence
    for (const y of [0.36, 0.88]) B.add(new THREE.BoxGeometry(2.4, 0.08, 0.05), 'Frost', M(xm, y, zm, ry));
    for (let k = 1; k < 6; k++) {
      const t = a + (STEP * k) / 6;
      const x = Math.cos(t) * (VILLAGE_R + 0.06);
      const z = Math.sin(t) * (VILLAGE_R + 0.06);
      B.add(new THREE.BoxGeometry(0.13, 1.0, 0.04), 'Frost', M(x, 0.5, z, ry));
      B.add(new THREE.ConeGeometry(0.092, 0.13, 4), 'Frost', M(x, 1.06, z, ry + Math.PI / 4));
    }
  }
  // the snow bank outside it, one arc between each pair of gates
  for (let g = 0; g < 4; g++) {
    const a0 = GATE_ANGLES[g] + (GATE_HALF + 1.2) / VILLAGE_R;
    const a1 = GATE_ANGLES[g] + Math.PI / 2 - (GATE_HALF + 1.2) / VILLAGE_R;
    const pts = Array.from({ length: 33 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 32;
      return V(Math.cos(a) * (VILLAGE_R + 1.3), 0, Math.sin(a) * (VILLAGE_R + 1.3));
    });
    const bank = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.75, 6, false).scale(1, 0.42, 1);
    W[(g * 2 + 1) % 8].add(bank, 'Snow', null);
  }
  colliders.push({ type: 'ring', r: VILLAGE_R, w: 0.4, gates: GATE_ANGLES, gateHalf: GATE_HALF });
  // the gates: ice-block pillars with lamps, a low snow arch with the village's name, and a signpost outside
  const WHERE = [
    ['The Ridge', 'Ridge Road'],
    ['Frozen Lake', 'Ice fishing huts'],
    ['Pine Woods', 'Campfire Flats'],
    ['Mount Frosty', 'Sled runs'],
  ];
  GATE_ANGLES.forEach((g, i) => {
    const base = M(Math.cos(g) * VILLAGE_R, 0, Math.sin(g) * VILLAGE_R, -g - Math.PI / 2); // local x along the fence
    for (const s of [-1, 1]) {
      const px = s * (GATE_HALF + 0.55);
      for (let k = 0; k < 3; k++) T.add(new THREE.BoxGeometry(1.25 - k * 0.08, 1.35, 1.25 - k * 0.08), k % 2 ? 'Glacier' : 'Frost', at(base, px, 0.68 + k * 1.36, 0, k * 0.1));
      T.add(new THREE.BoxGeometry(1.4, 0.3, 1.4), 'Snow', at(base, px, 4.25, 0));
      T.add(new THREE.SphereGeometry(0.3, 10, 8), 'EmitWarm', at(base, px, 4.7, 0));
      glowAt(V(px, 4.7, 0).applyMatrix4(base), 0xffbf66, 2.4);
      const p = V(px, 0, 0).applyMatrix4(base);
      circle(p.x, p.z, 0.8, { crown: 0.9, tall: 5 });
    }
    T.add(new THREE.TorusGeometry(GATE_HALF + 0.55, 0.32, 8, 28, Math.PI).scale(1, 0.42, 1), 'Snow', at(base, 0, 4.1, 0));
    T.add(new THREE.BoxGeometry(5.2, 0.95, 0.22), 'Wood', at(base, 0, 5.15, 0));
    for (const face of [0, Math.PI]) root.add(signMesh('Flurry Village', 5.0, 0.85, at(base, 0, 5.15, face ? -0.12 : 0.12, face), { size: 104 }));
    // a signpost just outside: where this road goes
    const out = M(Math.cos(g) * (VILLAGE_R + 7), 0, Math.sin(g) * (VILLAGE_R + 7), -g - Math.PI / 2);
    const post = at(out, GATE_HALF + 2.2, 0, 0);
    T.add(new THREE.BoxGeometry(0.18, 2.8, 0.18), 'WoodDark', at(post, 0, 1.4, 0));
    WHERE[i].forEach((text, k) => {
      T.add(new THREE.BoxGeometry(1.9, 0.38, 0.08), 'Wood', at(post, 0, 2.3 - k * 0.5, 0));
      for (const face of [0, Math.PI]) root.add(signMesh(text, 1.8, 0.34, at(post, 0, 2.3 - k * 0.5, face ? -0.05 : 0.05, face), { size: 84, w: 768, h: 160 }));
    });
    const pp = V(0, 0, 0).applyMatrix4(post);
    circle(pp.x, pp.z, 0.3);
  });

  // ---- the Outskirts: campfires with tents round them, cabins in the woods, ice-fishing huts on the lake.
  // Each is its own little group, shown only when you're near enough to see it (main.js: outskirts)
  const outskirts = [];
  const spot = (x, z, build) => {
    const B = new Batcher(0.025);
    const y = heightAt(x, z);
    build(B, M(x, y, z), y);
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    root.add(g);
    outskirts.push({ group: g, x, z });
  };
  const TENTS = ['Orange', 'Teal', 'Red', 'Gold', 'Purple'];
  CAMPS.forEach(([cx, cz, tents], ci) => {
    spot(cx, cz, (B, base, y) => {
      // the fire's ring of stones and crossed logs (its flames, embers, kettle and woodpile: game/campfires.js)
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        B.add(new THREE.DodecahedronGeometry(0.22), 'Rock', at(base, Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85, a));
      }
      for (const r of [0.4, -0.4]) B.add(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6), 'WoodDark', at(base, 0, 0.15, 0, r, 1, 1, 1, Math.PI / 2));
      circle(cx, cz, 1.0, { crown: 1.0, tall: 1.2 });
      // logs to sit on
      for (const a of [0.4, 2.4, 4.3]) {
        const lx = Math.cos(a) * 2.6;
        const lz = Math.sin(a) * 2.6;
        B.add(new THREE.CylinderGeometry(0.26, 0.26, 1.7, 8), 'Wood', at(base, lx, 0.26, lz, -a, 1, 1, 1, 0, Math.PI / 2));
        circle(cx + lx, cz + lz, 0.6);
      }
      // tents: an A-frame of canvas with a dark doorway, guy ropes' pegs
      for (let k = 0; k < tents; k++) {
        const a = 1.4 + (k * Math.PI * 2) / tents + ci;
        const tx = Math.cos(a) * 6;
        const tz = Math.sin(a) * 6;
        const tb = at(base, tx, 0, tz, Math.atan2(-tx, -tz));
        const color = TENTS[(ci + k) % TENTS.length];
        for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(0.06, 2.3, 2.6), color, at(tb, s * 0.78, 0.95, 0, 0, 1, 1, 1, 0, s * 0.6));
        B.add(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), 'WoodDark', at(tb, 0, 1.92, 0, 0, 1, 1, 1, Math.PI / 2));
        B.add(new THREE.CircleGeometry(0.55, 3), 'Ink', at(tb, 0, 0.62, 1.28, 0, 1, 1.25, 1, 0, Math.PI / 2));
        circle(cx + tx, cz + tz, 1.6, { crown: 1.7, tall: 2.2 });
      }
    });
  });
  CABINS.forEach(([cx, cz, face, who]) => {
    spot(cx, cz, (B, base0) => {
      const base = base0.clone().multiply(M(0, 0, 0, face));
      B.add(new THREE.BoxGeometry(4.6, 2.6, 3.8), 'Wood', at(base, 0, 1.3, 0));
      // snowed in: drifts against the walls (the door, front right, stays clear)
      for (const [lx, lz, sx, sz] of [[-1.5, 2.05, 0.9, 0.6], [-1.2, -2.05, 1.4, 0.7], [1.2, -2.05, 1.4, 0.7], [-2.45, 0, 0.7, 2], [2.45, 0, 0.7, 2]]) {
        B.add(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(base, lx, -0.05, lz, 0, sx, 0.45, sz));
      }
      for (let k = 0; k < 6; k++) B.add(new THREE.CylinderGeometry(0.13, 0.13, 4.7, 6), 'WoodDark', at(base, 0, 0.25 + k * 0.42, 1.92, 0, 1, 1, 1, 0, Math.PI / 2));
      for (const s of [-1, 1]) {
        B.add(new THREE.BoxGeometry(5.2, 0.16, 2.6), 'WoodDark', at(base, 0, 3.25, s * 1.05, 0, 1, 1, 1, s * 0.62));
        B.add(new THREE.BoxGeometry(5.3, 0.14, 2.6), 'Snow', at(base, 0, 3.36, s * 1.08, 0, 1, 1, 1, s * 0.62));
      }
      B.add(new THREE.BoxGeometry(0.9, 1.7, 0.08), 'WoodDark', at(base, 0.8, 0.85, 1.94));
      B.add(new THREE.BoxGeometry(0.7, 0.6, 0.06), 'EmitWindow', at(base, -1.2, 1.5, 1.94));
      B.add(new THREE.BoxGeometry(0.5, 1.6, 0.5), 'Rock', at(base, 1.7, 3.6, -0.6));
      chimneys.push(V(1.7, 4.5, -0.6).applyMatrix4(base));
      glowAt(V(-1.2, 1.5, 2.2).applyMatrix4(base), 0xffc56b, 2.2);
      box(cx, cz, 2.4, 2.0, face);
      root.add(signMesh(who, 2.2, 0.4, at(base, -0.6, 2.35, 1.95), { size: 76, w: 1024, h: 180 }));
    });
  });
  FISH_HUTS.forEach(([hx, hz], k) => {
    spot(hx, hz, (B, base0) => {
      const base = base0.clone().multiply(M(0, 0, 0, Math.atan2(115 - hx, 150 - hz) + Math.PI));
      B.add(new THREE.BoxGeometry(2.2, 2.0, 2.2), k % 2 ? 'Red' : 'Wood', at(base, 0, 1.0, 0));
      B.add(new THREE.BoxGeometry(2.6, 0.14, 2.6), 'Snow', at(base, 0, 2.1, 0, 0, 1, 1, 1, 0.18));
      B.add(new THREE.BoxGeometry(0.75, 1.5, 0.06), 'WoodDark', at(base, 0, 0.75, 1.12));
      B.add(new THREE.CylinderGeometry(0.4, 0.4, 0.03, 14), 'IceDeep', at(base, 1.8, 0.02, 0.6));
      B.add(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 4), 'WoodDark', at(base, 1.5, 0.55, 0.6, 0, 1, 1, 1, 0, -0.6));
      box(hx, hz, 1.15, 1.15, 0);
    });
  });

  // ---- soft snow drifts so open ground isn't flat (walk-through, no colliders); a few rocks; little groves
  const clear = (x, z, pad) => distToRoad(x, z) > pad && Math.hypot(x, z) > PLAZA_R + 1.5 && Math.hypot(x, z) < VILLAGE_R - 4 && !inGate(x, z);
  const free = (x, z, extra) => !colliders.some((c) => c.type !== 'ring' && Math.hypot(c.x - x, c.z - z) < (c.type === 'b' ? 4.5 : c.r + extra));
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    const r = PLAZA_R + 2 + rnd() * (VILLAGE_R - PLAZA_R - 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, 2) || !free(x, z, 1.2)) continue;
    F.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', M(x, -0.02, z, rnd() * 6, 1.6 + rnd() * 2.4, 0.22 + rnd() * 0.3, 1.2 + rnd() * 1.6));
  }
  for (let i = 0; i < 24; i++) {
    const a = rnd() * Math.PI * 2;
    const r = PLAZA_R + 4 + rnd() * (VILLAGE_R - PLAZA_R - 10);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, 3) || !free(x, z, 1.5)) continue;
    const s = 0.5 + rnd() * 0.7;
    T.add(new THREE.DodecahedronGeometry(1), 'Rock', M(x, s * 0.5, z, rnd() * 6, s, s * 0.8, s));
    T.add(new THREE.DodecahedronGeometry(0.75), 'Snow', M(x, s * 1.05, z, rnd() * 6, s, s * 0.35, s));
    circle(x, z, s + 0.2, { crown: s + 0.25, tall: s * 1.3 + 0.2 });
  }

  const town = T.build();
  town.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  const flat = F.build();
  flat.traverse((o) => o.isMesh && (o.receiveShadow = true));
  root.add(town, flat);
  for (const B of W) {
    if (!B.parts.size) continue;
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = false, o.receiveShadow = true));
    root.add(g);
  }

  // pines inside the village, in little groves between the houses (instanced: three draw calls); the forest
  // beyond the fence is game/forest.js
  const trees = [];
  for (let i = 0; i < 400 && trees.length < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const r = PLAZA_R + 3 + rnd() * (VILLAGE_R - PLAZA_R - 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (!clear(x, z, 4.5) || !free(x, z, 2.5)) continue;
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

  // the top of the ground at (x, z): the plaza disc sits a few centimetres proud of the snow
  const groundAt = (x, z) => (x * x + z * z < PLAZA_R * PLAZA_R ? 0.06 : 0);
  void quality;
  return { root, colliders, chimneys, glows, spawn: V(0, 0, 7), boardTex, groundAt, outskirts, details };
}

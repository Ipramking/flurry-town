// Frostbite Rink on the Frozen Lake (GTA pass, lane N1). Where everything goes is shared/lake.js.
// - The rink: an oval of fresh ice with painted lines and a yeti-paw centre circle, low boards round it (a gap west and
//   east to skate in).
// - Round it:
//   - the stands on the east shore;
//   - the judges' table by the east gate;
//   - a scoreboard over the north end;
//   - four floodlights (they glow at night);
//   - the skate rental hut and a cocoa cart.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { Batcher, M, textTexture } from './world.js';
import { mat } from './palette.js';
import { RINK, RINK_GATES, STANDS, JUDGES, SCOREBOARD, RENTAL, COCOA_CART, FLOODLIGHTS } from '../../../shared/lake.js';
import { LAKE } from '../../../shared/worldmap.js';

const ICE_TOP = LAKE.y + 0.03; // the rink's ice sits just on the lake's
const BOARD_H = 1.05;

// the rink's markings: a centre line, two blue lines, the centre circle with a yeti's paw, four dots
function rinkTexture() {
  const W = 512;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f8ff';
  g.fillRect(0, 0, W, H);
  // a faint sheen of skate marks
  g.strokeStyle = 'rgba(160,190,225,0.18)';
  g.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    g.beginPath();
    const x = (i * 97) % W;
    g.arc(x, (i * 211) % H, 60 + (i % 5) * 30, 0.3, 2.4);
    g.stroke();
  }
  g.fillStyle = '#d9453d';
  g.fillRect(0, H / 2 - 7, W, 14);
  g.fillStyle = '#2f6bd1';
  for (const y of [H * 0.32, H * 0.68]) g.fillRect(0, y - 6, W, 12);
  g.strokeStyle = '#2f6bd1';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(W / 2, H / 2, 110, 0, Math.PI * 2);
  g.stroke();
  // the paw: a pad and four toes
  g.fillStyle = '#8fb5e0';
  g.beginPath();
  g.ellipse(W / 2, H / 2 + 22, 44, 38, 0, 0, Math.PI * 2);
  g.fill();
  for (const [dx, dy] of [[-48, -30], [-18, -58], [18, -58], [48, -30]]) {
    g.beginPath();
    g.ellipse(W / 2 + dx, H / 2 + dy, 15, 19, dx * 0.01, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#d9453d';
  for (const [x, y] of [[W * 0.27, H * 0.2], [W * 0.73, H * 0.2], [W * 0.27, H * 0.8], [W * 0.73, H * 0.8]]) {
    g.beginPath();
    g.arc(x, y, 12, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Rink {
  constructor(scene, groundAt) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.root = new THREE.Group();
    this.root.name = 'Rink';
    this.colliders = [];
    this.glows = [];
    const B = new Batcher(0.025);
    this.buildIce();
    this.buildBoards(B);
    this.buildStands(B);
    this.buildJudges(B);
    this.buildScoreboard(B);
    this.buildLights(B);
    this.buildHut(B);
    this.buildCart(B);
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    this.root.add(g);
    applyToon(this.root);
    scene.add(this.root);
  }

  // the rink's own ice: an oval with its markings, just on the lake's
  buildIce() {
    const geo = new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      uv.setXY(i, (x + 1) / 2, (z + 1) / 2);
      p.setXYZ(i, x * RINK.a, 0, z * RINK.b);
    }
    const ice = new THREE.Mesh(geo, mat('Snow', { map: rinkTexture() }));
    ice.position.set(RINK.x, ICE_TOP, RINK.z);
    ice.receiveShadow = true;
    ice.userData.outline = 0;
    this.root.add(ice);
  }

  // the boards: short white walls round the oval, a blue rail on top; gaps at the gates
  buildBoards(B) {
    const N = 56;
    const pt = (t) => [RINK.x + Math.cos(t) * RINK.a, RINK.z + Math.sin(t) * RINK.b];
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2;
      const t1 = ((i + 1) / N) * Math.PI * 2;
      const [x0, z0] = pt(t0);
      const [x1, z1] = pt(t1);
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (RINK_GATES.some((gt) => Math.abs(gt.x - mx) < 3 && Math.abs(gt.z - mz) < gt.half + 0.3)) continue;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.05;
      const ry = Math.atan2(x1 - x0, z1 - z0);
      B.add(new THREE.BoxGeometry(0.16, BOARD_H, len), 'Snow', M(mx, ICE_TOP + BOARD_H / 2, mz, ry));
      B.add(new THREE.BoxGeometry(0.22, 0.12, len), 'Jersey', M(mx, ICE_TOP + BOARD_H + 0.04, mz, ry));
      B.add(new THREE.BoxGeometry(0.17, 0.16, len), 'Red', M(mx, ICE_TOP + 0.1, mz, ry));
      this.colliders.push({ type: 'b', x: mx, z: mz, hw: 0.12, hd: len / 2, ry, tall: BOARD_H });
    }
  }

  // the stands: four rising rows of benches on the east shore, facing the rink
  buildStands(B) {
    const s = STANDS;
    const y = this.groundAt(s.x, s.z);
    const base = M(s.x, y, s.z, s.ry);
    const at = (x, yy, z) => base.clone().multiply(M(x, yy, z));
    for (let r = 0; r < s.rows; r++) {
      const zz = -r * 1.3; // further back, higher up
      const hh = 0.5 + r * 0.6;
      B.add(new THREE.BoxGeometry(s.w, hh, 1.2), 'WoodDark', at(0, hh / 2, zz));
      B.add(new THREE.BoxGeometry(s.w, 0.12, 0.8), r % 2 ? 'Red' : 'Jersey', at(0, hh + 0.06, zz + 0.15));
    }
    for (const sx of [-1, 1]) B.add(new THREE.BoxGeometry(0.3, 3.4, 0.3), 'WoodDark', at(sx * (s.w / 2 + 0.2), 1.7, -s.rows * 1.3 + 0.6));
    B.add(new THREE.BoxGeometry(s.w + 0.8, 0.2, 1.4), 'Wood', at(0, 3.4, -s.rows * 1.3 + 0.6));
    this.colliders.push({ type: 'b', x: s.x - Math.sin(s.ry) * 2, z: s.z - Math.cos(s.ry) * 2, hw: s.w / 2, hd: 2.8, ry: s.ry, tall: 3 });
  }

  // the judges' table: three chairs, three score cards (generous, strict, all about style)
  buildJudges(B) {
    const j = JUDGES;
    const base = M(j.x, ICE_TOP, j.z, j.ry);
    const at = (x, y, z, ry = 0) => base.clone().multiply(M(x, y, z, ry));
    B.add(new THREE.BoxGeometry(4.2, 0.12, 1.1), 'Wood', at(0, 0.95, 0));
    for (const sx of [-1.9, 1.9]) B.add(new THREE.BoxGeometry(0.12, 0.95, 0.9), 'WoodDark', at(sx, 0.47, 0));
    B.add(new THREE.BoxGeometry(4.2, 0.7, 0.06), 'Jersey', at(0, 0.6, 0.52));
    for (let k = -1; k <= 1; k++) {
      B.add(new THREE.BoxGeometry(0.6, 0.08, 0.6), 'Red', at(k * 1.3, 0.55, -0.9));
      B.add(new THREE.BoxGeometry(0.6, 0.7, 0.08), 'WoodDark', at(k * 1.3, 0.9, -1.18));
      B.add(new THREE.BoxGeometry(0.42, 0.32, 0.03), 'Snow', at(k * 1.3, 1.25, 0.1, Math.PI));
    }
    this.colliders.push({ type: 'b', x: j.x, z: j.z, hw: 2.2, hd: 1.4, ry: j.ry, tall: 1.2 });
  }

  // the scoreboard over the north end: two posts and a big board
  buildScoreboard(B) {
    const s = SCOREBOARD;
    const y = ICE_TOP;
    for (const sx of [-3.4, 3.4]) {
      B.add(new THREE.BoxGeometry(0.35, 6.2, 0.35), 'WoodDark', M(s.x + sx, y + 3.1, s.z));
      this.colliders.push({ type: 'c', x: s.x + sx, z: s.z, r: 0.3, tall: 6.2 });
    }
    B.add(new THREE.BoxGeometry(7.6, 2.8, 0.3), 'Wood', M(s.x, y + 6.4, s.z));
    this.boardTex = textTexture([{ text: 'FROSTBITE RINK', size: 92, y: 90, color: '#7cd8ff' }, { text: 'skate · the Frost Cup · Ice Brawl', size: 54, y: 190, color: '#ffd27a' }], { w: 1024, h: 300, bg: '#24324f' });
    for (const face of [0, Math.PI]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.5), new THREE.MeshStandardMaterial({ name: 'Sign', map: this.boardTex }));
      m.applyMatrix4(M(s.x, y + 6.4, s.z + (face ? -0.16 : 0.16), face));
      m.userData.outline = 0;
      this.root.add(m);
    }
  }

  // floodlights at the rink's corners (their lamps glow at night)
  buildLights(B) {
    for (const [x, z] of FLOODLIGHTS) {
      const y = ICE_TOP;
      B.add(new THREE.CylinderGeometry(0.14, 0.2, 9, 8), 'RockDark', M(x, y + 4.5, z));
      B.add(new THREE.BoxGeometry(1.6, 0.5, 0.5), 'RockDark', M(x, y + 9.1, z, Math.atan2(150 - z, 135 - x)));
      B.add(new THREE.BoxGeometry(1.4, 0.36, 0.08), 'EmitWarm', M(x, y + 9.0, z, Math.atan2(150 - z, 135 - x)).multiply(M(0, 0, 0.27)));
      this.glows.push([x, y + 9, z, 0xfff2cc, 4.2]);
      this.colliders.push({ type: 'c', x, z, r: 0.25, tall: 9 });
    }
  }

  // the skate rental hut: a little cabin with a counter in its open front
  buildHut(B) {
    const h = RENTAL;
    const y = this.groundAt(h.x, h.z);
    const base = M(h.x, y, h.z, h.ry);
    const at = (x, yy, z, rx = 0) => base.clone().multiply(M(x, yy, z, 0, 1, 1, 1, rx));
    B.add(new THREE.BoxGeometry(4, 2.6, 3), 'Wood', at(0, 1.3, -0.3));
    B.add(new THREE.BoxGeometry(3.2, 1.2, 0.1), 'Ink', at(0, 1.65, 1.21));
    B.add(new THREE.BoxGeometry(4.2, 0.12, 0.7), 'WoodDark', at(0, 1.05, 1.35));
    for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(4.6, 0.16, 2.0), 'Snow', at(0, 3.0, s * 0.85, s * 0.45));
    for (let k = 0; k < 4; k++) B.add(new THREE.BoxGeometry(0.12, 0.3, 0.5), ['Red', 'Jersey', 'Gold', 'Teal'][k], at(-1.3 + k * 0.85, 1.28, 1.35));
    this.colliders.push({ type: 'b', x: h.x, z: h.z, hw: 2.1, hd: 1.9, ry: h.ry, tall: 2.6 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.55), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture([{ text: 'Skates', size: 110, y: 64 }], { w: 512, h: 128, bg: '#24324f' }) }));
    sign.applyMatrix4(base.clone().multiply(M(0, 2.45, 1.23)));
    sign.userData.outline = 0;
    this.root.add(sign);
  }

  // the cocoa cart: a box on wheels, a striped canopy, mugs on top
  buildCart(B) {
    const c = COCOA_CART;
    const y = this.groundAt(c.x, c.z);
    const base = M(c.x, y, c.z, c.ry);
    const at = (x, yy, z, rx = 0, rz = 0) => base.clone().multiply(M(x, yy, z, 0, 1, 1, 1, rx, rz));
    B.add(new THREE.BoxGeometry(2.2, 0.9, 1.1), 'Red', at(0, 0.85, 0));
    for (const s of [-0.8, 0.8]) B.add(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12), 'RockDark', at(s, 0.32, 0.6, Math.PI / 2));
    for (const s of [-1, 1]) for (const t of [-1, 1]) B.add(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), 'WoodDark', at(s * 1.0, 2.0, t * 0.45));
    for (let k = 0; k < 4; k++) B.add(new THREE.BoxGeometry(0.55, 0.08, 1.3), k % 2 ? 'Snow' : 'Red', at(-0.825 + k * 0.55, 2.72, 0, 0, 0));
    for (let k = 0; k < 3; k++) B.add(new THREE.CylinderGeometry(0.1, 0.08, 0.2, 8), 'Orange', at(-0.6 + k * 0.6, 1.4, 0.2));
    this.colliders.push({ type: 'b', x: c.x, z: c.z, hw: 1.2, hd: 0.8, ry: c.ry, tall: 1.4 });
  }
}

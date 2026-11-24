// The frozen sea and the endless ice (GTA pass, lane Q). Past the valley's rim the land runs down to a shore
// (shared/worldmap.js SHORE) and a sheet of sea ice stretches away to the horizon.
//
// The box: out past BOX_IN you're in it. Cross BOX_OUT and you (your ride, the camera) are quietly moved back
// BOX_SHIFT towards the land. You don't see it happen, because:
// - the ice's pattern repeats every 40 m;
// - the things on it (pressure ridges, drifts, floes, seals, now and then a frozen ship or an old fishing hut) are laid
//   out on the ice's own map, which moves with you;
// - the fog closes in out there, so the land, which doesn't move, is never in sight to give it away.
// How far out you are keeps counting; turn round and the box lets you back out the same way, one shift at a time.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { SHORE, ICE_Y, BOX_IN, BOX_OUT, BOX_SHIFT, edgeOf } from '../../../shared/worldmap.js';

const TILE = 40; // the sheet's pattern repeats every 40 m (BOX_SHIFT is a whole number of them)
const SHEET_IN = 360; // the sheet starts under the beach (the land hides it until the shore)
const SHEET_OUT = 1500; // far past anything you can see from inside the box
const CELL = 50; // things on the ice: at most one group per 50 m square of the ice's own map
const SEE = 300; // laid out this far round you
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// a stable 0..1 for a cell of the ice's map
function hash(i, j, salt = 0) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// the sheet's look: pale blue-white, speckled, a few long faint cracks and wind-blown snow, tiling seamlessly
function iceTexture() {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = '#e4eef9';
  g.fillRect(0, 0, N, N);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // (everything drawn nine times, shifted by the tile, so the edges match)
  const wrap = (draw) => {
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) draw(ox, oy);
  };
  for (let i = 0; i < 260; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const r = 2 + rnd() * 10;
    const a = 0.05 + rnd() * 0.08;
    wrap((ox, oy) => {
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.beginPath();
      g.ellipse(x + ox, y + oy, r * 2.4, r, 0.4, 0, Math.PI * 2);
      g.fill();
    });
  }
  for (let i = 0; i < 9; i++) {
    let x = rnd() * N;
    let y = rnd() * N;
    const pts = [[x, y]];
    let a = rnd() * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      a += (rnd() - 0.5) * 1.1;
      x += Math.cos(a) * 26;
      y += Math.sin(a) * 26;
      pts.push([x, y]);
    }
    wrap((ox, oy) => {
      g.strokeStyle = 'rgba(122,160,204,0.45)';
      g.lineWidth = 1.6;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.stroke();
    });
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Ice {
  constructor(scene) {
    this.scene = scene;
    this.depth = 0; // shifts taken out
    this.off = { x: 0, z: 0 }; // the ice's own map = the world + off
    this.root = new THREE.Group();
    this.root.name = 'FrozenSea';
    scene.add(this.root);
    // the sheet: four slabs round the land square, from under the beach to far past the fog
    const tex = iceTexture();
    const sheetMat = mat('Snow', { map: tex });
    const slab = (x0, x1, z0, z1) => {
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
      geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      // the pattern by where it is in the world (so a shift of BOX_SHIFT lands on the same pattern)
      const p = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
      const m = new THREE.Mesh(geo, sheetMat);
      m.position.y = ICE_Y;
      m.receiveShadow = true;
      m.userData.outline = 0;
      this.root.add(m);
      return m;
    };
    const A = SHEET_IN;
    const B = SHEET_OUT;
    this.sheet = [slab(-B, B, -B, -A), slab(-B, B, A, B), slab(-B, -A, -A, A), slab(A, B, -A, A)];
    // things on the ice, drawn in batches: blocks of ice (pressure ridges), drifts, floes, seals
    const inst = (geo, name, n, outline = 0.03) => {
      const m = new THREE.InstancedMesh(geo, mat(name), n);
      m.count = 0;
      m.frustumCulled = false;
      m.userData.outline = outline;
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    this.blocks = inst(new THREE.BoxGeometry(1, 1, 1), 'Ice', 700);
    this.drifts = inst(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', 400, 0.02);
    this.floes = inst(new THREE.CylinderGeometry(1, 1.04, 1, 18), 'Ice', 160, 0.02);
    this.seals = inst(new THREE.SphereGeometry(1, 14, 10), 'Rock', 260);
    this.wreck = this.buildWreck();
    this.hut = this.buildHut();
    applyToon(this.root);
    // (after the toon pass: the sheet wins over the beach where they meet, so the shoreline doesn't flicker)
    for (const m of this.sheet) {
      m.material.polygonOffset = true;
      m.material.polygonOffsetFactor = -1;
      m.material.polygonOffsetUnits = -1;
      m.frustumCulled = true;
    }
    this.colliderList = [];
    this.cellAt = null;
    this.dirty = true;
    this.M = new THREE.Matrix4();
    this.Q = new THREE.Quaternion();
    this.E = new THREE.Euler();
    this.V = new THREE.Vector3();
    this.S = new THREE.Vector3();
  }

  // a ship frozen into the ice: a tilted hull, a broken mast, snow on the deck
  buildWreck() {
    const g = new THREE.Group();
    const add = (geo, name, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat(name));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.userData.outline = 0.04;
      m.castShadow = true;
      g.add(m);
    };
    add(new THREE.BoxGeometry(4.2, 2.4, 13), 'WoodDark', 0, 0.6, 0, 0.08, 0, 0.16);
    add(new THREE.ConeGeometry(2.1, 3.6, 4, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), 'WoodDark', 0, 0.6, 8.2, 0.08, 0, 0.16);
    add(new THREE.BoxGeometry(3.9, 0.2, 12.4), 'Snow', 0.2, 1.85, 0, 0.08, 0, 0.16);
    add(new THREE.CylinderGeometry(0.22, 0.26, 8, 8), 'Wood', 0.5, 5.2, -1.5, 0.08, 0, 0.32);
    add(new THREE.CylinderGeometry(0.16, 0.18, 3.2, 8), 'Wood', -0.4, 2.8, -1.4, 0.4, 0, 1.6);
    add(new THREE.BoxGeometry(5.2, 0.9, 14.5), 'Ice', 0, -0.2, 0.5);
    g.visible = false;
    this.root.add(g);
    return g;
  }

  // an old fishing hut out on the ice: four walls, a slanted roof, a hole by the door with a line in it
  buildHut() {
    const g = new THREE.Group();
    const add = (geo, name, x, y, z, rx = 0, ry = 0, rz = 0, outline = 0.04) => {
      const m = new THREE.Mesh(geo, mat(name));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.userData.outline = outline;
      m.castShadow = true;
      g.add(m);
    };
    add(new THREE.BoxGeometry(3.2, 2.4, 3.6), 'Wood', 0, 1.2, 0);
    add(new THREE.BoxGeometry(3.7, 0.18, 4.1), 'WoodDark', 0, 2.6, 0, 0.18);
    add(new THREE.BoxGeometry(3.7, 0.12, 4.1), 'Snow', 0, 2.72, 0, 0.18);
    add(new THREE.BoxGeometry(0.9, 1.8, 0.08), 'WoodDark', 0.6, 0.9, 1.82);
    add(new THREE.CircleGeometry(0.45, 18).rotateX(-Math.PI / 2), 'Ink', -0.8, 0.03, 2.6, 0, 0, 0, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), 'WoodDark', -0.8, 0.8, 2.6, 0, 0, 0.5, 0);
    g.visible = false;
    this.root.add(g);
    return g;
  }

  // how far out on the ice you are (m from the shore, counting the box's shifts)
  distanceOut(x, z) {
    return Math.max(0, edgeOf(x, z) - SHORE) + this.depth * BOX_SHIFT;
  }

  // the box: if you've crossed its outer edge (or, heading back, its inner edge), the shift to apply to you, your
  // ride and the camera, as { dx, dz }; else null
  check(x, z) {
    const onX = Math.abs(x) >= Math.abs(z);
    const c = onX ? x : z;
    const s = Math.sign(c) || 1;
    let d = 0;
    if (Math.abs(c) > BOX_OUT) {
      d = -s * BOX_SHIFT;
      this.depth++;
    } else if (Math.abs(c) < BOX_IN && this.depth > 0 && edgeOf(x, z) < BOX_IN) {
      d = s * BOX_SHIFT;
      this.depth--;
    } else return null;
    const shift = onX ? { dx: d, dz: 0 } : { dx: 0, dz: d };
    // the ice's own map stays put under you: everything out here moves with you
    this.off.x -= shift.dx;
    this.off.z -= shift.dz;
    this.dirty = true;
    return shift;
  }

  // what you can bump into near (x, z): blocks of the ridges, seals, the wreck, the hut
  colliders(x, z) {
    return this.colliderList.filter((c) => Math.abs(c.x - x) < 10 && Math.abs(c.z - z) < 10);
  }

  // every frame: the fog (thick far out), and the things on the ice round you (laid out again when you move a cell)
  update(px, pz, dayNight) {
    const e = edgeOf(px, pz);
    if (dayNight) dayNight.seaFog = this.depth > 0 ? 1 : smooth(470, 640, e);
    this.root.visible = e > SHORE - 140 || this.depth > 0;
    if (!this.root.visible) return;
    const vx = px + this.off.x;
    const vz = pz + this.off.z;
    const ci = Math.floor(vx / CELL);
    const cj = Math.floor(vz / CELL);
    const key = `${ci},${cj}`;
    if (key === this.cellAt && !this.dirty) return;
    this.cellAt = key;
    this.dirty = false;
    this.layout(ci, cj);
  }

  layout(ci, cj) {
    const R = Math.ceil(SEE / CELL);
    const counts = { blocks: 0, drifts: 0, floes: 0, seals: 0 };
    this.colliderList = [];
    let wreck = null;
    let hut = null;
    const put = (m, key, x, y, z, ry, sx, sy, sz, rx = 0, rz = 0) => {
      if (counts[key] >= m.instanceMatrix.count) return;
      this.E.set(rx, ry, rz);
      this.Q.setFromEuler(this.E);
      this.M.compose(this.V.set(x, y, z), this.Q, this.S.set(sx, sy, sz));
      m.setMatrixAt(counts[key]++, this.M);
    };
    for (let j = cj - R; j <= cj + R; j++) {
      for (let i = ci - R; i <= ci + R; i++) {
        const r = hash(i, j);
        if (r > 0.34) continue;
        // where it is in the world (the ice's map, less the shifts)
        const x = (i + 0.2 + hash(i, j, 1) * 0.6) * CELL - this.off.x;
        const z = (j + 0.2 + hash(i, j, 2) * 0.6) * CELL - this.off.z;
        if (edgeOf(x, z) < SHORE + 25) continue; // (not on the beach)
        const a = hash(i, j, 3) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        if (r < 0.11) {
          // a pressure ridge: a jagged line of tipped-up ice blocks
          const n = 6 + Math.floor(hash(i, j, 4) * 5);
          for (let k = 0; k < n; k++) {
            const t = (k - n / 2) * 1.7;
            const h = 0.8 + hash(i, j, 10 + k) * 1.6;
            const bx = x + ca * t;
            const bz = z - sa * t;
            put(this.blocks, 'blocks', bx, ICE_Y + h * 0.35, bz, a + hash(i, j, 30 + k) * 0.6, 1.4 + hash(i, j, 50 + k), h, 1.2, (hash(i, j, 70 + k) - 0.5) * 0.7, (hash(i, j, 90 + k) - 0.5) * 0.7);
            this.colliderList.push({ type: 'c', x: bx, z: bz, r: 0.85 });
          }
        } else if (r < 0.22) {
          // snowdrifts
          for (let k = 0; k < 3; k++) put(this.drifts, 'drifts', x + (hash(i, j, 20 + k) - 0.5) * 9, ICE_Y - 0.05, z + (hash(i, j, 40 + k) - 0.5) * 9, a, 2 + hash(i, j, 60 + k) * 3, 0.45 + hash(i, j, 80 + k) * 0.6, 1.4 + hash(i, j, 99 + k) * 2);
        } else if (r < 0.29) {
          // a floe: a raised slab of older ice
          put(this.floes, 'floes', x, ICE_Y + 0.05, z, a, 5 + hash(i, j, 5) * 5, 0.22, 4 + hash(i, j, 6) * 4);
        } else if (r < 0.325) {
          // seals, dozing on the ice
          const n = 2 + Math.floor(hash(i, j, 7) * 3);
          for (let k = 0; k < n; k++) {
            const sx = x + (hash(i, j, 110 + k) - 0.5) * 8;
            const sz = z + (hash(i, j, 130 + k) - 0.5) * 8;
            const sr = hash(i, j, 150 + k) * Math.PI * 2;
            put(this.seals, 'seals', sx, ICE_Y + 0.32, sz, sr, 0.62, 0.36, 1.25);
            put(this.seals, 'seals', sx + Math.sin(sr) * 1.05, ICE_Y + 0.42, sz + Math.cos(sr) * 1.05, sr, 0.36, 0.33, 0.38); // the head
            this.colliderList.push({ type: 'c', x: sx, z: sz, r: 0.9 });
          }
        } else if (r < 0.333) {
          if (!wreck || Math.hypot(x, z) < Math.hypot(wreck.x, wreck.z)) wreck = { x, z, a };
        } else if (!hut) hut = { x, z, a };
      }
    }
    for (const [key, m] of Object.entries({ blocks: this.blocks, drifts: this.drifts, floes: this.floes, seals: this.seals })) {
      m.count = counts[key];
      m.instanceMatrix.needsUpdate = true;
      // (its ink outline is a child sharing the instances: it draws as many)
      for (const c of m.children) if (c.isInstancedMesh) c.count = counts[key];
    }
    for (const [g, at, r] of [[this.wreck, wreck, 7.5], [this.hut, hut, 2.6]]) {
      g.visible = !!at;
      if (!at) continue;
      g.position.set(at.x, ICE_Y, at.z);
      g.rotation.y = at.a;
      this.colliderList.push({ type: 'c', x: at.x, z: at.z, r });
    }
  }
}

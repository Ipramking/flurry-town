// Igloos, the houses of Flurry Town (owner, 2026-11-22: "we are talking about igloos"). Built in code: a dome of
// ice blocks (rows and staggered joints), a tall arched entrance tunnel a 2.3 m yeti can walk into, a wooden door,
// a round glowing window, a chimney, a porch lamp, and a mailbox with the owner's name on the townsfolk's homes.
// Shops get a striped awning and a sign; some are bigger (the Games Hall, the Town Hall). The plots for players to
// buy (ring 3 of Flurry Village) are empty lots for now: stakes, a rope and a for-sale board. GTA-style detail: igloos are grouped in 128 m squares, each with a full version
// (outlined, every block joint) and a plain dome for far away, swapped by distance.
import * as THREE from 'three';
import { Batcher, M, textTexture } from './world.js';
import { applyToon } from '../toon.js';
import { heightAt, HALF } from '../../../shared/worldmap.js';
import { PLOTS, PLOT_SIZES } from '../../../shared/village.js';

const TAU = Math.PI * 2;
const SQUARE = 128;
const NEAR_IN = 140;
const NEAR_OUT = 165;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));

const R = 4.5; // dome radius
const SQUASH = 0.92; // dome height = R * SQUASH
const TR = 1.5; // tunnel half width
const TH = 1.85; // tunnel arch stretch: height = TR * TH (2.8 m outside, 2.5 m inside: a yeti fits)
const TL = 3.2; // tunnel length
const FRONT = R * 0.82 + TL; // where the door is (local +z)

// radius of the dome at height h
const ringAt = (h) => R * Math.sqrt(Math.max(0, 1 - (h / (R * SQUASH)) ** 2));

function tunnel(len, r, seg, open = false) {
  // an arch over z in [-len/2, len/2], taller than wide
  return new THREE.CylinderGeometry(r, r, len, seg, 1, open, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, TH, 1);
}

// turn a surface inside out (its faces and normals point the other way): the inside of the tunnel
function inside(g) {
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

// the full igloo, door facing local +z
function near(B, base, o) {
  const blocks = o.blocks ?? 'Snow';
  B.add(new THREE.SphereGeometry(R, 22, 9, 0, TAU, 0, Math.PI / 2).scale(1, SQUASH, 1), blocks, base);
  B.add(new THREE.SphereGeometry(1, 14, 3, 0, TAU, 0, Math.PI / 2).scale(R * 1.2, 0.4, R * 1.2), 'Snow', at(base, 0, -0.08, 0));
  // block rows and staggered joints (the joints only where the wall is still steep)
  const rows = [0.24, 0.48, 0.7, 0.87].map((f) => f * R * SQUASH);
  rows.forEach((h) => B.add(new THREE.TorusGeometry(ringAt(h), 0.045, 3, 32), 'SnowShade', at(base, 0, h, 0, 0, 1, 1, 1, Math.PI / 2)));
  [0, ...rows.slice(0, 2)].forEach((h0, i) => {
    const h1 = rows[i];
    const mid = (h0 + h1) / 2;
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = ((k + (i % 2) * 0.5) / n) * TAU;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42) continue; // the tunnel covers these
      const rr = ringAt(mid) + 0.005;
      B.add(new THREE.BoxGeometry(0.05, h1 - h0 - 0.05, 0.06), 'SnowShade', at(base, Math.cos(a) * rr, mid, Math.sin(a) * rr, -a + Math.PI / 2));
    }
  });
  // the entrance tunnel: open at the front, walls inside, a packed floor, an arch rim at the mouth, and at the far
  // end (where it meets the dome) a wall with the door in it
  const tz = R * 0.82 + TL / 2 - 0.3;
  B.add(tunnel(TL + 0.6, TR, 16, true), blocks, at(base, 0, 0, tz));
  B.add(inside(tunnel(TL + 0.6, TR - 0.16, 16, true)), 'SnowShade', at(base, 0, 0, tz));
  B.add(new THREE.BoxGeometry(2 * (TR - 0.16), 0.06, TL + 0.6), 'SnowShade', at(base, 0, 0.03, tz));
  B.add(new THREE.TorusGeometry(TR - 0.08, 0.12, 6, 20, Math.PI).scale(1, TH, 1), 'SnowShade', at(base, 0, 0, FRONT + 0.02));
  const back = R * 0.82 - 0.2;
  B.add(new THREE.CircleGeometry(TR - 0.1, 20, 0, Math.PI).scale(1, TH, 1), 'SnowShade', at(base, 0, 0, back));
  B.add(new THREE.BoxGeometry(1.1, 2.05, 0.12), o.door ?? 'WoodDark', at(base, 0, 1.03, back + 0.07));
  B.add(new THREE.SphereGeometry(0.07, 8, 6), 'Gold', at(base, 0.36, 1.0, back + 0.15));
  // a round window on the side, glowing at night
  const wa = 0.95;
  const wh = R * SQUASH * 0.45;
  const wr = ringAt(wh);
  const wp = V(Math.sin(wa) * wr, wh, Math.cos(wa) * wr);
  const wn = V(wp.x / R ** 2, wp.y / (R * SQUASH) ** 2, wp.z / R ** 2).normalize();
  const wm = new THREE.Matrix4().lookAt(V(0, 0, 0), wn.clone().negate(), V(0, 1, 0)).setPosition(wp.clone().addScaledVector(wn, 0.03));
  B.add(new THREE.CircleGeometry(0.5, 18), 'EmitWindow', base.clone().multiply(wm));
  B.add(new THREE.TorusGeometry(0.52, 0.07, 5, 20), 'WoodDark', base.clone().multiply(wm));
  o.glows?.push([...V(wp.x, wp.y, wp.z).addScaledVector(wn, 0.3).applyMatrix4(base).toArray(), 0xffc56b, 2.4]);
  // chimney at the back
  B.add(new THREE.CylinderGeometry(0.22, 0.26, 1.2, 8), 'RockDark', at(base, 0, R * SQUASH * 0.82, -R * 0.42));
  B.add(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 8), 'Snow', at(base, 0, R * SQUASH * 0.82 + 0.62, -R * 0.42));
  o.chimneys?.push(V(0, R * SQUASH * 0.82 + 0.8, -R * 0.42).applyMatrix4(base));
  // a porch lamp beside the door
  B.add(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), 'RockDark', at(base, TR + 0.55, 1.1, FRONT + 0.3));
  B.add(new THREE.SphereGeometry(0.2, 10, 8), 'EmitWarm', at(base, TR + 0.55, 2.3, FRONT + 0.3));
  o.glows?.push([...V(TR + 0.55, 2.3, FRONT + 0.3).applyMatrix4(base).toArray(), 0xffbf66, 1.6]);
  // a mailbox on plots, an awning on shops
  if (o.mailbox) {
    B.add(new THREE.BoxGeometry(0.1, 1.1, 0.1), 'WoodDark', at(base, -TR - 1.1, 0.55, FRONT + 1.2));
    B.add(new THREE.BoxGeometry(0.42, 0.34, 0.55), 'Red', at(base, -TR - 1.1, 1.25, FRONT + 1.2));
    if (o.owner && o.plates) {
      // the owner's name on a little board under the mailbox, facing the road
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.32), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(o.owner, { size: 120, w: 512, h: 128 }) }));
      plate.applyMatrix4(at(base, -TR - 1.1, 0.82, FRONT + 1.26));
      plate.userData.outline = 0;
      o.plates.push(plate);
    }
  }
  if (o.awning) {
    for (let i = 0; i < 6; i++) B.add(new THREE.BoxGeometry(0.62, 0.1, 1.6), i % 2 ? 'Snow' : o.awning, at(base, -1.55 + i * 0.62, 2.95, FRONT + 0.55, 0, 1, 1, 1, -0.32));
  }
}

// a plot for sale: corner stakes with a rope between them, and a board at the front saying what it is and costs
function lot(B, base, p, signs, colliders) {
  const h = R * p.size.scale + 1.2; // half the lot's width
  const c = [[-h, -h], [h, -h], [h, h], [-h, h]];
  c.forEach(([x, z], i) => {
    B.add(new THREE.BoxGeometry(0.14, 0.9, 0.14), 'WoodDark', at(base, x, 0.45, z));
    const [x2, z2] = c[(i + 1) % 4];
    if (i === 2) {
      // the front: a gap in the rope by the board
      B.add(new THREE.BoxGeometry(h * 0.6, 0.04, 0.04), 'Red', at(base, x + (x2 - x) * 0.2, 0.75, z + (z2 - z) * 0.2));
      B.add(new THREE.BoxGeometry(h * 0.6, 0.04, 0.04), 'Red', at(base, x + (x2 - x) * 0.8, 0.75, z + (z2 - z) * 0.8));
    } else {
      const len = Math.hypot(x2 - x, z2 - z);
      B.add(new THREE.BoxGeometry(x === x2 ? 0.04 : len, 0.04, z === z2 ? 0.04 : len), 'Red', at(base, (x + x2) / 2, 0.75, (z + z2) / 2));
    }
  });
  // the board on two legs, at the front edge
  for (const s of [-0.7, 0.7]) B.add(new THREE.BoxGeometry(0.1, 1.6, 0.1), 'WoodDark', at(base, s, 0.8, h + 0.3));
  B.add(new THREE.BoxGeometry(1.8, 1.0, 0.08), 'Wood', at(base, 0, 1.45, h + 0.3));
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.9),
    new THREE.MeshStandardMaterial({
      name: 'Sign',
      map: textTexture(
        [
          { text: `Plot ${p.id}`, size: 110, y: 75 },
          { text: `${p.size.name} igloo`, size: 70, y: 165 },
          { text: `${p.size.price.toLocaleString('en-US')} Flakes`, size: 70, y: 245, color: '#ffd27a' },
          { text: 'Igloo Estates', size: 48, y: 312, color: '#7cd8ff' },
        ],
        { w: 640, h: 340, bg: '#24324f' },
      ),
    }),
  );
  board.applyMatrix4(at(base, 0, 1.45, h + 0.35));
  board.userData.outline = 0;
  signs.push(board);
  p.boardMesh = board; // taken down when the plot is sold
  const bp = V(0, 0, h + 0.3).applyMatrix4(base);
  colliders.push({ type: 'b', x: bp.x, z: bp.z, hw: 0.95, hd: 0.12, ry: p.ry });
}

// the far version: a plain dome and tunnel, no outline
function far(B, base, o) {
  B.add(new THREE.SphereGeometry(R, 12, 5, 0, TAU, 0, Math.PI / 2).scale(1, SQUASH, 1), o.blocks ?? 'Snow', base);
  B.add(tunnel(TL + 0.6, TR, 6), o.blocks ?? 'Snow', at(base, 0, 0, R * 0.82 + TL / 2 - 0.3));
}

export class Igloos {
  // extra: Old Town's igloos ([{ x, z, ry, blocks, sign }])
  constructor(extra = [], { none = false } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Igloos';
    this.colliders = [];
    this.nearIn = NEAR_IN;
    this.nearOut = NEAR_OUT;
    this.chimneys = [];
    this.glows = [];
    this.signs = [];
    this.details = []; // signs, name plates and for-sale boards: each its own draw, so hidden when too far to read
    const all = extra.map((e) => ({ ...e, kind: e.kind ?? 'town' }));
    this.list = all;
    // plots for sale: lots, not igloos (yet)
    this.lots = none ? [] : PLOTS.map((p) => ({ ...p, kind: 'lot', size: PLOT_SIZES[p.size] }));
    const squares = new Map();
    for (const ig of [...all, ...this.lots]) {
      const key = `${Math.floor((ig.x + HALF) / SQUARE)},${Math.floor((ig.z + HALF) / SQUARE)}`;
      if (!squares.has(key)) squares.set(key, []);
      squares.get(key).push(ig);
    }
    this.squares = [];
    for (const [key, list] of squares) {
      const [cx, cz] = key.split(',').map(Number);
      const N = new Batcher(0.025);
      const F = new Batcher(0);
      const signs = [];
      for (const ig of list) {
        const y = ig.y ?? heightAt(ig.x, ig.z) - 0.15;
        if (ig.kind === 'lot') {
          lot(N, M(ig.x, y + 0.15, ig.z, ig.ry), ig, signs, this.colliders);
          continue;
        }
        const k = ig.scale ?? 1;
        const base = M(ig.x, y, ig.z, ig.ry, k);
        near(N, base, { ...ig, chimneys: this.chimneys, glows: this.glows, plates: signs });
        ig.door = V(0, 0, R * 0.82 + 0.75).applyMatrix4(base); // where you stand to knock
        far(F, base, ig);
        // a dome you can't walk through, and the tunnel's walls (its doorway stays open for interiors later)
        this.colliders.push({ type: 'c', x: ig.x, z: ig.z, r: R * 0.97 * k, top: y + R * SQUASH * k });
        for (const s of [-1, 1]) {
          const p = V(s * (TR + 0.05), 0, R * 0.82 + TL / 2 - 0.3).applyMatrix4(base);
          this.colliders.push({ type: 'b', x: p.x, z: p.z, hw: 0.25 * k, hd: (TL / 2 + 0.3) * k, ry: ig.ry });
        }
        if (ig.sign) {
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.62), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(ig.sign, { size: ig.sign.length > 9 ? 96 : 118 }) }));
          sign.applyMatrix4(at(base, 0, TR * TH + 0.55, FRONT + 0.1));
          sign.userData.outline = 0;
          signs.push(sign);
        }
      }
      const nearG = N.build();
      if (signs.length) nearG.add(...signs);
      for (const m of signs) {
        m.updateMatrixWorld(true);
        const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
        this.details.push({ mesh: m, x: p.x, z: p.z, far: m.geometry.parameters.width > 2 ? 70 : 42 });
      }
      nearG.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
      const farG = F.build();
      farG.visible = false;
      this.group.add(nearG, farG);
      this.squares.push({ x0: -HALF + cx * SQUARE, z0: -HALF + cz * SQUARE, near: nearG, far: farG, isNear: true });
    }
  }

  // the igloo whose door you're standing at, if any
  doorNear(p, reach = 1.8) {
    for (const ig of this.list) if (ig.door && Math.hypot(p.x - ig.door.x, p.z - ig.door.z) < reach) return ig;
    return null;
  }

  // the homes players have bought (Igloo Estates): [[plot id, owner's name, is it yours]]. Each sold plot gets its
  // igloo (its size), inside its roped-off yard; the for-sale board comes down. Returns the new colliders.
  setHomes(rows) {
    this.homes ??= new Map();
    const added = [];
    for (const [id, name, mine] of rows ?? []) {
      const lot = this.lots.find((l) => l.id === id);
      if (!lot) continue;
      const had = this.homes.get(id);
      if (had) {
        Object.assign(had.ig, { owner: name, mine, title: mine ? 'Your igloo' : `${name}'s igloo` });
        continue;
      }
      const k = lot.size.scale;
      const ig = { x: lot.x, z: lot.z, ry: lot.ry, id, kind: 'home', key: `plot:${id}`, scale: k, size: lot.size, owner: name, mine, title: mine ? 'Your igloo' : `${name}'s igloo`, room: 'own', mailbox: true, rug: 'Purple', blanket: 'Gold' };
      const y = heightAt(ig.x, ig.z) - 0.15;
      const base = M(ig.x, y, ig.z, ig.ry, k);
      const N = new Batcher(0.025);
      const F = new Batcher(0);
      const plates = [];
      near(N, base, { ...ig, chimneys: this.chimneys, glows: this.glows, plates });
      far(F, base, ig);
      ig.door = V(0, 0, R * 0.82 + 0.75).applyMatrix4(base);
      const cols = [{ type: 'c', x: ig.x, z: ig.z, r: R * 0.97 * k, top: y + R * SQUASH * k }];
      for (const s of [-1, 1]) {
        const p = V(s * (TR + 0.05), 0, R * 0.82 + TL / 2 - 0.3).applyMatrix4(base);
        cols.push({ type: 'b', x: p.x, z: p.z, hw: 0.25 * k, hd: (TL / 2 + 0.3) * k, ry: ig.ry });
      }
      this.colliders.push(...cols);
      added.push(...cols);
      const nearG = N.build();
      if (plates.length) nearG.add(...plates);
      nearG.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
      const farG = F.build();
      farG.visible = false;
      applyToon(nearG);
      applyToon(farG);
      this.group.add(nearG, farG);
      this.homes.set(id, { ig, near: nearG, far: farG, isNear: true });
      this.list.push(ig);
      // the for-sale board comes down
      if (lot.boardMesh) {
        lot.boardMesh.visible = false;
        const d = this.details.find((q) => q.mesh === lot.boardMesh);
        if (d) d.off = true;
      }
    }
    return added;
  }

  update(camPos) {
    for (const h of this.homes?.values() ?? []) {
      const d = Math.hypot(h.ig.x - camPos.x, h.ig.z - camPos.z);
      const want = h.isNear ? d < this.nearOut : d < this.nearIn;
      if (want === h.isNear) continue;
      h.isNear = want;
      h.near.visible = want;
      h.far.visible = !want;
    }
    for (const s of this.squares) {
      const dx = Math.max(s.x0 - camPos.x, 0, camPos.x - (s.x0 + SQUARE));
      const dz = Math.max(s.z0 - camPos.z, 0, camPos.z - (s.z0 + SQUARE));
      const d = Math.hypot(dx, dz);
      const want = s.isNear ? d < this.nearOut : d < this.nearIn;
      if (want === s.isNear) continue;
      s.isNear = want;
      s.near.visible = want;
      s.far.visible = !want;
    }
  }
}

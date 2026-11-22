// Pine trees across the open world, placed by district: thick in Pine Woods, a belt round Old Town, scattered
// over Igloo Hills, climbing Mount Frosty to a tree line; never on a road or the lake, and sparse where the
// districts will build. GTA-style detail: the trees near you are full pines with ink outlines (three draw calls),
// everything further off is one cheap cone with a snow cap (one draw call), swapped as you move.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOUND, LAKE, TOWN_R, MOUNTAIN, heightAt, distToRoad, districtAt } from '../../../shared/worldmap.js';
import { CAMPS, CABINS, FISH_HUTS, RIDGE } from '../../../shared/village.js';
import { onRuns } from '../../../shared/mountain.js';
import { BANDIT_CAMPS, WOLF_DENS, ROGUE_FIELDS, BRUTE_CAVE } from '../../../shared/wilds.js';

// clearings round everything built in the Outskirts: [x, z, radius]
const CLEAR = [...[...BANDIT_CAMPS, ...WOLF_DENS, ...ROGUE_FIELDS, ...BRUTE_CAVE].map(([x, z]) => [x, z, 13]), ...CAMPS.map(([x, z]) => [x, z, 11]), ...CABINS.map(([x, z]) => [x, z, 8]), ...FISH_HUTS.map(([x, z]) => [x, z, 4]), ...RIDGE.map((p) => [p.x, p.z, 11])];
import { mat } from './palette.js';

const NEAR_R = 85; // full trees within this distance
const NEAR_MAX = 700;
const REBUILD = 18; // re-sort which trees are near after moving this far

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// how likely a tree is here (0..1)
function density(x, z, y) {
  const r0 = Math.hypot(x, z);
  if (r0 < TOWN_R + 3) return 0; // inside the fence the village keeps its own few trees (world.js)
  if (CLEAR.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return 0;
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 5) return 0;
  if (distToRoad(x, z) < 3) return 0;
  const d = districtAt(x, z);
  let p = 0.16;
  if (r0 < TOWN_R + 28) p = 0.42; // a pine belt round the fence
  if (d?.id === 'woods') p = 0.8;
  else if (d?.id === 'hills' || d?.id === 'camps') p = 0.08; // open ground round the Ridge and the camps
  else if (z < MOUNTAIN.foot && Math.abs(x - MOUNTAIN.x) < MOUNTAIN.edge) {
    p = y > 130 ? 0.02 : y > 90 ? 0.12 : 0.34; // the tree line
    if (onRuns(x, z)) p = 0; // the ski runs, the lift and the huts are kept clear
    else if (onRuns(x, z, 10)) p *= 1.6; // trees line the runs
  }
  return p;
}

export class Forest {
  constructor() {
    const rand = rng(23);
    this.trees = [];
    const STEP = 7;
    for (let z = -BOUND; z <= BOUND; z += STEP) {
      for (let x = -BOUND; x <= BOUND; x += STEP) {
        const px = x + (rand() - 0.5) * STEP * 0.9;
        const pz = z + (rand() - 0.5) * STEP * 0.9;
        const y = heightAt(px, pz);
        if (rand() > density(px, pz, y)) continue;
        this.trees.push({ x: px, z: pz, y: y - 0.15, s: 0.8 + rand() * 0.75, ry: rand() * 6.28, sy: 0.9 + rand() * 0.3 });
      }
    }
    const n = this.trees.length;
    this.group = new THREE.Group();
    this.group.name = 'Forest';

    // far: one cone with a snow cap, coloured per vertex (one draw call, no outline)
    const cone = new THREE.ConeGeometry(1.8, 5.0, 6).translate(0, 2.9, 0).toNonIndexed();
    const cap = new THREE.ConeGeometry(0.85, 1.3, 6).translate(0, 4.75, 0).toNonIndexed();
    const tint = (g, hex) => {
      const c = new THREE.Color(hex);
      const a = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      g.deleteAttribute('uv');
      return g;
    };
    const farGeo = mergeGeometries([tint(cone, 0x2f6e60), tint(cap, 0xeef4fc)]);
    this.far = new THREE.InstancedMesh(farGeo, mat('TreeFar', { vertexColors: true }), n);
    this.far.name = 'forest_far';
    this.far.userData.outline = 0;

    // near: the full pine (trunk, three tiers, snow caps), outlined and casting shadows
    const trunk = new THREE.CylinderGeometry(0.25, 0.35, 1.2, 7).translate(0, 0.6, 0);
    const crown = mergeGeometries([
      new THREE.ConeGeometry(1.9, 2.6, 9).translate(0, 2.4, 0).toNonIndexed(),
      new THREE.ConeGeometry(1.5, 2.2, 9).translate(0, 3.5, 0).toNonIndexed(),
      new THREE.ConeGeometry(1.05, 1.8, 9).translate(0, 4.5, 0).toNonIndexed(),
    ]);
    const caps = mergeGeometries([new THREE.ConeGeometry(0.72, 1.05, 9).translate(0, 5.0, 0).toNonIndexed(), new THREE.ConeGeometry(0.75, 0.5, 9).translate(0, 3.95, 0).toNonIndexed()]);
    this.near = [
      [trunk, 'WoodDark'],
      [crown, 'Pine'],
      [caps, 'Snow'],
    ].map(([geo, name]) => {
      const im = new THREE.InstancedMesh(geo, mat(name), NEAR_MAX);
      im.name = `forest_${name}`;
      im.userData.outline = 0.03;
      im.castShadow = true;
      im.receiveShadow = true;
      im.count = 0;
      return im;
    });
    this.group.add(this.far, ...this.near);

    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
    this.p = new THREE.Vector3();
    this.sc = new THREE.Vector3();
    this.isNear = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.far.setMatrixAt(i, this.matrix(this.trees[i]));
    this.at = null;
    this.nearR = NEAR_R;
    this.nearMax = NEAR_MAX;
  }

  // the Low graphics setting: full trees only close by
  setDetail(low) {
    this.nearR = low ? 50 : NEAR_R;
    this.nearMax = low ? 260 : NEAR_MAX;
    this.at = null; // re-sort next frame
  }

  matrix(t, hide = false) {
    this.q.setFromAxisAngle(this.up, t.ry);
    return this.m.compose(this.p.set(t.x, t.y, t.z), this.q, hide ? this.sc.set(0, 0, 0) : this.sc.set(t.s, t.s * t.sy, t.s));
  }


  update(camPos) {
    if (this.at && Math.hypot(camPos.x - this.at.x, camPos.z - this.at.z) < REBUILD) return;
    this.at = { x: camPos.x, z: camPos.z };
    const list = [];
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      const d = Math.hypot(t.x - camPos.x, t.z - camPos.z);
      if (d < this.nearR) list.push([d, i]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const keep = new Uint8Array(this.trees.length);
    const count = Math.min(this.nearMax, list.length);
    for (let k = 0; k < count; k++) {
      const i = list[k][1];
      keep[i] = 1;
      const m = this.matrix(this.trees[i]);
      for (const im of this.near) im.setMatrixAt(k, m);
    }
    for (const im of this.near) {
      im.count = count;
      im.instanceMatrix.needsUpdate = true;
    }
    // the far cones step aside where a full tree stands, and come back where one left
    let changed = false;
    for (let i = 0; i < this.trees.length; i++) {
      if (keep[i] === this.isNear[i]) continue;
      this.far.setMatrixAt(i, this.matrix(this.trees[i], !!keep[i]));
      changed = true;
    }
    this.isNear = keep;
    if (changed) this.far.instanceMatrix.needsUpdate = true;
  }

  // trunks within reach of (x, z), as colliders for the player
  colliders(x, z, out) {
    out.length = 0;
    for (const t of this.trees) {
      if (Math.abs(t.x - x) < 6 && Math.abs(t.z - z) < 6) out.push({ type: 'c', x: t.x, z: t.z, r: 0.45 * t.s });
    }
    return out;
  }
}

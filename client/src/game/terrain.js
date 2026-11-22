// The open world's ground (Phase 2): the shared height map (shared/worldmap.js) cut into 128 m squares. Each square
// has a detailed mesh (2 m grid) for when you're near and a simple one (8 m grid) for far away, swapped as you move
// (GTA-style: far looks simple, close looks real), with skirts under the edges so the swap never opens a crack.
// Snow on top, packed snow on the roads, rock showing through on steep slopes; the Frozen Lake is a sheet of ice.
import * as THREE from 'three';
import { HALF, LAKE, heightAt, roadAt } from '../../../shared/worldmap.js';
import { mat } from './palette.js';

const CHUNK = 128;
const N = Math.round((HALF * 2) / CHUNK); // chunks per side
const NEAR_IN = 110; // switch to the detailed mesh inside this distance (m) ...
const NEAR_OUT = 135; // ... and back to the simple one beyond this

const SNOW = new THREE.Color(0xeef4fc);
const ROAD = new THREE.Color(0xbfd0e6);
const ROCK = new THREE.Color(0x7a88a6);

// slope from the height map itself, so neighbouring squares light the same along their shared edge
function normalAt(x, z, e, out) {
  const hx = heightAt(x + e, z) - heightAt(x - e, z);
  const hz = heightAt(x, z + e) - heightAt(x, z - e);
  return out.set(-hx, 2 * e, -hz).normalize();
}

function chunkGeometry(cx, cz, seg) {
  const step = CHUNK / seg;
  const x0 = -HALF + cx * CHUNK;
  const z0 = -HALF + cz * CHUNK;
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const vert = (x, z, y) => {
    pos.push(x, y, z);
    normalAt(x, z, step * 0.5, n);
    nor.push(n.x, n.y, n.z);
    // snow, packed road, rock on the steep bits
    c.copy(SNOW).lerp(ROAD, roadAt(x, z) * 0.85);
    const steep = Math.min(1, Math.max(0, (0.86 - n.y) / 0.16));
    c.lerp(ROCK, steep * 0.75);
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  for (let j = 0; j <= seg; j++) {
    for (let i = 0; i <= seg; i++) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      vert(x, z, heightAt(x, z));
    }
  }
  const at = (i, j) => j * (seg + 1) + i;
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const d = at(i, j + 1);
      const e = at(i + 1, j + 1);
      idx.push(a, d, b, b, d, e);
    }
  }
  // skirts: a curtain hanging under every edge hides any gap next to a square at the other detail level
  const edge = (list) => {
    for (let k = 0; k < list.length - 1; k++) {
      const [ai, bi] = [list[k], list[k + 1]];
      const ax = pos[ai * 3];
      const az = pos[ai * 3 + 2];
      const bx = pos[bi * 3];
      const bz = pos[bi * 3 + 2];
      const a2 = vert(ax, az, pos[ai * 3 + 1] - 4);
      const b2 = vert(bx, bz, pos[bi * 3 + 1] - 4);
      idx.push(ai, a2, bi, bi, a2, b2, ai, bi, a2, bi, b2, a2); // both faces: no need to know which way is out
    }
  };
  const row = (j) => Array.from({ length: seg + 1 }, (_, i) => at(i, j));
  const colm = (i) => Array.from({ length: seg + 1 }, (_, j) => at(i, j));
  edge(row(0));
  edge(row(seg));
  edge(colm(0));
  edge(colm(seg));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export class Terrain {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Terrain';
    this.material = mat('Snow', { vertexColors: true });
    this.chunks = [];
    this.nearIn = NEAR_IN;
    this.nearOut = NEAR_OUT;
    for (let cz = 0; cz < N; cz++) {
      for (let cx = 0; cx < N; cx++) {
        const far = new THREE.Mesh(chunkGeometry(cx, cz, 16), this.material);
        far.name = 'terrain_far';
        far.userData.outline = 0;
        far.receiveShadow = false;
        this.group.add(far);
        const x0 = -HALF + cx * CHUNK;
        const z0 = -HALF + cz * CHUNK;
        this.chunks.push({ cx, cz, x0, z0, far, near: null, isNear: false });
      }
    }
    // the Frozen Lake: a sheet of ice over the bowl
    const ice = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 1, 64).rotateX(-Math.PI / 2), mat('Ice'));
    ice.position.set(LAKE.x, LAKE.y, LAKE.z);
    ice.name = 'lake_ice';
    ice.userData.outline = 0;
    ice.receiveShadow = true;
    this.group.add(ice);
    this.ice = ice;
  }

  // after the toon pass (it switches culling off for skinned things): squares and ice cull normally
  afterToon() {
    this.group.traverse((o) => {
      if (o.isMesh) o.frustumCulled = true;
    });
    // one toon material for every square (the toon pass made one per mesh); detailed squares built later use it too
    this.material = this.chunks[0].far.material;
    for (const c of this.chunks) c.far.material = this.material;
  }

  // swap squares between near and far detail round the camera; build detailed squares the first time they're needed
  update(camPos) {
    for (const c of this.chunks) {
      const dx = Math.max(c.x0 - camPos.x, 0, camPos.x - (c.x0 + CHUNK));
      const dz = Math.max(c.z0 - camPos.z, 0, camPos.z - (c.z0 + CHUNK));
      const d = Math.hypot(dx, dz);
      const want = c.isNear ? d < this.nearOut : d < this.nearIn;
      if (want === c.isNear) continue;
      c.isNear = want;
      if (want && !c.near) {
        c.near = new THREE.Mesh(chunkGeometry(c.cx, c.cz, 64), this.material);
        c.near.name = 'terrain_near';
        c.near.userData.outline = 0;
        c.near.receiveShadow = true;
        this.group.add(c.near);
      }
      if (c.near) c.near.visible = want;
      c.far.visible = !want;
    }
  }
}

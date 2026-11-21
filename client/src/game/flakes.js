// Collectible Flakes: glowing ice crystals the server places around town. Instanced (2 draw calls + halos).
// Walk into one and the client asks the server to collect it; the server checks you were really there.
import * as THREE from 'three';
import { mat } from './palette.js';
import { applyToon } from '../toon.js';

const MAX = 48;
const REACH = 1.35;

export class FlakeField {
  constructor(scene) {
    this.items = new Map(); // id -> {x, z, asked}
    const geo = new THREE.OctahedronGeometry(0.24, 0).scale(1, 1.5, 1);
    this.mesh = new THREE.InstancedMesh(geo, mat('EmitCyan'), MAX);
    this.mesh.userData.outline = 0.012;
    this.mesh.count = 0;
    this.gold = new THREE.InstancedMesh(geo.clone().scale(1.45, 1.45, 1.45), mat('EmitWarm'), 16);
    this.gold.userData.outline = 0.016;
    this.gold.count = 0;
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.gold);
    applyToon(this.group);
    this.hull = this.mesh.children.find((c) => c.isInstancedMesh) ?? null;
    this.goldHull = this.gold.children.find((c) => c.isInstancedMesh) ?? null;
    this.mesh.material.emissiveIntensity = 0.9;
    this.gold.material.emissiveIntensity = 1.3;
    scene.add(this.group);

    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, 'rgba(160,230,255,0.9)');
    grd.addColorStop(1, 'rgba(160,230,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    this.glowTex = new THREE.CanvasTexture(c);
    this.glows = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 1.3, map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glows.frustumCulled = false;
    scene.add(this.glows);
    const c2 = document.createElement('canvas');
    c2.width = c2.height = 64;
    const g2 = c2.getContext('2d');
    const grd2 = g2.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd2.addColorStop(0, 'rgba(255,214,120,0.95)');
    grd2.addColorStop(1, 'rgba(255,190,80,0)');
    g2.fillStyle = grd2;
    g2.fillRect(0, 0, 64, 64);
    this.goldTex = new THREE.CanvasTexture(c2);
    this.goldGlows = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 2.1, map: this.goldTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.goldGlows.frustumCulled = false;
    scene.add(this.goldGlows);
    this.bursts = [];
    this.scene = scene;
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
  }

  set(id, x, z, gold = false) {
    this.items.set(id, { x, z, asked: 0, gold: !!gold });
    this.rebuildGlows();
  }

  remove(id, mine = false) {
    const f = this.items.get(id);
    if (!f) return;
    this.items.delete(id);
    this.rebuildGlows();
    this.burst(f.x, f.z, mine, f.gold);
  }

  clear() {
    this.items.clear();
    this.rebuildGlows();
  }

  rebuildGlows() {
    const all = [...this.items.values()];
    for (const [points, list] of [[this.glows, all.filter((f) => !f.gold)], [this.goldGlows, all.filter((f) => f.gold)]]) {
      const pos = new Float32Array(list.length * 3);
      list.forEach((f, i) => pos.set([f.x, f.gold ? 1.0 : 0.85, f.z], 3 * i));
      points.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      points.geometry.computeBoundingSphere();
    }
  }

  burst(x, z, mine, gold = false) {
    const n = gold ? 44 : 26;
    const pos = new Float32Array(n * 3);
    const vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([x, 0.85, z], i * 3);
      const a = Math.random() * Math.PI * 2;
      vel.push([Math.cos(a) * (1 + Math.random() * 2), 1.5 + Math.random() * 2.5, Math.sin(a) * (1 + Math.random() * 2)]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: (mine ? 0.32 : 0.22) * (gold ? 1.5 : 1), map: gold ? this.goldTex : this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(pts);
    this.bursts.push({ pts, vel, life: 0.8 });
  }

  // returns the id of a flake the player is touching (asks at most once per second per flake)
  update(dt, time, playerPos, now) {
    let i = 0;
    let gi = 0;
    let touch = null;
    for (const [id, f] of this.items) {
      const y = (f.gold ? 1.0 : 0.85) + Math.sin(time * 2.2 + id) * (f.gold ? 0.2 : 0.12);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, time * (f.gold ? 2.6 : 1.6) + id);
      this.m4.compose(new THREE.Vector3(f.x, y, f.z), this.q, new THREE.Vector3(1, 1, 1));
      if (f.gold) this.gold.setMatrixAt(gi++, this.m4);
      else this.mesh.setMatrixAt(i++, this.m4);
      if (playerPos && !touch && now - f.asked > 1000 && Math.hypot(playerPos.x - f.x, playerPos.z - f.z) < REACH) {
        f.asked = now;
        touch = id;
      }
    }
    this.mesh.count = i;
    if (this.hull) this.hull.count = i;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.gold.count = gi;
    if (this.goldHull) this.goldHull.count = gi;
    this.gold.instanceMatrix.needsUpdate = true;
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const s = this.bursts[b];
      s.life -= dt;
      const p = s.pts.geometry.attributes.position;
      for (let k = 0; k < s.vel.length; k++) {
        s.vel[k][1] -= 6 * dt;
        p.array[k * 3] += s.vel[k][0] * dt;
        p.array[k * 3 + 1] += s.vel[k][1] * dt;
        p.array[k * 3 + 2] += s.vel[k][2] * dt;
      }
      p.needsUpdate = true;
      s.pts.material.opacity = Math.max(0, s.life / 0.8);
      if (s.life <= 0) {
        this.scene.remove(s.pts);
        s.pts.geometry.dispose();
        this.bursts.splice(b, 1);
      }
    }
    return touch;
  }
}

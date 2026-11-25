// Snowdrifts on the roads after a blizzard (lane F4): humps of fresh snow across every stretch of road that hasn't
// been ploughed yet. The server says which stretches are drifted; the town plough clears them one by one
// (shared/plough.js). One instanced mesh: three humps a stretch, shown or hidden.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { STRETCHES } from '../../../shared/plough.js';

const HUMPS = 3;
// a steady 0..1 for each stretch and hump (so the humps lie the same way for everyone)
function h01(s, k) {
  let h = 2166136261 ^ k;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

export class Drifts {
  constructor(scene, groundAt) {
    this.on = new Set();
    const dome = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(dome, mat('Snow'), STRETCHES.length * HUMPS);
    this.mesh.frustumCulled = false;
    this.shown = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const s of STRETCHES) {
      for (let k = 0; k < HUMPS; k++) {
        const along = (k - 1) * 7 + (h01(s.id, k) - 0.5) * 3;
        const x = s.x + Math.sin(s.ry) * along;
        const z = s.z + Math.cos(s.ry) * along;
        q.setFromAxisAngle(up, s.ry + (h01(s.id, k + 9) - 0.5) * 0.5);
        size.set(s.w * (0.42 + h01(s.id, k + 3) * 0.12), 0.45 + h01(s.id, k + 5) * 0.25, 2.6 + h01(s.id, k + 7) * 1.4);
        m.compose(at.set(x, groundAt(x, z) - 0.05, z), q, size);
        this.shown.push(m.clone());
      }
    }
    this.hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.shown.length; i++) this.mesh.setMatrixAt(i, this.hidden);
    applyToon(this.mesh);
    scene.add(this.mesh);
  }

  // which stretches are drifted (the server's list)
  setAll(ids) {
    this.on = new Set(ids);
    this.redraw();
  }

  set(id, on) {
    if (on) this.on.add(id);
    else this.on.delete(id);
    this.redraw();
  }

  redraw() {
    STRETCHES.forEach((s, i) => {
      const show = this.on.has(s.id);
      for (let k = 0; k < HUMPS; k++) this.mesh.setMatrixAt(i * HUMPS + k, show ? this.shown[i * HUMPS + k] : this.hidden);
    });
    this.mesh.instanceMatrix.needsUpdate = true; // (the outline hulls share it)
  }
}

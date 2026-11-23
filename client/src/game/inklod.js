// Ink outlines (the inverted hulls, game/../toon.js) cost a draw call each. On buildings far from the camera they're a
// pixel or two wide, so beyond FAR metres a building's hulls are switched off (R9: the village was ~900 draws a frame
// from the plaza, about a third of them outlines). Static scenery only: each child group's bounds are measured once.
import * as THREE from 'three';

// far: beyond this a building loses its outlines (a little hysteresis so one doesn't flicker on the line); the
// auto-quality ladder in main.js pulls it in on a PC that can't keep up

export class InkLod {
  constructor(roots) {
    this.items = [];
    const box = new THREE.Box3();
    const sphere = new THREE.Sphere();
    for (const root of roots) {
      if (!root) continue;
      root.updateMatrixWorld(true);
      for (const child of root.children) {
        const inks = [];
        child.traverse((o) => {
          if (o.isMesh && o.name.endsWith('_ink') && !o.parent?.isInstancedMesh && !o.isInstancedMesh) inks.push(o);
        });
        if (!inks.length) continue;
        box.setFromObject(child).getBoundingSphere(sphere);
        if (!Number.isFinite(sphere.radius)) continue;
        this.items.push({ c: sphere.center.clone(), r: sphere.radius, inks, on: true });
      }
    }
    this.k = 0;
    this.far = 70;
    this.roots = roots.filter(Boolean);
  }

  // the last rung of the quality ladder: tiny props (lamp caps, signs, trim) stop casting shadows
  smallShadowsOff(maxTris = 300) {
    let n = 0;
    for (const root of this.roots)
      root.traverse((o) => {
        if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh) return;
        const g = o.geometry;
        if ((g.index ? g.index.count : g.attributes.position.count) / 3 < maxTris) {
          o.castShadow = false;
          n++;
        }
      });
    return n;
  }

  update(camPos) {
    // a slice per frame: a full pass every 8 frames
    const n = this.items.length;
    for (let i = this.k % 8; i < n; i += 8) {
      const it = this.items[i];
      const d = it.c.distanceTo(camPos) - it.r;
      const on = it.on ? d < this.far : d < this.far - 6;
      if (on !== it.on) {
        it.on = on;
        for (const o of it.inks) o.visible = on;
      }
    }
    this.k++;
  }
}

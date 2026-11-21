// Falling snow around the camera. Flakes live in world space and wrap when they leave the box,
// so walking through the snowfall looks right (they don't travel with you).
import * as THREE from 'three';

const SIZE = 50;
const HEIGHT = 24;

export class Snowfall {
  constructor(scene, count = 1200) {
    this.n = count;
    this.pos = new Float32Array(count * 3);
    this.speed = new Float32Array(count);
    this.seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.pos.set([(Math.random() - 0.5) * SIZE, Math.random() * HEIGHT, (Math.random() - 0.5) * SIZE], i * 3);
      this.speed[i] = 0.7 + Math.random() * 0.9;
      this.seed[i] = Math.random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(16, 16, 1, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.09, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.9 }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.t = 0;
    this.storm = 0; // 0..1: blizzard (set by the world event, eased in by the caller)
  }

  update(dt, camera) {
    this.t += dt;
    const p = this.pos;
    const cx = camera.position.x;
    const cz = camera.position.z;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3;
      p[k + 1] -= this.speed[i] * dt * (1 + this.storm * 2.4);
      p[k] += (Math.sin(this.t * 0.7 + this.seed[i]) * 0.25 + this.storm * (5 + Math.sin(this.seed[i]) * 2)) * dt;
      if (p[k + 1] < 0) p[k + 1] += HEIGHT;
      if (p[k] - cx > SIZE / 2) p[k] -= SIZE;
      else if (p[k] - cx < -SIZE / 2) p[k] += SIZE;
      if (p[k + 2] - cz > SIZE / 2) p[k + 2] -= SIZE;
      else if (p[k + 2] - cz < -SIZE / 2) p[k + 2] += SIZE;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.size = 0.09 + this.storm * 0.17;
  }
}

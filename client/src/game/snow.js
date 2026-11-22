// Falling snow around the camera. Flakes live in world space and wrap when they leave the box,
// so walking through the snowfall looks right (they don't travel with you). Each one is a real six-armed flake.
import * as THREE from 'three';
import { flakeTexture } from './flake-shape.js';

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
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.14, map: flakeTexture(), transparent: true, depthWrite: false, opacity: 0.95 }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.t = 0;
    this.storm = 0; // 0..1: blizzard (set by the world event, eased in by the caller)
    this.density = 0.6; // 0..1: how much of the snow is falling (the weather)
    this.wind = { x: 1, z: 0, speed: 0.3 }; // where the wind blows the flakes
  }

  update(dt, camera) {
    this.t += dt;
    const p = this.pos;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3;
      p[k + 1] -= this.speed[i] * dt * (1 + this.storm * 2.4);
      const gust = this.wind.speed * (1.2 + this.storm * 4) + Math.sin(this.seed[i]) * this.storm * 2;
      p[k] += (Math.sin(this.t * 0.7 + this.seed[i]) * 0.25 + this.wind.x * gust) * dt;
      p[k + 2] += (Math.cos(this.t * 0.6 + this.seed[i]) * 0.2 + this.wind.z * gust) * dt;
      if (p[k + 1] < cy - 8) p[k + 1] += HEIGHT;
      else if (p[k + 1] > cy - 8 + HEIGHT) p[k + 1] -= HEIGHT;
      if (p[k] - cx > SIZE / 2) p[k] -= SIZE;
      else if (p[k] - cx < -SIZE / 2) p[k] += SIZE;
      if (p[k + 2] - cz > SIZE / 2) p[k + 2] -= SIZE;
      else if (p[k + 2] - cz < -SIZE / 2) p[k + 2] += SIZE;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.size = 0.14 + this.storm * 0.14;
    this.points.geometry.setDrawRange(0, Math.round(this.n * Math.min(this.limit ?? 1, 0.04 + this.density * 0.96)));
  }
}

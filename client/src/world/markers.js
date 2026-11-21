// Quest things in the world: beacons for lost items and lanterns to light (only you see yours), a bobbing "!" over
// whoever you're heading to, and snowballs flying from a thrower to an NPC (with a puff of snow on impact).
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';

function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
      void main(){ float a = (1.0 - vUv.y) * (0.55 + 0.25 * sin(uTime * 3.0 + vUv.y * 9.0)) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        gl_FragColor = vec4(uColor, a * 0.55);
        #include <colorspace_fragment>
      }`,
  });
}

function giftMesh() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), mat('Purple'));
  const ribbonA = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.08), mat('Gold'));
  const ribbonB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.44), mat('Gold'));
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), mat('Gold'));
  bow.position.y = 0.21;
  bow.rotation.x = Math.PI / 2;
  g.add(box, ribbonA, ribbonB, bow);
  g.userData.outline = 0.012;
  applyToon(g);
  return g;
}

function flameMesh() {
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0).scale(1, 1.7, 1), mat('EmitWarm'));
  g.add(f);
  applyToon(g);
  return g;
}

function bangMesh() {
  // a chunky "!" in gold with ink
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.055, 0.42, 8), mat('Gold'));
  bar.position.y = 0.3;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat('Gold'));
  g.add(bar, dot);
  g.userData.outline = 0.016;
  applyToon(g);
  return g;
}

export class Markers {
  constructor(scene, puffs) {
    this.scene = scene;
    this.puffs = puffs;
    this.items = new Map();
    this.goal = bangMesh();
    this.goal.visible = false;
    scene.add(this.goal);
    this.balls = [];
    this.ballGeo = new THREE.SphereGeometry(0.13, 10, 8);
    this.ballMat = mat('Snow');
  }

  item({ id, kind, x, z, on }) {
    const old = this.items.get(id);
    if (!on) {
      if (old) {
        this.scene.remove(old.group);
        this.items.delete(id);
        this.puffs?.emit(old.x, kind === 'lantern' ? 2.9 : 0.9, old.z, 14, { vy: 2, spread: 1.6, size: 0.35, life: 0.6, color: kind === 'lantern' ? 0xffc46b : 0xdff4ff, kind: 1, drag: 2.5 });
      }
      return;
    }
    if (old) return;
    const group = new THREE.Group();
    const y = kind === 'lantern' ? 2.95 : 0.7;
    const thing = kind === 'lantern' ? flameMesh() : giftMesh();
    thing.position.y = y;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9, 16, 1, true), beamMaterial(kind === 'lantern' ? 0xffb347 : 0x9fe4ff));
    beam.position.y = 4.5;
    beam.frustumCulled = false;
    group.add(thing, beam);
    group.position.set(x, 0, z);
    this.scene.add(group);
    this.items.set(id, { id, kind, x, z, group, thing, beam });
  }

  clearItems() {
    for (const id of [...this.items.keys()]) this.item({ id, on: 0 });
  }

  // nearest item within reach of the player (to pick up)
  touching(pos, reach = 1.8) {
    for (const it of this.items.values()) if (Math.hypot(it.x - pos.x, it.z - pos.z) < reach) return it.id;
    return null;
  }

  setGoal(pos) {
    this.goalPos = pos;
    this.goal.visible = !!pos;
  }

  // a snowball from one point to another; calls onHit when it lands
  throw(from, to, onHit) {
    const m = new THREE.Mesh(this.ballGeo, this.ballMat);
    m.castShadow = true;
    this.scene.add(m);
    const d = from.distanceTo(to);
    this.balls.push({ m, from: from.clone(), to: to.clone(), t: 0, dur: Math.max(0.25, d / 18), arc: Math.min(1.6, d * 0.18), onHit });
  }

  update(dt, time) {
    for (const it of this.items.values()) {
      it.thing.rotation.y = time * 1.6;
      it.thing.position.y = (it.kind === 'lantern' ? 2.95 : 0.7) + Math.sin(time * 2.4 + it.id) * 0.08;
      it.beam.material.uniforms.uTime.value = time;
    }
    if (this.goal.visible && this.goalPos) {
      this.goal.position.set(this.goalPos.x, (this.goalPos.y ?? 0) + 2.85 + Math.sin(time * 3) * 0.12, this.goalPos.z);
      this.goal.rotation.y = time * 1.4;
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt / b.dur;
      const k = Math.min(1, b.t);
      b.m.position.lerpVectors(b.from, b.to, k);
      b.m.position.y += Math.sin(k * Math.PI) * b.arc;
      if (k >= 1) {
        this.scene.remove(b.m);
        this.balls.splice(i, 1);
        this.puffs?.emit(b.to.x, b.to.y, b.to.z, 16, { vy: 1.5, spread: 2.2, size: 0.45, life: 0.55, color: 0xffffff, gravity: 3, drag: 2 });
        b.onHit?.();
      }
    }
  }
}

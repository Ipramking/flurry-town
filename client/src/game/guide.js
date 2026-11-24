// Directions and auto-drive (GTA pass, lane J4 and J5). A route (shared/routes.js) to wherever you picked: a trail of
// glowing arrows on the snow ahead of you, the next turn as a hint, the line on the minimap. Press X and your yeti takes
// you there, walking or riding: it steers itself, slows for bends and for people, and stops when it arrives. Touch a
// movement key and you're driving again.
import * as THREE from 'three';
import { route as findRoute, stepText } from '../../../shared/routes.js';

const ARROWS = 16; // the trail shows the next ~48 m
const GAP = 3;

const near = (a, b, px, pz) => {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const L = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / L));
  const x = a[0] + vx * t;
  const z = a[1] + vz * t;
  return { t, x, z, d: Math.hypot(px - x, pz - z) };
};

export class Guide {
  constructor(scene, groundAt) {
    this.groundAt = groundAt;
    this.route = null; // { pts, length, steps, cum }
    this.dest = null; // { x, z, label }
    this.auto = false;
    // the trail: flat chevrons that glow a little, all one instanced mesh
    const shape = new THREE.Shape();
    shape.moveTo(-0.55, -0.25);
    shape.lineTo(0, 0.35);
    shape.lineTo(0.55, -0.25);
    shape.lineTo(0.3, -0.25);
    shape.lineTo(0, 0.08);
    shape.lineTo(-0.3, -0.25);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2); // flat, its point towards +z
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    this.arrows = new THREE.InstancedMesh(geo, this.mat, ARROWS);
    this.arrows.count = 0;
    this.arrows.frustumCulled = false;
    this.arrows.renderOrder = 3;
    scene.add(this.arrows);
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.one = new THREE.Vector3(1, 1, 1);
    this.v = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.t = 0;
    this.recalcT = 0;
  }

  // off you go: to (x, z), from where you are; on foot it can take footpaths, riding it keeps to the roads
  go(x, z, label, from, { walk = true } = {}) {
    this.dest = { x, z, label };
    this.walk = walk;
    this.plan(from.x, from.z, walk);
  }

  plan(fx, fz, walk) {
    const r = findRoute(fx, fz, this.dest.x, this.dest.z, { walk });
    r.cum = [0];
    for (let i = 1; i < r.pts.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
    this.route = r;
    this.idx = 0;
  }

  clear() {
    this.dest = null;
    this.route = null;
    this.auto = false;
    this.arrows.count = 0;
  }

  // where you are along it: { i (segment), t, x, z, d (off the route), done (m along) }
  progress(px, pz) {
    const { pts, cum } = this.route;
    let best = null;
    for (let i = Math.max(0, this.idx - 1); i < Math.min(pts.length - 1, this.idx + 8); i++) {
      const q = near(pts[i], pts[i + 1], px, pz);
      if (!best || q.d < best.d - 0.01) best = { ...q, i };
    }
    this.idx = best.i;
    best.done = cum[best.i] + best.t * (cum[best.i + 1] - cum[best.i]);
    return best;
  }

  // the point `m` metres along the route
  at(m) {
    const { pts, cum } = this.route;
    m = Math.max(0, Math.min(cum[cum.length - 1], m));
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < m) i++;
    const k = (m - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i]);
    return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, z: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k, i };
  }

  // every frame: the arrows and the next turn; arriving; and on auto, a point to aim at
  // -> null (no route) | { arrived, label } | { hint, left, aim, sharp (radians of bend in the next 15 m) }
  update(dt, me, { riding = false } = {}) {
    if (!this.route) return null;
    this.t += dt;
    if (Math.hypot(me.x - this.dest.x, me.z - this.dest.z) < (riding ? 6 : 2.2)) {
      const label = this.dest.label;
      this.clear();
      return { arrived: true, label };
    }
    let prog = this.progress(me.x, me.z);
    this.recalcT -= dt;
    if (prog.d > (riding ? 14 : 9) && this.recalcT <= 0) {
      // well off the route: work it out again from here (at most once a second)
      this.recalcT = 1;
      this.plan(me.x, me.z, !riding && this.walk);
      prog = this.progress(me.x, me.z);
    }
    const total = this.route.cum[this.route.cum.length - 1];
    const left = total - prog.done + prog.d;
    // the trail: an arrow every few metres for the next stretch, pointing along it, pulsing gently
    let n = 0;
    for (let m = prog.done + 2; m < Math.min(total, prog.done + 2 + ARROWS * GAP) && n < ARROWS; m += GAP) {
      const a = this.at(m);
      const b = this.at(m + 0.5);
      const ry = Math.atan2(b.x - a.x, b.z - a.z);
      this.q.setFromAxisAngle(this.up, ry);
      const s = 1 + 0.12 * Math.sin(this.t * 5 - n * 0.6);
      this.one.set(s, 1, s);
      this.v.set(a.x, this.groundAt(a.x, a.z) + 0.08, a.z);
      this.m4.compose(this.v, this.q, this.one);
      this.arrows.setMatrixAt(n++, this.m4);
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
    this.mat.opacity = riding ? 0.95 : 0.85;
    // the next turn
    const step = this.route.steps.find((s) => s.d > prog.done + 1);
    let hint = `${Math.round(left)} m to ${this.dest.label}`;
    if (step && step.turn !== 'arrive') hint = `${Math.max(5, Math.round((step.d - prog.done) / 5) * 5)} m: ${stepText(step)} · ${hint}`;
    // how sharp the next 15 m bends (auto-drive slows for it)
    const p0 = this.at(prog.done);
    const p1 = this.at(prog.done + 7);
    const p2 = this.at(prog.done + 15);
    const h1 = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const h2 = Math.atan2(p2.x - p1.x, p2.z - p1.z);
    const sharp = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
    return { hint, left, aim: this.at(prog.done + (riding ? 9 : 3.5)), sharp };
  }
}

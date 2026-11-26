// The Snow Patrol on screen (lane D): the Cooler (a little ice cell beside the Patrol post, its door shut while you're
// in it), roadblocks across a gate (four stars and up), and the nets officers throw. Plus the stars: yours on the HUD
// (flashing while they search for you), the search circle (the minimap draws it), everyone else's over their heads.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { COOLER, GATE_R, HEAT_MAX } from '../../../shared/patrol.js';
import { GATE_ANGLES } from '../../../shared/village.js';

const HALF = 2.2; // the Cooler's walls, either side of the middle
const WALL_H = 2.3;

export const PATROL_KINDS = new Set(['officer', 'patrolmobile', 'ploughcop']);

export class PatrolFx {
  constructor(scene, groundAt, colliders) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.colliders = colliders; // (town.colliders: the Cooler's walls and any roadblock go in here)
    this.blocks = new Map(); // gate -> { group, cols }
    this.nets = [];
    this.coolerUntil = 0;
    this.buildCooler();
  }

  // ---- the Cooler: ice walls on three sides, bars across the fourth (shut only while you're inside)
  buildCooler() {
    const y = this.groundAt(COOLER.x, COOLER.z);
    const g = new THREE.Group();
    g.position.set(COOLER.x, y, COOLER.z);
    const ice = new THREE.MeshStandardMaterial({ name: 'IceWall', color: 0xa8d3f2, transparent: true, opacity: 0.72, roughness: 0.2 });
    const wall = (w, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), ice);
      m.position.set(x, WALL_H / 2, z);
      m.userData.keepMaterial = true;
      g.add(m);
      this.colliders.push({ type: 'b', x: COOLER.x + x, z: COOLER.z + z, hw: w / 2, hd: d / 2, ry: 0, see: true }); // (see: the camera looks through ice)
    };
    wall(0.4, HALF * 2 + 0.4, -HALF, 0); // back
    wall(HALF * 2, 0.4, 0, -HALF); // sides
    wall(HALF * 2, 0.4, 0, HALF);
    // a roof slab and a sign
    // a frame of snow along the tops of the walls (open above: the camera looks in)
    for (const [w, d, x, z] of [[HALF * 2 + 0.6, 0.6, 0, -HALF], [HALF * 2 + 0.6, 0.6, 0, HALF], [0.6, HALF * 2 + 0.6, -HALF, 0], [0.6, HALF * 2 + 0.6, HALF, 0]]) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), mat('Snow'));
      top.position.set(x, WALL_H + 0.1, z);
      g.add(top);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 1.8), mat('Jersey'));
    sign.position.set(HALF + 0.05, WALL_H - 0.1, 0);
    g.add(sign);
    // the bars across the front (x = +HALF)
    this.bars = new THREE.Group();
    for (let i = -4; i <= 4; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, WALL_H, 6), mat('RockDark'));
      bar.position.set(HALF, WALL_H / 2, i * 0.48);
      this.bars.add(bar);
    }
    this.bars.visible = false;
    g.add(this.bars);
    applyToon(g);
    this.scene.add(g);
    this.doorCol = { type: 'b', x: COOLER.x + HALF, z: COOLER.z, hw: 0.2, hd: HALF, ry: 0, see: true };
  }

  // you're in the Cooler till then (0: out)
  setCooler(until) {
    this.coolerUntil = until;
    this.bars.visible = until > 0;
    const i = this.colliders.indexOf(this.doorCol);
    if (until > 0 && i < 0) this.colliders.push(this.doorCol);
    if (!until && i >= 0) this.colliders.splice(i, 1);
  }

  // keep you inside while you serve your time
  confine(p) {
    if (!(this.coolerUntil > performance.now())) return;
    const dx = p.x - COOLER.x;
    const dz = p.z - COOLER.z;
    const d = Math.hypot(dx, dz);
    if (d > COOLER.r) {
      p.x = COOLER.x + (dx / d) * COOLER.r;
      p.z = COOLER.z + (dz / d) * COOLER.r;
    }
  }

  // ---- a roadblock: three striped barriers across a gate, and a flashing lamp
  roadblock(gate, on) {
    const had = this.blocks.get(gate);
    if (!on) {
      if (!had) return;
      this.scene.remove(had.group);
      for (const c of had.cols) {
        const i = this.colliders.indexOf(c);
        if (i >= 0) this.colliders.splice(i, 1);
      }
      this.blocks.delete(gate);
      return;
    }
    if (had) return;
    const a = GATE_ANGLES[gate];
    const cx = Math.cos(a) * GATE_R;
    const cz = Math.sin(a) * GATE_R;
    const tx = -Math.sin(a); // along the fence
    const tz = Math.cos(a);
    const group = new THREE.Group();
    const cols = [];
    for (const k of [-2.4, 0, 2.4]) {
      const x = cx + tx * k;
      const z = cz + tz * k;
      const y = this.groundAt(x, z);
      const b = new THREE.Group();
      b.position.set(x, y, z);
      b.rotation.y = Math.atan2(tx, tz) + Math.PI / 2;
      for (const s of [-1, 1]) {
        for (const l of [-0.35, 0.35]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), mat('RockDark'));
          leg.position.set(s * 0.85, 0.48, l);
          leg.rotation.x = l > 0 ? -0.3 : 0.3;
          b.add(leg);
        }
      }
      for (let i = 0; i < 5; i++) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.07), mat(i % 2 ? 'Snow' : 'Jersey'));
        stripe.position.set(-0.84 + i * 0.42, 0.88, 0);
        b.add(stripe);
      }
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat(gate % 2 ? 'EmitCyan' : 'EmitWarm'));
      lamp.position.set(0, 1.12, 0);
      lamp.userData.blink = true;
      b.add(lamp);
      group.add(b);
      const c = { type: 'c', x, z, r: 1.0 };
      cols.push(c);
      this.colliders.push(c);
    }
    applyToon(group);
    this.scene.add(group);
    this.blocks.set(gate, { group, cols });
  }

  // ---- a net over someone for a moment
  net(pos, ms) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshBasicMaterial({ color: 0x4f3524, wireframe: true }));
    m.scale.set(0.95, 1.6, 0.95);
    this.scene.add(m);
    this.nets.push({ m, pos, until: performance.now() + ms });
  }

  update(time) {
    const now = performance.now();
    for (const n of [...this.nets]) {
      const p = n.pos();
      if (!p || now > n.until) {
        this.scene.remove(n.m);
        this.nets.splice(this.nets.indexOf(n), 1);
        continue;
      }
      n.m.position.set(p.x, p.y + 0.15, p.z);
      n.m.rotation.y = Math.sin(time * 9) * 0.1;
    }
    // the roadblock lamps blink
    for (const { group } of this.blocks.values()) group.traverse((o) => o.userData.blink && (o.visible = Math.sin(time * 8) > -0.2));
  }
}

// your stars, top middle: they flash while the Patrol's searching for you
export class HeatStars {
  constructor(ui) {
    this.el = document.createElement('div');
    this.el.className = 'heat-stars';
    this.el.innerHTML = Array.from({ length: HEAT_MAX }, () => '<i>❄</i>').join('');
    ui.appendChild(this.el);
    this.n = 0;
  }

  set(n) {
    this.n = n;
    this.el.classList.toggle('on', n > 0);
    this.el.querySelectorAll('i').forEach((s, i) => s.classList.toggle('lit', i < n));
    if (!n) this.search(false);
  }

  search(on) {
    this.el.classList.toggle('flash', on);
  }
}

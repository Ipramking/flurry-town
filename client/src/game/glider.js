// Gliding off Mount Frosty (GTA pass, lane L4): the wing you hang under, flying it, and what you see on the way: the
// Sky Slalom's rings over the south face, the landing targets in the snow, and birds circling over the thermals.
// A/D bank and turn; W puts the nose down (faster, but you sink more); S lifts it (slower: too slow and it stalls).
// Rising air keeps you up: the thermals (the birds show where) and the ridge lift along the steep south face.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { GLIDE, sinkRate, liftAt, THERMALS, TARGETS, TARGET_RINGS, SLALOM, RING_R, LAUNCH_TOP, LAUNCH_LIP, deckY } from '../../../shared/glider.js';
import { LAUNCH } from '../../../shared/mountain.js';
import { SHORE } from '../../../shared/worldmap.js';

const STEP = 1 / 60;
const RUN_T = 1.6; // seconds running down the ramp before the wing lifts you off
const sideMat = (name) => {
  const m = mat(name).clone();
  m.side = THREE.DoubleSide;
  return m;
};

// a cartoon hang glider, built round the pilot's feet (its origin): a striped delta sail overhead, the keel and
// leading-edge tubes, and the control bar the pilot holds
export function wingModel(color = 'Purple') {
  const g = new THREE.Group();
  g.name = 'Glider';
  const Y = 3.05; // the sail over the pilot's feet
  const nose = [0, Y + 0.25, 1.9];
  const tail = [0, Y + 0.05, -1.3];
  const tri = (a, b, c, name) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, sideMat(name));
    m.userData.outline = 0;
    g.add(m);
  };
  const tube = (a, b, r = 0.045, name = 'Ink') => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6), mat(name));
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    m.userData.outline = 0;
    g.add(m);
  };
  for (const s of [-1, 1]) {
    const tip = [s * 4.4, Y - 0.15, -1.1];
    tri(nose, tip, tail, color);
    // a gold stripe along the leading edge, just over the sail
    const k = 0.32;
    const inner = [tip[0] * k, Y + 0.24 - 0.1 * k, 1.9 - 3.0 * k];
    tri([0, Y + 0.27, 1.9], [tip[0] * 0.98, Y - 0.12, -1.02], [inner[0], inner[1] + 0.02, inner[2]], 'Gold');
    tube(nose, tip, 0.05);
  }
  tube(nose, tail, 0.05);
  // the hang strap and the control bar (an A-frame from the keel, its base bar at the pilot's hands)
  tube([0, Y, 0.1], [0, 2.75, 0.05], 0.025);
  for (const s of [-1, 1]) tube([0, Y, 0.25], [s * 0.72, 2.5, 0.55], 0.035);
  tube([-0.72, 2.5, 0.55], [0.72, 2.5, 0.55], 0.035);
  return g;
}

export class Glider {
  // ui: the HUD layer (for the flight readout)
  constructor(scene, groundAt, ui) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.active = false;
    this.root = new THREE.Group();
    this.root.name = 'Gliding';
    scene.add(this.root);
    this.buildTargets();
    this.buildRings();
    this.buildBirds();
    this.wing = wingModel('Purple');
    applyToon(this.wing);
    this.t = 0;
    this.hud = document.createElement('div');
    this.hud.className = 'glidehud';
    ui.appendChild(this.hud);
  }

  // ---- the world's parts: bullseyes in the snow, the slalom's rings, birds over the thermals
  buildTargets() {
    const colors = ['Red', 'Snow', 'Red'];
    for (const t of TARGETS) {
      const gy = this.groundAt(t.x, t.z);
      const disc = (r0, r1, name, lift) => {
        const geo = new THREE.RingGeometry(r0, r1, 48, 1).rotateX(-Math.PI / 2);
        const p = geo.attributes.position;
        // laid on the snow: each point at its own ground height (the Ridge isn't flat)
        for (let i = 0; i < p.count; i++) p.setY(i, this.groundAt(t.x + p.getX(i), t.z + p.getZ(i)) - gy + lift);
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat(name));
        m.position.set(t.x, gy, t.z);
        m.userData.outline = 0;
        m.receiveShadow = true;
        this.root.add(m);
      };
      for (let i = TARGET_RINGS.length - 1; i >= 0; i--) disc(i ? TARGET_RINGS[i - 1] : 0, TARGET_RINGS[i], colors[i], 0.05 + (TARGET_RINGS.length - i) * 0.01);
      disc(0, 1.2, 'Gold', 0.1);
      // a windsock on a pole at its edge: which way the wind blows (and here's a target)
      const px = t.x + TARGET_RINGS[2] + 2;
      const py = this.groundAt(px, t.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), mat('WoodDark'));
      pole.position.set(px, py + 2.1, t.z);
      const sock = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 10, 1, true).rotateX(Math.PI / 2), sideMat('Orange'));
      sock.position.set(px, py + 3.8, t.z + 0.75);
      for (const m of [pole, sock]) {
        m.userData.outline = 0.02;
        this.root.add(m);
      }
    }
    applyToon(this.root);
  }

  buildRings() {
    this.rings = SLALOM.map(([x, y, z], i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.38, 8, 40), mat('Gold'));
      m.position.set(x, y, z);
      const prev = i ? SLALOM[i - 1] : [LAUNCH_LIP.x, y + 2, LAUNCH_LIP.z];
      m.lookAt(prev[0], prev[1], prev[2]); // its hole faces the way you come in
      m.userData.outline = 0;
      this.root.add(m);
      return m;
    });
    this.ringLit = mat('EmitWarm');
    this.ringPlain = mat('Gold');
  }

  buildBirds() {
    // a bird: a flat chevron, two wings
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.25, -0.9, 0.18, -0.25, 0, 0, -0.1, 0, 0, 0.25, 0, 0, -0.1, 0.9, 0.18, -0.25]), 3));
    geo.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(geo, sideMat('Ink'), THERMALS.length * 3);
    this.birds.frustumCulled = false;
    this.root.add(this.birds);
    this.birdM = new THREE.Matrix4();
    this.birdQ = new THREE.Quaternion();
    this.birdE = new THREE.Euler();
  }

  // ---- your flight
  get flying() {
    return this.active && this.phase === 'fly';
  }

  start(player) {
    this.active = true;
    this.phase = 'run';
    this.t = 0;
    this.player = player;
    this.ring = 0;
    this.ringAt = [];
    this.stalled = 0;
    this.x = LAUNCH_TOP.x;
    this.z = LAUNCH_TOP.z;
    this.y = deckY(0, this.groundAt);
    this.heading = LAUNCH.ry;
    this.v = 0;
    this.vy = 0;
    this.bank = 0;
    this.pitch = 0;
    this.lift = 0;
    player.root.add(this.wing);
    player.root.rotation.set(0, this.heading, 0, 'YXZ');
    player.to('run', { fade: 0.15 });
    this.hud.classList.add('on');
  }

  // put the wing away (landed, or stopped)
  stop() {
    this.active = false;
    this.hud.classList.remove('on');
    if (this.player) {
      this.player.root.remove(this.wing);
      this.player.root.rotation.set(0, this.player.root.rotation.y, 0);
    }
  }

  // one frame: returns { ring: i } as you fly through ring i, { stall: true } as it stalls, or
  // { landed: { soft, x, z, vy, v } } as you touch down (or hit something)
  update(dt, input, obstacles) {
    const p = this.player;
    this.t += dt;
    let ev = null;
    if (this.phase === 'run') {
      // down the ramp, running, the wing lifting
      const u = Math.min(1, (this.t / RUN_T) ** 1.4);
      this.x = LAUNCH_TOP.x + (LAUNCH_LIP.x - LAUNCH_TOP.x) * u;
      this.z = LAUNCH_TOP.z + (LAUNCH_LIP.z - LAUNCH_TOP.z) * u;
      this.y = deckY(u, this.groundAt);
      if (u >= 1) {
        this.phase = 'fly';
        this.v = 12;
        this.vy = 0.6;
        this.flyT = 0;
        p.to('glide', { fade: 0.35 });
        ev = { takeoff: true };
      }
    } else {
      const ax = input ? input.axis() : { x: 0, y: 0 };
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
      const h = dt / n;
      this.flyT += dt;
      for (let i = 0; i < n && !ev?.landed; i++) ev = this.step(h, ax, obstacles) ?? ev;
    }
    p.root.position.set(this.x, this.y, this.z);
    // the pilot and wing bank into turns and pitch with the nose
    p.root.rotation.set(this.pitch, this.heading, this.bank, 'YXZ');
    p.yeti.mixer.update(dt);
    this.updateHud();
    return ev;
  }

  step(h, ax, obstacles) {
    let ev = null;
    // the bank follows A/D; the nose follows W/S (W: down and faster, S: up and slower)
    const bankTo = -ax.x * GLIDE.bankMax;
    this.bank += (bankTo - this.bank) * Math.min(1, h * 2.6);
    let vTo = GLIDE.vTrim + (ax.y > 0 ? ax.y * (GLIDE.vMax - GLIDE.vTrim) : ax.y * (GLIDE.vTrim - GLIDE.vMin + 1.5));
    if (this.stalled > 0) {
      // a stall: the nose drops by itself until it has flying speed again
      this.stalled -= h;
      vTo = GLIDE.vTrim;
    }
    const was = this.v;
    this.v += (vTo - this.v) * Math.min(1, h * (vTo > this.v ? 0.55 : 0.8));
    // pulling up trades speed for height (a zoom); slowing too far stalls it
    const zoom = this.v < was ? ((was - this.v) / h) * this.v / 9.81 * 0.7 : 0;
    if (this.v < GLIDE.vMin && this.stalled <= 0) {
      this.stalled = 1.1;
      ev = { stall: true };
    }
    this.lift = liftAt(this.x, this.y, this.z);
    const sink = sinkRate(this.v, this.bank) + (this.stalled > 0 ? 3.2 : 0);
    const vyTo = this.lift - sink + zoom;
    this.vy += (vyTo - this.vy) * Math.min(1, h * 3);
    this.pitch += (Math.atan2(-this.vy, this.v) * 0.6 - this.pitch) * Math.min(1, h * 3);
    // a banked wing turns: the tighter the bank and the slower you go, the faster it comes round
    this.heading += ((9.81 * Math.tan(this.bank)) / Math.max(6, this.v)) * h;
    this.x += Math.sin(this.heading) * this.v * h;
    this.z += Math.cos(this.heading) * this.v * h;
    this.y += this.vy * h;
    // out over the sea a little way and the wind off the ice turns you back (gliders don't go into the box)
    const lim = SHORE + 90;
    if (Math.abs(this.x) > lim || Math.abs(this.z) > lim) {
      const back = Math.atan2(-this.x, -this.z);
      let d = back - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, h * 1.5);
      this.x = Math.max(-lim - 2, Math.min(lim + 2, this.x));
      this.z = Math.max(-lim - 2, Math.min(lim + 2, this.z));
    }
    // the next ring of the Sky Slalom: through it if you pass close to its middle
    const r = SLALOM[this.ring];
    if (r && Math.hypot(this.x - r[0], this.y - r[1], this.z - r[2]) < RING_R) {
      this.ringAt.push(this.flyT);
      ev = { ring: this.ring++ };
    }
    // down: the snow (a landing), or a tree or a roof (a crash)
    const ground = this.groundAt(this.x, this.z);
    const above = this.y - ground;
    if (above < 14) {
      for (const c of obstacles(this.x, this.z)) {
        const rr = Math.max(c.r ?? 0, c.crown ?? 0) + 0.5;
        const inside = c.type === 'b' ? Math.abs((this.x - c.x) * Math.cos(c.ry ?? 0) - (this.z - c.z) * Math.sin(c.ry ?? 0)) < c.hw + 0.4 && Math.abs((this.x - c.x) * Math.sin(c.ry ?? 0) + (this.z - c.z) * Math.cos(c.ry ?? 0)) < c.hd + 0.4 : Math.hypot(this.x - c.x, this.z - c.z) < rr;
        if (inside && above < (c.tall ?? 5)) return this.touchdown(false, ground);
      }
    }
    if (above <= 0.35) return this.touchdown(this.vy > -GLIDE.softSink && this.v < GLIDE.softSpeed, ground);
    return ev;
  }

  touchdown(soft, ground) {
    this.y = ground;
    const out = { landed: { soft, x: this.x, z: this.z, vy: this.vy, v: this.v, rings: this.ring, ringAt: this.ringAt } };
    this.stop();
    return out;
  }

  updateHud() {
    if (!this.active) return;
    if (this.phase === 'run') {
      this.hud.innerHTML = '<b>Run!</b><span>Off the ramp and away...</span>';
      return;
    }
    const alt = Math.max(0, Math.round(this.y - this.groundAt(this.x, this.z)));
    const climb = this.vy;
    const vario = climb > 0.3 ? `<i class="up">▲ ${climb.toFixed(1)}</i>` : climb < -2.5 ? `<i class="dn">▼ ${(-climb).toFixed(1)}</i>` : `<i>${climb.toFixed(1)}</i>`;
    const ring = this.ring < SLALOM.length ? `Ring ${this.ring + 1}/${SLALOM.length}` : 'Sky Slalom done!';
    this.hud.innerHTML = `<b>${alt} m</b><span>${Math.round(this.v * 3.6)} km/h ${vario}</span><em>${this.stalled > 0 ? 'STALL! W to dive' : ring}</em>`;
  }

  // every frame (flying or not): the birds circle, the next ring glows
  tick(dt) {
    this.t2 = (this.t2 ?? 0) + dt;
    let k = 0;
    for (const [x, z, r] of THERMALS) {
      const gy = this.groundAt(x, z);
      for (let i = 0; i < 3; i++) {
        const a = this.t2 * (0.45 + i * 0.08) + i * 2.1;
        const rr = r * (0.45 + i * 0.18);
        this.birdE.set(0.15 * Math.sin(this.t2 * 6 + i), a + Math.PI / 2, -0.35);
        this.birdQ.setFromEuler(this.birdE);
        this.birdM.compose(new THREE.Vector3(x + Math.cos(a) * rr, gy + 45 + i * 14 + Math.sin(this.t2 + i) * 2, z - Math.sin(a) * rr), this.birdQ, new THREE.Vector3(1.4, 1 + 0.4 * Math.sin(this.t2 * 7 + i), 1.4));
        this.birds.setMatrixAt(k++, this.birdM);
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;
    const next = this.active ? this.ring : 0;
    this.rings.forEach((m, i) => {
      m.material = i === next ? this.ringLit : this.ringPlain;
      m.visible = !this.active || i >= this.ring;
    });
  }
}

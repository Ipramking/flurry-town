// Snowboards and skis on the real mountain (R7): physics on the open world's own slopes (shared/worldmap.js), and the
// board or skis under your yeti's feet. Gravity pulls you down the slope; you carve with A/D (the faster you go, the
// wider the turn), tuck with W (less drag), brake with S, ollie with Space, and fly off the Downhill's kickers. Hit a
// tree, a rock or a log at speed and you wipe out (a tumble, then on you go); land sideways and the same.
// Gear from the Powder Garage (shared/shop.js) changes the numbers: a pro board is quicker and grips harder.
import * as THREE from 'three';
import { collide } from './player.js';
import { VMAX } from '../../../shared/mountain.js';
import { BOUND } from '../../../shared/worldmap.js';

export const BOARD = {
  g: 9.8,
  airG: 16, // a snappier fall than real gravity: arcade airtime
  drag: 0.0046, // air drag (per m/s, so it grows with speed squared)
  tuck: 0.6, // drag multiplier while tucking (W)
  friction: 0.2, // m/s^2 of snow friction
  carve: 1.6, // m/s^2 lost carving at full lock
  brake: 7,
  turn: 1.8, // rad/s at full lock
  grip: 7, // how fast sideways sliding dies away (per s)
  lip: 0.38, // launch off a kicker: vy = speed * lip
  ollie: 5,
};
const STEP = 1 / 60;

// the lent board (for anyone without one of their own), and what each piece of gear is like
export const LENT = { sku: null, kind: 'board', name: 'Lent Plank', speed: 0.92, grip: 1.0, color: 'Wood' };

export class BoardRide {
  constructor(groundAt) {
    this.groundAt = groundAt;
    this.active = false;
  }

  start(x, z, heading, gear = LENT) {
    this.active = true;
    this.gear = { speed: 1, grip: 1, ...gear };
    this.x = x;
    this.z = z;
    this.y = this.groundAt(x, z);
    this.heading = heading;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.air = false;
    this.steer = 0;
    this.wipe = 0; // seconds left of a wipeout tumble
    this.airT = 0;
    this.speed = 0;
    this.slip = 0;
    this.tuck = false;
    this.brake = false;
    this.landed = 0; // set to the landing speed on the frame you land
    this.crashed = 0; // set to the hit speed on the frame you wipe out
  }

  stop() {
    this.active = false;
  }

  // jump off a kicker (or an ollie)
  launch(vy) {
    if (this.air || this.wipe > 0) return;
    this.air = true;
    this.vy = vy;
    this.airT = 0;
  }

  update(dt, input, colliders) {
    this.landed = 0;
    this.crashed = 0;
    if (input.consume('Space') && !this.air && this.wipe <= 0) this.launch(BOARD.ollie);
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    for (let i = 0; i < n; i++) this.step(dt / n, input, colliders);
  }

  step(h, input, colliders) {
    const { x: steerIn, y: drive } = input.axis();
    const G = this.groundAt;
    this.tuck = drive > 0 && !this.air;
    this.brake = drive < 0 && !this.air;
    if (this.wipe > 0) {
      // tumbling: slide to a stop, then up and on again
      this.wipe -= h;
      const f = Math.exp(-3.5 * h);
      this.vx *= f;
      this.vz *= f;
      this.x += this.vx * h;
      this.z += this.vz * h;
      this.y = G(this.x, this.z);
      this.air = false;
      this.speed = Math.hypot(this.vx, this.vz);
      return;
    }
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -fz;
    const rz = fx;
    let vf = this.vx * fx + this.vz * fz;
    let vr = this.vx * rx + this.vz * rz;
    // the edge: steering eases over and back
    const want = this.air ? 0 : steerIn;
    const rate = want === 0 ? 4 : want * this.steer < 0 ? 7 : 3.5;
    this.steer += Math.max(-rate * h, Math.min(rate * h, want - this.steer));
    if (!this.air) {
      // gravity along the slope (its downhill part, flattened onto the ground)
      const e = 0.8;
      const gx = (G(this.x + e, this.z) - G(this.x - e, this.z)) / (2 * e);
      const gz = (G(this.x, this.z + e) - G(this.x, this.z - e)) / (2 * e);
      const k = 1 / (1 + gx * gx + gz * gz);
      const ax = -BOARD.g * gx * k;
      const az = -BOARD.g * gz * k;
      vf += (ax * fx + az * fz) * h;
      vr += (ax * rx + az * rz) * h * 0.35; // the edge holds against most of the sideways pull
      const sp = Math.hypot(vf, vr);
      // carving: the faster you go, the wider the turn; it costs a little speed
      this.heading -= this.steer * BOARD.turn * Math.min(1, 0.3 + sp / 10) * (vf < 0 ? -1 : 1) * h;
      if (sp > 2) vf -= Math.sign(vf) * BOARD.carve * Math.abs(this.steer) * h;
      // sideways sliding dies away (a better board grips harder)
      vr *= Math.exp(-BOARD.grip * this.gear.grip * h);
      // drag, friction, the brake; a push off on the flat
      vf -= vf * Math.abs(vf) * (BOARD.drag / this.gear.speed) * (this.tuck ? BOARD.tuck : 1) * h;
      const fr = (BOARD.friction + (this.brake ? BOARD.brake : 0)) * h;
      vf = Math.abs(vf) < fr ? 0 : vf - Math.sign(vf) * fr;
      if (this.tuck && vf < 4) vf += 2.4 * h;
    }
    // no faster than the fastest board allows
    const top = VMAX * Math.min(1, this.gear.speed);
    const sp = Math.hypot(vf, vr);
    if (sp > top) {
      vf *= top / sp;
      vr *= top / sp;
    }
    this.vx = fx * vf + rx * vr;
    this.vz = fz * vf + rz * vr;
    const nx = this.x + this.vx * h;
    const nz = this.z + this.vz * h;
    // trees, rocks and logs: a hard hit wipes you out, a glancing one knocks you aside
    const p = { x: nx, z: nz };
    if (!this.air || this.y - G(nx, nz) < 1.2) collide(p, colliders, 0.55);
    const pushed = Math.hypot(p.x - nx, p.z - nz);
    if (pushed > 0.005) {
      const ux = (p.x - nx) / pushed;
      const uz = (p.z - nz) / pushed;
      const into = -(this.vx * ux + this.vz * uz);
      if (into > 9) return this.wipeout(into, p);
      if (into > 0) {
        this.vx += ux * into * 1.2;
        this.vz += uz * into * 1.2;
      }
    }
    const edge = Math.max(Math.abs(p.x), Math.abs(p.z));
    if (edge > BOUND) {
      p.x *= BOUND / edge;
      p.z *= BOUND / edge;
    }
    const before = this.y;
    this.x = p.x;
    this.z = p.z;
    const g = G(this.x, this.z);
    if (this.air) {
      this.airT += h;
      this.vy -= BOARD.airG * h;
      this.y += this.vy * h;
      if (this.y <= g) {
        this.y = g;
        this.air = false;
        // land with the board pointing where you're going, or you wipe out
        const v = Math.hypot(this.vx, this.vz);
        const off = v > 3 ? Math.abs(Math.atan2(Math.sin(Math.atan2(this.vx, this.vz) - this.heading), Math.cos(Math.atan2(this.vx, this.vz) - this.heading))) : 0;
        if (off > 0.9 && off < Math.PI - 0.9) return this.wipeout(v);
        this.landed = Math.max(1, -this.vy);
        this.vy = 0;
        this.vyGround = undefined;
      }
    } else {
      // over a crest: the ground suddenly drops away more steeply than the slope you were on, and you fly
      const vyGround = (g - before) / h;
      if (vyGround < (this.vyGround ?? vyGround) - 6 && Math.hypot(this.vx, this.vz) > 9) {
        this.launch(this.vyGround ?? 0);
        this.y = before + (this.vyGround ?? 0) * h;
      } else {
        this.y = g;
        this.vyGround = vyGround;
      }
    }
    this.speed = Math.hypot(this.vx, this.vz);
    this.slip = Math.abs(this.vx * -Math.cos(this.heading) + this.vz * Math.sin(this.heading));
  }

  wipeout(speed, p = null) {
    if (p) {
      this.x = p.x;
      this.z = p.z;
    }
    this.wipe = 1.3;
    this.crashed = speed;
    this.air = false;
    this.vy = 0;
    this.y = this.groundAt(this.x, this.z);
    this.vx *= 0.25;
    this.vz *= 0.25;
  }
}

// ---- the gear itself, built in code: a board (its long side along local x), or a pair of skis (along local z)
export function gearModel(gear, mat) {
  const g = new THREE.Group();
  const color = gear.color ?? 'Wood';
  if (gear.kind === 'skis') {
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(-0.06, -0.95);
      shape.lineTo(0.06, -0.95);
      shape.lineTo(0.06, 0.8);
      shape.quadraticCurveTo(0.06, 1.0, 0, 1.05);
      shape.quadraticCurveTo(-0.06, 1.0, -0.06, 0.8);
      shape.closePath();
      const ski = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(ski, mat(color));
      m.position.set(s * 0.17, 0.02, 0);
      g.add(m);
      const binding = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.3), mat('RockDark'));
      binding.position.set(s * 0.17, 0.08, 0);
      g.add(binding);
    }
  } else {
    // a board: a long rounded plank, with two bindings
    const shape = new THREE.Shape();
    const L = 0.95;
    const W = 0.17;
    shape.moveTo(-L + W, -W);
    shape.lineTo(L - W, -W);
    shape.absarc(L - W, 0, W, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-L + W, W);
    shape.absarc(-L + W, 0, W, Math.PI / 2, Math.PI * 1.5, false);
    const board = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 8 }).rotateX(-Math.PI / 2);
    g.add(new THREE.Mesh(board, mat(color)));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.06), mat('Snow'));
    stripe.position.y = 0.05;
    g.add(stripe);
    for (const s of [-0.28, 0.28]) {
      const binding = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.26), mat('RockDark'));
      binding.position.set(s, 0.08, 0);
      g.add(binding);
    }
  }
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

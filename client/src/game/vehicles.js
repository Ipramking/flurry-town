// Snowmobiles and sleds (Phase 2): built in code, parked round the open world (shared/vehicles.js), F to hop on and
// off. The server knows who's riding what, so everyone sees you ride it away and finds it where you left it.
// Riding is local physics: the snowmobile has an engine, brakes and steering and follows the hills (and leaves them
// over a crest); the sled has no engine: gravity pulls it downhill, you steer and brake. Both tilt with the ground
// and leave tracks in the snow.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { M, Batcher } from './world.js';
import { mat } from './palette.js';
import { collide } from './player.js';
import { KINDS, MOUNT_RANGE } from '../../../shared/vehicles.js';
import { BOUND } from '../../../shared/worldmap.js';
import { MARK } from './tracks.js';

// each vehicle is merged into one mesh per material (a handful of draw calls, not forty)
const part = (B, geo, name, matrix) => B.add(geo, name, matrix);
const finish = (B) => {
  const g = B.build();
  g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  return g;
};

// a red snowmobile, nose to +z
function snowmobile() {
  const g = new Batcher(0.012);
  part(g, new THREE.BoxGeometry(1.0, 0.42, 2.2), 'Red', M(0, 0.56, -0.05));
  part(g, new THREE.SphereGeometry(1, 16, 10).scale(0.52, 0.34, 0.72), 'Red', M(0, 0.66, 0.92));
  part(g, new THREE.BoxGeometry(0.78, 0.48, 0.04), 'Ice', M(0, 1.06, 0.48, 0, 1, 1, 1, -0.55));
  part(g, new THREE.BoxGeometry(0.62, 0.18, 1.05), 'Ink', M(0, 0.86, -0.42));
  part(g, new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6), 'RockDark', M(0, 1.14, 0.3, 0, 1, 1, 1, 0, Math.PI / 2));
  part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6), 'RockDark', M(0, 0.96, 0.36));
  for (const s of [-1, 1]) {
    part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), 'Ink', M(s * 0.44, 1.14, 0.3, 0, 1, 1, 1, 0, Math.PI / 2));
    part(g, new THREE.BoxGeometry(0.15, 0.06, 1.3), 'RockDark', M(s * 0.46, 0.05, 0.85));
    part(g, new THREE.BoxGeometry(0.15, 0.06, 0.3), 'RockDark', M(s * 0.46, 0.13, 1.55, 0, 1, 1, 1, -0.6));
    part(g, new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), 'RockDark', M(s * 0.46, 0.3, 0.9));
    part(g, new THREE.BoxGeometry(0.22, 0.05, 0.9), 'RockDark', M(s * 0.6, 0.42, -0.35));
  }
  part(g, new THREE.BoxGeometry(0.86, 0.34, 1.45), 'Ink', M(0, 0.2, -0.62));
  part(g, new THREE.SphereGeometry(0.13, 10, 8), 'EmitWarm', M(0, 0.68, 1.6));
  part(g, new THREE.BoxGeometry(0.5, 0.1, 0.06), 'EmitWarm', M(0, 0.6, -1.16));
  return finish(g);
}

// a wooden toboggan with a curled front, runners and a tow rope
function sled() {
  const g = new Batcher(0.012);
  part(g, new THREE.BoxGeometry(0.78, 0.06, 1.8), 'Wood', M(0, 0.26, -0.1));
  part(g, new THREE.TorusGeometry(0.22, 0.04, 6, 12, Math.PI * 0.9).scale(1.7, 1, 1), 'Wood', M(0, 0.48, 0.82, Math.PI / 2, 1, 1, 1, 0, 0));
  for (const s of [-1, 1]) {
    part(g, new THREE.BoxGeometry(0.06, 0.06, 1.95), 'RockDark', M(s * 0.32, 0.05, -0.05));
    part(g, new THREE.BoxGeometry(0.05, 0.22, 0.05), 'WoodDark', M(s * 0.32, 0.16, 0.5));
    part(g, new THREE.BoxGeometry(0.05, 0.22, 0.05), 'WoodDark', M(s * 0.32, 0.16, -0.7));
    part(g, new THREE.BoxGeometry(0.05, 0.06, 1.7), 'WoodDark', M(s * 0.4, 0.36, -0.12));
  }
  part(g, new THREE.TorusGeometry(0.16, 0.02, 4, 12), 'Red', M(0, 0.4, 1.02, 0, 1, 1, 1, Math.PI / 2));
  return finish(g);
}

// tilt to lie on the ground under a vehicle facing ry
function groundTilt(groundAt, x, z, ry, out) {
  const fx = Math.sin(ry);
  const fz = Math.cos(ry);
  const front = groundAt(x + fx * 1.1, z + fz * 1.1);
  const back = groundAt(x - fx * 1.1, z - fz * 1.1);
  const left = groundAt(x + fz * 0.6, z - fx * 0.6);
  const right = groundAt(x - fz * 0.6, z + fx * 0.6);
  out.pitch = Math.atan2(back - front, 2.2);
  out.roll = Math.atan2(right - left, 1.2);
  return out;
}

export class Vehicles {
  constructor(scene, groundAt, tracks) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.tracks = tracks;
    this.map = new Map();
    this.tpl = { snowmobile: snowmobile(), sled: sled() };
    for (const t of Object.values(this.tpl)) applyToon(t);
    this.tilt = {};
    this._bodies = [];
    this.traffic = new Map(); // remote id -> a snowmobile under a townsfolk driver
  }

  // [[id, kind, x, z, ry, rider], ...] from the welcome
  set(list) {
    for (const v of this.map.values()) this.scene.remove(v.mesh);
    this.map.clear();
    for (const [id, kind, x, z, ry, rider] of list ?? []) {
      const mesh = this.tpl[kind].clone();
      this.scene.add(mesh);
      this.map.set(id, { id, kind, x, z, ry, rider, mesh, pitch: 0, roll: 0, mark: null });
    }
  }

  // a 'veh' message: someone got on or off
  apply(m) {
    const v = this.map.get(m.id);
    if (!v) return;
    v.rider = m.rider;
    if (m.x !== undefined) Object.assign(v, { x: m.x, z: m.z, ry: m.ry });
  }

  // the free vehicle you're standing by
  nearFree(p) {
    let best = null;
    for (const v of this.map.values()) {
      if (v.rider) continue;
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < MOUNT_RANGE && (!best || d < best.d)) best = { v, d };
    }
    return best?.v ?? null;
  }

  // every vehicle is something you bump into (except the one you're on)
  bodies(mine = null) {
    const out = this._bodies;
    out.length = 0;
    for (const v of this.map.values()) if (v.id !== mine && v.mesh.visible) out.push({ type: 'c', x: v.x, z: v.z, r: v.kind === 'sled' ? 0.7 : 1.1 });
    for (const t of this.traffic.values()) if (t.mesh.visible) out.push({ type: 'c', x: t.x, z: t.z, r: 1.1 });
    return out;
  }

  // townsfolk drivers ride snowmobiles that aren't parked ones: give each one under them while they're in view
  traffic_(dt, remotes) {
    const riding = new Set([...this.map.values()].map((v) => v.rider).filter(Boolean));
    for (const r of remotes.map.values()) {
      const drives = r.bot && !r.npc && (r.anim.name === 'ride' || r.anim.name === 'rideidle') && !riding.has(r.id);
      let t = this.traffic.get(r.id);
      if (drives && !t) {
        t = { id: r.id, kind: 'snowmobile', mesh: this.tpl.snowmobile.clone(), pitch: 0, roll: 0, mark: null };
        this.scene.add(t.mesh);
        this.traffic.set(r.id, t);
      }
      if (!t) continue;
      t.mesh.visible = drives && r.lod !== 'far';
      if (!t.mesh.visible) continue;
      const p = r.yeti.root.position;
      Object.assign(t, { x: p.x, z: p.z, ry: r.yeti.root.rotation.y });
      this.place(dt, t, null);
      holdOn(r.yeti, t, IDLE.has(r.anim.name) ? ['L'] : ['L', 'R']);
    }
  }

  // put one on the ground, tilted with it, and lay its tracks
  place(dt, v, ride) {
    groundTilt(this.groundAt, v.x, v.z, v.ry, this.tilt);
    v.pitch += (this.tilt.pitch - v.pitch) * Math.min(1, dt * 10);
    v.roll += (this.tilt.roll - v.roll) * Math.min(1, dt * 10);
    const air = ride && v === ride.v && ride.air;
    const y = air ? ride.y : this.groundAt(v.x, v.z);
    // a snowmobile with someone on it idles with a little engine shake
    const shake = v.kind === 'snowmobile' && (v.rider || this.traffic.has(v.id)) ? Math.sin(performance.now() * 0.07) * 0.006 : 0;
    v.mesh.position.set(v.x, y + shake, v.z);
    v.mesh.rotation.set(v.pitch, v.ry, v.roll, 'YXZ');
    if (!air && this.tracks) {
      const moved = v.mark ? Math.hypot(v.x - v.mark.x, v.z - v.mark.z) : 0;
      if (!v.mark || moved > 3) v.mark = { x: v.x, z: v.z };
      else if (moved > 0.6) {
        const gap = v.kind === 'sled' ? 0.32 : 0.36;
        for (const s of [-1, 1]) this.tracks.add(v.x + Math.cos(v.ry) * gap * s, v.z - Math.sin(v.ry) * gap * s, v.ry, MARK.CARVE, 0.22, 0.75, 0.9);
        v.mark = { x: v.x, z: v.z };
      }
    }
  }

  // place every vehicle: parked ones on the ground, ridden ones under their rider; leave tracks behind the moving ones
  update(dt, myId, ride, remotes, camPos, me = null) {
    for (const r of remotes.map.values()) {
      if (!RIDING.has(r.anim.name)) letGo(r.yeti);
      const kind = r.anim.name === 'ride' ? 'snowmobile' : r.anim.name === 'sled' ? 'sled' : null;
      const ry = r.yeti.root.rotation.y;
      if (kind && r.lod !== 'far' && dt > 0) {
        let turn = ry - (r._ry ?? ry);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
        r._steer = (r._steer ?? 0) + (Math.max(-1, Math.min(1, -turn / 1.4)) - (r._steer ?? 0)) * Math.min(1, dt * 6);
        lean(r.yeti, kind, r._steer, 0, 0);
      }
      r._ry = ry;
    }
    this.traffic_(dt, remotes);
    for (const v of this.map.values()) {
      if (v.rider && v.rider === myId && ride.v === v) {
        v.x = ride.x;
        v.z = ride.z;
        v.ry = ride.heading;
      } else if (v.rider) {
        const p = remotes.pos(v.rider);
        const r = remotes.map.get(v.rider);
        if (p) {
          v.x = p.x;
          v.z = p.z;
          v.ry = r.yeti.root.rotation.y;
        }
      }
      // parked ones far off aren't worth drawing
      v.mesh.visible = !!v.rider || !camPos || Math.hypot(v.x - camPos.x, v.z - camPos.z) < 140;
      if (v.mesh.visible) this.place(dt, v, ride);
      // whoever's on it holds on (only once they're sat down: not while climbing on or off)
      if (!v.rider) continue;
      const who = v.rider === myId ? me : remotes.map.get(v.rider);
      const name = who?.anim?.name;
      if (who && RIDING.has(name) && (v.rider !== myId || ride.phase === 'go')) holdOn(who.yeti, v, IDLE.has(name) && v.kind === 'snowmobile' ? ['L'] : ['L', 'R']);
    }
  }
}

// the rider moves with the ride, on top of the riding pose (after the mixer each frame):
// steer -1..1 (right +), accel -1..1 (throttle +, brake -), air: off the ground
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
function nudge(bone, x, y, z) {
  if (bone) bone.quaternion.multiply(_q.setFromEuler(_e.set(x, y, z)));
}
export function lean(yeti, kind, steer, accel, air) {
  const b = (yeti._rideBones ??= Object.fromEntries(['hips', 'chest', 'head', 'upper_arm_L', 'upper_arm_R', 'forearm_L', 'forearm_R', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R'].map((n) => [n, yeti.root.getObjectByName(n)])));
  if (kind === 'sled') {
    // lean the whole body to steer; dig the heels in to brake; arms out when airborne
    nudge(b.hips, 0, 0, steer * 0.32);
    nudge(b.chest, -accel * 0.1, 0, steer * 0.12);
    nudge(b.head, 0, -steer * 0.3, 0);
    const brake = Math.max(0, -accel);
    nudge(b.thigh_L, brake * 0.55, 0, 0);
    nudge(b.thigh_R, brake * 0.55, 0, 0);
    nudge(b.shin_L, brake * 0.5, 0, 0);
    nudge(b.shin_R, brake * 0.5, 0, 0);
  } else {
    // lean into the turn, turn the bars (one arm forward, one back), look where you're going;
    // sit back on the throttle, forward on the brakes
    nudge(b.hips, 0, 0, steer * 0.16);
    nudge(b.chest, -accel * 0.14, -steer * 0.12, steer * 0.12);
    nudge(b.head, accel * 0.06, -steer * 0.4, 0);
    nudge(b.upper_arm_L, -steer * 0.3, 0, 0);
    nudge(b.upper_arm_R, steer * 0.3, 0, 0);
    nudge(b.forearm_L, steer * 0.2, 0, 0);
    nudge(b.forearm_R, -steer * 0.2, 0, 0);
  }
  if (air) {
    nudge(b.upper_arm_L, -0.2, 0, 0.6 * air);
    nudge(b.upper_arm_R, -0.2, 0, -0.6 * air);
    nudge(b.chest, -0.15 * air, 0, 0);
  }
}

// where the hands hold on, in the vehicle's own space (the yeti's left hand is on the +x side)
const GRIPS = {
  snowmobile: { L: new THREE.Vector3(0.44, 1.14, 0.3), R: new THREE.Vector3(-0.44, 1.14, 0.3) },
  sled: { L: new THREE.Vector3(0.42, 0.38, 0.3), R: new THREE.Vector3(-0.42, 0.38, 0.3) },
};
const UPPER = 0.49; // arm bone lengths (yeti-model.js)
const FORE = 0.5;
const DOWN = new THREE.Vector3(0, -1, 0);
const _S = new THREE.Vector3();
const _T = new THREE.Vector3();
const _D = new THREE.Vector3();
const _P = new THREE.Vector3();
const _N = new THREE.Vector3();
const _U = new THREE.Vector3();
const _E = new THREE.Vector3();
const _F = new THREE.Vector3();
const _Q1 = new THREE.Quaternion();
const _Q2 = new THREE.Quaternion();
const _QP = new THREE.Quaternion();

// bend an arm so its wrist reaches target (world), elbow toward pole (world)
function reach(upper, fore, hand, target, pole) {
  upper.getWorldPosition(_S);
  _D.subVectors(target, _S);
  const d = Math.min(_D.length(), (UPPER + FORE) * 0.995);
  _D.normalize();
  const cosA = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d);
  const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
  _P.subVectors(pole, _S);
  _N.crossVectors(_D, _P).normalize();
  _U.copy(_D).applyAxisAngle(_N, A);
  if (_U.dot(_P) < _D.dot(_P)) _U.copy(_D).applyAxisAngle(_N, -A); // elbow on the pole's side
  _E.copy(_S).addScaledVector(_U, UPPER);
  _F.subVectors(target, _E).normalize();
  // world rotations that turn the bind pose's "down" into those directions, then into each bone's parent space
  upper.parent.getWorldQuaternion(_QP);
  _Q1.setFromUnitVectors(DOWN, _U);
  upper.quaternion.copy(_QP.invert()).multiply(_Q1);
  _Q2.setFromUnitVectors(DOWN, _F);
  fore.quaternion.copy(_Q1.invert()).multiply(_Q2);
  hand.quaternion.setFromAxisAngle(_N.set(1, 0, 0), 0.35); // fingers curled round the grip
}

// the rider holds on: hands to the grips (sides: which hands), tilted with the vehicle
export function holdOn(yeti, v, sides = ['L', 'R']) {
  const b = (yeti._gripBones ??= Object.fromEntries(['L', 'R'].flatMap((s) => [[`u${s}`, yeti.root.getObjectByName(`upper_arm_${s}`)], [`f${s}`, yeti.root.getObjectByName(`forearm_${s}`)], [`h${s}`, yeti.root.getObjectByName(`hand_${s}`)]])));
  yeti.root.rotation.order = 'YXZ';
  yeti.root.rotation.x = v.pitch;
  yeti.root.rotation.z = v.roll;
  yeti.root.updateMatrixWorld(true);
  v.mesh.updateMatrixWorld(true);
  for (const s of sides) {
    _T.copy(GRIPS[v.kind][s]).add(_P.set(0, 0.08, -0.03)).applyMatrix4(v.mesh.matrixWorld);
    const side = s === 'L' ? 1 : -1;
    const pole = _E.set(side * 0.9, -0.6, -0.5).applyMatrix4(v.mesh.matrixWorld).clone();
    reach(b[`u${s}`], b[`f${s}`], b[`h${s}`], _T.clone(), pole);
    yeti.root.updateMatrixWorld(true);
  }
  yeti._tilted = true;
}

// back on your feet: no more tilt
export function letGo(yeti) {
  if (!yeti?._tilted) return;
  yeti.root.rotation.x = 0;
  yeti.root.rotation.z = 0;
  yeti._tilted = false;
}

const IDLE = new Set(['rideidle', 'sledidle']);
const RIDING = new Set(['ride', 'rideidle', 'sled', 'sledidle']);

// riding one yourself: local physics, the yeti sat on top
export class Ride {
  constructor(groundAt) {
    this.groundAt = groundAt;
    this.v = null;
    this.tmp = new THREE.Vector3();
  }

  start(v) {
    this.v = v;
    this.kind = KINDS[v.kind];
    this.x = v.x;
    this.z = v.z;
    this.heading = v.ry;
    this.speed = 0;
    this.y = this.groundAt(v.x, v.z);
    this.vy = 0;
    this.air = false;
  }

  stop() {
    this.v = null;
  }

  // returns how hard you hit something (m/s), for a bump sound and a puff
  update(dt, input, colliders) {
    const sled = this.v.kind === 'sled';
    const { x: steer, y: drive } = input.axis();
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    // the hill: downhill ahead pulls you on, uphill holds you back (the sled feels it most)
    const g0 = this.groundAt(this.x, this.z);
    const slope = g0 - this.groundAt(this.x + fx, this.z + fz);
    let acc = 9.8 * slope * (sled ? 0.9 : 0.55);
    if (!this.air) {
      if (sled) {
        if (drive > 0 && this.speed < 3) acc += 2.5; // a push on the flat
        if (drive < 0) acc -= this.speed > 0 ? 9 : 0;
      } else {
        if (drive > 0) acc += 9;
        if (drive < 0) acc -= this.speed > 0.5 ? 15 : 5;
      }
    }
    this.speed += acc * dt;
    // snow drag and friction
    this.speed -= this.speed * (sled ? 0.05 : 0.22) * dt;
    const fr = (sled ? 0.5 : 1.2) * dt;
    this.speed = Math.abs(this.speed) < fr ? 0 : this.speed - Math.sign(this.speed) * fr;
    this.speed = Math.max(-this.kind.reverse, Math.min(this.kind.max, this.speed));
    // steering bites harder with speed (and turns the other way in reverse)
    if (!this.air) {
      const bite = Math.min(1, Math.abs(this.speed) / 5) * Math.sign(this.speed || 1);
      this.heading -= steer * (sled ? 1.2 : 2.0) * Math.max(0.25, bite) * dt;
    }
    const nx = this.x + Math.sin(this.heading) * this.speed * dt;
    const nz = this.z + Math.cos(this.heading) * this.speed * dt;
    // bump into things: you stop short
    const p = { x: nx, z: nz };
    collide(p, colliders, sled ? 0.7 : 1.0);
    let hit = 0;
    const pushed = Math.hypot(p.x - nx, p.z - nz);
    if (pushed > 0.02) {
      hit = Math.abs(this.speed);
      this.speed *= 0.35;
    }
    const r = Math.max(Math.abs(p.x), Math.abs(p.z));
    if (r > BOUND) {
      p.x *= BOUND / r;
      p.z *= BOUND / r;
      this.speed *= 0.5;
    }
    const before = this.y;
    this.x = p.x;
    this.z = p.z;
    // over a crest you leave the ground; gravity brings you back
    const g = this.groundAt(this.x, this.z);
    if (this.air) {
      this.vy -= 15 * dt;
      this.y += this.vy * dt;
      if (this.y <= g) {
        this.y = g;
        this.vy = 0;
        this.air = false;
      }
    } else if (before - g > 0.4 && Math.abs(this.speed) > 9) {
      this.air = true;
      this.vy = 0.5;
      this.y = before;
    } else this.y = g;
    return hit;
  }
}

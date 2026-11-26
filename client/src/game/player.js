// The local player's yeti: camera-relative movement, run, jump, emotes, collisions, animation blending.
import * as THREE from 'three';
import { EMOTE_KEYS } from './input.js';
import { BOX_OUT } from './world.js';
import { Animator } from './yeti.js';

// on a slope the body stands at the ground under its middle, so the downhill foot hangs in the air: drop the body a
// little so both feet touch (the uphill one sinks a touch into the snow). Players, others and townsfolk (remotes.js).
export function standDrop(groundAt, x, z) {
  const e = 0.35;
  const gx = groundAt(x + e, z) - groundAt(x - e, z);
  const gz = groundAt(x, z + e) - groundAt(x, z - e);
  return Math.min(0.16, (Math.hypot(gx, gz) / (2 * e)) * 0.22);
}

const WALK = 2.1;
const RUN = 4.6;
const RADIUS = 0.45;
const GRAVITY = 13;
const JUMP_V = 4.8;
const ONE_SHOTS = new Set(['jump', 'throw']);

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function collide(p, colliders, radius = RADIUS) {
  for (const c of colliders) {
    if (c.type === 'c') {
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 1e-10) {
        const d = Math.sqrt(d2);
        p.x = c.x + (dx / d) * min;
        p.z = c.z + (dz / d) * min;
      }
    } else if (c.type === 'ring') {
      // the village fence: a circle round the middle you can't cross, except through its gates
      const d = Math.hypot(p.x, p.z);
      if (Math.abs(d - c.r) >= c.w + radius || d < 1e-6) continue;
      if (c.gates.some((g) => p.x * Math.cos(g) + p.z * Math.sin(g) > 0 && Math.abs(-p.x * Math.sin(g) + p.z * Math.cos(g)) < c.gateHalf - radius)) continue;
      const to = d < c.r ? c.r - c.w - radius : c.r + c.w + radius;
      p.x *= to / d;
      p.z *= to / d;
    } else {
      const cr = Math.cos(c.ry);
      const sr = Math.sin(c.ry);
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      let lx = dx * cr - dz * sr;
      let lz = dx * sr + dz * cr;
      if (Math.abs(lx) > c.hw + radius || Math.abs(lz) > c.hd + radius) continue;
      const qx = Math.max(-c.hw, Math.min(c.hw, lx));
      const qz = Math.max(-c.hd, Math.min(c.hd, lz));
      const ex = lx - qx;
      const ez = lz - qz;
      const d = Math.hypot(ex, ez);
      if (d >= radius) continue;
      if (d > 1e-5) {
        lx = qx + (ex / d) * radius;
        lz = qz + (ez / d) * radius;
      } else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) {
        lx = Math.sign(lx || 1) * (c.hw + radius);
      } else {
        lz = Math.sign(lz || 1) * (c.hd + radius);
      }
      p.x = c.x + lx * cr + lz * sr;
      p.z = c.z - lx * sr + lz * cr;
    }
  }
}

export class Player {
  constructor(yeti) {
    this.yeti = yeti;
    this.root = yeti.root;
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.onGround = true;
    this.emote = null;
    this.anim = new Animator(yeti);
    this.active = null;
    this.activeName = null;
    this.to('idle', { fade: 0 });
    this.groundAt = () => 0; // main.js hands over the open world's height map
  }

  // a move that plays through (a roll, a swing, being knocked down): nothing else takes over for secs (lane G)
  play(name, secs, opts = {}) {
    this.emote = null;
    this.to(name, { once: true, fade: 0.06, ...opts });
    this.hold = secs;
  }

  to(name, opts) {
    this.anim.to(name, opts);
    this.active = this.anim.active;
    this.activeName = this.anim.name;
  }

  // colliders: the town's fixed things; bodies: other yetis right now (you can't walk through them)
  update(dt, input, camYaw, colliders, bodies = null) {
    // knocked down: no moving (lane G)
    const stunned = (this.stunned ?? 0) > 0;
    if (stunned) this.stunned -= dt;
    const { x, y } = stunned ? { x: 0, y: 0 } : input.axis();
    const mag = Math.min(1, Math.hypot(x, y));
    for (const [code, clip] of EMOTE_KEYS) {
      if (!stunned && input.consume(code)) {
        this.emote = clip;
        if (ONE_SHOTS.has(clip)) this.yeti.actions[clip]?.reset();
      }
    }
    if (!stunned && input.consume('Space') && this.onGround) {
      this.vy = JUMP_V;
      this.onGround = false;
      this.emote = null;
      this.to('jump', { once: true, fade: 0.08, timeScale: 1.25 });
    }

    const speed = mag > 0.08 ? (input.running() ? RUN : WALK) * mag * (this.speedMul ?? 1) : 0;
    const dir = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw)).multiplyScalar(x);
    dir.addScaledVector(new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw)), y);
    if (dir.lengthSq() > 1e-6) dir.normalize();
    if (this.boost?.t > 0) {
      // a roll carries you (lane G)
      this.boost.t -= dt;
      this.vel.set(this.boost.vx, 0, this.boost.vz);
    } else this.vel.lerp(dir.multiplyScalar(speed), 1 - Math.exp(-dt * (speed > 0 ? 9 : 12)));

    const p = this.root.position;
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    // a strong wind leans on you (heavy snow, the blizzard)
    if (this.wind && this.onGround) {
      p.x += this.wind.x * dt;
      p.z += this.wind.z * dt;
    }
    collide(p, colliders);
    if (bodies) collide(p, bodies);
    // the end of the world: past the shore the ice goes on (the box shifts you back long before this: lane Q)
    const edge = Math.max(Math.abs(p.x), Math.abs(p.z));
    if (edge > BOX_OUT + 4) {
      p.x *= (BOX_OUT + 4) / edge;
      p.z *= (BOX_OUT + 4) / edge;
    }
    const ground = this.groundAt(p.x, p.z);
    if (this.onGround) {
      // walking: follow the ground down slopes (a small drop), walk off anything bigger
      if (p.y - ground > 0.45) {
        this.onGround = false;
        this.vy = 0;
      } else p.y = ground - standDrop(this.groundAt, p.x, p.z);
    }
    if (!this.onGround) {
      this.vy -= GRAVITY * dt;
      p.y += this.vy * dt;
      if (p.y <= ground) {
        p.y = ground;
        this.vy = 0;
        this.onGround = true;
      }
    }

    const hv = Math.hypot(this.vel.x, this.vel.z);
    if (hv > 0.25) this.root.rotation.y = lerpAngle(this.root.rotation.y, Math.atan2(this.vel.x, this.vel.z), 1 - Math.exp(-dt * 12));

    if ((this.hold ?? 0) > 0) this.hold -= dt; // (a move playing through)
    else if (this.onGround) {
      if (hv > 0.2) {
        this.emote = null;
        if (hv > 3.3) this.to('run', { timeScale: hv / 5 });
        else this.to('walk', { timeScale: Math.max(0.5, hv / 2) });
      } else if (this.emote) {
        const once = ONE_SHOTS.has(this.emote);
        this.to(this.emote, { once });
        if (once && this.active && !this.active.isRunning()) this.emote = null;
      } else this.to('idle');
    }
    this.yeti.mixer.update(dt);
  }
}

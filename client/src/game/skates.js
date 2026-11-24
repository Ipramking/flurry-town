// Skating (GTA pass, lane N3): on the Frozen Lake with skates on (borrowed free at the rink's rental hut), you glide.
// - W pushes off in strides: hold it for a steady stride, or tap it in rhythm for a stronger push.
// - A/D carve: tighter when you're slow, sweeping at speed, and the edges bite so you go where you point.
// - S: a hockey stop that sprays the ice, or, when you're slow, skating backwards.
// - Space jumps. Hold A or D in the air to spin: land square (whole turns) for a clean jump, or tumble.
// - Hold Q to spin on the spot (the Flurry Spin).
// - Hold Shift to spiral: a glide on one leg (it barely slows you).
// - Quick left-right carves, one after another, are footwork.
// A program (the Frost Cup, lane N5) hears about each move as it's done: { spin: s }, { spiral: s }, { footwork: n }.
// - The rink's boards bounce you back.
import { collide } from './player.js';

const VMAX = 8.4; // m/s (under the server's walking limit: skating is on foot)
const STRIDE_T = 0.42; // s between strides when you hold W
const PUSH = 1.25; // m/s each stride adds
const RHYTHM_BONUS = 1.4; // a stride tapped in good rhythm pushes this much harder
const GLIDE_DAMP = 0.1; // per second: ice barely slows you
const GRIP = 6; // per second: sideways sliding dies away (the edges bite)
const CARVE = 2.6; // rad/s at a standstill
const JUMP_V = 4.8;
const GRAVITY = 15;
const TAU = Math.PI * 2;
// our own names for the jumps, by how many turns
const JUMPS = ['Hop', 'Flurry Spin', 'Yeti Loop', 'Double Snowflake', 'Aurora Twirl'];

export class Skates {
  constructor(groundAt) {
    this.groundAt = groundAt;
    this.on = false; // wearing them
    this.active = false; // skating right now (on the ice)
    this.vx = 0;
    this.vz = 0;
    this.heading = 0;
    this.y = 0;
    this.vy = 0;
    this.air = false;
    this.spin = 0; // turned in the air so far (rad)
    this.twirl = 0; // spinning on the spot (rad)
    this.strideT = 0;
    this.lastTap = 0;
    this.tumbleT = 0;
    this.spiralT = 0;
    this.lastSide = 0; // the last way you carved (footwork: quick changes)
    this.changes = 0;
    this.changeT = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  // onto the ice: carry on with how you were moving
  begin(player) {
    this.active = true;
    this.heading = player.root.rotation.y;
    this.vx = player.vel.x;
    this.vz = player.vel.z;
    this.y = player.root.position.y;
    this.vy = 0;
    this.air = false;
    this.spin = 0;
    this.twirl = 0;
  }

  // off the ice (or the skates off): walking again, still moving a little
  end(player) {
    this.active = false;
    player.vel.set(this.vx * 0.5, 0, this.vz * 0.5);
    player.root.rotation.set(0, this.heading, 0);
  }

  // one frame on the ice. Returns { spray } (a hockey stop), { landed: { clean, turns, name } }, or null
  update(dt, player, input, colliders, now) {
    const ax = input ? input.axis() : { x: 0, y: 0 };
    const p = player.root.position;
    let ev = null;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    let fwd = this.vx * fx + this.vz * fz;
    let lat = this.vx * fz - this.vz * fx;
    const ground = this.groundAt(p.x, p.z);
    this.tumbleT = Math.max(0, this.tumbleT - dt);
    const down = this.tumbleT > 0;
    if (!this.air && !down) {
      // carving: tighter when slow
      const rate = CARVE / (1 + Math.abs(fwd) * 0.16);
      this.heading += -ax.x * rate * dt;
      // strides
      const tapped = input?.pressed?.has('KeyW');
      if (tapped) {
        const gap = now - this.lastTap;
        this.lastTap = now;
        if (gap > 0.28 && gap < 0.6 && fwd < VMAX) {
          fwd += PUSH * RHYTHM_BONUS;
          this.strideT = STRIDE_T;
        }
      }
      if (ax.y > 0) {
        this.strideT -= dt;
        if (this.strideT <= 0 && fwd < VMAX) {
          fwd += PUSH;
          this.strideT = STRIDE_T;
        }
      } else this.strideT = 0;
      // S: a hockey stop at speed, skating backwards when slow
      if (ax.y < 0) {
        if (Math.abs(fwd) > 2.5) {
          fwd *= Math.exp(-4.5 * dt);
          lat *= Math.exp(-4 * dt);
          ev = { spray: true };
        } else fwd = Math.max(-2.6, fwd - 3.2 * dt);
      }
      // Space: jump
      if (input?.consume?.('Space')) {
        this.air = true;
        this.vy = JUMP_V + Math.min(1.8, Math.abs(fwd) * 0.26); // (a faster skater jumps higher: at full speed a double fits)
        this.spin = 0;
        player.to('jump', { once: true, fade: 0.08, timeScale: 1.1 });
      }
      // hold Q: spin on the spot (let go: a spin, if it lasted)
      const twirling = input?.keys?.has('KeyQ') && Math.abs(fwd) < 2.2;
      if (twirling) {
        this.twirlT = (this.twirlT ?? 0) + dt;
        this.twirl += dt * (8 + Math.min(6, this.twirl * 0.4));
        fwd *= Math.exp(-1.5 * dt);
      } else {
        if ((this.twirlT ?? 0) >= 1) ev = { ...ev, spin: Math.round(this.twirlT * 10) / 10 };
        this.twirlT = 0;
        this.twirl = 0;
      }
      // hold Shift at speed: a spiral, gliding on one leg (let go, or slow down: a spiral, if it lasted)
      const spiraling = (input?.keys?.has('ShiftLeft') || input?.keys?.has('ShiftRight')) && Math.abs(fwd) > 2.6 && !twirling;
      if (spiraling) this.spiralT += dt;
      else {
        if (this.spiralT >= 1) ev = { ...ev, spiral: Math.round(this.spiralT * 10) / 10 };
        this.spiralT = 0;
      }
      // footwork: quick changes of edge, left, right, left (each within 0.7 s of the last)
      const side = Math.abs(ax.x) > 0.5 ? Math.sign(ax.x) : 0;
      this.changeT += dt;
      if (side && side !== this.lastSide && Math.abs(fwd) > 1.2) {
        if (this.lastSide && this.changeT < 0.7) this.changes++;
        else this.changes = 1;
        this.changeT = 0;
        this.lastSide = side;
      }
      if (this.changeT > 0.9) {
        if (this.changes >= 4) ev = { ...ev, footwork: this.changes };
        this.changes = 0;
        this.lastSide = 0;
      }
    } else if (this.air) {
      // in the air: A or D spins you
      if (Math.abs(ax.x) > 0.2) this.spin += -Math.sign(ax.x) * 14 * dt;
    }
    // the ice: hardly any drag; the edges kill sideways sliding (less when you're down)
    fwd *= Math.exp(-GLIDE_DAMP * dt * (down ? 6 : this.spiralT > 0 ? 0.4 : 1));
    lat *= Math.exp(-(down ? 1.5 : GRIP) * dt);
    if (fwd > VMAX) fwd = VMAX;
    const hx = Math.sin(this.heading);
    const hz = Math.cos(this.heading);
    this.vx = hx * fwd + hz * lat;
    this.vz = hz * fwd - hx * lat;
    const bx = p.x + this.vx * dt;
    const bz = p.z + this.vz * dt;
    p.x = bx;
    p.z = bz;
    collide(p, colliders);
    // the boards: bounce off them
    const cx = p.x - bx;
    const cz = p.z - bz;
    const cl = Math.hypot(cx, cz);
    if (cl > 1e-4) {
      const nx = cx / cl;
      const nz = cz / cl;
      const into = this.vx * nx + this.vz * nz;
      if (into < 0) {
        this.vx -= 1.6 * into * nx;
        this.vz -= 1.6 * into * nz;
        if (into < -4) ev = { bump: -into };
      }
    }
    // up and down: the jump's arc, else on the ice
    if (this.air) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) {
        this.y = ground;
        this.air = false;
        const turns = Math.round(Math.abs(this.spin) / TAU);
        const off = Math.abs(Math.abs(this.spin) - turns * TAU);
        const clean = off < 0.85; // (about 50 degrees either side of a whole turn)
        if (clean) {
          ev = { landed: { clean, turns, name: JUMPS[Math.min(turns, JUMPS.length - 1)] } };
          player.to('skate', { fade: 0.15 });
        } else {
          ev = { landed: { clean, turns } };
          this.tumbleT = 1.1;
          player.to('hit', { once: true, fade: 0.05 });
        }
        this.heading += this.spin; // you land facing where the spin left you
        this.spin = 0;
      }
    } else this.y = ground;
    p.y = this.y;
    // how you look: the skating stride, gliding, standing; the spin (in the air or on the spot)
    const sp = Math.hypot(this.vx, this.vz);
    if (!this.air && !down) {
      const want = this.spiralT > 0 ? 'spiral' : sp > 0.6 || this.twirl > 0 ? 'skate' : 'idle';
      if (player.activeName !== want) player.to(want, { fade: want === 'spiral' ? 0.35 : 0.25, timeScale: want === 'skate' ? Math.max(0.6, Math.min(1.5, sp / 5)) : 1 });
    }
    player.root.rotation.set(0, this.heading + this.spin + this.twirl, 0);
    player.vel.set(this.vx, 0, this.vz);
    player.onGround = !this.air;
    player.yeti.mixer.update(dt);
    return ev;
  }
}

// Ice Brawl (GTA pass, lane N7), the owner's ice fight. Rules and physics, shared by the server (the referee:
// server/src/arena.js) and the client (prediction for your own yeti). Built on Ice Sumo's (shared/sumo.js): yetis are
// discs sliding on a round circle of rink ice that cracks and shrinks; slide off the edge and you're out (a splash,
// and you pop up on the bank, shivering and cheering). Last yeti on the ice wins. Nobody gets hurt.
// The moves:
// - Shove: a quick push.
// - Brace: hold to plant your feet (heavier, slower).
// - Belly Slide: hold to wind up, let go to launch flat on your belly. A huge hit if you connect, but you slide on
//   past if you miss.
// - Spin: a spinning twirl that bounces anyone who touches you.
// Power-ups appear on the ice; touch one to take it:
// - Big Mittens: shoves hit twice as hard.
// - Super Wax: you fly.
// - Grip Boots: you barely slide, and you're hard to move.
// - Frost Puff: the nearest rival freezes for a moment.
export const BRAWL = {
  R0: 11.5, // the circle's radius at the start (m)
  R1: 5.2,
  SHRINK_FROM: 15,
  SHRINK_TO: 70,
  COLLAPSE_TO: 110,
  ACCEL: 15,
  DAMP: 1.15,
  MAX_SPEED: 5.8,
  BODY: 0.55,
  SHOVE_SPEED: 10.5,
  SHOVE_TIME: 0.3,
  SHOVE_COOLDOWN: 1.4,
  SHOVE_PUNCH: 1.7,
  BRACE_MASS: 2.4,
  BRACE_SLOW: 0.42,
  CHARGE_MAX: 1.0, // s of wind-up for the full Belly Slide
  SLIDE_SPEED: [8, 17], // m/s: barely wound up .. fully
  SLIDE_TIME: 0.75,
  SLIDE_PUNCH: 2.3,
  SLIDE_COOLDOWN: 2.6,
  SPIN_TIME: 0.9,
  SPIN_PUNCH: 1.9,
  SPIN_COOLDOWN: 3.2,
  RESTITUTION: 0.75,
  POWER_EVERY: 8, // s between power-ups (at most POWER_MAX on the ice)
  POWER_MAX: 2,
  POWER_KINDS: ['mittens', 'wax', 'grip', 'frost'],
  POWER_TIME: { mittens: 10, wax: 6, grip: 8 },
  FREEZE_TIME: 1.6,
  MAX_PLAYERS: 8,
  MIN_FIGHTERS: 4,
};
export const POWER_NAMES = { mittens: 'Big Mittens', wax: 'Super Wax', grip: 'Grip Boots', frost: 'Frost Puff' };

export function circleRadius(t) {
  const S = BRAWL;
  if (t <= S.SHRINK_FROM) return S.R0;
  if (t <= S.SHRINK_TO) return S.R0 + (S.R1 - S.R0) * ((t - S.SHRINK_FROM) / (S.SHRINK_TO - S.SHRINK_FROM));
  return Math.max(0, S.R1 * (1 - (t - S.SHRINK_TO) / (S.COLLAPSE_TO - S.SHRINK_TO)));
}

export function spawn(i, n) {
  const a = (i / n) * Math.PI * 2 + Math.PI / 2;
  const r = BRAWL.R0 * 0.62;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}

export function makeYeti(id, i, n) {
  const s = spawn(i, n);
  return { id, x: s.x, z: s.z, vx: 0, vz: 0, ry: s.ry, shoveT: 0, cool: 0, brace: false, out: false, outAt: 0, sink: 0, hitT: 0, charge: 0, slideT: 0, slideCool: 0, spinT: 0, spinCool: 0, power: null, powerT: 0, frozenT: 0 };
}

export function newWorld(seed = 1) {
  return { t: 0, R: BRAWL.R0, yetis: [], powers: [], nextPower: BRAWL.POWER_EVERY * 0.6, nextId: 1, seed };
}

// a little deterministic random from the world (the server and the client agree on where power-ups land)
function rand(w) {
  w.seed = (w.seed * 16807) % 2147483647 || 1;
  return w.seed / 2147483647;
}

const isSliding = (y) => y.slideT > 0;
const mass = (y) => (y.brace ? BRAWL.BRACE_MASS : 1) * (y.shoveT > 0 ? 1.4 : 1) * (isSliding(y) ? 1.8 : 1) * (y.power === 'grip' ? 2 : 1);
const punch = (y) => (y.shoveT > 0 ? BRAWL.SHOVE_PUNCH * (y.power === 'mittens' ? 2 : 1) : 1) * (isSliding(y) ? BRAWL.SLIDE_PUNCH : 1) * (y.spinT > 0 ? BRAWL.SPIN_PUNCH : 1);

// one fixed step. inputs: Map id -> { mx, mz (stick), shove (pressed), brace (held), charge (held), spin (pressed) }
// returns events: [{ k: 'shove'|'slide'|'spin'|'bump'|'out'|'power'|'freeze', id, by?, power?, kind? }]
export function step(world, inputs, dt) {
  const S = BRAWL;
  const ev = [];
  world.t += dt;
  const R = circleRadius(world.t);
  world.R = R;
  // power-ups: one now and then, somewhere well inside the circle
  world.nextPower -= dt;
  if (world.nextPower <= 0 && R > 3) {
    world.nextPower = S.POWER_EVERY;
    if (world.powers.length < S.POWER_MAX) {
      const a = rand(world) * Math.PI * 2;
      const r = Math.sqrt(rand(world)) * R * 0.6;
      world.powers.push({ id: world.nextId++, kind: S.POWER_KINDS[Math.floor(rand(world) * S.POWER_KINDS.length)], x: Math.cos(a) * r, z: Math.sin(a) * r });
    }
  }
  for (const y of world.yetis) {
    if (y.out) {
      y.sink = Math.min(3, y.sink + dt * 2.2);
      continue;
    }
    const inp = y.frozenT > 0 ? {} : (inputs.get(y.id) ?? {});
    let mx = Number(inp.mx) || 0;
    let mz = Number(inp.mz) || 0;
    const m = Math.hypot(mx, mz);
    if (m > 1) {
      mx /= m;
      mz /= m;
    }
    y.frozenT = Math.max(0, y.frozenT - dt);
    y.cool = Math.max(0, y.cool - dt);
    y.slideCool = Math.max(0, y.slideCool - dt);
    y.spinCool = Math.max(0, y.spinCool - dt);
    y.hitT = Math.max(0, y.hitT - dt);
    y.spinT = Math.max(0, y.spinT - dt);
    if (y.powerT > 0) {
      y.powerT -= dt;
      if (y.powerT <= 0) y.power = null;
    }
    const busy = y.shoveT > 0 || y.slideT > 0;
    y.brace = !!inp.brace && !busy && y.charge <= 0;
    const face = () => {
      const fx = Math.hypot(mx, mz) > 0.2 ? mx : Math.sin(y.ry);
      const fz = Math.hypot(mx, mz) > 0.2 ? mz : Math.cos(y.ry);
      const f = Math.hypot(fx, fz) || 1;
      return [fx / f, fz / f];
    };
    // the Belly Slide: wind it up (you slow right down), then let go
    if (inp.charge && !busy && y.slideCool <= 0) {
      y.charge = Math.min(S.CHARGE_MAX, y.charge + dt);
    } else if (y.charge > 0) {
      const k = y.charge / S.CHARGE_MAX;
      const [fx, fz] = face();
      const sp = S.SLIDE_SPEED[0] + (S.SLIDE_SPEED[1] - S.SLIDE_SPEED[0]) * k;
      y.vx = fx * sp;
      y.vz = fz * sp;
      y.slideT = S.SLIDE_TIME * (0.6 + 0.4 * k);
      y.slideCool = S.SLIDE_COOLDOWN;
      y.charge = 0;
      ev.push({ k: 'slide', id: y.id, power: Math.round(k * 100) / 100 });
    }
    if (inp.shove && y.cool <= 0 && !y.brace && !busy && y.charge <= 0) {
      const [fx, fz] = face();
      y.vx = fx * S.SHOVE_SPEED;
      y.vz = fz * S.SHOVE_SPEED;
      y.shoveT = S.SHOVE_TIME;
      y.cool = S.SHOVE_COOLDOWN;
      ev.push({ k: 'shove', id: y.id });
    }
    if (inp.spin && y.spinCool <= 0 && !busy) {
      y.spinT = S.SPIN_TIME;
      y.spinCool = S.SPIN_COOLDOWN;
      ev.push({ k: 'spin', id: y.id });
    }
    if (y.shoveT > 0) y.shoveT = Math.max(0, y.shoveT - dt);
    if (y.slideT > 0) {
      y.slideT = Math.max(0, y.slideT - dt);
    } else if (y.shoveT <= 0) {
      const slow = (y.brace ? S.BRACE_SLOW : 1) * (y.charge > 0 ? 0.35 : 1) * (y.spinT > 0 ? 0.6 : 1);
      const fast = y.power === 'wax' ? 1.5 : 1;
      y.vx += mx * S.ACCEL * slow * fast * dt;
      y.vz += mz * S.ACCEL * slow * fast * dt;
      const sp = Math.hypot(y.vx, y.vz);
      const max = S.MAX_SPEED * slow * fast;
      if (sp > max) {
        y.vx *= max / sp;
        y.vz *= max / sp;
      }
    }
    // the ice: you slide; braced or in Grip Boots you hardly do; flat out on your belly you barely slow
    const drag = y.slideT > 0 ? S.DAMP * 0.25 : S.DAMP * (y.brace ? 3 : 1) * (y.power === 'grip' ? 3 : 1);
    const damp = Math.exp(-drag * dt);
    y.vx *= damp;
    y.vz *= damp;
    if (y.slideT <= 0) {
      if (m > 0.15) y.ry = Math.atan2(mx, mz);
      else if (Math.hypot(y.vx, y.vz) > 0.8) y.ry = Math.atan2(y.vx, y.vz);
    }
    y.x += y.vx * dt;
    y.z += y.vz * dt;
    // power-ups: touch one to take it
    for (const p of [...world.powers]) {
      if (Math.hypot(p.x - y.x, p.z - y.z) > S.BODY + 0.7) continue;
      world.powers.splice(world.powers.indexOf(p), 1);
      ev.push({ k: 'power', id: y.id, kind: p.kind });
      if (p.kind === 'frost') {
        // the nearest rival freezes solid for a moment
        const rivals = world.yetis.filter((q) => !q.out && q.id !== y.id);
        const near = rivals.sort((a, b) => Math.hypot(a.x - y.x, a.z - y.z) - Math.hypot(b.x - y.x, b.z - y.z))[0];
        if (near) {
          near.frozenT = S.FREEZE_TIME;
          near.charge = 0;
          ev.push({ k: 'freeze', id: near.id, by: y.id });
        }
      } else {
        y.power = p.kind;
        y.powerT = S.POWER_TIME[p.kind];
      }
    }
  }
  // collisions between yetis (momentum swap, with punch for shoves, slides and spins)
  const live = world.yetis.filter((y) => !y.out);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const min = S.BODY * 2;
      if (d >= min || d < 1e-6) continue;
      const nx = dx / d;
      const nz = dz / d;
      const ma = mass(a);
      const mb = mass(b);
      const over = min - d;
      a.x -= nx * over * (mb / (ma + mb));
      a.z -= nz * over * (mb / (ma + mb));
      b.x += nx * over * (ma / (ma + mb));
      b.z += nz * over * (ma / (ma + mb));
      let rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      // a spinner bounces you off even if you were barely moving
      if (rel >= 0 && (a.spinT > 0 || b.spinT > 0)) rel = -2.5;
      if (rel >= 0) continue;
      const jimp = (-(1 + S.RESTITUTION) * rel) / (1 / ma + 1 / mb);
      const pa = punch(a);
      const pb = punch(b);
      a.vx -= (jimp / ma) * nx * pb;
      a.vz -= (jimp / ma) * nz * pb;
      b.vx += (jimp / mb) * nx * pa;
      b.vz += (jimp / mb) * nz * pa;
      const power = Math.abs(rel);
      const aHits = a.shoveT > 0 || a.slideT > 0 || a.spinT > 0;
      const bHits = b.shoveT > 0 || b.slideT > 0 || b.spinT > 0;
      if (aHits || bHits || power > 3) {
        if (aHits) b.hitT = 0.5;
        if (bHits) a.hitT = 0.5;
        // a slide that connects stops dead (the hit took its speed)
        if (a.slideT > 0) a.slideT = 0;
        if (b.slideT > 0) b.slideT = 0;
        ev.push({ k: 'bump', id: aHits ? b.id : a.id, by: aHits ? a.id : b.id, power: Math.round(power * 10) / 10 });
      }
      a.lastTouch = b.id;
      b.lastTouch = a.id;
    }
  }
  // off the edge: through the cracked ice
  for (const y of live) {
    if (Math.hypot(y.x, y.z) > R + S.BODY * 0.4) {
      y.out = true;
      y.outAt = world.t;
      y.power = null;
      ev.push({ k: 'out', id: y.id, by: y.lastTouch ?? null });
    }
  }
  return ev;
}

// bots: chase the nearest rival (or a power-up close by), keep off the edge, shove when lined up, now and then a
// Belly Slide from range or a Spin when crowded, brace when something's coming
export function botInput(world, me, rnd = Math.random) {
  const R = world.R ?? BRAWL.R0;
  const toC = Math.hypot(me.x, me.z);
  const out = { mx: 0, mz: 0, shove: false, brace: false, charge: false, spin: false };
  const rivals = world.yetis.filter((y) => !y.out && y.id !== me.id);
  if (!rivals.length) return out;
  const near = (p) => Math.hypot(p.x - me.x, p.z - me.z);
  const target = rivals.reduce((best, y) => (near(y) < near(best) ? y : best));
  const power = world.powers.find((p) => near(p) < 5);
  const goal = power ?? target;
  const dx = goal.x - me.x;
  const dz = goal.z - me.z;
  const d = Math.hypot(dx, dz) || 1;
  out.mx = dx / d;
  out.mz = dz / d;
  if (toC > R - 1.8) {
    out.mx = out.mx * 0.3 - (me.x / (toC || 1)) * 1.1;
    out.mz = out.mz * 0.3 - (me.z / (toC || 1)) * 1.1;
  }
  me.wob = (me.wob ?? rnd() * 6) + 0.05;
  out.mx += Math.sin(me.wob * 1.7) * 0.25;
  out.mz += Math.cos(me.wob * 1.3) * 0.25;
  const td = near(target);
  if (td < 3.4 && me.cool <= 0 && rnd() < 0.08) out.shove = true;
  // wind up a Belly Slide when a rival is lined up a little way off (and keep holding it a moment)
  if (me.charge > 0) out.charge = me.charge < 0.45 + rnd() * 0.5;
  else if (td > 4 && td < 8 && me.slideCool <= 0 && toC < R - 3 && rnd() < 0.02) out.charge = true;
  if (rivals.filter((y) => near(y) < 2.2).length >= 2 && me.spinCool <= 0 && rnd() < 0.1) out.spin = true;
  const incoming = rivals.some((y) => (y.shoveT > 0 || y.slideT > 0) && near(y) < 3.2);
  if (incoming && rnd() < 0.5) out.brace = true;
  return out;
}

// Ice Sumo: rules and physics, shared by the server (the referee) and the client (prediction for your own yeti).
// Yetis are discs sliding on a round ice floe that shrinks as the round goes on. Shove (a short charge) to knock
// others off; brace to plant your feet (heavier, slower). Slide off the edge and you're in the sea.
export const SUMO = {
  R0: 9.5, // floe radius at the start (m)
  R1: 4.2, // after the big melt
  SHRINK_FROM: 12, // s: the floe starts cracking
  SHRINK_TO: 60, // s: down to R1
  COLLAPSE_TO: 95, // s: then it keeps shrinking to nothing, so every round ends
  ACCEL: 15, // m/s^2 from the stick
  DAMP: 1.25, // per second: ice is slippery
  MAX_SPEED: 5.6,
  BODY: 0.55, // yeti radius
  SHOVE_SPEED: 10.5,
  SHOVE_TIME: 0.3,
  SHOVE_COOLDOWN: 1.5,
  SHOVE_PUNCH: 1.7, // extra kick a shove gives whoever it hits
  BRACE_MASS: 2.4,
  BRACE_SLOW: 0.42,
  RESTITUTION: 0.75,
  MAX_PLAYERS: 8,
  MIN_FIGHTERS: 4, // bots fill up to this
};

export function floeRadius(t) {
  const S = SUMO;
  if (t <= S.SHRINK_FROM) return S.R0;
  if (t <= S.SHRINK_TO) return S.R0 + (S.R1 - S.R0) * ((t - S.SHRINK_FROM) / (S.SHRINK_TO - S.SHRINK_FROM));
  return Math.max(0, S.R1 * (1 - (t - S.SHRINK_TO) / (S.COLLAPSE_TO - S.SHRINK_TO)));
}

// starting spots round the floe, facing the middle
export function spawn(i, n) {
  const a = (i / n) * Math.PI * 2 + Math.PI / 2;
  const r = SUMO.R0 * 0.62;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) };
}

export function makeYeti(id, i, n) {
  const s = spawn(i, n);
  return { id, x: s.x, z: s.z, vx: 0, vz: 0, ry: s.ry, shoveT: 0, cool: 0, brace: false, out: false, outAt: 0, sink: 0, hitT: 0 };
}

// one fixed step. inputs: Map id -> { mx, mz (stick, length <= 1), shove (pressed), brace (held) }
// returns events: [{ k: 'shove'|'bump'|'out', id, by?, power? }]
export function step(world, inputs, dt) {
  const S = SUMO;
  const ev = [];
  world.t += dt;
  const R = floeRadius(world.t);
  world.R = R;
  for (const y of world.yetis) {
    if (y.out) {
      y.sink = Math.min(3, y.sink + dt * 2.2);
      continue;
    }
    const inp = inputs.get(y.id) ?? { mx: 0, mz: 0, shove: false, brace: false };
    let mx = Number(inp.mx) || 0;
    let mz = Number(inp.mz) || 0;
    const m = Math.hypot(mx, mz);
    if (m > 1) {
      mx /= m;
      mz /= m;
    }
    y.brace = !!inp.brace && y.shoveT <= 0;
    y.cool = Math.max(0, y.cool - dt);
    y.hitT = Math.max(0, y.hitT - dt);
    if (inp.shove && y.cool <= 0 && !y.brace) {
      const fx = Math.hypot(mx, mz) > 0.2 ? mx : Math.sin(y.ry);
      const fz = Math.hypot(mx, mz) > 0.2 ? mz : Math.cos(y.ry);
      const f = Math.hypot(fx, fz) || 1;
      y.vx = (fx / f) * S.SHOVE_SPEED;
      y.vz = (fz / f) * S.SHOVE_SPEED;
      y.shoveT = S.SHOVE_TIME;
      y.cool = S.SHOVE_COOLDOWN;
      ev.push({ k: 'shove', id: y.id });
    }
    if (y.shoveT > 0) {
      y.shoveT = Math.max(0, y.shoveT - dt);
    } else {
      const slow = y.brace ? S.BRACE_SLOW : 1;
      y.vx += mx * S.ACCEL * slow * dt;
      y.vz += mz * S.ACCEL * slow * dt;
      const sp = Math.hypot(y.vx, y.vz);
      const max = S.MAX_SPEED * slow;
      if (sp > max) {
        y.vx *= max / sp;
        y.vz *= max / sp;
      }
    }
    const damp = Math.exp(-(y.brace ? S.DAMP * 3 : S.DAMP) * dt);
    y.vx *= damp;
    y.vz *= damp;
    if (m > 0.15) y.ry = Math.atan2(mx, mz);
    else if (Math.hypot(y.vx, y.vz) > 0.8) y.ry = Math.atan2(y.vx, y.vz);
    y.x += y.vx * dt;
    y.z += y.vz * dt;
  }
  // collisions between yetis (momentum swap with a bonus for shoves)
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
      const ma = (a.brace ? S.BRACE_MASS : 1) * (a.shoveT > 0 ? 1.4 : 1);
      const mb = (b.brace ? S.BRACE_MASS : 1) * (b.shoveT > 0 ? 1.4 : 1);
      // push apart
      const over = min - d;
      a.x -= nx * over * (mb / (ma + mb));
      a.z -= nz * over * (mb / (ma + mb));
      b.x += nx * over * (ma / (ma + mb));
      b.z += nz * over * (ma / (ma + mb));
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel >= 0) continue;
      let jimp = (-(1 + S.RESTITUTION) * rel) / (1 / ma + 1 / mb);
      const punchA = a.shoveT > 0 ? S.SHOVE_PUNCH : 1;
      const punchB = b.shoveT > 0 ? S.SHOVE_PUNCH : 1;
      a.vx -= (jimp / ma) * nx * punchB;
      a.vz -= (jimp / ma) * nz * punchB;
      b.vx += (jimp / mb) * nx * punchA;
      b.vz += (jimp / mb) * nz * punchA;
      const power = Math.abs(rel);
      if (a.shoveT > 0 || b.shoveT > 0 || power > 3) {
        if (a.shoveT > 0) b.hitT = 0.5;
        if (b.shoveT > 0) a.hitT = 0.5;
        ev.push({ k: 'bump', id: a.shoveT > 0 ? b.id : a.id, by: a.shoveT > 0 ? a.id : b.id, power: Math.round(power * 10) / 10 });
      }
      a.lastTouch = b.id;
      b.lastTouch = a.id;
    }
  }
  // off the edge: into the sea
  for (const y of live) {
    if (Math.hypot(y.x, y.z) > R + S.BODY * 0.4) {
      y.out = true;
      y.outAt = world.t;
      ev.push({ k: 'out', id: y.id, by: y.lastTouch ?? null });
    }
  }
  return ev;
}

// simple bots: chase the nearest rival, keep away from the edge, shove when lined up, brace when shoved at
export function botInput(world, me, rand = Math.random) {
  const R = world.R ?? SUMO.R0;
  const toC = Math.hypot(me.x, me.z);
  let mx = 0;
  let mz = 0;
  let shove = false;
  let brace = false;
  const rivals = world.yetis.filter((y) => !y.out && y.id !== me.id);
  if (!rivals.length) return { mx, mz, shove, brace };
  const target = rivals.reduce((best, y) => (Math.hypot(y.x - me.x, y.z - me.z) < Math.hypot(best.x - me.x, best.z - me.z) ? y : best));
  const dx = target.x - me.x;
  const dz = target.z - me.z;
  const d = Math.hypot(dx, dz) || 1;
  mx = dx / d;
  mz = dz / d;
  if (toC > R - 1.6) {
    // too close to the edge: head back in
    mx = mx * 0.3 - (me.x / (toC || 1)) * 1.1;
    mz = mz * 0.3 - (me.z / (toC || 1)) * 1.1;
  }
  me.wob = (me.wob ?? rand() * 6) + 0.05;
  mx += Math.sin(me.wob * 1.7) * 0.25;
  mz += Math.cos(me.wob * 1.3) * 0.25;
  if (d < 3.4 && me.cool <= 0 && rand() < 0.08) shove = true;
  const incoming = rivals.some((y) => y.shoveT > 0 && Math.hypot(y.x - me.x, y.z - me.z) < 2.6);
  if (incoming && rand() < 0.5) brace = true;
  return { mx, mz, shove, brace };
}

export function newWorld() {
  return { t: 0, R: SUMO.R0, yetis: [] };
}

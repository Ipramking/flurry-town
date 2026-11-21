// Snowball Showdown: rules and physics, shared by the server (the referee) and the client (prediction).
// Two teams in a walled snow field with forts for cover. Throw snowballs (they arc and drop), three hits freeze a
// yeti for a few seconds, the other team scores a point. Hold R to scoop more snowballs. First to TARGET wins.
export const SNOW = {
  HALF_W: 14, // the field: x in [-14, 14]
  HALF_D: 9.5, // z in [-9.5, 9.5]
  ACCEL: 24,
  DAMP: 7,
  MAX_SPEED: 5.4,
  BODY: 0.5,
  BALL_SPEED: 17,
  BALL_UP: 2.6,
  GRAVITY: 9,
  BALL_LIFE: 1.5,
  BALL_R: 0.2,
  THROW_COOL: 0.42,
  AMMO: 6,
  SCOOP_EACH: 0.32, // seconds of scooping per snowball
  HP: 3,
  FROZEN_S: 3.2,
  KNOCK: 5,
  TARGET: 12,
  ROUND_S: 120,
  WALL_H: 1.35,
  MIN_FIGHTERS: 6,
  MAX_PLAYERS: 8,
  MAX_REWIND: 0.35, // s: how far back a thrower's view may be honoured (interpolation delay + ping)
};
export const TEAMS = ['blue', 'orange'];

// snow forts and walls: [x, z, half width, half depth]
export const WALLS = [
  [0, 0, 0.5, 2.2],
  [-5.5, -4.6, 1.6, 0.45],
  [-5.5, 4.6, 1.6, 0.45],
  [5.5, -4.6, 1.6, 0.45],
  [5.5, 4.6, 1.6, 0.45],
  [-9.6, 0, 0.45, 1.8],
  [9.6, 0, 0.45, 1.8],
  [-2.6, -7.4, 0.45, 1.0],
  [2.6, 7.4, 0.45, 1.0],
];

export function spawnPoint(team, i) {
  const side = team === 0 ? -1 : 1;
  return { x: side * 12, z: -5 + (i % 4) * 3.3, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2 };
}

export function newWorld() {
  return { t: 0, yetis: [], balls: [], score: [0, 0], nextBall: 1, over: false, hist: [] };
}

// Where everyone was at round time t, as the clients drew it (between two recorded steps): Map id -> [x, z, frozen].
// null when t is now or later (use the live positions).
function pastAt(world, t) {
  const h = world.hist;
  if (!h.length || t >= h[h.length - 1].t) return null;
  let i = h.length - 2;
  while (i > 0 && h[i].t > t) i--;
  const a = h[Math.max(0, i)];
  const b = h[Math.min(h.length - 1, i + 1)];
  const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
  const out = new Map();
  for (const [id, p] of a.p) {
    const q = b.p.get(id) ?? p;
    out.set(id, [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, k < 0.5 ? p[2] : q[2]]);
  }
  return out;
}

export function makeYeti(id, team, i) {
  const s = spawnPoint(team, i);
  return { id, team, slot: i, x: s.x, z: s.z, vx: 0, vz: 0, ry: s.ry, hp: SNOW.HP, frozen: 0, ammo: SNOW.AMMO, cool: 0, scoop: 0, hitT: 0, scooping: false };
}

// push a disc out of the walls and keep it in the field
function collide(y) {
  const S = SNOW;
  y.x = Math.max(-S.HALF_W + S.BODY, Math.min(S.HALF_W - S.BODY, y.x));
  y.z = Math.max(-S.HALF_D + S.BODY, Math.min(S.HALF_D - S.BODY, y.z));
  for (const [wx, wz, hw, hd] of WALLS) {
    const cx = Math.max(wx - hw, Math.min(wx + hw, y.x));
    const cz = Math.max(wz - hd, Math.min(wz + hd, y.z));
    const dx = y.x - cx;
    const dz = y.z - cz;
    const d = Math.hypot(dx, dz);
    if (d < S.BODY && d > 1e-6) {
      y.x = cx + (dx / d) * S.BODY;
      y.z = cz + (dz / d) * S.BODY;
    } else if (d <= 1e-6) {
      y.x += S.BODY; // started inside: nudge out
    }
  }
}


// one yeti's movement for a step: walking, scooping (stand still, hold R), walls, facing the aim.
// The server runs it in step(); the client runs it to predict its own yeti without input lag.
export function move(y, inp, dt) {
  const S = SNOW;
  let mx = Number(inp.mx) || 0;
  let mz = Number(inp.mz) || 0;
  const m = Math.hypot(mx, mz);
  if (m > 1) {
    mx /= m;
    mz /= m;
  }
  // scooping: stand still and hold R to make snowballs
  y.scooping = !!inp.scoop && m < 0.1 && y.ammo < S.AMMO;
  if (y.scooping) {
    y.scoop += dt;
    while (y.scoop >= S.SCOOP_EACH && y.ammo < S.AMMO) {
      y.scoop -= S.SCOOP_EACH;
      y.ammo++;
    }
  } else y.scoop = 0;
  const slow = y.scooping ? 0 : 1;
  y.vx += mx * S.ACCEL * slow * dt;
  y.vz += mz * S.ACCEL * slow * dt;
  const damp = Math.exp(-S.DAMP * dt);
  y.vx *= damp;
  y.vz *= damp;
  const sp = Math.hypot(y.vx, y.vz);
  if (sp > S.MAX_SPEED) {
    y.vx *= S.MAX_SPEED / sp;
    y.vz *= S.MAX_SPEED / sp;
  }
  y.x += y.vx * dt;
  y.z += y.vz * dt;
  collide(y);
  // aim decides where you face; throwing spends a snowball
  const ax = Number(inp.ax) || 0;
  const az = Number(inp.az) || 0;
  if (Math.hypot(ax, az) > 0.01) y.ry = Math.atan2(ax, az);
  else if (m > 0.1) y.ry = Math.atan2(mx, mz);
}

export const inWall = (x, z) => WALLS.some(([wx, wz, hw, hd]) => Math.abs(x - wx) < hw && Math.abs(z - wz) < hd);

// inputs: Map id -> { mx, mz (move), ax, az (aim direction), throw (pressed), scoop (held) }
// returns events: [{ k: 'throw'|'hit'|'freeze'|'splat'|'thaw', id, by?, x?, z? }]
export function step(world, inputs, dt) {
  const S = SNOW;
  const ev = [];
  world.t += dt;
  for (const y of world.yetis) {
    y.cool = Math.max(0, y.cool - dt);
    y.hitT = Math.max(0, y.hitT - dt);
    if (y.frozen > 0) {
      y.frozen -= dt;
      y.vx *= Math.exp(-S.DAMP * dt);
      y.vz *= Math.exp(-S.DAMP * dt);
      if (y.frozen <= 0) {
        const s = spawnPoint(y.team, y.slot);
        Object.assign(y, { frozen: 0, hp: S.HP, ammo: S.AMMO, x: s.x, z: s.z, vx: 0, vz: 0, ry: s.ry });
        ev.push({ k: 'thaw', id: y.id });
      }
      continue;
    }
    const inp = inputs.get(y.id) ?? {};
    move(y, inp, dt);
    if (inp.throw && y.cool <= 0 && y.ammo > 0 && !y.scooping) {
      const dx = Math.sin(y.ry);
      const dz = Math.cos(y.ry);
      const id = world.nextBall++;
      // favour the thrower: their hits are judged against the world they were looking at (inp.view: the round
      // time their screen showed), up to MAX_REWIND back. Bots see the live world.
      const view = Number(inp.view);
      const rewind = Number.isFinite(view) ? Math.min(S.MAX_REWIND, Math.max(0, world.t - view)) : 0;
      world.balls.push({ id, by: y.id, team: y.team, x: y.x + dx * 0.55, y: 1.25, z: y.z + dz * 0.55, vx: dx * S.BALL_SPEED + y.vx * 0.3, vy: S.BALL_UP, vz: dz * S.BALL_SPEED + y.vz * 0.3, life: S.BALL_LIFE, rewind });
      y.ammo--;
      y.cool = S.THROW_COOL;
      ev.push({ k: 'throw', id: y.id, b: id });
    }
  }
  // snowballs: fly, drop, splat on walls and the ground, hit the other team
  for (let i = world.balls.length - 1; i >= 0; i--) {
    const b = world.balls[i];
    b.life -= dt;
    b.vy -= S.GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    let gone = b.life <= 0 || b.y <= 0.05 || Math.abs(b.x) > S.HALF_W + 1 || Math.abs(b.z) > S.HALF_D + 1;
    if (!gone && b.y < S.WALL_H && inWall(b.x, b.z)) gone = true;
    if (!gone) {
      const past = b.rewind > 0 ? pastAt(world, world.t - b.rewind) : null;
      for (const y of world.yetis) {
        if (y.team === b.team || y.frozen > 0) continue;
        const seen = past?.get(y.id);
        if (seen?.[2]) continue; // still frozen on the thrower's screen
        const tx = seen ? seen[0] : y.x;
        const tz = seen ? seen[1] : y.z;
        if (b.y < 0.2 || b.y > 2.1 || Math.hypot(tx - b.x, tz - b.z) > S.BODY + S.BALL_R) continue;
        gone = true;
        y.hp--;
        y.hitT = 0.4;
        const n = Math.hypot(b.vx, b.vz) || 1;
        y.vx += (b.vx / n) * S.KNOCK;
        y.vz += (b.vz / n) * S.KNOCK;
        ev.push({ k: 'hit', id: y.id, by: b.by, b: b.id, x: b.x, z: b.z });
        if (y.hp <= 0) {
          y.frozen = S.FROZEN_S;
          world.score[1 - y.team]++;
          ev.push({ k: 'freeze', id: y.id, by: b.by });
        }
        break;
      }
    }
    if (gone) {
      if (b.life > 0) ev.push({ k: 'splat', b: b.id, x: b.x, z: b.z, y: Math.max(0, b.y) });
      world.balls.splice(i, 1);
    }
  }
  if (world.score[0] >= S.TARGET || world.score[1] >= S.TARGET || world.t >= S.ROUND_S) world.over = true;
  // remember where everyone was (what clients will draw), for judging rewound throws
  (world.hist ??= []).push({ t: world.t, p: new Map(world.yetis.map((q) => [q.id, [q.x, q.z, q.frozen > 0]])) });
  if (world.hist.length > Math.ceil(S.MAX_REWIND / dt) + 3) world.hist.shift();
  return ev;
}

// bots: keep a throwing distance from the nearest rival, strafe, lead the shot, scoop when empty
export function botInput(world, me, rand = Math.random) {
  const S = SNOW;
  const rivals = world.yetis.filter((y) => y.team !== me.team && y.frozen <= 0);
  me.brain = me.brain ?? { strafe: rand() < 0.5 ? 1 : -1, t: 0, aimErr: (rand() - 0.5) * 0.25 };
  const br = me.brain;
  br.t -= 1 / 20;
  if (br.t <= 0) {
    br.t = 1 + rand() * 2;
    br.strafe = -br.strafe;
    br.aimErr = (rand() - 0.5) * 0.3;
  }
  if (me.ammo === 0) return { mx: 0, mz: 0, ax: 0, az: 0, throw: false, scoop: true };
  if (!rivals.length) return { mx: 0, mz: 0, ax: 0, az: 0, throw: false, scoop: me.ammo < S.AMMO };
  const t = rivals.reduce((a, y) => (Math.hypot(y.x - me.x, y.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? y : a));
  const dx = t.x - me.x;
  const dz = t.z - me.z;
  const d = Math.hypot(dx, dz) || 1;
  const want = 7.5;
  const push = d > want + 1.5 ? 1 : d < want - 2 ? -1 : 0;
  const mx = (dx / d) * push + (-dz / d) * br.strafe * 0.8;
  const mz = (dz / d) * push + (dx / d) * br.strafe * 0.8;
  // lead: aim where they'll be when the ball arrives
  const flight = d / S.BALL_SPEED;
  const lx = t.x + t.vx * flight - me.x;
  const lz = t.z + t.vz * flight - me.z;
  const a = Math.atan2(lx, lz) + br.aimErr;
  return { mx, mz, ax: Math.sin(a), az: Math.cos(a), throw: d < 13 && me.cool <= 0 && rand() < 0.35, scoop: false };
}

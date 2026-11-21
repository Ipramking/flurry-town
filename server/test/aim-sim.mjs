// How fair are snowball hits at a given ping? Runs the real rules (shared/snowball.js) with server bots plus one
// simulated player who sees the world late (the client's 100 ms interpolation + half the ping), aims at what it sees
// with a lead for the ball's flight, and whose inputs reach the server half a ping later.
// node test/aim-sim.mjs [seconds]      prints the hit rate at several pings
import { SNOW, newWorld, makeYeti, step, botInput } from '../../shared/snowball.js';

const DT = 0.05;
let DELAY = 0.1; // the client draws others this far in the past
const SECONDS = Number(process.argv[2] ?? 3000);

function run(pingMs, seed) {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const half = pingMs / 2000;
  const w = newWorld();
  const ME = 'me';
  w.yetis.push(makeYeti(ME, 0, 0), makeYeti('b1', 0, 1), makeYeti('b2', 0, 2), makeYeti('o1', 1, 0), makeYeti('o2', 1, 1), makeYeti('o3', 1, 2));
  const hist = []; // what the server sent: [{ t (sim clock), st (round clock), y: Map id -> {x, z, vx, vz, frozen} }]
  const inbound = []; // our inputs on their way to the server: [{ at, inp }]
  let current = { mx: 0, mz: 0, ax: 0, az: 1, throw: false, scoop: false };
  let throws = 0;
  let hits = 0;
  let strafe = 1;
  let lastThrow = -9;
  let ammo = SNOW.AMMO;
  for (let t = 0; t < SECONDS; t += DT) {
    if (w.over) {
      // next round: same yetis, fresh field
      const fresh = newWorld();
      w.t = 0;
      w.score = fresh.score;
      w.balls = [];
      w.over = false;
      for (const y of w.yetis) Object.assign(y, makeYeti(y.id, y.team, y.slot));
    }
    if (Math.floor(t / 1.7) % 2 === 0) strafe = 1;
    else strafe = -1;
    // what we see now: the server state from (half ping + interpolation delay) ago
    const seenT = t - half - DELAY;
    const view = hist.findLast((h) => h.t <= seenT) ?? hist[0];
    const meNow = w.yetis.find((y) => y.id === ME); // our own yeti is predicted: we know where we are
    if (view && meNow.frozen <= 0) {
      let best = null;
      for (const [id, q] of view.y) {
        const y = w.yetis.find((v) => v.id === id);
        if (y.team === 0 || q.frozen) continue;
        const d = Math.hypot(q.x - meNow.x, q.z - meNow.z);
        if (!best || d < best.d) best = { q, d };
      }
      const inp = { mx: 0, mz: 0, ax: 0, az: 1, throw: false, scoop: false, view: view.st };
      ammo = meNow.ammo;
      if (ammo === 0) inp.scoop = true;
      else if (best) {
        const { q, d } = best;
        const dx = q.x - meNow.x;
        const dz = q.z - meNow.z;
        const push = d > 9 ? 1 : d < 6 ? -1 : 0;
        inp.mx = (dx / d) * push + (-dz / d) * strafe * 0.6;
        inp.mz = (dz / d) * push + (dx / d) * strafe * 0.6;
        const flight = d / SNOW.BALL_SPEED;
        inp.aimX = q.x + q.vx * flight;
        inp.aimZ = q.z + q.vz * flight;
        if (d < 11 && t - lastThrow > 0.48) {
          lastThrow = t;
          inp.throw = true;
        }
      }
      inbound.push({ at: t + half, inp });
    }
    // the server: apply inputs that have arrived (a throw latches until a tick uses it)
    while (inbound.length && inbound[0].at <= t + 1e-9) {
      const { inp } = inbound.shift();
      if (inp.aimX !== undefined) {
        const ax = inp.aimX - meNow.x;
        const az = inp.aimZ - meNow.z;
        const n = Math.hypot(ax, az) || 1;
        inp.ax = ax / n;
        inp.az = az / n;
      }
      const latched = current.throw;
      current = { ...inp, throw: inp.throw || latched, view: inp.throw ? inp.view : latched ? current.view : inp.view };
    }
    const inputs = new Map([[ME, current]]);
    for (const y of w.yetis) if (y.id !== ME) inputs.set(y.id, botInput(w, y, rand));
    const ev = step(w, inputs, DT);
    current = { ...current, throw: false };
    for (const e of ev) {
      if (e.k === 'throw' && e.id === ME) throws++;
      if (e.k === 'hit' && e.by === ME) hits++;
    }
    hist.push({ t, st: w.t, y: new Map(w.yetis.map((y) => [y.id, { x: y.x, z: y.z, vx: y.vx, vz: y.vz, frozen: y.frozen > 0 }])) });
    if (hist.length > 40) hist.shift();
  }
  return { throws, hits };
}

const rows = process.env.SIM_ROWS ? JSON.parse(process.env.SIM_ROWS) : [[0, 0, 'no delay at all (ideal)'], ...[0, 80, 150, 250].map((p) => [p, 0.1, ''])];
for (const [ping, delay, note] of rows) {
  DELAY = delay;
  let throws = 0;
  let hits = 0;
  for (const seed of [11, 23, 37]) {
    const r = run(ping, seed);
    throws += r.throws;
    hits += r.hits;
  }
  console.log(`[aim-sim] ${String(ping).padStart(3)} ms ping: ${((100 * hits) / throws).toFixed(1)}% of ${throws} throws hit${note ? ` (${note})` : ''}`);
}

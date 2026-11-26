// Heat and the Snow Patrol (lane D), mixed into the TownRoom: mischief a townsfolk or an officer sees earns a star
// (shared/patrol.js); the Patrol sends officers to match (on foot, on snowmobiles, a roadblock at the nearest gate, the
// Patrol plough); they chase, throw nets and tag you. Lose them (out of sight and out of the search circle, hiding
// indoors or napping in a tent, or waiting it out), or get caught: a fine and half a minute in the Cooler.
import {
  HEAT_MAX, MISCHIEF, SNOWBALLS_PER_STAR, SHOVE_GAP_MS, SPEED_GAP_MS, PLAZA_SPEED, WITNESS_R, noHeatAt, RESPONSE, UNITS, UNIT_LOOK, SPAWN_R,
  NET_R, NET_CD, NET_HIT, NET_MS, TAG_MS, TAG_NET_MS, searchR, LOSE_MS, HIDE_MS, WAIT_MS, FINE_PER_STAR, COOLER_MS, COOLER, COOLER_LINES, GATE_R,
} from '../../shared/patrol.js';
import { GATE_ANGLES, PLAZA_R } from '../../shared/village.js';
import { STATIC_OBSTACLES } from './townmap.js';

const r2 = (v) => Math.round(v * 100) / 100;
const TAU = Math.PI * 2;
const hidden = (p) => p.a === 'inside' || p.a === 'sleep'; // indoors, or napping in a tent

// is the line between two points clear of the village's solid things (igloos, the tree, the stalls)?
function clearLine(ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const L2 = dx * dx + dz * dz || 1;
  for (const [ox, oz, r] of STATIC_OBSTACLES) {
    if (r < 0.8) continue; // (a lamp post hides nobody)
    if (Math.hypot(ax - ox, az - oz) < r || Math.hypot(bx - ox, bz - oz) < r) continue; // (stood in its doorway)
    const t = Math.max(0, Math.min(1, ((ox - ax) * dx + (oz - az) * dz) / L2));
    if (Math.hypot(ax + dx * t - ox, az + dz * t - oz) < r - 0.2) return false;
  }
  return true;
}

export const PatrolMethods = {
  heatInit(p) {
    p.heat = 0;
    p.snowHits = 0;
  },

  // did anyone who'd tell see it? (a townsfolk or an officer on the receiving end always does)
  witnessed(p, victim) {
    if (victim && (victim.bot || victim.unit || victim.hat !== undefined)) return true;
    for (const e of [...this.bots, ...this.snowmen, ...(this.units ?? [])]) {
      if (e.inside || e.down) continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) < WITNESS_R && clearLine(e.x, e.z, p.x, p.z)) return true;
    }
    return false;
  },

  // mischief: a star, if it's seen (never on the mountain, never from the Cooler)
  mischief(p, kind, victim = null) {
    const now = Date.now();
    if (!p || !this.players.has(p.id) || p.noHeat || p.coolerUntil > now || noHeatAt(p.x, p.z)) return;
    if (kind === 'snowballs') {
      p.snowHits = (p.snowHits ?? 0) + 1;
      if (p.snowHits % SNOWBALLS_PER_STAR) return;
    } else if (kind === 'shove') {
      if (now - (p.shoveHeatAt ?? 0) < SHOVE_GAP_MS) return;
      p.shoveHeatAt = now;
    } else if (kind === 'speeding') {
      if (now - (p.speedHeatAt ?? 0) < SPEED_GAP_MS) return;
      p.speedHeatAt = now;
    } else if (kind === 'report' && (p.heat ?? 0) > 0) return; // (a call brings an officer: it doesn't stack)
    if (kind !== 'report' && !this.witnessed(p, victim)) return;
    this.addHeat(p, 1, kind, now);
  },

  // lane G's hook: a stern townsfolk has called the Snow Patrol
  reportCrime(p, why, e) {
    this.mischief(p, 'report', e);
  },

  addHeat(p, n, kind, now) {
    const before = p.heat ?? 0;
    p.heat = Math.min(HEAT_MAX, before + n);
    Object.assign(p, { seenAt: now, seenSpot: { x: p.x, z: p.z }, unseenAt: 0, outAt: 0, hideAt: 0, fadeAt: 0 });
    if (p.search) {
      p.search = null;
      this.send(p.ws, { t: 'search', on: 0 });
    }
    if (p.heat !== before) this.broadcast({ t: 'heat', id: p.id, n: p.heat, why: MISCHIEF[kind] });
    this.dispatch(p, now);
  },

  // stars down (or cleared): the extra officers go home
  setHeat(p, n, how = null) {
    p.heat = Math.max(0, n);
    this.broadcast({ t: 'heat', id: p.id, n: p.heat, how });
    if (p.heat === 0) {
      p.snowHits = 0;
      p.netUntil = 0;
      if (p.search) this.send(p.ws, { t: 'search', on: 0 });
      p.search = null;
    }
    this.dispatch(p, Date.now());
  },

  // the officers after p: as many as the stars call for
  dispatch(p, now) {
    this.units ??= [];
    const want = RESPONSE[p.heat ?? 0] ?? {};
    const mine = this.units.filter((u) => u.chase === p.id && !u.leaving);
    const need = { officer: want.foot ?? 0, patrolmobile: want.mobile ?? 0, ploughcop: want.plough ? 1 : 0 };
    for (const kind of Object.keys(need)) {
      const have = mine.filter((u) => u.kind === kind);
      for (let i = have.length; i < need[kind]; i++) this.spawnUnit(p, kind, now);
      for (const u of have.slice(need[kind])) u.leaving = now + 2500;
    }
    this.roadblock(p, !!want.roadblock);
  },

  spawnUnit(p, kind, now) {
    const a = Math.random() * TAU; // from somewhere round about, out of sight
    const d = SPAWN_R[kind];
    const x = Math.max(-285, Math.min(285, p.x + Math.sin(a) * d));
    const z = Math.max(-285, Math.min(285, p.z + Math.cos(a) * d));
    const u = { id: this.nextId++, kind, unit: true, chase: p.id, x, z, ry: Math.atan2(p.x - x, p.z - z), a: 'idle', netAt: now + 1500, tagT: 0 };
    this.units.push(u);
    this.broadcast({ t: 'join', ...this.unitLook(u) });
    return u;
  },

  unitLook(u) {
    return { id: u.id, name: u.jailer ? 'Officer Frost' : UNITS[u.kind].name, fur: UNIT_LOOK.fur, acc: UNIT_LOOK.acc, bot: true, foe: u.kind, x: r2(u.x), z: r2(u.z), ry: r2(u.ry) };
  },

  dropUnit(u) {
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    this.broadcast({ t: 'leave', id: u.id });
  },

  // a Patrol barrier across the gate nearest whoever has four stars or more (kept while anyone needs it)
  roadblock(p, on) {
    this.roadblocks ??= GATE_ANGLES.map(() => new Set());
    const gate = on ? GATE_ANGLES.map((g, i) => [i, Math.hypot(Math.cos(g) * GATE_R - p.x, Math.sin(g) * GATE_R - p.z)]).sort((a, b) => a[1] - b[1])[0][0] : -1;
    this.roadblocks.forEach((set, i) => {
      const had = set.size > 0;
      if (i === gate) set.add(p.id);
      else set.delete(p.id);
      if (had !== set.size > 0) this.broadcast({ t: 'roadblock', gate: i, on: set.size > 0 ? 1 : 0 });
    });
  },
  roadblockRows() {
    return (this.roadblocks ?? []).map((s, i) => (s.size ? i : -1)).filter((i) => i >= 0);
  },

  // can this officer see them?
  sees(u, p, now) {
    if (hidden(p) || p.coolerUntil > now) return false;
    return Math.hypot(p.x - u.x, p.z - u.z) < UNITS[u.kind].sight && clearLine(u.x, u.z, p.x, p.z);
  },

  // every tick: officers chase, search, net and tag; heat fades or is lost; the plaza's speed limit; the Cooler
  patrolTick(dt, now) {
    for (const u of [...(this.units ?? [])]) this.stepUnit(u, dt, now);
    let inCooler = 0;
    for (const p of this.players.values()) {
      if (p.coolerUntil) {
        if (now > p.coolerUntil) this.release(p);
        else inCooler++;
      }
      if (p.v && Math.hypot(p.x, p.z) < PLAZA_R + 2 && Math.hypot(p.vx ?? 0, p.vz ?? 0) > PLAZA_SPEED) this.mischief(p, 'speeding');
      if (p.heat > 0) this.heatTick(p, now);
    }
    this.coolerTick(inCooler, now);
  },

  stepUnit(u, dt, now) {
    if (u.jailer) return; // (Officer Frost minds the Cooler: coolerTick)
    const S = UNITS[u.kind];
    const p = this.players.get(u.chase);
    const drive = u.kind !== 'officer';
    if (u.stunUntil > now) {
      u.a = drive ? 'rideidle' : 'hit';
      return;
    }
    if (u.leaving || !p || !(p.heat > 0)) {
      // off home: away from where they were, then gone
      u.leaving ??= now + 2500;
      if (now > u.leaving) return this.dropUnit(u);
      const ax = p ? u.x - p.x : Math.sin(u.ry);
      const az = p ? u.z - p.z : Math.cos(u.ry);
      const d = Math.hypot(ax, az) || 1;
      u.x += (ax / d) * S.speed * 0.6 * dt;
      u.z += (az / d) * S.speed * 0.6 * dt;
      u.ry = Math.atan2(ax, az);
      u.a = drive ? 'ride' : 'walk';
      return;
    }
    const sees = this.sees(u, p, now);
    let tx;
    let tz;
    if (sees) {
      p.seenAt = now;
      p.seenSpot = { x: p.x, z: p.z };
      u.search = null;
      tx = p.x;
      tz = p.z;
    } else {
      // where they were last seen, then about the search circle
      const ls = p.seenSpot ?? { x: p.x, z: p.z };
      if (!u.search) u.search = { x: ls.x, z: ls.z };
      else if (Math.hypot(u.search.x - u.x, u.search.z - u.z) < 2) {
        const a = Math.random() * TAU;
        const r = Math.random() * searchR(p.heat) * 0.7;
        u.search = { x: ls.x + Math.sin(a) * r, z: ls.z + Math.cos(a) * r };
      }
      tx = u.search.x;
      tz = u.search.z;
    }
    const dx = tx - u.x;
    const dz = tz - u.z;
    const d = Math.hypot(dx, dz);
    const stop = sees ? 0.9 : 0.5;
    if (d > stop) {
      const s = Math.min(d - stop, S.speed * (sees ? 1 : 0.7) * dt);
      u.x += (dx / d) * s;
      u.z += (dz / d) * s;
      u.ry = Math.atan2(dx, dz);
      u.a = drive ? 'ride' : 'run';
    } else u.a = drive ? 'rideidle' : 'idle';
    if (!sees) {
      u.tagT = Math.max(0, u.tagT - dt * 500);
      return;
    }
    const gap = Math.hypot(p.x - u.x, p.z - u.z);
    // a net: officers on foot, in range, at someone on foot
    if (S.net && gap < NET_R && gap > 1.2 && now > u.netAt && !(p.netUntil > now) && !p.v) {
      u.netAt = now + NET_CD;
      const hit = !(p.dodgeUntil > now) && Math.random() < NET_HIT;
      u.a = 'throw';
      this.broadcast({ t: 'net', by: u.id, to: p.id, hit: hit ? 1 : 0, ms: NET_MS });
      if (hit) p.netUntil = now + NET_MS;
    }
    // tagged: an officer beside you long enough (quicker while you're netted)
    if (gap < S.tag + (p.v ? 1 : 0)) {
      u.tagT += dt * 1000;
      if (u.tagT >= (p.netUntil > now ? TAG_NET_MS : TAG_MS)) this.caught(p, u, now);
    } else u.tagT = Math.max(0, u.tagT - dt * 500);
  },

  // the stars: out of sight, out of the search circle, hiding, or waiting it out
  heatTick(p, now) {
    if (now - (p.seenAt ?? 0) < 400) {
      if (p.search) {
        p.search = null;
        this.send(p.ws, { t: 'search', on: 0 });
      }
      Object.assign(p, { unseenAt: 0, outAt: 0, hideAt: 0, fadeAt: 0 });
      return;
    }
    p.unseenAt ||= now;
    const ls = p.seenSpot ?? { x: p.x, z: p.z };
    const r = searchR(p.heat);
    if (!p.search) {
      p.search = { x: ls.x, z: ls.z, r };
      this.send(p.ws, { t: 'search', on: 1, x: r2(ls.x), z: r2(ls.z), r });
    }
    if (hidden(p)) {
      p.hideAt ||= now;
      if (now - p.hideAt > HIDE_MS) return this.lose(p, 'hid');
    } else p.hideAt = 0;
    if (Math.hypot(p.x - ls.x, p.z - ls.z) > r) {
      p.outAt ||= now;
      if (now - p.outAt > LOSE_MS) return this.lose(p, 'escaped');
    } else p.outAt = 0;
    p.fadeAt ||= now;
    if (now - p.fadeAt > WAIT_MS) {
      p.fadeAt = now;
      this.setHeat(p, p.heat - 1, 'waited');
    }
  },

  lose(p, how) {
    this.send(p.ws, { t: 'lost', how });
    this.setHeat(p, 0, how);
  },

  // tagged: a fine for each star (never more than you have), and half a minute in the Cooler
  async caught(p, u, now) {
    if (p.coolerUntil > now) return;
    const stars = p.heat ?? 0;
    p.coolerUntil = now + COOLER_MS;
    this.dismount(p);
    p.netUntil = 0;
    p.x = COOLER.x;
    p.z = COOLER.z;
    p.lastMove = now;
    this.setHeat(p, 0, 'caught');
    if (u) this.broadcast({ t: 'chat', id: u.id, text: 'Gotcha! Into the Cooler with you.' });
    let fine = FINE_PER_STAR * stars;
    if (p.guest) {
      fine = Math.max(0, Math.min(fine, p.flakes ?? 0));
      p.flakes = (p.flakes ?? 0) - fine;
      this.send(p.ws, { t: 'bal', n: p.flakes, guest: true });
    } else {
      try {
        fine = Math.min(fine, (await this.ledger().balance(p.addr)).flakes);
        if (fine > 0) {
          const r = await this.ledger().spend(p.addr, fine, 'patrol:fine');
          if (r.ok) this.send(p.ws, { t: 'bal', n: r.flakes });
          else fine = 0;
        }
      } catch {
        fine = 0;
      }
    }
    this.send(p.ws, { t: 'caught', stars, fine, ms: COOLER_MS, x: COOLER.x, z: COOLER.z });
  },

  release(p) {
    p.coolerUntil = 0;
    this.send(p.ws, { t: 'free' });
  },

  // Officer Frost minds the Cooler while anyone's in it, and has a lot to say
  coolerTick(inCooler, now) {
    if (!inCooler) {
      if (this.jailer) {
        this.dropUnit(this.jailer);
        this.jailer = null;
      }
      return;
    }
    if (!this.jailer) {
      this.units ??= [];
      this.jailer = { id: this.nextId++, kind: 'officer', unit: true, jailer: true, x: COOLER.x + 3.4, z: COOLER.z + 1.2, ry: -Math.PI / 2, a: 'idle', chatAt: now + 2500, line: 0 };
      this.units.push(this.jailer);
      this.broadcast({ t: 'join', ...this.unitLook(this.jailer) });
    }
    const j = this.jailer;
    j.ry = Math.atan2(COOLER.x - j.x, COOLER.z - j.z);
    j.a = 'talk';
    if (now > j.chatAt) {
      j.chatAt = now + 7000;
      this.broadcast({ t: 'chat', id: j.id, text: COOLER_LINES[j.line++ % COOLER_LINES.length] });
    }
  },

  // hit by a snowball or a shove: an officer staggers (and that's another star)
  officerHit(p, u, now) {
    u.stunUntil = now + 700;
    this.mischief(p, 'officer', u);
  },
};

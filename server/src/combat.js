// Gear and scuffles (lane G), mixed into the TownRoom: every throw and swing is checked here (range, facing, cooldown,
// snowballs left) and lands through hurt() (lane C) or hurtFoe() (the Wilds). Q is a three-hit combo; a roll makes you
// untouchable for a moment; heavy hits knock you down for a second. Townsfolk hit by a snowball react by mood: throw
// one back, run off, or call the Snow Patrol. Players can only hurt each other out past the fence (shared/gear.js).
import { TOOLS, AMMO_MAX, SCOOP_MS, SCOOP_N, BACK_MS, COMBO, COMBO_MS, SHOVE_GAP, COMBO_REST, DODGE, DOWN_MS, temperOf, REACT, pvpOk } from '../../shared/gear.js';
import { NPC, HURT_LINES, line } from './npcs.js';

const r2 = (v) => Math.round(v * 100) / 100;
const SWING_CONE = Math.acos(0.5);

// what townsfolk say when a snowball hits them, by mood
const REACT_LINES = {
  playful: ["Oh, it's ON, {name}!", 'Ha! Snowball fight! You asked for it, {name}!', '{tic} Right back at you, {name}!'],
  timid: ['Eek! {name}, stop it!', "{tic} I'm out of here!", 'Not the face! Not the face!'],
  stern: ["Right, that's it. I'm calling the Snow Patrol, {name}.", 'Snow Patrol! {name} is throwing snowballs at folk!', "{tic} You'll answer to the Patrol for that, {name}."],
};

export const CombatMethods = {
  // a newcomer: snowballs in hand, a pocketful of them
  combatInit(p) {
    p.tool = 'snowball';
    p.snowballs = AMMO_MAX;
    p.toolAt = {};
  },

  hasTool(p, g) {
    const t = TOOLS[g];
    return !!t && (!t.sku || !!p.owned?.has(t.sku));
  },

  // the gear wheel: what's in your hand (others see it)
  setTool(ws, p, g) {
    if (!this.hasTool(p, g)) return this.send(ws, { t: 'tool', g: p.tool ?? 'snowball', ammo: p.snowballs ?? AMMO_MAX, error: 'Not yours yet: the Powder Garage sells it.' });
    p.tool = g;
    this.send(ws, { t: 'tool', g, ammo: p.snowballs ?? AMMO_MAX });
    this.broadcast({ t: 'held', id: p.id, g }, ws);
  },

  // up and about (not knocked out, not knocked down, not indoors)
  canAct(p, now) {
    return !(p.koUntil > now) && !(p.downUntil > now) && p.a !== 'inside';
  },

  // everyone a throw or a swing could land on
  targets(p, now) {
    const out = [];
    for (const f of this.foes ?? []) if (f.state !== 'gone' && f.state !== 'dizzy' && f.state !== 'den') out.push({ kind: 'foe', e: f, id: f.id, x: f.x, z: f.z });
    for (const e of this.bots) if (!e.inside && !e.down) out.push({ kind: 'bot', e, id: e.id, x: e.x, z: e.z });
    for (const e of this.snowmen) if (!e.inside && !e.down) out.push({ kind: 'snow', e, id: e.id, x: e.x, z: e.z });
    for (const u of this.units ?? []) if (!u.jailer && !u.leaving) out.push({ kind: 'unit', e: u, id: u.id, x: u.x, z: u.z }); // the Snow Patrol (lane D)
    for (const q of this.players.values()) {
      if (q !== p && !q.v && q.a !== 'inside' && !(q.koUntil > now) && pvpOk(p, q)) out.push({ kind: 'player', e: q, id: q.id, x: q.x, z: q.z });
    }
    return out;
  },

  // the one a throw goes to: the one you're locked on to, if it's in range and roughly ahead (you turn to it as you
  // throw), else the nearest in the cone in front
  pickTarget(p, ry, range, cone, wanted, now) {
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    let best = null;
    for (const t of this.targets(p, now)) {
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const d = Math.hypot(dx, dz);
      const reach = t.kind === 'foe' ? range * 1.1 : range; // (out in the Wilds a throw carries a little further)
      if (d > reach || d < 0.3) continue;
      const c = (dx * fx + dz * fz) / d;
      if (wanted && t.id === wanted && c > 0.2) return { ...t, d };
      if (c < Math.cos(cone)) continue;
      if (!best || d < best.d) best = { ...t, d };
    }
    return best;
  },

  // everyone in the arc in front (a swing, a shove)
  inArc(p, ry, range, cone, now) {
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    return this.targets(p, now).filter((t) => {
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const d = Math.hypot(dx, dz);
      return d <= range && d > 0.05 && (dx * fx + dz * fz) / d >= Math.cos(cone);
    });
  },

  // G, 6 or the left mouse: the gear in your hand (snowballs, the slingshot, the shovel, the boomerang)
  async useTool(ws, p, m, g = p.tool ?? 'snowball') {
    const now = Date.now();
    const ry = Number(m.ry);
    const t = TOOLS[g];
    if (!t || !this.hasTool(p, g) || !Number.isFinite(ry) || !this.canAct(p, now)) return;
    if (t.melee && p.v) return; // (no swinging a shovel from a seat)
    p.toolAt ??= {};
    if (now - (p.toolAt[g] ?? 0) < t.cd) return;
    if (t.ammo) {
      p.snowballs ??= AMMO_MAX;
      if (p.snowballs <= 0) return this.send(ws, { t: 'ammo', n: 0, empty: true });
    }
    p.toolAt[g] = now;
    if (t.ammo) {
      p.snowballs--;
      this.send(ws, { t: 'ammo', n: p.snowballs });
    }
    const wanted = Number(m.target) || 0;
    if (t.melee) {
      this.broadcast({ t: 'swing', id: p.id, g });
      for (const tg of this.inArc(p, ry, t.range, t.cone, now)) await this.land(p, tg, t, now);
      return;
    }
    const tg = this.pickTarget(p, ry, t.range, t.cone, wanted, now);
    if (g === 'boomerang') {
      // out to whoever it's thrown at (or as far as it goes), and back: it hits on the way out and again coming back
      const reach = tg ? tg.d : t.range;
      this.broadcast({ t: 'boomer', by: p.id, id: tg?.id ?? 0, x: r2(p.x + Math.sin(ry) * reach), z: r2(p.z + Math.cos(ry) * reach), back: BACK_MS });
      if (!tg) return;
      await this.land(p, tg, t, now);
      setTimeout(() => {
        const again = this.targets(p, Date.now()).find((q) => q.id === tg.id);
        if (again && Math.hypot(again.x - p.x, again.z - p.z) <= t.range + 4) this.land(p, again, t, Date.now(), { quiet: true });
      }, BACK_MS);
      return;
    }
    if (!tg) return this.broadcast({ t: 'miss', by: p.id, g, x: r2(p.x + Math.sin(ry) * t.range), z: r2(p.z + Math.cos(ry) * t.range) });
    this.broadcast({ t: 'hit', by: p.id, id: tg.id, g });
    await this.land(p, tg, t, now);
  },

  // a hit lands: a foe loses hp, a player Health (and maybe their footing), townsfolk react
  async land(p, tg, t, now, { quiet = false } = {}) {
    const dx = tg.x - p.x;
    const dz = tg.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    if (tg.kind === 'foe') {
      this.hurtFoe(tg.e, p, t.foe, now);
      if (t.knock) {
        tg.e.x += (dx / d) * t.knock;
        tg.e.z += (dz / d) * t.knock;
      }
      return;
    }
    if (tg.kind === 'unit') return this.officerHit(p, tg.e, now); // an officer staggers, and that's a star (lane D)
    if (tg.kind === 'player') {
      const q = tg.e;
      if (q.dodgeUntil > now) return this.send(q.ws, { t: 'dodged' });
      if (t.heavy) this.knockDown(q, (dx / d) * 6, (dz / d) * 6, now);
      this.hurt(q, t.pvp, { by: p.name ?? 'someone', kind: 'hit' });
      return;
    }
    const e = tg.e;
    const def = NPC[e.npc];
    if (!def) return;
    if (tg.kind === 'snow') {
      // a snowman just falls over (anyone can help them back up)
      e.down = true;
      e.fix = 0;
      e.fixers = new Set();
      this.snowAnim(e, 'knocked', 1300, 'down');
      if (!quiet) this.broadcast({ t: 'chat', id: e.id, text: line(HURT_LINES.snowman, def, p.name, now) });
      this.mischief(p, 'snowman', e); // (lane D)
    } else {
      e.busyUntil = now + 900;
      e.busyAnim = 'hit';
      e.ry = Math.atan2(p.x - e.x, p.z - e.z);
      if (t.knock) {
        e.kx = (dx / d) * t.knock * 3.5;
        e.kz = (dz / d) * t.knock * 3.5;
      }
      if (!quiet) this.react(p, e, now);
      // heat (lane D): an officer's an officer; otherwise every third snowball, or a shove
      this.mischief(p, /patrol|chief|officer/i.test(def.role ?? '') ? 'officer' : t.ammo || t.back ? 'snowballs' : 'shove', e);
    }
    await this.npcEvent(e.npc, p, 'hurt');
  },

  // townsfolk hit: throw one back, run off, or call the Snow Patrol (by temper; twice in a minute, the Patrol)
  react(p, e, now) {
    const def = NPC[e.npc];
    const again = e.grudge?.by === p.id && now - e.grudge.at < REACT.grudgeMs;
    e.grudge = { by: p.id, at: now };
    if (now - (e.reactAt ?? 0) < 2500) return; // (one reaction at a time: a combo is one scuffle)
    e.reactAt = now;
    const mood = again ? 'stern' : temperOf(e.npc, def.role);
    e.mood = mood;
    this.broadcast({ t: 'chat', id: e.id, text: line(REACT_LINES[mood], def, p.name, now) });
    this.broadcast({ t: 'react', id: e.id, mood });
    if (mood === 'playful') setTimeout(() => this.throwBack(e, p), 950);
    else if (mood === 'timid') e.flee = { x: p.x, z: p.z, until: now + 900 + REACT.fleeMs };
    else this.callPatrol(p, e, 'snowball');
  },

  // a playful one throws one back (a light hit: a few points of Health, never in a game)
  throwBack(e, p) {
    const now = Date.now();
    if (!this.players.has(p.id) || p.a === 'inside' || e.inside || Math.hypot(p.x - e.x, p.z - e.z) > TOOLS.snowball.range + 4) return;
    e.ry = Math.atan2(p.x - e.x, p.z - e.z);
    e.busyUntil = now + 750;
    e.busyAnim = 'throw';
    this.broadcast({ t: 'hit', by: e.id, id: p.id, g: 'snowball' });
    if (p.dodgeUntil > now) return this.send(p.ws, { t: 'dodged' });
    this.hurt(p, REACT.backDamage, { by: 'snowball', kind: 'hit' });
  },

  // a timid one runs from where you were, for a moment
  fleeStep(b, dt) {
    const dx = b.x - b.flee.x;
    const dz = b.z - b.flee.z;
    const d = Math.hypot(dx, dz) || 1;
    b.x += (dx / d) * REACT.fleeSpeed * dt;
    b.z += (dz / d) * REACT.fleeSpeed * dt;
    b.ry = Math.atan2(dx, dz);
    b.a = 'run';
  },

  // a stern one calls the Snow Patrol: the Patrol and the heat it brings are lane D (reportCrime, when it's there)
  callPatrol(p, e, why) {
    p.reports = (p.reports ?? 0) + 1;
    this.reportCrime?.(p, why, e);
  },

  // knocked off your feet: you're down for a moment (the client shows the fall and the getting up)
  knockDown(q, vx, vz, now) {
    q.downUntil = now + DOWN_MS;
    this.send(q.ws, { t: 'knock', vx: r2(vx), vz: r2(vz), down: DOWN_MS });
  },

  // Q: shove, shove, belly bump
  shove(p, ry) {
    const now = Date.now();
    if (!Number.isFinite(ry) || p.v || !this.canAct(p, now)) return;
    const c = p.combo ?? { n: 0, at: 0 };
    if (now - c.at < (c.n === 3 ? COMBO_REST : SHOVE_GAP)) return;
    const n = now - c.at < COMBO_MS && c.n < 3 ? c.n + 1 : 1;
    p.combo = { n, at: now };
    const hit = COMBO[n - 1];
    this.broadcast({ t: 'combo', id: p.id, n });
    for (const tg of this.inArc(p, ry, hit.range, SWING_CONE, now)) this.land(p, tg, hit, now);
  },

  // a roll: untouchable for a moment
  dodge(ws, p) {
    const now = Date.now();
    if (p.v || !this.canAct(p, now) || now - (p.dodgeAt ?? 0) < DODGE.cd) return;
    p.dodgeAt = now;
    p.dodgeUntil = now + DODGE.safe + 80; // (a little slack: the roll is seen a moment late)
    this.send(ws, { t: 'dodge', until: DODGE.safe });
  },

  // hold G with no snowballs left: scoop up a handful
  scoop(ws, p) {
    const now = Date.now();
    if (p.v || !this.canAct(p, now) || now - (p.scoopAt ?? 0) < SCOOP_MS - 150) return;
    p.scoopAt = now;
    p.snowballs = Math.min(AMMO_MAX, (p.snowballs ?? 0) + SCOOP_N);
    this.send(ws, { t: 'ammo', n: p.snowballs, scooped: true });
  },
};

// Health on the server (GTA pass, lane C; the rules are shared/health.js). Everything that hurts goes through hurt():
// the Wilds' hits, being run over, falls, big crashes, freezing. Padding soaks half of each hit. At 0 you're knocked
// out (the R8 knockout: the clinic, or your campfire). Health creeps back to 60 on its own; food, the clinic and a sleep
// do the rest. Mixed into TownRoom (server/src/town.js).
import { HP_MAX, PAD_MAX, REGEN_TO, REGEN_AFTER_MS, COLD, FALL_SAFE, COUNTERS } from '../../shared/health.js';
import { WARM_MAX } from '../../shared/wilds.js';
import { priceAfter } from '../../shared/standing.js';

export const HealthMethods = {
  // a newcomer: full Health; padding if they own a vest
  healthInit(p) {
    p.hp = HP_MAX;
    p.pad = p.owned?.has('gear:vest') ? PAD_MAX : 0;
    p.hurtAt = 0;
  },

  hpMsg(p, extra = {}) {
    if (p.ws) this.send(p.ws, { t: 'hp', hp: Math.round(p.hp), pad: Math.round(p.pad ?? 0), ...extra });
  },

  // n points of harm: by (who or what, for the knockout message), kind ('hit' or 'cold'), foe (the one who did it)
  hurt(p, n, { by = null, kind = 'hit', foe = null } = {}) {
    const now = Date.now();
    if (!(n > 0) || p.koUntil > now) return;
    if (kind !== 'cold' && p.dodgeUntil > now) return; // mid-roll: untouchable (lane G)
    let dmg = n;
    if (kind !== 'cold' && p.pad > 0) {
      const soak = Math.min(p.pad, dmg / 2);
      p.pad -= soak;
      dmg -= soak;
      if (p.pad <= 0.5) {
        p.pad = 0;
        this.send(p.ws, { t: 'toast', text: 'Your padded vest is worn through. The Snow Patrol post can mend it.' });
      }
    }
    p.hp = Math.max(0, (p.hp ?? HP_MAX) - dmg);
    if (kind !== 'cold') p.hurtAt = now;
    this.hpMsg(p, { hit: Math.round(n), by, kind });
    if (p.hp <= 0) this.knockout(p, foe ?? { kind: by ?? kind }, now);
  },

  heal(p, n) {
    p.hp = Math.min(HP_MAX, (p.hp ?? HP_MAX) + n);
    this.hpMsg(p);
  },

  // every second (from warmUp): the cold out past the fence, freezing, and mending on your own
  tickHealth(p, now, warmGain) {
    const before = Math.round(p.hp ?? HP_MAX);
    if (warmGain <= 0) {
      // out in the cold: Warmth drains (faster at night, much faster in a blizzard; Toasty halves it)
      const c = this.clockNow(now);
      const night = c.hour >= 20 || c.hour < 6;
      let drain = c.storm > 0.5 ? COLD.storm : night ? COLD.night : COLD.day;
      drain = this.seaCold(p, drain, night); // out on the frozen sea it bites harder (lane Q)
      if (p.toastyUntil > now) drain /= 2;
      p.warmth = Math.max(0, (p.warmth ?? WARM_MAX) - drain);
      if (p.warmth <= 0) return this.hurt(p, COLD.freeze, { by: 'cold', kind: 'cold' });
    }
    // mending: indoors all the way (slowly), otherwise back to 60 after a while without a hit (not while you're
    // half frozen: a cold body doesn't mend)
    if (p.a === 'inside') p.hp = Math.min(HP_MAX, (p.hp ?? HP_MAX) + 0.5);
    else if (now - (p.hurtAt ?? 0) > REGEN_AFTER_MS && p.hp < REGEN_TO && p.warmth > 25) p.hp = Math.min(REGEN_TO, p.hp + 1);
    if (Math.round(p.hp) !== before) this.hpMsg(p);
  },

  // a fall the client saw (h metres): it only hurts the one who fell, so it's taken at their word (capped, paced)
  fall(p, h) {
    const now = Date.now();
    if (!Number.isFinite(h) || h <= FALL_SAFE || p.v || now - (p.fallAt ?? 0) < 1000) return;
    p.fallAt = now;
    this.hurt(p, Math.min(40, Math.round((h - FALL_SAFE) * 6)), { by: 'fall' });
  },

  // every tick: a vehicle going fast hits anyone on foot in front of it (players lose Health and are knocked aside)
  vehicleBumps(now) {
    const movers = [];
    for (const q of this.players.values()) {
      const sp = q.v ? Math.hypot(q.vx ?? 0, q.vz ?? 0) : 0;
      if (sp > 5) movers.push({ e: q, x: q.x, z: q.z, vx: q.vx, vz: q.vz, sp, id: q.id });
    }
    for (const w of this.walkers ?? []) {
      const sp = w.driver ? Math.hypot(w.vx ?? 0, w.vz ?? 0) : 0;
      if (sp > 5) movers.push({ e: w, x: w.x, z: w.z, vx: w.vx, vz: w.vz, sp, id: w.id });
    }
    if (!movers.length) return;
    this.bumps ??= new Map();
    for (const m of movers) {
      const fx = m.vx / m.sp;
      const fz = m.vz / m.sp;
      for (const p of this.players.values()) {
        if (p === m.e || p.v || p.a === 'inside' || p.koUntil > now || p.dodgeUntil > now) continue;
        const dx = p.x - m.x;
        const dz = p.z - m.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.7 || dx * fx + dz * fz < -0.3) continue;
        const key = `${m.id}:${p.id}`;
        if ((this.bumps.get(key) ?? 0) > now) continue;
        this.bumps.set(key, now + 1500);
        const ux = d > 0.01 ? dx / d : fz;
        const uz = d > 0.01 ? dz / d : -fx;
        this.knockDown(p, ux * 7 + fx * 3, uz * 7 + fz * 3, now); // knocked flat (lane G)
        if (this.players.has(m.id)) this.mischief?.(m.e, 'runover'); // a player at the bars: heat, if it's seen (lane D)
        this.hurt(p, Math.min(35, Math.round((m.sp - 4) * 2.5)), { by: 'vehicle' });
      }
    }
    if (this.bumps.size > 300) for (const [k, t] of this.bumps) if (t < now) this.bumps.delete(k);
  },

  // rentals (lane L3: a glider, a pro board, skis) and board wax: { what: until }, kept by the town for a wallet (so
  // they last through a reconnect) or for this visit (a guest)
  rentalOf(p, what) {
    return this.rentals?.get(p.addr ?? `guest:${p.id}`)?.[what] ?? 0;
  },
  setRental(p, what, until) {
    this.rentals ??= new Map();
    const k = p.addr ?? `guest:${p.id}`;
    this.rentals.set(k, { ...(this.rentals.get(k) ?? {}), [what]: until });
  },
  rentalRows(p) {
    const now = Date.now();
    return Object.entries(this.rentals?.get(p.addr ?? `guest:${p.id}`) ?? {}).filter(([, u]) => u > now);
  },
  hasGlider(p) {
    return !!p.owned?.has('gear:glider') || this.rentalOf(p, 'glider') > Date.now();
  },

  // a counter: food at the cafe, a patch-up at the clinic, a padded vest (or mending) at the Snow Patrol post
  async counter(ws, p, m) {
    const now = Date.now();
    if (now - (p.counterAt ?? 0) < 600) return;
    p.counterAt = now;
    const shop = COUNTERS[m.shop];
    const it = shop?.items?.[m.item];
    if (!it || p.a !== 'inside') return;
    const toast = (text) => this.send(ws, { t: 'toast', text });
    if (it.sku) {
      // a thing you own (wallets only): the vest (with its padding fresh on), a glider of your own (lane L3)
      const vest = it.sku === 'gear:vest';
      if (p.owned?.has(it.sku)) return toast(vest ? "You've got one. If it's worn, ask to have it mended." : "You've got one already!");
      await this.buy(ws, p, it.sku);
      if (vest && p.owned?.has(it.sku)) {
        p.pad = PAD_MAX;
        this.hpMsg(p);
      }
      if (it.sku === 'gear:glider' && p.owned?.has(it.sku)) toast('A glider of your own! The launch is just west of the chairlift, at the top.');
      return;
    }
    const price = priceAfter(it.price, p.perks?.discounts?.[m.shop]); // a friend's price (lane M4)
    if (it.rent || it.wax) {
      const what = it.rent ?? 'wax';
      if (it.rent === 'glider' && p.owned?.has('gear:glider')) return toast('You have a glider of your own! Off you go: the launch is just west of the chairlift, at the top.');
      const paid = await this.spendFlakes(p, price, `${m.shop}:${m.item}`);
      if (!paid.ok) return toast(`That's ${price} Flakes, and you have ${paid.have}. Jobs and games pay.`);
      const until = Math.max(now, this.rentalOf(p, what)) + it.ms;
      this.setRental(p, what, until);
      this.send(ws, { t: 'rented', what, until });
      return toast(it.wax ? 'Waxed and buffed: your board runs a touch quicker for four hours.' : `Rented ${it.name.replace(/^Rent /, '')} for ${it.note}.${it.rent === 'glider' ? ' The launch is just west of the chairlift, at the top.' : ''}`);
    }
    if (it.needs && !p.owned?.has(it.needs)) return toast("You haven't got a vest to mend. The Patrol sells them.");
    if (it.pad && p.pad >= PAD_MAX) return toast("Your vest's as good as new.");
    const paid = await this.spendFlakes(p, price, `${m.shop}:${m.item}`);
    if (!paid.ok && !it.kind) return toast(`That's ${price} Flakes, and you have ${paid.have}. Jobs and games pay.`);
    if (it.hp) p.hp = Math.min(HP_MAX, (p.hp ?? HP_MAX) + it.hp);
    if (it.warmth) {
      p.warmth = Math.min(WARM_MAX, (p.warmth ?? WARM_MAX) + it.warmth);
      this.send(ws, { t: 'warmth', w: Math.round(p.warmth) });
    }
    if (it.pad) p.pad = Math.min(PAD_MAX, it.pad);
    this.hpMsg(p);
    this.send(ws, { t: 'served', shop: m.shop, item: m.item, free: !paid.ok });
  },

  // dev hook (RPC from /dev/vitals): set a player's Warmth and Health (by id), for tests
  async forceVitals(id, w, hp) {
    const p = [...this.players.values()].find((q) => q.id === id);
    if (!p) return { ok: false };
    if (Number.isFinite(w)) p.warmth = Math.max(0, Math.min(WARM_MAX, w));
    if (Number.isFinite(hp)) p.hp = Math.max(1, Math.min(HP_MAX, hp));
    this.hpMsg(p);
    this.send(p.ws, { t: 'warmth', w: Math.round(p.warmth) });
    return { ok: true, w: p.warmth, hp: p.hp };
  },

  // spend Flakes (a guest's are their own, kept here): { ok, have }
  async spendFlakes(p, n, why) {
    if (n <= 0) return { ok: true, have: p.flakes ?? 0 };
    if (p.guest) {
      if ((p.flakes ?? 0) < n) return { ok: false, have: p.flakes ?? 0 };
      p.flakes -= n;
      this.send(p.ws, { t: 'bal', n: p.flakes, guest: true });
      return { ok: true, have: p.flakes };
    }
    try {
      const r = await this.ledger().spend(p.addr, n, why);
      if (r.ok) this.send(p.ws, { t: 'bal', n: r.flakes });
      return { ok: !!r.ok, have: r.flakes ?? 0 };
    } catch {
      return { ok: false, have: 0 };
    }
  },
};

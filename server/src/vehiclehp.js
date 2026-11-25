// Vehicle health (GTA pass, lane B5). Every vehicle has 100. Crashes take it down: the rider reports how hard they hit
// something, and the server caps and paces it. Below 50 it smokes, below 25 it sputters. At 0 it breaks down in a
// cartoon "poof": the rider is thrown clear, and a few minutes later it's back, mended. Town vehicles return to their
// stand; yours return to where your vehicles park. Parked and left alone, a dented one slowly mends itself (until the
// garage, lane E5, does repairs). Mixed into TownRoom (server/src/town.js).
export const VEH_HP = 100;
export const WRECK_MS = 3 * 60 * 1000;

const r2 = (n) => Math.round(n * 100) / 100;

export const VehicleMethods = {
  // the rider hit something this hard (m/s into it)
  vehHit(ws, p, m) {
    const v = p.v && this.vehicles.get(p.v);
    const n = Number(m.n);
    const now = Date.now();
    if (!v || v.broken || !Number.isFinite(n) || n < 4 || now - (p.vehHitAt ?? 0) < 300) return;
    p.vehHitAt = now;
    const dmg = Math.min(40, Math.round((Math.min(n, 30) - 4) * 3.5));
    if (dmg <= 0) return;
    if (p.mission) p.mission.bumps = (p.mission.bumps ?? 0) + 1; // (no tip for a bumpy taxi ride: lane F4)
    v.hp = Math.max(0, (v.hp ?? VEH_HP) - dmg);
    this.broadcast({ t: 'vehhp', id: v.id, hp: v.hp });
    // a crash hard enough to throw you off hurts (lane C)
    if (n > 14) this.hurt?.(p, Math.min(30, Math.round((n - 12) * 2.5)), { by: 'crash' });
    if (v.hp <= 0) this.breakVehicle(v);
  },

  // poof: it's gone for a few minutes; whoever was on it is thrown clear (their client plays the tumble)
  breakVehicle(v) {
    this.lentBroken?.(v); // a borrowed one: its owner won't be pleased (lane I)
    const p = v.rider ? [...this.players.values()].find((q) => q.id === v.rider) : null;
    if (p) p.v = null;
    v.rider = 0;
    v.broken = true;
    this.vehicles.delete(v.id);
    this.broadcast({ t: 'vehbreak', id: v.id, x: r2(v.x), z: r2(v.z), by: p?.id ?? 0 });
    (this.wrecks ??= []).push({ v, at: Date.now() + (this.wreckMs ?? WRECK_MS) });
  },

  // every second (from tick): wrecks come back mended; parked dents slowly mend
  tickVehicles(now) {
    for (const w of [...(this.wrecks ?? [])]) {
      if (now < w.at) continue;
      this.wrecks.splice(this.wrecks.indexOf(w), 1);
      const v = w.v;
      if (v.owner) {
        const owner = [...this.players.values()].find((q) => q.id === v.owner);
        if (!owner) continue; // they've gone home, and it went with them
        Object.assign(v, v.lastParked ?? this.parkSpot(owner, v.kind === 'sled' ? 1 : 0)); // where you last left it
      } else if (v.home) Object.assign(v, v.home);
      Object.assign(v, { hp: VEH_HP, broken: false, rider: 0 });
      this.vehicles.set(v.id, v);
      this.broadcast({ t: 'vehadd', v: this.vehRow(v) });
    }
    // a point every ten seconds for anything nobody's riding (told to everyone when it crosses a smoke line, or is mended)
    if (this.ticks % 100 === 0) {
      for (const v of this.vehicles.values()) {
        if (v.rider || (v.hp ?? VEH_HP) >= VEH_HP) continue;
        const before = v.hp;
        v.hp = Math.min(VEH_HP, v.hp + 1);
        if (before < 25 !== v.hp < 25 || before < 50 !== v.hp < 50 || v.hp === VEH_HP) this.broadcast({ t: 'vehhp', id: v.id, hp: v.hp });
      }
    }
  },

  // dev hook (RPC from /dev/wrecks): how long a breakdown lasts in this room (null: the normal 3 minutes)
  async forceWrecks(ms) {
    this.wreckMs = Number(ms) > 0 ? Number(ms) : null;
    return { ok: true, wreckMs: this.wreckMs };
  },
};

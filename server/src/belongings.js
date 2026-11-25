// Belongings and a world that remembers (GTA pass, lane I; the fleet and the rules are shared/vehicles.js).
// - The townsfolk's vehicles live beside their igloos. Borrowing one means asking its owner (talk, "Could I borrow
//   your sled?"): yes, "do me a favour first", "not after what you did!", or never. Bring it back beside their igloo
//   in time and they like you a little more; keep it too long (or break it) and they're cross. A borrowed ride that's
//   overdue goes home (they fetch it).
// - A vehicle you buy waits outside the Powder Garage. Yours are remembered where you left them, between visits and
//   towns; so are you (where you logged out) and what you carry (logs, finds from the Wilds).
// - The town's fires and woodpiles are kept in its own storage, so a restart doesn't reset them.
// Mixed into TownRoom (server/src/town.js).
import { LEND_MS, tidySpot } from '../../shared/vehicles.js';
import { FRIEND_LEND } from '../../shared/standing.js';
import { FIRES, seatsOf } from '../../shared/camps.js';
import { SPAWNS as FOE_SPAWNS, SAFE_R } from '../../shared/wilds.js';
import { SERVICES } from '../../shared/village.js';
import { snap } from '../../shared/routes.js';
import { doorOf } from '../../shared/townsfolk.js';

const r2 = (n) => Math.round(n * 100) / 100;

export const BelongingsMethods = {
  // ---- the town's own memory (fires, woodpiles)
  async loadTown() {
    try {
      this.savedTown = (await this.ctx.storage.get('town')) ?? null;
    } catch {
      this.savedTown = null;
    }
  },

  saveTown() {
    if (!this.fires) return;
    const state = { fires: this.fires.map((f) => [f.id, f.until, f.pile]), at: Date.now() };
    this.ctx.storage.put('town', state).catch(() => {});
  },

  // after the fires are made (campsInit): as they were when the town last saved
  applySavedTown() {
    for (const [id, until, pile] of this.savedTown?.fires ?? []) {
      const f = this.fires?.[id];
      if (!f || !Number.isFinite(until)) continue;
      f.until = until;
      if (Number.isFinite(pile)) f.pile = pile;
    }
  },

  // ---- borrowing a townsfolk's ride
  fleetOf(key) {
    return [...this.vehicles.values()].find((v) => v.npc === key) ?? null;
  },

  // would they lend it to you? yes | favour | no | never | yours (it's lent to you) | lent (to someone else) | none
  async lendAnswer(key, p) {
    const v = this.fleetOf(key);
    if (!v) return { answer: 'none' };
    if (!v.lends) return { answer: 'never', v };
    if (v.lentTo === p.id) return { answer: 'yours', v };
    if (v.lentTo || v.rider) return { answer: 'lent', v };
    const st = await this.standing(key, p);
    const good = st ? st.helped + st.missions + st.gifts : 0;
    const bad = st?.hurt ?? 0;
    if (bad > good || (st?.lastKind === 'hurt' && Date.now() - (st.last ?? 0) < 10 * 60 * 1000)) return { answer: 'no', v };
    if (good === 0 && (await this.jobAvailable(p, key))) return { answer: 'favour', v };
    return { answer: 'yes', v };
  },

  // the choice in a conversation: "Could I borrow your sled?"
  async borrow(ws, p, key, say) {
    const { answer, v } = await this.lendAnswer(key, p);
    const kind = v?.kind ?? 'sled';
    if (answer === 'none') return say("I haven't got one, sorry!");
    if (answer === 'never') return say(`Nobody rides my ${kind}. Nobody!`, [['bye', 'Fair enough']], 'grumpy');
    if (answer === 'yours') return say(`You've got it already! Bring it back to my igloo soon, mind.`);
    if (answer === 'lent') return say('Someone else has it just now. Try me later!');
    if (answer === 'no') return say('Not after what you did! Make it up to me first.', [['bye', 'Fair enough']], 'grumpy');
    if (answer === 'favour') return say("Hmm, I don't really know you yet. Do me a favour first?", [['job', 'What do you need?'], ['bye', 'Maybe later']]);
    v.lentTo = p.id;
    v.lentName = p.name;
    const friend = p.perks?.friends?.includes(key); // a friend lends it for longer (lane M4)
    v.lentUntil = Date.now() + LEND_MS * (friend ? FRIEND_LEND : 1);
    v.lentWarned = false;
    this.broadcast({ t: 'vehlend', id: v.id, to: p.id });
    return say(`Go on then! My ${kind}'s parked by my igloo. Bring it back within ${friend ? 'twenty minutes: for you, friend' : 'ten minutes, mind'}.`, [['bye', 'Thanks!']], 'happy');
  },

  // after you get off: a borrowed ride brought home is returned; your own is remembered where you left it
  afterDismount(p, v) {
    if (v.npc && v.lentTo === p.id) {
      if (Math.hypot(v.x - v.home.x, v.z - v.home.z) < 9) {
        Object.assign(v, { x: v.home.x, z: v.home.z, ry: v.home.ry, lentTo: 0 });
        this.broadcast({ t: 'veh', id: v.id, rider: 0, x: r2(v.x), z: r2(v.z), ry: r2(v.ry) });
        this.broadcast({ t: 'vehlend', id: v.id, to: 0 });
        const late = Date.now() > v.lentUntil;
        this.npcEvent(v.npc, p, late ? 'hurt' : 'rebuild', late ? 'brought my ride back late' : 'brought my ride back').catch(() => {});
        this.send(p.ws, { t: 'toast', text: late ? `${v.npcName}: "Late! Don't ask again for a while."` : `${v.npcName}: "Thanks for bringing it back!"` });
      } else if (Date.now() > v.lentUntil) this.fetchHome(v, p);
      return;
    }
    if (v.owner === p.id) {
      const t = tidySpot(v.x, v.z);
      v.lastParked = { x: t.x, z: t.z, ry: v.ry };
      this.rememberVehicles(p);
    }
  },

  // an overdue ride goes home: its owner fetches it (and isn't pleased)
  fetchHome(v, borrower = null) {
    Object.assign(v, { x: v.home.x, z: v.home.z, ry: v.home.ry, lentTo: 0, rider: 0 });
    this.broadcast({ t: 'veh', id: v.id, rider: 0, x: r2(v.x), z: r2(v.z), ry: r2(v.ry) });
    this.broadcast({ t: 'vehlend', id: v.id, to: 0 });
    if (borrower) {
      this.npcEvent(v.npc, borrower, 'hurt', 'kept my ride too long').catch(() => {});
      this.send(borrower.ws, { t: 'toast', text: `${v.npcName} fetched their ${v.kind} back. Too late! They won't lend it again for a while.` });
    }
  },

  // a borrowed ride broke down: its owner is cross (it comes home mended, like any town vehicle)
  lentBroken(v) {
    if (!v.npc || !v.lentTo) return;
    const borrower = [...this.players.values()].find((q) => q.id === v.lentTo);
    v.lentTo = 0;
    if (borrower) {
      this.npcEvent(v.npc, borrower, 'hurt', 'broke my ride').catch(() => {});
      this.send(borrower.ws, { t: 'toast', text: `${v.npcName} won't be pleased: you broke their ${v.kind}.` });
    }
  },

  // where a new one waits: outside the Powder Garage
  garageSpot(kind) {
    const g = SERVICES.find((s) => s.key === 'garage');
    const d = doorOf(g, 3.2);
    const s = kind === 'sled' ? 2.4 : -2.4;
    return { x: d.x + Math.cos(g.ry) * s, z: d.z - Math.sin(g.ry) * s, ry: g.ry + Math.PI / 2 };
  },

  // dev hook (RPC from /dev/lend): lend a townsfolk's vehicle to a player (0: back home) for ms (default ten minutes)
  async forceLend(id, to, ms) {
    const v = this.vehicles.get(id);
    if (!v?.npc) return { ok: false };
    const borrower = [...this.players.values()].find((q) => q.id === to);
    Object.assign(v, { lentTo: to || 0, lentName: borrower?.name, lentUntil: Date.now() + (ms > 0 ? ms : LEND_MS), lentWarned: false });
    this.broadcast({ t: 'vehlend', id: v.id, to: v.lentTo });
    return { ok: true, id, to: v.lentTo };
  },

  // "Bring it to me" (the phone, lane I4): the Powder Garage drives your ride to the road nearest you in half a minute
  bringRide(ws, p, kind) {
    const now = Date.now();
    const toast = (text) => this.send(ws, { t: 'toast', text });
    const v = [...this.vehicles.values()].find((q) => q.owner === p.id && q.kind === kind);
    if (!v) return toast(`You haven't got a ${kind} out.`);
    if (v.rider) return toast(`Someone's on your ${kind} right now.`);
    if ((p.bringing ?? 0) > now) return toast("It's on its way!");
    const road = snap(p.x, p.z, false);
    const away = Math.hypot(p.x - road.x, p.z - road.z) || 1;
    // on the road's edge nearest you
    const at = { x: road.x + ((p.x - road.x) / away) * Math.min(3, away), z: road.z + ((p.z - road.z) / away) * Math.min(3, away), ry: Math.atan2(p.x - road.x, p.z - road.z) };
    p.bringing = now + 30000;
    (this.deliveries ??= []).push({ v, at, by: p, when: now + 30000 });
    toast(`The Powder Garage is bringing your ${kind} to the road near you: about half a minute.`);
  },

  // ---- remembering
  async loadRemembered(p) {
    if (p.guest) return;
    try {
      p.remembered = await this.ledger().remembered(p.addr);
    } catch {
      p.remembered = null;
    }
    const c = p.remembered?.carried ?? {};
    p.logs = Math.min(3, c.logs ?? 0);
    p.pack = Object.entries(c).filter(([k]) => k !== 'logs').flatMap(([k, n]) => Array(Math.min(50, n)).fill(k));
  },

  rememberVehicles(p) {
    if (p.guest || !p.addr) return;
    const vehicles = [...this.vehicles.values()].filter((v) => v.owner === p.id).map((v) => {
      const at = v.rider ? { x: v.x, z: v.z, ry: v.ry } : (v.lastParked ?? { x: v.x, z: v.z, ry: v.ry });
      return { kind: v.kind, ...at, hp: v.hp ?? 100 };
    });
    if (vehicles.length) this.ledger().remember(p.addr, { vehicles }).catch(() => {});
  },

  rememberMe(p) {
    if (p.guest || !p.addr) return;
    const carried = { logs: p.logs ?? 0 };
    for (const it of p.pack ?? []) carried[it] = (carried[it] ?? 0) + 1;
    this.ledger().remember(p.addr, { spot: { x: p.x, z: p.z, ry: p.ry ?? 0 }, carried }).catch(() => {});
  },

  // where you come back: where you left, unless that's out in the Wilds by their camps (then the nearest campfire)
  safeSpot(s) {
    if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) return null;
    const wild = Math.hypot(s.x, s.z) > SAFE_R && FOE_SPAWNS.some((f) => Math.hypot(f.home[0] - s.x, f.home[1] - s.z) < 50);
    if (!wild) return { x: s.x, z: s.z, ry: s.ry ?? 0 };
    const fire = FIRES.filter((f) => f.kind === 'camp').map((f) => [Math.hypot(f.x - s.x, f.z - s.z), f]).sort((a, b) => a[0] - b[0])[0][1];
    const seat = seatsOf(fire)[0];
    return { x: fire.x + (seat.x - fire.x) * 1.4, z: fire.z + (seat.z - fire.z) * 1.4, ry: seat.ry };
  },

  // every second (from tick): overdue rides go home; now and then, write down where everyone and everything is
  tickBelongings(now) {
    // rides brought to people (bringRide)
    for (const d of [...(this.deliveries ?? [])]) {
      if (now < d.when) continue;
      this.deliveries.splice(this.deliveries.indexOf(d), 1);
      if (!this.vehicles.has(d.v.id) || d.v.rider) continue;
      Object.assign(d.v, d.at, { lastParked: { ...d.at } });
      this.broadcast({ t: 'veh', id: d.v.id, rider: 0, x: r2(d.v.x), z: r2(d.v.z), ry: r2(d.v.ry) });
      if (this.players.has(d.by.id)) this.send(d.by.ws, { t: 'toast', text: `Your ${d.v.kind} is here, on the road nearby.` });
    }
    for (const v of this.vehicles.values()) {
      if (!v.npc || !v.lentTo || now < v.lentUntil) continue;
      const borrower = [...this.players.values()].find((q) => q.id === v.lentTo) ?? null;
      if (v.rider) {
        if (!v.lentWarned && borrower) {
          v.lentWarned = true;
          this.send(borrower.ws, { t: 'toast', text: `${v.npcName} wants their ${v.kind} back: take it to their igloo!` });
        }
        if (now > v.lentUntil + 3 * 60 * 1000) {
          // still out three minutes later: they come and take it, rider and all
          const rider = [...this.players.values()].find((q) => q.id === v.rider);
          if (rider) {
            rider.v = null;
            this.send(rider.ws, { t: 'vehtaken', id: v.id });
          }
          this.fetchHome(v, borrower);
        }
        continue;
      }
      this.fetchHome(v, borrower);
    }
    if (this.ticks % 300 === 0) {
      // every 30 s: where people's own rides are; every minute: where they are, what they carry, the town's fires
      for (const p of this.players.values()) if (p.v && this.vehicles.get(p.v)?.owner === p.id) this.rememberVehicles(p);
      if (this.ticks % 600 === 0) {
        for (const p of this.players.values()) this.rememberMe(p);
        this.saveTown();
      }
    }
  },
};

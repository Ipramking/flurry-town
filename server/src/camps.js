// Campfires on the server (shared/camps.js has the rules): each fire burns down in real time, each camp's woodpile
// slowly restocks, and the things you do there (take a log, stoke, cocoa, roast, sit, nap) come in as one 'camp'
// message. Mixed into TownRoom (server/src/town.js).
import { FIRES, fireState, seatsOf, LOG_MS, MAX_LOGS, PILE_MAX, PILE_RESTOCK_MS, CARRY, FIRE_R, FIRE_HEAT, TOASTY_MS, COCOA_WARMTH, COCOA_MS } from '../../shared/camps.js';
import { WARM_MAX } from '../../shared/wilds.js';

export const CampMethods = {
  campsInit() {
    if (this.fires) return;
    const now = Date.now();
    // the day starts with every fire going (the bandits keep theirs roaring) and every woodpile full
    this.fires = FIRES.map((f) => ({ ...f, until: now + (f.kind === 'bandit' ? MAX_LOGS : 2) * LOG_MS, pile: PILE_MAX, restock: 0 }));
    this.applySavedTown?.(); // as they were when the town last saved (lane I)
  },

  fireRows() {
    return (this.fires ?? []).map((f) => [f.id, f.until, f.pile]);
  },

  // a bandit camp's fire is theirs while any of them is about
  banditsHome(f) {
    return f.kind === 'bandit' && (this.foes ?? []).some((g) => g.camp === f.camp && g.state !== 'gone');
  },

  // every second: bandits keep their fire going; woodpiles fill back up a log at a time
  tickCamps(now) {
    for (const f of this.fires ?? []) {
      if (this.banditsHome(f) && f.until < now + 10 * 60 * 1000) {
        f.until = now + MAX_LOGS * LOG_MS;
        this.broadcast({ t: 'fire', id: f.id, until: f.until });
      }
      if (f.pile < PILE_MAX && now > f.restock) {
        if (f.restock) {
          f.pile++;
          this.broadcast({ t: 'pile', id: f.id, n: f.pile });
        }
        f.restock = f.pile < PILE_MAX ? now + PILE_RESTOCK_MS : 0;
      }
    }
  },

  // the heat you feel from the nearest fire (none from a bandit fire while they're home)
  fireHeat(p, now) {
    let best = 0;
    for (const f of this.fires ?? []) {
      if (Math.hypot(p.x - f.x, p.z - f.z) > FIRE_R || this.banditsHome(f)) continue;
      best = Math.max(best, FIRE_HEAT[fireState(f.until, now)]);
    }
    return best;
  },

  // where you wake after a knockout, if you rested by a fire that's still going: next to your log
  wakeSpot(p, now) {
    const f = this.fires?.[p.checkpoint];
    if (!f || fireState(f.until, now) === 'out' || this.banditsHome(f)) return null;
    const s = seatsOf(f)[Math.abs(p.id) % 3];
    const k = 3.5 / Math.hypot(s.x - f.x, s.z - f.z);
    return { x: f.x + (s.x - f.x) * k, z: f.z + (s.z - f.z) * k, ry: s.ry + Math.PI, fire: f };
  },

  camp(ws, p, m) {
    const now = Date.now();
    if (now - (p.lastCamp ?? 0) < 350) return;
    p.lastCamp = now;
    const f = this.fires?.[Number(m.id)];
    const range = { take: 6.5, tent: 9.5 }[m.do] ?? 4.6;
    if (!f || Math.hypot(f.x - p.x, f.z - p.z) > range) return;
    const toast = (text) => this.send(ws, { t: 'toast', text });
    if (this.banditsHome(f)) return toast("That's the Grumble Gang's fire: clear their camp first.");
    const state = fireState(f.until, now);
    if (m.do === 'take') {
      if (f.pile <= 0) return toast('The woodpile is empty: more wood turns up in a minute or two.');
      if ((p.logs ?? 0) >= CARRY) return toast(`Your arms are full (${CARRY} logs).`);
      f.pile--;
      if (!f.restock) f.restock = now + PILE_RESTOCK_MS;
      p.logs = (p.logs ?? 0) + 1;
      this.broadcast({ t: 'pile', id: f.id, n: f.pile, by: p.id });
      this.send(ws, { t: 'logs', n: p.logs });
    } else if (m.do === 'stoke') {
      if (!p.logs) return toast('You need a log: take one from the woodpile.');
      if (f.until - now > (MAX_LOGS - 1) * LOG_MS) return toast("It's roaring already: save your log for later.");
      p.logs--;
      f.until = Math.max(now, f.until) + LOG_MS;
      this.broadcast({ t: 'fire', id: f.id, until: f.until, by: p.id, lit: state === 'out' });
      this.send(ws, { t: 'logs', n: p.logs });
    } else if (m.do === 'cocoa') {
      if (state === 'out') return toast("The kettle's cold: get the fire going first.");
      if (now < (p.cocoaAt ?? 0)) return toast(`Still finishing your last mug (${Math.ceil((p.cocoaAt - now) / 1000)} s).`);
      p.cocoaAt = now + COCOA_MS;
      p.warmth = Math.min(WARM_MAX, (p.warmth ?? WARM_MAX) + COCOA_WARMTH);
      this.send(ws, { t: 'warmth', w: Math.round(p.warmth) });
      this.heal?.(p, 10);
      this.send(ws, { t: 'cocoa' });
    } else if (m.do === 'roast') {
      if (state === 'out' || now < (p.roastAt ?? 0)) return;
      p.roastAt = now + 6000;
      if (m.result === 'golden') {
        p.toastyUntil = now + TOASTY_MS;
        this.send(ws, { t: 'toasty', until: p.toastyUntil, left: TOASTY_MS });
        this.heal?.(p, 15);
      } else if (m.result === 'burnt') {
        p.warmth = Math.min(WARM_MAX, (p.warmth ?? WARM_MAX) + 5);
        this.send(ws, { t: 'warmth', w: Math.round(p.warmth) });
      }
    } else if (m.do === 'sit' || m.do === 'tent') {
      if (p.checkpoint !== f.id) this.send(ws, { t: 'checkpoint', id: f.id });
      p.checkpoint = f.id;
    }
  },
};

// Things to find (lane F5), mixed into the TownRoom: the Golden Flakes, the stunt ramps and the photo spots
// (shared/collectibles.js). Each pays once, ever, and only where the server saw you: by the flake, at the photo
// spot, or riding off a ramp's lip and coming down in front of it. Wallets keep what they found (the Ledger, which
// also hands out the unlocks); guests keep theirs for the visit.
import { GOLDEN, JUMPS, PHOTOS, RAMP, onRamp, LAND_MIN, LAND_MAX, LAND_SIDE, JUMP_AIR, PHOTO_REACH, FLAKE_REACH, FIND_PAY, FIND_COUNT, UNLOCKS } from '../../shared/collectibles.js';

const SLACK = 1.5; // the server's last word on where you are trails your screen a little
const RAMP_MS = 6000; // off the lip and down again within this

// how many of each kind a set of found keys holds
export function findCounts(keys) {
  const n = { flake: 0, jump: 0, photo: 0 };
  for (const k of keys) {
    const kind = String(k).split(':')[0];
    if (kind in n) n[kind]++;
  }
  return n;
}

export const FindsMethods = {
  // riding over a ramp: which one, and when (a jump counts only off a ramp the server saw you on)
  rampMove(p, now) {
    for (let i = 0; i < JUMPS.length; i++) {
      const r = JUMPS[i];
      if (Math.abs(p.x - r.x) > RAMP.LEN || Math.abs(p.z - r.z) > RAMP.LEN) continue;
      const { t, w } = onRamp(r, p.x, p.z);
      if (Math.abs(w) <= RAMP.W / 2 + SLACK && t >= -RAMP.LEN / 2 && t <= RAMP.LEN / 2 + SLACK) p.ramp = { i, at: now };
    }
  },

  // is this find really where you are?
  findHere(p, kind, i, m, now) {
    if (kind === 'flake') {
      const f = GOLDEN[i];
      return !!f && Math.hypot(f[0] - p.x, f[1] - p.z) <= FLAKE_REACH + SLACK;
    }
    if (kind === 'photo') {
      const s = PHOTOS[i];
      return !!s && Math.hypot(s.x - p.x, s.z - p.z) <= PHOTO_REACH + SLACK;
    }
    if (kind === 'jump') {
      const r = JUMPS[i];
      if (!r || !p.v || p.ramp?.i !== i || now - p.ramp.at > RAMP_MS || !(Number(m.air) >= JUMP_AIR)) return false;
      const { t, w } = onRamp(r, p.x, p.z);
      return t >= LAND_MIN && t <= LAND_MAX && Math.abs(w) <= LAND_SIDE;
    }
    return false;
  },

  // { t: 'find', kind, i, air }: a Golden Flake picked up, a stunt jump landed, a photo taken at a photo spot
  async claimFind(ws, p, m) {
    const kind = String(m.kind);
    const i = Number(m.i);
    if (!FIND_PAY[kind] || !Number.isInteger(i) || i < 0 || i >= FIND_COUNT[kind]) return;
    const now = Date.now();
    if (now - (p.lastFind ?? 0) < 300) return;
    p.lastFind = now;
    const key = `${kind}:${i}`;
    p.finds ??= new Set();
    if (p.finds.has(key)) return this.send(ws, { t: 'found', ok: false, kind, i, dup: true });
    if (!this.findHere(p, kind, i, m, now)) return this.send(ws, { t: 'found', ok: false, kind, i });
    if (kind === 'jump') p.ramp = null;
    const pay = FIND_PAY[kind];
    if (p.guest) {
      p.finds.add(key);
      p.flakes += pay;
      this.send(ws, { t: 'bal', n: p.flakes, guest: true });
      return this.send(ws, { t: 'found', ok: true, kind, i, pay, counts: findCounts(p.finds), unlocked: [] });
    }
    let r;
    try {
      r = await this.ledger().find(p.addr, p.name, key, pay);
    } catch {
      return this.send(ws, { t: 'found', ok: false, kind, i, error: 'busy' });
    }
    p.finds.add(key);
    if (!r.ok) return this.send(ws, { t: 'found', ok: false, kind, i, dup: true });
    this.send(ws, { t: 'bal', n: r.flakes, today: r.today });
    if (r.unlocked.length) {
      p.owned = new Set(r.owned);
      if (r.unlocked.includes('style:goldsled')) this.gildSled(p);
    }
    this.send(ws, { t: 'found', ok: true, kind, i, pay: r.added, counts: findCounts(p.finds), unlocked: r.unlocked.map((sku) => UNLOCKS.find((u) => u.sku === sku)), owned: r.unlocked.length ? [...p.owned] : undefined });
  },

  // the golden sled: your own sled turns gold where it stands
  gildSled(p) {
    for (const v of this.vehicles.values()) {
      if (v.owner !== p.id || v.kind !== 'sled') continue;
      v.paint = 'Gold';
      this.broadcast({ t: 'vehpaint', id: v.id, paint: 'Gold' });
    }
  },
};

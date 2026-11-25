// The town plough (lane F4), mixed into the TownRoom: when a blizzard ends every road drifts over; the plough's blade
// clears a stretch as it passes through the middle of it (shared/plough.js), for everyone in town; drifts nobody
// clears melt after half an hour. Whoever's on the plough job is paid for each stretch (server/src/missions.js).
import { STRETCHES, STRETCH_BY_ID, CLEAR_R, MELT_MS } from '../../shared/plough.js';

const STEP_MS = 250;

export const PloughMethods = {
  driftAll(now) {
    this.drifts = new Set(STRETCHES.map((s) => s.id));
    this.driftsMelt = now + MELT_MS;
    this.broadcast({ t: 'drifts', on: [...this.drifts] });
  },

  ploughTick(now) {
    if (!this.drifts?.size || now - (this.ploughAt ?? 0) < STEP_MS) return;
    this.ploughAt = now;
    if (now > this.driftsMelt) {
      this.drifts.clear();
      this.broadcast({ t: 'drifts', on: [] });
      return;
    }
    for (const v of this.vehicles.values()) {
      if (v.kind !== 'plough' || !v.rider) continue;
      const p = this.players.get(v.rider);
      if (!p) continue;
      for (const id of this.drifts) {
        const s = STRETCH_BY_ID.get(id);
        if (!s || Math.hypot(s.x - p.x, s.z - p.z) > CLEAR_R) continue;
        this.drifts.delete(id);
        this.broadcast({ t: 'drift', id, on: 0 });
        this.ploughed(p, id); // the plough job's pay (server/src/missions.js)
      }
    }
  },

  // the nearest drifted stretch to a spot (where the plough job points you next)
  nearestDrift(x, z) {
    let best = null;
    for (const id of this.drifts ?? []) {
      const s = STRETCH_BY_ID.get(id);
      const d = Math.hypot(s.x - x, s.z - z);
      if (!best || d < best.d) best = { s, d };
    }
    return best?.s ?? null;
  },
};

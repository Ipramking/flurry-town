// The town plough (lane F4): after every blizzard the roads drift over, stretch by stretch, for everyone in town. The
// town's plough (kept outside the Powder Garage) clears a stretch as its blade passes through the middle of it, and
// whoever drives it on Sprocket's plough job is paid for each stretch they clear (under the side-job cap). Drifts
// nobody clears melt away by themselves after a while.
import { ROADS } from './worldmap.js';
import { SERVICES } from './village.js';
import { doorOf } from './townsfolk.js';

export const STRETCH = 24; // m of road a stretch
export const CLEAR_R = 3.5; // the blade clears a stretch when it passes this close to its middle
export const PLOUGH_PAY = 2; // Flakes a stretch
export const MELT_MS = 30 * 60 * 1000; // drifts nobody clears are gone in half an hour
export const PLOUGH_JOB = 12; // stretches a plough job asks for (fewer if fewer are drifted)

// every road cut into stretches: [{ id, road, x, z, ry, w }] (each one's middle, its heading, the road's width)
export const STRETCHES = (() => {
  const out = [];
  for (const road of ROADS) {
    let k = 0;
    let carry = STRETCH / 2; // the first middle, half a stretch in
    for (let i = 0; i + 1 < road.pts.length; i++) {
      const [ax, az] = road.pts[i];
      const [bx, bz] = road.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      let at = carry;
      while (at <= len) {
        const t = at / len;
        out.push({ id: `${road.id}:${k++}`, road: road.id, x: Math.round((ax + (bx - ax) * t) * 10) / 10, z: Math.round((az + (bz - az) * t) * 10) / 10, ry: Math.atan2(bx - ax, bz - az), w: road.w ?? 6 });
        at += STRETCH;
      }
      carry = at - len;
    }
  }
  return out;
})();
export const STRETCH_BY_ID = new Map(STRETCHES.map((s) => [s.id, s]));

// where the plough lives: outside the Powder Garage, beside the door (the other side from where bought rides wait)
export const PLOUGH_AT = (() => {
  const g = SERVICES.find((s) => s.key === 'garage');
  const d = doorOf(g, 3.4);
  return { x: Math.round((d.x - Math.cos(g.ry) * 5) * 10) / 10, z: Math.round((d.z + Math.sin(g.ry) * 5) * 10) / 10, ry: g.ry - Math.PI / 2 };
})();

// Campfires (after R8): every camp out past the fence has a real fire. It burns down in real time and needs logs from
// the camp's woodpile to keep going (or to light it again once it's out). By a fire you can warm your hands, sit on a
// log (that fire becomes where you wake if the Wilds knock you out), roast a marshmallow (golden = Toasty: the cold
// bites half as hard for a while), pour a mug of cocoa from the kettle, or nap in one of the tents.
// The Grumble Gang's camps have fires too: theirs while any of them is about (they keep it roaring and lounge round
// it), yours once the camp's cleared. Shared by the server (which keeps the fires) and the client (which draws them).
import { CAMPS } from './village.js';
import { BANDIT_CAMPS } from './wilds.js';

export const LOG_MS = 6 * 60 * 1000; // one log burns for six minutes
export const MAX_LOGS = 4; // a fire holds this many logs' worth at most
export const PILE_MAX = 6; // logs in a full woodpile
export const PILE_RESTOCK_MS = 90 * 1000; // a log comes back every minute and a half
export const CARRY = 3; // logs you can carry
export const FIRE_R = 4.5; // how close you need to be to feel it
export const TOASTY_MS = 3 * 60 * 1000;
export const COCOA_WARMTH = 30;
export const COCOA_MS = 2 * 60 * 1000; // one mug every two minutes
// Warmth a second by how well it's going (sitting on a log by it: half as much again)
export const FIRE_HEAT = { roaring: 10, burning: 8, low: 4, out: 0 };

// the roasting mini-game: doneness climbs from 0 while the marshmallow's over the flames; pull it out (E) in the
// golden window. Past `burnt` it catches fire.
export const ROAST = { golden: [0.56, 0.76], burnt: 0.9, secs: 7 };

// every fire: the outskirts camps first, then the bandit camps
export const FIRES = [
  ...CAMPS.map(([x, z, tents], i) => ({ id: i, x, z, kind: 'camp', tents, camp: i })),
  ...BANDIT_CAMPS.map(([x, z], i) => ({ id: CAMPS.length + i, x, z, kind: 'bandit', tents: 3, camp: i })),
];

export function fireState(until, now) {
  const left = until - now;
  if (left <= 0) return 'out';
  if (left < 3 * 60 * 1000) return 'low';
  if (left > 15 * 60 * 1000) return 'roaring';
  return 'burning';
}

const SEAT_ANGLES = [0.4, 2.4, 4.3];
export const SEAT_R = 2.6;
// the logs round the fire to sit on: where you sit, facing the fire
export function seatsOf(f) {
  return SEAT_ANGLES.map((a) => {
    const x = f.x + Math.cos(a) * SEAT_R;
    const z = f.z + Math.sin(a) * SEAT_R;
    return { x, z, a, ry: Math.atan2(f.x - x, f.z - z) };
  });
}

// the woodpile, between two of the seats
export function pileOf(f) {
  const a = 3.35;
  return { x: f.x + Math.cos(a) * 3.6, z: f.z + Math.sin(a) * 3.6, ry: a };
}

// the tents (each faces the fire) and their doors (the side toward the fire)
export function tentsOf(f) {
  const out = [];
  for (let k = 0; k < f.tents; k++) {
    const a = f.kind === 'bandit' ? 0.6 + (k * Math.PI * 2) / 3 + f.camp : 1.4 + (k * Math.PI * 2) / f.tents + f.camp;
    const r = f.kind === 'bandit' ? 7 : 6;
    const x = f.x + Math.cos(a) * r;
    const z = f.z + Math.sin(a) * r;
    const door = r - 1.4;
    out.push({ x, z, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), door: { x: f.x + Math.cos(a) * door, z: f.z + Math.sin(a) * door } });
  }
  return out;
}

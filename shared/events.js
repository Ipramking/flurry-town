// The world's clock (owner, 2026-11-22: "sync the day and night to real life ... to everyone's time"): one day in
// Flurry Town is a real day, on each player's own clock: if it's night where you are, it's night in your game. The
// sky, the HUD's clock and every mini-game's sky read your device's time zone; a town keeps the time zone of the
// players it was opened for (players are sent to a town in their own time zone), and its townsfolk keep that
// town's hours. No syncing needed. World events on it:
// - Aurora Hour: 10 to 11 every night. The aurora blazes and every job pays double.
// - Blizzard: twenty minutes from noon on roughly every third day. Whiteout and wind.
export const CYCLE_S = 86400; // a real day
export const AURORA = [22 / 24, 23 / 24];
export const BLIZZARD = [12 / 24, 12.34 / 24];

// this device's time zone, in hours ahead of UTC (in a browser; 0 on the server)
export const localZone = () => -new Date().getTimezoneOffset() / 60;
// a time zone someone sent us, kept sane (hours ahead of UTC, to the quarter hour)
export const cleanZone = (z) => (Number.isFinite(Number(z)) ? Math.round(Math.max(-12, Math.min(14, Number(z))) * 4) / 4 : 0);
const local = (ms, zone = 0) => ms / 1000 + zone * 3600;
// how far through the day it is (0 midnight, 0.5 noon) in a time zone
export const phaseAt = (ms, zone = 0) => (((local(ms, zone) % CYCLE_S) + CYCLE_S) % CYCLE_S) / CYCLE_S;
export const cycleAt = (ms, zone = 0) => Math.floor(local(ms, zone) / CYCLE_S);
const stormy = (cycle) => {
  let h = Math.imul(cycle ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h % 3 === 0;
};

export function eventsAt(ms, zone = 0) {
  const p = phaseAt(ms, zone);
  return {
    aurora: p >= AURORA[0] && p < AURORA[1],
    blizzard: stormy(cycleAt(ms, zone)) && p >= BLIZZARD[0] && p < BLIZZARD[1],
  };
}

// seconds until the next Aurora Hour starts (0 while it's on)
export function untilAurora(ms, zone = 0) {
  const p = phaseAt(ms, zone);
  if (p >= AURORA[0] && p < AURORA[1]) return 0;
  const d = p < AURORA[0] ? AURORA[0] - p : 1 - p + AURORA[0];
  return Math.round(d * CYCLE_S);
}

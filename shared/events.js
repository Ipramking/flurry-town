// The world's clock (owner, 2026-11-22: "sync the day and night to real life"): one day in Flurry Town is a real day,
// in the time zone ZONE_H hours from UTC. The sky, the townsfolk's routines, the HUD's clock and every mini-game's
// sky all read this, so every player and every room agrees without any syncing. World events on it:
// - Aurora Hour: 10 to 11 every night. The aurora blazes and every job pays double.
// - Blizzard: twenty minutes from noon on roughly every third day. Whiteout and wind.
export const CYCLE_S = 86400; // a real day
export const ZONE_H = 0; // the town's time zone, in hours from UTC
export const AURORA = [22 / 24, 23 / 24];
export const BLIZZARD = [12 / 24, 12.34 / 24];

const local = (ms) => ms / 1000 + ZONE_H * 3600;
export const phaseAt = (ms) => (((local(ms) % CYCLE_S) + CYCLE_S) % CYCLE_S) / CYCLE_S;
export const cycleAt = (ms) => Math.floor(local(ms) / CYCLE_S);
const stormy = (cycle) => {
  let h = Math.imul(cycle ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h % 3 === 0;
};

export function eventsAt(ms) {
  const p = phaseAt(ms);
  return {
    aurora: p >= AURORA[0] && p < AURORA[1],
    blizzard: stormy(cycleAt(ms)) && p >= BLIZZARD[0] && p < BLIZZARD[1],
  };
}

// seconds until the next Aurora Hour starts (0 while it's on)
export function untilAurora(ms) {
  const p = phaseAt(ms);
  if (p >= AURORA[0] && p < AURORA[1]) return 0;
  const d = p < AURORA[0] ? AURORA[0] - p : 1 - p + AURORA[0];
  return Math.round(d * CYCLE_S);
}

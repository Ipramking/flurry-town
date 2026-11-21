// World events on the shared 24-minute clock (the same maths as the sky), so every player and every room agrees
// without any syncing:
// - Aurora Hour: about 2 minutes in the deepest part of every night. The aurora blazes and golden Flakes fall.
// - Blizzard: about 2 minutes around midday on roughly every third day. Whiteout, wind, Flakes respawn fast.
export const CYCLE_S = 1440;
export const AURORA = [0.905, 0.988];
export const BLIZZARD = [0.4, 0.48];

export const phaseAt = (ms) => ((ms / 1000) % CYCLE_S) / CYCLE_S;
export const cycleAt = (ms) => Math.floor(ms / 1000 / CYCLE_S);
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

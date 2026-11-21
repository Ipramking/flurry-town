// Server-side knowledge of the town layout (must match client/src/game/world.js):
// a walk graph for bots (plaza ring + the four gate paths) and places where Flakes can appear.
// Coordinates are metres, x east, z south; gates at (0,-24) north, (24,0) east, (-24,0) west, (0,24) south.
export const WALK_RADIUS = 44;

const ring = [];
for (let k = 0; k < 8; k++) {
  const a = (k * Math.PI) / 4;
  ring.push([Math.cos(a) * 6, Math.sin(a) * 6]);
}
const AXES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]; // ring index 0, 2, 4, 6 point along these
export const WAYPOINTS = [...ring];
export const EDGES = ring.map((_, k) => [(k + 1) % 8, (k + 7) % 8]);
AXES.forEach(([dx, dz], i) => {
  let prev = i * 2;
  for (const r of [11, 15, 19]) {
    const idx = WAYPOINTS.length;
    WAYPOINTS.push([dx * r, dz * r]);
    EDGES.push([prev]);
    EDGES[prev].push(idx);
    prev = idx;
  }
});

export const FLAKE_SPOTS = [];
for (let k = 0; k < 12; k++) {
  const a = ((k + 0.5) * Math.PI * 2) / 12;
  for (const r of [4.8, 7.0]) FLAKE_SPOTS.push([Math.cos(a) * r, Math.sin(a) * r]);
}
for (const [dx, dz] of AXES) {
  for (const r of [11, 13.5, 16, 18.5]) {
    for (const off of [-1.2, 1.2]) FLAKE_SPOTS.push([dx * r - dz * off, dz * r + dx * off]);
  }
}

export const BOT_NAMES = ['Frosty', 'Mochi', 'Pebble', 'Juniper', 'Sleet', 'Biscuit'];
export const FURS = ['eef3fa', 'e8761c', '8657da', '1da78c', 'e58bd3', '38bdf8', 'f4c84a', '5c6c88'];
export const ACCS = ['headset', 'bandana', 'halo', 'jersey'];
export const EMOTES = ['wave', 'cheer', 'dance', 'sit', 'talk'];
export const ANIMS = new Set(['idle', 'walk', 'run', 'jump', 'wave', 'cheer', 'dance', 'sit', 'throw', 'board', 'talk', 'slide', 'hit', 'grab']);

// lamp posts beside each gate path (world.js: 12.5 m and 19 m out, 2.5 m either side)
export const LAMP_SPOTS = [];
for (const [dx, dz] of AXES) {
  for (const t of [12.5, 19]) for (const s of [-1, 1]) LAMP_SPOTS.push([dx * t - dz * s * 2.5, dz * t + dx * s * 2.5]);
}

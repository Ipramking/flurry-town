// Vehicles (Phase 2): snowmobiles and sleds parked round the open world. Shared so the server knows who's riding
// what and where each was left, and the client can draw them all.
export const KINDS = {
  snowmobile: { name: 'snowmobile', max: 19, reverse: 4, seat: 0.95 },
  sled: { name: 'sled', max: 24, reverse: 0, seat: 0.32 },
};

// where they start, [id, kind, x, z, ry]: on Flurry Village's main roads (pointing out of town), just outside the
// east gate, and sleds up the slopes of Mount Frosty past the north gate
export const SPAWNS = [
  [1, 'snowmobile', 60, -2.6, Math.PI / 2],
  [2, 'snowmobile', -60, 2.6, -Math.PI / 2],
  [3, 'snowmobile', 125, 3, Math.PI / 2],
  [4, 'snowmobile', -2.6, 60, 0],
  [5, 'snowmobile', -2.4, -66, Math.PI],
  [6, 'snowmobile', 2.4, -64, Math.PI],
  [7, 'sled', -3, -58, Math.PI],
  [8, 'sled', 3, -58, Math.PI],
  [9, 'sled', -6, -121, 0.2],
  [10, 'sled', 12, -140, -0.1],
  [11, 'sled', -14, -150, 0.3],
].map(([id, kind, x, z, ry]) => ({ id, kind, x, z, ry }));

export const MOUNT_RANGE = 3.2; // how close you need to be to hop on

// Vehicles (Phase 2): snowmobiles and sleds parked round the open world. Shared so the server knows who's riding
// what and where each was left, and the client can draw them all.
export const KINDS = {
  snowmobile: { name: 'snowmobile', max: 19, reverse: 4, seat: 0.95 },
  sled: { name: 'sled', max: 24, reverse: 0, seat: 0.32 },
};

// where they start, [id, kind, x, z, ry]: Old Town's edge, Igloo Hills, Market Row, the foot of Mount Frosty,
// and sleds up the slopes
export const SPAWNS = [
  [1, 'snowmobile', 41, 7, -1.4],
  [2, 'snowmobile', 44, -6, -1.2],
  [3, 'snowmobile', 98, 10, 1.6],
  [4, 'snowmobile', -55, 7, 1.5],
  [5, 'snowmobile', -6, -66, 3.1],
  [6, 'snowmobile', 7, -64, 3.0],
  [7, 'sled', -3, -58, 0],
  [8, 'sled', 3, -58, 0],
  [9, 'sled', -9, -112, 0.2],
  [10, 'sled', 12, -140, -0.1],
  [11, 'sled', -14, -150, 0.3],
].map(([id, kind, x, z, ry]) => ({ id, kind, x, z, ry }));

export const MOUNT_RANGE = 3.2; // how close you need to be to hop on

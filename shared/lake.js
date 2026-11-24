// The Frozen Lake's rink (GTA pass, lane N): Frostbite Rink on the lake's east half, the stands on the east shore,
// the judges' table, the scoreboard, the floodlights, the skate rental hut and the cocoa cart. Shared by the client
// (what's built) and the server (where skating counts, and where foes may never go).
// (No imports from worldmap.js: it takes the pads for the shore buildings from here.)
export const LAKE_AT = { x: 115, z: 150, r: 58 }; // (as shared/worldmap.js LAKE)

// the rink: an oval, a across (x) and b along (z), its long way north to south
export const RINK = { x: 135, z: 152, a: 15, b: 30 };
// is (x, z) on the rink's ice (inside its boards)?
export const onRink = (x, z, pad = 0) => ((x - RINK.x) / (RINK.a + pad)) ** 2 + ((z - RINK.z) / (RINK.b + pad)) ** 2 < 1;
// the gaps in the boards (you skate in and out here): west, towards the village, and east, by the stands
export const RINK_GATES = [
  { x: RINK.x - RINK.a, z: RINK.z, half: 1.8 },
  { x: RINK.x + RINK.a, z: RINK.z, half: 1.8 },
];

// on the east shore, facing the rink: the stands, the judges, the scoreboard, the rental hut, the cocoa cart
export const STANDS = { x: 192, z: 152, ry: -Math.PI / 2, w: 24, rows: 4 };
export const JUDGES = { x: 158, z: 163, ry: -Math.PI / 2 }; // their table, on the ice by the rink's east gate (not in its way)
export const SCOREBOARD = { x: 135, z: 114, ry: 0 }; // over the rink's north end
export const RENTAL = { x: 182, z: 126, ry: -Math.PI / 2 }; // skates by the hour
export const COCOA_CART = { x: 181, z: 180, ry: -Math.PI / 2 };
export const FLOODLIGHTS = [
  [RINK.x - RINK.a - 4, RINK.z - RINK.b + 4],
  [RINK.x + RINK.a + 4, RINK.z - RINK.b + 4],
  [RINK.x - RINK.a - 4, RINK.z + RINK.b - 4],
  [RINK.x + RINK.a + 4, RINK.z + RINK.b - 4],
];

// where the rink's staff work (lane N2): [x, z, facing]. The yetis walk over from the inn each morning; the three
// judges (snowmen) sit behind their table
export const RINK_POSTS = {
  coach: [RINK.x - RINK.a - 4, RINK.z + 4, Math.PI / 2], // Coach Glide, on the ice by the west gate
  manager: [RINK.x + 6, SCOREBOARD.z - 4, 0], // Manager Blades, under the scoreboard
  dj: [STANDS.x - 6, STANDS.z - 14, -Math.PI / 2], // DJ Drift, by the stands
  cocoa: [COCOA_CART.x - 2.5, COCOA_CART.z, -Math.PI / 2], // Mugsy, at the cocoa cart
};
export const JUDGE_SEATS = [-1.3, 0, 1.3].map((dz) => [JUDGES.x + 1.3, JUDGES.z + dz, -Math.PI / 2]);

// the shore buildings sit on level pads (lane A): [x, z, radius]
export const LAKE_PADS = [
  [STANDS.x + 1, STANDS.z, 11],
  [RENTAL.x, RENTAL.z, 5],
  [COCOA_CART.x, COCOA_CART.z, 4],
];

// foes never come onto the lake, or this close to its shore (and never chase you there)
export const LAKE_SAFE = LAKE_AT.r + 14;
export const nearLake = (x, z) => Math.hypot(x - LAKE_AT.x, z - LAKE_AT.z) < LAKE_SAFE;

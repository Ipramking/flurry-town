// Things to find (lane F5): 50 Golden Flakes hidden round the valley, 20 stunt ramps to jump a ride off, and 10
// photo spots with a view. Each pays once, ever (the server checks you were really there: server/src/finds.js), and
// the Golden Flakes count up to three things money can't buy (UNLOCKS). The spots were placed once by a script,
// clear of every building and tree, and are kept here as fixed data.

// the Golden Flakes: [x, z]
export const GOLDEN = [
  [6.7, -67.1],
  [-9.4, -43],
  [37.9, -64.3],
  [-54.4, 53.4],
  [76.4, -4.9],
  [16.2, -22.2],
  [63.4, -44.3],
  [30.3, -79.7],
  [91.8, -31.8],
  [-76.2, 1.3],
  [-47.4, 80.7],
  [-21.5, 77.1],
  [-101.7, 155.9],
  [-82.7, 136],
  [-126, -105.7],
  [-205.1, -65.6],
  [-188.3, -39.1],
  [-132.9, 36.5],
  [-155.7, -122.9],
  [-162.4, 35.8],
  [-92.3, -150.7],
  [-182.4, 1.6],
  [70.2, -128.5],
  [-155.4, -145.3],
  [-48.5, -160],
  [127.8, -53.2],
  [-27.5, -121.1],
  [-48.5, -289],
  [-26.4, -301],
  [26.8, -131],
  [-10.6, -112.2],
  [-1, -291.7],
  [-9.3, -132.4],
  [10, -112.2],
  [112.6, 88.8],
  [149.4, 111],
  [158.6, 186.1],
  [75.5, 106.1],
  [60.4, 157.1],
  [130.9, 210.8],
  [122.4, 178.9],
  [-176.7, 67.8],
  [-251, 25.3],
  [222.3, 7.4],
  [51, 270],
  [81.5, -167.9],
  [404.7, -2],
  [-354.3, 420.9],
  [-403.7, 254],
  [14, 424.9],
];

// the stunt ramps: a wedge LEN long and W wide that rises H toward ry (the way you ride up it), a clear run-up behind
// it and a clear landing in front
export const RAMP = { LEN: 9, W: 4.5, H: 2.2 };
export const JUMPS = [
  { x: 133.3, z: 11.5, ry: 1.63 },
  { x: 15.3, z: 124.5, ry: 0.927 },
  { x: -135.6, z: -8.8, ry: 5.402 },
  { x: -118.7, z: 59.4, ry: 0.067 },
  { x: -114.8, z: 129.9, ry: 2.569 },
  { x: -169.3, z: -54.3, ry: 3.085 },
  { x: -145.2, z: -99.9, ry: 2.034 },
  { x: 170.5, z: -43.5, ry: 1.204 },
  { x: 41.5, z: 194.6, ry: 4.742 },
  { x: 129.7, z: -86, ry: 4.979 },
  { x: -260.8, z: 54.4, ry: 0.571 },
  { x: -6.8, z: 165.2, ry: 4.117 },
  { x: 192.9, z: -144.5, ry: 0.648 },
  { x: -33.6, z: 207.5, ry: 1.822 },
  { x: -150.4, z: 172.4, ry: 3.135 },
  { x: 192.2, z: 188.3, ry: 1.329 },
  { x: 73.3, z: 228.5, ry: 4.927 },
  { x: -124.9, z: 218.8, ry: 1.291 },
  { x: 211.5, z: 26.5, ry: 3.549 },
  { x: -260.4, z: -128.2, ry: 5.856 },
];

// along and across a ramp: t from -LEN/2 (its foot) to LEN/2 (its lip), w from -W/2 to W/2
export function onRamp(r, x, z) {
  const dx = x - r.x;
  const dz = z - r.z;
  const s = Math.sin(r.ry);
  const c = Math.cos(r.ry);
  return { t: dx * s + dz * c, w: dx * c - dz * s };
}

// how high the ramp under a spot lifts the ground there (0 off every ramp)
export function rampAt(x, z) {
  for (const r of JUMPS) {
    if (Math.abs(x - r.x) > RAMP.LEN || Math.abs(z - r.z) > RAMP.LEN) continue;
    const { t, w } = onRamp(r, x, z);
    if (Math.abs(w) <= RAMP.W / 2 && Math.abs(t) <= RAMP.LEN / 2) return (RAMP.H * (t + RAMP.LEN / 2)) / RAMP.LEN;
  }
  return 0;
}

// a jump counts if you leave the lip riding and come down in front of it, LAND_MIN to LAND_MAX on, not far to the side
export const LAND_MIN = 4;
export const LAND_MAX = 45;
export const LAND_SIDE = 10;
export const JUMP_AIR = 0.45; // seconds in the air at least

// the photo spots: stand within PHOTO_REACH of one and take a photo facing its view
export const PHOTOS = [
  { x: -60, z: -96, look: [0, -293], label: "Mount Frosty from the valley" },
  { x: -8, z: -281, look: [0, 0], label: "The view from the summit" },
  { x: 50, z: 128, look: [115, 150], label: "The Frozen Lake" },
  { x: 178, z: 152, look: [135, 152], label: "Frostbite Rink" },
  { x: -46, z: -108, look: [-30, -289], label: "The chairlift going up" },
  { x: 0, z: 396, look: [0, 0], label: "Flurry Town from the sea ice" },
  { x: 140, z: -8, look: [175, -20], label: "The igloos on the Ridge" },
  { x: -196, z: -46, look: [-212, -62], label: "Old Moss's cabin" },
  { x: 16, z: 34, look: [0, 0], label: "The heart of the village" },
  { x: 138, z: -128, look: [160, -145], label: "The Brute's cave (from a safe distance)" },
];
export const PHOTO_REACH = 9;
export const FLAKE_REACH = 2.6;

// what each find pays, once
export const FIND_PAY = { flake: 3, jump: 6, photo: 5 };
export const FIND_COUNT = { flake: GOLDEN.length, jump: JUMPS.length, photo: PHOTOS.length };

// what finding the Golden Flakes unlocks (never sold: shared/shop.js and shared/cosmetics.js mark them)
export const UNLOCKS = [
  { at: 10, sku: 'paint:Starlight', name: 'Starlight paint', blurb: 'for your snowmobile' },
  { at: 25, sku: 'fur:e8c05a', name: 'Gilded fur', blurb: 'in the wardrobe' },
  { at: 50, sku: 'style:goldsled', name: 'the golden sled', blurb: 'your sled, gilded' },
];
export const unlocksAt = (n) => UNLOCKS.filter((u) => u.at <= n);

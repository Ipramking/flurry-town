// The Powder Garage's stock (R5): boards, skis, sleds and snowmobiles bought with Flakes, and paint jobs for your
// snowmobile. Shared by the client (the shop's shelves) and the server (prices, who owns what). Homes are sold by
// Igloo Estates (shared/village.js: PLOTS and PLOT_SIZES). Flakes come only from work: jobs, missions, finishing
// games and, later, loot from the Wilds. Gear stays in the game's own records for now; outfits
// are the ones minted to your wallet (shared/cosmetics.js).
export const GEAR = [
  { sku: 'gear:board-plank', kind: 'board', name: 'Plank', blurb: 'A starter snowboard. Forgiving and slow.', price: 150, speed: 0.92, grip: 1.0, color: 'Wood' },
  { sku: 'gear:board-all', kind: 'board', name: 'All-mountain board', blurb: 'Quicker, and it holds an edge.', price: 450, speed: 1.0, grip: 1.1, color: 'Teal' },
  { sku: 'gear:board-pro', kind: 'board', name: 'Pro board', blurb: 'The fastest board in the shop. Grips like glue.', price: 900, speed: 1.08, grip: 1.25, color: 'Purple' },
  { sku: 'gear:skis', kind: 'skis', name: 'Skis', blurb: 'Two planks and two poles. Great on the steep stuff.', price: 300, speed: 1.02, grip: 1.15, color: 'Red' },
  { sku: 'gear:sled', kind: 'sled', name: 'Wooden sled', blurb: 'Your own toboggan, waiting outside your door.', price: 120 },
  { sku: 'gear:snowmobile', kind: 'snowmobile', name: 'Snowmobile', blurb: 'Your own snowmobile, parked at your door. A big one.', price: 1500 },
  // sold at the Snow Patrol post (shared/health.js COUNTERS): soaks up half of every hit until it wears through
  { sku: 'gear:vest', kind: 'vest', name: 'Padded vest', blurb: 'Patrol-issue padding: soaks up half of every hit until it wears through.', price: 120 },
  // sold at the Summit Shop (lane L4): launch from the ramp on the crest whenever you like (or rent one by the hour)
  { sku: 'gear:glider', kind: 'glider', name: 'Glider', blurb: 'A cloth wing of your own: fly off Mount Frosty whenever you like.', price: 400 },
  // scuffle gear (lane G: shared/gear.js), on the gear wheel (Tab)
  { sku: 'gear:slingshot', kind: 'slingshot', name: 'Snowball slingshot', blurb: 'Snowballs twice as far, and faster. Uses your snowballs.', price: 220, color: 'Wood' },
  { sku: 'gear:shovel', kind: 'shovel', name: 'Shovel', blurb: 'A good swing: a big knock back. Clears a path too.', price: 160, color: 'Red' },
  { sku: 'gear:boomerang', kind: 'boomerang', name: 'Ice boomerang', blurb: 'Hits on the way out and on the way back.', price: 300, color: 'Ice' },
];

// paint jobs for your own snowmobile (the first one comes with it)
export const PAINT_JOBS = ['Red', 'Jersey', 'Gold', 'Teal', 'Orange', 'Purple'].map((c, i) => ({
  sku: `paint:${c}`,
  kind: 'paint',
  color: c,
  name: { Red: 'Fire red', Jersey: 'Ocean blue', Gold: 'Gold', Teal: 'Pine green', Orange: 'Sunset orange', Purple: 'Aurora purple' }[c],
  price: i === 0 ? 0 : 60,
})).concat(
  // found, never sold (lane F5): ten Golden Flakes
  { sku: 'paint:Starlight', kind: 'paint', color: 'Starlight', name: 'Starlight', price: 1, unlock: 10 },
);

// styles found, never sold (lane F5): all fifty Golden Flakes gild your sled
export const STYLES = [{ sku: 'style:goldsled', kind: 'style', name: 'Golden sled', blurb: 'Your sled, gilded: for finding all 50 Golden Flakes.', price: 1, unlock: 50 }];

export const SHOP_SKU = Object.fromEntries([...GEAR, ...PAINT_JOBS, ...STYLES].map((g) => [g.sku, g]));
export const ownsKind = (owned, kind) => [...owned].some((s) => SHOP_SKU[s]?.kind === kind);

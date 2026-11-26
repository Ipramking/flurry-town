// The wardrobe catalogue, shared by the client (shop UI), the server (prices, ownership checks) and the
// publish script (stocks the on-chain Shop). Free looks need no purchase; the rest cost Flakes and are minted as
// Cosmetic objects in the buyer's own wallet. Accessories sit in slots (head, eyes, ears, neck, body, back, halo):
// one per slot, so a beanie, shades and a scarf go together but two hats don't.
export const CATALOG = [
  { sku: 'fur:eef3fa', kind: 'fur', item: 'eef3fa', name: 'Snow fur', price: 0, rarity: 0 },
  { sku: 'fur:e8761c', kind: 'fur', item: 'e8761c', name: 'Ember fur', price: 0, rarity: 0 },
  { sku: 'fur:8657da', kind: 'fur', item: '8657da', name: 'Aurora fur', price: 0, rarity: 0 },
  { sku: 'fur:1da78c', kind: 'fur', item: '1da78c', name: 'Pine fur', price: 0, rarity: 0 },
  { sku: 'fur:e58bd3', kind: 'fur', item: 'e58bd3', name: 'Blossom fur', price: 30, rarity: 1 },
  { sku: 'fur:38bdf8', kind: 'fur', item: '38bdf8', name: 'Glacier fur', price: 30, rarity: 1 },
  { sku: 'fur:5c6c88', kind: 'fur', item: '5c6c88', name: 'Slate fur', price: 30, rarity: 1 },
  { sku: 'fur:f4c84a', kind: 'fur', item: 'f4c84a', name: 'Golden fur', price: 80, rarity: 2 },
  // found, never sold (lane F5): twenty-five Golden Flakes
  { sku: 'fur:e8c05a', kind: 'fur', item: 'e8c05a', name: 'Gilded fur', price: 1, rarity: 3, unlock: 25 },
  { sku: 'acc:headset', kind: 'acc', item: 'headset', slot: 'ears', name: 'Lo-fi headset', price: 0, rarity: 0 },
  { sku: 'acc:bandana', kind: 'acc', item: 'bandana', slot: 'head', name: 'Red bandana', price: 0, rarity: 0 },
  // new with the code-built yeti (2026-11-22): free to wear for now; the outfit shop prices them later
  { sku: 'acc:beanie', kind: 'acc', item: 'beanie', slot: 'head', name: 'Knit beanie', price: 0, rarity: 0 },
  { sku: 'acc:scarf', kind: 'acc', item: 'scarf', slot: 'neck', name: 'Long scarf', price: 0, rarity: 0 },
  { sku: 'acc:goggles', kind: 'acc', item: 'goggles', slot: 'eyes', name: 'Snow goggles', price: 0, rarity: 0 },
  { sku: 'acc:shades', kind: 'acc', item: 'shades', slot: 'eyes', name: 'Cool shades', price: 0, rarity: 0 },
  { sku: 'acc:earmuffs', kind: 'acc', item: 'earmuffs', slot: 'ears', name: 'Fluffy earmuffs', price: 0, rarity: 0 },
  { sku: 'acc:backpack', kind: 'acc', item: 'backpack', slot: 'back', name: "Explorer's backpack", price: 0, rarity: 0 },
  { sku: 'acc:jersey', kind: 'acc', item: 'jersey', slot: 'body', name: 'LOFI jersey', price: 40, rarity: 2 },
  { sku: 'acc:halo', kind: 'acc', item: 'halo', slot: 'halo', name: 'Halo', price: 60, rarity: 3 },
];
export const SKU = Object.fromEntries(CATALOG.map((c) => [c.sku, c]));
export const isFree = (kind, item) => (SKU[`${kind}:${item}`]?.price ?? 1) === 0;
export const slotOf = (item) => SKU[`acc:${item}`]?.slot ?? item;

// put an accessory on: it replaces whatever was in the same slot
export function wearWith(acc, item) {
  return [...acc.filter((a) => slotOf(a) !== slotOf(item)), item];
}

// keep only what this player may wear: free looks plus what they own
export function allowedLook(fur, acc, owned = new Set()) {
  const ok = (kind, item) => isFree(kind, item) || owned.has(`${kind}:${item}`);
  return {
    fur: SKU[`fur:${fur}`] && ok('fur', fur) ? fur : 'eef3fa',
    acc: (Array.isArray(acc) ? acc : []).filter((a) => SKU[`acc:${a}`] && ok('acc', a)).reduce(wearWith, []),
  };
}

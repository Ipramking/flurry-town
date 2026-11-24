// Health (GTA pass, lane C). Health (0 to 100) is the knockout meter. At 0 you're knocked out and wake at the Warm-up
// Clinic, or by your campfire (shared/camps.js). Warmth (shared/wilds.js) is the cold: it drains out past the fence,
// and at 0 it takes Health. Padding (a padded vest from the Snow Patrol post) soaks up half of every hit until it wears
// through. Shared by the server (which keeps them) and the client (which shows them).

export const HP_MAX = 100;
export const PAD_MAX = 100;
// on its own, Health creeps back up after a while without a hit, but only to 60 (food, the clinic or a sleep do the rest)
export const REGEN_TO = 60;
export const REGEN_AFTER_MS = 8000;
// Warmth lost a second out past the fence (Toasty halves it); Health lost a second once Warmth is gone
export const COLD = { day: 0.15, night: 0.35, storm: 0.8, freeze: 1 };
// a fall from higher than this hurts (m)
export const FALL_SAFE = 4;

// what the counters sell. Spent Flakes never come back (the Flakes rule: earned by work, spent on things)
export const COUNTERS = {
  cafe: {
    name: 'Cocoa Cafe',
    keeper: 'Biscuit',
    line: 'Something warm? It all helps when the cold bites.',
    items: {
      cocoa: { name: 'Hot cocoa', price: 4, hp: 10, warmth: 30 },
      bun: { name: 'Cinnamon bun', price: 3, hp: 15 },
      soup: { name: 'Hot soup', price: 8, hp: 40, warmth: 10 },
      stew: { name: 'Fish stew', price: 14, hp: 60, warmth: 15 },
    },
  },
  clinic: {
    name: 'Warm-up Clinic',
    keeper: 'Doc Cozy',
    line: "Hmm, let me see. A bit battered? I'll have you right in no time.",
    items: {
      // full Health and Warmth; if you can't pay, Doc Cozy does it anyway (nobody's left hurt)
      patch: { name: 'Patch me up', price: 15, hp: HP_MAX, warmth: 100, kind: true },
    },
  },
  patrol: {
    name: 'Snow Patrol',
    keeper: 'Chief Hailey',
    line: 'Heading out past the fence? Patrol-issue padding takes the sting out of it.',
    items: {
      vest: { name: 'Padded vest', price: 120, sku: 'gear:vest', note: 'soaks up half of every hit' },
      mend: { name: 'Mend my vest', price: 20, pad: PAD_MAX, needs: 'gear:vest' },
    },
  },
  // Mount Frosty (lane L3): the Ski Lodge's café and rental desk, and the Summit Shop at the top. Rentals last a
  // while (ms); wax makes your board a little quicker for the rest of the day
  lodge: {
    name: 'Lodge café',
    keeper: 'Chef Fondue',
    line: 'Ooh la la, a hungry skier! Fondue? Soup? Something to warm the toes?',
    items: {
      cocoa: { name: 'Hot cocoa', price: 4, hp: 10, warmth: 30 },
      pancakes: { name: 'Stack of pancakes', price: 5, hp: 25 },
      fondue: { name: 'Cheese fondue', price: 10, hp: 50, warmth: 20 },
      chili: { name: 'Mountain chili', price: 14, hp: 70, warmth: 25 },
    },
  },
  rental: {
    name: 'Rental desk',
    keeper: 'Penny',
    line: 'Boards, skis and gliders, by the hour. What are we riding today?',
    items: {
      board: { name: 'Rent a pro board', price: 8, rent: 'gear:board-pro', ms: 60 * 60000, note: 'an hour' },
      skis: { name: 'Rent skis', price: 6, rent: 'gear:skis', ms: 60 * 60000, note: 'an hour' },
      glider: { name: 'Rent a glider', price: 10, rent: 'glider', ms: 30 * 60000, note: 'half an hour' },
    },
  },
  summit: {
    name: 'Summit Shop',
    keeper: 'Peaks',
    line: 'Welcome to the top! Cocoa, snacks, wax for your board, and gliders for the brave.',
    items: {
      cocoa: { name: 'Hot cocoa', price: 5, hp: 10, warmth: 30 },
      trailmix: { name: 'Trail mix', price: 4, hp: 20 },
      wax: { name: 'Board wax', price: 12, wax: true, ms: 4 * 3600000, note: 'a little quicker on the runs for four hours' },
      glider: { name: 'Rent a glider', price: 10, rent: 'glider', ms: 30 * 60000, note: 'half an hour' },
      own: { name: 'A glider of your own', price: 400, sku: 'gear:glider', note: 'fly whenever you like' },
    },
  },
};

// how a counter item reads in the menu
export function itemLabel(it) {
  const bits = [];
  if (it.hp) bits.push(it.hp >= HP_MAX ? 'full Health' : `+${it.hp} Health`);
  if (it.warmth) bits.push(it.warmth >= 100 ? 'full Warmth' : `+${it.warmth} Warmth`);
  if (it.pad) bits.push('padding like new');
  if (it.note) bits.push(it.note);
  return `${it.name} (${bits.join(', ')}) · ${it.price} Flakes`;
}

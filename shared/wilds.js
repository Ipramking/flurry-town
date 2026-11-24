// The Wilds (R8): out past the fence and the Outskirts it gets wild, GTA-style but cartoon. The Grumble Gang's
// bandits at their tent camps, wolf packs in the Pine Woods (at night), gangs of rogue snowmen out on the snowfields,
// and a rogue yeti brute in a cave on the mountain's east end. They come for you when you're close, and throw
// snowballs, bite or slam. Shared by the server (which runs them) and the client (which draws them and their camps).
//
// Warmth is your health: their hits chill you, and fires, being indoors or back in the village warm you up. At zero
// you're knocked out and wake at the Warm-up Clinic (the doctor's fee: 15 Flakes; bandits pinch a few more).
// No blood, no death: a beaten one gets dizzy stars, then puffs into snow (wolves run off yelping) and leaves a loot
// bag you search with E. Clear a bandit camp and its chest opens. They're all back a few minutes later.

// what each kind is like. speed m/s, sight and leash m (how far from home they'll chase), cooldown s
export const FOES = {
  bandit: { name: 'Grumble Gang bandit', hp: 2, speed: 3.6, sight: 16, leash: 42, attack: 'throw', range: 12, cooldown: 2.6, damage: 8, fur: '5c6c88', acc: ['bandana'] },
  rogue: { name: 'Rogue snowman', hp: 2, speed: 2.4, sight: 14, leash: 32, attack: 'throw', range: 10, cooldown: 3, damage: 6, hat: 'tophat', scarf: '2c3752' },
  wolf: { name: 'Wolf', hp: 2, speed: 6.2, sight: 20, leash: 46, attack: 'bite', range: 1.9, cooldown: 1.5, damage: 7, night: true },
  brute: { name: 'Rogue yeti', hp: 8, speed: 3.2, sight: 16, leash: 30, attack: 'slam', range: 2.5, cooldown: 2.2, damage: 18, fur: '2c3752', acc: ['shades'], scale: 1.45 },
};

// where they live: [x, z]. All about 250 m out: the world ends at 300 (shared/worldmap.js BOUND), and they need room
// to chase you about
export const BANDIT_CAMPS = [[-214, 140], [226, -112], [250, 175]]; // (the third was 14 m off the Frozen Lake's shore: lane N moved it east)
export const WOLF_DENS = [[-205, -140], [-250, -8]];
export const ROGUE_FIELDS = [[236, 70], [-90, 235]];
// the rogue yeti's cave is dug into the mountain's east hillside (a 27° slope: the flank further up is a cliff), its
// mouth looking down the hill (east-south-east)
export const BRUTE_CAVE = [[160, -145]];
export const CAVE_FACING = 1.2;

// everyone out there: { id, kind, home: [x, z], camp (a bandit camp's index) }
export const SPAWNS = (() => {
  const out = [];
  let id = 4000;
  const group = (spots, kind, n, campOf = false) =>
    spots.forEach(([x, z], c) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + c;
        out.push({ id: id++, kind, home: [x + Math.cos(a) * 4, z + Math.sin(a) * 4], camp: campOf ? c : null, slot: k });
      }
    });
  group(BANDIT_CAMPS, 'bandit', 3, true);
  group(WOLF_DENS, 'wolf', 3);
  group(ROGUE_FIELDS, 'rogue', 3);
  group(BRUTE_CAVE, 'brute', 1);
  return out;
})();

// what they drop: Flakes [min, max] and items [name, chance]
export const LOOT = {
  bandit: { flakes: [8, 18], items: [['map scrap', 0.15]] },
  rogue: { flakes: [2, 6], items: [['coal', 0.8], ['carrot', 0.45], ['snowman hat', 0.1]] },
  wolf: { flakes: [3, 7], items: [['wolf tuft', 0.9], ['fur scrap', 0.35]] },
  brute: { flakes: [30, 50], items: [['yeti tooth', 1], ['map scrap', 0.5]] },
  chest: { flakes: [40, 80], items: [['map scrap', 0.6], ['fur scrap', 0.5]] },
};

export const WARM_MAX = 100;
export const CLINIC_FEE = 15;
export const BANDIT_PINCH = 10; // more Flakes when it was a bandit that got you
export const RESPAWN_MS = 3 * 60 * 1000;
export const SAFE_R = 116; // they never come this close to the middle of the village (the fence is at 110)

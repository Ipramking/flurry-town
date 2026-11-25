// The townsfolk: who they are, where they stand, how they talk, and the little jobs they hand out.
// Pure data and functions (no I/O) so lines and missions can be tested without a server.
// Standing (how an NPC feels about a player) comes from the Ledger; long memories come from Engram (memory.js).
import { FLAKE_SPOTS, LAMP_SPOTS } from './townmap.js';
import { POSTS } from '../../shared/mountain.js';
import { JUDGE_SEATS } from '../../shared/lake.js';
import { TOWNSFOLK, PLACES } from '../../shared/townsfolk.js';

// Yetis wander the town (they were the bots); snowmen stay at their posts. `at` = [x, z, facing].
export const NPCS = [
  { key: 'frosty', name: 'Frosty', kind: 'yeti', role: 'lost & found', about: "I lose things. Lots of things.", tic: 'Oh!', jobs: ['lost'], voice: 'cheerful and scatterbrained, always losing mittens' },
  { key: 'mochi', name: 'Mochi', kind: 'yeti', role: 'baker', about: "I bake the best snow buns in town.", tic: 'Oh, sweetie!', jobs: ['cocoa'], voice: 'warm and motherly, talks about baking' },
  { key: 'pebble', name: 'Pebble', kind: 'yeti', role: 'Games Hall host', about: "I'm going to be a champion one day!", tic: 'Whoa!', jobs: ['dash'], voice: 'an excitable little yeti who idolises the top scorers' },
  { key: 'juniper', name: 'Juniper', kind: 'yeti', role: 'forest keeper', about: "I look after the forest.", tic: 'Mm.', jobs: ['lost'], voice: 'calm and poetic, loves the trees and the aurora' },
  { key: 'sleet', name: 'Sleet', kind: 'yeti', role: 'grump', about: "I complain. Professionally.", tic: 'Hmph.', jobs: ['cocoa'], voice: 'dry and sarcastic but secretly kind' },
  { key: 'biscuit', name: 'Biscuit', kind: 'yeti', role: 'gossip', about: "I know everyone's business. Everyone's.", tic: 'Psst!', jobs: ['lost'], voice: "nosy, knows everyone's business" },
  // new in Flurry Village (R4): the shopkeepers, the Snow Patrol, the mayor, the doctor, the post, and three who
  // live out past the fence
  { key: 'nana', name: 'Nana Quilt', kind: 'yeti', fur: 'e58bd3', acc: ['scarf'], role: 'innkeeper', about: 'I keep the Snowdrift Inn warm for visitors.', tic: 'Oh, dearie.', jobs: ['cocoa'], voice: 'a cosy grandmother who fusses over every guest' },
  { key: 'doc', name: 'Doc Cozy', kind: 'yeti', fur: 'eef3fa', acc: ['goggles'], role: 'doctor', about: 'I patch up yetis who get too cold.', tic: 'Hmm, let me see.', jobs: ['lost'], voice: 'gentle and precise, prescribes hot cocoa for everything' },
  { key: 'postie', name: 'Postie', kind: 'yeti', fur: '38bdf8', acc: ['backpack'], role: 'post office', about: 'Letters, parcels, gossip: I deliver it all.', tic: 'Special delivery!', jobs: ['lost'], voice: 'brisk and cheerful, always in a hurry' },
  { key: 'mayor', name: 'Mayor Plume', kind: 'yeti', fur: 'f4c84a', acc: ['beanie'], role: 'mayor', about: 'I run Flurry Village. Mostly from my armchair.', tic: 'Ahem!', jobs: ['lanterns'], voice: 'grand and a little vain, loves a speech' },
  { key: 'hailey', name: 'Chief Hailey', kind: 'yeti', fur: '5c6c88', acc: ['shades'], role: 'Snow Patrol chief', about: 'I keep the peace in Flurry Village.', tic: 'Stay frosty.', jobs: ['lost'], voice: 'firm but fair, a stickler for the rules' },
  { key: 'brr', name: 'Officer Brr', kind: 'yeti', fur: '8657da', acc: ['earmuffs'], role: 'Snow Patrol (night beat)', about: 'Night beat. Somebody has to.', tic: 'Brrr.', jobs: ['lanterns'], voice: 'sleepy and dutiful, loves the quiet of the night' },
  { key: 'velvet', name: 'Velvet', kind: 'yeti', fur: 'e8761c', acc: ['scarf'], role: 'outfit shop', about: 'Fashion is just fur with ambition, darling.', tic: 'Darling!', jobs: ['lost'], voice: 'dramatic and stylish, compliments everyone' },
  { key: 'sprocket', name: 'Sprocket', kind: 'yeti', fur: '1da78c', acc: ['goggles'], role: 'Powder Garage', about: 'If it slides, I can fix it.', tic: 'Vroom!', jobs: ['dash'], voice: 'an energetic mechanic who loves speed' },
  { key: 'mortimer', name: 'Mortimer', kind: 'yeti', fur: '5c6c88', acc: ['bandana'], role: 'Igloo Estates', about: 'Every yeti deserves an igloo. For a price.', tic: 'Splendid!', jobs: ['lost'], voice: 'a smooth estate agent who loves a good deal' },
  { key: 'gill', name: 'Gill', kind: 'yeti', fur: '38bdf8', acc: ['beanie'], role: 'fishmonger', about: 'Freshest fish on the Frozen Lake.', tic: 'Fresh!', jobs: ['cocoa'], voice: 'salty and funny, tells tall fishing tales' },
  { key: 'tundra', name: 'Tundra', kind: 'yeti', fur: '5c6c88', acc: ['backpack'], role: 'trapper (Campfire Flats)', about: 'I live out past the fence. Quieter there.', tic: 'Hm.', jobs: ['lost'], voice: 'gruff and short-spoken, knows the wilds' },
  { key: 'moss', name: 'Old Moss', kind: 'yeti', fur: '1da78c', acc: [], role: 'hermit (Pine Woods)', about: 'The woods talk, if you listen.', tic: 'Shh.', jobs: ['lost'], voice: 'a mysterious old hermit who speaks in riddles' },
  { key: 'fern', name: 'Ranger Fern', kind: 'yeti', fur: '1da78c', acc: ['earmuffs'], role: 'ranger', about: 'I watch the woods and the mountain.', tic: 'Heads up!', jobs: ['lost'], voice: 'outdoorsy and alert, warns everyone about avalanches' },
  { key: 'sirflake', name: 'Sir Flake', kind: 'snowman', hat: 'tophat', scarf: 'd9453d', at: [7.6, 6.9, -2.31], role: 'town crier', about: "I am the town crier, and I announce the records!", tic: 'Hear ye!', jobs: ['dash'], voice: 'a pompous town crier who announces records' },
  { key: 'coco', name: 'Coco', kind: 'snowman', hat: 'beanie', scarf: '38bdf8', at: [-9.3, -2.4, 1.32], role: 'cocoa stand', about: "I run the cocoa stand!", tic: 'Hiii!', jobs: ['cocoa'], voice: 'bubbly and obsessed with hot cocoa' },
  { key: 'bucket', name: 'Old Bucket', kind: 'snowman', hat: 'bucket', scarf: '8ce04f', at: [-24.85, -10.55, 1.169], role: 'Games Hall host', about: "I run the Games Hall with young Pebble. Seen many an avalanche, I have.", tic: 'Eh?', jobs: ['dash'], voice: 'a very old snowman who has seen many avalanches and now runs the Games Hall' },
  { key: 'muffin', name: 'Muffin', kind: 'snowman', hat: 'earmuffs', scarf: 'e58bd3', at: [-5.6, 16.5, 2.8], role: 'lamplighter', about: "I light the lanterns... when I'm brave enough.", tic: 'Oh! Um...', jobs: ['lanterns', 'lost'], voice: 'shy and a little afraid of the dark' },
  // Mount Frosty's staff (lane L1): they live in the Ski Lodge and the Summit Hut and work the mountain by day
  { key: 'chip', name: 'Chip', kind: 'yeti', fur: 'e8761c', acc: ['beanie'], role: 'chairlift (bottom)', about: 'I run the chairlift. Bar down, hold on, enjoy the view!', tic: 'Bar down!', jobs: [], voice: 'a chirpy lift operator who loves safety rules and terrible lift puns' },
  { key: 'tilly', name: 'Tilly', kind: 'yeti', fur: '38bdf8', acc: ['earmuffs'], role: 'chairlift (top)', about: 'I help everyone off at the top. Mind the ramp!', tic: 'Mind the ramp!', jobs: [], voice: 'calm and cheerful, a bit windswept from working at the top of the mountain' },
  { key: 'coach', name: 'Coach Powder', kind: 'yeti', fur: 'f4c84a', acc: ['goggles'], role: 'ski school', about: "Knees bent, eyes up, and you'll fly down that mountain.", tic: 'Knees bent!', jobs: ['dash'], voice: 'an upbeat sports coach who believes in everyone and loves a pep talk' },
  { key: 'ridge', name: 'Ridge', kind: 'yeti', fur: '5c6c88', acc: ['backpack'], role: 'mountain guide', about: 'I know every path on Mount Frosty. Ask me the way anywhere.', tic: 'This way!', jobs: [], voice: 'a seasoned mountain guide, calm, full of stories about the peaks and the weather' },
  { key: 'mitts', name: 'Medic Mitts', kind: 'yeti', fur: 'd9453d', acc: ['scarf'], role: 'ski patrol', about: "Had a tumble? I'll patch you up. Ski patrol, at your service.", tic: 'Easy does it!', jobs: [], voice: 'a brave and kind ski-patrol medic who fusses about helmets' },
  { key: 'fondue', name: 'Chef Fondue', kind: 'yeti', fur: 'eef3fa', acc: ['beanie'], role: 'Ski Lodge chef', about: 'Melted cheese fixes everything. Come in and warm up!', tic: 'Ooh la la!', jobs: ['cocoa'], voice: 'a theatrical chef who is passionate about melted cheese and hot soup' },
  { key: 'peaks', name: 'Peaks', kind: 'yeti', fur: '1da78c', acc: ['shades'], role: 'Summit Shop', about: 'The highest shop in the valley. Cocoa, snacks, board wax and gliders!', tic: 'Up here!', jobs: [], voice: 'a chatty shopkeeper who never gets tired of the view from the top' },
  { key: 'gale', name: 'Captain Gale', kind: 'yeti', fur: '8657da', acc: ['goggles'], role: 'glider instructor', about: 'The sky is just a slope with no snow on it. Fancy a flight?', tic: "Wind's good!", jobs: [], voice: 'a dashing glider pilot who talks about wind, thermals and soft landings' },
  { key: 'flagg', name: 'Starter Flagg', kind: 'snowman', hat: 'tophat', scarf: 'f4c84a', at: POSTS.start, role: 'the starter', about: 'Three, two, one, GO! I never get tired of it.', tic: 'On your marks!', jobs: [], voice: 'a race starter who counts everything down and announces records' },
  // Frostbite Rink's staff (lane N2): the coach, the manager, the DJ and the cocoa vendor walk over from the inn;
  // the Frost Cup's three judges (snowmen) keep their seats behind the judges' table
  { key: 'glide', name: 'Coach Glide', kind: 'yeti', fur: '7cd8ff', acc: ['scarf'], role: 'skating coach', about: 'Bend the knees, push, glide. Then do it to music!', tic: 'And glide!', jobs: [], voice: 'an encouraging skating coach who counts everything in eights' },
  { key: 'blades', name: 'Manager Blades', kind: 'yeti', fur: '5c6c88', acc: ['beanie'], role: 'rink manager', about: 'I run Frostbite Rink: the Frost Cup, Ice Brawl, all of it.', tic: 'Right then!', jobs: [], voice: 'a busy, cheerful rink manager with a clipboard and a schedule' },
  { key: 'drift', name: 'DJ Drift', kind: 'yeti', fur: '8657da', acc: ['shades'], role: 'rink DJ', about: 'Every program needs a beat. I bring the beat.', tic: 'Drop it!', jobs: [], voice: 'a laid-back DJ who talks in music terms and loves a good bassline' },
  { key: 'mugsy', name: 'Mugsy', kind: 'yeti', fur: 'e8761c', acc: ['scarf'], role: 'cocoa cart', about: 'Cocoa for skaters, cocoa for fans, cocoa for everyone!', tic: 'Hot hot hot!', jobs: ['cocoa'], voice: 'a bubbly cocoa vendor who rates every drink out of ten marshmallows' },
  { key: 'ivy', name: 'Judge Ivy', kind: 'snowman', hat: 'earmuffs', scarf: '8ce04f', at: JUDGE_SEATS[0], role: 'Frost Cup judge', about: 'I love every program. Truly, every single one.', tic: 'Oh, lovely!', jobs: [], voice: 'a kind, generous judge who finds something to love in every skate' },
  { key: 'frostbite', name: 'Judge Frostbite', kind: 'snowman', hat: 'tophat', scarf: '24324f', at: JUDGE_SEATS[1], role: 'Frost Cup judge', about: 'I have judged skating for forty winters. I am rarely impressed.', tic: 'Hmph.', jobs: [], voice: 'a strict, dry judge with very high standards and a hidden soft spot' },
  { key: 'velour', name: 'Judge Velour', kind: 'snowman', hat: 'beanie', scarf: 'e58bd3', at: JUDGE_SEATS[2], role: 'Frost Cup judge', about: 'Technique is nothing without flow, darling. Nothing!', tic: 'Darling!', jobs: [], voice: 'a dramatic style judge who cares only about artistry, flow and music' },
  // the gaps filled (lane M1): the clinic's night nurse, the Patrol post's night desk, the post office counter (while
  // Postie's out on the round) and the Coding HQ. They lodge at the Snowdrift Inn
  { key: 'poppy', name: 'Nurse Poppy', kind: 'yeti', fur: 'f7b2c8', acc: ['earmuffs'], role: 'night nurse', about: 'I keep the Warm-up Clinic open all night. Cold paws? Come in.', tic: 'There, there.', jobs: [], voice: 'a calm, kind night nurse who speaks softly and always has a blanket ready' },
  { key: 'dusk', name: 'Officer Dusk', kind: 'yeti', fur: '3b4a6b', acc: ['beanie'], role: 'Snow Patrol night desk', about: 'I mind the Patrol post through the night. Lost? Locked out? I can help.', tic: 'All quiet on the snow.', jobs: ['lost'], voice: 'a sleepy but sharp night-duty officer who loves a quiet shift' },
  { key: 'stamp', name: 'Stamp', kind: 'yeti', fur: 'c99a24', acc: ['scarf'], role: 'post office counter', about: 'Parcels in, parcels out. Postie does the running; I do the counter.', tic: 'Next, please!', jobs: [], voice: 'a tidy, precise post clerk who loves a well-wrapped parcel' },
  { key: 'pixel', name: 'Pixel', kind: 'yeti', fur: '4ade80', acc: ['headset'], role: 'Coding HQ', about: "I keep the Coding HQ's screens glowing. Want to build something?", tic: 'Compiling…', jobs: [], voice: 'an excitable coder yeti who explains everything with game analogies' },
];
export const NPC = Object.fromEntries(NPCS.map((n) => [n.key, n]));

export const TALK_RANGE = 3.6;
export const TAKE_RANGE = 2.4;
const LOST = ['mitten', 'scarf', 'snow globe', 'lucky pebble', 'spare carrot', 'teacup', 'favourite spoon'];

// small deterministic hash -> 0..1 (stable for a day, so a job doesn't change between visits)
export function h01(...parts) {
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
const choose = (arr, ...seed) => arr[Math.floor(h01(...seed) * arr.length) % arr.length];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));

// ---------------------------------------------------------------- relationships
export function relationship(st) {
  if (!st) return 'stranger';
  const good = (st.helped ?? 0) + (st.missions ?? 0) + (st.gifts ?? 0);
  if ((st.hurt ?? 0) > good) return 'grudge';
  if (good >= 3) return 'friend';
  return st.met ? 'known' : 'stranger';
}

const GREET = {
  stranger: [
    "A new face! I'm {npc}. {about}",
    "Hello there, {name}. I'm {npc}. {about} Welcome to Flurry Town!",
    "{tic} Haven't seen you before. {npc}'s the name. {about}",
  ],
  known: ['Back again, {name}?', '{tic} {name}! Good to see you.', 'Oh, hello {name}. Cold enough for you?'],
  friend: ['{name}! My favourite yeti in town.', "{tic} It's {name}! You always brighten my day.", 'There you are, {name}. I was hoping you\'d come by.'],
  grudge: [
    "Hmph. {name}. I haven't forgotten that snowball.",
    '{tic} Oh. It\'s you, {name}. Keep your snowballs to yourself.',
    "{name}... I remember what you did. Do something nice and maybe I'll forget.",
  ],
};
const MOOD = { stranger: 'wave', known: 'talk', friend: 'happy', grudge: 'grumpy' };

// a line that shows the NPC remembers something specific
function rememberLine(st, memory) {
  if (memory) return `I wrote it in my diary: "${memory}"`;
  if (!st) return '';
  if (st.lastKind === 'mission') return 'Thanks again for the help last time.';
  if (st.lastKind === 'rebuild') return 'You put me back together. I won\'t forget that.';
  if (st.lastKind === 'gift') return 'And thank you for the Flakes!';
  if (st.hurt > 0 && st.helped + st.missions > 0) return 'We\'ve had our ups and downs, you and me.';
  return '';
}

export function greeting(npc, who, st, { memory = null, visit = 0, day = '' } = {}) {
  const rel = relationship(st);
  const v = { npc: npc.name, name: who, about: npc.about, tic: npc.tic };
  let line = fill(choose(GREET[rel], npc.key, who, day, visit), v);
  const extra = rel === 'stranger' ? '' : rememberLine(st, memory);
  if (extra && h01(npc.key, who, visit, 'mem') < 0.7) line += ` ${extra}`;
  return { line, mood: rel === 'stranger' && npc.kind === 'snowman' ? 'wave' : MOOD[rel], rel };
}

// ---------------------------------------------------------------- gossip (from the boards)
export function gossip(npc, g, who, visit = 0) {
  const lines = [];
  if (g.dash) lines.push(`Did you hear? ${g.dash.name} scored ${g.dash.n} in the Avalanche Dash. Nobody's beaten it yet!`);
  if (g.race) lines.push(`${g.race.name} came down Flurry Peak in ${(g.race.n / 1000).toFixed(2)} seconds. Faster than a sneeze!`);
  if (g.today) lines.push(`${g.today.name} has collected ${g.today.n} Flakes today. Busy, busy!`);
  if (g.richest) lines.push(`Between you and me, ${g.richest.name} is the richest yeti in town: ${g.richest.n} Flakes!`);
  if (g.busiest && g.busiest.n >= 3) lines.push(`${g.busiest.name} has had ${g.busiest.n} goes at the games today. Most determined yeti I know!`);
  if (!lines.length) return `${npc.tic} It's been quiet. Someone should go and set a record. Maybe you, ${who}?`;
  const line = choose(lines, npc.key, who, visit, 'gossip');
  return npc.key === 'sirflake' ? `Hear ye, hear ye! ${line}` : line;
}

// ---------------------------------------------------------------- jobs
const ROUND_LAMPS = 10; // the lamplighter's evening round (lane M2)

// what the townsfolk ask for help with (lane M3), from their own lives: something to take to someone (gift), and
// something of theirs the wind took (favour)
const ASKS = {
  frosty: { gift: 'a mitten someone lost', favour: 'kite' },
  mochi: { gift: 'a fresh berry pie', favour: 'baking tray' },
  pebble: { gift: 'a stack of game tickets', favour: 'whistle' },
  juniper: { gift: 'a pine cone wreath', favour: 'binoculars' },
  sleet: { gift: 'the council minutes', favour: 'clipboard' },
  biscuit: { gift: 'a flask of cocoa', favour: 'apron' },
  nana: { gift: 'a hot water bottle', favour: 'knitting' },
  doc: { gift: 'a jar of warming balm', favour: 'stethoscope' },
  postie: { gift: 'a parcel', favour: 'satchel' },
  stamp: { gift: 'a stack of letters', favour: 'rubber stamp' },
  mayor: { gift: 'an invitation to the town feast', favour: 'top hat' },
  hailey: { gift: 'a lost-property slip', favour: 'whistle' },
  brr: { gift: 'a flask of night-shift cocoa', favour: 'torch' },
  velvet: { gift: 'a mended scarf', favour: 'measuring tape' },
  sprocket: { gift: 'a tin of runner wax', favour: 'spanner' },
  mortimer: { gift: 'a set of igloo keys', favour: 'pen' },
  gill: { gift: 'a fish supper', favour: 'fishing net' },
  pixel: { gift: 'a spare keyboard', favour: 'headphones' },
  default: { gift: 'a little parcel', favour: 'scarf' },
};
const FAVOURS = ['My {item} blew onto a roof!', 'I dropped my {item} in the snow somewhere near here.', 'A gust took my {item}! It landed just over there.'];
// where someone can usually be found: their workplace (or their post, for the snowmen)
export function spotOf(key) {
  const t = TOWNSFOLK[key];
  const pl = t && PLACES[t.work];
  if (Number.isFinite(pl?.x)) return [pl.x, pl.z];
  const n = NPCS.find((m) => m.key === key);
  return n?.at ? [n.at[0], n.at[1]] : [0, 8];
}
const SNOW_SPOTS = {
  sirflake: 'the plaza',
  coco: "Coco's cocoa stand",
  bucket: 'the Games Hall',
  muffin: 'the plaza',
  flagg: 'the start gate on Mount Frosty',
  ivy: "the judges' table at Frostbite Rink",
  frostbite: "the judges' table at Frostbite Rink",
  velour: "the judges' table at Frostbite Rink",
};
export const whereIs = (key) => {
  if (SNOW_SPOTS[key]) return SNOW_SPOTS[key];
  const label = PLACES[TOWNSFOLK[key]?.work]?.label ?? 'about town';
  return /^(the |about |on )/.test(label) ? label : `the ${label}`;
};

// A job is the same all day for a given player and NPC. kind: lost | cocoa | dash | lanterns
export function jobFor(npc, who, day, { night = false } = {}) {
  let kinds = npc.jobs.filter((k) => k !== 'lanterns' || night);
  // asked for help (lane M3): every yeti has a delivery or a favour now and then (their own jobs stay twice as likely)
  if (npc.kind === 'yeti') kinds = [...kinds, ...kinds, 'deliver', 'favour'];
  if (!kinds.length) kinds = ['lost'];
  const kind = choose(kinds, npc.key, who, day, 'kind');
  if (kind === 'lost') {
    const item = choose(LOST, npc.key, who, day, 'item');
    const home = npc.at ?? [0, 0];
    const far = FLAKE_SPOTS.filter(([x, z]) => Math.hypot(x - home[0], z - home[1]) > 9);
    const [x, z] = choose(far, npc.key, who, day, 'spot');
    return { kind, title: `Find ${npc.name}'s ${item}`, item, spots: [[x, z]], reward: 8 };
  }
  if (kind === 'cocoa') {
    if (npc.key === 'coco') {
      const to = choose(NPCS.filter((n) => n.key !== 'coco' && !['tundra', 'moss', 'fern'].includes(n.key)), who, day, 'to'); // someone in the village
      return { kind, title: `Take hot cocoa to ${to.name}`, item: 'hot cocoa', to: to.key, from: 'coco', reward: 10, limitMs: 120000 };
    }
    return { kind, title: `Bring ${npc.name} hot cocoa from Coco`, item: 'hot cocoa', to: npc.key, from: 'coco', reward: 10, limitMs: 120000 };
  }
  if (kind === 'deliver') {
    // a delivery: paid only when it's real work, a trip across the map (a hop next door builds standing, no more)
    const ask = ASKS[npc.key] ?? ASKS.default;
    // to anyone but the night shift (asleep all day: nobody could hand it over)
    const to = choose(NPCS.filter((n) => n.key !== npc.key && TOWNSFOLK[n.key]?.shift !== 'night'), npc.key, who, day, 'to');
    const [ax, az] = spotOf(npc.key);
    const [bx, bz] = spotOf(to.key);
    const far = Math.hypot(bx - ax, bz - az);
    return { kind, title: `Take ${ask.gift} to ${to.name}`, item: ask.gift, to: to.key, from: npc.key, far: Math.round(far), reward: far < 60 ? 0 : Math.min(25, Math.round(far / 12)) };
  }
  if (kind === 'favour') {
    // a small favour close by: standing, no Flakes
    const ask = ASKS[npc.key] ?? ASKS.default;
    const [ax, az] = spotOf(npc.key);
    const near = FLAKE_SPOTS.filter(([x, z]) => Math.hypot(x - ax, z - az) > 5 && Math.hypot(x - ax, z - az) < 25);
    const [x, z] = choose(near.length ? near : FLAKE_SPOTS, npc.key, who, day, 'spot');
    const line = choose(FAVOURS, npc.key, who, day, 'line').replace('{item}', ask.favour);
    return { kind, title: `Get ${npc.name}'s ${ask.favour} back`, item: ask.favour, spots: [[x, z]], line, reward: 0 };
  }
  if (kind === 'dash') {
    const target = choose([600, 900, 1300], npc.key, who, day, 'score');
    return { kind, title: `Score ${target}+ in the Avalanche Dash today`, target, reward: 12 };
  }
  // lanterns: three lamp posts nearest a random gate path
  const shuffled = [...LAMP_SPOTS].sort((a, b) => h01(npc.key, who, day, a.join()) - h01(npc.key, who, day, b.join()));
  if (npc.role === 'lamplighter') {
    // the lamplighter's evening round (lane M2: the job became a shift): a lamp and its nine nearest, two Flakes a
    // lamp, paid under the side-job cap
    const [sx, sz] = shuffled[0];
    const spots = [...LAMP_SPOTS].sort((a, b) => Math.hypot(a[0] - sx, a[1] - sz) - Math.hypot(b[0] - sx, b[1] - sz)).slice(0, ROUND_LAMPS);
    return { kind, title: `The evening lamp round: light ${ROUND_LAMPS} lamps`, item: 'lantern', spots, reward: ROUND_LAMPS * 2, side: true };
  }
  return { kind, title: 'Light three lanterns before full dark', item: 'lantern', spots: shuffled.slice(0, 3), reward: 10 };
}

// a request, out of the blue (lane M3): waving you down as you pass, or a message on your phone
export function askLine(npc, job, who) {
  if (job.kind === 'deliver') return `Could you take ${job.item} to ${NPC[job.to].name} for me?${job.reward ? ` There are ${job.reward} Flakes in it.` : ''}`;
  return `${job.line} Could you help me find it, ${who}?`;
}

export function offerLine(npc, job, who) {
  switch (job.kind) {
    case 'lost':
      return `${npc.tic} I've lost my ${job.item} somewhere in town. Could you find it for me, ${who}?`;
    case 'cocoa':
      return job.to === npc.key
        ? `I'd love a hot cocoa from Coco's stand. Bring me one before it goes cold?`
        : `This cocoa is for ${NPC[job.to].name}. Run it over before it goes cold!`;
    case 'deliver':
      return `${npc.tic} Could you take ${job.item} to ${NPC[job.to].name} for me? ${job.reward ? `It's a fair walk, so there are ${job.reward} Flakes in it for you.` : "It's only round the corner."}`;
    case 'favour':
      return `${job.line} Could you fetch it for me, ${who}?`;
    case 'dash':
      return `Think you're quick? Score ${job.target} or more in the Avalanche Dash today and come back to tell me.`;
    default:
      return job.side
        ? `Evening round time! Light ${job.spots.length} lamps along the paths for me: two Flakes a lamp, paid at the end.`
        : "It's getting dark and I'm... not keen on the dark. Could you light three lanterns on the paths?";
  }
}

export function progressLine(npc, job, q) {
  if (job.kind === 'lost') return q.have ? `My ${job.item}! You found it!` : `Still no sign of my ${job.item}? Try the paths.`;
  if (job.kind === 'cocoa') return q.have ? 'Ooh, is that cocoa? Lovely and warm!' : `Pop over to Coco's stand for the cocoa.`;
  if (job.kind === 'dash') return `Score ${job.target} in the Avalanche Dash. The gate's to the north!`;
  if (job.kind === 'deliver') return `Found ${NPC[job.to].name} yet? Try ${whereIs(job.to)}.`;
  if (job.kind === 'favour') return q.have ? `My ${job.item}! You found it!` : `It's not far, I'm sure of it. Have a look around here.`;
  return `${q.got ?? 0} of ${job.spots?.length ?? 3} lanterns lit. Keep going!`;
}

// you walk up with the job done: they notice before you say a word
export function readyLine(npc, job) {
  if (job.kind === 'lost') return `Wait... is that my ${job.item}?!`;
  if (job.kind === 'cocoa') return job.to === npc.key ? 'Ooh, is that hot cocoa for me?' : `Is that the cocoa for ${NPC[job.to]?.name ?? 'them'}?`;
  if (job.kind === 'dash') return `Well? Did you hit ${job.target}? Tell me everything!`;
  if (job.kind === 'deliver') return `Is that ${job.item}? For me? From ${NPC[job.from]?.name ?? 'a friend'}?`;
  if (job.kind === 'favour') return `Is that my ${job.item}?!`;
  return job.side ? 'Every lantern on the round, lit? The paths look lovely!' : 'All three lanterns lit? I can see them from here!';
}

export function doneLine(npc, job, who, rel) {
  const thanks = {
    lost: `My ${job.item}! You're a star, ${who}. Here, take these Flakes.`,
    cocoa: 'Mmm, still warm! Thank you. Have some Flakes for your trouble.',
    dash: `You did it! ${job.target}+ in the Dash. I knew you had it in you, ${who}.`,
    lanterns: 'The paths are all lit! Thank you. I feel much braver now.',
    deliver: job.reward ? `Thank you, ${who}! That was a long way. Here, take these Flakes.` : `Thank you, ${who}! You're a good neighbour.`,
    favour: `My ${job.item}! You're a star, ${who}. I owe you one.`,
  }[job.kind];
  return rel === 'grudge' ? `${thanks} ...Maybe you're not so bad after all.` : thanks;
}

export const HURT_LINES = {
  yeti: ['Ow! {name}, really?', 'Hey! That was cold, {name}!', '{tic} A snowball? I\'ll remember that, {name}.'],
  snowman: ['Whoa-oh-oh!', 'Not again! Somebody help me up!', '{tic} My buttons! My hat!'],
};
export const REBUILT_LINES = ['Good as new! Thank you, {name}!', 'Ahh, much better. You\'re a true friend, {name}.', 'Back on my... well, I don\'t have feet. Thanks, {name}!'];
export const GIFT_LINES = ['For me? Oh, {name}, you shouldn\'t have!', 'Five whole Flakes! I\'ll treasure them.', '{tic} How kind. I\'ll remember this, {name}.'];

export const line = (bank, npc, who, seed = 0) => fill(choose(bank, npc.key, who, seed), { name: who, tic: npc.tic, npc: npc.name });

// What NPCs write to their long-term memory (Engram). Short names only, never a full address.
export function memoryText(npc, who, kind, detail = '') {
  const date = new Date().toISOString().slice(0, 10);
  switch (kind) {
    case 'first_help':
      return `${who} helped me for the first time on ${date}${detail ? `: ${detail}` : ''}.`;
    case 'first_hurt':
      return `${who} hit me with a snowball on ${date}. I won't forget it.`;
    case 'friend':
      return `${who} has done three good turns for me. A true friend since ${date}.`;
    case 'record':
      return `${who} ${detail} (${date}).`;
    default:
      return `${who}: ${detail} (${date}).`;
  }
}

// the daily digest: yesterday in one line per NPC (keeps Engram under its daily save limit)
export function digestText(npc, day, rows) {
  if (!rows.length) return null;
  const parts = rows.slice(0, 6).map((r) => {
    const bits = [];
    if (r.helped) bits.push(`helped ${r.helped}x`);
    if (r.missions) bits.push(`did ${r.missions} job${r.missions > 1 ? 's' : ''}`);
    if (r.gifts) bits.push(`gave ${r.gifts} gift${r.gifts > 1 ? 's' : ''}`);
    if (r.hurt) bits.push(`threw ${r.hurt} snowball${r.hurt > 1 ? 's' : ''} at me`);
    return `${r.name} ${bits.join(', ')}`;
  });
  return `Diary for ${day}: ${parts.join('; ')}.`;
}

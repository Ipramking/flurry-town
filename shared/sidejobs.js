// Side jobs (lane F4): repeatable missions, made fresh each time you take one (new addresses, a new patient, a new
// passenger), paid under the side-job cap and a little less each repeat on the same day (shared/missions.js).
//   Parcel rounds (Stamp): deliver three or four parcels to homes round the village, 3 Flakes a parcel.
//   Patrol bounties (Chief Hailey by day, Officer Dusk by night): bring in Grumble Gang bandits, or the Rogue yeti.
//   Rescues (Doc Cozy by day, Nurse Poppy by night): a frozen yeti out in the Wilds: reach them, then get them to the
//     clinic (they follow you) before the cold wins.
//   Sled taxi (Sprocket): a townsperson rides behind you on your sled; the fare is the real distance driven with them
//     aboard, plus a tip if you don't crash.
// make(ctx) gets { rand, homes, places, wilds, passengers } and returns the job's steps and pay.
import { HOMES, CAMPS } from './village.js';
import { PLACES, doorOf } from './townsfolk.js';
import { BANDIT_CAMPS } from './wilds.js';
import { PLOUGH_JOB } from './plough.js';

const pick = (arr, rand) => arr[Math.floor(rand() * arr.length) % arr.length];
const shuffle = (arr, rand) => arr.map((v) => [rand(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

export const SIDE_JOBS = {
  parcels: {
    title: 'Parcel round',
    giver: 'stamp',
    side: true,
    pay: 0, // (3 a parcel: set by make)
    intro: "Parcels to go out! Take them round, and mind you knock: some of these are fragile.",
    make({ rand }) {
      const homes = shuffle(HOMES.filter((h) => h.npc), rand).slice(0, 3 + Math.floor(rand() * 2));
      return {
        pay: homes.length * 3,
        steps: homes.map((h) => {
          const d = doorOf(h, 1.6);
          return { kind: 'deliver', at: [Math.round(d.x * 10) / 10, Math.round(d.z * 10) / 10], r: 3, item: 'a parcel', text: `Deliver a parcel to ${h.title}` };
        }),
      };
    },
  },
  bounty: {
    title: 'Patrol bounty',
    giver: ['hailey', 'dusk'],
    side: true,
    pay: 0,
    intro: "There's a bounty out. Snowball them till they're dizzy, and the Patrol will do the rest.",
    make({ rand, giver }) {
      const boss = giver ?? 'hailey'; // (handed in to whoever gave it: the Chief by day, Officer Dusk by night)
      if (rand() < 0.3) {
        return { pay: 40, steps: [{ kind: 'bounty', foe: 'brute', count: 1, at: [164, -145], text: 'Bring in the Rogue yeti, out by the old quarry' }, { kind: 'talk', npc: boss, line: "The Rogue yeti, dizzy as a snowflake! Here's your bounty.", text: 'Collect the bounty at the Patrol post' }] };
      }
      const [cx, cz] = pick(BANDIT_CAMPS, rand);
      return { pay: 30, steps: [{ kind: 'bounty', foe: 'bandit', count: 3, at: [cx, cz], text: 'Bring in three Grumble Gang bandits' }, { kind: 'talk', npc: boss, line: "Three bandits off the roads! Here's your bounty.", text: 'Collect the bounty at the Patrol post' }] };
    },
  },
  rescue: {
    title: 'Rescue in the Wilds',
    giver: ['doc', 'poppy'],
    side: true,
    pay: 14,
    intro: "Someone's frozen stiff out in the Wilds! Find them, and bring them in to me before the cold gets them.",
    make({ rand }) {
      const [x, z] = pick(CAMPS, rand);
      const a = rand() * Math.PI * 2;
      const clinic = PLACES.clinic;
      return { steps: [{ kind: 'rescue', from: [Math.round(x + Math.sin(a) * 14), Math.round(z + Math.cos(a) * 14)], at: [clinic.x, clinic.z], r: 5, seconds: 240, text: 'Find the frozen yeti in the Wilds, then get them to the clinic' }] };
    },
  },
  taxi: {
    title: 'Sled taxi',
    giver: 'sprocket',
    side: true,
    pay: 0, // (the fare: set when they get out)
    intro: "Fancy driving the sled taxi? Folk want lifts all over. Fares by the distance, tips for a smooth ride.",
    make({ rand, passengers }) {
      if (!passengers.length) return null;
      const who = pick(passengers, rand);
      const far = Object.entries(PLACES).filter(([, p]) => Number.isFinite(p.x) && Math.hypot(p.x - who.x, p.z - who.z) > 80);
      const [, dest] = pick(far.length ? far : Object.entries(PLACES).filter(([, p]) => Number.isFinite(p.x)), rand);
      return { steps: [{ kind: 'taxi', npc: who.npc, at: [Math.round(dest.x), Math.round(dest.z)], r: 7, seconds: 300, text: `Give ${who.name} a lift to ${dest.label}` }] };
    },
  },
};
// the plough (part two): only after a blizzard, while the roads are drifted
SIDE_JOBS.plough = {
  title: 'Plough driver',
  giver: 'sprocket',
  side: true,
  pay: 0, // (2 Flakes a stretch: set as you clear them)
  vehicle: 'plough', // lent to you for the job
  intro: "The blizzard's buried the roads! Take the town plough out: two Flakes for every stretch you clear. Bring her back to the garage when you're done.",
  when: ({ drifts }) => drifts >= 6,
  make({ drifts }) {
    const count = Math.min(PLOUGH_JOB, drifts);
    return { steps: [{ kind: 'plough', count, text: `Clear ${count} stretches of drifted road in the town plough` }] };
  },
};
// who offers which (a giver may be one of several: the bounty and the rescue have a day and a night giver)
export const sideJobsFrom = (key) => Object.entries(SIDE_JOBS).filter(([, j]) => (Array.isArray(j.giver) ? j.giver.includes(key) : j.giver === key)).map(([id]) => id);

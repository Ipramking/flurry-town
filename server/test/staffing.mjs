// Every building staffed in its open hours (lane M1): for each building in shared/townsfolk.js OPEN, at every quarter
// hour it's open, at least one of the townsfolk should be working there (the same plan the server runs). Plus the
// night shift sleeps in the day, the Patrol post never empties, and keepers of one building never all go to lunch.
// No server needed.
import { TOWNSFOLK, PLACES, OPEN, plan } from '../../shared/townsfolk.js';

let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const hhmm = (t) => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`;
const keys = Object.keys(TOWNSFOLK);

for (const storm of [0, 0.6]) {
  for (const [b, [from, to]] of Object.entries(OPEN)) {
    const gaps = [];
    for (let t = from; t < to; t += 0.25) if (!keys.some((k) => plan(k, t, storm).place === PLACES[b])) gaps.push(hhmm(t));
    ok(!gaps.length, `${PLACES[b].label} is staffed ${hhmm(from)} to ${hhmm(to % 24 || 24)}${storm ? ' in a blizzard' : ''}${gaps.length ? ` (nobody at ${gaps.slice(0, 5).join(', ')}${gaps.length > 5 ? '…' : ''})` : ''}`);
  }
}

// the night shift: at work through the night, asleep in the day
for (const k of keys.filter((k) => TOWNSFOLK[k].shift === 'night')) {
  const night = [22, 1, 4].every((t) => plan(k, t).place === PLACES[TOWNSFOLK[k].work]);
  const day = [11, 13].every((t) => plan(k, t).why === 'sleep');
  ok(night && day, `${k} works the night shift and sleeps in the day`);
}

// everyone sleeps (or keeps watch) somewhere at night
const restless = keys.filter((k) => !['sleep', 'owl', 'out', 'work'].includes(plan(k, 3).why));
ok(!restless.length, `everyone is asleep or on watch at 3 am${restless.length ? ` (not: ${restless.join(', ')})` : ''}`);

// Postie does the round in the morning, and the post office stays open meanwhile
ok(plan('postie', 10.5).place === PLACES.round && plan('stamp', 10.5).place === PLACES.post, 'Postie is out on the round at 10:30 and Stamp keeps the counter');

console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

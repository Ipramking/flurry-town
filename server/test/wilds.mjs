// The Wilds (R8), against `wrangler dev`: walk out to a Grumble Gang camp; the bandits come for you and their
// snowballs chill you (Warmth); snowball one until it's dizzy and gone; search its loot bag; then stand there until
// they knock you out, and wake at the Warm-up Clinic.
import { BANDIT_CAMPS, FOES, WARM_MAX } from '../../shared/wilds.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
const inbox = [];
let last = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 's') last = m.p;
  else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: null, name: 'WildsTester', fur: 'eef3fa', acc: [], x: 0, z: 30 }));
const until = async (fn, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return null;
};
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'));
const send = (m) => ws.send(JSON.stringify(m));
ok(welcome?.foes?.length >= 20 && welcome.warmth === WARM_MAX, `${welcome?.foes?.length} of them out in the Wilds; you start warm (${welcome?.warmth})`);
// walk (legal steps) out of the south gate, then over to the south-east camp
const [cx, cz] = BANDIT_CAMPS[2];
let x = 0;
let z = 30;
const walk = async (tx, tz, stop = 0) => {
  while (Math.hypot(tx - x, tz - z) > stop + 0.1) {
    const d = Math.hypot(tx - x, tz - z);
    const s = Math.min(0.85, d - stop);
    x += ((tx - x) / d) * s;
    z += ((tz - z) / d) * s;
    send({ t: 'move', x, z, ry: Math.atan2(tx - x, tz - z), a: 'run' });
    await sleep(100);
  }
};
await walk(0, 130);
await walk(cx, cz, 15);
const chilled = await until(() => inbox.find((m) => m.t === 'warmth' && m.hit), 15000);
ok(!!chilled, `the bandits come for you: a snowball chills you (Warmth ${chilled?.w})`);
// snowball the nearest bandit until it goes down
const bandits = new Set(welcome.foes.filter((f) => f.kind === 'bandit').map((f) => f.id));
let downed = null;
for (let k = 0; k < 14 && !downed; k++) {
  const near = (last ?? []).filter(([id, , , , a]) => bandits.has(id) && a !== 'gone' && a !== 'dizzy').map(([id, bx, bz]) => ({ id, bx, bz, d: Math.hypot(bx - x, bz - z) })).sort((a, b) => a.d - b.d)[0];
  if (!near) break;
  if (near.d > 10) await walk(near.bx, near.bz, 7);
  send({ t: 'throw', ry: Math.atan2(near.bx - x, near.bz - z) });
  await sleep(1300);
  downed = inbox.find((m) => m.t === 'foehurt' && m.hp === 0);
}
ok(!!downed, `a snowball fight: bandit ${downed?.id} is down (dizzy stars, then a puff of snow)`);
const bag = await until(() => inbox.find((m) => m.t === 'lootadd'), 6000);
ok(!!bag, `it leaves a loot bag (${bag?.bag?.[3]})`);
if (bag) {
  await walk(bag.bag[1], bag.bag[2], 1.2);
  send({ t: 'search', id: bag.bag[0] });
  const got = await until(() => inbox.find((m) => m.t === 'looted'), 5000);
  ok(!!got, `searched it: +${got?.flakes} Flakes${got?.items?.length ? `, ${got.items.join(', ')}` : ''}`);
}
// stand there and take it: knocked out, you wake at the clinic
// (away from their fire: it would warm you as fast as they chill you)
await walk(cx + 9, cz + 6);
const ko = await until(() => inbox.find((m) => m.t === 'ko'), 120000);
ok(!!ko && Math.hypot(ko.x, ko.z) < 40, `knocked out by a ${ko?.by}: you wake at the Warm-up Clinic (${ko?.x}, ${ko?.z}), Warmth ${ko?.w}`);
ok(Object.keys(FOES).length === 4, 'four kinds out there: bandits, rogue snowmen, wolves, the rogue yeti');
ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

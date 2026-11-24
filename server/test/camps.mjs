// Campfires, against `wrangler dev`: out to the first Outskirts camp; take a log off the woodpile, throw it on the
// fire, pour a cocoa, roast a golden marshmallow (Toasty), sit on a log (this fire is where you'll wake); the Grumble
// Gang's fire is off limits while they're home; get knocked out by them and come round by your campfire, no clinic fee.
import { FIRES, PILE_MAX, LOG_MS, seatsOf, pileOf } from '../../shared/camps.js';
import { BANDIT_CAMPS } from '../../shared/wilds.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
const inbox = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t !== 's') inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: null, name: 'CampTester', fur: 'eef3fa', acc: [], x: 0, z: 30 }));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return null;
};
const send = (m) => ws.send(JSON.stringify(m));
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'));
// the town remembers its fires and woodpiles (lane I), so an earlier run may have left some out or a pile short
const going = welcome?.fires?.filter(([, u]) => u > Date.now()).length ?? 0;
ok(welcome?.fires?.length === FIRES.length && welcome.fires.every(([, u, p]) => Number.isFinite(u) && Number.isFinite(p)), `${welcome?.fires?.length} campfires (${going} going, the rest out)`);
const pileAtStart = (id) => welcome?.fires?.find(([i]) => i === id)?.[2] ?? PILE_MAX;
let x = 0;
let z = 30;
const walk = async (tx, tz) => {
  while (Math.hypot(tx - x, tz - z) > 0.1) {
    const d = Math.hypot(tx - x, tz - z);
    const s = Math.min(0.85, d);
    x += ((tx - x) / d) * s;
    z += ((tz - z) / d) * s;
    send({ t: 'move', x, z, ry: 0, a: 'run' });
    await sleep(100);
  }
};
const next = async (t, from = inbox.length, ms = 4000) => {
  const v = await until(() => inbox.slice(from).find((m) => m.t === t), ms);
  return v;
};
const F = FIRES[1]; // out west of the village
// out of the west gate and over to the camp
await walk(-30, 0);
await walk(-118, 0);
const pile = pileOf(F);
await walk(pile.x + 1, pile.z);
let n = inbox.length;
send({ t: 'camp', do: 'take', id: F.id });
const got = await next('logs', n);
const pileMsg = inbox.slice(n).find((m) => m.t === 'pile');
ok(got?.n === 1 && pileMsg?.n === pileAtStart(F.id) - 1,`took a log off the woodpile (carrying ${got?.n}, ${pileMsg?.n} left)`);
const before = welcome.fires[F.id][1];
await walk(F.x + 2.2, F.z);
await sleep(400);
n = inbox.length;
send({ t: 'camp', do: 'stoke', id: F.id });
const fire = await next('fire', n);
ok(fire && fire.until - before > LOG_MS * 0.9, `threw it on the fire: burns ${Math.round(((fire?.until ?? 0) - before) / 60000)} minutes longer`);
await sleep(400);
n = inbox.length;
send({ t: 'camp', do: 'cocoa', id: F.id });
ok(!!(await next('cocoa', n)), 'poured a mug of cocoa from the kettle');
await sleep(400);
n = inbox.length;
send({ t: 'camp', do: 'roast', id: F.id, result: 'golden' });
const toasty = await next('toasty', n);
ok(toasty?.left > 60000, `a golden marshmallow: Toasty for ${Math.round((toasty?.left ?? 0) / 60000)} minutes`);
const seat = seatsOf(F)[0];
await walk(seat.x, seat.z);
await sleep(400);
n = inbox.length;
send({ t: 'camp', do: 'sit', id: F.id });
send({ t: 'move', x, z, ry: seat.ry, a: 'chair' });
const cp = await next('checkpoint', n);
ok(cp?.id === F.id, 'sat on a log: this is where you wake if the Wilds knock you out');
// the Grumble Gang's fire: off limits while they're home
const [bx, bz] = BANDIT_CAMPS[0];
const bandit = FIRES.find((f) => f.kind === 'bandit' && f.camp === 0);
await walk(bx - 22, bz - 18);
await walk(bx - 1.5, bz - 2);
await sleep(300);
n = inbox.length;
send({ t: 'camp', do: 'cocoa', id: bandit.id });
const no = await next('toast', n);
ok(/Grumble Gang/.test(no?.text ?? ''), `their fire's off limits: "${no?.text}"`);
// step off their fire and let them knock you out: you come round by your campfire, no doctor's fee
await walk(bx + 7, bz - 8);
const ko = await next('ko', inbox.length, 150000);
ok(ko?.at === 'camp' && Math.hypot(ko.x - F.x, ko.z - F.z) < 5, `knocked out by a ${ko?.by}: came round by your campfire (${ko?.x}, ${ko?.z}), fee ${ko?.fee}`);
ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

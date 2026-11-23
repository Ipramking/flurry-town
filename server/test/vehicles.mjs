// Vehicle health (GTA pass, lane B5), against `wrangler dev` (DEV_TOOLS=1 for the /dev/wrecks hook): hop on a town
// snowmobile; knocks dent it (small ones don't; they're paced); a big enough crash breaks it down in a poof and throws
// you off; it can't be ridden while it's away; it comes back to its stand, mended.
import { SPAWNS } from '../../shared/vehicles.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hook = await fetch(`${API}/dev/wrecks?room=town-1&ms=3000`).then((r) => r.json()).catch(() => null);
ok(hook?.wreckMs === 3000, 'a breakdown lasts 3 s for this test (dev hook)');
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
const inbox = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t !== 's') inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: null, name: 'DentTester', fur: 'eef3fa', acc: [], x: 0, z: 30 }));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
const send = (m) => ws.send(JSON.stringify(m));
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'));
const me = welcome?.id;
// the first town snowmobile that's free
const row = (welcome?.vehicles ?? []).find((r) => r[1] === 'snowmobile' && !r[5] && SPAWNS.some((s) => s.id === r[0]));
ok(!!row && row[8] === 100, `town snowmobile ${row?.[0]} is at full health (${row?.[8]})`);
const home = SPAWNS.find((s) => s.id === row[0]);
let x = 0;
let z = 30;
const walk = async (tx, tz, stop = 0) => {
  while (Math.hypot(tx - x, tz - z) > stop + 0.1) {
    const d = Math.hypot(tx - x, tz - z);
    const s = Math.min(0.85, d - stop);
    x += ((tx - x) / d) * s;
    z += ((tz - z) / d) * s;
    send({ t: 'move', x, z, ry: 0, a: 'run' });
    await sleep(100);
  }
};
await walk(row[2], row[3], 1.2);
// (a townsfolk's ride: as if you'd asked and they'd said yes)
await fetch(`${API}/dev/lend?room=town-1&id=${row[0]}&to=${me}`);
send({ t: 'mount', id: row[0] });
const on = await until(() => inbox.find((m) => m.t === 'veh' && m.id === row[0] && m.rider === me));
ok(!!on, 'got on it');
send({ t: 'move', x, z, ry: 0, a: 'ride' });
let n = inbox.length;
send({ t: 'vehhit', n: 3 });
await sleep(400);
ok(!inbox.slice(n).some((m) => m.t === 'vehhp'), 'a little bump (3 m/s) does no harm');
send({ t: 'vehhit', n: 10 });
const dent = await until(() => inbox.slice(n).find((m) => m.t === 'vehhp' && m.id === row[0]));
ok(dent?.hp === 79, `a knock at 10 m/s dents it: health ${dent?.hp}`);
n = inbox.length;
send({ t: 'vehhit', n: 10 }); // too soon after the last one: paced
await sleep(150);
ok(!inbox.slice(n).some((m) => m.t === 'vehhp'), 'knocks are paced (one every 0.3 s)');
await sleep(300);
n = inbox.length;
send({ t: 'vehhit', n: 30 });
const big = await until(() => inbox.slice(n).find((m) => m.t === 'vehhp' && m.id === row[0]));
ok(big?.hp === 39, `a big crash takes at most 40: health ${big?.hp}`);
await sleep(350);
n = inbox.length;
send({ t: 'vehhit', n: 30 });
const poof = await until(() => inbox.slice(n).find((m) => m.t === 'vehbreak' && m.id === row[0]));
ok(poof?.by === me, 'another one breaks it down: poof, and you were on it');
n = inbox.length;
send({ t: 'mount', id: row[0] });
await sleep(400);
ok(!inbox.slice(n).some((m) => m.t === 'veh' && m.id === row[0]), "it can't be ridden while it's away");
const back = await until(() => inbox.slice(n).find((m) => m.t === 'vehadd' && m.v[0] === row[0]), 8000);
ok(back && back.v[8] === 100 && Math.hypot(back.v[2] - home.x, back.v[3] - home.z) < 0.1, `it's back at its stand, mended (health ${back?.v?.[8]})`);
await fetch(`${API}/dev/wrecks?room=town-1`);
ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

// Heat and the Snow Patrol (lane D) against `wrangler dev` (DEV_TOOLS=1): the third snowball at townsfolk earns a star
// (and others see it); an officer comes; run out of sight and out of the search circle and they lose you; hide
// indoors and they give up; the response grows with the stars (officers, Patrol snowmobiles, a roadblock, the
// Patrol plough); stand still and they tag you: a fine per star and half a minute in the Cooler (Officer Frost has
// plenty to say), then you're free; no heat on the mountain; speeding through the plaza is a star; logging out
// clears it all.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { temperOf } from '../../shared/gear.js';
import { COOLER, COOLER_MS, FINE_PER_STAR, searchR, LOSE_MS } from '../../shared/patrol.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const room = 'town-1';
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();

async function join(tok, name) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const c = { ws, inbox: [], welcome: null, last: null };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'welcome') c.welcome = m;
    if (m.t === 's') c.last = m;
    else c.inbox.push(m);
  };
  await new Promise((res) => (ws.onopen = res));
  ws.send(JSON.stringify({ t: 'hello', token: tok, name, fur: 'eef3fa', acc: [] }));
  await until(() => c.welcome);
  await until(() => c.last, 5000);
  const me = c.last?.p.find((q) => q[0] === c.welcome.id);
  c.pos = me ? { x: me[1], z: me[2] } : { x: 0, z: 7 };
  c.ry = 0;
  c.a = 'run';
  c.riding = false;
  c.send = (m) => ws.send(JSON.stringify(m));
  setInterval(() => ws.readyState === 1 && c.send({ t: 'hb' }), 4000); // (still here: the town drops anyone gone quiet)
  c.since = () => c.inbox.length;
  c.next = (t, from, pred = () => true, ms = 6000) => until(() => c.inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
  c.posOf = (id) => {
    const e = c.last?.p.find((q) => q[0] === id);
    return e ? { x: e[1], z: e[2] } : null;
  };
  c.step = (x, z) => {
    c.ry = Math.atan2(x - c.pos.x, z - c.pos.z) || c.ry;
    c.pos = { x, z };
    c.send({ t: 'move', x, z, ry: c.ry, a: c.riding ? 'sled' : c.a });
  };
  c.goTo = async (x, z, stop = 0.6) => {
    for (let i = 0; i < 3000 && Math.hypot(x - c.pos.x, z - c.pos.z) > stop; i++) {
      const d = Math.hypot(x - c.pos.x, z - c.pos.z);
      const s = Math.min(c.riding ? 1.2 : 0.75, d - stop + 0.05);
      c.step(c.pos.x + ((x - c.pos.x) / d) * s, c.pos.z + ((z - c.pos.z) / d) * s);
      await sleep(100);
    }
  };
  c.near = async (id, stop) => {
    for (let i = 0; i < 1500; i++) {
      const p = c.posOf(id);
      if (!p) return false;
      const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (d <= stop + 0.3) return true;
      const s = Math.min(0.75, d - stop + 0.05);
      c.step(c.pos.x + ((p.x - c.pos.x) / d) * s, c.pos.z + ((p.z - c.pos.z) / d) * s);
      await sleep(100);
    }
    return false;
  };
  c.face = (id) => {
    const p = c.posOf(id);
    return p ? Math.atan2(p.x - c.pos.x, p.z - c.pos.z) : c.ry;
  };
  c.stand = async (ms) => {
    for (let t = 0; t < ms; t += 250) {
      c.send({ t: 'move', x: c.pos.x, z: c.pos.z, ry: c.ry, a: c.a });
      await sleep(250);
    }
  };
  return c;
}
const heat = (n) => fetch(`${API}/dev/heat?room=${room}&id=${a.welcome.id}&n=${n}`);

await fetch(`${API}/dev/clock?room=${room}&h=11`);
await fetch(`${API}/dev/grant?addr=${addr}&n=200`);
const a = await join(token, 'Rascal');
const b = await join(null, 'Witness');
const officers = (from) => a.inbox.slice(from).filter((m) => m.t === 'join' && ['officer', 'patrolmobile', 'ploughcop'].includes(m.foe));

// ---- a star for the third snowball at townsfolk (three different ones, none of them the sort to call it in)
const folk = (a.welcome.players ?? []).filter((p) => p.bot && p.npc && temperOf(p.npc, p.role ?? '') !== 'stern');
const outdoors = folk.filter((f) => a.posOf(f.id) && Math.hypot(a.posOf(f.id).x, a.posOf(f.id).z) < 90);
let n = a.since();
const nb = b.since();
let hits = 0;
const starsAfter = [];
for (const f of outdoors) {
  if (hits >= 3) break;
  await a.near(f.id, 6);
  await sleep(850);
  const k = a.since();
  a.send({ t: 'throw', ry: a.face(f.id), target: f.id });
  if (await a.next('hit', k, (m) => m.by === a.welcome.id && m.id === f.id, 2000)) {
    hits++;
    await sleep(300);
    starsAfter.push(a.inbox.slice(n).filter((m) => m.t === 'heat' && m.id === a.welcome.id).pop()?.n ?? 0);
  }
}
const seen = await b.next('heat', nb, (m) => m.id === a.welcome.id && m.n === 1, 3000);
ok(hits === 3 && starsAfter.join() === '0,0,1', `three snowballs at three townsfolk: stars after each ${starsAfter.join(', ')}`);
ok(!!seen && /snowballing/.test(seen.why ?? ''), `someone nearby sees your star: "${seen?.why}"`);
const cop = await until(() => officers(n)[0], 4000);
ok(cop?.foe === 'officer' && cop.acc.includes('patrolcap'), 'one star: an officer on foot, in a Patrol cap');

// ---- run for it: out of sight, out of the search circle: lost them
const away = () => {
  const o = a.posOf(cop.id) ?? { x: 0, z: 0 };
  const d = Math.hypot(a.pos.x - o.x, a.pos.z - o.z) || 1;
  return { x: a.pos.x + ((a.pos.x - o.x) / d) * 95, z: a.pos.z + ((a.pos.z - o.z) / d) * 95 };
};
n = a.since();
const run = away();
await a.goTo(Math.max(-100, Math.min(100, run.x)), Math.max(-100, Math.min(100, run.z)), 1);
const search = await a.next('search', n, (m) => m.on, 8000);
const lost = await a.next('lost', n, () => true, LOSE_MS + 9000);
const zero = await a.next('heat', n, (m) => m.id === a.welcome.id && m.n === 0, 2000);
ok(search?.r === searchR(1) && lost?.how === 'escaped' && !!zero, `out of sight: a ${search?.r} m search circle; out of it: "${lost?.how}", no stars`);
const left = await a.next('leave', n, (m) => m.id === cop.id, 5000);
ok(!!left, 'and the officer goes home');

// ---- hiding: indoors, they give up
n = a.since();
await heat(1);
await until(() => officers(n)[0], 3000);
a.a = 'inside';
await a.stand(10000);
const hid = await a.next('lost', n, () => true, 2000);
a.a = 'run';
ok(hid?.how === 'hid', `one star, then indoors: they give up ("${hid?.how}")`);

// ---- the response grows with the stars
n = a.since();
await heat(3);
await sleep(600);
let units = officers(n).map((m) => m.foe).sort();
ok(units.join() === 'officer,officer,patrolmobile', `three stars: ${units.join(', ')}`);
await heat(5);
await sleep(600);
units = officers(n).map((m) => m.foe).sort();
const block = a.inbox.slice(n).find((m) => m.t === 'roadblock' && m.on);
ok(units.filter((u) => u === 'patrolmobile').length === 2 && units.includes('ploughcop') && !!block, `five stars: two Patrol snowmobiles, the Patrol plough, and a roadblock at gate ${block?.gate}`);
const n0 = a.since();
await heat(0);
const off = await a.next('roadblock', n0, (m) => !m.on, 3000);
await sleep(3200);
const gone = a.inbox.slice(n0).filter((m) => m.t === 'leave').length;
ok(!!off && gone >= 5, `stars cleared: the roadblock's lifted and ${gone} units go home`);

// ---- caught: two stars, stand still in the open; tagged, fined, the Cooler
await a.goTo(0, 50);
n = a.since();
const bal0 = (await (await fetch(`${API}/dev/grant?addr=${addr}&n=1`)).json()).flakes;
await heat(2);
let caught = null;
for (let t = 0; t < 40000 && !caught; t += 250) {
  await a.stand(250);
  caught = a.inbox.slice(n).find((m) => m.t === 'caught');
}
const nets = a.inbox.slice(n).filter((m) => m.t === 'net' && m.to === a.welcome.id);
const bal = a.inbox.slice(n).filter((m) => m.t === 'bal').pop();
ok(caught?.fine === 2 * FINE_PER_STAR && bal?.n === bal0 - 2 * FINE_PER_STAR, `tagged with two stars: a ${caught?.fine} Flake fine (${bal0} -> ${bal?.n})`);
ok(nets.length > 0, `on the way they threw ${nets.length} net${nets.length === 1 ? '' : 's'} (${nets.filter((m) => m.hit).length} landed)`);
a.pos = { x: COOLER.x, z: COOLER.z };
a.step(COOLER.x + 12, COOLER.z);
await sleep(400);
const me = a.posOf(a.welcome.id);
ok(me && Math.hypot(me.x - COOLER.x, me.z - COOLER.z) < COOLER.r + 0.7, 'in the Cooler: walking out of it goes nowhere');
a.pos = { x: COOLER.x, z: COOLER.z };
const frost = await until(() => a.inbox.slice(n).find((m) => m.t === 'join' && m.name === 'Officer Frost'), 3000);
const quip = await a.next('chat', n, (m) => m.id === frost?.id, 9000);
ok(!!quip, `Officer Frost minds the Cooler: "${quip?.text}"`);
let free = null;
for (let t = 0; t < COOLER_MS + 4000 && !free; t += 250) {
  await a.stand(250); // (still here: the town drops anyone who goes quiet)
  free = a.inbox.slice(n).find((m) => m.t === 'free');
}
await a.goTo(COOLER.x + 1, COOLER.z + 6, 0.3);
await sleep(300);
const out = a.posOf(a.welcome.id);
ok(!!free && out && Math.hypot(out.x - COOLER.x, out.z - COOLER.z) > COOLER.r + 2, 'half a minute later: free to walk out');

// ---- speeding through the plaza on a sled: a star
await sleep(900);
n = a.since();
a.send({ t: 'buy', sku: 'gear:sled' });
const parked = await a.next('vehadd', n, (m) => m.v?.[1] === 'sled' && m.v?.[7] === a.welcome.you.name, 8000);
if (parked) {
  await a.goTo(parked.v[2], parked.v[3], 1.5);
  n = a.since();
  a.send({ t: 'mount', id: parked.v[0] });
  await a.next('veh', n, (m) => m.id === parked.v[0] && m.rider === a.welcome.id);
  a.riding = true;
  await a.goTo(-20, 0, 1);
  await a.goTo(20, 0, 1);
  const fast = await a.next('heat', n, (m) => m.id === a.welcome.id && m.n === 1, 3000);
  ok(/speeding/.test(fast?.why ?? ''), `across the plaza at 12 m/s: "${fast?.why}"`);
  if (!fast) console.log('   (seen:', a.inbox.slice(n).map((m) => m.t).join(' '), ')');
  a.send({ t: 'dismount', x: a.pos.x, z: a.pos.z, ry: 0 });
  a.riding = false;
} else ok(false, 'a sled to speed on');

// ---- logging out clears your heat: the officers go home
n = b.since();
const mine = officers(0).filter((m) => !a.inbox.some((q) => q.t === 'leave' && q.id === m.id)).map((m) => m.id);
a.ws.close();
await sleep(3500);
const home = b.inbox.slice(n).filter((m) => m.t === 'leave' && mine.includes(m.id)).length;
ok(mine.length > 0 && home === mine.length, `logged out with a star: the ${mine.length} officer${mine.length === 1 ? '' : 's'} after you go home`);

// ---- no heat on the mountain
const c = await join(token, 'Rascal');
const staff = (c.welcome.players ?? []).find((p) => p.npc && /chairlift/i.test(p.role ?? ''));
if (staff) {
  await c.near(staff.id, 6);
  n = c.since();
  for (let i = 0; i < 3; i++) {
    await sleep(900);
    c.send({ t: 'throw', ry: c.face(staff.id), target: staff.id });
  }
  await sleep(1500);
  ok(!c.inbox.slice(n).some((m) => m.t === 'heat' && m.id === c.welcome.id && m.n > 0), `three snowballs at ${staff.name} up the mountain: no heat`);
} else ok(false, 'someone at the chairlift');
c.ws.close();
b.ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
await fetch(`${API}/dev/upright?room=${room}`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

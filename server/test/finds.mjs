// Things to find (lane F5) against `wrangler dev` (DEV_TOOLS=1): a Golden Flake pays only beside it, and only once;
// the tenth unlocks the Starlight paint (never sold); a photo counts only at its spot; a stunt jump counts only off
// a ramp the server saw you ride up, landed in front of it after long enough in the air; what you found is kept;
// the fiftieth flake unlocks the Gilded fur and gilds your sled; guests find things too, for the visit.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { GOLDEN, JUMPS, PHOTOS, RAMP, FIND_PAY, onRamp } from '../../shared/collectibles.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const room = 'town-1';

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();

const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
// a player: their socket, what came in, where they are, how they move
async function join(tok, name) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const c = { ws, inbox: [], welcome: null, last: null, riding: false };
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
  c.pos = { x: c.welcome.you?.x ?? 0, z: c.welcome.you?.z ?? 7 };
  const me = c.last?.p.find((q) => q[0] === c.welcome.id);
  if (me) c.pos = { x: me[1], z: me[2] };
  c.send = (m) => ws.send(JSON.stringify(m));
  c.since = () => c.inbox.length;
  c.next = (t, from, pred = () => true, ms = 6000) => until(() => c.inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
  c.goTo = async (x, z, stop = 1) => {
    for (let i = 0; i < 4000 && Math.hypot(x - c.pos.x, z - c.pos.z) > stop; i++) {
      const d = Math.hypot(x - c.pos.x, z - c.pos.z);
      const s = Math.min(c.riding ? 1.2 : 0.75, d - stop + 0.05); // riding at 12 m/s, on foot at 7.5
      c.pos = { x: c.pos.x + ((x - c.pos.x) / d) * s, z: c.pos.z + ((z - c.pos.z) / d) * s };
      c.send({ t: 'move', x: c.pos.x, z: c.pos.z, ry: Math.atan2(x - c.pos.x, z - c.pos.z), a: c.riding ? 'sled' : 'run' });
      await sleep(100);
    }
  };
  // ask for a find; the server's answer
  c.claim = async (kind, i, extra = {}) => {
    const n = c.since();
    c.send({ t: 'find', kind, i, ...extra });
    const r = await c.next('found', n, (m) => m.kind === kind && m.i === i, 5000);
    await sleep(350); // (one claim at a time)
    return r;
  };
  return c;
}

// ---- a wallet that has found nine Golden Flakes already
await fetch(`${API}/dev/finds?addr=${addr}&flakes=9`);
let a = await join(token, 'Finder');
ok(a.welcome.finds?.length === 9 && a.welcome.finds.every((k) => k.startsWith('flake:')), `nine Golden Flakes found before: the welcome says so (${a.welcome.finds?.length})`);

// the tenth: not from over here
let r = await a.claim('flake', 9);
ok(r && !r.ok, 'a Golden Flake 70 m away: not picked up');
await a.goTo(GOLDEN[9][0], GOLDEN[9][1], 1.2);
let n = a.since();
r = await a.claim('flake', 9);
const bal = await a.next('bal', n);
ok(r?.ok && r.pay === FIND_PAY.flake && r.counts?.flake === 10 && typeof bal?.n === 'number', `beside it: picked up, +${r?.pay} Flakes, ${r?.counts?.flake} found`);
ok(r?.unlocked?.length === 1 && r.unlocked[0].sku === 'paint:Starlight' && r.owned?.includes('paint:Starlight'), `the tenth unlocks the ${r?.unlocked?.[0]?.name}`);
r = await a.claim('flake', 9);
ok(r && !r.ok && r.dup, 'the same flake again: already found, no pay');

// unlocks are never sold
n = a.since();
a.send({ t: 'buy', sku: 'fur:e8c05a' });
const nope = await a.next('shop', n, (m) => m.sku === 'fur:e8c05a');
ok(nope && !nope.ok && /Golden Flakes/.test(nope.error), `the Gilded fur can't be bought: "${nope?.error}"`);

// a photo spot: only there
r = await a.claim('photo', 0);
ok(r && !r.ok, `a photo of ${PHOTOS[0].label}, taken from far off: doesn't count`);
await a.goTo(PHOTOS[8].x, PHOTOS[8].z, 3);
r = await a.claim('photo', 8);
ok(r?.ok && r.pay === FIND_PAY.photo, `a photo at the spot (${PHOTOS[8].label}): +${r?.pay} Flakes`);

// a stunt jump: buy a sled, ride it up a ramp and off the lip, land in front
await fetch(`${API}/dev/grant?addr=${addr}&n=200`);
await sleep(900);
n = a.since();
a.send({ t: 'buy', sku: 'gear:sled' });
const parked = await a.next('vehadd', n, (m) => m.v?.[1] === 'sled' && m.v?.[7] === a.welcome.you.name, 8000);
const sled = parked?.v;
ok(!!sled, 'bought a sled to jump with');
await a.goTo(sled[2], sled[3], 1.5);
n = a.since();
a.send({ t: 'mount', id: sled[0] });
ok(!!(await a.next('veh', n, (m) => m.id === sled[0] && m.rider === a.welcome.id)), 'on the sled');
a.riding = true;
const ri = 1;
const ramp = JUMPS[ri];
const along = (t) => ({ x: ramp.x + Math.sin(ramp.ry) * t, z: ramp.z + Math.cos(ramp.ry) * t });
let p = along(-RAMP.LEN / 2 - 8);
await a.goTo(p.x, p.z, 0.5);
// a jump claimed off the wrong ramp first
r = await a.claim('jump', 3, { air: 1 });
ok(r && !r.ok, 'a stunt jump claimed off a ramp you never rode: no');
p = along(RAMP.LEN / 2 + 0.3);
await a.goTo(p.x, p.z, 0.3); // up the ramp to its lip
p = along(RAMP.LEN / 2 + 16);
await a.goTo(p.x, p.z, 0.5); // through the air, down in front
const { t: landT } = onRamp(ramp, a.pos.x, a.pos.z);
r = await a.claim('jump', ri, { air: 0.2 });
ok(r && !r.ok, 'a hop of 0.2 s off the lip: not a stunt jump');
r = await a.claim('jump', ri, { air: 0.95 });
ok(r?.ok && r.pay === FIND_PAY.jump && r.counts?.jump === 1, `off the lip, 0.95 s in the air, down ${Math.round(landT - RAMP.LEN / 2)} m on: a stunt jump, +${r?.pay} Flakes`);
r = await a.claim('jump', ri, { air: 0.95 });
ok(r && !r.ok, 'the same jump again: it pays once');
a.send({ t: 'dismount', x: a.pos.x, z: a.pos.z, ry: 0 });
a.riding = false;
await sleep(500);
a.ws.close();
await sleep(800);

// what you found is kept
a = await join(token, 'Finder');
const keys = new Set(a.welcome.finds ?? []);
ok(keys.size === 12 && keys.has('flake:9') && keys.has('photo:8') && keys.has(`jump:${ri}`) && a.welcome.you.owned.includes('paint:Starlight'), `back again: ${keys.size} things found, and the Starlight paint, kept`);
a.ws.close();
await sleep(800);

// the fiftieth: the Gilded fur and the golden sled (your sled turns gold where it's parked)
await fetch(`${API}/dev/finds?addr=${addr}&flakes=49&skip=10`);
a = await join(token, 'Finder');
const mine = (a.welcome.vehicles ?? []).find((v) => v[1] === 'sled' && v[7] === a.welcome.you.name);
await a.goTo(GOLDEN[10][0], GOLDEN[10][1], 1.2);
n = a.since();
r = await a.claim('flake', 10);
const gilded = await a.next('vehpaint', n, (m) => m.id === mine?.[0] && m.paint === 'Gold', 3000);
const skus = (r?.unlocked ?? []).map((u) => u.sku).sort();
ok(r?.ok && r.counts?.flake === 50 && skus.join() === 'fur:e8c05a,style:goldsled', `the fiftieth Golden Flake: ${(r?.unlocked ?? []).map((u) => u.name).join(' and ')}`);
ok(!!gilded, 'and your sled turns gold');
a.ws.close();

// a guest finds things too (for the visit)
const g = await join(null, 'Visitor');
await g.goTo(PHOTOS[8].x, PHOTOS[8].z, 3);
n = g.since();
r = await g.claim('photo', 8);
const gb = await g.next('bal', n, (m) => m.guest);
ok(r?.ok && r.pay === FIND_PAY.photo && gb?.n >= FIND_PAY.photo, `a guest's photo at the spot: +${r?.pay} Flakes for the visit`);
g.ws.close();

console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

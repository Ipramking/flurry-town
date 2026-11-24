// Igloo Estates and the Powder Garage (R5), against `wrangler dev` (DEV_TOOLS=1 for the Flakes top-up):
// - a plot can be bought once, and each wallet gets one igloo per town
// - everyone in town hears about it (their igloo goes up)
// - gear costs Flakes once; a sled you buy is parked at your door, and only you can ride it
// - guests can't buy
import { doorOf } from '../../shared/townsfolk.js';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { PLOTS, PLOT_SIZES, SERVICES } from '../../shared/village.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = process.env.ORIGIN ?? 'http://localhost:5174';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function wallet(name, flakes) {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  for (let left = flakes; left > 0; left -= 300) await fetch(`${API}/dev/grant?addr=${addr}&n=${Math.min(300, left)}`);
  return connect(name, token);
}

async function connect(name, token = null) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`, { headers: { Origin: ORIGIN } });
  const inbox = [];
  ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token, name, fur: 'eef3fa', acc: [], x: 0, z: 30 }));
  const until = async (fn, ms = 6000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = fn();
      if (v) return v;
      await sleep(40);
    }
    return null;
  };
  const welcome = await until(() => inbox.find((m) => m.t === 'welcome'));
  const send = (m) => ws.send(JSON.stringify(m));
  const next = async (t, pred = () => true, ms = 6000) => {
    const from = inbox.length;
    return until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
  };
  return { ws, inbox, welcome, send, next, until };
}

await fetch(`${API}/dev/homes?room=town-1`); // (every plot back on the market: earlier runs bought some)
const a = await wallet('Ana', 600);
const b = await wallet('Bo', 600);
const sold = new Set((a.welcome.homes ?? []).map(([id]) => id));
const free = PLOTS.filter((p) => p.size === 'S' && !sold.has(p.id));
ok(free.length >= 2, `there are small plots for sale (${free.length})`);
const [p1, p2] = free;

// Ana buys a small igloo
let w = a.next('home');
const heard = b.next('homes');
a.send({ t: 'buyHome', id: p1.id });
let r = await w;
ok(r?.ok && r.id === p1.id, `Ana buys plot ${p1.id} (${PLOT_SIZES.S.price} Flakes): ${r?.error ?? 'ok'}`);
const h = await heard;
ok(!!h?.homes?.find(([id, name, mine]) => id === p1.id && name === 'Ana' && !mine), 'Bo hears Ana has a new igloo (and it is not his)');
// Bo can't buy the same one; Ana can't buy a second
w = b.next('home');
b.send({ t: 'buyHome', id: p1.id });
r = await w;
ok(r && !r.ok, `Bo can't buy plot ${p1.id}: "${r?.error}"`);
await sleep(900); // one purchase at a time (the server ignores rapid repeats)
w = a.next('home');
a.send({ t: 'buyHome', id: p2.id });
r = await w;
ok(r && !r.ok, `Ana can't buy a second igloo here: "${r?.error}"`);

// Ana buys a sled: it waits outside the Powder Garage, ready to ride (lane I), and only she can ride it
const parked = b.next('vehadd');
w = a.next('shop');
await sleep(900);
a.send({ t: 'buy', sku: 'gear:sled' });
r = await w;
ok(r?.ok, `Ana buys a sled (120 Flakes): ${r?.error ?? 'ok'}`);
const v = (await parked)?.v;
ok(v && v[1] === 'sled' && v[7] === 'Ana', `her sled is parked for everyone to see (${v ? `${v[2]}, ${v[3]}` : 'not seen'})`);
const garage = doorOf(SERVICES.find((q) => q.key === 'garage'), 3.2);
ok(v && Math.hypot(v[2] - garage.x, v[3] - garage.z) < 6, 'waiting outside the Powder Garage');
// Bo walks up and tries to ride it
if (v) {
  let bx = 0;
  let bz = 30;
  while (Math.hypot(v[2] - bx, v[3] - bz) > 2) {
    const d = Math.hypot(v[2] - bx, v[3] - bz);
    const s = Math.min(0.5, d - 1.9);
    bx += ((v[2] - bx) / d) * s;
    bz += ((v[3] - bz) / d) * s;
    b.send({ t: 'move', x: bx, z: bz, ry: 0, a: 'run' });
    await sleep(110);
  }
  const no = b.next('toast');
  b.send({ t: 'mount', id: v[0] });
  const t = await no;
  ok(!!t && /Ana/.test(t.text), `Bo can't ride it: "${t?.text}"`);
}
// buying the same thing twice
w = a.next('shop');
await sleep(900);
a.send({ t: 'buy', sku: 'gear:sled' });
r = await w;
ok(r && !r.ok, `can't buy it twice: "${r?.error}"`);

// a guest can't buy
const g = await connect('Guesty');
w = g.next('home');
g.send({ t: 'buyHome', id: p2.id });
r = await w;
ok(r && !r.ok, `a guest can't buy an igloo: "${r?.error}"`);

// Ana leaves: her sled goes with her
const gone = b.next('vehdel', (m) => m.id === v?.[0]);
a.ws.close();
ok(!!(await gone), 'when Ana leaves, her sled goes home with her');
b.ws.close();
g.ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

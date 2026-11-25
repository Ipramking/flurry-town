// Standing pays off (lane M4) against `wrangler dev` (DEV_TOOLS=1): the rules (shared/standing.js), then a player
// befriends Velvet (three good turns) and her Outfit Shop charges 10% less; befriending Mortimer too makes the whole
// Traders' Guild friendly, and the discount there reaches its 15% cap. The server charges it; the client is told.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { relation, orgRelation, discount, priceAfter, MAX_OFF } from '../../shared/standing.js';
import { SKU } from '../../shared/cosmetics.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the rules
ok(relation(null) === 'stranger' && relation({ met: 1 }) === 'known' && relation({ gifts: 2, missions: 1 }) === 'friend' && relation({ helped: 1, hurt: 2 }) === 'grudge', 'stranger, known, friend after three good turns, a grudge when harm outweighs them');
ok(orgRelation([{ gifts: 3 }, { missions: 3 }]) === 'friend' && orgRelation([{ gifts: 3 }]) === 'known' && orgRelation([{ gifts: 3 }, { hurt: 4 }]) === 'grudge', 'an organisation: friendly at six good turns across its members, a grudge if harm wins');
ok(discount('friend', 'known') === 0.1 && discount('friend', 'friend') === MAX_OFF && discount('known', 'friend') === 0.05 && discount('friend', 'grudge') === 0, "a friend's shop: 10% off, 15% with their organisation, nothing with a grudge");
ok(priceAfter(80, 0.1) === 72 && priceAfter(1, 0.15) === 1 && priceAfter(100, 0.9) === 85 && priceAfter(0, 0.1) === 0, 'prices round, never drop below 1 Flake, and never take more than 15% off');

// ---- in town
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
await fetch(`${API}/dev/grant?addr=${addr}&n=300`);
const room = 'town-1';
await fetch(`${API}/dev/clock?room=${room}&h=11`);
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let welcome = null;
let last = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  if (m.t === 's') last = m;
  else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token, name: 'Regular', fur: 'eef3fa', acc: [] }));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
await until(() => welcome);
await until(() => last, 5000);
const send = (m) => ws.send(JSON.stringify(m));
const perksNow = () => [...inbox].reverse().find((m) => m.t === 'perks');
ok(!!(await until(() => perksNow())), 'the town tells you what your standing pays off as you arrive');
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
const ids = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const at = (key) => {
  const e = last?.p.find((q) => q[0] === ids[key]);
  return e ? { x: e[1], z: e[2] } : null;
};
async function chase(key, stop = 2.2) {
  for (let i = 0; i < 600; i++) {
    const p = at(key);
    if (!p) return null;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(0.75, d - stop + 0.05);
    pos = { x: pos.x + ((p.x - pos.x) / d) * s, z: pos.z + ((p.z - pos.z) / d) * s };
    send({ t: 'move', x: pos.x, z: pos.z, ry: 0, a: 'run' });
    await sleep(100);
  }
  return at(key);
}
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
const balance = () => [...inbox].reverse().find((m) => m.t === 'bal' && typeof m.n === 'number')?.n;
async function befriend(key) {
  for (let i = 0; i < 3; i++) {
    await chase(key);
    await sleep(700);
    let n = since();
    send({ t: 'talk', npc: key });
    await next('npc', n, (m) => m.npc === key);
    await sleep(500);
    n = since();
    send({ t: 'choose', npc: key, c: 'gift' });
    await next('npc', n, (m) => m.npc === key);
    await sleep(300);
  }
  return until(() => perksNow()?.friends?.includes(key) && perksNow());
}
async function buy(sku) {
  const before = balance();
  const n = since();
  send({ t: 'buy', sku });
  const r = await next('shop', n, (m) => m.sku === sku);
  await sleep(300);
  return { ok: r?.ok, paid: before - balance() };
}

const p1 = await befriend('velvet');
ok(p1?.friends?.includes('velvet') && p1.discounts?.outfits === 0.1, `three gifts and Velvet's a friend: the Outfit Shop is ${Math.round((p1?.discounts?.outfits ?? 0) * 100)}% off for you`);
const gold = await buy('fur:f4c84a');
ok(gold.ok && gold.paid === priceAfter(SKU['fur:f4c84a'].price, 0.1), `Golden fur: ${gold.paid} Flakes, not ${SKU['fur:f4c84a'].price}`);

const p2 = await befriend('mortimer');
const traders = p2?.orgs?.find((o) => o.key === 'traders');
ok(traders?.rel === 'friend' && p2.discounts?.outfits === MAX_OFF && p2.discounts?.estates === MAX_OFF, `Mortimer too, and the whole Traders' Guild is friendly (${traders?.good} good turns): 15% off at the Outfit Shop and Igloo Estates`);
const glacier = await buy('fur:38bdf8');
ok(glacier.ok && glacier.paid === priceAfter(SKU['fur:38bdf8'].price, MAX_OFF), `Glacier fur: ${glacier.paid} Flakes, not ${SKU['fur:38bdf8'].price}`);
ok(!p2?.discounts?.garage, "Sprocket doesn't know you yet: the Powder Garage charges full price");

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

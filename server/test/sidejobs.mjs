// Side jobs (lane F4) against `wrangler dev` (DEV_TOOLS=1): a parcel round from Stamp (every door, 3 Flakes a parcel),
// a rescue for Doc Cozy (a frozen yeti out in the Wilds, who follows you to the clinic), a sled taxi for Sprocket (a
// passenger rides behind you on your sled; the fare is the distance driven with them aboard, plus a tip for no
// crashes), and a Patrol bounty (a real Grumble Gang bandit, knocked dizzy with snowballs at their camp).
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SHOP_SKU } from '../../shared/shop.js';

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
await fetch(`${API}/dev/grant?addr=${addr}&n=300`);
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
await new Promise((res) => (ws.onopen = res));
const NAME = 'Odd Jobs';
ws.send(JSON.stringify({ t: 'hello', token, name: NAME, fur: 'eef3fa', acc: [] }));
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
const me = welcome.id;
const send = (m) => ws.send(JSON.stringify(m));
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
let riding = false;
const step = async (x, z) => {
  pos = { x, z };
  send({ t: 'move', x, z, ry: 0, a: riding ? 'ride' : 'run' });
  await sleep(100);
};
const pace = () => (riding ? 2 : 0.75); // m a tenth of a second: a sled at 20 m/s, on foot 7.5
async function walkTo(x, z, stop = 1) {
  for (let i = 0; i < 3000 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(pace(), d - stop + 0.05);
    await step(pos.x + ((x - pos.x) / d) * s, pos.z + ((z - pos.z) / d) * s);
  }
}
const posOf = (id) => {
  const e = last?.p.find((q) => q[0] === id);
  return e ? { x: e[1], z: e[2] } : null;
};
const botIds = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
async function chaseTo(get, stop = 2) {
  for (let i = 0; i < 3000; i++) {
    const p = get();
    if (!p) return null;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(pace(), d - stop + 0.05);
    await step(pos.x + ((p.x - pos.x) / d) * s, pos.z + ((p.z - pos.z) / d) * s);
  }
  return get();
}
const talk = async (key) => {
  // (they may be walking, or just inside for a moment: keep trying for half a minute)
  for (let tries = 0; tries < 10; tries++) {
    await chaseTo(() => posOf(botIds[key]), 2);
    await sleep(600);
    const n = since();
    send({ t: 'talk', npc: key });
    const r = await next('npc', n, (m) => m.npc === key, 3000);
    if (r) return r;
  }
  return null;
};
const take = async (giver, job) => {
  const hi = await talk(giver);
  const offered = hi?.choices?.some((c) => c[0] === `mission:${job}@${giver}`);
  await sleep(300);
  send({ t: 'choose', npc: giver, c: 'bye' });
  const n = since();
  send({ t: 'mstart', id: `${job}@${giver}` });
  return { offered, first: await next('mission', n, (m) => m.n === 1, 8000) };
};
const current = () => [...inbox].reverse().find((m) => m.t === 'mission');
const lastSaid = (from) => inbox.slice(from).filter((x) => x.t === 'mission' || x.t === 'toast' || x.t === 'ko').slice(-4).map((x) => x.t === 'mission' ? `mission n${x.n} ${x.kind ?? ''} ${x.failed ?? ''} ${JSON.stringify(x.target ?? null)}` : x.t === 'ko' ? `KNOCKED OUT by ${x.by}` : `toast ${x.text}`).join(' | ');
const paidRight = (done, pay) => done?.done && (done.reward === pay || done.reward === pay * 2); // (Aurora Hour doubles side jobs)

// ---- a parcel round: every door
{
  const { offered, first } = await take('stamp', 'parcels');
  ok(offered && first?.title === 'Parcel round' && first.of >= 3 && first.of <= 4, `Stamp offers a parcel round: ${first?.of} parcels ("${first?.text}")`);
  const n = since();
  for (let i = 0; i < 8; i++) {
    const m = current();
    if (!m || m.over) break;
    await walkTo(m.target.x, m.target.z, 1.5);
    await until(() => current() !== m, 3000);
  }
  const done = await next('mission', n, (m) => m.over, 5000);
  ok(paidRight(done, first.of * 3), `every parcel delivered: +${done?.reward} Flakes (3 a parcel)`);
}

// ---- a rescue: out to the frozen yeti, then back to the clinic with them following
{
  const { offered, first } = await take('doc', 'rescue');
  const patient = first?.target?.foe;
  ok(offered && !!patient && inbox.some((m) => m.t === 'join' && m.id === patient && m.name === 'Frozen yeti'), 'Doc Cozy sends you out: a frozen yeti, out in the Wilds (everyone can see them)');
  await until(() => posOf(patient), 5000); // (their first snapshot)
  const n = since();
  await chaseTo(() => posOf(patient), 2);
  const going = await next('mission', n, (m) => m.target?.x != null, 5000);
  ok(!!going, `reached them: now the way points at the clinic${going ? '' : ` [patient at ${JSON.stringify(posOf(patient))}, me at ${JSON.stringify(pos)}; ${lastSaid(n)}]`}`);
  if (!going) process.exit(1);
  await walkTo(going.target.x, going.target.z, 1.5);
  const done = await next('mission', n, (m) => m.over, 40000);
  ok(paidRight(done, 14), `they followed you all the way: safe at the clinic, +${done?.reward} Flakes`);
  ok(inbox.slice(n).some((m) => m.t === 'leave' && m.id === patient), 'and the patient goes in');
}

// ---- the sled taxi: buy a sled, take a fare, drive them there
{
  await sleep(900); // (one purchase at a time)
  let n = since();
  send({ t: 'buy', sku: 'gear:sled' });
  const parked = await next('vehadd', n, (m) => m.v?.[1] === 'sled' && m.v?.[7] === NAME, 8000);
  const sled = parked?.v;
  ok(!!sled, `bought a sled (${SHOP_SKU['gear:sled']?.price} Flakes): parked outside the Powder Garage`);
  await walkTo(sled[2], sled[3], 1.5);
  n = since();
  send({ t: 'mount', id: sled[0] });
  ok(!!(await next('veh', n, (m) => m.id === sled[0] && m.rider === me)), 'and on it');
  riding = true;
  const { offered, first } = await take('sprocket', 'taxi');
  ok(offered && first?.kind === 'taxi' && first.target?.npc, `Sprocket has a fare: "${first?.text}"`);
  const passenger = first?.target?.npc;
  n = since();
  await chaseTo(() => posOf(botIds[passenger]), 3);
  const aboard = await next('mission', n, (m) => m.target?.x != null, 6000);
  ok(!!aboard, 'pulled up: they hop on behind you');
  await walkTo(aboard.target.x, aboard.target.z, 2);
  const done = await next('mission', n, (m) => m.over, 15000);
  const fareNote = inbox.slice(n).find((m) => m.t === 'toast' && /Fare:/.test(m.text));
  ok(done?.done && done.reward > 0 && /tip/.test(fareNote?.text ?? ''), `dropped off: ${fareNote?.text} (+${done?.reward} Flakes)`);
  riding = false;
  send({ t: 'dismount' });
}

// ---- a bounty: a real bandit, knocked dizzy (a one-bandit test bounty, so it's quick)
{
  await fetch(`${API}/dev/mission?room=${room}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'f4-bounty', def: { title: 'Test bounty', side: true, pay: 10, steps: [{ kind: 'bounty', foe: 'bandit', count: 1, at: [-214, 140], text: 'Bring in one bandit' }] } }) });
  let n = since();
  send({ t: 'mstart', id: 'f4-bounty' });
  const first = await next('mission', n, (m) => m.n === 1);
  ok(first?.kind === 'bounty' && first.count === 1 && first.got === 0, 'a bounty: 0 of 1 brought in');
  await walkTo(-196, 124, 1);
  const bandits = (welcome.foes ?? []).filter((f) => f.kind === 'bandit').map((f) => f.id);
  n = since();
  let done = null;
  for (let i = 0; i < 400 && !done; i++) {
    const near = bandits.map((id) => ({ id, p: posOf(id) })).filter((b) => b.p).sort((a, b) => Math.hypot(a.p.x - pos.x, a.p.z - pos.z) - Math.hypot(b.p.x - pos.x, b.p.z - pos.z))[0];
    if (near) {
      const d = Math.hypot(near.p.x - pos.x, near.p.z - pos.z);
      if (d > 9) await chaseTo(() => posOf(near.id), 8);
      else send({ t: 'throw', ry: Math.atan2(near.p.x - pos.x, near.p.z - pos.z) });
    }
    await sleep(300);
    done = inbox.slice(n).find((m) => m.t === 'mission' && m.over);
  }
  ok(done?.done && (done.reward === 10 || done.reward === 20), `a bandit knocked dizzy: bounty paid (+${done?.reward} Flakes)`);
}

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

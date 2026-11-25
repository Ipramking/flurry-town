// Asked for help (lane M3) against `wrangler dev` (DEV_TOOLS=1): a yeti near you with a delivery or a favour for you
// today waves you down; you take it on, do it, and are paid only for real work (a delivery across the map; a favour
// builds standing, no Flakes); nobody asks while you're on a job; and someone you've met messages your phone when
// nobody's near. /dev/ask lets the test skip the few minutes between asks.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { NPCS, NPC, jobFor, askLine } from '../src/npcs.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
ok(!!token, 'a wallet signs in');

const room = 'town-1';
await fetch(`${API}/dev/clock?room=${room}&h=11`); // late morning: everyone's out and about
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
ws.send(JSON.stringify({ t: 'hello', token, name: 'Helper', fur: 'eef3fa', acc: [] }));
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
await until(() => last, 5000); // (positions: the first snapshot)
const send = (m) => ws.send(JSON.stringify(m));
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
const step = async (x, z) => {
  const ry = Math.atan2(x - pos.x, z - pos.z);
  pos = { x, z };
  send({ t: 'move', x, z, ry, a: 'run' });
  await sleep(100);
};
async function walkTo(x, z, stop = 1.2) {
  for (let i = 0; i < 1200 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((x - pos.x) / d) * s, pos.z + ((z - pos.z) / d) * s);
  }
}
const ids = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const snow = Object.fromEntries((welcome.npcs ?? []).map((n) => [n.npc, n])); // snowmen stay at their posts
const at = (key) => {
  if (!ids[key]) return snow[key] ? { x: snow[key].x, z: snow[key].z, inside: false } : null;
  const e = last?.p.find((q) => q[0] === ids[key]);
  return e ? { x: e[1], z: e[2], inside: e[4] === 'inside' } : null;
};
async function chase(key, stop = 2) {
  for (let i = 0; i < 600; i++) {
    const p = at(key);
    if (!p) return null;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((p.x - pos.x) / d) * s, pos.z + ((p.z - pos.z) / d) * s);
  }
  return at(key);
}
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
const talk = async (key) => {
  const n = since();
  send({ t: 'talk', npc: key });
  return next('npc', n, (m) => m.npc === key && !m.close);
};
const choose = async (key, c) => {
  await sleep(450); // (talking has a short anti-spam gap)
  const n = since();
  send({ t: 'choose', npc: key, c });
  return next('npc', n, (m) => m.npc === key && !m.close);
};

// today's jobs for this player: who has a delivery or a favour (the same plan the server runs)
const yetis = NPCS.filter((n) => n.kind === 'yeti' && ids[n.key]);
const jobOf = (key) => jobFor(NPC[key], addr, today(), { night: false });
const askers = yetis.filter((n) => ['deliver', 'favour'].includes(jobOf(n.key).kind) && jobOf(n.key).kind === jobFor(NPC[n.key], addr, today(), { night: true }).kind);
ok(askers.length >= 3, `${askers.length} yetis have a delivery or a favour for you today`);

// ---- a yeti near you waves you down
const a = askers.find((n) => at(n.key) && !at(n.key).inside) ?? askers[0];
await chase(a.key, 3);
let n0 = since();
await fetch(`${API}/dev/ask?room=${room}`);
const wave = await next('ask', n0, (m) => !m.phone, 5000);
ok(!!wave && askers.some((n) => n.key === wave.npc), `a yeti near you waves you down: ${wave?.name}, "${wave?.text}"`);
const giver = wave?.npc ?? a.key;
const job = jobOf(giver);
ok(wave?.text === askLine(NPC[giver], job, 'Helper'), 'in their own words, about their own job');

// take it on
await chase(giver, 2.2);
const hi = await talk(giver);
ok(hi?.choices.some((c) => c[0] === 'job'), `talking to ${NPC[giver].name}: "Any jobs for me?"`);
await choose(giver, 'job');
n0 = since();
await choose(giver, 'accept');
const quest = await next('quest', n0);
ok(!!quest && quest.title === job.title, `on the job: ${quest?.title}`);

// nobody asks while you're on a job
n0 = since();
await fetch(`${API}/dev/ask?room=${room}`);
await sleep(2500);
ok(!inbox.slice(n0).some((m) => m.t === 'ask'), "nobody asks while you're already helping someone");

// do it
if (job.kind === 'deliver') {
  await chase(job.to, 2.2);
  const there = await talk(job.to);
  ok(there?.choices.some((c) => c[0] === 'turnin'), `found ${NPC[job.to].name}: "${there?.line}"`);
  n0 = since();
  await choose(job.to, 'turnin');
} else {
  const item = inbox.find((m) => m.t === 'item' && m.on);
  await walkTo(item.x, item.z, 1.2);
  const nt = since();
  send({ t: 'take', id: item.id });
  ok(!!(await next('item', nt, (m) => m.id === item.id && m.on === 0)), `found the ${job.item}`);
  await chase(giver, 2.2);
  await talk(giver);
  n0 = since();
  await choose(giver, 'turnin');
}
const done = await next('quest', n0, (m) => m.done, 8000);
ok(!!done && done.reward === job.reward, `done: paid ${done?.reward} Flakes (${job.kind === 'deliver' ? `a ${job.far} m delivery: ${job.reward ? 'real work' : 'next door, standing only'}` : 'a favour: standing only'})`);
if (!job.reward) ok(/remember/.test(done?.step ?? ''), `and it says so: "${done?.step}"`);

// ---- someone you've met messages your phone when nobody's near
const b = askers.find((n) => n.key !== giver && at(n.key) && !at(n.key).inside);
if (b) {
  await chase(b.key, 2.2);
  await talk(b.key); // (now you've met)
  await choose(b.key, 'bye');
  // somewhere quiet: the spot 30 m out with the most room around it
  const bots = () => Object.keys(ids).map(at).filter((p) => p && !p.inside);
  let best = null;
  for (let k = 0; k < 16; k++) {
    const x = pos.x + Math.sin((k / 16) * Math.PI * 2) * 30;
    const z = pos.z + Math.cos((k / 16) * Math.PI * 2) * 30;
    const room = Math.min(...bots().map((p) => Math.hypot(p.x - x, p.z - z)));
    if (!best || room > best.room) best = { x, z, room };
  }
  await walkTo(best.x, best.z, 0.8);
  const clear = Math.min(...bots().map((p) => Math.hypot(p.x - pos.x, p.z - pos.z)));
  n0 = since();
  await fetch(`${API}/dev/ask?room=${room}`);
  const msg = await next('ask', n0, () => true, 5000);
  if (clear > 11) ok(!!msg && msg.phone && msg.npc === b.key && msg.text.includes(" I'm at "), `a message on your phone from ${NPC[b.key].name}: "${msg?.text}"`);
  else ok(!!msg, `(a yeti wandered within ${clear.toFixed(1)} m, so they asked in person: ${msg?.name})`);
}

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

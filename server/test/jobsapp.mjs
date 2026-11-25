// The phone's Jobs app (lane M5) against `wrangler dev` (DEV_TOOLS=1): who's hiring now. Shifts are open by the
// town's clock (all six at 11, none at 9 pm); the townsfolk's jobs for you are the ones they'd really offer, nearest
// first, with what they pay; someone whose job you've taken drops off the list; and asking twice at once answers once.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { NPC, jobFor } from '../src/npcs.js';
import { SHIFTS } from '../../shared/shifts.js';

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
ws.send(JSON.stringify({ t: 'hello', token, name: 'Jobseeker', fur: 'eef3fa', acc: [] }));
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
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
const ask = async () => {
  await sleep(1600); // (one answer every 1.5 s)
  const n = since();
  send({ t: 'jobs' });
  return next('jobs', n);
};

let j = await ask();
const shifts = j?.hiring.filter((e) => e.kind === 'shift') ?? [];
const folk = j?.hiring.filter((e) => e.kind === 'npc') ?? [];
ok(shifts.length === Object.keys(SHIFTS).length && shifts.every((e) => e.open), `at 11:00 all ${shifts.length} shifts are open: ${shifts.map((e) => e.who).join(', ')}`);
ok(folk.length >= 20 && folk.every((e) => e.title === jobFor(NPC[e.npc], addr, today(), { night: false }).title || NPC[e.npc].jobs.includes('lanterns')), `${folk.length} of the townsfolk have a job for you, the same ones they'd offer`);
ok(folk.every((e, i) => i === 0 || e.d >= folk[i - 1].d), `nearest first (${folk[0]?.who} at ${folk[0]?.d} m)`);
ok(folk.every((e) => /Flakes|favour/.test(e.pay) && Number.isFinite(e.x)), 'each with what it pays and where to find them');

// asking twice at once answers once
let n = since();
send({ t: 'jobs' });
send({ t: 'jobs' });
await sleep(1000);
ok(inbox.slice(n).filter((m) => m.t === 'jobs').length <= 1, 'asking twice at once gets one answer');

// take someone's job: they drop off the list
const first = folk[0];
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
const ids = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const snow = Object.fromEntries((welcome.npcs ?? []).map((s) => [s.npc, s]));
const at = (key) => {
  if (!ids[key]) return snow[key] ? { x: snow[key].x, z: snow[key].z } : null;
  const e = last?.p.find((q) => q[0] === ids[key]);
  return e ? { x: e[1], z: e[2] } : null;
};
for (let i = 0; i < 600; i++) {
  const p = at(first.npc);
  const d = Math.hypot(p.x - pos.x, p.z - pos.z);
  if (d <= 2.2) break;
  const s = Math.min(0.75, d - 2.2 + 0.05);
  pos = { x: pos.x + ((p.x - pos.x) / d) * s, z: pos.z + ((p.z - pos.z) / d) * s };
  send({ t: 'move', x: pos.x, z: pos.z, ry: 0, a: 'run' });
  await sleep(100);
}
n = since();
send({ t: 'talk', npc: first.npc });
await next('npc', n, (m) => m.npc === first.npc);
for (const c of ['job', 'accept']) {
  await sleep(500);
  n = since();
  send({ t: 'choose', npc: first.npc, c });
  await next('npc', n, (m) => m.npc === first.npc);
}
const quest = await next('quest', 0, (m) => !m.done);
j = await ask();
ok(!!quest && !j.hiring.some((e) => e.npc === first.npc), `took ${first.who}'s job ("${quest?.title}"): off the list`);

// 9 pm: the shops are shut
await fetch(`${API}/dev/clock?room=${room}&h=21`);
j = await ask();
ok(j.hiring.filter((e) => e.kind === 'shift').every((e) => !e.open), 'at 9 pm every shift is closed');

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

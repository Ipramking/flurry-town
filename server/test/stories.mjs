// The story arcs (lane F2) against `wrangler dev` (DEV_TOOLS=1). The content first: every mission is soundly shaped,
// its people exist, each one needs the one before, and every spot is clear of the igloos. Then a bot plays each arc's
// first mission: Held up on the road (the Grumble Gang), First day on the beat (Snow Patrol rookie) and The
// snowglobe's gone! (The Snowglobe Rescue), and the next mission opens once one's done.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { MISSIONS, badMission } from '../../shared/missions.js';
import { NPC } from '../src/npcs.js';
import { STATIC_OBSTACLES } from '../src/townmap.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the content
const ids = Object.keys(MISSIONS);
const arcs = {};
for (const id of ids) (arcs[MISSIONS[id].arc] ??= []).push(id);
ok(Object.keys(arcs).length === 3 && Object.values(arcs).every((l) => l.length >= 4 && l.length <= 6), `three arcs of four to six missions: ${Object.entries(arcs).map(([a, l]) => `${a} (${l.length})`).join(', ')}`);
ok(ids.every((id) => !badMission(MISSIONS[id])), 'every mission is soundly shaped');
const people = ids.flatMap((id) => [MISSIONS[id].giver, ...MISSIONS[id].steps.flatMap((s) => [s.npc, s.to])]).filter((k) => k && k !== 'friend');
ok(people.every((k) => NPC[k]), 'everyone in them lives in Flurry Town');
ok(Object.values(arcs).every((l) => l.every((id, i) => (i === 0 ? !MISSIONS[id].needs?.length : MISSIONS[id].needs?.includes(l[i - 1])))), 'each mission needs the one before it');
const spots = ids.flatMap((id) => MISSIONS[id].steps.flatMap((s) => [s.at, s.from, ...(s.items ?? [])].filter(Boolean)));
const inside = spots.filter(([x, z]) => STATIC_OBSTACLES.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r + 1.2));
ok(!inside.length, `all ${spots.length} spots are clear of the igloos${inside.length ? ` (not: ${inside.map((p) => p.join(',')).join(' ')})` : ''}`);

// ---- in town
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
await new Promise((res) => (ws.onopen = res));
ws.send(JSON.stringify({ t: 'hello', token, name: 'Hero', fur: 'eef3fa', acc: [] }));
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
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
const step = async (x, z) => {
  pos = { x, z };
  send({ t: 'move', x, z, ry: 0, a: 'run' });
  await sleep(100);
};
async function walkTo(x, z, stop = 1) {
  for (let i = 0; i < 3000 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((x - pos.x) / d) * s, pos.z + ((z - pos.z) / d) * s);
  }
}
const botIds = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const snow = Object.fromEntries((welcome.npcs ?? []).map((s) => [s.npc, s]));
const posOf = (id) => {
  const e = last?.p.find((q) => q[0] === id);
  return e ? { x: e[1], z: e[2] } : null;
};
const at = (key) => (botIds[key] ? posOf(botIds[key]) : snow[key] ? { x: snow[key].x, z: snow[key].z } : null);
async function chaseTo(get, stop = 2) {
  for (let i = 0; i < 3000; i++) {
    const p = get();
    if (!p) return null;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((p.x - pos.x) / d) * s, pos.z + ((p.z - pos.z) / d) * s);
  }
  return get();
}
const talk = async (key) => {
  // (they may be walking, or just stepping out of a door: try a few times)
  for (let tries = 0; tries < 4; tries++) {
    await chaseTo(() => at(key), 2);
    await sleep(600);
    const n = since();
    send({ t: 'talk', npc: key });
    const r = await next('npc', n, (m) => m.npc === key, 3000);
    if (r) return r;
  }
  return null;
};
const stepMsg = (n, from, ms = 15000) => next('mission', from, (m) => m.n === n && !m.failed, ms);
const clearShot = (rp, mine) => {
  const ry = Math.atan2(rp.x - pos.x, rp.z - pos.z);
  const dr = Math.hypot(rp.x - pos.x, rp.z - pos.z);
  for (const e of last?.p ?? []) {
    if (mine.has(e[0]) || e[0] === welcome.id) continue;
    const dx = e[1] - pos.x;
    const dz = e[2] - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3 || d >= dr || d > 9) continue;
    if ((dx * Math.sin(ry) + dz * Math.cos(ry)) / d >= Math.cos(0.6)) return null;
  }
  return ry;
};
// a mission start: their choices offer it, and the client asks for it
async function begin(giver, id) {
  const hi = await talk(giver);
  const offered = hi?.choices?.some((c) => c[0] === `mission:${id}`);
  await sleep(300);
  send({ t: 'choose', npc: giver, c: 'bye' });
  const n = since();
  send({ t: 'mstart', id });
  const first = await stepMsg(1, n);
  return { offered, first, hi };
}
// play whatever step the mission is on, until it's over (or it takes too long)
async function play(id, budgetMs = 240000) {
  const t0 = Date.now();
  let from = 0;
  let cur = [...inbox].reverse().find((m) => m.t === 'mission' && m.id === id);
  while (Date.now() - t0 < budgetMs) {
    if (!cur || cur.over) return cur;
    const s = MISSIONS[id].steps[cur.n - 1];
    from = since();
    if (s.kind === 'goto' || s.kind === 'race' || (s.kind === 'deliver' && !s.to)) await walkTo(s.at[0], s.at[1], (s.r ?? 4) - 1);
    else if (s.kind === 'talk' || s.kind === 'deliver') await talk(s.to ?? s.npc);
    else if (s.kind === 'collect') {
      const items = [...inbox].filter((m) => m.t === 'item' && m.on && !inbox.some((x) => x.t === 'item' && x.id === m.id && x.on === 0));
      for (const it of items) {
        await walkTo(it.x, it.z, 1);
        send({ t: 'take', id: it.id });
        await sleep(250);
      }
    } else if (s.kind === 'escort') {
      await chaseTo(() => at(s.npc), 4);
      await walkTo(s.at[0], s.at[1], 1);
      await until(() => inbox.slice(from).find((m) => m.t === 'mission'), 30000);
    } else if (s.kind === 'chase') {
      const target = [...inbox].reverse().find((m) => m.t === 'mission' && m.target?.foe)?.target.foe;
      await chaseTo(() => posOf(target), 2);
    } else if (s.kind === 'survive') await until(() => inbox.slice(from).find((m) => m.t === 'mission'), (s.seconds + 5) * 1000);
    else if (s.kind === 'defend') {
      await walkTo(s.at[0], s.at[1], 1);
      const raiders = new Set(inbox.filter((m) => m.t === 'join' && m.foe).map((m) => m.id));
      for (let i = 0; i < 600; i++) {
        for (const j of inbox.slice(from)) if (j.t === 'join' && j.foe) raiders.add(j.id);
        const near = [...raiders].map((rid) => ({ rid, p: posOf(rid) })).filter((r) => r.p && Math.hypot(r.p.x - pos.x, r.p.z - pos.z) < 11);
        const shot = near.length ? clearShot(near[0].p, raiders) : null;
        if (shot !== null) send({ t: 'throw', ry: shot });
        await sleep(250);
        if (inbox.slice(from).some((m) => m.t === 'mission')) break;
      }
    }
    cur = await until(() => [...inbox.slice(from)].reverse().find((m) => m.t === 'mission' && m.id === id && !m.failed), 20000);
  }
  return cur;
}

for (const [giver, id, unlocks] of [
  ['sprocket', 'gg1', ['tundra', 'gg2']],
  ['hailey', 'pr1', ['hailey', 'pr2']],
  ['sirflake', 'sr1', ['sirflake', 'sr2']],
]) {
  const { offered, first, hi } = await begin(giver, id);
  ok(offered && first?.id === id, `${NPC[giver].name} offers "${MISSIONS[id].title}" (${MISSIONS[id].arc}) and it begins: "${first?.text}"${offered ? "" : ` (they said: "${hi?.line}" with ${hi?.choices?.map((c) => c[0]).join(", ")})`}`);
  const done = await play(id);
  ok(done?.done && done.reward === MISSIONS[id].pay, `"${MISSIONS[id].title}" played through: +${done?.reward} Flakes${done?.done ? "" : ` (stuck at step ${done?.n}: ${done?.kind} "${done?.text}")`}`);
  const next2 = await talk(unlocks[0]);
  ok(next2?.choices?.some((c) => c[0] === `mission:${unlocks[1]}`), `and ${NPC[unlocks[0]].name} now offers "${MISSIONS[unlocks[1]].title}"`);
  await sleep(300);
  send({ t: 'choose', npc: unlocks[0], c: 'bye' });
}

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

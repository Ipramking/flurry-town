// NPC checks against `wrangler dev`: townsfolk in the welcome, first meeting, a full job (accept, find, return,
// get paid), the NPC remembering you afterwards, knocking a snowman over and rebuilding it together, and a grudge.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// sign in with a throwaway key
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();

const { room } = await (await fetch(`${API}/join`)).json();
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let welcome = null;
let last = null; // latest state snapshot
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  if (m.t === 's') last = m;
  else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token, name: 'NpcTester', fur: 'eef3fa', acc: [] }));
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
const send = (m) => ws.send(JSON.stringify(m));
const snow = Object.fromEntries((welcome.npcs ?? []).map((n) => [n.npc, n]));
// the village's four, and Starter Flagg at the top of Mount Frosty (lane L1)
ok(['sirflake', 'coco', 'bucket', 'muffin', 'flagg'].every((k) => snow[k]), `5 snowmen at their posts (${Object.keys(snow).join(', ')})`);
ok(welcome.players.filter((p) => p.npc).length >= 19, `${welcome.players.filter((p) => p.npc).length} yeti townsfolk with names and roles`);

let pos = { x: 0, z: 7 };
let ry = 0;
async function walkTo(x, z, stop = 1.2) {
  while (Math.hypot(x - pos.x, z - pos.z) > stop) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(0.75, d - stop + 0.05);
    ry = Math.atan2(x - pos.x, z - pos.z);
    pos = { x: pos.x + ((x - pos.x) / d) * s, z: pos.z + ((z - pos.z) / d) * s };
    send({ t: 'move', x: pos.x, z: pos.z, ry, a: 'run' });
    await sleep(100);
  }
}
// snowmen wander now: follow one to where it is (the latest state snapshot), not where it started
const at = (id, fallback) => {
  const e = last?.p.find((q) => q[0] === id);
  return e ? { x: e[1], z: e[2] } : fallback;
};
async function chase(id, fallback, stop) {
  for (let i = 0; i < 300; i++) {
    const p = at(id, fallback);
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(0.75, d - stop + 0.05);
    ry = Math.atan2(p.x - pos.x, p.z - pos.z);
    pos = { x: pos.x + ((p.x - pos.x) / d) * s, z: pos.z + ((p.z - pos.z) / d) * s };
    send({ t: 'move', x: pos.x, z: pos.z, ry, a: 'run' });
    await sleep(100);
  }
  return at(id, fallback);
}
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
async function talk(npc) {
  const n = since();
  send({ t: 'talk', npc });
  return next('npc', n, (m) => m.npc === npc && !m.close);
}
async function choose(npc, c) {
  const n = since();
  send({ t: 'choose', npc, c });
  return next('npc', n, (m) => m.npc === npc);
}

// ---- first meeting and a full job with Muffin
const muffin = snow.muffin;
await chase(muffin.id, muffin, 1.6);
const hi = await talk('muffin');
ok(!!hi && hi.mood === 'wave', `first meeting: "${hi?.line}"`);
const ids = (hi?.choices ?? []).map((c) => c[0]);
ok(ids.includes('job') && ids.includes('news') && ids.includes('bye'), `choices: ${ids.join(', ')}`);
const offer = await choose('muffin', 'job');
ok(!!offer && offer.choices.some((c) => c[0] === 'accept'), `job offered: "${offer?.line}"`);
const n0 = since();
await choose('muffin', 'accept');
const quest = await next('quest', n0);
ok(!!quest && !quest.done, `quest started: ${quest?.title}`);
const items = inbox.slice(n0).filter((m) => m.t === 'item' && m.on);
ok(items.length >= 1, `${items.length} item(s) to find`);
for (const it of items) {
  await walkTo(it.x, it.z, 1.2);
  const n = since();
  send({ t: 'take', id: it.id });
  ok(!!(await next('item', n, (m) => m.id === it.id && m.on === 0)), `picked up ${it.kind} at (${it.x.toFixed(1)}, ${it.z.toFixed(1)})`);
}
await chase(muffin.id, muffin, 1.6);
const back = await talk('muffin');
ok(back?.choices.some((c) => c[0] === 'turnin'), 'back at Muffin: can hand it in');
ok(['lantern', 'cocoa', '?'].some((w) => (back?.line ?? '').toLowerCase().includes(w)), `and she notices first: "${back?.line}"`);
const n1 = since();
const done = await choose('muffin', 'turnin');
const paid = await next('bal', n1);
const qd = await next('quest', n1, (m) => m.done);
ok(!!done && !!qd && qd.reward > 0 && paid?.n >= qd.reward, `job done: "${done?.line}" (+${qd?.reward} Flakes, balance ${paid?.n})`);
await sleep(600); // talking has a short anti-spam gap
const again = await talk('muffin');
ok(!!again && again.mood !== 'wave' && !again.choices.some((c) => c[0] === 'job'), `remembers you: "${again?.line}" (no second job today)`);

// ---- knock Sir Flake over, then rebuild him
const flake = snow.sirflake;
const fp = await chase(flake.id, flake, 4);
ry = Math.atan2(fp.x - pos.x, fp.z - pos.z);
send({ t: 'move', x: pos.x, z: pos.z, ry, a: 'throw' });
await sleep(120);
const n2 = since();
send({ t: 'throw', ry });
ok(!!(await next('hit', n2, (m) => m.id === flake.id)), 'snowball hits Sir Flake');
ok(!!(await next('na', n2, (m) => m.id === flake.id && m.a === 'knocked')), 'Sir Flake topples over');
await chase(flake.id, flake, 1.8);
const down = await talk('sirflake');
ok(/knocked over/i.test(down?.line ?? ''), `while down: "${down?.line}"`);
const n3 = since();
for (let i = 0; i < 8; i++) {
  send({ t: 'fix', npc: 'sirflake' });
  await sleep(420);
}
ok(!!(await next('na', n3, (m) => m.id === flake.id && m.a === 'rebuild')), 'rebuilt by hand: he pops back up');
ok(!!(await next('bal', n3)), 'helping pays a little');

// ---- a grudge: throw at the nearest wandering yeti, then say hello
await sleep(300);
const bots = welcome.players.filter((p) => p.npc);
let target = null;
for (let tries = 0; tries < 40 && !target; tries++) {
  const near = (last?.p ?? [])
    .filter(([id, , , , a]) => bots.some((b) => b.id === id) && a !== 'inside') // indoors: not out here
    .map(([id, x, z]) => ({ id, x, z, d: Math.hypot(x - pos.x, z - pos.z) }))
    .sort((a, b) => a.d - b.d)[0];
  if (!near) {
    await sleep(100);
    continue;
  }
  await walkTo(near.x, near.z, 2.2);
  const fresh = last.p.find(([id]) => id === near.id);
  if (fresh && Math.hypot(fresh[1] - pos.x, fresh[2] - pos.z) < 3.2) target = { ...near, x: fresh[1], z: fresh[2] };
}
const yeti = bots.find((b) => b.id === target?.id);
ok(!!yeti, `caught up with ${yeti?.name}`);
if (yeti) {
  await sleep(1300); // throw cooldown
  const now = last.p.find(([id]) => id === yeti.id); // it may have wandered off: chase it again, aim at where it is now
  await walkTo(now[1], now[2], 2.0);
  const aim = last.p.find(([id]) => id === yeti.id);
  target = { ...target, x: aim[1], z: aim[2] };
  ry = Math.atan2(target.x - pos.x, target.z - pos.z);
  send({ t: 'move', x: pos.x, z: pos.z, ry, a: 'throw' });
  const n4 = since();
  send({ t: 'throw', ry });
  ok(!!(await next('hit', n4, (m) => m.id === yeti.id)), `snowball hits ${yeti.name}`);
  const grr = await talk(yeti.npc);
  ok(grr?.mood === 'grumpy', `${yeti.name} holds a grudge: "${grr?.line}"`);
}
ws.close();
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

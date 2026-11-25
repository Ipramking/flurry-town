// The mission framework (lane F1) against `wrangler dev` (DEV_TOOLS=1). A test mission with every step kind, played
// through by a bot round the plaza: go somewhere, talk to Coco, pick up two clues, take them to Sir Flake, walk Frosty
// somewhere, catch a runner, a race (run out of time once: back to the checkpoint), hold out, and keep two raiders off
// a spot with snowballs. Then the pay rules: a story mission pays once, a side job a quarter less each repeat today;
// giving up clears a mission's foes; and a badly shaped mission is refused.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const room = 'town-1';
const register = async (id, def) => (await fetch(`${API}/dev/mission?room=${room}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, def }) })).json();

const SPOT = [-16, 8]; // (well away from the snowmen: a stray snowball knocks one over)
const all = {
  title: 'Every step',
  pay: 10,
  steps: [
    { kind: 'goto', at: [0, 14], r: 3, text: 'Walk to the north of the plaza' },
    { kind: 'talk', npc: 'coco', line: 'A clue? Two of them, by the tree!', text: 'Talk to Coco' },
    { kind: 'collect', items: [[-4, 12], [4, 12]], item: 'clue', text: 'Pick up the two clues' },
    { kind: 'deliver', to: 'sirflake', item: 'the clues', line: 'Hear ye! Clues!', text: 'Take the clues to Sir Flake' },
    { kind: 'escort', npc: 'frosty', at: [0, 22], r: 5, text: 'Walk Frosty to the north gate path' },
    { kind: 'chase', from: [12, 22], seconds: 60, speed: 5, text: 'Catch the runner!' },
    { kind: 'race', at: SPOT, r: 3, seconds: 10, checkpoint: true, text: 'Run to the west lamp, quick!' },
    { kind: 'survive', at: SPOT, r: 15, seconds: 4, text: 'Hold on here' },
    { kind: 'defend', at: SPOT, r: 20, foes: 2, seconds: 60, lives: 3, text: 'Keep the raiders off the lamp' },
  ],
};
let r = await register('f1-all', all);
ok(r.ok, 'a test mission with every step kind is accepted');
r = await register('f1-bad', { title: 'Bad', pay: 1, steps: [{ kind: 'teleport', text: 'nope' }] });
ok(!r.ok && /unknown kind/.test(r.error), `a badly shaped mission is refused (${r.error})`);
await register('f1-once', { title: 'Once', pay: 5, steps: [{ kind: 'goto', at: [0, 9], r: 3, text: 'Step over here' }] });
await register('f1-side', { title: 'Side', pay: 8, side: true, steps: [{ kind: 'goto', at: [0, 12], r: 3, text: 'And over here' }] });
await register('f1-defend', { title: 'Defend', pay: 0, steps: [{ kind: 'defend', at: [0, 6], r: 20, foes: 2, seconds: 60, text: 'Hold the plaza' }] });

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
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
ws.send(JSON.stringify({ t: 'hello', token, name: 'Agent', fur: 'eef3fa', acc: [] }));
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
  const ry = Math.atan2(x - pos.x, z - pos.z);
  pos = { x, z };
  send({ t: 'move', x, z, ry, a: 'run' });
  await sleep(100);
};
async function walkTo(x, z, stop = 1) {
  for (let i = 0; i < 1500 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((x - pos.x) / d) * s, pos.z + ((z - pos.z) / d) * s);
  }
}
const ids = Object.fromEntries(welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const snow = Object.fromEntries((welcome.npcs ?? []).map((s) => [s.npc, s]));
const posOf = (id) => {
  const e = last?.p.find((q) => q[0] === id);
  return e ? { x: e[1], z: e[2] } : null;
};
// where someone is now (snowmen too: a knocked-over one slides)
const at = (key) => (ids[key] ? posOf(ids[key]) : snow[key] ? (posOf(snow[key].id) ?? { x: snow[key].x, z: snow[key].z }) : null);
async function chaseId(id, stop = 2) {
  for (let i = 0; i < 1500; i++) {
    const p = posOf(id);
    if (!p) return null;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d <= stop) return p;
    const s = Math.min(0.75, d - stop + 0.05);
    await step(pos.x + ((p.x - pos.x) / d) * s, pos.z + ((p.z - pos.z) / d) * s);
  }
  return posOf(id);
}
const talk = async (key) => {
  // (they may be walking, or just out of reach: try a few times)
  for (let tries = 0; tries < 4; tries++) {
    const p = at(key);
    await walkTo(p.x, p.z, 2);
    await sleep(600);
    const n = since();
    send({ t: 'talk', npc: key });
    const r = await next('npc', n, (m) => m.npc === key, 3000);
    if (r) return r;
  }
  return null;
};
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
const lastSaid = () => inbox.filter((x) => x.t === 'mission' || x.t === 'toast' || x.t === 'npc').slice(-3).map((x) => x.t === 'mission' ? `mission n${x.n} ${x.kind ?? ''} ${x.failed ?? ''} ${JSON.stringify(x.target ?? null)}` : x.t === 'toast' ? `toast ${x.text}` : `npc ${x.npc}: ${x.line}`).join(' | ');
const stepMsg = (n, from, ms = 12000) => next('mission', from, (m) => m.n === n && !m.failed, ms);

// ---- every step kind
let n0 = since();
send({ t: 'mstart', id: 'f1-all' });
let m = await stepMsg(1, n0);
ok(m?.title === 'Every step' && m.of === 9 && m.target?.x === 0, `started: "${m?.text}" (step 1 of ${m?.of}), pointed at the spot`);
n0 = since();
await walkTo(0, 14);
m = await stepMsg(2, n0);
ok(m?.kind === 'talk' && m.target?.npc === 'coco', 'goto: reached it; next, talk to Coco');
n0 = since();
const said = await talk('coco');
m = await stepMsg(3, n0);
ok(said?.line === 'A clue? Two of them, by the tree!' && m?.kind === 'collect', `talk: "${said?.line}"`);
const items = inbox.slice(n0).filter((x) => x.t === 'item' && x.on);
ok(items.length === 2, `collect: ${items.length} clues out on the snow`);
n0 = since();
for (const it of items) {
  await walkTo(it.x, it.z, 1);
  send({ t: 'take', id: it.id });
  await sleep(300);
}
m = await stepMsg(4, n0);
ok(m?.kind === 'deliver' && m.target?.npc === 'sirflake', 'collect: both picked up; next, take them to Sir Flake');
n0 = since();
await talk('sirflake');
m = await stepMsg(5, n0);
ok(m?.kind === 'escort' && m.target?.npc === 'frosty', `deliver: handed over; next, find Frosty and walk him to the gate path (the way points at Frosty till you meet up)${m?.target?.npc === 'frosty' ? '' : ` [${lastSaid()}]`}`);
n0 = since();
await walkTo(0, 23, 0.5);
m = await stepMsg(6, n0, 20000);
const frosty = at('frosty');
ok(m?.kind === 'chase' && frosty && Math.hypot(frosty.x, frosty.z - 22) < 6, `escort: Frosty followed you there (${frosty?.x.toFixed(1)}, ${frosty?.z.toFixed(1)})`);
const runner = m?.target?.foe;
ok(!!runner && inbox.some((x) => x.t === 'join' && x.id === runner && x.foe), 'chase: a runner turns up (everyone sees them)');
n0 = since();
await chaseId(runner, 2);
m = await stepMsg(7, n0, 20000);
ok(m?.kind === 'race', 'chase: caught them');
ok(inbox.slice(n0).some((x) => x.t === 'leave' && x.id === runner), 'and the runner goes');
// the race: run out of time once (back to the checkpoint, which is this step), then do it
n0 = since();
const failed = await next('mission', n0, (x) => x.failed && !x.over, 13000);
ok(/Out of time/.test(failed?.failed ?? ''), `race: out of time: "${failed?.failed}"`);
m = await stepMsg(7, n0);
ok(m?.kind === 'race' && m.left > 8000, 'back to the checkpoint, the clock reset');
n0 = since();
await walkTo(SPOT[0], SPOT[1], 1);
m = await stepMsg(8, n0);
ok(m?.kind === 'survive', 'race: made it in time');
n0 = since(); // (the raiders turn up a moment before the step does: keep listening from here)
m = await stepMsg(9, n0, 9000);
ok(m?.kind === 'defend' && m.lives === 3, 'survive: held on; next, keep the raiders off');
// defend: snowball each raider as it comes
const raiders = new Set();
let done = null;
for (let i = 0; i < 600 && !done; i++) {
  for (const j of inbox.slice(n0)) if (j.t === 'join' && j.foe) raiders.add(j.id);
  const near = [...raiders].map((id) => ({ id, p: posOf(id) })).filter((r) => r.p && Math.hypot(r.p.x - pos.x, r.p.z - pos.z) < 11);
  // throw only when the raider is the nearest thing in the snowball's path (it hits whoever is)
  const shot = near.length ? clearShot(near[0].p, raiders) : null;
  if (shot !== null) send({ t: 'throw', ry: shot });
  await sleep(250);
  done = inbox.slice(n0).find((x) => x.t === 'mission' && x.over);
}
ok(raiders.size === 2, `defend: ${raiders.size} raiders came`);
ok(done?.done && done.reward === 10, `the mission's done: +${done?.reward} Flakes`);

// ---- pay: a story mission once, a side job a quarter less each repeat today
const once = async (id, x, z) => {
  const n = since();
  send({ t: 'mstart', id });
  await stepMsg(1, n);
  await walkTo(x, z + 3, 0.5);
  await walkTo(x, z, 0.5);
  return next('mission', n, (y) => y.over, 8000);
};
const a1 = await once('f1-once', 0, 9);
const a2 = await once('f1-once', 0, 9);
ok(a1?.reward === 5 && a2?.reward === 0 && a2?.replay, `a story mission pays once (${a1?.reward}, then ${a2?.reward}: a replay, for fun)`);
const s1 = await once('f1-side', 0, 12);
const s2 = await once('f1-side', 0, 12);
ok(s1?.reward === 8 && s2?.reward === 6, `a side job pays a quarter less each repeat today (${s1?.reward}, then ${s2?.reward})`);

// ---- giving up clears the mission's foes
n0 = since();
send({ t: 'mstart', id: 'f1-defend' });
await stepMsg(1, n0);
await sleep(500);
const joined = inbox.slice(n0).filter((x) => x.t === 'join' && x.foe).map((x) => x.id);
const nq = since();
send({ t: 'mquit' });
const over = await next('mission', nq, (x) => x.over);
await sleep(400);
ok(over?.failed && joined.length === 2 && joined.every((id) => inbox.slice(nq).some((x) => x.t === 'leave' && x.id === id)), `gave up: "${over?.failed}", and its ${joined.length} raiders went`);

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

// Mission contacts and texts in the Frostphone (lane F3) against `wrangler dev` (DEV_TOOLS=1): the Missions app lists
// every arc (the first of each open, the rest locked, saying after what), and finishing a mission makes the next one's
// giver text you, with where to find them; the list then shows it open.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { MISSIONS } from '../../shared/missions.js';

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
await fetch(`${API}/dev/clock?room=${room}&h=11`);
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let welcome = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  else if (m.t !== 's') inbox.push(m);
};
await new Promise((res) => (ws.onopen = res));
ws.send(JSON.stringify({ t: 'hello', token, name: 'Caller', fur: 'eef3fa', acc: [] }));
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
// two linked test missions from Chief Hailey (registered while we're in town: test missions live in its memory)
const register = async (id, def) => (await fetch(`${API}/dev/mission?room=${room}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, def }) })).json();
await register('d1', { title: 'Patrol errand', giver: 'hailey', phone: true, pay: 0, steps: [{ kind: 'goto', at: [0, 10], r: 3, text: 'Step over here' }] });
await register('d2', { title: 'Patrol errand, part two', giver: 'hailey', phone: true, needs: ['d1'], intro: 'Round two, rookie!', pay: 0, steps: [{ kind: 'goto', at: [0, 12], r: 3, text: 'And over here' }] });
const send = (m) => ws.send(JSON.stringify(m));
const since = () => inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
const list = async () => {
  await sleep(1100); // (one answer a second)
  const n = since();
  send({ t: 'missions' });
  return (await next('missions', n))?.list ?? [];
};
let pos = { x: welcome.you?.x ?? 0, z: welcome.you?.z ?? 7 };
async function walkTo(x, z, stop = 0.5) {
  for (let i = 0; i < 400 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(0.75, d - stop + 0.05);
    pos = { x: pos.x + ((x - pos.x) / d) * s, z: pos.z + ((z - pos.z) / d) * s };
    send({ t: 'move', x: pos.x, z: pos.z, ry: 0, a: 'run' });
    await sleep(100);
  }
}

let l = await list();
const story = l.filter((e) => MISSIONS[e.id]);
const firsts = ['gg1', 'pr1', 'sr1'].map((id) => story.find((e) => e.id === id));
const gg2 = story.find((e) => e.id === 'gg2');
ok(story.length === Object.keys(MISSIONS).length && firsts.every((e) => e?.state === 'open' && e.who && Number.isFinite(e.x)), `the Missions app: ${story.length} missions; each arc's first open, with who gives it and where (${firsts.map((e) => `${e?.who} at ${e?.where}`).join('; ')})`);
ok(gg2?.state === 'locked' && gg2.after?.[0] === 'Held up on the road', `the rest locked, saying after what ("${gg2?.title}": after "${gg2?.after?.[0]}")`);
ok(l.find((e) => e.id === 'd2')?.state === 'locked', "the test's part two is locked too");

// finish part one: Chief Hailey texts about part two
let n = since();
send({ t: 'mstart', id: 'd1' });
await next('mission', n, (m) => m.n === 1);
await walkTo(0, 10);
const done = await next('mission', n, (m) => m.over && m.done, 8000);
const text = await next('ask', n, (m) => m.mission === 'd2', 4000);
ok(!!done && text?.phone && text.name === 'Chief Hailey' && /Round two, rookie!/.test(text.text) && /Come and find me at the Snow Patrol/.test(text.text), `done, and a text: ${text?.name}: "${text?.text}"`);
l = await list();
const d1 = l.find((e) => e.id === 'd1');
const d2 = l.find((e) => e.id === 'd2');
ok(d1?.state === 'done' && d2?.state === 'open' && d2.who === 'Chief Hailey', 'the list now: part one done, part two open');

// one answer a second
n = since();
send({ t: 'missions' });
send({ t: 'missions' });
await sleep(800);
ok(inbox.slice(n).filter((m) => m.t === 'missions').length <= 1, 'asking twice at once answers once');

ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

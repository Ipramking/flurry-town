// The town plough (lane F4) against `wrangler dev` (DEV_TOOLS=1): no snow, no plough job; a blizzard ends and every
// road drifts over (for everyone, late joiners too); Sprocket's plough job lends you the plough, and each stretch its
// blade clears goes for everyone and pays two Flakes; bring it back to the garage and it's returned.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { STRETCHES, STRETCH_BY_ID, PLOUGH_AT, PLOUGH_PAY, PLOUGH_JOB } from '../../shared/plough.js';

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
const join = async (tok, name) => {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const c = { ws, inbox: [], welcome: null, last: null };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'welcome') c.welcome = m;
    if (m.t === 's') c.last = m;
    else c.inbox.push(m);
  };
  await new Promise((res) => (ws.onopen = res));
  ws.send(JSON.stringify({ t: 'hello', token: tok, name, fur: 'eef3fa', acc: [] }));
  return c;
};
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
const a = await join(token, 'Ploughman');
await until(() => a.welcome);
await until(() => a.last, 5000);
const send = (m) => a.ws.send(JSON.stringify(m));
const since = () => a.inbox.length;
const next = async (t, from, pred = () => true, ms = 6000) => until(() => a.inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
let pos = { x: a.welcome.you?.x ?? 0, z: a.welcome.you?.z ?? 7 };
let riding = false;
async function goTo(x, z, stop = 1) {
  for (let i = 0; i < 4000 && Math.hypot(x - pos.x, z - pos.z) > stop; i++) {
    const d = Math.hypot(x - pos.x, z - pos.z);
    const s = Math.min(riding ? 1.2 : 0.75, d - stop + 0.05); // the plough at 12 m/s, on foot at 7.5
    pos = { x: pos.x + ((x - pos.x) / d) * s, z: pos.z + ((z - pos.z) / d) * s };
    send({ t: 'move', x: pos.x, z: pos.z, ry: Math.atan2(x - pos.x, z - pos.z), a: riding ? 'ride' : 'run' });
    await sleep(100);
  }
}
const ids = Object.fromEntries(a.welcome.players.filter((p) => p.npc).map((p) => [p.npc, p.id]));
const posOf = (id) => {
  const e = a.last?.p.find((q) => q[0] === id);
  return e ? { x: e[1], z: e[2] } : null;
};
async function talkTo(key) {
  for (let tries = 0; tries < 10; tries++) {
    const p = posOf(ids[key]);
    if (p) await goTo(p.x, p.z, 2);
    await sleep(600);
    const n = since();
    send({ t: 'talk', npc: key });
    const r = await next('npc', n, (m) => m.npc === key, 3000);
    if (r) {
      await sleep(300);
      send({ t: 'choose', npc: key, c: 'bye' });
      return r;
    }
  }
  return null;
}

ok(STRETCHES.length > 50 && PLOUGH_JOB === 12, `${STRETCHES.length} stretches of road`);
const plough = (a.welcome.vehicles ?? []).find((r) => r[1] === 'plough');
ok(!!plough && Math.hypot(plough[2] - PLOUGH_AT.x, plough[3] - PLOUGH_AT.z) < 1, `the town plough waits outside the Powder Garage (${plough?.[2]}, ${plough?.[3]})`);

// no snow on the roads: no plough job
await fetch(`${API}/dev/event?room=${room}&name=blizzard&on=0`);
let hi = await talkTo('sprocket');
const before = hi?.choices?.some((c) => c[0] === 'mission:plough@sprocket');
// a blizzard comes and goes: the roads drift over
let n = since();
await fetch(`${API}/dev/event?room=${room}&name=blizzard&on=1`);
await next('event', n, (m) => m.name === 'blizzard' && m.on, 15000);
n = since();
await fetch(`${API}/dev/event?room=${room}&name=blizzard&on=0`);
const drifted = await next('drifts', n, (m) => m.on?.length > 0, 15000);
ok(!before && drifted?.on.length === STRETCHES.length, `no plough job while the roads are clear; then a blizzard, and all ${drifted?.on.length} stretches drift over`);
const drifts = new Set(drifted?.on ?? []);
hi = await talkTo('sprocket');
ok(hi?.choices?.some((c) => c[0] === 'mission:plough@sprocket'), 'now Sprocket has a plough job');

// take the job: the plough's lent to you; get on and clear the nearest drifts
n = since();
send({ t: 'mstart', id: 'plough@sprocket' });
const first = await next('mission', n, (m) => m.n === 1, 8000);
const lent = await next('vehlend', n, (m) => m.id === plough[0] && m.to === a.welcome.id, 4000);
ok(first?.kind === 'plough' && first.count === PLOUGH_JOB && !!lent && Math.hypot(first.target.x - PLOUGH_AT.x, first.target.z - PLOUGH_AT.z) < 2, `the plough job: "${first?.text}", the plough lent to you, and the way points at it`);
await goTo(plough[2], plough[3], 2);
n = since();
send({ t: 'mount', id: plough[0] });
ok(!!(await next('veh', n, (m) => m.id === plough[0] && m.rider === a.welcome.id)), 'in the plough');
riding = true;
n = since();
let done = null;
for (let k = 0; k < 60 && !done; k++) {
  for (const m of a.inbox.slice(n)) if (m.t === 'drift' && !m.on) drifts.delete(m.id);
  const target = [...drifts].map((id) => STRETCH_BY_ID.get(id)).sort((p, q) => Math.hypot(p.x - pos.x, p.z - pos.z) - Math.hypot(q.x - pos.x, q.z - pos.z))[0];
  if (!target) break;
  await goTo(target.x, target.z, 1);
  await sleep(350);
  done = a.inbox.slice(n).find((m) => m.t === 'mission' && m.over);
}
const cleared = a.inbox.slice(n).filter((m) => m.t === 'drift' && !m.on).length;
done ??= await next('mission', n, (m) => m.over, 4000);
ok(cleared >= PLOUGH_JOB && done?.done && (done.reward === PLOUGH_JOB * PLOUGH_PAY || done.reward === PLOUGH_JOB * PLOUGH_PAY * 2), `${cleared} stretches cleared for everyone: +${done?.reward} Flakes (${PLOUGH_PAY} a stretch)`);

// a late joiner sees the drifts still left
const b = await join(null, 'Latecomer');
await until(() => b.welcome);
ok(b.welcome.drifts?.length === STRETCHES.length - cleared, `someone arriving now sees the ${b.welcome.drifts?.length} stretches still drifted`);
b.ws.close();

// back to the garage, and off: it's returned
await goTo(PLOUGH_AT.x, PLOUGH_AT.z, 1.5);
n = since();
send({ t: 'dismount', x: pos.x, z: pos.z, ry: 0 });
riding = false;
const back = await next('toast', n, (m) => /bringing it back/i.test(m.text), 5000);
ok(!!back, `brought the plough back: "${back?.text}"`);

a.ws.close();
await fetch(`${API}/dev/event?room=${room}&name=blizzard&on=clear`).catch(() => {});
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

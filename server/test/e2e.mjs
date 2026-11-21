// End-to-end check against `wrangler dev` (http://127.0.0.1:8787):
// 1) sign-in with a throwaway Ed25519 key (good signature -> token, bad one -> 401)
// 2) WebSocket: hello with the token, walk to the nearest Flake in legal steps, collect it, see the balance rise.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
ok(!!nonce, 'nonce issued');
const msg = new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`);
const { signature } = await kp.signPersonalMessage(msg);
const good = await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) });
const { token } = await good.json();
ok(good.status === 200 && !!token, 'valid signature -> token');
const other = new Ed25519Keypair();
const { signature: forged } = await other.signPersonalMessage(msg);
const bad = await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature: forged }) });
ok(bad.status === 401, 'signature from another key -> 401');
const stale = await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce: 'abc.def.ghi', signature }) });
ok(stale.status === 401, 'made-up nonce -> 401');

const { room } = await (await fetch(`${API}/join`)).json();
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let welcome = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token, name: 'Tester', fur: '38bdf8', acc: ['halo'] }));
const until = async (fn, ms = 5000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
};
await until(() => welcome);
ok(!!welcome && !welcome.you.guest, `welcome as signed-in player (${welcome?.you.name}), ${welcome?.players.length} others incl. bots`);
ok((welcome?.flakes.length ?? 0) > 5, `${welcome?.flakes.length} flakes in town`);
const state = await until(() => inbox.find((m) => m.t === 's'));
ok(!!state && state.p.length >= 7, `state broadcast with ${state?.p.length} entities`);

// walk to the nearest flake in legal steps (<= 7 m/s)
let pos = { x: 0, z: 7 };
const [fid, fx, fz] = welcome.flakes.map((f) => [...f, Math.hypot(f[1] - pos.x, f[2] - pos.z)]).sort((a, b) => a[3] - b[3])[0];
while (Math.hypot(fx - pos.x, fz - pos.z) > 0.8) {
  const d = Math.hypot(fx - pos.x, fz - pos.z);
  const s = Math.min(0.6, d - 0.5);
  pos = { x: pos.x + ((fx - pos.x) / d) * s, z: pos.z + ((fz - pos.z) / d) * s };
  ws.send(JSON.stringify({ t: 'move', x: pos.x, z: pos.z, ry: 0, a: 'run' }));
  await new Promise((r) => setTimeout(r, 100));
}
ws.send(JSON.stringify({ t: 'collect', id: fid }));
const bal = await until(() => inbox.find((m) => m.t === 'bal'));
ok(bal?.n === 1, `collected a flake -> balance ${bal?.n}`);
ws.send(JSON.stringify({ t: 'collect', id: fid }));
await new Promise((r) => setTimeout(r, 400));
ok(inbox.filter((m) => m.t === 'bal').length === 1, 'same flake twice -> no double reward');

// teleport cheat is ignored
ws.send(JSON.stringify({ t: 'move', x: 30, z: -30, ry: 0, a: 'run' }));
await new Promise((r) => setTimeout(r, 300));
const s2 = inbox.filter((m) => m.t === 's').at(-1);
const me = s2.p.find((e) => e[0] === welcome.id);
ok(me && Math.hypot(me[1] - pos.x, me[2] - pos.z) < 1, 'teleport move ignored by the server');
ws.close();
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

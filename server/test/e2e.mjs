// End-to-end check against `wrangler dev` (http://127.0.0.1:8787):
// 1) sign-in with a throwaway Ed25519 key (good signature -> token, bad one -> 401)
// 2) WebSocket: hello with the token, walk to the nearest Flake in legal steps, collect it, see the balance rise.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { maxDistance, flakesWithin } from '../../shared/dash-track.js';
import { IDEAL, FLAKES as RACE_FLAKES } from '../../shared/race-track.js';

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

// game runs: today's seeded track, honest finish pays, impossible claims rejected, guests earn nothing
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (path, body, tok) =>
  fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN, ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(body) });
const start = await (await post('/runs/start', { game: 'dash' }, token)).json();
ok(!!start.runId && Number.isInteger(start.seed), 'run started with a seed');
const g = await (await post('/runs/start', { game: 'dash' })).json();
ok(g.seed === start.seed, "daily mode: everyone gets today's track");
const rnd = await (await post('/runs/start', { game: 'dash', mode: 'random' })).json();
ok(rnd.seed !== start.seed, 'mystery mode: a different track');
await sleep(4700);
const dist = Math.floor(maxDistance(4.5));
const fin = await (await post('/runs/finish', { runId: start.runId, durationMs: 4500, distance: dist, flakes: 3 }, token)).json();
ok(fin.score === dist + 30 && fin.reward === 1 && fin.best === true, `honest run -> score ${fin.score}, reward ${fin.reward}, best ${fin.best}`);
const again = await post('/runs/finish', { runId: start.runId, durationMs: 4500, distance: dist, flakes: 3 }, token);
ok(again.status === 400, 'finishing the same run twice -> rejected');
const s2r = await (await post('/runs/start', { game: 'dash' }, token)).json();
const cheat = await post('/runs/finish', { runId: s2r.runId, durationMs: 1000, distance: 500, flakes: 0 }, token);
ok(cheat.status === 400, 'impossible distance -> rejected');
const s3 = await (await post('/runs/start', { game: 'dash' }, token)).json();
const greedy = await post('/runs/finish', { runId: s3.runId, durationMs: 1000, distance: 9, flakes: flakesWithin(s3.seed, 9) + 1 }, token);
ok(greedy.status === 400, 'more Flakes than that stretch of track holds -> rejected');
const gf = await (await post('/runs/finish', { runId: g.runId, durationMs: 1000, distance: 9, flakes: 0 })).json();
ok(gf.reward === 0 && gf.score === 9, 'guest run scores but earns nothing');
const s4 = await (await post('/runs/start', { game: 'dash' }, token)).json();
const stolen = await post('/runs/finish', { runId: s4.runId, durationMs: 1000, distance: 5, flakes: 0 });
ok(stolen.status === 400, "finishing someone else's run as a guest -> rejected");
// Snow Race: splits checked against a perfect run; the best run's ghost is kept for others to race
const r1 = await (await post('/runs/start', { game: 'race' }, token)).json();
const fast = await post('/runs/finish', { runId: (await (await post('/runs/start', { game: 'race' }, token)).json()).runId, timeMs: Math.round(IDEAL.time * 0.5), splits: IDEAL.splits.map((x) => Math.round(x * 0.5)), flakes: 0 }, token);
ok(fast.status === 400, 'race: faster than a perfect run -> rejected');
const back = await post('/runs/finish', { runId: (await (await post('/runs/start', { game: 'race' }, token)).json()).runId, timeMs: IDEAL.time * 2, splits: [...IDEAL.splits.map((x) => x * 2)].reverse(), flakes: 0 }, token);
ok(back.status === 400, 'race: splits out of order -> rejected');
const greedyR = await post('/runs/finish', { runId: (await (await post('/runs/start', { game: 'race' }, token)).json()).runId, timeMs: IDEAL.time * 2, splits: IDEAL.splits.map((x) => x * 2), flakes: RACE_FLAKES.length + 1 }, token);
ok(greedyR.status === 400, 'race: more Flakes than the course holds -> rejected');
const splits = IDEAL.splits.map((x) => Math.round(x * 0.9));
const tMs = splits[splits.length - 1];
await sleep(Math.max(0, tMs - 2500));
const ghost = { v: 1, samples: Array.from({ length: 30 }, (_, i) => [i / 10, 40 + i, 0, 0, 0, 0, 0]) };
const rf = await (await post('/runs/finish', { runId: r1.runId, timeMs: tMs, splits, flakes: 10, ghost }, token)).json();
ok(rf.score === tMs && rf.best === true && rf.reward >= 11, `race: honest run -> ${(tMs / 1000).toFixed(1)} s, reward ${rf.reward}, rank ${rf.rank}`);
const gl = await (await fetch(`${API}/ghosts?game=race&n=3`, { headers: { Origin: ORIGIN } })).json();
ok(gl.ghosts?.some((g) => g.score === tMs && g.data?.samples?.length === 30), 'race: best run kept as a ghost for others');
const boards = await (await fetch(`${API}/boards`, { headers: { Origin: ORIGIN } })).json();
ok(boards.race?.some((r) => r.n === tMs), 'race: time on the board (fastest first)');
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

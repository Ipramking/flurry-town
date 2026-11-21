// Walrus replays against `wrangler dev` with WALRUS_PUBLISHER / WALRUS_AGGREGATOR set (tools/walrus-mock.mjs locally):
// an honest Snow Race run that makes the board has its ghost stored on Walrus, /ghosts links the blob, the
// aggregator serves the same replay, and the board post is queued for the chain with the blob id.
// API=http://127.0.0.1:8788 node test/walrus.mjs      (takes about a minute: a race can't finish faster than it's run)
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { IDEAL } from '../../shared/race-track.js';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (path, body, tok) =>
  fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN, ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify(body) });
const status = async () => (await fetch(`${API}/chain`, { headers: { Origin: ORIGIN } })).json();

const st = await status();
ok(!!st.walrus?.on, `the server stores replays on Walrus (aggregator ${st.walrus?.aggregator ?? 'none'})`);
if (!st.walrus?.on) process.exit(1);

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await post('/auth/verify', { addr, nonce, signature })).json();
ok(!!token, 'signed in with a fresh wallet');

// an honest run (as test/e2e.mjs): 90% of the ideal splits, after waiting that long for real
const run = await (await post('/runs/start', { game: 'race' }, token)).json();
const splits = IDEAL.splits.map((x) => Math.round(x * 0.9));
const tMs = splits[splits.length - 1];
await sleep(Math.max(0, tMs - 2500));
const samples = Array.from({ length: 30 }, (_, i) => [i / 10, 40 + i, 0.5, 0, 0, 0, 0]);
const fin = await (await post('/runs/finish', { runId: run.runId, timeMs: tMs, splits, flakes: 10, ghost: { v: 1, samples } }, token)).json();
ok(fin.best && fin.rank <= 20, `a board-making run: ${(tMs / 1000).toFixed(1)} s, place ${fin.rank}`);

// the ledger's alarm stores it on Walrus shortly after
let ghost = null;
for (let i = 0; i < 40 && !ghost?.blob; i++) {
  await sleep(500);
  const gl = await (await fetch(`${API}/ghosts?game=race&n=5`, { headers: { Origin: ORIGIN } })).json();
  ghost = gl.ghosts?.find((g) => g.score === tMs) ?? null;
}
ok(!!ghost?.blob && !!ghost?.url, `ghost stored on Walrus: blob ${ghost?.blob?.slice(0, 12)}…`);
const fromWalrus = ghost?.url ? await (await fetch(ghost.url)).json().catch(() => null) : null;
ok(fromWalrus?.ghost?.samples?.length === 30 && fromWalrus.score === tMs && fromWalrus.game === 'race', 'the aggregator serves the same replay (score, game, 30 samples)');
const after = await status();
ok(after.walrus.waiting === 0, 'nothing left waiting for Walrus');
ok(after.pending >= 1 || (after.last ?? []).some((l) => l.digest), `the board post went to the chain queue with its replay (${after.pending} pending)`);
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

// The Frost Cup (GTA pass, lane N5) against `wrangler dev`: a program lasts a minute (finishing early is refused),
// a program a minute couldn't hold is refused, and a real one is scored again by the server from its elements, the
// judges' cards from the run's own seed, and paid by the total (double for the day's first).
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { technical, cards, payFor } from '../../shared/figure.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
ok(!!token, 'a skater signs in');
const post = (path, body) => fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN, Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

const program = [
  { k: 'jump', v: 1, beat: 0.9 },
  { k: 'jump', v: 2, beat: 0.4 },
  { k: 'spin', v: 3.2, beat: 0.8 },
  { k: 'spiral', v: 2.5, beat: 0.2 },
  { k: 'footwork', v: 8, beat: 0.95 },
  { k: 'fall' },
];
const start = await (await post('/runs/start', { game: 'figure' })).json();
ok(!!start.runId && Number.isFinite(start.seed), `a program starts (seed ${start.seed})`);
const early = await post('/runs/finish', { runId: start.runId, elements: program, art: 6.5 });
ok(early.status === 400, 'finishing after a few seconds is refused (a program lasts a minute)');

const start2 = await (await post('/runs/start', { game: 'figure' })).json();
console.log('      (skating a minute...)');
await sleep(57500);
const greedy = await post('/runs/finish', { runId: start2.runId, elements: Array.from({ length: 20 }, () => ({ k: 'jump', v: 4, beat: 1 })), art: 10 });
ok(greedy.status === 400, 'twenty quadruple jumps in a minute are refused');
const start3 = await (await post('/runs/start', { game: 'figure' })).json();
await sleep(57500);
const fin = await (await post('/runs/finish', { runId: start3.runId, elements: program, art: 6.5 })).json();
const panel = cards(technical(program), 6.5, start3.seed);
const total = Math.round((panel.reduce((a, j) => a + j.score, 0) / panel.length) * 10);
ok(fin.score === total, `scored again by the server: ${fin.score} (the judges: ${panel.map((j) => j.score).join(', ')})`);
ok(fin.reward === payFor(total) * (fin.first ? 2 : 1), `paid ${fin.reward} Flakes${fin.first ? " (the day's first: double)" : ''}`);
const art99 = await (await post('/runs/start', { game: 'figure' })).json();
await sleep(57500);
const capped = await (await post('/runs/finish', { runId: art99.runId, elements: program, art: 99 })).json();
const panel10 = cards(technical(program), 10, art99.seed);
ok(capped.score === Math.round((panel10.reduce((a, j) => a + j.score, 0) / 3) * 10), `artistry claimed as 99 counts as 10 (${capped.score})`);
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

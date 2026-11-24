// Mount Frosty's runs (R7), against `wrangler dev` (DEV_TOOLS=1): a finished run's splits must be in order and no
// faster than the fastest board can go; missed gates cost 5 s each; it pays by medal (the day's first run double).
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { COURSES, minSplits, medalFor, PAY } from '../../shared/mountain.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = process.env.ORIGIN ?? 'http://localhost:5174';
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
const post = (path, body) => fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN, Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

// an honest Downhill run, scaled to take `secs` (the server's clock must have run that long too: we wait)
const course = 'downhill';
const mins = minSplits(course);
const honest = (secs, misses = 0) => {
  const k = (secs * 1000) / mins[mins.length - 1];
  const splits = mins.map((m) => Math.round(m * k));
  return { timeMs: splits[splits.length - 1] + misses * 5000, splits, misses };
};
const r1 = await (await post('/runs/start', { game: course })).json();
ok(!!r1.runId, 'a Downhill run starts');
const fast = await post('/runs/finish', { runId: r1.runId, ...honest(mins[mins.length - 1] / 1000 * 0.9) });
ok(fast.status === 400, 'faster than any board can go -> rejected');
const r2 = await (await post('/runs/start', { game: course })).json();
const secs = 14;
await sleep(secs * 1000 + 300);
const claim = honest(secs, 1);
const fin = await (await post('/runs/finish', { runId: r2.runId, ...claim })).json();
const medal = medalFor(course, claim.timeMs / 1000);
ok(fin.score === claim.timeMs, `an honest run with a missed gate counts: ${claim.timeMs / 1000} s (${secs} s + 5 s)`);
ok(fin.reward === PAY[medal ?? 'none'] * 2 && fin.first === true, `paid by medal (${medal ?? 'no medal'}), doubled for the day's first run: +${fin.reward}`);
const r3 = await (await post('/runs/start', { game: course })).json();
const bad = await post('/runs/finish', { runId: r3.runId, timeMs: 99999, splits: [...claim.splits].reverse(), misses: 0 });
ok(bad.status === 400, 'splits out of order -> rejected');
ok(['descent', 'downhill', 'slalom'].every((k) => COURSES[k]) && COURSES.slalom.pay === 0.5, `the courses: ${Object.values(COURSES).map((c) => c.name).join(', ')} (the Slalom at half pay)`);
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

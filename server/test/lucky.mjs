// Lucky Igloo checks against `wrangler dev` (DEV_TOOLS=1, a chain with FLURRY_WHEEL configured):
// guests can't spin, each spin costs 10 and is drawn on-chain (a digest comes back), the balance adds up,
// and the daily spin limit holds.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { PRIZES, SPIN_COST, SPINS_PER_DAY } from '../../shared/lucky.js';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
async function connect(token) {
  const { room } = await (await fetch(`${API}/join`)).json();
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const inbox = [];
  ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token, name: token ? 'Spinner' : '', fur: 'eef3fa', acc: [] }));
  await until(() => inbox.find((m) => m.t === 'welcome'));
  const spin = async () => {
    const n = inbox.length;
    ws.send(JSON.stringify({ t: 'spin' }));
    return until(() => inbox.slice(n).find((m) => m.t === 'spun'));
  };
  return { ws, inbox, spin };
}

// a guest: no spins
const guest = await connect(null);
const g = await guest.spin();
ok(g && !g.ok && /wallet/i.test(g.error), `guests can't spin: "${g?.error}"`);
guest.ws.close();

// a wallet with 300 Flakes
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
let bal = (await (await fetch(`${API}/dev/grant?addr=${addr}&n=300`)).json()).flakes;
const me = await connect(token);
const slots = [];
let sums = true;
let onchain = 0;
for (let i = 0; i < SPINS_PER_DAY; i++) {
  await sleep(1600); // one spin at a time
  const r = await me.spin();
  if (!r?.ok) {
    ok(false, `spin ${i + 1}: ${r?.error ?? 'no answer'}`);
    break;
  }
  slots.push(r.slot);
  if (r.digest) onchain++;
  if (r.balance !== bal - SPIN_COST + r.flakes) sums = false;
  bal = r.balance;
}
ok(slots.length === SPINS_PER_DAY, `${slots.length} spins: ${slots.map((s) => PRIZES[s].label).join(', ')}`);
ok(onchain === slots.length, `every spin drawn on-chain (${onchain} transaction digests)`);
ok(sums, `balances add up (cost ${SPIN_COST}, plus winnings): ending on ${bal}`);
await sleep(1600);
const over = await me.spin();
ok(over && !over.ok && /tomorrow/i.test(over.error), `daily limit: "${over?.error}"`);
me.ws.close();
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

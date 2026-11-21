// Wardrobe checks against `wrangler dev` (DEV_TOOLS=1 for the Flakes top-up): you can only wear free looks or ones
// you own, buying spends Flakes once, and (with a chain configured) the look lands in your wallet as a Cosmetic.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SuiGrpcClient } from '@mysten/sui/grpc';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
const grant = await (await fetch(`${API}/dev/grant?addr=${addr}&n=100`)).json();
ok(grant.flakes === 100, `dev top-up: ${grant.flakes} Flakes`);

const { room } = await (await fetch(`${API}/join`)).json();
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
await new Promise((r) => (ws.onopen = r));
// ask for a look we don't own: the server should refuse it
ws.send(JSON.stringify({ t: 'hello', token, name: 'Shopper', fur: 'f4c84a', acc: ['halo', 'headset'] }));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'));
ok(welcome?.you.fur === 'eef3fa' && JSON.stringify(welcome?.you.acc) === '["headset"]', `can't wear what you don't own: got ${welcome?.you.fur} + ${welcome?.you.acc}`);
const send = (m) => ws.send(JSON.stringify(m));
const reply = async (pred) => {
  const n = inbox.length;
  return until(() => inbox.slice(n).find(pred));
};
let r = reply((m) => m.t === 'shop');
send({ t: 'buy', sku: 'acc:halo' });
r = await r;
ok(r?.ok && r.flakes === 40 && r.owned.includes('acc:halo'), `bought the Halo for 60: ${r?.flakes} Flakes left`);
let look = reply((m) => m.t === 'look' && m.id === welcome.id);
send({ t: 'look', fur: 'eef3fa', acc: ['halo'] });
look = await look;
ok(JSON.stringify(look?.acc) === '["halo"]', 'now you can wear it');
await sleep(900); // the shop ignores rapid repeat clicks
r = reply((m) => m.t === 'shop');
send({ t: 'buy', sku: 'acc:halo' });
r = await r;
ok(r && !r.ok && /already/i.test(r.error), `buying it twice: "${r?.error}"`);
await sleep(900);
r = reply((m) => m.t === 'shop');
send({ t: 'buy', sku: 'fur:f4c84a' });
r = await r;
ok(r && !r.ok && /need 80/i.test(r.error), `not enough Flakes: "${r?.error}"`);
ws.close();

// on-chain: the Halo should arrive in the wallet as a Cosmetic (when a chain is configured)
const chain = await (await fetch(`${API}/chain`)).json();
if (chain.on) {
  const client = new SuiGrpcClient({ baseUrl: chain.network === 'localnet' ? 'http://127.0.0.1:9000' : 'https://fullnode.testnet.sui.io:443', network: chain.network });
  let found = null;
  for (let i = 0; i < 40 && !found; i++) {
    await sleep(1500);
    const owned = await client.core.listOwnedObjects({ owner: addr, type: `${chain.package}::cosmetic::Cosmetic` });
    found = owned.objects?.[0] ?? null;
  }
  ok(!!found, `the Halo is in the wallet on ${chain.network}: ${found?.objectId ?? 'not yet'}`);
}
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

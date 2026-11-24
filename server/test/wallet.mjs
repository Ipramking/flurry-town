// The phone's Wallet app (lane K) against `wrangler dev` (DEV_TOOLS=1): your Flurry items and on-chain activity
// (GET /me/onchain) need a signed-in wallet and show what you own, and the igloo gallery (/me/gallery) only takes
// up to six NFTs that the server finds in your own wallet (test runs use pretend NFTs, `dev-nft-*`), never a picture
// link sent by the player. Plus which picture URLs the game will load at all (shared/nft.js).
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { nftImage, explorer, MAX_PICKS } from '../../shared/nft.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// which pictures the game will load
ok(nftImage('ipfs://bafybeigdyrzt5/1.png') === 'https://ipfs.io/ipfs/bafybeigdyrzt5/1.png', 'an IPFS picture goes through a public gateway');
ok(nftImage('https://example.com/a.png') === 'https://example.com/a.png', 'an https picture loads as it is');
ok(!nftImage('http://example.com/a.png') && !nftImage('javascript:alert(1)') && !nftImage('data:image/svg+xml;base64,PHN2Zz4=') && !nftImage('https://x.com/a.png" onerror="x'), 'http, scripts, SVG and quote tricks get no picture');
ok(explorer('testnet', 'tx', 'abc') === 'https://suiscan.xyz/testnet/tx/abc' && explorer('localnet', 'tx', 'abc') === null, 'explorer links for testnet and mainnet, none for a local network');

const signIn = async () => {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  return { addr, token };
};
const me = (token, path, body) =>
  fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

const a = await signIn();
ok(!!a.token, 'a player signs in with a wallet');
ok((await me(null, '/me/onchain')).status === 401, "without signing in there's nothing to see");

let chain = await (await me(a.token, '/me/onchain')).json();
ok(Array.isArray(chain.items) && chain.items.length === 0 && Array.isArray(chain.activity), 'a new wallet has no Flurry items yet');
const on = chain.chain?.on === true; // (a dev server may be set up to write to a local Sui network)
ok(typeof chain.chain?.on === 'boolean' && (on ? typeof chain.chain.network === 'string' : chain.chain.network === null), `the app knows where items go: ${on ? `Sui ${chain.chain.network}` : 'kept by the game'}`);

// buy a premium look, and it shows up in the Wallet app's items
await fetch(`${API}/dev/grant?addr=${a.addr}&n=100`);
const { room } = await (await fetch(`${API}/join`)).json();
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: a.token, name: 'Collector' }));
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};
await until(() => inbox.find((m) => m.t === 'welcome'));
const n0 = inbox.length;
ws.send(JSON.stringify({ t: 'buy', sku: 'fur:e58bd3' }));
const bought = await until(() => inbox.slice(n0).find((m) => m.t === 'shop'));
ok(bought?.ok, 'bought Blossom fur at the Outfit Shop');
ws.close();
chain = await (await me(a.token, '/me/onchain')).json();
const fur = chain.items.find((i) => i.key === 'fur:e58bd3');
ok(fur?.kind === 'look' && fur.name === 'Blossom fur' && fur.fur === 'e58bd3' && (on ? ['pending', 'onchain'].includes(fur.state) : fur.state === 'kept') && fur.at > 0, `it's in the Wallet app: ${fur?.name}, ${fur?.kind}, ${fur?.state}`);

// the igloo gallery
const hang = (token, objects, network = 'mainnet') => me(token, '/me/gallery', { network, objects });
let r = await hang(a.token, ['dev-nft-a', 'dev-nft-b']);
let g = await r.json();
ok(r.status === 200 && g.picks?.length === 2 && g.picks[0].name === 'Test picture 1' && g.picks[1].object === 'dev-nft-b', 'two NFTs from your wallet go up on the walls, in order');
g = await (await me(a.token, '/me/gallery')).json();
ok(g.picks?.length === 2 && g.picks.every((p) => p.network === 'mainnet' && p.image), 'and they are remembered');
r = await hang(a.token, Array.from({ length: MAX_PICKS + 1 }, (_, i) => `dev-nft-${i}`));
ok(r.status === 400 && /Up to 6/.test((await r.json()).error), `${MAX_PICKS + 1} pictures don't fit`);
r = await hang(a.token, ['dev-nft-a', 'dev-nft-a']);
ok(r.status === 400, 'the same picture twice is refused');
r = await hang(a.token, ['dev-nft-a', 'dev-nft-notmine']);
ok(r.status === 400 && /isn't in your wallet/.test((await r.json()).error), "an NFT that isn't in your wallet is refused");
r = await hang(a.token, ['dev-nft-a'], 'devnet');
ok(r.status === 400, 'only mainnet and testnet are read');
r = await hang(a.token, ['https://example.com/picture.png']);
ok(r.status === 400, 'a picture link is not an NFT (the server only takes Sui objects)');
r = await hang(a.token, [`0x${'ab'.repeat(32)}`]);
ok(r.status === 400, "an object the server can't find in your wallet on Sui is refused");
g = await (await me(a.token, '/me/gallery')).json();
ok(g.picks?.length === 2, 'and none of that changed the walls');

const b = await signIn();
g = await (await me(b.token, '/me/gallery')).json();
ok(Array.isArray(g.picks) && g.picks.length === 0, "another player's walls are their own");
r = await hang(a.token, []);
g = await r.json();
ok(r.status === 200 && g.picks?.length === 0, 'taking them down leaves the walls bare');

console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

// Snowball Showdown wins reach Sui: two signed-in yetis join one room (one lands on each team, bots fill the rest),
// the round plays out, and the winner's win must be posted to the on-chain snowball board.
// Needs a server with a chain deployment (server/.dev.vars from chain/publish.mjs). API=http://127.0.0.1:8788
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms, step = 100) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await fn();
    if (v) return v;
    await sleep(step);
  }
  return null;
};
const chain = async () => (await fetch(`${API}/chain`, { headers: { Origin: ORIGIN } })).json();

const before = await chain();
ok(before.on && before.boards?.snowball, `server is on ${before.network} with a snowball board`);
if (!before.on || !before.boards?.snowball) process.exit(1);

async function signIn(name) {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  return { name, addr, token };
}
const players = [await signIn('Frost A'), await signIn('Frost B')];
ok(players.every((p) => p.token), 'two players signed in with fresh wallets');

const { room } = await (await fetch(`${API}/arena/join?mode=snowball`, { headers: { Origin: ORIGIN } })).json();
for (const p of players) {
  p.inbox = [];
  p.ws = new WebSocket(`${API.replace(/^http/, 'ws')}/arena-ws?room=${room}`, { headers: { Origin: ORIGIN } });
  p.ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t !== 'st') p.inbox.push(m);
  };
  await new Promise((r) => (p.ws.onopen = r));
  p.ws.send(JSON.stringify({ t: 'hello', token: p.token, name: p.name, fur: 'eef3fa', acc: [] }));
  p.id = (await until(() => p.inbox.find((m) => m.t === 'welcome'), 5000))?.id;
}
const roster = await until(() => players[0].inbox.findLast((m) => m.t === 'roster' && players.every((p) => m.fighters.some((f) => f.id === p.id))), 20000);
const teams = players.map((p) => roster?.fighters.find((f) => f.id === p.id)?.team);
ok(teams[0] !== undefined && teams[0] !== teams[1], `one of us on each team (${teams.map((t) => (t ? 'orange' : 'blue')).join(', ')}) in ${room}`);

// keep both yetis busy (wandering and throwing) so nobody counts as idle
const fight = setInterval(() => {
  for (const p of players) {
    const a = Math.random() * Math.PI * 2;
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: 'in', mx: Math.cos(a), mz: Math.sin(a), ax: Math.cos(a), az: Math.sin(a), s: Math.random() < 0.3 ? 1 : 0, r: 0 }));
  }
}, 250);
const over = await until(() => players[0].inbox.find((m) => m.t === 'over'), 200000, 250);
clearInterval(fight);
for (const p of players) p.ws.close();
ok(!!over, `round over: ${over?.score?.join(':')}, ${over?.winner === null ? 'a draw' : `${over?.winner ? 'orange' : 'blue'} wins`}`);
if (!over || over.winner === null) {
  console.log('(a draw posts no win: run it again)');
  process.exit(process.exitCode ?? 0);
}
const winner = players[teams.indexOf(over.winner)];

// the ledger flushes its chain queue in batches: wait for a fresh, successful batch with nothing left pending
const t0 = Date.now() - 1000;
const after = await until(async () => {
  const s = await chain();
  const fresh = (s.last ?? []).filter((l) => l.at >= t0);
  return s.pending === 0 && fresh.length && fresh.every((l) => !l.error) ? s : null;
}, 60000, 1000);
ok(!!after, `chain batch sent: ${after?.last?.[0]?.digest ?? 'nothing'}`);

// read the board straight from Sui
const { execFileSync } = await import('node:child_process');
const out = execFileSync(process.execPath, ['chain/read.mjs', '--network', before.network], { encoding: 'utf8' });
const line = out.split('\n').find((l) => l.startsWith('[read] snowball board')) ?? '';
ok(line.includes(winner.addr.slice(0, 10)) || line.includes(winner.name), `on-chain snowball board has ${winner.name}: ${line.replace('[read] ', '')}`);

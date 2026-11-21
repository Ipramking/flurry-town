// Trophies against `wrangler dev`: two signed-in yetis play a Snowball Showdown round (one on each team), the winner
// gets "trophy" messages (at least their first win), the town's welcome then lists them, and nobody gets one twice.
// API=http://127.0.0.1:8788 [TOKEN_OUT=file] node test/trophies.mjs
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

async function signIn(name) {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  return { name, addr, token };
}

async function arenaRound(players) {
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
  const fight = setInterval(() => {
    for (const p of players) {
      const a = Math.random() * Math.PI * 2;
      if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: 'in', mx: Math.cos(a), mz: Math.sin(a), ax: Math.cos(a), az: Math.sin(a), s: Math.random() < 0.3 ? 1 : 0, r: 0 }));
    }
  }, 250);
  const over = await until(() => players[0].inbox.find((m) => m.t === 'over'), 200000, 250);
  clearInterval(fight);
  await sleep(1500); // trophy messages follow the payout
  for (const p of players) p.ws.close();
  return { over, teams, room };
}

const players = [await signIn('Cup A'), await signIn('Cup B')];
ok(players.every((p) => p.token), 'two players signed in with fresh wallets');
let round = await arenaRound(players);
if (round.over && round.over.winner === null) round = await arenaRound(players); // a draw has no winner: once more
ok(!!round.over && round.over.winner !== null, `round over in ${round.room}: ${round.over?.score?.join(':')}`);
const winner = players[round.teams.indexOf(round.over?.winner)];
const loser = players.find((p) => p !== winner);
const got = winner?.inbox.filter((m) => m.t === 'trophy') ?? [];
ok(got.some((t) => t.key === 'win:snowball'), `winner's trophies: ${got.map((t) => t.key).join(', ') || 'none'}`);
ok(got.every((t) => t.title && t.image && typeof t.minted === 'boolean'), 'each says what it is and whether it was minted');
const loserGot = loser?.inbox.filter((m) => m.t === 'trophy' && m.key.startsWith('win:')) ?? [];
ok(loserGot.length === 0, 'the losing side gets no win trophy');

// the town remembers them
const town = await (await fetch(`${API}/join`, { headers: { Origin: ORIGIN } })).json().catch(() => ({}));
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${town.room ?? 'town-1'}`, { headers: { Origin: ORIGIN } });
const inbox = [];
ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: winner.token, name: winner.name, fur: 'eef3fa', acc: [] }));
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'), 8000);
const keys = (welcome?.trophies ?? []).map((t) => t.key);
ok(got.every((t) => keys.includes(t.key)), `the town's welcome lists them: ${keys.join(', ')}`);
ws.close();

// a second win doesn't award the first-win trophy again
const again = await arenaRound([winner, loser]);
const twice = winner.inbox.filter((m) => m.t === 'trophy' && m.key === 'win:snowball');
ok(twice.length === 0, `no repeats (${again.over?.winner === null ? 'a draw' : 'another round played'})`);
// TOKEN_OUT=<file>: keep the winner's session token for a trophy-case screenshot (a throwaway test wallet)
if (process.env.TOKEN_OUT && winner?.token) (await import('node:fs')).writeFileSync(process.env.TOKEN_OUT, winner.token);
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

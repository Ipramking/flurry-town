// Belongings and a world that remembers (GTA pass, lane I), against `wrangler dev` (DEV_TOOLS=1):
// 1) a townsfolk's ride can't be taken without asking; asking gets a yes, or "do me a favour first"; a borrowed ride
//    brought back to their igloo is thanked for;
// 2) a wallet player who buys a sled finds it waiting outside the Powder Garage;
// 3) logging out and back in: you're where you left off, your sled is where you left it, and you still carry your log;
// 4) the phone's "Bring it to me": the Powder Garage drives your sled to the road nearest you in half a minute.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SPAWNS, vehicleId } from '../../shared/vehicles.js';
import { FIRES, pileOf } from '../../shared/camps.js';
import { snap } from '../../shared/routes.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function join(token, x = 0, z = 30, fresh = false) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
  const inbox = [];
  let last = null;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 's') last = m.p;
    else inbox.push(m);
  };
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token, name: 'Keeper', fur: 'eef3fa', acc: [], x, z, fresh }));
  const send = (m) => ws.send(JSON.stringify(m));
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
  let at = welcome?.spot ? { x: welcome.spot.x, z: welcome.spot.z } : { x, z };
  const walk = async (tx, tz, stop = 0, a = 'run') => {
    while (Math.hypot(tx - at.x, tz - at.z) > stop + 0.1) {
      const d = Math.hypot(tx - at.x, tz - at.z);
      const s = Math.min(0.85, d - stop);
      at = { x: at.x + ((tx - at.x) / d) * s, z: at.z + ((tz - at.z) / d) * s };
      send({ t: 'move', x: at.x, z: at.z, ry: 0, a });
      await sleep(100);
    }
  };
  return { ws, inbox, send, until, welcome, walk, at: () => at, last: () => last };
}

// ---- 1) borrowing, as a guest
await fetch(`${API}/dev/clock?room=town-1&h=11`); // late morning: the townsfolk are out at work
const G = await join(null);
const ride = SPAWNS.find((s) => s.lends && s.kind === 'sled');
await G.walk(ride.x + 1.2, ride.z, 0);
let n = G.inbox.length;
G.send({ t: 'mount', id: ride.id });
const no = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'toast'));
ok(/Ask .* borrow/.test(no?.text ?? ''), `can't take it without asking: "${no?.text}"`);
// find an owner who lends and is out and about, and go and ask
const bots = new Map((G.welcome.players ?? []).filter((p) => p.npc).map((p) => [p.npc, p.id]));
await sleep(600);
const owner = SPAWNS.filter((s) => s.lends && bots.has(s.npc)).map((s) => ({ s, e: (G.last() ?? []).find((e) => e[0] === bots.get(s.npc)) })).find((o) => o.e && o.e[4] !== 'inside');
ok(!!owner, `${owner?.s?.npcName ?? 'nobody'} is out and about, with a ${owner?.s?.kind}`);
let answer = null;
if (owner) {
  for (let k = 0; k < 40 && !answer; k++) {
    const e = (G.last() ?? []).find((q) => q[0] === bots.get(owner.s.npc));
    if (!e) break;
    if (Math.hypot(e[1] - G.at().x, e[2] - G.at().z) > 2.5) {
      await G.walk(e[1], e[2], 2, 'walk');
      continue;
    }
    n = G.inbox.length;
    G.send({ t: 'talk', npc: owner.s.npc });
    const chat = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'npc'), 3000);
    if (!chat) continue;
    ok(chat.choices.some(([c]) => c === 'borrow'), `talking to ${owner.s.npcName}: "${chat.choices.find(([c]) => c === 'borrow')?.[1]}"`);
    n = G.inbox.length;
    G.send({ t: 'choose', npc: owner.s.npc, c: 'borrow' });
    answer = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'vehlend' || (m.t === 'npc' && m.npc === owner.s.npc)), 3000);
  }
}
const lent = answer?.t === 'vehlend' ? answer : G.inbox.find((m) => m.t === 'vehlend' && m.to === G.welcome.id);
const favour = answer?.t === 'npc' && answer.choices.some(([c]) => c === 'job');
ok(!!lent || favour, lent ? `${owner.s.npcName} lends it: "Go on then!"` : `${owner?.s?.npcName} wants a favour first: "${answer?.line}"`);
if (lent) {
  // ride it a little way and bring it back beside their igloo: they say thanks
  await G.walk(owner.s.x + 1.2, owner.s.z, 0);
  G.send({ t: 'mount', id: owner.s.id });
  const on = await G.until(() => G.inbox.find((m) => m.t === 'veh' && m.id === owner.s.id && m.rider === G.welcome.id));
  ok(!!on, 'hopped on the borrowed ride');
  for (let i = 0; i < 10; i++) {
    G.send({ t: 'move', x: owner.s.x + Math.sin(owner.s.ry) * i * 0.6, z: owner.s.z + Math.cos(owner.s.ry) * i * 0.6, ry: owner.s.ry, a: 'sled' });
    await sleep(100);
  }
  n = G.inbox.length;
  G.send({ t: 'dismount', x: owner.s.x + 2, z: owner.s.z, ry: owner.s.ry });
  const thanks = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'toast'));
  ok(/Thanks/.test(thanks?.text ?? ''), `brought it back: "${thanks?.text}"`);
}
// the yes path, and bringing it back (as if they'd said yes)
const loaner = SPAWNS.find((s) => s.lends && s.kind === 'sled' && s.id !== owner?.s?.id);
const lendTo = async (ms = 0) => fetch(`${API}/dev/lend?room=town-1&id=${loaner.id}&to=${G.welcome.id}&ms=${ms}`);
await lendTo();
await G.walk(loaner.x + 1.2, loaner.z, 0);
G.send({ t: 'mount', id: loaner.id });
const on = await G.until(() => G.inbox.find((m) => m.t === 'veh' && m.id === loaner.id && m.rider === G.welcome.id));
ok(!!on, `a lent ride: hopped on ${loaner.npcName}'s sled`);
const away = (k) => ({ x: loaner.x + Math.sin(loaner.ry) * k, z: loaner.z + Math.cos(loaner.ry) * k });
for (let i = 1; i <= 8; i++) {
  G.send({ t: 'move', ...away(i * 0.7), ry: loaner.ry, a: 'sled' });
  await sleep(100);
}
for (let i = 8; i >= 0; i--) {
  G.send({ t: 'move', ...away(i * 0.7), ry: loaner.ry, a: 'sled' });
  await sleep(100);
}
n = G.inbox.length;
G.send({ t: 'dismount', ...away(0.5), ry: loaner.ry });
const thanks = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'toast'));
const home = G.inbox.slice(n).find((m) => m.t === 'vehlend' && m.id === loaner.id && m.to === 0);
ok(/Thanks/.test(thanks?.text ?? '') && !!home, `brought it back beside ${loaner.npcName}'s igloo: "${thanks?.text}"`);
// overdue: lent for 2 s, left away from their igloo; they fetch it home (and aren't pleased)
await lendTo(2000);
G.send({ t: 'mount', id: loaner.id });
await G.until(() => G.inbox.filter((m) => m.t === 'veh' && m.id === loaner.id && m.rider === G.welcome.id).length >= 2);
for (let i = 1; i <= 15; i++) {
  G.send({ t: 'move', ...away(i * 0.8), ry: loaner.ry, a: 'sled' });
  await sleep(100);
}
n = G.inbox.length;
G.send({ t: 'dismount', ...away(12), ry: loaner.ry });
const fetched = await G.until(() => G.inbox.slice(n).find((m) => m.t === 'toast' && /fetched/.test(m.text)), 6000);
const backHome = G.inbox.slice(n).find((m) => m.t === 'veh' && m.id === loaner.id && Math.hypot(m.x - loaner.x, m.z - loaner.z) < 0.1);
ok(!!fetched && !!backHome, `kept it too long: "${fetched?.text}"`);
G.ws.close();
await fetch(`${API}/dev/clock?room=town-1&h=clear`);

// ---- 2) and 3) a wallet player: buy a sled, take a log, log out, come back
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
ok(!!token, 'a wallet signs in');
await fetch(`${API}/dev/grant?addr=${addr}&n=200`);
const W = await join(token, 0, 30, true);
ok(W.welcome && !W.welcome.spot, 'first visit: nowhere remembered yet');
n = W.inbox.length;
W.send({ t: 'buy', sku: 'gear:sled' });
const bought = await W.until(() => W.inbox.slice(n).find((m) => m.t === 'vehadd'));
const waiting = W.inbox.slice(n).find((m) => m.t === 'toast' && /waiting outside/.test(m.text));
ok(bought?.v?.[0] === vehicleId(addr, 'sled') && !!waiting, `bought a sled: "${waiting?.text}"`);
// ride the sled out to the first Outskirts camp, take a log off the woodpile, and log out there
const camp = FIRES[0];
const pile = pileOf(camp);
await W.walk(bought.v[2] + 1.2, bought.v[3], 0);
W.send({ t: 'mount', id: bought.v[0] });
await W.until(() => W.inbox.find((m) => m.t === 'veh' && m.id === bought.v[0] && m.rider === W.welcome.id));
await W.walk(pile.x + 3, pile.z, 0, 'sled');
W.send({ t: 'dismount', x: W.at().x, z: W.at().z, ry: 0 });
await sleep(400);
await W.walk(pile.x + 1, pile.z, 0, 'walk');
n = W.inbox.length;
W.send({ t: 'camp', do: 'take', id: camp.id });
const got = await W.until(() => W.inbox.slice(n).find((m) => m.t === 'logs'));
ok(got?.n === 1, 'took a log off the woodpile');
const left = W.at();
W.ws.close();
await sleep(1200);
const W2 = await join(token, 0, 30, true);
const sp = W2.welcome?.spot;
ok(sp && Math.hypot(sp.x - left.x, sp.z - left.z) < 1, `back where you logged out (${sp?.x}, ${sp?.z})`);
ok(W2.welcome?.logs === 1, `still carrying your log (${W2.welcome?.logs})`);
const sled = (W2.welcome?.vehicles ?? []).find((r) => r[0] === vehicleId(addr, 'sled'));
ok(sled && Math.hypot(sled[2] - (pile.x + 3), sled[3] - pile.z) < 4, `your sled is where you left it, by the campfire (${sled?.[2]}, ${sled?.[3]})`);
// ---- 4) "Bring it to me" (the phone)
const road = snap(sp.x, sp.z, false);
n = W2.inbox.length;
W2.send({ t: 'bring', kind: 'sled' });
const coming = await W2.until(() => W2.inbox.slice(n).find((m) => m.t === 'toast' && /bringing/.test(m.text)));
ok(!!coming, `asked for it: "${coming?.text}"`);
W2.send({ t: 'bring', kind: 'sled' });
const again = await W2.until(() => W2.inbox.slice(n).find((m) => m.t === 'toast' && /on its way/.test(m.text)));
ok(!!again, `asked again: "${again?.text}"`);
const here = await W2.until(() => W2.inbox.slice(n).find((m) => m.t === 'veh' && m.id === vehicleId(addr, 'sled') && !m.rider), 40000);
ok(here && Math.hypot(here.x - road.x, here.z - road.z) < 4, `it came to the road nearest you (${here?.x}, ${here?.z}; the road at ${road.x.toFixed(1)}, ${road.z.toFixed(1)})`);
W2.ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

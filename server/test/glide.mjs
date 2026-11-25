// Mount Frosty upgraded (GTA pass, lane L), against `wrangler dev` (DEV_TOOLS=1):
// 1) the mountain's staff are at work by day (the lift operators, the Summit Shop, the glider instructor...);
// 2) no glider, no flight; rent one at the Summit Shop (inside the hut) and you can launch from the ramp;
// 3) a flight through every ring of the Sky Slalom, landing soft on the plaza's target, pays (a medal and a bullseye);
// 4) faster than a glider can fly doesn't count; launching away from the ramp doesn't work; a hard landing hurts.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { LAUNCH_TOP, LAUNCH_LIP, SLALOM, TARGETS, deckY } from '../../shared/glider.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function join(token, x, z) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
  const inbox = [];
  let last = null;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 's') last = m.p;
    else inbox.push(m);
  };
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token, name: 'Pilot', fur: 'eef3fa', acc: [], x, z, fresh: true }));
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
  // move in steps of up to `step` m every 100 ms (a walk is 0.85; a glide up to 2.8)
  const go = async (tx, tz, { a = 'run', step = 0.85, y = null } = {}) => {
    while (Math.hypot(tx - at.x, tz - at.z) > 0.1) {
      const d = Math.hypot(tx - at.x, tz - at.z);
      const s = Math.min(step, d);
      at = { x: at.x + ((tx - at.x) / d) * s, z: at.z + ((tz - at.z) / d) * s };
      send({ t: 'move', x: at.x, z: at.z, ry: 0, a, y: y ?? undefined, g: a === 'glide' ? 'glider' : undefined });
      await sleep(100);
    }
  };
  return { ws, inbox, send, until, welcome, go, at: () => at, last: () => last };
}

// a wallet (rentals cost Flakes)
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
ok(!!token, 'a wallet signs in');
await fetch(`${API}/dev/grant?addr=${addr}&n=200`);
await fetch(`${API}/dev/clock?room=town-1&h=11`); // late morning: the staff are at their posts
const P = await join(token, LAUNCH_TOP.x + 1, LAUNCH_TOP.z - 1);

// ---- 1) the staff
const staff = ['chip', 'tilly', 'coach', 'ridge', 'mitts', 'fondue', 'peaks', 'gale'];
const bots = new Map((P.welcome?.players ?? []).filter((p) => p.npc).map((p) => [p.npc, p]));
ok(staff.every((k) => bots.has(k)), `the mountain's staff: ${staff.filter((k) => bots.has(k)).map((k) => bots.get(k).name).join(', ')}`);
ok((P.welcome?.npcs ?? []).some((s) => s.npc === 'flagg'), 'Starter Flagg (a snowman) at the start gate');
const galeId = bots.get('gale')?.id;
// (if the test starts at night she's home at the Summit Hut: give her up to a minute to walk over to her post)
let gale = null;
for (let i = 0; i < 120; i++) {
  await sleep(500);
  gale = (P.last() ?? []).find((e) => e[0] === galeId);
  if (gale && gale[4] !== 'inside' && Math.hypot(gale[1] - LAUNCH_TOP.x, gale[2] - LAUNCH_TOP.z) < 40) break;
}
ok(gale && gale[4] !== 'inside' && Math.hypot(gale[1] - LAUNCH_TOP.x, gale[2] - LAUNCH_TOP.z) < 40, `Captain Gale is out at the launch (${gale?.[1]}, ${gale?.[2]})`);

// ---- 2) no glider, no flight; rent one
let n = P.inbox.length;
P.send({ t: 'launch' });
const nope = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'toast' || m.t === 'glide'));
ok(nope?.t === 'toast' && /need a glider/.test(nope.text), `no glider: "${nope?.text}"`);
P.send({ t: 'move', x: P.at().x, z: P.at().z, ry: 0, a: 'inside' }); // in at the Summit Shop's counter
await sleep(200);
n = P.inbox.length;
P.send({ t: 'counter', shop: 'summit', item: 'glider' });
const rented = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'rented'));
const note = P.inbox.slice(n).find((m) => m.t === 'toast');
ok(rented?.what === 'glider' && rented.until > Date.now() + 25 * 60000, `rented a glider: "${note?.text}"`);
await sleep(700);
P.send({ t: 'counter', shop: 'summit', item: 'wax' });
const waxed = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'rented' && m.what === 'wax'));
ok(!!waxed, 'waxed my board (a few hours)');

// launching away from the ramp: no
await P.go(LAUNCH_TOP.x + 14, LAUNCH_TOP.z);
n = P.inbox.length;
P.send({ t: 'launch' });
const far = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'toast' || m.t === 'glide'));
ok(far?.t === 'toast' && /launch ramp/.test(far.text), `away from the ramp: "${far?.text}"`);

// ---- 3) the Sky Slalom, then a soft landing on the plaza's bullseye
await P.go(LAUNCH_TOP.x, LAUNCH_TOP.z);
n = P.inbox.length;
P.send({ t: 'launch' });
const go = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'glide' || m.t === 'toast'));
ok(go?.t === 'glide' && go.ok, 'with a glider, at the top of the ramp: off you go');
await P.go(LAUNCH_LIP.x, LAUNCH_LIP.z, { a: 'glide', step: 1.1, y: deckY(1) });
// a cheat's straight line far faster than any glider: those moves don't count (the server keeps you where you were)
const before = P.at();
P.send({ t: 'move', x: before.x + 60, z: before.z + 60, ry: 0, a: 'glide', y: 170 });
await sleep(400);
const me = (P.last() ?? []).find((e) => e[0] === P.welcome.id);
ok(me && Math.hypot(me[1] - before.x, me[2] - before.z) < 3, 'a jump of 85 m in a tenth of a second is ignored');
for (const [x, y, z] of SLALOM) await P.go(x, z, { a: 'glide', step: 2.4, y });
const plaza = TARGETS.find((t) => t.key === 'plaza');
await P.go(plaza.x + 1, plaza.z, { a: 'glide', step: 2.4, y: 2 });
const seen = (P.last() ?? []).find((e) => e[0] === P.welcome.id);
ok(seen && seen[4] === 'glide' && seen[5] === 'glider' && Number.isFinite(seen[6]), `everyone sees you up there (height ${seen?.[6]})`);
n = P.inbox.length;
P.send({ t: 'land', soft: true, rings: SLALOM.length, vy: -1.4 });
const landed = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'landed'));
ok(landed?.soft && landed.slalom?.medal === 'Gold', `the Sky Slalom in ${landed?.slalom?.secs} s: ${landed?.slalom?.medal}`);
ok(landed?.target?.ring === 0 && landed.target.name === 'the plaza', `a bullseye on the plaza (${landed?.target?.d} m out)`);
ok(landed?.pay === 37, `paid ${landed?.pay} Flakes (25 for gold, 12 for the bullseye)`);

// ---- 4) a hard landing hurts (and pays nothing); the rings missed don't count
await P.go(LAUNCH_TOP.x, LAUNCH_TOP.z); // (a long walk back up: the test walks fast)
n = P.inbox.length;
P.send({ t: 'launch' });
await P.until(() => P.inbox.slice(n).find((m) => m.t === 'glide'));
await P.go(LAUNCH_LIP.x, LAUNCH_LIP.z + 40, { a: 'glide', step: 2.0, y: 150 });
n = P.inbox.length;
P.send({ t: 'land', soft: false, rings: 9, vy: -9 });
const hard = await P.until(() => P.inbox.slice(n).find((m) => m.t === 'landed'));
const hp = P.inbox.slice(n).find((m) => m.t === 'hp');
ok(hard && !hard.soft && hard.hurt > 8 && !hard.pay && !hard.slalom, `a hard landing: -${hard?.hurt} Health, no pay, no slalom (rings: ${hard?.rings ?? 0})`);
ok(!hp || hp.hp < 100, `Health now ${hp?.hp ?? '?'}`);

P.ws.close();
await fetch(`${API}/dev/clock?room=town-1&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

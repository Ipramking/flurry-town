// Gear and scuffles (lane G) against `wrangler dev` (DEV_TOOLS=1): gear you don't own stays off the wheel; each piece's
// range, facing and cooldown are the server's; snowballs run out and are scooped up again; a lock-on turns a throw
// to its target, never behind you; townsfolk react by temper (throw one back, run off, call the Patrol); Q is a
// three-hit combo; a roll dodges a hit; players can't hurt each other in the village, only out in the Wilds, where
// a shovel knocks you down.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { TOOLS, AMMO_MAX, SCOOP_N, COMBO_REST, DOWN_MS, temperOf, PVP_R } from '../../shared/gear.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const room = 'town-1';
const until = async (fn, ms = 6000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(40);
  }
  return null;
};

async function wallet() {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress().toLowerCase();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  return { addr, token };
}

async function join(tok, name) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const c = { ws, inbox: [], welcome: null, last: null };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 'welcome') c.welcome = m;
    if (m.t === 's') c.last = m;
    else c.inbox.push(m);
  };
  await new Promise((res) => (ws.onopen = res));
  ws.send(JSON.stringify({ t: 'hello', token: tok, name, fur: 'eef3fa', acc: [] }));
  await until(() => c.welcome);
  await until(() => c.last, 5000);
  const me = c.last?.p.find((q) => q[0] === c.welcome.id);
  c.pos = me ? { x: me[1], z: me[2] } : { x: 0, z: 7 };
  c.ry = 0;
  c.send = (m) => ws.send(JSON.stringify(m));
  c.since = () => c.inbox.length;
  c.next = (t, from, pred = () => true, ms = 6000) => until(() => c.inbox.slice(from).find((m) => m.t === t && pred(m)), ms);
  c.posOf = (id) => {
    const e = c.last?.p.find((q) => q[0] === id);
    return e ? { x: e[1], z: e[2] } : null;
  };
  c.step = (x, z, a = 'run') => {
    c.ry = Math.atan2(x - c.pos.x, z - c.pos.z) || c.ry;
    c.pos = { x, z };
    c.send({ t: 'move', x, z, ry: c.ry, a });
  };
  c.goTo = async (x, z, stop = 0.6) => {
    for (let i = 0; i < 3000 && Math.hypot(x - c.pos.x, z - c.pos.z) > stop; i++) {
      const d = Math.hypot(x - c.pos.x, z - c.pos.z);
      const s = Math.min(0.75, d - stop + 0.05);
      c.step(c.pos.x + ((x - c.pos.x) / d) * s, c.pos.z + ((z - c.pos.z) / d) * s);
      await sleep(100);
    }
  };
  // walk up to someone (they move about): stop this far off
  c.near = async (id, stop) => {
    for (let i = 0; i < 1500; i++) {
      const p = c.posOf(id);
      if (!p) return false;
      const d = Math.hypot(p.x - c.pos.x, p.z - c.pos.z);
      if (d <= stop + 0.3 && d >= stop - 1.5) return true;
      const toward = d > stop ? 1 : -1;
      const s = Math.min(0.75, Math.abs(d - stop) + 0.05) * toward;
      c.step(c.pos.x + ((p.x - c.pos.x) / d) * s, c.pos.z + ((p.z - c.pos.z) / d) * s);
      await sleep(100);
    }
    return false;
  };
  // the heading from here to them (offset: turned away by that much)
  c.face = (id, off = 0) => {
    const p = c.posOf(id);
    return p ? Math.atan2(p.x - c.pos.x, p.z - c.pos.z) + off : c.ry;
  };
  return c;
}

const { addr, token } = await wallet();
await fetch(`${API}/dev/clock?room=${room}&h=11`);
const a = await join(token, 'Scrapper');
await fetch(`${API}/dev/heat?room=${room}&id=${a.welcome.id}&n=0&off=1`); // (not about the Snow Patrol: lane D's test is)
ok(a.welcome.tool === 'snowball' && a.welcome.ammo === AMMO_MAX, `in hand at the start: ${a.welcome.tool}, ${a.welcome.ammo} of them`);

// gear you don't own stays off the wheel; buy it at the Powder Garage and it's yours to hold
let n = a.since();
a.send({ t: 'tool', g: 'shovel' });
let r = await a.next('tool', n);
ok(r?.g === 'snowball' && /Powder Garage/.test(r?.error ?? ''), `a shovel you haven't bought: "${r?.error}"`);
await fetch(`${API}/dev/grant?addr=${addr}&n=300`);
await fetch(`${API}/dev/grant?addr=${addr}&n=300`);
for (const sku of ['gear:shovel', 'gear:slingshot']) {
  await sleep(900);
  n = a.since();
  a.send({ t: 'buy', sku });
  await a.next('shop', n, (m) => m.sku === sku);
}
const b = await join(null, 'Bystander');
n = a.since();
const nb = b.since();
a.send({ t: 'tool', g: 'shovel' });
r = await a.next('tool', n, (m) => m.g === 'shovel');
const held = await b.next('held', nb, (m) => m.id === a.welcome.id && m.g === 'shovel');
ok(r?.g === 'shovel' && !!held, 'bought a shovel and a slingshot: the shovel in hand, and others see it');
a.send({ t: 'tool', g: 'snowball' });
await sleep(200);

// townsfolk out and about, by temper
const folk = (a.welcome.players ?? []).filter((p) => p.bot && p.npc).map((p) => ({ id: p.id, npc: p.npc, temper: temperOf(p.npc, p.role ?? '') }));
const outside = (id) => (a.last?.p.find((q) => q[0] === id) ?? [])[4] !== 'inside';
const pick = (temper) => folk.filter((f) => f.temper === temper && a.posOf(f.id) && outside(f.id) && Math.hypot(a.posOf(f.id).x, a.posOf(f.id).z) < 95).sort((p, q) => Math.hypot(a.posOf(p.id).x - a.pos.x, a.posOf(p.id).z - a.pos.z) - Math.hypot(a.posOf(q.id).x - a.pos.x, a.posOf(q.id).z - a.pos.z))[0];
const playful = pick('playful');
const timid = pick('timid');
const stern = pick('stern');
ok(!!playful && !!timid && !!stern, `townsfolk of every temper about: ${playful?.npc} (playful), ${timid?.npc} (timid), ${stern?.npc} (stern)`);

// a snowball: 12 m. From 15 m off, it falls short; the slingshot reaches
await a.near(playful.id, 15);
n = a.since();
a.send({ t: 'throw', ry: a.face(playful.id) });
const ammo1 = await a.next('ammo', n);
await sleep(400);
const short = !a.inbox.slice(n).some((m) => m.t === 'hit' && m.id === playful.id);
ok(short && ammo1?.n === AMMO_MAX - 1, `a snowball at someone 15 m off falls short (${ammo1?.n} snowballs left)`);
n = a.since();
a.send({ t: 'throw', ry: a.face(playful.id) });
await sleep(250);
ok(!a.inbox.slice(n).some((m) => m.t === 'ammo'), `two throws inside ${TOOLS.snowball.cd} ms: the second doesn't go`);
await sleep(TOOLS.snowball.cd);
a.send({ t: 'tool', g: 'slingshot' });
await a.next('tool', n, (m) => m.g === 'slingshot');
await a.near(playful.id, 15);
n = a.since();
a.send({ t: 'use', ry: a.face(playful.id), target: playful.id });
r = await a.next('hit', n, (m) => m.by === a.welcome.id, 3000);
const mood = await a.next('react', n, (m) => m.id === playful.id, 3000);
ok(r?.id === playful.id && r.g === 'slingshot', `the slingshot reaches ${playful.npc} 15 m off`);
if (!(r?.id === playful.id)) console.log('   (got:', JSON.stringify(a.inbox.slice(n).filter((m) => !['chat', 'na'].includes(m.t)).map((m) => [m.t, m.id ?? m.n ?? m.g, m.by]).slice(0, 12)), 'dist', a.posOf(playful.id) && Math.round(Math.hypot(a.posOf(playful.id).x - a.pos.x, a.posOf(playful.id).z - a.pos.z)), ')');
const hp0 = 100;
const back = await a.next('hit', n, (m) => m.by === playful.id && m.id === a.welcome.id, 4000);
const ouch = await a.next('hp', n, (m) => m.hit, 3000);
ok(mood?.mood === 'playful' && !!back && ouch?.hp < hp0, `${playful.npc} is playful: throws one back (Health ${ouch?.hp})`);

// hit again within a minute: even a playful one calls the Patrol
await sleep(2600); // (they react once in a while: a combo is one scuffle)
await a.near(playful.id, 12);
n = a.since();
a.send({ t: 'use', ry: a.face(playful.id), target: playful.id });
await a.next('hit', n, (m) => m.by === a.welcome.id);
const mood2 = await a.next('react', n, (m) => m.id === playful.id, 3000);
ok(mood2?.mood === 'stern', `${playful.npc} hit again within a minute: calls the Patrol instead`);
if (mood2?.mood !== 'stern') console.log('   (got:', JSON.stringify(a.inbox.slice(n).filter((m) => !['na'].includes(m.t)).map((m) => [m.t, m.id ?? m.n ?? m.g, m.by, m.mood ?? (m.text ?? '').slice(0, 30)]).slice(0, 12)), ')');

// a lock-on: turned 50 degrees away, a throw at your target still goes to it; without one it misses; never behind
a.send({ t: 'tool', g: 'snowball' });
await sleep(300);
await a.near(timid.id, 8);
n = a.since();
a.send({ t: 'throw', ry: a.face(timid.id, 0.87) });
await sleep(500);
ok(!a.inbox.slice(n).some((m) => m.t === 'hit' && m.id === timid.id), 'turned 50 degrees off, no lock-on: it misses');
await sleep(TOOLS.snowball.cd);
n = a.since();
a.send({ t: 'throw', ry: a.face(timid.id, Math.PI), target: timid.id });
await sleep(500);
ok(!a.inbox.slice(n).some((m) => m.t === 'hit' && m.id === timid.id), 'locked on, but they\'re behind you: no');
await sleep(TOOLS.snowball.cd);
await a.near(timid.id, 8);
n = a.since();
const was = a.posOf(timid.id);
a.send({ t: 'throw', ry: a.face(timid.id, 0.87), target: timid.id });
r = await a.next('hit', n, (m) => m.by === a.welcome.id, 3000);
const ran = await a.next('react', n, (m) => m.id === timid.id, 3000);
await sleep(2600);
const now = a.posOf(timid.id);
ok(r?.id === timid.id, `locked on to ${timid.npc}, 50 degrees off: it goes to them`);
ok(ran?.mood === 'timid' && now && was && Math.hypot(now.x - was.x, now.z - was.z) > 4, `${timid.npc} is timid: runs off (${now && was ? Math.round(Math.hypot(now.x - was.x, now.z - was.z)) : '?'} m)`);

// a stern one calls the Snow Patrol
await sleep(TOOLS.snowball.cd);
await a.near(stern.id, 7);
n = a.since();
a.send({ t: 'throw', ry: a.face(stern.id), target: stern.id });
const called = await a.next('chat', n, (m) => m.id === stern.id && /Patrol/i.test(m.text), 3000);
ok(!!called, `${stern.npc} is stern: "${called?.text}"`);

// ---- player against player: not in the village
const g = b;
await Promise.all([a.goTo(2, 40), g.goTo(2, 44)]);
a.send({ t: 'tool', g: 'snowball' });
await sleep(400);
n = g.since();
a.send({ t: 'throw', ry: 0, target: g.welcome.id });
await sleep(700);
ok(!g.inbox.slice(n).some((m) => m.t === 'hp' && m.hit), 'in the village a snowball at another player does nothing');

// out in the Wilds: a snowball hurts a little; a roll dodges one; a shovel knocks them down
await Promise.all([a.goTo(0, PVP_R + 20), g.goTo(0, PVP_R + 24)]);
a.ry = 0;

// out of snowballs: it says so; scoop up a handful
let left = null;
for (let i = 0; i < AMMO_MAX + 2; i++) {
  n = a.since();
  a.send({ t: 'throw', ry: Math.PI }); // (at nobody: back toward the fence)
  const m = await a.next('ammo', n, () => true, 1500);
  if (m) left = m;
  if (m?.empty) break;
  await sleep(TOOLS.snowball.cd + 40);
}
n = a.since();
a.send({ t: 'scoop' });
const scooped = await a.next('ammo', n, (m) => m.scooped);
ok(left?.empty && left.n === 0 && scooped?.n === SCOOP_N, `out of snowballs: "empty"; a scoop: ${scooped?.n} more`);

// Q: shove, shove, belly bump (and a rest after the bump)
n = a.since();
for (let i = 0; i < 4; i++) {
  a.send({ t: 'shove', ry: Math.PI });
  await sleep(380);
}
const combos = a.inbox.slice(n).filter((m) => m.t === 'combo' && m.id === a.welcome.id).map((m) => m.n);
await sleep(COMBO_REST);
n = a.since();
a.send({ t: 'shove', ry: Math.PI });
const fresh = await a.next('combo', n, (m) => m.id === a.welcome.id);
ok(combos.join() === '1,2,3' && fresh?.n === 1, `Q four times: ${combos.join(', ')} (the fourth waits out the rest), then a fresh one: ${fresh?.n}`);


await sleep(TOOLS.snowball.cd);
n = g.since();
a.send({ t: 'throw', ry: 0, target: g.welcome.id });
let hit = await g.next('hp', n, (m) => m.hit, 3000);
ok(hit?.hit === TOOLS.snowball.pvp, `out past the fence: a snowball, -${hit?.hit} Health`);
await sleep(TOOLS.snowball.cd);
n = g.since();
g.send({ t: 'dodge' });
const rolled = await g.next('dodge', n, () => true, 2000);
a.send({ t: 'throw', ry: 0, target: g.welcome.id });
const dodged = await g.next('dodged', n, () => true, 2000);
ok(!!rolled && !!dodged && !g.inbox.slice(n).some((m) => m.t === 'hp' && m.hit), 'mid-roll: the snowball misses');
n = g.since();
g.send({ t: 'dodge' });
await sleep(300);
ok(!g.inbox.slice(n).some((m) => m.t === 'dodge'), 'and another roll straight away: not yet');
a.send({ t: 'tool', g: 'shovel' });
await sleep(1300);
await a.goTo(0, PVP_R + 22.2);
n = g.since();
a.send({ t: 'use', ry: 0 });
const down = await g.next('knock', n, (m) => m.down === DOWN_MS, 3000);
hit = await g.next('hp', n, (m) => m.hit, 3000);
ok(!!down && hit?.hit === TOOLS.shovel.pvp, `a shovel swing: knocked down for ${down?.down} ms, -${hit?.hit} Health`);
n = a.since();
g.send({ t: 'throw', ry: Math.PI, target: a.welcome.id });
await sleep(500);
ok(!a.inbox.slice(n).some((m) => m.t === 'hp' && m.hit), 'while they\'re down they can\'t throw');

a.ws.close();
g.ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});
await fetch(`${API}/dev/upright?room=${room}`).catch(() => {}); // (any snowman a stray snowball knocked over)
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

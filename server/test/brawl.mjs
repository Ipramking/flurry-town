// Ice Brawl (GTA pass, lane N7) against `wrangler dev`: matchmaking into a brawl room, bots fill the circle, the
// server moves us, a shove, a Belly Slide (wind up, let go), a Spin, power-ups turn up on the ice, and sliding off the
// edge puts you out; the round ends with places.
const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { room } = await (await fetch(`${API}/arena/join?mode=brawl`, { headers: { Origin: ORIGIN } })).json();
ok(/^brawl-\d+$/.test(room ?? ''), `matched into ${room}`);
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/arena-ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let last = null;
const powersSeen = new Set();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'st') {
    last = m;
    for (const p of m.pw ?? []) powersSeen.add(p[1]);
  } else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', name: 'Brawler', fur: 'eef3fa', acc: [] }));
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return null;
};
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'), 5000);
ok(welcome?.mode === 'brawl', `welcome to Ice Brawl (${welcome?.phase})`);
const me = welcome?.id;
const roster = await until(() => inbox.find((m) => m.t === 'roster' && m.fighters.some((f) => f.id === me)), 25000);
ok(!!roster && roster.fighters.length >= 4, `round with ${roster?.fighters.length} yetis: ${roster?.fighters.map((f) => f.name).join(', ')}`);
await until(() => inbox.find((m) => m.t === 'phase' && m.phase === 'fight'), 8000);
await sleep(200);
const mine = () => last?.y.find((q) => q[0] === me);
const start = mine();
ok(!!start && Math.abs(last.R - 11.5) < 0.5, `on the circle (radius ${last?.R} m) at (${start?.[1]}, ${start?.[2]})`);
// the stick moves us
for (let i = 0; i < 16; i++) {
  const p = mine();
  const d = Math.hypot(p[1], p[2]) || 1;
  ws.send(JSON.stringify({ t: 'in', mx: -p[1] / d, mz: -p[2] / d, s: 0, b: 0, c: 0, p: 0 }));
  await sleep(50);
}
const moved = mine();
ok(Math.hypot(moved[1], moved[2]) < Math.hypot(start[1], start[2]) - 0.8, 'the server moves us from the stick');
// the Spin and the shove first: both on the spot (a Belly Slide that misses carries you on past, out of the ring)
ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, s: 0, b: 0, c: 0, p: 1 }));
const spinning = await until(() => mine() && mine()[6] & 32, 1500);
ok(!!spinning, 'a Spin');
await sleep(1500);
// a shove (tried a few times: a bot's Frost Puff can freeze you for a moment)
let shoving = null;
const flagsSeen = [];
for (let k = 0; k < 4 && !shoving; k++) {
  flagsSeen.push(mine()?.[6]);
  ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, s: 1, b: 0, c: 0, p: 0 }));
  shoving = await until(() => mine() && mine()[6] & 1, 1200);
}
ok(!!shoving, `a shove (flags before each try: ${flagsSeen.join(', ')})`);
await sleep(600);
// a Belly Slide: hold the wind-up a moment (flag 128), then let go (flag 16)
for (let i = 0; i < 12; i++) {
  ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, s: 0, b: 0, c: 1, p: 0 }));
  await sleep(50);
}
const winding = mine() && mine()[6] & 128;
ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, s: 0, b: 0, c: 0, p: 0 }));
const sliding = await until(() => mine() && mine()[6] & 16, 1500);
ok(!!winding && !!sliding, 'a Belly Slide: wound up, then launched');
// power-ups turn up on the ice
await until(() => powersSeen.size > 0, 12000);
ok(powersSeen.size > 0, `power-ups on the ice: ${[...powersSeen].join(', ')}`);
// off the edge on purpose
let out = null;
for (let i = 0; i < 300 && !out; i++) {
  const p = mine();
  if (!p) break;
  const d = Math.hypot(p[1], p[2]) || 1;
  ws.send(JSON.stringify({ t: 'in', mx: p[1] / d, mz: p[2] / d, s: 0, b: 0, c: 0, p: 0 }));
  await sleep(50);
  out = inbox.find((m) => m.t === 'ev' && m.k === 'out' && m.id === me);
}
ok(!!out, 'slid off the edge: out');
const over = await until(() => inbox.find((m) => m.t === 'over'), 130000);
ok(!!over && Array.isArray(over.places ?? over.order ?? over.results), `the round ends with places (${JSON.stringify(over?.places ?? over?.order ?? over?.results ?? []).slice(0, 120)})`);
ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

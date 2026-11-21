// Ice Sumo checks against `wrangler dev`: matchmaking, lobby -> countdown -> fight with bots filling the floe,
// the server moving us from our stick, a shove, sliding off the edge into the sea, and a results screen with places.
const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { room } = await (await fetch(`${API}/arena/join?mode=sumo`, { headers: { Origin: ORIGIN } })).json();
ok(/^sumo-\d+$/.test(room ?? ''), `matched into ${room}`);
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/arena-ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let last = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'st') last = m;
  else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', name: 'SumoTester', fur: 'eef3fa', acc: [] }));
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
ok(!!welcome && ['lobby', 'countdown', 'fight', 'over'].includes(welcome.phase), `welcome in the ${welcome?.phase} (${welcome?.in?.toFixed?.(1)} s)`);
const me = welcome.id;
const roster = await until(() => inbox.find((m) => m.t === 'roster' && m.fighters.some((f) => f.id === me)), 20000);
ok(!!roster && roster.fighters.length >= 4, `round with ${roster?.fighters.length} yetis: ${roster?.fighters.map((f) => f.name).join(', ')}`);
ok(roster?.fighters.filter((f) => f.bot).length === roster?.fighters.length - 1, 'townsfolk bots fill the empty spots');
await until(() => inbox.find((m) => m.t === 'phase' && m.phase === 'fight'), 8000);
await sleep(200);
const mine = () => last?.y.find((q) => q[0] === me);
const start = mine();
ok(!!start, `on the floe at (${start?.[1]}, ${start?.[2]})`);
// push the stick toward the centre for a second: the server should move us
for (let i = 0; i < 20; i++) {
  const p = mine();
  const d = Math.hypot(p[1], p[2]) || 1;
  ws.send(JSON.stringify({ t: 'in', mx: -p[1] / d, mz: -p[2] / d, s: 0, b: 0 }));
  await sleep(50);
}
const moved = mine();
ok(Math.hypot(moved[1], moved[2]) < Math.hypot(start[1], start[2]) - 1, `the server moved us inward (${Math.hypot(start[1], start[2]).toFixed(1)} -> ${Math.hypot(moved[1], moved[2]).toFixed(1)} m from the middle)`);
ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, s: 1, b: 0 }));
const shoving = await until(() => mine() && mine()[6] & 1, 1500);
ok(!!shoving, 'shove: a burst of speed');
// now walk straight off the edge
let out = null;
for (let i = 0; i < 200 && !out; i++) {
  const p = mine();
  const d = Math.hypot(p[1], p[2]) || 1;
  ws.send(JSON.stringify({ t: 'in', mx: p[1] / d, mz: p[2] / d, s: 0, b: 0 }));
  await sleep(50);
  out = inbox.find((m) => m.t === 'ev' && m.k === 'out' && m.id === me);
}
ok(!!out, 'slid off the edge: into the sea');
ok(!!(mine()[6] & 4), 'marked out in the state');
const over = await until(() => inbox.find((m) => m.t === 'over'), 110000);
ok(!!over && over.places.length === roster.fighters.length, `results: winner ${roster.fighters.find((f) => f.id === over?.winner)?.name ?? 'none'}, places ${over?.places.map((p) => p[1]).join(',')}`);
const myPlace = over?.places.find((p) => p[0] === me)?.[1];
ok(myPlace === roster.fighters.length, `first one in the sea finishes last (place ${myPlace})`);
const lobby = await until(() => inbox.find((m) => m.t === 'phase' && m.phase === 'lobby' && inbox.indexOf(m) > inbox.indexOf(over)), 12000);
ok(!!lobby, 'back to the lobby for another round');
ws.close();
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

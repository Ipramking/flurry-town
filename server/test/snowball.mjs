// Snowball Showdown checks against `wrangler dev`: matchmaking into a snowball arena, two teams with bots filling up,
// the server moving and aiming us, our throws flying, hits and freezes happening, a winner and back to the lobby.
const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return null;
};

const { room } = await (await fetch(`${API}/arena/join?mode=snowball`, { headers: { Origin: ORIGIN } })).json();
ok(/^snowball-\d+$/.test(room ?? ''), `matched into ${room}`);
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/arena-ws?room=${room}`, { headers: { Origin: ORIGIN } });
const inbox = [];
let last = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'st') last = m;
  else inbox.push(m);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', name: 'Thrower', fur: 'eef3fa', acc: [] }));
const welcome = await until(() => inbox.find((m) => m.t === 'welcome'), 5000);
ok(welcome?.mode === 'snowball', `welcome to a ${welcome?.mode} arena`);
const me = welcome.id;
const roster = await until(() => inbox.find((m) => m.t === 'roster' && m.fighters.some((f) => f.id === me)), 20000);
const mine = roster?.fighters.find((f) => f.id === me);
ok(roster?.fighters.length >= 6, `${roster?.fighters.length} yetis: ${roster?.fighters.map((f) => `${f.name}(${f.team ? 'orange' : 'blue'})`).join(', ')}`);
ok(roster?.fighters.filter((f) => f.team === mine?.team).length === roster?.fighters.filter((f) => f.team !== mine?.team).length, 'even teams');
await until(() => inbox.find((m) => m.t === 'phase' && m.phase === 'fight'), 8000);
await sleep(200);
const meNow = () => last?.y.find((q) => q[0] === me);
const start = meNow();
ok(!!start && start[7] === 3 && start[8] === 6, `on the field with 3 warmth and ${start?.[8]} snowballs`);
// walk toward the middle, aiming at the other team, and throw a few
const side = start[1] < 0 ? 1 : -1;
for (let i = 0; i < 24; i++) {
  ws.send(JSON.stringify({ t: 'in', mx: side, mz: 0, ax: side, az: 0, s: i % 6 === 0 ? 1 : 0, r: 0 }));
  await sleep(50);
}
const moved = meNow();
ok(Math.abs(moved[1]) < Math.abs(start[1]) - 1, `moved toward the middle (${start[1]} -> ${moved[1]})`);
ok(moved[8] < 6, `threw snowballs: ${6 - moved[8]} gone`);
ok(inbox.some((m) => m.t === 'ev' && m.k === 'throw' && m.id === me), 'throw events for us');
// stand still and scoop
for (let i = 0; i < 30; i++) {
  ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, ax: side, az: 0, s: 0, r: 1 }));
  await sleep(50);
}
ok(meNow()[8] > moved[8] || meNow()[8] === 6, `scooping refills: ${meNow()[8]} snowballs`);
ws.send(JSON.stringify({ t: 'in', mx: 0, mz: 0, ax: 0, az: 0, s: 0, r: 0 }));
const hit = await until(() => inbox.find((m) => m.t === 'ev' && m.k === 'hit'), 20000);
ok(!!hit, 'snowballs are hitting people');
const frozen = await until(() => inbox.find((m) => m.t === 'ev' && m.k === 'freeze'), 40000);
ok(!!frozen, 'three hits freeze a yeti');
const over = await until(() => inbox.find((m) => m.t === 'over'), 130000);
ok(!!over && over.places.length === roster.fighters.length, `round over: score ${over?.score?.join(':')}, ${over?.winner === null ? 'a draw' : `${over?.winner ? 'orange' : 'blue'} wins`}, MVP ${roster.fighters.find((f) => f.id === over?.mvp)?.name ?? 'none'}`);
const back = over && (await until(() => inbox.find((m) => m.t === 'phase' && m.phase === 'lobby' && inbox.indexOf(m) > inbox.indexOf(over)), 12000));
ok(!!back, 'back to the lobby for another round');
ws.close();
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

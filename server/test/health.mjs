// Health (GTA pass, lane C), against `wrangler dev` (DEV_TOOLS=1 for the /dev hooks): a fall hurts; Health creeps back
// to 60 on its own; out past the fence at night in a blizzard the cold drains Warmth, then Health; Doc Cozy patches you
// up (free if you can't pay); the cafe wants paying; a snowmobile going fast knocks you aside.
import { HP_MAX, REGEN_TO } from '../../shared/health.js';
import { SPAWNS } from '../../shared/vehicles.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const vitals = (q) => fetch(`${API}/dev/vitals?room=town-1&${q}`).then((r) => r.json());
const join = async (name, x, z) => {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
  const inbox = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t !== 's') inbox.push(m);
  };
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token: null, name, fur: 'eef3fa', acc: [], x, z }));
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
  let at = { x, z };
  const walk = async (tx, tz, stop = 0, a = 'run') => {
    while (Math.hypot(tx - at.x, tz - at.z) > stop + 0.1) {
      const d = Math.hypot(tx - at.x, tz - at.z);
      const s = Math.min(0.85, d - stop);
      at = { x: at.x + ((tx - at.x) / d) * s, z: at.z + ((tz - at.z) / d) * s };
      send({ t: 'move', x: at.x, z: at.z, ry: 0, a });
      await sleep(100);
    }
  };
  return { ws, inbox, send, until, welcome, walk, at: () => at };
};

const A = await join('HealthTester', 0, 30);
ok(A.welcome?.hp === HP_MAX, `you start at full Health (${A.welcome?.hp})`);
// a fall from 9 m: (9 - 4) x 6 = 30
let n = A.inbox.length;
A.send({ t: 'fall', h: 9 });
const fell = await A.until(() => A.inbox.slice(n).find((m) => m.t === 'hp' && m.hit));
ok(fell?.hp === 70 && fell.by === 'fall', `a 9 m fall hurts: Health ${fell?.hp}`);
// on its own it creeps back, but only to 60
await vitals(`id=${A.welcome.id}&hp=40`);
await sleep(10500);
const mended = [...A.inbox].reverse().find((m) => m.t === 'hp');
ok(mended && mended.hp > 40 && mended.hp <= REGEN_TO, `after a while without a hit it creeps back (40 to ${mended?.hp}, no further than ${REGEN_TO})`);
// out past the fence, at night, in a blizzard, with almost no Warmth left: the cold takes Health
await fetch(`${API}/dev/clock?room=town-1&h=23&storm=1`);
await A.walk(0, 125);
await vitals(`id=${A.welcome.id}&w=1&hp=50`);
n = A.inbox.length;
const cold = await A.until(() => A.inbox.slice(n).find((m) => m.t === 'hp' && m.kind === 'cold'), 8000);
ok(!!cold && cold.hp < 50, `freezing: once Warmth runs out the cold takes Health (${cold?.hp})`);
await fetch(`${API}/dev/clock?room=town-1&h=clear`);
// the clinic: Doc Cozy patches you up (a guest has no Flakes: free)
await A.walk(0, 30);
A.send({ t: 'move', x: A.at().x, z: A.at().z, ry: 0, a: 'inside' });
await sleep(300);
n = A.inbox.length;
A.send({ t: 'counter', shop: 'clinic', item: 'patch' });
const patched = await A.until(() => A.inbox.slice(n).find((m) => m.t === 'served'));
const after = [...A.inbox].reverse().find((m) => m.t === 'hp');
ok(patched?.free === true && after?.hp === HP_MAX, `Doc Cozy patches you up, no charge this time (Health ${after?.hp})`);
await sleep(700);
n = A.inbox.length;
A.send({ t: 'counter', shop: 'cafe', item: 'soup' });
const pay = await A.until(() => A.inbox.slice(n).find((m) => m.t === 'toast'));
ok(/8 Flakes/.test(pay?.text ?? ''), `the cafe wants paying: "${pay?.text}"`);
A.send({ t: 'move', x: A.at().x, z: A.at().z, ry: 0, a: 'idle' });
// run over: someone on a town snowmobile comes through fast
const veh = SPAWNS.find((s) => s.kind === 'snowmobile' && s.id === 2);
await A.walk(veh.x - 10, veh.z, 0, 'walk');
const B = await join('Driver', 0, 30);
await B.walk(veh.x + 1.2, veh.z, 0);
await fetch(`${API}/dev/lend?room=town-1&id=${veh.id}&to=${B.welcome.id}`); // (as if they'd asked)
B.send({ t: 'mount', id: veh.id });
await B.until(() => B.inbox.find((m) => m.t === 'veh' && m.id === veh.id && m.rider === B.welcome.id));
n = A.inbox.length;
// drive at 8 m/s straight at A and through
let bx = veh.x;
for (let i = 0; i < 30; i++) {
  bx -= 0.8;
  B.send({ t: 'move', x: bx, z: veh.z, ry: -Math.PI / 2, a: 'ride' });
  await sleep(100);
}
const knocked = A.inbox.slice(n).find((m) => m.t === 'knock');
const runOver = A.inbox.slice(n).find((m) => m.t === 'hp' && m.by === 'vehicle');
ok(!!knocked && !!runOver, `a snowmobile at 8 m/s knocks you aside (Health ${runOver?.hp})`);
B.send({ t: 'dismount' });
A.ws.close();
B.ws.close();
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

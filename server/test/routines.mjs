// The townsfolk's day (R4): watch the town for a while and check the yetis behave.
//   node server/test/routines.mjs   (dev server on $API, default http://127.0.0.1:8788)
// - every townsfolk yeti is there (indoors or out)
// - nobody walks through an igloo (no yeti out of doors stands inside a dome)
// - the village folk stay inside the fence; the three Outskirts folk stay out by their cabins and camp
// - the ones walking get somewhere (no one stuck pacing on the spot)
// - and a pure check of the day plan: home at night (some night owls out), work by day, in out of a blizzard
import { plan, TOWNSFOLK } from '../../shared/townsfolk.js';
import { SERVICES, HOMES, VILLAGE_R } from '../../shared/village.js';
import { phaseAt } from '../../shared/events.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const WS = API.replace(/^http/, 'ws');
let fails = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) fails++;
};

// ---- the plan, on paper
const keys = Object.keys(TOWNSFOLK);
const at = (h, storm = 0) => keys.map((k) => plan(k, h, storm));
const nights = keys.filter((k) => TOWNSFOLK[k].shift === 'night'); // the night shift (lane M1): awake at night, asleep by day
const dayFolk = keys.filter((k) => !nights.includes(k));
const night = dayFolk.map((k) => plan(k, 2));
const owls = night.filter((p) => !p.inside).length;
ok(owls >= 4 && owls <= 7, `at 2am most are home in bed (${night.length - owls} in, ${owls} night owls out)`);
ok(nights.length >= 2 && nights.every((k) => plan(k, 2).why === 'work' && plan(k, 10).why === 'sleep'), `the night shift works at 2am and sleeps at 10am (${nights.join(', ')})`);
const day = dayFolk.map((k) => plan(k, 10));
ok(day.filter((p) => p.why === 'work').length >= 12 && day.every((p) => !p.inside || p.why === 'out'), 'at 10am they are out at work');
ok(at(12.5).some((p) => p.why === 'lunch'), 'at 12:30 some are on their lunch');
ok(at(19).filter((p) => p.why === 'evening').length >= 10, 'at 7pm most are out on the plaza');
const storm = at(10, 1);
ok(storm.filter((p) => p.inside).length >= 12, `in a blizzard nearly everyone goes in (${storm.filter((p) => p.inside).length})`);

// ---- the live town (HOUR=9 holds the townsfolk's clock at 9am through the dev hook, then lets it go)
const HOUR = process.env.HOUR;
if (HOUR !== undefined) await fetch(`${API}/dev/clock?h=${HOUR}&storm=${process.env.STORM ?? 0}`).then((r) => r.json()).then((r) => console.log('      clock held:', JSON.stringify(r.clock)));
const ws = new WebSocket(`${WS}/ws?room=town-1`);
const snaps = [];
let welcome = null;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  if (m.t === 's') snaps.push(m.p);
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', token: null, name: 'RoutineWatcher', fur: 'eef3fa', acc: [], x: 0, z: 40 }));
const t0 = Date.now();
while (!welcome && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
const yetis = welcome.players.filter((p) => p.npc && TOWNSFOLK[p.npc]);
ok(yetis.length === keys.length, `all ${keys.length} townsfolk yetis are in town (${yetis.length})`);
console.log(`      the town's clock: ${HOUR ?? (phaseAt(Date.now()) * 24).toFixed(1)}h`);
await new Promise((r) => setTimeout(r, 25000));
ws.close();
if (HOUR !== undefined) await fetch(`${API}/dev/clock?h=clear`);

const ids = new Map(yetis.map((y) => [y.id, y.npc]));
const domes = [...SERVICES, ...HOMES].map((s) => [s.x, s.z, 4.3 * (s.scale ?? 1)]);
let inDome = 0;
let strays = 0;
const track = new Map();
for (const p of snaps) {
  for (const [id, x, z, , a] of p) {
    const key = ids.get(id);
    if (!key || a === 'inside') continue;
    const hit = domes.find(([dx, dz, r]) => Math.hypot(x - dx, z - dz) < r);
    if (hit) {
      if (inDome < 4) console.log(`      ${key} at (${x.toFixed(1)}, ${z.toFixed(1)}) ${a}, ${Math.hypot(x - hit[0], z - hit[1]).toFixed(1)} m from a dome's middle`);
      inDome++;
    }
    const outskirts = !!TOWNSFOLK[key].home;
    if (outskirts ? Math.hypot(x, z) < VILLAGE_R : Math.hypot(x, z) > VILLAGE_R + 2) strays++;
    if (!track.has(id)) track.set(id, []);
    track.get(id).push([x, z, a]);
  }
}
ok(inDome === 0, `nobody walks through an igloo (${inDome} snapshots inside a dome)`);
ok(strays === 0, `the village folk stay inside the fence, the Outskirts folk outside (${strays} strays)`);
// pacing on the spot: walking for the whole time but ending up within 2 m of the start
let pacing = 0;
for (const [id, pts] of track) {
  if (pts.length < 100) continue;
  const walking = pts.filter(([, , a]) => a === 'walk' || a === 'run').length / pts.length;
  const [x0, z0] = pts[0];
  const [x1, z1] = pts[pts.length - 1];
  if (walking > 0.9 && Math.hypot(x1 - x0, z1 - z0) < 2) {
    pacing++;
    console.log(`      ${ids.get(id)} walked the whole time but went nowhere`);
  }
}
ok(pacing === 0, 'the ones walking get somewhere');
const last = snaps[snaps.length - 1] ?? [];
const inside = last.filter(([id, , , , a]) => ids.has(id) && a === 'inside').length;
const sitting = last.filter(([id, , , , a]) => ids.has(id) && a === 'chair').length;
console.log(`      right now: ${inside} indoors, ${sitting} on a bench, ${yetis.length - inside - sitting} about`);
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

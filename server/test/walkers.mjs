// Townsfolk movement check against `wrangler dev`: watch the yetis and snowmen for a while and confirm they don't
// walk through each other (bodies stay apart), turn smoothly (no snapping round), and keep moving.
// API=http://127.0.0.1:8788 node test/walkers.mjs [seconds]
const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const SECONDS = Number(process.argv[2] ?? 20);
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) process.exitCode = 1;
};
const { room } = await (await fetch(`${API}/join`, { headers: { Origin: ORIGIN } })).json();
// noon on the townsfolk's clock (at night they're home in bed, and nobody's about to watch)
await fetch(`${API}/dev/clock?room=${room}&h=12`).catch(() => {});
const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
let welcome = null;
const frames = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.t === 'welcome') welcome = m;
  if (m.t === 's') frames.push({ t: Date.now(), p: m.p });
};
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ t: 'hello', name: 'Watcher', fur: 'eef3fa', acc: [] }));
// stand well out of the way so the watcher isn't a body in the plaza
const park = setInterval(() => ws.send(JSON.stringify({ t: 'move', x: 0, z: 40, ry: 0, a: 'idle' })), 100);
await new Promise((r) => setTimeout(r, SECONDS * 1000));
clearInterval(park);
ws.close();
await fetch(`${API}/dev/clock?room=${room}&h=clear`).catch(() => {});

const bots = new Set((welcome?.players ?? []).filter((p) => p.npc).map((p) => p.id));
const snow = new Set((welcome?.npcs ?? []).map((n) => n.id));
const radius = (id) => (bots.has(id) ? 0.5 : 0.6);
let minGap = Infinity;
let overlaps = 0;
let maxTurn = 0;
let moved = 0;
const prev = new Map();
for (const f of frames.slice(5)) {
  // (anyone indoors isn't out here: they stand at their door, hidden, and others walk past it)
  const ents = f.p.filter((e) => (bots.has(e[0]) || snow.has(e[0])) && e[4] !== 'inside');
  for (let i = 0; i < ents.length; i++) {
    for (let j = i + 1; j < ents.length; j++) {
      const gap = Math.hypot(ents[i][1] - ents[j][1], ents[i][2] - ents[j][2]) - radius(ents[i][0]) - radius(ents[j][0]);
      minGap = Math.min(minGap, gap);
      if (gap < -0.15) overlaps++;
    }
  }
  for (const e of ents) {
    const p = prev.get(e[0]);
    if (p && bots.has(e[0])) {
      const step = Math.hypot(e[1] - p[1], e[2] - p[2]);
      if (step > 0.05) {
        moved++;
        const turn = Math.abs(Math.atan2(Math.sin(e[3] - p[3]), Math.cos(e[3] - p[3])));
        maxTurn = Math.max(maxTurn, turn);
      }
    }
    prev.set(e[0], e);
  }
}
ok(frames.length > SECONDS * 5, `${frames.length} snapshots over ${SECONDS} s (${bots.size} yetis, ${snow.size} snowmen)`);
ok(moved > frames.length, `the yetis are on the move (${moved} moving steps)`);
ok(overlaps === 0, `nobody walks through anybody (closest gap between bodies ${minGap.toFixed(2)} m, ${overlaps} overlaps)`);
ok(maxTurn < 1.2, `no snapping round: the sharpest turn between snapshots is ${(maxTurn * 57.3).toFixed(0)} degrees`);
console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(process.exitCode ?? 0);

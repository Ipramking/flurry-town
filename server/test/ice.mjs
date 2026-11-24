// The frozen sea and the endless ice (GTA pass, lane Q), against `wrangler dev` (DEV_TOOLS=1):
// 1) the world goes on past the old wall: you can be out on the ice, as far as the box's outer edge and no further;
// 2) the box: one shift back towards the land at its outer edge, and out again at its inner edge on the way home;
//    shifts of the wrong size, along both axes, away from the edge, or out of a box you never went into, are refused;
// 3) the cold bites far harder out on the ice than on land.
const API = process.env.API ?? 'http://127.0.0.1:8788';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function join(name, x, z) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`);
  const inbox = [];
  let last = null;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === 's') last = m.p;
    else inbox.push(m);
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
  const go = async (tx, tz, step = 0.85) => {
    while (Math.hypot(tx - at.x, tz - at.z) > 0.05) {
      const d = Math.hypot(tx - at.x, tz - at.z);
      const s = Math.min(step, d);
      at = { x: at.x + ((tx - at.x) / d) * s, z: at.z + ((tz - at.z) / d) * s };
      send({ t: 'move', x: at.x, z: at.z, ry: 0, a: 'run' });
      await sleep(100);
    }
  };
  // where the server has you (from the latest snapshot)
  const seen = async () => {
    await sleep(350);
    const e = (last ?? []).find((q) => q[0] === welcome.id);
    return e ? { x: e[1], z: e[2] } : null;
  };
  const shift = (dx, dz) => {
    send({ t: 'icejump', dx, dz });
    at = { x: at.x + dx, z: at.z + dz };
  };
  return { ws, inbox, send, until, welcome, go, seen, shift, at: () => at, set: (p) => (at = p) };
}

await fetch(`${API}/dev/clock?room=town-1&h=12`); // midday: the cold at its gentlest

// ---- 1) out on the ice
const P = await join('Skater', 880, 10);
let s = await P.seen();
ok(s && Math.abs(s.x - 880) < 1, `you can be out on the frozen sea, 880 m east (the old wall was at 300): (${s?.x}, ${s?.z})`);
P.send({ t: 'move', x: 960, z: 10, ry: 0, a: 'run' }); // (a big step, but the speed check isn't the point: the edge is)
await sleep(100);
await P.go(910, 10);
s = await P.seen();
ok(s && s.x <= 904.5, `no further than the box's outer edge: walked to 910, kept at ${s?.x}`);
P.set(s);

// ---- 2) the box
P.shift(-150, 0); // the wrong size
s = await P.seen();
ok(s && s.x > 880, `a shift of 150 m is refused (still at ${s?.x})`);
P.set(s);
P.shift(-200, -200); // both axes at once
s = await P.seen();
ok(s && s.x > 880 && Math.abs(s.z - 10) < 2, `a shift along both axes is refused (${s?.x}, ${s?.z})`);
P.set(s);
P.shift(-200, 0); // the real thing: back towards the land, at the outer edge
s = await P.seen();
ok(s && Math.abs(s.x - (P.at().x)) < 1.5 && s.x < 710, `at the outer edge, one shift back towards the land: now at ${s?.x}`);
await P.go(698, 10);
P.shift(200, 0); // heading home: out of the box again at its inner edge
s = await P.seen();
ok(s && s.x > 890, `heading home, the inner edge lets you back out: now at ${s?.x}`);
P.set(s);
// someone who never went into the box, at its inner edge: no shift out of it, and none back from away from its edge
const Q = await join('Skater2', 699, 40);
Q.shift(200, 0);
let q = await Q.seen();
ok(q && q.x < 710, `no shift out of a box you never went into: still at ${q?.x}`);
Q.set(q);
Q.shift(-200, 0);
q = await Q.seen();
ok(q && q.x > 690, `a shift back from away from the box's outer edge is refused (at ${q?.x})`);
Q.ws.close();

// ---- 3) the cold: on the open ice vs on land (just outside the fence)
const warmth = (W) => [...W.inbox].reverse().find((m) => m.t === 'warmth')?.w ?? W.welcome?.warmth ?? 100;
const L = await join('Walker', 0, 150);
const w0sea = warmth(P);
const w0land = warmth(L);
await sleep(6500);
const lostSea = w0sea - warmth(P);
const lostLand = w0land - warmth(L);
ok(lostSea >= 3 && lostSea > lostLand * 3, `six seconds out on the ice cost ${lostSea} Warmth; on land ${lostLand}`);

P.ws.close();
L.ws.close();
await fetch(`${API}/dev/clock?room=town-1&h=clear`).catch(() => {});
console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

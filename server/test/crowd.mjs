// Load test: N guest clients wander the plaza and paths at 10 Hz for S seconds (local server).
// node test/crowd.mjs 20 40
const N = +(process.argv[2] ?? 20);
const S = +(process.argv[3] ?? 40);
const API = process.env.API ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const sockets = [];
for (let i = 0; i < N; i++) {
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=town-1`, { headers: { Origin: ORIGIN } });
  const bot = { ws, a: Math.random() * Math.PI * 2, r: 5 + Math.random() * 12, w: (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.12) };
  ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', name: `Load${i}`, fur: ['eef3fa', 'e8761c', '8657da', '1da78c'][i % 4], acc: [] }));
  ws.onmessage = () => {};
  sockets.push(bot);
}
const t0 = Date.now();
const timer = setInterval(() => {
  for (const b of sockets) {
    b.a += b.w * 0.1 * 6;
    if (b.ws.readyState === 1) b.ws.send(JSON.stringify({ t: 'move', x: Math.cos(b.a) * b.r, z: Math.sin(b.a) * b.r, ry: b.a + Math.PI / 2, a: 'walk' }));
  }
  if (Date.now() - t0 > S * 1000) {
    clearInterval(timer);
    for (const b of sockets) b.ws.close();
    console.log(`[crowd] ${N} clients for ${S}s done`);
    setTimeout(() => process.exit(0), 300);
  }
}, 100);

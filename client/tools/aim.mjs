// How fair do snowball hits feel? Plays a Snowball Showdown round the way a person would: aim at where the nearest
// rival is DRAWN (what you see), lead them by the ball's flight time, throw. Counts our throws and the hits the
// server confirms. Run it direct and through server/tools/lagproxy.mjs to compare.
// VITE_API=http://127.0.0.1:8790 node tools/aim.mjs [--label 150ms]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const label = argv.includes('--label') ? argv[argv.indexOf('--label') + 1] : process.env.VITE_API ?? '';
const want = Number(argv.includes('--throws') ? argv[argv.indexOf('--throws') + 1] : 20); // keeps playing rounds until this many
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${port}/index.html?guest=1&phase=0.45&at=-19,0`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await page.waitForTimeout(1500);
await page.keyboard.press('KeyE');
await page.waitForSelector('.dialogue.on', { timeout: 8000 });
await page.waitForTimeout(400);
await page.keyboard.press('Digit2');
await page.waitForFunction(() => window.__game?.mode === 'snowball', null, { timeout: 10000 });
await page.evaluate(() => {
  const s = window.__game.snowball;
  const tally = (window.__aim = { throws: 0, hits: 0, clicks: 0, local: 0, paired: 0, lag: [] });
  const tl = s.throwLocal.bind(s);
  s.throwLocal = (...a) => {
    tally.local++;
    const newest = s.buf.at(-1)?.t2;
    if (Number.isFinite(newest) && Number.isFinite(s.viewT)) tally.lag.push(newest - s.viewT); // how far behind the newest state the screen is
    return tl(...a);
  };
  const ev = s.event.bind(s);
  s.event = (e) => {
    if (e.k === 'throw' && e.id === s.myId) {
      tally.throws++;
      if (s.mine.some((b) => b.id === null)) tally.paired++;
    }
    if (e.k === 'hit' && e.by === s.myId) tally.hits++;
    return ev(e);
  };
  const keys = new Set();
  const set = (code, on) => {
    if (on && !keys.has(code)) {
      keys.add(code);
      dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    } else if (!on && keys.has(code)) {
      keys.delete(code);
      dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    }
  };
  const seen = new Map(); // id -> [x, z, t]: drawn positions, for the drawn velocity
  let strafe = 1;
  let lastThrow = 0;
  setInterval(() => (strafe = -strafe), 1700);
  setInterval(() => {
    if (s.phase !== 'fight' || !s.local) return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR'].forEach((c) => set(c, false));
    const me = s.local;
    const now = performance.now();
    let best = null;
    for (const r of s.yetis.values()) {
      if (r.me || r.team === s.myTeam || r.ice.visible) continue;
      const p = r.y.root.position;
      const prev = seen.get(r.id);
      const v = prev && now > prev[2] ? [((p.x - prev[0]) * 1000) / (now - prev[2]), ((p.z - prev[1]) * 1000) / (now - prev[2])] : [0, 0];
      seen.set(r.id, [p.x, p.z, now]);
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (!best || d < best.d) best = { p, v, d };
    }
    const ammo = me.ammo;
    if (ammo === 0) {
      ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((c) => set(c, false));
      return set('KeyR', true);
    }
    set('KeyR', false);
    if (!best) return;
    const dx = best.p.x - me.x;
    const dz = best.p.z - me.z;
    const push = best.d > 9 ? 1 : best.d < 6 ? -1 : 0;
    const mx = (dx / best.d) * push + (-dz / best.d) * strafe * 0.6;
    const mz = (dz / best.d) * push + (dx / best.d) * strafe * 0.6;
    set('KeyD', mx > 0.3);
    set('KeyA', mx < -0.3);
    set('KeyS', mz > 0.3);
    set('KeyW', mz < -0.3);
    // lead what we see by the flight time
    const flight = best.d / 17;
    const aim = s.focus.clone().set(best.p.x + best.v[0] * flight, 1, best.p.z + best.v[1] * flight).project(s.camera);
    s.mouse.set(aim.x, aim.y);
    if (best.d < 11 && now - lastThrow > 480) {
      lastThrow = now;
      tally.clicks++;
      s.throwLatch = true;
    }
  }, 30);
});
await page.waitForFunction((n) => window.__aim?.throws >= n, want, { timeout: 60000 + want * 6000, polling: 500 }).catch(() => {});
const t = await page.evaluate(() => window.__aim);
const lag = t.lag.length ? t.lag.reduce((a, b) => a + b, 0) / t.lag.length : NaN;
console.log(`[aim] ${label}: ${t.hits} hits from ${t.throws} throws (${t.throws ? Math.round((100 * t.hits) / t.throws) : 0}%), ${t.clicks} clicks, ${t.local} drawn at once, ${t.paired} paired with the server's${t.local - t.throws ? `, ${t.local - t.throws} refused` : ''}, screen ${(lag * 1000).toFixed(0)} ms behind the newest state${errors.length ? ` · errors: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
await server.close();
process.exit(0);

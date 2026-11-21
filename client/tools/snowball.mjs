// Headless play-test of Ice Sumo: walk to the Yeti Arena gate, press E, fight a round with a simple key-pressing bot,
// screenshot the lobby, the fight and the results, report fps.
// node tools/snowball.mjs [--q "guest=1&phase=0.45"] [--out shots/snowball]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? def : argv[i + 1];
};
const out = resolve(root, opt('out', 'shots/snowball'));
mkdirSync(dirname(out), { recursive: true });
await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
let browser = null;
for (const channel of ['msedge', 'chrome']) {
  try {
    browser = await chromium.launch({ channel, headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
    break;
  } catch {
    /* next */
  }
}
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/index.html?${opt('q', 'guest=1&phase=0.45&stats=1')}&at=-19,0`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await page.waitForTimeout(1500);
await page.keyboard.press('KeyE');
await page.waitForSelector('.dialogue.on', { timeout: 8000 }); // the Yeti Arena asks which fight
await page.waitForTimeout(400);
await page.keyboard.press('Digit2');
await page.waitForFunction(() => window.__game?.mode === 'snowball', null, { timeout: 10000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}-1-lobby.png` });
console.log(`[snowball] lobby: ${await page.textContent('.snowball .dash-panel h2')}`);
// bot: keep a throwing distance from the nearest rival, aim the mouse at them, click to throw, hold R when empty
await page.evaluate(() => {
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
  let strafe = 1;
  setInterval(() => (strafe = -strafe), 1500);
  window.__snowballBot = setInterval(() => {
    const s = window.__game?.snowball ?? null;
    if (!s || s.phase !== 'fight' || !s.local) return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR'].forEach((c) => set(c, false));
    const me = s.local;
    const last = s.buf.at(-1);
    if (!last) return;
    let best = null;
    for (const [id, q] of last.y) if (id !== s.myId && q[9] !== s.myTeam && !(q[6] & 1)) if (!best || Math.hypot(q[1] - me.x, q[2] - me.z) < Math.hypot(best[1] - me.x, best[2] - me.z)) best = q;
    if (me.ammo === 0) {
      ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((c) => set(c, false));
      return set('KeyR', true);
    }
    set('KeyR', false);
    if (!best) return;
    const dx = best[1] - me.x;
    const dz = best[2] - me.z;
    const d = Math.hypot(dx, dz) || 1;
    const push = d > 9 ? 1 : d < 6 ? -1 : 0;
    const mx = (dx / d) * push + (-dz / d) * strafe * 0.7;
    const mz = (dz / d) * push + (dx / d) * strafe * 0.7;
    set('KeyD', mx > 0.3);
    set('KeyA', mx < -0.3);
    set('KeyS', mz > 0.3);
    set('KeyW', mz < -0.3);
    // aim: put the mouse on them (screen space), then click
    const v = s.focus.clone().set(best[1] + best[3] * 0.3, 1, best[2] + best[4] * 0.3).project(s.camera);
    s.mouse.set(v.x, v.y);
    if (d < 13 && Math.random() < 0.25) s.throwLatch = true;
  }, 60);
});
await page.waitForFunction(() => window.__game?.snowball?.phase === 'fight', null, { timeout: 20000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}-2-fight.png` });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}-3-fight.png` });
const fps = await page.evaluate(() => window.__fps);
console.log(`[snowball] fighting at ${fps} fps, score ${await page.textContent('.snowball .s0')}:${await page.textContent('.snowball .s1')}`);
await page.waitForFunction(() => document.querySelector('.snowball .dash-panel.on h2')?.textContent && window.__game.snowball.phase === 'over', null, { timeout: 120000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}-4-results.png` });
const rows = await page.$$eval('.snowball .dash-panel .rows div', (d) => d.map((x) => x.textContent));
console.log(`[snowball] ${await page.textContent('.snowball .dash-panel h2')}: ${rows.join(' | ')}`);
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.__game.mode === 'town', null, { timeout: 10000 });
console.log('[snowball] back in town');
await browser.close();
await server.close();
console.log(errors.length ? `[snowball] errors:\n  ${errors.slice(0, 8).join('\n  ')}` : '[snowball] no errors');
process.exit(0);

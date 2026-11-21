// Headless play-test of Ice Sumo: walk to the Yeti Arena gate, press E, fight a round with a simple key-pressing bot,
// screenshot the lobby, the fight and the results, report fps.
// node tools/sumo.mjs [--q "guest=1&phase=0.45"] [--out shots/sumo]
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
const out = resolve(root, opt('out', 'shots/sumo'));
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
await page.keyboard.press('Digit1');
await page.waitForFunction(() => window.__game?.mode === 'sumo', null, { timeout: 10000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}-1-lobby.png` });
console.log(`[sumo] lobby: ${await page.textContent('.sumo .dash-panel h2')}`);
// bot: steer at the nearest rival, shove when close, stay off the edge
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
  window.__sumoBot = setInterval(() => {
    const g = window.__game?.sumo ?? null;
    const s = g;
    if (!s || s.phase !== 'fight' || !s.local) return ['KeyW', 'KeyA', 'KeyS', 'KeyD'].forEach((c) => set(c, false));
    const me = s.local;
    const last = s.buf.at(-1);
    let best = null;
    for (const [id, q] of last.map) if (id !== s.myId && !(q[6] & 4)) if (!best || Math.hypot(q[1] - me.x, q[2] - me.z) < Math.hypot(best[1] - me.x, best[2] - me.z)) best = q;
    let dx = best ? best[1] - me.x : -me.x;
    let dz = best ? best[2] - me.z : -me.z;
    const r = Math.hypot(me.x, me.z);
    if (r > (s.R ?? 9) - 1.8) {
      dx = -me.x;
      dz = -me.z;
    }
    set('KeyD', dx > 0.4);
    set('KeyA', dx < -0.4);
    set('KeyS', dz > 0.4);
    set('KeyW', dz < -0.4);
    if (best && Math.hypot(best[1] - me.x, best[2] - me.z) < 2.6 && Math.random() < 0.3) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
      setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true })), 40);
    }
  }, 60);
});
await page.waitForFunction(() => window.__game?.sumo?.phase === 'fight', null, { timeout: 20000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}-2-fight.png` });
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}-3-fight.png` });
const fps = await page.evaluate(() => window.__fps);
console.log(`[sumo] fighting at ${fps} fps, ${await page.textContent('.sumo .left')} left`);
await page.waitForFunction(() => document.querySelector('.sumo .dash-panel.on h2')?.textContent && window.__game.sumo.phase === 'over', null, { timeout: 120000 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}-4-results.png` });
const rows = await page.$$eval('.sumo .dash-panel .rows div', (d) => d.map((x) => x.textContent));
console.log(`[sumo] ${await page.textContent('.sumo .dash-panel h2')}: ${rows.join(' | ')}`);
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.__game.mode === 'town', null, { timeout: 10000 });
console.log('[sumo] back in town');
await browser.close();
await server.close();
console.log(errors.length ? `[sumo] errors:\n  ${errors.slice(0, 8).join('\n  ')}` : '[sumo] no errors');
process.exit(0);

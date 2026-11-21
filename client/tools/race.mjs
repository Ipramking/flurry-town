// Headless play-test of Snow Race: walk up to the Race gate, press E, let an autopilot ride Flurry Peak (aims for
// boost pads, steers round trees, tucks, spins off the kickers), screenshot it and report time, tricks and fps.
// node tools/race.mjs [--q "guest=1&phase=0.45&stats=1"] [--out shots/race] [--size 1280x720] [--visits 2] [--shots 8]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const out = resolve(root, opt('out', 'shots/race'));
const [w, h] = String(opt('size', '1280x720')).split('x').map(Number);
const visits = +opt('visits', 1);
const nShots = +opt('shots', 8);
mkdirSync(dirname(out), { recursive: true });

await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } });
await server.listen();
const port = server.httpServer.address().port;
let browser = null;
for (const channel of ['msedge', 'chrome']) {
  try {
    browser = await chromium.launch({ channel, headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
    break;
  } catch {
    /* try the next browser */
  }
}
if (!browser) throw new Error('no installed Edge or Chrome found');
const context = await browser.newContext({ viewport: { width: w, height: h } });
const errors = [];
const report = [];
for (let visit = 1; visit <= visits; visit++) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const q = String(opt('q', 'guest=1&phase=0.45&stats=1'));
  await page.goto(`http://127.0.0.1:${port}/index.html?${q}&at=19,0`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || window.__error, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const tag = visit > 1 ? `-v${visit}` : '';
  const shot = (name) => page.screenshot({ path: `${out}${tag}-${name}.png` });
  await shot('gate');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__game?.race?.active, null, { timeout: 60000 });
  await page.waitForTimeout(1300);
  await shot('countdown');
  await page.evaluate(() => {
    const held = new Set();
    const hold = (code, on) => {
      if (on === held.has(code)) return;
      if (on) held.add(code);
      else held.delete(code);
      dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }));
    };
    window.__bot = { tricks: [], maxV: 0, air: 0 };
    const tick = () => {
      const r = window.__game.race;
      if (!r?.active) return;
      requestAnimationFrame(tick);
      if (r.state !== 'run') {
        for (const c of [...held]) hold(c, false);
        return;
      }
      const C = r.course;
      window.__bot.maxV = Math.max(window.__bot.maxV, r.v);
      if (r.air) {
        hold('KeyW', false);
        const big = r.vy > 4;
        const goal = big ? Math.PI * 2 - 0.15 : 0;
        hold('KeyD', r.spin < goal);
        hold('KeyA', false);
        window.__bot.air++;
        return;
      }
      // aim: the next boost pad within reach, else the middle; dodge anything standing in the line
      let target = 0;
      for (const [bs, bu] of C.BOOSTS) if (bs > r.s + 4 && bs < r.s + 45) {
        target = bu;
        break;
      }
      for (const [os, ou, rad] of C.OBSTACLES) {
        if (os > r.s - 1 && os < r.s + 34 && Math.abs(target - ou) < rad + 1.6) target = ou + (target >= ou ? 1 : -1) * (rad + 2.2);
      }
      const lim = C.widthAt(r.s) - 1.2;
      target = Math.max(-lim, Math.min(lim, target));
      const want = Math.max(-0.45, Math.min(0.45, (target - r.u) * 0.1));
      hold('KeyD', r.phi < want - 0.04);
      hold('KeyA', r.phi > want + 0.04);
      hold('KeyW', Math.abs(r.phi) < 0.2);
    };
    requestAnimationFrame(tick);
    // read the trick pop-ups as they appear
    const pop = document.querySelector('.race-pop');
    new MutationObserver(() => pop.textContent && window.__bot.tricks.push(pop.textContent)).observe(pop, { childList: true, characterData: true, subtree: true });
  });
  const t0 = Date.now();
  let k = 0;
  let airShot = false;
  while (Date.now() - t0 < 150000) {
    const st = await page.evaluate(() => ({ state: window.__game.race.state, s: window.__game.race.s, air: window.__game.race.air, t: window.__game.race.t }));
    if (st.state === 'finish' || st.state === 'over') break;
    if (st.air && !airShot && st.s > 300) {
      airShot = true;
      await shot('air');
    }
    if (k < nShots && st.t > 6 + k * 9) await shot(`ride${++k}`);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(900);
  await shot('finish');
  const live = await page.evaluate(() => {
    const r = window.__game.race;
    const i = r.renderer.info;
    return { state: r.state, timeMs: Math.round(r.t * 1000), splits: r.splits, flakes: r.got, maxKmh: Math.round(window.__bot.maxV * 3.6), airFrames: window.__bot.air, tricks: [...new Set(window.__bot.tricks)].slice(0, 12), fps: window.__fps, calls: i.render.calls, tris: i.render.triangles, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) };
  });
  report.push(live);
  await page.waitForFunction(() => document.querySelector('.race .dash-panel.on h2')?.textContent, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot('results');
  report.push(await page.evaluate(() => [...document.querySelectorAll('.race .dash-panel.on .rows div, .race .dash-panel.on .note, .race .dash-panel.on h2')].map((e) => e.textContent.trim()).join(' | ')));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game.mode === 'town', null, { timeout: 10000 });
  await page.waitForTimeout(600);
  await shot('back');
  await page.close();
}
await browser.close();
await server.close();
for (const r of report) console.log(`[race] ${typeof r === 'string' ? r : JSON.stringify(r)}`);
console.log(errors.length ? `[race] errors:\n  ${errors.slice(0, 10).join('\n  ')}` : '[race] no errors');
process.exit(0);

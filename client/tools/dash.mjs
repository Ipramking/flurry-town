// Headless play-test of Avalanche Dash: walk up to the gate, press E, let a simple autopilot run the canyon,
// take screenshots along the way (countdown, running, the finale, results) and report fps.
// node tools/dash.mjs [--q "guest=1&phase=0.45"] [--gate dash|mystery] [--run 14] [--out shots/dash] [--size 1280x720]
//   [--bot 0] (no autopilot: the run ends at the first crevasse or second hit; shots of the finale)
//   [--visits 2] (reload and run again: the second visit should race the first run's ghost)
//   [--god --sample 30] (soak test: nothing can hit you; every 30 s print fps, JS heap and GPU object counts)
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
const out = resolve(root, opt('out', 'shots/dash'));
const [w, h] = String(opt('size', '1280x720')).split('x').map(Number);
const runFor = +opt('run', 14) * 1000;
const gate = opt('gate', 'dash');
mkdirSync(dirname(out), { recursive: true });

await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false } }); // no live reload: edits mid-test must not restart the game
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
const shots = [];
const lives = [];
const panels = [];
const ghostInfo = [];
const botMode = String(opt('bot', '1'));
const botOn = botMode !== '0';
const visits = +opt('visits', 1);
for (let visit = 1; visit <= visits; visit++) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  const at = gate === 'mystery' ? '0,19' : '0,-19';
  const q = String(opt('q', 'guest=1&phase=0.45&stats=1'));
  await page.goto(`http://127.0.0.1:${port}/index.html?${q}&at=${at}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || window.__error, null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const shot = async (name) => {
    const p = `${out}${visit > 1 ? `-v${visit}` : ''}-${name}.png`;
    await page.screenshot({ path: p });
    shots.push(p);
  };
  await shot('gate');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.__game?.dash?.active, null, { timeout: 30000 });
  await page.waitForTimeout(1400);
  await shot('countdown');

  // autopilot: reads the track ahead and taps keys like a (decent) player would
  await page.evaluate((mode) => {
    const tap = (code) => {
      dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })), 40);
    };
    const LANES = [-1.9, 0, 1.9];
    let cool = 0;
    window.__bot = { on: true, actions: 0 };
    const tick = () => {
      const d = window.__game?.dash;
      if (!window.__bot.on || !d) return;
      requestAnimationFrame(tick);
      if (d.state !== 'run' || performance.now() < cool) return;
      const v = d.v;
      const ahead = [];
      for (const c of d.chunks) for (const o of c.obstacles) if (!o.hit && o.z < d.z + 0.5 && o.z > d.z - v * 0.9) ahead.push(o);
      ahead.sort((a, b) => b.z - a.z);
      const blocked = (lane, z) => ahead.some((o) => (o.type === 'block' || o.type === 'roller' || o.type === 'crevasse') && o.lane === lane && Math.abs(o.z - z) < 4);
      if (mode === 'crevasse') {
        const c = ahead.find((o) => o.type === 'crevasse');
        if (c && c.lane !== d.lane) {
          tap(c.lane < d.lane ? 'KeyA' : 'KeyD');
          cool = performance.now() + 180;
          return;
        }
        if (c) return;
      }
      for (const o of ahead) {
        const dz = d.z - o.z;
        const mine = o.type === 'log' || o.type === 'arch' || Math.abs(d.x - LANES[o.lane]) < 0.95;
        if (!mine) continue;
        if (o.type === 'log' && dz < v * 0.22 && d.y === 0) {
          tap('Space');
          cool = performance.now() + 250;
        } else if (o.type === 'arch' && dz < v * 0.3 && d.slide <= 0.1) {
          tap('KeyS');
          cool = performance.now() + 250;
        } else if (o.type !== 'log' && o.type !== 'arch') {
          const free = [d.lane - 1, d.lane + 1].filter((l) => l >= 0 && l <= 2 && !blocked(l, o.z));
          if (free.length) {
            tap(free[0] < d.lane ? 'KeyA' : 'KeyD');
            cool = performance.now() + 180;
          } else if (o.type === 'crevasse' && dz < v * 0.2 && d.y === 0) {
            tap('Space');
            cool = performance.now() + 250;
          } else continue;
        } else continue;
        window.__bot.actions++;
        break;
      }
    };
    requestAnimationFrame(tick);
  }, botMode);
  if (!botOn) await page.evaluate(() => (window.__bot.on = false));
  if (opt('god', false)) await page.evaluate(() => (window.__game.dash.god = true));
  const every = +opt('sample', 0) * 1000;
  if (every) {
    const t0 = Date.now();
    while (Date.now() - t0 < runFor - every / 2) {
      await page.waitForTimeout(every);
      const s = await page.evaluate(() => {
        const d = window.__game.dash;
        const m = d.renderer.info.memory;
        return { t: Math.round(d.t), fps: window.__fps, heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), geo: m.geometries, tex: m.textures, calls: d.renderer.info.render.calls, dist: Math.round(d.dist), chunks: d.chunks.length, state: d.state };
      });
      console.log(`[dash] sample ${JSON.stringify(s)}`);
    }
  }
  await page.waitForTimeout(2600);
  await shot('start');
  if (visit > 1) {
    const g = await page.evaluate(() => ({ data: !!window.__game.dash.ghostData, vis: window.__game.dash.ghost.root.visible, best: window.__game.dash.ghostData?.score }));
    ghostInfo.push(g);
  }
  const overAt = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if ((await page.evaluate(() => window.__game.dash.state)) === 'over') return true;
      await page.waitForTimeout(60);
    }
    return false;
  };
  let died = every ? false : await overAt(Math.max(0, runFor / 2 - 2600));
  if (!died && !every) {
    await shot('mid');
    died = await overAt(runFor / 2);
  }
  if (died) {
    await page.waitForTimeout(250);
    await shot('finale1');
    await page.waitForTimeout(550);
    await shot('finale2');
    await page.waitForTimeout(600);
    await shot('finale3');
  }
  const live = await page.evaluate(() => {
    const d = window.__game.dash;
    return { state: d.state, reason: d.reason, dist: Math.round(d.dist), flakes: d.got, fps: window.__fps, actions: window.__bot.actions, calls: window.__calls ?? null };
  });
  lives.push(live);
  if (!died) await shot('late');
  // end the run on purpose if the bot is still alive: pause, then End run
  if (live.state === 'run') {
    await page.evaluate(() => (window.__bot.on = false));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    await shot('pause');
    await page.keyboard.press('KeyQ');
  }
  await page.waitForFunction(() => document.querySelector('.dash-panel.on h2')?.textContent && !/Paused/.test(document.querySelector('.dash-panel.on h2').textContent), null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await shot('results');
  panels.push(await page.evaluate(() => [...document.querySelectorAll('.dash-panel.on .rows div, .dash-panel.on .note, .dash-panel.on h2')].map((e) => e.textContent.trim()).join(' | ')));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game.mode === 'town', null, { timeout: 10000 });
  await page.waitForTimeout(800);
  await shot('back');
  await page.close();

}
await browser.close();
await server.close();
lives.forEach((l, i) => console.log(`[dash] visit ${i + 1} live: ${JSON.stringify(l)}`));
panels.forEach((p, i) => console.log(`[dash] visit ${i + 1} panel: ${p}`));
if (ghostInfo.length) console.log(`[dash] ghost on later visits: ${JSON.stringify(ghostInfo)}`);
console.log(`[dash] shots: ${shots.map((s) => s.split(/[\\/]/).pop()).join(', ')}`);
console.log(errors.length ? `[dash] errors:\n  ${errors.slice(0, 10).join('\n  ')}` : '[dash] no errors');
process.exit(0);

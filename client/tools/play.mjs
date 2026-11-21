// Headless play-test of the game page through the installed Edge/Chrome: click, hold keys, screenshot, measure fps.
// node tools/play.mjs --q "phase=0.5" --out shots/title
// node tools/play.mjs --q "guest=1&phase=0.5&stats=1" --keys "KeyW:1500,ShiftLeft+KeyD:1200" --fps --out shots/walk
// node tools/play.mjs --q "phase=0.85" --mobile --click ".guest" --out shots/phone
// node tools/play.mjs --q "guest=1" --eval "dispatchEvent(new Event('x'))" --keys "KeyT:120" --out shots/t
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
const out = resolve(root, opt('out', 'shots/game'));
const [w, h] = String(opt('size', '1280x720')).split('x').map(Number);
const mobile = !!opt('mobile', false);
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
    /* try the next browser */
  }
}
if (!browser) throw new Error('no installed Edge or Chrome found');
const context = mobile
  ? await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  : await browser.newContext({ viewport: { width: w, height: h } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const q = String(opt('q', ''));
await page.goto(`http://127.0.0.1:${port}/index.html${q ? `?${q}` : ''}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true || window.__error, null, { timeout: 120000 });
const fatal = await page.evaluate(() => window.__error);
if (fatal) errors.push(`boot: ${fatal}`);
await page.waitForTimeout(+opt('wait', 900));

// --eval: run a snippet in the page first (e.g. fire a test event)
const snippet = opt('eval', null);
if (snippet) {
  await page.evaluate(snippet);
  await page.waitForTimeout(200);
}
const click = opt('click', null);
if (click) {
  await page.click(click);
  await page.waitForTimeout(900);
}
const keys = opt('keys', null);
if (keys) {
  for (const step of String(keys).split(',')) {
    const [combo, ms] = step.split(':');
    const codes = combo.split('+');
    for (const c of codes) await page.keyboard.down(c);
    await page.waitForTimeout(+ms || 500);
    for (const c of codes.reverse()) await page.keyboard.up(c);
  }
  await page.waitForTimeout(300);
}
await page.screenshot({ path: `${out}.png` });
let fps = null;
if (opt('fps', false)) {
  await page.waitForTimeout(9000);
  const r = await page.evaluate(() => ({ fps: window.__fps, q: window.__quality }));
  fps = `${r.fps}${r.q ? ` (auto quality: ${r.q})` : ''}`;
}
await browser.close();
await server.close();
console.log(`[play] ${out}.png${fps !== null ? ` · ${fps} fps` : ''}${errors.length ? `\n[play] errors:\n  ${errors.slice(0, 8).join('\n  ')}` : ' · no errors'}`);
process.exit(0);

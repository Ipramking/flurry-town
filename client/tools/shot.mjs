// Headless screenshots of the viewer through the installed Edge/Chrome (no browser downloads).
// node tools/shot.mjs --model yeti.glb --views front,threeq,side,back --anim idle --time night --out shots/yeti
// node tools/shot.mjs --views threeq --anim walk --frames 8 --out shots/yeti
// extra: --size 480x660  --outline 0|1  --thickness 1.0  --breakup 0.3  --fur e8761c
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const model = opt('model', 'yeti.glb');
const views = opt('views', 'front,threeq,side,back').split(',');
const anim = opt('anim', 'idle');
const frames = +opt('frames', 0);
const time = opt('time', 'night');
const [w, h] = opt('size', '480x660').split('x').map(Number);
const out = resolve(root, opt('out', 'shots/yeti'));
const extra = ['outline', 'thickness', 'breakup', 'fur', 'acc', 'lineup', 'snow', 'moves']
  .filter((k) => opt(k) !== undefined)
  .map((k) => `&${k}=${encodeURIComponent(opt(k))}`)
  .join('');
mkdirSync(dirname(out), { recursive: true });

await import('./sync-art.mjs');
const t0 = Date.now();
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;

async function launch(soft) {
  const args = ['--ignore-gpu-blocklist', '--enable-webgl'];
  if (soft) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ channel, headless: true, args });
    } catch {
      /* try the next installed browser */
    }
  }
  throw new Error('no installed Edge or Chrome found');
}

const url = (v) =>
  `http://127.0.0.1:${port}/viewer.html?model=/models/${model}&view=${v}&anim=${anim}&time=${time}&w=${w}&h=${h}${extra}`;
let browser = await launch(false);
let page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('pageerror', (e) => console.error('[page]', e.message));

async function open(v) {
  await page.goto(url(v));
  await page.waitForFunction(() => window.__ready === true || window.__error, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__error);
  if (err) throw new Error(err);
}

try {
  await open(views[0]);
} catch (e) {
  console.warn('[shot] hardware WebGL failed, retrying with SwiftShader:', e.message);
  await browser.close();
  browser = await launch(true);
  page = await browser.newPage({ viewport: { width: w, height: h } });
  await open(views[0]);
}

const shots = [];
const twoFrames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const canvasShot = async (path) => {
  await (await page.$('canvas')).screenshot({ path });
  shots.push(path);
};

if (frames > 0) {
  const dur = await page.evaluate((a) => window.clipDuration(a), anim);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => window.setAnimTime(t), (dur * i) / frames);
    await twoFrames();
    await canvasShot(`${out}_${anim}_${i}.png`);
  }
} else {
  for (const [i, v] of views.entries()) {
    if (i > 0) await open(v);
    await page.evaluate(() => window.setAnimTime(0));
    await twoFrames();
    await canvasShot(`${out}_${v}.png`);
  }
}

// contact sheet: lay the shots out in a grid page and screenshot it
const cols = Math.min(shots.length, 4);
const rows = Math.ceil(shots.length / cols);
const imgs = shots
  .map((p) => `<img src="data:image/png;base64,${readFileSync(p).toString('base64')}" style="width:${w}px;height:${h}px;display:block">`)
  .join('');
await page.setViewportSize({ width: cols * w, height: rows * h });
await page.setContent(`<body style="margin:0"><div style="display:grid;grid-template-columns:repeat(${cols},${w}px)">${imgs}</div></body>`);
const sheet = `${out}${frames > 0 ? `_${anim}` : ''}_sheet.png`;
await page.screenshot({ path: sheet });
await browser.close();
await server.close();
console.log(`[shot] ${shots.length} shots + ${sheet} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(0);

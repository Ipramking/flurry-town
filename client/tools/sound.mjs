// Headless sound check: the lo-fi music renders after the first key press, both loops start, effects play cleanly.
// node tools/sound.mjs
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/index.html?guest=1&phase=0.45`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const t0 = Date.now();
await page.keyboard.press('KeyW');
await page.waitForFunction(() => Object.keys(window.__sound?.loops ?? {}).length > 0, null, { timeout: 30000 });
const info = await page.evaluate(() => ({ state: window.__sound.ctx.state, rate: window.__sound.ctx.sampleRate, loops: Object.keys(window.__sound.loops) }));
console.log(`[sound] music ready in ${Date.now() - t0} ms: ${JSON.stringify(info)}`);
await page.evaluate(() => ['flake', 'step', 'jump', 'land', 'quest', 'buy', 'hit', 'splash', 'win'].forEach((n, i) => setTimeout(() => window.__sound.play(n), i * 80)));
await page.keyboard.down('KeyW');
await page.waitForTimeout(2500);
await page.keyboard.up('KeyW');
console.log(`[sound] fps ${await page.evaluate(() => window.__fps)} · ${errors.length ? errors.slice(0, 5).join(' | ') : 'no errors'}`);
await browser.close();
await server.close();
process.exit(0);

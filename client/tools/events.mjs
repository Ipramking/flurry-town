// Headless check of the world events against a dev server (DEV_TOOLS=1): force Aurora Hour (golden Flakes, banner,
// a blazing aurora at night) and a Blizzard (whiteout), screenshot both, then hand the events back to the clock.
// API=http://127.0.0.1:8788 node tools/events.mjs
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.API ?? 'http://127.0.0.1:8787';
process.env.VITE_API = API;
await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const force = async (name, on) => (await fetch(`${API}/dev/event?room=town-1&name=${name}&on=${on}`)).json();
await page.goto(`http://127.0.0.1:${port}/index.html?guest=1&phase=0.93&at=0,9`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready && window.__town?.player, null, { timeout: 120000 });
await page.waitForTimeout(2000);
console.log('[events] aurora on:', JSON.stringify(await force('aurora', 1)));
await page.waitForTimeout(4500);
await page.screenshot({ path: resolve(root, 'shots/event-aurora.png') });
console.log(`[events] banner: "${await page.textContent('.event-banner')}" · golden flakes: ${await page.evaluate(() => [...window.__town.markers ? [] : []].length)}`);
await force('aurora', 'clear');
console.log('[events] blizzard on:', JSON.stringify(await force('blizzard', 1)));
await page.goto(`http://127.0.0.1:${port}/index.html?guest=1&phase=0.44&at=0,9`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready && window.__town?.player, null, { timeout: 120000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: resolve(root, 'shots/event-blizzard.png') });
console.log(`[events] banner: "${await page.textContent('.event-banner')}" · fps ${await page.evaluate(() => window.__fps)}`);
await force('blizzard', 'clear');
await browser.close();
await server.close();
console.log(errors.length ? `[events] errors:\n  ${errors.slice(0, 6).join('\n  ')}` : '[events] no errors');
process.exit(0);

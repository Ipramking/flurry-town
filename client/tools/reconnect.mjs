// Headless check: the town reconnects by itself when the server restarts.
// Starts the page as a guest, waits for the online pill, then the caller restarts the server; we watch it come back.
// node tools/reconnect.mjs   (prints READY, then waits up to 60 s for "Back in town")
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.env.VITE_API = process.env.API ?? 'http://127.0.0.1:8787';
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(`http://127.0.0.1:${port}/index.html?guest=1&phase=0.45&at=3,9`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !document.querySelector('.online')?.classList.contains('off') && document.querySelector('.online .lbl')?.textContent.includes('online'), null, { timeout: 120000 });
console.log('[reconnect] READY: connected');
const lost = await page.waitForFunction(() => document.querySelector('.online')?.classList.contains('off'), null, { timeout: 90000 }).then(() => true).catch(() => false);
console.log(`[reconnect] lost the server: ${lost}`);
const back = await page.waitForFunction(() => !document.querySelector('.online')?.classList.contains('off'), null, { timeout: 90000 }).then(() => true).catch(() => false);
const pos = await page.evaluate(() => { const p = window.__town.player.root.position; return [p.x.toFixed(1), p.z.toFixed(1)]; });
console.log(`[reconnect] back online by itself: ${back} · standing at ${pos.join(', ')}`);
await browser.close();
await server.close();
process.exit(0);

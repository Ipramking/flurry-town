// Two players in one town (needs the local server: `npm run dev` in server/):
// player B walks into view and chats; we screenshot player A's screen.
// node tools/multi.mjs --out shots/multi
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'shots/multi');
mkdirSync(dirname(out), { recursive: true });
await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/index.html`;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist'] });
const errors = [];
const open = async (q) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ready === true || window.__error, null, { timeout: 120000 });
  return page;
};
const a = await open('guest=1&phase=0.5&at=0,12');
const b = await open('guest=1&phase=0.5&at=-3,16');
await b.waitForTimeout(1500);
await b.keyboard.down('KeyW');
await b.waitForTimeout(900);
await b.keyboard.up('KeyW');
await b.keyboard.press('Enter');
await b.keyboard.type('hello from the other yeti!');
await b.keyboard.press('Enter');
await b.keyboard.press('Digit1');
await a.waitForTimeout(1200);
await a.screenshot({ path: `${out}_a.png` });
await b.screenshot({ path: `${out}_b.png` });
const online = await a.evaluate(() => document.querySelector('.online')?.textContent);
await browser.close();
await server.close();
console.log(`[multi] ${out}_a.png, ${out}_b.png · A sees: ${online?.trim()}${errors.length ? `\nerrors: ${errors.join(' | ')}` : ' · no errors'}`);
process.exit(0);

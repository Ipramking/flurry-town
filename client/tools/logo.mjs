// Render the 1:1 logo (client/logo.html) to docs/media/logo.png (1024x1024).
// node tools/logo.mjs [--out ../docs/media/logo.png]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const out = resolve(root, argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : '../docs/media/logo.png');
mkdirSync(dirname(out), { recursive: true });
await import('./sync-art.mjs');
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1024, height: 1024 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${port}/logo.html`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__logoReady, null, { timeout: 60000 });
await page.waitForTimeout(500);
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1024, height: 1024 } });
await browser.close();
await server.close();
console.log(`[logo] ${out}${errors.length ? ` · errors: ${errors.join(' | ')}` : ''}`);
process.exit(0);

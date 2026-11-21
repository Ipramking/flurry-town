// Headless play-test of the Lucky Igloo as a signed-in player (local dev build + a server with DEV_TOOLS=1):
// sign in with a throwaway key, top up Flakes, walk to the igloo, spin twice, screenshot the wheel and the result.
// API=http://127.0.0.1:8787 node tools/lucky.mjs [--out shots/lucky]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.API ?? process.env.VITE_API ?? 'http://127.0.0.1:8787';
const argv = process.argv.slice(2);
const out = resolve(root, argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'shots/lucky');
mkdirSync(dirname(out), { recursive: true });

// sign in like a wallet would (signPersonalMessage), then top up Flakes with the local dev hook
const kp = new Ed25519Keypair();
const addr = kp.getPublicKey().toSuiAddress();
const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`)).json();
const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ addr, nonce, signature }) })).json();
const grant = await (await fetch(`${API}/dev/grant?addr=${addr}&n=60`)).json();
console.log(`[lucky] signed in, ${grant.flakes} Flakes`);

await import('./sync-art.mjs');
process.env.VITE_API = API;
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/index.html?devtoken=${encodeURIComponent(token)}&name=Lucky&phase=0.85&at=7.9,9.6`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready && window.__town?.player, null, { timeout: 120000 });
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}-0-igloo.png` });
await page.keyboard.press('KeyE');
await page.waitForSelector('.lucky.on', { timeout: 8000 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}-1-wheel.png` });
for (let i = 0; i < 2; i++) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  if (i === 0) await page.screenshot({ path: `${out}-2-spinning.png` });
  await page.waitForFunction(() => !/Drawing/.test(document.querySelector('.lk-msg')?.textContent ?? ''), null, { timeout: 20000 });
  await page.waitForTimeout(600);
  console.log(`[lucky] spin ${i + 1}: ${await page.textContent('.lk-msg')} · ${await page.textContent('.lk-flakes b')} Flakes · ${await page.textContent('.lk-left')}`);
}
await page.screenshot({ path: `${out}-3-result.png` });
await page.keyboard.press('Escape');
await browser.close();
await server.close();
console.log(errors.length ? `[lucky] errors:\n  ${errors.slice(0, 6).join('\n  ')}` : '[lucky] no errors');
process.exit(0);

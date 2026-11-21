// Headless play-test of the townsfolk: talk to Sir Flake, take his job, walk to the beacon, pick the item up,
// bring it back, get paid; then snowball him over and rebuild him with E. Screenshots along the way.
// node tools/npc.mjs [--npc sirflake] [--q "guest=1&phase=0.45"] [--out shots/npc]
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? def : argv[i + 1];
};
const out = resolve(root, opt('out', 'shots/npc'));
const key = opt('npc', 'sirflake');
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
    /* next */
  }
}
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const log = [];
const step = (s) => {
  log.push(s);
  console.log(`[npc] ${s}`);
};
await page.goto(`http://127.0.0.1:${port}/index.html?${opt('q', 'guest=1&phase=0.45&stats=1')}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready && window.__town?.snowmen?.map.size >= 4, null, { timeout: 120000 });
await page.waitForTimeout(800);

// walk like a player would: small steps at running speed (the server rejects teleports)
const walkTo = (x, z, stop = 1.0) =>
  page.evaluate(
    ([x, z, stop]) =>
      new Promise((done) => {
        const p = window.__town.player.root;
        const t0 = performance.now();
        const tick = () => {
          const dx = x - p.position.x;
          const dz = z - p.position.z;
          const d = Math.hypot(dx, dz);
          if (d <= stop || performance.now() - t0 > 20000) return done(d);
          const s = Math.min(d - stop + 0.01, 0.12);
          p.position.x += (dx / d) * s;
          p.position.z += (dz / d) * s;
          p.rotation.y = Math.atan2(dx, dz);
          requestAnimationFrame(tick);
        };
        tick();
      }),
    [x, z, stop],
  );
const face = (x, z) => page.evaluate(([x, z]) => {
  const p = window.__town.player.root;
  p.rotation.y = Math.atan2(x - p.position.x, z - p.position.z);
}, [x, z]);
const snowPos = await page.evaluate((k) => {
  const r = window.__town.snowmen.byNpc(k);
  return { x: r.pos.x, z: r.pos.z, name: r.name };
}, key);
const shot = (n) => page.screenshot({ path: `${out}-${n}.png` });
const press = async (code, ms = 120) => {
  await page.keyboard.down(code);
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
};

await walkTo(snowPos.x, snowPos.z + 2.4, 0.3);
await face(snowPos.x, snowPos.z);
await page.waitForTimeout(400);
await press('KeyE');
await page.waitForFunction(() => window.__town.dialogueOpen, null, { timeout: 8000 });
await page.waitForTimeout(900);
await shot('1-hello');
step(`talking to ${snowPos.name}: ${await page.textContent('.dialogue .line')}`);
await press('Digit1'); // Any jobs for me?
await page.waitForTimeout(900);
step(`offer: ${await page.textContent('.dialogue .line')}`);
await press('Digit1'); // Sure, leave it to me!
await page.waitForFunction(() => window.__town.quest, null, { timeout: 8000 });
await page.waitForTimeout(500);
await press('Escape');
const quest = await page.evaluate(() => ({ ...window.__town.quest }));
step(`quest: ${quest.title} (${quest.step})`);
const items = await page.evaluate(() => [...window.__town.markers.items.values()].map((i) => ({ id: i.id, x: i.x, z: i.z, kind: i.kind })));
step(`${items.length} beacon(s): ${items.map((i) => `${i.kind}@${i.x.toFixed(1)},${i.z.toFixed(1)}`).join(' ')}`);
for (const [n, it] of items.entries()) {
  const r = Math.hypot(it.x, it.z) || 1; // stand further out from the plaza, looking in (the big tree stays behind the beacon)
  await walkTo(it.x + (it.x / r) * 4.2, it.z + (it.z / r) * 4.2, 0.3);
  await face(it.x, it.z);
  await page.waitForTimeout(500);
  if (n === 0) await shot('2-beacon');
  await walkTo(it.x, it.z, 0.4);
  await page.waitForFunction((id) => !window.__town.markers.items.has(id), it.id, { timeout: 8000 }).catch(() => step('item NOT picked up'));
}
step(`after pickup: ${await page.textContent('.quest .qs')}`);
await walkTo(snowPos.x, snowPos.z + 2.4, 0.3);
await face(snowPos.x, snowPos.z);
await page.waitForTimeout(500);
await press('KeyE');
await page.waitForFunction(() => window.__town.dialogueOpen, null, { timeout: 8000 });
await page.waitForTimeout(700);
const choices = await page.$$eval('.dialogue .choice', (b) => b.map((x) => x.textContent));
step(`choices on return: ${choices.join(' | ')}`);
await press('Digit1'); // hand it in
await page.waitForTimeout(1200);
await shot('3-done');
step(`thanks: ${await page.textContent('.dialogue .line')} · job card: ${await page.textContent('.quest .qs')} · Flakes: ${await page.textContent('.flakes .count')}`);
await press('Escape');

// snowball him over, then rebuild him
await walkTo(snowPos.x, snowPos.z + 5, 0.3);
await face(snowPos.x, snowPos.z);
await page.waitForTimeout(1500);
await press('Digit6');
await page.waitForFunction((k) => window.__town.snowmen.byNpc(k).down, key, { timeout: 8000 }).catch(() => step('no knock-down'));
await page.waitForTimeout(1500);
await shot('4-knocked');
step(`knocked: ${await page.evaluate((k) => window.__town.snowmen.byNpc(k).a, key)}`);
await walkTo(snowPos.x, snowPos.z + 2.0, 0.3);
await face(snowPos.x, snowPos.z);
await page.keyboard.down('KeyE');
await page.waitForFunction((k) => !window.__town.snowmen.byNpc(k).down, key, { timeout: 12000 }).catch(() => step('not rebuilt'));
await page.keyboard.up('KeyE');
await page.waitForTimeout(900);
await shot('5-rebuilt');
step(`rebuilt: ${await page.evaluate((k) => window.__town.snowmen.byNpc(k).a, key)} · Flakes: ${await page.textContent('.flakes .count')}`);
const fps = await page.evaluate(() => window.__fps);
await browser.close();
await server.close();
console.log(`[npc] fps ${fps} · ${errors.length ? `errors:\n  ${errors.slice(0, 8).join('\n  ')}` : 'no errors'}`);
process.exit(0);

// Turn chosen screenshots into compact JPEGs for the README and the submission (docs/media/*.jpg).
// node tools/media.mjs name=path [name=path ...]
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, '../docs/media');
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.split('=');
  const b64 = readFileSync(file).toString('base64');
  await page.setContent(`<html><body style="margin:0;background:#000"><img src="data:image/png;base64,${b64}" style="display:block;width:1280px;height:720px"></body></html>`);
  await page.waitForFunction(() => document.querySelector('img').complete);
  await page.screenshot({ path: resolve(outDir, `${name}.jpg`), type: 'jpeg', quality: 84 });
  console.log(`[media] ${name}.jpg`);
}
await browser.close();
process.exit(0);

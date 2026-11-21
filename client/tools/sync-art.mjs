// Copy the latest exported models from art/out into public/models (run before every screenshot).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '..', '..', 'art', 'out');
const dst = resolve(here, '..', 'public', 'models');
mkdirSync(dst, { recursive: true });
const copied = existsSync(src) ? readdirSync(src).filter((f) => f.endsWith('.glb')) : [];
for (const f of copied) copyFileSync(join(src, f), join(dst, f));
console.log(`[sync-art] ${copied.length ? copied.join(', ') : 'nothing to copy'}`);

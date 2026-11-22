// The weather (Phase 2), on the same shared clock as the sky and the events, so every player sees the same sky
// without any syncing. Spells of about two and a half minutes: clear, light snow, snowing, or heavy snow, each
// with its own wind; they blend into each other. The midday Blizzard (shared/events.js) whites everything out,
// and Aurora Hour clears the sky so the aurora shows.
import { eventsAt } from './events.js';

const SPELL = 150; // seconds
const KINDS = {
  clear: { label: 'Clear', snow: 0.06, storm: 0, cloud: 0, wind: 0.15 },
  light: { label: 'Light snow', snow: 0.35, storm: 0.04, cloud: 0.25, wind: 0.3 },
  snow: { label: 'Snowing', snow: 0.7, storm: 0.14, cloud: 0.5, wind: 0.5 },
  heavy: { label: 'Heavy snow', snow: 1, storm: 0.32, cloud: 0.75, wind: 0.85 },
};
const BLIZZARD = { label: 'Blizzard', snow: 1, storm: 1, cloud: 1, wind: 1.4 };

function hash(n) {
  let h = Math.imul(n ^ 0x27d4eb2d, 0x165667b1) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
}

function spell(i) {
  const r = hash(i);
  const kind = r < 0.25 ? 'clear' : r < 0.6 ? 'light' : r < 0.85 ? 'snow' : 'heavy';
  const a = hash(i + 7919) * Math.PI * 2;
  return { ...KINDS[kind], kind, wx: Math.cos(a), wz: Math.sin(a) };
}

const mix = (a, b, t) => a + (b - a) * t;

// { kind, label, snow 0..1 (how much falls), storm 0..1 (whiteout), cloud 0..1 (overcast), wind (m/s-ish), wx, wz }
export function weatherAt(ms, zone = 0) {
  const s = ms / 1000 / SPELL;
  const i = Math.floor(s);
  const f = s - i;
  const a = spell(i);
  const b = spell(i + 1);
  // the last 30% of a spell eases into the next
  const t = f < 0.7 ? 0 : ((f - 0.7) / 0.3) ** 2 * (3 - 2 * ((f - 0.7) / 0.3));
  let w = {
    kind: t < 0.5 ? a.kind : b.kind,
    label: t < 0.5 ? a.label : b.label,
    snow: mix(a.snow, b.snow, t),
    storm: mix(a.storm, b.storm, t),
    cloud: mix(a.cloud, b.cloud, t),
    wind: mix(a.wind, b.wind, t),
    wx: mix(a.wx, b.wx, t),
    wz: mix(a.wz, b.wz, t),
  };
  const ev = eventsAt(ms, zone);
  if (ev.blizzard) w = { ...w, ...BLIZZARD, kind: 'blizzard' };
  if (ev.aurora) w = { ...w, kind: 'clear', label: 'Clear', snow: Math.min(w.snow, 0.12), storm: 0, cloud: 0 };
  const l = Math.hypot(w.wx, w.wz) || 1;
  w.wx /= l;
  w.wz /= l;
  return w;
}

// one kind of weather, held (for testing: ?weather=heavy)
export function weatherOf(kind) {
  const k = kind === 'blizzard' ? BLIZZARD : KINDS[kind] ?? KINDS.clear;
  return { ...k, kind, wx: 0.8, wz: 0.6 };
}

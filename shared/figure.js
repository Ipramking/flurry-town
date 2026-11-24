// The Frost Cup (GTA pass, lane N5): figure skating at Frostbite Rink, the owner's skating competition. Shared by the
// client (the program, the live checklist, the judges' cards) and the server (it scores the program again from its
// elements, checks what's plausible in a minute, and pays). A program is a minute on the rink's ice, to the music:
// - Jumps: Space, spinning with A/D in the air. Whole turns land clean; more turns, more points.
// - Spin: hold Q on the spot. The longer and faster, the better.
// - Spiral: hold E, gliding on one leg at speed.
// - Footwork: quick left-right carves, one after another.
// Each element started on the beat earns a timing bonus. Artistry: timing, flow (no stopping), using the whole rink,
// and variety. Three judges hold up their cards, each in their own way.
export const PROGRAM_S = 60;
export const BPM = 78; // (the town's own lo-fi song: client/src/audio/sound.js)

// points for each element: a jump by its turns (clean only; a fall costs), a spin and a spiral by how long they last,
// footwork by how many quick changes of edge
export const ELEMENTS = {
  jump: { name: 'Jump', points: (turns) => [0, 2.5, 4.5, 6.5, 8.5][Math.min(4, Math.max(0, turns))] },
  spin: { name: 'Spin', points: (s) => Math.min(6, 1 + s * 1.1) },
  spiral: { name: 'Spiral', points: (s) => Math.min(5, 0.8 + s * 1.0) },
  footwork: { name: 'Footwork', points: (n) => Math.min(6, n * 0.55) },
};
export const FALL = -1.5;
export const ON_BEAT = 0.6; // bonus per element started on the beat
// the most a minute can hold (the server refuses more)
export const LIMITS = { jump: 14, spin: 6, spiral: 6, footwork: 8, falls: 20 };

// the technical score from a program's elements: [{ k, v (turns | seconds | changes), beat (0..1: how close to the
// beat it started), clean }]
export function technical(elements) {
  let t = 0;
  const seen = new Set();
  for (const e of elements) {
    if (e.k === 'fall') {
      t += FALL;
      continue;
    }
    const def = ELEMENTS[e.k];
    if (!def) continue;
    const v = Math.max(0, Number(e.v) || 0);
    let p = def.points(e.k === 'jump' ? Math.round(v) : v);
    // the same element again counts less (variety matters)
    const key = e.k === 'jump' ? `jump${Math.round(v)}` : e.k;
    if (seen.has(key)) p *= 0.6;
    seen.add(key);
    t += p + (Math.max(0, Math.min(1, Number(e.beat) || 0)) > 0.75 ? ON_BEAT : 0);
  }
  return Math.max(0, Math.round(t * 10) / 10);
}

// is a program possible at all? elements within the limits, each within its bounds
export function plausible(elements) {
  if (!Array.isArray(elements) || elements.length > 60) return false;
  const n = {};
  for (const e of elements) {
    if (!e || typeof e !== 'object') return false;
    n[e.k] = (n[e.k] ?? 0) + 1;
    if (e.k === 'jump' && !(Number(e.v) >= 1 && Number(e.v) <= 4)) return false;
    if ((e.k === 'spin' || e.k === 'spiral') && !(Number(e.v) > 0 && Number(e.v) <= 12)) return false;
    if (e.k === 'footwork' && !(Number(e.v) >= 4 && Number(e.v) <= 24)) return false;
  }
  return Object.entries(n).every(([k, c]) => (k === 'fall' ? c <= LIMITS.falls : ELEMENTS[k] ? c <= LIMITS[k] : false));
}

// the judges: Ivy is generous, Frostbite is strict, Velour only cares about style
export const PANEL = [
  { key: 'ivy', name: 'Judge Ivy', bias: 0.4, art: 0.5, hi: 'Wonderful! I could watch that all day.', lo: 'Aww, brave try, sweetie!' },
  { key: 'frostbite', name: 'Judge Frostbite', bias: -0.4, art: 0.3, hi: 'Hmph. Acceptable. Quite good, even.', lo: 'Sloppy. The ice deserves better.' },
  { key: 'velour', name: 'Judge Velour', bias: 0, art: 1.0, hi: 'Magnifique! Such flow!', lo: 'Where was the music in that, darling?' },
];
// each judge's card (0..10): the program's own marks, leaning their way, plus a small steady personality swing
export function cards(tech, art, seed = 1) {
  return PANEL.map((j, i) => {
    const swing = Math.sin(seed * 12.9898 + i * 78.233) * 0.25;
    const raw = (Math.min(10, tech / 3) * (1 - j.art * 0.5) + art * (0.5 + j.art * 0.5)) / (1 - j.art * 0.5 + 0.5 + j.art * 0.5);
    const score = Math.max(0, Math.min(10, raw + j.bias + swing));
    return { ...j, score: Math.round(score * 10) / 10, line: score >= 6.5 ? j.hi : j.lo };
  });
}

// Flakes for a program (the server's word): by the total, the judges' average x 10
export function payFor(total) {
  return total >= 75 ? 15 : total >= 55 ? 10 : total >= 35 ? 6 : 3;
}

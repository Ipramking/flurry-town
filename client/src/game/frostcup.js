// The Frost Cup (GTA pass, lane N5): a minute of figure skating on Frostbite Rink, to the town's own song.
// - The program: on the HUD, the clock, a ring pulsing on the beat, and the four elements to show (a jump, a spin, a
//   spiral and footwork), ticked off as you do them, with the technical score so far.
// - Artistry: how close to the beat your elements started, flow (stopping costs), how much of the rink you used, and
//   variety.
// - The judges: Ivy, Frostbite and Velour hold up their cards one by one (shared/figure.js), and the server scores the
//   program again and pays.
import { sound } from '../audio/sound.js';
import { PROGRAM_S, ELEMENTS, technical, cards } from '../../../shared/figure.js';
import { RINK, onRink } from '../../../shared/lake.js';

const KINDS = ['jump', 'spin', 'spiral', 'footwork'];
const GRID = [6, 12]; // the rink in cells (across, along): how much of it you used
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class FrostCup {
  constructor(ui) {
    this.active = false;
    this.el = document.createElement('div');
    this.el.className = 'frostcup';
    ui.appendChild(this.el);
    this.card = document.createElement('div');
    this.card.className = 'fc-cards';
    ui.appendChild(this.card);
  }

  // a new program: seed (the server's, for the judges), the countdown first
  start(seed) {
    this.active = true;
    this.seed = seed;
    this.t = -3;
    this.elements = [];
    this.cells = new Set();
    this.stillT = 0;
    this.breaks = 0;
    this.last = null;
    this.el.classList.add('on');
    this.card.classList.remove('on');
    this.draw(0, null);
  }

  stop() {
    this.active = false;
    this.el.classList.remove('on');
  }

  // how close to a beat this moment is (1: right on it)
  onBeat() {
    const b = sound.beats();
    const f = b - Math.floor(b);
    return 1 - Math.min(f, 1 - f) * 2;
  }

  // a frame of the program: you (where, how fast) and what skating says you just did. Returns 'done' at the end
  update(dt, x, z, speed, ev) {
    if (!this.active) return null;
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.lastCount) {
        this.lastCount = n;
        sound.play('beep');
      }
      this.draw(0, null);
      return null;
    }
    const beat = this.onBeat();
    // what you did, as elements
    const add = (k, v, clean = true) => {
      this.elements.push({ k, v, beat: Math.round(beat * 100) / 100, clean });
      this.last = { k, v, beat, at: this.t };
    };
    if (ev?.landed) {
      if (ev.landed.clean && ev.landed.turns >= 1) add('jump', ev.landed.turns);
      else if (!ev.landed.clean) this.elements.push({ k: 'fall' });
    }
    if (ev?.spin) add('spin', ev.spin);
    if (ev?.spiral) add('spiral', ev.spiral);
    if (ev?.footwork) add('footwork', ev.footwork);
    // flow: standing still breaks it; and how much of the rink you've used
    this.stillT = speed < 0.6 ? this.stillT + dt : 0;
    if (this.stillT > 1.6) {
      this.breaks++;
      this.stillT = -2; // (one break per stop)
    }
    if (onRink(x, z)) {
      const cx = Math.floor(((x - RINK.x + RINK.a) / (2 * RINK.a)) * GRID[0]);
      const cz = Math.floor(((z - RINK.z + RINK.b) / (2 * RINK.b)) * GRID[1]);
      this.cells.add(`${cx},${cz}`);
    }
    this.draw(beat, this.last);
    if (this.t >= PROGRAM_S) {
      this.stop();
      return 'done';
    }
    return null;
  }

  // artistry (0..10): timing (elements on the beat), flow (few stops), the rink used, variety
  artistry() {
    const els = this.elements.filter((e) => e.k !== 'fall');
    const timing = els.length ? els.reduce((a, e) => a + e.beat, 0) / els.length : 0;
    const flow = Math.max(0, 1 - this.breaks * 0.18);
    const used = Math.min(1, this.cells.size / (GRID[0] * GRID[1] * 0.55));
    const variety = new Set(els.map((e) => e.k)).size / KINDS.length;
    return Math.round(Math.min(10, timing * 3 + flow * 2.5 + used * 2.5 + variety * 2) * 10) / 10;
  }

  // the claim for the server (and the judges' marks it'll come back with)
  result() {
    const art = this.artistry();
    const tech = technical(this.elements);
    const panel = cards(tech, art, this.seed);
    return { elements: this.elements, art, tech, panel, total: Math.round((panel.reduce((a, j) => a + j.score, 0) / panel.length) * 10) };
  }

  draw(beat, last) {
    const done = new Set(this.elements.map((e) => e.k));
    const secs = Math.max(0, Math.ceil(this.t < 0 ? -this.t : PROGRAM_S - this.t));
    const tick = (k) => `<span class="${done.has(k) ? 'got' : ''}">${done.has(k) ? '✓' : '○'} ${ELEMENTS[k].name}</span>`;
    const lastTxt = last && this.t - last.at < 2.2 ? `<em>${ELEMENTS[last.k].name}${last.k === 'jump' ? ` (${last.v} turn${last.v > 1 ? 's' : ''})` : ''}${last.beat > 0.75 ? ' · on the beat!' : ''}</em>` : '';
    this.el.innerHTML = `<b class="fc-title">Frost Cup</b><i class="fc-beat" style="transform:scale(${(1 + beat * 0.45).toFixed(2)});opacity:${(0.35 + beat * 0.65).toFixed(2)}"></i><b class="fc-time">${this.t < 0 ? `Starting in ${secs}` : `${secs} s`}</b><div class="fc-els">${KINDS.map(tick).join('')}</div><span class="fc-tech">Technical ${technical(this.elements).toFixed(1)}</span>${lastTxt}`;
  }

  // the judges' cards, one by one; then the total (and the server's word, when it comes)
  async reveal(res, verdict = null) {
    this.card.classList.add('on');
    const row = (j, shown) => `<div class="fc-card ${shown ? 'up' : ''}"><b>${esc(j.name)}</b><span>${shown ? j.score.toFixed(1) : '?'}</span><p>${shown ? esc(j.line) : ''}</p></div>`;
    for (let k = 0; k <= res.panel.length; k++) {
      this.card.innerHTML = `<h3>The judges</h3><div class="fc-row">${res.panel.map((j, i) => row(j, i < k)).join('')}</div>${k === res.panel.length ? `<p class="fc-total">Technical ${res.tech.toFixed(1)} · Artistry ${res.art.toFixed(1)} · <b>${res.total} points</b>${verdict ? ` · ${verdict}` : ''}</p>` : ''}`;
      if (k < res.panel.length) {
        sound.play(k === res.panel.length - 1 ? 'win' : 'ui');
        await new Promise((r) => setTimeout(r, 1100));
      }
    }
  }

  hideCards() {
    this.card.classList.remove('on');
  }
}

// Your vitals (GTA pass, lane C; the rules are shared/health.js), in a cluster round the minimap, bottom left:
// - Health: pink-red, the knockout meter;
// - Padding: blue, only while you wear a padded vest;
// - Warmth: an orange ring round the minimap, icy blue when you're freezing, glowing while you're Toasty.
// Full bars fade after a few seconds. A hit flashes the screen's edges (red for a hit, frost blue for the cold); below 25
// Health the world drains of colour and your heart thumps. Knocked out: a stamped "KNOCKED OUT".
// Also HpBars: a little bar over a foe for a few seconds after it's hit.
import * as THREE from 'three';
import { HP_MAX, PAD_MAX } from '../../../shared/health.js';
import { WARM_MAX } from '../../../shared/wilds.js';

const RING_R = 90;
const RING_C = 2 * Math.PI * RING_R;

export class Vitals {
  constructor(ui, { sound, canvas }) {
    this.sound = sound;
    this.canvas = canvas;
    this.el = document.createElement('div');
    this.el.className = 'vitals';
    this.el.innerHTML = '<div class="bar hp" title="Health"><u></u></div><div class="bar pad" title="Padding"><u></u></div>';
    ui.appendChild(this.el);
    this.ring = document.createElement('div');
    this.ring.className = 'warmring';
    this.ring.innerHTML = `<svg viewBox="0 0 188 188"><circle class="bg" cx="94" cy="94" r="${RING_R}"/><circle class="w" cx="94" cy="94" r="${RING_R}" stroke-dasharray="${RING_C}" stroke-dashoffset="0" transform="rotate(-90 94 94)"/></svg><b class="toasty-tag">Toasty</b>`;
    ui.appendChild(this.ring);
    this.fx = document.createElement('div');
    this.fx.className = 'hurtfx';
    ui.appendChild(this.fx);
    this.stamp = document.createElement('div');
    this.stamp.className = 'ko-stamp';
    ui.appendChild(this.stamp);
    this.hp = HP_MAX;
    this.pad = 0;
    this.warmth = WARM_MAX;
    this.outside = false;
    this.changed = 0; // when the bars last changed (they fade once full and quiet)
    this.heartT = 0;
    this.low = false;
    this.visible = true;
    this.draw();
  }

  setHp(hp, pad = this.pad) {
    if (hp !== this.hp || pad !== this.pad) this.changed = performance.now();
    this.hp = hp;
    this.pad = pad;
    this.draw();
  }

  setWarmth(w, outside = this.outside) {
    if (Math.round(w) === Math.round(this.warmth) && outside === this.outside) return; // (called every frame)
    if (Math.round(w) !== Math.round(this.warmth)) this.changed = performance.now();
    this.warmth = w;
    this.outside = outside;
    this.draw();
  }

  toasty(ms) {
    clearTimeout(this.toastyT);
    this.ring.classList.add('toasty');
    this.toastyT = setTimeout(() => this.ring.classList.remove('toasty'), ms);
  }

  // a hit: the edges flash (frost blue for the cold), the bars give a nudge
  hurt(kind = 'hit') {
    this.fx.classList.toggle('cold', kind === 'cold');
    this.fx.classList.remove('on');
    void this.fx.offsetWidth; // restart the flash
    this.fx.classList.add('on');
    this.el.classList.remove('nudge');
    void this.el.offsetWidth;
    this.el.classList.add('nudge');
  }

  knockedOut(on, text = 'KNOCKED OUT') {
    this.stamp.textContent = text;
    this.stamp.classList.toggle('on', on);
  }

  show(on) {
    if (this.visible === on) return;
    this.visible = on;
    this.el.style.display = on ? '' : 'none';
    this.ring.style.display = on ? '' : 'none';
  }

  draw() {
    this.el.querySelector('.hp u').style.width = `${(Math.max(0, this.hp) / HP_MAX) * 100}%`;
    this.el.querySelector('.pad u').style.width = `${(Math.max(0, this.pad) / PAD_MAX) * 100}%`;
    this.el.classList.toggle('padded', this.pad > 0);
    this.el.querySelector('.hp').classList.toggle('low', this.hp < 25);
    const k = Math.max(0, Math.min(1, this.warmth / WARM_MAX));
    this.ring.querySelector('.w').setAttribute('stroke-dashoffset', String(RING_C * (1 - k)));
    this.ring.classList.toggle('cold', this.warmth < 35);
  }

  // every frame: fade what's full and quiet; low Health drains the colour and thumps
  update(dt) {
    const quiet = performance.now() - this.changed > 4000;
    this.el.classList.toggle('dim', quiet && this.hp >= HP_MAX);
    this.ring.classList.toggle('dim', quiet && this.warmth >= WARM_MAX && !this.outside);
    const low = this.hp < 25 && this.visible;
    if (low !== this.low) {
      this.low = low;
      if (this.canvas) this.canvas.style.filter = low ? 'saturate(0.5) contrast(1.05)' : '';
    }
    if (low) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.95;
        this.sound?.play('heart');
      }
    }
  }
}

// a bar over a foe for a few seconds after it's been hit: id -> { el, until, frac, lift }
export class HpBars {
  constructor(ui) {
    this.layer = document.createElement('div');
    this.layer.className = 'hpbars';
    ui.appendChild(this.layer);
    this.map = new Map();
    this.v = new THREE.Vector3();
  }

  show(id, frac, lift = 2.6) {
    let b = this.map.get(id);
    if (!b) {
      const el = document.createElement('div');
      el.className = 'hpbar';
      el.innerHTML = '<u></u>';
      this.layer.appendChild(el);
      b = { el };
      this.map.set(id, b);
    }
    Object.assign(b, { until: performance.now() + 3500, frac: Math.max(0, Math.min(1, frac)), lift });
    b.el.querySelector('u').style.width = `${b.frac * 100}%`;
  }

  // posOf(id): its position (a Vector3), or null
  update(camera, posOf, w, h) {
    const now = performance.now();
    for (const [id, b] of this.map) {
      const p = now < b.until ? posOf(id) : null;
      if (!p) {
        b.el.remove();
        this.map.delete(id);
        continue;
      }
      this.v.set(p.x, p.y + b.lift, p.z).project(camera);
      const on = this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
      b.el.style.display = on ? '' : 'none';
      if (on) b.el.style.transform = `translate(${((this.v.x + 1) / 2) * w}px, ${((1 - this.v.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }
}

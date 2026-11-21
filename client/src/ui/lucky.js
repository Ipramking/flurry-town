// The Lucky Igloo wheel: slices sized by their real odds (from the same table the chain uses), a spin that keeps
// turning until the server answers, then eases onto the slot Sui's randomness drew. Shows the transaction digest.
import { PRIZES, TOTAL, SPIN_COST, SPINS_PER_DAY } from '../../../shared/lucky.js';
import { sound } from '../audio/sound.js';

const TAU = Math.PI * 2;
const FLAKE = '<svg viewBox="0 0 24 24" width="14" height="14"><g stroke="#7cd8ff" stroke-width="2.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/></g></svg>';

// slice i spans [start, end) radians, clockwise from the pointer at the top
const SLICES = (() => {
  let a = 0;
  return PRIZES.map((p) => {
    const w = (p.weight / TOTAL) * TAU;
    const s = { start: a, end: a + w, mid: a + w / 2 };
    a += w;
    return s;
  });
})();

export class LuckyWheel {
  constructor(ui, { onSpin, onClose }) {
    this.onSpin = onSpin;
    this.onClose = onClose;
    this.el = document.createElement('div');
    this.el.className = 'lucky';
    this.el.innerHTML = `
      <div class="lk-head"><h2>Lucky Igloo</h2><div class="pill lk-flakes">${FLAKE}<b>0</b></div></div>
      <div class="lk-body">
        <div class="lk-wheel"><canvas width="560" height="560"></canvas><i class="lk-pointer"></i></div>
        <div class="lk-side">
          <div class="lk-odds"></div>
          <button class="btn primary lk-spin">Spin · ${SPIN_COST} ${FLAKE}</button>
          <p class="lk-left"></p>
        </div>
      </div>
      <p class="lk-msg" role="status"></p>
      <div class="lk-foot"><span>Every spin is drawn on Sui with on-chain randomness. Prizes are Flakes and looks, never money.</span><button class="btn ghost lk-close">Done <kbd>Esc</kbd></button></div>`;
    ui.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.g = this.canvas.getContext('2d');
    this.angle = 0;
    this.speed = 0;
    this.el.querySelector('.lk-odds').innerHTML = PRIZES.map(
      (p) => `<div><i style="--c:${p.color}"></i><span>${p.label}${p.flakes ? ' Flakes' : ''}</span><b>${((p.weight / TOTAL) * 100).toFixed(p.weight / TOTAL < 0.02 ? 0 : 0)}%</b></div>`,
    ).join('');
    this.el.querySelector('.lk-spin').onclick = () => this.spin();
    this.el.querySelector('.lk-close').onclick = () => this.close();
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
      } else if ((e.code === 'Space' || e.code === 'Enter') && !this.spinning) {
        e.preventDefault();
        this.spin();
      }
    });
    this.draw();
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  open({ flakes, guest, spinsLeft }) {
    this.flakes = flakes ?? 0;
    this.guest = guest;
    if (typeof spinsLeft === 'number') this.spinsLeft = spinsLeft;
    this.el.querySelector('.lk-flakes b').textContent = String(this.flakes);
    this.say(guest ? 'Connect a Sui wallet to spin: every spin is a Sui transaction.' : 'Spin the wheel! Bigger slices are more likely.');
    this.refresh();
    this.el.classList.add('on');
    this.loop();
  }

  close() {
    if (!this.isOpen || this.spinning) return;
    this.el.classList.remove('on');
    cancelAnimationFrame(this.raf);
    this.onClose?.();
  }

  say(text, kind = '') {
    const m = this.el.querySelector('.lk-msg');
    m.innerHTML = text;
    m.className = `lk-msg ${kind}`;
  }

  refresh() {
    const b = this.el.querySelector('.lk-spin');
    b.disabled = !!this.guest || this.spinning || this.flakes < SPIN_COST || this.spinsLeft === 0;
    this.el.querySelector('.lk-left').textContent = this.guest ? '' : `${this.spinsLeft ?? SPINS_PER_DAY} of ${SPINS_PER_DAY} spins left today`;
  }

  setFlakes(n) {
    this.flakes = n;
    if (this.isOpen) {
      this.el.querySelector('.lk-flakes b').textContent = String(n);
      this.refresh();
    }
  }

  spin() {
    if (this.spinning || this.guest || this.flakes < SPIN_COST || this.spinsLeft === 0) return;
    this.spinning = true;
    this.target = null;
    this.speed = 9; // radians a second until the chain answers
    this.say('Drawing on Sui…');
    sound.play('ui');
    this.refresh();
    this.onSpin?.();
  }

  // the server's answer: { ok, slot, flakes, item, digest, balance, spinsLeft } or { ok: false, error }
  result(m) {
    if (!m.ok) {
      this.spinning = false;
      this.speed = 0;
      this.say(m.error ?? 'The wheel is stuck.', 'warn');
      this.refresh();
      return;
    }
    this.pending = m;
    // land the middle of the drawn slice under the pointer after a few more turns
    const slice = SLICES[m.slot];
    const jitter = (Math.random() - 0.5) * (slice.end - slice.start) * 0.6;
    const want = TAU - (slice.mid + jitter); // wheel angle that puts that point at the top
    const now = ((this.angle % TAU) + TAU) % TAU;
    const turns = 3;
    this.from = this.angle;
    this.to = this.angle + turns * TAU + ((want - now + TAU) % TAU);
    this.t0 = performance.now();
    this.dur = 3200;
    this.target = true;
  }

  land() {
    const m = this.pending;
    this.spinning = false;
    this.speed = 0;
    this.flakes = m.balance ?? this.flakes;
    this.spinsLeft = m.spinsLeft;
    this.el.querySelector('.lk-flakes b').textContent = String(this.flakes);
    const p = PRIZES[m.slot];
    const tx = m.digest ? `<span class="tx">Drawn on Sui · tx ${m.digest.slice(0, 6)}…${m.digest.slice(-4)}</span>` : '<span class="tx">(offline draw: no chain connected)</span>';
    if (m.item) {
      this.say(`<b>${p.label}!</b> It's yours, minted to your wallet. ${tx}`, 'good');
      sound.play('win');
    } else if (m.flakes > 0) {
      this.say(`<b>+${m.flakes} Flakes!</b>${p.sku ? ' (you already had that one, so here are its Flakes)' : ''} ${tx}`, m.flakes >= 20 ? 'good' : '');
      sound.play(m.flakes >= 20 ? 'win' : 'flake');
    } else {
      this.say(`A snowball. Better luck next spin! ${tx}`);
    }
    this.refresh();
  }

  loop() {
    let last = performance.now();
    const tick = (now) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const before = this.angle;
      if (this.target) {
        const k = Math.min(1, (now - this.t0) / this.dur);
        const e = 1 - (1 - k) ** 3;
        this.angle = this.from + (this.to - this.from) * e;
        if (k >= 1) {
          this.target = null;
          this.land();
        }
      } else if (this.speed) this.angle += this.speed * dt;
      // tick as each slice edge passes the pointer
      if (this.angle !== before) {
        const edgeAt = (a) => SLICES.findIndex((s) => {
          const x = ((TAU - (a % TAU)) % TAU + TAU) % TAU;
          return x >= s.start && x < s.end;
        });
        if (edgeAt(before) !== edgeAt(this.angle)) sound.tone?.(1400, 0.03, { type: 'square', vol: 0.025 });
      }
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw() {
    const g = this.g;
    const W = this.canvas.width;
    const R = W / 2 - 14;
    g.clearRect(0, 0, W, W);
    g.save();
    g.translate(W / 2, W / 2);
    g.rotate(this.angle);
    PRIZES.forEach((p, i) => {
      const s = SLICES[i];
      // canvas angles start at 3 o'clock; ours start at 12 and run clockwise
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, R, s.start - Math.PI / 2, s.end - Math.PI / 2);
      g.closePath();
      g.fillStyle = p.color;
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#0b1226';
      g.stroke();
      if (s.end - s.start > 0.16) {
        g.save();
        g.rotate(s.mid - Math.PI / 2);
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.font = `800 ${s.end - s.start > 0.6 ? 34 : 26}px Gluten, Nunito, sans-serif`;
        g.lineWidth = 6;
        g.strokeStyle = '#0b1226';
        g.strokeText(p.label, R - 18, 0);
        g.fillStyle = '#ffffff';
        g.fillText(p.label, R - 18, 0);
        g.restore();
      }
    });
    g.restore();
    // rim and hub
    g.beginPath();
    g.arc(W / 2, W / 2, R + 6, 0, TAU);
    g.lineWidth = 10;
    g.strokeStyle = '#0b1226';
    g.stroke();
    g.beginPath();
    g.arc(W / 2, W / 2, 34, 0, TAU);
    g.fillStyle = '#f4c84a';
    g.fill();
    g.lineWidth = 6;
    g.stroke();
  }
}

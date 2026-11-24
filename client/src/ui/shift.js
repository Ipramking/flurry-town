// A shift job (lane M2): a minute and a half of real work for one of the townsfolk, played in an overlay.
//   counter jobs (barista, baker, post sorter, snow sculptor): tap a ticket's items in order (or press 1-9) before the
//     customer's patience runs out; a wrong item starts that ticket again;
//   the garage hand: click each dent on the sled before it sets;
//   ice fishing: watch the float, and strike (Space or click) while it's down.
// Everything is timed from the start of the shift, the same way the server checks it (shared/shifts.js). Esc stops.
import { SHIFTS, COUNTER, SHIFT_S, tickets, patience, dents, bites, FISH } from '../../../shared/shifts.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class ShiftGame {
  // ctx: { onDone(claim), onClose(), sound(name) }
  constructor(ui, ctx) {
    this.ctx = ctx;
    this.el = document.createElement('div');
    this.el.className = 'shift';
    ui.appendChild(this.el);
    this.active = false;
    this.el.addEventListener('pointerdown', (e) => this.tap(e));
    addEventListener('keydown', (e) => this.key(e));
  }

  start(job, seed) {
    const def = SHIFTS[job];
    this.job = job;
    this.def = def;
    this.kind = COUNTER[job] ? 'counter' : job;
    this.active = true;
    this.over = false;
    this.t0 = null;
    if (this.kind === 'counter') {
      this.list = tickets(job, seed);
      this.items = Object.entries(COUNTER[job].items);
      this.log = [];
      this.cur = 0;
      this.step = 0;
      this.shown = 0;
    } else if (this.kind === 'mechanic') {
      this.list = dents(seed);
      this.hits = [];
      this.fixed = new Set();
    } else {
      this.list = bites(seed);
      this.catches = [];
      this.caught = new Set();
      this.miss = 0;
    }
    this.el.classList.add('on');
    this.el.innerHTML = `<div class="sh-card"><div class="sh-head"><b>${esc(def.title)}</b><span class="sh-score"></span><span class="sh-time"></span></div><p class="sh-pitch">${esc(def.pitch)}</p><div class="sh-body"></div><div class="sh-foot">Esc stops the shift early · you're paid for what you finish</div></div>`;
    this.body = this.el.querySelector('.sh-body');
    this.countdown();
  }

  async countdown() {
    for (const n of ['3', '2', '1']) {
      if (!this.active) return;
      this.body.innerHTML = `<div class="sh-count">${n}</div>`;
      this.ctx.sound?.('beep');
      await new Promise((r) => setTimeout(r, 700));
    }
    if (!this.active) return;
    this.t0 = performance.now();
    this.build();
    const loop = () => {
      if (!this.active || this.over) return;
      this.tick();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  now() {
    return this.t0 == null ? 0 : performance.now() - this.t0;
  }

  build() {
    if (this.kind === 'counter') {
      this.body.innerHTML = `<div class="sh-ticket"></div><div class="sh-pal">${this.items.map(([id, [name, icon]], i) => `<button data-item="${id}"><i>${icon}</i><span>${esc(name)}</span><kbd>${i + 1}</kbd></button>`).join('')}</div>`;
      this.drawTicket();
    } else if (this.kind === 'mechanic') {
      this.body.innerHTML = '<div class="sh-sled"><div class="sh-sled-body"></div><div class="sh-runner"></div></div>';
      this.sled = this.body.querySelector('.sh-sled');
      this.dentEls = new Map();
    } else {
      this.body.innerHTML = '<div class="sh-hole"><div class="sh-float"></div></div><button class="sh-strike">Strike! <kbd>Space</kbd></button><div class="sh-catch"></div>';
      this.float = this.body.querySelector('.sh-float');
    }
  }

  // ---- counter jobs
  drawTicket() {
    const tk = this.list[this.cur];
    const el = this.body.querySelector('.sh-ticket');
    if (!tk || !el) return;
    const items = COUNTER[this.job].items;
    el.innerHTML = `<b>${esc(tk.name)}</b><div class="sh-steps">${tk.steps.map((s, k) => `<i class="${k < this.step ? 'done' : k === this.step ? 'next' : ''}" title="${esc(items[s][0])}">${items[s][1]}</i>`).join('')}</div><div class="sh-wait"><span></span></div>`;
    this.waitBar = el.querySelector('.sh-wait span');
  }

  pick(id) {
    const tk = this.list[this.cur];
    if (!tk) return;
    const t = this.now();
    if (tk.steps[this.step] === id) {
      this.step++;
      this.ctx.sound?.('ui');
      if (this.step === tk.steps.length) {
        this.log.push([this.cur, Math.round(t), 1]);
        this.next(t);
        return;
      }
    } else {
      this.step = 0; // the wrong thing: start that one again
      this.ctx.sound?.('beep');
      this.body.querySelector('.sh-ticket')?.classList.remove('oops');
      void this.body.offsetWidth;
      this.body.querySelector('.sh-ticket')?.classList.add('oops');
    }
    this.drawTicket();
  }

  next(t) {
    this.cur++;
    this.step = 0;
    this.shown = t;
    if (this.cur >= this.list.length) return this.finish();
    this.drawTicket();
  }

  // ---- the garage hand
  knock(i) {
    const d = this.list[i];
    const t = this.now();
    if (!d || this.fixed.has(i) || t < d.at || t > d.at + d.life) return;
    const last = this.hits.length ? this.hits[this.hits.length - 1][1] : -Infinity;
    if (t - last < 150) return;
    this.hits.push([i, Math.round(t)]);
    this.fixed.add(i);
    this.ctx.sound?.('ui');
    const el = this.dentEls.get(i);
    el?.classList.add('fixed');
    setTimeout(() => el?.remove(), 250);
  }

  // ---- ice fishing
  strike() {
    const t = this.now();
    const i = this.list.findIndex((b) => t >= b.at && t <= b.at + b.window);
    const b = this.list[i];
    if (b && !this.caught.has(i) && t - b.at >= 150) {
      this.caught.add(i);
      this.catches.push([i, Math.round(t)]);
      this.ctx.sound?.('quest');
      this.body.querySelector('.sh-catch').insertAdjacentHTML('afterbegin', `<span>${esc(FISH[b.fish].name)}!</span>`);
    } else {
      this.miss++;
      this.ctx.sound?.('beep');
      this.float.classList.add('splash');
      setTimeout(() => this.float?.classList.remove('splash'), 250);
    }
  }

  tick() {
    const t = this.now();
    const left = Math.max(0, SHIFT_S * 1000 - t);
    this.el.querySelector('.sh-time').textContent = `${Math.ceil(left / 1000)} s`;
    if (left <= 0) return this.finish(); // first: nothing after the shift's end counts (the server would refuse it)
    if (this.kind === 'counter') {
      const tk = this.list[this.cur];
      const wait = patience(tk.steps.length);
      if (t >= this.shown + wait) {
        this.log.push([this.cur, Math.round(this.shown + wait), 0]); // they gave up waiting
        this.ctx.sound?.('beep');
        this.next(this.shown + wait);
      } else if (this.waitBar) this.waitBar.style.width = `${(1 - (t - this.shown) / wait) * 100}%`;
      const done = this.log.filter((e) => e[2]).length;
      this.el.querySelector('.sh-score').textContent = `${done} done · ${this.log.length - done} missed`;
    } else if (this.kind === 'mechanic') {
      this.list.forEach((d, i) => {
        const live = t >= d.at && t <= d.at + d.life && !this.fixed.has(i);
        const el = this.dentEls.get(i);
        if (live && !el) {
          const n = document.createElement('button');
          n.className = 'sh-dent';
          n.dataset.dent = i;
          n.style.left = `${d.x * 100}%`;
          n.style.top = `${d.y * 100}%`;
          this.sled.appendChild(n);
          this.dentEls.set(i, n);
        } else if (!live && el && !this.fixed.has(i)) {
          el.classList.add('set'); // too late: it's set
          this.dentEls.delete(i);
          setTimeout(() => el.remove(), 400);
        }
      });
      this.el.querySelector('.sh-score').textContent = `${this.hits.length} dents knocked out`;
    } else {
      const down = this.list.some((b, i) => t >= b.at && t <= b.at + b.window && !this.caught.has(i));
      this.float.classList.toggle('bite', down);
      const pay = this.catches.reduce((a, [i]) => a + FISH[this.list[i].fish].pay, 0);
      this.el.querySelector('.sh-score').textContent = `${this.catches.length} fish · worth ${pay}`;
    }
  }

  claim() {
    if (this.kind === 'counter') return { log: this.log };
    if (this.kind === 'mechanic') return { hits: this.hits };
    return { catches: this.catches };
  }

  finish() {
    if (this.over) return;
    this.over = true;
    this.ctx.sound?.('win');
    this.body.innerHTML = '<div class="sh-count small">Shift over! Checking your work…</div>';
    this.el.querySelector('.sh-foot').textContent = '';
    this.ctx.onDone(this.claim());
  }

  // the server's verdict: { reward, score, capped, first } or { error }
  result(v) {
    if (!this.active) return;
    const pay = v?.error ? `<p>${esc(v.error)}</p>` : v?.guest ? '<p>Nice work! Sign in with a wallet to be paid for shifts.</p>' : `<p class="sh-pay">+${v.reward ?? 0} Flakes${v.first ? ' (first shift of the day: double!)' : ''}${v.aurora ? ' (Aurora Hour: double!)' : ''}</p>${v.capped ? "<p>That's the side jobs' limit for today.</p>" : ''}`;
    this.body.innerHTML = `<div class="sh-done"><b>${esc(this.def.title)}: ${esc(this.summary())}</b>${pay}<button class="sh-close">Done</button></div>`;
  }

  summary() {
    if (this.kind === 'counter') return `${this.log.filter((e) => e[2]).length} done`;
    if (this.kind === 'mechanic') return `${this.hits.length} dents knocked out`;
    return `${this.catches.length} fish caught`;
  }

  close() {
    this.active = false;
    this.over = true;
    this.el.classList.remove('on');
    this.el.innerHTML = '';
    this.ctx.onClose?.();
  }

  tap(e) {
    if (!this.active) return;
    if (e.target.closest('.sh-close')) return this.close();
    if (this.over || this.t0 == null) return;
    if (this.now() >= SHIFT_S * 1000) return this.finish(); // too late: the shift's over
    const item = e.target.closest('[data-item]');
    if (item) return this.pick(item.dataset.item);
    const dent = e.target.closest('[data-dent]');
    if (dent) return this.knock(Number(dent.dataset.dent));
    if (e.target.closest('.sh-strike, .sh-hole')) this.strike();
  }

  key(e) {
    if (!this.active) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.over) this.close();
      else if (this.t0 == null) this.close();
      else this.finish();
      return;
    }
    if (this.over || this.t0 == null) return;
    if (this.now() >= SHIFT_S * 1000) return this.finish();
    if (this.kind === 'counter' && /^Digit[1-9]$/.test(e.code)) {
      const it = this.items[Number(e.code.slice(5)) - 1];
      if (it) this.pick(it[0]);
    } else if (this.kind === 'fishing' && e.code === 'Space') {
      e.preventDefault();
      this.strike();
    }
  }
}

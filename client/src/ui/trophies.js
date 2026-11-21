// Trophies: the collection (click your name, top left, or press T) and the "trophy earned" moment.
// Each trophy is a soulbound object minted to your wallet (shared/trophies.js, move/flurry trophy.move).
import { TROPHY_KEYS, trophyInfo } from '../../../shared/trophies.js';
import { sound } from '../audio/sound.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const img = (name) => `/trophies/${name}.png`;

export class TrophyCase {
  constructor(ui) {
    this.earned = new Map(); // key -> { rank, at }
    this.queue = [];
    this.showing = false;
    this.guest = true;
    // the celebration card sits above every screen (town and games)
    this.card = document.createElement('div');
    this.card.className = 'trophy-card';
    document.body.appendChild(this.card);
    this.panel = document.createElement('div');
    this.panel.className = 'trophy-case';
    ui.appendChild(this.panel);
    this.panel.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.close();
    });
    addEventListener(
      'keydown',
      (e) => {
        if (this.isOpen && (e.code === 'Escape' || e.code === 'KeyT')) {
          e.preventDefault();
          e.stopPropagation();
          this.close();
        }
      },
      true,
    );
  }

  // what the server says you have (welcome message)
  set(list, guest) {
    this.guest = !!guest;
    this.earned.clear();
    for (const t of list ?? []) this.earned.set(t.key, { rank: t.rank ?? 0, at: t.at ?? Date.now() });
    if (this.isOpen) this.render();
  }

  // a trophy just earned: keep it, celebrate it (one card at a time)
  earn(t) {
    if (!t?.key || this.earned.has(t.key)) return;
    this.earned.set(t.key, { rank: t.rank ?? 0, at: Date.now() });
    if (this.isOpen) this.render();
    this.queue.push(t);
    this.next();
  }

  next() {
    if (this.showing || !this.queue.length) return;
    const t = this.queue.shift();
    const info = trophyInfo(t.key, t.rank) ?? t;
    this.showing = true;
    this.card.innerHTML = `<img src="${img(info.image)}" alt="">
      <div><small>Trophy earned!</small><b>${esc(info.title)}</b><span>${esc(t.blurb ?? info.blurb)}</span>
      <em>${t.minted ? 'Minted to your wallet: yours for good' : 'Saved to your trophies'} · <kbd>T</kbd> to see them all</em></div>`;
    this.card.classList.remove('on');
    void this.card.offsetWidth;
    this.card.classList.add('on');
    sound.play('event');
    setTimeout(() => {
      this.card.classList.remove('on');
      setTimeout(() => {
        this.showing = false;
        this.next();
      }, 450);
    }, 5200);
  }

  get isOpen() {
    return this.panel.classList.contains('on');
  }

  open() {
    this.render();
    this.panel.classList.add('on');
  }

  close() {
    this.panel.classList.remove('on');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  render() {
    const got = TROPHY_KEYS.filter((k) => this.earned.has(k)).length;
    const cells = TROPHY_KEYS.map((k) => {
      const e = this.earned.get(k);
      const info = trophyInfo(k, e?.rank ?? 0);
      const when = e ? new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '';
      return `<div class="tc${e ? ' got' : ''}"><img src="${img(info.image)}" alt="">
        <b>${esc(info.title)}</b><span>${esc(e ? `${info.blurb} · ${when}` : info.hint)}</span></div>`;
    }).join('');
    const note = this.guest
      ? 'Connect a Sui wallet to earn trophies. Each one is minted to your wallet and can never be sold or moved.'
      : 'Each trophy is minted to your wallet as you earn it. Soulbound: it can never be sold or moved.';
    this.panel.innerHTML = `<div class="tc-head"><h2>Trophies</h2><span class="tc-count">${got} of ${TROPHY_KEYS.length}</span>
      <button class="btn" data-close>Close <kbd>T</kbd></button></div>
      <p class="tc-note">${note}</p><div class="tc-grid">${cells}</div>`;
  }
}

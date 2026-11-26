// The village's shop counters (R5): Igloo Estates (buy a plot: a small, medium or large igloo of your own) and the
// Powder Garage (boards, skis, a sled, a snowmobile, and paint jobs for it). Same look as the Wardrobe. Click to
// pick, click again to buy. Guests can look round; buying needs a Sui wallet (what you buy is yours to keep).
import { PLOTS, PLOT_SIZES } from '../../../shared/village.js';
import { GEAR, PAINT_JOBS, STYLES, SHOP_SKU } from '../../../shared/shop.js';
import { PALETTE } from '../game/palette.js';
import { priceAfter } from '../../../shared/standing.js';

const FLAKE = '<svg viewBox="0 0 24 24" width="14" height="14"><g stroke="#7cd8ff" stroke-width="2.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/></g></svg>';
const hex = (name) => `#${(PALETTE[name] ?? 0x9fb0d0).toString(16).padStart(6, '0')}`;
const n = (v) => v.toLocaleString('en-US');
const cost = (st, price) => priceAfter(price, st.off ?? 0); // a friend's price (lane M4): what the server charges

export class ShopPanel {
  constructor(ui, { onBuy, onBuyHome, onPaint, onClose }) {
    this.hooks = { onBuy, onBuyHome, onPaint, onClose };
    this.el = document.createElement('div');
    this.el.className = 'wardrobe shop';
    ui.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      if (e.target.closest?.('.wr-close')) return this.close();
      const b = e.target.closest?.('[data-pick]');
      if (b) this.pick(b.dataset.pick);
    });
    addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  // which: 'estates' | 'garage'; state: { flakes, guest, owned (skus), homes ([[id, name, mine]]), paint }
  open(which, state) {
    this.which = which;
    this.state = { ...state, owned: new Set(state.owned ?? []) };
    this.confirm = null;
    this.render();
    const mine = this.myHome();
    this.say(
      state.guest
        ? 'Have a look round. Connect a Sui wallet to buy: what you buy is yours to keep.'
        : which === 'estates'
          ? mine
            ? `Plot ${mine} is yours. Your bed and your wardrobe are inside.`
            : 'Pick a free plot. Click it, then click again to buy.'
          : 'Click a thing, then click again to buy it.',
    );
    this.el.classList.add('on');
  }

  close() {
    if (!this.isOpen) return;
    this.el.classList.remove('on');
    this.hooks.onClose?.();
  }

  myHome() {
    return (this.state.homes ?? []).find(([, , mine]) => mine)?.[0] ?? null;
  }

  say(text, kind = '') {
    const m = this.el.querySelector('.wr-msg');
    if (!m) return;
    m.textContent = text;
    m.className = `wr-msg ${kind}`;
  }

  render() {
    const st = this.state;
    const head = (title) => `<div class="wr-head"><h2>${title}</h2><div class="pill wr-flakes">${FLAKE}<b>${n(st.flakes ?? 0)}</b></div></div>`;
    const foot = (note) => `<p class="wr-msg" role="status"></p><div class="wr-foot"><span>${note}</span><button class="btn ghost wr-close">Done <kbd>Esc</kbd></button></div>`;
    let html = '';
    if (this.which === 'estates') {
      const sold = new Map((st.homes ?? []).map(([id, name, mine]) => [id, { name, mine }]));
      html += head('Igloo Estates');
      for (const [size, info] of Object.entries(PLOT_SIZES)) {
        html += `<div class="wr-label">${info.name} igloos · ${n(cost(st, info.price))} Flakes${st.off ? " (a friend's price)" : ''} <span>(${info.about})</span></div><div class="wr-grid">`;
        for (const p of PLOTS.filter((q) => q.size === size)) {
          const s = sold.get(p.id);
          const status = s ? (s.mine ? 'Yours' : s.name) : `${FLAKE}${n(cost(st, info.price))}`;
          const cls = ['wr-item', s?.mine ? 'on' : '', s && !s.mine ? 'locked' : '', this.confirm === `plot:${p.id}` ? 'confirm' : ''].join(' ');
          html += `<button class="${cls}" data-pick="plot:${p.id}"><span class="sw" style="--c:${s ? (s.mine ? '#5ee49a' : '#5c6c88') : '#ffd27a'}"></span><span class="nm">Plot ${p.id}</span><span class="st">${status}</span></button>`;
        }
        html += '</div>';
      }
      html += foot('One igloo each. Plots are on the Igloo Ring, the outer ring of the village.');
    } else {
      html += head('Powder Garage');
      const item = (g) => {
        const have = st.owned.has(g.sku);
        const cls = ['wr-item', have ? 'on' : '', this.confirm === g.sku ? 'confirm' : ''].join(' ');
        const sw = g.kind === 'snowmobile' ? 'Red' : g.kind === 'sled' ? 'Wood' : g.color;
        return `<button class="${cls}" data-pick="${g.sku}" title="${g.blurb ?? ''}"><span class="sw" style="--c:${hex(sw)}"></span><span class="nm">${g.name}</span><span class="st">${have ? 'Yours' : `${FLAKE}${n(cost(st, g.price))}`}</span></button>`;
      };
      html += '<div class="wr-label">Boards and skis <span>(for the mountain runs)</span></div><div class="wr-grid">';
      html += GEAR.filter((g) => g.kind === 'board' || g.kind === 'skis').map(item).join('');
      html += '</div><div class="wr-label">Rides <span>(waiting outside when you buy one; remembered wherever you leave it)</span></div><div class="wr-grid">';
      html += GEAR.filter((g) => g.kind === 'sled' || g.kind === 'snowmobile').map(item).join('');
      // found, never sold (lane F5)
      html += STYLES.map((g) => `<button class="wr-item ${st.owned.has(g.sku) ? 'on' : ''}" data-pick="${g.sku}" title="${g.blurb}"><span class="sw" style="--c:${hex('Gold')}"></span><span class="nm">${g.name}</span><span class="st">${st.owned.has(g.sku) ? 'Yours' : `${g.unlock} Golden Flakes`}</span></button>`).join('');
      html += '</div>';
      // scuffle gear (lane G): on the gear wheel (hold Tab)
      html += '<div class="wr-label">Snow gear <span>(hold Tab for the gear wheel)</span></div><div class="wr-grid">';
      html += GEAR.filter((g) => g.kind === 'slingshot' || g.kind === 'shovel' || g.kind === 'boomerang').map(item).join('');
      html += '</div>';
      if (st.owned.has('gear:snowmobile')) {
        html += '<div class="wr-label">Paint jobs <span>(for your snowmobile)</span></div><div class="wr-grid">';
        for (const p of PAINT_JOBS) {
          const have = p.price === 0 || st.owned.has(p.sku);
          const cls = ['wr-item', st.paint === p.color ? 'on' : '', this.confirm === p.sku ? 'confirm' : ''].join(' ');
          html += `<button class="${cls}" data-pick="${p.sku}"><span class="sw" style="--c:${hex(p.color)}"></span><span class="nm">${p.name}</span><span class="st">${have ? (st.paint === p.color ? 'On it' : 'Yours') : p.unlock ? `${p.unlock} Golden Flakes` : `${FLAKE}${cost(st, p.price)}`}</span></button>`;
        }
        html += '</div>';
      }
      html += foot('Sprocket fixes anything that slides.');
    }
    const msg = this.el.querySelector('.wr-msg');
    const keep = msg ? [msg.textContent, msg.className] : null;
    this.el.innerHTML = html;
    if (keep) {
      const m = this.el.querySelector('.wr-msg');
      m.textContent = keep[0];
      m.className = keep[1];
    }
  }

  pick(key) {
    const st = this.state;
    if (key.startsWith('plot:')) {
      const id = Number(key.slice(5));
      const sold = (st.homes ?? []).find(([pid]) => pid === id);
      if (sold) return this.say(sold[2] ? 'That one is yours!' : `That's ${sold[1]}'s igloo.`);
      if (st.guest) return this.say('Connect a Sui wallet to buy an igloo.', 'warn');
      if (this.myHome()) return this.say(`You already have an igloo here (plot ${this.myHome()}).`, 'warn');
      const plot = PLOTS.find((p) => p.id === id);
      const price = cost(st, PLOT_SIZES[plot.size].price);
      if (this.confirm !== key) {
        this.confirm = key;
        this.render();
        return this.say((st.flakes ?? 0) >= price ? `Plot ${id}: a ${PLOT_SIZES[plot.size].name.toLowerCase()} igloo for ${n(price)} Flakes. Click again to buy.` : `Plot ${id} costs ${n(price)} Flakes. You have ${n(st.flakes ?? 0)}: keep working!`, 'warn');
      }
      this.confirm = null;
      this.say('Signing the papers...');
      return this.hooks.onBuyHome?.(id);
    }
    const item = SHOP_SKU[key];
    if (!item) return;
    if (item.kind === 'paint' && (item.price === 0 || st.owned.has(key))) {
      st.paint = item.color;
      this.hooks.onPaint?.(item.color);
      this.render();
      return this.say(`${item.name} it is.`, 'good');
    }
    if (st.owned.has(key)) return this.say(`The ${item.name.toLowerCase()} is yours already.`);
    if (item.unlock) return this.say(`${item.name}: found, never sold. Find ${item.unlock} Golden Flakes round the valley to unlock it.`, 'warn'); // (lane F5)
    if (st.guest) return this.say('Connect a Sui wallet to buy.', 'warn');
    if (this.confirm !== key) {
      this.confirm = key;
      this.render();
      return this.say((st.flakes ?? 0) >= cost(st, item.price) ? `${item.name}: ${n(cost(st, item.price))} Flakes. Click again to buy.` : `${item.name} costs ${n(cost(st, item.price))} Flakes. You have ${n(st.flakes ?? 0)}.`, 'warn');
    }
    this.confirm = null;
    this.say('Wrapping it up...');
    this.hooks.onBuy?.(key);
  }

  // the server answered
  result(m, state) {
    Object.assign(this.state, state ?? {});
    if (state?.owned) this.state.owned = new Set(state.owned);
    this.render();
    if (m.t === 'home') this.say(m.ok ? `Plot ${m.id} is yours! Your igloo is going up on the Igloo Ring.` : m.error, m.ok ? 'good' : 'warn');
    else if (m.ok) this.say(`${SHOP_SKU[m.sku]?.name ?? 'It'} is yours!${SHOP_SKU[m.sku]?.kind === 'snowmobile' || SHOP_SKU[m.sku]?.kind === 'sled' ? ' It\'s waiting outside: hop on!' : ''}`, 'good');
    else this.say(m.error ?? 'That did not work.', 'warn');
  }
}

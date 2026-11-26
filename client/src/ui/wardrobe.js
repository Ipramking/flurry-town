// The Wardrobe stall: try on furs and accessories, buy premium looks with Flakes. Bought looks are minted to the
// buyer's Sui wallet as Cosmetic objects (the server pays the gas). Guests can try the free looks only.
import { CATALOG, wearWith } from '../../../shared/cosmetics.js';
import { priceAfter } from '../../../shared/standing.js';

const FLAKE = '<svg viewBox="0 0 24 24" width="14" height="14"><g stroke="#7cd8ff" stroke-width="2.4" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/></g></svg>';

export class Wardrobe {
  constructor(ui, { onEquip, onBuy, onClose }) {
    this.onEquip = onEquip;
    this.onBuy = onBuy;
    this.onClose = onClose;
    this.el = document.createElement('div');
    this.el.className = 'wardrobe';
    this.el.innerHTML = `
      <div class="wr-head"><h2>Wardrobe</h2><div class="pill wr-flakes">${FLAKE}<b>0</b></div></div>
      <div class="wr-label">Fur</div><div class="wr-grid furs"></div>
      <div class="wr-label">Accessories <span>(one per spot: head, eyes, ears, neck, body, back)</span></div><div class="wr-grid accs"></div>
      <p class="wr-msg" role="status"></p>
      <div class="wr-foot"><span>Bought looks go to your Sui wallet as Cosmetic objects.</span><button class="btn ghost wr-close">Done <kbd>Esc</kbd></button></div>`;
    ui.appendChild(this.el);
    this.el.querySelector('.wr-close').onclick = () => this.close();
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-sku]');
      if (b) this.pick(b.dataset.sku);
    });
    addEventListener('keydown', (e) => {
      if (this.isOpen && e.code === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
    this.confirm = null;
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  open({ look, owned, flakes, guest, off = 0 }) {
    this.off = off; // a friend's discount at the Outfit Shop (lane M4)
    this.look = { fur: look.fur, acc: [...(look.acc ?? [])] };
    this.owned = new Set(owned);
    this.flakes = flakes ?? 0;
    this.guest = guest;
    this.confirm = null;
    this.say(guest ? 'Guests can try the free looks. Connect a Sui wallet to buy the rest.' : 'Click to wear. Premium looks cost Flakes.');
    this.render();
    this.el.classList.add('on');
  }

  close() {
    if (!this.isOpen) return;
    this.el.classList.remove('on');
    this.onClose?.();
  }

  say(text, kind = '') {
    const m = this.el.querySelector('.wr-msg');
    m.textContent = text;
    m.className = `wr-msg ${kind}`;
  }

  has(item) {
    return item.price === 0 || this.owned.has(item.sku);
  }

  // the price the server will charge (a friend's discount: lane M4)
  cost(item) {
    return priceAfter(item.price, this.off);
  }

  render() {
    this.el.querySelector('.wr-flakes b').textContent = String(this.flakes);
    const card = (it) => {
      const wearing = it.kind === 'fur' ? this.look.fur === it.item : this.look.acc.includes(it.item);
      const state = this.has(it) ? (it.price ? 'Owned' : 'Free') : it.unlock ? `${it.unlock} Golden Flakes` : this.guest ? 'Wallet only' : this.confirm === it.sku ? `Buy for ${this.cost(it)}?` : `${FLAKE}${this.cost(it)}`;
      const swatch = it.kind === 'fur' ? `<i class="sw" style="--c:#${it.item}"></i>` : `<i class="acc-ico ${it.item}"></i>`;
      return `<button class="wr-item${wearing ? ' on' : ''}${this.has(it) ? '' : ' locked'}${this.confirm === it.sku ? ' confirm' : ''} r${it.rarity}" data-sku="${it.sku}">${swatch}<span class="nm">${it.name}</span><span class="st">${state}</span></button>`;
    };
    this.el.querySelector('.furs').innerHTML = CATALOG.filter((c) => c.kind === 'fur').map(card).join('');
    this.el.querySelector('.accs').innerHTML = CATALOG.filter((c) => c.kind === 'acc').map(card).join('');
  }

  pick(sku) {
    const it = CATALOG.find((c) => c.sku === sku);
    if (!it) return;
    if (!this.has(it)) {
      if (it.unlock) return this.say(`${it.name}: found, never sold. Find ${it.unlock} Golden Flakes round the valley to unlock it.`, 'warn'); // (lane F5)
      if (this.guest) return this.say('Connect a Sui wallet to buy looks: they go in your wallet.', 'warn');
      if (this.confirm !== sku) {
        this.confirm = sku;
        this.say(`${it.name} costs ${this.cost(it)} Flakes. Click again to buy.`);
        return this.render();
      }
      if (this.flakes < this.cost(it)) {
        this.confirm = null;
        this.render();
        return this.say(`You need ${this.cost(it) - this.flakes} more Flakes. Collect them in town or win them in the games!`, 'warn');
      }
      this.confirm = null;
      this.pending = sku;
      this.say('Buying…');
      this.onBuy?.(sku);
      return this.render();
    }
    if (it.kind === 'fur') this.look.fur = it.item;
    else if (this.look.acc.includes(it.item)) this.look.acc = this.look.acc.filter((a) => a !== it.item);
    else this.look.acc = wearWith(this.look.acc, it.item);
    this.confirm = null;
    this.render();
    this.onEquip?.({ fur: this.look.fur, acc: [...this.look.acc] });
  }

  // the server's answer to a purchase
  result(m) {
    this.owned = new Set(m.owned ?? [...this.owned]);
    if (typeof m.flakes === 'number') this.flakes = m.flakes;
    if (m.ok) {
      const it = CATALOG.find((c) => c.sku === m.sku);
      this.say(`${it?.name ?? 'It'} is yours! It's on its way to your wallet.`, 'good');
      this.pending = null;
      if (it) this.pick(it.sku); // wear it straight away
    } else {
      this.say(m.error ?? 'That did not work.', 'warn');
      this.pending = null;
      this.render();
    }
  }

  setFlakes(n) {
    this.flakes = n;
    if (this.isOpen) this.el.querySelector('.wr-flakes b').textContent = String(n);
  }
}

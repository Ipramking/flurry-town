// Title screen over the live town: pick your yeti's colour and accessory, then connect a Sui wallet
// (sign a message, no gas) or play as a guest (owner, 2026-11-22: guests play everything, as often as they like; nothing is saved or earned).
import { FUR_SWATCHES, ACCESSORIES } from '../game/palette.js';
import { suiWallets, onWalletsChanged, connect, signIn, shortAddr } from '../sui/wallet.js';
import { fetchJSON } from '../net/net.js';
import { isFree } from '../../../shared/cosmetics.js';

// the title offers the free looks; the rest are sold at the Wardrobe stall in town
const FREE_FURS = FUR_SWATCHES.filter((c) => isFree('fur', c));
const FREE_ACCS = ACCESSORIES.filter((a) => isFree('acc', a));

const ACC_LABELS = { none: 'None', headset: 'Headset', bandana: 'Bandana', halo: 'Halo', jersey: 'Jersey' };

export class Title {
  constructor(ui, { prefs, onChange, onEnter }) {
    this.prefs = { ...prefs };
    this.onChange = onChange;
    this.onEnter = onEnter;
    this.el = document.createElement('div');
    this.el.className = 'title';
    this.el.innerHTML = `
      <div class="title-card">
        <h1 class="logo">Flurry <span>Town</span></h1>
        <p class="tag">A cozy yeti town on Sui. Hang out, play mini-games, earn Flakes.</p>
        <div class="pick">
          <div class="pick-label">Your yeti</div>
          <div class="swatches">${FREE_FURS.map((c) => `<button class="sw" data-c="${c}" style="--c:#${c}" aria-label="Fur #${c}"></button>`).join('')}</div>
          <div class="accs">${['none', ...FREE_ACCS].map((a) => `<button class="chip" data-a="${a}">${ACC_LABELS[a]}</button>`).join('')}</div>
          <div class="pick-more">More looks (Golden fur, Halo, the LOFI jersey…) at the Wardrobe in town</div>
        </div>
        <div class="actions">
          <button class="btn primary connect">Connect Sui wallet</button>
          <button class="btn ghost guest">Play as guest</button>
        </div>
        <div class="wallets"></div>
        <p class="status" role="status"></p>
        <p class="note">Guests can play everything. Connect a wallet to keep your Flakes, scores and trophies. Testnet only, never paste a seed phrase anywhere.</p>
      </div>`;
    ui.appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.status = q('.status');
    this.walletBox = q('.wallets');
    this.refreshPicks();

    q('.swatches').addEventListener('click', (e) => {
      const c = e.target?.dataset?.c;
      if (!c) return;
      this.prefs.fur = c;
      this.refreshPicks();
      this.onChange(this.prefs);
    });
    q('.accs').addEventListener('click', (e) => {
      const a = e.target?.dataset?.a;
      if (!a) return;
      this.prefs.acc = a === 'none' ? [] : [a];
      this.refreshPicks();
      this.onChange(this.prefs);
    });
    q('.guest').addEventListener('click', () => this.onEnter({ name: 'Guest', guest: true }));
    q('.connect').addEventListener('click', () => this.showWallets());
    this.offWallets = onWalletsChanged(() => this.walletBox.classList.contains('open') && this.showWallets());
  }

  refreshPicks() {
    this.el.querySelectorAll('.sw').forEach((b) => b.classList.toggle('on', b.dataset.c === this.prefs.fur));
    const acc = this.prefs.acc?.[0] ?? 'none';
    this.el.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.a === acc));
  }

  showWallets() {
    const wallets = suiWallets();
    this.walletBox.classList.add('open');
    if (!wallets.length) {
      this.walletBox.innerHTML = '';
      this.say('No Sui wallet found in this browser. Install <a href="https://slush.app" target="_blank" rel="noopener">Slush</a> (or another Sui wallet), switch it to testnet, then reload. Or play as a guest.', true);
      return;
    }
    this.say('Pick a wallet. You will sign a short message (free, no transaction).');
    this.walletBox.innerHTML = wallets
      .map((w, i) => `<button class="wallet" data-i="${i}">${w.icon ? `<img src="${w.icon}" alt="" width="22" height="22">` : ''}<span>${w.name}</span></button>`)
      .join('');
    this.walletBox.querySelectorAll('.wallet').forEach((b) =>
      b.addEventListener('click', async () => {
        const w = wallets[+b.dataset.i];
        try {
          this.say(`Connecting to ${w.name}…`);
          const account = await connect(w);
          this.say('Check your wallet and approve the sign-in message.');
          const res = await signIn(w, account, fetchJSON);
          this.say(res.offline ? 'Signed, but the town server is offline: playing without saving.' : 'Signed in.');
          this.onEnter({ name: shortAddr(res.address), address: res.address, guest: false, token: res.token, wallet: w.name });
        } catch (err) {
          this.say(`Sign-in stopped: ${err?.message ?? err}`);
        }
      }),
    );
  }

  say(msg, html = false) {
    if (html) this.status.innerHTML = msg;
    else this.status.textContent = msg;
  }

  hide() {
    this.el.classList.add('gone');
    this.offWallets?.();
    setTimeout(() => this.el.remove(), 450);
  }
}

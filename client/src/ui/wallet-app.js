// The Frostphone's Wallet app (lane K): your own Sui wallet, read-only, and what the game has put on Sui for you.
//   Wallet: your address (copy it), the network being read, your SUI balance, and Disconnect.
//   Items: your trophies, looks and Lucky Igloo prizes. Each opens a card with its Sui link; looks can be worn.
//   Gallery: pick NFTs from your wallet (any collection) to hang on your igloo's walls. Nothing leaves the wallet.
//   Activity: what went on Sui for you (trophies minted, prizes won, best times posted), with explorer links.
// It never signs anything, and it never asks for a seed phrase or a private key.
import { suiBalance, listNfts } from '../sui/reader.js';
import { explorer, MAX_PICKS } from '../../../shared/nft.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NETS = { mainnet: 'Mainnet', testnet: 'Testnet', devnet: 'Devnet', localnet: 'a local network' };
const TABS = [
  ['wallet', 'Wallet'],
  ['items', 'Items'],
  ['gallery', 'Gallery'],
  ['activity', 'Activity'],
];
const SLOT_ICON = { head: '🧢', eyes: '🕶️', ears: '🎧', neck: '🧣', back: '🎒', body: '👕', halo: '😇' };
const KIND_ICON = { trophy: '🏆', look: '👕', spin: '🎡', board: '📋' };
const day = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const sui = (v) => v.toLocaleString([], { maximumFractionDigits: v >= 1000 ? 2 : 4 });
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const onSui = (n) => (n === 'localnet' ? 'on a local Sui network' : `on Sui ${NETS[n] ?? esc(n ?? '')}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const link = (href, text) => (href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${text}</a>` : '');
const stored = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {
    /* no storage */
  }
  return null;
};

export class WalletApp {
  // ctx: { me() -> { guest, address, token }, api(path, init?) -> json (with your session), wear(sku), hasHome(),
  //   gallery() -> picks, setGallery(picks), wear(sku) -> worn?, signIn(), signOut(), render(), toast(text) }
  constructor(ctx) {
    this.ctx = ctx;
    this.tab = 'wallet';
    this.net = stored('ft.readnet') === 'testnet' ? 'testnet' : 'mainnet'; // the network the phone reads
    this.bal = {}; // per network: { v, err, loading, at }
    this.data = null; // GET /me/onchain: { chain: { on, network }, items, activity }
    this.dataAt = 0;
    this.card = null; // an item's card, open: 'kind|key'
    this.pick = null; // choosing pictures: { nfts, cursor, loading, err, chosen: Set }
    this.out = false; // Disconnect asks twice
  }

  // a fresh look each time the app opens
  reset() {
    this.card = null;
    this.pick = null;
    this.out = false;
  }

  // a key for the phone: its scroll position is kept while this stays the same
  get view() {
    return `${this.tab}:${this.card ?? ''}:${this.pick ? 'pick' : ''}`;
  }

  html() {
    const me = this.ctx.me();
    if (!me?.address || me.guest) {
      return `<h3>Wallet</h3><ul class="ph-list"><li>You're playing as a guest, so nothing you earn is kept.</li></ul><div class="ph-row"><button data-act="w-in">Connect your Sui wallet</button></div><p class="w-note">Connecting takes you back to the title screen to sign in with your wallet: one free signature, no transaction.</p>`;
    }
    this.load(me);
    const tabs = `<div class="w-tabs">${TABS.map(([id, name]) => `<button data-act="w-tab" data-arg="${id}"${id === this.tab ? ' class="on"' : ''}>${name}</button>`).join('')}</div>`;
    const head = `<div class="w-head"><h3>Wallet</h3><span class="w-net" title="The network the phone is reading">Sui · ${NETS[this.net]}</span></div>`;
    const body = { wallet: () => this.walletTab(me), items: () => this.itemsTab(), gallery: () => this.galleryTab(), activity: () => this.activityTab() }[this.tab]();
    return head + tabs + body;
  }

  // fetch what this tab needs (each at most once a minute unless asked again)
  load(me) {
    const b = this.bal[this.net];
    if (this.tab === 'wallet' && (!b || (!b.loading && Date.now() - b.at > 60000))) this.loadBalance(me.address, this.net);
    if ((this.tab === 'items' || this.tab === 'activity') && !this.dataLoading && Date.now() - this.dataAt > 30000) this.loadData();
  }

  async loadBalance(owner, net) {
    this.bal[net] = { ...(this.bal[net] ?? {}), loading: true, at: Date.now() };
    try {
      this.bal[net] = { v: await suiBalance(owner, net), err: null, loading: false, at: Date.now() };
    } catch {
      this.bal[net] = { v: null, err: `Couldn't reach Sui ${NETS[net]}.`, loading: false, at: Date.now() };
    }
    this.ctx.render();
  }

  async loadData() {
    this.dataLoading = true;
    try {
      this.data = await this.ctx.api('/me/onchain');
      this.dataErr = null;
    } catch {
      this.dataErr = "Couldn't reach the town's records.";
    }
    this.dataLoading = false;
    this.dataAt = Date.now();
    this.ctx.render();
  }

  walletTab(me) {
    const b = this.bal[this.net];
    const bal = !b || b.loading ? '<span class="w-dim">Reading your balance…</span>' : b.err ? `<span class="w-dim">${esc(b.err)}</span> <button class="w-link" data-act="w-retry">Try again</button>` : `<b>${sui(b.v)}</b> SUI`;
    const net = (n) => `<button data-act="w-net" data-arg="${n}"${n === this.net ? ' class="on"' : ''}>${NETS[n]}</button>`;
    return `<div class="w-card">
      <div class="w-addr"><code title="${esc(me.address)}">${esc(short(me.address))}</code><button data-act="w-copy">Copy</button>${link(explorer(this.net, 'account', me.address), 'Explorer')}</div>
      <div class="w-bal">${bal}</div>
      <div class="w-nets">Reading ${net('mainnet')}${net('testnet')}</div>
    </div>
    <p class="w-note">Read-only: the phone only looks at your wallet. Anything on Sui gets approved in your wallet's own window, and nobody from Flurry Town will ever ask for your seed phrase or private key.</p>
    <div class="ph-row"><button class="w-danger" data-act="w-out">${this.out ? 'Tap again to disconnect' : 'Disconnect'}</button></div>`;
  }

  // where our own items are: the network this town writes to, or nowhere yet
  where() {
    const c = this.data?.chain;
    return c?.on ? `Your Flurry items live ${onSui(c.network)}.` : "This town isn't writing to Sui right now, so the game keeps your items. They go on Sui when it does.";
  }

  waiting() {
    if (this.dataErr && !this.data) return `<p class="w-dim">${esc(this.dataErr)}</p><div class="ph-row"><button data-act="w-reload">Try again</button></div>`;
    return '<p class="w-dim">Reading the town\'s records…</p>';
  }

  icon(it) {
    if (it.kind === 'trophy') return it.image ? `<img src="/trophies/${esc(it.image)}.png" alt="">` : `<i class="w-acc">${KIND_ICON.trophy}</i>`;
    if (it.fur) return `<i class="w-fur" style="background:#${esc(it.fur)}"></i>`;
    return `<i class="w-acc">${SLOT_ICON[it.slot] ?? '✨'}</i>`;
  }

  itemsTab() {
    if (!this.data) return this.waiting();
    const items = this.data.items ?? [];
    const it = this.card && items.find((i) => `${i.kind}|${i.key}` === this.card);
    if (it) return this.itemCard(it);
    const grid = items.length
      ? `<div class="w-grid">${items.map((i) => `<button class="w-tile" data-act="w-card" data-arg="${esc(`${i.kind}|${i.key}`)}">${this.icon(i)}<span>${esc(i.name)}</span></button>`).join('')}</div>`
      : '<p class="ph-none">Nothing yet. Win trophies in the games, buy looks at the Outfit Shop, or try your luck at the Lucky Igloo.</p>';
    return `<p class="w-note">${this.where()}</p>${grid}`;
  }

  itemCard(it) {
    const net = this.data.chain?.network;
    const what = it.kind === 'trophy' ? it.blurb || 'A trophy' : it.kind === 'prize' ? 'Won at the Lucky Igloo' : 'A look from the Outfit Shop';
    const status =
      it.state === 'onchain'
        ? `${cap(onSui(net))}${it.digest ? ` · ${link(explorer(net, 'tx', it.digest), 'see the transaction') || `tx ${esc(it.digest.slice(0, 8))}…`}` : ''}`
        : it.state === 'pending'
          ? 'On its way to Sui: it goes in the next batch.'
          : 'Kept by the game. It goes on Sui when the town does.';
    const wear = it.kind !== 'trophy' ? '<div class="ph-row"><button data-act="w-wear" data-arg="' + esc(it.key) + '">Wear it</button></div>' : '';
    return `<button class="ph-back" data-act="w-card" data-arg="">‹ Items</button><div class="w-big">${this.icon(it)}<h4>${esc(it.name)}</h4><p>${esc(what)}</p><p class="w-dim">Yours since ${day(it.at)}</p><p class="w-status">${status}</p>${wear}</div>`;
  }

  galleryTab() {
    if (this.pick) return this.chooser();
    const picks = this.ctx.gallery() ?? [];
    const walls = picks.length
      ? `<div class="w-grid">${picks.map((p) => `<figure class="w-pic"><img src="${esc(p.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"><figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</div>`
      : '<p class="ph-none">Nothing on the walls yet.</p>';
    const home = this.ctx.hasHome() ? '' : '<p class="w-note">Your picks wait for you: buy an igloo at Igloo Estates to see them on its walls.</p>';
    return `<p class="w-note">Hang up to ${MAX_PICKS} NFTs from your wallet (any collection) on your igloo's walls. Read-only: nothing leaves your wallet.</p>${walls}${home}<div class="ph-row"><button data-act="w-pick">Choose from my wallet</button>${picks.length ? '<button data-act="w-clear">Take them down</button>' : ''}</div>`;
  }

  chooser() {
    const p = this.pick;
    const grid = p.nfts.length
      ? `<div class="w-grid">${p.nfts.map((n) => `<button class="w-pic${p.chosen.has(n.id) ? ' on' : ''}" data-act="w-toggle" data-arg="${esc(n.id)}" title="${esc(n.collection)}"><img src="${esc(n.image)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(n.name)}</span></button>`).join('')}</div>`
      : p.loading
        ? ''
        : `<p class="ph-none">${p.err ? esc(p.err) : `No NFTs with pictures in this wallet on ${NETS[this.net]}.`}</p>`;
    const more = p.loading ? '<p class="w-dim">Reading your NFTs…</p>' : p.cursor ? '<div class="ph-row"><button data-act="w-more">Show more</button></div>' : '';
    return `<button class="ph-back" data-act="w-pickoff">‹ Gallery</button><p class="w-note">Reading ${NETS[this.net]}. Tap up to ${MAX_PICKS} (${p.chosen.size} picked).</p>${grid}${more}<div class="ph-row"><button data-act="w-hang"${p.chosen.size ? '' : ' disabled'}>Hang them</button></div>`;
  }

  async loadNfts() {
    const p = this.pick;
    if (!p) return;
    p.loading = true;
    this.ctx.render();
    try {
      const page = await listNfts(this.ctx.me().address, this.net, p.cursor);
      if (this.pick !== p) return;
      const seen = new Set(p.nfts.map((n) => n.id));
      p.nfts.push(...page.nfts.filter((n) => !seen.has(n.id)));
      p.cursor = page.cursor;
      p.err = null;
    } catch {
      p.err = `Couldn't read your NFTs on Sui ${NETS[this.net]}.`;
    }
    p.loading = false;
    this.ctx.render();
  }

  async hang(ids) {
    try {
      const { picks } = await this.ctx.api('/me/gallery', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ network: this.net, objects: ids }) });
      this.ctx.setGallery(picks ?? []);
      this.pick = null;
      this.ctx.toast(ids.length ? "They're up on your igloo's walls." : 'The walls are bare again.');
    } catch (e) {
      this.ctx.toast(String(e?.message ?? e));
    }
    this.ctx.render();
  }

  activityTab() {
    if (!this.data) return this.waiting();
    const { chain, activity = [] } = this.data;
    if (!activity.length) {
      return `<p class="ph-none">${chain?.on ? 'Nothing on Sui yet. Win a trophy, or a prize at the Lucky Igloo, and it shows up here.' : "This town isn't writing to Sui right now, so nothing has gone on-chain yet."}</p>`;
    }
    const rows = activity
      .map((a) => `<li><i class="w-ico">${KIND_ICON[a.kind] ?? '•'}</i><div><b>${esc(a.label)}</b><small>${day(a.at)}${a.digest ? ` · ${link(explorer(chain?.network, 'tx', a.digest), 'View on Suiscan') || `tx ${esc(a.digest.slice(0, 8))}…`}` : ''}</small></div></li>`)
      .join('');
    return `<p class="w-note">${cap(onSui(chain?.network))}.</p><ul class="ph-list w-acts">${rows}</ul>`;
  }

  // a tap in the app (the phone hands over its data-act/data-arg pairs that start with "w-")
  act(act, arg) {
    const me = this.ctx.me();
    if (act === 'w-in') return this.ctx.signIn();
    if (act === 'w-out') {
      if (!this.out) this.out = true;
      else return this.ctx.signOut();
    } else if (act === 'w-tab') {
      this.tab = arg;
      this.reset();
    } else if (act === 'w-net') {
      this.net = arg === 'testnet' ? 'testnet' : 'mainnet';
      stored('ft.readnet', this.net);
      this.pick = null;
    } else if (act === 'w-copy') {
      navigator.clipboard?.writeText(me.address).then(
        () => this.ctx.toast('Address copied.'),
        () => this.ctx.toast(me.address),
      );
    } else if (act === 'w-retry') delete this.bal[this.net];
    else if (act === 'w-reload') this.dataAt = 0;
    else if (act === 'w-card') this.card = arg || null;
    else if (act === 'w-wear') {
      this.ctx.toast(this.ctx.wear(arg) ? 'Wearing it.' : "That look isn't in your wardrobe yet.");
    } else if (act === 'w-pick') {
      // what's up already comes first (so a picture no longer in the wallet can still be taken down)
      const mine = (this.ctx.gallery() ?? []).filter((g) => g.network === this.net);
      this.pick = { nfts: mine.map((g) => ({ id: g.object, name: g.name, image: g.image, collection: '' })), cursor: null, loading: false, err: null, chosen: new Set(mine.map((g) => g.object)) };
      this.loadNfts();
    } else if (act === 'w-more') this.loadNfts();
    else if (act === 'w-pickoff') this.pick = null;
    else if (act === 'w-toggle' && this.pick) {
      const c = this.pick.chosen;
      if (c.has(arg)) c.delete(arg);
      else if (c.size >= MAX_PICKS) this.ctx.toast(`${MAX_PICKS} pictures fill the walls.`);
      else c.add(arg);
    } else if (act === 'w-hang' && this.pick) return this.hang([...this.pick.chosen]);
    else if (act === 'w-clear') return this.hang([]);
    this.ctx.render();
  }
}

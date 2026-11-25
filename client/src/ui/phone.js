// The Frostphone (GTA pass, lane J1): P, or the phone button. It slides up in the corner and the game carries on (you
// can walk while you use it). Apps: the Map (and directions), My things (your rides, what you carry, "Bring it to me"),
// Messages (what the townsfolk and the town have told you), Friends (who's in town; meet up), Jobs (your current job),
// Wallet (your Sui wallet: lane K), Camera (photo mode) and Settings.
const APPS = [
  ['map', 'Map', '#2f6bd1', '🗺️'],
  ['things', 'My things', '#1da78c', '🎒'],
  ['messages', 'Messages', '#e8761c', '💬'],
  ['friends', 'Friends', '#8657da', '👥'],
  ['jobs', 'Jobs', '#c99a24', '🧰'],
  ['missions', 'Missions', '#b4235e', '⭐'], // the story arcs and their givers (lane F3)
  ['wallet', 'Wallet', '#0e7490', '👛'],
  ['camera', 'Camera', '#d9453d', '📷'],
  ['settings', 'Settings', '#5c6c88', '⚙️'],
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const m = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

export class Phone {
  // ctx: { openMap(), things() -> { rides: [{ kind, x, z, d, borrowed }], logs, items: { name: n } }, bring(kind),
  //   go(x, z, label), friends() -> [{ id, name, x, z, d }], job() -> { text, x?, z? } | null, walletApp (ui/wallet-app.js),
  //   photo(), settings() }
  constructor(ui, ctx) {
    this.ctx = ctx;
    this.walletApp = ctx.walletApp ?? null; // lane K
    this.messages = []; // { text, from, at }
    this.app = null;
    this.el = document.createElement('div');
    this.el.className = 'phone';
    ui.appendChild(this.el);
    this.btn = document.createElement('button');
    this.btn.className = 'phone-btn';
    this.btn.title = 'Frostphone (P)';
    this.btn.innerHTML = '<span></span>';
    ui.appendChild(this.btn);
    this.btn.addEventListener('click', () => this.toggle());
    this.el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]');
      if (!a) return;
      const { act, arg } = a.dataset;
      if (act === 'home') this.show(null);
      else if (act === 'app') this.show(arg);
      else if (act === 'close') this.close();
      else if (act.startsWith('w-')) this.walletApp?.act(act, arg ?? '');
      else if (act === 'map') {
        this.close();
        this.ctx.openMap();
      } else if (act === 'go') {
        const [x, z, ...label] = arg.split('|');
        this.ctx.go(Number(x), Number(z), label.join('|'));
        this.close();
      } else if (act === 'bring') {
        this.ctx.bring(arg);
        this.render();
      } else if (act === 'photo') {
        this.close();
        this.ctx.photo();
      } else if (act === 'mquit') {
        this.ctx.quitMission?.(); // give a mission up (lane F1)
        this.render();
      } else if (act === 'settings') {
        this.close();
        this.ctx.settings();
      }
    });
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(app = null) {
    this.el.classList.add('on');
    this.show(app);
  }

  close() {
    this.el.classList.remove('on');
  }

  show(app) {
    this.app = app;
    if (app === 'messages') this.unread = 0;
    if (app === 'wallet') this.walletApp?.reset();
    if (app === 'jobs') this.ctx.askHiring?.(); // who's hiring now (lane M5)
    if (app === 'missions') this.ctx.askMissions?.(); // the story arcs (lane F3)
    this.render();
  }

  // something to read later (the townsfolk's lines, the town's news)
  log(text, from = '') {
    if (!text) return;
    this.messages.unshift({ text, from, at: new Date() });
    if (this.messages.length > 40) this.messages.pop();
    this.unread = (this.unread ?? 0) + 1;
    this.btn.querySelector('span').textContent = this.unread ? String(Math.min(9, this.unread)) : '';
    this.btn.classList.toggle('new', !!this.unread);
    if (this.isOpen && this.app === 'messages') this.render();
  }

  render() {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const head = `<div class="ph-bar"><span>${time}</span><b>Frostphone</b><button data-act="close" title="Close (P)">×</button></div>`;
    let body = '';
    const back = '<button class="ph-back" data-act="home">‹ Apps</button>';
    const app = this.app;
    if (!app) {
      body = `<div class="ph-apps">${APPS.map(([id, name, color, letter]) => `<button data-act="${id === 'map' ? 'map' : 'app'}" data-arg="${id}"><i style="background:${color}">${letter}</i><span>${name}${id === 'messages' && this.unread ? ` (${this.unread})` : ''}</span></button>`).join('')}</div>`;
    } else if (app === 'things') {
      const t = this.ctx.things();
      const rides = t.rides.length
        ? t.rides.map((r) => `<li><b>${r.borrowed ? `${esc(r.owner)}'s ${r.kind}` : `Your ${r.kind}`}</b> · ${m(r.d)} away<div class="ph-row"><button data-act="go" data-arg="${r.x}|${r.z}|${esc(r.borrowed ? `${r.owner}'s ${r.kind}` : `your ${r.kind}`)}">Show the way</button>${r.borrowed ? '' : `<button data-act="bring" data-arg="${r.kind}">Bring it to me</button>`}</div></li>`).join('')
        : '<li class="ph-none">No rides yet. The Powder Garage sells sleds and snowmobiles, and the townsfolk might lend you theirs if you ask.</li>';
      const items = Object.entries(t.items ?? {});
      body = `${back}<h3>My things</h3><ul class="ph-list">${rides}</ul><h4>Carrying</h4><ul class="ph-list">${t.logs ? `<li>${t.logs} log${t.logs > 1 ? 's' : ''} for a campfire</li>` : ''}${items.map(([k, n]) => `<li>${esc(k)}${n > 1 ? ` × ${n}` : ''}</li>`).join('')}${!t.logs && !items.length ? '<li class="ph-none">Nothing yet.</li>' : ''}</ul>`;
    } else if (app === 'messages') {
      body = `${back}<h3>Messages</h3><ul class="ph-list">${this.messages.length ? this.messages.map((msg) => `<li>${msg.from ? `<b>${esc(msg.from)}</b> ` : ''}${esc(msg.text)}<small>${msg.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></li>`).join('') : '<li class="ph-none">No messages yet.</li>'}</ul>`;
    } else if (app === 'friends') {
      const list = this.ctx.friends();
      body = `${back}<h3>In town</h3><ul class="ph-list">${list.length ? list.map((f) => `<li><b>${esc(f.name)}</b> · ${m(f.d)} away<div class="ph-row"><button data-act="go" data-arg="${f.x}|${f.z}|${esc(f.name)}">Meet up</button></div></li>`).join('') : '<li class="ph-none">Nobody else is in this town right now.</li>'}</ul>`;
    } else if (app === 'jobs') {
      // your job, who's hiring now (lane M5: the server's list), and your standing with the organisations (lane M4)
      const j = this.ctx.job();
      const h = this.ctx.hiring?.();
      const way = (x, z, label) => (Number.isFinite(x) ? `<div class="ph-row"><button data-act="go" data-arg="${x}|${z}|${esc(label)}">Show the way</button></div>` : '');
      const row = (e) => `<li><b>${esc(e.who)}</b> · ${esc(e.title)}<small>${esc(e.where)}${Number.isFinite(e.d) ? ` · ${m(e.d)} away` : ''} · ${esc(e.pay)}</small>${way(e.x, e.z, e.who)}</li>`;
      const shifts = (h?.hiring ?? []).filter((e) => e.kind === 'shift' && e.open);
      const folk = (h?.hiring ?? []).filter((e) => e.kind === 'npc');
      const orgs = (this.ctx.perks?.()?.orgs ?? []).filter((o) => o.rel !== 'stranger');
      const mi = this.ctx.mission?.(); // your mission (lane F1)
      const quest = mi ? `<li><b>Your mission: ${esc(mi.title)}</b><p>${esc(mi.text)} (step ${mi.n} of ${mi.of})</p><div class="ph-row"><button data-act="mquit">Give it up</button></div></li>` : '';
      const mine = quest + (j ? `<li><b>Your job</b><p>${esc(j.text)}</p>${way(j.x, j.z, j.label ?? 'your job')}</li>` : mi ? '' : '<li class="ph-none">No job right now. Pick one below, or ask anyone "Any jobs for me?"</li>');
      const hiring = h
        ? `<h4>Shifts open now</h4><ul class="ph-list">${shifts.map(row).join('') || '<li class="ph-none">Every shop is shut just now. Shifts start at 7 in the morning.</li>'}</ul><h4>Jobs for you today</h4><ul class="ph-list">${folk.slice(0, 12).map(row).join('') || "<li class=\"ph-none\">You've done everyone's job today. Come back tomorrow!</li>"}${folk.length > 12 ? `<li class="ph-none">and ${folk.length - 12} more about town</li>` : ''}</ul>`
        : '<p class="w-dim">Asking around town…</p>';
      const standing = `<h4>Your standing</h4><ul class="ph-list">${orgs.map((o) => `<li><b>${esc(o.name)}</b> · ${o.rel === 'friend' ? 'friends: their shops take more off for you' : o.rel === 'grudge' ? "they're not happy with you" : 'they know you'}</li>`).join('') || '<li class="ph-none">Help the townsfolk, and their organisations get to know you.</li>'}</ul>`;
      body = `${back}<h3>Jobs</h3><ul class="ph-list">${mine}</ul>${hiring}${standing}`;
    } else if (app === 'missions') {
      // the story arcs (lane F3): your mission now, then each arc's missions, done, open (who and where) or locked
      const list = this.ctx.missions?.();
      const mi = this.ctx.mission?.();
      const now = mi ? `<ul class="ph-list"><li><b>Now: ${esc(mi.title)}</b><p>${esc(mi.text)} (step ${mi.n} of ${mi.of})</p><div class="ph-row"><button data-act="mquit">Give it up</button></div></li></ul>` : '';
      const arcs = new Map();
      for (const e of list ?? []) {
        if (!arcs.has(e.arc)) arcs.set(e.arc, []);
        arcs.get(e.arc).push(e);
      }
      const row = (e) =>
        e.state === 'done'
          ? `<li class="ph-done"><b>✓ ${esc(e.title)}</b></li>`
          : e.state === 'now'
            ? `<li><b>▶ ${esc(e.title)}</b><small>on it now</small></li>`
            : e.state === 'open'
              ? `<li><b>${esc(e.title)}</b><small>${esc(e.who ?? '')} · ${esc(e.where ?? '')} · ${e.pay} Flakes</small>${Number.isFinite(e.x) ? `<div class="ph-row"><button data-act="go" data-arg="${e.x}|${e.z}|${esc(e.who ?? 'them')}">Show the way</button></div>` : ''}</li>`
              : `<li class="ph-none">🔒 ${esc(e.title)}<small>after ${esc((e.after ?? []).join(', '))}</small></li>`;
      body = `${back}<h3>Missions</h3>${now}${list ? [...arcs].map(([arc, l]) => `<h4>${esc(arc)}</h4><ul class="ph-list">${l.map(row).join('')}</ul>`).join('') : '<p class="w-dim">Calling round…</p>'}`;
    } else if (app === 'wallet') {
      body = back + (this.walletApp?.html() ?? '<h3>Wallet</h3>');
    } else if (app === 'camera') {
      body = `${back}<h3>Camera</h3><ul class="ph-list"><li>Photo mode hides everything but the world. Space saves a photo; Esc comes back.</li></ul><div class="ph-row"><button data-act="photo">Open photo mode</button></div>`;
    } else if (app === 'settings') {
      body = `${back}<h3>Settings</h3><div class="ph-row"><button data-act="settings">Open settings</button></div>`;
    }
    // the same screen redrawn (a balance arriving, a picture picked) keeps its scroll position
    const view = app === 'wallet' ? `wallet:${this.walletApp?.view}` : app;
    const prev = this.el.querySelector('.ph-screen');
    const keep = prev && this.view === view ? prev.scrollTop : 0;
    this.el.innerHTML = head + `<div class="ph-screen">${body}</div>`;
    this.view = view;
    if (keep) this.el.querySelector('.ph-screen').scrollTop = keep;
  }
}

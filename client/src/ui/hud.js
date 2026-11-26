// In-game HUD: who you are, time of day, Flakes, control hints, gate prompts, stats overlay.
const ICONS = {
  sun: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="4.5" fill="#ffd27a" stroke="#0b1226" stroke-width="1.6"/><g stroke="#ffd27a" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5Z" fill="#dfe8ff" stroke="#0b1226" stroke-width="1.6"/></svg>',
  flake: '<svg viewBox="0 0 24 24" width="18" height="18"><g stroke="#7cd8ff" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2.5L15 4M9 20l3-2.5 3 2.5" fill="none"/></g></svg>',
};

export class Hud {
  constructor(ui) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="pill who"><span class="avatar"></span><b class="name"></b><span class="badge"></span></div>
        <div class="hud-right">
          <div class="pill online" title="Yetis in this town"><span class="dot"></span><b class="count">1</b><span class="lbl">online</span></div>
          <div class="pill time"><span class="ico"></span><b class="label"></b><span class="clock"></span></div>
          <div class="pill flakes" title="Flakes">${ICONS.flake}<b class="count">0</b></div>
          <button class="pill gear" title="Settings (O)" aria-label="Settings"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h3M13 17h7"/><circle cx="16" cy="7" r="2.6"/><circle cx="10" cy="17" r="2.6"/></svg></button>
        </div>
      </div>
      <div class="hint">WASD move · Shift run · Space jump · 1–6 emotes · Enter to chat · click to look around (Esc frees the mouse) · wheel to zoom</div>
      <div class="prompt"></div>
      <form class="chat" autocomplete="off"><input maxlength="80" placeholder="Say something nice… (Enter to send, Esc to close)" aria-label="Chat message" /></form>
      <div class="toast"></div>
      <div class="stats"></div>`;
    ui.appendChild(this.el);
    this.q = (s) => this.el.querySelector(s);
    this.el.style.display = 'none';
    this.lastLabel = '';
    const form = this.q('.chat');
    const box = form.querySelector('input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = box.value.trim();
      box.value = '';
      this.closeChat();
      if (text) this.onChat?.(text);
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeChat();
    });
  }

  get chatOpen() {
    return this.q('.chat').classList.contains('open');
  }

  openChat() {
    const form = this.q('.chat');
    form.classList.add('open');
    form.querySelector('input').focus();
  }

  closeChat() {
    const form = this.q('.chat');
    form.classList.remove('open');
    form.querySelector('input').blur();
  }

  setOnline(n, connected, bots = 0) {
    this.q('.online .count').textContent = connected ? String(n) : '—';
    this.q('.online .lbl').textContent = connected ? `online${bots ? ` · ${bots} townsfolk` : ''}` : 'offline';
    this.q('.online').classList.toggle('off', !connected);
  }

  toast(text, ms = 2600) {
    const el = this.q('.toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => el.classList.remove('on'), ms);
  }

  show({ name, guest }) {
    this.el.style.display = '';
    this.q('.name').textContent = name;
    const badge = this.q('.badge');
    badge.textContent = guest ? 'GUEST' : 'TESTNET';
    badge.classList.toggle('guest', !!guest);
    setTimeout(() => this.q('.hint').classList.add('fade'), 9000);
  }

  update(st) {
    if (st.label !== this.lastLabel) {
      this.q('.time .ico').innerHTML = st.label === 'Night' ? ICONS.moon : ICONS.sun;
      this.lastLabel = st.label;
    }
    const text = st.weather ? `${st.label} · ${st.weather}` : st.label;
    if (text !== this.lastText) {
      this.q('.time .label').textContent = text;
      this.lastText = text;
    }
    this.q('.time .clock').textContent = st.clock;
  }

  setFlakes(n) {
    this.q('.flakes .count').textContent = String(n);
  }

  // a big word in the middle for a moment: a stunt jump, something unlocked (lane F5)
  stunt(text, sub) {
    let el = this.q('.stunt-pop');
    if (!el) {
      el = document.createElement('div');
      el.className = 'stunt-pop';
      el.innerHTML = '<b></b><span></span>';
      this.el.appendChild(el);
    }
    el.querySelector('b').textContent = text;
    el.querySelector('span').textContent = sub ?? '';
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    clearTimeout(this.stuntT);
    this.stuntT = setTimeout(() => el.classList.remove('on'), 2400);
  }

  // world events: a banner that stays while the event lasts
  banner(text) {
    let el = this.q('.event-banner');
    if (!el) {
      el = document.createElement('div');
      el.className = 'event-banner';
      this.el.appendChild(el);
    }
    el.textContent = text ?? '';
    el.classList.toggle('on', !!text);
  }

  // the job you're on (top left): title, the next step, a flash when it's done
  quest(m) {
    let el = this.q('.quest');
    if (!el) {
      el = document.createElement('div');
      el.className = 'quest';
      el.innerHTML = '<span class="qt"></span><span class="qs"></span>';
      this.el.appendChild(el);
    }
    if (!m) {
      el.classList.remove('on');
      return;
    }
    el.querySelector('.qt').textContent = m.title ?? '';
    el.querySelector('.qs').textContent = m.step ?? '';
    el.classList.toggle('done', !!m.done && !m.failed);
    el.classList.toggle('failed', !!m.failed);
    el.classList.add('on');
    clearTimeout(this.questT);
    if (m.done) this.questT = setTimeout(() => el.classList.remove('on'), 4000);
  }

  prompt(text) {
    const el = this.q('.prompt');
    if (el.textContent !== (text ?? '')) el.textContent = text ?? '';
    el.classList.toggle('on', !!text);
  }

  stats(text) {
    this.q('.stats').textContent = text ?? '';
  }
}

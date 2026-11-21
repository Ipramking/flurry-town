// Talking to townsfolk: a sticker-style panel with the NPC's line (typed out) and numbered choices.
// While it's open, number keys pick a choice and Esc leaves; movement keys are paused by main.js.
export class Dialogue {
  constructor(ui, { onChoose, onClose }) {
    this.onChoose = onChoose;
    this.onClose = onClose;
    this.el = document.createElement('div');
    this.el.className = 'dialogue';
    this.el.innerHTML = '<div class="who"><b class="nm"></b><span class="mood"></span></div><p class="line"></p><div class="choices"></div>';
    ui.appendChild(this.el);
    this.choices = [];
    this.npc = null;
    addEventListener('keydown', (e) => {
      if (!this.isOpen || e.target?.tagName === 'INPUT') return;
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code)?.[2];
      if (n && this.choices[n - 1]) {
        e.preventDefault();
        this.pick(this.choices[n - 1][0]);
      } else if (e.code === 'Escape') {
        e.preventDefault();
        this.close();
      } else if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') && this.typing) {
        e.preventDefault();
        this.finishTyping();
      }
    });
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  open({ npc, name, line, choices = [], mood = 'talk' }) {
    this.npc = npc;
    this.choices = choices;
    this.el.querySelector('.nm').textContent = name;
    this.el.dataset.mood = mood;
    this.el.querySelector('.mood').textContent = { happy: 'pleased', grumpy: 'grumpy', wave: 'friendly', sad: 'sad' }[mood] ?? '';
    const box = this.el.querySelector('.choices');
    box.innerHTML = '';
    choices.forEach(([id, label], i) => {
      const b = document.createElement('button');
      b.className = `choice${id === 'turnin' || id === 'accept' ? ' good' : ''}`;
      b.innerHTML = `<kbd>${i + 1}</kbd>`;
      b.append(document.createTextNode(label));
      b.onclick = () => this.pick(id);
      box.appendChild(b);
    });
    this.type(line);
    this.el.classList.add('on');
  }

  type(text) {
    clearInterval(this.timer);
    const p = this.el.querySelector('.line');
    this.full = text;
    p.textContent = '';
    let i = 0;
    this.typing = true;
    this.timer = setInterval(() => {
      i += 2;
      p.textContent = text.slice(0, i);
      if (i >= text.length) this.finishTyping();
    }, 18);
  }

  finishTyping() {
    clearInterval(this.timer);
    this.typing = false;
    this.el.querySelector('.line').textContent = this.full;
  }

  pick(id) {
    if (id === 'bye') {
      this.onChoose?.(this.npc, id);
      this.close();
      return;
    }
    this.onChoose?.(this.npc, id);
  }

  close() {
    if (!this.isOpen) return;
    clearInterval(this.timer);
    this.el.classList.remove('on');
    const npc = this.npc;
    this.npc = null;
    this.onClose?.(npc);
  }
}

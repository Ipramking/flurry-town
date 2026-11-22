// Settings (the gear, top right, or O): mouse look speed and direction, music and sound volume, shadows, and a
// Low graphics switch for older PCs.
// Kept in this browser only (localStorage): they're one player's preferences on one PC.
const KEY = 'ft.settings';
export const DEFAULTS = { sens: 1, invert: false, music: 0.5, sfx: 0.7, shadows: true, low: false };

export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private window: they last this visit */
  }
}

export class Settings {
  constructor(ui, { onChange }) {
    this.values = loadSettings();
    this.onChange = onChange;
    this.el = document.createElement('div');
    this.el.className = 'settings';
    this.el.innerHTML = `
      <div class="st-head"><h2>Settings</h2><button class="btn" data-close>Close <kbd>O</kbd></button></div>
      <label class="st-row"><span>Mouse look speed</span><input type="range" min="0.3" max="2.5" step="0.1" data-k="sens"><b data-v="sens"></b></label>
      <label class="st-row"><span>Invert up and down</span><input type="checkbox" data-k="invert"></label>
      <label class="st-row"><span>Music</span><input type="range" min="0" max="1" step="0.05" data-k="music"><b data-v="music"></b></label>
      <label class="st-row"><span>Sound effects</span><input type="range" min="0" max="1" step="0.05" data-k="sfx"><b data-v="sfx"></b></label>
      <label class="st-row"><span>Shadows</span><input type="checkbox" data-k="shadows"><em>Off runs faster on older PCs</em></label>
      <label class="st-row"><span>Low graphics</span><input type="checkbox" data-k="low"><em>Less detail far away, a little lower resolution: faster</em></label>
      <p class="st-note">Click the town to look around with the mouse. <b>Esc</b> gives you the cursor back. <b>M</b> mutes.</p>`;
    ui.appendChild(this.el);
    for (const input of this.el.querySelectorAll('[data-k]')) {
      const k = input.dataset.k;
      if (input.type === 'checkbox') input.checked = !!this.values[k];
      else input.value = String(this.values[k]);
      input.addEventListener('input', () => this.set(k, input.type === 'checkbox' ? input.checked : Number(input.value)));
      // arrow keys on a slider shouldn't walk the yeti
      input.addEventListener('keydown', (e) => e.stopPropagation());
    }
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) this.close();
    });
    addEventListener(
      'keydown',
      (e) => {
        if (this.isOpen && (e.code === 'Escape' || e.code === 'KeyO')) {
          e.preventDefault();
          e.stopPropagation();
          this.close();
        }
      },
      true,
    );
    this.labels();
  }

  set(k, v) {
    this.values[k] = v;
    save(this.values);
    this.labels();
    this.onChange?.(this.values, k);
  }

  labels() {
    const pct = (x) => `${Math.round(x * 100)}%`;
    const show = { sens: `${this.values.sens.toFixed(1)}×`, music: pct(this.values.music), sfx: pct(this.values.sfx) };
    for (const [k, text] of Object.entries(show)) {
      const b = this.el.querySelector(`[data-v="${k}"]`);
      if (b) b.textContent = text;
    }
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  open() {
    this.el.classList.add('on');
  }

  close() {
    this.el.classList.remove('on');
    document.activeElement?.blur?.();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}

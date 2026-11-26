// The gear wheel (lane G): hold Tab and it opens round the middle of the screen, the world slows, and moving the
// mouse picks a slice (snowballs at the top, then the slingshot, the shovel, the boomerang). Let go of Tab to take
// it. Gear you don't own yet shows where to buy it.
import { TOOLS, WHEEL, AMMO_MAX } from '../../../shared/gear.js';

export const GEAR_ICONS = {
  snowball: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="13" fill="#eaf2fb" stroke="#0b1226" stroke-width="3"/><path d="M12 16q5-4 11-2" stroke="#bcd0e8" stroke-width="3" fill="none"/></svg>',
  slingshot: '<svg viewBox="0 0 40 40"><path d="M20 36V22M20 22L10 6M20 22L30 6" stroke="#7b5339" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M10 7q10 10 20 0" stroke="#e8761c" stroke-width="2.5" fill="none"/></svg>',
  shovel: '<svg viewBox="0 0 40 40"><path d="M20 4v20" stroke="#7b5339" stroke-width="4" stroke-linecap="round"/><path d="M14 4h12" stroke="#2c3752" stroke-width="4" stroke-linecap="round"/><path d="M12 22h16v8q-8 8-16 0z" fill="#d9453d" stroke="#0b1226" stroke-width="2.5"/></svg>',
  boomerang: '<svg viewBox="0 0 40 40"><path d="M8 30L20 8l12 22-5 3-7-13-7 13z" fill="#7cc3f0" stroke="#0b1226" stroke-width="2.5" stroke-linejoin="round"/></svg>',
};

export class GearWheel {
  constructor(ui) {
    this.el = document.createElement('div');
    this.el.className = 'gear-wheel';
    this.el.innerHTML = `<div class="gw-ring">${WHEEL.map((g, i) => `<div class="gw-slice s${i}" data-g="${g}"><i>${GEAR_ICONS[g]}</i><b>${TOOLS[g].name}</b><span></span></div>`).join('')}<div class="gw-mid"><b></b><span></span></div></div>`;
    ui.appendChild(this.el);
    this.isOpen = false;
    this.v = { x: 0, y: 0 };
    // the mouse picks: its movement under a pointer lock, else where it is from the middle
    addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      if (document.pointerLockElement) {
        this.v.x = Math.max(-90, Math.min(90, this.v.x + e.movementX));
        this.v.y = Math.max(-90, Math.min(90, this.v.y + e.movementY));
      } else {
        this.v.x = e.clientX - innerWidth / 2;
        this.v.y = e.clientY - innerHeight / 2;
      }
      this.aimAt();
    });
  }

  aimAt() {
    if (Math.hypot(this.v.x, this.v.y) < 28) return;
    // top, right, bottom, left
    const a = Math.atan2(this.v.x, -this.v.y);
    this.sel = WHEEL[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4];
    this.render();
  }

  open({ tool, ammo, owned }) {
    this.isOpen = true;
    this.state = { tool, ammo, owned };
    this.sel = tool;
    this.v = { x: 0, y: 0 };
    this.el.classList.add('on');
    this.render();
  }

  render() {
    const { ammo, owned } = this.state;
    for (const el of this.el.querySelectorAll('.gw-slice')) {
      const g = el.dataset.g;
      const t = TOOLS[g];
      const have = !t.sku || owned.has(t.sku);
      el.classList.toggle('sel', g === this.sel);
      el.classList.toggle('locked', !have);
      el.querySelector('span').textContent = !have ? 'Powder Garage' : t.ammo ? `${ammo}/${AMMO_MAX} snowballs` : g === 'shovel' ? 'a big swing' : 'out and back';
    }
    const t = TOOLS[this.sel];
    const have = !t.sku || owned.has(t.sku);
    this.el.querySelector('.gw-mid b').textContent = t.name;
    this.el.querySelector('.gw-mid span').textContent = have ? `${t.melee ? 'reach' : 'range'} ${t.range} m` : 'not yours yet';
  }

  // let go: what to hold now (null: nothing new, or not yours)
  close() {
    this.isOpen = false;
    this.el.classList.remove('on');
    const t = TOOLS[this.sel];
    const have = !t.sku || this.state.owned.has(t.sku);
    if (this.sel === this.state.tool) return null;
    return have ? this.sel : { locked: this.sel };
  }
}

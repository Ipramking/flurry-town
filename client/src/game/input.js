// Keyboard input (PC only, owner's call 2026-11-21). Mouse drag/wheel for the camera lives in camera.js.
export const EMOTE_KEYS = [
  ['Digit1', 'wave'],
  ['Digit2', 'cheer'],
  ['Digit3', 'dance'],
  ['Digit4', 'sit'],
  ['Digit5', 'talk'],
  ['Digit6', 'throw'],
];

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.enabled = false;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.target?.tagName === 'INPUT') return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); // (Tab: the gear wheel)
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  axis() {
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    return { x, y };
  }

  running() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  consume(code) {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  endFrame() {
    this.pressed.clear();
  }
}

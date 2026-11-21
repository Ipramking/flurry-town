// The minimap (bottom right): north up, the town disc with its paths and landmarks drawn once, then the live dots:
// townsfolk, other yetis, Flakes (golden ones bigger), your job's target, and you as an arrow.
import { GATES, WALK_RADIUS, LUCKY_AT } from '../game/world.js';
import { STATUE_AT } from '../world/statue.js';

const SIZE = 176; // css px
const R = 29; // metres from the centre to the rim (the gates sit near it; anything farther is pinned to the rim)
const GATE_ICON = { dash: 'D', race: 'R', snowball: 'A', mystery: '?' };

export class Minimap {
  constructor(ui) {
    this.el = document.createElement('div');
    this.el.className = 'minimap';
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SIZE * 2;
    this.el.appendChild(this.canvas);
    ui.appendChild(this.el);
    this.g = this.canvas.getContext('2d');
    this.base = this.drawBase();
    this.t = 0;
  }

  px(x, z) {
    const k = (SIZE - 10) / R; // canvas px per metre (the canvas is 2x the css size)
    const d = Math.hypot(x, z);
    const max = R - 1.2;
    const s = d > max ? max / d : 1;
    return [SIZE + x * s * k, SIZE + z * s * k];
  }

  drawBase() {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE * 2;
    const g = c.getContext('2d');
    const [cx, cy] = [SIZE, SIZE];
    g.save();
    g.beginPath();
    g.arc(cx, cy, SIZE - 4, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#16244a';
    g.fillRect(0, 0, SIZE * 2, SIZE * 2);
    // the walkable town
    const k = (SIZE - 10) / R;
    g.beginPath();
    g.arc(cx, cy, WALK_RADIUS * k, 0, Math.PI * 2);
    g.fillStyle = '#dfe9f5';
    g.fill();
    // paths to the gates and the plaza ring
    g.strokeStyle = '#b8cce6';
    g.lineWidth = 9;
    g.lineCap = 'round';
    for (const gt of GATES) {
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(...this.px(gt.x, gt.z));
      g.stroke();
    }
    g.beginPath();
    g.arc(cx, cy, 6 * k, 0, Math.PI * 2);
    g.lineWidth = 7;
    g.stroke();
    // the plaza tree
    g.beginPath();
    g.arc(cx, cy, 3 * k, 0, Math.PI * 2);
    g.fillStyle = '#2f6e60';
    g.fill();
    // landmarks
    const label = (x, z, text, bg) => {
      const [px, py] = this.px(x, z);
      g.beginPath();
      g.arc(px, py, 21, 0, Math.PI * 2);
      g.fillStyle = bg;
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#0b1226';
      g.stroke();
      g.fillStyle = '#fff';
      if (text === 'crown') {
        g.beginPath();
        g.moveTo(px - 11, py + 8);
        g.lineTo(px - 12, py - 7);
        g.lineTo(px - 5, py - 1);
        g.lineTo(px, py - 10);
        g.lineTo(px + 5, py - 1);
        g.lineTo(px + 12, py - 7);
        g.lineTo(px + 11, py + 8);
        g.closePath();
        g.fill();
        return;
      }
      g.font = '900 23px Nunito, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, px, py + 1);
    };
    for (const gt of GATES) label(gt.x * 0.92, gt.z * 0.92, GATE_ICON[gt.id] ?? '•', `#${gt.glow.toString(16).padStart(6, '0')}`);
    label(LUCKY_AT.x, LUCKY_AT.z, '★', '#8657da');
    label(-10.5, 12.5, 'W', '#d9453d');
    label(STATUE_AT.x, STATUE_AT.z, 'crown', '#c99a24');
    g.restore();
    // rim
    g.beginPath();
    g.arc(cx, cy, SIZE - 4, 0, Math.PI * 2);
    g.lineWidth = 7;
    g.strokeStyle = '#0b1226';
    g.stroke();
    // N
    g.fillStyle = '#7cd8ff';
    g.font = '900 20px Nunito, sans-serif';
    g.textAlign = 'center';
    g.fillText('N', cx, 24);
    return c;
  }

  // dots: [{x, z, kind}] kind: player | yeti | snowman | flake | gold | goal | item
  draw(me, dots, time) {
    const g = this.g;
    g.clearRect(0, 0, SIZE * 2, SIZE * 2);
    g.drawImage(this.base, 0, 0);
    g.save();
    g.beginPath();
    g.arc(SIZE, SIZE, SIZE - 8, 0, Math.PI * 2);
    g.clip();
    const style = {
      flake: ['#38bdf8', 5],
      gold: ['#ffcf4a', 9],
      yeti: ['#cfe6ff', 8],
      snowman: ['#ffffff', 8],
      player: ['#2f6bd1', 9],
      item: ['#ffd27a', 10 + Math.sin(time * 6) * 3],
      goal: ['#ffd27a', 12 + Math.sin(time * 6) * 3],
    };
    for (const d of dots) {
      const [color, r] = style[d.kind] ?? style.yeti;
      const [x, y] = this.px(d.x, d.z);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      if (d.kind !== 'flake') {
        g.lineWidth = 3;
        g.strokeStyle = '#0b1226';
        g.stroke();
      }
    }
    // you: an arrow pointing where you face
    if (me) {
      const [x, y] = this.px(me.x, me.z);
      g.save();
      g.translate(x, y);
      g.rotate(-me.ry + Math.PI); // yaw 0 faces +z (south, down the map)
      g.beginPath();
      g.moveTo(0, -20);
      g.lineTo(14, 14);
      g.lineTo(0, 6);
      g.lineTo(-14, 14);
      g.closePath();
      g.fillStyle = '#ffd27a';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#0b1226';
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  show(on) {
    if (this.on === on) return;
    this.on = on;
    this.el.style.display = on ? '' : 'none';
  }
}

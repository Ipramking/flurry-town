// The minimap (bottom right): north up, centred on you, about 70 m round. The whole world is painted once onto a
// big canvas (snow shaded by height so Mount Frosty reads, the Frozen Lake, the roads, the forest, district names,
// Old Town's plaza, gates and landmarks); each frame shows the part round you and adds the live dots: townsfolk,
// other yetis, your job's target (pinned to the rim when it's off the map), and you as an arrow.
import { GATES, LUCKY_AT, TOWN_IGLOOS } from '../game/world.js';
import { STATUE_AT } from '../world/statue.js';
import { HALF, LAKE, ROADS, DISTRICTS, heightAt } from '../../../shared/worldmap.js';

const SIZE = 176; // css px (the canvas is 2x)
const R = 70; // metres from you to the rim
const PPM = 2; // world canvas pixels per metre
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
    this.world = null; // painted on the first draw (or setTrees), not at load
    this.trees = [];
    this.t = 0;
  }

  // the forest, for the green on the map
  setTrees(trees) {
    this.trees = trees;
    this.world = null;
  }

  wx(x) {
    return (x + HALF) * PPM;
  }

  paintWorld() {
    const W = HALF * 2 * PPM;
    const c = document.createElement('canvas');
    c.width = c.height = W;
    const g = c.getContext('2d');
    // snow, shaded by height (8 m cells)
    const cell = 8;
    for (let z = -HALF; z < HALF; z += cell) {
      for (let x = -HALF; x < HALF; x += cell) {
        const h = heightAt(x + cell / 2, z + cell / 2);
        const k = Math.max(0, Math.min(1, h / 120));
        const l = 92 - k * 34;
        g.fillStyle = `hsl(213, ${30 + k * 12}%, ${l}%)`;
        g.fillRect(this.wx(x), this.wx(z), cell * PPM + 1, cell * PPM + 1);
      }
    }
    // the lake
    g.beginPath();
    g.arc(this.wx(LAKE.x), this.wx(LAKE.z), LAKE.r * PPM, 0, Math.PI * 2);
    g.fillStyle = '#8fc8ef';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#5f9fd0';
    g.stroke();
    // forest
    g.fillStyle = '#4f8a78';
    for (const t of this.trees) g.fillRect(this.wx(t.x) - 2, this.wx(t.z) - 2, 4, 4);
    // roads
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const r of ROADS) {
      g.beginPath();
      r.pts.forEach(([x, z], i) => (i ? g.lineTo(this.wx(x), this.wx(z)) : g.moveTo(this.wx(x), this.wx(z))));
      g.lineWidth = r.w * PPM + 4;
      g.strokeStyle = '#8fa6c7';
      g.stroke();
      g.lineWidth = r.w * PPM;
      g.strokeStyle = '#f4f8fd';
      g.stroke();
    }
    // Old Town: the plaza ring, the paths to the gates, the tree
    const o = this.wx(0);
    g.strokeStyle = '#c3d4ea';
    g.lineWidth = 7 * PPM;
    for (const gt of GATES) {
      g.beginPath();
      g.moveTo(o, o);
      g.lineTo(this.wx(gt.x), this.wx(gt.z));
      g.stroke();
    }
    g.beginPath();
    g.arc(o, o, 10 * PPM, 0, Math.PI * 2);
    g.fillStyle = '#c3d4ea';
    g.fill();
    g.beginPath();
    g.arc(o, o, 3 * PPM, 0, Math.PI * 2);
    g.fillStyle = '#2f6e60';
    g.fill();
    // landmarks
    const label = (x, z, text, bg) => {
      const px = this.wx(x);
      const py = this.wx(z);
      g.beginPath();
      g.arc(px, py, 11, 0, Math.PI * 2);
      g.fillStyle = bg;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#0b1226';
      g.stroke();
      g.fillStyle = '#fff';
      g.font = `900 ${text.length > 1 ? 10 : 13}px Nunito, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, px, py + 1);
    };
    for (const gt of GATES) label(gt.x * 0.92, gt.z * 0.92, GATE_ICON[gt.id] ?? '•', `#${gt.glow.toString(16).padStart(6, '0')}`);
    label(LUCKY_AT.x, LUCKY_AT.z, '★', '#8657da');
    const inn = TOWN_IGLOOS.find((i) => i.inn);
    if (inn) label(inn.x, inn.z, 'Inn', '#d9453d');
    label(STATUE_AT.x, STATUE_AT.z, '♛', '#c99a24');
    // district names
    g.font = '900 22px Nunito, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const d of DISTRICTS) {
      if (d.id === 'oldtown') continue;
      g.lineWidth = 6;
      g.strokeStyle = 'rgba(11,18,38,0.85)';
      g.strokeText(d.name, this.wx(d.x), this.wx(d.z));
      g.fillStyle = '#ffd27a';
      g.fillText(d.name, this.wx(d.x), this.wx(d.z));
    }
    return c;
  }

  // dots: [{x, z, kind}] kind: player | yeti | snowman | goal | item
  draw(me, dots, time) {
    if (!me) return;
    if (!this.world) this.world = this.paintWorld();
    const g = this.g;
    const k = (SIZE - 10) / R; // canvas px per metre
    g.clearRect(0, 0, SIZE * 2, SIZE * 2);
    g.save();
    g.beginPath();
    g.arc(SIZE, SIZE, SIZE - 4, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#16244a';
    g.fillRect(0, 0, SIZE * 2, SIZE * 2);
    // the world round you
    const span = (SIZE * 2) / k; // metres across the canvas
    g.drawImage(this.world, this.wx(me.x - span / 2), this.wx(me.z - span / 2), span * PPM, span * PPM, 0, 0, SIZE * 2, SIZE * 2);
    const px = (x, z) => {
      let dx = x - me.x;
      let dz = z - me.z;
      const d = Math.hypot(dx, dz);
      const max = R - 2;
      if (d > max) {
        dx *= max / d;
        dz *= max / d;
      }
      return [SIZE + dx * k, SIZE + dz * k];
    };
    const style = {
      yeti: ['#cfe6ff', 8],
      snowman: ['#ffffff', 8],
      player: ['#2f6bd1', 9],
      item: ['#ffd27a', 10 + Math.sin(time * 6) * 3],
      goal: ['#ffd27a', 12 + Math.sin(time * 6) * 3],
    };
    for (const d of dots) {
      const far = Math.hypot(d.x - me.x, d.z - me.z) > R - 2;
      if (far && d.kind !== 'goal' && d.kind !== 'item') continue; // only the things you're after pin to the rim
      const [color, r] = style[d.kind] ?? style.yeti;
      const [x, y] = px(d.x, d.z);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#0b1226';
      g.stroke();
    }
    // you: an arrow pointing where you face
    g.save();
    g.translate(SIZE, SIZE);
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
    g.restore();
    // rim and north
    g.beginPath();
    g.arc(SIZE, SIZE, SIZE - 4, 0, Math.PI * 2);
    g.lineWidth = 7;
    g.strokeStyle = '#0b1226';
    g.stroke();
    g.fillStyle = '#7cd8ff';
    g.font = '900 20px Nunito, sans-serif';
    g.textAlign = 'center';
    g.fillText('N', SIZE, 24);
  }

  show(on) {
    if (this.on === on) return;
    this.on = on;
    this.el.style.display = on ? '' : 'none';
  }
}

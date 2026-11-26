// The minimap (bottom right): north up, centred on you, about 70 m round. The whole world is painted once onto a
// big canvas (snow shaded by height so Mount Frosty reads, the Frozen Lake, the roads, the forest, district names,
// Flurry Village's plaza, fence and gates, an icon on every shop and service, landmarks); each frame shows the part
// round you and adds the live dots: townsfolk,
// other yetis, your job's target (pinned to the rim when it's off the map), and you as an arrow.
import { LUCKY_AT } from '../game/world.js';
import { VILLAGE_R, GATE_HALF, GATE_ANGLES, PLAZA_R, SERVICES, CAMPS } from '../../../shared/village.js';
import { COURSES, LIFT, LODGE, SUMMIT } from '../../../shared/mountain.js';
import { STATUE_AT } from '../world/statue.js';
import { HALF, LAKE, ROADS, DISTRICTS, heightAt, SHORE, ICE_Y, edgeOf } from '../../../shared/worldmap.js';
export const SEA = '#dde9f6'; // the frozen sea on the maps (lane Q)

const SIZE = 176; // css px (the canvas is 2x)
const R = 70; // metres from you to the rim
const PPM = 2; // world canvas pixels per metre
// shops and services on the map: [letters, colour]
export const ICONS = {
  games: ['G', '#8657da'],
  inn: ['Inn', '#d9453d'],
  garage: ['P', '#e8761c'],
  estates: ['E', '#1da78c'],
  outfits: ['O', '#e58bd3'],
  cafe: ['C', '#7b5339'],
  bakery: ['B', '#e58bd3'],
  fish: ['F', '#38bdf8'],
  clinic: ['+', '#d9453d'],
  post: ['@', '#c99a24'],
  hall: ['H', '#2f6bd1'],
  patrol: ['SP', '#2f6bd1'],
  hq: ['</>', '#0e7490'],
};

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
    this.route = null; // your route's points (lane J): a gold line
    this.range = R; // metres to the rim (it opens out when you're going fast)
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

  // the painted world (the big map draws it too)
  worldCanvas() {
    if (!this.world) this.world = this.paintWorld();
    return this.world;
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
        if (edgeOf(x + cell / 2, z + cell / 2) > SHORE - 40 && h < ICE_Y) {
          // the frozen sea
          g.fillStyle = SEA;
          g.fillRect(this.wx(x), this.wx(z), cell * PPM + 1, cell * PPM + 1);
          continue;
        }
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
    // Mount Frosty's runs (dashed: red Frosty Descent, blue Downhill) and the chairlift
    g.setLineDash([10, 7]);
    g.lineWidth = 4;
    for (const [key, c] of Object.entries(COURSES)) {
      g.strokeStyle = { descent: '#d9453d', downhill: '#2f6bd1', slalom: '#c99a24' }[key] ?? '#8657da';
      g.beginPath();
      c.gates.forEach(([x, z], i) => (i ? g.lineTo(this.wx(x), this.wx(z)) : g.moveTo(this.wx(x), this.wx(z))));
      g.stroke();
    }
    g.setLineDash([]);
    g.lineWidth = 3;
    g.strokeStyle = '#0b1226';
    g.beginPath();
    g.moveTo(this.wx(LIFT.base.x), this.wx(LIFT.base.z));
    g.lineTo(this.wx(LIFT.top.x), this.wx(LIFT.top.z));
    g.stroke();
    // Flurry Village: the plaza, the tree, and the fence with a gap at each gate
    const o = this.wx(0);
    g.beginPath();
    g.arc(o, o, PLAZA_R * PPM, 0, Math.PI * 2);
    g.fillStyle = '#c3d4ea';
    g.fill();
    const gap = (GATE_HALF + 0.9) / VILLAGE_R;
    g.lineWidth = 3;
    g.strokeStyle = '#ffffff';
    for (const a of GATE_ANGLES) {
      g.beginPath();
      g.arc(o, o, VILLAGE_R * PPM, a + gap, a + Math.PI / 2 - gap);
      g.stroke();
    }
    g.lineWidth = 1.5;
    g.strokeStyle = '#7f95b8';
    for (const a of GATE_ANGLES) {
      g.beginPath();
      g.arc(o, o, VILLAGE_R * PPM + 3, a + gap, a + Math.PI / 2 - gap);
      g.stroke();
    }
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
      g.font = `900 ${text.length > 2 ? 8 : text.length > 1 ? 10 : 13}px Nunito, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, px, py + 1);
    };
    for (const sv of SERVICES) {
      const [text, bg] = ICONS[sv.key] ?? ['•', '#5c6c88'];
      label(sv.x, sv.z, text, bg);
    }
    for (const [x, z] of CAMPS) label(x, z, '^', '#e8761c');
    label(LODGE.x, LODGE.z, 'L', '#7b5339');
    label(SUMMIT.x, SUMMIT.z, 'S', '#d9453d');
    label(LIFT.base.x, LIFT.base.z, 'C', '#0b1226');
    label(LUCKY_AT.x, LUCKY_AT.z, '★', '#8657da');
    label(STATUE_AT.x, STATUE_AT.z, '♛', '#c99a24');
    // district names
    g.font = '900 22px Nunito, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const d of DISTRICTS) {
      if (d.id === 'village') continue;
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
    const RR = this.range ?? R;
    const k = (SIZE - 10) / RR; // canvas px per metre
    g.clearRect(0, 0, SIZE * 2, SIZE * 2);
    g.save();
    g.beginPath();
    g.arc(SIZE, SIZE, SIZE - 4, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = SEA; // (past the painted world: the frozen sea goes on)
    g.fillRect(0, 0, SIZE * 2, SIZE * 2);
    // the world round you
    const span = (SIZE * 2) / k; // metres across the canvas
    g.drawImage(this.world, this.wx(me.x - span / 2), this.wx(me.z - span / 2), span * PPM, span * PPM, 0, 0, SIZE * 2, SIZE * 2);
    const px = (x, z) => {
      let dx = x - me.x;
      let dz = z - me.z;
      const d = Math.hypot(dx, dz);
      const max = RR - 2;
      if (d > max) {
        dx *= max / d;
        dz *= max / d;
      }
      return [SIZE + dx * k, SIZE + dz * k];
    };
    // the Snow Patrol's search circle (lane D): stay out of it, out of sight
    if (this.search) {
      g.beginPath();
      g.arc(SIZE + (this.search.x - me.x) * k, SIZE + (this.search.z - me.z) * k, this.search.r * k, 0, Math.PI * 2);
      g.fillStyle = `rgba(217, 69, 61, ${0.12 + 0.06 * Math.sin(time * 5)})`;
      g.fill();
      g.lineWidth = 3;
      g.setLineDash([8, 6]);
      g.strokeStyle = '#d9453d';
      g.stroke();
      g.setLineDash([]);
    }
    // your route: a gold line (the rim clips it)
    if (this.route?.length > 1) {
      g.beginPath();
      this.route.forEach(([x, z], i) => (i ? g.lineTo(SIZE + (x - me.x) * k, SIZE + (z - me.z) * k) : g.moveTo(SIZE + (x - me.x) * k, SIZE + (z - me.z) * k)));
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.lineWidth = 9;
      g.strokeStyle = 'rgba(11,18,38,0.55)';
      g.stroke();
      g.lineWidth = 5;
      g.strokeStyle = '#ffd27a';
      g.stroke();
    }
    const style = {
      yeti: ['#cfe6ff', 8],
      snowman: ['#ffffff', 8],
      player: ['#2f6bd1', 9],
      item: ['#ffd27a', 10 + Math.sin(time * 6) * 3],
      goal: ['#ffd27a', 12 + Math.sin(time * 6) * 3],
      ride: ['#5fd38a', 10],
      patrol: [Math.sin(time * 12) > 0 ? '#d9453d' : '#2f6bd1', 9], // (the Snow Patrol: lane D)
    };
    for (const d of dots) {
      const far = Math.hypot(d.x - me.x, d.z - me.z) > RR - 2;
      if (far && d.kind !== 'goal' && d.kind !== 'item' && d.kind !== 'ride') continue; // only the things you're after (and your rides) pin to the rim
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

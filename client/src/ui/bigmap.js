// The big map (GTA pass, lane J2): N, or the Map app on the phone. The whole valley, painted from the real world (the
// minimap's world canvas: snow shaded by height, the lake, the roads, the forest), with district and road names, every
// shop, home, camp and mountain stop, and the Wilds' dangers. Wheel to zoom, drag to pan, search by name. Click a place
// (or anywhere) to set a destination: a route appears (on the map, the minimap and the snow), and X takes you there.
// Districts you haven't been to yet stay under mist until you go.
import { SERVICES, HOMES, CABINS, RIDGE, GATES } from '../../../shared/village.js';
import { doorOf } from '../../../shared/townsfolk.js';
import { HALF, LAKE, ROADS, DISTRICTS } from '../../../shared/worldmap.js';
import { LODGE, FINISH, SUMMIT, SUMMIT_HUT, LIFT, HUT_DOOR, POSTS, COURSES } from '../../../shared/mountain.js';
import { LAUNCH_TOP, TARGETS } from '../../../shared/glider.js';
import { RINK, RENTAL, COCOA_CART, STANDS } from '../../../shared/lake.js';
import { FIRES } from '../../../shared/camps.js';
import { WOLF_DENS, ROGUE_FIELDS, BRUTE_CAVE } from '../../../shared/wilds.js';
import { ICONS, SEA } from './minimap.js';

const PPM = 2; // the world canvas's pixels per metre (minimap.js)

// everywhere you can pick: { label, x, z (where you'd go: a door, a doorstep), kind, icon, color, find (search words) }
function places() {
  const out = [];
  for (const s of SERVICES) {
    const d = doorOf(s, 1.6);
    const [icon, color] = ICONS[s.key] ?? ['•', '#9fb0d0'];
    out.push({ label: s.title, x: d.x, z: d.z, kind: 'shop', icon, color, find: `${s.title} ${s.key}` });
  }
  for (const h of HOMES) {
    const d = doorOf(h, 1.6);
    out.push({ label: h.title, x: d.x, z: d.z, kind: 'home', icon: '⌂', color: '#7cd8ff', find: `${h.owner} igloo home` });
  }
  for (const f of FIRES) {
    if (f.kind === 'camp') out.push({ label: 'Campfire', x: f.x + 3, z: f.z + 3, kind: 'camp', icon: '▲', color: '#ff9a3c', find: 'campfire camp fire tent' });
    else out.push({ label: 'Grumble Gang camp', x: f.x, z: f.z, kind: 'danger', icon: '!', color: '#e14b4b', find: 'bandit grumble gang camp' });
  }
  for (const [x, z, , who] of CABINS) out.push({ label: `${who}'s cabin`, x: x + 4, z: z + 4, kind: 'home', icon: '⌂', color: '#c99a24', find: `${who} cabin` });
  for (const r of RIDGE) out.push({ label: `${r.owner}'s igloo`, x: r.x + 6, z: r.z, kind: 'home', icon: '⌂', color: '#7cd8ff', find: `${r.owner} ridge igloo` });
  out.push({ label: 'Ski Lodge', x: LODGE.x - 6, z: LODGE.z, kind: 'mountain', icon: 'L', color: '#d9453d', find: 'ski lodge mountain' });
  out.push({ label: 'Chairlift', x: LIFT.base.x + 4, z: LIFT.base.z, kind: 'mountain', icon: '⇡', color: '#2f6bd1', find: 'chairlift lift mountain' });
  out.push({ label: 'Finish Tower', x: FINISH.x + 3, z: FINISH.z + 6, kind: 'mountain', icon: '⚑', color: '#c99a24', find: 'finish tower race runs' });
  out.push({ label: 'Summit Hut', x: HUT_DOOR.x - 1.5, z: HUT_DOOR.z, kind: 'mountain', icon: 'S', color: '#1da78c', find: 'summit hut shop top mountain cocoa wax' });
  // lane L: the glider launch, the ski school, and the landing targets
  out.push({ label: 'Glider launch', x: LAUNCH_TOP.x + 2, z: LAUNCH_TOP.z - 2, kind: 'mountain', icon: '△', color: '#8657da', find: 'glider launch gliding fly ramp' });
  out.push({ label: 'Ski school', x: POSTS.lessons[0], z: POSTS.lessons[1], kind: 'mountain', icon: 'K', color: '#f4c84a', find: 'ski school lessons coach powder' });
  out.push({ label: 'Slalom start', x: COURSES.slalom.gates[0][0] - 3, z: COURSES.slalom.gates[0][1], kind: 'mountain', icon: 'Z', color: '#c99a24', find: 'slalom start gates race' });
  for (const t of TARGETS) out.push({ label: `Landing target (${t.name.replace(/^the /, '')})`, x: t.x, z: t.z, kind: 'mountain', icon: '◎', color: '#d9453d', find: 'landing target glider bullseye' });
  out.push({ label: 'The start gate', x: SUMMIT.x, z: SUMMIT.z + 4, kind: 'mountain', icon: '▶', color: '#1da78c', find: 'start gate runs downhill descent' });
  out.push({ label: 'Frozen Lake', x: LAKE.x - LAKE.r - 3, z: LAKE.z, kind: 'place', icon: '≈', color: '#38bdf8', find: 'frozen lake ice fishing' });
  // lane N: Frostbite Rink and what's round it
  out.push({ label: 'Frostbite Rink', x: RINK.x - RINK.a - 2, z: RINK.z, kind: 'place', icon: '◎', color: '#7cd8ff', find: 'frostbite rink skating ice brawl frost cup' });
  out.push({ label: 'Skate rental', x: RENTAL.x - 3, z: RENTAL.z, kind: 'shop', icon: 'K', color: '#38bdf8', find: 'skates skate rental hire' });
  out.push({ label: 'Cocoa cart', x: COCOA_CART.x - 2.5, z: COCOA_CART.z, kind: 'shop', icon: '☕', color: '#e8761c', find: 'cocoa cart drink' });
  out.push({ label: 'The stands', x: STANDS.x - 6, z: STANDS.z, kind: 'place', icon: '▤', color: '#c7d5ea', find: 'stands watch rink' });
  for (const [x, z] of WOLF_DENS) out.push({ label: 'Wolf den', x, z, kind: 'danger', icon: '!', color: '#e14b4b', find: 'wolf wolves den' });
  for (const [x, z] of ROGUE_FIELDS) out.push({ label: 'Rogue snowmen', x, z, kind: 'danger', icon: '!', color: '#e14b4b', find: 'rogue snowmen field' });
  for (const [x, z] of BRUTE_CAVE) out.push({ label: "The rogue yeti's cave", x, z, kind: 'danger', icon: '!', color: '#e14b4b', find: 'rogue yeti cave brute' });
  for (const [i, [x, z]] of GATES.entries()) out.push({ label: `${['East', 'South', 'West', 'North'][i]} gate`, x, z, kind: 'place', icon: '◇', color: '#c7d5ea', find: 'gate' });
  for (const d of DISTRICTS) out.push({ label: d.name, x: d.x, z: d.z, kind: 'district', icon: '', color: '#fff', find: d.name, district: d.id });
  return out;
}

export class BigMap {
  // world(): the painted world canvas (minimap.world); hooks: onPick({ x, z, label }), onClear(), onClose()
  constructor(ui, world, hooks) {
    this.world = world;
    this.hooks = hooks;
    this.places = places();
    this.el = document.createElement('div');
    this.el.className = 'bigmap';
    this.el.innerHTML = `<canvas></canvas>
      <div class="bm-top"><input class="bm-search" placeholder="Search: a shop, a home, someone's igloo…" spellcheck="false"><div class="bm-results"></div></div>
      <div class="bm-layers">
        <label><input type="checkbox" data-layer="shop" checked> Shops</label>
        <label><input type="checkbox" data-layer="home" checked> Homes</label>
        <label><input type="checkbox" data-layer="camp" checked> Camps</label>
        <label><input type="checkbox" data-layer="mountain" checked> Mountain</label>
        <label><input type="checkbox" data-layer="danger" checked> Dangers</label>
        <label><input type="checkbox" data-layer="people" checked> People</label>
      </div>
      <button class="bm-home" title="Your yeti takes you home on whatever you're on (no steering till you're there)">⌂ Take me home</button>
      <div class="bm-foot"><span class="bm-dest"></span><span>Click: go there · X: take me there · Right-click: clear · Wheel: zoom · Esc: close</span></div>`;
    ui.appendChild(this.el);
    this.canvas = this.el.querySelector('canvas');
    this.el.querySelector('.bm-home').addEventListener('click', () => this.hooks.onHome?.());
    this.g = this.canvas.getContext('2d');
    this.layers = new Set(['shop', 'home', 'camp', 'mountain', 'danger', 'people']);
    this.cx = 0;
    this.cz = 0;
    this.zoom = 1.6; // screen px per metre
    this.state = { me: null, players: [], rides: [], route: null, dest: null };
    this.seen = new Set(['village']);
    try {
      for (const id of JSON.parse(localStorage.getItem('ft.seen') ?? '[]')) this.seen.add(id);
    } catch {
      /* no storage */
    }
    // panning, zooming, picking
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, cx: this.cx, cz: this.cz, moved: false, button: e.button };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (drag.moved) {
        this.cx = drag.cx - dx / this.zoom;
        this.cz = drag.cz - dy / this.zoom;
        this.draw();
      }
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (drag && !drag.moved) {
        if (drag.button === 2) this.hooks.onClear?.();
        else this.pick(e.clientX, e.clientY);
      }
      drag = null;
    });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const before = this.toWorld(e.clientX, e.clientY);
      this.zoom = Math.max(0.6, Math.min(8, this.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const after = this.toWorld(e.clientX, e.clientY);
      this.cx += before.x - after.x;
      this.cz += before.z - after.z;
      this.draw();
    }, { passive: false });
    this.el.querySelector('.bm-layers').addEventListener('change', (e) => {
      const l = e.target.dataset.layer;
      if (e.target.checked) this.layers.add(l);
      else this.layers.delete(l);
      this.draw();
    });
    const search = this.el.querySelector('.bm-search');
    const results = this.el.querySelector('.bm-results');
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      const hits = q.length < 2 ? [] : this.places.filter((p) => p.find.toLowerCase().includes(q) || p.label.toLowerCase().includes(q)).slice(0, 8);
      results.innerHTML = hits.map((p, i) => `<button data-hit="${i}"><b style="color:${p.color}">${p.icon}</b> ${p.label}</button>`).join('');
      this.hits = hits;
    });
    search.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing isn't walking
      if (e.code === 'Escape') this.close();
      if (e.code === 'Enter' && this.hits?.[0]) this.choose(this.hits[0]);
    });
    search.addEventListener('keyup', (e) => e.stopPropagation());
    results.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hit]');
      if (b) this.choose(this.hits[Number(b.dataset.hit)]);
    });
    addEventListener('resize', () => this.isOpen && this.fit());
  }

  get isOpen() {
    return this.el.classList.contains('on');
  }

  open() {
    this.el.classList.add('on');
    this.fit();
    if (this.state.me) {
      this.cx = this.state.me.x;
      this.cz = this.state.me.z;
    }
    this.draw();
  }

  close() {
    if (!this.isOpen) return;
    this.el.classList.remove('on');
    this.el.querySelector('.bm-search').blur();
    this.hooks.onClose?.();
  }

  fit() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = innerWidth * dpr;
    this.canvas.height = innerHeight * dpr;
    this.dpr = dpr;
  }

  // you've been here: the mist lifts (and stays lifted)
  discover(id) {
    if (!id || this.seen.has(id)) return false;
    this.seen.add(id);
    try {
      localStorage.setItem('ft.seen', JSON.stringify([...this.seen]));
    } catch {
      /* no storage */
    }
    return true;
  }

  // live things: { me: {x, z, ry}, players: [{x, z, name}], rides: [{x, z}], route: [[x, z]] | null, dest: {x, z, label} | null }
  update(state) {
    Object.assign(this.state, state);
    if (this.isOpen) this.draw();
  }

  toScreen(x, z) {
    return [(x - this.cx) * this.zoom + innerWidth / 2, (z - this.cz) * this.zoom + innerHeight / 2];
  }

  toWorld(sx, sy) {
    return { x: (sx - innerWidth / 2) / this.zoom + this.cx, z: (sy - innerHeight / 2) / this.zoom + this.cz };
  }

  // a click: the nearest place under it, or just that spot
  pick(sx, sy) {
    let best = null;
    for (const p of this.places) {
      if (p.kind === 'district' || !this.layers.has(p.kind === 'danger' ? 'danger' : p.kind)) continue;
      const [x, y] = this.toScreen(p.x, p.z);
      const d = Math.hypot(x - sx, y - sy);
      if (d < 16 && (!best || d < best.d)) best = { p, d };
    }
    const w = this.toWorld(sx, sy);
    this.hooks.onPick?.(best ? { x: best.p.x, z: best.p.z, label: best.p.label } : { x: w.x, z: w.z, label: 'the marked spot' });
  }

  choose(p) {
    this.cx = p.x;
    this.cz = p.z;
    this.zoom = Math.max(this.zoom, 2.5);
    this.el.querySelector('.bm-results').innerHTML = '';
    this.hooks.onPick?.({ x: p.x, z: p.z, label: p.label });
  }

  draw() {
    const g = this.g;
    const W = innerWidth;
    const H = innerHeight;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = SEA; // the frozen sea, all round (lane Q)
    g.fillRect(0, 0, W, H);
    // the painted world
    const world = this.world();
    if (world) {
      const [x0, y0] = this.toScreen(-HALF, -HALF);
      g.imageSmoothingEnabled = this.zoom < PPM * 1.5;
      g.drawImage(world, x0, y0, HALF * 2 * this.zoom, HALF * 2 * this.zoom);
    }
    // road names along the roads (zoomed in a little)
    if (this.zoom > 1.1) {
      g.font = `800 ${Math.min(15, 9 + this.zoom * 1.5)}px Nunito, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const r of ROADS) {
        let best = null;
        for (let i = 0; i < r.pts.length - 1; i++) {
          const L = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
          if (!best || L > best.L) best = { i, L };
        }
        const [a, b] = [r.pts[best.i], r.pts[best.i + 1]];
        const [x, y] = this.toScreen((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        let ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(11,18,38,0.8)';
        g.strokeText(r.name, 0, 0);
        g.fillStyle = '#f4f8ff';
        g.fillText(r.name, 0, 0);
        g.restore();
      }
    }
    // mist over the places you haven't been yet
    for (const d of DISTRICTS) {
      if (this.seen.has(d.id)) continue;
      const [x, y] = this.toScreen(d.x, d.z);
      const r = d.r * this.zoom;
      const grad = g.createRadialGradient(x, y, r * 0.5, x, y, r * 1.1);
      grad.addColorStop(0, 'rgba(236,243,252,0.92)');
      grad.addColorStop(1, 'rgba(236,243,252,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r * 1.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#5c6c88';
      g.font = `900 ${Math.max(14, r * 0.25)}px Nunito, sans-serif`;
      g.fillText('?', x, y);
    }
    // the route and where it goes
    const route = this.state.route;
    if (route?.length > 1) {
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(11,18,38,0.6)';
      g.beginPath();
      route.forEach(([x, z], i) => (i ? g.lineTo(...this.toScreen(x, z)) : g.moveTo(...this.toScreen(x, z))));
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = '#ffd27a';
      g.stroke();
    }
    // places
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const p of this.places) {
      if (p.kind === 'district') continue;
      if (!this.layers.has(p.kind) && !(p.kind === 'place')) continue;
      const [x, y] = this.toScreen(p.x, p.z);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      const small = p.kind === 'home' && this.zoom < 2;
      const r = small ? 4 : 9;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = p.color;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = '#0b1226';
      g.stroke();
      if (!small && p.icon) {
        g.fillStyle = p.kind === 'danger' ? '#fff' : '#0b1226';
        g.font = '900 10px Nunito, sans-serif';
        g.fillText(p.icon, x, y + 0.5);
      }
      if (this.zoom > 2.6 || (p.kind !== 'home' && this.zoom > 1.6)) {
        g.font = '800 11px Nunito, sans-serif';
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(11,18,38,0.85)';
        g.strokeText(p.label, x, y + 16);
        g.fillStyle = '#f4f8ff';
        g.fillText(p.label, x, y + 16);
      }
    }
    // the districts' names (zoomed out)
    if (this.zoom < 3) {
      g.font = '900 16px Gluten, Nunito, sans-serif';
      for (const d of DISTRICTS) {
        if (!this.seen.has(d.id)) continue;
        const [x, y] = this.toScreen(d.x, d.z - d.r * 0.55);
        g.lineWidth = 5;
        g.strokeStyle = 'rgba(11,18,38,0.85)';
        g.strokeText(d.name, x, y);
        g.fillStyle = '#ffd27a';
        g.fillText(d.name, x, y);
      }
    }
    // people, your rides, where you're going, and you
    if (this.layers.has('people')) {
      for (const p of this.state.players ?? []) this.dot(p.x, p.z, '#2f6bd1', 6, this.zoom > 1.4 ? p.name : null);
    }
    for (const r of this.state.rides ?? []) this.dot(r.x, r.z, '#5fd38a', 6, this.zoom > 1.4 ? 'your ride' : null);
    const dest = this.state.dest;
    if (dest) {
      const [x, y] = this.toScreen(dest.x, dest.z);
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y - 18, 9, Math.PI * 0.75, Math.PI * 0.25);
      g.closePath();
      g.fillStyle = '#ffd27a';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#0b1226';
      g.stroke();
      this.el.querySelector('.bm-dest').textContent = `Going to: ${dest.label}`;
    } else this.el.querySelector('.bm-dest').textContent = '';
    const me = this.state.me;
    if (me) {
      const [x, y] = this.toScreen(me.x, me.z);
      g.save();
      g.translate(x, y);
      g.rotate(-me.ry + Math.PI);
      g.beginPath();
      g.moveTo(0, -11);
      g.lineTo(8, 8);
      g.lineTo(0, 3);
      g.lineTo(-8, 8);
      g.closePath();
      g.fillStyle = '#ffd27a';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#0b1226';
      g.stroke();
      g.restore();
      // out on the frozen sea: how far (lane Q)
      if (me.out > 30) {
        const label = `you: ${me.out < 1000 ? `${Math.round(me.out / 10) * 10} m` : `${(me.out / 1000).toFixed(1)} km`} out on the ice`;
        g.font = '900 13px Nunito, sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(11,18,38,0.85)';
        g.strokeText(label, x, y + 26);
        g.fillStyle = '#9fd8ff';
        g.fillText(label, x, y + 26);
      }
    }
  }

  dot(wx, wz, color, r, label) {
    const g = this.g;
    const [x, y] = this.toScreen(wx, wz);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#0b1226';
    g.stroke();
    if (label) {
      g.font = '800 11px Nunito, sans-serif';
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(11,18,38,0.85)';
      g.strokeText(label, x, y - 13);
      g.fillStyle = '#fff';
      g.fillText(label, x, y - 13);
    }
  }
}

// The Wilds, drawn (R8; the server runs them: server/src/town.js, the rules are shared/wilds.js): the Grumble Gang's
// tent camps, the wolf dens in the Pine Woods, the rogue snowmen's fields, the rogue yeti's cave; the wolves
// themselves (built in code, legs swinging as they trot); loot bags and camp chests to search; dizzy stars over
// anything that's beaten; snowballs flying at you; and the Warmth meter (your health out here).
// Bandits and the rogue yeti are yetis (game/remotes.js), rogue snowmen are snowmen (world/snowmen.js).
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { Batcher, M, textTexture } from './world.js';
import { mat } from './palette.js';
import { BANDIT_CAMPS, WOLF_DENS, ROGUE_FIELDS, BRUTE_CAVE, CAVE_FACING, WARM_MAX } from '../../../shared/wilds.js';
import { seatsOf } from '../../../shared/camps.js';

const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));

export class Wilds {
  constructor(scene, groundAt, ui) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.spots = []; // { group, x, z }: shown only when near (main.js)
    this.colliders = [];
    this.glows = [];
    this.wolves = new Map();
    this.bags = new Map();
    this.shots = [];
    this.t = 0;
    this.buildPlaces();
    // dizzy stars: a little ring of them, one set per beaten foe (pooled)
    this.starTex = textTexture('★', { size: 200, w: 256, h: 256, fg: '#ffd27a', bg: 'rgba(0,0,0,0)' });
    this.stars = [];
    // the Warmth meter
    this.el = document.createElement('div');
    this.el.className = 'warmth';
    this.el.innerHTML = '<span>Warmth</span><i><u></u></i>';
    this.el.style.display = 'none';
    ui.appendChild(this.el);
    this.warmth = WARM_MAX;
  }

  place(x, z, build) {
    const B = new Batcher(0.025);
    const y = this.groundAt(x, z);
    build(B, M(x, y, z), y);
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    applyToon(g);
    this.scene.add(g);
    this.spots.push({ group: g, x, z });
    return g;
  }

  buildPlaces() {
    // the Grumble Gang's camps: dark tents round a fire, a banner, crates and the chest
    BANDIT_CAMPS.forEach(([cx, cz], ci) => {
      const g = this.place(cx, cz, (B, base, y) => {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          B.add(new THREE.DodecahedronGeometry(0.22), 'RockDark', at(base, Math.cos(a) * 0.85, 0.12, Math.sin(a) * 0.85, a));
        }
        for (const r of [0.4, -0.4]) B.add(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6), 'WoodDark', at(base, 0, 0.15, 0, r, 1, 1, 1, Math.PI / 2));
        this.colliders.push({ type: 'c', x: cx, z: cz, r: 1.0, crown: 1.0, tall: 1.2 });
        // logs round the fire, where the gang lounge (the flames themselves: game/campfires.js)
        for (const s of seatsOf({ x: 0, z: 0 })) {
          B.add(new THREE.CylinderGeometry(0.26, 0.26, 1.7, 8), 'WoodDark', at(base, s.x, 0.26, s.z, -s.a, 1, 1, 1, 0, Math.PI / 2));
          this.colliders.push({ type: 'c', x: cx + s.x, z: cz + s.z, r: 0.6 });
        }
        for (let k = 0; k < 3; k++) {
          const a = 0.6 + (k * Math.PI * 2) / 3 + ci;
          const tx = Math.cos(a) * 7;
          const tz = Math.sin(a) * 7;
          const tb = at(base, tx, 0, tz, Math.atan2(-tx, -tz));
          for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(0.06, 2.4, 2.8), 'RockDark', at(tb, s * 0.8, 1.0, 0, 0, 1, 1, 1, 0, s * 0.6));
          B.add(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 6), 'WoodDark', at(tb, 0, 2.0, 0, 0, 1, 1, 1, Math.PI / 2));
          this.colliders.push({ type: 'c', x: cx + tx, z: cz + tz, r: 1.7, crown: 1.8, tall: 2.3 });
        }
        // the chest (opens when the camp is cleared), crates, and the banner
        B.add(new THREE.BoxGeometry(1.2, 0.7, 0.8), 'Wood', at(base, 3, 0.35, -2.5));
        B.add(new THREE.BoxGeometry(1.26, 0.12, 0.86), 'Gold', at(base, 3, 0.55, -2.5));
        for (const [x, z] of [[-3, 3], [-3.8, 2.2]]) B.add(new THREE.BoxGeometry(0.9, 0.9, 0.9), 'WoodDark', at(base, x, 0.45, z, 0.3));
        B.add(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), 'WoodDark', at(base, -2.5, 2.1, -3));
        B.add(new THREE.BoxGeometry(1.6, 1.0, 0.04), 'Red', at(base, -1.65, 3.4, -3));
      });
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture([{ text: 'GRUMBLE', size: 90, y: 70 }, { text: 'GANG', size: 110, y: 180 }], { w: 512, h: 256, bg: '#7a1f1a' }) }));
      banner.position.set(cx - 1.65, this.groundAt(cx, cz) + 3.4, cz - 2.97);
      banner.userData.outline = 0;
      g.add(banner);
    });
    // wolf dens: a heap of boulders with a dark mouth
    WOLF_DENS.forEach(([x, z]) => {
      this.place(x, z, (B, base) => {
        for (const [ox, oz, s] of [[-2, -1, 1.8], [2, -1.2, 1.6], [0, -2.4, 2.2], [-3.2, 0.6, 1.1], [3, 0.8, 1.2]]) B.add(new THREE.DodecahedronGeometry(s), 'Rock', at(base, ox, s * 0.6, oz, ox + oz, 1, 0.8, 1));
        B.add(new THREE.CircleGeometry(1.2, 14, 0, Math.PI), 'Ink', at(base, 0, 0, -0.5));
        B.add(new THREE.DodecahedronGeometry(1.6), 'Snow', at(base, 0, 2.6, -2.2, 0, 1, 0.35, 1));
        this.colliders.push({ type: 'c', x, z: z - 1.6, r: 2.8, crown: 3, tall: 3.5 });
      });
    });
    // the rogue snowmen's fields: lumpy snow and a battered sign
    ROGUE_FIELDS.forEach(([x, z]) => {
      const g = this.place(x, z, (B, base) => {
        for (let k = 0; k < 7; k++) {
          const a = k * 0.9;
          B.add(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(base, Math.cos(a) * (5 + k), 0, Math.sin(a) * (5 + k), a, 1.6, 0.6, 1.2));
        }
        B.add(new THREE.BoxGeometry(0.12, 2, 0.12), 'WoodDark', at(base, 0, 1, 0, 0, 1, 1, 1, 0, 0.15));
        B.add(new THREE.BoxGeometry(1.6, 0.6, 0.06), 'Wood', at(base, 0.1, 1.9, 0, 0, 1, 1, 1, 0, -0.12));
      });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.5), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture('KEEP OUT', { size: 110, w: 512, h: 160 }) }));
      s.position.set(x + 0.1, this.groundAt(x, z) + 1.9, z + 0.04);
      s.rotation.z = -0.12;
      s.userData.outline = 0;
      g.add(s);
    });
    // the rogue yeti's cave: dug into the mountain's east hillside. A rock arch at the back of its shelf, where the slope
    // rises behind it; a dark tunnel runs on into the hill; the mouth looks down the hill (shared/wilds.js CAVE_FACING)
    BRUTE_CAVE.forEach(([x, z]) => {
      this.place(x, z, (B, base0) => {
        const base = base0.clone().multiply(M(0, 0, 0, CAVE_FACING));
        for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(2, 5, 2.4), 'RockDark', at(base, s * 3, 2.5, -4.5, s * 0.2));
        B.add(new THREE.BoxGeometry(8.5, 1.8, 2.8), 'RockDark', at(base, 0, 5.6, -4.5));
        B.add(new THREE.BoxGeometry(4, 4.8, 5), 'Ink', at(base, 0, 2.4, -8)); // the tunnel's throat, on into the slope
        B.add(new THREE.BoxGeometry(9, 0.6, 3.2), 'Snow', at(base, 0, 6.7, -4.5));
        // boulders half-buried round the mouth
        for (const [ox, oz, r] of [[-5.2, -3, 1.3], [5.4, -3.4, 1.5], [-6.5, -0.5, 0.9], [6.2, 0.2, 1]]) B.add(new THREE.DodecahedronGeometry(r), 'Rock', at(base, ox, r * 0.35, oz, ox + oz));
        for (const s of [-1, 1]) {
          const p = new THREE.Vector3(s * 3, 0, -4.5).applyMatrix4(base);
          this.colliders.push({ type: 'c', x: p.x, z: p.z, r: 1.4, crown: 1.6, tall: 6 });
        }
      });
    });
  }

  // ---- wolves: built in code; their legs swing as they go
  wolfModel() {
    const g = new THREE.Group();
    const add = (geo, name, x, y, z, parent = g) => {
      const m = new THREE.Mesh(geo, mat(name));
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    add(new THREE.SphereGeometry(1, 12, 9).scale(0.42, 0.38, 0.85), 'Rock', 0, 0.85, 0);
    add(new THREE.SphereGeometry(1, 10, 8).scale(0.34, 0.2, 0.6), 'Frost', 0, 0.68, 0.05);
    const head = new THREE.Group();
    head.position.set(0, 1.12, 0.8);
    g.add(head);
    add(new THREE.SphereGeometry(0.3, 12, 9), 'Rock', 0, 0, 0, head);
    add(new THREE.ConeGeometry(0.15, 0.42, 8).rotateX(Math.PI / 2), 'Rock', 0, -0.06, 0.32, head);
    add(new THREE.SphereGeometry(0.06, 6, 5), 'Ink', 0, -0.04, 0.53, head);
    for (const s of [-1, 1]) {
      add(new THREE.ConeGeometry(0.09, 0.24, 6), 'Rock', s * 0.15, 0.25, -0.05, head);
      add(new THREE.SphereGeometry(0.04, 6, 4), 'EmitWarm', s * 0.12, 0.08, 0.22, head);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 1.0, -0.8);
    g.add(tail);
    add(new THREE.ConeGeometry(0.12, 0.7, 8).rotateX(-Math.PI / 2 - 0.5), 'Rock', 0, 0, -0.3, tail);
    const legs = [];
    for (const [x, z] of [[-0.22, 0.45], [0.22, 0.45], [-0.22, -0.5], [0.22, -0.5]]) {
      const hip = new THREE.Group();
      hip.position.set(x, 0.72, z);
      g.add(hip);
      add(new THREE.CylinderGeometry(0.07, 0.06, 0.72, 6), 'Rock', 0, -0.36, 0, hip);
      legs.push(hip);
    }
    g.userData.outline = 0.025;
    applyToon(g);
    g.traverse((o) => o.isMesh && (o.castShadow = true));
    return { root: g, head, tail, legs };
  }

  addWolf({ id, x, z, ry, a }) {
    if (this.wolves.has(id)) return;
    const w = this.wolfModel();
    w.root.position.set(x, this.groundAt(x, z), z);
    w.root.rotation.y = ry;
    this.scene.add(w.root);
    this.wolves.set(id, { ...w, id, buf: [], a, phase: Math.random() * 6, col: { type: 'c', x, z, r: 0.6 } });
  }

  // positions from the server's snapshots (the ids that are wolves)
  snapshot(list, now) {
    for (const [id, x, z, ry, a] of list) {
      const w = this.wolves.get(id);
      if (!w) continue;
      w.buf.push({ t: now, x, z, ry, a });
      if (w.buf.length > 8) w.buf.shift();
    }
  }

  // ---- loot bags (and a cleared camp's chest): [id, x, z, kind]
  addBag([id, x, z, kind]) {
    if (this.bags.has(id)) return;
    const g = new THREE.Group();
    if (kind === 'chest') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), mat('Wood'));
      box.position.y = 0.35;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 0.86), mat('Gold'));
      lid.position.set(0, 0.8, -0.3);
      lid.rotation.x = -0.9; // open
      g.add(box, lid);
    } else {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 9).scale(1, 0.85, 1), mat('Wood'));
      sack.position.y = 0.36;
      const tie = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 8), mat('WoodDark'));
      tie.position.y = 0.8;
      g.add(sack, tie);
    }
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), mat('EmitWarm'));
    glow.position.y = 1.25;
    g.add(glow);
    g.userData.outline = 0.02;
    applyToon(g);
    g.position.set(x, this.groundAt(x, z), z);
    this.scene.add(g);
    this.bags.set(id, { id, x, z, kind, group: g, glow });
  }

  removeBag(id) {
    const b = this.bags.get(id);
    if (!b) return;
    this.scene.remove(b.group);
    this.bags.delete(id);
  }

  bagNear(p, range = 2.2) {
    let best = null;
    for (const b of this.bags.values()) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < range && (!best || d < best.d)) best = { ...b, d };
    }
    return best;
  }

  // a snowball thrown at someone: it flies from a to b (and puffs if it hits)
  shoot(a, b, hit, puffs) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat('Snowball'));
    this.scene.add(ball);
    this.shots.push({ ball, a: a.clone(), b: b.clone(), t: 0, hit, puffs });
  }

  // the Warmth meter: shown out in the cold, or when you're not fully warm
  setWarmth(w, outside) {
    this.warmth = w;
    const show = outside || w < WARM_MAX;
    if ((this.el.style.display !== 'none') !== show) this.el.style.display = show ? '' : 'none';
    const pct = `${Math.round((w / WARM_MAX) * 100)}%`;
    if (this.el.dataset.w !== pct) {
      this.el.dataset.w = pct;
      this.el.querySelector('u').style.width = pct;
      this.el.classList.toggle('low', w < 35);
    }
  }

  // Toasty (a golden marshmallow): shown on the meter while it lasts
  toasty(ms) {
    clearTimeout(this.toastyT);
    this.el.classList.add('toasty');
    this.el.querySelector('span').textContent = 'Warmth · Toasty';
    this.toastyT = setTimeout(() => {
      this.el.classList.remove('toasty');
      this.el.querySelector('span').textContent = 'Warmth';
    }, ms);
  }

  // dizzy: stars circling over these positions
  dizzy(positions) {
    while (this.stars.length < positions.length * 3) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, transparent: true, depthWrite: false }));
      s.scale.setScalar(0.4);
      this.scene.add(s);
      this.stars.push(s);
    }
    this.stars.forEach((s, i) => {
      const p = positions[Math.floor(i / 3)];
      s.visible = !!p;
      if (!p) return;
      const a = this.t * 5 + (i % 3) * 2.1;
      s.position.set(p.x + Math.cos(a) * 0.5, p.y + 0.2 * Math.sin(this.t * 3), p.z + Math.sin(a) * 0.5);
    });
  }

  update(dt, camPos) {
    this.t += dt;
    for (const s of this.spots) {
      const show = Math.hypot(s.x - camPos.x, s.z - camPos.z) < 190;
      if (s.group.visible !== show) s.group.visible = show;
    }
    const rt = performance.now() - 130;
    for (const w of this.wolves.values()) {
      const b = w.buf;
      if (!b.length) continue;
      let s0 = b[0];
      let s1 = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) {
        if (b[i].t <= rt && b[i + 1].t >= rt) {
          s0 = b[i];
          s1 = b[i + 1];
          break;
        }
      }
      const k = s1.t > s0.t ? Math.min(1, Math.max(0, (rt - s0.t) / (s1.t - s0.t))) : 1;
      const x = s0.x + (s1.x - s0.x) * k;
      const z = s0.z + (s1.z - s0.z) * k;
      const moved = Math.hypot(x - w.root.position.x, z - w.root.position.z) / Math.max(dt, 1e-3);
      w.root.position.set(x, this.groundAt(x, z), z);
      let d = s1.ry - w.root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      w.root.rotation.y += d * Math.min(1, dt * 8);
      w.col.x = x;
      w.col.z = z;
      const gone = s1.a === 'gone';
      const near = Math.hypot(x - camPos.x, z - camPos.z) < 90;
      w.root.visible = !gone && near;
      w.col.r = gone ? 0 : 0.6;
      w.dizzy = s1.a === 'dizzy';
      if (!w.root.visible) continue;
      // legs swing with speed; a bite lunges the head; dizzy, it flops over
      w.phase += dt * (2 + moved * 1.6);
      const swing = Math.min(0.8, moved * 0.12);
      w.legs.forEach((l, i) => (l.rotation.x = Math.sin(w.phase + (i === 0 || i === 3 ? 0 : Math.PI)) * swing));
      w.head.position.z = 0.8 + (s1.a === 'hit' ? Math.max(0, Math.sin(this.t * 14)) * 0.25 : 0);
      w.tail.rotation.y = Math.sin(this.t * (s1.a === 'idle' ? 3 : 8)) * 0.4;
      w.root.rotation.z += ((w.dizzy ? Math.PI / 2 : 0) - w.root.rotation.z) * Math.min(1, dt * 6);
    }
    for (const b of this.bags.values()) {
      b.group.position.y = this.groundAt(b.x, b.z) + Math.abs(Math.sin(this.t * 2 + b.id)) * 0.08;
      b.glow.scale.setScalar(0.8 + Math.sin(this.t * 5 + b.id) * 0.25);
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt / 0.4;
      const k = Math.min(1, s.t);
      s.ball.position.lerpVectors(s.a, s.b, k);
      s.ball.position.y += Math.sin(k * Math.PI) * 1.2;
      if (k >= 1) {
        this.scene.remove(s.ball);
        if (s.hit) s.puffs?.emit(s.b.x, s.b.y, s.b.z, 10, { vy: 1.5, spread: 1.4, size: 0.4, life: 0.5 });
        this.shots.splice(i, 1);
      }
    }
  }

  // wolves you bump into
  bodies() {
    return [...this.wolves.values()].map((w) => w.col);
  }

  wolfPos(id) {
    return this.wolves.get(id)?.root.position ?? null;
  }
}
export const WILDS_SPOTS = [...BANDIT_CAMPS, ...WOLF_DENS, ...ROGUE_FIELDS, ...BRUTE_CAVE];

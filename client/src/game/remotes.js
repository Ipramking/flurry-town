// Other players and bots: interpolated movement (rendered ~130 ms behind the server), animations,
// distance-based detail (near: everything, mid: no fur teeth/ink outlines, far: hidden), name tags, chat bubbles.
import * as THREE from 'three';
import { makeYeti, dress, Animator } from './yeti.js';
import { tintFur, applyToon } from '../toon.js';
import { gearModel } from './board.js';
import { wingModel } from './glider.js';
import { fishModel } from './fish.js';
import { standDrop } from './player.js';

const SEATED_ANIMS = new Set(['ride', 'rideidle', 'sled', 'sledidle', 'mount', 'dismount', 'sitdown', 'standup', 'sit', 'chair', 'chairsit', 'chairup']);
import { mat } from './palette.js';

const NEAR = 14;
const NEAR_MAX = 3; // only the closest few get full detail (fur teeth, every ink line, shadows)
const FAR = 32;
const DRAW_MAX = 16; // crowd cap: beyond the nearest 16, yetis are hidden (and skip animation)
const TAG_MAX = 10;
const DELAY = 130;
const DETAIL_PARTS = new Set(['Yeti_Detail', 'Yeti_FurTorso', 'Yeti_Torso_Fur']); // the shag on the back

// which exported part ("Yeti_Main", "Yeti_Detail", "Acc_Halo"...) an object belongs to
function partOf(o) {
  for (let p = o; p; p = p.parent) if (/^(Yeti_|Acc_)/.test(p.name)) return p.name.replace(/_\d+$/, '');
  return '';
}
const v = new THREE.Vector3();

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Tags {
  constructor(ui) {
    this.layer = document.createElement('div');
    this.layer.className = 'tags';
    ui.appendChild(this.layer);
  }

  make(name, { bot = false, me = false } = {}) {
    const el = document.createElement('div');
    el.className = `ntag${bot ? ' bot' : ''}${me ? ' me' : ''}`;
    el.innerHTML = '<div class="bubble"></div><div class="nm"></div>';
    el.querySelector('.nm').textContent = name;
    this.layer.appendChild(el);
    return { el, bubble: el.querySelector('.bubble'), until: 0 };
  }

  say(tag, text, now) {
    tag.bubble.textContent = text;
    tag.until = now + 5500;
    tag.el.classList.add('talking');
  }

  place(tag, pos, camera, now, w, h, maxDist = 32) {
    if (tag.until && now > tag.until) {
      tag.until = 0;
      tag.el.classList.remove('talking');
    }
    const d = camera.position.distanceTo(pos);
    v.set(pos.x, pos.y + 2.55, pos.z).project(camera);
    if (v.z > 1 || d > maxDist) {
      tag.el.style.display = 'none';
      return;
    }
    tag.el.style.display = '';
    tag.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
    tag.el.style.opacity = String(Math.min(1, (maxDist - d) / 8));
  }
}

export class Remotes {
  constructor(scene, gltf, tags) {
    this.groundAt = () => 0; // the open world's height map (main.js)
    this.scene = scene;
    this.gltf = gltf;
    this.tags = tags;
    this.map = new Map();
  }

  // foe: one of the Wilds' (a bandit, the rogue yeti): a red tag, bigger if scale says, gone when beaten
  add({ id, name, fur, acc = [], bot = false, npc = null, role = '', foe = null, scale = 1 }) {
    if (this.map.has(id)) return;
    const yeti = makeYeti(this.gltf, { fur, acc });
    if (scale !== 1) yeti.root.scale.setScalar(scale);
    this.scene.add(yeti.root);
    const anim = new Animator(yeti);
    anim.to('idle', { fade: 0 });
    // mid distance keeps the body silhouette ink (hull of the main Fur) and drops everything finer
    const detail = [];
    yeti.root.traverse((o) => {
      if (!o.isMesh) return;
      const part = partOf(o);
      const isHull = o.name.endsWith('_ink');
      const keepHull = isHull && (part === 'Yeti_Main' || part === 'Yeti_Fur') && o.parent?.material?.name === 'Fur';
      if (DETAIL_PARTS.has(part) || (isHull && !keepHull)) detail.push(o);
    });
    const tag = this.tags.make(npc ? `${name} · ${role}` : name, { bot });
    if (foe) tag.el.classList.add(['officer', 'patrolmobile', 'ploughcop'].includes(foe) ? 'patrol' : 'foe'); // (the Snow Patrol in blue: lane D)
    this.map.set(id, { id, name, bot, npc, acc, yeti, anim, detail, tag, buf: [], lod: 'near', foe, body: { type: 'c', x: 0, z: 0, r: 0.5 * scale } });
  }

  // someone's stars over their head (lane D)
  stars(id, n) {
    const r = this.map.get(id);
    if (!r) return;
    let s = r.tag.el.querySelector('.stars');
    if (!s) {
      s = document.createElement('div');
      s.className = 'stars';
      r.tag.el.prepend(s);
    }
    s.textContent = n > 0 ? '❄'.repeat(n) : '';
  }

  remove(id) {
    const r = this.map.get(id);
    if (!r) return;
    this.scene.remove(r.yeti.root);
    r.yeti.root.traverse((o) => o.isMesh && o.name.endsWith('_ink') && o.geometry.dispose());
    r.tag.el.remove();
    this.map.delete(id);
  }

  clear() {
    for (const id of [...this.map.keys()]) this.remove(id);
  }

  look(id, fur, acc) {
    const r = this.map.get(id);
    if (!r) return;
    tintFur(r.yeti.root, `#${fur}`);
    r.acc = acc;
    dress(r.yeti.root, acc);
  }

  snapshot(list, now) {
    for (const [id, x, z, ry, a, g, y] of list) {
      const r = this.map.get(id);
      if (!r) continue;
      r.buf.push({ t: now, x, z, ry, a, g, y }); // y: only while they glide (lane L4)
      if (r.buf.length > 8) r.buf.shift();
    }
  }

  chat(id, text, now) {
    const r = this.map.get(id);
    if (r) this.tags.say(r.tag, text, now);
    return !!r;
  }

  // the closest yeti townsfolk (NPC) within range of a point
  nearNpc(pos, range) {
    let best = null;
    for (const r of this.map.values()) {
      if (!r.npc) continue;
      const p = r.yeti.root.position;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d <= range && (!best || d < best.d)) best = { id: r.id, npc: r.npc, name: r.name, pos: p, d };
    }
    return best;
  }

  byNpc(key) {
    for (const r of this.map.values()) if (r.npc === key) return { id: r.id, npc: r.npc, name: r.name, pos: r.yeti.root.position };
    return null;
  }

  pos(id) {
    return this.map.get(id)?.yeti.root.position ?? null;
  }

  setLod(r, lod) {
    r.lod = lod;
    r.yeti.root.visible = lod !== 'far';
    for (const o of r.detail) o.visible = lod === 'near';
    if (lod === 'near') dress(r.yeti.root, r.acc); // restores torso fur unless a jersey covers it
    r.yeti.root.traverse((o) => {
      if (o.isMesh && !o.name.endsWith('_ink')) o.castShadow = lod === 'near';
    });
  }

  update(dt, camera, now, w, h) {
    const rt = now - DELAY;
    // every 250 ms pick who gets full detail: the closest NEAR_MAX within NEAR metres
    if (!this.lodAt || now - this.lodAt > 250) {
      this.lodAt = now;
      const byDist = [...this.map.values()].map((r) => [r, camera.position.distanceTo(r.yeti.root.position)]).sort((a, b) => a[1] - b[1]);
      byDist.forEach(([r, d], i) => {
        const lod = d < NEAR && i < NEAR_MAX ? 'near' : d < FAR && i < DRAW_MAX ? 'mid' : 'far';
        if (lod !== r.lod) this.setLod(r, lod);
        r.tagged = i < TAG_MAX && lod !== 'far';
      });
    }
    for (const r of this.map.values()) {
      const b = r.buf;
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
      const root = r.yeti.root;
      const rx = s0.x + (s1.x - s0.x) * k;
      const rz = s0.z + (s1.z - s0.z) * k;
      // (on foot only: riders sit on their vehicle, boarders stand on their board)
      const onFoot = r.lod === 'near' && !r.gearKind && !SEATED_ANIMS.has(s1.a);
      root.position.set(rx, this.groundAt(rx, rz) - (onFoot ? standDrop(this.groundAt, rx, rz) : 0), rz);
      root.rotation.y = lerpAngle(s0.ry, s1.ry, k);
      if (s1.a === 'glide' && s1.y != null) root.position.y = (s0.y ?? s1.y) + (s1.y - (s0.y ?? s1.y)) * k; // up in the air
      else if (s1.g === 'fish') root.position.y += 0.55; // sat on the ski fish's back
      const speed = s1.t > s0.t ? Math.hypot(s1.x - s0.x, s1.z - s0.z) / ((s1.t - s0.t) / 1000) : 0;
      if (s1.a === 'walk') r.anim.to('walk', { timeScale: Math.max(0.5, speed / 2) });
      else if (s1.a === 'run') r.anim.to('run', { timeScale: Math.max(0.66, speed / 5) });
      else if (r.foe && (s1.a === 'dizzy' || s1.a === 'gone')) r.anim.to('hit', { once: true });
      else if (s1.a !== 'inside') r.anim.to(s1.a, { once: ['jump', 'throw', 'mount', 'dismount', 'sitdown', 'standup', 'chairsit', 'chairup', 'pickup', 'shove'].includes(s1.a) });
      r.inside = s1.a === 'inside' || (r.foe && s1.a === 'gone'); // in an igloo (or puffed into snow): not out here
      r.dizzy = !!r.foe && s1.a === 'dizzy';
      // on the slopes: their board (or skis) under their feet
      if ((s1.g ?? null) !== (r.gearKind ?? null)) {
        if (r.gearMesh) root.remove(r.gearMesh);
        r.gearMesh = s1.g === 'glider' ? wingModel('Teal') : s1.g === 'fish' ? fishModel() : s1.g ? gearModel({ kind: s1.g, color: 'Wood' }, mat) : null;
        if (s1.g === 'fish') {
          // on the ski fish's back, lying forward like a bobsled under them
          r.gearMesh.children[0].rotation.x = 1.25;
          r.gearMesh.position.set(0, -0.55, 0.2);
        }
        if (r.gearMesh) {
          applyToon(r.gearMesh);
          root.add(r.gearMesh);
        }
        r.gearKind = s1.g ?? null;
      }

      // someone walking right past the camera would fill the screen: hide them while they're that close
      const dc = Math.hypot(camera.position.x - root.position.x, camera.position.y - root.position.y - 1, camera.position.z - root.position.z);
      const show = r.lod !== 'far' && dc > 1.5 && !r.inside;
      if (root.visible !== show) root.visible = show;
      if (r.lod !== 'far') r.yeti.mixer.update(dt);
      if ((r.tagged || r.tag.until) && !r.inside) this.tags.place(r.tag, root.position, camera, now, w, h, 26);
      else r.tag.el.style.display = 'none';
    }
  }

  // the other yetis as round bodies, so the local player bumps into them instead of walking through
  bodies() {
    const out = (this._bodies ??= []);
    out.length = 0;
    for (const r of this.map.values()) {
      if (r.lod === 'far' || r.inside) continue;
      r.body.x = r.yeti.root.position.x;
      r.body.z = r.yeti.root.position.z;
      out.push(r.body);
    }
    return out;
  }

  get count() {
    return this.map.size;
  }

  get players() {
    let n = 0;
    for (const r of this.map.values()) if (!r.bot) n++;
    return n;
  }
}

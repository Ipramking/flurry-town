// Inside an igloo (Phase 2): press E at a door and you're in a warm round room with your own yeti to walk about:
// ice-block walls, a rug, a stove with a fire, a lantern, a window, and furniture to suit whose igloo it is
// (the townsfolk's homes, Mochi's bakery, the Coding HQ's desks and screens, a bare plot with a for-sale board, a
// shop with a counter). A room camera frames you; E at the doorway takes you back out. Works like the mini-games:
// its own scene, drawn instead of the town while you're in.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { makeYeti } from './yeti.js';
import { Player } from './player.js';
import { M, textTexture } from './world.js';
import { mat } from './palette.js';

const R = 4.3; // the room's radius (in its own units: the whole room is then scaled up by S)
const H = 3.95; // its height
const DOOR_Z = R - 0.25; // the doorway, on the +z wall
// yeti-sized: the room is built at a human scale and scaled up, so a 2.3 m yeti and its furniture fit (bigger
// inside than out, as igloos in games are)
const S = 1.5;
const ROAM = (R - 0.75) * S; // how far from the middle you can walk (m)
const DOOR = DOOR_Z * S; // the doorway (m)
const TAU = Math.PI * 2;

function flipped(g) {
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

const add = (group, geo, name, matrix, outline = 0.012) => {
  const m = new THREE.Mesh(geo, mat(name));
  if (matrix) m.applyMatrix4(matrix);
  m.userData.outline = outline;
  m.castShadow = false;
  m.receiveShadow = true;
  group.add(m);
  return m;
};

function sign(group, text, matrix, w = 2.2, h = 0.55, opts = {}) {
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(text, { size: 100, ...opts }) }));
  s.applyMatrix4(matrix);
  s.userData.outline = 0;
  group.add(s);
}

// the shell every igloo shares: walls, floor, joints, doorway, window, lantern
function shell(g, colliders) {
  add(g, flipped(new THREE.SphereGeometry(R, 32, 12, 0, TAU, 0, Math.PI / 2)).scale(1, H / R, 1), 'Snow', null, 0);
  add(g, new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2), 'SnowShade', M(0, 0.01, 0), 0);
  for (const f of [0.25, 0.5, 0.72, 0.88]) {
    const h = f * H;
    const r = R * Math.sqrt(1 - f * f) - 0.02;
    add(g, new THREE.TorusGeometry(r, 0.035, 3, 48), 'Frost', M(0, h, 0, 0, 1, 1, 1, Math.PI / 2), 0);
  }
  // the doorway out: a dark arch with a rim
  add(g, new THREE.CircleGeometry(0.95, 20, 0, Math.PI).scale(1, 2.3, 1), 'Ink', M(0, 0, DOOR_Z - 0.05, Math.PI), 0);
  add(g, new THREE.TorusGeometry(0.98, 0.08, 6, 20, Math.PI).scale(1, 2.3, 1), 'SnowShade', M(0, 0, DOOR_Z - 0.08, Math.PI));
  // a round window glowing with the light outside
  const wa = -1.1;
  const wx = Math.sin(wa) * (R - 0.35);
  const wz = Math.cos(wa) * (R - 0.35);
  add(g, new THREE.CircleGeometry(0.5, 20), 'EmitWindow', M(wx, 1.8, wz, wa + Math.PI), 0);
  add(g, new THREE.TorusGeometry(0.52, 0.07, 5, 20), 'WoodDark', M(wx, 1.8, wz - 0.01, wa + Math.PI));
  // a lantern hanging from the top
  add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4), 'Ink', M(0, H - 0.45, 0), 0);
  add(g, new THREE.SphereGeometry(0.2, 12, 8), 'EmitWarm', M(0, H - 1.0, 0), 0);
  add(g, new THREE.ConeGeometry(0.25, 0.18, 8), 'RockDark', M(0, H - 0.84, 0));
  colliders.length = 0;
}

function stove(g, colliders, x, z, ry) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(1.1, 0.9, 0.8), 'RockDark', at(0, 0.45, 0));
  add(g, new THREE.BoxGeometry(0.6, 0.4, 0.05), 'EmitWarm', at(0, 0.45, 0.41), 0);
  add(g, new THREE.CylinderGeometry(0.12, 0.12, H, 8), 'RockDark', at(0, 0.9 + H / 2 - 0.5, -0.15));
  colliders.push({ type: 'c', x, z, r: 0.75 });
}

function rug(g, color = 'Red') {
  add(g, new THREE.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2), color, M(0, 0.02, 0.2), 0);
  add(g, new THREE.RingGeometry(1.2, 1.32, 32).rotateX(-Math.PI / 2), 'Gold', M(0, 0.025, 0.2), 0);
}

function bed(g, colliders, x, z, ry, blanket = 'Teal') {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  add(g, new THREE.BoxGeometry(2.3, 0.35, 1.3), 'Wood', at(0, 0.18, 0));
  add(g, new THREE.BoxGeometry(2.0, 0.22, 1.22), blanket, at(0.12, 0.45, 0));
  add(g, new THREE.BoxGeometry(0.5, 0.2, 0.9), 'Snow', at(-0.85, 0.5, 0));
  colliders.push({ type: 'b', x, z, hw: 1.2, hd: 0.7, ry });
}

function table(g, colliders, x, z, extras) {
  add(g, new THREE.CylinderGeometry(0.7, 0.7, 0.08, 20), 'Wood', M(x, 0.8, z));
  add(g, new THREE.CylinderGeometry(0.1, 0.16, 0.8, 8), 'WoodDark', M(x, 0.4, z));
  for (const a of [0.6, 2.6]) add(g, new THREE.CylinderGeometry(0.25, 0.22, 0.5, 10), 'Wood', M(x + Math.cos(a) * 1.0, 0.25, z + Math.sin(a) * 1.0));
  extras?.(x, z);
  colliders.push({ type: 'c', x, z, r: 0.8 });
}

function shelf(g, colliders, x, z, ry, items = ['Ice', 'Orange', 'Lime', 'Pink']) {
  const b = M(x, 0, z, ry);
  const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
  for (const y of [0.6, 1.25]) add(g, new THREE.BoxGeometry(1.6, 0.08, 0.4), 'WoodDark', at(0, y, 0));
  for (const s of [-0.78, 0.78]) add(g, new THREE.BoxGeometry(0.08, 1.4, 0.4), 'WoodDark', at(s, 0.7, 0));
  items.forEach((c, i) => add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.25, 10), c, at(-0.55 + (i % 4) * 0.36, i < 4 ? 0.77 : 1.42, 0)));
  colliders.push({ type: 'b', x, z, hw: 0.85, hd: 0.3, ry });
}

// whose igloo, and what's in it
const ROOMS = {
  home(g, c, spec) {
    rug(g, spec.rug ?? 'Red');
    stove(g, c, -2.6, -1.7, 0.95);
    bed(g, c, 2.1, -1.9, -0.55, spec.blanket);
    table(g, c, -0.9, 1.4);
    shelf(g, c, 0.4, -3.4, 0);
  },
  bakery(g, c) {
    rug(g, 'Orange');
    stove(g, c, -2.6, -1.7, 0.95);
    stove(g, c, -1.1, -3.3, 0.3);
    table(g, c, 0.8, 0.2, (x, z) => {
      for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.13, 10, 8).scale(1, 0.7, 1), 'Orange', M(x + Math.cos(i) * 0.4, 0.9, z + Math.sin(i) * 0.4));
    });
    bed(g, c, 2.3, -1.6, -0.6, 'Pink');
  },
  hq(g, c) {
    rug(g, 'Cyan');
    for (const [x, z, ry] of [[-2.2, -1.9, 0.85], [0, -3.1, 0], [2.2, -1.9, -0.85]]) {
      const b = M(x, 0, z, ry);
      const at = (px, py, pz) => b.clone().multiply(M(px, py, pz));
      add(g, new THREE.BoxGeometry(1.5, 0.08, 0.7), 'Wood', at(0, 0.78, 0));
      for (const s of [-0.65, 0.65]) add(g, new THREE.BoxGeometry(0.08, 0.78, 0.6), 'WoodDark', at(s, 0.39, 0));
      add(g, new THREE.BoxGeometry(0.9, 0.55, 0.06), 'Ink', at(0, 1.18, -0.2));
      add(g, new THREE.PlaneGeometry(0.8, 0.45), 'EmitCyan', at(0, 1.18, -0.165), 0);
      c.push({ type: 'b', x, z, hw: 0.8, hd: 0.4, ry });
    }
    stove(g, c, -1.4, 2.4, 2.4);
  },
  plot(g, c, spec) {
    sign(g, [{ text: `Plot ${spec.id}`, size: 120, y: 80 }, { text: 'empty, and for sale soon', size: 64, y: 190, color: '#ffd27a' }], M(0, 1.6, -R + 0.45), 2.6, 1.0, { w: 1024, h: 300, bg: '#24324f' });
    add(g, new THREE.BoxGeometry(0.12, 1.2, 0.12), 'WoodDark', M(0, 0.6, -R + 0.5));
  },
  shop(g, c, spec) {
    rug(g, 'Purple');
    add(g, new THREE.BoxGeometry(3.0, 1.0, 0.8), 'Wood', M(0, 0.5, -1.6));
    add(g, new THREE.BoxGeometry(3.1, 0.08, 0.9), 'WoodDark', M(0, 1.04, -1.6));
    c.push({ type: 'b', x: 0, z: -1.6, hw: 1.55, hd: 0.45, ry: 0 });
    shelf(g, c, -1.5, -3.25, 0.2);
    shelf(g, c, 1.5, -3.25, -0.2, ['Gold', 'Red', 'Teal', 'Ice']);
    sign(g, [{ text: spec.name ?? 'Shop', size: 120, y: 90 }, { text: 'opens soon', size: 70, y: 200, color: '#ffd27a' }], M(0, 2.5, -R + 0.9), 2.4, 0.75, { w: 1024, h: 320 });
  },
};

export class Interior {
  constructor(renderer, gltf, { ui }) {
    this.renderer = renderer;
    this.gltf = gltf;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1f33);
    this.camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 50);
    this.scene.add(new THREE.HemisphereLight(0xfff1dc, 0x6a7fae, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(1, 4, 2);
    this.scene.add(key);
    this.fire = new THREE.PointLight(0xffa24a, 22, 14, 1.4);
    this.fire.position.set(-3.3, 1.5, -1.8);
    this.scene.add(this.fire);
    this.room = null;
    this.colliders = [];
    this.active = false;
    this.ui = document.createElement('div');
    this.ui.className = 'interior-label';
    this.ui.style.display = 'none';
    ui.appendChild(this.ui);
    this.fade = document.createElement('div');
    this.fade.className = 'scene-fade';
    ui.appendChild(this.fade);
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  async blackout(on) {
    this.fade.classList.toggle('on', on);
    await new Promise((r) => setTimeout(r, 260));
  }

  // spec: { kind: 'town' | 'plot' | 'shop', room?, title, ... }; resolves when you walk back out
  async visit(spec, prefs) {
    await this.blackout(true);
    if (this.room) this.scene.remove(this.room);
    this.room = new THREE.Group();
    shell(this.room, this.colliders);
    (ROOMS[spec.room] ?? ROOMS.home)(this.room, this.colliders, spec);
    applyToon(this.room);
    this.room.scale.setScalar(S);
    for (const c of this.colliders) for (const k of ['x', 'z', 'r', 'hw', 'hd']) if (c[k] !== undefined) c[k] *= S;
    this.scene.add(this.room);
    const look = JSON.stringify([prefs.fur, prefs.acc]);
    if (!this.yeti || this.look !== look) {
      if (this.yeti) this.scene.remove(this.yeti.root);
      this.yeti = makeYeti(this.gltf, prefs);
      this.look = look;
      this.scene.add(this.yeti.root);
      this.player = new Player(this.yeti);
    }
    this.player.root.position.set(0, 0, DOOR - 1.8);
    this.player.root.rotation.y = Math.PI;
    this.player.vel.set(0, 0, 0);
    this.ui.innerHTML = `<b>${spec.title}</b><span>WASD to walk about · <kbd>E</kbd> at the doorway to go back out</span>`;
    this.ui.style.display = '';
    this.active = true;
    this.resize();
    this.update(0, null);
    await this.blackout(false);
    return new Promise((resolve) => (this.done = resolve));
  }

  async leave() {
    if (!this.active || this.leaving) return;
    this.leaving = true;
    await this.blackout(true);
    this.active = false;
    this.ui.style.display = 'none';
    this.leaving = false;
    this.done?.();
    setTimeout(() => this.blackout(false), 30);
  }

  update(dt, input) {
    const p = this.player.root.position;
    if (input && dt > 0) {
      // walk about: the camera looks in from the doorway, so "forward" is into the room
      this.player.update(dt, input, 0, this.colliders);
      const d = Math.hypot(p.x, p.z);
      if (d > ROAM) {
        p.x *= ROAM / d;
        p.z *= ROAM / d;
      }
      const atDoor = p.z > DOOR - 2.3 && Math.abs(p.x) < 1.6;
      this.ui.classList.toggle('door', atDoor);
      if (atDoor && input.consume('KeyE')) this.leave();
      if (input.consume('Escape')) this.leave();
    }
    // the room camera: up by the doorway, leaning in after you
    const cx = p.x * 0.5;
    const cz = Math.min(R * S - 0.5, p.z + 5.2);
    this.camera.position.lerp(new THREE.Vector3(cx, 4.4, cz), dt > 0 ? 1 - Math.exp(-dt * 5) : 1);
    this.camera.lookAt(p.x, 1.1, p.z - 1.2);
    this.fire.intensity = 20 + Math.sin(performance.now() / 90) * 2.2 + Math.sin(performance.now() / 37) * 1.1;
  }
}

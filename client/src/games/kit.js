// Shared building blocks for the mini-games: geometry helpers, instanced prop pools, flat-shaded ice crystals,
// and the modal panel (pause, results) with keyboard shortcuts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';

export const UP = new THREE.Vector3(0, 1, 0);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const T = (x = 0, y = 0, z = 0, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(s, s, s));
export const B = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(T(x, y, z, ry));
export const ease = (k) => k * k * (3 - 2 * k);
export const clamp01 = (k) => Math.min(1, Math.max(0, k));

// group primitives by material and merge them: [[geometry, materialName, matrix?], ...] -> [[merged, name], ...]
// (an entry may carry a Material instead of a name: it is kept as its own mesh, without an ink hull)
export function parts(list) {
  const by = new Map();
  const own = [];
  for (const [geo, name, m] of list) {
    if (typeof name !== 'string') {
      own.push([geo, name]);
      continue;
    }
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(g);
  }
  return [...by].map(([name, gs]) => [gs.length === 1 ? gs[0] : mergeGeometries(gs), name]).concat(own);
}

// An instanced prop: all its meshes (and their ink hulls) share one instance-matrix buffer. Each frame: push() the
// transforms of the copies you want drawn, then end().
export class Pool {
  constructor(parent, list, cap, outline = 0.02, { shadow = true } = {}) {
    this.cap = cap;
    this.n = 0;
    this.matrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16);
    this.matrix.setUsage(THREE.DynamicDrawUsage);
    const group = new THREE.Group();
    group.userData.outline = outline;
    for (const [geo, name] of list) {
      const custom = typeof name !== 'string';
      const m = new THREE.InstancedMesh(geo, custom ? name : mat(name), cap);
      if (custom) m.userData.outline = 0;
      m.instanceMatrix = this.matrix;
      m.castShadow = shadow;
      m.receiveShadow = true;
      group.add(m);
    }
    applyToon(group);
    this.meshes = [];
    group.traverse((o) => o.isInstancedMesh && this.meshes.push(o));
    parent.add(group);
    this.group = group;
    this.end();
  }

  push(m4) {
    if (this.n < this.cap) m4.toArray(this.matrix.array, this.n++ * 16);
  }

  end() {
    for (const m of this.meshes) m.count = this.n;
    this.matrix.needsUpdate = true;
    this.n = 0;
  }
}

// a hexagonal ice crystal with a pointed tip, flat-shaded so every facet catches the light on its own
export function crystal(r, h, name, { x = 0, y = 0, z = 0, tiltX = 0, tiltZ = 0, spin = 0 } = {}) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, spin, tiltZ, 'XZY')), V(1, 1, 1));
  const prism = new THREE.CylinderGeometry(r, r * 1.06, h, 6, 1).translate(0, h / 2, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(r, r * 1.5, 6, 1).translate(0, h + r * 0.75, 0).toNonIndexed();
  const g = mergeGeometries([prism, tip]).applyMatrix4(m);
  g.computeVertexNormals();
  return [g, name];
}

// static props: let three skip them (and their ink hulls) when they're off screen
export function cullable(root) {
  root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) o.frustumCulled = true;
  });
  return root;
}

// a toon-inked group of merged primitives (a one-off prop, not instanced)
export function prop(list, outline = 0.02, { shadow = true } = {}) {
  const g = new THREE.Group();
  g.userData.outline = outline;
  for (const [geo, name] of parts(list)) {
    const m = new THREE.Mesh(geo, typeof name === 'string' ? mat(name) : name);
    if (typeof name !== 'string') m.userData.outline = 0;
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
  }
  applyToon(g);
  return g;
}

// A modal panel inside a game's UI root (needs .dash-panel markup: h2, .rows, .note, .actions).
// open() resolves with the chosen button's key. buttons: [[key, label, {primary, disabled, hotkey: [codes]}]]
export function openPanel(p, title, rows, note, buttons) {
  p.querySelector('h2').textContent = title;
  const list = p.querySelector('.rows');
  list.innerHTML = rows.map(([k, v, cls]) => `<div class="${cls ?? ''}"><span>${k}</span><b>${v}</b></div>`).join('');
  list.style.display = rows.length ? '' : 'none';
  p.querySelector('.note').textContent = note ?? '';
  const actions = p.querySelector('.actions');
  actions.innerHTML = '';
  p.classList.add('on');
  return new Promise((resolve) => {
    let settled = false;
    const done = (key) => {
      if (settled) return;
      settled = true;
      removeEventListener('keydown', onKey, true);
      p.classList.remove('on');
      document.activeElement?.blur?.();
      resolve(key);
    };
    const onKey = (e) => {
      const b = buttons.find(([, , o]) => o?.hotkey?.includes(e.code) && !o.disabled);
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        done(b[0]);
      }
    };
    const keyName = (c) => (c === 'Escape' ? 'Esc' : c.replace('Key', ''));
    for (const [key, label, o = {}] of buttons) {
      const el = document.createElement('button');
      el.className = `btn ${o.primary ? 'primary' : 'ghost'}`;
      el.disabled = !!o.disabled;
      el.innerHTML = `${label}${o.hotkey ? ` <kbd>${keyName(o.hotkey[0])}</kbd>` : ''}`;
      el.onclick = () => done(key);
      actions.appendChild(el);
    }
    setTimeout(() => !settled && addEventListener('keydown', onKey, true), 350); // ignore keys still held from the run
  });
}

// translucent copy of a yeti for ghosts (keeps the toon shader, drops ink and shadows)
export function ghostify(root, opacity = 0.34) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    if (o.name.endsWith('_ink')) {
      o.visible = false;
      return;
    }
    const m = o.material;
    const c = m.clone();
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    c.transparent = true;
    c.opacity = opacity;
    c.depthWrite = false;
    o.material = c;
  });
}

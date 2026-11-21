// Avalanche Dash: an endless runner through a walled ice canyon (the owner's "containment box").
// Three lanes: switch lanes past ice blocks and rolling snowballs, jump logs and crevasses, slide under ice arches,
// grab Flakes. A hit lets the avalanche catch up; a second hit before it falls back and you're caught.
// The track comes from a server-issued seed (shared/dash-track.js), so the server can check a finished run, and
// everyone runs the same canyon each UTC day: your best run of the day races you as a ghost.
// Rendering: every prop is an instanced pool (one draw call per material plus its ink hull), so the whole canyon
// costs about 40 draw calls however many chunks are on screen.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti, Animator } from '../game/yeti.js';
import { DayNight } from '../game/daynight.js';
import { Snowfall } from '../game/snow.js';
import { Puffs } from '../game/fx.js';
import { LANES, CHUNK, JUMP_V, GRAVITY, chunk, speedAt, mulberry32 } from '../../../shared/dash-track.js';

const AHEAD = 7; // chunks kept in front of the player (7 x 24 m, about the fog distance)
const SLIDE_T = 0.75;
const GRACE = 6; // seconds a hit keeps the avalanche close
const BANK_Y = 6.2; // height of the snow banks above the canyon walls
const ghostKey = (seed) => `ft.ghost.dash.${seed}`;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);
const T = (x = 0, y = 0, z = 0, ry = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), V(s, s, s));
const B = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => new THREE.BoxGeometry(w, h, d).applyMatrix4(T(x, y, z, ry));
const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (k) => Math.min(1, Math.max(0, k));

// group primitives by material and merge them: [[geometry, materialName, matrix?], ...] -> [[merged, name], ...]
function parts(list) {
  const by = new Map();
  for (const [geo, name, m] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    if (!by.has(name)) by.set(name, []);
    by.get(name).push(g);
  }
  return [...by].map(([name, gs]) => [gs.length === 1 ? gs[0] : mergeGeometries(gs), name]);
}

// An instanced prop: all its meshes (and their ink hulls) share one instance-matrix buffer.
class Pool {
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
function crystal(r, h, name, { x = 0, y = 0, z = 0, tiltX = 0, tiltZ = 0, spin = 0 } = {}) {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, spin, tiltZ, 'XZY')), V(1, 1, 1));
  const prism = new THREE.CylinderGeometry(r, r * 1.06, h, 6, 1).translate(0, h / 2, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(r, r * 1.5, 6, 1).translate(0, h + r * 0.75, 0).toNonIndexed();
  const g = mergeGeometries([prism, tip]).applyMatrix4(m);
  g.computeVertexNormals();
  return [g, name];
}

// canyon walls: clusters of crystals leaning away from the track, boulders and drifts at their feet
function wallParts(v) {
  const r = mulberry32(1000 + v * 77);
  const L = [];
  const tone = () => {
    const k = r();
    return k < 0.58 ? 'Glacier' : k < 0.84 ? 'GlacierDeep' : 'Frost';
  };
  for (const side of [-1, 1]) {
    for (let z = 0.4; z > -CHUNK - 0.4; z -= 0.9 + r() * 0.8) {
      const rad = 0.75 + r() * 0.65;
      const h = 3 + r() * 5.5;
      L.push(crystal(rad, h, tone(), { x: side * (6.1 + rad * 0.5 + r() * 0.5), y: -0.4, z, tiltZ: -side * (0.08 + r() * 0.3), tiltX: (r() - 0.5) * 0.3, spin: r() * 3 }));
      if (r() < 0.45) {
        // a short one in front breaks up the base line
        const rr = 0.4 + r() * 0.35;
        L.push(crystal(rr, 0.8 + r() * 1.6, tone(), { x: side * (5.5 + r() * 0.4), y: -0.2, z: z - 0.4, tiltZ: -side * (0.25 + r() * 0.4), tiltX: (r() - 0.5) * 0.5, spin: r() * 3 }));
      }
      if (r() < 0.3) L.push([new THREE.IcosahedronGeometry(0.5 + r() * 0.4, 0).scale(1, 0.7, 1.1), 'RockDark', T(side * (5.2 + r() * 0.4), 0.15, z - r())]);
      if (r() < 0.35) L.push([new THREE.SphereGeometry(1, 10, 6).scale(0.9, 0.38, 1.6), 'Snow', T(side * 5.4, 0, z - 0.5)]);
    }
  }
  return parts(L);
}

// a crevasse seen from above: a jagged snow lip, an ice wall catching the light on the far side, darkness below.
// Painted once to a canvas (one per width so the jags aren't stretched); adjacent lanes share one wide crack.
function crackTexture(lanes) {
  const c = document.createElement('canvas');
  c.width = 220 * lanes + 40;
  c.height = 300;
  const g = c.getContext('2d');
  const r = mulberry32(77 + lanes);
  const blob = (inset, jag) => {
    const pts = [];
    const W = c.width;
    const H = c.height;
    const n = 14 + lanes * 8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      // a rounded rectangle in polar form, then jagged
      const ex = (W / 2 - inset) * Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.35);
      const ey = (H / 2 - inset) * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.35);
      const j = 1 - r() * jag;
      pts.push([W / 2 + ex * j, H / 2 + ey * j]);
    }
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  g.lineJoin = 'round';
  blob(10, 0.1);
  g.fillStyle = '#e4f1fb';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#0b1226';
  g.stroke();
  blob(40, 0.16);
  const grd = g.createLinearGradient(0, 30, 0, c.height - 30);
  grd.addColorStop(0, '#8cc6ef');
  grd.addColorStop(0.28, '#3f7fc0');
  grd.addColorStop(0.55, '#14295a');
  grd.addColorStop(1, '#070d1f');
  g.fillStyle = grd;
  g.fill();
  g.lineWidth = 5;
  g.stroke();
  // a few ice facets glinting on the far wall
  g.strokeStyle = 'rgba(220, 240, 255, 0.55)';
  g.lineWidth = 3;
  for (let k = 0; k < 3 + lanes * 2; k++) {
    const x = 60 + r() * (c.width - 120);
    g.beginPath();
    g.moveTo(x, 62);
    g.lineTo(x + (r() - 0.5) * 30, 100 + r() * 30);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function crevasseParts(lanes) {
  const w = lanes === 1 ? 2.2 : 4.1;
  const decal = new THREE.PlaneGeometry(w, 2.7).rotateX(-Math.PI / 2).translate(0, 0.035, 0);
  const L = [[decal, mat('Crack', { map: crackTexture(lanes), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })]];
  const r = mulberry32(5 + lanes);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      L.push(crystal(0.1 + r() * 0.08, 0.25 + r() * 0.3, 'Ice', { x: sx * (w / 2 - 0.15), z: sz * 1.15, tiltZ: -sx * 0.5, tiltX: sz * 0.4, spin: r() * 3 }));
    }
  }
  L.push([new THREE.SphereGeometry(1, 8, 5).scale(0.45, 0.14, 0.3), 'Snow', T(-w * 0.2, 0.02, -1.3)]);
  L.push([new THREE.SphereGeometry(1, 8, 5).scale(0.5, 0.16, 0.32), 'Snow', T(w * 0.25, 0.02, 1.32)]);
  return parts(L.filter(([, n]) => typeof n === 'string')).concat(L.filter(([, n]) => typeof n !== 'string'));
}

const treeParts = () =>
  parts([
    [new THREE.CylinderGeometry(0.22, 0.3, 1.2, 7), 'WoodDark', T(0, 0.6, 0)],
    [new THREE.ConeGeometry(1.5, 2.4, 8), 'Pine', T(0, 2.1, 0)],
    [new THREE.ConeGeometry(1.12, 2.0, 8), 'Pine', T(0, 3.2, 0)],
    [new THREE.ConeGeometry(0.72, 1.5, 8), 'Pine', T(0, 4.15, 0)],
    [new THREE.ConeGeometry(0.42, 0.62, 8), 'Snow', T(0, 4.66, 0)],
  ]);

export class AvalancheDash {
  constructor(renderer, gltf, { ui }) {
    this.renderer = renderer;
    this.gltf = gltf;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900);
    this.dayNight = new DayNight(this.scene, { shadowSize: 1024 });
    this.scene.fog.near = 45;
    this.scene.fog.far = 175;
    this.snow = new Snowfall(this.scene, 900);
    this.puffs = new Puffs(this.scene, 420);
    this.sparks = new Puffs(this.scene, 160, { additive: true });
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.one = V(1, 1, 1);
    this.focus = V();
    this.buildProps();
    this.buildAvalanche();
    this.buildUI(ui);
    this.active = false;
    this.look = null;
    this.ui$ = {};
  }

  // ---------------------------------------------------------------- scene building
  buildProps() {
    const S = this.scene;
    const n = AHEAD + 3;
    this.pools = {
      ground: new Pool(S, parts([
        [new THREE.PlaneGeometry(17, CHUNK).rotateX(-Math.PI / 2), 'Snow', T(0, 0, -CHUNK / 2)],
        [B(0.12, 0.03, CHUNK, -0.95, 0.012, -CHUNK / 2), 'SnowShade'],
        [B(0.12, 0.03, CHUNK, 0.95, 0.012, -CHUNK / 2), 'SnowShade'],
      ]), n, 0, { shadow: false }),
      bank: new Pool(S, parts([
        [B(32, BANK_Y, CHUNK + 0.1, -23.6, BANK_Y / 2, -CHUNK / 2), 'Snow'],
        [B(32, BANK_Y, CHUNK + 0.1, 23.6, BANK_Y / 2, -CHUNK / 2), 'Snow'],
      ]), n, 0, { shadow: false }),
      walls: [0, 1].map((v) => new Pool(S, wallParts(v), n, 0.035)),
      tree: new Pool(S, treeParts(), n * 6, 0.03),
      block: new Pool(S, parts([
        [new THREE.SphereGeometry(1, 10, 6).scale(0.95, 0.32, 0.75), 'Snow'],
        crystal(0.36, 1.75, 'Ice', { y: -0.05, spin: 0.3 }),
        crystal(0.3, 1.2, 'Ice', { x: -0.42, z: 0.08, tiltZ: 0.38, spin: 1.1 }),
        crystal(0.28, 1.05, 'IceDeep', { x: 0.45, z: -0.05, tiltZ: -0.42, spin: 0.6 }),
        crystal(0.2, 0.6, 'Ice', { x: 0.12, z: 0.36, tiltX: 0.5, spin: 2 }),
        crystal(0.18, 0.55, 'IceDeep', { x: -0.2, z: -0.38, tiltX: -0.5, spin: 0.2 }),
      ]), 70, 0.022),
      log: new Pool(S, parts([
        [new THREE.CylinderGeometry(0.34, 0.34, 6.4, 12).rotateZ(Math.PI / 2), 'Wood', T(0, 0.36, 0)],
        [new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12).rotateZ(Math.PI / 2), 'WoodDark', T(-3.22, 0.36, 0)],
        [new THREE.CylinderGeometry(0.3, 0.3, 0.05, 12).rotateZ(Math.PI / 2), 'WoodDark', T(3.22, 0.36, 0)],
        [B(5.6, 0.14, 0.42, 0, 0.73, 0), 'Snow'],
        [new THREE.CylinderGeometry(0.06, 0.08, 0.7, 5).rotateZ(-0.9), 'WoodDark', T(1.2, 0.75, 0.1)],
      ]), 24, 0.022),
      arch: new Pool(S, parts([
        crystal(0.5, 2.3, 'IceDeep', { x: -3.4, tiltZ: -0.12, spin: 0.4 }),
        crystal(0.5, 2.3, 'IceDeep', { x: 3.4, tiltZ: 0.12, spin: 1.2 }),
        [B(7.4, 0.5, 0.85, 0, 1.68, 0, 0), 'Ice'],
        [new THREE.SphereGeometry(1, 10, 6).scale(1.5, 0.28, 0.5), 'Snow', T(-2.1, 1.93, 0)],
        [new THREE.SphereGeometry(1, 10, 6).scale(1.9, 0.32, 0.5), 'Snow', T(0.7, 1.93, 0)],
        [new THREE.SphereGeometry(1, 10, 6).scale(1.1, 0.26, 0.48), 'Snow', T(3.0, 1.93, 0)],
        ...[-2.5, -1.6, -0.5, 0.4, 1.5, 2.5].map((x, k) => [new THREE.ConeGeometry(0.1, 0.22 + (k % 3) * 0.08, 6).rotateX(Math.PI), 'Ice', T(x, 1.32 - (k % 3) * 0.04, 0.22)]),
      ]), 24, 0.025),
      crevasse: new Pool(S, crevasseParts(1), 40, 0.015, { shadow: false }),
      crevasse2: new Pool(S, crevasseParts(2), 30, 0.015, { shadow: false }),
      roller: new Pool(S, parts([
        [new THREE.SphereGeometry(0.92, 16, 12), 'Snow'],
        [new THREE.SphereGeometry(0.16, 6, 4), 'RockDark', T(0.5, 0.62, 0.38)],
        [new THREE.SphereGeometry(0.12, 6, 4), 'RockDark', T(-0.62, -0.3, 0.55)],
        [new THREE.CylinderGeometry(0.04, 0.05, 0.8, 5).rotateZ(1.1), 'WoodDark', T(-0.3, 0.8, -0.35)],
      ]), 24, 0.028),
      flake: new Pool(S, [[new THREE.OctahedronGeometry(0.26, 0).scale(1, 1.5, 1), 'EmitCyan']], 260, 0, { shadow: false }),
    };
    this.dayNight.collectEmissives(this.pools.flake.group);

    // far peaks straight down the canyon: they travel with you, like a painted backdrop
    const vista = [];
    const r = mulberry32(42);
    for (let k = 0; k < 9; k++) {
      const x = (k - 4) * 34 + (r() - 0.5) * 16;
      const h = 70 + r() * 70;
      const rad = 34 + r() * 22;
      const z = -r() * 50;
      const ry = r() * 3;
      vista.push([new THREE.ConeGeometry(rad, h, 7), 'SnowShade', T(x, h / 2 - 6, z, ry)]);
      vista.push([new THREE.ConeGeometry(rad * 0.38, h * 0.36, 7), 'Snow', T(x, h - 6 - h * 0.18 + 0.4, z, ry)]);
    }
    this.vista = new THREE.Group();
    for (const [geo, name] of parts(vista)) this.vista.add(new THREE.Mesh(geo, mat(name)));
    applyToon(this.vista, { outline: false });
    this.vista.traverse((o) => {
      if (o.material) o.material.fog = false;
    });
    S.add(this.vista);
  }

  buildAvalanche() {
    const balls = [];
    const r = mulberry32(9);
    for (let i = 0; i < 30; i++) {
      const rad = 1.3 + r() * 1.8;
      balls.push([new THREE.SphereGeometry(rad, 12, 9), r() < 0.25 ? 'SnowShade' : 'Snow', T((i / 29 - 0.5) * 11 + (r() - 0.5), rad * 0.55 + r() * 2.4, r() * 3)]);
    }
    this.avalanche = new THREE.Group();
    this.avalanche.userData.outline = 0.05;
    for (const [geo, name] of parts(balls)) this.avalanche.add(new THREE.Mesh(geo, mat(name)));
    applyToon(this.avalanche);
    this.avalanche.visible = false;
    this.scene.add(this.avalanche);
  }

  // the player's yeti (rebuilt only when the look changed) and the ghost of today's best run
  dress(prefs) {
    const key = JSON.stringify([prefs.fur, prefs.acc]);
    if (key === this.look) return;
    this.look = key;
    if (this.yeti) this.scene.remove(this.yeti.root);
    this.yeti = makeYeti(this.gltf, prefs);
    this.anim = new Animator(this.yeti);
    this.scene.add(this.yeti.root);
    if (!this.ghost) {
      this.ghost = makeYeti(this.gltf, { fur: '7cd8ff', acc: [] });
      this.ghost.root.traverse((o) => {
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
        c.opacity = 0.34;
        c.depthWrite = false;
        o.material = c;
      });
      this.ghostAnim = new Animator(this.ghost);
      this.scene.add(this.ghost.root);
    }
  }

  buildUI(ui) {
    const flake = '<svg viewBox="0 0 24 24" width="18" height="18"><g stroke="#7cd8ff" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2.5L15 4M9 20l3-2.5 3 2.5" fill="none"/></g></svg>';
    this.ui = document.createElement('div');
    this.ui.className = 'dash';
    this.ui.innerHTML = `
      <div class="dash-frost"></div>
      <div class="dash-top">
        <div class="pill big"><b class="dist">0</b><span>m</span></div>
        <div class="pill big flk-pill">${flake}<b class="flk">0</b></div>
        <div class="pill meter" title="How close the avalanche is"><span>Avalanche</span><i><u></u></i></div>
      </div>
      <div class="dash-track"></div>
      <div class="dash-count"></div>
      <div class="dash-hint"><b>A D</b> or <b>← →</b> lanes · <b>W</b> or <b>Space</b> jump · <b>S</b> or <b>↓</b> slide · <b>Esc</b> pause</div>
      <div class="dash-panel"><h2></h2><div class="rows"></div><p class="note"></p><div class="actions"></div></div>`;
    ui.appendChild(this.ui);
    this.ui.style.display = 'none';
    this.$ = (s) => this.ui.querySelector(s);
  }

  // set text/style only when it changed (these run every frame)
  setText(sel, text) {
    if (this.ui$[sel] === text) return;
    this.ui$[sel] = text;
    this.$(sel).textContent = text;
  }

  // ---------------------------------------------------------------- run lifecycle
  reset(seed, label) {
    this.seed = seed;
    this.chunks = [];
    this.nextChunk = -1; // a scenery-only chunk behind the start line, so the ground doesn't end under the camera
    this.t = 0;
    this.z = 0;
    this.v = speedAt(0);
    this.dist = 0;
    this.got = 0;
    this.lane = 1;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.slide = 0;
    this.threat = 0;
    this.lastHit = -99;
    this.slowUntil = 0;
    this.shake = 0;
    this.kickT = 0;
    this.state = 'countdown';
    this.countdown = 3.2;
    this.resumed = false;
    this.overT = 0;
    this.reason = null;
    this.record = [];
    this.recT = 0;
    this.ghostCursor = 1;
    while (this.chunks.length < AHEAD + 1) this.spawnChunk();
    const root = this.yeti.root;
    root.visible = true;
    root.position.set(0, 0, 0);
    root.rotation.set(0, Math.PI, 0);
    this.anim.to('idle', { fade: 0 });
    this.puffs.clear();
    this.sparks.clear();
    this.avalanche.visible = false;
    try {
      this.ghostData = JSON.parse(localStorage.getItem(ghostKey(seed)) ?? 'null');
      if (this.ghostData?.v !== 1) this.ghostData = null;
    } catch {
      this.ghostData = null;
    }
    this.ghost.root.visible = false;
    this.$('.dash-track').innerHTML = `${label}${this.ghostData ? ` · racing your best: <b>${this.ghostData.score}</b>` : ''}`;
    this.setText('.dist', '0');
    this.setText('.flk', '0');
  }

  // daily: today's shared track (keeps a ghost); otherwise a one-off Mystery track
  run(seed, { prefs, daily = true } = {}) {
    this.dress(prefs);
    this.daily = daily;
    this.reset(seed, daily ? "Today's track" : 'Mystery track');
    this.active = true;
    this.ui.style.display = '';
    this.$('.dash-panel').classList.remove('on');
    const hint = this.$('.dash-hint');
    hint.classList.remove('fade');
    clearTimeout(this.hintT);
    this.hintT = setTimeout(() => hint.classList.add('fade'), 8000);
    return new Promise((resolve) => (this.resolveRun = resolve));
  }

  end(reason) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.reason = reason;
    this.overT = 0;
    if (reason !== 'quit') {
      this.avalanche.visible = true;
      this.avalanche.position.set(0, 0, this.z + 30);
      this.avalanche.scale.setScalar(0.85);
    }
    if (reason === 'avalanche') this.threat = 1;
    if (reason === 'crevasse') {
      this.anim.to('jump', { once: true, fade: 0.08, timeScale: 0.6 });
      this.vy = -1;
    } else if (reason === 'quit') this.anim.to('idle', { fade: 0.3 });
    else this.anim.to('hit', { once: true, fade: 0.05 });
    const result = { distance: Math.floor(this.dist), flakes: this.got, durationMs: Math.round(this.t * 1000), reason };
    const score = result.distance + result.flakes * 10;
    if (this.daily) {
      try {
        const best = this.ghostData?.score ?? 0;
        if (score > best && this.record.length > 10) localStorage.setItem(ghostKey(this.seed), JSON.stringify({ v: 1, score, samples: this.record }));
        // keep only the latest few days of ghosts
        const keys = Object.keys(localStorage).filter((k) => k.startsWith('ft.ghost.dash.') && k !== ghostKey(this.seed));
        for (const k of keys.slice(0, Math.max(0, keys.length - 2))) localStorage.removeItem(k);
      } catch {
        /* storage blocked or full: no ghost */
      }
    }
    setTimeout(() => this.resolveRun?.(result), reason === 'quit' ? 250 : 2700);
  }

  // a modal panel; resolves with the chosen button's key. buttons: [[key, label, {primary, disabled, hotkey}]]
  panel(title, rows, note, buttons) {
    const p = this.$('.dash-panel');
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

  // results: resolves true for "Run again", false for "Back to town"
  async showResults(result, verdict, { canAgain = true, note = '' } = {}) {
    const score = verdict?.score ?? result.distance + result.flakes * 10;
    const title = { avalanche: 'Caught by the avalanche!', crevasse: 'Into the crevasse!', quit: 'Run ended' }[result.reason] ?? 'Run over';
    const rows = [
      ['Distance', `${result.distance} m`],
      ['Flakes grabbed', String(result.flakes)],
      ['Score', String(score), 'score'],
    ];
    if (verdict?.reward) rows.push(['Earned', `+${verdict.reward} Flakes`, 'earn']);
    if (verdict?.best) rows.push(['Personal best', 'New!', 'best']);
    if (verdict?.rank) rows.push(['Rank', `#${verdict.rank}`]);
    const pick = await this.panel(title, rows, note, [
      ['again', 'Run again', { primary: true, disabled: !canAgain, hotkey: ['Enter', 'Space'] }],
      ['back', 'Back to town', { hotkey: ['Escape'] }],
    ]);
    return pick === 'again';
  }

  async pause() {
    this.state = 'paused';
    const pick = await this.panel('Paused', [], 'The avalanche waits for no yeti... except right now.', [
      ['resume', 'Keep running', { primary: true, hotkey: ['Escape', 'Enter'] }],
      ['quit', 'End run', { hotkey: ['KeyQ'] }],
    ]);
    if (pick === 'quit') {
      this.state = 'run';
      this.end('quit');
    } else {
      this.state = 'countdown';
      this.countdown = 1.2; // a beat to get your fingers back on the keys
      this.resumed = true;
    }
  }

  close() {
    this.active = false;
    this.ui.style.display = 'none';
    clearTimeout(this.hintT);
  }

  // ---------------------------------------------------------------- track streaming
  spawnChunk() {
    const c = chunk(this.seed, this.nextChunk++);
    c.obstacles = c.obstacles.map((o) => ({ ...o, hit: false, spin: 0 }));
    c.flakes = c.flakes.map(([lane, z, y]) => ({ lane, z, y, got: false }));
    this.chunks.push(c);
  }

  stream() {
    const camZ = this.z + 9;
    while (this.chunks.length && -(this.chunks[0].i + 1) * CHUNK > camZ + 4) this.chunks.shift();
    while (this.chunks.length < AHEAD + 1) this.spawnChunk();
  }

  // write every visible prop into the instanced pools
  draw(time) {
    const P = this.pools;
    const m4 = this.m4;
    const q = this.q;
    for (const c of this.chunks) {
      const z0 = -c.i * CHUNK;
      P.ground.push(m4.makeTranslation(0, 0, z0));
      P.bank.push(m4.makeTranslation(0, 0, z0));
      if (c.flip) P.walls[c.wall].push(m4.compose(V(0, 0, z0 - CHUNK), q.setFromAxisAngle(UP, Math.PI), this.one));
      else P.walls[c.wall].push(m4.makeTranslation(0, 0, z0));
      for (const [x, z, s, ry] of c.trees) P.tree.push(m4.compose(V(x, BANK_Y, z), q.setFromAxisAngle(UP, ry), V(s, s, s)));
      for (const o of c.obstacles) {
        if (o.hit && (o.type === 'block' || o.type === 'roller')) continue; // smashed
        const x = o.type === 'log' || o.type === 'arch' ? 0 : LANES[o.lane];
        if (o.type === 'roller') P.roller.push(m4.compose(V(x, 0.92, o.z), q.setFromEuler(this.e.set(o.spin, 0, 0)), this.one));
        else if (o.type === 'crevasse') {
          const pair = c.obstacles.find((p) => p !== o && p.type === 'crevasse' && p.z === o.z && Math.abs(p.lane - o.lane) === 1);
          if (!pair) P.crevasse.push(m4.makeTranslation(x, 0, o.z));
          else if (o.lane < pair.lane) P.crevasse2.push(m4.makeTranslation((x + LANES[pair.lane]) / 2, 0, o.z));
        } else P[o.type].push(m4.makeTranslation(x, 0, o.z));
      }
      for (const f of c.flakes) {
        if (f.got || f.z > this.z + 10) continue;
        P.flake.push(m4.compose(V(LANES[f.lane], f.y + Math.sin(time * 3 + f.z) * 0.09, f.z), q.setFromAxisAngle(UP, time * 2.4 + f.z), this.one));
      }
    }
    for (const p of Object.values(P)) for (const pool of Array.isArray(p) ? p : [p]) pool.end();
    this.vista.position.set(0, 0, this.z - 330);
  }

  // ---------------------------------------------------------------- frame
  update(dt, input, phase, time) {
    if (!this.active) return null;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const c = Math.ceil(this.countdown - 0.2);
      const text = c > 0 ? String(c) : 'Go!';
      const el = this.$('.dash-count');
      if (el.textContent !== text) {
        el.textContent = text;
        el.classList.remove('pop');
        void el.offsetWidth; // restart the pop animation
        el.classList.add('pop');
      }
      el.classList.add('on');
      if (this.countdown <= 0) {
        this.state = 'run';
        this.anim.to('run', { timeScale: 1.5 });
        setTimeout(() => el.classList.remove('on'), 350);
      }
    } else if (this.state === 'run') {
      if (input.consume('Escape')) this.pause();
      else this.step(dt, input);
    } else if (this.state === 'over') {
      this.overT += dt;
      this.finale(dt);
    }
    if (this.state !== 'paused') {
      this.yeti.mixer.update(dt);
      this.updateGhost(dt);
    }
    this.stream();
    this.draw(time);
    this.updateCamera(dt, time);
    const pos = this.yeti.root.position;
    const st = this.dayNight.update(phase, this.camera, this.focus.set(pos.x, 0, this.z - 14), time);
    this.snow.update(dt, this.camera);
    this.puffs.update(dt);
    this.sparks.update(dt);
    const pct = `${Math.round(this.threat * 100)}%`;
    if (this.ui$.meter !== pct) {
      this.ui$.meter = pct;
      this.$('.meter u').style.width = pct;
      this.$('.meter').classList.toggle('hot', this.threat > 0.05);
      this.$('.dash-frost').style.opacity = String(Math.min(0.85, this.threat * 1.2));
    }
    return st;
  }

  step(dt, input) {
    this.t += dt;
    let v = speedAt(this.t);
    if (this.t < this.slowUntil) v *= 0.55 + 0.45 * (1 - (this.slowUntil - this.t) / 1.1);
    this.v = v;
    this.z -= v * dt;
    this.dist += v * dt;

    if (input.consume('KeyA') || input.consume('ArrowLeft')) this.lane = Math.max(0, this.lane - 1);
    if (input.consume('KeyD') || input.consume('ArrowRight')) this.lane = Math.min(2, this.lane + 1);
    const wantJump = input.consume('Space') || input.consume('KeyW') || input.consume('ArrowUp');
    const wantSlide = input.consume('KeyS') || input.consume('ArrowDown');
    const grounded = this.y <= 0.001;
    if (wantJump && grounded) {
      this.vy = JUMP_V;
      this.slide = 0;
      this.anim.to('jump', { once: true, fade: 0.06, timeScale: 1.75 });
      this.puffs.emit(this.x, 0.1, this.z, 6, { vy: 1.2, spread: 1.4, size: 0.55, life: 0.55 });
    }
    if (wantSlide) {
      if (!grounded) this.vy = Math.min(this.vy, -14); // slam down
      this.slide = SLIDE_T;
      this.anim.to('slide', { fade: 0.08 });
    }
    const wasAir = this.y > 0;
    this.vy -= GRAVITY * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if (this.y === 0) {
      this.vy = 0;
      if (wasAir) this.puffs.emit(this.x, 0.08, this.z, 10, { vy: 0.9, spread: 2.2, size: 0.6, life: 0.6 });
    }
    this.slide = Math.max(0, this.slide - dt);
    const prevX = this.x;
    this.x += (LANES[this.lane] - this.x) * (1 - Math.exp(-dt * 15));
    const lateral = (this.x - prevX) / Math.max(dt, 1e-3);
    const root = this.yeti.root;
    root.position.set(this.x, this.y, this.z);
    root.rotation.set(0, Math.PI - lateral * 0.045, -lateral * 0.03);
    const busy = this.t < this.slowUntil && this.anim.name === 'hit';
    if (this.y === 0 && this.slide === 0 && !busy) this.anim.to('run', { timeScale: 0.85 + v / 13, fade: 0.12 });

    // snow kicked up by the feet (a spray while sliding)
    this.kickT -= dt;
    if (this.y === 0 && this.kickT <= 0) {
      const sl = this.slide > 0;
      this.kickT = sl ? 0.03 : 0.09;
      this.puffs.emit(this.x + (Math.random() - 0.5) * 0.5, 0.08, this.z + 0.3, sl ? 3 : 1, { vy: sl ? 1.6 : 1.0, vz: 2.5, spread: 0.8, size: sl ? 0.5 : 0.4, life: 0.5 });
    }

    // collisions and pickups
    const sliding = this.slide > 0;
    for (const c of this.chunks) {
      for (const o of c.obstacles) {
        if (o.type === 'roller' && !o.hit && o.z < this.z + 8 && o.z > this.z - 90) {
          o.z += 6 * dt; // rolling at you
          o.spin += (6 / 0.92) * dt;
        }
        if (o.hit) continue;
        const dz = Math.abs(this.z - o.z);
        if (dz > 1.4) continue;
        const inLane = o.type === 'log' || o.type === 'arch' || Math.abs(this.x - LANES[o.lane]) < 0.95;
        if (!inLane) continue;
        if (o.type === 'crevasse') {
          if (dz < 1.05 && this.y < 0.12 && !(import.meta.env.DEV && this.god)) return this.end('crevasse');
          continue;
        }
        if (dz > (o.type === 'roller' ? 0.95 : 0.7)) continue;
        const clear = (o.type === 'log' && this.y > 0.6) || (o.type === 'arch' && sliding);
        if (!clear) this.strike(o);
        if (this.state === 'over') return;
      }
      for (const f of c.flakes) {
        if (f.got) continue;
        if (Math.abs(this.z - f.z) < 0.8 && Math.abs(this.x - LANES[f.lane]) < 0.9 && Math.abs(this.y + 0.9 - f.y) < 1.1) {
          f.got = true;
          this.got++;
          this.sparks.emit(LANES[f.lane], f.y, f.z - 0.6, 7, { vy: 1.6, vz: -v * 0.6, spread: 1.8, size: 0.4, life: 0.45, color: 0x9fe4ff, kind: 1, drag: 3 });
          const pill = this.$('.flk-pill');
          pill.classList.remove('bump');
          void pill.offsetWidth;
          pill.classList.add('bump');
        }
      }
    }
    // the avalanche falls back once you run clean for a while
    this.threat = this.lastHit > -1 ? 0.62 * Math.max(0, 1 - (this.t - this.lastHit) / GRACE) : 0;
    if (this.threat > 0.12 && Math.random() < 0.5) {
      // powder streaming past low at the sides: it's right behind you
      const side = Math.random() < 0.5 ? -1 : 1;
      this.puffs.emit(this.x + side * (2.5 + Math.random() * 2.5), 0.3 + Math.random() * 1.4, this.z + 8, 1, { vz: -(v + 3), vy: 0.3, spread: 0.5, size: 1.0, life: 1.0, color: 0xf3f8ff, drag: 0.3 });
    }
    this.setText('.dist', String(Math.floor(this.dist)));
    this.setText('.flk', String(this.got));

    // ghost recording (10 Hz)
    this.recT += dt;
    if (this.recT >= 0.1) {
      this.recT = 0;
      this.record.push([Math.round(this.t * 100) / 100, Math.round(this.x * 100) / 100, Math.round(this.y * 100) / 100, sliding ? 1 : 0, Math.round(this.dist * 10) / 10]);
    }
  }

  strike(o) {
    if (import.meta.env.DEV && this.god) return; // soak tests only: never in a production build
    o.hit = true;
    const x = o.type === 'log' || o.type === 'arch' ? this.x : LANES[o.lane];
    const smash = o.type === 'block' || o.type === 'roller';
    this.puffs.emit(x, 1.0, o.z, smash ? 22 : 10, { vy: 2.4, vz: -2, spread: 3, size: smash ? 0.7 : 0.5, life: 0.8, color: o.type === 'block' ? 0xbfe6ff : 0xffffff, gravity: smash ? 6 : 0, drag: 1.5 });
    this.shake = 0.45;
    if (this.threat > 0.05 && this.t - this.lastHit < GRACE) {
      this.end('avalanche');
      return;
    }
    this.lastHit = this.t;
    this.slowUntil = this.t + 1.1;
    this.anim.to('hit', { once: true, fade: 0.05, timeScale: 1.3 });
  }

  // the end: the avalanche rolls over you (or over the crevasse you dropped into)
  finale(dt) {
    const root = this.yeti.root;
    if (this.reason === 'crevasse') {
      this.vy -= GRAVITY * 0.45 * dt;
      this.y += this.vy * dt;
      root.position.y = Math.max(-3.2, this.y);
    }
    if (this.reason === 'quit') return;
    const a = this.avalanche;
    const stop = this.reason === 'crevasse' ? this.z + 3.5 : this.z - 2; // never roll into the camera
    if (a.position.z > stop) a.position.z = Math.max(stop, a.position.z - 14 * dt);
    a.scale.setScalar(Math.min(1.25, a.scale.x + dt * 0.25));
    a.children.forEach((m, k) => (m.rotation.x = -this.overT * (1.6 + k * 0.3)));
    const front = a.position.z - 3 * a.scale.x;
    if (this.overT < 2.2) {
      for (let k = 0; k < 3; k++) this.puffs.emit((Math.random() - 0.5) * 11, 0.5 + Math.random() * 4, front, 1, { vz: -5, vy: 1.4, spread: 1.5, size: 2.2, life: 1.0, color: 0xf5f9ff, drag: 0.8 });
    }
    if (front < this.z + 0.3 && root.visible && this.reason !== 'crevasse') {
      root.visible = false;
      this.puffs.emit(this.x, 1, this.z, 26, { vy: 3, spread: 4, size: 1.4, life: 1.2, drag: 1.2 });
      this.shake = 0.6;
    }
  }

  updateGhost(dt) {
    const s = this.ghostData?.samples;
    const g = this.ghost.root;
    if (!s?.length || this.state === 'countdown' || this.t <= 0 || this.t > s[s.length - 1][0] + 0.2) {
      g.visible = false;
      return;
    }
    const t = this.t;
    while (this.ghostCursor < s.length - 1 && s[this.ghostCursor][0] < t) this.ghostCursor++;
    const b = s[this.ghostCursor];
    const a = s[this.ghostCursor - 1] ?? b;
    const k = b[0] > a[0] ? clamp01((t - a[0]) / (b[0] - a[0])) : 1;
    const gd = a[4] + (b[4] - a[4]) * k;
    const gy = a[2] + (b[2] - a[2]) * k;
    g.visible = Math.abs(gd - this.dist) < 60;
    g.position.set(a[1] + (b[1] - a[1]) * k, gy, -gd);
    g.rotation.set(0, Math.PI, 0);
    const name = b[3] ? 'slide' : gy > 0.15 ? 'jump' : 'run';
    if (this.ghostAnim.name !== name) this.ghostAnim.to(name, { once: name === 'jump', fade: 0.1, timeScale: name === 'jump' ? 1.75 : 1.6 });
    this.ghost.mixer.update(dt);
  }

  updateCamera(dt, time) {
    const cam = this.camera;
    const v = this.state === 'run' ? this.v : speedAt(0);
    cam.fov = 58 + Math.max(0, v - 9) * 0.85;
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.5 + this.threat * 0.05;
    const pos = V(this.x * 0.55, 3.15 + this.y * 0.4, this.z + 7.2);
    const look = V(this.x * 0.35, 1.3 + this.y * 0.25, this.z - 10);
    if (this.state === 'countdown' && !this.resumed) {
      // swing round your yeti (an ellipse that stays inside the canyon) from a front view to the chase camera
      const k = ease(clamp01(1 - (this.countdown - 0.3) / 2.9));
      const a = (1 - k) * Math.PI * 0.94;
      const orbit = V(this.x + Math.sin(a) * 3.3, 1.9 + 1.25 * k + Math.sin(a) * 0.9, this.z + Math.cos(a) * (5.4 + 1.8 * k));
      pos.lerpVectors(orbit, pos, k * k);
      look.lerpVectors(V(this.x, 1.15, this.z), look, k * k * k);
    } else if (this.state === 'over' && this.reason !== 'quit') {
      // arc up and over your yeti to a front shot: the yeti in front, the wave of snow rising behind it
      const k = ease(clamp01(this.overT / 0.9));
      const crev = this.reason === 'crevasse';
      pos.lerp(crev ? V(this.x + 1.2, 4.2, this.z - 4.2) : V(-this.x * 0.25, 2.6, this.z - 10.5), k);
      pos.y += Math.sin(k * Math.PI) * (crev ? 1 : 2.8);
      look.lerp(V(this.x, 1, this.z), ease(clamp01(this.overT / 0.25)));
      look.lerp(crev ? V(this.x, -0.6, this.z) : V(this.x * 0.7, 1.6, this.z + 2.5), k);
    }
    pos.x += Math.sin(time * 41) * sh;
    pos.y += Math.cos(time * 37) * sh * 0.6;
    cam.position.copy(pos);
    cam.lookAt(look);
    cam.updateProjectionMatrix();
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.puffs.resize();
    this.sparks.resize();
  }
}

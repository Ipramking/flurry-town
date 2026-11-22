// Avalanche Dash (R6: a real chase): an endless run down a walled ice canyon with an avalanche right behind you.
// You escape two things at once: the obstacles in front (switch lanes past ice blocks, rolling snowballs and moving
// snowmen, jump logs and crevasses, slide under ice arches) and the wall of snow behind, which you can always see:
// a chase bar shows the gap in metres, the camera opens up as it closes in, Q looks back, the roar grows and the
// frost creeps in. Hold Shift to Rush: dive onto your belly and toboggan head first, about 40% faster, while the
// Rush meter lasts (near misses top it up), and watch the gap grow. It gets harder in stages (shared/dash-track.js):
// from stage 4 one hit ends the run. No Flakes lie in the canyon: a run pays at the end, by distance.
// The track comes from a server-issued seed, so everyone runs the same canyon each UTC day: your best run of the
// day races you as a ghost. Rendering: every prop is an instanced pool (one draw call per material plus its ink
// hull), so the whole canyon costs about 40 draw calls however many chunks are on screen.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti, Animator } from '../game/yeti.js';
import { DayNight } from '../game/daynight.js';
import { Snowfall } from '../game/snow.js';
import { Puffs } from '../game/fx.js';
import { sound } from '../audio/sound.js';
import { UP, V, T, B, ease, clamp01, parts, Pool, crystal, openPanel, ghostify } from './kit.js';
import { LANES, CHUNK, JUMP_V, GRAVITY, chunk, speedAt, mulberry32, RUSH, stageAt, stageName, avalancheFactor, START_GAP, MAX_GAP } from '../../../shared/dash-track.js';

const AHEAD = 7; // chunks kept in front of the player (7 x 24 m, about the fog distance)
const SLIDE_T = 0.75;
const BANK_Y = 6.2; // height of the snow banks above the canyon walls
const ghostKey = (seed) => `ft.ghost.dash.${seed}`;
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
  return parts(L);
}

const treeParts = () =>
  parts([
    [new THREE.CylinderGeometry(0.22, 0.3, 1.2, 7), 'WoodDark', T(0, 0.6, 0)],
    [new THREE.ConeGeometry(1.5, 2.4, 8), 'Pine', T(0, 2.1, 0)],
    [new THREE.ConeGeometry(1.12, 2.0, 8), 'Pine', T(0, 3.2, 0)],
    [new THREE.ConeGeometry(0.72, 1.5, 8), 'Pine', T(0, 4.15, 0)],
    [new THREE.ConeGeometry(0.42, 0.62, 8), 'Snow', T(0, 4.66, 0)],
  ]);

const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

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
    // a snowman, facing you (up the canyon: +z)
    const snowman = [
      [new THREE.SphereGeometry(0.62, 14, 10), 'Snow', T(0, 0.55, 0)],
      [new THREE.SphereGeometry(0.46, 14, 10), 'Snow', T(0, 1.32, 0)],
      [new THREE.SphereGeometry(0.33, 12, 9), 'Snow', T(0, 1.9, 0)],
      [new THREE.TorusGeometry(0.33, 0.07, 6, 16).rotateX(Math.PI / 2), 'Red', T(0, 1.66, 0)],
      [new THREE.ConeGeometry(0.06, 0.32, 6).rotateX(Math.PI / 2), 'Orange', T(0, 1.9, 0.42)],
      [new THREE.SphereGeometry(0.045, 6, 4), 'Ink', T(-0.11, 2.0, 0.29)],
      [new THREE.SphereGeometry(0.045, 6, 4), 'Ink', T(0.11, 2.0, 0.29)],
      [new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10), 'RockDark', T(0, 2.3, 0)],
      [new THREE.CylinderGeometry(0.34, 0.34, 0.04, 12), 'RockDark', T(0, 2.15, 0)],
      [new THREE.CylinderGeometry(0.025, 0.03, 0.9, 4).rotateZ(1.1), 'WoodDark', T(-0.75, 1.5, 0)],
      [new THREE.CylinderGeometry(0.025, 0.03, 0.9, 4).rotateZ(-1.1), 'WoodDark', T(0.75, 1.5, 0)],
    ];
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
      snowman: new Pool(S, parts(snowman), 60, 0.022),
      ice: new Pool(S, parts([[new THREE.PlaneGeometry(1.75, 1).rotateX(-Math.PI / 2), 'Glacier', T(0, 0.025, 0)]]), 30, 0, { shadow: false }),
    };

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

  // the avalanche: a tumbling wall of snow right across the canyon, with ice blocks, broken trees and the odd
  // surprised snowman in it. Its front is at the group's z = 0; it stretches back up the canyon (+z)
  buildAvalanche() {
    const balls = [];
    const r = mulberry32(9);
    for (let i = 0; i < 46; i++) {
      const rad = 1.2 + r() * 2.1;
      const row = Math.floor(i / 23);
      balls.push([new THREE.SphereGeometry(rad, 12, 9), r() < 0.25 ? 'SnowShade' : 'Snow', T(((i % 23) / 22 - 0.5) * 14 + (r() - 0.5), rad * 0.55 + r() * 2.6 + row * 2.2, rad * 0.4 + row * 4 + r() * 3)]);
    }
    for (let i = 0; i < 6; i++) balls.push(crystal(0.35, 1.3, 'Ice', { x: (r() - 0.5) * 11, y: 2 + r() * 3, z: 1 + r() * 4, tiltZ: r() * 2, spin: r() * 3 }));
    for (let i = 0; i < 3; i++) balls.push([new THREE.CylinderGeometry(0.2, 0.25, 3.2, 6).rotateZ(1 + r()), 'WoodDark', T((r() - 0.5) * 9, 3 + r() * 2, 2 + r() * 3)]);
    balls.push([new THREE.SphereGeometry(0.42, 10, 8), 'Snow', T(2.6, 4.6, 1.2)], [new THREE.SphereGeometry(0.3, 10, 8), 'Snow', T(2.6, 5.2, 1.2)], [new THREE.ConeGeometry(0.05, 0.25, 5).rotateX(Math.PI / 2), 'Orange', T(2.6, 5.2, 0.9)]);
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
      ghostify(this.ghost.root, 0.34);
      this.ghostAnim = new Animator(this.ghost);
      this.scene.add(this.ghost.root);
    }
  }

  buildUI(ui) {
    this.ui = document.createElement('div');
    this.ui.className = 'dash';
    this.ui.innerHTML = `
      <div class="dash-frost"></div>
      <div class="dash-top">
        <div class="pill big"><b class="dist">0</b><span>m</span></div>
        <div class="chase" title="How far behind you the avalanche is"><i class="wave"></i><div class="lane"><i class="me"></i></div><b class="gap">60 m</b></div>
        <div class="pill rush" title="Hold Shift to Rush"><span>Rush</span><i><u></u></i></div>
      </div>
      <div class="dash-track"></div>
      <div class="dash-stage"></div>
      <div class="dash-count"></div>
      <div class="dash-hint"><b>A D</b> lanes · <b>W</b> / <b>Space</b> jump · <b>S</b> slide · hold <b>Shift</b> to Rush · hold <b>Q</b> to look back · <b>Esc</b> pause</div>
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

  // a word across the screen: a new stage, breaking away, a surge
  banner(text, kind = '') {
    const el = this.$('.dash-stage');
    el.textContent = text;
    el.className = `dash-stage on ${kind}`;
    void el.offsetWidth;
    el.classList.add('pop');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => el.classList.remove('on'), 1900);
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
    this.lane = 1;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.slide = 0;
    this.gap = START_GAP;
    this.minGap = START_GAP;
    this.rush = 1;
    this.rushing = false;
    this.belly = 0;
    this.pop = 0;
    this.jumpQueued = false;
    this.stage = 0;
    this.away = false;
    this.surge = 0;
    this.nextSurge = 0;
    this.heartT = 0;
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
    root.rotation.set(0, Math.PI, 0, 'YXZ');
    this.anim.to('idle', { fade: 0 });
    this.puffs.clear();
    this.sparks.clear();
    this.avalanche.visible = true;
    this.avalanche.scale.setScalar(0.9);
    try {
      this.ghostData = JSON.parse(localStorage.getItem(ghostKey(seed)) ?? 'null');
      if (this.ghostData?.v !== 2) this.ghostData = null;
    } catch {
      this.ghostData = null;
    }
    this.ghost.root.visible = false;
    this.$('.dash-track').innerHTML = `${label}${this.ghostData ? ` · racing your best: <b>${this.ghostData.score} m</b>` : ''}`;
    this.setText('.dist', '0');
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
    this.hintT = setTimeout(() => hint.classList.add('fade'), 9000);
    return new Promise((resolve) => (this.resolveRun = resolve));
  }

  end(reason) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.reason = reason;
    this.overT = 0;
    this.rushing = false;
    if (reason === 'crevasse') {
      this.anim.to('jump', { once: true, fade: 0.08, timeScale: 0.6 });
      this.vy = -1;
    } else if (reason === 'quit') this.anim.to('idle', { fade: 0.3 });
    else this.anim.to('hit', { once: true, fade: 0.05 });
    sound.rumble(reason === 'quit' ? 0 : 1);
    const result = { distance: Math.floor(this.dist), flakes: 0, durationMs: Math.round(this.t * 1000), reason, stage: this.stage, closest: Math.max(0, Math.floor(this.minGap)) };
    const score = result.distance;
    if (this.daily) {
      try {
        const best = this.ghostData?.score ?? 0;
        if (score > best && this.record.length > 10) localStorage.setItem(ghostKey(this.seed), JSON.stringify({ v: 2, score, samples: this.record }));
        // keep only the latest few days of ghosts
        const keys = Object.keys(localStorage).filter((k) => k.startsWith('ft.ghost.dash.') && k !== ghostKey(this.seed));
        for (const k of keys.slice(0, Math.max(0, keys.length - 2))) localStorage.removeItem(k);
      } catch {
        /* storage blocked or full: no ghost */
      }
    }
    setTimeout(() => sound.rumble(0), 2400);
    setTimeout(() => this.resolveRun?.(result), reason === 'quit' ? 250 : 2700);
  }

  // a modal panel (kit.openPanel); resolves with the chosen button's key
  panel(title, rows, note, buttons) {
    return openPanel(this.$('.dash-panel'), title, rows, note, buttons);
  }

  // results: resolves true for "Run again", false for "Back to town"
  async showResults(result, verdict, { canAgain = true, note = '' } = {}) {
    const title = { avalanche: 'Caught by the avalanche!', crevasse: 'Into the crevasse!', hit: 'Wiped out!', quit: 'Run ended' }[result.reason] ?? 'Run over';
    const rows = [['Distance', `${result.distance} m`, 'score']];
    if (verdict?.best) rows.push(['Your best', verdict.prevBest ? `New! (was ${verdict.prevBest} m)` : 'New!', 'best']);
    else if (verdict?.prevBest) rows.push(['Your best', `${verdict.prevBest} m`]);
    rows.push(['Stage reached', `${result.stage + 1} · ${stageName(result.stage)}`]);
    rows.push(['Closest call', `${result.closest} m from the avalanche`]);
    if (verdict?.reward) rows.push(['Earned', `+${verdict.reward} Flakes${verdict.first ? ' (first run today: double!)' : ''}`, 'earn']);
    if (verdict?.rank) rows.push(['Rank today', `#${verdict.rank}`]);
    const cheer = verdict?.best ? 'Congratulations, a new best! ' : '';
    const pick = await this.panel(title, rows, cheer + note, [
      ['again', 'Run again', { primary: true, disabled: !canAgain, hotkey: ['Enter', 'Space'] }],
      ['back', 'Back to town', { hotkey: ['Escape'] }],
    ]);
    return pick === 'again';
  }

  async pause() {
    this.state = 'paused';
    sound.rumble(0);
    const pick = await this.panel('Paused', [], 'The avalanche waits for no yeti... except right now.', [
      ['resume', 'Keep running', { primary: true, hotkey: ['Escape', 'Enter'] }],
      ['quit', 'End run', { hotkey: ['KeyE'] }],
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
    sound.rumble(0);
  }

  // ---------------------------------------------------------------- track streaming
  spawnChunk() {
    const c = chunk(this.seed, this.nextChunk++);
    c.obstacles = c.obstacles.map((o) => ({ ...o, hit: false, spin: 0, passed: false }));
    this.chunks.push(c);
  }

  stream() {
    // keep the canyon behind you as far back as the avalanche (so it rolls down real ground)
    const behind = this.z + 9 + Math.max(0, this.gap);
    while (this.chunks.length && -(this.chunks[0].i + 1) * CHUNK > behind + 4) this.chunks.shift();
    while (this.chunks.length < AHEAD + 1 + Math.ceil(Math.max(0, this.gap) / CHUNK)) this.spawnChunk();
  }

  // where a moving snowman is now (x), and (for a wall) which lane is the gap
  snowX(o) {
    if (o.move === 'drift') return 1.9 * Math.sin(this.t * 0.8 + o.phase); // slides from side to side
    if (o.move === 'hop') {
      if (o.hopAt === undefined) return LANES[o.lane];
      const k = clamp01((this.t - o.hopAt - 0.6) / 0.35); // a wobble first, then the hop
      return LANES[o.lane] + (LANES[o.to] - LANES[o.lane]) * ease(k);
    }
    return LANES[o.lane];
  }
  wallGap(o) {
    const gx = 1.9 * Math.sin(this.t * 0.9 + o.phase);
    return gx < -0.95 ? 0 : gx > 0.95 ? 2 : 1;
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
        if (o.hit && (o.type === 'block' || o.type === 'roller' || o.type === 'snowman')) continue; // smashed
        if (o.type === 'roller') P.roller.push(m4.compose(V(LANES[o.lane], 0.92, o.z), q.setFromEuler(this.e.set(o.spin, 0, 0)), this.one));
        else if (o.type === 'crevasse') {
          const pair = c.obstacles.find((p) => p !== o && p.type === 'crevasse' && p.z === o.z && Math.abs(p.lane - o.lane) === 1);
          if (!pair) P.crevasse.push(m4.makeTranslation(LANES[o.lane], 0, o.z));
          else if (o.lane < pair.lane) P.crevasse2.push(m4.makeTranslation((LANES[o.lane] + LANES[pair.lane]) / 2, 0, o.z));
        } else if (o.type === 'snowman') {
          // drifters sway as they slide; hoppers wobble before they hop, and hop in an arc
          const wob = o.hopAt !== undefined && this.t - o.hopAt < 0.6 ? Math.sin((this.t - o.hopAt) * 40) * 0.18 : Math.sin(time * 2 + o.phase) * 0.05;
          const hopK = o.hopAt !== undefined ? clamp01((this.t - o.hopAt - 0.6) / 0.35) : 0;
          P.snowman.push(m4.compose(V(this.snowX(o), Math.sin(hopK * Math.PI) * 0.9, o.z), q.setFromEuler(this.e.set(0, 0, wob)), this.one));
        } else if (o.type === 'wall') {
          const gap = this.wallGap(o);
          for (let lane = 0; lane < 3; lane++) if (lane !== gap) P.snowman.push(m4.compose(V(LANES[lane], 0, o.z), q.setFromEuler(this.e.set(0, 0, Math.sin(time * 2.4 + lane) * 0.05)), this.one));
        } else if (o.type === 'ice') P.ice.push(m4.compose(V(LANES[o.lane], 0, o.z - o.len / 2), q.identity(), V(1, 1, o.len)));
        else P[o.type].push(m4.makeTranslation(o.type === 'log' || o.type === 'arch' ? 0 : LANES[o.lane], 0, o.z));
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
        sound.play(c > 0 ? 'beep' : 'go');
      }
      el.classList.add('on');
      if (this.countdown <= 0) {
        this.state = 'run';
        this.anim.to('run', { timeScale: 1.5 });
        setTimeout(() => el.classList.remove('on'), 350);
        if (!this.resumed) this.banner(`Stage 1 · ${stageName(0)}`);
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
    this.lookBack = this.state === 'run' && input.keys.has('KeyQ');
    this.stream();
    this.draw(time);
    this.placeAvalanche(dt);
    this.updateCamera(dt, time);
    const pos = this.yeti.root.position;
    const st = this.dayNight.update(phase, this.camera, this.focus.set(pos.x, 0, this.z - 14), time);
    this.snow.update(dt, this.camera);
    this.puffs.update(dt);
    this.sparks.update(dt);
    this.hud();
    return st;
  }

  // the chase bar, the Rush meter, the frost; the roar of the avalanche
  hud() {
    const g = Math.max(0, this.gap);
    this.setText('.gap', `${Math.floor(g)} m`);
    const where = `${Math.round(clamp01(g / MAX_GAP) * 100)}%`;
    if (this.ui$.where !== where) {
      this.ui$.where = where;
      this.$('.chase .me').style.left = where;
      const chase = this.$('.chase');
      chase.classList.toggle('near', g < 40);
      chase.classList.toggle('close', g < 15);
    }
    const rush = `${Math.round(this.rush * 100)}%`;
    if (this.ui$.rush !== rush || this.ui$.rushing !== this.rushing) {
      this.ui$.rush = rush;
      this.ui$.rushing = this.rushing;
      this.$('.rush u').style.width = rush;
      this.$('.rush').classList.toggle('on', this.rushing);
      this.$('.rush').classList.toggle('low', this.rush < RUSH.min);
    }
    const near = this.state === 'run' || this.state === 'over' ? smoothstep(28, 4, g) : 0;
    const frost = String(Math.round(Math.min(0.85, near * 0.9) * 100) / 100);
    if (this.ui$.frost !== frost) {
      this.ui$.frost = frost;
      this.$('.dash-frost').style.opacity = frost;
    }
    if (this.state === 'run') sound.rumble(smoothstep(70, 5, g));
  }

  step(dt, input) {
    this.t += dt;
    const runV = speedAt(this.t);
    let v = runV;
    const stumbling = this.t < this.slowUntil;
    if (stumbling) v *= 0.55 + 0.45 * (1 - (this.slowUntil - this.t) / 1.1);
    // Rush: hold Shift to dive onto your belly, while the meter lasts; let go and you pop back up
    const shift = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    if (shift && !this.rushing && this.rush > RUSH.min && this.y <= 0.001 && !stumbling && this.pop <= 0) {
      this.rushing = true;
      this.slide = 0;
      this.anim.to('bellyslide', { fade: 0.12 });
      sound.play('whoosh');
      this.puffs.emit(this.x, 0.2, this.z, 10, { vy: 1.4, spread: 1.6, size: 0.6, life: 0.6 });
    }
    if (this.rushing && (!shift || this.rush <= 0)) {
      this.rushing = false;
      this.pop = 0.25;
    }
    this.rush = this.rushing ? Math.max(0, this.rush - dt / RUSH.drain) : Math.min(1, this.rush + dt / RUSH.fill);
    if (this.rushing) v *= RUSH.boost;
    this.v = v;
    this.z -= v * dt;
    this.dist += v * dt;

    // the avalanche: it closes the gap when it's faster than you, falls back when you're faster
    const av = runV * avalancheFactor(this.dist) + (this.surge > this.t ? 6 : 0);
    this.gap = Math.min(MAX_GAP, this.gap + (v - av) * dt);
    this.minGap = Math.min(this.minGap, this.gap);
    if (this.gap <= 0 && !(import.meta.env.DEV && this.god)) return this.end('avalanche');
    const stage = stageAt(this.dist);
    if (stage !== this.stage) {
      this.stage = stage;
      this.banner(stage === 3 ? `Stage 4 · ${stageName(3)}: one hit ends the run!` : `Stage ${stage + 1} · ${stageName(stage)}`, stage >= 3 ? 'hot' : '');
      if (stage >= 4) this.nextSurge = this.t + 8;
    }
    // past stage 4 the avalanche surges every so often
    if (stage >= 4 && this.t > this.nextSurge) {
      this.surge = this.t + 2;
      this.nextSurge = this.t + 16 + Math.random() * 10;
      this.banner("It's speeding up!", 'hot');
      this.shake = 0.35;
    }
    if (this.gap > 50 && !this.away) {
      this.away = true;
      this.banner('Breaking away!', 'good');
      sound.play('away');
    } else if (this.gap < 38) this.away = false;
    // a heartbeat when it's right behind you
    if (this.gap < 12) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.32 + (this.gap / 12) * 0.45;
        sound.play('heart', 1 - this.gap / 14);
      }
    }

    // lanes (slower on your belly, and they slide on ice)
    if (input.consume('KeyA') || input.consume('ArrowLeft')) this.lane = Math.max(0, this.lane - 1);
    if (input.consume('KeyD') || input.consume('ArrowRight')) this.lane = Math.min(2, this.lane + 1);
    const wantJump = input.consume('Space') || input.consume('KeyW') || input.consume('ArrowUp');
    const wantSlide = input.consume('KeyS') || input.consume('ArrowDown');
    const grounded = this.y <= 0.001;
    if (wantJump && grounded) {
      if (this.rushing) {
        // on your belly you can't jump: pop up first, then jump
        this.rushing = false;
        this.pop = 0.25;
        this.jumpQueued = true;
      } else if (this.pop > 0) this.jumpQueued = true;
      else this.jump();
    }
    if (this.pop > 0) {
      this.pop -= dt;
      if (this.pop <= 0 && this.jumpQueued) {
        this.jumpQueued = false;
        this.jump();
      }
    }
    if (wantSlide && !this.rushing) {
      if (!grounded) this.vy = Math.min(this.vy, -14); // slam down
      this.slide = SLIDE_T;
      this.anim.to('slide', { fade: 0.08 });
    }
    const wasAir = this.y > 0;
    this.vy -= GRAVITY * dt;
    this.y = Math.max(0, this.y + this.vy * dt);
    if (this.y === 0) {
      this.vy = 0;
      if (wasAir) {
        this.puffs.emit(this.x, 0.08, this.z, 10, { vy: 0.9, spread: 2.2, size: 0.6, life: 0.6 });
        sound.play('land');
      }
    }
    this.slide = Math.max(0, this.slide - dt);
    const onIce = this.onIce();
    const prevX = this.x;
    this.x += (LANES[this.lane] - this.x) * (1 - Math.exp(-dt * (this.rushing ? 7 : onIce ? 4 : 15)));
    const lateral = (this.x - prevX) / Math.max(dt, 1e-3);
    // the body: upright, or laid out on its belly head first (pivoting about the chest)
    this.belly += ((this.rushing ? 1 : 0) - this.belly) * Math.min(1, dt / (this.rushing ? 0.12 : 0.1));
    const root = this.yeti.root;
    root.position.set(this.x, this.y + this.belly * 0.32, this.z + this.belly * 1.15);
    root.rotation.set(this.belly * (Math.PI / 2), Math.PI - lateral * 0.045, -lateral * 0.03, 'YXZ');
    const busy = stumbling && this.anim.name === 'hit';
    if (!this.rushing && this.y === 0 && this.slide === 0 && !busy) {
      const name = this.lookBack ? 'lookback' : 'run';
      this.anim.to(name, { timeScale: 0.85 + v / 13, fade: 0.12 });
    }

    // snow kicked up by the feet (a spray while sliding, a bow wave on your belly)
    this.kickT -= dt;
    if (this.y === 0 && this.kickT <= 0) {
      const sl = this.slide > 0 || this.rushing;
      this.kickT = sl ? 0.03 : 0.09;
      this.puffs.emit(this.x + (Math.random() - 0.5) * 0.5, 0.08, this.z + (this.rushing ? -0.9 : 0.3), sl ? 3 : 1, { vy: sl ? 1.6 : 1.0, vz: 2.5, spread: this.rushing ? 1.4 : 0.8, size: sl ? 0.5 : 0.4, life: 0.5 });
    }

    // obstacles: moving ones move, then hits, near misses and passes
    const low = this.slide > 0 || this.rushing;
    for (const c of this.chunks) {
      for (const o of c.obstacles) {
        if (o.type === 'roller' && !o.hit && o.z < this.z + 8 && o.z > this.z - 90) {
          o.z += 6 * dt; // rolling at you
          o.spin += (6 / 0.92) * dt;
        }
        if (o.type === 'snowman' && o.move === 'hop' && o.hopAt === undefined && o.z < this.z && o.z > this.z - 24) {
          // it's seen you: a wobble, then it hops into your lane (or, if it's in yours already, across it)
          o.hopAt = this.t;
          o.to = this.lane !== o.lane ? this.lane : o.lane === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
        }
        if (o.hit || o.type === 'ice') continue;
        const ox = o.type === 'log' || o.type === 'arch' ? this.x : o.type === 'snowman' ? this.snowX(o) : LANES[o.lane];
        // gone by: a near miss tops up the Rush meter
        if (!o.passed && o.z > this.z + 1.3) {
          o.passed = true;
          const across = Math.abs(this.x - ox);
          const close = o.type === 'log' || o.type === 'arch' || o.type === 'wall' || (across > 0.9 && across < 2.4);
          if (close && o.type !== 'crevasse') {
            this.rush = Math.min(1, this.rush + RUSH.nearMiss);
            this.sparks.emit(this.x, 1.2, this.z - 0.5, 5, { vy: 1.4, spread: 1.2, size: 0.35, life: 0.4, color: 0x7cd8ff, kind: 1, drag: 3 });
          }
          continue;
        }
        const dz = Math.abs(this.z - o.z);
        if (dz > 1.4) continue;
        if (o.type === 'wall') {
          if (dz < 0.7 && Math.abs(this.x - LANES[this.wallGap(o)]) > 0.95) this.strike(o);
          if (this.state === 'over') return;
          continue;
        }
        const inLane = o.type === 'log' || o.type === 'arch' || Math.abs(this.x - ox) < 0.95;
        if (!inLane) continue;
        if (o.type === 'crevasse') {
          if (dz < 1.05 && this.y < 0.12 && !(import.meta.env.DEV && this.god)) return this.end('crevasse');
          continue;
        }
        if (dz > (o.type === 'roller' ? 0.95 : 0.7)) continue;
        const clear = (o.type === 'log' && this.y > 0.6) || (o.type === 'arch' && low);
        if (!clear) this.strike(o);
        if (this.state === 'over') return;
      }
    }
    this.setText('.dist', String(Math.floor(this.dist)));

    // ghost recording (10 Hz): [t, x, y, 0 run | 1 slide | 2 belly, distance]
    this.recT += dt;
    if (this.recT >= 0.1) {
      this.recT = 0;
      this.record.push([Math.round(this.t * 100) / 100, Math.round(this.x * 100) / 100, Math.round(this.y * 100) / 100, this.rushing ? 2 : this.slide > 0 ? 1 : 0, Math.round(this.dist * 10) / 10]);
    }
  }

  jump() {
    this.vy = JUMP_V;
    this.slide = 0;
    this.anim.to('jump', { once: true, fade: 0.06, timeScale: 1.75 });
    this.puffs.emit(this.x, 0.1, this.z, 6, { vy: 1.2, spread: 1.4, size: 0.55, life: 0.55 });
    sound.play('jump');
  }

  // on an icy patch? (lane changes slide)
  onIce() {
    for (const c of this.chunks) {
      for (const o of c.obstacles) {
        if (o.type === 'ice' && this.z < o.z && this.z > o.z - o.len && Math.abs(this.x - LANES[o.lane]) < 1) return true;
      }
    }
    return false;
  }

  strike(o) {
    if (import.meta.env.DEV && this.god) return; // soak tests only: never in a production build
    o.hit = true;
    const x = o.type === 'log' || o.type === 'arch' || o.type === 'wall' ? this.x : o.type === 'snowman' ? this.snowX(o) : LANES[o.lane];
    const smash = o.type === 'block' || o.type === 'roller' || o.type === 'snowman' || o.type === 'wall';
    this.puffs.emit(x, 1.0, o.z, smash ? 22 : 10, { vy: 2.4, vz: -2, spread: 3, size: smash ? 0.7 : 0.5, life: 0.8, color: o.type === 'block' ? 0xbfe6ff : 0xffffff, gravity: smash ? 6 : 0, drag: 1.5 });
    this.shake = 0.45;
    sound.play('crash');
    this.rushing = false;
    // from stage 4, one hit and that's it
    if (this.stage >= 3) {
      this.end('hit');
      return;
    }
    // before that: you stumble, and the avalanche surges closer
    this.slowUntil = this.t + 1.1;
    this.gap -= 10;
    this.anim.to('hit', { once: true, fade: 0.05, timeScale: 1.3 });
    if (this.gap <= 0) this.end('avalanche');
  }

  // where the wall of snow is: right behind you at the gap, bigger and louder the closer it gets
  placeAvalanche(dt) {
    const a = this.avalanche;
    if (this.state === 'over' && this.reason !== 'quit') return; // the finale rolls it
    const g = Math.max(0, this.gap);
    a.visible = this.active;
    a.position.set(0, 0, this.z + g + 0.6);
    a.scale.setScalar(0.9 + smoothstep(40, 5, g) * 0.35);
    this.tumble(a, performance.now() / 1000);
    // powder blowing off its front, and (close up) streaming past you
    if (this.state === 'run' && Math.random() < 0.8) {
      this.puffs.emit((Math.random() - 0.5) * 13, 0.6 + Math.random() * 4, a.position.z - 1, 1, { vz: -this.v - 2, vy: 1.2, spread: 1.4, size: 2.0, life: 0.9, color: 0xf5f9ff, drag: 0.8 });
      if (g < 14 && Math.random() < 0.6) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.puffs.emit(this.x + side * (2 + Math.random() * 2.5), 0.3 + Math.random() * 1.4, this.z + 6, 1, { vz: -(this.v + 4), vy: 0.3, spread: 0.5, size: 1.0, life: 1.0, color: 0xf3f8ff, drag: 0.3 });
      }
    }
  }

  // the snow churns as it comes (each part bobs and rocks a little; spinning them would roll the whole wave into
  // the ground, since they're merged about its front)
  tumble(a, t, k = 1) {
    a.children.forEach((m, i) => {
      m.position.y = Math.abs(Math.sin(t * 3.1 + i * 1.7)) * 0.3 * k;
      m.rotation.x = Math.sin(t * 2.3 + i) * 0.035 * k;
      m.rotation.z = Math.sin(t * 1.7 + i * 2.1) * 0.02 * k;
    });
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
    a.visible = true;
    const stop = this.reason === 'crevasse' ? this.z + 3.5 : this.z - 2; // never roll into the camera
    if (a.position.z > stop) a.position.z = Math.max(stop, a.position.z - Math.max(14, this.v + 6) * dt);
    a.scale.setScalar(Math.min(1.3, a.scale.x + dt * 0.25));
    this.tumble(a, performance.now() / 1000, 2);
    const front = a.position.z;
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
    const belly = b[3] === 2;
    g.visible = Math.abs(gd - this.dist) < 60;
    g.position.set(a[1] + (b[1] - a[1]) * k, gy + (belly ? 0.32 : 0), -gd + (belly ? 1.15 : 0));
    g.rotation.set(belly ? Math.PI / 2 : 0, Math.PI, 0, 'YXZ');
    const name = belly ? 'bellyslide' : b[3] ? 'slide' : gy > 0.15 ? 'jump' : 'run';
    if (this.ghostAnim.name !== name) this.ghostAnim.to(name, { once: name === 'jump', fade: 0.1, timeScale: name === 'jump' ? 1.75 : name === 'bellyslide' ? 1 : 1.6 });
    this.ghost.mixer.update(dt);
  }

  updateCamera(dt, time) {
    const cam = this.camera;
    const v = this.state === 'run' ? this.v : speedAt(0);
    cam.fov = 58 + Math.max(0, v - 9) * 0.85;
    this.shake = Math.max(0, this.shake - dt);
    const close = this.state === 'run' ? smoothstep(26, 4, this.gap) : 0;
    const sh = this.shake * 0.5 + close * 0.07;
    // the chase camera; as the avalanche closes in it rises and pulls back behind the wave, so you see it at the
    // bottom of the screen with your yeti running for its life beyond it
    const open = this.state === 'run' ? smoothstep(26, 12, this.gap) : 0;
    // up over the front of the wave, looking down past it at your yeti
    // (the wave is about 6.5 m tall: the camera goes just over its crest, so its front fills the bottom of the screen)
    const back = 7.2 + open * Math.max(0, this.gap + 4 - 7.2);
    const pos = V(this.x * 0.55, 3.15 + this.y * 0.4 + open * 7, this.z + back);
    const look = V(this.x * 0.35 + 0, 1.3 + this.y * 0.25 - open * 0.3, this.z - 10 + open * 7);
    if (this.lookBack) {
      // a glance over your shoulder: the wall of snow coming down the canyon at you
      pos.set(this.x * 0.6 + 1.2, 2.6, this.z - 5.5);
      look.set(this.x * 0.4, 2.2, this.z + Math.min(this.gap, 60) * 0.6 + 6);
    } else if (this.state === 'countdown' && !this.resumed) {
      // swing round your yeti (an ellipse that stays inside the canyon) from a front view to the chase camera:
      // the avalanche breaking loose up the canyon behind it
      const k = ease(clamp01(1 - (this.countdown - 0.3) / 2.9));
      const a = (1 - k) * Math.PI * 0.94;
      const orbit = V(this.x + Math.sin(a) * 3.3, 1.9 + 1.25 * k + Math.sin(a) * 0.9, this.z + Math.cos(a) * (5.4 + 1.8 * k));
      pos.lerpVectors(orbit, pos, k * k);
      look.lerpVectors(V(this.x, 1.6, this.z + 12), look, k * k * k);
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
    cam.position.lerp(pos, this.lookBack || this.state !== 'run' ? 1 : 1 - Math.exp(-dt * 12));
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

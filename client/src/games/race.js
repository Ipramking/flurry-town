// Snow Race: a downhill snowboard time trial on "Flurry Peak" (shared/race-track.js), against ghosts.
// Steer with A/D (the board turns relative to the run, so curves follow themselves; the skill is the line),
// W to tuck, S to brake, Space to ollie (or pop off a kicker's lip). In the air A/D spin and W grabs: land
// square for a speed bonus, land sideways and you wipe out. Boost pads, Flakes, trees and rocks in the run,
// checkpoint splits against your best, and the server checks the time against a perfect run.
import { sound } from '../audio/sound.js';
import * as THREE from 'three';
import { flakeGeometry } from '../game/flake-shape.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildYeti } from '../game/yeti-model.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti, Animator } from '../game/yeti.js';
import { DayNight } from '../game/daynight.js';
import { Snowfall } from '../game/snow.js';
import { Puffs, Glows } from '../game/fx.js';
import { textTexture } from '../game/world.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UP, V, T, parts, Pool, prop, cullable, openPanel, ghostify, ease, clamp01 } from './kit.js';
import * as R from '../../../shared/race-track.js';

const GHOST_KEY = 'ft.ghost.race.v1';
const SEG = 120; // metres of track per terrain mesh (frustum culling)
const AHEAD = 330; // props drawn this far down the run
const BEHIND = 40;
const fmt = (ms) => {
  const t = Math.max(0, ms) / 1000;
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(2).padStart(5, '0')}`;
};
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const F = () => ({});

// world position of track coordinates (s, u) at height y (absolute)
function place(s, u, y, out = V()) {
  const f = R.frame(s, F());
  return out.set(f.x + f.rx * u, y, f.z + f.rz * u);
}

function treeParts() {
  return parts([
    [new THREE.CylinderGeometry(0.22, 0.3, 1.2, 6), 'WoodDark', T(0, 0.6, 0)],
    [new THREE.ConeGeometry(1.5, 2.4, 7), 'Pine', T(0, 2.1, 0)],
    [new THREE.ConeGeometry(1.12, 2.0, 7), 'Pine', T(0, 3.2, 0)],
    [new THREE.ConeGeometry(0.72, 1.5, 7), 'Pine', T(0, 4.15, 0)],
    [new THREE.ConeGeometry(0.42, 0.62, 7), 'Snow', T(0, 4.66, 0)],
  ]);
}

export class SnowRace {
  constructor(renderer, gltf, { ui }) {
    this.renderer = renderer;
    this.gltf = gltf;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1400);
    this.dayNight = new DayNight(this.scene, { shadowSize: 1024 });
    this.scene.fog.near = 70;
    this.scene.fog.far = 300;
    this.snow = new Snowfall(this.scene, 1100);
    this.puffs = new Puffs(this.scene, 520);
    this.sparks = new Puffs(this.scene, 200, { additive: true });
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.eul = new THREE.Euler();
    this.time = 0;
    this.focus = V();
    this.camPos = V();
    this.camLook = V();
    this.active = false;
    this.look = null;
    this.ui$ = {};
    this.course = R; // read by the headless test's autopilot
    this.buildUI(ui);
    this.ready = this.load();
  }

  async load() {
    const loader = new GLTFLoader();
    const board = await loader.loadAsync('/models/snowboard.glb');
    const lod = buildYeti({ lod: 1 }); // ghosts and other riders: the lighter build of the code yeti
    // bake the board's part colours into vertex colours: 2 draw calls (+1 ink) instead of 8 (+8)
    board.scene.updateMatrixWorld(true);
    const solid = [];
    const glow = [];
    let glowMat = null;
    board.scene.traverse((o) => {
      if (!o.isMesh) return;
      let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (g.index) g = g.toNonIndexed();
      if (o.material.name.startsWith('Emit')) {
        glow.push(g);
        glowMat = o.material;
        return;
      }
      const c = o.material.color;
      const col = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      solid.push(g);
    });
    const tpl = new THREE.Group();
    tpl.userData.outline = 0.01;
    const body = new THREE.Mesh(mergeGeometries(solid), new THREE.MeshStandardMaterial({ name: 'Board', color: 0xffffff, vertexColors: true }));
    const edge = new THREE.Mesh(mergeGeometries(glow), glowMat);
    for (const m of [body, edge]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.scale.set(1.25, 1, 1.12); // a longer board for the taller code-built yeti (its feet sit wider apart)
      tpl.add(m);
    }
    applyToon(tpl);
    this.boardTpl = tpl;
    this.lod = lod;
    this.buildCourse();
  }

  // ---------------------------------------------------------------- the course
  buildCourse() {
    const S = this.scene;
    // terrain: a ribbon along the centre line, in segments so the ones behind you are culled
    const FLOOR = 10; // floor columns each side of the centre line
    const across = (w) => {
      const b = R.BANK;
      const us = [];
      for (let i = 0; i <= FLOOR; i++) us.push((w * i) / FLOOR);
      us.push(w + b * 0.33, w + b * 0.66, w + b, w + b + 4, w + b + 12, w + b + 30, w + b + 60, w + b + 110);
      return [...us.slice(1).map((u) => -u).reverse(), ...us];
    };
    const cols = across(9).length;
    const snow = mat('Snow');
    snow.color.set(0xffffff);
    snow.vertexColors = true;
    // groomed piste: soft corduroy stripes; banks in shade blue; powder white on the shoulders
    const tones = { a: new THREE.Color('#e2ecf7'), b: new THREE.Color('#f3f7fc'), edge: new THREE.Color('#cfdff0'), bank: new THREE.Color('#d6e4f2'), top: new THREE.Color('#eef4fb'), powder: new THREE.Color('#f7faff') };
    const colourAt = (j, u, w) => {
      const a = Math.abs(u);
      if (a <= w - 0.01) return j % 2 ? tones.a : tones.b;
      if (a <= w + 0.01) return tones.edge;
      if (a <= w + R.BANK + 0.01) return tones.bank.clone().lerp(tones.top, (a - w) / R.BANK);
      return tones.powder;
    };
    const step = 1.5;
    for (let s0 = 0; s0 < R.LENGTH - 1; s0 += SEG) {
      const rows = [];
      for (let s = s0; s <= Math.min(R.LENGTH - 1, s0 + SEG); s += step) rows.push(s);
      const pos = new Float32Array(rows.length * cols * 3);
      const col = new Float32Array(rows.length * cols * 3);
      let k = 0;
      const f = {};
      for (const s of rows) {
        R.frame(s, f);
        const w = R.widthAt(s);
        across(w).forEach((u, j) => {
          const c = colourAt(j, u, w);
          col[k] = c.r;
          col[k + 1] = c.g;
          col[k + 2] = c.b;
          pos[k++] = f.x + f.rx * u;
          pos[k++] = f.y + R.bankLift(s, u);
          pos[k++] = f.z + f.rz * u;
        });
      }
      const idx = [];
      for (let r = 0; r < rows.length - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c;
          const b2 = a + cols;
          idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, snow);
      mesh.receiveShadow = true;
      mesh.userData.outline = 0;
      const grp = new THREE.Group();
      grp.add(mesh);
      applyToon(grp, { outline: false });
      mesh.frustumCulled = true;
      g.computeBoundingSphere();
      S.add(grp);
    }

    // valley floor far below and a ring of peaks, so the view down the mountain never ends in nothing
    const lowY = R.frame(R.LENGTH - 1).y - 40;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), mat('SnowShade'));
    floor.position.set(0, lowY, -700);
    floor.userData.outline = 0;
    const fg = new THREE.Group();
    fg.add(floor);
    const r = mulberry(7);
    const peaks = [];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      const rad = 700 + r() * 300;
      const h = 220 + r() * 260;
      const x = Math.sin(a) * rad;
      const z = -650 + Math.cos(a) * rad * 1.15;
      const ry = r() * 3;
      peaks.push([new THREE.ConeGeometry(120 + r() * 90, h, 7), 'SnowShade', T(x, lowY + h / 2 - 20, z, ry)]);
      peaks.push([new THREE.ConeGeometry((120 + 40) * 0.36, h * 0.36, 7), 'Snow', T(x, lowY + h - 20 - h * 0.18 + 1, z, ry)]);
    }
    for (const [geo, name] of parts(peaks)) fg.add(new THREE.Mesh(geo, mat(name)));
    applyToon(fg, { outline: false });
    fg.traverse((o) => {
      if (o.material) o.material.fog = o === floor;
    });
    S.add(fg);

    // props drawn only near you: trees and boulders on the shoulders, course poles at the edges
    const n = Math.floor(R.LENGTH / 4);
    const rr = mulberry(11);
    this.shoulder = [];
    for (let k = 0; k < n; k++) {
      const s = k * 4 + rr() * 4;
      for (const side of [-1, 1]) {
        if (rr() < 0.25) continue;
        const u = side * (R.widthAt(s) + R.BANK + 3 + rr() * rr() * 42);
        const kind = rr() < 0.12 ? 'rock' : 'tree';
        this.shoulder.push({ s, u, kind, sc: 0.8 + rr() * 0.8, ry: rr() * 6.28 });
      }
    }
    this.shoulder.sort((a, b) => a.s - b.s);
    this.poles = [];
    for (let s = R.START_S + 6; s < R.FINISH; s += 9) for (const side of [-1, 1]) this.poles.push({ s, u: side * (R.widthAt(s) + 0.6), c: Math.floor(s / 9) % 2 });
    const rockParts = () =>
      parts([
        [new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.8, 1), 'RockDark'],
        [new THREE.IcosahedronGeometry(1, 0).scale(1.0, 0.35, 0.85), 'Snow', T(0.05, 0.55, 0)],
      ]);
    const poleParts = (flag) =>
      parts([
        [new THREE.CylinderGeometry(0.05, 0.06, 1.6, 6), 'EyeWhite', T(0, 0.8, 0)],
        [new THREE.BoxGeometry(0.02, 0.36, 0.5), flag, T(0, 1.35, 0.25)],
      ]);
    this.pools = {
      tree: new Pool(S, treeParts(), 420, 0.03),
      rock: new Pool(S, rockParts(), 120, 0.03),
      poleA: new Pool(S, poleParts('Orange'), 90, 0.012),
      poleB: new Pool(S, poleParts('Cyan'), 90, 0.012),
      flake: new Pool(S, [[flakeGeometry(0.34, 0.06), 'EmitCyan']], 120, 0, { shadow: false }),
    };
    this.dayNight.collectEmissives(this.pools.flake.group);

    // in-run obstacles: one prop each, placed once
    const snowmanParts = () =>
      parts([
        [new THREE.SphereGeometry(0.62, 12, 9), 'Snow', T(0, 0.55, 0)],
        [new THREE.SphereGeometry(0.46, 12, 9), 'Snow', T(0, 1.35, 0)],
        [new THREE.SphereGeometry(0.33, 12, 9), 'Snow', T(0, 1.98, 0)],
        [new THREE.ConeGeometry(0.07, 0.38, 7).rotateX(Math.PI / 2), 'Orange', T(0, 2.0, 0.44)],
        [new THREE.CylinderGeometry(0.22, 0.24, 0.32, 10), 'Ink', T(0, 2.38, 0)],
        [new THREE.CylinderGeometry(0.36, 0.36, 0.04, 12), 'Ink', T(0, 2.23, 0)],
        [new THREE.TorusGeometry(0.4, 0.08, 6, 14).rotateX(Math.PI / 2), 'Red', T(0, 1.72, 0)],
        [new THREE.SphereGeometry(0.05, 6, 4), 'Ink', T(-0.12, 2.06, 0.3)],
        [new THREE.SphereGeometry(0.05, 6, 4), 'Ink', T(0.12, 2.06, 0.3)],
      ]);
    this.pools.snowman = new Pool(S, snowmanParts(), 8, 0.025);
    this.obstacles = R.OBSTACLES.map(([s, u, radius, kind]) => {
      const f = R.frame(s, F());
      // faces up the hill, toward you
      return { s, u, radius, kind, p: place(s, u, R.surfaceY(s, u) - 0.05), ry: Math.atan2(-f.hx, -f.hz), sc: kind === 'rock' ? radius * 1.1 : 1, hitAt: -9 };
    });

    // kickers: snow ramps with an ice lip and two flags
    for (const [lip, len, height, u0, u1] of R.KICKERS) {
      const w = R.widthAt(lip);
      const ua = Math.max(u0, -w);
      const ub = Math.min(u1, w);
      const ns = 12;
      const nu = 8;
      const top = [];
      const pos = [];
      for (let i = 0; i <= ns; i++) {
        const s = lip - len + (len * i) / ns;
        for (let j = 0; j <= nu; j++) {
          const u = ua + ((ub - ua) * j) / nu;
          const p = place(s, u, R.frame(s).y + R.bankLift(s, u) + R.kickerLift(Math.min(s, lip), u) + 0.02);
          top.push(p);
          pos.push(p.x, p.y, p.z);
        }
      }
      const idx = [];
      for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) {
        const a = i * (nu + 1) + j;
        idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
      // the lip face: from the ramp's top edge straight down to the snow
      const base = pos.length / 3;
      for (let j = 0; j <= nu; j++) {
        const t = top[ns * (nu + 1) + j];
        const u = ua + ((ub - ua) * j) / nu;
        pos.push(t.x, t.y, t.z);
        const b2 = place(lip + 0.05, u, R.frame(lip).y + R.bankLift(lip, u) - 0.05);
        pos.push(b2.x, b2.y, b2.z);
      }
      const lipIdx = [];
      for (let j = 0; j < nu; j++) {
        const a = base + j * 2;
        lipIdx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      }
      const gTop = new THREE.BufferGeometry();
      gTop.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gTop.setIndex(idx);
      gTop.computeVertexNormals();
      const gLip = new THREE.BufferGeometry();
      gLip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gLip.setIndex(lipIdx);
      gLip.computeVertexNormals();
      const k = new THREE.Group();
      k.userData.outline = 0.025;
      k.add(new THREE.Mesh(gTop, mat('Snow')), new THREE.Mesh(gLip, mat('Ice')));
      // a cyan stripe along the lip so you can read it at speed
      const stripe = [];
      for (let j = 0; j < nu; j++) {
        const a = top[ns * (nu + 1) + j];
        const b2 = top[ns * (nu + 1) + j + 1];
        const mid = a.clone().add(b2).multiplyScalar(0.5);
        const len2 = a.distanceTo(b2);
        const g = new THREE.BoxGeometry(len2 + 0.02, 0.06, 0.35);
        const m = new THREE.Matrix4().lookAt(a, b2, UP);
        m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
        m.setPosition(mid.x, mid.y + 0.02, mid.z);
        stripe.push([g, 'EmitCyan', m]);
      }
      for (const u of [ua - 0.6, ub + 0.6]) {
        const p = place(lip, u, R.frame(lip).y + R.bankLift(lip, u));
        stripe.push([new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), 'EyeWhite', T(p.x, p.y + 1.1, p.z)]);
        stripe.push([new THREE.BoxGeometry(0.03, 0.5, 0.7), 'Orange', T(p.x, p.y + 1.95, p.z + 0.35)]);
      }
      for (const [g, name] of parts(stripe)) k.add(new THREE.Mesh(g, mat(name)));
      k.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      applyToon(k);
      S.add(cullable(k));
    }

    // boost pads: glowing chevrons on the snow, with halos
    const glows = [];
    const chev = [];
    for (const [s, u] of R.BOOSTS) {
      const f = R.frame(s, F());
      const yaw = Math.atan2(f.hx, f.hz);
      for (let c = 0; c < 3; c++) {
        const p = place(s + c * 0.9 - 0.9, u, R.surfaceY(s + c * 0.9 - 0.9, u) + 0.05);
        for (const sd of [-1, 1]) {
          const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw + sd * 0.7, 0)), V(1, 1, 1));
          m.multiply(new THREE.Matrix4().makeTranslation(sd * 0.32, 0, 0));
          chev.push([new THREE.BoxGeometry(0.9, 0.04, 0.24), 'EmitCyan', m]);
        }
      }
      const g = place(s, u, R.surfaceY(s, u) + 0.4);
      glows.push([g.x, g.y, g.z, 0x7cd8ff, 4.5]);
    }
    const pads = prop(chev, 0, { shadow: false });
    S.add(pads);
    this.dayNight.collectEmissives(pads);

    // checkpoint banners, the start gate and the finish arch
    const banner = (s, text, color, { big = false } = {}) => {
      const w = R.widthAt(s) + 1.2;
      const y0 = R.frame(s).y;
      const h = big ? 6.5 : 5.2;
      const L = [];
      for (const u of [-w, w]) {
        const p = place(s, u, y0 + R.bankLift(s, u));
        L.push([new THREE.CylinderGeometry(0.22, 0.26, h, 8), color, T(p.x, p.y + h / 2, p.z)]);
        L.push([new THREE.SphereGeometry(0.34, 10, 8), 'Gold', T(p.x, p.y + h + 0.2, p.z)]);
      }
      const g = prop(L, 0.03);
      const f = R.frame(s, F());
      const tex = textTexture([{ text, size: big ? 120 : 96, color: '#ffffff' }], { w: 1024, h: 160, bg: big ? '#0b1530' : '#2f6bd1' });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, big ? 2.2 : 1.7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, fog: true }));
      plane.position.copy(place(s, 0, y0 + h - (big ? 1.3 : 1.0)));
      plane.rotation.y = Math.atan2(-f.hx, -f.hz); // text faces riders coming down the hill
      plane.userData.keepMaterial = true;
      g.add(plane);
      S.add(cullable(g));
    };
    R.CHECKPOINTS.slice(0, -1).forEach((s, i) => banner(s, `CHECKPOINT ${i + 1}/${R.CHECKPOINTS.length - 1}`, 'Cyan'));
    banner(R.START_S, 'FLURRY PEAK', 'Jersey', { big: true });
    banner(R.FINISH, 'FINISH', 'Red', { big: true });
    this.glows = new Glows(S, glows);
  }

  // ---------------------------------------------------------------- riders
  // a yeti on a snowboard; the board follows the feet, whatever the pose
  rider(gltf, look, ghost = false) {
    const y = ghost ? makeYeti(gltf, { fur: '7cd8ff', acc: [] }) : makeYeti(gltf, look);
    const board = cloneSkinned(this.boardTpl);
    if (ghost) {
      ghostify(y.root, 0.32);
      ghostify(board, 0.32);
    }
    this.scene.add(y.root, board);
    const footL = y.root.getObjectByName('foot_L') ?? y.root;
    const footR = y.root.getObjectByName('foot_R') ?? y.root;
    // how far the foot bones sit above the soles (measured in the idle pose)
    y.actions.idle?.play();
    y.mixer.update(0);
    y.root.updateMatrixWorld(true);
    const a = V();
    const b = V();
    footL.getWorldPosition(a);
    footR.getWorldPosition(b);
    y.actions.idle?.stop();
    const drop = (a.y + b.y) / 2 - y.root.position.y;
    return { ...y, board, footL, footR, drop, anim: new Animator(y) };
  }

  // put the board under the feet, then (on the snow) lift rider and board so the base touches the surface
  seat(r, groundY) {
    r.root.updateMatrixWorld(true);
    const a = r.footL.getWorldPosition(V());
    const b = r.footR.getWorldPosition(V());
    const x = a.clone().sub(b).normalize();
    const up = UP.clone().applyQuaternion(r.root.quaternion);
    const y = up.sub(x.clone().multiplyScalar(up.dot(x))).normalize();
    const z = x.clone().cross(y);
    const m = new THREE.Matrix4().makeBasis(x, y, z);
    const mid = a.add(b).multiplyScalar(0.5).addScaledVector(y, -(r.drop + 0.035));
    if (groundY !== null) {
      const lift = groundY + 0.02 - mid.y;
      r.root.position.y += lift;
      mid.y += lift;
    }
    m.setPosition(mid);
    r.board.matrixAutoUpdate = false;
    r.board.matrix.copy(m);
    r.board.matrixWorldNeedsUpdate = true;
  }

  dress(prefs) {
    const key = JSON.stringify([prefs.fur, prefs.acc]);
    if (key === this.look) return;
    this.look = key;
    if (this.me) this.scene.remove(this.me.root, this.me.board);
    this.me = this.rider(this.gltf, prefs);
  }

  buildUI(ui) {
    const flake = '<svg viewBox="0 0 24 24" width="18" height="18"><g stroke="#7cd8ff" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="m9 4 3 2.5L15 4M9 20l3-2.5 3 2.5" fill="none"/></g></svg>';
    this.ui = document.createElement('div');
    this.ui.className = 'dash race';
    this.ui.innerHTML = `
      <div class="dash-top">
        <div class="pill big cp-pill"><span>CP</span><b class="cp">0/${R.CHECKPOINTS.length - 1}</b></div>
        <div class="pill big race-time"><b class="time">0:00.00</b></div>
        <div class="pill big flk-pill">${flake}<b class="flk">0</b></div>
      </div>
      <div class="dash-track"></div>
      <div class="race-speed"><b class="kmh">0</b><span>km/h</span></div>
      <div class="race-split"></div>
      <div class="race-pop"></div>
      <div class="dash-count"></div>
      <div class="dash-hint"><b>A D</b> steer · <b>W</b> tuck · <b>S</b> brake · <b>Space</b> ollie · in the air <b>A D</b> spin, <b>W</b> grab · <b>R</b> respawn · <b>Esc</b> pause</div>
      <div class="dash-panel"><h2></h2><div class="rows"></div><p class="note"></p><div class="actions"></div></div>`;
    ui.appendChild(this.ui);
    this.ui.style.display = 'none';
    this.$ = (s) => this.ui.querySelector(s);
  }

  setText(sel, text) {
    if (this.ui$[sel] === text) return;
    this.ui$[sel] = text;
    this.$(sel).textContent = text;
  }

  pop(text, cls = '') {
    const el = this.$('.race-pop');
    el.textContent = text;
    el.className = `race-pop on ${cls}`;
    void el.offsetWidth;
    clearTimeout(this.popT);
    this.popT = setTimeout(() => el.classList.remove('on'), 1300);
  }

  // ---------------------------------------------------------------- run lifecycle
  async run({ prefs, ghosts = [] } = {}) {
    await this.ready;
    this.dress(prefs);
    this.s = R.START_S;
    this.u = 0;
    this.v = 0;
    this.phi = 0;
    this.yAbs = R.surfaceY(this.s, 0);
    this.vy = 0;
    this.air = false;
    this.airT = 0;
    this.spin = 0;
    this.grabT = 0;
    this.switch = false;
    this.primed = false;
    this.crashT = 0;
    this.stuckT = 0;
    this.lean = 0;
    this.t = 0;
    this.cp = 0;
    this.splits = [];
    this.got = 0;
    this.record = [];
    this.recT = 0;
    this.kickT = 0;
    this.shake = 0;
    this.state = 'countdown';
    this.countdown = 3.4;
    this.resumed = false;
    this.flakes = R.FLAKES.map(([s, u, h]) => ({ s, u, h, got: false }));
    this.boosted = new Set();
    for (const o of this.obstacles) o.hitAt = -9;
    this.me.root.visible = true;
    this.me.board.visible = true;
    this.me.anim.to('board', { fade: 0 });
    this.puffs.clear();
    this.sparks.clear();
    // ghosts: your own best (this browser) and the top runs from the server
    for (const g of this.ghosts ?? []) this.scene.remove(g.root, g.board, g.label);
    this.ghosts = [];
    let mine = null;
    try {
      mine = JSON.parse(localStorage.getItem(GHOST_KEY) ?? 'null');
    } catch {
      mine = null;
    }
    this.best = mine;
    const list = [];
    if (mine?.samples?.length) list.push({ name: 'your best', score: mine.score, samples: mine.samples, splits: mine.splits });
    for (const g of ghosts) if (list.length < 3 && g.data?.samples?.length && g.score !== mine?.score) list.push({ name: g.name, score: g.score, samples: g.data.samples, walrus: !!g.walrus });
    for (const g of list) {
      const r = this.rider(this.lod, null, true);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture([{ text: `${g.name} · ${fmt(g.score)}${g.walrus ? ' · Walrus' : ''}`, size: 64, color: '#ffffff' }], { w: 640, h: 96, bg: 'rgba(11,21,48,0.78)' }), depthWrite: false, transparent: true }));
      label.scale.set(2.6, 0.39, 1);
      this.scene.add(label);
      this.ghosts.push({ ...r, ...g, label, cursor: 1 });
    }
    this.$('.dash-track').innerHTML = list.length ? `Racing: ${list.map((g) => `<b>${g.name}</b> ${fmt(g.score)}${g.walrus ? ' <i class="walrus-tag">replay from Walrus</i>' : ''}`).join(' · ')}` : 'Flurry Peak · first run: set the time to beat';
    this.setText('.time', '0:00.00');
    this.setText('.flk', '0');
    this.setText('.cp', `0/${R.CHECKPOINTS.length - 1}`);
    this.active = true;
    this.ui.style.display = '';
    this.$('.dash-panel').classList.remove('on');
    const hint = this.$('.dash-hint');
    hint.classList.remove('fade');
    clearTimeout(this.hintT);
    this.hintT = setTimeout(() => hint.classList.add('fade'), 9000);
    this.place(0);
    this.camPos.copy(place(this.s - 12, 3, this.yAbs + 4));
    this.camLook.copy(this.me.root.position);
    return new Promise((resolve) => (this.resolveRun = resolve));
  }

  finish() {
    sound.play('win');
    this.state = 'finish';
    this.overT = 0;
    const timeMs = Math.round(this.t * 1000);
    this.splits.push(timeMs);
    this.me.anim.to('cheer', { fade: 0.25 });
    for (let k = 0; k < 4; k++) this.sparks.emit(this.me.root.position.x, this.me.root.position.y + 2, this.me.root.position.z, 14, { vy: 4, spread: 4, size: 0.6, life: 1.2, color: [0xffd27a, 0x7cd8ff, 0xe58bd3, 0x8ce04f][k], kind: 1, drag: 1.5, gravity: 3 });
    const best = this.best?.score;
    this.pop(best && timeMs < best ? `New best! ${fmt(timeMs)}` : `Finish! ${fmt(timeMs)}`, 'gold');
    const result = { timeMs, splits: this.splits.slice(), flakes: this.got, ghost: { v: 1, samples: this.record }, reason: 'finish' };
    try {
      if (!best || timeMs < best) localStorage.setItem(GHOST_KEY, JSON.stringify({ v: 1, score: timeMs, splits: this.splits, samples: this.record }));
    } catch {
      /* storage blocked: no ghost */
    }
    setTimeout(() => this.resolveRun?.(result), 2400);
  }

  quit() {
    this.state = 'over';
    setTimeout(() => this.resolveRun?.({ timeMs: Math.round(this.t * 1000), splits: this.splits.slice(), flakes: this.got, reason: 'quit' }), 250);
  }

  async showResults(result, verdict, { canAgain = true, note = '' } = {}) {
    const rows = [];
    if (result.reason === 'finish') {
      rows.push(['Time', fmt(result.timeMs), 'score']);
      if (this.best?.score && result.timeMs >= this.best.score) rows.push(['Your best', fmt(this.best.score)]);
    } else rows.push(['Time', 'did not finish']);
    rows.push(['Flakes grabbed', String(result.flakes)]);
    if (verdict?.reward) rows.push(['Earned', `+${verdict.reward} Flakes`, 'earn']);
    if (verdict?.best) rows.push(['Personal best', 'New!', 'best']);
    if (verdict?.rank) rows.push(['Rank', `#${verdict.rank}`]);
    const pick = await openPanel(this.$('.dash-panel'), result.reason === 'finish' ? 'Finished!' : 'Run ended', rows, note, [
      ['again', 'Race again', { primary: true, disabled: !canAgain, hotkey: ['Enter', 'Space'] }],
      ['back', 'Back to town', { hotkey: ['Escape'] }],
    ]);
    return pick === 'again';
  }

  async pause() {
    this.state = 'paused';
    const pick = await openPanel(this.$('.dash-panel'), 'Paused', [], 'The clock is stopped.', [
      ['resume', 'Keep riding', { primary: true, hotkey: ['Escape', 'Enter'] }],
      ['quit', 'End run', { hotkey: ['KeyQ'] }],
    ]);
    if (pick === 'quit') this.quit();
    else {
      this.state = 'countdown';
      this.countdown = 1.2;
      this.resumed = true;
    }
  }

  close() {
    this.active = false;
    this.ui.style.display = 'none';
    clearTimeout(this.hintT);
  }

  respawn(why) {
    const at = this.cp > 0 ? R.CHECKPOINTS[this.cp - 1] + 3 : R.START_S + 1;
    this.s = at;
    this.u = 0;
    this.v = 7;
    this.phi = 0;
    this.air = false;
    this.vy = 0;
    this.spin = 0;
    this.crashT = 0;
    this.stuckT = 0;
    this.yAbs = R.surfaceY(this.s, 0);
    this.pop(why ?? 'Respawn', 'warn');
    this.puffs.emit(place(this.s, 0, this.yAbs).x, this.yAbs + 1, place(this.s, 0, this.yAbs).z, 18, { vy: 2, spread: 2.5, size: 1, life: 0.8 });
  }

  crash(text) {
    if (this.crashT > 0) return;
    this.v *= 0.35;
    this.crashT = 0.9;
    sound.play('crash');
    this.me.anim.to('hit', { once: true, fade: 0.05, timeScale: 1.2 });
    this.pop(text, 'warn');
    this.shake = 0.5;
    const p = this.me.root.position;
    this.puffs.emit(p.x, p.y + 0.6, p.z, 24, { vy: 3, spread: 3.5, size: 0.9, life: 0.9, drag: 1.4 });
  }

  // ---------------------------------------------------------------- frame
  update(dt, input, phase, time) {
    if (!this.active || !this.me) return null;
    this.time = time;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const c = Math.ceil(this.countdown - 0.2);
      const text = c > 0 ? String(c) : 'Go!';
      const el = this.$('.dash-count');
      if (el.textContent !== text) {
        el.textContent = text;
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        sound.play(c > 0 ? 'beep' : 'go');
      }
      el.classList.add('on');
      if (this.countdown <= 0) {
        this.state = 'run';
        setTimeout(() => el.classList.remove('on'), 350);
        if (!this.resumed) this.v = 4; // push off
      }
    } else if (this.state === 'run') {
      if (input.consume('Escape')) this.pause();
      else this.step(dt, input);
    } else if (this.state === 'finish') {
      this.overT += dt;
      // brake to a stop on the run-out
      this.v = Math.max(0, this.v - 9 * dt);
      this.phi *= 1 - Math.min(1, dt * 3);
      this.s = Math.min(R.LENGTH - 3, this.s + this.v * dt);
      this.yAbs = R.surfaceY(this.s, this.u);
      if (this.v > 2) this.spray(dt, 1);
    }
    if (this.state !== 'paused') {
      this.me.mixer.update(dt);
      this.updateGhosts(dt);
    }
    this.place(dt);
    this.drawProps(time);
    this.updateCamera(dt, time);
    const pos = this.me.root.position;
    const st = this.dayNight.update(phase, this.camera, this.focus.copy(pos), time);
    this.snow.update(dt, this.camera);
    this.puffs.update(dt);
    this.sparks.update(dt);
    this.glows.update(st.day);
    return st;
  }

  step(dt, input) {
    const P = R.PHYS;
    this.t += dt;
    const ax = input.axis();
    const steer = ax.x;
    const tuck = ax.y > 0;
    const brake = ax.y < 0;
    const space = input.consume('Space');
    if (input.consume('KeyR')) {
      this.respawn();
      return;
    }
    const prevS = this.s;
    if (!this.air) {
      if (this.crashT > 0) {
        this.crashT -= dt;
        this.phi *= 1 - Math.min(1, dt * 4);
      } else if (steer) this.phi += steer * P.steer * Math.min(1, Math.max(0.15, this.v / 6)) * dt; // a board turns as it slides, not on the spot
      else this.phi -= this.phi * Math.min(1, P.relax * dt);
      this.phi = Math.max(-P.maxPhi, Math.min(P.maxPhi, this.phi));
      const a = P.g * Math.sin(R.slopeAt(this.s)) * Math.cos(this.phi) - P.drag * (tuck ? P.tuck : 1) * this.v * this.v - P.friction - P.carve * Math.abs(Math.sin(this.phi)) - (brake ? P.brake : 0);
      this.v = Math.max(0, Math.min(P.vmax, this.v + a * dt));
      this.s += this.v * Math.cos(this.phi) * dt;
      this.u += this.v * Math.sin(this.phi) * dt;
      this.bounds(dt);
      const onKicker = R.kickerLift(this.s, this.u) > 0.05;
      if (space && onKicker) {
        this.primed = true;
      } else if (space && this.crashT <= 0) {
        this.takeoff(P.ollie);
      }
      for (const [lip, , , u0, u1] of R.KICKERS) {
        if (!this.air && prevS < lip && this.s >= lip && this.u >= u0 && this.u <= u1) {
          this.takeoff(this.v * P.lip + (this.primed ? 2.5 : 0));
          if (this.primed) this.pop('Pop!');
        }
      }
      if (!this.air) {
        this.yAbs = R.surfaceY(this.s, this.u);
        this.primed = onKicker && this.primed;
        if (Math.abs(this.phi) > 0.22 && this.v > 6) this.spray(dt, Math.abs(Math.sin(this.phi)));
        this.kickT -= dt;
        if (this.kickT <= 0 && this.v > 3) {
          this.kickT = 0.06;
          const p = this.me.root.position;
          this.puffs.emit(p.x, p.y + 0.08, p.z, 1, { vy: 0.8, spread: 0.6, size: 0.45, life: 0.5 });
        }
      }
    } else {
      this.airT += dt;
      this.vy -= P.airG * dt;
      this.yAbs += this.vy * dt;
      this.v = Math.max(0, this.v - P.drag * this.v * this.v * dt);
      this.s += this.v * Math.cos(this.phi) * dt;
      this.u += this.v * Math.sin(this.phi) * dt;
      this.bounds(dt);
      if (steer) this.spin += steer * P.spin * dt;
      if (tuck) this.grabT += dt;
      const name = tuck ? 'grab' : 'jump';
      if (this.me.anim.name !== name) this.me.anim.to(name, { fade: 0.12, once: name === 'jump', timeScale: 1.2 });
      const ground = R.surfaceY(this.s, this.u);
      if (this.yAbs <= ground && this.vy < 0) this.land(ground);
    }
    if (!this.air && this.crashT <= 0) {
      const busy = this.me.anim.name === 'hit' && this.me.anim.active?.isRunning();
      if (!busy) this.me.anim.to('board', { fade: 0.15, timeScale: 0.8 + this.v / 30 });
    }

    // boost pads, trees and rocks, Flakes, checkpoints
    const rel = this.yAbs - R.surfaceY(this.s, this.u);
    for (const [s, u] of R.BOOSTS) {
      const key = `${s}`;
      if (!this.boosted.has(key) && !this.air && Math.abs(this.s - s) < 2 && Math.abs(this.u - u) < 1.9) {
        this.boosted.add(key);
        this.v = Math.min(P.vmax, this.v + P.boost);
        sound.play('shove');
        this.pop('Boost!', 'cyan');
        const p = this.me.root.position;
        this.sparks.emit(p.x, p.y + 0.5, p.z, 16, { vy: 1.5, spread: 2, size: 0.5, life: 0.6, color: 0x7cd8ff, kind: 1, drag: 2 });
      }
    }
    for (const o of this.obstacles) {
      if (Math.abs(this.s - o.s) > 1.6) continue;
      if (Math.abs(this.u - o.u) < o.radius + 0.4 && rel < (o.kind === 'tree' ? 3.5 : 1.5) && this.crashT <= 0) {
        o.hitAt = this.time;
        this.u += Math.sign(this.u - o.u || 1) * 0.8;
        this.crash(o.kind === 'snowman' ? 'Sorry, snowman!' : o.kind === 'tree' ? 'Tree!' : 'Rock!');
      }
    }
    for (const f of this.flakes) {
      if (f.got || Math.abs(this.s - f.s) > 1.1) continue;
      if (Math.abs(this.u - f.u) < 1.3 && Math.abs(rel + 0.9 - f.h) < 1.4) {
        f.got = true;
        this.got++;
        sound.play('flake');
        const p = place(f.s, f.u, R.surfaceY(f.s, f.u) + f.h);
        this.sparks.emit(p.x, p.y, p.z, 7, { vy: 1.6, spread: 1.8, size: 0.4, life: 0.45, color: 0x9fe4ff, kind: 1, drag: 3 });
        const pill = this.$('.flk-pill');
        pill.classList.remove('bump');
        void pill.offsetWidth;
        pill.classList.add('bump');
      }
    }
    while (this.cp < R.CHECKPOINTS.length && this.s >= R.CHECKPOINTS[this.cp]) {
      const ms = Math.round(this.t * 1000);
      if (this.cp === R.CHECKPOINTS.length - 1) {
        this.cp++;
        this.finish();
        return;
      }
      this.splits.push(ms);
      const ref = this.best?.splits?.[this.cp];
      const el = this.$('.race-split');
      el.innerHTML = ref ? `CP ${this.cp + 1} <b class="${ms <= ref ? 'ahead' : 'behind'}">${ms <= ref ? '−' : '+'}${(Math.abs(ms - ref) / 1000).toFixed(2)}</b>` : `CP ${this.cp + 1} <b>${fmt(ms)}</b>`;
      el.classList.remove('on');
      void el.offsetWidth;
      el.classList.add('on');
      this.cp++;
    }
    // stuck (stopped against a bank or facing nowhere): back to the last checkpoint
    this.stuckT = this.v < 1.2 && !this.air ? this.stuckT + dt : 0;
    if (this.stuckT > 2.5) this.respawn('Back on track');

    this.setText('.time', fmt(this.t * 1000));
    this.setText('.flk', String(this.got));
    this.setText('.cp', `${Math.min(this.cp, R.CHECKPOINTS.length - 1)}/${R.CHECKPOINTS.length - 1}`);
    this.setText('.kmh', String(Math.round(this.v * 3.6)));

    this.recT += dt;
    if (this.recT >= 0.1) {
      this.recT = 0;
      const flags = (this.air ? 1 : 0) | (this.grabT > 0 && this.air ? 2 : 0) | (this.crashT > 0 ? 4 : 0) | (this.switch ? 8 : 0);
      this.record.push([Math.round(this.t * 100) / 100, Math.round(this.s * 100) / 100, Math.round(this.u * 100) / 100, Math.round(rel * 100) / 100, Math.round(this.phi * 100) / 100, Math.round(this.spin * 100) / 100, flags]);
    }
  }

  bounds(dt) {
    const lim = R.widthAt(this.s) + R.BANK + 1.5;
    if (Math.abs(this.u) > lim) {
      this.u = Math.sign(this.u) * lim;
      this.v *= 1 - Math.min(1, 1.6 * dt);
      this.phi -= Math.sign(this.u) * Math.min(Math.abs(this.phi), 2 * dt);
    }
  }

  takeoff(vy) {
    sound.play('jump');
    this.air = true;
    this.airT = 0;
    this.vy = vy;
    this.spin = 0;
    this.grabT = 0;
    this.primed = false;
    this.me.anim.to('jump', { once: true, fade: 0.08, timeScale: 1.2 });
    const p = this.me.root.position;
    this.puffs.emit(p.x, p.y + 0.1, p.z, 8, { vy: 1.2, spread: 1.6, size: 0.6, life: 0.6 });
  }

  land(ground) {
    this.air = false;
    this.yAbs = ground;
    this.vy = 0;
    const half = Math.round(this.spin / Math.PI);
    const off = Math.abs(this.spin - half * Math.PI);
    const p = this.me.root.position;
    this.puffs.emit(p.x, p.y + 0.1, p.z, 14, { vy: 1, spread: 2.6, size: 0.7, life: 0.7 });
    if (this.airT > 0.3 && off > 0.6) {
      this.crash('Wipeout!');
    } else if (this.airT > 0.3) {
      const turns = Math.abs(half);
      const grab = this.grabT > 0.35;
      const bonus = Math.min(9, turns * 3) + (grab ? 1.5 : 0);
      if (half % 2 !== 0) this.switch = !this.switch;
      this.v = Math.min(R.PHYS.vmax, this.v + bonus);
      const name = turns ? `${turns * 180}${grab ? ' grab' : ''}!` : grab ? 'Grab!' : this.airT > 0.7 ? 'Big air!' : '';
      if (name) this.pop(`${name}${bonus ? ` +${Math.round(bonus * 3.6)} km/h` : ''}`, 'gold');
      if (bonus) this.sparks.emit(p.x, p.y + 1, p.z, 12, { vy: 2, spread: 2.5, size: 0.5, life: 0.6, color: 0xffd27a, kind: 1, drag: 2 });
    }
    this.spin = 0;
    this.grabT = 0;
  }

  // snow sprayed off the board's edge while carving
  spray(dt, amount) {
    this.sprayT = (this.sprayT ?? 0) - dt;
    if (this.sprayT > 0) return;
    this.sprayT = 0.02;
    const f = R.frame(this.s, F());
    const side = -Math.sign(this.phi || 1);
    const p = this.me.root.position;
    const n = 1 + Math.round(amount * 3);
    this.puffs.emit(p.x - f.hx * 0.4, p.y + 0.15, p.z - f.hz * 0.4, n, {
      vx: f.rx * side * 4 * amount - f.hx * 2,
      vz: f.rz * side * 4 * amount - f.hz * 2,
      vy: 2.4 * amount + 0.8,
      spread: 1.1,
      size: 0.55 + amount * 0.4,
      life: 0.7,
      gravity: 5,
      drag: 1.8,
    });
  }

  // pose the rider from the track state
  place(dt) {
    const r = this.me;
    const f = R.frame(this.s, F());
    const pos = place(this.s, this.u, this.yAbs);
    const c = Math.cos(this.phi);
    const sn = Math.sin(this.phi);
    const dx = f.hx * c + f.rx * sn;
    const dz = f.hz * c + f.rz * sn;
    const yaw = Math.atan2(dx, dz) - Math.PI / 2 + this.spin + (this.switch ? Math.PI : 0);
    let pitch;
    if (this.air) pitch = Math.atan2(this.vy, Math.max(4, this.v)) * 0.5;
    else {
      const ahead = R.surfaceY(this.s + c * 0.8, this.u + sn * 0.8);
      const back = R.surfaceY(this.s - c * 0.8, this.u - sn * 0.8);
      pitch = Math.atan((ahead - back) / 1.6);
    }
    if (this.switch) pitch = -pitch;
    const steering = this.state === 'run' && !this.air ? (this.phi - (this.prevPhi ?? this.phi)) / Math.max(dt, 1e-3) : 0;
    this.prevPhi = this.phi;
    this.lean += (Math.max(-0.45, Math.min(0.45, steering * 0.25 + this.phi * 0.3)) * (this.switch ? -1 : 1) - this.lean) * Math.min(1, dt * 8);
    r.root.position.copy(pos);
    r.root.quaternion.setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), pitch)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), this.lean));
    this.seat(r, this.air ? null : this.yAbs);
  }

  updateGhosts(dt) {
    for (const g of this.ghosts) {
      const s = g.samples;
      if (this.state === 'countdown' || this.t <= 0) {
        g.root.visible = g.board.visible = g.label.visible = false;
        continue;
      }
      while (g.cursor < s.length - 1 && s[g.cursor][0] < this.t) g.cursor++;
      const b = s[g.cursor];
      const a = s[g.cursor - 1] ?? b;
      const k = b[0] > a[0] ? clamp01((this.t - a[0]) / (b[0] - a[0])) : 1;
      const L = (i) => a[i] + (b[i] - a[i]) * k;
      const gs = L(1);
      const gu = L(2);
      const rel = L(3);
      const phi = L(4);
      const spin = L(5);
      const flags = b[6];
      const done = this.t > s[s.length - 1][0] + 1.5;
      g.root.visible = g.board.visible = g.label.visible = !done && Math.abs(gs - this.s) < 160;
      if (!g.root.visible) continue;
      const f = R.frame(gs, F());
      const ground = R.surfaceY(gs, gu);
      g.root.position.copy(place(gs, gu, ground + Math.max(0, rel)));
      const dx = f.hx * Math.cos(phi) + f.rx * Math.sin(phi);
      const dz = f.hz * Math.cos(phi) + f.rz * Math.sin(phi);
      const yaw = Math.atan2(dx, dz) - Math.PI / 2 + spin + (flags & 8 ? Math.PI : 0);
      g.root.quaternion.setFromAxisAngle(UP, yaw);
      const name = flags & 4 ? 'hit' : flags & 2 ? 'grab' : flags & 1 ? 'jump' : 'board';
      if (g.anim.name !== name) g.anim.to(name, { fade: 0.12, once: name === 'jump' || name === 'hit' });
      g.mixer.update(dt);
      this.seat(g, flags & 1 ? null : ground);
      g.label.position.copy(g.root.position).add(V(0, 2.9, 0));
    }
  }

  // props within reach of the rider go into the instanced pools
  drawProps(time) {
    const P = this.pools;
    const m4 = this.m4;
    const q = this.q;
    const s0 = this.s - BEHIND;
    const s1 = this.s + AHEAD;
    const lo = (arr) => {
      let a = 0;
      let b = arr.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (arr[m].s < s0) a = m + 1;
        else b = m;
      }
      return a;
    };
    for (let i = lo(this.shoulder); i < this.shoulder.length && this.shoulder[i].s < s1; i++) {
      const t = this.shoulder[i];
      if (!t.p) t.p = place(t.s, t.u, R.surfaceY(t.s, t.u) - 0.1);
      P[t.kind].push(m4.compose(t.p, q.setFromAxisAngle(UP, t.ry), V(t.sc, t.sc, t.sc)));
    }
    for (let i = lo(this.poles); i < this.poles.length && this.poles[i].s < s1; i++) {
      const t = this.poles[i];
      if (!t.p) {
        t.p = place(t.s, t.u, R.surfaceY(t.s, t.u));
        const f = R.frame(t.s, F());
        t.ry = Math.atan2(f.hx, f.hz);
      }
      (t.c ? P.poleA : P.poleB).push(m4.compose(t.p, q.setFromAxisAngle(UP, t.ry), V(1, 1, 1)));
    }
    for (const o of this.obstacles) {
      if (o.s < s0 || o.s > s1) continue;
      const since = this.time - o.hitAt;
      const wob = since < 0.6 ? Math.sin(since * 30) * 0.2 * (1 - since / 0.6) : 0;
      P[o.kind].push(m4.compose(o.p, q.setFromEuler(this.eul.set(0, o.ry, wob)), V(o.sc, o.sc, o.sc)));
    }
    for (const f of this.flakes) {
      if (f.got || f.s < s0 || f.s > s1) continue;
      if (!f.p) f.p = place(f.s, f.u, R.surfaceY(f.s, f.u) + f.h);
      P.flake.push(m4.compose(V(f.p.x, f.p.y + Math.sin(time * 3 + f.s) * 0.1, f.p.z), q.setFromAxisAngle(UP, time * 2.4 + f.s), V(1, 1, 1)));
    }
    for (const p of Object.values(P)) p.end();
  }

  updateCamera(dt, time) {
    const cam = this.camera;
    const r = this.me.root.position;
    const f = R.frame(this.s, F());
    const v = this.v ?? 0;
    cam.fov = 60 + Math.min(16, Math.max(0, v - 8) * 0.7);
    const back = 5.4 + Math.min(1.8, v * 0.045) + (this.air ? 0.8 : 0);
    let want = V(r.x - f.hx * back, r.y + 2.3 + (this.air ? 0.5 : 0), r.z - f.hz * back);
    let look = V(r.x + f.hx * 6, r.y + 0.7, r.z + f.hz * 6);
    if (this.state === 'countdown' && !this.resumed) {
      // swing from the front of your rider round to the chase view
      const k = ease(clamp01(1 - (this.countdown - 0.4) / 3.0));
      const a = (1 - k) * Math.PI * 0.85;
      const front = V(r.x + (-f.hx * Math.cos(a) + f.rx * Math.sin(a)) * 6, r.y + 2.2 + k * 0.7, r.z + (-f.hz * Math.cos(a) + f.rz * Math.sin(a)) * 6);
      want = front.lerp(want, k * k);
      look = V(r.x, r.y + 1.1, r.z).lerp(look, k * k * k);
      this.camPos.copy(want);
      this.camLook.copy(look);
    } else if (this.state === 'finish') {
      const k = ease(clamp01(this.overT / 1.2));
      want.lerp(V(r.x + f.hx * 6 + f.rx * 3, r.y + 2.2, r.z + f.hz * 6 + f.rz * 3), k);
      look.lerp(V(r.x, r.y + 1.2, r.z), k);
    }
    // never let the camera dip into the snow
    const camS = Math.max(0, this.s - back);
    const floorY = R.surfaceY(camS, this.u * 0.8) + 1.2;
    if (want.y < floorY) want.y = floorY;
    const kpos = 1 - Math.exp(-dt * (this.air ? 12 : 9));
    this.camPos.lerp(want, kpos);
    this.camLook.lerp(look, 1 - Math.exp(-dt * 10));
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.35 + Math.max(0, v - 26) * 0.004;
    cam.position.copy(this.camPos).add(V(Math.sin(time * 41) * sh, Math.cos(time * 37) * sh * 0.6, 0));
    cam.lookAt(this.camLook);
    cam.updateProjectionMatrix();
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.puffs.resize();
    this.sparks.resize();
    this.glows?.resize();
  }
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

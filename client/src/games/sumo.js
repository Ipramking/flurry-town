// Ice Sumo: up to eight yetis on a slippery ice floe that cracks and shrinks; shove the others into the sea.
// The server referees (server/src/arena.js, physics in shared/sumo.js). This is the arena you see: a jagged floe
// that sheds chunks as it melts, a toon sea with a foam ring, icebergs, and every yeti in its own look.
// Your own yeti is predicted locally with the same physics (no input lag), then nudged to the server's truth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti, Animator } from '../game/yeti.js';
import { DayNight } from '../game/daynight.js';
import { Snowfall } from '../game/snow.js';
import { Puffs } from '../game/fx.js';
import { Tags } from '../game/remotes.js';
import { sound } from '../audio/sound.js';
import { WS, fetchJSON } from '../net/net.js';
import { SUMO, step, floeRadius } from '../../../shared/sumo.js';
import { BRAWL, step as brawlStep, POWER_NAMES } from '../../../shared/brawl.js';
// Ice Brawl (lane N7) is this game's other variant: { kind: 'brawl' }
const POWER_LOOK = { mittens: ['Red', 0xd9453d], wax: ['Gold', 0xf4c84a], grip: ['Lime', 0x8ce04f], frost: ['Ice', 0x9fdcff] };

const R0 = SUMO.R0;
const DELAY = 90; // ms: others are drawn this far in the past, between two server states
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function rnd(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// the floe: a jagged slab of ice with a snowy top and a few cracks (scaled down as it melts)
function floeMesh() {
  const r = rnd(7);
  const N = 64;
  const edge = [];
  for (let i = 0; i < N; i++) edge.push(1 + (r() - 0.5) * 0.07 + Math.sin(i * 0.9) * 0.012);
  const top = [];
  const side = [];
  const under = [];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 1) / N) * Math.PI * 2;
    const p0 = [Math.cos(a0) * R0 * edge[i], Math.sin(a0) * R0 * edge[i]];
    const p1 = [Math.cos(a1) * R0 * edge[(i + 1) % N], Math.sin(a1) * R0 * edge[(i + 1) % N]];
    top.push(0, 0, 0, p1[0], 0, p1[1], p0[0], 0, p0[1]);
    const d = -0.9;
    side.push(p0[0], 0, p0[1], p1[0], 0, p1[1], p1[0] * 0.92, d, p1[1] * 0.92);
    side.push(p0[0], 0, p0[1], p1[0] * 0.92, d, p1[1] * 0.92, p0[0] * 0.92, d, p0[1] * 0.92);
    under.push(0, d, 0, p0[0] * 0.92, d, p0[1] * 0.92, p1[0] * 0.92, d, p1[1] * 0.92);
  }
  const geo = (arr) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    return g;
  };
  const cracks = [];
  for (let k = 0; k < 9; k++) {
    const a = r() * Math.PI * 2;
    const len = 1.5 + r() * 3;
    const from = 2 + r() * 5;
    cracks.push(new THREE.BoxGeometry(0.06, 0.02, len).translate(0, 0.012, from + len / 2).rotateY(a).toNonIndexed());
  }
  const patches = [];
  for (let k = 0; k < 7; k++) {
    const a = r() * Math.PI * 2;
    const d = 1.5 + r() * 6;
    patches.push(new THREE.CircleGeometry(0.6 + r() * 1.3, 9).rotateX(-Math.PI / 2).scale(1.4, 1, 0.8).rotateY(r() * 3).translate(Math.cos(a) * d, 0.008, Math.sin(a) * d).toNonIndexed());
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo(top), mat('Snow')));
  g.add(new THREE.Mesh(mergeGeometries(patches), mat('Glacier')));
  g.add(new THREE.Mesh(geo(side), mat('Ice')));
  g.add(new THREE.Mesh(geo(under), mat('IceDeep')));
  g.add(new THREE.Mesh(mergeGeometries(cracks), mat('SnowShade')));
  g.userData.outline = 0.03;
  applyToon(g);
  g.traverse((o) => {
    if (o.isMesh && !o.name.endsWith('_ink')) {
      o.receiveShadow = true;
      o.castShadow = o.material.name === 'Ice';
    }
  });
  return g;
}

function seaMaterial() {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uTime: { value: 0 }, uR: { value: R0 }, uDay: { value: 1 }, uDeep: { value: new THREE.Color(0x0b3762) }, uShallow: { value: new THREE.Color(0x2b82c0) }, uFoam: { value: new THREE.Color(0xeef8ff) } },
  ]);
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime; uniform float uR; uniform float uDay; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam;
      varying vec3 vW;
      void main() {
        float d = length(vW.xz);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 45.0, d));
        float w = sin(vW.x * 0.35 + uTime * 0.9) + sin(vW.z * 0.42 - uTime * 0.7) + sin((vW.x + vW.z) * 0.21 + uTime * 0.5);
        col += step(1.75, w) * 0.07;
        float a = atan(vW.z, vW.x);
        float foam = 1.0 - smoothstep(0.0, 0.55, abs(d - uR - 0.25 - 0.18 * sin(a * 9.0 + uTime * 2.0)));
        col = mix(col, uFoam, foam * 0.85);
        col *= mix(0.42, 1.0, uDay);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export class IceSumo {
  constructor(renderer, gltf, { ui, kind = 'sumo' }) {
    this.kind = kind;
    this.rules = kind === 'brawl' ? { step: brawlStep, R0: BRAWL.R0, R1: BRAWL.R1, title: 'Ice Brawl' } : { step, R0: SUMO.R0, R1: SUMO.R1, title: 'Ice Sumo' };
    this.renderer = renderer;
    this.gltf = gltf;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 900);
    this.dayNight = new DayNight(this.scene, { shadowSize: 1024 });
    this.scene.fog.near = 70;
    this.scene.fog.far = 280;
    this.snow = new Snowfall(this.scene, 700);
    this.puffs = new Puffs(this.scene, 420);
    this.buildArena();
    if (this.kind === 'brawl') this.buildRink();
    this.buildUI(ui);
    this.yetis = new Map();
    this.buf = [];
    this.active = false;
    this.focus = V();
  }

  buildArena() {
    const S = this.scene;
    this.floe = floeMesh();
    S.add(this.floe);
    this.seaMat = seaMaterial();
    const sea = new THREE.Mesh(new THREE.CircleGeometry(400, 64).rotateX(-Math.PI / 2), this.seaMat);
    sea.position.y = -0.32;
    S.add(sea);
    // icebergs round the arena and mountains on the horizon
    const r = rnd(3);
    const bergs = [];
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2;
      const d = 24 + r() * 50;
      const h = 1.5 + r() * 6;
      const g = new THREE.DodecahedronGeometry(1, 0).scale(2 + r() * 4, h, 2 + r() * 4).translate(Math.cos(a) * d, h * 0.35, Math.sin(a) * d);
      bergs.push(g.toNonIndexed());
    }
    const far = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + r() * 0.2;
      const d = 190 + r() * 40;
      const h = 40 + r() * 50;
      far.push(new THREE.ConeGeometry(34 + r() * 20, h, 7).translate(Math.cos(a) * d, h / 2 - 8, Math.sin(a) * d).toNonIndexed());
    }
    const g = new THREE.Group();
    g.add(new THREE.Mesh(mergeGeometries(bergs), mat('Ice')));
    g.add(new THREE.Mesh(mergeGeometries(far), mat('SnowShade')));
    g.userData.outline = 0.04;
    applyToon(g);
    S.add(g);
    // chunks that break off the edge as the floe melts
    this.chunks = [];
    const chunkGeo = new THREE.DodecahedronGeometry(0.5, 0).scale(1.3, 0.55, 0.9);
    const cg = new THREE.Group();
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(chunkGeo, mat(i % 3 ? 'Ice' : 'Snow'));
      m.visible = false;
      cg.add(m);
      this.chunks.push({ m, t: 99 });
    }
    cg.userData.outline = 0.02;
    applyToon(cg);
    S.add(cg);
    this.lastBreak = R0;
  }

  // Ice Brawl's arena: the circle sits in Frostbite Rink: outer ice to the boards, a crowd in the stands, floodlights
  buildRink() {
    const S = this.scene;
    const outer = new THREE.Mesh(new THREE.RingGeometry(BRAWL.R0 + 2.2, 30, 72, 1).rotateX(-Math.PI / 2), mat('Snow'));
    outer.position.y = 0.02;
    outer.receiveShadow = true;
    outer.userData.outline = 0;
    S.add(outer);
    const ring = new THREE.Mesh(new THREE.RingGeometry(BRAWL.R0 + 2.2, BRAWL.R0 + 2.6, 72, 1).rotateX(-Math.PI / 2), mat('Jersey'));
    ring.position.y = 0.03;
    ring.userData.outline = 0;
    S.add(ring);
    const g = new THREE.Group();
    const N = 60;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, (Math.PI * 2 * 30) / N + 0.05), mat(i % 2 ? 'Snow' : 'Ice'));
      b.position.set(Math.cos(a) * 30, 0.55, Math.sin(a) * 30);
      b.rotation.y = -a;
      g.add(b);
    }
    // the stands, packed with cheering townsfolk (and the rest of the crowd)
    const crowd = [];
    const tint = ['Red', 'Jersey', 'Gold', 'Teal', 'Purple', 'Orange', 'Lime', 'Pink'];
    for (let r = 0; r < 4; r++) {
      const rad = 33 + r * 1.6;
      const step = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.8, rad + 0.8, 0.6 + r * 0.7, 48, 1, true, Math.PI * 0.15, Math.PI * 0.7), mat('WoodDark'));
      step.position.y = (0.6 + r * 0.7) / 2;
      step.userData.outline = 0;
      g.add(step);
      for (let i = 0; i < 26; i++) {
        const a = Math.PI * 0.17 + (i / 25) * Math.PI * 0.66;
        const fan = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.7, 3, 8), mat(tint[(i * 3 + r * 5) % tint.length]));
        fan.position.set(Math.cos(a) * rad, 0.6 + r * 0.7 + 0.75, Math.sin(a) * rad);
        fan.userData.outline = 0.02;
        g.add(fan);
        crowd.push({ m: fan, y: fan.position.y, ph: i * 1.7 + r });
      }
    }
    for (const a of [0.6, 2.5, 3.8, 5.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 12, 8), mat('RockDark'));
      pole.position.set(Math.cos(a) * 38, 6, Math.sin(a) * 38);
      g.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.6), mat('EmitWarm'));
      lamp.position.set(Math.cos(a) * 38, 12, Math.sin(a) * 38);
      lamp.lookAt(0, 0, 0);
      g.add(lamp);
    }
    applyToon(g);
    S.add(g);
    this.crowd = crowd;
    // power-ups on the ice: a little glowing token each, bobbing and turning
    this.powerMeshes = new Map();
  }

  buildUI(ui) {
    this.ui = document.createElement('div');
    this.ui.className = 'dash sumo';
    this.ui.innerHTML = `
      <div class="dash-top">
        <div class="pill big"><b class="left">0</b><span>left</span></div>
        <div class="pill big"><b class="clock">0:00</b></div>
        <div class="pill meter" title="How much ice is left"><span>${this.kind === 'brawl' ? 'Ice' : 'Floe'}</span><i><u></u></i></div>
      </div>
      <div class="dash-track">${this.kind === 'brawl' ? 'Ice Brawl · last yeti on the ice wins' : 'Ice Sumo · knock everyone into the sea'}</div>
      <div class="dash-count"></div>
      <div class="dash-hint">${this.kind === 'brawl' ? '<b>WASD</b> move · <b>Space</b> shove · hold <b>Shift</b> brace · hold <b>F</b>, let go: Belly Slide · <b>E</b> spin · grab the power-ups · <b>Esc</b> leave' : '<b>WASD</b> move · <b>Space</b> shove · hold <b>Shift</b> to brace · <b>Esc</b> leave'}</div>
      <div class="dash-panel"><h2></h2><div class="rows"></div><p class="note"></p><div class="actions"></div></div>`;
    ui.appendChild(this.ui);
    this.tags = new Tags(this.ui);
    this.ui.style.display = 'none';
    this.$ = (s) => this.ui.querySelector(s);
  }

  // ---------------------------------------------------------------- session
  async play({ prefs, token, name, guest }) {
    this.guest = guest;
    this.played = false;
    this.winnerId = null;
    this.buf = [];
    this.phase = null;
    this.balance = null;
    this.rounds = 0;
    this.active = true;
    this.ui.style.display = '';
    this.$('.dash-hint').classList.remove('fade');
    this.panel('Finding an arena…', [], '', []);
    let room = `${this.kind}-1`;
    try {
      room = (await fetchJSON(`/arena/join?mode=${this.kind}`)).room;
    } catch {
      /* try the default arena */
    }
    return new Promise((resolve) => {
      this.resolvePlay = resolve;
      const ws = new WebSocket(`${WS}/arena-ws?room=${room}`);
      this.ws = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: token ?? null, name, fur: prefs.fur, acc: prefs.acc }));
      ws.onmessage = (e) => {
        try {
          this.onMessage(JSON.parse(e.data));
        } catch (err) {
          console.error(err);
        }
      };
      ws.onclose = () => {
        if (this.active && !this.leaving) {
          this.panel('Lost the arena', [], 'The connection dropped.', [['back', 'Back to town', { primary: true, hotkey: ['Enter', 'Escape'] }]]).then(() => this.leave());
        }
      };
    });
  }

  leave() {
    this.leaving = true;
    try {
      this.ws?.close();
    } catch {
      /* already closed */
    }
    this.close();
    this.resolvePlay?.({ balance: this.balance, rounds: this.rounds });
  }

  close() {
    this.active = false;
    this.ui.style.display = 'none';
    this.clearYetis();
    this.leaving = false;
  }

  onMessage(m) {
    if (m.t === 'welcome') {
      this.myId = m.id;
      this.phase = m.phase;
      if (m.phase === 'fight' || m.phase === 'countdown') this.panel('A round is on', [], "You're in the next one. Watch and learn!", [['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
      else this.lobby(m.in, m.waiting);
    } else if (m.t === 'lobby') {
      if (this.phase === 'lobby') this.lobby((this.lobbyEnds - performance.now()) / 1000, m.waiting);
    } else if (m.t === 'phase') {
      this.phase = m.phase;
      if (m.phase === 'lobby') this.lobby(m.in, this.waiting ?? 1);
      if (m.phase === 'countdown') {
        this.closePanel();
        this.countEnds = performance.now() + m.in * 1000;
      }
      if (m.phase === 'fight') this.fightStart = performance.now();
    } else if (m.t === 'roster') {
      if (this.guest && this.played) return this.leave(); // guests get one round per visit
      this.setRoster(m.fighters);
    } else if (m.t === 'st') {
      this.snapshot(m);
    } else if (m.t === 'trophy') {
      dispatchEvent(new CustomEvent('ft:trophy', { detail: m }));
    } else if (m.t === 'ev') {
      this.event(m);
    } else if (m.t === 'over') {
      this.phase = 'over';
      this.over(m);
    } else if (m.t === 'bal') {
      this.balance = m.n;
    }
  }

  lobby(seconds, waiting) {
    this.waiting = waiting;
    this.lobbyEnds = performance.now() + Math.max(0, seconds) * 1000;
    if (this.panelKey && this.panelKey !== 'lobby') return;
    this.panelKey = 'lobby';
    this.panel(this.rules.title, [['Yetis here', String(waiting)], ['Next round', `${Math.ceil(Math.max(0, seconds))} s`, 'lobbyT']], 'Townsfolk fill any empty spots. Last yeti on the ice wins!', [['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
  }

  // ---------------------------------------------------------------- yetis
  clearYetis() {
    for (const r of this.yetis.values()) {
      this.scene.remove(r.y.root);
      if (r.cube) this.scene.remove(r.cube, r.ring);
      r.tag.el.remove();
    }
    this.yetis.clear();
    this.buf = [];
    this.local = null;
  }

  setRoster(fighters) {
    this.clearYetis();
    this.roster = fighters;
    for (const f of fighters) {
      const y = makeYeti(this.gltf, { fur: f.fur, acc: f.acc ?? [] });
      this.scene.add(y.root);
      const anim = new Animator(y);
      anim.to('idle', { fade: 0 });
      const me = f.id === this.myId;
      const tag = this.tags.make(me ? 'You' : f.bot ? `${f.name} · bot` : f.name, { bot: f.bot, me: false });
      if (me) tag.el.classList.add('you');
      this.yetis.set(f.id, { id: f.id, name: f.name, bot: f.bot, me, y, anim, tag, out: false, sink: 0 });
    }
    this.rounds++;
  }

  snapshot(m) {
    const now = performance.now();
    const map = new Map(m.y.map((q) => [q[0], q]));
    this.buf.push({ at: now, t: m.t2, R: m.R, map });
    if (this.buf.length > 12) this.buf.shift();
    this.serverT = m.t2;
    this.R = m.R;
    this.pw = m.pw ?? null;
    const mine = map.get(this.myId);
    if (!mine) return;
    const [, x, z, vx, vz, ry, fl] = mine;
    if (!this.local) {
      this.local = { id: this.myId, x, z, vx, vz, ry, shoveT: 0, cool: 0, brace: false, out: false, hitT: 0, charge: 0, slideT: 0, slideCool: 0, spinT: 0, spinCool: 0, power: null, powerT: 0, frozenT: 0 };
      return;
    }
    const L = this.local;
    const ex = x - L.x;
    const ez = z - L.z;
    if (Math.hypot(ex, ez) > 1.4 || fl & 4) {
      Object.assign(L, { x, z, vx, vz });
    } else {
      L.x += ex * 0.22;
      L.z += ez * 0.22;
      L.vx += (vx - L.vx) * 0.35;
      L.vz += (vz - L.vz) * 0.35;
    }
    L.out = !!(fl & 4);
    L.power = mine[7] || null;
    L.powerT = L.power ? 1 : 0;
    L.frozenT = fl & 64 ? 0.2 : 0;
    if (fl & 16 && L.slideT <= 0) Object.assign(L, { x, z, vx, vz });
  }

  event(e) {
    const r = this.yetis.get(e.id);
    if (!r) return;
    const p = r.y.root.position;
    if (e.k === 'bump') {
      this.puffs.emit(p.x, 0.5, p.z, 10 + Math.min(20, e.power * 3), { vy: 2, spread: 2.6, size: 0.5, life: 0.6, color: 0xdff2ff, gravity: 4, drag: 2 });
      if (e.id === this.myId || e.by === this.myId) this.shake = 0.35;
      sound.play('bump', e.id === this.myId || e.by === this.myId ? 1.2 : 0.5);
    } else if (e.k === 'power') {
      this.puffs.emit(p.x, 0.8, p.z, 14, { vy: 2.4, spread: 1.4, size: 0.4, life: 0.7, color: POWER_LOOK[e.kind]?.[1] ?? 0xffffff, gravity: 3, drag: 2 });
      sound.play('buy', r.me ? 1 : 0.4);
      if (r.me) this.toast(`${POWER_NAMES[e.kind]}!${e.kind === 'frost' ? ' The nearest rival is frozen solid.' : ''}`);
    } else if (e.k === 'freeze') {
      this.puffs.emit(p.x, 1, p.z, 18, { vy: 1.5, spread: 1.6, size: 0.55, life: 0.9, color: 0xbfe8ff, drag: 2 });
      if (r.me) this.toast('Frozen solid! Hold on...');
      else if (e.by === this.myId) this.toast(`You froze ${r.name}!`);
    } else if (e.k === 'slide' || e.k === 'spin') {
      sound.play('shove', r.me ? 1 : 0.4);
      if (e.k === 'slide') this.puffs.emit(p.x, 0.2, p.z, 10, { vy: 1, spread: 1.2, size: 0.5, life: 0.5, color: 0xe6f6ff, drag: 2 });
    } else if (e.k === 'out') {
      r.out = true;
      r.outAt = performance.now();
      this.puffs.emit(p.x, 0.0, p.z, 30, { vy: 4.5, spread: 2.2, size: 0.8, life: 1.0, color: 0xffffff, gravity: 7, drag: 1.2 });
      this.puffs.emit(p.x, -0.1, p.z, 16, { vy: 1.2, spread: 3.2, size: 1.1, life: 1.3, color: 0x9fdcff, drag: 1.5 });
      r.anim.to('jump', { once: true, fade: 0.05 });
      sound.play('splash');
      if (e.id === this.myId) {
        this.shake = 0.6;
        this.toast(e.by && this.yetis.get(e.by) ? `Splash! ${this.yetis.get(e.by).me ? 'You' : this.yetis.get(e.by).name} got you.` : 'Splash! Into the sea.');
      } else if (e.by === this.myId) this.toast(`You knocked ${r.name} into the sea!`);
    }
  }

  toast(text) {
    const el = this.$('.dash-track');
    el.textContent = text;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => (el.textContent = 'Ice Sumo · knock everyone into the sea'), 2600);
  }

  async over(m) {
    this.winnerId = m.winner;
    if (this.yetis.has(this.myId)) this.played = true;
    const name = (id) => (id === this.myId ? 'You' : this.yetis.get(id)?.name ?? '?');
    const winner = this.yetis.get(m.winner);
    if (winner) winner.anim.to('cheer', { fade: 0.2 });
    if (m.winner === this.myId) sound.play('win');
    const mine = m.places.find((p) => p[0] === this.myId);
    const rows = m.places.map(([id, place, reward]) => [`${place}. ${name(id)}${this.yetis.get(id)?.bot ? ' (bot)' : ''}`, reward ? `+${reward} Flakes` : place === 1 ? 'Champion!' : '', id === this.myId ? 'score' : '']);
    const title = !mine ? 'Round over' : mine[1] === 1 ? 'Last yeti standing!' : `You came ${['', '1st', '2nd', '3rd'][mine[1]] ?? `${mine[1]}th`}`;
    const note = this.guest ? 'Guest round: connect a Sui wallet to earn Flakes and keep playing.' : 'Next round starts in a few seconds.';
    this.panelKey = 'over';
    const k = await this.panel(title, rows, note, [
      ['again', 'Play again', { primary: true, disabled: !!this.guest, hotkey: ['Enter', 'Space'] }],
      ['back', 'Back to town', { hotkey: ['Escape'] }],
    ]);
    this.panelKey = null;
    if (k === 'back') this.leave();
    else if (this.phase === 'lobby') this.lobby((this.lobbyEnds - performance.now()) / 1000, this.waiting ?? 1);
  }

  // ---------------------------------------------------------------- panel (same look as the Dash results)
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
    this.settle?.(null); // replace any panel still waiting
    return new Promise((resolve) => {
      let done = false;
      const finish = (key) => {
        if (done) return;
        done = true;
        removeEventListener('keydown', onKey, true);
        if (this.settle === finish) this.settle = null;
        p.classList.remove('on');
        resolve(key);
      };
      const onKey = (e) => {
        const b = buttons.find(([, , o]) => o?.hotkey?.includes(e.code) && !o.disabled);
        if (b) {
          e.preventDefault();
          e.stopPropagation();
          finish(b[0]);
        }
      };
      for (const [key, label, o = {}] of buttons) {
        const el = document.createElement('button');
        el.className = `btn ${o.primary ? 'primary' : 'ghost'}`;
        el.disabled = !!o.disabled;
        el.innerHTML = `${label}${o.hotkey ? ` <kbd>${o.hotkey[0] === 'Escape' ? 'Esc' : o.hotkey[0]}</kbd>` : ''}`;
        el.onclick = () => finish(key);
        actions.appendChild(el);
      }
      this.settle = finish;
      setTimeout(() => !done && addEventListener('keydown', onKey, true), 300);
    });
  }

  closePanel() {
    this.panelKey = null;
    this.settle?.(null);
  }

  // ---------------------------------------------------------------- frame
  update(dt, input, phase, time) {
    if (!this.active) return null;
    const now = performance.now();
    // you: predicted locally with the shared physics, sent to the referee at 20 Hz
    const { x, y } = input.axis();
    const mx = x;
    const mz = -y;
    if (input.consume('Space')) {
      this.shoveLatch = true;
      if (this.phase === 'fight' && this.local && this.local.cool <= 0) sound.play('shove');
    }
    const brace = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    const brawl = this.kind === 'brawl';
    const charge = brawl && input.keys.has('KeyF');
    if (brawl && input.consume('KeyE')) this.spinLatch = true;
    if (this.phase === 'fight' && input.consume('Escape')) {
      this.panel('Leave the arena?', [], 'You can always come back for another round.', [['stay', 'Keep fighting', { primary: true, hotkey: ['Enter'] }], ['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
    }
    this.sendT = (this.sendT ?? 0) + dt;
    // a shove goes out at once (and is predicted this frame); otherwise inputs go at 20 Hz
    if ((this.sendT >= 0.05 || this.shoveLatch) && this.ws?.readyState === 1 && this.phase === 'fight') {
      this.sendT = 0;
      this.ws.send(JSON.stringify(brawl ? { t: 'in', mx, mz, s: this.shoveLatch ? 1 : 0, b: brace ? 1 : 0, c: charge ? 1 : 0, p: this.spinLatch ? 1 : 0 } : { t: 'in', mx, mz, s: this.shoveLatch ? 1 : 0, b: brace ? 1 : 0 }));
      this.predictShove = this.shoveLatch;
      this.predictSpin = this.spinLatch;
      this.shoveLatch = false;
      this.spinLatch = false;
    }
    if (this.local && !this.local.out && this.phase === 'fight') {
      const others = [];
      const latest = this.buf.at(-1);
      if (latest) for (const [id, q] of latest.map) if (id !== this.myId && !(q[6] & 4)) others.push({ id, x: q[1], z: q[2], vx: q[3], vz: q[4], ry: q[5], shoveT: q[6] & 1 ? 0.1 : 0, cool: 1, brace: !!(q[6] & 2), out: false, hitT: 0, charge: 0, slideT: q[6] & 16 ? 0.2 : 0, slideCool: 1, spinT: q[6] & 32 ? 0.2 : 0, spinCool: 1, power: q[7] || null, powerT: q[7] ? 1 : 0, frozenT: q[6] & 64 ? 0.2 : 0 });
      const w = { t: this.serverT ?? 0, R: this.R ?? this.rules.R0, yetis: [this.local, ...others], powers: [], nextPower: 999, nextId: 0, seed: 1 };
      this.rules.step(w, new Map([[this.myId, { mx, mz, shove: !!this.predictShove, brace, charge, spin: !!this.predictSpin }]]), dt);
      this.predictShove = false;
      this.predictSpin = false;
      this.local.out = false; // only the referee says who's in the sea
    }
    // draw everyone
    const rt = now - DELAY;
    const b = this.buf;
    let s0 = b[0];
    let s1 = b[0];
    for (let i = 0; i < b.length - 1; i++) {
      if (b[i].at <= rt && b[i + 1].at >= rt) {
        s0 = b[i];
        s1 = b[i + 1];
        break;
      }
      if (b[i + 1].at < rt) s0 = s1 = b[i + 1];
    }
    const k = s1 && s0 && s1.at > s0.at ? Math.min(1, Math.max(0, (rt - s0.at) / (s1.at - s0.at))) : 1;
    let alive = 0;
    for (const r of this.yetis.values()) {
      const q0 = s0?.map.get(r.id);
      const q1 = s1?.map.get(r.id) ?? q0;
      if (!q0) continue;
      const fl = q1[6];
      let px = q0[1] + (q1[1] - q0[1]) * k;
      let pz = q0[2] + (q1[2] - q0[2]) * k;
      let ry = q1[5];
      let vx = q1[3];
      let vz = q1[4];
      if (r.me && this.local && !(fl & 4)) {
        px = this.local.x;
        pz = this.local.z;
        ry = this.local.ry;
        vx = this.local.vx;
        vz = this.local.vz;
      }
      const root = r.y.root;
      if (fl & 4 || r.out) {
        r.sink = Math.min(2.6, r.sink + dt * 1.6);
        root.position.set(px, -r.sink, pz);
      } else {
        alive++;
        root.position.set(px, 0, pz);
      }
      let d = ry - root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      root.rotation.y += d * Math.min(1, dt * 14);
      const sp = Math.hypot(vx, vz);
      root.rotation.x = fl & 1 ? 0.28 : 0;
      if (fl & 32) root.rotation.y += dt * 18; // a spin
      if (this.kind === 'brawl') this.dressBrawler(r, fl, q1[7] || null, px, pz, time);
      if (!(fl & 4) && !r.out) {
        if (this.phase === 'over' && r.id === this.winnerId) r.anim.to('cheer');
        else if (fl & 16) r.anim.to('bellyslide', { fade: 0.08 });
        else if (fl & 128) r.anim.to('slide', { fade: 0.1 });
        else if (fl & 8) r.anim.to('hit', { once: true, fade: 0.05 });
        else if (fl & 2) r.anim.to('slide', { fade: 0.1 });
        else if (fl & 1) r.anim.to('run', { timeScale: 2.2, fade: 0.05 });
        else if (sp > 3.2) r.anim.to('run', { timeScale: Math.max(0.66, sp / 5) });
        else if (sp > 0.5) r.anim.to('walk', { timeScale: Math.max(0.5, sp / 2) });
        else r.anim.to('idle');
        if (fl & 1 && Math.random() < 0.6) this.puffs.emit(px, 0.15, pz, 1, { vy: 0.8, spread: 0.6, size: 0.45, life: 0.45, color: 0xe6f6ff });
      }
      r.y.mixer.update(dt);
      this.tags.place(r.tag, root.position, this.camera, now, innerWidth, innerHeight, 60);
    }
    // the floe melts: scale it and drop chunks off the edge
    const R = this.R ?? this.rules.R0;
    this.floe.scale.set(Math.max(0.001, R / R0), 1, Math.max(0.001, R / R0));
    if (this.kind === 'brawl') this.updateRink(dt, time);
    this.seaMat.uniforms.uR.value = R;
    this.seaMat.uniforms.uTime.value = time;
    if (this.lastBreak - R > 0.3) {
      this.lastBreak = R;
      for (let i = 0; i < 5; i++) this.breakChunk(R);
    } else if (R > this.lastBreak) this.lastBreak = R;
    for (const c of this.chunks) {
      if (c.t > 3) {
        c.m.visible = false;
        continue;
      }
      c.t += dt;
      c.m.position.y = 0.1 - c.t * c.t * 0.5;
      c.m.rotation.x += dt * c.spin;
      c.m.position.x += c.dx * dt;
      c.m.position.z += c.dz * dt;
    }
    // HUD
    this.$('.left').textContent = String(alive);
    const tt = this.serverT ?? 0;
    this.$('.clock').textContent = `${Math.floor(tt / 60)}:${String(Math.floor(tt % 60)).padStart(2, '0')}`;
    this.$('.meter u').style.width = `${Math.round(Math.max(0, 1 - R / this.rules.R0) * 100)}%`;
    this.$('.meter').classList.toggle('hot', R < this.rules.R1 + 0.5);
    const cd = this.$('.dash-count');
    if (this.phase === 'countdown' && this.countEnds) {
      const left = Math.ceil((this.countEnds - now) / 1000);
      const text = left > 0 ? String(left) : 'Shove!';
      if (cd.textContent !== text) {
        cd.textContent = text;
        cd.classList.remove('pop');
        void cd.offsetWidth;
        cd.classList.add('pop');
        sound.play(left > 0 ? 'beep' : 'go');
      }
      cd.classList.add('on');
    } else if (this.phase === 'fight' && now - (this.fightStart ?? 0) < 700) {
      cd.textContent = 'Shove!';
      cd.classList.add('on');
    } else cd.classList.remove('on');
    if (this.panelKey === 'lobby') {
      const row = this.$('.lobbyT b');
      if (row) row.textContent = `${Math.max(0, Math.ceil((this.lobbyEnds - now) / 1000))} s`;
    }
    // camera: high and angled, leaning toward you
    const me = this.yetis.get(this.myId);
    const mp = me && !me.out ? me.y.root.position : V();
    this.focus.lerp(V(mp.x * 0.4, 0, mp.z * 0.3), 1 - Math.exp(-dt * 3));
    this.shake = Math.max(0, (this.shake ?? 0) - dt);
    const sh = this.shake * 0.4;
    this.camera.position.set(this.focus.x + Math.sin(time * 37) * sh, 9.2, this.focus.z + 14.2 + Math.cos(time * 31) * sh);
    this.camera.lookAt(this.focus.x, -0.2, this.focus.z - 1.6);
    const st = this.dayNight.update(phase, this.camera, this.focus, time);
    this.seaMat.uniforms.uDay.value = st.day;
    this.snow.update(dt, this.camera);
    this.puffs.update(dt);
    return st;
  }

  updateRink(dt, time) {
    const hype = this.phase === 'fight' ? 1 : 0.4;
    for (const c of this.crowd ?? []) c.m.position.y = c.y + Math.max(0, Math.sin(time * 6 + c.ph)) * 0.35 * hype;
    const seen = new Set();
    for (const [id, kind, x, z] of this.pw ?? []) {
      seen.add(id);
      let m = this.powerMeshes.get(id);
      if (!m) {
        m = new THREE.Mesh(kind === 'frost' ? new THREE.OctahedronGeometry(0.42) : kind === 'wax' ? new THREE.CylinderGeometry(0.28, 0.28, 0.5, 12) : kind === 'grip' ? new THREE.BoxGeometry(0.42, 0.5, 0.6) : new THREE.SphereGeometry(0.36, 14, 10), mat(POWER_LOOK[kind]?.[0] ?? 'Gold'));
        m.userData.outline = 0.03;
        applyToon(m);
        this.scene.add(m);
        this.powerMeshes.set(id, m);
      }
      m.position.set(x, 0.65 + Math.sin(time * 3 + id) * 0.15, z);
      m.rotation.y = time * 2.2 + id;
    }
    for (const [id, m] of this.powerMeshes) {
      if (seen.has(id)) continue;
      this.scene.remove(m);
      this.powerMeshes.delete(id);
    }
  }

  // a brawler's extras: a block of ice when frozen, a glowing ring underfoot while a power lasts
  dressBrawler(r, fl, power, px, pz, time) {
    if (!r.cube) {
      r.cube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 1.5), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.45 }));
      r.cube.userData.outline = 0;
      this.scene.add(r.cube);
      r.ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
      this.scene.add(r.ring);
    }
    const out = !!(fl & 4) || r.out;
    r.cube.visible = !out && !!(fl & 64);
    r.cube.position.set(px, 1.3, pz);
    r.ring.visible = !out && !!power && power !== 'frost';
    if (r.ring.visible) {
      r.ring.material.color.setHex(POWER_LOOK[power]?.[1] ?? 0xffffff);
      r.ring.position.set(px, 0.05, pz);
      r.ring.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
    }
  }

  breakChunk(R) {
    const c = this.chunks.find((x) => x.t > 3);
    if (!c) return;
    const a = Math.random() * Math.PI * 2;
    c.m.position.set(Math.cos(a) * (R + 0.5), 0.1, Math.sin(a) * (R + 0.5));
    c.m.rotation.set(0, a, 0);
    c.dx = Math.cos(a) * 0.6;
    c.dz = Math.sin(a) * 0.6;
    c.spin = (Math.random() - 0.5) * 2;
    c.t = 0;
    c.m.visible = true;
    this.puffs.emit(c.m.position.x, 0.1, c.m.position.z, 4, { vy: 1.5, spread: 1, size: 0.5, life: 0.6, color: 0xffffff });
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.puffs.resize();
  }
}

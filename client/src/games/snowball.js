// Snowball Showdown: two teams in a walled snow field with forts. Aim with the mouse, click to throw, hold R to scoop.
// Three hits freeze a yeti for a few seconds; first team to 12 freezes wins. The server referees
// (server/src/arena.js, rules in shared/snowball.js). Your own yeti and your own snowballs are predicted locally (no
// lag); each throw tells the server the round time on your screen, so hits are judged against what you saw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti, Animator } from '../game/yeti.js';
import { DayNight } from '../game/daynight.js';
import { Snowfall } from '../game/snow.js';
import { Puffs } from '../game/fx.js';
import { Tags } from '../game/remotes.js';
import { WS, fetchJSON } from '../net/net.js';
import { sound } from '../audio/sound.js';
import { SNOW, WALLS, move, inWall } from '../../../shared/snowball.js';

const DELAY = 100; // ms: others are drawn this far in the past, between two server states
const TEAM_COLORS = [0x2f6bd1, 0xe8761c];
const TEAM_NAMES = ['Blue', 'Orange'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const T = (x, y, z, ry = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1));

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

export class SnowballShowdown {
  constructor(renderer, gltf, { ui }) {
    this.renderer = renderer;
    this.gltf = gltf;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 900);
    this.dayNight = new DayNight(this.scene, { shadowSize: 1024 });
    this.scene.fog.near = 60;
    this.scene.fog.far = 220;
    this.snow = new Snowfall(this.scene, 700);
    this.puffs = new Puffs(this.scene, 420);
    this.buildArena();
    this.buildUI(ui);
    this.yetis = new Map();
    this.buf = [];
    this.active = false;
    this.focus = V();
    this.mouse = new THREE.Vector2();
    this.ray = new THREE.Raycaster();
    this.ground = new THREE.Plane(V(0, 1, 0), 0);
    this.aimPoint = V();
    this.mine = []; // my snowballs, flown here the moment I throw: { x,y,z, vx,vy,vz, life, at, id (server's, once confirmed), done, hitSeen }
    this.hidden = new Map(); // server ball id -> ms: my balls the local ones stand in for
    this.cool = 0;
    const canvas = renderer.domElement;
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (this.active && e.button === 0) this.throwLatch = true;
    });
  }

  // ---------------------------------------------------------------- the field
  buildArena() {
    const S = this.scene;
    const W = SNOW.HALF_W;
    const D = SNOW.HALF_D;
    const L = [];
    // the field, banks round it, and a band of trodden snow down the middle
    L.push([new THREE.PlaneGeometry(W * 2 + 40, D * 2 + 40).rotateX(-Math.PI / 2), 'Snow']);
    L.push([new THREE.PlaneGeometry(1.2, D * 2).rotateX(-Math.PI / 2), 'SnowShade', T(0, 0.01, 0)]);
    for (const [x, z, w, d] of [[0, -D - 0.6, W * 2 + 2.4, 1.2], [0, D + 0.6, W * 2 + 2.4, 1.2], [-W - 0.6, 0, 1.2, D * 2], [W + 0.6, 0, 1.2, D * 2]]) {
      L.push([new THREE.BoxGeometry(w, 0.8, d), 'Snow', T(x, 0.4, z)]);
    }
    // forts: packed snow walls with a cap and snowball stacks
    for (const [x, z, hw, hd] of WALLS) {
      L.push([new THREE.BoxGeometry(hw * 2, SNOW.WALL_H, hd * 2), 'Snow', T(x, SNOW.WALL_H / 2, z)]);
      L.push([new THREE.BoxGeometry(hw * 2 + 0.12, 0.16, hd * 2 + 0.12), 'SnowShade', T(x, SNOW.WALL_H + 0.04, z)]);
      const along = hw > hd;
      for (let k = -1; k <= 1; k += 2) {
        const px = x + (along ? k * hw * 0.55 : 0);
        const pz = z + (along ? 0 : k * hd * 0.55);
        L.push([new THREE.SphereGeometry(0.17, 8, 6), 'Snow', T(px, SNOW.WALL_H + 0.25, pz)]);
      }
    }
    // pines and far mountains round the field
    const r = (() => {
      let a = 77;
      return () => ((a = (a * 16807) % 2147483647) / 2147483647);
    })();
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      const x = Math.cos(a) * (W + 5 + r() * 6);
      const z = Math.sin(a) * (D + 5 + r() * 6);
      const s = 0.9 + r() * 0.8;
      L.push([new THREE.CylinderGeometry(0.2 * s, 0.28 * s, 1.1 * s, 7), 'WoodDark', T(x, 0.55 * s, z)]);
      L.push([new THREE.ConeGeometry(1.5 * s, 2.6 * s, 8), 'Pine', T(x, 2.3 * s, z)]);
      L.push([new THREE.ConeGeometry(1.05 * s, 2.0 * s, 8), 'Pine', T(x, 3.5 * s, z)]);
      L.push([new THREE.ConeGeometry(0.45 * s, 0.6 * s, 8), 'Snow', T(x, 4.55 * s, z)]);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + r() * 0.3;
      const h = 40 + r() * 45;
      L.push([new THREE.ConeGeometry(30 + r() * 20, h, 7), 'Rock', T(Math.cos(a) * 170, h / 2 - 6, Math.sin(a) * 170)]);
      L.push([new THREE.ConeGeometry(14 + r() * 6, h * 0.4, 7), 'Snow', T(Math.cos(a) * 170, h * 0.82, Math.sin(a) * 170)]);
    }
    // team banners at each end
    for (const [team, side] of [[0, -1], [1, 1]]) {
      for (const z of [-D + 1.2, D - 1.2]) {
        L.push([new THREE.CylinderGeometry(0.07, 0.09, 3.2, 6), 'WoodDark', T(side * (W - 0.6), 1.6, z)]);
        L.push([new THREE.BoxGeometry(0.06, 0.9, 1.3), team ? 'Orange' : 'Jersey', T(side * (W - 0.6), 2.7, z + 0.65)]);
      }
    }
    const g = new THREE.Group();
    for (const [geo, name] of parts(L)) {
      const m = new THREE.Mesh(geo, mat(name));
      m.receiveShadow = true;
      m.castShadow = name !== 'Snow' || geo.attributes.position.count < 50000;
      g.add(m);
    }
    g.userData.outline = 0.03;
    applyToon(g);
    S.add(g);
    // team zones: tinted snow at each base
    for (const [team, side] of [[0, -1], [1, 1]]) {
      const zone = new THREE.Mesh(new THREE.PlaneGeometry(4.4, D * 2 - 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TEAM_COLORS[team], transparent: true, opacity: 0.16, depthWrite: false }));
      zone.position.set(side * (W - 2.4), 0.015, 0);
      S.add(zone);
    }
    // snowballs in flight
    const ballGeo = new THREE.SphereGeometry(SNOW.BALL_R, 10, 8);
    this.balls = new THREE.InstancedMesh(ballGeo, mat('Snow'), 80);
    this.balls.count = 0;
    this.balls.castShadow = true;
    const bg = new THREE.Group();
    bg.add(this.balls);
    bg.userData.outline = 0.012;
    applyToon(bg);
    this.ballHull = this.balls.children.find((c) => c.isInstancedMesh) ?? null;
    S.add(bg);
    // the aim reticle on the snow
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
    this.reticle.position.y = 0.03;
    S.add(this.reticle);
    this.m4 = new THREE.Matrix4();
  }

  buildUI(ui) {
    const ball = '<i class="sb-ball"></i>';
    this.ui = document.createElement('div');
    this.ui.className = 'dash sumo snowball';
    this.ui.innerHTML = `
      <div class="dash-top">
        <div class="pill big team-blue"><span>Blue</span><b class="s0">0</b></div>
        <div class="pill big"><b class="clock">2:00</b></div>
        <div class="pill big team-orange"><b class="s1">0</b><span>Orange</span></div>
      </div>
      <div class="dash-track">Snowball Showdown · first to ${SNOW.TARGET} freezes</div>
      <div class="dash-count"></div>
      <div class="sb-me"><span class="sb-warm"></span><span class="sb-ammo">${ball.repeat(SNOW.AMMO)}</span><span class="sb-tip"></span></div>
      <div class="dash-hint"><b>WASD</b> move · <b>mouse</b> aim · <b>click</b> throw · hold <b>R</b> to scoop snow · <b>Esc</b> leave</div>
      <div class="dash-panel"><h2></h2><div class="rows"></div><p class="note"></p><div class="actions"></div></div>`;
    ui.appendChild(this.ui);
    this.tags = new Tags(this.ui);
    this.ui.style.display = 'none';
    this.$ = (s) => this.ui.querySelector(s);
  }

  // ---------------------------------------------------------------- session (same flow as Ice Sumo)
  async play({ prefs, token, name, guest }) {
    this.guest = guest;
    this.balance = null;
    this.rounds = 0;
    this.played = false;
    this.buf = [];
    this.phase = null;
    this.active = true;
    this.ui.style.display = '';
    this.panel('Finding a snowball fight…', [], '', []);
    let room = 'snowball-1';
    try {
      room = (await fetchJSON('/arena/join?mode=snowball')).room;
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
      if (m.phase === 'fight' || m.phase === 'countdown') this.panel('A fight is on', [], "You're in the next round. Watch their aim!", [['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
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
    this.panel('Snowball Showdown', [['Yetis here', String(waiting)], ['Next round', `${Math.ceil(Math.max(0, seconds))} s`, 'lobbyT']], 'Two teams, townsfolk fill the gaps. Three hits and you freeze!', [['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
  }

  clearYetis() {
    for (const r of this.yetis.values()) {
      this.scene.remove(r.y.root, r.ring, r.ice);
      r.tag.el.remove();
    }
    this.yetis.clear();
    this.buf = [];
    this.local = null;
    this.mine = [];
    this.hidden.clear();
  }

  setRoster(fighters) {
    this.clearYetis();
    for (const f of fighters) {
      const y = makeYeti(this.gltf, { fur: f.fur, acc: f.acc ?? [] });
      this.scene.add(y.root);
      const anim = new Animator(y);
      anim.to('idle', { fade: 0 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TEAM_COLORS[f.team ?? 0], transparent: true, opacity: 0.9, depthWrite: false }));
      ring.position.y = 0.025;
      this.scene.add(ring);
      const ice = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.1 }));
      ice.visible = false;
      this.scene.add(ice);
      const me = f.id === this.myId;
      const tag = this.tags.make(me ? 'You' : f.bot ? `${f.name} · bot` : f.name, { bot: f.bot });
      tag.el.classList.add(f.team ? 'team-orange' : 'team-blue');
      if (me) tag.el.classList.add('you');
      this.yetis.set(f.id, { id: f.id, name: f.name, bot: f.bot, team: f.team ?? 0, me, y, anim, ring, ice, tag });
      if (me) this.myTeam = f.team ?? 0;
    }
    this.rounds++;
  }

  snapshot(m) {
    const now = performance.now();
    this.buf.push({ at: now, t2: m.t2, y: new Map(m.y.map((q) => [q[0], q])), b: m.b });
    if (this.buf.length > 12) this.buf.shift();
    this.serverT = m.t2;
    this.score = m.score;
    const mine = m.y.find((q) => q[0] === this.myId);
    if (!mine) return;
    const [, x, z, vx, vz, ry, fl, hp, ammo] = mine;
    this.hp = hp;
    this.ammo = ammo;
    this.frozen = !!(fl & 1);
    this.scooping = !!(fl & 4);
    if (!this.local || this.frozen) {
      this.local = { x, z, vx, vz, ry, ammo, scoop: 0, scooping: false };
      return;
    }
    const L = this.local;
    const ex = x - L.x;
    const ez = z - L.z;
    if (Math.hypot(ex, ez) > 1.6) Object.assign(L, { x, z, vx, vz });
    else {
      L.x += ex * 0.25;
      L.z += ez * 0.25;
      L.vx += (vx - L.vx) * 0.4;
      L.vz += (vz - L.vz) * 0.4;
    }
    L.ammo = Math.max(0, ammo - this.mine.filter((b) => b.id === null).length); // throws it hasn't seen yet
  }

  // a throw happens here and now: ball, swing and sound without waiting for the server (it gets the same throw)
  throwLocal(me, ax, az) {
    const n = Math.hypot(ax, az) || 1;
    const dx = ax / n;
    const dz = az / n;
    this.mine.push({ x: me.x + dx * 0.55, y: 1.25, z: me.z + dz * 0.55, vx: dx * SNOW.BALL_SPEED + me.vx * 0.3, vy: SNOW.BALL_UP, vz: dz * SNOW.BALL_SPEED + me.vz * 0.3, life: SNOW.BALL_LIFE, at: performance.now(), id: null, done: false, hitSeen: false });
    me.ammo = Math.max(0, me.ammo - 1);
    this.cool = SNOW.THROW_COOL + 0.04; // a hair longer than the server's, so it never refuses a throw we drew
    const r = this.yetis.get(this.myId);
    if (r) r.anim.to('throw', { once: true, fade: 0.05, timeScale: 1.6 });
    sound.play('throw');
  }

  // fly my local snowballs: walls and the ground splat them; a rival on screen stops them (the server confirms the hit)
  flyMine(dt) {
    const now = performance.now();
    for (const b of this.mine) {
      if (b.done) continue;
      b.life -= dt;
      b.vy -= SNOW.GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      let end = b.life <= 0 || b.y <= 0.05 || Math.abs(b.x) > SNOW.HALF_W + 1 || Math.abs(b.z) > SNOW.HALF_D + 1 || (b.y < SNOW.WALL_H && inWall(b.x, b.z));
      if (!end && b.y >= 0.2 && b.y <= 2.1) {
        for (const r of this.yetis.values()) {
          if (r.me || r.team === this.myTeam || r.ice.visible) continue;
          const p = r.y.root.position;
          if (Math.hypot(p.x - b.x, p.z - b.z) > SNOW.BODY + SNOW.BALL_R) continue;
          b.hitSeen = true;
          end = true;
          this.puffs.emit(b.x, b.y, b.z, 10, { vy: 1.6, spread: 1.8, size: 0.42, life: 0.45, color: 0xffffff, gravity: 3, drag: 2 });
          break;
        }
      }
      if (end) {
        b.done = true;
        if (!b.hitSeen && b.life > 0) this.puffs.emit(b.x, Math.max(0.2, b.y), b.z, 8, { vy: 1.4, spread: 1.6, size: 0.4, life: 0.5, color: 0xffffff, gravity: 3, drag: 2 });
      }
    }
    // forget balls the server has confirmed and that have landed, and throws it never confirmed
    this.mine = this.mine.filter((b) => !(b.done && b.id !== null) && !(b.id === null && now - b.at > 1000));
    for (const [id, at] of this.hidden) if (now - at > 3000) this.hidden.delete(id);
  }

  event(e) {
    if (e.k === 'throw') {
      if (e.id === this.myId) {
        // the throw we already drew: from now on the local ball stands in for this server ball
        const mine = this.mine.find((b) => b.id === null);
        if (mine) {
          mine.id = e.b;
          this.hidden.set(e.b, performance.now());
          return;
        }
      }
      const r = this.yetis.get(e.id);
      if (r) r.anim.to('throw', { once: true, fade: 0.05, timeScale: 1.6 });
      if (e.id === this.myId) sound.play('throw');
    } else if (e.k === 'splat') {
      if (this.hidden.has(e.b)) return; // our local ball already splatted
      this.puffs.emit(e.x, Math.max(0.2, e.y), e.z, 8, { vy: 1.4, spread: 1.6, size: 0.4, life: 0.5, color: 0xffffff, gravity: 3, drag: 2 });
    } else if (e.k === 'hit') {
      const mine = this.hidden.has(e.b) ? this.mine.find((b) => b.id === e.b) : null;
      if (mine) mine.done = true;
      if (!mine?.hitSeen) this.puffs.emit(e.x, 1.2, e.z, 16, { vy: 2, spread: 2.4, size: 0.5, life: 0.6, color: 0xffffff, gravity: 4, drag: 2 });
      const r = this.yetis.get(e.id);
      if (r) r.anim.to('hit', { once: true, fade: 0.05, timeScale: 1.4 });
      if (e.id === this.myId || e.by === this.myId) {
        sound.play('hit');
        if (e.id === this.myId) this.shake = 0.3;
      }
    } else if (e.k === 'freeze') {
      const r = this.yetis.get(e.id);
      if (r) this.puffs.emit(r.y.root.position.x, 1.2, r.y.root.position.z, 30, { vy: 2.5, spread: 3, size: 0.55, life: 0.9, color: 0xbfe6ff, gravity: 3, drag: 1.5, kind: 1 });
      sound.play('crash');
      if (e.by === this.myId) this.tip(`You froze ${r?.name ?? 'someone'}!`);
      else if (e.id === this.myId) this.tip('Frozen! Back in a moment…');
    } else if (e.k === 'thaw') {
      const r = this.yetis.get(e.id);
      if (r) this.puffs.emit(r.y.root.position.x, 1, r.y.root.position.z, 12, { vy: 1.5, spread: 1.6, size: 0.45, life: 0.6, color: 0xffffff });
    }
  }

  tip(text) {
    const el = this.$('.sb-tip');
    el.textContent = text;
    clearTimeout(this.tipT);
    this.tipT = setTimeout(() => (el.textContent = ''), 2200);
  }

  async over(m) {
    const name = (id) => (id === this.myId ? 'You' : this.yetis.get(id)?.name ?? '?');
    if (this.yetis.has(this.myId)) this.played = true;
    this.lastWinner = m.winner;
    const won = m.winner !== null && m.winner === this.myTeam;
    for (const r of this.yetis.values()) if (m.winner !== null && r.team === m.winner) r.anim.to('cheer', { fade: 0.2 });
    if (won) sound.play('win');
    const [b, o] = m.score ?? [0, 0];
    const rows = [[`${TEAM_NAMES[0]} ${b} : ${o} ${TEAM_NAMES[1]}`, m.winner === null ? 'Draw' : `${TEAM_NAMES[m.winner]} wins`, 'score']];
    if (m.mvp) rows.push(['MVP (most freezes)', name(m.mvp), 'best']);
    const mine = m.places.find((p) => p[0] === this.myId);
    if (mine?.[2]) rows.push(['Earned', `+${mine[2]} Flakes`, 'earn']);
    const title = m.winner === null ? "It's a draw!" : won ? 'Your team wins!' : `${TEAM_NAMES[m.winner]} wins this one`;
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
    this.settle?.(null);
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
    const fighting = this.phase === 'fight';
    // aim: the mouse ray on the snow
    this.ray.setFromCamera(this.mouse, this.camera);
    this.ray.ray.intersectPlane(this.ground, this.aimPoint);
    const { x, y } = input.axis();
    const mx = x;
    const mz = -y;
    if (input.consume('Space')) this.throwLatch = true;
    const scoop = input.keys.has('KeyR');
    if (fighting && input.consume('Escape')) {
      this.panel('Leave the fight?', [], 'Your team will miss you.', [['stay', 'Keep fighting', { primary: true, hotkey: ['Enter'] }], ['back', 'Back to town', { hotkey: ['Escape'] }]]).then((k) => k === 'back' && this.leave());
    }
    const me = this.local;
    let ax = 0;
    let az = 0;
    if (me) {
      const dx = this.aimPoint.x - me.x;
      const dz = this.aimPoint.z - me.z;
      const d = Math.hypot(dx, dz) || 1;
      ax = dx / d;
      az = dz / d;
    }
    this.cool = Math.max(0, this.cool - dt);
    let threw = false;
    if (this.throwLatch && me && fighting && !this.frozen && me.ammo > 0 && this.cool <= 0 && !me.scooping) {
      threw = true;
      this.throwLocal(me, ax, az);
    }
    this.throwLatch = false;
    this.sendT = (this.sendT ?? 0) + dt;
    if ((threw || this.sendT >= 0.05) && this.ws?.readyState === 1 && fighting) {
      this.sendT = 0;
      const m = { t: 'in', mx, mz, ax, az, s: threw ? 1 : 0, r: scoop ? 1 : 0 };
      if (threw && Number.isFinite(this.viewT)) m.v = Math.round(this.viewT * 1000) / 1000; // the round time on screen
      this.ws.send(JSON.stringify(m));
    }
    if (me && fighting && !this.frozen) {
      const ammo = me.ammo;
      move(me, { mx, mz, ax, az, scoop }, dt);
      me.ammo = ammo; // a scooped snowball only counts once the server has made it (else we could throw one it lacks)
    }
    this.flyMine(dt);
    // draw everyone between two server states (you: predicted)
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
    if (s0) this.viewT = s0.t2 + ((s1?.t2 ?? s0.t2) - s0.t2) * k;
    for (const r of this.yetis.values()) {
      const q0 = s0?.y.get(r.id);
      const q1 = s1?.y.get(r.id) ?? q0;
      if (!q0) continue;
      let px = q0[1] + (q1[1] - q0[1]) * k;
      let pz = q0[2] + (q1[2] - q0[2]) * k;
      let ry = q1[5];
      let sp = Math.hypot(q1[3], q1[4]);
      const fl = q1[6];
      if (r.me && me && !(fl & 1)) {
        px = me.x;
        pz = me.z;
        ry = Math.atan2(ax, az);
        sp = Math.hypot(me.vx, me.vz);
      }
      const root = r.y.root;
      root.position.set(px, 0, pz);
      let d = ry - root.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      root.rotation.y += d * Math.min(1, dt * 16);
      r.ring.position.set(px, 0.025, pz);
      r.ice.visible = !!(fl & 1);
      r.ice.position.set(px, 1.1, pz);
      if (fl & 1) r.anim.to('idle', { fade: 0.1 });
      else if (fl & 4) r.anim.to('sit', { fade: 0.15 });
      else if (r.anim.name === 'throw' || r.anim.name === 'hit') {
        if (!r.anim.active?.isRunning()) r.anim.to(sp > 0.5 ? 'run' : 'idle', { fade: 0.15 });
      } else if (this.phase === 'over' && r.team === this.lastWinner) r.anim.to('cheer');
      else if (sp > 3) r.anim.to('run', { timeScale: Math.max(0.66, sp / 5) });
      else if (sp > 0.4) r.anim.to('walk', { timeScale: Math.max(0.5, sp / 2) });
      else r.anim.to('idle');
      r.y.mixer.update(fl & 1 ? 0 : dt);
      this.tags.place(r.tag, root.position, this.camera, now, innerWidth, innerHeight, 60);
    }
    // snowballs in flight (between the same two states)
    let n = 0;
    const b1 = new Map((s1?.b ?? []).map((q) => [q[0], q]));
    for (const q0 of s0?.b ?? []) {
      if (this.hidden.has(q0[0])) continue; // ours: drawn from the local copy below
      const q1 = b1.get(q0[0]) ?? q0;
      this.m4.makeTranslation(q0[1] + (q1[1] - q0[1]) * k, q0[2] + (q1[2] - q0[2]) * k, q0[3] + (q1[3] - q0[3]) * k);
      this.balls.setMatrixAt(n++, this.m4);
      if (n >= 80) break;
    }
    for (const b of this.mine) {
      if (b.done || n >= 80) continue;
      this.m4.makeTranslation(b.x, b.y, b.z);
      this.balls.setMatrixAt(n++, this.m4);
    }
    this.balls.count = n;
    if (this.ballHull) this.ballHull.count = n;
    this.balls.instanceMatrix.needsUpdate = true;
    // reticle
    this.reticle.visible = fighting && !this.frozen;
    this.reticle.position.set(this.aimPoint.x, 0.03, this.aimPoint.z);
    this.reticle.material.color.setHex(this.ammo > 0 ? 0xffffff : 0xff8a7a);
    // HUD
    const [sb, so] = this.score ?? [0, 0];
    this.$('.s0').textContent = String(sb);
    this.$('.s1').textContent = String(so);
    const left = Math.max(0, SNOW.ROUND_S - (this.serverT ?? 0));
    this.$('.clock').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    const hp = this.hp ?? SNOW.HP;
    const warm = '<i class="sb-heart"></i>';
    const cold = '<i class="sb-heart cold"></i>';
    const wEl = this.$('.sb-warm');
    const wHtml = warm.repeat(Math.max(0, hp)) + cold.repeat(Math.max(0, SNOW.HP - hp));
    if (wEl.innerHTML !== wHtml) wEl.innerHTML = wHtml;
    const ammo = me ? me.ammo : this.ammo ?? SNOW.AMMO;
    const aEl = this.$('.sb-ammo');
    const aHtml = '<i class="sb-ball"></i>'.repeat(Math.max(0, ammo)) + '<i class="sb-ball empty"></i>'.repeat(Math.max(0, SNOW.AMMO - ammo));
    if (aEl.innerHTML !== aHtml) aEl.innerHTML = aHtml;
    this.$('.sb-me').classList.toggle('scooping', !!this.scooping);
    if (fighting && ammo === 0 && !this.scooping && now - (this.lastTip ?? 0) > 4000) {
      this.lastTip = now;
      this.tip('Out of snowballs: hold R to scoop');
    }
    const cd = this.$('.dash-count');
    if (this.phase === 'countdown' && this.countEnds) {
      const l = Math.ceil((this.countEnds - now) / 1000);
      const text = l > 0 ? String(l) : 'Throw!';
      if (cd.textContent !== text) {
        cd.textContent = text;
        cd.classList.remove('pop');
        void cd.offsetWidth;
        cd.classList.add('pop');
        sound.play(l > 0 ? 'beep' : 'go');
      }
      cd.classList.add('on');
    } else if (fighting && now - (this.fightStart ?? 0) < 700) {
      cd.textContent = 'Throw!';
      cd.classList.add('on');
    } else cd.classList.remove('on');
    if (this.panelKey === 'lobby') {
      const row = this.$('.lobbyT b');
      if (row) row.textContent = `${Math.max(0, Math.ceil((this.lobbyEnds - now) / 1000))} s`;
    }
    // camera: high over the field, leaning toward you
    const mp = me ? V(me.x, 0, me.z) : V();
    this.focus.lerp(V(mp.x * 0.35, 0, mp.z * 0.25), 1 - Math.exp(-dt * 3));
    this.shake = Math.max(0, (this.shake ?? 0) - dt);
    const sh = this.shake * 0.35;
    this.camera.position.set(this.focus.x + Math.sin(time * 37) * sh, 17, this.focus.z + 15.5);
    this.camera.lookAt(this.focus.x, 0, this.focus.z - 0.8);
    const st = this.dayNight.update(phase, this.camera, this.focus, time);
    this.snow.update(dt, this.camera);
    this.puffs.update(dt);
    return st;
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.puffs.resize();
  }
}

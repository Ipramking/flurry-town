// Campfires, drawn and used (shared/camps.js has the rules; server/src/camps.js keeps the fires).
//
// Each fire is alive: cel-shaded flames (camera-facing, banded core / middle / rim, licking and swaying) sized by how
// well it's going, a bed of pulsing embers, sparks drifting up, a flickering pool of light on the snow, a crackle
// when you're close, and wood smoke (fx.js). Round it: a kettle on a tripod (steam when it's hot), a woodpile that
// goes down as people take logs, and a lantern swinging by each tent.
//
// And things to do (the 'act' below runs the player while one's going): warm your hands, sit on a log (and wake
// there if the Wilds knock you out), roast a marshmallow (a timing game: golden = Toasty), pour a cocoa, take logs
// and stoke the fire (or light it again), nap in a tent.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { Batcher, M } from './world.js';
import { mat } from './palette.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIRES, fireState, seatsOf, pileOf, tentsOf, PILE_MAX, CARRY, ROAST } from '../../../shared/camps.js';

const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));
const SIZE = { roaring: 1.3, burning: 1, low: 0.5, out: 0 };
const LABEL = { roaring: 'roaring', burning: 'burning', low: 'burning low', out: 'out' };
const SPARKS = 18;
const SHOW_R = 110;

// ---- the flame: a quad that faces the camera, the shape and its bands drawn in the shader
const FLAME_GEO = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
const flameMaterial = (seed) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSeed: { value: seed } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; uniform float uSeed; varying vec2 vUv;
      void main() {
        float y = vUv.y;
        float t = uTime + uSeed;
        // it sways more the higher you go
        float x = (vUv.x - 0.5) * 2.0 + (sin(y * 5.0 - t * 6.0) * 0.16 + sin(y * 11.0 - t * 9.3) * 0.06) * y;
        // a teardrop: round at the bottom, to a point at the top; the top edge breaks into licking tongues
        float w = y < 0.24 ? sqrt(max(0.0, 1.0 - pow((0.24 - y) / 0.24, 2.0))) : pow(max(0.0, (1.0 - y) / 0.76), 0.85);
        w *= 0.92;
        w += (sin(x * 9.0 + t * 4.0) * 0.5 + sin(x * 17.0 - t * 6.5) * 0.3) * 0.16 * smoothstep(0.35, 0.9, y);
        float m = w - abs(x);
        if (m < 0.0) discard;
        float k = m / max(w, 0.001);
        vec3 c = vec3(0.93, 0.27, 0.12);                                   // the rim: deep orange-red
        if (k > 0.16) c = vec3(1.0, 0.52, 0.16);                           // the body: orange
        if (k > 0.5 && y < 0.72) c = vec3(1.0, 0.8, 0.3);                  // inside: yellow
        if (k > 0.68 && y < 0.45) c = vec3(1.0, 0.96, 0.78);               // the hot core
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });

// soft round light: a radial gradient texture for the glow and the pool on the snow
function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,190,110,1)');
  gr.addColorStop(0.35, 'rgba(255,140,60,0.55)');
  gr.addColorStop(1, 'rgba(255,110,40,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Campfires {
  // net: send(msg); hud: toast(); sound: play(); puffs: emit()
  constructor(scene, groundAt, { send, hud, sound, puffs }) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.send = send;
    this.hud = hud;
    this.sound = sound;
    this.puffs = puffs;
    this.t = 0;
    this.logs = 0;
    this.checkpoint = null;
    this.act = null; // what you're doing at a fire right now
    this.netAnim = null; // what your moves tell the others (napping: 'inside')
    this.light = radialTexture();
    this.colliders = [];
    this.fires = FIRES.map((f) => this.build(f));
    this.smoke = this.fires.map((F) => new THREE.Vector3(F.x, F.y + 2.1, F.z));
    this.buildRoastUi();
  }

  build(f) {
    const y = this.groundAt(f.x, f.z);
    const root = new THREE.Group();
    root.position.set(f.x, y, f.z);
    this.scene.add(root);
    // the static bits: kettle on its tripod over the fire, the woodpile's rack, a lantern pole by each tent
    const B = new Batcher(0.022);
    const base = M(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      // leaning in: feet out past the stones, tops meeting over the fire
      B.add(new THREE.CylinderGeometry(0.045, 0.05, 2.5, 6), 'WoodDark', at(base, Math.cos(a) * 0.62, 1.12, Math.sin(a) * 0.62, 0, 1, 1, 1, -Math.sin(a) * 0.45, Math.cos(a) * 0.45));
    }
    B.add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 4), 'RockDark', at(base, 0, 2.02, 0));
    const pile = pileOf(f);
    const pb = at(base, pile.x - f.x, 0, pile.z - f.z, -pile.ry);
    for (const s of [-0.62, 0.62]) {
      for (const d of [-0.32, 0.32]) B.add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), 'WoodDark', at(pb, s, 0.5, d));
    }
    B.add(new THREE.BoxGeometry(1.4, 0.06, 0.72), 'WoodDark', at(pb, 0, 0.03, 0));
    const tents = tentsOf(f);
    for (const tn of tents) {
      const side = { x: tn.door.x + Math.cos(tn.ry) * 1.1 - f.x, z: tn.door.z - Math.sin(tn.ry) * 1.1 - f.z };
      tn.pole = side;
      B.add(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 6), 'WoodDark', at(base, side.x, 1.05, side.z));
      B.add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), 'WoodDark', at(base, side.x, 2.02, side.z, 0, 1, 1, 1, 0, Math.PI / 2));
    }
    const stat = B.build();
    stat.traverse((o) => o.isMesh && (o.castShadow = true));
    applyToon(stat);
    root.add(stat);
    // the kettle (red enamel, a dark lid and handle), hanging from the tripod
    const kettle = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10).scale(1, 0.82, 1), mat('Red'));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.08, 12), mat('RockDark'));
    lid.position.y = 0.21;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.32, 8), mat('Red'));
    spout.position.set(0.27, 0.05, 0);
    spout.rotation.z = -0.9;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 5, 14, Math.PI), mat('RockDark'));
    handle.position.y = 0.16;
    kettle.add(body, lid, spout, handle);
    kettle.position.y = 1.6;
    kettle.userData.outline = 0.02;
    applyToon(kettle);
    root.add(kettle);
    // the woodpile's logs: one instanced mesh, shown up to however many are left
    const logGeo = new THREE.CylinderGeometry(0.15, 0.15, 1.05, 9).rotateZ(Math.PI / 2);
    const logs = new THREE.InstancedMesh(logGeo, mat('Wood'), PILE_MAX);
    logs.userData.outline = 0.02;
    const slots = [[-0.31, 0.15], [0, 0.15], [0.31, 0.15], [-0.155, 0.42], [0.155, 0.42], [0, 0.69]];
    // stacked on the rack: lying along it (between its stakes), the bottom row first
    const rack = M(pile.x - f.x, 0, pile.z - f.z, -pile.ry);
    slots.forEach(([zz, yy], i) => logs.setMatrixAt(i, rack.clone().multiply(M(0, yy + 0.05, zz))));
    logs.castShadow = true;
    applyToon(logs);
    root.add(logs);
    // the embers: a heap of glowing coals, pulsing
    const coalMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a });
    const coalGeo = mergeGeometries(
      Array.from({ length: 7 }, (_, k) => {
        const a = k * 2.4;
        const r = 0.22 * (k % 2 ? 1 : 0.5);
        return new THREE.DodecahedronGeometry(0.09 + (k % 3) * 0.03).translate(Math.cos(a) * r, 0.1, Math.sin(a) * r);
      }),
    );
    const coals = new THREE.Mesh(coalGeo, coalMat);
    root.add(coals);
    // the flames: a big one and two smaller, each facing the camera
    const flames = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(FLAME_GEO, flameMaterial(i * 2.3 + f.id));
      m.position.y = 0.12;
      root.add(m);
      return m;
    });
    // glow, a pool of light on the snow, sparks
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.light, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.position.y = 0.9;
    root.add(glow);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.light, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    pool.position.y = 0.04;
    root.add(pool);
    const sp = new Float32Array(SPARKS * 3);
    const sc = new Float32Array(SPARKS * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sparks.frustumCulled = false;
    root.add(sparks);
    const life = new Float32Array(SPARKS).map(() => Math.random());
    const vel = Array.from({ length: SPARKS }, () => new THREE.Vector3());
    // a lantern by each tent, swinging a little in the wind
    const lanterns = tents.map((tn) => {
      const g = new THREE.Group();
      g.position.set(tn.pole.x, 2.0, tn.pole.z);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), mat('RockDark'));
      frame.position.y = -0.24;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.22), mat('EmitWarm'));
      glass.position.y = -0.24;
      const glass2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.15), mat('EmitWarm'));
      glass2.position.y = -0.24;
      g.add(frame, glass, glass2);
      g.userData.outline = 0.015;
      applyToon(g);
      root.add(g);
      return g;
    });
    return { ...f, y, root, kettle, logs, coals, coalMat, flames, glow, pool, sparks, sp, sc, life, vel, lanterns, tents, pile, seats: seatsOf(f), until: 0, n: PILE_MAX, size: 0, flare: 0, crackle: 0, steam: 0 };
  }

  // ---- from the server
  setAll(rows) {
    for (const [id, until, n] of rows ?? []) {
      const F = this.fires[id];
      if (!F) continue;
      F.until = until;
      this.setPile(id, n);
    }
  }

  setFire(id, until, lit, mine) {
    const F = this.fires[id];
    if (!F) return;
    F.until = until;
    F.flare = 1; // a log going on: it flares up and throws sparks
    for (let i = 0; i < SPARKS; i++) F.life[i] = Math.random() * 0.3;
    if (mine) this.hud.toast(lit ? 'You got the fire going again!' : 'You threw a log on the fire.', 2200);
  }

  setPile(id, n) {
    const F = this.fires[id];
    if (!F) return;
    F.n = n;
    F.logs.count = n;
    F.logs.children.forEach((h) => (h.count = n)); // its ink hull
  }

  state(F, now = Date.now()) {
    return fireState(F.until, now);
  }

  // ---- what's near you to do: a tent door, the woodpile, the fire itself
  near(p) {
    let best = null;
    for (const F of this.fires) {
      const d = Math.hypot(F.x - p.x, F.z - p.z);
      if (d > 10) continue;
      for (const tn of F.tents) if (Math.hypot(tn.door.x - p.x, tn.door.z - p.z) < 1.9) best = { what: 'tent', F, tent: tn };
      if (!best && Math.hypot(F.pile.x - p.x, F.pile.z - p.z) < 1.9) best = { what: 'pile', F };
      if (!best && d < 3.4) best = { what: 'fire', F };
      if (best) return best;
    }
    return null;
  }

  // the menu at a fire: what you can do right now
  menu(F) {
    const st = this.state(F);
    const c = [];
    if (st !== 'out') {
      c.push(['warm', 'Warm your hands']);
      c.push(['sit', 'Sit on a log (you’ll wake here if the Wilds knock you out)']);
      c.push(['roast', 'Roast a marshmallow']);
      c.push(['cocoa', 'Pour a mug of cocoa']);
    }
    if (this.logs) c.push(['stoke', st === 'out' ? `Light the fire (a log: you have ${this.logs})` : `Throw a log on (you have ${this.logs})`]);
    else if (st === 'out' || st === 'low') c.push(['nolog', 'Fetch a log from the woodpile first']);
    c.push(['bye', 'Leave it']);
    const line = st === 'out' ? 'Cold ashes and a few embers. It needs a log to get going again.' : st === 'low' ? 'The fire’s burning low. A log would perk it up.' : st === 'roaring' ? 'The fire’s roaring. Lovely and warm.' : 'A good fire, crackling away.';
    return { line, choices: c };
  }

  // ---- doing things
  // begin something; player: the local Player, ctx: { groundAt }
  begin(kind, F, player) {
    const p = player.root.position;
    const toFire = Math.atan2(F.x - p.x, F.z - p.z);
    if (kind === 'take') {
      if (F.n <= 0) return this.hud.toast('The woodpile is empty: more wood turns up in a minute or two.', 2400);
      if (this.logs >= CARRY) return this.hud.toast(`Your arms are full (${CARRY} logs).`, 2000);
      this.send({ t: 'camp', do: 'take', id: F.id });
      player.root.rotation.y = Math.atan2(F.pile.x - p.x, F.pile.z - p.z);
      this.act = { kind: 'pick', F, t: 0, dur: 0.7 };
      player.to('pickup', { once: true, fade: 0.1 });
      return;
    }
    if (kind === 'nolog') return;
    if (kind === 'stoke') {
      this.send({ t: 'camp', do: 'stoke', id: F.id });
      player.root.rotation.y = toFire;
      player.to('throw', { once: true, fade: 0.06 });
      this.act = { kind: 'toss', F, t: 0, dur: 0.75, log: this.flyingLog(player) };
      return;
    }
    // the rest stand you at the fire's edge, facing it
    const r = Math.hypot(F.x - p.x, F.z - p.z);
    if (kind === 'warm' || kind === 'roast' || kind === 'cocoa') {
      const k = r > 0.01 ? (kind === 'roast' ? 2.05 : 2.2) / r : 1;
      const tx = F.x + (p.x - F.x) * k;
      const tz = F.z + (p.z - F.z) * k;
      this.act = { kind, F, t: 0, from: p.clone(), to: new THREE.Vector3(tx, this.groundAt(tx, tz), tz), ry: Math.atan2(F.x - tx, F.z - tz), dur: kind === 'cocoa' ? 3.2 : Infinity };
      if (kind === 'roast') this.startRoast();
      if (kind === 'cocoa') {
        this.send({ t: 'camp', do: 'cocoa', id: F.id });
        this.act.mug = this.mug(player);
      }
      player.to(kind === 'roast' ? 'roast' : 'warm', { fade: 0.25 });
      return;
    }
    if (kind === 'sit') {
      // the nearest log
      const s = F.seats.map((s) => [Math.hypot(s.x - p.x, s.z - p.z), s]).sort((a, b) => a[0] - b[0])[0][1];
      this.act = { kind, F, t: 0, from: p.clone(), to: new THREE.Vector3(s.x, this.groundAt(s.x, s.z) - 0.08, s.z), ry: s.ry, dur: Infinity, seat: s };
      this.send({ t: 'camp', do: 'sit', id: F.id });
      player.to('chairsit', { once: true, fade: 0.15 });
      return;
    }
    if (kind === 'tent') {
      this.send({ t: 'camp', do: 'tent', id: F.id });
      this.act = { kind: 'nap', F, t: 0, dur: Infinity, out: { x: p.x, z: p.z, ry: player.root.rotation.y + Math.PI } };
      this.netAnim = 'inside';
      player.root.visible = false;
      this.hud.toast('A cosy nap in the tent. Warmth fills right up. (E or move to get up)', 3200);
    }
  }

  get busy() {
    return !!this.act;
  }

  // a log flying from your hand into the fire
  flyingLog(player) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 8).rotateZ(Math.PI / 2), mat('Wood'));
    applyToon(m);
    this.scene.add(m);
    return { m, from: player.root.position.clone().add(new THREE.Vector3(0, 1.6, 0)) };
  }

  mug(player) {
    const g = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.16, 10), mat('Teal'));
    const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10).rotateX(-Math.PI / 2), mat('WoodDark'));
    cocoa.position.y = 0.075;
    g.add(cup, cocoa);
    applyToon(g);
    player.root.add(g);
    g.position.set(0, 1.12, 0.42);
    return g;
  }

  // the player's update while doing something (main.js calls this instead of player.update)
  update1(dt, input, player) {
    const A = this.act;
    if (!A) return;
    A.t += dt;
    const root = player.root;
    const moving = input.axis().x || input.axis().y;
    const end = () => this.stop(player);
    if (A.kind === 'pick' || A.kind === 'toss') {
      if (A.log) {
        // the log arcs into the fire
        const k = Math.min(1, Math.max(0, (A.t - 0.25) / 0.45));
        const to = new THREE.Vector3(A.F.x, A.F.y + 0.25, A.F.z);
        A.log.m.position.lerpVectors(A.log.from, to, k);
        A.log.m.position.y += Math.sin(k * Math.PI) * 0.9;
        A.log.m.rotation.y = k * 4;
        A.log.m.visible = k < 1;
      }
      player.yeti.mixer.update(dt);
      if (A.t >= A.dur) end();
      return;
    }
    if (A.kind === 'nap') {
      if (moving || input.consume('KeyE') || input.consume('Space')) end();
      return;
    }
    // glide to the spot, then the pose
    const k = Math.min(1, A.t / 0.45);
    root.position.lerpVectors(A.from, A.to, k * k * (3 - 2 * k));
    let dy = A.ry - root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    root.rotation.y += dy * Math.min(1, dt * 10);
    player.vel.set(0, 0, 0);
    if (A.kind === 'sit' && A.t > 0.55 && player.activeName === 'chairsit') player.to('chair', { fade: 0.25 });
    if (A.kind === 'sit' && A.up != null) {
      // getting up off the log
      if (A.t - A.up > 0.5) {
        const s = A.seat;
        const ox = (s.x - A.F.x) / Math.hypot(s.x - A.F.x, s.z - A.F.z);
        const oz = (s.z - A.F.z) / Math.hypot(s.x - A.F.x, s.z - A.F.z);
        root.position.set(s.x + ox * 0.9, this.groundAt(s.x + ox * 0.9, s.z + oz * 0.9), s.z + oz * 0.9);
        return end();
      }
    } else if (A.kind === 'sit' && (moving || input.consume('KeyE') || input.consume('Space'))) {
      A.up = A.t;
      player.to('chairup', { once: true, fade: 0.1 });
    }
    if (A.kind === 'roast') this.roastStep(dt, input, player);
    if (A.kind === 'cocoa') {
      // sip: the mug to your mouth now and then, steam off the top
      if (A.mug) A.mug.position.set(0, 1.12 + Math.max(0, Math.sin(A.t * 2.2)) * 0.35, 0.42 - Math.max(0, Math.sin(A.t * 2.2)) * 0.12);
      A.steam = (A.steam ?? 0) - dt;
      if (A.steam <= 0 && A.mug) {
        A.steam = 0.35;
        const w = A.mug.getWorldPosition(new THREE.Vector3());
        this.puffs.emit(w.x, w.y + 0.15, w.z, 1, { vy: 0.6, spread: 0.08, size: 0.18, life: 0.9, color: 0xffffff, drag: 1 });
      }
      if (A.t >= A.dur || moving) end();
    }
    if (A.kind === 'warm' && (moving || input.consume('KeyE') || input.consume('Space'))) end();
    player.yeti.mixer.update(dt);
  }

  stop(player) {
    const A = this.act;
    if (!A) return;
    this.act = null;
    this.netAnim = null;
    if (A.log) this.scene.remove(A.log.m);
    if (A.mug) player.root.remove(A.mug);
    if (A.kind === 'roast') {
      this.roastEl.style.display = 'none';
      if (A.stick) this.scene.remove(A.stick);
    }
    if (A.kind === 'nap') {
      player.root.visible = true;
      player.root.position.set(A.out.x, this.groundAt(A.out.x, A.out.z), A.out.z);
      player.root.rotation.y = A.out.ry;
    }
    player.to('idle', { fade: 0.2 });
  }

  // ---- roasting: the marshmallow on its stick over the flames, and a meter for the timing
  buildRoastUi() {
    this.roastEl = document.createElement('div');
    this.roastEl.className = 'roast';
    this.roastEl.innerHTML = `<b>Roasting</b><i><s class="g"></s><s class="b"></s><u></u></i><span>E to pull it out · golden = Toasty</span>`;
    this.roastEl.style.display = 'none';
    const g = this.roastEl.querySelector('.g');
    g.style.left = `${ROAST.golden[0] * 100 / 1.15}%`;
    g.style.width = `${(ROAST.golden[1] - ROAST.golden[0]) * 100 / 1.15}%`;
    const b = this.roastEl.querySelector('.b');
    b.style.left = `${ROAST.burnt * 100 / 1.15}%`;
    document.body.appendChild(this.roastEl);
  }

  startRoast() {
    const A = this.act;
    A.done = 0;
    A.speed = 1 / ROAST.secs;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.4, 5).rotateX(Math.PI / 2).translate(0, 0, 0.7), mat('WoodDark'));
    const mm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.13, 10).rotateX(Math.PI / 2), new THREE.MeshToonMaterial({ color: 0xfffaf0 }));
    mm.position.z = 1.38;
    const blaze = new THREE.Mesh(FLAME_GEO, flameMaterial(7.7));
    blaze.scale.set(0.22, 0.32, 1);
    blaze.position.set(0, 0.02, 1.38);
    blaze.visible = false;
    A.stick = new THREE.Group();
    A.stick.rotation.order = 'YXZ'; // yaw, then the stick's tilt
    A.stick.add(stick, mm, blaze);
    A.mm = mm;
    A.blaze = blaze;
    this.scene.add(A.stick);
    this.roastEl.style.display = '';
  }

  roastStep(dt, input, player) {
    const A = this.act;
    if (A.t < 0.5) {
      A.stick.visible = false;
    } else {
      A.stick.visible = !A.eaten;
      // over the flames it cooks (faster on a big fire); a little jiggle in the hand
      const st = this.state(A.F);
      if (!A.result) A.done += dt * A.speed * (0.6 + 0.4 * SIZE[st]) * (0.85 + 0.3 * Math.sin(A.t * 3.1));
      const r = player.root;
      const fwd = new THREE.Vector3(Math.sin(r.rotation.y), 0, Math.cos(r.rotation.y));
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const lift = A.result ? Math.min(1, (A.t - A.resultAt) / 0.5) : 0; // pulled out: up toward your mouth
      A.stick.position.copy(r.position).addScaledVector(fwd, 0.35 - lift * 0.3).addScaledVector(right, -0.22 + lift * 0.1);
      A.stick.position.y += 0.95 + lift * 0.6;
      A.stick.rotation.set(0.12 - lift * 0.9 + Math.sin(A.t * 7) * 0.02, r.rotation.y, 0);
      // its colour: white, to golden, to brown, to black (and alight)
      const d = A.done;
      const c = A.mm.material.color;
      if (d < 0.5) c.setHex(0xfffaf0);
      else if (d < ROAST.golden[1]) c.lerpColors(new THREE.Color(0xfffaf0), new THREE.Color(0xe8a94a), (d - 0.5) / (ROAST.golden[1] - 0.5));
      else if (d < ROAST.burnt) c.lerpColors(new THREE.Color(0xe8a94a), new THREE.Color(0x8a4a1a), (d - ROAST.golden[1]) / (ROAST.burnt - ROAST.golden[1]));
      else c.lerpColors(new THREE.Color(0x8a4a1a), new THREE.Color(0x1d1410), Math.min(1, (d - ROAST.burnt) / 0.15));
      A.blaze.visible = d > ROAST.burnt && !A.result;
      if (A.blaze.visible) {
        A.blaze.material.uniforms.uTime.value = this.t * 1.6;
        A.blaze.lookAt(this.camPos ?? A.blaze.position);
        if (!A.sizzled) {
          A.sizzled = true;
          this.sound.play('sizzle');
        }
      }
      this.roastEl.querySelector('u').style.left = `${(Math.min(1.15, d) / 1.15) * 100}%`;
      if (!A.result && (input.consume('KeyE') || input.consume('Space') || d >= 1.15)) {
        A.result = d < ROAST.golden[0] ? 'raw' : d <= ROAST.golden[1] + 0.06 ? 'golden' : 'burnt';
        A.resultAt = A.t;
        this.send({ t: 'camp', do: 'roast', id: A.F.id, result: A.result });
        this.hud.toast({ raw: 'Still squishy and cold in the middle. Have another go!', golden: 'Perfectly golden! You feel Toasty: the cold bites half as hard for 3 minutes.', burnt: 'Charcoal on a stick. Crunchy... and a little warming.' }[A.result], 3400);
        this.sound.play(A.result === 'golden' ? 'buy' : 'munch');
        if (A.result === 'golden') player.to('cheer', { once: true, fade: 0.15 });
      }
      if (A.result && !A.eaten && A.t - A.resultAt > 0.7) {
        A.eaten = true;
        this.sound.play('munch');
      }
      if (A.result && A.t - A.resultAt > 1.6) this.stop(player);
    }
    if (!A.result && (input.axis().x || input.axis().y)) this.stop(player);
  }

  // ---- your load of logs, carried under one arm
  setLogs(n, player) {
    this.logs = n;
    if (!player) return;
    if (!this.bundle) {
      this.bundle = new THREE.Group();
      for (let i = 0; i < CARRY; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.8, 8).rotateX(Math.PI / 2), mat('Wood'));
        l.position.set((i % 2) * 0.18 - 0.09, Math.floor(i / 2) * 0.17, 0);
        this.bundle.add(l);
      }
      this.bundle.userData.outline = 0.015;
      applyToon(this.bundle);
      this.bundle.position.set(-0.52, 1.05, 0.05);
      this.bundle.rotation.y = 0.15;
    }
    if (this.bundle.parent !== player.root) player.root.add(this.bundle);
    this.bundle.children.forEach((l, i) => (l.visible = i < n));
    this.bundle.visible = n > 0;
  }

  // ---- every frame: the fires that are near enough to see
  update(dt, camPos, day, listener) {
    this.t += dt;
    this.camPos = camPos;
    const now = Date.now();
    const night = 1 - day;
    for (const F of this.fires) {
      const d = Math.hypot(F.x - camPos.x, F.z - camPos.z);
      const show = d < SHOW_R;
      if (F.root.visible !== show) F.root.visible = show;
      if (!show) continue;
      const st = this.state(F, now);
      const want = SIZE[st];
      F.size += (want - F.size) * Math.min(1, dt * 1.5);
      F.flare = Math.max(0, F.flare - dt * 0.7);
      const s = F.size + F.flare * 0.6;
      const flick = 1 + 0.08 * Math.sin(this.t * 13 + F.id) + 0.05 * Math.sin(this.t * 23.7 + F.id * 2);
      // the flames, turned to face you
      const face = Math.atan2(camPos.x - F.x, camPos.z - F.z);
      const rx = Math.cos(face);
      const rz = -Math.sin(face);
      F.flames.forEach((m, i) => {
        m.visible = s > 0.05;
        m.rotation.y = face;
        const sz = i === 0 ? 1 : 0.62;
        m.scale.set(0.9 * sz * Math.max(0.35, s), 1.2 * sz * s * (i === 0 ? flick : 2 - flick), 1);
        const off = i === 0 ? 0 : i === 1 ? -0.26 : 0.26;
        m.position.set(rx * off - Math.sin(face) * (i === 0 ? 0 : 0.08), 0.12, rz * off - Math.cos(face) * (i === 0 ? 0 : 0.08));
        m.material.uniforms.uTime.value = this.t * (1 + i * 0.13);
      });
      // embers: brighter as it burns; a dull glow when it's out
      const ember = st === 'out' ? 0.25 + 0.1 * Math.sin(this.t * 1.7 + F.id) : 0.75 + 0.25 * Math.sin(this.t * 3 + F.id);
      F.coalMat.color.setRGB(1 * ember, 0.45 * ember, 0.15 * ember);
      // the light it throws: much more at night
      const L = Math.min(1, s) * flick;
      // the halo sits just behind the flames (they hide it where they are, so it doesn't wash them out)
      F.glow.position.set(-Math.sin(face) * 0.6, 0.85, -Math.cos(face) * 0.6);
      F.glow.scale.setScalar(2.2 + 2.8 * L);
      F.glow.material.opacity = (0.14 + 0.46 * night) * L;
      F.pool.material.opacity = (0.08 + 0.55 * night) * L;
      F.pool.scale.setScalar(0.75 + 0.25 * L);
      // sparks: born in the flames, drifting up and fading
      const rate = s;
      for (let i = 0; i < SPARKS; i++) {
        F.life[i] += dt * (0.7 + (i % 5) * 0.12);
        if (F.life[i] >= 1) {
          if (Math.random() > rate * 0.9 + F.flare) {
            F.life[i] = 1;
            F.sc[i * 3] = F.sc[i * 3 + 1] = F.sc[i * 3 + 2] = 0;
            continue;
          }
          F.life[i] = 0;
          F.vel[i].set((Math.random() - 0.5) * 0.6, 1.3 + Math.random() * 1.6 + F.flare * 2, (Math.random() - 0.5) * 0.6);
          F.sp[i * 3] = (Math.random() - 0.5) * 0.4;
          F.sp[i * 3 + 1] = 0.4;
          F.sp[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
        }
        const v = F.vel[i];
        F.sp[i * 3] += (v.x + Math.sin(this.t * 4 + i) * 0.3) * dt;
        F.sp[i * 3 + 1] += v.y * dt;
        F.sp[i * 3 + 2] += v.z * dt;
        const a = 1 - F.life[i];
        F.sc[i * 3] = a;
        F.sc[i * 3 + 1] = a * (0.45 + 0.4 * a);
        F.sc[i * 3 + 2] = a * 0.15;
      }
      F.sparks.geometry.attributes.position.needsUpdate = true;
      F.sparks.geometry.attributes.color.needsUpdate = true;
      // the kettle sways on its chain and steams when the fire's going
      F.kettle.rotation.z = Math.sin(this.t * 1.3 + F.id) * 0.04;
      if (st !== 'out' && d < 40) {
        F.steam -= dt;
        if (F.steam <= 0) {
          F.steam = 0.5 + Math.random() * 0.4;
          this.puffs.emit(F.x + 0.38, F.y + 1.78, F.z, 1, { vx: 0.25, vy: 0.7, spread: 0.08, size: 0.22, life: 1.1, color: 0xffffff, drag: 1 });
        }
      }
      // lanterns swing; lit at night
      F.lanterns.forEach((l, i) => {
        l.rotation.z = Math.sin(this.t * 1.7 + i + F.id) * 0.12;
        l.rotation.x = Math.sin(this.t * 1.1 + i * 2) * 0.06;
      });
      // the crackle, when you're close to a fire that's going
      if (listener && st !== 'out') {
        const dl = Math.hypot(F.x - listener.x, F.z - listener.z);
        if (dl < 10) {
          F.crackle -= dt;
          if (F.crackle <= 0) {
            F.crackle = 0.06 + Math.random() * (0.55 - 0.3 * Math.min(1, s));
            this.sound.play('crackle', Math.min(1, s) * (1 - dl / 10));
          }
        }
      }
    }
  }
}

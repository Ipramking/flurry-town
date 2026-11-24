// Mount Frosty's runs, built in code (R7; where everything goes is shared/mountain.js): the ski lodge and the
// Finish Tower (with its clock board) at the foot, a chairlift with moving chairs up to the Summit Hut, the start
// gate, each course's gate flags, the Downhill's jumps, and the rocks, logs and wandering snowmen on Frosty Descent.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { Batcher, M, textTexture } from './world.js';
import { Pool, parts, T } from '../games/kit.js';
import { COURSES, OBSTACLES, LIFT, LODGE, FINISH, SUMMIT, SUMMIT_HUT, LAUNCH, courseLine, pointAt } from '../../../shared/mountain.js';
import { LAUNCH_TOP, deckY } from '../../../shared/glider.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const at = (base, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => base.clone().multiply(M(x, y, z, ry, sx, sy, sz, rx, rz));
const FLAG = { descent: 'Red', downhill: 'Jersey', slalom: 'Gold' };
const SEAT = 2.3; // a chair's seat hangs this far below the cable

export class Mountain {
  constructor(scene, groundAt) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.root = new THREE.Group();
    this.root.name = 'Mountain';
    this.colliders = [];
    this.glows = [];
    this.chimneys = [];
    this.details = []; // signs: hidden when too far to read (main.js)
    const B = new Batcher(0.025);
    this.build(B);
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    this.root.add(g);
    applyToon(this.root);
    scene.add(this.root);
    this.buildLift();
    this.buildSnowmen();
    this.t = 0;
  }

  sign(text, w, h, matrix, opts = {}) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ name: 'Sign', map: textTexture(text, opts) }));
    s.applyMatrix4(matrix);
    s.userData.outline = 0;
    this.root.add(s);
    this.details.push({ mesh: s, x: s.position.x, z: s.position.z, far: w > 3 ? 140 : 60 });
    return s;
  }

  // a log cabin with a snowy gable roof, a door, windows and a chimney (local +z is its front)
  cabin(B, x, z, ry, w, d, name) {
    const y = this.groundAt(x, z);
    const base = M(x, y, z, ry);
    B.add(new THREE.BoxGeometry(w, 3.2, d), 'Wood', at(base, 0, 1.6, 0));
    // snowed in: drifts banked against its walls (over the short bank of its pad, too); the door stays clear
    const drift = (lx, lz, sx, sz) => B.add(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 'Snow', at(base, lx, -0.05, lz, 0, sx, 0.5, sz));
    for (const s of [-1, 1]) {
      drift(s * (w / 2 - 1), d / 2 + 0.15, 1.2, 0.75);
      drift(s * (w / 4), -d / 2 - 0.15, w / 4 + 0.4, 0.85);
      drift(s * (w / 2 + 0.15), 0, 0.85, d / 2 + 0.3);
    }
    for (let k = 0; k < 7; k++) B.add(new THREE.CylinderGeometry(0.14, 0.14, w + 0.1, 6), 'WoodDark', at(base, 0, 0.25 + k * 0.45, d / 2 + 0.02, 0, 1, 1, 1, 0, Math.PI / 2));
    for (const s of [-1, 1]) {
      B.add(new THREE.BoxGeometry(w + 0.8, 0.18, d / 2 + 0.9), 'WoodDark', at(base, 0, 3.95, s * (d / 4 + 0.1), 0, 1, 1, 1, s * 0.62));
      B.add(new THREE.BoxGeometry(w + 0.9, 0.16, d / 2 + 0.95), 'Snow', at(base, 0, 4.07, s * (d / 4 + 0.12), 0, 1, 1, 1, s * 0.62));
    }
    B.add(new THREE.BoxGeometry(1.2, 2.1, 0.1), 'WoodDark', at(base, 0, 1.05, d / 2 + 0.06));
    for (const s of [-1, 1]) {
      B.add(new THREE.BoxGeometry(0.9, 0.8, 0.06), 'EmitWindow', at(base, s * (w / 2 - 1.3), 1.9, d / 2 + 0.06));
      this.glows.push([...V(s * (w / 2 - 1.3), 1.9, d / 2 + 0.4).applyMatrix4(base).toArray(), 0xffc56b, 2.2]);
    }
    B.add(new THREE.BoxGeometry(0.7, 2.2, 0.7), 'Rock', at(base, w / 2 - 1, 4.4, -d / 4));
    this.chimneys.push(V(w / 2 - 1, 5.6, -d / 4).applyMatrix4(base));
    this.colliders.push({ type: 'b', x, z, hw: w / 2 + 0.2, hd: d / 2 + 0.2, ry });
    this.sign(name, Math.min(w - 1, 4), 0.7, at(base, 0, 2.75, d / 2 + 0.12), { size: 110 });
  }

  build(B) {
    // ---- the foot: the ski lodge, and the Finish Tower straddling Frosty Road where both runs end
    this.cabin(B, LODGE.x, LODGE.z, LODGE.ry, 11, 7, 'Ski Lodge');
    const fin = pointAt('descent', courseLine('descent').length - 0.01);
    const fy = this.groundAt(FINISH.x, FINISH.z);
    const fbase = M(FINISH.x, fy, FINISH.z, fin.dir + Math.PI / 2); // its beam runs across the course
    const half = COURSES.descent.width / 2 + 1.2;
    for (const s of [-1, 1]) {
      // each leg reaches down to its own ground (the course crosses a slope here); the beam stays level
      const p = V(s * half, 0, 0).applyMatrix4(fbase);
      const dy = this.groundAt(p.x, p.z) - fy;
      const leg = 9 - dy + 0.3;
      B.add(new THREE.BoxGeometry(0.7, leg, 0.7), 'WoodDark', at(fbase, s * half, dy - 0.3 + leg / 2, 0));
      B.add(new THREE.BoxGeometry(1.3, 0.5, 1.3), 'RockDark', at(fbase, s * half, dy + 0.25, 0));
      this.colliders.push({ type: 'c', x: p.x, z: p.z, r: 0.6, crown: 0.7, tall: 9.5 });
    }
    B.add(new THREE.BoxGeometry(half * 2 + 1.2, 0.6, 0.8), 'Wood', at(fbase, 0, 7.6, 0));
    for (let k = 0; k < 9; k++) B.add(new THREE.ConeGeometry(0.28, 0.7, 3), ['Red', 'Gold', 'Jersey'][k % 3], at(fbase, -half + (k * half * 2) / 8, 7.05, 0, 0, 1, 1, 1, Math.PI));
    for (const face of [0, Math.PI]) {
      this.sign('FINISH', 5, 1.0, at(fbase, 0, 7.6, face ? -0.41 : 0.41, face), { size: 140 });
    }
    // the clock board above the beam: the last run and the best today (updated by the runs: setBoard)
    B.add(new THREE.BoxGeometry(4.6, 2.6, 0.3), 'Wood', at(fbase, 0, 9.6, 0));
    this.boardTex = textTexture([{ text: 'Frosty Descent', size: 70, y: 70, color: '#7cd8ff' }, { text: 'Downhill', size: 70, y: 260, color: '#7cd8ff' }], { w: 768, h: 420, bg: '#24324f' });
    for (const face of [0, Math.PI]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.35), new THREE.MeshStandardMaterial({ name: 'Sign', map: this.boardTex }));
      s.applyMatrix4(at(fbase, 0, 9.6, face ? -0.16 : 0.16, face));
      s.userData.outline = 0;
      this.root.add(s);
    }
    // ---- the summit: the hut, and the start gate (a timber arch with flags)
    this.cabin(B, SUMMIT_HUT.x, SUMMIT_HUT.z, SUMMIT_HUT.ry, 8, 6, 'Summit Hut');
    const s0 = pointAt('descent', 0.01);
    const sy = this.groundAt(SUMMIT.x, SUMMIT.z);
    const sbase = M(SUMMIT.x, sy, SUMMIT.z, s0.dir + Math.PI / 2);
    for (const s of [-1, 1]) {
      // each post reaches its own ground (the crest isn't quite level); the beam stays level
      const p = V(s * 4, 0, 0).applyMatrix4(sbase);
      const dy = this.groundAt(p.x, p.z) - sy;
      const post = 4.2 - dy + 0.3;
      B.add(new THREE.BoxGeometry(0.5, post, 0.5), 'WoodDark', at(sbase, s * 4, dy - 0.3 + post / 2, 0));
      this.colliders.push({ type: 'c', x: p.x, z: p.z, r: 0.45, crown: 0.5, tall: 4.5 });
    }
    B.add(new THREE.BoxGeometry(9, 0.5, 0.5), 'Wood', at(sbase, 0, 4.2, 0));
    for (const face of [0, Math.PI]) this.sign('START', 3.4, 0.7, at(sbase, 0, 4.2, face ? -0.27 : 0.27, face), { size: 130 });
    // ---- the courses: a pair of flags at every gate (red for Frosty Descent, blue for the Downhill)
    for (const [key, c] of Object.entries(COURSES)) {
      const { gates } = courseLine(key);
      for (let i = 1; i < gates.length - 1; i++) {
        const [x, z] = gates[i];
        const din = Math.atan2(x - gates[i - 1][0], z - gates[i - 1][1]);
        const dout = Math.atan2(gates[i + 1][0] - x, gates[i + 1][1] - z);
        const dir = Math.atan2(Math.sin(din) + Math.sin(dout), Math.cos(din) + Math.cos(dout));
        for (const s of [-1, 1]) {
          const px = x + Math.cos(dir) * s * (c.width / 2);
          const pz = z - Math.sin(dir) * s * (c.width / 2);
          const py = this.groundAt(px, pz);
          B.add(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), 'Snow', M(px, py + 1.2, pz));
          B.add(new THREE.BoxGeometry(0.03, 0.55, 0.8), FLAG[key], M(px, py + 2.05, pz + 0, dir + Math.PI / 2, 1, 1, 1, 0, 0).multiply(M(0, 0, 0.4)));
        }
      }
      // the Downhill's jumps: snow ramps across the course, rising to a lip
      for (const f of c.kickers ?? []) {
        const s = courseLine(key).length * f;
        const p = pointAt(key, s);
        const y = this.groundAt(p.x, p.z);
        const ramp = new THREE.BufferGeometry();
        const w = c.width / 2 - 1;
        const L = 4;
        const Hh = 1.3;
        const v = [
          [-w, 0, -L / 2], [w, 0, -L / 2], [-w, Hh, L / 2], [w, Hh, L / 2], [-w, 0, L / 2], [w, 0, L / 2],
        ];
        const idx = [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 0, 4, 2, 1, 3, 5];
        ramp.setAttribute('position', new THREE.Float32BufferAttribute(idx.flatMap((k) => v[k]), 3));
        ramp.computeVertexNormals();
        B.add(ramp, 'Snow', M(p.x, y - 0.05, p.z, p.dir));
        B.add(new THREE.BoxGeometry(w * 2, 0.08, 0.3), FLAG[key], M(p.x, y + Hh - 0.02, p.z, p.dir).multiply(M(0, 0, L / 2)));
      }
    }
    // ---- the obstacles on Frosty Descent: rocks and logs (snowmen wander: buildSnowmen)
    for (const o of OBSTACLES.descent) {
      const y = this.groundAt(o.x, o.z);
      if (o.type === 'rock') {
        B.add(new THREE.DodecahedronGeometry(1), 'Rock', M(o.x, y + 0.45, o.z, o.ry, 1.0, 0.75, 1.0));
        B.add(new THREE.DodecahedronGeometry(0.75), 'Snow', M(o.x, y + 0.95, o.z, o.ry, 1.0, 0.35, 1.0));
        this.colliders.push({ type: 'c', x: o.x, z: o.z, r: 1.0, crown: 1.1, tall: 1.3 });
      } else if (o.type === 'log') {
        B.add(new THREE.CylinderGeometry(0.35, 0.35, 4.6, 10), 'Wood', M(o.x, y + 0.33, o.z, o.ry, 1, 1, 1, 0, Math.PI / 2));
        B.add(new THREE.BoxGeometry(4.2, 0.12, 0.42), 'Snow', M(o.x, y + 0.68, o.z, o.ry));
        this.colliders.push({ type: 'b', x: o.x, z: o.z, hw: 2.3, hd: 0.36, ry: o.ry, log: true });
      }
    }
    this.buildLaunch(B);
    this.buildSlalom(B);
    this.buildTorches(B);
    this.buildSignposts(B);
  }

  // ---- the Slalom (lane L5): a little start arch at the top of the east flank, a finish banner at the bottom
  buildSlalom(B) {
    const g = COURSES.slalom.gates;
    const arch = (x, z, dir, text, w) => {
      const y = this.groundAt(x, z);
      const base = M(x, y, z, dir + Math.PI / 2);
      for (const s of [-1, 1]) {
        const p = V(s * w, 0, 0).applyMatrix4(base);
        const dy = this.groundAt(p.x, p.z) - y;
        const leg = 3.6 - dy;
        B.add(new THREE.BoxGeometry(0.32, leg, 0.32), 'WoodDark', at(base, s * w, dy + leg / 2, 0));
        this.colliders.push({ type: 'c', x: p.x, z: p.z, r: 0.3, tall: 3.6 });
      }
      B.add(new THREE.BoxGeometry(w * 2 + 0.6, 0.38, 0.38), 'Wood', at(base, 0, 3.5, 0));
      for (const face of [0, Math.PI]) this.sign(text, Math.min(3.2, w * 1.6), 0.6, at(base, 0, 3.5, face ? -0.2 : 0.2, face), { size: 120 });
    };
    arch(g[0][0], g[0][1], Math.atan2(g[1][0] - g[0][0], g[1][1] - g[0][1]), 'SLALOM', 2.6);
    const n = g.length - 1;
    arch(g[n][0], g[n][1], Math.atan2(g[n][0] - g[n - 1][0], g[n][1] - g[n - 1][1]), 'FINISH', 3.2);
  }

  // ---- torches along Frosty Descent (lane L5): lit after dark for the Night Run (their glow shows at night)
  buildTorches(B) {
    const { length } = courseLine('descent');
    const w = COURSES.descent.width / 2 + 2.2;
    for (let s = 20; s < length - 15; s += 38) {
      const p = pointAt('descent', s);
      for (const side of [-1, 1]) {
        const x = p.x + Math.cos(p.dir) * side * w;
        const z = p.z - Math.sin(p.dir) * side * w;
        const y = this.groundAt(x, z);
        B.add(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), 'WoodDark', M(x, y + 1.1, z));
        B.add(new THREE.CylinderGeometry(0.22, 0.12, 0.28, 8), 'RockDark', M(x, y + 2.3, z));
        B.add(new THREE.ConeGeometry(0.16, 0.42, 7), 'EmitWarm', M(x, y + 2.62, z));
        this.glows.push([x, y + 2.7, z, 0xffa24a, 2.6]);
      }
    }
  }

  // ---- signposts (lane L7): boards pointing the way, at the summit and at the foot of the lift
  buildSignposts(B) {
    const post = (x, z, boards) => {
      const y = this.groundAt(x, z);
      B.add(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 6), 'WoodDark', M(x, y + 1.7, z));
      this.colliders.push({ type: 'c', x, z, r: 0.2, tall: 3.4 });
      boards.forEach(([text, tx, tz], i) => {
        const dir = Math.atan2(tx - x, tz - z);
        // the board points its way: its text reads along it, an arrow at the pointy end
        const m = M(x, y + 3.0 - i * 0.42, z, dir - Math.PI / 2).multiply(M(0.75, 0, 0.06));
        this.sign(`${text}  ›`, 1.5, 0.34, m, { size: 64, w: 512, h: 116 });
        this.sign(`‹  ${text}`, 1.5, 0.34, M(x, y + 3.0 - i * 0.42, z, dir + Math.PI / 2).multiply(M(-0.75, 0, 0.06)), { size: 64, w: 512, h: 116 });
      });
    };
    const sg = COURSES.slalom.gates[0];
    post(-10, -287, [['Start gate', SUMMIT.x, SUMMIT.z], ['Summit Hut', SUMMIT_HUT.x, SUMMIT_HUT.z], ['Glider launch', LAUNCH.x, LAUNCH.z], ['Slalom', sg[0], sg[1]], ['Chairlift down', LIFT.top.x, LIFT.top.z]]);
    post(LIFT.base.x - 7, LIFT.base.z + 6, [['Chairlift up', LIFT.base.x, LIFT.base.z], ['Ski Lodge', LODGE.x, LODGE.z], ['Finish Tower', FINISH.x, FINISH.z], ['Village', 0, 0]]);
    post(sg[0] - 6, sg[1] - 3, [['Summit', SUMMIT.x, SUMMIT.z], ['Slalom', sg[0], sg[1] + 10]]);
  }

  // ---- the glider launch (lane L4): a timber ramp down the crest's south side on stilts, rails, a windsock and a sign
  buildLaunch(B) {
    const { x, z } = LAUNCH_TOP;
    const ry = LAUNCH.ry;
    const L = LAUNCH.length;
    // a point lx across, lz down the ramp, in the world (and the ground there)
    const W = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    const gAt = (lx, lz) => this.groundAt(...W(lx, lz));
    const P = (lx, y, lz, rot = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
      const [wx, wz] = W(lx, lz);
      return M(wx, y, wz, ry + rot, sx, sy, sz, rx, rz);
    };
    const y0 = deckY(0, this.groundAt);
    const y1 = deckY(1, this.groundAt);
    const len = Math.hypot(L, y0 - y1);
    const deck = P(0, (y0 + y1) / 2 - 0.11, L / 2, 0, 1, 1, 1, Math.atan2(y0 - y1, L));
    B.add(new THREE.BoxGeometry(3.2, 0.22, len + 0.3), 'Wood', deck);
    for (let k = 0; k < 12; k++) B.add(new THREE.BoxGeometry(3.24, 0.05, 0.09), 'WoodDark', deck.clone().multiply(M(0, 0.12, -len / 2 + 0.5 + (k * (len - 1)) / 11)));
    for (const sx of [-1, 1]) B.add(new THREE.BoxGeometry(0.12, 0.12, len), 'WoodDark', deck.clone().multiply(M(sx * 1.52, 0.8, 0)));
    // stilts down to the snow (which falls away under the lip), and the rail posts on top of them
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      const py = y0 + (y1 - y0) * u;
      for (const sx of [-1, 1]) {
        const g = gAt(sx * 1.48, L * u);
        const hgt = py - g + 0.92;
        B.add(new THREE.BoxGeometry(0.16, hgt, 0.16), 'WoodDark', P(sx * 1.48, g + hgt / 2 - 0.05, L * u));
      }
    }
    // a little platform at the top to stand on
    B.add(new THREE.BoxGeometry(3.6, 0.3, 3.0), 'Wood', P(0, Math.max(gAt(0, -1.5), y0) - 0.12, -1.5));
    // a windsock on a tall pole (which way the wind blows), striped flags along the rails
    const [wx, wz] = W(-3.4, -0.5);
    const wy = this.groundAt(wx, wz);
    B.add(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 6), 'WoodDark', M(wx, wy + 3.1, wz));
    B.add(new THREE.ConeGeometry(0.5, 1.9, 10, 1, true), 'Orange', M(wx + 0.55, wy + 5.7, wz + 0.85, 0.6, 1, 1, 1, Math.PI / 2 + 0.25));
    this.colliders.push({ type: 'c', x: wx, z: wz, r: 0.25, tall: 6.2 });
    for (let k = 1; k <= 4; k++) {
      const u = k / 5;
      const py = y0 + (y1 - y0) * u;
      for (const sx of [-1, 1]) B.add(new THREE.ConeGeometry(0.22, 0.6, 3), k % 2 ? 'Gold' : 'Purple', P(sx * 1.52, py + 1.35, L * u, sx * Math.PI / 2, 1, 1, 1, 0, Math.PI / 2));
    }
    const sy = gAt(2.8, -3);
    B.add(new THREE.BoxGeometry(0.16, 2.2, 0.16), 'WoodDark', P(2.8, sy + 1.1, -3));
    this.sign('Glider launch', 2.6, 0.62, P(2.8, sy + 2.3, -2.9), { size: 100 });
  }

  // ---- the chairlift: two stations, towers, the cable (up one side, down the other) and chairs going round
  cableY(z) {
    const { base, top, height } = LIFT;
    const yb = this.groundAt(base.x, base.z) + height;
    const yt = this.groundAt(top.x, top.z) + height;
    return yb + ((yt - yb) * (z - base.z)) / (top.z - base.z);
  }

  buildLift() {
    const { base, top, height } = LIFT;
    const B = new Batcher(0.02);
    this.liftLen = Math.hypot(top.z - base.z, this.cableY(top.z) - this.cableY(base.z));
    for (const st of [base, top]) {
      const y = this.groundAt(st.x, st.z);
      const b = M(st.x, y, st.z);
      B.add(new THREE.BoxGeometry(6, 0.4, 6), 'WoodDark', at(b, 0, 0.2, 0));
      for (const [sx, sz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) B.add(new THREE.BoxGeometry(0.35, height + 0.6, 0.35), 'RockDark', at(b, sx, (height + 0.6) / 2, sz));
      B.add(new THREE.BoxGeometry(6, 0.6, 6), 'Red', at(b, 0, height + 0.9, 0));
      B.add(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 16), 'RockDark', at(b, 0, height + 0.25, 0));
      this.colliders.push({ type: 'c', x: st.x, z: st.z, r: 0.5, crown: 3.2, tall: height + 1.2 });
    }
    this.sign('Chairlift', 2.6, 0.6, at(M(base.x, this.groundAt(base.x, base.z), base.z), 0, 2.2, 3.05), { size: 110 });
    // towers every ~30 m between the stations
    const n = Math.max(1, Math.round(Math.abs(top.z - base.z) / 30));
    for (let k = 1; k < n; k++) {
      const z = base.z + ((top.z - base.z) * k) / n;
      const y = this.groundAt(base.x, z);
      const cy = this.cableY(z);
      B.add(new THREE.CylinderGeometry(0.22, 0.3, cy - y + 0.3, 8), 'RockDark', M(base.x, (cy + y) / 2, z));
      B.add(new THREE.BoxGeometry(3.4, 0.25, 0.3), 'RockDark', M(base.x, cy + 0.15, z));
      this.colliders.push({ type: 'c', x: base.x, z, r: 0.35, crown: 1.8, tall: cy - y + 1 });
    }
    // the cable, both sides
    for (const s of [-1.3, 1.3]) {
      const a = V(base.x + s, this.cableY(base.z), base.z);
      const b = V(top.x + s, this.cableY(top.z), top.z);
      const g = new THREE.CylinderGeometry(0.035, 0.035, a.distanceTo(b), 4);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      B.add(g, 'Ink', null);
    }
    const g = B.build();
    g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
    applyToon(g);
    this.root.add(g);
    // chairs: a bench seat and back, hanging from the cable on a bar
    this.chairs = new Pool(this.root, parts([
      [new THREE.BoxGeometry(1.5, 0.12, 0.6), 'Red', T(0, 0, 0)],
      [new THREE.BoxGeometry(1.5, 0.6, 0.1), 'Red', T(0, 0.32, -0.28)],
      [new THREE.CylinderGeometry(0.04, 0.04, SEAT, 5), 'RockDark', T(0, SEAT / 2, -0.32)],
      [new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5).rotateZ(Math.PI / 2), 'RockDark', T(0, 0.5, 0.28)],
    ]), 40, 0.015);
    this.spacing = 16;
  }

  // a point on the lift: u 0..1 from the bottom to the top, on the up side (or the down side)
  liftAt(u, down = false) {
    const { base, top } = LIFT;
    const z = base.z + (top.z - base.z) * u;
    return { x: base.x + (down ? 1.3 : -1.3), y: this.cableY(z) - SEAT, z, ry: down ? 0 : Math.PI };
  }

  // the wandering snowmen on Frosty Descent (they cross back and forth over the course)
  buildSnowmen() {
    this.snowmen = OBSTACLES.descent.filter((o) => o.type === 'snowman').map((o) => ({ ...o, cx: o.x, cz: o.z, body: { type: 'c', x: o.x, z: o.z, r: 0.65 } }));
    this.snowPool = new Pool(this.root, parts([
      [new THREE.SphereGeometry(0.62, 14, 10), 'Snow', T(0, 0.55, 0)],
      [new THREE.SphereGeometry(0.46, 14, 10), 'Snow', T(0, 1.32, 0)],
      [new THREE.SphereGeometry(0.33, 12, 9), 'Snow', T(0, 1.9, 0)],
      [new THREE.TorusGeometry(0.33, 0.07, 6, 16).rotateX(Math.PI / 2), 'Red', T(0, 1.66, 0)],
      [new THREE.ConeGeometry(0.06, 0.32, 6).rotateX(Math.PI / 2), 'Orange', T(0, 1.9, 0.42)],
      [new THREE.SphereGeometry(0.045, 6, 4), 'Ink', T(-0.11, 2.0, 0.29)],
      [new THREE.SphereGeometry(0.045, 6, 4), 'Ink', T(0.11, 2.0, 0.29)],
      [new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10), 'RockDark', T(0, 2.3, 0)],
      [new THREE.CylinderGeometry(0.34, 0.34, 0.04, 12), 'RockDark', T(0, 2.15, 0)],
    ]), Math.max(1, this.snowmen.length), 0.02);
  }

  // moving things: chairs go round, snowmen wander
  update(dt, camPos) {
    this.t += dt;
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = V(1, 1, 1);
    // chairs: only when you're near enough to see the lift
    const near = !camPos || Math.hypot(camPos.x - LIFT.base.x, camPos.z - (LIFT.base.z + LIFT.top.z) / 2) < 260;
    if (near) {
      const loop = this.liftLen * 2;
      const off = (this.t * LIFT.speed) % this.spacing;
      for (let d = off; d < loop; d += this.spacing) {
        const up = d < this.liftLen;
        const u = up ? d / this.liftLen : 1 - (d - this.liftLen) / this.liftLen;
        const p = this.liftAt(u, !up);
        if (this.skipChair && up && Math.abs(u - this.skipChair) < 0.02) continue; // yours is drawn with you on it
        this.chairs.push(m4.compose(V(p.x, p.y, p.z), q.setFromAxisAngle(V(0, 1, 0), p.ry), one));
      }
      if (this.myChair) this.chairs.push(m4.compose(V(this.myChair.x, this.myChair.y, this.myChair.z), q.setFromAxisAngle(V(0, 1, 0), this.myChair.ry), one));
    }
    this.chairs.end();
    for (const s of this.snowmen) {
      const k = Math.sin(this.t * 0.55 + s.phase) * COURSES.descent.width * 0.42;
      s.x = s.cx + Math.cos(s.across) * k;
      s.z = s.cz - Math.sin(s.across) * k;
      s.body.x = s.x;
      s.body.z = s.z;
      const y = this.groundAt(s.x, s.z);
      this.snowPool.push(m4.compose(V(s.x, y, s.z), q.setFromAxisAngle(V(0, 1, 0), s.ry + Math.sin(this.t * 2 + s.phase) * 0.2), one));
    }
    this.snowPool.end();
  }

  // the snowmen's bodies (they move, so they're asked for every frame)
  bodies() {
    return this.snowmen.map((s) => s.body);
  }

  // the Finish Tower's clock board: the latest run and the day's bests
  setBoard(rows) {
    this.boardRows = rows; // (the Ski Lodge's wall shows them too)
    const lines = [];
    rows.forEach((r, i) => {
      lines.push({ text: r.course, size: 64, y: 62 + i * 190, color: '#7cd8ff' });
      lines.push({ text: r.line, size: 56, y: 132 + i * 190 });
    });
    const fresh = textTexture(lines, { w: 768, h: 420, bg: '#24324f' });
    this.boardTex.image = fresh.image;
    this.boardTex.needsUpdate = true;
  }
}

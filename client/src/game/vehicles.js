// Snowmobiles and sleds (Phase 2): built in code, parked round the open world (shared/vehicles.js), F to hop on and
// off. The server knows who's riding what, so everyone sees you ride it away and finds it where you left it.
// Riding is local physics: the snowmobile has an engine, brakes and steering and follows the hills (and leaves them
// over a crest); the sled has no engine: gravity pulls it downhill, you steer and brake. Both tilt with the ground
// and leave tracks in the snow.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyToon } from '../toon.js';
import { M, Batcher } from './world.js';
import { collide } from './player.js';
import { KINDS, MOUNT_RANGE } from '../../../shared/vehicles.js';
import { LAKE, SHORE, BOX_OUT } from '../../../shared/worldmap.js';
import { MARK } from './tracks.js';
import { mat } from './palette.js';

// each vehicle is merged into one mesh per material (a handful of draw calls, not forty)
const part = (B, geo, name, matrix) => B.add(geo, name, matrix);
const finish = (B) => {
  const g = B.build();
  g.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  return g;
};

// ---- shape helpers: vehicles are drawn side-on (z forward, y up) and pushed out sideways, so they're curved, not boxy
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const Y_UP = V3(0, 1, 0);

// smooth the normals across the rounded edges (so the toon light and the ink outline flow round the curves)
function smooth(g) {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}

// a side-on outline pushed out `w` wide (centred on x = 0) with rounded edges; taper(z, y) narrows it (nose, tail)
function side(shape, w, { bevel = 0.04, taper = null, curve = 10 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curve });
  g.rotateY(-Math.PI / 2); // the outline's x runs along z; the push runs along -x
  g.translate(w / 2, 0, 0);
  if (taper) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * taper(p.getZ(i), p.getY(i)));
  }
  return smooth(g);
}

// an outline from points [[z, y], ...]
function outline(pts) {
  const s = new THREE.Shape();
  pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  s.closePath();
  return s;
}

// a rounded rectangle, side-on
function rounded(z0, y0, z1, y1, r) {
  const s = new THREE.Shape();
  s.moveTo(z0 + r, y0);
  s.lineTo(z1 - r, y0);
  s.quadraticCurveTo(z1, y0, z1, y0 + r);
  s.lineTo(z1, y1 - r);
  s.quadraticCurveTo(z1, y1, z1 - r, y1);
  s.lineTo(z0 + r, y1);
  s.quadraticCurveTo(z0, y1, z0, y1 - r);
  s.lineTo(z0, y0 + r);
  s.quadraticCurveTo(z0, y0, z0 + r, y0);
  return s;
}

// a strip `t` thick following a centreline [[z, y], ...] (sled decks, runners and ski tips that curl up)
function ribbon(pts, t) {
  const L = [];
  const R = [];
  pts.forEach(([z, y], i) => {
    const [z0, y0] = pts[Math.max(0, i - 1)];
    const [z1, y1] = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(z1 - z0, y1 - y0) || 1;
    const nz = -(y1 - y0) / l;
    const ny = (z1 - z0) / l;
    L.push([z + (nz * t) / 2, y + (ny * t) / 2]);
    R.push([z - (nz * t) / 2, y - (ny * t) / 2]);
  });
  return outline([...L, ...R.reverse()]);
}

// points round an arc, side-on
const arc = (cz, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n;
  return [cz + Math.cos(a) * r, cy + Math.sin(a) * r];
});

// a tube along a smooth path, and a straight rod between two points
const tube = (pts, r, seg = 16) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), seg, r, 6, false);
function rod(a, b, r) {
  const A = V3(...a);
  const B = V3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y_UP, B.clone().sub(A).normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}

// paint jobs for snowmobiles (parked ones get one by their id, townsfolk drivers by theirs)
export const PAINTS = ['Red', 'Jersey', 'Gold', 'Teal', 'Orange', 'Purple'];
// ...and what only finders wear (lane F5: ten Golden Flakes; never on a town snowmobile)
const OWN_PAINTS = [...PAINTS, 'Starlight'];

// a snowmobile, nose to +z: curved hood and cowling, windscreen, padded seat, a track with its wheels, two skis on
// suspension arms, handlebars with hand guards (the grips stay where the rider's hands reach: GRIPS below)
function snowmobile(paint = 'Red', blade = false) {
  const g = new Batcher(0.012);
  const nose = (z) => 1 - 0.36 * Math.min(1, Math.max(0, (z - 0.55) / 1.1)) ** 1.3; // narrower toward the nose
  // hood and cowling
  const hood = new THREE.Shape();
  hood.moveTo(0.0, 0.6);
  hood.lineTo(0.3, 0.97);
  hood.quadraticCurveTo(0.95, 1.0, 1.52, 0.66);
  hood.quadraticCurveTo(1.7, 0.52, 1.52, 0.36);
  hood.lineTo(0.15, 0.3);
  hood.lineTo(0.0, 0.32);
  hood.closePath();
  part(g, side(hood, 0.8, { bevel: 0.07, taper: nose }), paint, null);
  // a white racing stripe over the top of the hood
  part(g, side(hood, 0.14, { bevel: 0.02, taper: nose }), 'Snow', M(0, 0.018, 0));
  // belly pan and bumper under the nose
  part(g, side(outline([[0.05, 0.31], [1.5, 0.37], [1.66, 0.26], [1.45, 0.14], [0.05, 0.2]]), 0.82, { bevel: 0.04, taper: nose }), 'RockDark', null);
  // the tunnel over the track, with a stripe down each side
  part(g, side(outline([[-1.34, 0.33], [-1.36, 0.56], [0.08, 0.63], [0.08, 0.3]]), 0.7, { bevel: 0.035 }), paint, null);
  for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(0.012, 0.06, 1.25), 'Snow', M(s * 0.39, 0.5, -0.62, 0, 1, 1, 1, 0.035));
  // padded seat, rounded at both ends
  const seat = new THREE.Shape();
  seat.moveTo(-1.2, 0.6);
  seat.lineTo(-1.22, 0.78);
  seat.quadraticCurveTo(-1.18, 0.9, -0.98, 0.9);
  seat.lineTo(-0.15, 0.92);
  seat.quadraticCurveTo(0.06, 0.93, 0.12, 0.8);
  seat.lineTo(0.1, 0.62);
  seat.closePath();
  part(g, side(seat, 0.48, { bevel: 0.05 }), 'RockDark', null);
  // windscreen: a curved, tinted shell leaning back
  const ws = new THREE.Shape();
  ws.moveTo(-0.4, 0);
  ws.lineTo(0.4, 0);
  ws.lineTo(0.33, 0.36);
  ws.quadraticCurveTo(0, 0.46, -0.33, 0.36);
  ws.closePath();
  const screen = new THREE.ExtrudeGeometry(ws, { depth: 0.025, bevelEnabled: false, curveSegments: 6 });
  const sp = screen.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, sp.getZ(i) - 0.45 * sp.getX(i) ** 2); // wrap round the rider
  part(g, smooth(screen), 'Ice', M(0, 0.95, 0.5, 0, 1, 1, 1, -0.55));
  // console with a gauge, and the handlebars on a riser
  part(g, side(rounded(0.2, 0.9, 0.5, 1.04, 0.05), 0.3, { bevel: 0.03 }), 'Ink', null);
  part(g, rod([0, 0.98, 0.36], [0, 1.1, 0.33], 0.035), 'RockDark', null);
  part(g, tube([[-0.52, 1.15, 0.27], [-0.3, 1.14, 0.31], [0, 1.1, 0.33], [0.3, 1.14, 0.31], [0.52, 1.15, 0.27]], 0.025, 20), 'RockDark', null);
  for (const s of [-1, 1]) {
    part(g, new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), 'Ink', M(s * 0.44, 1.14, 0.3, 0, 1, 1, 1, 0, Math.PI / 2)); // grips
    part(g, new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.09, 0.13, 0.12), paint, M(s * 0.5, 1.12, 0.36, 0, 1, 1, 1, Math.PI / 2)); // hand guards
    part(g, rod([s * 0.28, 1.13, 0.32], [s * 0.4, 1.34, 0.4], 0.012), 'RockDark', null); // mirror stalks
    part(g, new THREE.CylinderGeometry(0.065, 0.065, 0.025, 10), 'RockDark', M(s * 0.42, 1.38, 0.41, 0, 1, 1, 1, Math.PI / 2 - 0.2));
    part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), 'Ice', M(s * 0.42, 1.38, 0.395, 0, 1, 1, 1, Math.PI / 2 - 0.2));
    // twin headlights in chrome rims
    part(g, new THREE.TorusGeometry(0.1, 0.022, 6, 14), 'Frost', M(s * 0.2, 0.67, 1.41, 0, 1, 1, 1, -0.5));
    part(g, new THREE.SphereGeometry(0.09, 10, 8).scale(1, 1, 0.45), 'EmitWarm', M(s * 0.2, 0.67, 1.41, 0, 1, 1, 1, -0.5));
    // footrests
    part(g, new THREE.BoxGeometry(0.22, 0.04, 1.0), 'RockDark', M(s * 0.5, 0.4, -0.38));
    // skis with curled tips, on a spindle and two suspension arms with a shock
    part(g, side(ribbon([[-0.55, 0.03], [0.5, 0.03], ...arc(0.5, 0.25, 0.22, -Math.PI / 2, 0.25, 6)], 0.045), 0.15, { bevel: 0.015 }), 'RockDark', M(s * 0.52, 0, 0.95));
    part(g, rod([s * 0.52, 0.07, 0.98], [s * 0.5, 0.36, 0.98], 0.035), 'RockDark', null);
    part(g, rod([s * 0.5, 0.3, 0.88], [s * 0.18, 0.36, 0.7], 0.022), 'RockDark', null);
    part(g, rod([s * 0.5, 0.33, 1.06], [s * 0.18, 0.4, 1.1], 0.022), 'RockDark', null);
    part(g, rod([s * 0.5, 0.36, 0.98], [s * 0.26, 0.6, 0.86], 0.045), 'Gold', null);
    // bogie wheel hubs showing through the side of the track
    for (const z of [-1.15, -0.78, -0.42, -0.06]) part(g, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 10), 'Frost', M(s * 0.265, 0.15, z, 0, 1, 1, 1, 0, Math.PI / 2));
  }
  // the track: a rounded loop with lugs underneath, and a snow flap behind it
  part(g, side(rounded(-1.4, 0.02, 0.12, 0.4, 0.17), 0.5, { bevel: 0 }), 'Ink', null);
  for (let z = -1.2; z < 0.0; z += 0.16) part(g, new THREE.BoxGeometry(0.52, 0.03, 0.05), 'RockDark', M(0, 0.015, z));
  part(g, new THREE.BoxGeometry(0.52, 0.28, 0.02), 'Ink', M(0, 0.2, -1.46, 0, 1, 1, 1, 0.12));
  // grab bar round the back of the seat, tail light, exhaust
  part(g, tube([[-0.3, 0.66, -1.05], [-0.31, 0.8, -1.25], [0, 0.82, -1.36], [0.31, 0.8, -1.25], [0.3, 0.66, -1.05]], 0.022, 18), 'RockDark', null);
  part(g, new THREE.BoxGeometry(0.42, 0.08, 0.04), 'EmitWarm', M(0, 0.5, -1.37));
  part(g, rod([-0.3, 0.3, 1.0], [-0.34, 0.24, 1.3], 0.04), 'RockDark', null);
  if (blade) {
    // the town plough (lane F4): a big angled blade out front on two push arms, a steel edge, an amber beacon
    part(g, new THREE.BoxGeometry(2.1, 0.62, 0.09), 'Orange', M(0, 0.42, 2.02, 0.22));
    part(g, new THREE.BoxGeometry(2.12, 0.09, 0.13), 'RockDark', M(0, 0.12, 2.03, 0.22));
    for (const s of [-1, 1]) part(g, rod([s * 0.32, 0.36, 1.42], [s * 0.6, 0.4, 1.95], 0.05), 'RockDark', null);
    part(g, new THREE.BoxGeometry(0.2, 0.06, 0.2), 'RockDark', M(0, 1.0, 0.55));
    part(g, new THREE.CylinderGeometry(0.09, 0.09, 0.14, 10), 'EmitWarm', M(0, 1.1, 0.55));
  }
  return finish(g);
}

// a wooden toboggan: a deck that curls up and back at the front, metal runners, a cushion, wooden handrails along
// both sides (the rider's hands hold these: GRIPS below) and a tow rope tied to the curl and the rails
// (gold: the golden sled, for finding all fifty Golden Flakes: lane F5)
function sled(gold = false) {
  const g = new Batcher(0.012);
  const deckPaint = gold ? 'Gold' : 'Wood';
  const trim = gold ? 'GoldDark' : 'WoodDark';
  const deck = [[-0.95, 0.24], [0.5, 0.24], ...arc(0.5, 0.52, 0.28, -Math.PI / 2, Math.PI * 0.68, 12)];
  part(g, side(ribbon(deck, 0.05), 0.7, { bevel: 0.015 }), deckPaint, null);
  // dark slat lines across the deck
  for (const z of [-0.7, -0.35, 0.0, 0.35]) part(g, new THREE.BoxGeometry(0.74, 0.012, 0.03), trim, M(0, 0.271, z));
  // cross bars under the deck, and the runners on posts
  for (const z of [-0.65, -0.05, 0.4]) part(g, new THREE.BoxGeometry(0.76, 0.04, 0.07), trim, M(0, 0.195, z));
  for (const s of [-1, 1]) {
    const runner = [[-0.95, 0.03], [0.42, 0.03], ...arc(0.42, 0.2, 0.17, -Math.PI / 2, 0.15, 6)];
    part(g, side(ribbon(runner, 0.035), 0.05, { bevel: 0.008 }), 'RockDark', M(s * 0.3, 0, 0));
    for (const z of [-0.75, -0.2, 0.3]) part(g, new THREE.BoxGeometry(0.04, 0.17, 0.05), trim, M(s * 0.3, 0.13, z));
    // handrail: posts up from the deck's edge, a rail along them that rises to meet the side of the curl
    for (const z of [-0.75, -0.2, 0.25]) part(g, rod([s * 0.35, 0.25, z], [s * 0.42, 0.38, z], 0.022), trim, null);
    part(g, tube([[s * 0.42, 0.37, -0.86], [s * 0.42, 0.385, -0.2], [s * 0.42, 0.38, 0.3], [s * 0.41, 0.46, 0.56], [s * 0.38, 0.62, 0.66]], 0.032, 20), trim, null);
    // rope from the curl's top back to the front of each rail
    part(g, tube([[s * 0.3, 0.78, 0.62], [s * 0.37, 0.66, 0.62], [s * 0.41, 0.5, 0.57]], 0.016, 8), 'Red', null);
  }
  // the tow rope's loop hanging in front of the curl
  part(g, tube([[-0.3, 0.78, 0.62], [-0.18, 0.62, 0.86], [0, 0.56, 0.94], [0.18, 0.62, 0.86], [0.3, 0.78, 0.62]], 0.016, 16), 'Red', null);
  // a cushion to sit on
  part(g, side(rounded(-0.9, 0.265, -0.08, 0.32, 0.025), 0.56, { bevel: 0.03 }), gold ? 'Purple' : 'Teal', null);
  return finish(g);
}

// the models on their own (the viewer shows them)
export function vehicleModel(kind, paint) {
  return kind === 'sled' ? sled() : kind === 'plough' ? snowmobile('Gold', true) : snowmobile(paint);
}

// tilt to lie on the ground under a vehicle facing ry
function groundTilt(groundAt, x, z, ry, out) {
  const fx = Math.sin(ry);
  const fz = Math.cos(ry);
  const front = groundAt(x + fx * 1.1, z + fz * 1.1);
  const back = groundAt(x - fx * 1.1, z - fz * 1.1);
  const left = groundAt(x + fz * 0.6, z - fx * 0.6);
  const right = groundAt(x - fz * 0.6, z + fx * 0.6);
  out.pitch = Math.atan2(back - front, 2.2);
  out.roll = Math.atan2(right - left, 1.2);
  return out;
}

export class Vehicles {
  constructor(scene, groundAt, tracks) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.tracks = tracks;
    this.map = new Map();
    this.tpl = { sled: sled(), goldsled: sled(true), plough: snowmobile('Gold', true) }; // (the town plough: lane F4; the golden sled: F5)
    for (const p of OWN_PAINTS) this.tpl[`snowmobile:${p}`] = snowmobile(p);
    for (const t of Object.values(this.tpl)) applyToon(t);
    this.tilt = {};
    this._bodies = [];
    this.traffic = new Map(); // remote id -> a snowmobile under a townsfolk driver
    this.debris = []; // bits of a broken-down one, bouncing about
    this.puffs = null; // main.js hands over its puff emitter (smoke from dented engines)
  }

  // a copy of a vehicle's model; snowmobiles get a paint job (their owner's choice, else by id)
  model(kind, id, paint = null) {
    if (kind === 'sled') return (paint === 'Gold' ? this.tpl.goldsled : this.tpl.sled).clone();
    if (kind === 'plough') return this.tpl.plough.clone();
    return this.tpl[`snowmobile:${OWN_PAINTS.includes(paint) ? paint : PAINTS[Math.abs(id) % PAINTS.length]}`].clone();
  }

  // [[id, kind, x, z, ry, rider, paint, owner], ...] from the welcome
  set(list) {
    for (const v of this.map.values()) this.scene.remove(v.mesh);
    this.map.clear();
    for (const row of list ?? []) this.add(row);
  }

  // one more (someone's own snowmobile or sled, parked at their door)
  // a row: [id, kind, x, z, ry, rider, paint, owner (a name), hp, npc (a townsfolk owner's key), lentTo (a player id)]
  add([id, kind, x, z, ry, rider, paint = null, owner = null, hp = 100, npc = null, lentTo = 0]) {
    this.remove(id);
    const mesh = this.model(kind, id, paint);
    this.scene.add(mesh);
    this.map.set(id, { id, kind, x, z, ry, rider, paint, owner, hp, npc, lentTo, mesh, pitch: 0, roll: 0, mark: null });
  }

  // a townsfolk lent theirs out (to: a player id, or 0 when it's home again)
  lend(id, to) {
    const v = this.map.get(id);
    if (v) v.lentTo = to;
  }

  // its health, from the server (lane B5): under 50 a snowmobile smokes, under 25 it sputters
  setHp(id, hp) {
    const v = this.map.get(id);
    if (v) v.hp = hp;
  }

  // it broke down: gone (it's back, mended, in a few minutes); returns where it was, for the poof
  breakdown(id) {
    const v = this.map.get(id);
    if (!v) return null;
    const at = { x: v.x, y: v.mesh.position.y, z: v.z, ry: v.ry, kind: v.kind, paint: v.paint };
    this.remove(id);
    return at;
  }

  // the cartoon poof: bits of it bounce off across the snow
  poof(at) {
    const names = at.kind === 'sled' ? ['Wood', 'WoodDark', 'Red'] : [OWN_PAINTS.includes(at.paint) ? at.paint : 'Red', 'RockDark', 'Ink'];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.2 + Math.random() * 0.3, 0.1 + Math.random() * 0.18, 0.2 + Math.random() * 0.4), mat(names[i % names.length]));
      m.position.set(at.x, at.y + 0.6, at.z);
      const a = Math.random() * Math.PI * 2;
      const s = 2 + Math.random() * 3;
      this.debris.push({ m, vx: Math.cos(a) * s, vy: 4 + Math.random() * 3, vz: Math.sin(a) * s, sx: Math.random() * 9, sz: Math.random() * 9, t: 0 });
      this.scene.add(m);
    }
  }

  remove(id) {
    const v = this.map.get(id);
    if (!v) return;
    this.scene.remove(v.mesh);
    this.map.delete(id);
  }

  // a new paint job
  repaint(id, paint) {
    const v = this.map.get(id);
    if (!v || (v.kind !== 'snowmobile' && v.kind !== 'sled')) return;
    this.scene.remove(v.mesh);
    v.paint = paint;
    v.mesh = this.model(v.kind, id, paint);
    this.scene.add(v.mesh);
  }

  // a 'veh' message: someone got on or off
  apply(m) {
    const v = this.map.get(m.id);
    if (!v) return;
    v.rider = m.rider;
    if (m.x !== undefined) Object.assign(v, { x: m.x, z: m.z, ry: m.ry });
  }

  // the vehicle you're standing by: one nobody's on (townsfolk's ones too: theirs need asking for first)
  nearFree(p) {
    let best = null;
    for (const v of this.map.values()) {
      if (v.rider || (!v.npc && v.owner && v.owner !== this.me)) continue; // another player's own snowmobile or sled
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < MOUNT_RANGE && (!best || d < best.d)) best = { v, d };
    }
    return best?.v ?? null;
  }

  // every vehicle is something you bump into (except the one you're on)
  bodies(mine = null) {
    const out = this._bodies;
    out.length = 0;
    for (const v of this.map.values()) if (v.id !== mine && v.mesh.visible) out.push({ type: 'c', x: v.x, z: v.z, r: v.kind === 'sled' ? 0.7 : 1.1 });
    for (const t of this.traffic.values()) if (t.mesh.visible) out.push({ type: 'c', x: t.x, z: t.z, r: 1.1 });
    return out;
  }

  // townsfolk drivers ride snowmobiles that aren't parked ones: give each one under them while they're in view
  traffic_(dt, remotes) {
    const riding = new Set([...this.map.values()].map((v) => v.rider).filter(Boolean));
    for (const r of remotes.map.values()) {
      const drives = r.bot && !r.npc && (r.anim.name === 'ride' || r.anim.name === 'rideidle') && !riding.has(r.id);
      let t = this.traffic.get(r.id);
      if (drives && !t) {
        const kind = r.foe === 'ploughcop' ? 'plough' : 'snowmobile'; // (the Snow Patrol ride in blue, and one drives the Patrol plough: lane D)
        t = { id: r.id, kind, mesh: this.model(kind, r.id, r.foe ? 'Jersey' : null), pitch: 0, roll: 0, mark: null };
        this.scene.add(t.mesh);
        this.traffic.set(r.id, t);
      }
      if (!t) continue;
      t.mesh.visible = drives && r.lod !== 'far';
      if (!t.mesh.visible) continue;
      const p = r.yeti.root.position;
      Object.assign(t, { x: p.x, z: p.z, ry: r.yeti.root.rotation.y });
      this.place(dt, t, null);
      holdOn(r.yeti, t, IDLE.has(r.anim.name) ? ['L'] : ['L', 'R']);
    }
  }

  // put one on the ground, tilted with it, and lay its tracks
  place(dt, v, ride) {
    groundTilt(this.groundAt, v.x, v.z, v.ry, this.tilt);
    v.pitch += (this.tilt.pitch - v.pitch) * Math.min(1, dt * 10);
    v.roll += (this.tilt.roll - v.roll) * Math.min(1, dt * 10);
    const air = ride && v === ride.v && ride.air;
    const y = air ? ride.y : this.groundAt(v.x, v.z);
    // a snowmobile with someone on it idles with a little engine shake
    const shake = v.kind !== 'sled' && (v.rider || this.traffic.has(v.id)) ? Math.sin(performance.now() * 0.07) * 0.006 : 0;
    v.mesh.position.set(v.x, y + shake, v.z);
    v.mesh.rotation.set(v.pitch, v.ry, v.roll, 'YXZ');
    if (!air && this.tracks) {
      const moved = v.mark ? Math.hypot(v.x - v.mark.x, v.z - v.mark.z) : 0;
      if (!v.mark || moved > 3) v.mark = { x: v.x, z: v.z };
      else if (moved > 0.6) {
        const gap = v.kind === 'sled' ? 0.32 : 0.36;
        for (const s of [-1, 1]) this.tracks.add(v.x + Math.cos(v.ry) * gap * s, v.z - Math.sin(v.ry) * gap * s, v.ry, MARK.CARVE, 0.22, 0.75, 0.9);
        v.mark = { x: v.x, z: v.z };
      }
    }
  }

  // place every vehicle: parked ones on the ground, ridden ones under their rider; leave tracks behind the moving ones
  update(dt, myId, ride, remotes, camPos, me = null) {
    // a broken-down one's bits, bouncing to a stop, then gone
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      const p = d.m.position;
      d.t += dt;
      d.vy -= 12 * dt;
      p.x += d.vx * dt;
      p.y += d.vy * dt;
      p.z += d.vz * dt;
      const g = this.groundAt(p.x, p.z) + 0.06;
      if (p.y < g) {
        p.y = g;
        d.vy *= -0.35;
        d.vx *= 0.6;
        d.vz *= 0.6;
        d.sx *= 0.6;
        d.sz *= 0.6;
      }
      d.m.rotation.x += d.sx * dt;
      d.m.rotation.z += d.sz * dt;
      if (d.t > 2.2) {
        this.scene.remove(d.m);
        this.debris.splice(i, 1);
      }
    }
    for (const r of remotes.map.values()) {
      if (!RIDING.has(r.anim.name)) letGo(r.yeti);
      const kind = r.anim.name === 'ride' ? 'snowmobile' : r.anim.name === 'sled' ? 'sled' : null;
      const ry = r.yeti.root.rotation.y;
      if (kind && r.lod !== 'far' && dt > 0) {
        let turn = ry - (r._ry ?? ry);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / dt;
        r._steer = (r._steer ?? 0) + (Math.max(-1, Math.min(1, -turn / 1.4)) - (r._steer ?? 0)) * Math.min(1, dt * 6);
        lean(r.yeti, kind, r._steer, 0, 0);
      }
      r._ry = ry;
    }
    this.traffic_(dt, remotes);
    for (const v of this.map.values()) {
      if (v.rider && v.rider === myId && ride.v === v) {
        v.x = ride.x;
        v.z = ride.z;
        v.ry = ride.heading;
      } else if (v.rider) {
        const p = remotes.pos(v.rider);
        const r = remotes.map.get(v.rider);
        if (p && RIDING.has(r.anim.name)) {
          v.x = p.x;
          v.z = p.z;
          v.ry = r.yeti.root.rotation.y;
        }
      }
      // parked ones far off aren't worth drawing
      v.mesh.visible = !!v.rider || !camPos || Math.hypot(v.x - camPos.x, v.z - camPos.z) < 140;
      if (v.mesh.visible) this.place(dt, v, ride);
      // a dented snowmobile's engine smokes (grey under 50, dark and thick under 25)
      if (this.puffs && v.kind !== 'sled' && (v.hp ?? 100) < 50 && v.mesh.visible && (!camPos || Math.hypot(v.x - camPos.x, v.z - camPos.z) < 60)) {
        v.smokeT = (v.smokeT ?? 0) - dt;
        if (v.smokeT <= 0) {
          const bad = v.hp < 25;
          v.smokeT = bad ? 0.1 : 0.18;
          this.puffs.emit(v.x + Math.sin(v.ry) * 0.6, v.mesh.position.y + 1.0, v.z + Math.cos(v.ry) * 0.6, 2, { vy: 1.5, spread: 0.3, size: bad ? 0.95 : 0.75, life: 1.7, color: bad ? 0x45464f : 0x7f8693, drag: 1 });
        }
      }
      // whoever's on it holds on (only once they're sat down: not while climbing on or off)
      if (!v.rider) continue;
      const who = v.rider === myId ? me : remotes.map.get(v.rider);
      const name = who?.anim?.name;
      if (who && RIDING.has(name) && (v.rider !== myId || ride.phase === 'go')) holdOn(who.yeti, v, IDLE.has(name) && v.kind !== 'sled' ? ['L'] : ['L', 'R']);
    }
  }
}

// the rider moves with the ride, on top of the riding pose (after the mixer each frame):
// steer -1..1 (right +: the bars and the head), accel -1..1 (throttle +, brake -), air: off the ground,
// body -1..1: how hard the turn pulls (the lean); it's the steering when nothing better is known (other riders)
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
function nudge(bone, x, y, z) {
  if (bone) bone.quaternion.multiply(_q.setFromEuler(_e.set(x, y, z)));
}
// The mixer only writes a bone when its animated value changes, so a bone the pose holds still (the riding pose's hips
// and head) kept last frame's lean and got this frame's on top: in a long turn the rider slowly rolled over onto its
// side (auto-drive found it). So each frame starts again from the pose as the animation left it.
function unleanBones(yeti) {
  for (const [bone, m] of yeti._leanMem ?? []) {
    if (m.on && bone.quaternion.equals(m.set)) bone.quaternion.copy(m.base); // untouched since: take last frame's lean off
    m.on = false;
  }
}
// no more lean (stopped, or off the ride): back to the plain pose
export function unlean(yeti) {
  if (yeti?._leanMem) unleanBones(yeti);
}
export function lean(yeti, kind, steer, accel, air, body = steer) {
  const b = (yeti._rideBones ??= Object.fromEntries(['hips', 'chest', 'head', 'upper_arm_L', 'upper_arm_R', 'forearm_L', 'forearm_R', 'thigh_L', 'thigh_R', 'shin_L', 'shin_R'].map((n) => [n, yeti.root.getObjectByName(n)])));
  const mem = (yeti._leanMem ??= new Map(Object.values(b).filter(Boolean).map((bone) => [bone, { base: new THREE.Quaternion(), set: new THREE.Quaternion(), on: false }])));
  unleanBones(yeti);
  for (const [bone, m] of mem) m.base.copy(bone.quaternion);
  leanBones(b, kind, steer, accel, air, body);
  for (const [bone, m] of mem) {
    m.set.copy(bone.quaternion);
    m.on = true;
  }
}
function leanBones(b, kind, steer, accel, air, body) {
  if (kind === 'sled') {
    // lean the whole body to steer; dig the heels in to brake; arms out when airborne
    nudge(b.hips, 0, 0, body * 0.32);
    nudge(b.chest, -accel * 0.1, 0, body * 0.12);
    nudge(b.head, 0, -steer * 0.3, 0);
    const brake = Math.max(0, -accel);
    nudge(b.thigh_L, brake * 0.55, 0, 0);
    nudge(b.thigh_R, brake * 0.55, 0, 0);
    nudge(b.shin_L, brake * 0.5, 0, 0);
    nudge(b.shin_R, brake * 0.5, 0, 0);
  } else {
    // lean into the turn, turn the bars (one arm forward, one back), look where you're going;
    // sit back on the throttle, forward on the brakes
    nudge(b.hips, 0, 0, body * 0.16);
    nudge(b.chest, -accel * 0.14, -steer * 0.12, body * 0.12);
    nudge(b.head, accel * 0.06, -steer * 0.4, 0);
    nudge(b.upper_arm_L, -steer * 0.3, 0, 0);
    nudge(b.upper_arm_R, steer * 0.3, 0, 0);
    nudge(b.forearm_L, steer * 0.2, 0, 0);
    nudge(b.forearm_R, -steer * 0.2, 0, 0);
  }
  if (air) {
    nudge(b.upper_arm_L, -0.2, 0, 0.6 * air);
    nudge(b.upper_arm_R, -0.2, 0, -0.6 * air);
    nudge(b.chest, -0.15 * air, 0, 0);
  }
}

// where the hands hold on, in the vehicle's own space (the yeti's left hand is on the +x side)
const GRIPS = {
  snowmobile: { L: new THREE.Vector3(0.44, 1.14, 0.3), R: new THREE.Vector3(-0.44, 1.14, 0.3) },
  sled: { L: new THREE.Vector3(0.42, 0.38, 0.3), R: new THREE.Vector3(-0.42, 0.38, 0.3) },
};
const UPPER = 0.49; // arm bone lengths (yeti-model.js)
const FORE = 0.5;
const DOWN = new THREE.Vector3(0, -1, 0);
const _S = new THREE.Vector3();
const _T = new THREE.Vector3();
const _D = new THREE.Vector3();
const _P = new THREE.Vector3();
const _N = new THREE.Vector3();
const _U = new THREE.Vector3();
const _E = new THREE.Vector3();
const _F = new THREE.Vector3();
const _Q1 = new THREE.Quaternion();
const _Q2 = new THREE.Quaternion();
const _QP = new THREE.Quaternion();

// bend an arm so its wrist reaches target (world), elbow toward pole (world)
function reach(upper, fore, hand, target, pole) {
  upper.getWorldPosition(_S);
  _D.subVectors(target, _S);
  const d = Math.min(_D.length(), (UPPER + FORE) * 0.995);
  _D.normalize();
  const cosA = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d);
  const A = Math.acos(Math.max(-1, Math.min(1, cosA)));
  _P.subVectors(pole, _S);
  _N.crossVectors(_D, _P).normalize();
  _U.copy(_D).applyAxisAngle(_N, A);
  if (_U.dot(_P) < _D.dot(_P)) _U.copy(_D).applyAxisAngle(_N, -A); // elbow on the pole's side
  _E.copy(_S).addScaledVector(_U, UPPER);
  _F.subVectors(target, _E).normalize();
  // world rotations that turn the bind pose's "down" into those directions, then into each bone's parent space
  upper.parent.getWorldQuaternion(_QP);
  _Q1.setFromUnitVectors(DOWN, _U);
  upper.quaternion.copy(_QP.invert()).multiply(_Q1);
  _Q2.setFromUnitVectors(DOWN, _F);
  fore.quaternion.copy(_Q1.invert()).multiply(_Q2);
  hand.quaternion.setFromAxisAngle(_N.set(1, 0, 0), 0.35); // fingers curled round the grip
}

// the rider holds on: hands to the grips (sides: which hands), tilted with the vehicle
export function holdOn(yeti, v, sides = ['L', 'R']) {
  const b = (yeti._gripBones ??= Object.fromEntries(['L', 'R'].flatMap((s) => [[`u${s}`, yeti.root.getObjectByName(`upper_arm_${s}`)], [`f${s}`, yeti.root.getObjectByName(`forearm_${s}`)], [`h${s}`, yeti.root.getObjectByName(`hand_${s}`)]])));
  yeti.root.rotation.order = 'YXZ';
  yeti.root.rotation.x = v.pitch;
  yeti.root.rotation.z = v.roll;
  yeti.root.updateMatrixWorld(true);
  v.mesh.updateMatrixWorld(true);
  for (const s of sides) {
    _T.copy(GRIPS[v.kind][s]).add(_P.set(0, 0.08, -0.03)).applyMatrix4(v.mesh.matrixWorld);
    const side = s === 'L' ? 1 : -1;
    const pole = _E.set(side * 0.9, -0.6, -0.5).applyMatrix4(v.mesh.matrixWorld).clone();
    reach(b[`u${s}`], b[`f${s}`], b[`h${s}`], _T.clone(), pole);
    yeti.root.updateMatrixWorld(true);
  }
  yeti._tilted = true;
}

// back on your feet: no more tilt
export function letGo(yeti) {
  unlean(yeti);
  if (!yeti?._tilted) return;
  yeti.root.rotation.x = 0;
  yeti.root.rotation.z = 0;
  yeti._tilted = false;
}

const IDLE = new Set(['rideidle', 'sledidle']);
const RIDING = new Set(['ride', 'rideidle', 'sled', 'sledidle']);

// how each one turns and grips: the tightest turn (slow) and the widest (flat out), in metres; how fast sideways
// sliding dies away on snow (per second); how far behind the middle it turns about (the track, the sled's tail)
// turning: never tighter than rMin (m), and no tighter than the grip allows at speed (v² / aLat), so a fast turn pulls
// about 1 g, not 2.5 (lane B1: the old radius grew only from 3.5 to 14 m, so at top speed it whipped round in 4.6 s)
const HANDLING = {
  snowmobile: { rMin: 6.5, aLat: 11, grip: 7, back: 0.75 },
  sled: { rMin: 8, aLat: 9, grip: 4.5, back: 0.55 },
  plough: { rMin: 9, aLat: 8, grip: 7.5, back: 0.7 }, // heavy: turns wide (lane F4)
};
const YAW_MAX = 1.3; // rad/s: even the tightest turn takes about 5 s to go right round
const ICE_GRIP = 1.1; // the Frozen Lake: it slides
const STEP = 1 / 60; // physics steps: a slow frame takes more of them, so it never slows the ride down

// riding one yourself: local physics, the yeti sat on top
export class Ride {
  constructor(groundAt) {
    this.groundAt = groundAt;
    this.v = null;
    this.tmp = new THREE.Vector3();
  }

  start(v) {
    this.v = v;
    this.kind = KINDS[v.kind];
    this.x = v.x;
    this.z = v.z;
    this.heading = v.ry;
    this.speed = 0; // along where it points (m/s; negative is reversing)
    this.vx = 0; // the actual velocity (it can slide a little sideways)
    this.vz = 0;
    this.steer = 0; // the bars, -1..1: they ease over and back
    this.yaw = 0; // turning rate (rad/s)
    this.slip = 0; // sideways speed (m/s): drifting
    this.latG = 0; // how hard the turn pulls (m/s^2)
    this.y = this.groundAt(v.x, v.z);
    this.vy = 0;
    this.air = false;
  }

  stop() {
    this.v = null;
  }

  // returns how hard you hit something (m/s into it), for a bump sound and a puff (or a tumble off)
  update(dt, input, colliders) {
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    let hit = 0;
    for (let i = 0; i < n; i++) hit = Math.max(hit, this.step(dt / n, input, colliders));
    return hit;
  }

  step(h, input, colliders) {
    const sled = this.v.kind === 'sled';
    const H = HANDLING[this.v.kind];
    const { x: steerIn, y: drive } = input.axis();
    // Space: the handbrake (the back end locks and slides: the one way to spin, and you mean it)
    const hb = !this.air && !!input.keys?.has('Space');
    this.handbrake = hb;
    // a badly dented snowmobile sputters: now and then the engine cuts out for a moment, and it won't reach top speed
    const hp = this.v.hp ?? 100;
    if (!sled && hp < 25 && !this.sputter && Math.random() < h * 0.5) this.sputter = 0.35;
    this.sputter = Math.max(0, (this.sputter ?? 0) - h);
    // the bars ease over (faster when you swap sides) and back to the middle
    const want = this.air ? 0 : steerIn;
    const rate = want === 0 ? 5 : want * this.steer < 0 ? 7 : 3;
    this.steer += Math.max(-rate * h, Math.min(rate * h, want - this.steer));
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -fz; // right
    const rz = fx;
    let vf = this.vx * fx + this.vz * fz;
    let vr = this.vx * rx + this.vz * rz;
    // the hill: downhill ahead pulls you on, uphill holds you back (the sled feels it most)
    const slope = this.groundAt(this.x, this.z) - this.groundAt(this.x + fx, this.z + fz);
    let acc = 9.8 * slope * (sled ? 0.9 : 0.55);
    if (!this.air) {
      if (sled) {
        if (drive > 0 && vf < 3) acc += 2.5; // a push on the flat
        if (drive < 0) acc -= vf > 0 ? 9 : 0;
      } else {
        if (drive > 0 && !this.sputter) acc += 9;
        if (drive < 0) acc -= vf > 0.5 ? 15 : 5;
      }
    }
    vf += acc * h;
    // snow drag and friction
    vf -= vf * (sled ? 0.05 : 0.22) * h;
    const fr = (sled ? 0.5 : 1.2) * h;
    vf = Math.abs(vf) < fr ? 0 : vf - Math.sign(vf) * fr;
    if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5 * h); // the locked back end scrubs speed off
    vf = Math.max(-this.kind.reverse, Math.min(this.kind.max * (!sled && hp < 25 ? 0.8 : 1), vf));
    // grip: sliding sideways dies away fast on snow, slowly on the ice
    const ice = Math.hypot(this.x - LAKE.x, this.z - LAKE.z) < LAKE.r || Math.max(Math.abs(this.x), Math.abs(this.z)) > SHORE; // (the frozen sea too)
    if (!this.air) vr *= Math.exp(-(ice ? ICE_GRIP : hb ? H.grip * 0.15 : H.grip) * h);
    // turning comes from moving (stopped, it doesn't turn at all), as tight as the grip allows: a crawl turns in a few
    // metres, speed widens it. With the handbrake on, the back steps out and it swings round tighter, sliding.
    let r = Math.max(H.rMin, (vf * vf) / (H.aLat * (ice ? 0.6 : 1)));
    if (hb) r = Math.max(2.4, r * 0.4);
    const cap = YAW_MAX * (hb ? 1.8 : 1);
    this.yaw = this.air ? 0 : Math.max(-cap, Math.min(cap, (-this.steer * vf) / r));
    this.latG = vf * this.yaw;
    this.vx = fx * vf + rx * vr;
    this.vz = fz * vf + rz * vr;
    // it turns about its back end (the track, the sled's tail), so the nose swings round, not the whole thing
    const bx = this.x - fx * H.back + this.vx * h;
    const bz = this.z - fz * H.back + this.vz * h;
    this.heading += this.yaw * h;
    const nx = bx + Math.sin(this.heading) * H.back;
    const nz = bz + Math.cos(this.heading) * H.back;
    // bump into things: the part of your speed going into it stops (glancing blows slide along)
    const p = { x: nx, z: nz };
    collide(p, colliders, sled ? 0.7 : 1.0);
    let hit = 0;
    const pushed = Math.hypot(p.x - nx, p.z - nz);
    if (pushed > 0.005) {
      const ux = (p.x - nx) / pushed;
      const uz = (p.z - nz) / pushed;
      const into = this.vx * ux + this.vz * uz;
      if (into < 0) {
        hit = -into;
        this.vx -= ux * into * 1.25;
        this.vz -= uz * into * 1.25;
        this.vx *= 0.85;
        this.vz *= 0.85;
      }
    }
    const edge = Math.max(Math.abs(p.x), Math.abs(p.z));
    if (edge > BOX_OUT + 4) {
      p.x *= (BOX_OUT + 4) / edge;
      p.z *= (BOX_OUT + 4) / edge;
      this.vx *= 0.5;
      this.vz *= 0.5;
    }
    const before = this.y;
    this.x = p.x;
    this.z = p.z;
    const nfx = Math.sin(this.heading);
    const nfz = Math.cos(this.heading);
    this.speed = this.vx * nfx + this.vz * nfz;
    this.slip = Math.abs(this.vx * -nfz + this.vz * nfx);
    // over a crest you leave the ground; gravity brings you back
    const g = this.groundAt(this.x, this.z);
    if (this.air) {
      this.vy -= 15 * h;
      this.y += this.vy * h;
      if (this.y <= g) {
        this.y = g;
        this.vy = 0;
        this.air = false;
      }
    } else if ((before - g) / h > 7 && Math.abs(this.speed) > 9) {
      // the ground drops away faster than you can follow it: off the crest. Off a stunt ramp's lip (a sheer drop) you
      // fly, leaving it as fast as you were climbing it (lane F5)
      this.air = true;
      this.vy = before - g > 0.8 ? Math.max(0.5, Math.min(9, this.climb ?? 0)) : 0.5;
      this.y = before;
    } else {
      this.climb = (g - before) / h;
      this.y = g;
    }
    return hit;
  }
}

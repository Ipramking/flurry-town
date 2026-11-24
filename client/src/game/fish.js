// The ski fish (GTA pass, lane Q4). Out on the frozen sea, a big cartoon fish on skis slides up to you and follows you
// round (it waits when you stop, and does little hops and spins) until you climb on (E). Then it lies forward like a
// bobsled with you sat on its back and whisks you home: straight in over the ice (the box lets you back out as you
// go), then along the roads to the nearest village gate. There you hop off; it spins, waves and slides away.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { SHORE, edgeOf } from '../../../shared/worldmap.js';
import { GATES } from '../../../shared/village.js';
import { route } from '../../../shared/routes.js';

const FOLLOW = 3.2; // how far off you it keeps (m)
const ICE_SPEED = 20; // m/s carrying you over the ice
const ROAD_SPEED = 14; // and on the roads in

// the fish: a round blue body standing on two red skis, a fan tail, fins, big eyes, a bobble hat and a scarf.
// body: the part that leans forward to carry you (its pivot at the skis)
export function fishModel() {
  const g = new THREE.Group();
  g.name = 'SkiFish';
  const body = new THREE.Group();
  g.add(body);
  const add = (parent, geo, name, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, outline = 0.03) => {
    const m = new THREE.Mesh(geo, mat(name));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.userData.outline = outline;
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
  // skis and their bindings
  for (const s of [-1, 1]) {
    add(g, new THREE.BoxGeometry(0.22, 0.06, 2.6), 'Red', s * 0.32, 0.03, 0.2);
    add(g, new THREE.BoxGeometry(0.22, 0.06, 0.4), 'Red', s * 0.32, 0.12, 1.42, 0.55);
  }
  // the body (upright: head up top), belly, tail, fins
  add(body, S(0.75), 'Jersey', 0, 1.25, 0, 0, 0, 0, 1, 1.45, 0.8);
  add(body, S(0.6), 'Ice', 0, 1.1, 0.25, 0, 0, 0, 0.9, 1.25, 0.6, 0);
  add(body, new THREE.ConeGeometry(0.55, 0.7, 4), 'Jersey', 0, 0.28, -0.05, Math.PI, 0, 0, 1, 1, 0.35);
  for (const s of [-1, 1]) add(body, new THREE.ConeGeometry(0.22, 0.55, 3), 'Jersey', s * 0.78, 1.2, 0.05, 0, 0, s * 1.9, 1, 1, 0.4);
  add(body, new THREE.ConeGeometry(0.3, 0.6, 3), 'Jersey', 0, 1.7, -0.62, -1.2, 0, 0, 0.4, 1, 1);
  // the face: big eyes, a smile
  for (const s of [-1, 1]) {
    add(body, S(0.2, 14, 10), 'Snow', s * 0.3, 1.78, 0.5, 0, 0, 0, 1, 1, 0.6, 0);
    add(body, S(0.09, 10, 8), 'Ink', s * 0.3, 1.78, 0.6, 0, 0, 0, 1, 1, 0.5, 0);
  }
  add(body, new THREE.TorusGeometry(0.16, 0.035, 6, 14, Math.PI), 'Ink', 0, 1.52, 0.6, 0, 0, Math.PI, 1, 1, 1, 0);
  // a bobble hat and a scarf
  add(body, new THREE.ConeGeometry(0.42, 0.62, 16), 'Red', 0, 2.42, 0, -0.15);
  add(body, new THREE.TorusGeometry(0.42, 0.09, 8, 18), 'Snow', 0, 2.14, 0, Math.PI / 2 - 0.15);
  add(body, S(0.13, 10, 8), 'Snow', 0, 2.75, -0.06);
  add(body, new THREE.TorusGeometry(0.6, 0.12, 8, 20), 'Gold', 0, 1.45, 0, Math.PI / 2, 0, 0, 1, 1, 0.8);
  applyToon(g);
  return g;
}

export class SkiFish {
  constructor(scene, groundAt) {
    this.scene = scene;
    this.groundAt = groundAt;
    this.model = fishModel();
    this.body = this.model.children[0];
    this.model.visible = false;
    scene.add(this.model);
    this.state = 'away'; // away | coming | following | riding | leaving
    this.x = 0;
    this.z = 0;
    this.heading = 0;
    this.t = 0;
    this.trick = 0;
  }

  get active() {
    return this.state !== 'away';
  }

  get riding() {
    return this.state === 'riding';
  }

  // it turns up a little way off, ahead of you, and slides over
  spawn(px, pz, heading) {
    const a = heading + 0.7;
    this.x = px + Math.sin(a) * 45;
    this.z = pz + Math.cos(a) * 45;
    this.heading = Math.atan2(px - this.x, pz - this.z);
    this.state = 'coming';
    this.t = 0;
    this.model.visible = true;
    this.body.rotation.x = 0;
  }

  shift(dx, dz) {
    this.x += dx;
    this.z += dz;
    if (this.path) for (const p of this.path) (p[0] += dx), (p[1] += dz);
  }

  // climb on: it lies forward, and you sit on its back
  board() {
    this.state = 'riding';
    this.leg = 'ice';
    this.path = null;
    this.speed = 0;
  }

  // the gate it's taking you to: the nearest one
  gate() {
    let best = null;
    for (const [x, z] of GATES) {
      const d = Math.hypot(x - this.x, z - this.z);
      if (!best || d < best.d) best = { x, z, d };
    }
    return best;
  }

  // every frame. me: your yeti's position and facing; obstacles(x, z): what's on the ice to steer round.
  // Returns { arrived: { x, z } } at the gate (you hop off there), else null
  update(dt, me, obstacles) {
    if (this.state === 'away') return null;
    this.t += dt;
    let ev = null;
    const ground = (x, z) => this.groundAt(x, z);
    let tx;
    let tz;
    let speed;
    if (this.state === 'riding') {
      if (this.leg === 'ice') {
        // straight in towards the shore
        const onX = Math.abs(this.x) >= Math.abs(this.z);
        tx = onX ? this.x - Math.sign(this.x) * 40 : this.x;
        tz = onX ? this.z : this.z - Math.sign(this.z) * 40;
        speed = ICE_SPEED;
        if (edgeOf(this.x, this.z) < SHORE - 10 && !me.inBox) {
          const g = this.gate();
          this.path = route(this.x, this.z, g.x, g.z, { walk: false }).pts.map((p) => [...p]);
          this.leg = 'road';
          this.pi = 0;
        }
      }
      if (this.leg === 'road') {
        while (this.pi < this.path.length - 1 && Math.hypot(this.path[this.pi][0] - this.x, this.path[this.pi][1] - this.z) < 5) this.pi++;
        [tx, tz] = this.path[this.pi];
        speed = ROAD_SPEED;
        const end = this.path[this.path.length - 1];
        if (this.pi >= this.path.length - 1 && Math.hypot(end[0] - this.x, end[1] - this.z) < 3) {
          ev = { arrived: { x: this.x, z: this.z } };
          this.state = 'leaving';
          this.t = 0;
        }
      }
      this.speed = Math.min(speed, (this.speed ?? 0) + dt * 9);
      this.body.rotation.x += (1.25 - this.body.rotation.x) * Math.min(1, dt * 5); // lying forward, a bobsled
    } else if (this.state === 'leaving') {
      // a spin and a wave, then off it goes, back out onto the ice
      this.body.rotation.x += (0 - this.body.rotation.x) * Math.min(1, dt * 5);
      if (this.t < 1.2) {
        this.heading += dt * 9;
        this.speed = 0;
      } else {
        this.speed = Math.min(16, (this.speed ?? 0) + dt * 10);
        tx = this.x * 2;
        tz = this.z * 2;
      }
      if (this.t > 7) {
        this.state = 'away';
        this.model.visible = false;
        return ev;
      }
    } else {
      // coming over, then keeping a few metres off you: it catches up when you walk away, and waits when you stop
      // or come to it (so you can walk up and climb on)
      const ox = this.x - me.x;
      const oz = this.z - me.z;
      const d = Math.hypot(ox, oz) || 1;
      if (this.state === 'coming' && d < FOLLOW + 1.5) this.state = 'following';
      // (it sets off when you're more than a little way off, and keeps coming till it's close enough to climb on)
      if (d > FOLLOW + 1.5) this.chasing = true;
      else if (d < FOLLOW + 0.3) this.chasing = false;
      if (this.chasing) {
        tx = me.x + (ox / d) * FOLLOW;
        tz = me.z + (oz / d) * FOLLOW;
        this.speed = Math.min(this.state === 'coming' ? 12 : 10, Math.max(1.5, (d - FOLLOW) * 1.8));
      } else this.speed = 0;
      this.body.rotation.x += (0 - this.body.rotation.x) * Math.min(1, dt * 5);
      // now and then a hop and a spin on its skis (while it waits by you)
      if (this.trickAt === undefined) this.trickAt = this.t + 3;
      if (this.t > this.trickAt + 0.6) this.trickAt = this.t + 4 + Math.random() * 4;
    }
    if (tx !== undefined && this.speed > 0.05) {
      let want = Math.atan2(tx - this.x, tz - this.z);
      // round anything on the ice
      for (const c of obstacles(this.x, this.z)) {
        const ox = c.x - this.x;
        const oz = c.z - this.z;
        const od = Math.hypot(ox, oz);
        if (od < c.r + 2.5 && (ox * Math.sin(want) + oz * Math.cos(want)) / od > 0.3) want += (ox * Math.cos(want) - oz * Math.sin(want) > 0 ? -1 : 1) * 0.9;
      }
      let dh = want - this.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      this.heading += dh * Math.min(1, dt * (this.state === 'riding' ? 4 : 6));
      this.x += Math.sin(this.heading) * this.speed * dt;
      this.z += Math.cos(this.heading) * this.speed * dt;
    } else if (this.state === 'following') {
      // waiting: turn to look at you
      const want = Math.atan2(me.x - this.x, me.z - this.z);
      let dh = want - this.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      this.heading += dh * Math.min(1, dt * 4);
    }
    // a trick: the first half second of each, a hop and a spin
    const trickT = this.state === 'following' && this.speed < 1.5 ? this.t - this.trickAt : -1;
    const hop = trickT >= 0 && trickT < 0.6 ? Math.sin((trickT / 0.6) * Math.PI) * 0.7 : 0;
    const spin = trickT >= 0 && trickT < 0.6 ? (trickT / 0.6) * Math.PI * 2 : 0;
    this.model.position.set(this.x, ground(this.x, this.z) + hop, this.z);
    this.model.rotation.y = this.heading + spin;
    return ev;
  }

  // where you sit while riding it: on its back, facing the way it goes
  seat() {
    return { x: this.x - Math.sin(this.heading) * 0.2, y: this.groundAt(this.x, this.z) + 0.55, z: this.z - Math.cos(this.heading) * 0.2, ry: this.heading };
  }
}

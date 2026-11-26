// Things to find (lane F5): the Golden Flakes (spinning and bobbing where they hide, gone once you've found them),
// the stunt ramps (a wooden wedge with flags at its lip: the ground rises over it, shared/collectibles.js rampAt)
// and the photo spots (a little camera on a post, looking at the view). The server says what you've found; you pick
// a flake up by walking (or riding) into it, and a photo counts when it's taken at the spot, facing the view.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { flakeGeometry } from './flake-shape.js';
import { GOLDEN, JUMPS, PHOTOS, RAMP } from '../../../shared/collectibles.js';

const NEAR = 140; // flakes further off than this sit still

// a soft warm glow behind each Golden Flake (so it still shows edge-on as it turns)
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
  r.addColorStop(0.35, 'rgba(255, 180, 60, 0.35)');
  r.addColorStop(1, 'rgba(255, 160, 40, 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// a ramp: its deck rising LEN along ry to H, sides and the lip's face down into the ground, built where it stands
// (so it sits on the ground it's on) with flags at the lip's corners
function rampMesh(r, ground) {
  const { LEN, W, H } = RAMP;
  const s = Math.sin(r.ry);
  const c = Math.cos(r.ry);
  const at = (t, w) => [r.x + s * t + c * w, r.z + c * t - s * w];
  const top = (t, w) => {
    const [x, z] = at(t, w);
    return new THREE.Vector3(x, ground(x, z) + (H * (t + LEN / 2)) / LEN + 0.03, z);
  };
  const foot = (t, w) => {
    const [x, z] = at(t, w);
    return new THREE.Vector3(x, ground(x, z) - 0.4, z);
  };
  const quad = (out, a, b, cc, d) => out.push(a, b, cc, a, cc, d);
  const deck = [];
  const sides = [];
  const N = 8;
  for (let k = 0; k < N; k++) {
    const t0 = -LEN / 2 + (LEN * k) / N;
    const t1 = -LEN / 2 + (LEN * (k + 1)) / N;
    quad(deck, top(t0, -W / 2), top(t1, -W / 2), top(t1, W / 2), top(t0, W / 2));
    quad(sides, foot(t0, -W / 2), foot(t1, -W / 2), top(t1, -W / 2), top(t0, -W / 2));
    quad(sides, foot(t0, W / 2), top(t0, W / 2), top(t1, W / 2), foot(t1, W / 2));
  }
  quad(sides, foot(LEN / 2, -W / 2), foot(LEN / 2, W / 2), top(LEN / 2, W / 2), top(LEN / 2, -W / 2));
  // dark plank lines across the deck
  const lines = [];
  for (let k = 1; k < 6; k++) {
    const t = -LEN / 2 + (LEN * k) / 6;
    const lift = new THREE.Vector3(0, 0.02, 0);
    quad(lines, top(t - 0.05, -W / 2).add(lift), top(t + 0.05, -W / 2).add(lift), top(t + 0.05, W / 2).add(lift), top(t - 0.05, W / 2).add(lift));
  }
  const geo = (pts) => {
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    g.computeVertexNormals();
    return g;
  };
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo(deck), mat('Wood')));
  group.add(new THREE.Mesh(geo(sides), mat('WoodDark')));
  const ink = new THREE.Mesh(geo(lines), mat('InkPlank', { color: 0x4f3524 }));
  group.add(ink);
  // pennants on poles at the lip, flying outward (seen from the run-up)
  const pennant = new THREE.Shape();
  pennant.moveTo(0, 0);
  pennant.lineTo(1.0, 0.27);
  pennant.lineTo(0, 0.55);
  pennant.closePath();
  const cloth = new THREE.ExtrudeGeometry(pennant, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02);
  for (const side of [-1, 1]) {
    const p = top(LEN / 2, side * (W / 2 + 0.25));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), mat('RockDark'));
    pole.position.set(p.x, p.y + 0.9, p.z);
    const flag = new THREE.Mesh(cloth, mat('Orange'));
    flag.position.set(p.x, p.y + 1.5, p.z);
    flag.rotation.y = r.ry + (side < 0 ? Math.PI : 0);
    group.add(pole, flag);
  }
  return group;
}

// a photo spot: a post with a little camera on top, pointing at the view, and a flat ring round its foot
function photoPost(sp, ground) {
  const y = ground(sp.x, sp.z);
  const group = new THREE.Group();
  group.position.set(sp.x, y, sp.z);
  group.rotation.y = Math.atan2(sp.look[0] - sp.x, sp.look[1] - sp.z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 6), mat('Wood'));
  post.position.y = 0.65;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.3), mat('Red'));
  body.position.y = 1.45;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 10), mat('Cyan'));
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 1.45, 0.24);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.1), mat('Gold'));
  flash.position.set(-0.14, 1.66, 0);
  group.add(post, body, lens, flash);
  applyToon(group);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.6, 28), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);
  return group;
}

export class Finds {
  constructor(scene, groundAt) {
    this.found = new Set();
    this.pending = new Map(); // what's been asked for, and when (the server's answer clears it)
    const gold = new THREE.MeshStandardMaterial({ name: 'GoldenFlake', color: 0xf4c84a, emissive: 0xffa92e, emissiveIntensity: 0.6, metalness: 0.55, roughness: 0.3 });
    const geo = flakeGeometry(0.55, 0.09);
    const glow = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.flakes = GOLDEN.map(([x, z], i) => {
      const m = new THREE.Mesh(geo, gold);
      m.position.set(x, groundAt(x, z) + 1.3, z);
      m.userData = { y: m.position.y, ph: i * 1.7 };
      const halo = new THREE.Sprite(glow);
      halo.scale.setScalar(1.9);
      m.add(halo);
      scene.add(m);
      return m;
    });
    this.ramps = JUMPS.map((r) => {
      const g = rampMesh(r, groundAt);
      applyToon(g);
      scene.add(g);
      return g;
    });
    this.photos = PHOTOS.map((sp) => {
      const g = photoPost(sp, groundAt);
      scene.add(g);
      return g;
    });
  }

  has(kind, i) {
    return this.found.has(`${kind}:${i}`);
  }

  // what you've found (the welcome)
  setFound(keys) {
    this.found = new Set(keys);
    this.pending.clear();
    this.flakes.forEach((m, i) => (m.visible = !this.found.has(`flake:${i}`)));
  }

  markFound(kind, i) {
    this.found.add(`${kind}:${i}`);
    if (kind === 'flake' && this.flakes[i]) this.flakes[i].visible = false;
  }

  // ask the server for one once (and again only after a while with no answer)
  ask(kind, i, now) {
    const k = `${kind}:${i}`;
    if (this.found.has(k) || now - (this.pending.get(k) ?? -1e9) < 2500) return false;
    this.pending.set(k, now);
    return true;
  }

  answered(kind, i) {
    this.pending.delete(`${kind}:${i}`);
  }

  // the flakes near you spin and bob
  update(time, px, pz) {
    for (const m of this.flakes) {
      if (!m.visible || Math.abs(m.position.x - px) > NEAR || Math.abs(m.position.z - pz) > NEAR) continue;
      m.rotation.y = time * 1.8 + m.userData.ph;
      m.position.y = m.userData.y + Math.sin(time * 2.2 + m.userData.ph) * 0.15;
    }
  }

  // a flake you're touching that you haven't found yet (-1: none)
  touching(px, pz, reach) {
    for (let i = 0; i < this.flakes.length; i++) {
      const m = this.flakes[i];
      if (m.visible && Math.abs(m.position.x - px) < reach && Math.abs(m.position.z - pz) < reach && Math.hypot(m.position.x - px, m.position.z - pz) < reach) return i;
    }
    return -1;
  }
}

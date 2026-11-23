// Snowman townsfolk: Blender model (art/scripts/build_snowman.py), one hat each, a tinted scarf, name tags,
// speech bubbles and the server's animation cues (talk, happy, grumpy, knocked over, down, rebuild).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { applyToon } from '../toon.js';
import { Animator } from '../game/yeti.js';

const ONCE = new Set(['knocked', 'rebuild']);

export class Snowmen {
  constructor(scene, gltf, tags, colliders) {
    this.scene = scene;
    this.gltf = gltf;
    this.tags = tags;
    this.colliders = colliders;
    this.map = new Map();
    this.groundAt = () => 0; // the open world's height map (main.js)
  }

  // foe: a rogue snowman out in the Wilds (not for talking to: it throws snowballs)
  add({ id, npc, name, role, hat, scarf, x, z, ry, a = 'idle', foe = false }) {
    if (this.map.has(id)) return;
    const root = cloneSkinned(this.gltf.scene);
    applyToon(root);
    root.traverse((o) => {
      if (o.userData?.accessory) o.visible = o.userData.accessory === hat;
      if (!o.isMesh) return;
      if (!o.name.endsWith('_ink')) {
        o.castShadow = o.material?.name === 'Snowball'; // the big shapes carry the shadow; coal, sticks and hats don't need one
        o.receiveShadow = true;
      }
      if (o.material?.name === 'Scarf') o.material.color.set(`#${scarf}`);
      if (o.isSkinnedMesh) {
        o.frustumCulled = true;
        o.computeBoundingSphere();
        o.boundingSphere.radius += 1.4;
      }
    });
    root.position.set(x, 0, z);
    root.rotation.y = ry;
    this.scene.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of this.gltf.animations) actions[clip.name] = mixer.clipAction(clip);
    const anim = new Animator({ root, mixer, actions });
    const col = { type: 'c', x, z, r: 0.62 };
    const rec = { id, npc, name, role, root, mixer, anim, a: null, down: false, foe, tag: this.tags.make(foe ? name : `${name} · ${role}`, { bot: true }), pos: root.position, tagPos: new THREE.Vector3(x, 0.1, z), col, buf: [], moving: false };
    if (foe) rec.tag.el.classList.add('foe');
    this.map.set(id, rec);
    this.colliders.push(col);
    this.setAnim(id, a);
  }

  setAnim(id, a) {
    const r = this.map.get(id);
    if (!r || r.a === a) return;
    r.a = a;
    r.down = a === 'knocked' || a === 'down';
    if (!r.moving || r.down) r.anim.to(a, { fade: a === 'down' ? 0 : 0.2, once: ONCE.has(a) });
  }

  // positions from the server's snapshots (ids it doesn't know are other entities)
  snapshot(list, now) {
    for (const [id, x, z, ry, a] of list) {
      const r = this.map.get(id);
      if (!r) continue;
      r.buf.push({ t: now, x, z, ry, moving: a === 'slide' });
      if (r.buf.length > 8) r.buf.shift();
      if (r.foe) {
        // a rogue: throwing (grumpy), beaten (knocked over, then gone), or about
        r.gone = a === 'gone';
        r.dizzy = a === 'dizzy';
        const want = a === 'throw' ? 'grumpy' : a === 'dizzy' ? 'knocked' : null;
        if (want && r.a !== want) this.setAnim(id, want);
        else if (!want && (r.a === 'grumpy' || r.a === 'knocked' || r.a === 'down')) this.setAnim(id, 'idle');
      }
    }
  }

  chat(id, text, now) {
    const r = this.map.get(id);
    if (!r) return false;
    this.tags.say(r.tag, text, now);
    return true;
  }

  byNpc(key) {
    for (const r of this.map.values()) if (r.npc === key) return r;
    return null;
  }

  // the closest snowman within range of a point
  near(pos, range) {
    let best = null;
    for (const r of this.map.values()) {
      if (r.foe) continue; // rogues aren't for talking to
      const d = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z);
      if (d <= range && (!best || d < best.d)) best = { ...r, d };
    }
    return best;
  }

  update(dt, camera, now, w, h) {
    const rt = now - 130;
    for (const r of this.map.values()) {
      const b = r.buf;
      if (b.length) {
        let s0 = b[0];
        let s1 = b[b.length - 1];
        for (let i = 0; i < b.length - 1; i++) {
          if (b[i].t <= rt && b[i + 1].t >= rt) {
            s0 = b[i];
            s1 = b[i + 1];
            break;
          }
        }
        const k = s1.t > s0.t ? Math.min(1, Math.max(0, (rt - s0.t) / (s1.t - s0.t))) : 1;
        const sx = s0.x + (s1.x - s0.x) * k;
        const sz = s0.z + (s1.z - s0.z) * k;
        r.root.position.set(sx, this.groundAt(sx, sz), sz);
        let d = s1.ry - r.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        r.root.rotation.y += d * Math.min(1, dt * 8);
        r.tagPos.set(r.root.position.x, r.root.position.y + 0.1, r.root.position.z);
        r.col.x = r.root.position.x;
        r.col.z = r.root.position.z;
        if (s1.moving !== r.moving) {
          r.moving = s1.moving;
          if (!r.down) r.anim.to(r.moving ? 'slide' : r.a ?? 'idle', { fade: 0.3 });
        }
      }
      const d = camera.position.distanceTo(r.pos);
      if (d < 60) r.mixer.update(dt);
      // right up against the camera it would fill the screen: hide it for that moment
      // hidden right up against the camera (it would fill the screen), when puffed into snow, and far off (30 draws each)
      const show = !r.gone && d < 75 && Math.hypot(camera.position.x - r.pos.x, camera.position.y - r.pos.y - 1, camera.position.z - r.pos.z) > 1.7;
      r.col.r = r.gone ? 0 : 0.62;
      if (r.root.visible !== show) r.root.visible = show;
      if (!show && (r.gone || d >= 75)) r.tag.el.style.display = 'none';
      else this.tags.place(r.tag, r.tagPos, camera, now, w, h, 24);
    }
  }
}

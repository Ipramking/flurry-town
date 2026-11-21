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
  }

  add({ id, npc, name, role, hat, scarf, x, z, ry, a = 'idle' }) {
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
    const rec = { id, npc, name, role, root, mixer, anim, a: null, down: false, tag: this.tags.make(`${name} · ${role}`, { bot: true }), pos: root.position, tagPos: new THREE.Vector3(x, 0.4, z) };
    this.map.set(id, rec);
    this.colliders.push({ type: 'c', x, z, r: 0.62 });
    this.setAnim(id, a);
  }

  setAnim(id, a) {
    const r = this.map.get(id);
    if (!r || r.a === a) return;
    r.a = a;
    r.down = a === 'knocked' || a === 'down';
    r.anim.to(a, { fade: a === 'down' ? 0 : 0.2, once: ONCE.has(a) });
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
      const d = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z);
      if (d <= range && (!best || d < best.d)) best = { ...r, d };
    }
    return best;
  }

  update(dt, camera, now, w, h) {
    for (const r of this.map.values()) {
      const d = camera.position.distanceTo(r.pos);
      if (d < 60) r.mixer.update(dt);
      // right up against the camera it would fill the screen: hide it for that moment
      const show = Math.hypot(camera.position.x - r.pos.x, camera.position.y - r.pos.y - 1, camera.position.z - r.pos.z) > 1.7;
      if (r.root.visible !== show) r.root.visible = show;
      this.tags.place(r.tag, r.tagPos, camera, now, w, h, 24);
    }
  }
}

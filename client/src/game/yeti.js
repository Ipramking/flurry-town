// Build a ready-to-animate yeti from the shared GLB: toon look, fur tint, accessories.
// Used for the player now, and for other players and bots in M2.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { applyToon, tintFur } from '../toon.js';

export function dress(root, acc = []) {
  const want = new Set(acc);
  root.traverse((o) => {
    const tag = o.userData?.accessory;
    if (tag) o.visible = want.has(tag);
  });
  const furTorso = root.getObjectByName('Yeti_FurTorso');
  if (furTorso) furTorso.visible = !want.has('jersey'); // the jersey covers the torso fur
}

// cross-fading clip player shared by the local player, other players and bots
export class Animator {
  constructor(yeti) {
    this.yeti = yeti;
    this.active = null;
    this.name = null;
  }

  to(name, { fade = 0.2, once = false, timeScale = 1 } = {}) {
    const a = this.yeti.actions[name];
    if (!a) return;
    a.timeScale = timeScale;
    if (this.active === a) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.setEffectiveWeight(1);
    a.play();
    if (this.active && fade > 0) this.active.crossFadeTo(a, fade, false);
    else if (this.active) this.active.stop();
    this.active = a;
    this.name = name;
  }
}

export function makeYeti(gltf, { fur = 'eef3fa', acc = [] } = {}) {
  const root = cloneSkinned(gltf.scene);
  applyToon(root);
  root.traverse((o) => {
    if (o.isMesh && !o.name.endsWith('_ink')) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
    // cull yetis that are off screen: bind-pose bounds + a margin for swinging arms and jumps
    if (o.isSkinnedMesh) {
      o.frustumCulled = true;
      o.computeBoundingSphere();
      o.boundingSphere.radius += 1.6;
    }
  });
  tintFur(root, `#${fur}`);
  dress(root, acc);
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  return { root, mixer, actions };
}

// The champion's statue: the Avalanche Dash record holder, cast in gold in their own look and accessories,
// striking a cheer on a stone plinth by the plaza. The plaque names them. It updates when the record falls.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from '../game/palette.js';
import { makeYeti } from '../game/yeti.js';

export const STATUE_AT = { x: -4.4, z: -16.4 }; // on the plaza, north-west of the tree (clear of the townsfolk's walking ring)
const GOLD = { Fur: 0xf2c445, FurLight: 0xf7d872, Face: 0xd09a22, Muzzle: 0xe5b843, InkMouth: 0x4a3208, Skin: 0xd09a22, SkinLight: 0xe5b843, EyeWhite: 0xffeeb0, Ink: 0x4a3208, Jersey: 0xd8a52a, Red: 0xc98d1c };

function plaqueCanvas() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  return c;
}

function paint(c, lines) {
  const g = c.getContext('2d');
  g.fillStyle = '#7a5310';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#e8b93c';
  g.fillRect(10, 10, c.width - 20, c.height - 20);
  g.strokeStyle = '#4a3208';
  g.lineWidth = 6;
  g.strokeRect(22, 22, c.width - 44, c.height - 44);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach(([text, size, y, color]) => {
    g.font = `800 ${size}px Gluten, Nunito, sans-serif`;
    g.fillStyle = color ?? '#3b2705';
    g.fillText(text, c.width / 2, y);
  });
}

export class Statue {
  constructor(scene, gltf) {
    this.gltf = gltf;
    this.root = new THREE.Group();
    this.root.position.set(STATUE_AT.x, 0, STATUE_AT.z);
    this.root.rotation.y = Math.atan2(-STATUE_AT.x, -STATUE_AT.z); // facing the plaza
    const plinth = new THREE.Group();
    const add = (geo, name, x, y, z) => {
      const m = new THREE.Mesh(geo, mat(name));
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      plinth.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(2.0, 0.35, 2.0), 'RockDark', 0, 0.175, 0);
    add(new THREE.BoxGeometry(1.6, 0.85, 1.6), 'Rock', 0, 0.75, 0);
    add(new THREE.BoxGeometry(1.75, 0.16, 1.75), 'Snow', 0, 1.24, 0);
    plinth.userData.outline = 0.02;
    applyToon(plinth);
    this.root.add(plinth);
    this.canvas = plaqueCanvas();
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ map: this.tex }));
    plaque.position.set(0, 0.75, 0.81);
    this.root.add(plaque);
    scene.add(this.root);
    this.key = null;
    this.set(null);
  }

  set(champ) {
    const key = JSON.stringify(champ ?? null);
    if (key === this.key) return;
    this.key = key;
    if (this.yeti) {
      this.root.remove(this.yeti.root);
      this.yeti = null;
    }
    if (!champ) {
      paint(this.canvas, [['AVALANCHE CHAMPION', 40, 70], ['this spot is waiting', 36, 135, '#5a3d0c'], ['for a legend', 36, 182, '#5a3d0c']]);
      this.tex.needsUpdate = true;
      return;
    }
    paint(this.canvas, [['AVALANCHE CHAMPION', 40, 62], [String(champ.name).slice(0, 16), 54, 128], [`${champ.score} points`, 36, 192, '#5a3d0c']]);
    this.tex.needsUpdate = true;
    const y = makeYeti(this.gltf, { fur: 'f2c445', acc: champ.acc ?? [] });
    y.root.traverse((o) => {
      if (!o.isMesh || o.name.endsWith('_ink')) return;
      const m = o.material.clone();
      m.onBeforeCompile = o.material.onBeforeCompile; // keep the toon look (rim, ramp)
      m.customProgramCacheKey = o.material.customProgramCacheKey;
      m.color.setHex(GOLD[o.material.name] ?? 0xe0ae35);
      if (m.emissive) m.emissive.setHex(0x3a2600);
      o.material = m;
    });
    const cheer = y.actions.cheer ?? y.actions.wave;
    if (cheer) {
      cheer.play();
      y.mixer.update(cheer.getClip().duration * 0.35); // a frozen moment of triumph
      cheer.paused = true;
    }
    y.root.position.y = 1.32;
    y.root.scale.setScalar(1.15);
    this.root.add(y.root);
    this.yeti = y;
  }
}

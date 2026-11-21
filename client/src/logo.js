// The 1:1 logo: our yeti (the real model, cel-shaded with ink) waving under an aurora sky, title on top.
// Rendered by tools/logo.mjs to a 1024x1024 PNG.
import '@fontsource/gluten/latin-800.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeYeti } from './game/yeti.js';

const stars = document.querySelector('.stars');
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 46; i++) {
  const s = document.createElement('i');
  s.style.left = `${rnd() * 100}%`;
  s.style.top = `${rnd() * 52}%`;
  const z = 2 + rnd() * 4;
  s.style.width = s.style.height = `${z}px`;
  stars.appendChild(s);
}

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(1024, 1024, false);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
camera.position.set(0.9, 1.45, 5.2);
camera.lookAt(0, 1.05, 0);
scene.add(new THREE.AmbientLight(0xb9cdf2, 1.2));
const key = new THREE.DirectionalLight(0xfff3e2, 2.4);
key.position.set(3, 5, 4);
scene.add(key);
const rim = new THREE.DirectionalLight(0x9fdcff, 1.4);
rim.position.set(-4, 3, -3);
scene.add(rim);

await document.fonts.load('800 100px Gluten');
const gltf = await new GLTFLoader().loadAsync('/models/yeti.glb');
const y = makeYeti(gltf, { fur: 'eef3fa', acc: ['headset'] });
y.root.position.set(0, -0.62, 0);
y.root.rotation.y = 0.32;
y.root.scale.setScalar(1.12);
scene.add(y.root);
// a frozen moment of the wave
const wave = y.actions.wave ?? y.actions.cheer;
wave.play();
y.mixer.update(wave.getClip().duration * 0.3);
wave.paused = true;
y.mixer.update(0);
renderer.render(scene, camera);
window.__logoReady = true;

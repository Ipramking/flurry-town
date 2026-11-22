// Character viewer: the code-built yeti (model=code, the default; code-lod1; snowman) or a GLB path, with the toon
// look, clips and fixed screenshot cameras.
// URL params: model, anim, view, time, outline, thickness, breakup, fur (hex tint), acc (comma list), lineup=1, w, h
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { applyToon, tintFur, uniforms } from './toon.js';
import { makeLights } from './lighting.js';
import { buildYeti, attachFace } from './game/yeti-model.js';
import { buildSnowman } from './world/snowman-model.js';
import { vehicleModel, holdOn } from './game/vehicles.js';

const P = new URLSearchParams(location.search);
const W = +P.get('w') || 480;
const H = +P.get('h') || 660;
const lineup = P.get('lineup') === '1';
const view = lineup ? 'lineup' : P.get('view') || 'threeq';
const anim = P.get('anim') || 'idle';
if (P.has('breakup')) uniforms.uBreakup.value = +P.get('breakup');

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(W, H);
renderer.setClearColor(0x000000, 0);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const lights = makeLights(scene, P.get('time') || 'night');
uniforms.uLightDir.value.copy(lights.key.position).normalize();

// soft blob shadow texture (no shadow maps)
const blobTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.45)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
function blobAt(x, z) {
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(x, 0.002, z);
  scene.add(blob);
  return blob;
}

// character faces +Z, feet at y = 0; the code yeti stands about 2.25 m to the top of its crest
const VIEWS = {
  front: { pos: [0, 1.25, 6.9], target: [0, 1.12, 0] },
  threeq: { pos: [-4.2, 2.0, 5.5], target: [0, 1.12, 0] },
  side: { pos: [6.9, 1.25, 0], target: [0, 1.12, 0] },
  back: { pos: [0, 1.25, -6.9], target: [0, 1.12, 0] },
  face: { pos: [-0.55, 2.0, 2.2], target: [0, 1.92, 0.2], fov: 22 },
  top: { pos: [0, 7.0, 1.8], target: [0, 1.0, 0] },
  orbit: { pos: [-4.2, 2.0, 5.5], target: [0, 1.12, 0] },
  lineup: { pos: [0, 1.7, 11], target: [0, 1.15, 0], fov: 26 },
};
const v = VIEWS[view] ?? VIEWS.threeq;
const camera = new THREE.PerspectiveCamera(v.fov ?? 28, W / H, 0.05, 100);
camera.position.set(...v.pos);
camera.lookAt(...v.target);
let controls = null;
if (view === 'orbit') {
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...v.target);
  controls.update();
}

// show only the requested accessories; the jersey hides the torso fur teeth that would poke through it
function dress(root, acc) {
  const want = new Set(acc);
  root.traverse((o) => {
    const tag = o.userData?.accessory;
    if (tag) o.visible = want.has(tag);
  });
  const furTorso = root.getObjectByName('Yeti_FurTorso');
  if (furTorso) furTorso.visible = !want.has('jersey');
  const crest = root.getObjectByName('Yeti_Crest');
  if (crest) crest.visible = !want.has('beanie');
}

const outline = P.get('outline') !== '0';
const thicknessScale = +(P.get('thickness') ?? 1) || 1;
const actors = []; // { root, mixer, clip, t0 }

function makeYeti(gltf, { fur, acc = [], clip = anim, t0 = 0 }, raw) {
  const root = raw ? gltf.scene : cloneSkinned(gltf.scene);
  applyToon(root, { outline, thicknessScale });
  if (fur) tintFur(root, `#${fur}`);
  dress(root, acc);
  const mixer = new THREE.AnimationMixer(root);
  const c = THREE.AnimationClip.findByName(gltf.animations, clip) ?? gltf.animations[0];
  if (c) mixer.clipAction(c).play();
  const face = root.userData.codeYeti ? attachFace(root, mixer) : null;
  if (face) {
    face.still = P.get('still') !== '0'; // no random blinks or glances in screenshots
    face.clip(c?.name);
  }
  mixer.setTime(t0);
  scene.add(root);
  const a = { root, mixer, clip: c, t0 };
  actors.push(a);
  return a;
}

// falling snow for presentation shots (?snow=1): cheap points, frozen in place for screenshots
if (P.get('snow') === '1') {
  const n = 700;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 14, Math.random() * 5, (Math.random() - 0.5) * 8 - 1], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(16, 16, 1, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grd;
  x.fillRect(0, 0, 32, 32);
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.06, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })));
}

// every move at once (?moves=1)
const MOVES = ['idle', 'walk', 'run', 'jump', 'wave', 'cheer', 'dance', 'sit', 'throw', 'board', 'talk'];
const MOVE_T = { idle: 0.2, walk: 0.25, run: 0.15, jump: 0.45, wave: 0.3, cheer: 0.25, dance: 0.4, sit: 0.5, throw: 0.3, board: 0.4, talk: 0.2 };

const LINEUP = [
  { fur: 'eef3fa', acc: ['headset'], clip: 'wave', t0: 0.45, x: 0 },
  { fur: 'e8761c', acc: ['halo'], clip: 'dance', t0: 0.3, x: -1.6 },
  { fur: '8657da', acc: ['bandana'], clip: 'idle', t0: 0.2, x: 1.6 },
  { fur: '1da78c', acc: ['jersey'], clip: 'cheer', t0: 0.25, x: -3.2 },
  { fur: 'e58bd3', acc: ['headset'], clip: 'board', t0: 0.3, x: 3.2 },
];

let paused = false;
const clock = new THREE.Clock();

const MODEL = P.get('model') || 'code';
const loadAsset = async () => {
  if (MODEL === 'code' || MODEL.endsWith('/code')) return buildYeti();
  if (MODEL === 'code-lod1' || MODEL.endsWith('/code-lod1')) return buildYeti({ lod: 1 });
  if (MODEL === 'snowman' || MODEL.endsWith('/snowman')) return buildSnowman();
  return new GLTFLoader().loadAsync(MODEL);
};
// a vehicle under the yeti (?vehicle=snowmobile|sled, &paint=Red|Jersey|Gold|Teal|Orange|Purple, &rider=0 for none)
const VEH = P.get('vehicle');
let veh = null;
let rider = null;
if (VEH) {
  const mesh = vehicleModel(VEH, P.get('paint') || 'Red');
  applyToon(mesh, { outline, thicknessScale });
  scene.add(mesh);
  veh = { mesh, kind: VEH, pitch: 0, roll: 0 };
}
const afterMix = () => {
  if (veh && rider) holdOn(rider, veh, anim.endsWith('idle') && VEH === 'snowmobile' ? ['L'] : ['L', 'R']);
};
loadAsset().then(
  (gltf) => {
    if (lineup && P.get('moves') === '1') {
      camera.fov = 30;
      camera.updateProjectionMatrix();
      camera.position.set(0, 2.5, 12.6);
      camera.lookAt(0, 2.0, 0);
      MOVES.forEach((clip, i) => {
        const row = i < 6 ? 0 : 1;
        const col = row === 0 ? i - 2.5 : i - 6 - 2;
        const a = makeYeti(gltf, { clip, t0: MOVE_T[clip] * (THREE.AnimationClip.findByName(gltf.animations, clip)?.duration ?? 1) }, false);
        a.root.position.set(col * 1.75, row === 0 ? 2.35 : 0, row === 0 ? -1.2 : 0);
        blobAt(col * 1.75, row === 0 ? -1.2 : 0).position.y = row === 0 ? 2.352 : 0.002;
      });
    } else if (lineup) {
      for (const cfg of LINEUP) {
        const a = makeYeti(gltf, cfg, false);
        a.root.position.set(cfg.x, 0, -Math.abs(cfg.x) * 0.18);
        a.root.rotation.y = -cfg.x * 0.07;
        blobAt(cfg.x, -Math.abs(cfg.x) * 0.18);
      }
    } else {
      const a = makeYeti(gltf, { fur: P.get('fur'), acc: (P.get('acc') || '').split(',').filter(Boolean), clip: anim }, true);
      if (veh && P.get('rider') === '0') a.root.visible = false;
      else if (veh) rider = { root: a.root };
      blobAt(0, 0);
    }
    window.clipDuration = (name) => (THREE.AnimationClip.findByName(gltf.animations, name) ?? actors[0]?.clip)?.duration ?? 0;
    window.setAnimTime = (t) => {
      paused = true;
      for (const a of actors) a.mixer.setTime(lineup ? a.t0 + t : t);
      afterMix();
      renderer.render(scene, camera);
    };
    let frames = 0;
    const warm = () => (++frames >= 3 ? (window.__ready = true) : requestAnimationFrame(warm));
    requestAnimationFrame(warm);
  },
  (err) => {
    window.__error = String(err);
    console.error(err);
  },
);

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (!paused) for (const a of actors) a.mixer.update(dt);
  if (!paused) afterMix();
  controls?.update();
  renderer.render(scene, camera);
});

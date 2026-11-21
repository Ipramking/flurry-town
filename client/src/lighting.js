// Day / night light rigs. No shadow maps (weak GPUs): flat cool ambient for the shadow tone,
// a key light that drives the toon ramp, and a cyan back light for the rim like the reference art.
// Three uses physical intensities: albedo * intensity / PI, so ambient + key ~= PI reads as full albedo.
import * as THREE from 'three';

export const RIGS = {
  day: {
    bg: 'linear-gradient(180deg, #8fbbe6 0%, #d9e9f8 100%)',
    ambient: [0xb9cdf2, 1.0],
    key: [0xfff3e2, 2.1, [-2.5, 4.0, 3.0]],
    rim: [0x9fe3ff, 0.8, [2.5, 2.0, -3.5]],
  },
  night: {
    // dim room lit by cool screens (the coding-HQ art): fur stays near-white, shadows desaturated blue-grey
    bg: 'linear-gradient(180deg, #0a1430 0%, #1d2e57 100%)',
    ambient: [0x7484ad, 1.05],
    key: [0xdfe8ff, 1.9, [-2.5, 4.0, 3.0]],
    rim: [0xbfefff, 0.6, [2.5, 2.0, -3.5]],
  },
};

export function makeLights(scene, time = 'night') {
  const r = RIGS[time] ?? RIGS.night;
  const ambient = new THREE.AmbientLight(r.ambient[0], r.ambient[1]);
  const key = new THREE.DirectionalLight(r.key[0], r.key[1]);
  key.position.set(...r.key[2]);
  const rim = new THREE.DirectionalLight(r.rim[0], r.rim[1]);
  rim.position.set(...r.rim[2]);
  scene.add(ambient, key, rim);
  document.body.style.background = r.bg;
  return { ambient, key, rim };
}

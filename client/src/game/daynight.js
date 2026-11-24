// Day/night on the world's clock (shared/events.js: real time, one day a real day): every client computes the same
// sky with no network sync. phase 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset.
import * as THREE from 'three';
import { uniforms } from '../toon.js';
import { CYCLE_S, phaseAt, localZone } from '../../../shared/events.js';

export const CYCLE_SECONDS = CYCLE_S;
export const phaseNow = () => phaseAt(Date.now(), localZone()); // your own clock

const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const C = (hex) => new THREE.Color(hex);

const SKY = {
  day: { top: C(0x4f8fdc), horizon: C(0xcfe5fa) },
  dusk: { top: C(0x34508f), horizon: C(0xff9f73) },
  night: { top: C(0x050a1c), horizon: C(0x1c2c55) },
};

function discTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, inner);
  grd.addColorStop(0.5, outer);
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const AURORA_FRAG = /* glsl */ `
uniform float uTime; uniform float uOpacity; varying vec2 vUv;
void main() {
  float x = vUv.x; float y = vUv.y;
  float w = sin(x * 16.0 + uTime * 0.22 + sin(x * 5.0 - uTime * 0.15) * 2.2) * 0.5 + 0.5;
  float curtain = pow(w, 2.5);
  float rays = 0.65 + 0.35 * sin(x * 140.0 + sin(x * 9.0 + uTime * 0.5) * 6.0);
  float v = smoothstep(0.0, 0.22, y) * (1.0 - smoothstep(0.45, 1.0, y));
  vec3 col = mix(vec3(0.15, 1.0, 0.65), vec3(0.55, 0.35, 1.0), smoothstep(0.25, 0.95, y));
  gl_FragColor = vec4(col, curtain * rays * v * uOpacity);
  #include <colorspace_fragment>
}`;

export class DayNight {
  constructor(scene, { shadowSize = 2048 } = {}) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 0);
    this.moon = new THREE.DirectionalLight(0xbcd0ff, 0);
    this.ambient = new THREE.AmbientLight(0xffffff, 1);
    this.rim = new THREE.DirectionalLight(0x9fe3ff, 0.7);
    this.rim.position.set(2.5, 2.0, -3.5);
    scene.add(this.sun, this.moon, this.ambient, this.rim, this.sun.target, this.moon.target);

    // cel shadows from whichever of sun/moon is up, in a 48 m box that follows the player
    for (const l of [this.sun, this.moon]) {
      l.shadow.mapSize.set(shadowSize, shadowSize);
      Object.assign(l.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 150 });
      l.shadow.camera.updateProjectionMatrix();
      l.shadow.bias = -0.0005;
      l.shadow.normalBias = 0.035;
    }
    this.sun.castShadow = true;
    this.shadowOwner = this.sun;

    // northern lights: an open cylinder arc in the north sky, additive, only at night
    this.auroraU = { uTime: { value: 0 }, uOpacity: { value: 0 } };
    this.auroraOn = false; // Aurora Hour (world event)
    this.auroraBoost = 0;
    this.storm = 0; // blizzard: 0..1, thickens the fog
    this.seaFog = 0; // far out on the frozen sea: 0..1, the fog closes in (lane Q: the land must never show out there)
    this.cloud = 0; // overcast: 0..1, greys the sky, dims the sun, hides the aurora
    this.aurora = new THREE.Mesh(
      new THREE.CylinderGeometry(300, 300, 190, 96, 1, true, Math.PI - 1.25, 2.5),
      new THREE.ShaderMaterial({
        uniforms: this.auroraU,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: AURORA_FRAG,
      }),
    );
    this.aurora.renderOrder = -9;
    this.aurora.frustumCulled = false;
    scene.add(this.aurora);

    this.skyUniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } };
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(420, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.skyUniforms,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform vec3 top; uniform vec3 horizon; varying vec3 vDir; void main(){ float h = max(vDir.y, 0.0); gl_FragColor = vec4(mix(horizon, top, pow(h, 0.55)), 1.0);\n#include <colorspace_fragment>\n}',
      }),
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 0.9 + 0.08, Math.random() * 2 - 1).normalize().multiplyScalar(400);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTexture('#fff6d8', 'rgba(255,214,140,0.45)'), fog: false, depthWrite: false }));
    this.moonDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTexture('#eef3ff', 'rgba(180,205,255,0.35)'), fog: false, depthWrite: false }));
    this.sunDisc.scale.setScalar(46);
    this.moonDisc.scale.setScalar(30);
    scene.add(this.sunDisc, this.moonDisc);

    scene.fog = new THREE.Fog(0xcfe5fa, 70, 430); // far enough to see Mount Frosty from the plaza
    this.emissives = [];
    this.state = { phase: 0, day: 1, label: 'Day', clock: '12:00' };
  }

  // town materials whose glow follows the night (lamps, windows, portals, ornaments)
  collectEmissives(root) {
    root.traverse((o) => {
      if (o.isMesh && o.material?.name?.startsWith('Emit')) {
        this.emissives.push({ m: o.material, base: o.material.emissiveIntensity });
      }
    });
  }

  update(phase, camera, focus = camera.position, time = 0) {
    const th = (phase - 0.25) * Math.PI * 2; // 0 at sunrise
    const e = Math.sin(th); // sun elevation
    const day = smooth(-0.12, 0.22, e);
    const dusk = 1 - smooth(0.0, 0.34, Math.abs(e));
    // keep the light a little off the horizon so shadows never stretch across the whole town
    const sunDir = new THREE.Vector3(Math.cos(th), Math.max(Math.sin(th), 0.25) * 0.92, 0.45).normalize();
    const moonDir = new THREE.Vector3(-Math.cos(th), Math.max(-Math.sin(th), 0.25) * 0.92, 0.45).normalize();
    const c = camera.position;

    this.sun.position.copy(focus).addScaledVector(sunDir, 60);
    this.sun.target.position.copy(focus);
    this.moon.position.copy(focus).addScaledVector(moonDir, 60);
    this.moon.target.position.copy(focus);
    const owner = day > 0.5 ? this.sun : this.moon;
    if (owner !== this.shadowOwner) {
      this.shadowOwner.castShadow = false;
      owner.castShadow = true;
      this.shadowOwner = owner;
    }
    this.aurora.position.set(c.x, c.y + 120, c.z); // spans ~5°–38° above the horizon, over the mountain ridges
    this.auroraBoost += ((this.auroraOn ? 1 : 0) - this.auroraBoost) * 0.02; // eases in and out over a few seconds
    this.auroraU.uOpacity.value = (1 - day) * 0.9 * (1 + this.auroraBoost * 0.9) * (1 - this.cloud * 0.85);
    // the aurora keeps its own clock so speeding it up never makes it jump
    const adt = Math.max(0, time - (this.lastTime ?? time));
    this.lastTime = time;
    this.auroraClock = (this.auroraClock ?? time) + adt * (1 + this.auroraBoost * 1.5);
    this.auroraU.uTime.value = this.auroraClock;
    this.sun.color.set(0xfff3e2).lerp(C(0xffa266), dusk * 0.8);
    this.sun.intensity = 2.1 * day * (1 - this.cloud * 0.55);
    this.moon.intensity = 1.7 * (1 - day);
    this.ambient.color.set(0x7484ad).lerp(C(0xb9cdf2), day).lerp(C(0xffc4a0), dusk * 0.25);
    this.ambient.intensity = 1.05;
    this.rim.intensity = 0.6 + 0.2 * day;

    const top = SKY.night.top.clone().lerp(SKY.day.top, day).lerp(SKY.dusk.top, dusk * 0.6);
    const hor = SKY.night.horizon.clone().lerp(SKY.day.horizon, day).lerp(SKY.dusk.horizon, dusk * 0.75);
    // overcast: a flat grey-blue sky (lighter by day)
    const grey = C(0x3a4560).lerp(C(0xb9c6d8), day);
    top.lerp(grey, this.cloud * 0.8);
    hor.lerp(grey.clone().lerp(C(0xe6eef8), 0.3 * day), this.cloud * 0.7);
    this.skyUniforms.top.value.copy(top);
    this.skyUniforms.horizon.value.copy(hor);
    this.scene.fog.color.copy(hor).lerp(C(0xe6eef8), this.storm * 0.85);
    if (this.fogBase === undefined) this.fogBase = { near: this.scene.fog.near, far: this.scene.fog.far };
    const near0 = this.fogBase.near * (1 - this.cloud * 0.6);
    const far0 = this.fogBase.far * (1 - this.cloud * 0.55); // heavy snow: you see a lot less far
    this.scene.fog.near = near0 + (2 - near0) * this.storm;
    this.scene.fog.far = far0 + (34 - far0) * this.storm;
    if (this.seaFog > 0) {
      this.scene.fog.near += (25 - this.scene.fog.near) * this.seaFog;
      this.scene.fog.far = Math.min(this.scene.fog.far, this.scene.fog.far + (190 - this.scene.fog.far) * this.seaFog);
    }
    this.sky.position.copy(c);
    this.stars.position.copy(c);
    this.stars.material.opacity = 1 - day;
    this.sunDisc.position.copy(c).addScaledVector(sunDir, 360);
    this.moonDisc.position.copy(c).addScaledVector(moonDir, 360);
    this.sunDisc.material.opacity = smooth(-0.15, 0.05, e);
    this.moonDisc.material.opacity = smooth(-0.15, 0.05, -e);

    uniforms.uLightDir.value.copy(day > 0.5 ? sunDir : moonDir);
    const glow = 0.12 + 1.0 * (1 - day);
    for (const { m, base } of this.emissives) m.emissiveIntensity = base * glow;

    const hours = (phase * 24) % 24;
    const label = e > 0.22 ? 'Day' : e < -0.12 ? 'Night' : phase < 0.5 ? 'Dawn' : 'Dusk';
    this.state = { phase, day, label, clock: `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.floor((hours % 1) * 60)).padStart(2, '0')}` };
    return this.state;
  }
}

// Marks in the snow: paw prints behind every yeti, a smooth slide trail behind the snowmen, a soft dent where
// someone lands. One instanced mesh (a ring buffer), so a busy town costs one draw call. Each mark fades out
// over about a minute, so the paths everyone walks show up and then fill back in.
import * as THREE from 'three';

const MAX = 1400;
const LIFE = 70; // seconds until a mark is gone
export const MARK = { PAW: 0, SLIDE: 1, CARVE: 2, DENT: 3 };

// a 2x2 atlas: paw print, slide blob, carve line, round dent (alpha only; the shader tints them)
function atlas() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d');
  const soft = (x, y, rx, ry, a) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grd.addColorStop(0, `rgba(255,255,255,${a})`);
    grd.addColorStop(0.7, `rgba(255,255,255,${a * 0.8})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // paw: a broad sole and three toes at the top (texture up = forward)
  soft(64, 76, 34, 44, 0.9);
  for (const dx of [-26, 0, 26]) soft(64 + dx, 22 + Math.abs(dx) * 0.35, 13, 15, 0.95);
  // slide: a long soft smear
  soft(S + 64, 64, 56, 62, 0.75);
  // carve: a thin line down the middle
  for (let y = 4; y < S - 4; y += 4) soft(32 + (y % 8 === 0 ? 0.5 : 0), S + y, 7, 6, 0.8);
  // dent: a round soft hollow
  soft(S + 64, S + 64, 58, 58, 0.7);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
}

export class Tracks {
  constructor(scene) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.info = new Float32Array(MAX * 3); // birth time, atlas cell, strength
    this.attr = new THREE.InstancedBufferAttribute(this.info, 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aMark', this.attr);
    this.uniforms = { uTime: { value: 0 }, map: { value: atlas() }, uColor: { value: new THREE.Vector3(0.62, 0.7, 0.86) }, uLife: { value: LIFE } };
    // multiply: a mark darkens whatever snow is under it, so it reads by day, at dusk and at night
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute vec3 aMark;
        uniform float uTime;
        uniform float uLife;
        varying vec2 vUv;
        varying float vFade;
        void main() {
          vec2 cell = vec2(mod(aMark.y, 2.0), floor(aMark.y / 2.0));
          vUv = (cell + uv) * 0.5;
          float age = uTime - aMark.x;
          vFade = aMark.z * (1.0 - smoothstep(uLife * 0.45, uLife, age)) * step(0.0, age);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform vec3 uColor; // the shade a full-strength mark multiplies the snow by
        varying vec2 vUv;
        varying float vFade;
        void main() {
          float a = texture2D(map, vUv).a * vFade;
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vec3(1.0), uColor, a), 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.next = 0;
    this.time = 0;
    this.walkers = new Map(); // key -> { x, z, d, side }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this.groundAt = () => 0; // the town sets this (raised plaza and paths)
  }

  // one mark at (x, z), facing ry (the way a yeti faces: +z at 0), w wide and l long
  add(x, z, ry, kind, w, l, strength = 1) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    this._q.setFromAxisAngle(this._up, ry + Math.PI); // texture up is -z on the plane: turn it to face forward
    this._m.compose(this._p.set(x, this.groundAt(x, z) + 0.012, z), this._q, this._s.set(w, 1, l));
    this.mesh.setMatrixAt(i, this._m);
    this.info[i * 3] = this.time;
    this.info[i * 3 + 1] = kind;
    this.info[i * 3 + 2] = strength;
    this.mesh.instanceMatrix.addUpdateRange(i * 16, 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.attr.addUpdateRange(i * 3, 3);
    this.attr.needsUpdate = true;
  }

  // call every frame for each walker; lays prints as it covers ground. Returns true on a footfall.
  step(key, x, z, ry, kind = MARK.PAW, grounded = true) {
    let w = this.walkers.get(key);
    if (!w) {
      w = { x, z, d: 0, side: 1 };
      this.walkers.set(key, w);
      return false;
    }
    const moved = Math.hypot(x - w.x, z - w.z);
    w.x = x;
    w.z = z;
    if (!grounded || moved > 3) {
      w.d = 0; // airborne, or teleported
      return false;
    }
    w.d += moved;
    const stride = kind === MARK.SLIDE ? 0.24 : 0.6;
    if (w.d < stride) return false;
    w.d -= stride;
    if (kind === MARK.SLIDE) {
      this.add(x, z, ry, MARK.SLIDE, 0.8, 0.5, 0.9);
      return true;
    }
    w.side = -w.side;
    const off = 0.17 * w.side; // left and right feet, beside the line of travel
    this.add(x + Math.cos(ry) * off, z - Math.sin(ry) * off, ry, MARK.PAW, 0.26, 0.4);
    return true;
  }

  forget(key) {
    this.walkers.delete(key);
  }

  update(dt) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
  }
}

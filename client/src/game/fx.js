// Small ambient effects: glow halos (cheap stand-in for bloom), chimney smoke puffs.
import * as THREE from 'three';

// Soft additive halos on lamps, windows, portals and ornaments: one draw call, ~free compared with
// full-screen bloom (which halved the frame rate on the owner's laptop). Brighter at night.
export class Glows {
  constructor(scene, list) {
    const n = list.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const c = new THREE.Color();
    list.forEach(([x, y, z, hex, s], i) => {
      pos.set([x, y, z], i * 3);
      c.setHex(hex);
      col.set([c.r, c.g, c.b], i * 3);
      size[i] = s;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.uniforms = { uScale: { value: innerHeight * 0.96 }, uIntensity: { value: 1 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vColor;
          void main() { vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0);
            mv.xyz += normalize(-mv.xyz) * 0.45; // nudge toward the camera so the lamp itself doesn't hide its halo
            gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uIntensity; varying vec3 vColor;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.4) * uIntensity;
            gl_FragColor = vec4(vColor, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  update(day) {
    this.uniforms.uIntensity.value = 0.1 + 0.9 * (1 - day);
  }

  resize() {
    this.uniforms.uScale.value = innerHeight * 0.96;
  }
}

const PER_CHIMNEY = 16;
const LIFE = 6.5;

export class ChimneySmoke {
  constructor(scene, sources) {
    this.sources = sources;
    const n = sources.length * PER_CHIMNEY;
    this.age = new Float32Array(n);
    this.pos = new Float32Array(n * 3);
    this.ageAttr = new THREE.BufferAttribute(this.age, 1);
    for (let i = 0; i < n; i++) this.age[i] = (i % PER_CHIMNEY) / PER_CHIMNEY;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aAge', this.ageAttr);
    this.uniforms = { uColor: { value: new THREE.Color(0xe8eef8) }, uScale: { value: innerHeight / 2 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float aAge; varying float vAge; uniform float uScale;
          void main() { vAge = aAge; vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = (0.55 + aAge * 1.9) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uColor; varying float vAge;
          void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, d) * (1.0 - vAge) * smoothstep(0.0, 0.12, vAge) * 0.55;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt, day, time) {
    const s = this.sources;
    for (let i = 0; i < this.age.length; i++) {
      let a = this.age[i] + dt / LIFE;
      if (a >= 1) a -= 1;
      this.age[i] = a;
      const src = s[Math.floor(i / PER_CHIMNEY)];
      const k = i * 3;
      const sway = Math.sin(time * 0.6 + i) * 0.25 * a;
      this.pos[k] = src.x + a * 1.8 + sway;
      this.pos[k + 1] = src.y + a * 4.2;
      this.pos[k + 2] = src.z + a * 0.6 + sway * 0.5;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.ageAttr.needsUpdate = true;
    this.uniforms.uColor.value.set(0x6f7fa8).lerp(new THREE.Color(0xe8eef8), day);
  }

  resize() {
    this.uniforms.uScale.value = innerHeight / 2;
  }
}

// Burst particles: snow kicked up by feet, landing puffs, ice shards, Flake sparkles. One draw call per pool.
// Soft puffs grow and fade; sparkles (kind 1) shrink to a twinkle. Additive pools glow at night.
export class Puffs {
  constructor(scene, max = 360, { additive = false } = {}) {
    this.max = max;
    this.next = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1);
    this.life = new Float32Array(max).fill(1);
    this.size = new Float32Array(max);
    this.col = new Float32Array(max * 3);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.kind = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.attrs = {
      position: new THREE.BufferAttribute(this.pos, 3),
      aAge: new THREE.BufferAttribute(this.age, 1),
      aSize: new THREE.BufferAttribute(this.size, 1),
      aColor: new THREE.BufferAttribute(this.col, 3),
      aKind: new THREE.BufferAttribute(this.kind, 1),
    };
    for (const [k, a] of Object.entries(this.attrs)) {
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
    }
    this.uniforms = { uScale: { value: innerHeight / 2 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        vertexShader: `attribute float aAge; attribute float aSize; attribute vec3 aColor; attribute float aKind;
          uniform float uScale; varying float vAge; varying vec3 vColor; varying float vKind;
          void main() { vAge = aAge; vColor = aColor; vKind = aKind;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float grow = aKind > 0.5 ? (1.0 - aAge * 0.8) : (0.55 + aAge * 0.9);
            gl_PointSize = aAge >= 1.0 ? 0.0 : aSize * grow * uScale / -mv.z;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vAge; varying vec3 vColor; varying float vKind;
          void main() { vec2 p = gl_PointCoord - 0.5; float d = length(p) * 2.0; float a;
            if (vKind > 0.5) { // four-point twinkle
              float star = max(1.0 - abs(p.x) * 9.0 - abs(p.y) * 1.6, 1.0 - abs(p.y) * 9.0 - abs(p.x) * 1.6);
              a = clamp(max(star, smoothstep(0.5, 0.0, d)), 0.0, 1.0) * (1.0 - vAge);
            } else {
              a = smoothstep(1.0, 0.6, d) * (1.0 - vAge) * smoothstep(0.0, 0.08, vAge) * 0.8;
            }
            if (a < 0.01) discard;
            gl_FragColor = vec4(vColor, a);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
  }

  // n particles at (x, y, z): velocity = random cone around (vx, vy, vz) with `spread`
  emit(x, y, z, n, { vx = 0, vy = 1.5, vz = 0, spread = 1.2, life = 0.7, size = 0.5, color = 0xffffff, gravity = 0, drag = 2, kind = 0, jitter = 0.15 } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      this.pos[i * 3] = x + (Math.random() - 0.5) * jitter * 2;
      this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * jitter;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * jitter * 2;
      this.vel[i * 3] = vx + (Math.random() - 0.5) * spread * 2;
      this.vel[i * 3 + 1] = vy + (Math.random() - 0.3) * spread;
      this.vel[i * 3 + 2] = vz + (Math.random() - 0.5) * spread * 2;
      this.age[i] = 0;
      this.life[i] = life * (0.7 + Math.random() * 0.6);
      this.size[i] = size * (0.7 + Math.random() * 0.6);
      this.col.set([c.r, c.g, c.b], i * 3);
      this.grav[i] = gravity;
      this.drag[i] = drag;
      this.kind[i] = kind;
    }
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= 1) continue;
      this.age[i] = Math.min(1, this.age[i] + dt / this.life[i]);
      const k = i * 3;
      const f = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= f;
      this.vel[k + 1] = this.vel[k + 1] * f - this.grav[i] * dt;
      this.vel[k + 2] *= f;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
    }
    for (const a of Object.values(this.attrs)) a.needsUpdate = true;
  }

  clear() {
    this.age.fill(1);
  }

  resize() {
    this.uniforms.uScale.value = innerHeight / 2;
  }
}

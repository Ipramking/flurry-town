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

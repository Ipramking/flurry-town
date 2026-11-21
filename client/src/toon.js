// Cel shading for Flurry Town: 3-step toon ramp, noise-broken terminator on fur (jagged tone edges that stick
// to the surface while animating), a hard cyan rim on fur, and inverted-hull ink outlines that follow skinning.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const INK = 0x0b1226;
// thresholds are in dot(N, L): shadow below t1, mid tone below t2, lit above
export const RAMP = { t1: 0.02, t2: 0.5, shadow: 0.0, mid: 0.5, lit: 1.0 };

export const uniforms = {
  uBreakup: { value: 0.16 },
  uRim: { value: 0.35 },
  uRimColor: { value: new THREE.Color(0x9fdcff) },
  uLightDir: { value: new THREE.Vector3(-0.5, 0.7, 0.5).normalize() }, // key light, for ink line weight
};

export function makeRamp({ t1, t2, shadow, mid, lit } = RAMP) {
  const n = 256;
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * 2 - 1;
    data[i] = Math.round((d < t1 ? shadow : d < t2 ? mid : lit) * 255);
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const GRADIENT_CHUNK = /* glsl */ `
varying vec3 vBindPos;
uniform float uBreakup;
uniform float uRim;
uniform vec3 uRimColor;
#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
float ftHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float ftNoise( vec3 x ) {
	vec3 i = floor( x ); vec3 f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( ftHash( i ), ftHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( ftHash( i + vec3( 0, 1, 0 ) ), ftHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
	            mix( mix( ftHash( i + vec3( 0, 0, 1 ) ), ftHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( ftHash( i + vec3( 0, 1, 1 ) ), ftHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	if ( uBreakup > 0.0 ) {
		// stretched along Y (bind pose is Y-up) so the breakup reads as vertical fur clumps
		float n = ftNoise( vBindPos * vec3( 9.0, 3.5, 9.0 ) ) * 0.7 + ftNoise( vBindPos * 26.0 ) * 0.3;
		dotNL += ( n - 0.5 ) * uBreakup * 2.0;
	}
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		return vec3( step( 0.5, coord.x ) );
	#endif
}
`;

const RIM_CHUNK = /* glsl */ `
	if ( uRim > 0.0 ) {
		float ftR = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
		ftR = smoothstep( 0.60, 0.64, ftR );
		reflectedLight.directDiffuse += uRimColor * ftR * uRim * material.diffuseColor;
	}
`;

function toonMaterial(src, ramp, isFur) {
  const m = new THREE.MeshToonMaterial({ color: src.color.clone(), gradientMap: ramp, name: src.name });
  if (src.name.startsWith('Emit')) {
    m.emissive.copy(src.emissive);
    m.emissiveIntensity = src.emissiveIntensity ?? 1;
  }
  const breakup = isFur ? uniforms.uBreakup : { value: 0 };
  const rim = isFur ? uniforms.uRim : { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBreakup = breakup;
    sh.uniforms.uRim = rim;
    sh.uniforms.uRimColor = uniforms.uRimColor;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBindPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <gradientmap_pars_fragment>', GRADIENT_CHUNK)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + RIM_CHUNK);
  };
  m.customProgramCacheKey = () => (isFur ? 'ft-toon-fur' : 'ft-toon');
  return m;
}

const hullCache = new Map();
function hullMaterial(thickness) {
  if (hullCache.has(thickness)) return hullCache.get(thickness);
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const u = { value: thickness };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uThickness = u;
    sh.uniforms.uLightDir = uniforms.uLightDir;
    // comic line weight: lines swell on the side facing away from the key light and thin out in the light
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uThickness;\nuniform vec3 uLightDir;')
      .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1')
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
	vec3 ftWN = normalize( mat3( modelMatrix ) * objectNormal );
	float ftW = mix( 1.45, 0.65, smoothstep( -0.3, 0.7, dot( ftWN, uLightDir ) ) );
	transformed += normalize( objectNormal ) * uThickness * ftW;`,
      );
  };
  m.customProgramCacheKey = () => 'ft-hull';
  m.userData.thickness = u;
  hullCache.set(thickness, m);
  return m;
}

// weld by position so the hull has smooth normals (flat-shaded tufts would otherwise crack at the tips)
function hullGeometry(geo) {
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'skinIndex', 'skinWeight']) {
    if (geo.attributes[name]) g.setAttribute(name, geo.attributes[name]);
  }
  if (geo.index) g.setIndex(geo.index);
  const merged = mergeVertices(g, 1e-4);
  merged.computeVertexNormals();
  return merged;
}

function outlineOf(o) {
  for (let p = o; p; p = p.parent) if (typeof p.userData?.outline === 'number') return p.userData.outline;
  return 0.012;
}

export function applyToon(root, { outline = true, thicknessScale = 1 } = {}) {
  const ramp = makeRamp();
  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));
  for (const mesh of meshes) {
    const src = mesh.material;
    mesh.material = toonMaterial(src, ramp, src.name === 'Fur');
    mesh.frustumCulled = false;
    if (!outline || /^(Ink|Emit)/.test(src.name)) continue;
    const th = outlineOf(mesh) * thicknessScale;
    if (!(th > 0)) continue;
    const geo = hullGeometry(mesh.geometry);
    const mat = hullMaterial(th);
    const hull = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(geo, mat) : new THREE.Mesh(geo, mat);
    if (mesh.isSkinnedMesh) hull.bind(mesh.skeleton, mesh.bindMatrix);
    hull.frustumCulled = false;
    hull.name = `${mesh.name}_ink`;
    mesh.add(hull); // child with identity transform: same world matrix, and hides with its mesh
  }
}

// runtime fur tint (colour variants): pass a hex colour
export function tintFur(root, hex) {
  root.traverse((o) => {
    if (o.isMesh && o.material?.name === 'Fur') o.material.color.set(hex);
  });
}

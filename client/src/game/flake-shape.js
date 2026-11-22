// Real snowflakes, not diamonds (owner, 2026-11-22): six arms with side branches round a hexagonal heart.
// flakeGeometry() is a thin 3D flake standing in the XY plane (Dash and Race pickups, quest markers, the tree
// topper); flakeTexture() draws one for falling snow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const geoCache = new Map();

export function flakeGeometry(r = 0.3, thick = 0.05) {
  const key = `${r}|${thick}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const parts = [];
  const bar = (len, w, x, y, a) => {
    const g = new THREE.BoxGeometry(len, w, thick);
    g.translate(len / 2, 0, 0).rotateZ(a).translate(x, y, 0);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    parts.push(g);
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
    bar(r, r * 0.14, 0, 0, a);
    // two pairs of branches, angled out toward the tip
    for (const [at, len] of [
      [0.45, 0.36],
      [0.72, 0.24],
    ]) {
      const x = Math.cos(a) * r * at;
      const y = Math.sin(a) * r * at;
      bar(r * len, r * 0.1, x, y, a + 0.95);
      bar(r * len, r * 0.1, x, y, a - 0.95);
    }
  }
  const heart = new THREE.CylinderGeometry(r * 0.24, r * 0.24, thick * 1.2, 6).rotateX(Math.PI / 2);
  for (const k of Object.keys(heart.attributes)) if (k !== 'position' && k !== 'normal') heart.deleteAttribute(k);
  parts.push(heart);
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()), false);
  geoCache.set(key, g);
  return g;
}

let tex = null;

export function flakeTexture() {
  if (tex) return tex;
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  // a soft glow behind, then the crystal
  const glow = g.createRadialGradient(0, 0, 1, 0, 0, S / 2);
  glow.addColorStop(0, 'rgba(255,255,255,0.55)');
  glow.addColorStop(0.35, 'rgba(235,245,255,0.18)');
  glow.addColorStop(1, 'rgba(235,245,255,0)');
  g.fillStyle = glow;
  g.fillRect(-S / 2, -S / 2, S, S);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineCap = 'round';
  const R = S * 0.42;
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i / 6) * Math.PI * 2);
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -R);
    g.stroke();
    g.lineWidth = 2.2;
    for (const [at, len] of [
      [0.42, 0.34],
      [0.7, 0.22],
    ]) {
      g.beginPath();
      g.moveTo(0, -R * at);
      g.lineTo(-R * len * 0.8, -R * (at + len * 0.6));
      g.moveTo(0, -R * at);
      g.lineTo(R * len * 0.8, -R * (at + len * 0.6));
      g.stroke();
    }
    g.restore();
  }
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.lineTo(Math.cos(a) * 4.5, Math.sin(a) * 4.5);
  }
  g.fill();
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

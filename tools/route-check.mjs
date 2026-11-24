// Do the directions make sense? (GTA pass, lane J4.) Routes between every kind of place in the world: each must start
// and end where asked, not wander more than three times the straight distance, and never cut through a building.
//   node tools/route-check.mjs            (exit code 1 on failure)
import { route, graph, stepText } from '../shared/routes.js';
import { SERVICES, HOMES, CAMPS, CABINS, RIDGE, GATES, VILLAGE_R, inGate } from '../shared/village.js';
import { doorOf } from '../shared/townsfolk.js';
import { LODGE, FINISH, LIFT } from '../shared/mountain.js';
import { LAKE } from '../shared/worldmap.js';

const places = [
  ['the plaza', 0, 12],
  ...SERVICES.map((s) => [s.title, doorOf(s, 1.5).x, doorOf(s, 1.5).z]),
  ...HOMES.map((h) => [h.title, doorOf(h, 1.5).x, doorOf(h, 1.5).z]),
  ...CAMPS.map(([x, z], i) => [`camp ${i}`, x + 3, z + 3]),
  ...CABINS.map(([x, z, , who]) => [who, x + 4, z + 4]),
  ...RIDGE.map((r) => [`${r.owner}'s igloo`, r.x + 6, r.z]),
  ['the Ski Lodge', LODGE.x - 6, LODGE.z],
  ['the Finish Tower', FINISH.x + 2, FINISH.z + 6],
  ['the chairlift', LIFT.base.x + 4, LIFT.base.z],
  ['the Frozen Lake', LAKE.x - LAKE.r - 4, LAKE.z],
];
// buildings to keep out of: [x, z, r, name]
const domes = [...SERVICES, ...HOMES].map((s) => [s.x, s.z, 4.5 * (s.scale ?? 1) * 0.9, s.title]);

const segDist = (a, b, x, z) => {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const L = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L));
  return Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
};

for (const walk of [false, true]) {
  const { nodes, edges } = graph(walk);
  console.log(`${walk ? 'on foot (roads and paths)' : 'driving (roads)'}: ${nodes.length} junctions and bends, ${edges.length} stretches`);
}
let n = 0;
let worst = { ratio: 0 };
const bad = [];
for (let i = 0; i < places.length; i++) {
  for (let j = 0; j < places.length; j++) {
    if (i === j) continue;
    const [an, ax, az] = places[i];
    const [bn, bx, bz] = places[j];
    const walk = (i + j) % 2 === 0; // half on foot, half driving
    const r = route(ax, az, bx, bz, { walk });
    n++;
    const first = r.pts[0];
    const last = r.pts[r.pts.length - 1];
    // as the crow flies, except that the fence can only be crossed at a gate
    const inA = Math.hypot(ax, az) < VILLAGE_R;
    const inB = Math.hypot(bx, bz) < VILLAGE_R;
    const straight = inA === inB ? Math.hypot(bx - ax, bz - az) : Math.min(...GATES.map(([gx, gz]) => Math.hypot(gx - ax, gz - az) + Math.hypot(bx - gx, bz - gz)));
    const ratio = r.length / Math.max(1, straight);
    if (walk && ratio > worst.ratio) worst = { ratio, an, bn, length: r.length, straight };
    if (Math.hypot(first[0] - ax, first[1] - az) > 0.01 || Math.hypot(last[0] - bx, last[1] - bz) > 0.01) bad.push(`${an} -> ${bn}: doesn't start or end in the right place`);
    if (walk && ratio > 2.2 && straight > 20) bad.push(`${an} -> ${bn} on foot: ${r.length.toFixed(0)} m for ${straight.toFixed(0)} m as the crow flies`);
    for (let k = 1; k < r.pts.length; k++) {
      // through the fence only at a gate (sampled along the leg)
      const [p, q] = [r.pts[k - 1], r.pts[k]];
      for (let u = 0; u < 1; u += 0.02) {
        const x0 = p[0] + (q[0] - p[0]) * u;
        const z0 = p[1] + (q[1] - p[1]) * u;
        const x1 = p[0] + (q[0] - p[0]) * (u + 0.02);
        const z1 = p[1] + (q[1] - p[1]) * (u + 0.02);
        if (Math.hypot(x0, z0) < VILLAGE_R !== Math.hypot(x1, z1) < VILLAGE_R && !inGate((x0 + x1) / 2, (z0 + z1) / 2)) {
          bad.push(`${an} -> ${bn}: through the fence`);
          break;
        }
      }
      for (const [x, z, rad, name] of domes) {
        if (name === an || name === bn) continue; // (its own door is just outside it)
        if (segDist(r.pts[k - 1], r.pts[k], x, z) < rad) {
          bad.push(`${an} -> ${bn}: cuts through ${name}`);
          break;
        }
      }
    }
  }
}
const sample = route(0, 12, LODGE.x - 6, LODGE.z);
console.log(`plaza to the Ski Lodge: ${sample.length.toFixed(0)} m; ${sample.steps.map(stepText).join(' / ')}`);
console.log(`${n} routes; the most roundabout on foot: ${worst.an} -> ${worst.bn} (${worst.length.toFixed(0)} m for ${worst.straight.toFixed(0)} m, x${worst.ratio.toFixed(2)})`);
const uniq = [...new Set(bad)];
for (const b of uniq.slice(0, 15)) console.log('  ' + b);
console.log(uniq.length ? `${uniq.length} PROBLEMS` : 'ALL ROUTES OK');
process.exit(uniq.length ? 1 : 0);

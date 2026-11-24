// Directions (GTA pass, lane J4): the roads as a graph, and the way from anywhere to anywhere along them. Shared so the
// client can draw a route, give turn-by-turn hints and drive you there (auto-drive), and the server can use it later
// (taxis, traffic). The roads are shared/worldmap.js ROADS (with the village's rings), plus a path round the plaza.
//
// route(ax, az, bx, bz, { walk }) -> { pts: [[x, z], ...], length, steps: [{ at: [x, z], d (m from the start), turn, road }] }
// On foot it can also take footpaths: the gaps between the village's domes and igloos (found, not drawn).
// turn: 'left' | 'right' | 'onto' (carry on, onto another road) | 'arrive'
import { ROADS } from './worldmap.js';
import { SERVICES, HOMES, PLOTS, PLOT_SIZES, PLAZA_R, RING_A, RING_B, VILLAGE_R, inGate } from './village.js';

const PLAZA_PATH = { id: 'plaza', name: 'the plaza', w: 4, pts: Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * 27.5, Math.sin((i / 16) * Math.PI * 2) * 27.5]) };
const ALL = [...ROADS, PLAZA_PATH];
const DIRECT = 40; // closer than this and you just go straight there
const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;

// what a straight line mustn't go through: the village's igloos and domes, and the big tree in the plaza
const DOMES = [
  ...SERVICES.map((s) => [s.x, s.z, 4.5 * (s.scale ?? 1)]),
  ...HOMES.map((s) => [s.x, s.z, 4.5 * (s.scale ?? 1)]),
  ...PLOTS.map((p) => [p.x, p.z, 4.5 * (PLOT_SIZES[p.size]?.scale ?? 1)]),
  [0, 0, 3.5],
];
// the village fence: a straight line may only cross it at a gate
function fenceOk(a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const A = dx * dx + dz * dz;
  const B = 2 * (a[0] * dx + a[1] * dz);
  const C = a[0] * a[0] + a[1] * a[1] - VILLAGE_R * VILLAGE_R;
  const disc = B * B - 4 * A * C;
  if (A < 1e-9 || disc <= 0) return true;
  for (const t of [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)]) {
    if (t > 0 && t < 1 && !inGate(a[0] + dx * t, a[1] + dz * t)) return false;
  }
  return true;
}
const clear = (a, b) => fenceOk(a, b) && DOMES.every(([x, z, r]) => nearestOn(a, b, x, z).d > r);

// where segment ab crosses segment cd: [t along ab, u along cd] (strictly inside both), or null
function cross(a, b, c, d) {
  const rx = b[0] - a[0];
  const rz = b[1] - a[1];
  const sx = d[0] - c[0];
  const sz = d[1] - c[1];
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den;
  const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [t, u] : null;
}

// the nearest point on segment ab to p: { t, x, z, d }
function nearestOn(a, b, px, pz) {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const L = vx * vx + vz * vz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / L));
  const x = a[0] + vx * t;
  const z = a[1] + vz * t;
  return { t, x, z, d: Math.hypot(px - x, pz - z) };
}

// on foot: a path through each gap between the domes (plaza to the Market Ring, on to the Igloo Ring, out towards the
// fence), wherever a straight line clears every building by 0.9 m (a yeti's width; and isn't just beside a main road)
function footpaths() {
  const out = [];
  const bands = [[PLAZA_R + 0.5, RING_A], [RING_A, RING_B], [RING_B, VILLAGE_R - 4]];
  for (const [r1, r2] of bands) {
    // every degree that's clear, then one path down the middle of each gap
    const ok = [];
    for (let deg = 0; deg < 360; deg++) {
      const t = (deg * Math.PI) / 180;
      const p = [Math.cos(t) * r1, Math.sin(t) * r1];
      const q = [Math.cos(t) * r2, Math.sin(t) * r2];
      ok.push(Math.min(...[0, 90, 180, 270, 360].map((m) => Math.abs(deg - m))) >= 10 && DOMES.every(([x, z, r]) => nearestOn(p, q, x, z).d > r + 0.9));
    }
    const start = ok.findIndex((v, i) => !v && ok[(i + 1) % 360]); // begin just before a gap, so none wraps round
    if (start < 0) continue;
    let run = [];
    for (let k = 1; k <= 360; k++) {
      const deg = (start + k) % 360;
      if (ok[deg]) run.push(deg);
      if ((!ok[deg] || k === 360) && run.length) {
        const mid = run[Math.floor(run.length / 2)];
        const t = (mid * Math.PI) / 180;
        out.push({ id: `path${mid}`, name: 'a path', w: 2, pts: [[Math.cos(t) * r1, Math.sin(t) * r1], [Math.cos(t) * r2, Math.sin(t) * r2]] });
        run = [];
      }
    }
  }
  // across the plaza: a ring round the big tree (between its benches and the Lucky Igloo, where the townsfolk walk),
  // joined to the plaza's edge along the four main roads
  out.push({ id: 'plazaIn', name: 'the plaza', w: 2, pts: Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 12.6, Math.sin((i / 8) * Math.PI * 2) * 12.6]) });
  for (let q = 0; q < 4; q++) {
    const t = (q * Math.PI) / 2;
    out.push({ id: `plazaOut${q}`, name: 'the plaza', w: 2, pts: [[Math.cos(t) * 12.6, Math.sin(t) * 12.6], [Math.cos(t) * (PLAZA_R + 0.5), Math.sin(t) * (PLAZA_R + 0.5)]] });
  }
  return out;
}

function build(walk) {
  const segs = [];
  for (const r of walk ? [...ALL, ...footpaths()] : ALL) for (let i = 0; i < r.pts.length - 1; i++) segs.push({ road: r.name, a: r.pts[i], b: r.pts[i + 1], cuts: [] });
  // where roads cross each other
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const c = cross(segs[i].a, segs[i].b, segs[j].a, segs[j].b);
      if (!c) continue;
      const x = segs[i].a[0] + (segs[i].b[0] - segs[i].a[0]) * c[0];
      const z = segs[i].a[1] + (segs[i].b[1] - segs[i].a[1]) * c[0];
      segs[i].cuts.push([c[0], x, z]);
      segs[j].cuts.push([c[1], x, z]);
    }
  }
  // where a road starts (or ends) part-way along another: a T-junction
  const links = [];
  for (const r of walk ? [...ALL, ...footpaths()] : ALL) {
    for (const end of [r.pts[0], r.pts[r.pts.length - 1]]) {
      for (const s of segs) {
        if (s.road === r.name) continue;
        const q = nearestOn(s.a, s.b, end[0], end[1]);
        if (q.d < 3 && q.t > 1e-3 && q.t < 1 - 1e-3) {
          s.cuts.push([q.t, q.x, q.z]);
          links.push([end, [q.x, q.z], s.road]);
        }
      }
    }
  }
  // the nodes and edges
  const nodes = [];
  const index = new Map();
  const node = (x, z) => {
    const k = key(x, z);
    if (!index.has(k)) {
      index.set(k, nodes.length);
      nodes.push({ x, z, edges: [] });
    }
    return index.get(k);
  };
  const edges = [];
  const link = (i, j, road) => {
    if (i === j) return;
    const len = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    nodes[i].edges.push({ to: j, len, road });
    nodes[j].edges.push({ to: i, len, road });
    edges.push({ i, j, road });
  };
  for (const s of segs) {
    const chain = [[0, s.a[0], s.a[1]], ...s.cuts.sort((p, q) => p[0] - q[0]), [1, s.b[0], s.b[1]]];
    for (let k = 0; k < chain.length - 1; k++) link(node(chain[k][1], chain[k][2]), node(chain[k + 1][1], chain[k + 1][2]), s.road);
  }
  for (const [a, b, road] of links) link(node(a[0], a[1]), node(b[0], b[1]), road);
  return { nodes, edges };
}

const GRAPHS = {};
export const FOOTPATHS = () => footpaths();
export function graph(walk = true) {
  return (GRAPHS[walk ? 'walk' : 'drive'] ??= build(walk));
}

// points on the road network you can reach from (x, z) in a straight line (not through the fence or a building),
// nearest first: [{ x, z, d, i, j (the edge's two nodes), road }]. The first few are tried as ways on and off the
// roads (the nearest road isn't always the one that goes your way).
export function snaps(x, z, walk = true, most = 5) {
  const { nodes, edges } = graph(walk);
  const all = edges.map((e) => {
    const a = nodes[e.i];
    const b = nodes[e.j];
    return { ...nearestOn([a.x, a.z], [b.x, b.z], x, z), i: e.i, j: e.j, road: e.road };
  });
  all.sort((p, q) => p.d - q.d);
  const ok = all.filter((q) => clear([x, z], [q.x, q.z]));
  const near = (ok.length ? ok : all.slice(0, 1)).filter((q, k, list) => q.d < list[0].d + 60);
  const seen = new Set();
  return near.filter((q) => (seen.has(q.road + q.i) ? false : seen.add(q.road + q.i))).slice(0, most);
}

export function snap(x, z, walk = true) {
  return snaps(x, z, walk, 1)[0];
}

// the way along the roads from a to b
export function route(ax, az, bx, bz, { walk = true } = {}) {
  const straight = Math.hypot(bx - ax, bz - az);
  if (straight < DIRECT && clear([ax, az], [bx, bz])) return finish([[ax, az], [bx, bz]], [null]);
  const { nodes } = graph(walk);
  // the graph plus temporary points: the start, the end, and where you'd join and leave the roads
  const temps = [];
  const extra = new Map(); // more ways out of the graph's own nodes (to the temporary ones)
  const add = (x, z) => temps.push({ x, z, edges: [] }) + nodes.length - 1;
  const at = (i) => (i < nodes.length ? nodes[i] : temps[i - nodes.length]);
  const link = (i, j, road) => {
    const len = Math.hypot(at(i).x - at(j).x, at(i).z - at(j).z);
    for (const [p, q] of [[i, j], [j, i]]) {
      if (p < nodes.length) (extra.get(p) ?? extra.set(p, []).get(p)).push({ to: q, len, road });
      else temps[p - nodes.length].edges.push({ to: q, len, road });
    }
  };
  const S = add(ax, az);
  const E = add(bx, bz);
  const on = snaps(ax, az, walk).map((c) => ({ c, t: add(c.x, c.z) }));
  const off = snaps(bx, bz, walk).map((c) => ({ c, t: add(c.x, c.z) }));
  for (const { c, t } of on) {
    link(S, t, null);
    link(t, c.i, c.road);
    link(t, c.j, c.road);
  }
  for (const { c, t } of off) {
    link(t, E, null);
    link(c.i, t, c.road);
    link(c.j, t, c.road);
    for (const o of on) if (o.c.i === c.i && o.c.j === c.j) link(o.t, t, c.road); // both on the same stretch
  }
  const out = (i) => [...(i < nodes.length ? nodes[i].edges : temps[i - nodes.length].edges), ...(extra.get(i) ?? [])];
  const g = new Map([[S, 0]]);
  const from = new Map();
  const road = new Map([[S, null]]);
  const open = new Set([S]);
  const h = (i) => Math.hypot(at(i).x - bx, at(i).z - bz);
  while (open.size) {
    let cur = null;
    let f = Infinity;
    for (const i of open) {
      const v = g.get(i) + h(i);
      if (v < f) {
        f = v;
        cur = i;
      }
    }
    open.delete(cur);
    if (cur === E) break;
    for (const ed of out(cur)) {
      const ng = g.get(cur) + ed.len;
      if (ng < (g.get(ed.to) ?? Infinity)) {
        g.set(ed.to, ng);
        from.set(ed.to, cur);
        road.set(ed.to, ed.road);
        open.add(ed.to);
      }
    }
  }
  if (!from.has(E)) return finish([[ax, az], [bx, bz]], [null]);
  const chain = [];
  for (let i = E; i !== undefined; i = from.get(i)) chain.unshift(i);
  const pts = chain.map((i) => [at(i).x, at(i).z]);
  const roads = chain.map((i) => road.get(i) ?? null);
  // a road trip much longer than as the crow flies isn't worth it: go straight (on foot out past the fence the snow's
  // open, so it doesn't take much; driving, the roads win unless it's three times as far)
  const length = pts.reduce((L, p, i) => (i ? L + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
  const openSnow = walk && Math.hypot(ax, az) > VILLAGE_R && Math.hypot(bx, bz) > VILLAGE_R;
  if (length > straight * (openSnow ? 1.6 : 3) && clear([ax, az], [bx, bz])) return finish([[ax, az], [bx, bz]], [null]);
  return finish(pts, roads);
}

// tidy the points (drop repeats and the in-between points of straight runs) and work out the turns
function finish(raw, rawRoads) {
  const pts = [];
  const roads = [];
  raw.forEach((p, i) => {
    const last = pts[pts.length - 1];
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.5) return;
    pts.push(p);
    roads.push(rawRoads[i] ?? null); // the road you arrive at this point along
  });
  // a sliver of another road (where a link meets a ring) isn't worth a word: it counts as the road you came along
  for (let i = 2; i < pts.length - 1; i++) {
    if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 3) roads[i] = roads[i - 1];
  }
  const steps = [];
  let d = 0;
  for (let i = 1; i < pts.length; i++) {
    d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (i === pts.length - 1) {
      steps.push({ at: pts[i], d, turn: 'arrive', road: null });
      break;
    }
    const ax = pts[i][0] - pts[i - 1][0];
    const az = pts[i][1] - pts[i - 1][1];
    const bx = pts[i + 1][0] - pts[i][0];
    const bz = pts[i + 1][1] - pts[i][1];
    const angle = Math.atan2(ax * bz - az * bx, ax * bx + az * bz); // < 0: a left turn (facing +z, +x is on your left)
    const next = roads[i + 1];
    const changed = next && next !== roads[i];
    const bend = Math.abs(angle);
    if ((changed && bend > 0.35) || bend > 1.2) steps.push({ at: pts[i], d, turn: angle < 0 ? 'left' : 'right', road: changed ? next : null });
    else if (changed && next !== 'a path' && roads[i] !== 'a path') steps.push({ at: pts[i], d, turn: 'onto', road: next });
  }
  // the same turn twice in a row (along a curving path) reads as one
  for (let i = steps.length - 2; i >= 0; i--) {
    if (steps[i].turn !== 'arrive' && steps[i].road === steps[i + 1].road && steps[i].turn === steps[i + 1].turn) steps.splice(i + 1, 1);
  }
  // two steps a few metres apart read as one: the turn, or else the later one; nothing just before you arrive
  for (let i = steps.length - 2; i >= 0; i--) {
    const [a, b] = [steps[i], steps[i + 1]];
    if (b.d - a.d > 6) continue;
    if (b.turn !== 'arrive' && a.turn !== 'onto' && b.turn === 'onto') steps.splice(i, 2, { ...a, road: b.road });
    else steps.splice(i, 1);
  }
  return { pts, length: d, steps };
}

// a step as words: "Left onto the Market Ring", "Arrive"
export function stepText(s) {
  if (!s) return '';
  if (s.turn === 'arrive') return "You've arrived";
  const road = s.road && / Ring$/.test(s.road) && !s.road.startsWith('the ') ? 'the ' + s.road : s.road; // the Market Ring, Woods Road
  if (s.turn === 'onto') return road ? `Continue onto ${road}` : 'Carry on';
  const dir = s.turn === 'left' ? 'Left' : 'Right';
  return road ? `${dir} onto ${road}` : `Turn ${s.turn}`;
}

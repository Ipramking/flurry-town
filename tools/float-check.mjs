// Does anything float? (GTA pass, lane A4.) Every building, camp and spot is placed at the ground height of its
// centre (the client's groundAt). This walks every placement list in shared/ and measures, over each footprint, how
// far the ground drops away below that height (it floats) or rises into it (it sinks). Fails if anything floats more
// than 15 cm or sinks more than 40 cm.
//   node tools/float-check.mjs            (exit code 1 on failure)
// New placement lists (the Patrol post, garages, bus stops, collectibles...) belong in LISTS below.
import { heightAt, onLake, LAKE } from '../shared/worldmap.js';
import { SERVICES, HOMES, PLOTS, CAMPS, CABINS, FISH_HUTS, RIDGE } from '../shared/village.js';
import { BANDIT_CAMPS, WOLF_DENS, ROGUE_FIELDS, BRUTE_CAVE } from '../shared/wilds.js';
import { LODGE, SUMMIT_HUT, LIFT } from '../shared/mountain.js';
// (the Finish Tower and the start gate aren't listed: their posts each stand on their own ground, game/mountain.js)
import { FIRES, seatsOf, pileOf, tentsOf } from '../shared/camps.js';

const FLOAT = 0.15;
const SINK = 0.4;

// the client's ground: the ice on the lake, the terrain everywhere else
const ground = (x, z) => (onLake(x, z) ? Math.max(heightAt(x, z), LAKE.y) : heightAt(x, z));

// [group, name, x, z, footprint radius]
const LISTS = [
  ...SERVICES.map((s) => ['village service', s.key, s.x, s.z, 5]),
  ...HOMES.map((h) => ['village home', h.key ?? h.owner ?? '', h.x, h.z, 4.5]),
  ...PLOTS.map((p, i) => ['village plot', `plot ${i}`, p.x, p.z, 5]),
  ...CAMPS.map(([x, z], i) => ['outskirts camp', `camp ${i}`, x, z, 8]),
  ...CABINS.map(([x, z, , who]) => ['outskirts cabin', who, x, z, 3.5]),
  ...FISH_HUTS.map(([x, z], i) => ['fish hut', `hut ${i}`, x, z, 2]),
  ...RIDGE.map((p) => ['ridge igloo', p.owner, p.x, p.z, 4.5]),
  ...BANDIT_CAMPS.map(([x, z], i) => ['bandit camp', `camp ${i}`, x, z, 9]),
  ...WOLF_DENS.map(([x, z], i) => ['wolf den', `den ${i}`, x, z, 4.5]),
  ...ROGUE_FIELDS.map(([x, z], i) => ['rogue field', `field ${i}`, x, z, 11.5]),
  ...BRUTE_CAVE.map(([x, z]) => ['brute cave', 'cave', x, z, 5]),
  ['mountain', 'Ski Lodge', LODGE.x, LODGE.z, 6.5],
  ['mountain', 'Summit Hut', SUMMIT_HUT.x, SUMMIT_HUT.z, 5],
  ['mountain', 'lift base', LIFT.base.x, LIFT.base.z, 4.3],
  ['mountain', 'lift top', LIFT.top.x, LIFT.top.z, 4.3],
];

const rows = [];
for (const [group, name, x, z, r] of LISTS) {
  const y = ground(x, z);
  let lo = Infinity;
  let hi = -Infinity;
  for (const f of [0.35, 0.7, 1]) {
    for (let a = 0; a < 16; a++) {
      const h = ground(x + Math.cos((a / 16) * Math.PI * 2) * r * f, z + Math.sin((a / 16) * Math.PI * 2) * r * f);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
  }
  rows.push({ group, name, float: y - lo, sink: hi - y });
}
// campfire props sit on the fire's own height: its logs, woodpile and tents
for (const f of FIRES) {
  const y = ground(f.x, f.z);
  const pts = [...seatsOf(f), pileOf(f), ...tentsOf(f)];
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    const h = ground(p.x, p.z);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  rows.push({ group: 'campfire props', name: `fire ${f.id}`, float: y - lo, sink: hi - y });
}

const bad = rows.filter((r) => r.float > FLOAT || r.sink > SINK);
const by = {};
for (const r of rows) (by[r.group] ??= []).push(r);
for (const [g, rs] of Object.entries(by)) {
  const worst = rs.reduce((a, b) => (Math.max(b.float, b.sink / 2) > Math.max(a.float, a.sink / 2) ? b : a));
  const n = rs.filter((r) => r.float > FLOAT || r.sink > SINK).length;
  console.log(`${n ? 'FAIL' : 'PASS'}  ${g.padEnd(16)} ${String(rs.length).padStart(2)}  worst ${worst.name}: floats ${worst.float.toFixed(2)} m, sinks ${worst.sink.toFixed(2)} m`);
}
for (const r of bad) console.log(`      ${r.group} / ${r.name}: floats ${r.float.toFixed(2)} m, sinks ${r.sink.toFixed(2)} m`);
console.log(bad.length ? `${bad.length} FLOATING OR SINKING` : 'NOTHING FLOATS');
process.exit(bad.length ? 1 : 0);

// Gliding off Mount Frosty (GTA pass, lane L4). Shared by the client (the flying, the rings and targets you see) and
// the server (what a glide may claim: where it can land, which rings it can have flown through, what it pays).
//
// A glider is a cloth wing you hang under. Rent one at the Summit Shop or the Ski Lodge's rental desk, or buy your
// own; run down the launch ramp on the crest and you're flying. It always sinks a little; rising air keeps you up:
// thermals (columns of warm air over the sunny slopes and fields, marked by circling birds) and the ridge lift along
// the mountain's steep south face. Land soft on a target for Flakes, or fly the Sky Slalom's rings against the clock.
import { LAUNCH } from './mountain.js';
import { heightAt } from './worldmap.js';

export const GLIDE = {
  vTrim: 13, // m/s: hands off, it settles here
  vMin: 8.5, // slower than this and it stalls
  vMax: 25, // a steep dive
  sinkTrim: 1.6, // m/s at trim: about 8 m forward for every 1 m down
  bankMax: 0.62, // rad (35 degrees)
  ceiling: 215, // m above the valley floor: the cloud base (thermals stop lifting here)
  softSink: 3.4, // land coming down slower than this (m/s) and not too fast, and it's a soft landing
  softSpeed: 18,
  maxSpeed: 30, // the most the server believes a glider can cover per second
};

// how fast it sinks at airspeed v (m/s): least near trim, a lot more in a dive or when banked over
export function sinkRate(v, bank = 0) {
  const d = v - GLIDE.vTrim;
  return GLIDE.sinkTrim + 0.028 * d * d + 3.2 * (1 / Math.max(0.3, Math.cos(bank)) - 1); // (a tight spiral is the way down)
}

// thermals: [x, z, radius, strength m/s at the core]: over the sunny lower slopes, the fields and the lake's shore
export const THERMALS = [
  [-40, -205, 20, 3.4],
  [70, -175, 18, 3.0],
  [-130, -60, 24, 2.8],
  [95, 45, 22, 2.8],
  [-75, 125, 20, 2.6],
  [175, -60, 18, 2.6],
  [40, 230, 22, 2.4],
];

// rising air at (x, y, z): thermals (strongest in the middle, fading towards the cloud base) and the ridge lift
// (where the mountain's south face is steep and you're within 45 m of it)
export function liftAt(x, y, z) {
  let w = 0;
  for (const [tx, tz, r, s] of THERMALS) {
    const d2 = ((x - tx) ** 2 + (z - tz) ** 2) / (r * r);
    if (d2 < 2.5) w += s * Math.exp(-d2 * 1.6);
  }
  const ground = heightAt(x, z);
  const above = y - ground;
  if (z < -140 && z > -300 && above > 4 && above < 45) {
    const steep = (heightAt(x, z - 6) - heightAt(x, z + 6)) / 12; // how fast it climbs towards the summit
    if (steep > 0.45) w += Math.min(1.6, (steep - 0.45) * 2.4) * (1 - above / 45);
  }
  return y > GLIDE.ceiling ? Math.min(w, 0) : w * Math.min(1, (GLIDE.ceiling - y) / 25);
}

// landing targets: bullseyes in the snow, rings of these radii (m), paying these Flakes for a soft landing
export const TARGET_RINGS = [3, 7, 12];
export const TARGET_PAY = [12, 7, 4];
export const TARGETS = [
  { key: 'lodge', name: 'the Ski Lodge', x: 42, z: -110 },
  { key: 'plaza', name: 'the plaza', x: 0, z: 15 },
  { key: 'lake', name: 'the Frozen Lake', x: 92, z: 168 }, // (the open ice south-west of Frostbite Rink)
  { key: 'ridge', name: 'the Ridge', x: 165, z: -10 },
];
// which target (and ring: 0 is the bullseye) a landing at (x, z) is on, or null
export function targetAt(x, z) {
  for (const t of TARGETS) {
    const d = Math.hypot(x - t.x, z - t.z);
    const ring = TARGET_RINGS.findIndex((r) => d <= r);
    if (ring >= 0) return { key: t.key, name: t.name, ring, d, pay: TARGET_PAY[ring] };
  }
  return null;
}

// the Sky Slalom: rings in the air from the launch down the valley's west side to the plaza, flown in order against
// the clock: [x, y, z] (never less than 18 m over the snow)
export const RING_R = 7; // a ring's radius (m)
export const SLALOM = [
  [-87, 171, -265],
  [-100, 165, -235],
  [-80, 159, -200],
  [-45, 153, -175],
  [-50, 147, -140],
  [-85, 141, -110],
  [-60, 135, -75],
  [-20, 129, -45],
  [5, 123, -10],
].map(([x, y, z]) => [x, Math.round(Math.max(heightAt(x, z) + 18, y)), z]);
export const SLALOM_PAR = 30; // seconds from the launch to the last ring: gold (silver 1.25 x, bronze 1.6 x)
export const SLALOM_PAY = { Gold: 25, Silver: 15, Bronze: 10, none: 5 };
export function slalomMedal(seconds) {
  return seconds <= SLALOM_PAR ? 'Gold' : seconds <= SLALOM_PAR * 1.25 ? 'Silver' : seconds <= SLALOM_PAR * 1.6 ? 'Bronze' : null;
}

// the launch: you stand at its top; it lifts you off at its far end
export const LAUNCH_TOP = { x: LAUNCH.x, z: LAUNCH.z };
export const LAUNCH_LIP = { x: LAUNCH.x + Math.sin(LAUNCH.ry) * LAUNCH.length, z: LAUNCH.z + Math.cos(LAUNCH.ry) * LAUNCH.length };
// the ramp's deck: just off the snow at the top, a metre up at the lip (u: 0 at the top, 1 at the lip)
export function deckY(u, groundAt = heightAt) {
  const y0 = groundAt(LAUNCH_TOP.x, LAUNCH_TOP.z) + 0.25;
  const y1 = groundAt(LAUNCH_LIP.x, LAUNCH_LIP.z) + 1.0;
  return y0 + (y1 - y0) * u;
}

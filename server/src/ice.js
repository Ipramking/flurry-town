// The frozen sea and the endless ice on the server (GTA pass, lane Q). Past the valley's rim the land runs down to a
// frozen sea that never ends: out past the box's outer edge the client moves you back one shift (shared/worldmap.js
// BOX_SHIFT) towards the land, so it can go on for ever. The server checks each shift is exactly one, along one axis,
// made at the box's edge, and keeps count. Out on the open ice the cold bites like a blizzard, twice that at night.
import { SHORE, BOX_IN, BOX_OUT, BOX_SHIFT } from '../../shared/worldmap.js';
import { COLD } from '../../shared/health.js';

const EDGE_SLACK = 25; // m: the last move the server saw can be a little short of the edge

export const IceMethods = {
  iceJump(p, m) {
    const dx = Number(m.dx) || 0;
    const dz = Number(m.dz) || 0;
    if ((dx !== 0) === (dz !== 0) || Math.abs(dx + dz) !== BOX_SHIFT) return false; // one axis, exactly one shift
    const onX = dx !== 0;
    const c = onX ? p.x : p.z;
    const d = onX ? dx : dz;
    const back = Math.sign(d) === -Math.sign(c); // back towards the land: you'd crossed the box's outer edge
    const e = Math.abs(c);
    if (back ? e < BOX_OUT - EDGE_SLACK : e > BOX_IN + EDGE_SLACK || !(p.iceDepth > 0)) return false;
    p.x += dx;
    p.z += dz;
    p.iceDepth = (p.iceDepth ?? 0) + (back ? 1 : -1);
    const v = p.v && this.vehicles.get(p.v);
    if (v) {
      v.x += dx;
      v.z += dz;
    }
    p.lastMove = Date.now(); // (the next move is from here, not a jump)
    return true;
  },

  // the ski fish (lane Q4): it only comes out on the open ice; while it carries you, you go as fast as a snowmobile
  // (for two and a half minutes at most: plenty to reach a village gate)
  fishRide(p, m) {
    if (!m.on) {
      p.fish = null;
      return;
    }
    if (p.v || p.glide) return;
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) < SHORE + 20 && !(p.iceDepth > 0)) return;
    p.fish = { at: Date.now() };
  },

  // Warmth lost a second out on the frozen sea (lane Q): a blizzard's worth, twice that at night
  seaCold(p, drain, night) {
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) <= SHORE + 5) return drain;
    return Math.max(drain, COLD.storm) * (night ? 2 : 1);
  },
};

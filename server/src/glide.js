// Gliding off Mount Frosty on the server (GTA pass, lane L4): a launch from the ramp on the crest (only with a glider:
// your own, or one rented at the Summit Shop or the Ski Lodge), what a flight may claim when it lands, and its pay.
// While you glide your moves may go faster than a run (shared/glider.js GLIDE.maxSpeed) and carry your height, so
// everyone sees you up there. The rings of the Sky Slalom count only if your track on the map passed through each
// one, in order (the height is the client's word); a landing pays only if it was soft, on a target, where the
// server last saw you.
import { LAUNCH_TOP, SLALOM, RING_R, targetAt, slalomMedal, SLALOM_PAY, GLIDE } from '../../shared/glider.js';

const LAUNCH_REACH = 6; // m from the top of the ramp
const STORM_GROUNDED = 0.6; // a blizzard grounds the gliders

export const GlideMethods = {
  launchGlide(ws, p) {
    const toast = (text) => this.send(ws, { t: 'toast', text });
    if (p.v || p.glide) return;
    if (Math.hypot(p.x - LAUNCH_TOP.x, p.z - LAUNCH_TOP.z) > LAUNCH_REACH) return toast('Gliders take off from the launch ramp at the top, just west of the chairlift.');
    if (!this.hasGlider(p)) return toast('You need a glider: rent one at the Summit Shop or the Ski Lodge, or buy your own at the Summit Shop.');
    if ((this.clockNow(Date.now()).storm ?? 0) >= STORM_GROUNDED) return toast("Too windy to fly: Captain Gale has grounded the gliders till the blizzard's past.");
    const now = Date.now();
    p.glide = { at: now, ring: 0, ringAt: [], last: now };
    this.send(ws, { t: 'glide', ok: true });
  },

  // each move: the next ring, if the track went through it on the map; a flight that's gone quiet (no glide moves
  // for a while: they closed the tab mid-air, or landed without saying) is over
  glideMove(p, gliding) {
    const g = p.glide;
    const now = Date.now();
    if (!gliding) {
      if (now - g.last > 4000) p.glide = null;
      return;
    }
    g.last = now;
    const r = SLALOM[g.ring];
    if (r && Math.hypot(p.x - r[0], p.z - r[2]) < RING_R + 2.5) {
      g.ringAt.push(now);
      g.ring++;
    }
  },

  // touched down: { soft, rings (how many the client flew through), vy (how hard it came down) }
  async landGlide(ws, p, m) {
    const g = p.glide;
    if (!g) return;
    p.glide = null;
    p.y = null;
    p.g = null;
    const now = Date.now();
    const secs = (now - g.at) / 1000;
    const soft = !!m.soft && secs > 3;
    let pay = 0;
    const out = { t: 'landed', soft, secs: Math.round(secs * 10) / 10 };
    // a soft landing on a target (where the server last saw you)
    const tgt = soft ? targetAt(p.x, p.z) : null;
    if (tgt) {
      out.target = { name: tgt.name, ring: tgt.ring, d: Math.round(tgt.d * 10) / 10 };
      pay += tgt.pay;
    }
    // the Sky Slalom: every ring, in order, by the map and by the client's own count
    if (g.ring >= SLALOM.length && Number(m.rings) >= SLALOM.length) {
      const t = (g.ringAt[SLALOM.length - 1] - g.at) / 1000;
      const medal = slalomMedal(t);
      out.slalom = { secs: Math.round(t * 10) / 10, medal };
      pay += SLALOM_PAY[medal ?? 'none'];
      const best = (this.glideBests ??= new Map()).get(p.name);
      if (!best || t < best) {
        this.glideBests.set(p.name, t);
        out.slalom.best = true;
      }
    } else if (g.ring > 0) out.rings = Math.min(g.ring, Number(m.rings) || 0);
    // a hard landing hurts (a tumble in the snow); a crash into a tree or a roof hurts more
    if (!soft) {
      const hit = Math.min(30, 8 + Math.max(0, -(Number(m.vy) || 0) - GLIDE.softSink) * 4 + (m.crash ? 8 : 0));
      this.hurt(p, Math.round(hit), { by: 'landing' });
      out.hurt = Math.round(hit);
    }
    if (pay > 0) out.pay = await this.reward(ws, p, pay, 'glide');
    this.send(ws, out);
  },
};

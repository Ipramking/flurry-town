// Third-person follow camera. Mouse look: click the world once and the mouse turns the camera (pointer lock; Esc gives
// the cursor back). Dragging also orbits, and the wheel zooms.
// Also has a slow "showcase" orbit for the title screen.
import * as THREE from 'three';

export class FollowCam {
  constructor(camera, dom) {
    this.cam = camera;
    this.yaw = 0; // 0 = camera behind the player, looking north (-Z)
    this.pitch = 0.24;
    this.dist = 8.2; // the yeti stands about 2.3 m tall
    this.groundAt = () => 0; // the open world's height map (main.js)
    this.focus = new THREE.Vector3();
    this.mode = 'showcase';
    this.drag = null;
    this.locked = false; // mouse look on (the pointer is locked to the game)
    this.canLock = () => false; // main says when the mouse may steer: in town with no panel open
    this.sens = 1;
    this.touched = 0; // when the player last turned the camera themselves (riding leaves it alone for a moment)
    this.shake = 0; // seconds of shake left (a hit)
    this.invert = false;
    this.side = 0; // over the shoulder: this far to the right (aiming, lane G)
    this.sideNow = 0;
    this.hold = false; // the camera stays put (the gear wheel is open)
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'follow') return;
      if (e.button === 0 && !this.locked && this.canLock()) {
        try {
          dom.requestPointerLock()?.catch?.(() => {}); // refused (e.g. too soon after Esc): dragging still works
        } catch {
          /* no pointer lock here: dragging still works */
        }
      }
      if (this.locked) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        /* a pointer lock is starting: it takes over from the drag */
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.drag = null;
      this.onLock?.(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked || this.mode !== 'follow' || this.hold) return;
      // clamp: some systems report a huge jump on the first event after locking
      const mx = Math.max(-120, Math.min(120, e.movementX));
      const my = Math.max(-120, Math.min(120, e.movementY));
      if (mx || my) this.touched = performance.now();
      this.yaw -= mx * 0.0032 * this.sens;
      this.pitch = Math.min(1.15, Math.max(0.06, this.pitch + my * 0.0024 * this.sens * (this.invert ? -1 : 1)));
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.touched = performance.now();
      this.yaw -= (e.clientX - this.drag.x) * 0.006 * this.sens;
      this.pitch = Math.min(1.15, Math.max(0.06, this.pitch + (e.clientY - this.drag.y) * 0.004 * (this.invert ? -1 : 1)));
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    const end = () => (this.drag = null);
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'follow') return;
        e.preventDefault();
        this.dist = Math.min(13, Math.max(3.5, this.dist * (1 + Math.sign(e.deltaY) * 0.1)));
      },
      { passive: false },
    );
  }

  // give the cursor back (a panel opened, a game started)
  unlock() {
    if (this.locked) document.exitPointerLock?.();
  }

  follow(target) {
    this.mode = 'follow';
    this.focus.copy(target);
  }

  // pull the camera in front of anything standing between it and the player (2D test against town colliders)
  unblock(desired, colliders) {
    const fx = this.focus.x;
    const fz = this.focus.z;
    const dx = desired.x - fx;
    const dz = desired.z - fz;
    const a = dx * dx + dz * dz;
    if (a < 1e-6) return;
    let tMin = 1;
    let over = -Infinity; // the top of a dome in the way: the camera rises over it instead of squeezing inside
    for (const c of colliders) {
      if (c.type === 'ring' || c.see) continue; // the village fence is low: the camera looks over it (and through ice and bars)
      if (c.type === 'c' && c.top !== undefined) {
        if (desired.y > c.top + 0.6) continue;
        const ox = fx - c.x;
        const oz = fz - c.z;
        const b = 2 * (ox * dx + oz * dz);
        const cc = ox * ox + oz * oz - c.r * c.r;
        const disc = b * b - 4 * a * cc;
        if (disc < 0) continue;
        const t0 = (-b - Math.sqrt(disc)) / (2 * a);
        const t1 = (-b + Math.sqrt(disc)) / (2 * a);
        if (t1 > 0.05 && t0 < 1) over = Math.max(over, c.top + 1.2); // the dome sits between you and the camera
        continue;
      }
      if (c.type === 'c') {
        const tall = c.tall ?? (c.r < 0.5 ? 3.3 : 6.0); // its own size if it says, else lamps vs trees
        if (desired.y > tall + 0.5) continue;
        const r = c.crown ?? (c.r < 0.5 ? c.r + 0.35 : c.r * 2.1 + 0.3); // tree crowns are much wider than their trunks
        const ox = fx - c.x;
        const oz = fz - c.z;
        const b = 2 * (ox * dx + oz * dz);
        const cc = ox * ox + oz * oz - r * r;
        const disc = b * b - 4 * a * cc;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        if (t > 0.05 && t < tMin) tMin = t;
      } else {
        if (desired.y > 6.5) continue; // above the roofs
        const cr = Math.cos(c.ry);
        const sr = Math.sin(c.ry);
        const ox = (fx - c.x) * cr - (fz - c.z) * sr;
        const oz = (fx - c.x) * sr + (fz - c.z) * cr;
        const lx = dx * cr - dz * sr;
        const lz = dx * sr + dz * cr;
        let t0 = -Infinity;
        let t1 = Infinity;
        for (const [o, d, h] of [[ox, lx, c.hw + 0.3], [oz, lz, c.hd + 0.3]]) {
          if (Math.abs(d) < 1e-6) {
            if (Math.abs(o) > h) t0 = Infinity;
            continue;
          }
          const ta = (-h - o) / d;
          const tb = (h - o) / d;
          t0 = Math.max(t0, Math.min(ta, tb));
          t1 = Math.min(t1, Math.max(ta, tb));
        }
        if (t0 <= t1 && t0 > 0.05 && t0 < tMin) tMin = t0;
      }
    }
    if (over > desired.y) desired.y = over;
    if (tMin < 1) {
      const k = Math.max(0.2, tMin - 0.05);
      desired.x = fx + dx * k;
      desired.z = fz + dz * k;
      // slide in along the line of sight, so it comes down too (not into an awning or a roof overhead)
      const fy = this.focus.y + 1.6;
      desired.y = fy + (desired.y - fy) * k;
    }
  }

  update(dt, target, time, colliders = null) {
    if (this.mode === 'showcase') {
      // gentle sway in front of the title yeti, with the festive tree behind it
      const s = this.showcase ?? new THREE.Vector3();
      const a = 0.45 * Math.sin(time * 0.16);
      this.cam.position.set(s.x + Math.sin(a) * 6.4, s.y + 2.1, s.z + Math.cos(a) * 6.4);
      this.cam.lookAt(s.x, s.y + 1.25, s.z);
      return;
    }
    const k = 1 - Math.exp(-dt * 10);
    this.focus.lerp(target, k);
    const cp = Math.cos(this.pitch);
    this.sideNow += (this.side - this.sideNow) * k;
    const rx = Math.cos(this.yaw) * this.sideNow; // (the camera's right)
    const rz = -Math.sin(this.yaw) * this.sideNow;
    const desired = new THREE.Vector3(
      this.focus.x + Math.sin(this.yaw) * cp * this.dist + rx,
      this.focus.y + 1.65 + Math.sin(this.pitch) * this.dist,
      this.focus.z + Math.cos(this.yaw) * cp * this.dist + rz,
    );
    if (colliders) this.unblock(desired, colliders);
    this.cam.position.lerp(desired, 1 - Math.exp(-dt * 14));
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.cam.position.x += (Math.random() - 0.5) * this.shake * 0.6;
      this.cam.position.y += (Math.random() - 0.5) * this.shake * 0.4;
    }
    const floor = this.groundAt(this.cam.position.x, this.cam.position.z) + 0.6;
    if (this.cam.position.y < floor) this.cam.position.y = floor;
    // over the shoulder (aiming): look past the player to a point ahead, so the middle of the screen is where you throw
    const w = Math.min(1, this.sideNow);
    const ahead = 14 * w;
    this.cam.lookAt(this.focus.x + rx * (1 - w) - Math.sin(this.yaw) * ahead, this.focus.y + 1.6, this.focus.z + rz * (1 - w) - Math.cos(this.yaw) * ahead);
  }
}

// Gear and scuffles on screen (lane G): what's in your hand (and the HUD's gear pill), aiming (right mouse: over the
// shoulder, a reticle, a soft lock-on to whoever's ahead, foes first), using your gear (left mouse), G for a snowball
// (hold it with none left to scoop more), Q's combo, Z's roll, being knocked down, and the gear others hold. The
// server checks every throw and swing (server/src/combat.js); this only shows them and asks.
import * as THREE from 'three';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { TOOLS, AMMO_MAX, SCOOP_MS, COMBO, COMBO_MS, SHOVE_GAP, COMBO_REST, DODGE, MELEE_LOCK } from '../../../shared/gear.js';
import { GEAR_ICONS } from '../ui/gearwheel.js';

const LOCK_CONE = 0.7; // radians either side of where the camera looks
const TAP_MS = 220; // a right-mouse tap (not a hold)

// ---- the gear itself, held in the right hand
function part(geo, name, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat(name));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}
function shovelModel() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6), 'Wood', 0, 0.35, 0));
  g.add(part(new THREE.BoxGeometry(0.16, 0.05, 0.05), 'RockDark', 0, 0.86, 0));
  g.add(part(new THREE.BoxGeometry(0.26, 0.3, 0.03), 'Red', 0, -0.25, 0.02, 0.25));
  return g;
}
function slingshotModel() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.03, 0.035, 0.22, 6), 'Wood', 0, 0, 0));
  g.add(part(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 'Wood', -0.06, 0.18, 0, 0, 0, 0.45));
  g.add(part(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 'Wood', 0.06, 0.18, 0, 0, 0, -0.45));
  g.add(part(new THREE.BoxGeometry(0.2, 0.02, 0.02), 'Orange', 0, 0.27, -0.03));
  return g;
}
function boomerangModel() {
  const g = new THREE.Group();
  g.add(part(new THREE.BoxGeometry(0.34, 0.035, 0.08), 'Ice', 0.12, 0, 0, 0, 0, 0));
  g.add(part(new THREE.BoxGeometry(0.34, 0.035, 0.08), 'Ice', -0.02, 0, 0.12, 0, Math.PI / 2.4, 0));
  return g;
}
const MODELS = { shovel: shovelModel, slingshot: slingshotModel, boomerang: boomerangModel };

// put gear in a yeti's right hand (snowballs: an empty hand)
export function holdProp(root, g) {
  const hand = root?.getObjectByName('hand_R');
  if (!hand) return;
  if (hand.userData.prop) {
    hand.remove(hand.userData.prop);
    hand.userData.prop = null;
  }
  const make = MODELS[g];
  if (!make) return;
  const prop = make();
  applyToon(prop);
  prop.position.set(0, -0.08, 0.04);
  prop.rotation.set(Math.PI / 2, 0, 0);
  hand.add(prop);
  hand.userData.prop = prop;
}

export class Combat {
  constructor({ ui, dom, net, hud, sound, follow, camera }) {
    Object.assign(this, { net, hud, sound, follow, camera });
    this.tool = 'snowball';
    this.ammo = AMMO_MAX;
    this.aim = false;
    this.sticky = false;
    this.lock = null; // { id, pos }
    this.combo = { n: 0, at: 0 };
    this.dodgeAt = 0;
    this.usedAt = {};
    this.scoopT = 0;
    this.useNow = false; // the left mouse, this frame
    this.flying = []; // boomerangs in the air
    this.reticle = Object.assign(document.createElement('div'), { className: 'reticle' });
    this.mark = Object.assign(document.createElement('div'), { className: 'lock-mark' });
    this.pill = Object.assign(document.createElement('div'), { className: 'gear-pill' });
    ui.append(this.reticle, this.mark, this.pill);
    this.renderPill();
    // the mouse: right holds aim (a tap sticks it on, another tap switches target), left uses your gear
    dom.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.button === 2) {
        this.rmbAt = performance.now();
        if (!this.sticky) this.aim = true;
      } else if (e.button === 0 && (this.aim || document.pointerLockElement === dom)) this.useNow = true;
    });
    dom.addEventListener('pointerup', (e) => {
      if (!this.enabled || e.button !== 2 || !this.rmbAt) return;
      const tap = performance.now() - this.rmbAt < TAP_MS;
      this.rmbAt = 0;
      if (tap && this.sticky) this.switchTarget = true;
      else if (tap) this.sticky = this.aim = true;
      else this.sticky = this.aim = false;
    });
    addEventListener('keydown', (e) => e.code === 'Escape' && this.stopAim());
  }

  stopAim() {
    this.aim = this.sticky = false;
    this.lock = null;
    this.follow.side = 0;
    this.reticle.classList.remove('on');
    this.mark.classList.remove('on');
    if (this.baseDist) {
      this.follow.dist = this.baseDist;
      this.baseDist = null;
    }
  }

  has(g, owned) {
    const t = TOOLS[g];
    return !!t && (!t.sku || owned.has(t.sku));
  }

  setTool(g, player) {
    if (!TOOLS[g]) return;
    this.tool = g;
    if (player) holdProp(player.yeti.root, g);
    this.renderPill();
  }

  setAmmo(n) {
    this.ammo = n;
    this.renderPill();
  }

  renderPill() {
    const t = TOOLS[this.tool];
    const count = t.ammo ? `<em><b>${this.ammo}</b>/${AMMO_MAX}</em>` : '';
    this.pill.innerHTML = `<i>${GEAR_ICONS[this.tool]}</i><span>${t.name}</span>${count}`;
    this.pill.classList.toggle('empty', !!t.ammo && this.ammo <= 0);
  }

  // who you could lock on to, from the camera: [{ id, pos, foe }]
  pickLock(player, list, skip = null) {
    const t = TOOLS[this.tool];
    const range = t.melee ? MELEE_LOCK : t.range;
    const pp = player.root.position;
    const fx = -Math.sin(this.follow.yaw);
    const fz = -Math.cos(this.follow.yaw);
    let best = null;
    for (const c of list) {
      if (c.id === skip) continue;
      const dx = c.pos.x - pp.x;
      const dz = c.pos.z - pp.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 0.5) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (ang > LOCK_CONE) continue;
      const score = ang + d / 60 + (c.foe ? 0 : 1); // foes first, then townsfolk
      if (!best || score < best.score) best = { id: c.id, pos: c.pos, score };
    }
    return best;
  }

  // every frame on foot: the aim camera, the lock-on, which way you face
  update(dt, player, list) {
    const aiming = this.aim && !player.stunned;
    this.follow.side = aiming ? 1 : 0;
    if (aiming) {
      this.baseDist ??= this.follow.dist;
      this.follow.dist += (4 - this.follow.dist) * Math.min(1, dt * 8);
    } else if (this.baseDist) {
      this.follow.dist = this.baseDist;
      this.baseDist = null;
    }
    this.reticle.classList.toggle('on', aiming);
    if (!aiming) {
      this.lock = null;
      if (player.emote === 'aim') player.emote = null;
    } else {
      // keep the one you're on while it's still there and ahead; a tap moves on to the next
      const still = this.lock && list.find((c) => c.id === this.lock.id);
      if (this.switchTarget) {
        this.lock = this.pickLock(player, list, this.lock?.id) ?? this.lock;
        this.switchTarget = false;
      } else if (!still || !this.pickLock(player, [still])) this.lock = this.pickLock(player, list);
      else this.lock.pos = still.pos;
      // face the target (or where the camera looks), and stand ready to throw
      const pp = player.root.position;
      player.root.rotation.y = this.lock ? Math.atan2(this.lock.pos.x - pp.x, this.lock.pos.z - pp.z) : this.follow.yaw + Math.PI;
      if (!player.emote && !(player.hold > 0)) player.emote = 'aim';
    }
    // the lock-on mark over their head
    if (this.lock) {
      const v = new THREE.Vector3(this.lock.pos.x, this.lock.pos.y + 2.3, this.lock.pos.z).project(this.camera);
      const on = v.z < 1;
      this.mark.classList.toggle('on', on);
      if (on) this.mark.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px)`;
    } else this.mark.classList.remove('on');
  }

  // boomerangs in the air: out and back
  tick(dt, entPos) {
    for (const b of [...this.flying]) {
      b.t += dt;
      const from = entPos(b.by);
      if (!from) b.t = b.dur;
      const k = b.t / b.dur;
      const out = k < 0.5 ? k * 2 : 2 - k * 2;
      if (from) b.mesh.position.set(from.x + (b.x - from.x) * out, from.y + 1.4 + Math.sin(out * Math.PI) * 0.6, from.z + (b.z - from.z) * out);
      b.mesh.rotation.y += dt * 18;
      if (k >= 1) {
        b.mesh.parent?.remove(b.mesh);
        this.flying.splice(this.flying.indexOf(b), 1);
      }
    }
  }
  boomer(scene, m) {
    const mesh = boomerangModel();
    mesh.scale.setScalar(1.6);
    applyToon(mesh);
    scene.add(mesh);
    this.flying.push({ mesh, by: m.by, x: m.x, z: m.z, t: 0, dur: (m.back * 2) / 1000 });
  }

  // which way a throw or a swing goes: at the lock, or the way you face
  heading(player) {
    const pp = player.root.position;
    return this.lock ? Math.atan2(this.lock.pos.x - pp.x, this.lock.pos.z - pp.z) : player.root.rotation.y;
  }

  ready(g, now) {
    return now - (this.usedAt[g] ?? 0) >= TOOLS[g].cd;
  }

  // the gear in your hand (the left mouse)
  use(player) {
    this.useNow = false;
    const g = this.tool;
    const t = TOOLS[g];
    const now = performance.now();
    if (player.stunned > 0 || player.hold > 0 || !this.ready(g, now)) return;
    if (t.ammo && this.ammo <= 0) return this.hud.toast('Out of snowballs! Hold G to scoop some up.', 2200);
    this.usedAt[g] = now;
    const ry = this.heading(player);
    player.root.rotation.y = ry;
    if (t.melee) player.play('swing', 0.5);
    else player.play('throw', 0.4);
    this.sound.play(t.melee ? 'shove' : 'throw');
    this.net.send({ t: 'use', ry, target: this.lock?.id ?? 0 });
  }

  // G or 6: a snowball, whatever's in your hand
  snowball(player) {
    const now = performance.now();
    if (player.stunned > 0 || player.hold > 0 || !this.ready('snowball', now)) return;
    if (this.ammo <= 0) return; // (holding G scoops: main.js)
    this.usedAt.snowball = now;
    const ry = this.heading(player);
    player.root.rotation.y = ry;
    player.play('throw', 0.4);
    this.sound.play('throw');
    this.net.send({ t: 'throw', ry, target: this.lock?.id ?? 0 });
  }

  // Q: shove, shove, belly bump
  shove(player) {
    const now = performance.now();
    if (player.stunned > 0) return;
    const c = this.combo;
    if (now - c.at < (c.n === 3 ? COMBO_REST : SHOVE_GAP)) return;
    const n = now - c.at < COMBO_MS && c.n < 3 ? c.n + 1 : 1;
    this.combo = { n, at: now };
    const ry = this.heading(player);
    player.root.rotation.y = ry;
    player.play(COMBO[n - 1].anim, n === 3 ? 0.6 : 0.35);
    this.sound.play('shove');
    this.net.send({ t: 'shove', ry });
  }

  // Z: a roll the way you're going (or the way you face)
  dodge(player, input) {
    const now = performance.now();
    if (player.stunned > 0 || now - this.dodgeAt < DODGE.cd || !player.onGround) return;
    this.dodgeAt = now;
    const { x, y } = input.axis();
    let ry = player.root.rotation.y;
    if (Math.hypot(x, y) > 0.1) {
      // (as the player walks: right with x, ahead with y, from the camera)
      const c = Math.cos(this.follow.yaw);
      const s = Math.sin(this.follow.yaw);
      ry = Math.atan2(c * x - s * y, -s * x - c * y);
    }
    player.root.rotation.y = ry;
    player.boost = { vx: Math.sin(ry) * DODGE.speed, vz: Math.cos(ry) * DODGE.speed, t: DODGE.ms / 1000 };
    player.play('roll', DODGE.ms / 1000);
    this.sound.play('skid');
    this.net.send({ t: 'dodge' });
  }

  // knocked flat: down for a moment, then up again
  knockedDown(player, ms) {
    this.stopAim();
    player.stunned = ms / 1000;
    player.play('knockdown', ms / 1000);
    setTimeout(() => player.play('getup', 0.5), Math.max(0, ms - 450));
  }

  // hold G with no snowballs: scoop some up
  scoop(dt, player, held) {
    if (!held || this.ammo > 0 || player.stunned > 0) {
      this.scoopT = 0;
      return;
    }
    if (this.scoopT === 0) player.play('pickup', SCOOP_MS / 1000);
    this.scoopT += dt * 1000;
    if (this.scoopT >= SCOOP_MS) {
      this.scoopT = -1e9; // (once per hold)
      this.net.send({ t: 'scoop' });
    }
  }
}

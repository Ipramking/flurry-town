// A run down Mount Frosty (R7): from the start gate at the Summit Hut to the Finish Tower, on your board or skis (or a
// lent one), through every pair of flags. Miss a gate and it costs you 5 seconds. Split times at each gate against
// your best, a ghost of your best run to race, and in Avalanche mode an avalanche coming down the course behind you.
// At the finish: your time, your best, a medal, and Flakes (paid by medal; nothing to pick up on the way down).
// main.js starts runs, sends finished ones to the server and shows the card.
import * as THREE from 'three';
import { BoardRide, gearModel, LENT } from './board.js';
import { makeYeti, Animator } from './yeti.js';
import { applyToon } from '../toon.js';
import { mat } from './palette.js';
import { ghostify, openPanel } from '../games/kit.js';
import { sound } from '../audio/sound.js';
import { COURSES, SUMMIT, courseLine, progress, pointAt, medalFor } from '../../../shared/mountain.js';

const PENALTY = 5; // seconds for a missed gate
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const store = (k, v) => {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem(k) ?? 'null');
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* no storage: no ghost */
  }
  return null;
};

export class Runs {
  constructor({ ui, scene, groundAt, gltf, tracks = null }) {
    this.tracks = tracks; // carve lines in the snow behind you (game/tracks.js)
    this.scene = scene;
    this.groundAt = groundAt;
    this.gltf = gltf;
    this.ride = new BoardRide(groundAt);
    this.active = false;
    this.el = document.createElement('div');
    this.el.className = 'runhud';
    this.el.innerHTML = `
      <div class="run-top"><div class="pill big"><b class="time">0:00.0</b></div><div class="pill"><span class="gate">Gate 0/0</span></div><div class="pill split"></div><div class="pill gap"></div></div>
      <div class="run-msg"></div>
      <div class="dash-hint"><b>A D</b> carve · <b>W</b> tuck (push off when slow) · <b>S</b> brake · <b>Space</b> jump · <b>Esc</b> give up</div>
      <div class="dash-panel"><h2></h2><div class="rows"></div><p class="note"></p><div class="actions"></div></div>`;
    ui.appendChild(this.el);
    this.el.style.display = 'none';
    this.$ = (s) => this.el.querySelector(s);
    this.buildAvalanche();
  }

  // an avalanche to come down the course behind you (Avalanche mode)
  buildAvalanche() {
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 12, 9);
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(geo, mat(i % 4 === 0 ? 'SnowShade' : 'Snow'));
      const r = 1.3 + (i % 5) * 0.45;
      m.scale.setScalar(r);
      m.position.set(((i % 13) / 12 - 0.5) * 16, r * 0.6 + (i >= 13 ? 2 : 0), (i >= 13 ? 3 : 0) + (i % 3));
      g.add(m);
    }
    g.userData.outline = 0.05;
    applyToon(g);
    g.visible = false;
    this.scene.add(g);
    this.avalanche = g;
  }

  // gear: from the Powder Garage (or LENT); player: the town's Player (its yeti rides)
  start(course, { mode = 'normal', gear = LENT, player, runId = null } = {}) {
    const c = COURSES[course];
    this.course = course;
    this.mode = mode;
    this.gear = gear;
    this.player = player;
    this.runId = runId;
    this.line = courseLine(course);
    const dir = pointAt(course, 0.5).dir;
    this.ride.start(c.gates[0][0], c.gates[0][1], dir, gear); // (each course from its own start)
    this.state = 'countdown';
    this.countdown = 3.2;
    this.t = 0;
    this.gi = 1; // the next gate
    this.splits = [];
    this.misses = 0;
    this.offT = 0;
    this.record = [];
    this.recT = 0;
    this.sAv = -40;
    this.best = store(`ft.best.${course}`);
    this.ghostData = store(`ft.ghost.${course}`);
    this.active = true;
    this.el.style.display = '';
    this.$('.dash-panel').classList.remove('on');
    this.$('.gap').style.display = mode === 'avalanche' ? '' : 'none';
    this.$('.split').textContent = '';
    this.$('.time').textContent = '0:00.0';
    this.$('.gate').textContent = `Gate 0/${this.line.gates.length - 1}`;
    this.say(`${c.name}${mode === 'avalanche' ? ': Avalanche mode' : mode === 'night' ? ' by torchlight' : ''}`);
    // the board (or skis) under your feet
    if (this.gearMesh) player.root.remove(this.gearMesh);
    this.gearMesh = gearModel(gear, mat);
    applyToon(this.gearMesh);
    player.root.add(this.gearMesh);
    player.to('board', { fade: 0.2 });
    this.place();
    // your best run's ghost
    if (this.ghostData?.samples?.length) {
      if (!this.ghost) {
        this.ghost = makeYeti(this.gltf, { fur: '7cd8ff', acc: [] });
        ghostify(this.ghost.root, 0.34);
        this.ghostAnim = new Animator(this.ghost);
        this.ghostBoard = gearModel(LENT, mat);
        applyToon(this.ghostBoard);
        ghostify(this.ghostBoard, 0.34);
        this.ghost.root.add(this.ghostBoard);
        this.scene.add(this.ghost.root);
      }
      this.ghostAnim.to('board', { fade: 0 });
      this.ghostCursor = 1;
    }
    if (this.ghost) this.ghost.root.visible = false;
    this.avalanche.visible = mode === 'avalanche';
  }

  say(text, ms = 1800) {
    const el = this.$('.run-msg');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this.msgT);
    this.msgT = setTimeout(() => el.classList.remove('on'), ms);
  }

  // where the yeti is, from the ride (a board is ridden sideways, skis facing forward)
  place() {
    const r = this.ride;
    const root = this.player.root;
    root.position.set(r.x, r.y, r.z);
    const yaw = r.heading - (this.gear.kind === 'skis' ? 0 : Math.PI / 2);
    const lean = r.air ? 0 : -r.steer * Math.min(1, r.speed / 12) * 0.35;
    if (r.wipe > 0) root.rotation.set(Math.sin(r.wipe * 9) * 0.6, yaw + r.wipe * 6, 0.4, 'YXZ');
    else root.rotation.set(this.gear.kind === 'skis' ? 0.1 : 0, yaw, this.gear.kind === 'skis' ? lean : 0, 'YXZ');
    if (this.gear.kind !== 'skis') root.rotateX(lean); // a board rider leans back or forward into the turn
  }

  update(dt, input, colliders) {
    if (!this.active) return null;
    const r = this.ride;
    const pl = this.player;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.2);
      const text = n > 0 ? String(n) : 'Go!';
      if (this.$('.run-msg').textContent !== text) {
        this.say(text, 900);
        sound.play(n > 0 ? 'beep' : 'go');
      }
      if (this.countdown <= 0) this.state = 'run';
      this.place();
      pl.yeti.mixer.update(dt);
      return null;
    }
    if (this.state !== 'run') {
      pl.yeti.mixer.update(dt);
      return null;
    }
    if (input.consume('Escape')) return this.finish('quit');
    this.t += dt;
    r.update(dt, input, colliders);
    this.place();
    if (r.crashed) {
      sound.play('crash');
      pl.to('hit', { once: true, fade: 0.05 });
      this.say('Wipeout!', 1200);
    } else if (r.wipe <= 0) {
      const name = r.air ? (input.keys?.has?.('KeyW') ? 'grab' : 'jump') : 'board';
      if (pl.activeName !== name || name === 'board') pl.to(name, { fade: 0.12, once: name === 'jump', timeScale: name === 'board' ? 0.8 + r.speed / 30 : 1.2 });
    }
    if (r.landed > 6) sound.play('land');
    // carve lines in the snow: one for a board, two for skis
    if (this.tracks && !r.air && r.wipe <= 0 && r.speed > 2) {
      const moved = this.mark ? Math.hypot(r.x - this.mark.x, r.z - this.mark.z) : 1;
      if (moved > 0.7) {
        const sides = this.gear.kind === 'skis' ? [-0.17, 0.17] : [0];
        for (const o of sides) this.tracks.add(r.x + Math.cos(r.heading) * o, r.z - Math.sin(r.heading) * o, r.heading, this.trackKind, this.gear.kind === 'skis' ? 0.12 : 0.28, 0.9, 0.85);
        this.mark = { x: r.x, z: r.z };
      }
    }
    pl.yeti.mixer.update(dt);
    // the Downhill's kickers: a ramp throws you into the air
    for (const f of COURSES[this.course].kickers ?? []) {
      const s = this.line.length * f;
      const p = progress(this.course, r.x, r.z);
      if (!r.air && r.speed > 6 && Math.abs(p.s - (s + 2)) < 0.8 && p.off < COURSES[this.course].width / 2 - 1) {
        r.launch(r.speed * 0.38);
        sound.play('jump');
      }
    }
    // gates: passing each one's line, between its flags (or not)
    const p = progress(this.course, r.x, r.z);
    const { gates, at } = this.line;
    while (this.gi < gates.length && p.s >= at[this.gi] - 0.3) {
      const [gx, gz] = gates[this.gi];
      const last = this.gi === gates.length - 1;
      const between = Math.hypot(r.x - gx, r.z - gz) <= COURSES[this.course].width / 2 + 0.8;
      if (!between && !last) {
        this.misses++;
        this.say(`Missed gate ${this.gi}! +${PENALTY} s`, 1500);
        sound.play('bump');
      }
      this.splits.push(Math.round(this.t * 1000));
      const best = this.best?.splits?.[this.gi - 1];
      if (best && !last) {
        const d = (this.splits[this.gi - 1] - best) / 1000;
        this.$('.split').textContent = `${d > 0 ? '+' : ''}${d.toFixed(1)} s`;
        this.$('.split').className = `pill split ${d > 0 ? 'slow' : 'fast'}`;
      }
      this.gi++;
      if (last) return this.finish('done');
    }
    // way off the course for long: a nudge
    this.offT = p.off > COURSES[this.course].width * 2.5 ? this.offT + dt : 0;
    if (this.offT > 3) {
      this.offT = -3;
      this.say('Back to the course! Head for the flags', 2000);
    }
    // Avalanche mode: it comes down the course after you
    if (this.mode === 'avalanche') {
      const full = this.line.length / (COURSES[this.course].par * 1.1);
      this.sAv += (this.t < 4 ? full * 0.5 : full) * dt;
      const gap = p.s - this.sAv;
      const a = pointAt(this.course, Math.max(0, this.sAv));
      this.avalanche.position.set(a.x, this.groundAt(a.x, a.z), a.z);
      this.avalanche.rotation.y = a.dir + Math.PI;
      this.avalanche.children.forEach((m, i) => (m.position.y = m.scale.x * 0.6 + (i >= 13 ? 2 : 0) + Math.abs(Math.sin(this.t * 3 + i)) * 0.3));
      sound.rumble(Math.max(0, Math.min(1, (60 - gap) / 55)));
      this.$('.gap').textContent = `Avalanche ${Math.max(0, Math.floor(gap))} m`;
      this.$('.gap').classList.toggle('close', gap < 15);
      if (gap <= 0) return this.finish('avalanche');
    }
    this.$('.time').textContent = fmt(this.t + this.misses * PENALTY);
    this.$('.gate').textContent = `Gate ${Math.min(this.gi, gates.length - 1)}/${gates.length - 1}`;
    // the ghost of your best (and your own run, recorded at 10 Hz)
    this.recT += dt;
    if (this.recT >= 0.1) {
      this.recT = 0;
      this.record.push([Math.round(this.t * 100) / 100, +r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2), +r.heading.toFixed(3)]);
    }
    this.updateGhost(dt);
    return null;
  }

  updateGhost(dt) {
    const s = this.ghostData?.samples;
    if (!s?.length || !this.ghost) return;
    const g = this.ghost.root;
    if (this.t > s[s.length - 1][0]) {
      g.visible = false;
      return;
    }
    while (this.ghostCursor < s.length - 1 && s[this.ghostCursor][0] < this.t) this.ghostCursor++;
    const b = s[this.ghostCursor];
    const a = s[this.ghostCursor - 1] ?? b;
    const k = b[0] > a[0] ? Math.min(1, Math.max(0, (this.t - a[0]) / (b[0] - a[0]))) : 1;
    g.visible = true;
    g.position.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k);
    g.rotation.set(0, a[4] + (b[4] - a[4]) * k - Math.PI / 2, 0);
    this.ghost.mixer.update(dt);
  }

  // the run's over: done (crossed the line), avalanche (caught) or quit
  finish(reason) {
    this.state = 'over';
    sound.rumble(0);
    const timeMs = Math.round((this.t + this.misses * PENALTY) * 1000);
    const result = { course: this.course, mode: this.mode, reason, timeMs, splits: this.splits, misses: this.misses, medal: reason === 'done' ? medalFor(this.course, timeMs / 1000) : null };
    if (reason === 'done') {
      sound.play('win');
      const best = this.best;
      result.prevBest = best?.timeMs ?? null;
      result.newBest = !best || timeMs < best.timeMs;
      if (result.newBest) {
        store(`ft.best.${this.course}`, { timeMs, splits: this.splits });
        if (this.record.length > 10) store(`ft.ghost.${this.course}`, { samples: this.record });
      }
    } else if (reason === 'avalanche') {
      sound.play('crash');
      this.player.to('hit', { once: true, fade: 0.05 });
    }
    if (this.ghost) this.ghost.root.visible = false;
    this.done = result;
    return result;
  }

  // the card: resolves 'again' (back to the top for another go) or 'back'
  async showResults(result, verdict, note = '') {
    const c = COURSES[result.course];
    const title = result.reason === 'done' ? (result.medal ? `${result.medal}!` : 'Finished!') : result.reason === 'avalanche' ? 'Caught by the avalanche!' : 'Run abandoned';
    const rows = [];
    if (result.reason === 'done') {
      rows.push(['Time', fmt(result.timeMs / 1000), 'score']);
      if (result.misses) rows.push(['Missed gates', `${result.misses} (+${result.misses * PENALTY} s)`]);
      rows.push(['Your best', result.newBest ? (result.prevBest ? `New! (was ${fmt(result.prevBest / 1000)})` : 'New!') : fmt(result.prevBest / 1000), result.newBest ? 'best' : '']);
      rows.push(['Medal', result.medal ?? `None yet (gold is ${fmt(c.par)})`]);
      if (verdict?.reward) rows.push(['Earned', `+${verdict.reward} Flakes${verdict.first ? ' (first run today: double!)' : ''}`, 'earn']);
      if (verdict?.rank) rows.push(['Rank today', `#${verdict.rank}`]);
    } else rows.push(['Course', c.name]);
    const cheer = result.reason === 'done' ? `Congratulations! ${fmt(result.timeMs / 1000)}${result.newBest && result.prevBest ? ', a new best' : ''}${result.medal ? `. ${result.medal}` : ''}${verdict?.reward ? `. +${verdict.reward} Flakes` : ''}. ` : '';
    const pick = await openPanel(this.$('.dash-panel'), title, rows, cheer + note, [
      ['again', 'Ride up again', { primary: true, hotkey: ['Enter', 'Space'] }],
      ['back', 'Done', { hotkey: ['Escape'] }],
    ]);
    return pick;
  }

  // off the board: back on your feet
  stop() {
    this.active = false;
    this.state = 'off';
    this.ride.stop();
    this.el.style.display = 'none';
    this.avalanche.visible = false;
    sound.rumble(0);
    if (this.gearMesh) this.player?.root.remove(this.gearMesh);
    this.gearMesh = null;
    if (this.ghost) this.ghost.root.visible = false;
    if (this.player) {
      this.player.root.rotation.set(0, this.player.root.rotation.y, 0, 'XYZ');
      this.player.to('idle', { fade: 0.2 });
    }
  }
}

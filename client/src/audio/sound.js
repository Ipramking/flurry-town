// Flurry Town sound: an original lo-fi loop made in code (no samples, no licences) and small synthesized effects.
// Music: electric-piano jazz chords (two-operator FM), a soft bass, swung lo-fi drums, a music-box melody and vinyl
// crackle, rendered once offline into loops. Day and night have their own arrangement and crossfade with the sky.
// Browsers only allow sound after a click or key press, so everything waits for the first gesture.
const BPM = 78;
const BEAT = 60 / BPM;
const BARS = 8;

const midi = (n) => 440 * 2 ** ((n - 69) / 12);
function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// chord voicings (MIDI notes) per bar, two bars each
const SONGS = {
  day: {
    chords: [
      [43, 59, 62, 66, 69], // Gmaj9
      [42, 57, 61, 64, 69], // F#m7
      [40, 55, 59, 62, 66], // Em9
      [45, 55, 59, 61, 66], // A13
    ],
    scale: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    seed: 11,
  },
  night: {
    chords: [
      [41, 57, 60, 64, 67], // Fmaj7(9)
      [40, 55, 59, 62, 67], // Em7
      [38, 57, 60, 64, 65], // Dm9
      [36, 52, 55, 59, 62], // Cmaj9
    ],
    scale: [60, 62, 64, 67, 69, 72, 74, 76, 79],
    seed: 23,
  },
};

function noiseBuffer(ctx, seconds = 1) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// ---------------------------------------------------------------- instruments (work in any (Offline)AudioContext)
function ep(ctx, out, t, note, dur, vel = 0.18) {
  // electric piano: FM bell attack that mellows, a little tremolo
  const f = midi(note);
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const modGain = ctx.createGain();
  const amp = ctx.createGain();
  car.frequency.value = f;
  mod.frequency.value = f;
  modGain.gain.setValueAtTime(f * 1.6, t);
  modGain.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.5);
  mod.connect(modGain).connect(car.frequency);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(vel, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(vel * 0.45, t + 0.6);
  amp.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  car.connect(amp).connect(out);
  car.start(t);
  mod.start(t);
  car.stop(t + dur + 0.05);
  mod.stop(t + dur + 0.05);
}

function bass(ctx, out, t, note, dur, vel = 0.32) {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = midi(note);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.03);
  g.gain.exponentialRampToValueAtTime(vel * 0.5, t + dur * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function kick(ctx, out, t, vel = 0.55) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(115, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  g.gain.setValueAtTime(vel, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.4);
}

function snare(ctx, out, noise, t, vel = 0.22) {
  const n = ctx.createBufferSource();
  n.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1900;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vel, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  n.connect(bp).connect(g).connect(out);
  n.start(t);
  n.stop(t + 0.2);
  const o = ctx.createOscillator();
  o.frequency.value = 190;
  const og = ctx.createGain();
  og.gain.setValueAtTime(vel * 0.5, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.12);
}

function hat(ctx, out, noise, t, vel = 0.05) {
  const n = ctx.createBufferSource();
  n.buffer = noise;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vel, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  n.connect(hp).connect(g).connect(out);
  n.start(t);
  n.stop(t + 0.06);
}

function bell(ctx, out, t, note, vel = 0.06) {
  // music box: bright sine with an octave partial, quick decay
  for (const [mult, v] of [[1, 1], [2, 0.25], [3.01, 0.08]]) {
    const o = ctx.createOscillator();
    o.frequency.value = midi(note) * mult;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel * v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 1.4 / mult);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1.5);
  }
}

// render one 8-bar loop offline
async function renderSong(name, sampleRate = 44100) {
  const song = SONGS[name];
  const len = BARS * 4 * BEAT;
  const ctx = new OfflineAudioContext(2, Math.ceil(len * sampleRate), sampleRate);
  const r = rng(song.seed);
  const noise = noiseBuffer(ctx, 1);
  // lo-fi master: a little saturation and a dark low-pass
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6);
  }
  shaper.curve = curve;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = name === 'night' ? 2400 : 3200;
  const master = ctx.createGain();
  master.gain.value = 0.85;
  shaper.connect(lp).connect(master).connect(ctx.destination);
  const keys = ctx.createGain();
  keys.gain.value = 1;
  keys.connect(shaper);
  const drums = ctx.createGain();
  drums.gain.value = name === 'night' ? 0.7 : 1;
  drums.connect(shaper);
  const swing = (beat, eighth) => (beat + (eighth ? 0.58 : 0)) * BEAT;
  for (let bar = 0; bar < BARS; bar++) {
    const chord = song.chords[Math.floor(bar / 2) % song.chords.length];
    const t0 = bar * 4 * BEAT;
    // chords: on 1, and a soft push on the "and" of 2 every other bar
    for (const n of chord.slice(1)) ep(ctx, keys, t0 + r() * 0.02, n, 3.6 * BEAT, 0.07 + r() * 0.02);
    if (bar % 2) for (const n of chord.slice(2)) ep(ctx, keys, t0 + swing(1, 1), n, 1.6 * BEAT, 0.045);
    // bass: root on 1, a passing note on the "and" of 3
    bass(ctx, keys, t0, chord[0], 1.7 * BEAT);
    bass(ctx, keys, t0 + swing(2, 1), chord[0] + (r() < 0.5 ? 7 : 12), 1.2 * BEAT, 0.22);
    // drums: kick 1 and the "and" of 3, snare 2 and 4, swung hats
    kick(ctx, drums, t0);
    kick(ctx, drums, t0 + swing(2, 1), 0.38);
    snare(ctx, drums, noise, t0 + BEAT, 0.2);
    snare(ctx, drums, noise, t0 + 3 * BEAT, 0.22);
    for (let b = 0; b < 4; b++) for (const e of [0, 1]) hat(ctx, drums, noise, t0 + swing(b, e), e ? 0.03 : 0.045);
    // music box: a few notes from the scale, sparser at night
    const notes = name === 'night' ? 2 : 3;
    for (let k = 0; k < notes; k++) if (r() < 0.75) bell(ctx, keys, t0 + Math.floor(r() * 8) * 0.5 * BEAT, song.scale[Math.floor(r() * song.scale.length)], 0.05);
  }
  // vinyl: hiss and the odd crackle
  const hiss = ctx.createBufferSource();
  hiss.buffer = noiseBuffer(ctx, len);
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 4000;
  hp.Q.value = 0.4;
  const hg = ctx.createGain();
  hg.gain.value = 0.012;
  hiss.connect(hp).connect(hg).connect(master);
  hiss.start(0);
  const crackle = ctx.createBuffer(1, Math.ceil(len * sampleRate), sampleRate);
  const cd = crackle.getChannelData(0);
  for (let i = 0; i < cd.length; i++) if (Math.random() < 0.00012) cd[i] = (Math.random() * 2 - 1) * 0.5;
  const cs = ctx.createBufferSource();
  cs.buffer = crackle;
  cs.connect(master);
  cs.start(0);
  return ctx.startRendering();
}

// ---------------------------------------------------------------- the player
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = (() => {
      try {
        return localStorage.getItem('ft.muted') === '1';
      } catch {
        return false;
      }
    })();
    this.musicVol = 0.5;
    this.sfxVol = 0.7;
    this.night = 0;
    const start = () => this.start();
    addEventListener('pointerdown', start, { once: true });
    addEventListener('keydown', start, { once: true });
  }

  async start() {
    if (this.ctx) return;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(c.destination);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = this.musicVol;
    this.music.connect(this.master);
    this.noise = noiseBuffer(c, 1.5);
    // Render the arrangement the sky needs now, start it, then render the other one quietly in the background.
    // 22 kHz is plenty: the lo-fi filter cuts everything above 3 kHz anyway, and it halves the work.
    const first = this.night > 0.5 ? 'night' : 'day';
    const second = first === 'day' ? 'night' : 'day';
    try {
      this.loops = {};
      this.addLoop(first, await renderSong(first, 22050));
      this.setNight(this.night, 0.01);
      setTimeout(async () => {
        try {
          this.addLoop(second, await renderSong(second, 22050));
          this.setNight(this.night, 1.5);
        } catch (e) {
          console.warn('second music loop off:', e);
        }
      }, 8000);
    } catch (e) {
      console.warn('music off:', e);
    }
  }

  // loops share one clock (bar-aligned), so day and night can crossfade in time
  addLoop(name, buf) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = c.createGain();
    g.gain.value = 0;
    src.connect(g).connect(this.music);
    if (this.loopStart === undefined) this.loopStart = c.currentTime + 0.1;
    const len = buf.duration;
    const offset = (c.currentTime + 0.1 - this.loopStart) % len;
    src.start(c.currentTime + 0.1, offset);
    this.loops[name] = g;
  }

  get on() {
    return !!this.ctx && !this.muted;
  }

  // where the music is: beats since the song began (lane N5: the Frost Cup times its elements to them)
  beats() {
    if (this.ctx && this.loopStart !== undefined) return (this.ctx.currentTime - this.loopStart) / BEAT;
    return performance.now() / 1000 / BEAT;
  }

  // the settings sliders (0..1 each)
  setVolumes(music, sfx) {
    this.musicVol = Math.max(0, Math.min(1, Number(music)));
    this.sfxVol = Math.max(0, Math.min(1, Number(sfx)));
    if (!this.ctx) return;
    this.music?.gain.setTargetAtTime(this.musicVol, this.ctx.currentTime, 0.05);
    this.sfx?.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('ft.muted', this.muted ? '1' : '0');
    } catch {
      /* not critical */
    }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  // 0 = day arrangement, 1 = night arrangement (crossfades slowly with the sky)
  setNight(k, tc = 2) {
    this.night = k;
    if (!this.loops) return;
    const t = this.ctx.currentTime;
    // until both loops exist, the one we have plays at full volume
    const both = this.loops.day && this.loops.night;
    this.loops.day?.gain.setTargetAtTime(both ? Math.cos((k * Math.PI) / 2) : 1, t, tc);
    this.loops.night?.gain.setTargetAtTime(both ? Math.sin((k * Math.PI) / 2) : 1, t, tc);
  }

  // duck the music under a mini-game, or bring it back
  musicLevel(v, tc = 0.6) {
    if (this.music) this.music.gain.setTargetAtTime(this.musicVol * v, this.ctx.currentTime, tc);
  }

  // a howling wind loop for blizzards (k = 0..1)
  wind(k) {
    if (!this.ctx) return;
    const c = this.ctx;
    if (!this.windGain) {
      const n = c.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 420;
      f.Q.value = 1.4;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.18;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain).connect(f.frequency);
      this.windGain = c.createGain();
      this.windGain.gain.value = 0;
      n.connect(f).connect(this.windGain).connect(this.sfx);
      n.start();
      lfo.start();
    }
    this.windGain.gain.setTargetAtTime(k * 0.22, c.currentTime, 0.8);
  }

  // the avalanche behind you (Avalanche Dash): a deep roar, k 0..1 as it closes in
  rumble(k) {
    if (!this.ctx) return;
    const c = this.ctx;
    if (!this.rumbleGain) {
      const n = c.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 160;
      f.Q.value = 0.9;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.7;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 40;
      lfo.connect(lfoGain).connect(f.frequency);
      this.rumbleGain = c.createGain();
      this.rumbleGain.gain.value = 0;
      n.connect(f).connect(this.rumbleGain).connect(this.sfx);
      n.start();
      lfo.start();
    }
    this.rumbleGain.gain.setTargetAtTime(Math.max(0, Math.min(1, k)) * 0.7, c.currentTime, 0.25);
  }

  // ---- effects
  tone(freq, dur, { type = 'sine', vol = 0.2, at = 0, glide = 0, attack = 0.005 } = {}) {
    if (!this.on) return;
    const c = this.ctx;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  hiss(dur, { freq = 2000, q = 0.8, vol = 0.15, type = 'bandpass', at = 0, sweep = 0 } = {}) {
    if (!this.on) return;
    const c = this.ctx;
    const t = c.currentTime + at;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(f).connect(g).connect(this.sfx);
    n.start(t, Math.random() * 0.5);
    n.stop(t + dur + 0.02);
  }

  play(name, k = 1) {
    if (!this.on) return;
    switch (name) {
      case 'step': // a soft crunch in the snow
        this.hiss(0.09, { freq: 900 + Math.random() * 500, q: 1.2, vol: 0.05 * k });
        break;
      case 'flake':
        this.tone(1568, 0.25, { vol: 0.09 });
        this.tone(2093, 0.4, { vol: 0.07, at: 0.07 });
        break;
      case 'jump':
        this.hiss(0.18, { freq: 600, sweep: 3, vol: 0.06 });
        break;
      case 'land':
        this.hiss(0.14, { freq: 500, q: 0.7, vol: 0.09 });
        break;
      case 'skid': // a handbrake slide: a hiss of snow off the back
        this.hiss(0.45, { freq: 1700, q: 0.7, vol: 0.08, sweep: 0.45 });
        break;
      case 'poof': // a vehicle breaking down: a pop, a clatter of bits, a hiss of steam
        this.tone(140, 0.25, { type: 'square', vol: 0.12, glide: 0.4 });
        this.hiss(0.6, { freq: 900, q: 0.6, vol: 0.12, sweep: 0.3 });
        for (let i = 0; i < 4; i++) this.tone(500 + Math.random() * 700, 0.06, { type: 'triangle', vol: 0.05, at: 0.15 + i * 0.09 });
        break;
      case 'crackle': // a campfire: little pops and snaps (k: how big and how close)
        this.hiss(0.02 + Math.random() * 0.03, { freq: 2600 + Math.random() * 3200, q: 2.2, vol: 0.14 * k });
        if (Math.random() < 0.3) this.hiss(0.05, { freq: 500 + Math.random() * 500, q: 1.4, vol: 0.07 * k, at: 0.02 });
        break;
      case 'sizzle': // a marshmallow catching fire
        this.hiss(0.9, { freq: 5200, q: 0.6, vol: 0.06, type: 'highpass', sweep: 0.6 });
        break;
      case 'munch':
        this.hiss(0.07, { freq: 750, q: 1, vol: 0.09 });
        this.hiss(0.07, { freq: 620, q: 1, vol: 0.09, at: 0.16 });
        break;
      case 'throw':
        this.hiss(0.22, { freq: 1200, sweep: 0.4, q: 1, vol: 0.08 });
        break;
      case 'hit': // snowball thud
        this.tone(140, 0.16, { vol: 0.25, glide: 0.5 });
        this.hiss(0.2, { freq: 700, q: 0.6, vol: 0.14 });
        break;
      case 'talk':
        this.tone(660 + Math.random() * 120, 0.06, { type: 'triangle', vol: 0.05 });
        break;
      case 'ui':
        this.tone(880, 0.07, { type: 'triangle', vol: 0.06 });
        break;
      case 'quest': // a little fanfare
        [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', vol: 0.08, at: i * 0.09 }));
        break;
      case 'buy': // shop bells
        [1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.5, { vol: 0.07, at: i * 0.07 }));
        break;
      case 'beep':
        this.tone(660, 0.14, { type: 'square', vol: 0.05 });
        break;
      case 'go':
        this.tone(990, 0.35, { type: 'square', vol: 0.06 });
        break;
      case 'heart': // a heartbeat: it's right behind you
        this.tone(58, 0.12, { vol: 0.35 * k, glide: 0.2 });
        this.tone(52, 0.14, { vol: 0.28 * k, glide: 0.2, at: 0.18 });
        break;
      case 'whoosh': // diving onto your belly
        this.hiss(0.35, { freq: 900, sweep: 1.8, q: 0.7, vol: 0.16 });
        break;
      case 'away': // breaking away from the avalanche
        this.tone(523, 0.12, { vol: 0.12 });
        this.tone(784, 0.18, { vol: 0.12, at: 0.1 });
        break;
      case 'crash':
        this.tone(90, 0.4, { vol: 0.3, glide: 0.5 });
        this.hiss(0.5, { freq: 1500, sweep: 0.3, q: 0.5, vol: 0.2 });
        break;
      case 'shove':
        this.hiss(0.25, { freq: 400, sweep: 3, q: 0.8, vol: 0.12 });
        break;
      case 'horn': // a snowmobile's two-note toot
        this.tone(415, 0.16, { type: 'square', vol: 0.07 * k });
        this.tone(330, 0.22, { type: 'square', vol: 0.07 * k, at: 0.17 });
        break;
      case 'bump':
        this.tone(110, 0.18, { vol: 0.22 * k, glide: 0.6 });
        break;
      case 'splash':
        this.hiss(0.7, { freq: 900, sweep: 0.35, q: 0.4, vol: 0.25 });
        this.tone(220, 0.25, { vol: 0.1, glide: 0.4, at: 0.02 });
        break;
      case 'event': // a shimmering sting for world events
        [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone(f, 0.9, { vol: 0.05, at: i * 0.06 }));
        break;
      case 'win':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', vol: 0.08, at: i * 0.1 }));
        break;
      default:
        break;
    }
  }
}

export const sound = new Sound();

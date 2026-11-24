// ArenaRoom: one Durable Object per arena match. The server is the referee: it runs the physics at 20 Hz from
// everyone's stick and buttons, fills empty spots with townsfolk bots, and pays out at the end.
// Two games share the room loop (lobby -> countdown -> fight -> over -> lobby again):
//   Ice Sumo (room "sumo-N", shared/sumo.js): last yeti on a melting floe wins.
//   Snowball Showdown (room "snowball-N", shared/snowball.js): two teams, three hits freeze, first to 12 wins.
// Protocol (JSON), client -> server: hello{token?,name,fur,acc}
//   in{mx,mz,s,b} for sumo (s = shove pressed, b = brace held)
//   in{mx,mz,ax,az,s,r} for snowball (a = aim direction, s = throw pressed, r = scoop held)
// server -> client: welcome lobby roster phase st(state) ev over bal
import { DurableObject } from 'cloudflare:workers';
import { readToken } from './auth.js';
import * as Sumo from '../../shared/sumo.js';
import * as Brawl from '../../shared/brawl.js';
import * as Snow from '../../shared/snowball.js';
import { allowedLook } from '../../shared/cosmetics.js';

const HZ = 20;
const DT = 1 / HZ;
const LOBBY_S = 7;
const COUNT_S = 3;
const OVER_S = 7;
const PRESS_MS = 150;
const BOTS = [
  ['Frosty', 'e8761c'],
  ['Mochi', '8657da'],
  ['Pebble', '1da78c'],
  ['Juniper', 'e58bd3'],
  ['Sleet', '38bdf8'],
  ['Biscuit', 'f4c84a'],
  ['Sir Flake', 'eef3fa'],
  ['Coco', '5c6c88'],
];
const r2 = (v) => Math.round(v * 100) / 100;
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);

// each game: how to set a round up, read input, step, describe the state, and say who won
const MODES = {
  sumo: {
    min: Sumo.SUMO.MIN_FIGHTERS,
    max: Sumo.SUMO.MAX_PLAYERS,
    pay: [15, 8, 4], // 1st, 2nd, 3rd
    create(roster) {
      const w = Sumo.newWorld();
      roster.forEach((f, i) => w.yetis.push(Sumo.makeYeti(f.id, i, roster.length)));
      return w;
    },
    idle: () => ({ mx: 0, mz: 0, shove: false, brace: false }),
    read(inp, m) {
      inp.mx = Math.max(-1, Math.min(1, Number(m.mx) || 0));
      inp.mz = Math.max(-1, Math.min(1, Number(m.mz) || 0));
      inp.brace = !!m.b;
      if (m.s) {
        inp.shove = true;
        inp.pressAt = Date.now();
      }
    },
    consume: (inp) => (inp.shove = false),
    alive: (y) => !y.out,
    step: (w, inputs) => Sumo.step(w, inputs, DT),
    bot: (w, y) => Sumo.botInput(w, y),
    state: (w) => ({ t2: r2(w.t), R: r2(w.R), y: w.yetis.map((q) => [q.id, r2(q.x), r2(q.z), r2(q.vx), r2(q.vz), r2(q.ry), (q.shoveT > 0 ? 1 : 0) | (q.brace ? 2 : 0) | (q.out ? 4 : 0) | (q.hitT > 0 ? 8 : 0)]) }),
    done: (w) => w.yetis.filter((y) => !y.out).length <= 1,
    // places: the last one standing first, then whoever fell last
    places(w) {
      const order = [...w.yetis].sort((a, b) => (a.out === b.out ? (b.outAt ?? 0) - (a.outAt ?? 0) : a.out ? 1 : -1));
      const winner = w.yetis.find((y) => !y.out) ?? null;
      return { winner: winner?.id ?? null, order: order.map((y, i) => ({ id: y.id, place: i + 1, win: !!winner && i === 0 })) };
    },
  },
  // Ice Brawl (lane N7, room "brawl-N", shared/brawl.js): Ice Sumo with the Belly Slide, the Spin and power-ups, on
  // a circle of rink ice. in{mx,mz,s,b,c,p}: s = shove pressed, b = brace held, c = Belly Slide wind-up held, p = spin
  brawl: {
    min: Brawl.BRAWL.MIN_FIGHTERS,
    max: Brawl.BRAWL.MAX_PLAYERS,
    pay: [15, 8, 4], // 1st, 2nd, 3rd
    create(roster) {
      const w = Brawl.newWorld((Date.now() % 100000) + 1);
      roster.forEach((f, i) => w.yetis.push(Brawl.makeYeti(f.id, i, roster.length)));
      return w;
    },
    idle: () => ({ mx: 0, mz: 0, shove: false, brace: false, charge: false, spin: false }),
    read(inp, m) {
      inp.mx = Math.max(-1, Math.min(1, Number(m.mx) || 0));
      inp.mz = Math.max(-1, Math.min(1, Number(m.mz) || 0));
      inp.brace = !!m.b;
      inp.charge = !!m.c;
      if (m.s) {
        inp.shove = true;
        inp.pressAt = Date.now();
      }
      if (m.p) inp.spin = true;
    },
    consume: (inp) => {
      inp.shove = false;
      inp.spin = false;
    },
    alive: (y) => !y.out,
    step: (w, inputs) => Brawl.step(w, inputs, DT),
    bot: (w, y) => Brawl.botInput(w, y),
    // y: [id, x, z, vx, vz, ry, flags (1 shove, 2 brace, 4 out, 8 hit, 16 slide, 32 spin, 64 frozen, 128 winding up), power]
    state: (w) => ({
      t2: r2(w.t),
      R: r2(w.R),
      y: w.yetis.map((q) => [q.id, r2(q.x), r2(q.z), r2(q.vx), r2(q.vz), r2(q.ry), (q.shoveT > 0 ? 1 : 0) | (q.brace ? 2 : 0) | (q.out ? 4 : 0) | (q.hitT > 0 ? 8 : 0) | (q.slideT > 0 ? 16 : 0) | (q.spinT > 0 ? 32 : 0) | (q.frozenT > 0 ? 64 : 0) | (q.charge > 0 ? 128 : 0), q.power ?? 0]),
      pw: w.powers.map((p) => [p.id, p.kind, r2(p.x), r2(p.z)]),
    }),
    done: (w) => w.yetis.filter((y) => !y.out).length <= 1,
    places(w) {
      const order = [...w.yetis].sort((a, b) => (a.out === b.out ? (b.outAt ?? 0) - (a.outAt ?? 0) : a.out ? 1 : -1));
      const winner = w.yetis.find((y) => !y.out) ?? null;
      return { winner: winner?.id ?? null, order: order.map((y, i) => ({ id: y.id, place: i + 1, win: !!winner && i === 0 })) };
    },
  },
  snowball: {
    min: Snow.SNOW.MIN_FIGHTERS,
    max: Snow.SNOW.MAX_PLAYERS,
    pay: [15], // everyone on the winning team; MVP gets a bonus
    create(roster) {
      const w = Snow.newWorld();
      const slots = [0, 0];
      roster.forEach((f, i) => {
        const team = i % 2;
        f.team = team;
        w.yetis.push(Snow.makeYeti(f.id, team, slots[team]++));
      });
      return w;
    },
    idle: () => ({ mx: 0, mz: 0, ax: 0, az: 0, throw: false, scoop: false }),
    read(inp, m) {
      inp.mx = Math.max(-1, Math.min(1, Number(m.mx) || 0));
      inp.mz = Math.max(-1, Math.min(1, Number(m.mz) || 0));
      inp.ax = Math.max(-1, Math.min(1, Number(m.ax) || 0));
      inp.az = Math.max(-1, Math.min(1, Number(m.az) || 0));
      inp.scoop = !!m.r;
      if (m.s) {
        inp.throw = true;
        inp.pressAt = Date.now();
        inp.view = Number.isFinite(Number(m.v)) ? Number(m.v) : undefined; // the round time on their screen
      }
    },
    consume: (inp) => {
      inp.throw = false;
      inp.view = undefined;
    },
    alive: () => true,
    step: (w, inputs) => Snow.step(w, inputs, DT),
    bot: (w, y) => Snow.botInput(w, y),
    state: (w) => ({
      t2: r2(w.t),
      score: w.score,
      y: w.yetis.map((q) => [q.id, r2(q.x), r2(q.z), r2(q.vx), r2(q.vz), r2(q.ry), (q.frozen > 0 ? 1 : 0) | (q.hitT > 0 ? 2 : 0) | (q.scooping ? 4 : 0), q.hp, q.ammo, q.team]),
      b: w.balls.map((b) => [b.id, r2(b.x), r2(b.y), r2(b.z)]),
    }),
    done: (w) => w.over,
    places(w) {
      const [b, o] = w.score;
      const win = b === o ? null : b > o ? 0 : 1;
      const order = [...w.yetis].sort((x, y) => (x.team === win ? -1 : 0) - (y.team === win ? -1 : 0) || (y.freezes ?? 0) - (x.freezes ?? 0));
      return { winner: win, order: order.map((y) => ({ id: y.id, place: win === null ? 1 : y.team === win ? 1 : 2, win: y.team === win, team: y.team, freezes: y.freezes ?? 0 })) };
    },
  },
};

export class ArenaRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = 'sumo-1';
    this.mode = MODES.sumo;
    this.players = new Map(); // id -> { id, ws, name, fur, acc, guest, addr, input }
    this.nextId = 1;
    this.phase = 'idle';
    this.phaseEnds = 0;
    this.world = null;
    this.fighters = new Map(); // id -> { id, name, fur, acc, bot, addr, guest, team? }
    this.timer = null;
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a?.id) {
        if (a.room) this.setRoom(a.room);
        this.players.set(a.id, { ...a, ws, input: this.mode.idle() });
        this.nextId = Math.max(this.nextId, a.id + 1);
      }
    }
    if (this.players.size) this.toLobby();
  }

  setRoom(room) {
    this.room = room;
    this.modeName = room.startsWith('snowball') ? 'snowball' : room.startsWith('brawl') ? 'brawl' : 'sumo';
    this.mode = MODES[this.modeName];
  }

  ledger() {
    return this.env.LEDGER.get(this.env.LEDGER.idFromName('main'));
  }

  async fetch(req) {
    this.setRoom(req.headers.get('x-room') ?? this.room);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  send(ws, m) {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* closing */
    }
  }

  broadcast(m) {
    const s = JSON.stringify(m);
    for (const p of this.players.values()) {
      try {
        p.ws.send(s);
      } catch {
        /* closing */
      }
    }
  }

  status() {
    this.ledger().arenaStatus(this.room, this.players.size, this.phase === 'lobby' || this.phase === 'idle').catch(() => {});
  }

  // ---- round loop
  setPhase(phase, seconds) {
    this.phase = phase;
    this.phaseEnds = Date.now() + seconds * 1000;
    this.broadcast({ t: 'phase', phase, in: seconds });
    this.status();
  }

  toLobby() {
    this.world = null;
    this.fighters.clear();
    this.setPhase('lobby', LOBBY_S);
    // wake twice per step: the world itself advances by real time in fixed steps (see tick)
    if (!this.timer) this.timer = setInterval(() => this.tick(), 500 / HZ);
  }

  startCountdown() {
    // everyone here fights; townsfolk bots fill up to the minimum
    const humans = [...this.players.values()].slice(0, this.mode.max);
    const roster = humans.map((p) => ({ id: p.id, name: p.name, fur: p.fur, acc: p.acc, bot: false, addr: p.addr, guest: p.guest }));
    const need = Math.max(0, this.mode.min - roster.length);
    const bots = [...BOTS].sort(() => Math.random() - 0.5).slice(0, need);
    bots.forEach(([name, fur], i) => roster.push({ id: 900 + i, name, fur, acc: [], bot: true }));
    this.world = this.mode.create(roster);
    this.fighters.clear();
    for (const f of roster) this.fighters.set(f.id, f);
    for (const p of this.players.values()) p.input = this.mode.idle();
    this.broadcast({ t: 'roster', mode: this.modeName, fighters: roster.map(({ id, name, fur, acc, bot, team }) => ({ id, name, fur, acc, bot, team })) });
    this.setPhase('countdown', COUNT_S);
    this.sendState();
  }

  tick() {
    const now = Date.now();
    if (!this.players.size) {
      clearInterval(this.timer);
      this.timer = null;
      this.phase = 'idle';
      this.status();
      return;
    }
    if (this.phase === 'lobby' && (now >= this.phaseEnds || this.players.size >= this.mode.max)) return this.startCountdown();
    if (this.phase === 'countdown' && now >= this.phaseEnds) this.setPhase('fight', 0);
    if (this.phase === 'over' && now >= this.phaseEnds) return this.toLobby();
    if (this.phase !== 'fight') {
      this.lastStep = now;
      this.acc = 0;
      return;
    }
    // Step the world by real elapsed time, in fixed DT steps. Timers can fire late or coarsely (Windows rounds a
    // 50 ms interval up to 62.5 ms), and a fixed step per wake-up would run the round slow and pull every
    // client's predicted yeti backwards.
    const STEP_MS = 1000 / HZ;
    this.acc = Math.min(4 * STEP_MS, (this.acc ?? 0) + (now - (this.lastStep ?? now)));
    this.lastStep = now;
    if (this.acc < STEP_MS) return;
    while (this.acc >= STEP_MS) {
      this.acc -= STEP_MS;
      const inputs = new Map();
      for (const y of this.world.yetis) {
        if (!this.mode.alive(y)) continue;
        const f = this.fighters.get(y.id);
        if (f?.bot) inputs.set(y.id, this.mode.bot(this.world, y));
        else {
          const p = this.players.get(y.id);
          inputs.set(y.id, { ...(p?.input ?? this.mode.idle()) });
        }
      }
      const events = this.mode.step(this.world, inputs);
      // a shove or a throw is one press: used up once it happens, or after PRESS_MS if it can't (cooldown, frozen).
      // Holding it that long means a press that lands a hair early (timer jitter) still happens, as the player saw.
      for (const p of this.players.values()) {
        const at = p.input?.pressAt;
        if (!at) continue;
        if (now - at > PRESS_MS || events.some((e) => (e.k === 'throw' || e.k === 'shove') && e.id === p.id)) {
          this.mode.consume(p.input);
          p.input.pressAt = 0;
        }
      }
      for (const e of events) {
        if (e.k === 'freeze' && e.by) {
          const by = this.world.yetis.find((y) => y.id === e.by);
          if (by) by.freezes = (by.freezes ?? 0) + 1;
        }
        if (e.k !== 'shove') this.broadcast({ t: 'ev', ...e });
      }
      if (this.mode.done(this.world)) {
        this.sendState();
        return this.finish();
      }
    }
    this.sendState();
  }

  sendState() {
    this.broadcast({ t: 'st', ...this.mode.state(this.world) });
  }

  async finish() {
    this.phase = 'over';
    this.phaseEnds = Date.now() + OVER_S * 1000;
    const { winner, order } = this.mode.places(this.world);
    const sumo = this.modeName === 'sumo' || this.modeName === 'brawl'; // last one standing (and the rest by when they fell)
    const mvp = sumo ? null : order.reduce((a, o) => (o.freezes > (a?.freezes ?? 0) ? o : a), null);
    const places = [];
    for (const [i, o] of order.entries()) {
      const f = this.fighters.get(o.id);
      let reward = 0;
      const due = sumo ? (winner !== null || i > 0 ? this.mode.pay[i] ?? 0 : 0) : o.win ? this.mode.pay[0] + (mvp?.id === o.id ? 5 : 0) : mvp?.id === o.id ? 5 : 0;
      if (f && !f.bot && !f.guest && f.addr && due > 0) {
        try {
          const r = await this.ledger().earn(f.addr, f.name, due, this.modeName);
          reward = r.added;
          const won = [];
          if (o.win) won.push(...((await this.ledger().addWin(f.addr, f.name, this.modeName)) ?? []));
          if (mvp?.id === o.id) won.push(await this.ledger().award(f.addr, f.name, `mvp:${this.modeName}`));
          const p = this.players.get(f.id);
          if (p) {
            this.send(p.ws, { t: 'bal', n: r.flakes });
            for (const tr of won.filter(Boolean)) this.send(p.ws, { t: 'trophy', ...tr });
          }
        } catch {
          reward = 0;
        }
      }
      places.push([o.id, o.place, reward]);
    }
    this.broadcast({ t: 'over', winner, places, in: OVER_S, score: this.world.score ?? null, mvp: mvp?.id ?? null });
    this.status();
  }

  // ---- sockets
  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.t === 'hello') return this.hello(ws, m);
    const id = ws.deserializeAttachment()?.id;
    const p = id ? this.players.get(id) : null;
    if (!p) return;
    if (m.t === 'in') this.mode.read(p.input, m);
  }

  async hello(ws, m) {
    if (ws.deserializeAttachment()?.id) return;
    const auth = await readToken(this.env.TOKEN_SECRET, m.token);
    let owned = new Set();
    if (auth) {
      try {
        owned = new Set(await this.ledger().owned(auth.addr));
      } catch {
        owned = new Set();
      }
    }
    const look = allowedLook(m.fur, m.acc, owned);
    const id = this.nextId++;
    const p = {
      id,
      name: auth ? cleanName(m.name) || `${auth.addr.slice(0, 6)}…${auth.addr.slice(-4)}` : `Guest-${String(id).padStart(3, '0')}`,
      guest: !auth,
      addr: auth?.addr ?? null,
      fur: look.fur,
      acc: look.acc,
      ws,
      input: this.mode.idle(),
    };
    this.players.set(id, p);
    ws.serializeAttachment({ id, name: p.name, guest: p.guest, addr: p.addr, fur: p.fur, acc: p.acc, room: this.room });
    if (this.phase === 'idle') this.toLobby();
    const fighters = [...this.fighters.values()].map(({ id: fid, name, fur, acc, bot, team }) => ({ id: fid, name, fur, acc, bot, team }));
    this.send(ws, { t: 'welcome', id, mode: this.modeName, you: { name: p.name, guest: p.guest }, phase: this.phase, in: Math.max(0, (this.phaseEnds - Date.now()) / 1000), fighters, waiting: this.players.size });
    this.broadcast({ t: 'lobby', waiting: this.players.size });
    this.status();
  }

  async webSocketClose(ws) {
    this.drop(ws);
  }

  async webSocketError(ws) {
    this.drop(ws);
  }

  drop(ws) {
    const id = ws.deserializeAttachment()?.id;
    if (!id || !this.players.has(id)) return;
    this.players.delete(id);
    // someone who leaves mid-fight just stops (a bot-less body: easy points)
    this.broadcast({ t: 'lobby', waiting: this.players.size });
    this.status();
  }
}

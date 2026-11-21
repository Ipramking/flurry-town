// ArenaRoom: one Durable Object per arena (Ice Sumo). The server is the referee: it runs the physics at 20 Hz from
// everyone's stick and buttons, fills empty spots with townsfolk bots, and pays out at the end.
// Round loop: lobby (players gather) -> countdown -> fight -> over (results) -> lobby again.
// Protocol (JSON), client -> server: hello{token?,name,fur,acc} in{mx,mz,s,b} (s = shove pressed, b = brace held)
// server -> client: welcome join leave phase st(state) ev over
import { DurableObject } from 'cloudflare:workers';
import { readToken } from './auth.js';
import { SUMO, newWorld, makeYeti, step, botInput } from '../../shared/sumo.js';
import { allowedLook } from '../../shared/cosmetics.js';

const HZ = 20;
const DT = 1 / HZ;
const LOBBY_S = 7;
const COUNT_S = 3;
const OVER_S = 7;
const BOTS = [
  ['Frosty', 'e8761c'],
  ['Mochi', '8657da'],
  ['Pebble', '1da78c'],
  ['Juniper', 'e58bd3'],
  ['Sleet', '38bdf8'],
  ['Biscuit', 'f4c84a'],
];
const PAY = [15, 8, 4]; // Flakes for 1st, 2nd, 3rd (signed-in players; daily cap applies)
const r2 = (v) => Math.round(v * 100) / 100;
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 18);

export class ArenaRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.room = 'sumo-1';
    this.players = new Map(); // id -> { id, ws, name, fur, acc, guest, addr, input }
    this.nextId = 1;
    this.phase = 'idle';
    this.phaseEnds = 0;
    this.world = null;
    this.fighters = new Map(); // id -> { id, name, fur, acc, bot, addr, guest }
    this.timer = null;
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a?.id) {
        this.players.set(a.id, { ...a, ws, input: { mx: 0, mz: 0, shove: false, brace: false } });
        this.nextId = Math.max(this.nextId, a.id + 1);
      }
    }
    if (this.players.size) this.toLobby();
  }

  ledger() {
    return this.env.LEDGER.get(this.env.LEDGER.idFromName('main'));
  }

  async fetch(req) {
    this.room = req.headers.get('x-room') ?? this.room;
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
    if (!this.timer) this.timer = setInterval(() => this.tick(), 1000 / HZ);
  }

  startCountdown() {
    // everyone here fights; bots fill up to the minimum
    const humans = [...this.players.values()].slice(0, SUMO.MAX_PLAYERS);
    const roster = humans.map((p) => ({ id: p.id, name: p.name, fur: p.fur, acc: p.acc, bot: false, addr: p.addr, guest: p.guest }));
    const need = Math.max(0, SUMO.MIN_FIGHTERS - roster.length);
    const bots = [...BOTS].sort(() => Math.random() - 0.5).slice(0, need);
    bots.forEach(([name, fur], i) => roster.push({ id: 900 + i, name, fur, acc: [], bot: true }));
    this.world = newWorld();
    this.fighters.clear();
    roster.forEach((f, i) => {
      this.fighters.set(f.id, f);
      this.world.yetis.push(makeYeti(f.id, i, roster.length));
    });
    this.broadcast({ t: 'roster', fighters: roster.map(({ id, name, fur, acc, bot }) => ({ id, name, fur, acc, bot })) });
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
    if (this.phase === 'lobby' && (now >= this.phaseEnds || this.players.size >= SUMO.MAX_PLAYERS)) return this.startCountdown();
    if (this.phase === 'countdown' && now >= this.phaseEnds) this.setPhase('fight', 0);
    if (this.phase === 'over' && now >= this.phaseEnds) return this.toLobby();
    if (this.phase !== 'fight') return;
    const inputs = new Map();
    for (const y of this.world.yetis) {
      if (y.out) continue;
      const f = this.fighters.get(y.id);
      if (f?.bot) inputs.set(y.id, botInput(this.world, y));
      else {
        const p = this.players.get(y.id);
        const inp = p?.input ?? { mx: 0, mz: 0, shove: false, brace: false };
        inputs.set(y.id, { ...inp });
        if (p) p.input.shove = false; // a shove is one press
      }
    }
    const events = step(this.world, inputs, DT);
    for (const e of events) if (e.k !== 'shove') this.broadcast({ t: 'ev', ...e });
    this.sendState();
    const alive = this.world.yetis.filter((y) => !y.out);
    if (alive.length <= 1) this.finish(alive[0] ?? null);
  }

  sendState() {
    const y = this.world.yetis.map((q) => [q.id, r2(q.x), r2(q.z), r2(q.vx), r2(q.vz), r2(q.ry), (q.shoveT > 0 ? 1 : 0) | (q.brace ? 2 : 0) | (q.out ? 4 : 0) | (q.hitT > 0 ? 8 : 0)]);
    this.broadcast({ t: 'st', t2: r2(this.world.t), R: r2(this.world.R), y });
  }

  async finish(winner) {
    this.phase = 'over';
    this.phaseEnds = Date.now() + OVER_S * 1000;
    // places: the winner first, then whoever fell last
    const order = [...this.world.yetis].sort((a, b) => (a.out === b.out ? (b.outAt ?? 0) - (a.outAt ?? 0) : a.out ? 1 : -1));
    const places = [];
    for (const [i, y] of order.entries()) {
      const f = this.fighters.get(y.id);
      let reward = 0;
      if (f && !f.bot && !f.guest && f.addr && i < PAY.length && (winner || i > 0)) {
        try {
          const r = await this.ledger().earn(f.addr, f.name, PAY[i], 'sumo');
          reward = r.added;
          if (i === 0 && winner) await this.ledger().addWin(f.addr, f.name, 'sumo');
          const p = this.players.get(f.id);
          if (p) this.send(p.ws, { t: 'bal', n: r.flakes });
        } catch {
          reward = 0;
        }
      }
      places.push([y.id, i + 1, reward]);
    }
    this.broadcast({ t: 'over', winner: winner?.id ?? null, places, in: OVER_S });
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
    if (m.t === 'in') {
      const mx = Math.max(-1, Math.min(1, Number(m.mx) || 0));
      const mz = Math.max(-1, Math.min(1, Number(m.mz) || 0));
      p.input.mx = mx;
      p.input.mz = mz;
      p.input.brace = !!m.b;
      if (m.s) p.input.shove = true;
    }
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
      input: { mx: 0, mz: 0, shove: false, brace: false },
    };
    this.players.set(id, p);
    ws.serializeAttachment({ id, name: p.name, guest: p.guest, addr: p.addr, fur: p.fur, acc: p.acc });
    if (this.phase === 'idle') this.toLobby();
    const fighters = [...this.fighters.values()].map(({ id: fid, name, fur, acc, bot }) => ({ id: fid, name, fur, acc, bot }));
    this.send(ws, { t: 'welcome', id, you: { name: p.name, guest: p.guest }, phase: this.phase, in: Math.max(0, (this.phaseEnds - Date.now()) / 1000), fighters, waiting: this.players.size });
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
    // someone who leaves mid-fight just stops pushing (and will probably fall in)
    this.broadcast({ t: 'lobby', waiting: this.players.size });
    this.status();
  }
}

// TownRoom: one Durable Object per town room. WebSockets (hibernation API), 10 Hz state broadcast,
// bots that walk the town, collectible Flakes with server-side checks, chat, looks.
// Protocol (JSON), client -> server: hello{token?,name,fur,acc} move{x,z,ry,a} chat{text} collect{id} look{fur,acc}
// server -> client: welcome join leave s(state) chat look f(flake) bal board
import { DurableObject } from 'cloudflare:workers';
import { readToken } from './auth.js';
import { WAYPOINTS, EDGES, FLAKE_SPOTS, BOT_NAMES, FURS, ACCS, EMOTES, ANIMS, WALK_RADIUS } from './townmap.js';

const TICK_MS = 100;
const ACTIVE_FLAKES = 18;
const BOT_SPEED = 1.8;
const MAX_SPEED = 9; // m/s, generous: running is 4.6
const COLLECT_RANGE = 2.6;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const r2 = (v) => Math.round(v * 100) / 100;
const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 80);

export class TownRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.players = new Map(); // id -> player (ws attached in memory)
    this.bots = [];
    this.flakes = new Map(); // id -> {x, z}
    this.pending = []; // [{at, }] respawn timers
    this.nextId = 1;
    this.nextFlake = 1;
    this.room = 'town-1';
    this.timer = null;
    this.lastBoard = '';
    this.boardAt = 0;
    for (const ws of ctx.getWebSockets()) {
      const p = ws.deserializeAttachment();
      if (p?.id) {
        this.players.set(p.id, { ...p, ws, lastMove: Date.now() });
        this.nextId = Math.max(this.nextId, p.id + 1);
      }
    }
    if (this.players.size) this.startWorld();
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

  // ---- world: bots + flakes run only while someone is connected
  startWorld() {
    if (!this.bots.length) {
      BOT_NAMES.forEach((name, i) => {
        const node = (i * 3) % WAYPOINTS.length;
        const [x, z] = WAYPOINTS[node];
        this.bots.push({ id: 1000 + i, name, bot: true, fur: FURS[(i + 1) % FURS.length], acc: i % 2 ? [ACCS[i % ACCS.length]] : [], x, z, ry: 0, a: 'idle', node, target: pick(EDGES[node]), wait: rand(0, 3), waitAnim: 'idle' });
      });
    }
    if (!this.flakes.size) {
      const spots = [...FLAKE_SPOTS].sort(() => Math.random() - 0.5).slice(0, ACTIVE_FLAKES);
      for (const [x, z] of spots) this.flakes.set(this.nextFlake++, { x, z });
    }
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stopWorldIfEmpty() {
    if (this.players.size === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tick() {
    const dt = TICK_MS / 1000;
    for (const b of this.bots) this.stepBot(b, dt);
    const now = Date.now();
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i] <= now) {
        this.pending.splice(i, 1);
        this.spawnFlake();
      }
    }
    const p = [];
    for (const q of this.players.values()) p.push([q.id, r2(q.x), r2(q.z), r2(q.ry), q.a]);
    for (const b of this.bots) p.push([b.id, r2(b.x), r2(b.z), r2(b.ry), b.a]);
    this.broadcast({ t: 's', p });
    if (now - this.boardAt > 8000) {
      this.boardAt = now;
      this.pushBoard();
    }
  }

  stepBot(b, dt) {
    if (b.wait > 0) {
      b.wait -= dt;
      b.a = b.waitAnim;
      return;
    }
    const [tx, tz] = WAYPOINTS[b.target];
    const dx = tx - b.x;
    const dz = tz - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15) {
      b.node = b.target;
      b.target = pick(EDGES[b.node]);
      b.wait = rand(0.5, 5);
      b.waitAnim = Math.random() < 0.35 ? pick(EMOTES) : 'idle';
      return;
    }
    const step = Math.min(d, BOT_SPEED * dt);
    b.x += (dx / d) * step;
    b.z += (dz / d) * step;
    b.ry = Math.atan2(dx, dz);
    b.a = 'walk';
  }

  spawnFlake() {
    const taken = [...this.flakes.values()];
    const free = FLAKE_SPOTS.filter(([x, z]) => !taken.some((f) => f.x === x && f.z === z));
    const [x, z] = pick(free.length ? free : FLAKE_SPOTS);
    const id = this.nextFlake++;
    this.flakes.set(id, { x, z });
    this.broadcast({ t: 'f', id, x, z, on: 1 });
  }

  async pushBoard() {
    try {
      const [rows, dash, race] = await Promise.all([this.ledger().top(5), this.ledger().topRuns('dash', 5), this.ledger().topRuns('race', 5)]);
      const key = JSON.stringify([rows, dash, race]);
      if (key !== this.lastBoard) {
        this.lastBoard = key;
        this.broadcast({ t: 'board', rows, dash, race });
      }
    } catch {
      /* ledger busy: next time */
    }
  }

  // ---- sockets
  send(ws, m) {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* socket closing */
    }
  }

  broadcast(m, except = null) {
    const s = JSON.stringify(m);
    for (const p of this.players.values()) {
      if (p.ws !== except) {
        try {
          p.ws.send(s);
        } catch {
          /* closing */
        }
      }
    }
  }

  byWs(ws) {
    const id = ws.deserializeAttachment()?.id;
    return id ? this.players.get(id) : null;
  }

  look(p) {
    return { id: p.id, name: p.name, fur: p.fur, acc: p.acc, bot: !!p.bot, guest: !!p.guest };
  }

  async webSocketMessage(ws, raw) {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.t === 'hello') return this.hello(ws, m);
    const p = this.byWs(ws);
    if (!p) return;
    if (m.t === 'move') {
      const x = Number(m.x);
      const z = Number(m.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const now = Date.now();
      const dist = Math.hypot(x - p.x, z - p.z);
      const dtm = Math.max(0.05, (now - p.lastMove) / 1000);
      if (dist / dtm > MAX_SPEED && dist > 1.5) return; // teleport/speed hack: ignore
      const r = Math.hypot(x, z);
      const k = r > WALK_RADIUS + 1 ? (WALK_RADIUS + 1) / r : 1;
      p.x = x * k;
      p.z = z * k;
      p.ry = Number(m.ry) || 0;
      p.a = ANIMS.has(m.a) ? m.a : 'idle';
      p.lastMove = now;
    } else if (m.t === 'chat') {
      const text = cleanText(m.text);
      if (text && Date.now() - (p.lastChat ?? 0) > 700) {
        p.lastChat = Date.now();
        this.broadcast({ t: 'chat', id: p.id, text });
      }
    } else if (m.t === 'look') {
      p.fur = FURS.includes(m.fur) ? m.fur : p.fur;
      p.acc = (Array.isArray(m.acc) ? m.acc : []).filter((a) => ACCS.includes(a)).slice(0, 2);
      ws.serializeAttachment(this.attachment(p));
      this.broadcast({ t: 'look', id: p.id, fur: p.fur, acc: p.acc });
    } else if (m.t === 'collect') {
      await this.collect(ws, p, Number(m.id));
    }
  }

  attachment(p) {
    return { id: p.id, name: p.name, guest: p.guest, addr: p.addr, fur: p.fur, acc: p.acc, x: p.x, z: p.z, ry: p.ry, a: p.a, flakes: p.flakes };
  }

  async hello(ws, m) {
    if (this.byWs(ws)) return;
    const auth = await readToken(this.env.TOKEN_SECRET, m.token);
    const id = this.nextId++;
    const guest = !auth;
    const p = {
      id,
      name: guest ? `Guest-${String(id).padStart(3, '0')}` : cleanText(m.name).slice(0, 18) || `${auth.addr.slice(0, 6)}…${auth.addr.slice(-4)}`,
      guest,
      addr: auth?.addr ?? null,
      fur: FURS.includes(m.fur) ? m.fur : FURS[0],
      acc: (Array.isArray(m.acc) ? m.acc : []).filter((a) => ACCS.includes(a)).slice(0, 2),
      x: 0,
      z: 7,
      ry: Math.PI,
      a: 'idle',
      flakes: 0,
      ws,
      lastMove: Date.now(),
    };
    this.players.set(id, p);
    ws.serializeAttachment(this.attachment(p));
    this.startWorld();
    let balance = 0;
    if (!guest) {
      try {
        balance = (await this.ledger().balance(p.addr)).flakes;
      } catch {
        balance = 0;
      }
    }
    this.send(ws, {
      t: 'welcome',
      id,
      you: { name: p.name, guest },
      players: [...this.players.values()].filter((q) => q.id !== id).map((q) => this.look(q)).concat(this.bots.map((b) => this.look(b))),
      flakes: [...this.flakes].map(([fid, f]) => [fid, f.x, f.z]),
      balance,
      room: this.room,
    });
    this.broadcast({ t: 'join', ...this.look(p) }, ws);
    this.ledger().roomCount(this.room, this.players.size).catch(() => {});
    this.pushBoard();
  }

  async collect(ws, p, id) {
    const f = this.flakes.get(id);
    if (!f) return;
    if (Math.hypot(f.x - p.x, f.z - p.z) > COLLECT_RANGE) return; // must actually be there
    this.flakes.delete(id);
    this.broadcast({ t: 'f', id, on: 0, by: p.id });
    this.pending.push(Date.now() + rand(25000, 50000));
    if (p.guest) {
      p.flakes += 1;
      this.send(ws, { t: 'bal', n: p.flakes, guest: true });
    } else {
      try {
        const r = await this.ledger().earn(p.addr, p.name, 1, 'town');
        this.send(ws, { t: 'bal', n: r.flakes, today: r.today, capped: r.capped });
      } catch {
        this.send(ws, { t: 'bal', error: 'ledger busy' });
      }
    }
  }

  async webSocketClose(ws) {
    this.drop(ws);
  }

  async webSocketError(ws) {
    this.drop(ws);
  }

  drop(ws) {
    const p = this.byWs(ws);
    if (!p) return;
    this.players.delete(p.id);
    this.broadcast({ t: 'leave', id: p.id });
    this.ledger().roomCount(this.room, this.players.size).catch(() => {});
    this.stopWorldIfEmpty();
  }
}

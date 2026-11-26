// TownRoom: one Durable Object per town room. WebSockets (hibernation API), 10 Hz state broadcast,
// townsfolk (yeti NPCs that wander, snowmen at their posts), collectible Flakes with server-side checks, chat, looks,
// and the NPC layer: talk, jobs, help and hurt, with standing in the Ledger and long memories in Engram.
// Protocol (JSON), client -> server: hello{token?,name,fur,acc} move{x,z,ry,a} chat{text} collect{id} look{fur,acc}
//   talk{npc} choose{npc,c} take{id} throw{ry} fix{npc}
// server -> client: welcome join leave s(state) chat look f(flake) bal board
//   npc{npc,name,line,choices,mood} quest{...} item{id,kind,x,z,on} na{id,a}(snowman anim) hit{by,id} fix{npc,k}
import { DurableObject } from 'cloudflare:workers';
import { readToken } from './auth.js';
import { WAYPOINTS, EDGES, STATIC_OBSTACLES, FURS, ACCS, EMOTES, ANIMS, WALK_RADIUS } from './townmap.js';
import {
  NPCS, NPC, TALK_RANGE, TAKE_RANGE, greeting, gossip, jobFor, offerLine, askLine, whereIs, progressLine, readyLine, doneLine,
  REBUILT_LINES, GIFT_LINES, line, memoryText, digestText, relationship,
} from './npcs.js';
import { NpcMemory } from './memory.js';
import { flavour } from './voice.js';
import { allowedLook } from '../../shared/cosmetics.js';
import { eventsAt, phaseAt, cleanZone } from '../../shared/events.js';
import { weatherAt } from '../../shared/weather.js';
import { plan as dayPlan, OPEN, ORGS, orgOf, PLACES } from '../../shared/townsfolk.js';
import { relation, orgRelation, discount, goodOf, SHOP_KEEPERS, FRIEND_JOB } from '../../shared/standing.js';
import { BOSSES, SHIFTS } from '../../shared/shifts.js';
import { VILLAGE_R, PLOTS, PLOT_SIZES, SERVICES } from '../../shared/village.js';
import { CampMethods } from './camps.js';
import { VehicleMethods, VEH_HP } from './vehiclehp.js';
import { HealthMethods } from './health.js';
import { BelongingsMethods } from './belongings.js';
import { GlideMethods } from './glide.js';
import { IceMethods } from './ice.js';
import { MissionMethods } from './missions.js';
import { PloughMethods } from './plough.js';
import { FindsMethods } from './finds.js';
import { CombatMethods } from './combat.js';
import { PatrolMethods } from './patrol.js';
import { COOLER } from '../../shared/patrol.js';
import { MISSIONS } from '../../shared/missions.js';
import { GLIDE } from '../../shared/glider.js';
import { HP_MAX } from '../../shared/health.js';
import { seatsOf } from '../../shared/camps.js';
import { FOES, SPAWNS as FOE_SPAWNS, BANDIT_CAMPS, LOOT, WARM_MAX, CLINIC_FEE, BANDIT_PINCH, RESPAWN_MS, SAFE_R } from '../../shared/wilds.js';
import { doorOf } from '../../shared/townsfolk.js';
import { SHOP_SKU } from '../../shared/shop.js';
import { SPAWNS, MOUNT_RANGE, vehicleId } from '../../shared/vehicles.js';
import { ROADS, BOX_OUT } from '../../shared/worldmap.js';
import { LAKE_AT, LAKE_SAFE, nearLake } from '../../shared/lake.js';

// living streets: townsfolk out walking the roads, and a few riding snowmobiles along them
const WALKER_NAMES = ['Holly', 'Wren', 'Flurrie', 'Bram', 'Nix', 'Pip'];
// what a yeti does while it's somewhere (the idle animations it picks between)
const ACTS = {
  work: ['idle', 'idle', 'talk', 'wave', 'warm'],
  lunch: ['idle', 'talk', 'warm'],
  evening: ['idle', 'talk', 'wave', 'cheer', 'dance'],
  owl: ['idle', 'warm', 'idle'],
  out: ['idle', 'warm', 'sit'],
};
// the plaza's benches, two seats each (client/src/game/world.js): where to sit and which way to face
const BENCH_SEATS = [
  ...[0.55, 2.1, 3.7, 5.3].map((a) => [Math.cos(a) * 8.2, Math.sin(a) * 8.2]),
  ...[30, 60, 120, 150, 210, 240, 300, 330].map((d) => [Math.cos((d * Math.PI) / 180) * 21.5, Math.sin((d * Math.PI) / 180) * 21.5]),
].flatMap(([x, z]) => {
  const ry = Math.atan2(-x, -z); // the bench faces the middle; you sit facing the way it faces
  return [-0.55, 0.55].map((o) => ({ x: x + Math.cos(ry) * o + Math.sin(ry) * 0.12, z: z - Math.sin(ry) * o + Math.cos(ry) * 0.12, ry }));
});
const DRIVER_NAMES = ['Rime', 'Gale', 'Skid'];
const ROAD = Object.fromEntries(ROADS.map((r) => [r.id, r]));

const TICK_MS = 100;
const BOT_SPEED = 1.8;
const SNOW_SPEED = 0.7; // snowmen slide slowly
const YETI_R = 0.5; // body radii for bumping
const SNOW_R = 0.6;
const PLAYER_R = 0.45;
const BUMP_LINES = ['Oof!', 'Hey, watch it!', 'Whoa there!', 'Mind the fur!', 'Easy, easy!'];
// how much room something takes up: a parked vehicle, a driver or a rider (their vehicle), a yeti, a snowman, a player
const bodyR = (o) => (o.kind ? (o.kind === 'sled' ? 0.75 : 1.15) : o.driver || o.v ? 1.15 : o.bot ? YETI_R : o.hat !== undefined ? SNOW_R : PLAYER_R);

// turn angle a toward b by at most step (radians)
function turnTo(a, b, step) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-step, Math.min(step, d));
}
// how far each snowman wanders from its post (m): the crier roams the plaza, Coco keeps to her stand
const ROAM = { sirflake: 4, coco: 1.2, bucket: 2, muffin: 3.5 };
const MAX_SPEED = 9; // m/s, generous: running is 4.6
const RIDE_SPEED = 28; // on a snowmobile or a sled (they top out near 24)
const BOARD_SPEED = 37; // on a board or skis down Mount Frosty (they top out at 34: shared/mountain.js)
const BOARDING = new Set(['board', 'grab', 'jump', 'hit']); // what a rider's moves say while boarding
const GLIDE_SPEED = GLIDE.maxSpeed; // gliding off Mount Frosty (lane L4)
const FIX_NEEDED = 3; // seconds of hands-on work to rebuild a snowman (helpers add up)

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const r2 = (v) => Math.round(v * 100) / 100;
const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 80);
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const firstSentence = (s) => (s.match(/^.*?[.!?](\s|$)/)?.[0] ?? s).trim().slice(0, 80);
// the sun's height in a town's time zone (same formula as the client's sky)
const sunUp = (zone = 0) => Math.sin((phaseAt(Date.now(), zone) - 0.25) * Math.PI * 2);
const GHOST_MS = 45000; // no message for this long: they're gone (the client sends a heartbeat every 10 s)
const YETI_MOOD = { happy: 'cheer', wave: 'wave', grumpy: 'talk', talk: 'talk', sad: 'idle' };

// sleeping in your bed: jobs pay this much more (0.2 = 20%) for this long, at most once every so often
const REST_BONUS = 0.2;
const ASK_GAP = 150000; // ms between the townsfolk's asks for help (lane M3)
const REST_FOR = 10 * 60 * 1000;
const REST_EVERY = 20 * 60 * 1000;

// the animations of someone sat on a vehicle (their moves carry the vehicle with them)
const SEATED = new Set(['ride', 'rideidle', 'sled', 'sledidle']);

export class TownRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.players = new Map(); // id -> player (ws attached in memory)
    this.bots = [];
    this.snowmen = [];
    this._bodies = [];
    // snowmobiles and sleds: where each is parked, and who's riding it (0: nobody)
    // the townsfolk's own vehicles, each beside its owner's igloo (shared/vehicles.js FLEET: lane I)
    this.vehicles = new Map(SPAWNS.map((v) => [v.id, { ...v, rider: 0, hp: VEH_HP, lentTo: 0, home: { x: v.x, z: v.z, ry: v.ry } }]));
    ctx.blockConcurrencyWhile(() => this.loadTown()); // the fires and woodpiles as the town last saved them
    this.quests = new Map(); // player id -> active job
    this.guestStanding = new Map(); // `${npc}|${playerId}` -> standing (guests are remembered for the session only)
    this.nextId = 1;
    this.nextItem = 1;
    this.room = 'town-1';
    this.timer = null;
    this.lastBoard = '';
    this.boardAt = 0;
    this.gossipCache = { at: 0, g: null };
    this.ticks = 0;
    this.events = { aurora: false, blizzard: false };
    this.forced = {}; // dev hook: force an event on or off for testing
    this.memory = new NpcMemory(env, { memoryQuota: (d, i) => this.ledger().memoryQuota(d, i) });
    for (const ws of ctx.getWebSockets()) {
      const p = ws.deserializeAttachment();
      if (p?.id) {
        this.players.set(p.id, { ...p, ws, lastMove: Date.now(), lastSeen: Date.now() });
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

  // ---- world: the townsfolk run only while someone is connected (Flakes are earned by work, never picked up)
  startWorld() {
    if (!this.bots.length) {
      const now = Date.now();
      const { hour, storm } = this.clockNow(now);
      NPCS.filter((n) => n.kind === 'yeti').forEach((n, i) => {
        // they start where their day says they should be (indoors if that's where they'd be)
        const want = dayPlan(n.key, hour, storm);
        const [x, z] = want.place.beat ? WAYPOINTS[(i * 7) % WAYPOINTS.length] : [want.place.x + rand(-1, 1), want.place.z + rand(-1, 1)];
        const b = { id: 1000 + i, npc: n.key, name: n.name, bot: true, fur: n.fur ?? FURS[(i + 1) % FURS.length], acc: n.acc ?? (i % 3 === 2 ? [] : [ACCS[i % ACCS.length]]), x, z, ry: want.place.ry ?? 0, a: 'idle', wait: rand(0, 3), waitAnim: 'idle', busyUntil: 0 };
        b.planKey = `${want.place.label}${want.inside ? '+in' : ''}`;
        b.want = want;
        b.arrived = !want.place.beat;
        b.path = [];
        b.pi = 0;
        if (want.place.beat) this.route(b, want.place);
        if (want.inside && want.place.door) {
          b.inside = true;
          b.a = 'inside';
        }
        this.bots.push(b);
      });
    }
    if (!this.walkers) {
      const make = (name, i, driver) => {
        const road = ROADS[(i * 3 + (driver ? 1 : 0)) % ROADS.length];
        const seg = i % (road.pts.length - 1);
        const [x, z] = road.pts[seg];
        return { id: (driver ? 3100 : 3000) + i, name, bot: true, walker: true, driver, fur: FURS[(i + 3) % FURS.length], acc: i % 2 ? [ACCS[(i + 2) % ACCS.length]] : [], x, z, ry: 0, a: 'idle', road: road.id, seg, dir: 1, speed: driver ? rand(8, 11) : rand(1.2, 1.7), side: driver ? road.w / 4 : road.w / 2 + rand(0.6, 1.4), vx: 0, vz: 0, kx: 0, kz: 0 };
      };
      this.walkers = [...WALKER_NAMES.map((n, i) => make(n, i, false)), ...DRIVER_NAMES.map((n, i) => make(n, i, true))];
    }
    if (!this.snowmen.length) {
      NPCS.filter((n) => n.kind === 'snowman').forEach((n, i) => {
        const [x, z, ry] = n.at;
        this.snowmen.push({ id: 2000 + i, npc: n.key, name: n.name, hat: n.hat, scarf: n.scarf, x, z, ry, a: 'idle', down: false, fix: 0, fixers: new Set(), until: 0, then: 'idle', home: [x, z, ry], wait: rand(2, 6), tx: x, tz: z, moving: false });
      });
    }
    this.wildsInit();
    this.campsInit();
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stopWorldIfEmpty() {
    if (this.players.size === 0 && this.timer) {
      this.saveTown();
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tick() {
    const now = Date.now();
    // real elapsed time: timers can fire late or coarsely (Windows turns 100 ms into ~109 ms)
    const dt = Math.min(0.3, (now - (this.lastTick ?? now - TICK_MS)) / 1000);
    this.lastTick = now;
    for (const b of this.bots) this.stepBot(b, dt, now);
    if (now - (this.askAt ?? 0) > 1000) {
      this.askAt = now;
      for (const p of this.players.values()) this.maybeAsk(p, now); // townsfolk asking for help (lane M3)
    }
    this.missionTick(now); // missions (lane F1)
    this.ploughTick(now); // the plough clearing drifts (lane F4)
    this.patrolTick(dt, now); // the Snow Patrol after anyone with heat (lane D)
    for (const w of this.walkers ?? []) this.stepWalker(w, dt, now);
    for (const f of this.foes ?? []) this.stepFoe(f, dt, now);
    this.stepPatients(dt); // (lane F4)
    this.vehicleBumps(now); // anyone on foot in front of a fast vehicle gets knocked aside (lane C)
    this.separate(now);
    for (const s of this.snowmen) {
      if (s.until && now > s.until) {
        s.until = 0;
        this.snowAnim(s, s.down ? 'down' : s.then);
      }
      this.stepSnowman(s, dt, now);
    }
    if (++this.ticks % 20 === 0) this.prefetchMemories();
    if (this.ticks % 10 === 0) this.checkEvents();
    if (this.ticks % 50 === 0) this.sweepGhosts(now);
    if (this.ticks % 10 === 0) {
      this.warmUp();
      this.tickCamps(now);
      this.tickVehicles(now);
      this.tickBelongings(now);
    }
    if (this.ticks % 50 === 0) this.sweepLoot(now);
    const p = [];
    for (const q of this.players.values()) p.push(q.y != null ? [q.id, r2(q.x), r2(q.z), r2(q.ry), q.a, q.g, r2(q.y)] : q.g ? [q.id, r2(q.x), r2(q.z), r2(q.ry), q.a, q.g] : [q.id, r2(q.x), r2(q.z), r2(q.ry), q.a]);
    for (const b of this.bots) p.push([b.id, r2(b.x), r2(b.z), r2(b.ry), b.a]);
    for (const s of this.snowmen) p.push([s.id, r2(s.x), r2(s.z), r2(s.ry), s.moving ? 'slide' : s.a]);
    for (const w of this.walkers ?? []) p.push([w.id, r2(w.x), r2(w.z), r2(w.ry), w.a]);
    for (const f of this.foes ?? []) p.push([f.id, r2(f.x), r2(f.z), r2(f.ry), f.a]);
    for (const u of this.units ?? []) p.push([u.id, r2(u.x), r2(u.z), r2(u.ry), u.a]); // the Snow Patrol (lane D)
    for (const q of this.patients ?? []) p.push([q.id, r2(q.x), r2(q.z), r2(q.ry), q.a]); // a rescue's frozen yeti (lane F4)
    this.broadcast({ t: 's', p });
    if (now - this.boardAt > 8000) {
      this.boardAt = now;
      this.pushBoard();
    }
  }

  // ---- the townsfolk's day (R4): each yeti has a home and a job (shared/townsfolk.js). The shared clock and the
  // weather say where they should be: work, lunch, the plaza in the evening, home at night (in through the door,
  // and out again in the morning), in out of heavy snow; a few night owls stay out. They find their way over the
  // walking network (no dead ends), potter about where they are, sit on the plaza's benches, notice you (a wave, or
  // your name if they know you), and jump out of the way of a snowmobile.
  clockNow(now) {
    if (!this.clockAt || now - this.clockAt > 1000) {
      this.clockAt = now;
      this.clock = this.clockHold ?? { hour: phaseAt(now, this.zone ?? 0) * 24, storm: weatherAt(now, this.zone ?? 0).storm };
    }
    return this.clock;
  }

  // is the straight line from a to b clear of the big things (igloos, the tree, the Lucky Igloo, the board)?
  clearLine(ax, az, bx, bz) {
    const dx = bx - ax;
    const dz = bz - az;
    const L = dx * dx + dz * dz || 1;
    for (const [ox, oz, orr] of STATIC_OBSTACLES) {
      if (orr < 2) continue;
      const t = Math.max(0, Math.min(1, ((ox - ax) * dx + (oz - az) * dz) / L));
      if (Math.hypot(ax + dx * t - ox, az + dz * t - oz) < orr + 0.4) return false;
    }
    return true;
  }

  // the nearest node of the walking network you can walk straight to
  nodeNear(x, z) {
    const order = WAYPOINTS.map((p, i) => [Math.hypot(p[0] - x, p[1] - z), i]).sort((a, b) => a[0] - b[0]);
    for (const [, i] of order) if (this.clearLine(x, z, WAYPOINTS[i][0], WAYPOINTS[i][1])) return i;
    return order[0][1];
  }

  // a route to a place: along the network, then straight to the place
  route(b, place) {
    b.path = [];
    b.pi = 0;
    b.stuck = 0;
    if (place.beat) {
      b.node = this.nodeNear(b.x, b.z);
      b.target = pick(EDGES[b.node]);
      return;
    }
    const dest = [place.x, place.z];
    const outside = Math.hypot(place.x, place.z) > VILLAGE_R - 5 || Math.hypot(b.x, b.z) > VILLAGE_R - 5;
    if (outside || (Math.hypot(place.x - b.x, place.z - b.z) < 14 && this.clearLine(b.x, b.z, place.x, place.z))) {
      b.path = [dest];
      return;
    }
    const s = this.nodeNear(b.x, b.z);
    place.entry ??= this.nodeNear(place.x, place.z);
    // breadth-first over the network
    const prev = new Map([[s, -1]]);
    const queue = [s];
    while (queue.length) {
      const n = queue.shift();
      if (n === place.entry) break;
      for (const m of EDGES[n]) if (!prev.has(m)) prev.set(m, n), queue.push(m);
    }
    const nodes = [];
    for (let n = place.entry; n !== -1 && n !== undefined; n = prev.get(n)) nodes.unshift(n);
    b.path = [...nodes.map((n) => WAYPOINTS[n]), dest];
  }

  // sit on a free bench seat on the plaza (the evening)
  sitDown(b, now) {
    this.seats ??= BENCH_SEATS.map(() => 0);
    const free = BENCH_SEATS.map((s, i) => [Math.hypot(s.x - b.x, s.z - b.z), i]).filter(([d, i]) => d < 30 && this.seats[i] < now).sort((a, c) => a[0] - c[0]);
    if (!free.length) return false;
    const i = free[0][1];
    const until = now + rand(15000, 40000);
    this.seats[i] = until;
    b.bench = { i, until };
    b.potter = [BENCH_SEATS[i].x, BENCH_SEATS[i].z];
    return true;
  }

  // someone's walking by: look at them, and now and then a wave (or their name, if you've talked before)
  notice(b, now, dt) {
    let best = null;
    for (const p of this.players.values()) {
      if (p.a === 'inside') continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < 4.5 && (!best || d < best.d)) best = { p, d };
    }
    if (!best) return;
    const { p } = best;
    if (!b.bench) b.ry = turnTo(b.ry, Math.atan2(p.x - b.x, p.z - b.z), dt * 5);
    b.greet ??= new Map();
    if (now - (b.greet.get(p.id) ?? 0) < 120000) return;
    b.greet.set(p.id, now);
    if (b.met?.has(p.name)) {
      const h = this.clock?.hour ?? 12;
      const hi = h < 5 || h >= 21 ? `Evening, ${p.name}. Late one, eh?` : h < 12 ? `Morning, ${p.name}!` : h < 18 ? `Hi, ${p.name}!` : `Evening, ${p.name}!`;
      this.npcSay(b.npc, hi, 'wave', b.bench ? null : p);
    } else if (Math.random() < 0.5 && !b.bench) {
      b.busyUntil = now + 1500;
      b.busyAnim = 'wave';
    }
  }

  stepBot(b, dt, now, again = false) {
    if (b.follow && !again) return this.followStep(b, dt); // escorting someone on a mission (lane F1)
    b.speed ??= rand(1.35, 1.95);
    b.lane ??= rand(-0.7, 0.7);
    b.vx ??= 0;
    b.vz ??= 0;
    b.kx ??= 0;
    b.kz ??= 0;
    // a knock slides out on the snow
    if (!again && (b.kx || b.kz)) {
      b.x += b.kx * dt;
      b.z += b.kz * dt;
      const f = Math.exp(-dt * 3.5);
      b.kx *= f;
      b.kz *= f;
      if (Math.hypot(b.kx, b.kz) < 0.05) b.kx = b.kz = 0;
    }
    const stop = () => {
      b.vx = 0;
      b.vz = 0;
    };
    // where they should be now
    const { hour, storm } = this.clockNow(now);
    const want = dayPlan(b.npc, hour, storm);
    const key = `${want.place.label}${want.inside ? '+in' : ''}`;
    if (b.planKey !== key) {
      b.planKey = key;
      b.want = want;
      b.arrived = false;
      b.wait = 0;
      b.potter = null;
      if (b.bench) this.standUp(b, now);
      this.route(b, want.place);
    }
    // indoors: stay in (asleep, sheltering, serving), or come out of the door when it's time
    if (b.inside) {
      if ((b.arrived && want.inside) || b.insideUntil > now) {
        b.a = 'inside';
        return stop();
      }
      b.inside = false;
      b.insideUntil = 0;
      b.a = 'idle';
    }
    // in a conversation: stay put and face them (until they say bye, walk off, or 20 s pass)
    if (b.talkUntil > now) {
      const p = [...this.players.values()].find((q) => q.id === b.talkingTo);
      if (!p || Math.hypot(p.x - b.x, p.z - b.z) > TALK_RANGE + 3) b.talkUntil = 0;
      else {
        b.ry = turnTo(b.ry, Math.atan2(p.x - b.x, p.z - b.z), dt * 8);
        if (b.busyUntil <= now && !b.bench) b.a = 'idle';
      }
    }
    if (b.chatWith && (b.chatUntil < now || !this.bots.includes(b.chatWith))) b.chatWith = null;
    if (b.chatWith) {
      b.ry = turnTo(b.ry, Math.atan2(b.chatWith.x - b.x, b.chatWith.z - b.z), dt * 6);
      b.a = 'talk';
      return stop();
    }
    // hit by a snowball, a timid one runs off for a moment (lane G)
    if (b.flee) {
      if (b.flee.until < now) b.flee = null;
      else if (b.busyUntil <= now) return this.fleeStep(b, dt);
    }
    if (b.busyUntil > now) {
      b.a = b.busyAnim; // talking with someone (or reeling from a snowball or a bump)
      return stop();
    }
    if (b.talkUntil > now) return stop();
    // sat on a bench: until it's time to get up (or the evening's over)
    if (b.bench?.sat) {
      if (b.bench.until < now) {
        this.standUp(b, now);
        return stop();
      }
      b.a = 'chair';
      this.notice(b, now, dt);
      return stop();
    }
    let tx;
    let tz;
    let final = true;
    if (want.place.beat) {
      // the Snow Patrol's beat: round and round the rings, now and then a pause to look about
      if (b.wait > 0) {
        b.wait -= dt;
        b.a = b.waitAnim;
        this.notice(b, now, dt);
        return stop();
      }
      if (b.target === undefined) this.route(b, want.place);
      const [wx, wz] = WAYPOINTS[b.target];
      const [px, pz] = WAYPOINTS[b.node];
      let ex = wx - px;
      let ez = wz - pz;
      const el = Math.hypot(ex, ez) || 1;
      ex /= el;
      ez /= el;
      tx = wx + ez * b.lane;
      tz = wz - ex * b.lane;
      if (Math.hypot(tx - b.x, tz - b.z) < 1.1) {
        const prev = b.node;
        b.node = b.target;
        const ahead = EDGES[b.node].filter((n) => n !== prev);
        b.target = pick(ahead.length ? ahead : EDGES[b.node]);
        if (Math.random() < 0.2) {
          b.wait = rand(2, 5);
          b.waitAnim = 'idle';
        }
        return again ? undefined : this.stepBot(b, dt, now, true);
      }
      final = false;
    } else if (!b.arrived) {
      // on the way: leg by leg along the route (keeping to their side of the path), the last leg straight there
      const pt = b.path[b.pi];
      if (!pt) b.arrived = true;
      else {
        const last = b.pi === b.path.length - 1;
        const from = b.pi > 0 ? b.path[b.pi - 1] : [b.x, b.z];
        let ex = pt[0] - from[0];
        let ez = pt[1] - from[1];
        const el = Math.hypot(ex, ez) || 1;
        ex /= el;
        ez /= el;
        tx = pt[0] + (last ? 0 : ez * b.lane);
        tz = pt[1] - (last ? 0 : ex * b.lane);
        final = last;
        const d = Math.hypot(tx - b.x, tz - b.z);
        // stuck (can't get round something): skip this point
        b.stuck = d < (b.lastD ?? Infinity) - 0.05 ? 0 : (b.stuck ?? 0) + dt;
        b.lastD = d;
        if (d < (last ? 0.7 : 1.2) || b.stuck > 5) {
          b.pi++;
          b.lastD = Infinity;
          b.stuck = 0;
          if (b.pi >= b.path.length) b.arrived = true;
          else return again ? undefined : this.stepBot(b, dt, now, true);
        }
      }
      if (b.arrived) {
        b.wait = 0;
        if (want.place.ry !== undefined) b.faceTo = want.place.ry + Math.PI; // facing out from the door (they turn round to it: no snapping)
        return stop();
      }
    } else {
      // there: in through the door if that's the plan, else potter about, sit, chat to whoever's there
      if (want.inside && want.place.door) {
        b.inside = true;
        b.a = 'inside';
        return stop();
      }
      if (b.faceTo !== undefined) {
        b.ry = turnTo(b.ry, b.faceTo, dt * 4);
        if (Math.abs(Math.atan2(Math.sin(b.faceTo - b.ry), Math.cos(b.faceTo - b.ry))) < 0.05) b.faceTo = undefined;
      }
      if (b.wait > 0) {
        b.wait -= dt;
        b.a = b.waitAnim;
        this.notice(b, now, dt);
        return stop();
      }
      if (!b.potter) {
        const r = Math.random();
        if (want.place.door && want.why === 'work' && r < 0.12) {
          // serving inside for a bit
          b.inside = true;
          b.insideUntil = now + rand(10000, 25000);
          b.a = 'inside';
          return stop();
        }
        if ((want.why === 'evening' || want.why === 'lunch') && r < 0.45 && this.sitDown(b, now)) return stop();
        const a = want.place.area ?? 2;
        const ry = want.place.ry;
        if (want.place.door && ry !== undefined) {
          // in front of the door (never back toward the building), a few steps either side
          const out = rand(0.3, a);
          const side = rand(-a, a);
          b.potter = [want.place.x + Math.sin(ry) * out + Math.cos(ry) * side, want.place.z + Math.cos(ry) * out - Math.sin(ry) * side];
        } else b.potter = [want.place.x + rand(-a, a), want.place.z + rand(-a, a)];
      }
      [tx, tz] = b.potter;
      if (Math.hypot(tx - b.x, tz - b.z) < 0.7) {
        if (b.bench) {
          // on the bench: sit facing out over the plaza
          const s = BENCH_SEATS[b.bench.i];
          b.x = s.x;
          b.z = s.z;
          b.ry = s.ry;
          b.bench.sat = true;
          b.busyUntil = now + 550;
          b.busyAnim = 'chairsit';
          return stop();
        }
        b.potter = null;
        b.wait = rand(3, 9);
        b.waitAnim = pick(ACTS[want.why] ?? ACTS.work);
        return stop();
      }
    }
    void final;
    const dx = tx - b.x;
    const dz = tz - b.z;
    const d = Math.hypot(dx, dz) || 1e-4;
    // steering: toward the target, away from bodies and fixed things, and to the right of anyone ahead
    const fx = Math.sin(b.ry);
    const fz = Math.cos(b.ry);
    let ax = (dx / d) * b.speed;
    let az = (dz / d) * b.speed;
    let dodge = false;
    for (const o of this.bodies()) {
      if (o === b) continue;
      const ox = b.x - o.x;
      const oz = b.z - o.z;
      // a snowmobile coming this way: jump out of its path
      if (!o.bot && SEATED.has(o.a)) {
        const vs = Math.hypot(o.vx ?? 0, o.vz ?? 0);
        if (vs > 3) {
          const ux = o.vx / vs;
          const uz = o.vz / vs;
          const ahead = -ox * -ux + -oz * -uz;
          const lat = -ox * uz + oz * ux;
          if (ahead > -1 && ahead < 9 && Math.abs(lat) < 2.6) {
            const s = Math.sign(lat || 1);
            ax += -uz * s * 6;
            az += ux * s * 6;
            dodge = true;
          }
        }
      }
      const od = Math.hypot(ox, oz);
      if (od > 3 || od < 1e-4) continue;
      const room = 1.1 + bodyR(o); // steer clear sooner of something big (a vehicle)
      if (od < room) {
        const w = ((room - od) / room) * 2.2;
        ax += (ox / od) * w;
        az += (oz / od) * w;
      }
      // someone ahead and close to my line: keep right
      const along = -(ox * fx + oz * fz);
      const across = Math.abs(-ox * fz + oz * fx);
      if (along > 0 && along < 3 && across < 1.1) {
        const w = (1 - along / 3) * 1.3;
        ax += -Math.cos(b.ry) * w;
        az += Math.sin(b.ry) * w;
        // two yetis meeting head on: now and then they stop for a chat
        if (o.bot && !o.inside && !o.chatWith && !b.chatWith && along < 1.8 && Math.random() < 0.004 * (dt / 0.1) && !o.talkUntil && !b.talkUntil) {
          const until = now + rand(3000, 6000);
          b.chatWith = o;
          o.chatWith = b;
          b.chatUntil = o.chatUntil = until;
        }
      }
    }
    for (const [sx, sz, sr] of STATIC_OBSTACLES) {
      const ox = b.x - sx;
      const oz = b.z - sz;
      const od = Math.hypot(ox, oz);
      const reach = sr + 0.9;
      if (od < reach && od > 1e-4) {
        const w = ((reach - od) / 0.9) * 2;
        ax += (ox / od) * w;
        az += (oz / od) * w;
      }
    }
    // turn at a limited rate and ease the speed: no snapping round, no instant starts
    const wantDir = Math.atan2(ax, az);
    const turned = turnTo(Math.atan2(b.vx, b.vz) || b.ry, wantDir, dt * (dodge ? 8 : 3.2));
    const cur = Math.hypot(b.vx, b.vz);
    const top = dodge ? b.speed * 2.6 : want.why === 'shelter' ? b.speed * 1.9 : b.speed * 1.15; // a storm: they hurry in
    const slowIn = b.arrived || (!want.place.beat && b.pi === b.path.length - 1) ? Math.min(1, d / 1.5 + 0.35) : 1; // ease into the spot
    const target = Math.min(top, Math.hypot(ax, az)) * (0.85 + 0.15 * Math.sin(now / 1700 + b.id)) * slowIn;
    const sp = cur + (target - cur) * Math.min(1, dt * (dodge ? 8 : 3));
    b.vx = Math.sin(turned) * sp;
    b.vz = Math.cos(turned) * sp;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    if (sp > 0.2) {
      b.ry = turnTo(b.ry, turned, dt * 7);
      b.faceTo = undefined; // (on the move again: no turning to face the door)
    }
    b.a = dodge || sp > 3 ? 'run' : sp > 0.3 ? 'walk' : 'idle';
  }

  // up off a bench
  standUp(b, now) {
    if (!b.bench) return;
    if (this.seats) this.seats[b.bench.i] = 0;
    const sat = b.bench.sat;
    b.bench = null;
    b.potter = null;
    if (sat) {
      b.busyUntil = now + 500;
      b.busyAnim = 'chairup';
    }
  }

  // townsfolk out on the roads: walkers keep to the side of the road, drivers to their lane; both follow it to its
  // end and come back, steer round people, and the drivers slow right down for anyone in front
  stepWalker(w, dt, now) {
    if (w.kx || w.kz) {
      w.x += w.kx * dt;
      w.z += w.kz * dt;
      const f = Math.exp(-dt * 3.5);
      w.kx *= f;
      w.kz *= f;
      if (Math.hypot(w.kx, w.kz) < 0.05) w.kx = w.kz = 0;
    }
    if (w.busyUntil > now) {
      w.a = w.busyAnim;
      w.vx = w.vz = 0;
      return;
    }
    const pts = ROAD[w.road].pts;
    const ti = w.dir > 0 ? w.seg + 1 : w.seg;
    const [ax, az] = pts[w.dir > 0 ? w.seg : w.seg + 1];
    const [bx, bz] = pts[ti];
    let ex = bx - ax;
    let ez = bz - az;
    const el = Math.hypot(ex, ez) || 1;
    ex /= el;
    ez /= el;
    // keep right of the way you're going
    const tx = bx - ez * w.side;
    const tz = bz + ex * w.side;
    const dx = tx - w.x;
    const dz = tz - w.z;
    const d = Math.hypot(dx, dz);
    if (d < (w.driver ? 4 : 1.2)) {
      if (w.dir > 0 && ti === pts.length - 1) w.dir = -1;
      else if (w.dir < 0 && ti === 0) w.dir = 1;
      else w.seg += w.dir;
      return;
    }
    let want = w.speed;
    let ax2 = dx / d;
    let az2 = dz / d;
    const fx = Math.sin(w.ry);
    const fz = Math.cos(w.ry);
    for (const o of this.bodies()) {
      if (o === w) continue;
      const ox = w.x - o.x;
      const oz = w.z - o.z;
      const od = Math.hypot(ox, oz);
      if (od > 9 || od < 1e-4) continue;
      const along = -(ox * fx + oz * fz);
      const across = Math.abs(-ox * fz + oz * fx);
      if (w.driver) {
        if (along > 0 && along < 9 && across < 1.8) want = Math.min(want, Math.max(0, (along - 2.5) * 1.2)); // brake for them
      } else if (od < 1.6) {
        ax2 += (ox / od) * ((1.6 - od) / 1.6) * 2;
        az2 += (oz / od) * ((1.6 - od) / 1.6) * 2;
      }
    }
    const aim = Math.atan2(ax2, az2);
    if (w.driver) {
      const off = Math.atan2(Math.sin(aim - w.ry), Math.cos(aim - w.ry));
      want *= Math.max(0.3, 0.5 + 0.5 * Math.cos(off)); // brake into a sharp turn
    }
    const cur = Math.hypot(w.vx, w.vz);
    const sp = cur + (want - cur) * Math.min(1, dt * (w.driver ? 1.5 : 3));
    // a snowmobile turns only as it moves, about a 5 m circle at a crawl, never on the spot (stopped behind someone, it
    // waits; braking into a sharp turn keeps it crawling round)
    w.ry = turnTo(w.ry, aim, dt * (w.driver ? Math.min(1.1, sp / 5) : 3.2));
    w.vx = Math.sin(w.ry) * sp;
    w.vz = Math.cos(w.ry) * sp;
    w.x += w.vx * dt;
    w.z += w.vz * dt;
    w.a = w.driver ? 'ride' : sp > 0.3 ? 'walk' : 'idle';
  }

  // everyone with a body in the town: yetis, standing snowmen, players
  bodies() {
    const out = this._bodies;
    out.length = 0;
    for (const b of this.bots) if (!b.inside) out.push(b);
    for (const w of this.walkers ?? []) out.push(w);
    for (const s of this.snowmen) if (!s.down) out.push(s);
    for (const p of this.players.values()) if (p.a !== 'inside') out.push(p); // someone in an igloo isn't at its door
    for (const v of this.vehicles.values()) if (!v.rider) out.push(v);
    return out;
  }

  // bodies don't overlap: push townsfolk apart (players move themselves; a player charging in knocks a yeti back)
  separate(now) {
    const all = this.bodies();
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const c = all[j];
        const ra = bodyR(a);
        const rc = bodyR(c);
        const dx = c.x - a.x;
        const dz = c.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = ra + rc;
        if (d >= min) continue;
        const nx = d > 1e-4 ? dx / d : 1;
        const nz = d > 1e-4 ? dz / d : 0;
        const over = min - (d || 0);
        // drivers don't get shoved: like players, they push others aside
        const aNpc = !!(a.bot || a.hat !== undefined) && !a.driver;
        const cNpc = !!(c.bot || c.hat !== undefined) && !c.driver;
        if (!aNpc && !cNpc) continue;
        if (aNpc && cNpc) {
          a.x -= nx * over * 0.5;
          a.z -= nz * over * 0.5;
          c.x += nx * over * 0.5;
          c.z += nz * over * 0.5;
          continue;
        }
        // one of them is a player: only the townsfolk moves
        const npc = aNpc ? a : c;
        const pl = aNpc ? c : a;
        const s = aNpc ? -1 : 1; // direction from the player to the npc
        npc.x += nx * s * over;
        npc.z += nz * s * over;
        const hit = (pl.vx ?? 0) * nx * s + (pl.vz ?? 0) * nz * s; // how fast the player is coming at them
        if (npc.bot && hit > 3 && !(npc.bumpedAt > now - 1500)) {
          npc.bumpedAt = now;
          const knock = Math.min(hit, 7) * 0.8; // a snowmobile knocks harder, but not across town
          npc.kx = nx * s * knock;
          npc.kz = nz * s * knock;
          npc.busyUntil = now + 700;
          npc.busyAnim = 'hit';
          npc.chatWith = null;
          if (Math.random() < 0.5) this.broadcast({ t: 'chat', id: npc.id, text: pick(BUMP_LINES) });
        }
      }
    }
  }

  // snowmen slide about near their posts: pick a spot, glide there, rest a while. Talking holds them (facing you);
  // knocked over, rebuilding or mid-reaction, they stay put.
  stepSnowman(s, dt, now) {
    s.moving = false;
    if (s.down || s.until > now || s.a === 'knocked' || s.a === 'rebuild') return;
    if (s.talkUntil > now) {
      const p = [...this.players.values()].find((q) => q.id === s.talkingTo);
      if (!p || Math.hypot(p.x - s.x, p.z - s.z) > TALK_RANGE + 3) s.talkUntil = 0;
      else {
        s.ry = Math.atan2(p.x - s.x, p.z - s.z);
        return;
      }
    }
    if (s.wait > 0) {
      s.wait -= dt;
      if (s.wait <= 0) {
        const r = ROAM[s.npc] ?? 2;
        const a = rand(0, Math.PI * 2);
        const d = rand(0.3, 1) * r;
        s.tx = s.home[0] + Math.cos(a) * d;
        s.tz = s.home[1] + Math.sin(a) * d;
      }
      return;
    }
    const dx = s.tx - s.x;
    const dz = s.tz - s.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) {
      s.wait = rand(4, 10);
      return;
    }
    let ax = dx / d;
    let az = dz / d;
    for (const o of this.bodies()) {
      if (o === s) continue;
      const ox = s.x - o.x;
      const oz = s.z - o.z;
      const od = Math.hypot(ox, oz);
      if (od < 1.8 && od > 1e-4) {
        ax += (ox / od) * ((1.8 - od) / 1.8) * 2;
        az += (oz / od) * ((1.8 - od) / 1.8) * 2;
      }
    }
    const want = Math.atan2(ax, az);
    s.ry = turnTo(s.ry, want, dt * 2.5);
    const step = Math.min(d, SNOW_SPEED * dt);
    s.x += Math.sin(s.ry) * step;
    s.z += Math.cos(s.ry) * step;
    s.moving = true;
  }

  // ---- world events on the shared clock (shared/events.js): every room agrees without syncing
  checkEvents() {
    const ev = { ...eventsAt(Date.now(), this.zone ?? 0), ...this.forced };
    if (ev.aurora !== this.events.aurora) {
      this.events.aurora = ev.aurora;
      // while the aurora is up, every job in town pays double
      if (ev.aurora) this.npcSay('sirflake', 'Hear ye! Aurora Hour! Every job in town pays double!', 'happy');
      this.broadcast({ t: 'event', name: 'aurora', on: ev.aurora ? 1 : 0 });
    }
    if (ev.blizzard !== this.events.blizzard) {
      this.events.blizzard = ev.blizzard;
      if (!ev.blizzard) this.driftAll(Date.now()); // the roads drift over (lane F4)
      if (ev.blizzard) this.npcSay('sleet', 'Hmph. A blizzard. Of course. Stay near the fires.', 'grumpy');
      this.broadcast({ t: 'event', name: 'blizzard', on: ev.blizzard ? 1 : 0 });
    }
  }

  // dev hook (RPC from /dev/event): force an event on/off, or null to follow the clock again
  // dev hook (RPC from /dev/heat): a player's stars set as given (the Patrol sent to match: lane D's test)
  async forceHeat(id, n, off = false) {
    const p = this.players.get(id);
    if (!p) return { ok: false };
    if (off) p.noHeat = true; // (a test that isn't about the Patrol: none for this player)
    const want = Math.max(0, Math.min(5, n));
    if (want > (p.heat ?? 0)) this.addHeat(p, want - (p.heat ?? 0), 'report', Date.now());
    else this.setHeat(p, want, 'dev');
    return { ok: true, heat: p.heat };
  }

  // dev hook (RPC from /dev/upright): every knocked-over snowman back on its feet (tests tidy up after a scuffle)
  async forceUpright() {
    let n = 0;
    for (const s of this.snowmen) {
      if (!s.down) continue;
      s.down = false;
      s.fix = 0;
      s.fixers = new Set();
      this.snowAnim(s, 'idle', 0, 'idle');
      n++;
    }
    return { ok: true, n };
  }

  // dev hook (RPC from /dev/homes): the plots were all freed in the ledger: forget who lived where
  async forceHomes() {
    this.homes = await this.ledger().homes(this.room ?? 'town-1');
    for (const q of this.players.values()) if (q.ws) this.send(q.ws, { t: 'homes', homes: this.homeRows(q) });
    return { ok: true, homes: this.homes.length };
  }

  // dev hook (RPC from /dev/clock): hold the townsfolk's clock ({ hour, storm }), or null to follow the real one
  async forceClock(c) {
    this.clockHold = c && Number.isFinite(c.hour) ? { hour: c.hour, storm: Math.max(0, Math.min(1, c.storm || 0)) } : null;
    this.clockAt = 0;
    return { ok: true, clock: this.clockHold };
  }

  async forceEvent(name, on) {
    if (on === null) delete this.forced[name];
    else this.forced[name] = !!on;
    this.startWorld();
    this.checkEvents();
    return { ...this.events };
  }

  // walking up to an NPC fetches what it remembers about you from Engram, so the hello can quote its diary
  prefetchMemories() {
    if (!this.memory.live) return;
    let budget = 2;
    for (const p of this.players.values()) {
      if (p.guest) continue;
      for (const e of [...this.bots, ...this.snowmen]) {
        if (budget <= 0) return;
        if (Math.hypot(e.x - p.x, e.z - p.z) > 10) continue;
        const name = NPC[e.npc].name;
        if (this.memory.cached(name, p.name) || this.memory.inflight.has(`${name}|${p.name}`)) continue;
        budget--;
        this.ctx.waitUntil(this.memory.recall(name, p.name));
      }
    }
  }

  snowAnim(s, a, ms = 0, then = 'idle') {
    if (s.a !== a) {
      s.a = a;
      this.broadcast({ t: 'na', id: s.id, a });
    }
    s.until = ms ? Date.now() + ms : 0;
    s.then = then;
  }

  async pushBoard() {
    try {
      const [rows, dash, race, sumo, snowball, champion] = await Promise.all([this.ledger().top(5), this.ledger().topRuns('dash', 5), this.ledger().topRuns('race', 5), this.ledger().topRuns('sumo', 5), this.ledger().topRuns('snowball', 5), this.ledger().champion()]);
      const key = JSON.stringify([rows, dash, race, sumo, snowball, champion]);
      if (key !== this.lastBoard) {
        this.lastBoard = key;
        this.broadcast({ t: 'board', rows, dash, race, sumo, snowball, champion });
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
    const o = { id: p.id, name: p.name, fur: p.fur, acc: p.acc, bot: !!p.bot, guest: !!p.guest };
    if (p.tool && p.tool !== 'snowball') o.tool = p.tool; // (what they're holding: lane G)
    if (p.heat > 0) o.heat = p.heat; // (their stars: lane D)
    if (p.npc) {
      o.npc = p.npc;
      o.role = NPC[p.npc].role;
    }
    return o;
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
    p.lastSeen = Date.now(); // any message (moves, or a heartbeat every 10 s) says they're still here
    if (m.t === 'move') {
      const x = Number(m.x);
      const z = Number(m.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const now = Date.now();
      if (p.netUntil > now) return; // netted: going nowhere (lane D)
      if (p.coolerUntil > now && Math.hypot(x - COOLER.x, z - COOLER.z) > COOLER.r + 0.6) return; // in the Cooler
      const dist = Math.hypot(x - p.x, z - p.z);
      const dtm = Math.max(0.05, (now - p.lastMove) / 1000);
      const gliding = !!p.glide && m.a === 'glide';
      const onFish = !!p.fish && Date.now() - p.fish.at < 150000; // riding the ski fish home (lane Q4)
      const limit = p.v || onFish ? RIDE_SPEED : gliding ? GLIDE_SPEED : BOARDING.has(m.a) ? BOARD_SPEED : MAX_SPEED;
      if (dist / dtm > limit && dist > 1.5) return; // teleport/speed hack: ignore
      const r = Math.hypot(x, z);
      const edge = Math.max(Math.abs(x), Math.abs(z)); // the end of the world: the endless ice's box (lane Q)
      const k = edge > BOX_OUT + 4 ? (BOX_OUT + 4) / edge : 1;
      p.vx = (x * k - p.x) / dtm;
      p.vz = (z * k - p.z) / dtm;
      p.x = x * k;
      p.z = z * k;
      p.ry = Number(m.ry) || 0;
      p.a = ANIMS.has(m.a) ? m.a : 'idle';
      p.g = BOARDING.has(p.a) && (m.g === 'board' || m.g === 'skis') ? m.g : gliding ? 'glider' : onFish && m.g === 'fish' ? 'fish' : null; // on the slopes: a board or skis (others see it)
      p.y = gliding && Number.isFinite(Number(m.y)) ? Number(m.y) : null; // in the air (others see you up there)
      if (p.glide) this.glideMove(p, gliding);
      const ride = p.v && this.vehicles.get(p.v);
      if (ride && SEATED.has(p.a)) Object.assign(ride, { x: p.x, z: p.z, ry: p.ry }); // it goes where its rider goes (not while they climb on or off)
      if (ride) this.rampMove(p, now); // over a stunt ramp (lane F5)
      p.lastMove = now;
    } else if (m.t === 'mount') {
      // hop on a free vehicle you're standing by
      const v = this.vehicles.get(Number(m.id));
      if (!v || v.rider || p.v || Math.hypot(v.x - p.x, v.z - p.z) > MOUNT_RANGE + 1.5) return;
      if (v.owner && v.owner !== p.id) return this.send(ws, { t: 'toast', text: `That's ${v.ownerName}'s ${v.kind}.` });
      if (v.npc && v.lentTo !== p.id) return this.send(ws, { t: 'toast', text: `That's ${v.npcName}'s ${v.kind}. Ask ${v.npcName} if you can borrow it.` });
      v.rider = p.id;
      p.v = v.id;
      this.broadcast({ t: 'veh', id: v.id, rider: p.id, x: r2(v.x), z: r2(v.z), ry: r2(v.ry) });
    } else if (m.t === 'dismount') {
      this.dismount(p, m);
    } else if (m.t === 'vehhit') {
      this.vehHit(ws, p, m);
    } else if (m.t === 'icejump') {
      this.iceJump(p, m);
    } else if (m.t === 'fish') {
      this.fishRide(p, m);
    } else if (m.t === 'launch') {
      this.launchGlide(ws, p);
    } else if (m.t === 'land') {
      this.landGlide(ws, p, m);
    } else if (m.t === 'bring') {
      this.bringRide(ws, p, String(m.kind));
    } else if (m.t === 'fall') {
      this.fall(p, Number(m.h));
    } else if (m.t === 'counter') {
      await this.counter(ws, p, m);
    } else if (m.t === 'camp') {
      this.camp(ws, p, m);
    } else if (m.t === 'shove') {
      this.shove(p, Number(m.ry));
    } else if (m.t === 'search') {
      await this.search(ws, p, m.id);
    } else if (m.t === 'buyHome') {
      await this.buyHome(ws, p, Number(m.id));
    } else if (m.t === 'paint') {
      this.repaint(p, String(m.color));
    } else if (m.t === 'rest') {
      // a night in your own bed (the inn's, for now): rested, so jobs pay a little more for a while
      const now = Date.now();
      if (p.a === 'inside') {
        // a sleep mends you, and warms you right through
        p.hp = HP_MAX;
        p.warmth = WARM_MAX;
        this.hpMsg(p);
        this.send(ws, { t: 'warmth', w: WARM_MAX });
      }
      if (p.a === 'inside' && now - (p.restAt ?? 0) > REST_EVERY) {
        p.restAt = now;
        p.restedUntil = now + REST_FOR;
        this.send(ws, { t: 'rested', bonus: REST_BONUS, mins: REST_FOR / 60000 });
      } else this.send(ws, { t: 'rested', bonus: 0, mins: 0 });
    } else if (m.t === 'horn') {
      // a snowmobile's horn: everyone nearby hears it (at most a few a second)
      if (!p.v || p.hornAt > Date.now() - 400) return;
      p.hornAt = Date.now();
      this.broadcast({ t: 'horn', id: p.id });
    } else if (m.t === 'chat') {
      const text = cleanText(m.text);
      if (text && Date.now() - (p.lastChat ?? 0) > 700) {
        p.lastChat = Date.now();
        this.broadcast({ t: 'chat', id: p.id, text });
      }
    } else if (m.t === 'look') {
      const look = allowedLook(m.fur, m.acc, p.owned ?? new Set());
      p.fur = look.fur;
      p.acc = look.acc;
      ws.serializeAttachment(this.attachment(p));
      this.broadcast({ t: 'look', id: p.id, fur: p.fur, acc: p.acc });
      if (!p.guest) this.ledger().setLook(p.addr, p.name, p.fur, p.acc).catch(() => {});
    } else if (m.t === 'talk') {
      await this.talk(ws, p, String(m.npc));
    } else if (m.t === 'choose') {
      const ent = this.npcEnt(String(m.npc));
      if (String(m.c) === 'bye') {
        if (ent && ent.talkingTo === p.id) ent.talkUntil = 0; // goodbye: off they go
      } else this.hold(ent, p);
      await this.choose(ws, p, String(m.npc), String(m.c));
    } else if (m.t === 'bye') {
      // the dialogue closed: the yeti (or snowman) can wander again
      const ent = this.npcEnt(String(m.npc));
      if (ent && ent.talkingTo === p.id) ent.talkUntil = 0;
    } else if (m.t === 'take') {
      await this.take(ws, p, Number(m.id));
    } else if (m.t === 'throw') {
      await this.useTool(ws, p, m, 'snowball'); // G or 6: a snowball (lane G)
    } else if (m.t === 'use') {
      await this.useTool(ws, p, m); // the gear in your hand (lane G)
    } else if (m.t === 'tool') {
      this.setTool(ws, p, String(m.g));
    } else if (m.t === 'dodge') {
      this.dodge(ws, p);
    } else if (m.t === 'scoop') {
      this.scoop(ws, p);
    } else if (m.t === 'fix') {
      await this.fix(ws, p, String(m.npc));
    } else if (m.t === 'find') {
      await this.claimFind(ws, p, m); // a Golden Flake, a stunt jump, a photo spot (lane F5)
    } else if (m.t === 'buy') {
      await this.buy(ws, p, String(m.sku));
    } else if (m.t === 'mstart') {
      await this.startMission(ws, p, String(m.id));
    } else if (m.t === 'mquit') {
      this.quitMission(p);
    } else if (m.t === 'missions') {
      if (Date.now() - (p.lastMissions ?? 0) > 1000) {
        p.lastMissions = Date.now();
        this.send(ws, { t: 'missions', list: this.missionList(p) }); // the phone's Missions app (lane F3)
      }
    } else if (m.t === 'jobs') {
      if (Date.now() - (p.lastJobs ?? 0) > 1500) {
        p.lastJobs = Date.now();
        await this.hiring(ws, p);
      }
    } else if (m.t === 'spin') {
      await this.spin(ws, p);
    }
  }

  attachment(p) {
    return { id: p.id, name: p.name, guest: p.guest, addr: p.addr, fur: p.fur, acc: p.acc, x: p.x, z: p.z, ry: p.ry, a: p.a, flakes: p.flakes };
  }

  async hello(ws, m) {
    if (this.byWs(ws)) return;
    // the first one into an empty town sets its time zone (the join sends everyone to a town in their own zone)
    if (this.players.size === 0 && m.tz !== undefined) {
      this.zone = cleanZone(m.tz);
      this.clockAt = 0;
    }
    const auth = await readToken(this.env.TOKEN_SECRET, m.token);
    const id = this.nextId++;
    const guest = !auth;
    const p = {
      id,
      name: guest ? `Guest-${String(id).padStart(3, '0')}` : cleanText(m.name).slice(0, 18) || `${auth.addr.slice(0, 6)}…${auth.addr.slice(-4)}`,
      guest,
      addr: auth?.addr ?? null,
      fur: 'eef3fa',
      acc: [],
      owned: new Set(),
      x: 0,
      z: 7,
      ry: Math.PI,
      a: 'idle',
      flakes: 0,
      ws,
      lastMove: Date.now(),
      lastSeen: Date.now(),
      warmth: WARM_MAX,
    };
    if (!guest) {
      try {
        p.owned = new Set(await this.ledger().owned(p.addr));
      } catch {
        p.owned = new Set();
      }
    }
    this.healthInit(p); // full Health (and padding, if you own a vest)
    this.combatInit(p); // snowballs in hand (lane G)
    this.heatInit(p); // no stars (lane D)
    await this.loadRemembered(p); // where you were, your rides, what you were carrying (lane I)
    Object.assign(p, allowedLook(m.fur, m.acc, p.owned)); // you can only wear what's free or yours
    // reconnecting after a blip: carry on from where you were (anywhere inside the town)
    const sx = Number(m.x);
    const sz = Number(m.z);
    if (Number.isFinite(sx) && Number.isFinite(sz) && Math.max(Math.abs(sx), Math.abs(sz)) <= BOX_OUT + 4) {
      p.x = sx;
      p.z = sz;
    }
    // a fresh visit: back where you logged out (somewhere safe, if that was out among the Wilds' camps)
    const spot = m.fresh ? this.safeSpot(p.remembered?.spot) : null;
    if (spot) Object.assign(p, { x: spot.x, z: spot.z, ry: spot.ry });
    this.players.set(id, p);
    ws.serializeAttachment(this.attachment(p));
    this.startWorld();
    if (!guest) this.ledger().setLook(p.addr, p.name, p.fur, p.acc).catch(() => {});
    if (!guest) this.ledger().seenIn(p.addr, this.zone ?? 0).catch(() => {}); // (Aurora Hour for shift pay: lane M2)
    this.sendPerks(p).catch(() => {}); // what your standing pays off (lane M4)
    if (!guest) this.ledger().missionsDone(p.addr).then((ids) => (p.missionsDone = new Set(ids)), () => {}); // (lane F1)
    // the homes sold in this town (who lives where), and your own snowmobile and sled at your door
    if (!this.homes) {
      try {
        this.homes = await this.ledger().homes(this.room ?? 'town-1');
      } catch {
        this.homes = [];
      }
    }
    if (!guest) this.parkGear(p, String(m.paint ?? 'Red'));
    let balance = 0;
    let trophies = [];
    if (!guest) {
      try {
        balance = (await this.ledger().balance(p.addr)).flakes;
        trophies = await this.ledger().trophies(p.addr);
        p.finds = new Set(await this.ledger().finds(p.addr)); // (lane F5)
      } catch {
        balance = balance ?? 0;
      }
    }
    this.send(ws, {
      t: 'welcome',
      id,
      you: { name: p.name, guest, fur: p.fur, acc: p.acc, owned: [...p.owned] },
      players: [...this.players.values()].filter((q) => q.id !== id).map((q) => this.look(q)).concat(this.bots.map((b) => this.look(b)), (this.walkers ?? []).map((w) => this.look(w))),
      npcs: this.snowmen.map((s) => ({ id: s.id, npc: s.npc, name: s.name, role: NPC[s.npc].role, hat: s.hat, scarf: s.scarf, x: s.x, z: s.z, ry: s.ry, a: s.a })),
      events: { ...this.events },
      balance,
      trophies,
      vehicles: [...this.vehicles.values()].map((v) => this.vehRow(v)),
      homes: this.homeRows(p),
      foes: (this.foes ?? []).map((f) => this.foeLook(f)),
      drifts: [...(this.drifts ?? [])], // the roads still drifted after a blizzard (lane F4)
      units: (this.units ?? []).map((u) => this.unitLook(u)), // the Snow Patrol out and about (lane D)
      heats: [...this.players.values()].filter((q) => q.heat > 0).map((q) => [q.id, q.heat]),
      roadblocks: this.roadblockRows(),
      finds: [...(p.finds ?? [])], // the Golden Flakes, stunt jumps and photo spots you've found (lane F5)
      loot: [...(this.loot?.values() ?? [])].map((b) => [b.id, b.x, b.z, b.kind]),
      warmth: Math.round(p.warmth),
      rentals: this.rentalRows(p), // lane L3: what you've rented (and your board wax), till when
      hp: Math.round(p.hp ?? HP_MAX),
      tool: p.tool ?? 'snowball', // what's in your hand, and your snowballs (lane G)
      ammo: p.snowballs ?? 0,
      pad: Math.round(p.pad ?? 0),
      fires: this.fireRows(),
      logs: p.logs ?? 0,
      pack: (p.pack ?? []).reduce((o, it) => ({ ...o, [it]: (o[it] ?? 0) + 1 }), {}),
      checkpoint: p.checkpoint ?? null,
      spot: spot ? { x: r2(spot.x), z: r2(spot.z), ry: r2(spot.ry) } : null,
      room: this.room,
    });
    this.broadcast({ t: 'join', ...this.look(p) }, ws);
    this.ledger().roomCount(this.room, this.players.size).catch(() => {});
    this.pushBoard();
  }

  // a vehicle for the client: [id, kind, x, z, ry, rider, paint, owner's name]
  vehRow(v) {
    return [v.id, v.kind, r2(v.x), r2(v.z), r2(v.ry), v.rider, v.paint ?? null, v.ownerName ?? v.npcName ?? null, Math.round(v.hp ?? VEH_HP), v.npc ?? null, v.lentTo ?? 0];
  }

  // the homes in this town for one player: [[plot id, owner's name, is it yours]]
  homeRows(p) {
    return (this.homes ?? []).map((h) => [h.id, h.name, !!p.addr && h.addr === p.addr]);
  }

  // where your things are parked: by your igloo's door if you have one here, else by the Snowdrift Inn
  parkSpot(p, k = 0) {
    const mine = (this.homes ?? []).find((h) => h.addr === p.addr);
    const plot = mine && PLOTS.find((q) => q.id === mine.id);
    const site = plot ? { ...plot, scale: PLOT_SIZES[plot.size].scale } : SERVICES.find((q) => q.key === 'inn');
    const d = doorOf(site, 2.2);
    const side = 3.2 + k * 2.4;
    return { x: d.x + Math.cos(site.ry) * side, z: d.z - Math.sin(site.ry) * side, ry: site.ry + Math.PI / 2 };
  }

  // your own snowmobile and sled (bought at the Powder Garage): parked for you while you're in town
  parkGear(p, paint = 'Red', { justBought = null } = {}) {
    const kinds = ['snowmobile', 'sled'].filter((k) => p.owned?.has(`gear:${k}`));
    kinds.forEach((kind, k) => {
      const id = p.addr ? vehicleId(p.addr, kind) : 5000 + p.id * 2 + (kind === 'sled' ? 1 : 0);
      if (this.vehicles.has(id)) return;
      // a new one waits outside the Powder Garage; yours are where you left them; otherwise by your door (or the inn)
      const saved = p.remembered?.vehicles?.find((r) => r.kind === kind);
      const at = kind === justBought ? this.garageSpot(kind) : saved ? { x: saved.x, z: saved.z, ry: saved.ry } : this.parkSpot(p, k);
      const ok = paint === 'Red' || p.owned.has(`paint:${paint}`);
      const v = { id, kind, ...at, rider: 0, owner: p.id, ownerName: p.name, paint: kind === 'snowmobile' ? (ok ? paint : 'Red') : p.owned.has('style:goldsled') ? 'Gold' : null, hp: saved?.hp ?? VEH_HP, lastParked: { ...at } };
      this.vehicles.set(id, v);
      this.broadcast({ t: 'vehadd', v: this.vehRow(v) }, p.ws);
      if (p.ws) this.send(p.ws, { t: 'vehadd', v: this.vehRow(v) });
    });
  }

  // a paint job you own goes on your snowmobile
  repaint(p, color) {
    if (color !== 'Red' && !p.owned?.has(`paint:${color}`)) return;
    for (const v of this.vehicles.values()) {
      if (v.owner !== p.id || v.kind !== 'snowmobile') continue;
      v.paint = color;
      this.broadcast({ t: 'vehpaint', id: v.id, paint: color });
    }
  }

  // you've left: your own vehicles go home with you
  unparkGear(p) {
    this.rememberVehicles(p);
    for (const [id, v] of this.vehicles) {
      if (v.owner !== p.id) continue;
      this.vehicles.delete(id);
      this.broadcast({ t: 'vehdel', id });
    }
  }

  // Igloo Estates: buy a plot (wallets only: a home is yours to keep)
  async buyHome(ws, p, id) {
    if (p.guest) return this.send(ws, { t: 'home', ok: false, error: 'Connect a Sui wallet to buy an igloo: a home is yours to keep.' });
    const now = Date.now();
    if (now - (p.lastBuy ?? 0) < 800) return;
    p.lastBuy = now;
    let r;
    try {
      r = await this.ledger().buyHome(this.room ?? 'town-1', id, p.addr, p.name, p.perks?.discounts?.estates ?? 0);
    } catch {
      r = { ok: false, error: 'Igloo Estates is busy. Try again in a moment.' };
    }
    if (r.ok) {
      this.homes = r.homes;
      this.send(ws, { t: 'bal', n: r.flakes });
      for (const q of this.players.values()) if (q.ws) this.send(q.ws, { t: 'homes', homes: this.homeRows(q) });
      // your vehicles move to your new door
      for (const v of this.vehicles.values()) {
        if (v.owner !== p.id || v.rider) continue;
        Object.assign(v, this.parkSpot(p, v.kind === 'sled' ? 1 : 0));
        this.broadcast({ t: 'veh', id: v.id, rider: 0, x: r2(v.x), z: r2(v.z), ry: r2(v.ry) });
      }
    }
    this.send(ws, { t: 'home', ok: r.ok, error: r.error, id: r.id });
  }

  // Flakes to a player: the Ledger (daily cap) for wallets, the session for guests
  // (opts.side: a shift or side job, paid under the side-job cap: lane M2)
  async reward(ws, p, n, source, opts = {}) {
    if (p.guest) {
      p.flakes += n;
      this.send(ws, { t: 'bal', n: p.flakes, guest: true });
      return n;
    }
    try {
      const r = await this.ledger().earn(p.addr, p.name, n, source, opts);
      this.send(ws, { t: 'bal', n: r.flakes, today: r.today, capped: r.capped });
      return r.added;
    } catch {
      this.send(ws, { t: 'bal', error: 'ledger busy' });
      return 0;
    }
  }

  // the wardrobe stall: buying a look (wallets only)
  async buy(ws, p, sku) {
    if (p.guest) return this.send(ws, { t: 'shop', ok: false, error: 'Connect a Sui wallet to buy looks: they go in your wallet.' });
    const now = Date.now();
    if (now - (p.lastBuy ?? 0) < 800) return;
    p.lastBuy = now;
    let r;
    try {
      r = await this.ledger().buy(p.addr, p.name, sku, p.perks?.discounts?.[SHOP_SKU[sku] ? 'garage' : 'outfits'] ?? 0);
    } catch {
      r = { ok: false, error: 'The shop is busy. Try again in a moment.' };
    }
    if (r.ok) {
      p.owned = new Set(r.owned);
      this.send(ws, { t: 'bal', n: r.flakes });
      const item = SHOP_SKU[sku];
      if (item?.kind === 'snowmobile' || item?.kind === 'sled') {
        this.parkGear(p, 'Red', { justBought: item.kind });
        this.send(ws, { t: 'toast', text: `Your new ${item.kind} is waiting outside the Powder Garage: hop on!` });
      }
      if (item?.kind === 'paint') this.repaint(p, item.color);
    }
    this.send(ws, { t: 'shop', ...r, sku, owned: [...(p.owned ?? [])] });
  }

  // the Lucky Igloo: one spin per press, drawn on-chain (wallets only: the draw is a Sui transaction)
  async spin(ws, p) {
    if (p.guest) return this.send(ws, { t: 'spun', ok: false, error: 'Connect a Sui wallet to spin: every spin is drawn on Sui.' });
    const now = Date.now();
    if (p.spinning || now - (p.lastSpin ?? 0) < 1500) return;
    p.spinning = true;
    p.lastSpin = now;
    let r;
    try {
      r = await this.ledger().spinWheel(p.addr, p.name);
    } catch {
      r = { ok: false, error: 'The wheel is busy. Try again in a moment.' };
    }
    p.spinning = false;
    if (r.ok) {
      p.owned = new Set(r.owned);
      this.send(ws, { t: 'bal', n: r.balance });
    }
    this.send(ws, { t: 'spun', ...r, owned: undefined });
  }

  // ---------------------------------------------------------------- NPCs
  // standing pays off (lane M4): your friends among the townsfolk, how each organisation sees you, and the discount at
  // each shop. Kept on the player (charges and pay use it) and sent to the client to show
  async perksOf(p) {
    let rows = {};
    if (p.guest) {
      for (const [k, st] of this.guestStanding) if (k.endsWith(`|${p.id}`)) rows[k.split('|')[0]] = st;
    } else {
      try {
        rows = await this.ledger().standingAll(p.addr);
      } catch {
        rows = {};
      }
    }
    const orgs = Object.entries(ORGS)
      .filter(([, o]) => o.members.length)
      .map(([key, o]) => ({ key, name: o.name, rel: orgRelation(o.members.map((m) => rows[m]).filter(Boolean)), good: o.members.reduce((a, m) => a + goodOf(rows[m]), 0) }));
    const orgRel = Object.fromEntries(orgs.map((o) => [o.key, o.rel]));
    const discounts = {};
    for (const [shop, npc] of Object.entries(SHOP_KEEPERS)) {
      const off = discount(relation(rows[npc]), orgRel[orgOf(npc)] ?? 'stranger');
      if (off > 0) discounts[shop] = off;
    }
    return { discounts, orgs, friends: Object.keys(rows).filter((k) => relation(rows[k]) === 'friend') };
  }
  async sendPerks(p) {
    p.perks = await this.perksOf(p);
    if (p.ws) this.send(p.ws, { t: 'perks', ...p.perks });
  }

  // the phone's Jobs app (lane M5): who's hiring now. Shifts at places that are open (by this town's clock), and the
  // townsfolk with a job for you today (nearest first); where, and roughly what it pays
  async hiring(ws, p) {
    const { hour } = this.clockNow(Date.now());
    const out = [];
    for (const [job, s] of Object.entries(SHIFTS)) {
      const [from, to] = OPEN[s.at] ?? [8, 18];
      const pl = PLACES[s.at];
      out.push({ kind: 'shift', job, who: NPC[s.boss]?.name ?? s.boss, title: `${s.title} shift`, where: pl?.label ?? s.at, x: pl?.x, z: pl?.z, open: hour >= from && hour < to, from, pay: 'about 10 to 25 Flakes a shift' });
    }
    let done = new Set();
    if (p.guest) done = p.jobsDone ?? new Set();
    else {
      try {
        done = new Set(await this.ledger().npcJobsDone(p.addr, today()));
      } catch {
        /* the ledger's busy: show them all */
      }
    }
    const q = this.quests.get(p.id);
    const night = sunUp(this.zone ?? 0) < 0.15;
    const folk = [];
    for (const def of NPCS) {
      const ent = this.npcEnt(def.key);
      if (!ent || done.has(def.key) || q?.giver === def.key) continue;
      const job = jobFor(def, p.guest ? `guest-${p.id}` : p.addr, today(), { night });
      if (job.kind === 'dash' && p.guest) continue;
      const d = Math.hypot(ent.x - p.x, ent.z - p.z);
      folk.push({ kind: 'npc', npc: def.key, who: def.name, title: job.title, where: whereIs(def.key), x: Math.round(ent.x * 10) / 10, z: Math.round(ent.z * 10) / 10, d: Math.round(d), pay: job.reward ? `${job.reward} Flakes` : 'a favour (standing)' });
    }
    folk.sort((a, b) => a.d - b.d);
    this.send(ws, { t: 'jobs', hiring: [...out, ...folk], hour: Math.round(hour * 10) / 10 });
  }

  // townsfolk ask you for help (lane M3): a yeti near you who's free waves you down, or someone you've met messages your
  // phone. One ask every few minutes at most, and only with a job they really have for you today (a delivery or a
  // favour: the rest wait to be asked)
  async maybeAsk(p, now) {
    if (p.askedAt === undefined) p.askedAt = now; // the first ask comes a while after you arrive
    if (p.asking || !p.ws || this.quests.has(p.id) || now - p.askedAt < ASK_GAP) return;
    p.asking = true;
    try {
      p.askedAt = now; // (even when nobody asks: the next look is a gap away)
      const asked = (p.askedBy ??= new Set());
      const free = (b) => !b.inside && !(b.talkUntil > now) && !asked.has(b.npc) && NPC[b.npc]?.kind === 'yeti'; // (talkingTo stays set after a chat)
      const near = this.bots.filter((b) => free(b) && Math.hypot(b.x - p.x, b.z - p.z) < 10).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const met = this.bots.filter((b) => free(b) && b.met?.has(p.name) && !near.includes(b));
      for (const [list, phone] of [[near, false], [met, true]]) {
        for (const b of list.slice(0, 3)) {
          const job = await this.jobAvailable(p, b.npc);
          if (!job || (job.kind !== 'deliver' && job.kind !== 'favour') || this.quests.has(p.id)) continue;
          asked.add(b.npc);
          const def = NPC[b.npc];
          const text = askLine(def, job, p.name);
          if (!phone) this.npcSay(b.npc, `${p.name}! ${text}`, 'wave', p);
          this.send(p.ws, { t: 'ask', npc: b.npc, name: def.name, text: phone ? `${text} I'm at ${whereIs(b.npc)}.` : text, phone });
          return;
        }
      }
    } finally {
      p.asking = false;
    }
  }

  // tests (DEV_TOOLS): everyone in this town may be asked for help again right away
  async forceAsks() {
    for (const p of this.players.values()) {
      p.askedAt = 0;
      p.askedBy = new Set();
    }
    return { players: this.players.size };
  }

  npcEnt(key) {
    return this.bots.find((b) => b.npc === key) ?? this.snowmen.find((s) => s.npc === key) ?? null;
  }

  async standing(key, p) {
    if (p.guest) return this.guestStanding.get(`${key}|${p.id}`) ?? null;
    try {
      return await this.ledger().npcStanding(key, p.addr);
    } catch {
      return null;
    }
  }

  // record what happened; signed-in players are remembered for good (Ledger + Engram), guests for the session
  async npcEvent(key, p, kind, detail = '') {
    if (p.guest) {
      const k = `${key}|${p.id}`;
      const st = this.guestStanding.get(k) ?? { helped: 0, hurt: 0, gifts: 0, missions: 0, met: 1 };
      const col = { rebuild: 'helped', hurt: 'hurt', gift: 'gifts', mission: 'missions' }[kind];
      if (col) st[col]++;
      st.lastKind = col ? kind : st.lastKind;
      this.guestStanding.set(k, st);
      this.sendPerks(p).catch(() => {});
      return { st };
    }
    let r;
    try {
      r = await this.ledger().npcEvent(key, p.addr, p.name, kind, detail);
    } catch {
      return { st: null };
    }
    const def = NPC[key];
    const notes = [];
    if (r.firstGood) notes.push(memoryText(def, p.name, 'first_help', detail));
    if (r.becameFriend) notes.push(memoryText(def, p.name, 'friend'));
    if (r.firstHurt) notes.push(memoryText(def, p.name, 'first_hurt'));
    for (const text of notes) this.ctx.waitUntil(this.memory.remember(def.name, text));
    for (const tr of r.trophies ?? []) if (p.ws) this.send(p.ws, { t: 'trophy', ...tr });
    this.sendPerks(p).catch(() => {}); // (what standing pays off may have changed: lane M4)
    return r;
  }

  // the NPC says something: a bubble for everyone, an animation that fits the mood
  npcSay(key, text, mood = 'talk', face = null) {
    const ent = this.npcEnt(key);
    if (!ent) return;
    this.broadcast({ t: 'chat', id: ent.id, text: firstSentence(text) });
    if (ent.bot) {
      ent.busyUntil = Date.now() + 4500;
      ent.busyAnim = YETI_MOOD[mood] ?? 'talk';
      if (face) ent.ry = Math.atan2(face.x - ent.x, face.z - ent.z);
    } else if (!ent.down) {
      this.snowAnim(ent, ['talk', 'happy', 'grumpy', 'wave', 'sad'].includes(mood) ? mood : 'talk', 3500, 'idle');
    }
  }

  async gossipNow() {
    if (Date.now() - this.gossipCache.at < 30000 && this.gossipCache.g) return this.gossipCache.g;
    try {
      this.gossipCache = { at: Date.now(), g: await this.ledger().gossip() };
    } catch {
      /* keep the old gossip */
    }
    return this.gossipCache.g ?? {};
  }

  // a job this NPC can give this player today (null if done already, or one is on the go)
  async jobAvailable(p, key) {
    const def = NPC[key];
    const day = today();
    if (p.guest) {
      if (p.jobsDone?.has(key)) return null;
    } else {
      try {
        if ((await this.ledger().npcJob(p.addr, key, day))?.done) return null;
      } catch {
        return null;
      }
    }
    const job = jobFor(def, p.guest ? `guest-${p.id}` : p.addr, day, { night: sunUp(this.zone ?? 0) < 0.15 });
    if (job.kind === 'dash' && p.guest) return jobFor({ ...def, jobs: ['lost'] }, `guest-${p.id}`, day); // guest runs aren't recorded
    return job;
  }

  async jobReady(p, q) {
    if (q.job.kind === 'lost' || q.job.kind === 'cocoa' || q.job.kind === 'favour') return q.have;
    if (q.job.kind === 'lanterns') return q.got >= q.job.spots.length;
    if (q.job.kind === 'dash') {
      try {
        return ((await this.ledger().bestToday(p.addr, 'dash')) ?? 0) >= q.job.target;
      } catch {
        return false;
      }
    }
    return false;
  }

  questMsg(q, done = false) {
    const step = done
      ? q.job.reward ? 'Done!' : "Done! They'll remember the favour"
      : q.job.kind === 'lanterns'
        ? `${q.got} of ${q.job.spots.length} lanterns lit`
        : q.job.kind === 'cocoa'
          ? q.have ? `Take it to ${NPC[q.job.to].name}` : "Get a cocoa at Coco's stand"
          : q.job.kind === 'deliver'
            ? `Take it to ${NPC[q.job.to].name}`
          : q.job.kind === 'lost' || q.job.kind === 'favour'
            ? q.have ? `Bring it back to ${NPC[q.giver].name}` : `Look around town for the ${q.job.item}`
            : `Score ${q.job.target}+ in the Avalanche Dash`;
    const goal = q.job.kind === 'deliver' ? q.job.to : q.job.kind === 'cocoa' ? (q.have ? q.job.to : q.job.from) : q.have || q.job.kind === 'dash' || (q.job.kind === 'lanterns' && q.got >= q.job.spots.length) ? q.giver : null;
    return { t: 'quest', npc: q.giver, title: q.job.title, step, goal, done };
  }

  // a yeti you're talking to stays with you while the dialogue is open
  hold(ent, p) {
    if (!ent) return;
    ent.talkingTo = p.id;
    ent.talkUntil = Date.now() + 20000;
    (ent.met ??= new Set()).add(p.name); // they know you now: next time they'll say your name
  }

  async talk(ws, p, key) {
    const def = NPC[key];
    const ent = this.npcEnt(key);
    if (!def || !ent || ent.inside) return; // indoors: not out here to talk to
    if (Math.hypot(ent.x - p.x, ent.z - p.z) > TALK_RANGE) return;
    this.hold(ent, p);
    if (p.mission && this.missionTalk(ws, p, key)) return; // a mission's "talk to" or "take it to" (lane F1)
    const now = Date.now();
    if (now - (p.lastTalk ?? 0) < 500) return;
    p.lastTalk = now;
    p.visits = (p.visits ?? 0) + 1;
    if (ent.down) {
      const text = `${def.tic} I've been knocked over! Hold E to help me back up, ${p.name}?`;
      this.send(ws, { t: 'npc', npc: key, name: def.name, line: text, choices: [['bye', 'On it!']], mood: 'sad' });
      return;
    }
    const st = await this.standing(key, p); // as it was before this visit (first meeting = stranger)
    if (!st?.met) await this.npcEvent(key, p, 'met');
    // the diary quote comes from the prefetch cache (never wait on the network while someone is talking)
    let memory = null;
    if (!p.guest && this.memory.live) {
      memory = this.memory.cached(def.name, p.name)?.[0]?.text ?? null;
      if (!memory) this.ctx.waitUntil(this.memory.recall(def.name, p.name));
    }
    const g = greeting(def, p.name, st, { memory, visit: p.visits, day: today() });
    let text = g.line;
    const choices = [];
    const q = this.quests.get(p.id);
    if (q) {
      const deliver = (q.job.kind === 'cocoa' || q.job.kind === 'deliver') && q.have && q.job.to === key;
      const fetchCocoa = q.job.kind === 'cocoa' && !q.have && key === q.job.from;
      if (deliver || (q.giver === key && q.job.kind !== 'cocoa' && q.job.kind !== 'deliver' && (await this.jobReady(p, q)))) {
        choices.push(['turnin', q.job.kind === 'dash' ? 'I did it!' : 'Here you go!']);
        text = `${firstSentence(g.line)} ${readyLine(def, q.job)}`;
      }
      else if (fetchCocoa) choices.push(['cocoa', `A cocoa for ${NPC[q.job.to].name}, please!`]);
      else if (q.giver === key) text += ` ${progressLine(def, q.job, q)}`;
    } else if (await this.jobAvailable(p, key)) {
      choices.push(['job', 'Any jobs for me?']);
    }
    const ride = this.fleetOf(key);
    if (ride && !ride.broken) choices.push(['borrow', ride.lentTo === p.id ? `About your ${ride.kind}...` : `Could I borrow your ${ride.kind}?`]);
    // a shift job (lane M2): the boss hires while their place is open (the client plays it: shared/shifts.js)
    const shift = BOSSES[key];
    if (shift) {
      const { hour } = this.clockNow(Date.now());
      const [from, to] = OPEN[SHIFTS[shift].at] ?? [8, 18];
      if (hour >= from && hour < to) choices.push([`shift:${shift}`, `Work a shift: ${SHIFTS[shift].title}`]);
    }
    for (const id of this.missionsFrom(key, p)) {
      const md = this.missionDef(id.split('@')[0]); // (a side job carries its giver: lane F4)
      choices.push([`mission:${id}`, `${md.side ? 'Side job' : 'Mission'}: ${md.title}`]); // (lane F1)
    }
    choices.push(['way', 'Can you point me somewhere?']); // the client lists places and sets a route (lane L1)
    choices.push(['news', "What's the news?"]);
    if (!p.guest || p.flakes >= 5) choices.push(['gift', 'Give 5 Flakes']);
    choices.push(['bye', 'Bye!']);
    const facts = st ? [`You have met ${p.name} before.`, st.helped + st.missions ? `${p.name} has helped you ${st.helped + st.missions} times.` : '', st.hurt ? `${p.name} has thrown ${st.hurt} snowballs at you.` : ''].filter(Boolean) : [];
    text = await flavour(this.env, def, text, facts);
    this.npcSay(key, text, g.mood, p);
    this.send(ws, { t: 'npc', npc: key, name: def.name, line: text, choices, mood: g.mood });
    if (!p.guest) this.ctx.waitUntil(this.diary(def));
  }

  async choose(ws, p, key, c) {
    const def = NPC[key];
    const ent = this.npcEnt(key);
    if (!def || !ent || Math.hypot(ent.x - p.x, ent.z - p.z) > TALK_RANGE + 1.5) return;
    const say = (text, choices = [['bye', 'Bye!']], mood = 'talk') => {
      this.npcSay(key, text, mood, p);
      this.send(ws, { t: 'npc', npc: key, name: def.name, line: text, choices, mood });
    };
    if (c === 'way') return; // directions are the client's (it knows the map)
    const q = this.quests.get(p.id);
    if (c === 'borrow') return this.borrow(ws, p, key, say);
    if (c === 'job') {
      const job = q ? null : await this.jobAvailable(p, key);
      if (!job) return say("That's all for today. Come back tomorrow!");
      return say(offerLine(def, job, p.name), [['accept', 'Sure, leave it to me!'], ['bye', 'Maybe later']]);
    }
    if (c === 'accept') {
      if (q) return say('One job at a time, friend!');
      if (p.mission) return say('Finish your mission first, friend!');
      const job = await this.jobAvailable(p, key);
      if (!job) return say("That's all for today. Come back tomorrow!");
      const nq = { giver: key, job, have: false, got: 0, started: Date.now(), items: new Map() };
      if ((job.kind === 'cocoa' && job.from === key) || job.kind === 'deliver') nq.have = true; // handed over there and then
      for (const [x, z] of job.spots ?? []) {
        const id = this.nextItem++;
        nq.items.set(id, { x, z, kind: job.kind === 'lanterns' ? 'lantern' : 'lost' });
        this.send(ws, { t: 'item', id, kind: job.kind === 'lanterns' ? 'lantern' : 'lost', label: job.item, x, z, on: 1 });
      }
      this.quests.set(p.id, nq);
      this.send(ws, this.questMsg(nq));
      const handed = job.kind === 'deliver' ? `Here it is: ${job.item}. ${NPC[job.to].name} is usually at ${whereIs(job.to)}.` : `Here's the cocoa. Off you go, it won't stay warm forever!`;
      return say(nq.have ? handed : 'Thank you! Good luck!', [['bye', 'Bye!']], 'happy');
    }
    if (c === 'cocoa') {
      if (!q || q.job.kind !== 'cocoa' || q.have || key !== q.job.from) return;
      q.have = true;
      q.started = Date.now();
      this.send(ws, this.questMsg(q));
      return say(`One hot cocoa for ${NPC[q.job.to].name}, coming right up! Hurry before it cools.`, [['bye', 'Thanks!']], 'happy');
    }
    if (c === 'turnin') {
      if (!q) return;
      const deliver = (q.job.kind === 'cocoa' || q.job.kind === 'deliver') && q.have && q.job.to === key;
      const own = q.giver === key && q.job.kind !== 'cocoa' && q.job.kind !== 'deliver' && (await this.jobReady(p, q));
      if (!deliver && !own) return say(progressLine(def, q.job, q));
      if (q.job.kind === 'cocoa' && Date.now() - q.started > q.job.limitMs) {
        this.quests.delete(p.id);
        this.send(ws, { t: 'quest', done: true, failed: true, title: q.job.title, step: 'The cocoa went cold' });
        return say("Oh... it's gone cold. Never mind, maybe tomorrow!", [['bye', 'Sorry!']], 'sad');
      }
      this.quests.delete(p.id);
      for (const id of q.items.keys()) this.send(ws, { t: 'item', id, on: 0 });
      const rested = (p.restedUntil ?? 0) > Date.now() ? 1 + REST_BONUS : 1;
      const friend = p.perks?.friends?.includes(q.giver) ? FRIEND_JOB : 1; // a friend's jobs pay a quarter more (lane M4)
      const pay = Math.round(q.job.reward * (this.events.aurora ? 2 : 1) * rested * friend);
      const credited = q.job.side ? await this.reward(ws, p, pay, 'shift:lamps', { side: true }) : await this.reward(ws, p, pay, `npc:${q.giver}`);
      if (p.guest) (p.jobsDone ??= new Set()).add(q.giver);
      else this.ledger().setNpcJob(p.addr, q.giver, today(), q.job.kind, true).catch(() => {});
      const r = await this.npcEvent(q.giver, p, 'mission', q.job.title);
      if (deliver && q.giver !== key) await this.npcEvent(key, p, 'mission', `brought me ${q.job.kind === 'cocoa' ? 'hot cocoa' : q.job.item}`);
      this.send(ws, { ...this.questMsg(q, true), reward: credited });
      return say(doneLine(def, q.job, p.name, relationship(r.st)), [['bye', 'Happy to help!']], 'happy');
    }
    if (c === 'news') return say(gossip(def, await this.gossipNow(), p.name, p.visits ?? 0), [['bye', 'Bye!']], 'talk');
    if (c === 'gift') {
      if (p.guest) {
        if (p.flakes < 5) return say('Keep your Flakes, friend. You need them more than me!');
        p.flakes -= 5;
        this.send(ws, { t: 'bal', n: p.flakes, guest: true });
      } else {
        const r = await this.ledger().spend(p.addr, 5, `gift:${key}`).catch(() => ({ ok: false }));
        if (!r.ok) return say("You're a bit short on Flakes. It's the thought that counts!");
        this.send(ws, { t: 'bal', n: r.flakes });
      }
      await this.npcEvent(key, p, 'gift', 'gave me 5 Flakes');
      return say(line(GIFT_LINES, def, p.name, p.visits ?? 0), [['bye', 'Bye!']], 'happy');
    }
    if (c === 'bye') this.send(ws, { t: 'npc', npc: key, close: true });
  }

  async take(ws, p, id) {
    if (p.mission?.items?.has(id)) return this.missionTake(ws, p, id); // a mission's pick-up (lane F1)
    const q = this.quests.get(p.id);
    const it = q?.items.get(id);
    if (!it || Math.hypot(it.x - p.x, it.z - p.z) > TAKE_RANGE) return;
    q.items.delete(id);
    if (it.kind === 'lantern') q.got++;
    else q.have = true;
    this.send(ws, { t: 'item', id, on: 0, taken: 1 });
    this.send(ws, this.questMsg(q));
  }

  // a snowball at whoever you're facing (within range and a 35 degree cone)
  // ---- the Wilds (R8: shared/wilds.js): bandits, wolves, rogue snowmen and the rogue yeti. They come for players out
  // past the fence (never into the village), throw snowballs, bite or slam; their hits chill you (Warmth is your
  // health); beaten, they get dizzy, puff into snow and leave a loot bag; they're back a few minutes later.
  wildsInit() {
    if (this.foes) return;
    this.foes = FOE_SPAWNS.map((s) => ({ ...s, x: s.home[0], z: s.home[1], ry: 0, a: 'idle', hp: FOES[s.kind].hp, state: 'idle', cd: 0, wander: 0, tx: s.home[0], tz: s.home[1] }));
    this.loot = new Map(); // id -> { id, x, z, kind, owner, openAt, until }
    this.lootId = 1;
  }

  // what a client needs to draw one
  foeLook(f) {
    const S = FOES[f.kind];
    return { id: f.id, kind: f.kind, name: S.name, fur: S.fur, acc: S.acc ?? [], hat: S.hat, scarf: S.scarf, scale: S.scale ?? 1, x: r2(f.x), z: r2(f.z), ry: r2(f.ry), a: f.a };
  }

  stepFoe(f, dt, now) {
    if (f.mission) return this.stepMissionFoe(f, dt, now); // a mission's runner or raider (lane F1)
    const S = FOES[f.kind];
    if (f.state === 'gone') {
      if (now > f.respawnAt) this.respawnFoe(f);
      return;
    }
    if (f.state === 'dizzy') {
      if (now > f.until) {
        f.state = 'gone';
        f.a = 'gone';
        f.respawnAt = now + RESPAWN_MS;
        this.dropLoot(f.kind, f.x, f.z, f.killer);
        this.campCleared(f);
      }
      return;
    }
    // wolves only come out at night: by day they're asleep in their den
    if (S.night) {
      const h = this.clockNow(now).hour;
      const night = h >= 20 || h < 6;
      if (!night && f.state !== 'den') {
        f.state = 'den';
        f.a = 'gone';
        f.target = null;
      } else if (night && f.state === 'den') this.respawnFoe(f);
      if (f.state === 'den') return;
    }
    f.cd = Math.max(0, f.cd - dt);
    // who to go for: the nearest player outside the village, in sight, not too far from home
    let target = null;
    let best = Infinity;
    for (const p of this.players.values()) {
      if (p.a === 'inside' || p.koUntil > now || Math.hypot(p.x, p.z) < SAFE_R || nearLake(p.x, p.z)) continue; // (the village and the lake are safe)
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      const fromHome = Math.hypot(p.x - f.home[0], p.z - f.home[1]);
      const sight = f.target === p.id ? S.sight * 1.6 : S.sight; // once they're after you, they keep you in sight longer
      if (d < sight && fromHome < S.leash && d < best) {
        target = p;
        best = d;
      }
    }
    f.target = target?.id ?? null;
    let tx = f.tx;
    let tz = f.tz;
    let speed = S.speed * 0.4;
    if (target) {
      const d = best;
      f.ry = turnTo(f.ry, Math.atan2(target.x - f.x, target.z - f.z), dt * 6);
      if (d <= S.range) {
        // in range: attack when ready (throwers keep a little distance, biters and the brute close right in)
        if (f.cd <= 0) this.foeAttack(f, target, d, now);
        tx = f.x;
        tz = f.z;
        speed = 0;
      } else {
        tx = target.x;
        tz = target.z;
        speed = S.speed;
      }
      f.a = speed > 0 ? (f.kind === 'rogue' ? 'slide' : 'run') : f.a === 'throw' || f.a === 'hit' ? f.a : 'idle';
    } else {
      // pottering about home (or heading back to it)
      f.wander -= dt;
      if (f.wander <= 0) {
        f.wander = rand(4, 9);
        f.seat = null;
        const fire = f.kind === 'bandit' && Math.random() < 0.55 ? this.fires?.find((x) => x.kind === 'bandit' && x.camp === f.camp) : null;
        if (fire) {
          // a sit by their fire for a while
          f.seat = seatsOf(fire)[f.slot % 3];
          f.wander = rand(12, 30);
        }
        f.tx = f.seat ? f.seat.x : f.home[0] + rand(-6, 6);
        f.tz = f.seat ? f.seat.z : f.home[1] + rand(-6, 6);
      }
      const there = Math.hypot(f.tx - f.x, f.tz - f.z) < 0.4;
      if (there && f.seat) f.ry = f.seat.ry;
      f.a = !there && Math.hypot(tx - f.x, tz - f.z) > 0.3 ? (f.kind === 'rogue' ? 'slide' : 'walk') : f.seat && there ? 'chair' : 'idle';
    }
    const dx = tx - f.x;
    const dz = tz - f.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.3 && speed > 0) {
      const step = Math.min(d, speed * dt);
      f.x += (dx / d) * step;
      f.z += (dz / d) * step;
      if (!target) f.ry = turnTo(f.ry, Math.atan2(dx, dz), dt * 4);
    } else if (d > 0.3 && !target) {
      const step = Math.min(d, S.speed * 0.4 * dt);
      f.x += (dx / d) * step;
      f.z += (dz / d) * step;
      f.ry = turnTo(f.ry, Math.atan2(dx, dz), dt * 4);
    }
    // never into the village, or onto the Frozen Lake (lane N: skaters are safe there)
    const r = Math.hypot(f.x, f.z);
    if (r < SAFE_R) {
      f.x *= SAFE_R / r;
      f.z *= SAFE_R / r;
    }
    const lx = f.x - LAKE_AT.x;
    const lz = f.z - LAKE_AT.z;
    const lr = Math.hypot(lx, lz);
    if (lr < LAKE_SAFE && lr > 1e-6) {
      f.x = LAKE_AT.x + (lx / lr) * LAKE_SAFE;
      f.z = LAKE_AT.z + (lz / lr) * LAKE_SAFE;
    }
  }

  respawnFoe(f) {
    Object.assign(f, { x: f.home[0], z: f.home[1], hp: FOES[f.kind].hp, state: 'idle', a: 'idle', cd: 1, target: null, killer: null });
  }

  // a snowball (thrown), a bite or a slam: it chills whoever it hits
  foeAttack(f, p, d, now) {
    const S = FOES[f.kind];
    f.cd = S.cooldown * rand(0.85, 1.2);
    f.a = S.attack === 'throw' ? 'throw' : 'hit';
    // a thrown snowball can miss (the further away, the likelier), a bite or a slam up close doesn't
    const hits = S.attack !== 'throw' || Math.random() < 0.85 - (d / S.range) * 0.35;
    this.broadcast({ t: 'foeattack', id: f.id, to: p.id, kind: S.attack, hit: hits });
    if (hits) this.chill(p, S.damage, f, now);
  }

  // Warmth is your health: at zero you're knocked out
  // a hit from one of the Wilds: it takes Health (lane C: Warmth is the cold now, and Toasty halves the cold)
  chill(p, n, f) {
    if (f.kind === 'brute') {
      // the brute's slam knocks you flying
      const d = Math.hypot(p.x - f.x, p.z - f.z) || 1;
      if (!(p.dodgeUntil > Date.now())) this.knockDown(p, ((p.x - f.x) / d) * 9, ((p.z - f.z) / d) * 9, Date.now()); // (and down you go: lane G)
    }
    this.hurt(p, n, { by: f.kind, foe: f });
  }

  // knocked out: you wake up at the Warm-up Clinic (the doctor's fee; a bandit pinches a few Flakes too)
  async knockout(p, f, now) {
    p.koUntil = now + 4000;
    p.warmth = 60;
    p.hp = this.wakeSpot(p, now) ? 60 : HP_MAX; // the doctor patches you right up; by a campfire you come round sore
    const clinic = doorOf(SERVICES.find((s) => s.key === 'clinic'), 1.6);
    // rested by a campfire that's still going? you wake there (no doctor, no fee: only what a bandit pinched)
    const camp = this.wakeSpot(p, now);
    const at = camp ?? { x: clinic.x, z: clinic.z, ry: clinic.ry + Math.PI };
    p.x = at.x;
    p.z = at.z;
    p.lastMove = now;
    for (const g of this.foes) if (g.target === p.id) g.target = null;
    let fee = 0;
    if (!p.guest) {
      const want = (camp ? 0 : CLINIC_FEE) + (f.kind === 'bandit' ? BANDIT_PINCH : 0);
      try {
        const bal = (await this.ledger().balance(p.addr)).flakes;
        fee = Math.min(want, bal);
        if (fee > 0) {
          const r = await this.ledger().spend(p.addr, fee, `clinic:${f.kind}`);
          if (r.ok) this.send(p.ws, { t: 'bal', n: r.flakes });
          else fee = 0;
        }
      } catch {
        fee = 0;
      }
    }
    this.send(p.ws, { t: 'ko', by: f.kind, fee, x: r2(p.x), z: r2(p.z), ry: r2(at.ry), w: p.warmth, hp: Math.round(p.hp), pad: Math.round(p.pad ?? 0), at: camp ? 'camp' : 'clinic' });
  }

  // warming up: by a fire, indoors, or back in the village (every second)
  warmUp() {
    for (const p of this.players.values()) {
      const before = Math.round(p.warmth ?? WARM_MAX);
      let gain = 0;
      const heat = this.fireHeat(p, Date.now());
      if (p.a === 'inside') gain = 10;
      else if (heat) gain = heat * (p.a === 'chair' ? 1.5 : 1);
      else if (Math.hypot(p.x, p.z) < VILLAGE_R) gain = 3;
      p.warmth = Math.min(WARM_MAX, (p.warmth ?? WARM_MAX) + gain);
      if (!(p.koUntil > Date.now())) this.tickHealth(p, Date.now(), gain); // the cold out past the fence, and mending
      if (Math.round(p.warmth) !== before) this.send(p.ws, { t: 'warmth', w: Math.round(p.warmth) });
    }
  }

  // a player's snowball or shove landed on one of them
  hurtFoe(f, p, n, now) {
    if (f.state === 'gone' || f.state === 'dizzy' || f.state === 'den') return;
    f.hp -= n;
    f.target = p.id; // now they're after you
    this.broadcast({ t: 'foehurt', id: f.id, hp: Math.max(0, f.hp) });
    if (f.hp <= 0) {
      f.state = 'dizzy';
      f.a = 'dizzy';
      f.until = now + 1600;
      f.killer = p.id;
      this.missionBounty(p, f); // a bounty (lane F4)
    }
  }

  // a loot bag where one went down (its finisher gets first go at it); a cleared camp's chest
  dropLoot(kind, x, z, owner) {
    const id = this.lootId++;
    const now = Date.now();
    const bag = { id, x: r2(x), z: r2(z), kind, owner, openAt: now + 30000, until: now + 120000 };
    this.loot.set(id, bag);
    this.broadcast({ t: 'lootadd', bag: [id, bag.x, bag.z, kind] });
  }

  campCleared(f) {
    if (f.camp === null || f.camp === undefined) return;
    const band = this.foes.filter((g) => g.camp === f.camp);
    if (band.every((g) => g.state === 'gone')) {
      const [x, z] = BANDIT_CAMPS[f.camp];
      this.dropLoot('chest', x, z, f.killer);
      this.broadcast({ t: 'chat', id: 0, text: 'A Grumble Gang camp is cleared! Its chest is open.' });
    }
  }

  // old bags melt away
  sweepLoot(now) {
    for (const [id, b] of this.loot ?? []) {
      if (now > b.until) {
        this.loot.delete(id);
        this.broadcast({ t: 'lootdel', id });
      }
    }
  }

  // search a bag: Flakes (toward the day's cap) and things
  async search(ws, p, id) {
    const b = this.loot?.get(Number(id));
    const now = Date.now();
    if (!b || Math.hypot(b.x - p.x, b.z - p.z) > 2.8) return;
    if (b.owner !== p.id && now < b.openAt) return this.send(ws, { t: 'toast', text: 'Not yours to search yet: whoever beat it gets first go.' });
    this.loot.delete(b.id);
    this.broadcast({ t: 'lootdel', id: b.id });
    const L = LOOT[b.kind];
    const flakes = Math.round(rand(L.flakes[0], L.flakes[1]));
    const items = L.items.filter(([, c]) => Math.random() < c).map(([name]) => name);
    const credited = await this.reward(ws, p, flakes, `wilds:${b.kind}`);
    p.pack = [...(p.pack ?? []), ...items];
    this.send(ws, { t: 'looted', kind: b.kind, flakes: credited, items });
  }

  // rebuilding a knocked-over snowman: hold E nearby (several helpers add up)
  async fix(ws, p, key) {
    const s = this.snowmen.find((x) => x.npc === key);
    if (!s?.down || Math.hypot(s.x - p.x, s.z - p.z) > 2.8) return;
    const now = Date.now();
    if (now - (p.lastFix ?? 0) < 380) return;
    p.lastFix = now;
    s.fix += 0.5;
    s.fixers.add(p.id);
    const k = Math.min(1, s.fix / FIX_NEEDED);
    for (const id of s.fixers) {
      const f = this.players.get(id);
      if (f) this.send(f.ws, { t: 'fix', npc: key, k });
    }
    if (k < 1) return;
    s.down = false;
    this.snowAnim(s, 'rebuild', 1100, 'happy');
    setTimeout(() => !s.down && this.snowAnim(s, 'happy', 1500, 'idle'), 1150);
    const helpers = [...s.fixers].map((id) => this.players.get(id)).filter(Boolean);
    s.fixers = new Set();
    s.fix = 0;
    const def = NPC[key];
    this.broadcast({ t: 'chat', id: s.id, text: line(REBUILT_LINES, def, helpers[0]?.name ?? 'friend', now) });
    for (const h of helpers) {
      await this.reward(h.ws, h, 2, `npc:${key}:rebuild`);
      await this.npcEvent(key, h, 'rebuild', 'helped rebuild me after a snowball');
    }
  }

  // once a day per NPC: yesterday in one diary entry, saved to Engram
  async diary(def) {
    if (!this.memory.live) return;
    const day = yesterday();
    try {
      if (!(await this.ledger().claimDigest(def.key, day))) return;
      const text = digestText(def, day, await this.ledger().digestRows(def.key, day));
      if (text) await this.memory.remember(def.name, text);
    } catch {
      /* try again tomorrow */
    }
  }

  // players whose connection died without a goodbye (sleep, lost network, a reload) stop being ghosts in town
  sweepGhosts(now) {
    for (const p of [...this.players.values()]) {
      if (now - (p.lastSeen ?? now) < GHOST_MS) continue;
      try {
        p.ws.close(4000, 'gone quiet');
      } catch {
        /* already closed */
      }
      this.drop(p.ws);
    }
  }

  async webSocketClose(ws) {
    this.drop(ws);
  }

  async webSocketError(ws) {
    this.drop(ws);
  }

  // get off: the vehicle stays parked where you left it (where it was under you: you've stepped off beside it). The
  // rider says exactly where; that's trusted only if it's close to where it last was
  dismount(p, at = null) {
    const v = p.v && this.vehicles.get(p.v);
    p.v = null;
    if (!v) return;
    let { x, z, ry } = v;
    if (at && Number.isFinite(at.x) && Number.isFinite(at.z) && Math.hypot(at.x - v.x, at.z - v.z) < 6) {
      x = at.x;
      z = at.z;
      ry = Number.isFinite(at.ry) ? at.ry : ry;
    }
    Object.assign(v, { rider: 0, x, z, ry });
    this.broadcast({ t: 'veh', id: v.id, rider: 0, x: r2(v.x), z: r2(v.z), ry: r2(v.ry) });
    this.afterDismount(p, v); // a borrowed ride brought home; your own remembered where you left it
  }

  drop(ws) {
    const p = this.byWs(ws);
    if (!p) return;
    this.dismount(p); // leaving on a vehicle parks it where you were
    this.roadblock(p, false); // (your heat goes with you: lane D)
    this.rememberMe(p); // where you were and what you carry, for next time
    this.unparkGear(p);
    if (p.mission) this.quitMission(p, 'You left town.'); // (its foes and follower go too)
    this.players.delete(p.id);
    this.quests.delete(p.id);
    for (const s of this.snowmen) s.fixers.delete(p.id);
    this.broadcast({ t: 'leave', id: p.id });
    this.ledger().roomCount(this.room, this.players.size).catch(() => {});
    this.stopWorldIfEmpty();
  }
}

Object.assign(TownRoom.prototype, CampMethods); // campfires: server/src/camps.js
Object.assign(TownRoom.prototype, VehicleMethods); // vehicle health: server/src/vehiclehp.js
Object.assign(TownRoom.prototype, HealthMethods); // Health, falls, being run over, the counters: server/src/health.js
Object.assign(TownRoom.prototype, BelongingsMethods); // borrowing, buying, remembering: server/src/belongings.js
Object.assign(TownRoom.prototype, GlideMethods); // gliding off Mount Frosty: server/src/glide.js
Object.assign(TownRoom.prototype, IceMethods); // the frozen sea and the endless ice: server/src/ice.js
Object.assign(TownRoom.prototype, MissionMethods); // missions, step by step: server/src/missions.js (lane F1)
Object.assign(TownRoom.prototype, PloughMethods); // the town plough and the drifts: server/src/plough.js (lane F4)
Object.assign(TownRoom.prototype, PatrolMethods); // heat, the Snow Patrol, the Cooler: server/src/patrol.js (lane D)
Object.assign(TownRoom.prototype, CombatMethods); // gear, throws, swings, the combo, the dodge: server/src/combat.js (lane G)
Object.assign(TownRoom.prototype, FindsMethods); // Golden Flakes, stunt jumps, photo spots: server/src/finds.js (lane F5)

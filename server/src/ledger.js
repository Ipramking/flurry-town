// Ledger: one Durable Object (SQLite) for Flakes balances, daily earn caps, today's leaderboard,
// and a tiny room directory (rooms hold up to 30 players). Server-authoritative: clients never set balances.
import { DurableObject } from 'cloudflare:workers';
import { maxDistance, dailySeed, RUSH_BOUND } from '../../shared/dash-track.js';
import { CHECKPOINTS, FLAKES as RACE_FLAKES, IDEAL, PAR } from '../../shared/race-track.js';
import { ChainWriter, mergeOps } from './chain.js';
import { Walrus } from './walrus.js';
import { SKU } from '../../shared/cosmetics.js';
import { cleanZone, eventsAt } from '../../shared/events.js';
import { SHOP_SKU } from '../../shared/shop.js';
import { COURSES, minSplits, medalFor, PAY } from '../../shared/mountain.js';
import { PROGRAM_S, technical, plausible, cards, payFor } from '../../shared/figure.js';
import { SHIFTS, SIDE_CAP, checkShift } from '../../shared/shifts.js';
import { PLOTS, PLOT_SIZES } from '../../shared/village.js';
import { SPIN_COST, SPINS_PER_DAY, PRIZES, TOTAL } from '../../shared/lucky.js';
import { trophyInfo, HELPER_JOBS, FRIENDS, GAME_NAMES } from '../../shared/trophies.js';
import { MAX_PICKS } from '../../shared/nft.js';
import { priceAfter } from '../../shared/standing.js';
import { unlocksAt } from '../../shared/collectibles.js';

export const DAILY_CAP = 600; // Flakes a wallet can earn per UTC day from jobs, games and loot
export const ROOM_CAP = 30;
const today = () => new Date().toISOString().slice(0, 10);
const BOARD_SIZE = 20; // places on each on-chain board (chain/publish.mjs opens them with 20)

// Per-game result checks: the server recomputes the score from the claim and rejects impossible runs.
// Avalanche Dash (R6): a run scores its distance (no Flakes lie in the canyon any more). A claim can't go further
// than running flat out with as much Rush as the meter allows (shared/dash-track.js), in the time it took. It pays
// by distance, at the end.
export const GAMES = {
  dash: {
    check(c, elapsed) {
      const dur = Number(c.durationMs);
      const dist = Number(c.distance);
      if (!(Number.isFinite(dur) && Number.isFinite(dist) && dur > 0 && dist >= 0)) throw new Error('bad result');
      if (dist > 100000) throw new Error('bad result');
      if (dur > elapsed + 3000) throw new Error('run longer than the clock');
      if (dist > maxDistance(dur / 1000) * RUSH_BOUND + 6) throw new Error('faster than the avalanche allows');
      const score = Math.round(dist);
      return { score, reward: Math.min(40, Math.floor(score / 75)) };
    },
  },
  // Snow Race: a fixed course, so every checkpoint split is checked against a perfect run (shared/race-track.js:
  // always tucked, every boost and trick bonus, no carving); real runs can't get within 15% of it.
  race: {
    lowerIsBetter: true,
    check(c, elapsed) {
      const t = Number(c.timeMs);
      const flakes = Number(c.flakes);
      const splits = c.splits;
      if (!Array.isArray(splits) || splits.length !== CHECKPOINTS.length) throw new Error('bad result');
      if (!(Number.isInteger(flakes) && flakes >= 0 && flakes <= RACE_FLAKES.length)) throw new Error('more Flakes than the course holds');
      let prev = 0;
      splits.forEach((ms, k) => {
        if (!(Number.isFinite(ms) && ms > prev)) throw new Error('bad splits');
        if (ms < IDEAL.splits[k] * 0.85) throw new Error('faster than a perfect run');
        prev = ms;
      });
      if (t !== splits[splits.length - 1]) throw new Error('bad result');
      if (t > elapsed + 3000) throw new Error('run longer than the clock');
      if (t > 15 * 60 * 1000) throw new Error('too slow to count');
      const reward = Math.min(40, 6 + Math.floor(flakes / 2) + Math.max(0, Math.floor((PAR - t) / 1500)));
      return { score: Math.round(t), reward };
    },
  },
};

// Mount Frosty's runs (R7): every gate's split must be in order and no faster than the fastest board could reach it
// (shared/mountain.js); the time is the last split plus 5 s per missed gate. Paid by medal, at the finish.
function mountainRun(course) {
  const mins = minSplits(course);
  return {
    lowerIsBetter: true,
    check(c, elapsed) {
      const t = Number(c.timeMs);
      const misses = Number(c.misses ?? 0);
      const splits = c.splits;
      if (!Array.isArray(splits) || splits.length !== mins.length || !Number.isInteger(misses) || misses < 0 || misses > mins.length) throw new Error('bad result');
      let prev = 0;
      splits.forEach((ms, k) => {
        if (!(Number.isFinite(ms) && ms > prev)) throw new Error('bad splits');
        if (ms < mins[k] * 0.98) throw new Error('faster than any board can go');
        prev = ms;
      });
      if (t !== splits[splits.length - 1] + misses * 5000) throw new Error('bad result');
      if (splits[splits.length - 1] > elapsed + 3000) throw new Error('run longer than the clock');
      if (t > 20 * 60 * 1000) throw new Error('too slow to count');
      const medal = medalFor(course, t / 1000);
      return { score: Math.round(t), reward: Math.round(PAY[medal ?? 'none'] * (COURSES[course].pay ?? 1)) }; // (a short course pays less: lane L5)
    },
  };
}
for (const course of Object.keys(COURSES)) GAMES[course] = mountainRun(course);

// The Frost Cup (lane N5): a minute of figure skating at Frostbite Rink. The server scores the program again from its
// elements (shared/figure.js): nothing more than a minute can hold, artistry no more than 10, the judges' cards from the
// run's own seed; the total is their average x 10, and it pays by the total.
GAMES.figure = {
  check(c, elapsed, seed) {
    if (elapsed < (PROGRAM_S - 4) * 1000) throw new Error('a program lasts a minute');
    if (elapsed > 30 * 60 * 1000) throw new Error('too slow to count');
    if (!plausible(c.elements)) throw new Error('not a program a minute could hold');
    const tech = technical(c.elements);
    const art = Math.max(0, Math.min(10, Number(c.art) || 0));
    const panel = cards(tech, art, Number(seed) || 1);
    const total = Math.round((panel.reduce((a, j) => a + j.score, 0) / panel.length) * 10);
    return { score: total, reward: payFor(total), cards: panel.map((j) => j.score) };
  },
};

// Shift jobs (lane M2): the work is dealt from the run's seed and checked ticket by ticket, dent by dent, bite by bite
// (shared/shifts.js). The pay counts toward the side-job cap, not the games' one, and never goes on a board
for (const job of Object.keys(SHIFTS)) GAMES[`shift:${job}`] = { side: true, check: (c, elapsed, seed) => checkShift(job, c, elapsed, seed) };

// a replay to race against: [[t, s, u, height, phi, spin, flags], ...] at 10 Hz. Cosmetic, but kept sane and small.
function cleanGhost(g, durMs) {
  const samples = g?.samples;
  if (!Array.isArray(samples) || samples.length < 5 || samples.length > durMs / 100 + 40) return null;
  for (const p of samples) if (!Array.isArray(p) || p.length !== 7 || !p.every(Number.isFinite)) return null;
  const data = JSON.stringify({ v: 1, samples });
  return data.length <= 120000 ? data : null;
}

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS balances (
      addr TEXT PRIMARY KEY, name TEXT, flakes INTEGER NOT NULL DEFAULT 0, day TEXT, today INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS earn_log (
      ts INTEGER NOT NULL, addr TEXT NOT NULL, amount INTEGER NOT NULL, source TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, addr TEXT, game TEXT NOT NULL, seed INTEGER NOT NULL, started INTEGER NOT NULL,
      finished INTEGER, score INTEGER, reward INTEGER)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bests (
      game TEXT NOT NULL, addr TEXT NOT NULL, name TEXT, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, addr))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS ghosts (
      game TEXT NOT NULL, addr TEXT NOT NULL, name TEXT, score INTEGER NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (game, addr))`);
    // NPCs: how each one feels about each player, what happened (for the daily diary), today's jobs
    this.sql.exec(`CREATE TABLE IF NOT EXISTS npc_standing (
      npc TEXT NOT NULL, addr TEXT NOT NULL, name TEXT, helped INTEGER NOT NULL DEFAULT 0, hurt INTEGER NOT NULL DEFAULT 0,
      gifts INTEGER NOT NULL DEFAULT 0, missions INTEGER NOT NULL DEFAULT 0, met INTEGER NOT NULL DEFAULT 0,
      first_ms INTEGER, last_ms INTEGER, last_kind TEXT, PRIMARY KEY (npc, addr))`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS npc_events (
      ts INTEGER NOT NULL, day TEXT NOT NULL, npc TEXT NOT NULL, addr TEXT NOT NULL, name TEXT, kind TEXT NOT NULL, detail TEXT)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS npc_events_by_day ON npc_events (npc, day)');
    this.sql.exec(`CREATE TABLE IF NOT EXISTS npc_jobs (
      addr TEXT NOT NULL, npc TEXT NOT NULL, day TEXT NOT NULL, kind TEXT, done INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (addr, npc, day))`);
    this.sql.exec('CREATE TABLE IF NOT EXISTS memory_quota (day TEXT PRIMARY KEY, saves INTEGER NOT NULL DEFAULT 0)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS npc_digests (npc TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (npc, day))');
    // how signed-in players look (for the champion statue)
    this.sql.exec('CREATE TABLE IF NOT EXISTS profiles (addr TEXT PRIMARY KEY, name TEXT, fur TEXT, acc TEXT, at INTEGER)');
    this.rooms = new Map();
    this.arenas = new Map(); // arena room -> { count, open }
    // what goes on-chain next (batched by the alarm), and what went (digests, for "verified on Sui" links)
    this.sql.exec('CREATE TABLE IF NOT EXISTS chain_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, op TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS chain_log (at INTEGER NOT NULL, digest TEXT, ops INTEGER, error TEXT)');
    // wardrobe: looks each wallet has bought (each is also minted as a Cosmetic object in that wallet)
    this.sql.exec('CREATE TABLE IF NOT EXISTS owned (addr TEXT NOT NULL, sku TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (addr, sku))');
    // the phone's Wallet app (lane K): looks won at the Lucky Igloo (the rest were bought), what went on Sui for each
    // player (with the transaction), and the NFTs on their igloo's walls
    this.sql.exec('CREATE TABLE IF NOT EXISTS owned_from (addr TEXT NOT NULL, sku TEXT NOT NULL, src TEXT NOT NULL, PRIMARY KEY (addr, sku))');
    // the time zone of the town each player last joined (its room reports it): Aurora Hour there doubles shift pay (lane M2)
    this.sql.exec('CREATE TABLE IF NOT EXISTS zones (addr TEXT PRIMARY KEY, zone REAL NOT NULL, at INTEGER NOT NULL)');
    // missions done (lane F1): a story mission pays once; a side job a little less each repeat on the same day
    this.sql.exec('CREATE TABLE IF NOT EXISTS missions_done (addr TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL)');
    // things found (lane F5): each Golden Flake, stunt jump and photo spot, once
    this.sql.exec('CREATE TABLE IF NOT EXISTS finds (addr TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (addr, item))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS chain_items (addr TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, label TEXT, digest TEXT, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS gallery (addr TEXT NOT NULL, slot INTEGER NOT NULL, object TEXT NOT NULL, network TEXT NOT NULL, name TEXT, image TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (addr, slot))');
    // homes: the plot each wallet has bought in each town room (one each per room; Igloo Estates sells them)
    this.sql.exec('CREATE TABLE IF NOT EXISTS homes (room TEXT NOT NULL, id INTEGER NOT NULL, addr TEXT NOT NULL, name TEXT, at INTEGER NOT NULL, PRIMARY KEY (room, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS trophies (addr TEXT NOT NULL, key TEXT NOT NULL, rank INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (addr, key))');
    // the world remembers (GTA pass, lane I): where each wallet's vehicles were left, where they were themselves, and what
    // they were carrying
    this.sql.exec('CREATE TABLE IF NOT EXISTS belongings (addr TEXT NOT NULL, kind TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, ry REAL NOT NULL, hp REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (addr, kind))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS spots (addr TEXT PRIMARY KEY, x REAL NOT NULL, z REAL NOT NULL, ry REAL NOT NULL, at INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS carried (addr TEXT NOT NULL, item TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (addr, item))');
    // replays waiting to go to Walrus (then their board post goes on-chain with the blob id)
    this.sql.exec('CREATE TABLE IF NOT EXISTS replay_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, op TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)');
    try {
      this.sql.exec('ALTER TABLE ghosts ADD COLUMN blob TEXT'); // the Walrus blob id of a stored ghost
    } catch {
      /* already there */
    }
    this.walrus = new Walrus(env);
    this.chain = new ChainWriter(env);
    this.chainLock = Promise.resolve(); // one transaction at a time: they share the server's gas coin and GameCap
  }

  withChain(fn) {
    const run = this.chainLock.then(fn, fn);
    this.chainLock = run.catch(() => {});
    return run;
  }

  // ---- on-chain mirror: queue now, send in one batch shortly after
  async queueChain(op) {
    if (!this.chain.on) return;
    this.sql.exec('INSERT INTO chain_queue (op, at) VALUES (?, ?)', JSON.stringify(op), Date.now());
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 20000);
  }

  // ---- Walrus replays: store the ghost, then post the board entry with its blob id
  async queueReplay(post) {
    this.sql.exec('INSERT INTO replay_queue (op, at) VALUES (?, ?)', JSON.stringify(post), Date.now());
    const at = await this.ctx.storage.getAlarm();
    if (!at || at > Date.now() + 3000) await this.ctx.storage.setAlarm(Date.now() + 1500);
  }

  // returns how soon it wants to run again (ms), or Infinity when there's nothing left
  async flushReplays() {
    const rows = this.sql.exec('SELECT id, op, tries FROM replay_queue ORDER BY id LIMIT 3').toArray();
    let failed = 0;
    for (const r of rows) {
      const op = JSON.parse(r.op);
      const g = this.sql.exec('SELECT data, score FROM ghosts WHERE game = ? AND addr = ?', op.game, op.addr).toArray()[0];
      if (!g || g.score !== op.score) {
        // beaten by a newer best before it was stored: post this one as it is (the newer one has its own job)
        this.sql.exec('DELETE FROM replay_queue WHERE id = ?', r.id);
        await this.queueChain(op);
        continue;
      }
      try {
        const body = JSON.stringify({ v: 1, game: op.game, name: op.name, score: op.score, at: Date.now(), ghost: JSON.parse(g.data) });
        const blob = await this.walrus.store(body);
        // only if that ghost is still this run (a newer best may have landed during the upload: it has its own job)
        this.sql.exec('UPDATE ghosts SET blob = ? WHERE game = ? AND addr = ? AND score = ?', blob, op.game, op.addr, op.score);
        this.sql.exec('DELETE FROM replay_queue WHERE id = ?', r.id);
        await this.queueChain({ ...op, replay: blob });
      } catch (e) {
        failed = Math.max(failed, r.tries + 1);
        if (r.tries >= 4) {
          // Walrus kept failing: the score still goes on the board, without a replay
          this.sql.exec('DELETE FROM replay_queue WHERE id = ?', r.id);
          await this.queueChain(op);
        } else this.sql.exec('UPDATE replay_queue SET tries = tries + 1 WHERE id = ?', r.id);
        this.sql.exec('INSERT INTO chain_log (at, error, ops) VALUES (?, ?, ?)', Date.now(), `walrus: ${String(e?.message ?? e).slice(0, 280)}`, 0);
      }
    }
    const left = this.sql.exec('SELECT COUNT(*) AS c FROM replay_queue').toArray()[0].c;
    if (!left) return Infinity;
    return failed ? Math.min(600000, 15000 * 2 ** Math.min(failed, 5)) : 1000;
  }

  async alarm() {
    const replayNext = await this.flushReplays();
    const chainNext = this.chain.on ? await this.flushChain() : Infinity;
    const next = Math.min(replayNext, chainNext);
    if (next < Infinity) await this.ctx.storage.setAlarm(Date.now() + next);
  }

  // send queued chain ops in one batch; returns how soon to run again (ms), or Infinity when the queue is empty
  async flushChain() {
    // chainLimit narrows the batch down while the chain refuses one (to find the op it won't take)
    // (at most 90: the ids go into one statement, and a Durable Object's SQLite takes 100 bound values at most)
    let rows = this.sql.exec('SELECT id, op, tries FROM chain_queue ORDER BY id LIMIT ?', Math.min(90, this.chainLimit ?? 90)).toArray();
    if (!rows.length) return Infinity;
    let ops = mergeOps(rows.map((r) => JSON.parse(r.op)));
    while (ops.length > 90 && rows.length > 1) {
      rows = rows.slice(0, Math.ceil(rows.length / 2));
      ops = mergeOps(rows.map((r) => JSON.parse(r.op)));
    }
    const ids = rows.map((r) => r.id);
    const marks = ids.map(() => '?').join(',');
    try {
      const { digest, sent, done } = await this.withChain(() => this.chain.send(ops));
      this.sql.exec(`DELETE FROM chain_queue WHERE id IN (${marks})`, ...ids);
      this.sql.exec('INSERT INTO chain_log (at, digest, ops) VALUES (?, ?, ?)', Date.now(), digest, sent);
      for (const op of done ?? []) this.noteChain(op, digest);
      this.chainLimit = null; // back to full batches
      const left = this.sql.exec('SELECT COUNT(*) AS c FROM chain_queue').toArray()[0].c;
      this.sql.exec('DELETE FROM chain_log WHERE at < ?', Date.now() - 7 * 86400000);
      return left ? 2000 : Infinity;
    } catch (e) {
      const msg = String(e?.message ?? e);
      this.sql.exec(`UPDATE chain_queue SET tries = tries + 1 WHERE id IN (${marks})`, ...ids);
      this.sql.exec('INSERT INTO chain_log (at, error, ops) VALUES (?, ?, ?)', Date.now(), msg.slice(0, 300), ops.length);
      // the chain ran the batch and said no: one op in it is bad. Halve the batch until it's alone, then drop it.
      if (msg.startsWith('chain tx failed')) {
        if (rows.length > 1) this.chainLimit = Math.ceil(rows.length / 2);
        else {
          this.sql.exec('DELETE FROM chain_queue WHERE id = ? AND tries >= 3', rows[0].id);
          this.chainLimit = null;
        }
        return 2000;
      }
      // the network or the RPC is down: keep everything and back off; only ops a day old are given up on
      this.sql.exec('DELETE FROM chain_queue WHERE tries > 12 AND at < ?', Date.now() - 86400000);
      const tries = Math.max(...rows.map((r) => r.tries + 1));
      return Math.min(600000, 15000 * 2 ** Math.min(tries, 5));
    }
  }

  // a line in a player's on-chain activity (the phone's Wallet app): the newest 60 are kept
  logChain(addr, kind, ref, label, digest) {
    if (!addr) return;
    this.sql.exec('INSERT INTO chain_items (addr, kind, ref, label, digest, at) VALUES (?, ?, ?, ?, ?, ?)', addr, kind, String(ref), String(label).slice(0, 80), digest ?? null, Date.now());
    this.sql.exec('DELETE FROM chain_items WHERE addr = ? AND rowid NOT IN (SELECT rowid FROM chain_items WHERE addr = ? ORDER BY at DESC, rowid DESC LIMIT 60)', addr, addr);
  }

  // after a batch goes through: the looks, trophies and best times in it, for each player's activity
  noteChain(op, digest) {
    if (op.kind === 'grant') this.logChain(op.addr, 'look', op.sku, `${SKU[op.sku]?.name ?? op.sku}: minted to your wallet`, digest);
    else if (op.kind === 'trophy') this.logChain(op.addr, 'trophy', op.key ?? op.title, `${op.title}: trophy minted`, digest);
    else if (op.kind === 'post') this.logChain(op.addr, 'board', op.game, `${GAME_NAMES[op.game] ?? op.game}: your best went on the board`, digest);
  }

  // the phone's Wallet app (lane K): your trophies, looks and Lucky Igloo prizes, each with the Sui transaction it went
  // in when this town writes to Sui ('onchain', 'pending' while it waits in the queue, 'kept' when the town doesn't),
  // and what went on Sui for you lately
  async onchain(addr) {
    const on = !!this.chain.on;
    const network = on ? (this.chain.cfg?.network ?? null) : null;
    const tx = new Map(
      this.sql
        .exec("SELECT kind, ref, digest FROM chain_items WHERE addr = ? AND digest IS NOT NULL AND kind IN ('look', 'trophy') ORDER BY at", addr)
        .toArray()
        .map((r) => [`${r.kind}|${r.ref}`, r.digest]),
    );
    const queued = on ? this.sql.exec('SELECT op FROM chain_queue').toArray().map((r) => JSON.parse(r.op)).filter((op) => op.addr === addr) : [];
    const waiting = (kind, ref) => queued.some((op) => (kind === 'look' ? op.kind === 'grant' && op.sku === ref : op.kind === 'trophy' && (op.key ?? op.title) === ref));
    const state = (kind, ref) => (!on ? 'kept' : tx.has(`${kind}|${ref}`) ? 'onchain' : waiting(kind, ref) ? 'pending' : 'onchain');
    const from = new Map(this.sql.exec('SELECT sku, src FROM owned_from WHERE addr = ?', addr).toArray().map((r) => [r.sku, r.src]));
    const items = [];
    for (const r of this.sql.exec('SELECT key, rank, at FROM trophies WHERE addr = ? ORDER BY at DESC', addr).toArray()) {
      const info = trophyInfo(r.key, r.rank);
      items.push({ kind: 'trophy', key: r.key, name: info?.title ?? r.key, blurb: info?.blurb ?? '', image: info?.image ?? null, at: r.at, state: state('trophy', r.key), digest: tx.get(`trophy|${r.key}`) ?? null });
    }
    for (const r of this.sql.exec('SELECT sku, at FROM owned WHERE addr = ? ORDER BY at DESC', addr).toArray()) {
      const c = SKU[r.sku];
      items.push({ kind: from.get(r.sku) === 'lucky' ? 'prize' : 'look', key: r.sku, name: c?.name ?? r.sku, slot: c?.slot ?? null, fur: c?.kind === 'fur' ? c.item : null, at: r.at, state: state('look', r.sku), digest: tx.get(`look|${r.sku}`) ?? null });
    }
    const activity = this.sql.exec('SELECT kind, label, digest, at FROM chain_items WHERE addr = ? ORDER BY at DESC, rowid DESC LIMIT 25', addr).toArray();
    return { chain: { on, network }, items, activity };
  }

  // the NFTs on a player's igloo walls (lane K3), already checked on Sui by the worker (server/src/nft.js)
  async gallery(addr) {
    return this.sql.exec('SELECT object, network, name, image FROM gallery WHERE addr = ? ORDER BY slot', addr).toArray();
  }
  async setGallery(addr, network, picks) {
    this.sql.exec('DELETE FROM gallery WHERE addr = ?', addr);
    picks.slice(0, MAX_PICKS).forEach((p, i) => this.sql.exec('INSERT INTO gallery (addr, slot, object, network, name, image, at) VALUES (?, ?, ?, ?, ?, ?, ?)', addr, i, p.object, network, p.name, p.image, Date.now()));
    return this.gallery(addr);
  }

  async chainStatus() {
    const pending = this.sql.exec('SELECT COUNT(*) AS c FROM chain_queue').toArray()[0].c;
    const last = this.sql.exec('SELECT at, digest, ops, error FROM chain_log ORDER BY at DESC LIMIT 5').toArray();
    const replays = this.sql.exec('SELECT COUNT(*) AS c FROM replay_queue').toArray()[0].c;
    return { on: this.chain.on, network: this.chain.cfg?.network ?? null, package: this.chain.cfg?.pkg ?? null, town: this.chain.cfg?.town ?? null, boards: this.chain.cfg?.boards ?? null, server: this.chain.address ?? null, pending, last, walrus: { on: this.walrus.on, aggregator: this.walrus.aggregator || null, waiting: replays } };
  }

  // mode 'daily': today's shared track (same seed for everyone, changes at 00:00 UTC); 'random': a one-off track
  async startRun(addr, game, mode = 'daily') {
    if (!GAMES[game]) throw new Error('unknown game');
    const runId = crypto.randomUUID();
    const seed = mode === 'random' ? Math.floor(Math.random() * 2147483647) : dailySeed(today(), this.env.TOKEN_SECRET ?? '');
    this.sql.exec('INSERT INTO runs (id, addr, game, seed, started) VALUES (?, ?, ?, ?, ?)', runId, addr, game, seed, Date.now());
    this.sql.exec('DELETE FROM runs WHERE finished IS NULL AND started < ?', Date.now() - 6 * 60 * 60 * 1000);
    return { runId, seed };
  }

  async finishRun(runId, addr, name, claim) {
    const run = this.sql.exec('SELECT * FROM runs WHERE id = ?', String(runId)).toArray()[0];
    if (!run || run.finished) throw new Error('run not found or already finished');
    if ((run.addr ?? null) !== (addr ?? null)) throw new Error('not your run');
    const game = GAMES[run.game];
    const verdict = game.check(claim, Date.now() - run.started, run.seed);
    const better = (a, b) => (game.lowerIsBetter ? a < b : a > b);
    // the first finish of the day in each game pays double
    const dayStart = Date.parse(`${today()}T00:00:00Z`);
    const first = !!addr && this.sql.exec('SELECT COUNT(*) AS c FROM runs WHERE addr = ? AND game = ? AND finished IS NOT NULL AND started >= ? AND id != ?', addr, run.game, dayStart, run.id).toArray()[0].c === 0;
    // Aurora Hour in the player's town: every job there pays double, shifts too (lane M2)
    const zone = game.side && addr ? this.sql.exec('SELECT zone FROM zones WHERE addr = ? AND at > ?', addr, Date.now() - 6 * 3600000).toArray()[0]?.zone : undefined;
    const aurora = zone !== undefined && eventsAt(run.started, zone).aurora;
    const reward = addr ? verdict.reward * (first ? 2 : 1) * (aurora ? 2 : 1) : 0;
    this.sql.exec('UPDATE runs SET finished = ?, score = ?, reward = ? WHERE id = ?', Date.now(), verdict.score, reward, run.id);
    let best = false;
    let balance = null;
    let prevBest = null;
    if (addr) {
      const prev = this.sql.exec('SELECT score FROM bests WHERE game = ? AND addr = ?', run.game, addr).toArray()[0];
      prevBest = prev?.score ?? null;
      if (!prev || better(verdict.score, prev.score)) {
        best = true;
        this.sql.exec(
          `INSERT INTO bests (game, addr, name, score, at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(game, addr) DO UPDATE SET name = excluded.name, score = excluded.score, at = excluded.at`,
          run.game, addr, name, verdict.score, Date.now(),
        );
      }
      let ghost = false;
      if (best && claim.ghost) {
        const data = cleanGhost(claim.ghost, Number(claim.timeMs ?? claim.durationMs));
        if (data) {
          this.sql.exec(
            `INSERT INTO ghosts (game, addr, name, score, data, at, blob) VALUES (?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(game, addr) DO UPDATE SET name = excluded.name, score = excluded.score, data = excluded.data, at = excluded.at, blob = NULL`,
            run.game, addr, name, verdict.score, data, Date.now(),
          );
          ghost = true;
        }
      }
      if (best && !game.side) {
        const post = { kind: 'post', game: run.game, lower: !!game.lowerIsBetter, addr, name, score: verdict.score, replay: '' };
        const cmpB = game.lowerIsBetter ? '<' : '>';
        const place = this.sql.exec(`SELECT COUNT(*) AS c FROM bests WHERE game = ? AND score ${cmpB} ?`, run.game, verdict.score).toArray()[0].c + 1;
        // only runs that make the on-chain board (its 20 places) send their replay to Walrus
        if (ghost && this.walrus.on && place <= BOARD_SIZE) await this.queueReplay(post);
        else await this.queueChain(post);
      }
      if (reward > 0) balance = await this.earn(addr, name, reward, run.game, { side: !!game.side });
    }
    const cmp = game.lowerIsBetter ? '<' : '>';
    const rank = addr ? this.sql.exec(`SELECT COUNT(*) AS c FROM bests WHERE game = ? AND score ${cmp} ?`, run.game, verdict.score).toArray()[0].c + 1 : null;
    const trophies = best && !game.side ? await this.boardTrophies(addr, name, run.game, rank) : [];
    return { score: verdict.score, reward: balance ? balance.added : 0, capped: !!balance?.capped, best, prevBest, first, aurora, rank, balance: balance?.flakes ?? null, trophies };
  }

  // ---- trophies (shared/trophies.js): each earned once, minted to the player's wallet as a soulbound object
  async award(addr, name, key, rank = 0) {
    if (!addr) return null;
    const info = trophyInfo(key, rank);
    if (!info) return null;
    if (this.sql.exec('SELECT 1 FROM trophies WHERE addr = ? AND key = ?', addr, key).toArray().length) return null;
    this.sql.exec('INSERT INTO trophies (addr, key, rank, at) VALUES (?, ?, ?, ?)', addr, key, info.rank, Date.now());
    const url = String(this.env.PUBLIC_URL ?? 'http://localhost:5173');
    const site = url.endsWith('/') ? url.slice(0, -1) : url;
    await this.queueChain({ kind: 'trophy', key, addr, game: info.game, title: info.title, rank: info.rank, season: today(), image: `${site}/trophies/${info.image}.png` });
    return { key, title: info.title, blurb: info.blurb, image: info.image, rank: info.rank, minted: !!this.chain.on };
  }

  async trophies(addr) {
    if (!addr) return [];
    return this.sql.exec('SELECT key, rank, at FROM trophies WHERE addr = ? ORDER BY at', addr).toArray();
  }

  // a board place: the top three earn the podium trophy, number one the record trophy
  async boardTrophies(addr, name, game, rank) {
    const out = [];
    if (rank === 1) out.push(await this.award(addr, name, `record:${game}`));
    if (rank && rank <= 3) out.push(await this.award(addr, name, `podium:${game}`, rank));
    return out.filter(Boolean);
  }

  async topRuns(game, n = 5) {
    const order = GAMES[game]?.lowerIsBetter ? 'ASC' : 'DESC';
    return this.sql.exec(`SELECT name, score AS n FROM bests WHERE game = ? ORDER BY score ${order} LIMIT ?`, game, n).toArray();
  }

  // the fastest replays for a game, to race against
  async topGhosts(game, n = 3) {
    const order = GAMES[game]?.lowerIsBetter ? 'ASC' : 'DESC';
    return this.sql
      .exec(`SELECT name, score, data, blob FROM ghosts WHERE game = ? ORDER BY score ${order} LIMIT ?`, game, Math.min(5, n))
      .toArray()
      .map((r) => ({ name: r.name, score: r.score, data: JSON.parse(r.data), blob: r.blob ?? null, url: r.blob ? this.walrus.url(r.blob) : null }));
  }

  // uncapped: wheel prizes and refunds skip the daily earn cap and don't count as "collected today"
  // side: shifts and side jobs (lane M2) have a daily cap of their own (SIDE_CAP), apart from the games' one
  async earn(addr, name, amount, source = 'town', { uncapped = false, side = false } = {}) {
    const d = today();
    const row = this.sql.exec('SELECT flakes, day, today FROM balances WHERE addr = ?', addr).toArray()[0];
    let flakes = row?.flakes ?? 0;
    let t = row && row.day === d ? row.today : 0;
    let add = uncapped ? Math.max(0, amount) : Math.max(0, Math.min(amount, DAILY_CAP - t));
    if (side) {
      const since = Date.parse(`${d}T00:00:00Z`);
      const got = this.sql.exec("SELECT COALESCE(SUM(amount), 0) AS s FROM earn_log WHERE addr = ? AND ts >= ? AND source LIKE 'shift:%'", addr, since).toArray()[0].s;
      add = Math.max(0, Math.min(amount, SIDE_CAP - got));
    }
    flakes += add;
    if (!uncapped && !side) t += add;
    this.sql.exec(
      `INSERT INTO balances (addr, name, flakes, day, today) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(addr) DO UPDATE SET name = excluded.name, flakes = excluded.flakes, day = excluded.day, today = excluded.today`,
      addr, name, flakes, d, t,
    );
    if (add > 0) {
      this.sql.exec('INSERT INTO earn_log (ts, addr, amount, source) VALUES (?, ?, ?, ?)', Date.now(), addr, add, source);
      await this.queueChain({ kind: 'credit', addr, name, amount: add, runs: ['dash', 'race', 'sumo'].includes(source) ? 1 : 0 });
    }
    return { flakes, today: t, capped: add < amount, added: add };
  }

  async balance(addr) {
    const r = this.sql.exec('SELECT flakes, day, today FROM balances WHERE addr = ?', addr).toArray()[0];
    return { flakes: r?.flakes ?? 0, today: r && r.day === today() ? r.today : 0 };
  }

  async top(n = 5) {
    return this.sql.exec('SELECT name, today AS n FROM balances WHERE day = ? AND today > 0 ORDER BY today DESC LIMIT ?', today(), n).toArray();
  }

  // Flakes leave a balance only through a spend (gifts to NPCs now; the shop moves on-chain in M5)
  async spend(addr, amount, reason = 'spend') {
    const row = this.sql.exec('SELECT flakes FROM balances WHERE addr = ?', addr).toArray()[0];
    if (!row || row.flakes < amount) return { ok: false, flakes: row?.flakes ?? 0 };
    this.sql.exec('UPDATE balances SET flakes = flakes - ? WHERE addr = ?', amount, addr);
    this.sql.exec('INSERT INTO earn_log (ts, addr, amount, source) VALUES (?, ?, ?, ?)', Date.now(), addr, -amount, reason);
    await this.queueChain({ kind: 'debit', addr, amount });
    return { ok: true, flakes: row.flakes - amount };
  }

  // best score today in a game (for NPC challenges)
  async bestToday(addr, game) {
    const since = Date.parse(`${today()}T00:00:00Z`);
    const lower = !!GAMES[game]?.lowerIsBetter;
    const r = this.sql
      .exec(`SELECT ${lower ? 'MIN' : 'MAX'}(score) AS s FROM runs WHERE addr = ? AND game = ? AND finished >= ? AND score IS NOT NULL`, addr, game, since)
      .toArray()[0];
    return r?.s ?? null;
  }

  // ---- NPCs
  // every one of the townsfolk's standing with a player (lane M4: what standing pays off)
  async standingAll(addr) {
    return Object.fromEntries(this.sql.exec('SELECT * FROM npc_standing WHERE addr = ?', addr).toArray().map((r) => [r.npc, { helped: r.helped, hurt: r.hurt, gifts: r.gifts, missions: r.missions, met: r.met }]));
  }

  async npcStanding(npc, addr) {
    const r = this.sql.exec('SELECT * FROM npc_standing WHERE npc = ? AND addr = ?', npc, addr).toArray()[0];
    return r ? { helped: r.helped, hurt: r.hurt, gifts: r.gifts, missions: r.missions, met: r.met, first: r.first_ms, last: r.last_ms, lastKind: r.last_kind } : null;
  }

  // kind: met | hurt | gift | mission | rebuild. Returns the new standing and whether this was a notable first.
  async npcEvent(npc, addr, name, kind, detail = '') {
    const now = Date.now();
    const day = today();
    if (kind === 'hurt') {
      const n = this.sql.exec("SELECT COUNT(*) AS c FROM npc_events WHERE npc = ? AND addr = ? AND day = ? AND kind = 'hurt'", npc, addr, day).toArray()[0].c;
      if (n >= 3) return { st: await this.npcStanding(npc, addr), capped: true }; // the grudge has a ceiling per day
    }
    const good = ['mission', 'rebuild', 'gift'];
    const had = (kinds) =>
      this.sql.exec(`SELECT 1 FROM npc_events WHERE npc = ? AND addr = ? AND kind IN (${kinds.map(() => '?').join(',')}) LIMIT 1`, npc, addr, ...kinds).toArray().length > 0;
    const firstGood = good.includes(kind) && !had(good);
    const firstHurt = kind === 'hurt' && !had(['hurt']);
    const before = await this.npcStanding(npc, addr);
    this.sql.exec(
      `INSERT INTO npc_standing (npc, addr, name, met, first_ms, last_ms) VALUES (?, ?, ?, 1, ?, ?)
       ON CONFLICT(npc, addr) DO UPDATE SET name = excluded.name, met = 1, last_ms = excluded.last_ms`,
      npc, addr, name, now, now,
    );
    const col = { rebuild: 'helped', hurt: 'hurt', gift: 'gifts', mission: 'missions' }[kind];
    if (col) {
      this.sql.exec(`UPDATE npc_standing SET ${col} = ${col} + 1, last_kind = ? WHERE npc = ? AND addr = ?`, kind, npc, addr);
      await this.queueChain({ kind: 'record', npc, addr, [col]: 1 });
    }
    if (kind !== 'met' || !before) {
      this.sql.exec('INSERT INTO npc_events (ts, day, npc, addr, name, kind, detail) VALUES (?, ?, ?, ?, ?, ?, ?)', now, day, npc, addr, name, kind, String(detail).slice(0, 120));
    }
    const st = await this.npcStanding(npc, addr);
    const goodNow = st.helped + st.missions + st.gifts;
    const goodBefore = before ? before.helped + before.missions + before.gifts : 0;
    const becameFriend = goodBefore < 3 && goodNow >= 3 && st.hurt <= goodNow;
    const trophies = [];
    if (kind === 'mission') {
      const jobs = this.sql.exec('SELECT COALESCE(SUM(missions), 0) AS n FROM npc_standing WHERE addr = ?', addr).toArray()[0].n;
      if (jobs >= HELPER_JOBS) trophies.push(await this.award(addr, name, 'helper'));
    }
    if (becameFriend) {
      const friends = this.sql.exec('SELECT COUNT(*) AS n FROM npc_standing WHERE addr = ? AND helped + missions + gifts >= 3 AND hurt <= helped + missions + gifts', addr).toArray()[0].n;
      if (friends >= FRIENDS) trophies.push(await this.award(addr, name, 'friend'));
    }
    return { st, firstGood, firstHurt, becameFriend, trophies: trophies.filter(Boolean) };
  }

  // whose jobs a player has done today (the Jobs app: lane M5)
  async npcJobsDone(addr, day) {
    return this.sql.exec('SELECT npc FROM npc_jobs WHERE addr = ? AND day = ? AND done = 1', addr, day).toArray().map((r) => r.npc);
  }

  async npcJob(addr, npc, day) {
    return this.sql.exec('SELECT kind, done FROM npc_jobs WHERE addr = ? AND npc = ? AND day = ?', addr, npc, day).toArray()[0] ?? null;
  }

  async setNpcJob(addr, npc, day, kind, done) {
    this.sql.exec(
      `INSERT INTO npc_jobs (addr, npc, day, kind, done) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(addr, npc, day) DO UPDATE SET kind = excluded.kind, done = excluded.done`,
      addr, npc, day, kind, done ? 1 : 0,
    );
  }

  // Engram saves used today (inc > 0 counts one more)
  async memoryQuota(day, inc = 0) {
    if (inc) this.sql.exec('INSERT INTO memory_quota (day, saves) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET saves = saves + ?', day, inc, inc);
    return this.sql.exec('SELECT saves FROM memory_quota WHERE day = ?', day).toArray()[0]?.saves ?? 0;
  }

  // claim the diary for (npc, day): true once, then false (so only one room writes it)
  async claimDigest(npc, day) {
    if (this.sql.exec('SELECT 1 FROM npc_digests WHERE npc = ? AND day = ?', npc, day).toArray().length) return false;
    this.sql.exec('INSERT INTO npc_digests (npc, day) VALUES (?, ?)', npc, day);
    return true;
  }

  async digestRows(npc, day) {
    return this.sql
      .exec(
        `SELECT MAX(name) AS name, SUM(kind = 'rebuild') AS helped, SUM(kind = 'mission') AS missions, SUM(kind = 'gift') AS gifts,
                SUM(kind = 'hurt') AS hurt, COUNT(*) AS n
         FROM npc_events WHERE npc = ? AND day = ? AND kind != 'met' GROUP BY addr ORDER BY n DESC LIMIT 6`,
        npc, day,
      )
      .toArray();
  }

  // what the town is talking about
  async gossip() {
    const one = (q, ...a) => this.sql.exec(q, ...a).toArray()[0] ?? null;
    const since = Date.parse(`${today()}T00:00:00Z`);
    const busy = one('SELECT addr, COUNT(*) AS n FROM runs WHERE addr IS NOT NULL AND started >= ? GROUP BY addr ORDER BY n DESC LIMIT 1', since);
    const busyName = busy ? one('SELECT name FROM balances WHERE addr = ?', busy.addr)?.name ?? null : null;
    return {
      dash: one("SELECT name, score AS n FROM bests WHERE game = 'dash' ORDER BY score DESC LIMIT 1"),
      race: one("SELECT name, score AS n FROM bests WHERE game = 'race' ORDER BY score ASC LIMIT 1"),
      today: one('SELECT name, today AS n FROM balances WHERE day = ? AND today > 0 ORDER BY today DESC LIMIT 1', today()),
      richest: one('SELECT name, flakes AS n FROM balances WHERE flakes > 0 ORDER BY flakes DESC LIMIT 1'),
      busiest: busy && busyName ? { name: busyName, n: busy.n } : null,
    };
  }

  // missions (lane F1): how often a player has done one (ever, and today), recording one, and which they've done
  async missionCounts(addr, id) {
    const since = Date.parse(`${today()}T00:00:00Z`);
    const r = this.sql.exec('SELECT COUNT(*) AS ever, COALESCE(SUM(CASE WHEN at >= ? THEN 1 ELSE 0 END), 0) AS today FROM missions_done WHERE addr = ? AND id = ?', since, addr, id).toArray()[0];
    return { ever: r?.ever ?? 0, today: r?.today ?? 0 };
  }
  async missionDone(addr, id) {
    this.sql.exec('INSERT INTO missions_done (addr, id, at) VALUES (?, ?, ?)', addr, id, Date.now());
  }
  async missionsDone(addr) {
    return this.sql.exec('SELECT DISTINCT id FROM missions_done WHERE addr = ?', addr).toArray().map((r) => r.id);
  }

  // things to find (lane F5): each pays once, ever, and outside the daily cap (there are only so many). The Golden
  // Flakes found unlock what money can't buy (shared/collectibles.js UNLOCKS), kept in the game's own records like gear
  async find(addr, name, item, pay) {
    if (this.sql.exec('SELECT 1 FROM finds WHERE addr = ? AND item = ?', addr, item).toArray().length) return { ok: false, dup: true };
    this.sql.exec('INSERT INTO finds (addr, item, at) VALUES (?, ?, ?)', addr, item, Date.now());
    const paid = await this.earn(addr, name, pay, `find:${item}`, { uncapped: true });
    const golden = this.sql.exec("SELECT COUNT(*) AS n FROM finds WHERE addr = ? AND item LIKE 'flake:%'", addr).toArray()[0].n;
    const unlocked = [];
    for (const u of unlocksAt(golden)) {
      if (this.sql.exec('SELECT 1 FROM owned WHERE addr = ? AND sku = ?', addr, u.sku).toArray().length) continue;
      this.sql.exec('INSERT INTO owned (addr, sku, at) VALUES (?, ?, ?)', addr, u.sku, Date.now());
      unlocked.push(u.sku);
    }
    return { ok: true, ...paid, golden, unlocked, owned: unlocked.length ? await this.owned(addr) : null };
  }
  async finds(addr) {
    return this.sql.exec('SELECT item FROM finds WHERE addr = ?', addr).toArray().map((r) => r.item);
  }
  // dev hook (RPC from /dev/finds, local runs only): everything found so far by one wallet, as given: n Golden Flakes,
  // the first ones but `skip`
  async devFinds(addr, flakes, skip = -1) {
    this.sql.exec('DELETE FROM finds WHERE addr = ?', addr);
    for (let i = 0, n = 0; n < flakes; i++) {
      if (i === skip) continue;
      this.sql.exec('INSERT INTO finds (addr, item, at) VALUES (?, ?, ?)', addr, `flake:${i}`, Date.now());
      n++;
    }
    return { ok: true };
  }

  // a town room saying which time zone a player is playing in (their town's, not the client's word)
  async seenIn(addr, zone) {
    this.sql.exec('INSERT INTO zones (addr, zone, at) VALUES (?, ?, ?) ON CONFLICT(addr) DO UPDATE SET zone = excluded.zone, at = excluded.at', addr, cleanZone(zone), Date.now());
  }

  async setLook(addr, name, fur, acc) {
    this.sql.exec(
      `INSERT INTO profiles (addr, name, fur, acc, at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(addr) DO UPDATE SET name = excluded.name, fur = excluded.fur, acc = excluded.acc, at = excluded.at`,
      addr, name, fur, JSON.stringify(acc ?? []), Date.now(),
    );
  }

  // the Avalanche Dash record holder, dressed as they last played (for the plaza statue)
  async champion() {
    const r = this.sql
      .exec("SELECT b.name, b.score, p.fur, p.acc FROM bests b LEFT JOIN profiles p ON p.addr = b.addr WHERE b.game = 'dash' ORDER BY b.score DESC LIMIT 1")
      .toArray()[0];
    if (!r) return null;
    let acc = [];
    try {
      acc = JSON.parse(r.acc ?? '[]');
    } catch {
      acc = [];
    }
    return { name: r.name, score: r.score, game: 'dash', fur: r.fur ?? 'eef3fa', acc };
  }

  // arena matchmaking: an open lobby with space, else a new arena
  async pickArena(mode = 'sumo') {
    for (const [name, a] of this.arenas) if (name.startsWith(`${mode}-`) && a.open && a.count < 8) return name;
    let n = 1;
    while (this.arenas.has(`${mode}-${n}`) && this.arenas.get(`${mode}-${n}`).count > 0) n++;
    const name = `${mode}-${n}`;
    this.arenas.set(name, { count: 0, open: true });
    return name;
  }

  async arenaStatus(name, count, open) {
    this.arenas.set(name, { count, open });
  }

  // arena wins count up on the game's board (higher is better)
  async addWin(addr, name, game) {
    this.sql.exec(
      `INSERT INTO bests (game, addr, name, score, at) VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(game, addr) DO UPDATE SET name = excluded.name, score = score + 1, at = excluded.at`,
      game, addr, name, Date.now(),
    );
    const wins = this.sql.exec('SELECT score FROM bests WHERE game = ? AND addr = ?', game, addr).toArray()[0]?.score ?? 1;
    await this.queueChain({ kind: 'post', game, lower: false, addr, name, score: wins, replay: '' });
    const rank = this.sql.exec('SELECT COUNT(*) AS c FROM bests WHERE game = ? AND score > ?', game, wins).toArray()[0].c + 1;
    const out = [await this.award(addr, name, `win:${game}`), ...(await this.boardTrophies(addr, name, game, rank))];
    return out.filter(Boolean);
  }

  // Lucky Igloo: pay a spin, draw it on-chain (Sui Random), pay out Flakes or a cosmetic
  async spinWheel(addr, name) {
    const since = Date.parse(`${today()}T00:00:00Z`);
    const used = this.sql.exec("SELECT COUNT(*) AS c FROM earn_log WHERE addr = ? AND source = 'lucky:spin' AND ts >= ?", addr, since).toArray()[0].c;
    if (used >= SPINS_PER_DAY) return { ok: false, error: `That's ${SPINS_PER_DAY} spins today. The igloo opens again tomorrow!` };
    const paid = await this.spend(addr, SPIN_COST, 'lucky:spin');
    if (!paid.ok) return { ok: false, error: `A spin costs ${SPIN_COST} Flakes.` };
    let draw;
    if (this.chain.canSpin) {
      try {
        draw = await this.withChain(() => this.chain.spin(addr));
      } catch {
        await this.earn(addr, name, SPIN_COST, 'lucky:refund', { uncapped: true });
        return { ok: false, error: 'The wheel is stuck. Your Flakes are back: try again in a moment.' };
      }
    } else {
      // no chain configured (offline dev): a server-side draw, marked as such (no digest)
      const roll = Math.floor(Math.random() * TOTAL);
      let slot = 0;
      for (let acc = 0; slot < PRIZES.length; slot++) {
        acc += PRIZES[slot].weight;
        if (roll < acc) break;
      }
      draw = { slot, flakes: PRIZES[slot].flakes, sku: PRIZES[slot].sku, roll, digest: null };
    }
    let won = draw.flakes;
    let item = null;
    if (draw.sku) {
      const owns = this.sql.exec('SELECT 1 FROM owned WHERE addr = ? AND sku = ?', addr, draw.sku).toArray().length > 0;
      if (!owns) {
        this.sql.exec('INSERT INTO owned (addr, sku, at) VALUES (?, ?, ?)', addr, draw.sku, Date.now());
        this.sql.exec("INSERT OR REPLACE INTO owned_from (addr, sku, src) VALUES (?, ?, 'lucky')", addr, draw.sku);
        await this.queueChain({ kind: 'grant', addr, sku: draw.sku });
        item = draw.sku;
      } else won += SKU[draw.sku]?.price ?? 50; // already yours: its value in Flakes instead
    }
    if (draw.digest) this.logChain(addr, 'spin', String(draw.slot), `Lucky Igloo: won ${item ? SKU[item]?.name ?? item : won ? `${won} Flakes` : 'a snowball'}`, draw.digest);
    let balance = paid.flakes;
    if (won > 0) balance = (await this.earn(addr, name, won, 'lucky', { uncapped: true })).flakes;
    const trophy = PRIZES[draw.slot].weight / TOTAL <= 0.01 ? await this.award(addr, name, 'jackpot') : null;
    return { ok: true, slot: draw.slot, flakes: won, item, roll: draw.roll, digest: draw.digest, balance, spinsLeft: SPINS_PER_DAY - used - 1, owned: await this.owned(addr), trophies: trophy ? [trophy] : [] };
  }

  // what the world remembers for a wallet (lane I): { vehicles: [{ kind, x, z, ry, hp }], spot: { x, z, ry } | null,
  // carried: { item: n } }
  async remembered(addr) {
    const vehicles = this.sql.exec('SELECT kind, x, z, ry, hp FROM belongings WHERE addr = ?', addr).toArray();
    const spot = this.sql.exec('SELECT x, z, ry FROM spots WHERE addr = ?', addr).toArray()[0] ?? null;
    const carried = Object.fromEntries(this.sql.exec('SELECT item, n FROM carried WHERE addr = ?', addr).toArray().map((r) => [r.item, r.n]));
    return { vehicles, spot, carried };
  }

  // remember some of it: { vehicles: [{ kind, x, z, ry, hp }], spot: { x, z, ry }, carried: { item: n } }
  async remember(addr, { vehicles = null, spot = null, carried = null } = {}) {
    const now = Date.now();
    for (const v of vehicles ?? []) {
      this.sql.exec('INSERT INTO belongings (addr, kind, x, z, ry, hp, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(addr, kind) DO UPDATE SET x = excluded.x, z = excluded.z, ry = excluded.ry, hp = excluded.hp, at = excluded.at', addr, String(v.kind), Number(v.x), Number(v.z), Number(v.ry) || 0, Number(v.hp) || 100, now);
    }
    if (spot) this.sql.exec('INSERT INTO spots (addr, x, z, ry, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(addr) DO UPDATE SET x = excluded.x, z = excluded.z, ry = excluded.ry, at = excluded.at', addr, Number(spot.x), Number(spot.z), Number(spot.ry) || 0, now);
    if (carried) {
      this.sql.exec('DELETE FROM carried WHERE addr = ?', addr);
      for (const [item, n] of Object.entries(carried)) if (n > 0) this.sql.exec('INSERT INTO carried (addr, item, n) VALUES (?, ?, ?)', addr, String(item).slice(0, 40), Math.min(999, Math.floor(n)));
    }
    return { ok: true };
  }

  async owned(addr) {
    return this.sql.exec('SELECT sku FROM owned WHERE addr = ?', addr).toArray().map((r) => r.sku);
  }

  // buy something with Flakes: the price leaves the balance and it's yours. A look (shared/cosmetics.js) is also
  // minted to your wallet as a Cosmetic; gear from the Powder Garage (shared/shop.js) stays in the game's records
  // off: a friend's discount, worked out by the town (lane M4; never more than MAX_OFF)
  async buy(addr, name, sku, off = 0) {
    const look = SKU[sku];
    const item = look ?? SHOP_SKU[sku];
    if (item?.unlock) return { ok: false, error: `Not for sale: find ${item.unlock} Golden Flakes to unlock it.` };
    if (!item || item.price <= 0) return { ok: false, error: 'That one is not for sale.' };
    const price = priceAfter(item.price, off);
    if (this.sql.exec('SELECT 1 FROM owned WHERE addr = ? AND sku = ?', addr, sku).toArray().length) return { ok: false, error: 'Already yours!' };
    const paid = await this.spend(addr, price, `shop:${sku}`);
    if (!paid.ok) return { ok: false, error: `You need ${price} Flakes for that.`, flakes: paid.flakes };
    this.sql.exec('INSERT INTO owned (addr, sku, at) VALUES (?, ?, ?)', addr, sku, Date.now());
    if (look) await this.queueChain({ kind: 'grant', addr, sku });
    return { ok: true, flakes: paid.flakes, owned: await this.owned(addr) };
  }

  // dev hook (RPC from /dev/homes, local runs only): every plot in a town room back on the market
  async freeHomes(room) {
    this.sql.exec('DELETE FROM homes WHERE room = ?', room);
    return { ok: true };
  }

  // the homes sold in a town room: [{ id, addr, name }]
  async homes(room) {
    return this.sql.exec('SELECT id, addr, name FROM homes WHERE room = ?', room).toArray();
  }

  // buy a plot from Igloo Estates: one home per wallet per town, each plot sold once
  async buyHome(room, id, addr, name, off = 0) {
    const plot = PLOTS.find((p) => p.id === Number(id));
    if (!plot) return { ok: false, error: 'There is no such plot.' };
    const size = PLOT_SIZES[plot.size];
    if (this.sql.exec('SELECT 1 FROM homes WHERE room = ? AND addr = ?', room, addr).toArray().length) return { ok: false, error: 'You already have an igloo in this town.' };
    if (this.sql.exec('SELECT 1 FROM homes WHERE room = ? AND id = ?', room, plot.id).toArray().length) return { ok: false, error: 'Someone has just bought that one!' };
    const price = priceAfter(size.price, off); // (a friend's discount: lane M4)
    const paid = await this.spend(addr, price, `home:${room}:${plot.id}`);
    if (!paid.ok) return { ok: false, error: `A ${size.name.toLowerCase()} igloo costs ${price.toLocaleString('en-US')} Flakes. Keep working!`, flakes: paid.flakes };
    this.sql.exec('INSERT INTO homes (room, id, addr, name, at) VALUES (?, ?, ?, ?, ?)', room, plot.id, addr, name, Date.now());
    return { ok: true, flakes: paid.flakes, id: plot.id, homes: await this.homes(room) };
  }

  // a town for someone in time zone tz (hours ahead of UTC): one with room in the same zone (to the hour), or an
  // empty one, or a new one. Everyone in a town shares its day and night, and its townsfolk keep its hours
  async pickRoom(tz) {
    const zone = Math.round(cleanZone(tz));
    this.roomZones ??= new Map();
    for (const [name, count] of this.rooms) if (count > 0 && count < ROOM_CAP && this.roomZones.get(name) === zone) return name;
    for (const [name, count] of this.rooms) {
      if (count === 0) {
        this.roomZones.set(name, zone);
        return name;
      }
    }
    const name = `town-${this.rooms.size + 1}`;
    this.rooms.set(name, 0);
    this.roomZones.set(name, zone);
    return name;
  }

  async roomCount(name, count) {
    this.rooms.set(name, count);
  }
}

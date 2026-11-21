// Ledger: one Durable Object (SQLite) for Flakes balances, daily earn caps, today's leaderboard,
// and a tiny room directory (rooms hold up to 30 players). Server-authoritative: clients never set balances.
import { DurableObject } from 'cloudflare:workers';
import { maxDistance, flakesWithin, dailySeed } from '../../shared/dash-track.js';
import { CHECKPOINTS, FLAKES as RACE_FLAKES, IDEAL, PAR } from '../../shared/race-track.js';

export const DAILY_CAP = 300; // Flakes a wallet can earn per UTC day (town + games)
export const ROOM_CAP = 30;
const today = () => new Date().toISOString().slice(0, 10);

// Per-game result checks: the server recomputes the score from the claim and rejects impossible runs.
// Avalanche Dash: the track is rebuilt from the run's seed (shared/dash-track.js), so a claim can't exceed the
// distance the speed curve allows in that time, or the Flakes that actually lie on that stretch of canyon.
export const GAMES = {
  dash: {
    check(c, elapsed, seed) {
      const dur = Number(c.durationMs);
      const dist = Number(c.distance);
      const flakes = Number(c.flakes);
      if (!(Number.isFinite(dur) && Number.isFinite(dist) && Number.isInteger(flakes) && dur > 0 && dist >= 0 && flakes >= 0)) throw new Error('bad result');
      if (dist > 100000) throw new Error('bad result');
      if (dur > elapsed + 3000) throw new Error('run longer than the clock');
      if (dist > maxDistance(dur / 1000) * 1.02 + 6) throw new Error('faster than the avalanche allows');
      if (flakes > flakesWithin(seed, dist)) throw new Error('more Flakes than the track holds');
      const score = Math.round(dist) + flakes * 10;
      return { score, reward: Math.min(40, Math.floor(score / 60)) };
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
    this.rooms = new Map();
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
    const reward = addr ? verdict.reward : 0;
    this.sql.exec('UPDATE runs SET finished = ?, score = ?, reward = ? WHERE id = ?', Date.now(), verdict.score, reward, run.id);
    let best = false;
    let balance = null;
    if (addr) {
      const prev = this.sql.exec('SELECT score FROM bests WHERE game = ? AND addr = ?', run.game, addr).toArray()[0];
      if (!prev || better(verdict.score, prev.score)) {
        best = true;
        this.sql.exec(
          `INSERT INTO bests (game, addr, name, score, at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(game, addr) DO UPDATE SET name = excluded.name, score = excluded.score, at = excluded.at`,
          run.game, addr, name, verdict.score, Date.now(),
        );
      }
      if (best && claim.ghost) {
        const data = cleanGhost(claim.ghost, Number(claim.timeMs ?? claim.durationMs));
        if (data) {
          this.sql.exec(
            `INSERT INTO ghosts (game, addr, name, score, data, at) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(game, addr) DO UPDATE SET name = excluded.name, score = excluded.score, data = excluded.data, at = excluded.at`,
            run.game, addr, name, verdict.score, data, Date.now(),
          );
        }
      }
      if (reward > 0) balance = await this.earn(addr, name, reward, run.game);
    }
    const cmp = game.lowerIsBetter ? '<' : '>';
    const rank = addr ? this.sql.exec(`SELECT COUNT(*) AS c FROM bests WHERE game = ? AND score ${cmp} ?`, run.game, verdict.score).toArray()[0].c + 1 : null;
    return { score: verdict.score, reward: balance ? balance.added : 0, capped: !!balance?.capped, best, rank, balance: balance?.flakes ?? null };
  }

  async topRuns(game, n = 5) {
    const order = GAMES[game]?.lowerIsBetter ? 'ASC' : 'DESC';
    return this.sql.exec(`SELECT name, score AS n FROM bests WHERE game = ? ORDER BY score ${order} LIMIT ?`, game, n).toArray();
  }

  // the fastest replays for a game, to race against
  async topGhosts(game, n = 3) {
    const order = GAMES[game]?.lowerIsBetter ? 'ASC' : 'DESC';
    return this.sql
      .exec(`SELECT name, score, data FROM ghosts WHERE game = ? ORDER BY score ${order} LIMIT ?`, game, Math.min(5, n))
      .toArray()
      .map((r) => ({ name: r.name, score: r.score, data: JSON.parse(r.data) }));
  }

  async earn(addr, name, amount, source = 'town') {
    const d = today();
    const row = this.sql.exec('SELECT flakes, day, today FROM balances WHERE addr = ?', addr).toArray()[0];
    let flakes = row?.flakes ?? 0;
    let t = row && row.day === d ? row.today : 0;
    const add = Math.max(0, Math.min(amount, DAILY_CAP - t));
    flakes += add;
    t += add;
    this.sql.exec(
      `INSERT INTO balances (addr, name, flakes, day, today) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(addr) DO UPDATE SET name = excluded.name, flakes = excluded.flakes, day = excluded.day, today = excluded.today`,
      addr, name, flakes, d, t,
    );
    if (add > 0) this.sql.exec('INSERT INTO earn_log (ts, addr, amount, source) VALUES (?, ?, ?, ?)', Date.now(), addr, add, source);
    return { flakes, today: t, capped: add < amount, added: add };
  }

  async balance(addr) {
    const r = this.sql.exec('SELECT flakes, day, today FROM balances WHERE addr = ?', addr).toArray()[0];
    return { flakes: r?.flakes ?? 0, today: r && r.day === today() ? r.today : 0 };
  }

  async top(n = 5) {
    return this.sql.exec('SELECT name, today AS n FROM balances WHERE day = ? AND today > 0 ORDER BY today DESC LIMIT ?', today(), n).toArray();
  }

  async pickRoom() {
    for (const [name, count] of this.rooms) if (count < ROOM_CAP) return name;
    const name = `town-${this.rooms.size + 1}`;
    this.rooms.set(name, 0);
    return name;
  }

  async roomCount(name, count) {
    this.rooms.set(name, count);
  }
}

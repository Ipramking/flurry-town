// Ledger: one Durable Object (SQLite) for Flakes balances, daily earn caps, today's leaderboard,
// and a tiny room directory (rooms hold up to 30 players). Server-authoritative: clients never set balances.
import { DurableObject } from 'cloudflare:workers';

export const DAILY_CAP = 300; // Flakes a wallet can earn per UTC day from the town
export const ROOM_CAP = 30;
const today = () => new Date().toISOString().slice(0, 10);

export class Ledger extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS balances (
      addr TEXT PRIMARY KEY, name TEXT, flakes INTEGER NOT NULL DEFAULT 0, day TEXT, today INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS earn_log (
      ts INTEGER NOT NULL, addr TEXT NOT NULL, amount INTEGER NOT NULL, source TEXT NOT NULL)`);
    this.rooms = new Map();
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
    return { flakes, today: t, capped: add < amount };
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

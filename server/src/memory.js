// NPC long-term memory through Engram (the owner's memory layer on Walrus).
// Live standing stays in the Ledger (instant); Engram keeps what matters for good: notable firsts and a daily diary
// per NPC. A team-scoped key (save + recall only) lives in ENGRAM_API_KEY. It is never logged.
// Engram's free team plan allows 150 saves a day, so we budget SAVE_BUDGET and stop quietly at the limit.
// Saves take a few seconds (database + Walrus), so they run one at a time in the background; nobody waits on them.
// Recalls are prefetched when a player walks up to an NPC, so talking never waits on the network either.
// Without a key everything still works: NPCs just have no diary to quote from.
const SAVE_BUDGET = 40;
const RECALL_MS = 6000;
const SAVE_MS = 20000;
const CACHE_MS = 10 * 60 * 1000;
const today = () => new Date().toISOString().slice(0, 10);

export class NpcMemory {
  constructor(env, ledger) {
    this.key = env.ENGRAM_API_KEY || '';
    this.url = (env.ENGRAM_URL || 'https://engram-pearl.vercel.app').replace(/\/$/, '');
    this.ledger = ledger;
    this.cache = new Map();
    this.inflight = new Map();
    this.queue = Promise.resolve();
    this.down = 0; // back off after auth errors or the service being unreachable
  }

  get live() {
    return !!this.key && Date.now() > this.down;
  }

  headers() {
    return { 'content-type': 'application/json', Authorization: `Bearer ${this.key}` };
  }

  // queue one memory, saved as "[NPC] text"; resolves to { ok, id?, capped?, offline? }
  remember(npcName, text) {
    const job = this.queue.then(() => this.save(npcName, text));
    this.queue = job.catch(() => {});
    return job;
  }

  async save(npcName, text) {
    if (!this.live) return { ok: false, offline: true };
    const day = today();
    if ((await this.ledger.memoryQuota(day, 0)) >= SAVE_BUDGET) return { ok: false, capped: true };
    await this.ledger.memoryQuota(day, 1);
    const t0 = Date.now();
    try {
      const res = await fetch(`${this.url}/api/remember`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ text: `[${npcName}] ${text}`.slice(0, 600), type: 'person' }),
        signal: AbortSignal.timeout(SAVE_MS),
      });
      const body = await res.json().catch(() => ({}));
      console.log(`[memory] save for ${npcName}: ${res.status}${body.code ? ` ${body.code}` : ''} in ${Date.now() - t0} ms`);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) this.down = Date.now() + 10 * 60 * 1000;
        return { ok: false, status: res.status, code: body.code };
      }
      // forget cached recalls for this NPC so the next talk sees the new memory
      for (const k of this.cache.keys()) if (k.startsWith(`${npcName}|`)) this.cache.delete(k);
      return { ok: true, id: body.id ?? null };
    } catch (e) {
      const slow = e?.name === 'TimeoutError';
      console.log(`[memory] save for ${npcName} ${slow ? 'timed out' : 'failed'} after ${Date.now() - t0} ms`);
      if (!slow) this.down = Date.now() + 30 * 1000; // unreachable: rest a little; slow is just slow
      return { ok: false, error: slow ? 'timeout' : 'unreachable' };
    }
  }

  // what this NPC already remembers about someone (from the cache), or null if not fetched yet
  cached(npcName, about) {
    const hit = this.cache.get(`${npcName}|${about}`);
    return hit && Date.now() - hit.at < CACHE_MS ? hit.rows : null;
  }

  // fetch (or refresh) what this NPC remembers about someone: [{ text, at }], newest first
  recall(npcName, about) {
    if (!this.live) return Promise.resolve([]);
    const k = `${npcName}|${about}`;
    const hit = this.cached(npcName, about);
    if (hit) return Promise.resolve(hit);
    if (this.inflight.has(k)) return this.inflight.get(k);
    const job = this.fetchRecall(npcName, about).finally(() => this.inflight.delete(k));
    this.inflight.set(k, job);
    return job;
  }

  async fetchRecall(npcName, about) {
    try {
      const res = await fetch(`${this.url}/api/recall`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ query: `${npcName} ${about}`, topK: 8, format: 'json' }),
        signal: AbortSignal.timeout(RECALL_MS),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) this.down = Date.now() + 10 * 60 * 1000;
        return [];
      }
      const body = await res.json();
      const tag = `[${npcName}]`;
      const rows = (body.results ?? [])
        .filter((r) => typeof r.text === 'string' && r.text.startsWith(tag) && r.text.includes(about))
        .map((r) => ({ text: r.text.slice(tag.length).trim(), at: r.createdAt ?? null }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
      this.cache.set(`${npcName}|${about}`, { at: Date.now(), rows });
      return rows;
    } catch {
      return [];
    }
  }
}

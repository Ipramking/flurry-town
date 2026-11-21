// NPC long-term memory through Engram (the owner's memory layer on Walrus).
// Live standing stays in the Ledger (instant); Engram keeps what matters for good: notable firsts and a daily diary
// per NPC. A team-scoped key (save + recall only) lives in ENGRAM_API_KEY. It is never logged.
// Engram's free team plan allows 150 saves a day, so we budget SAVE_BUDGET and stop quietly at the limit.
// Without a key everything still works: NPCs just have no diary to quote from.
const SAVE_BUDGET = 40;
const RECALL_MS = 1500;
const SAVE_MS = 5000;
const CACHE_MS = 10 * 60 * 1000;
const today = () => new Date().toISOString().slice(0, 10);

export class NpcMemory {
  constructor(env, ledger) {
    this.key = env.ENGRAM_API_KEY || '';
    this.url = (env.ENGRAM_URL || 'https://engram-pearl.vercel.app').replace(/\/$/, '');
    this.ledger = ledger;
    this.cache = new Map();
    this.down = 0; // back off for a while after errors
  }

  get live() {
    return !!this.key && Date.now() > this.down;
  }

  headers() {
    return { 'content-type': 'application/json', Authorization: `Bearer ${this.key}` };
  }

  // save one memory as "[NPC] text"; returns { ok, id?, capped?, offline? }
  async remember(npcName, text) {
    if (!this.live) return { ok: false, offline: true };
    const day = today();
    const used = await this.ledger.memoryQuota(day, 0);
    if (used >= SAVE_BUDGET) return { ok: false, capped: true };
    await this.ledger.memoryQuota(day, 1);
    try {
      const res = await fetch(`${this.url}/api/remember`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ text: `[${npcName}] ${text}`.slice(0, 600), type: 'person' }),
        signal: AbortSignal.timeout(SAVE_MS),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) this.down = Date.now() + 10 * 60 * 1000;
        return { ok: false, status: res.status, code: body.code };
      }
      // drop cached recalls about this NPC so the next talk sees the new memory
      for (const k of this.cache.keys()) if (k.startsWith(`${npcName}|`)) this.cache.delete(k);
      return { ok: true, id: body.id ?? null };
    } catch {
      this.down = Date.now() + 60 * 1000;
      return { ok: false, error: 'unreachable' };
    }
  }

  // what this NPC remembers about someone: [{ text, at }] (newest first), cached for a few minutes
  async recall(npcName, about) {
    if (!this.live) return [];
    const k = `${npcName}|${about}`;
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.rows;
    try {
      const res = await fetch(`${this.url}/api/recall`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify({ query: `${npcName} ${about}`, topK: 6, format: 'json' }),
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
      this.cache.set(k, { at: Date.now(), rows });
      return rows;
    } catch {
      return [];
    }
  }
}

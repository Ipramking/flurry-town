// Optional AI flavour for NPC lines: a small Cloudflare Workers AI model rewrites the template line in the NPC's
// voice. The template line is always the fallback (no binding, error, slow answer, or anything that fails the checks).
// Enable by adding an AI binding ("ai": { "binding": "AI" }) to wrangler.jsonc. It needs a Cloudflare login, so it's
// off in plain local dev. The free daily allowance is plenty for short lines.
const MODEL = '@cf/meta/llama-3.2-3b-instruct';
const TIMEOUT_MS = 1800;
const BANNED = /(https?:|www\.|0x[0-9a-f]{8,}|\bkill|\bhate\b|\bstupid|\bidiot|\bdamn|\bhell\b|\bsex|\bdrug)/i;

export async function flavour(env, npc, draft, facts = []) {
  if (!env.AI) return draft;
  const system = [
    `You are ${npc.name}, a ${npc.kind} NPC in Flurry Town, a cozy snowy game. You are ${npc.voice}.`,
    'Rewrite the line you are given in your own voice. Keep every name and number exactly as written.',
    'At most two short sentences, under 200 characters. Friendly and family-safe. No emojis, no quotes, no stage directions.',
  ].join(' ');
  const user = `${facts.length ? `What you know: ${facts.join(' ')}\n` : ''}Line: ${draft}`;
  try {
    const run = env.AI.run(MODEL, { messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_tokens: 70, temperature: 0.7 });
    const out = await Promise.race([run, new Promise((r) => setTimeout(() => r(null), TIMEOUT_MS))]);
    let text = String(out?.response ?? '').replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ');
    if (!text || text.length > 220 || BANNED.test(text)) return draft;
    // names and numbers from the draft must survive the rewrite
    const must = draft.match(/\b[A-Z][a-z]+\b|\d[\d,.]*/g) ?? [];
    const keep = must.filter((w) => !['I', 'A', 'The', 'Oh', 'Hmph', 'Psst', 'Whoa', 'Mm', 'Eh', 'Hiii', 'Hear'].includes(w));
    if (keep.some((w) => !text.includes(w))) return draft;
    return text;
  } catch {
    return draft;
  }
}

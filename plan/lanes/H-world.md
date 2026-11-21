# Lane H: World (NPCs, missions, memory, events)

The town reacts to you. Yeti and snowman NPCs remember who helped or hurt them, who tops the boards and who keeps
trying. Missions are short (1–3 min), rotate daily and lean on the real-time clock. Memory has two layers: live in the
Ledger Durable Object, durable in Engram on Walrus (see "NPC memory" in the plan README).

## Parts
- [ ] **A7** snowman NPC model in Blender (coal eyes, carrot nose, scarf, stick arms; idle/talk/wave/knocked-over/rebuilt clips)
- [ ] **H1** NPC agents in the town room: 6 yeti townsfolk (the old bots get names, homes and routines) + 3–4 snowmen;
      talk prompt (E), speech bubbles, a dialogue panel with choices
- [ ] **H2** missions (daily rotation, server-checked):
  - find a lost item
  - deliver hot cocoa before it cools
  - rebuild a knocked-over snowman (co-op)
  - light the lanterns at dusk (night only)
  - "beat N m in the Dash for me"
  - photograph the aurora
- [ ] **H3** reputation: help/hurt/gift events change per-NPC standing; helpers get discounts and secret missions,
      people they hold a grudge against get refusals and higher prices (playful, never punishing)
- [ ] **H4** memory adapter: `remember(npc, text)` / `recall(npc, query)` over Engram REST (save+recall key in
      `ENGRAM_API_KEY`), daily digests + notable firsts under the free-plan limit; offline stand-in when no key
- [ ] **H5** dialogue: template lines with memory slots (always on) + optional Workers AI rewrite in the NPC's voice
      (2 sentences, PG, short names only, falls back to the template)
- [ ] **H6** gossip: today's top scorers, the richest yeti, "most determined" (lowest scorer, said kindly), streaks
- [ ] **H7** champion statue in the plaza wearing the weekly #1's look
- [ ] **H8** world events on the UTC clock: Aurora Hour (rare Flakes), Blizzard Night, Avalanche Alarm (town defence)

## Rules
- No NPC line shows a full wallet address, and nothing unkind about a real player. Teasing stays friendly.
- Engram saves are counted per UTC day and capped below the plan limit.
- The Engram key is a server secret. It lives in `server/.dev.vars` locally and in a Wrangler secret in production.
  It is never logged or printed, and never pasted in chat.

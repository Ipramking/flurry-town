# Working on Flurry Town

Flurry Town is being built by several people (and their AI coding agents) at once. These are the house rules. They
apply to everyone, human or AI, and they override any tool's defaults.

## Where the work is

- **The plan:** `docs/gta/`.
  - `README.md`: the lanes, their order and the owner's decisions.
  - `CHECKLIST.md`: who's on what, and what's done.
  - `lane-*.md`: each lane, part by part, with its checks.
- **The work up for grabs** is in the GitHub issues, one per part. Assign yourself before you start, and put your name
  in the part's **Started** column in `docs/gta/CHECKLIST.md`.
- **Branches:** branch from `dev` and open your pull request into `dev`. `main` is the owner's.
- **One part per pull request** where you can. Small and finished beats big and half-done.

## The rules

### Commits and pull requests

1. **No AI attribution, anywhere.**
   - No `Co-Authored-By:` lines for an AI.
   - No `Claude-Session:` (or any other agent) links.
   - No "Generated with ..." footers.
   - This goes for commit messages, pull request descriptions and comments.
   - Many tools add these by default: turn them off.
2. **Commit messages say what changed for the player, in plain words.** See `git log` for the house style.
3. **Don't rewrite shared history.** No force-pushing `dev` or `main`, and no rebasing other people's commits.

### Pushing and deploying

4. **Push only your own branch, then open a pull request.** Never push to `dev` or `main` directly.
5. **Never deploy.** The owner alone does:
   - the Cloudflare deploy;
   - Sui package publishes (testnet or mainnet);
   - Walrus uploads.

### Secrets and tokens

6. **Never commit a secret.**
   - `server/.dev.vars`, `.dev-env`, `.env*`, keystores and `.sui/` are gitignored; keep them that way.
   - If you add a new secret, add its name (never its value) to the README's setup section.
7. **Never print a secret's value**, not even partly masked, in a terminal, log, issue, pull request or chat. Say
   whether it's set, or show its name or length.
8. **Never ask anyone for a private key, a seed phrase or a password, and never paste one.** If one turns up anywhere,
   say so straight away, delete it, and tell the owner so they can rotate it.
9. **Tests make their own throwaway wallets** (`new Ed25519Keypair()`, as `server/test/*.mjs` do). Never use a real
   wallet's key in a test.
10. **`art/refs/` is the official Lofi brand art: reference only.** Never commit, upload or publish it.

### Working with AI agents: managing tokens

11. **Search before you read.** Use grep or a search tool to find the lines you need, then read only those parts of a
    file. Don't read whole big files (`client/src/main.js` is about 2,000 lines).
12. **Keep output short:** `tail`, `grep` or `head` long logs. Don't paste big files or logs into a chat; summarise
    them.
13. **Test what you touched while you work** (the one test file), and run the full suite once before the pull request.
14. **Don't start agents or workflows you don't need.** Every agent costs tokens.

### Local servers

15. **The owner's own copy runs on ports 5173 (game) and 8787 (server).** Never start, stop or restart anything on
    those ports. Run yours on others (we use 5174 and 8788).
16. **Server tests** (`server/test/*.mjs`) run against `wrangler dev` with `DEV_TOOLS=1` in `server/.dev.vars`. That
    turns on the test hooks (`/dev/clock`, `/dev/grant` and the rest), and only on 127.0.0.1.
    - Point the tests at your server with `API=http://127.0.0.1:8788`.
    - Point the game at it with `VITE_API=http://127.0.0.1:8788`.

### The game's own rules (design)

17. **The Flakes rule.** In the owner's words: "i dont want them to get flakes without earning it or doing something bad
    for it".
    - **Where Flakes come from:** work (jobs, missions, finishing games, glides, rare loot).
    - **Never free:** never just picked up, never handed out.
    - **Where Flakes go:** fines and repairs spend them.
    - **Betting** moves Flakes between players and never makes new ones.
18. **The server decides anything that pays, hurts or settles a bet.** Never trust the client for those. Check what it
    claims (speed, position, timing), as `server/src/glide.js` and the run checks do.
19. **Everything that pays counts against the daily cap** (the town's `reward()`).
20. **Family-friendly cartoon mischief.** No guns, no blood, nobody dies: you get knocked out (not killed) and caught
    (not arrested at gunpoint).
21. **GTA's loop, our own game.** No names, characters, maps, UI or looks copied from GTA or any other game.
22. **No real money** in betting or buying power: Flakes only.
23. **PC only:** keyboard and mouse. No phone layout needed.
24. **Nothing floats.** After you place anything on the ground, run `node tools/float-check.mjs`. New buildings get a
    terrain pad (see lane A).
25. **The valley ends at its rim, 300 m from the middle** (measured square-on: max(|x|, |z|)). Past it the land runs
    down to the frozen sea and the endless ice (lane Q, `shared/worldmap.js`: SHORE, the box). Build in the valley;
    the sea ice is for the ice's own things.

## Before you open a pull request

- `npx vite build` in `client/` passes.
- **The tests:** the server tests your change touches pass against your `wrangler dev`, and so does
  `node tools/route-check.mjs` if you touched roads or places.
- **Anything you can see:** a screenshot or two in the pull request (`client/tools/*.mjs` take them headless).
- **The paperwork:**
  - the part's status in its lane file;
  - the checklist row;
  - "Closes #N" for its issue.
- **Your commits:** no AI attribution lines (rule 1), and no secrets (rule 6).

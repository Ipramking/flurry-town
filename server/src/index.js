// Flurry Town Worker: HTTP routes (health, sign-in, room join) and WebSocket hand-off to TownRoom.
import { TownRoom } from './town.js';
import { Ledger } from './ledger.js';
import { ArenaRoom } from './arena.js';
import { issueNonce, checkNonce, signToken, verifySignIn, isAddress, readToken } from './auth.js';
import { checkNfts } from './nft.js';

const shortName = (addr) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;

export { TownRoom, Ledger, ArenaRoom };

function corsFor(req, env) {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = String(env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  // local dev only: when the Worker itself runs on localhost, any localhost page (random test ports) may call it
  const local = ['127.0.0.1', 'localhost'].includes(new URL(req.url).hostname);
  const devLocal = local && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
  if (!allowed.includes(origin) && !devLocal) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', Vary: 'Origin' };
}

const json = (data, status, cors) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsFor(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!env.TOKEN_SECRET) return json({ error: 'server not configured (TOKEN_SECRET missing)' }, 500, cors);
    try {
      if (url.pathname === '/health') return json({ ok: true }, 200, cors);

      if (url.pathname === '/auth/nonce') {
        const addr = url.searchParams.get('addr') ?? '';
        if (!isAddress(addr)) return json({ error: 'bad address' }, 400, cors);
        return json({ nonce: await issueNonce(env.TOKEN_SECRET, addr) }, 200, cors);
      }

      if (url.pathname === '/auth/verify' && req.method === 'POST') {
        const { addr, nonce, signature } = await req.json();
        if (!isAddress(addr) || typeof signature !== 'string') return json({ error: 'bad request' }, 400, cors);
        if (!(await checkNonce(env.TOKEN_SECRET, addr, nonce))) return json({ error: 'sign-in expired, try again' }, 401, cors);
        try {
          await verifySignIn(addr, nonce, signature);
        } catch {
          return json({ error: 'signature check failed' }, 401, cors);
        }
        return json({ token: await signToken(env.TOKEN_SECRET, { addr: addr.toLowerCase() }) }, 200, cors);
      }

      // games: the server hands out a seeded run, then checks the result (guests may play, but earn nothing)
      if (url.pathname.startsWith('/runs/') && req.method === 'POST') {
        const who = await readToken(env.TOKEN_SECRET, (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
        const ledger = env.LEDGER.get(env.LEDGER.idFromName('main'));
        const body = await req.json();
        if (url.pathname === '/runs/start') return json(await ledger.startRun(who?.addr ?? null, String(body.game), body.mode === 'random' ? 'random' : 'daily'), 200, cors);
        if (url.pathname === '/runs/finish') {
          const r = await ledger.finishRun(body.runId, who?.addr ?? null, who ? shortName(who.addr) : 'guest', body);
          return json(r, 200, cors);
        }
      }

      // the phone's Wallet app (lane K): what the game put on Sui for you, and the NFTs on your igloo's walls
      if (url.pathname.startsWith('/me/')) {
        const who = await readToken(env.TOKEN_SECRET, (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
        if (!who) return json({ error: 'Sign in with your Sui wallet first.' }, 401, cors);
        const ledger = env.LEDGER.get(env.LEDGER.idFromName('main'));
        if (url.pathname === '/me/onchain' && req.method === 'GET') return json(await ledger.onchain(who.addr), 200, cors);
        if (url.pathname === '/me/gallery' && req.method === 'GET') return json({ picks: await ledger.gallery(who.addr) }, 200, cors);
        if (url.pathname === '/me/gallery' && req.method === 'POST') {
          const body = await req.json().catch(() => ({}));
          try {
            const network = String(body.network ?? '');
            const picks = await checkNfts(env, network, who.addr, body.objects);
            return json({ picks: await ledger.setGallery(who.addr, network, picks) }, 200, cors);
          } catch (e) {
            return json({ error: String(e?.message ?? e) }, 400, cors);
          }
        }
        return json({ error: 'not found' }, 404, cors);
      }

      if (url.pathname === '/boards') {
        const ledger = env.LEDGER.get(env.LEDGER.idFromName('main'));
        const [flakes, dash, race] = await Promise.all([ledger.top(5), ledger.topRuns('dash', 5), ledger.topRuns('race', 5)]);
        return json({ flakes, dash, race }, 200, cors);
      }

      if (url.pathname === '/ghosts') {
        const game = String(url.searchParams.get('game') ?? '');
        if (game !== 'race') return json({ ghosts: [] }, 200, cors);
        const ledger = env.LEDGER.get(env.LEDGER.idFromName('main'));
        return json({ ghosts: await ledger.topGhosts(game, Number(url.searchParams.get('n') ?? 3)) }, 200, cors);
      }

      if (url.pathname === '/join') {
        const room = await env.LEDGER.get(env.LEDGER.idFromName('main')).pickRoom(url.searchParams.get('tz'));
        return json({ room }, 200, cors);
      }

      // test hook for local runs only: give a wallet Flakes. Needs DEV_TOOLS=1 AND the Worker itself on localhost,
      // so it can never run in production.
      if (url.pathname === '/dev/grant' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const addr = String(url.searchParams.get('addr') ?? '').toLowerCase();
        if (!isAddress(addr)) return json({ error: 'bad address' }, 400, cors);
        // (side=1: Flakes as if from shifts, under the side-job cap: lane M2's test fills the cap with it)
        const side = url.searchParams.get('side') === '1';
        const r = await env.LEDGER.get(env.LEDGER.idFromName('main')).earn(addr, shortName(addr), Math.min(300, Number(url.searchParams.get('n') ?? 100)), side ? 'shift:dev' : 'dev', { side });
        return json(r, 200, cors);
      }

      // test hook for local runs only: every plot in a town room back on the market (the homes test needs some free)
      if (url.pathname === '/dev/homes' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        await env.LEDGER.get(env.LEDGER.idFromName('main')).freeHomes(room);
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceHomes();
        return json(r, 200, cors);
      }

      // test hook for local runs only: a player's stars, set (lane D's test: the response at each level)
      if (url.pathname === '/dev/heat' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        return json(await env.TOWN.get(env.TOWN.idFromName(room)).forceHeat(Number(url.searchParams.get('id')), Number(url.searchParams.get('n')), url.searchParams.get('off') === '1'), 200, cors);
      }

      // test hook for local runs only: every knocked-over snowman in a town room back up (lane G's test tidies up)
      if (url.pathname === '/dev/upright' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        return json(await env.TOWN.get(env.TOWN.idFromName(room)).forceUpright(), 200, cors);
      }

      // test hook for local runs only: what a wallet has found (lane F5): its first n Golden Flakes (all but skip=i),
      // nothing else
      if (url.pathname === '/dev/finds' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const addr = String(url.searchParams.get('addr') ?? '').toLowerCase();
        const n = Math.max(0, Math.min(50, Number(url.searchParams.get('flakes')) || 0));
        if (!/^0x[0-9a-f]{64}$/.test(addr)) return json({ error: 'bad addr' }, 400, cors);
        const skip = Number(url.searchParams.get('skip') ?? -1);
        return json(await env.LEDGER.get(env.LEDGER.idFromName('main')).devFinds(addr, n, Number.isInteger(skip) ? skip : -1), 200, cors);
      }

      // test hook for local runs only: hold the townsfolk's clock at an hour (h=0..24, storm=0..1), or clear it
      // test hook for local runs only: a mission for a town to run (lane F1's test brings its own, every step kind)
      if (url.pathname === '/dev/mission' && req.method === 'POST' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const body = await req.json().catch(() => ({}));
        return json(await env.TOWN.get(env.TOWN.idFromName(room)).registerDevMission(String(body.id ?? 'dev'), body.def), 200, cors);
      }

      // test hook for local runs only: the townsfolk may ask everyone in a town for help again now (lane M3)
      if (url.pathname === '/dev/ask' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        return json(await env.TOWN.get(env.TOWN.idFromName(room)).forceAsks(), 200, cors);
      }

      if (url.pathname === '/dev/clock' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const h = url.searchParams.get('h');
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceClock(h === 'clear' || h === null ? null : { hour: Number(h) % 24, storm: Number(url.searchParams.get('storm') ?? 0) });
        return json(r, 200, cors);
      }

      // test hook for local runs only: set a player's Warmth (w) and Health (hp) by id in a town room
      if (url.pathname === '/dev/vitals' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const num = (k) => (url.searchParams.has(k) ? Number(url.searchParams.get(k)) : NaN);
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceVitals(num('id'), num('w'), num('hp'));
        return json(r, 200, cors);
      }

      // test hook for local runs only: lend a townsfolk's vehicle (id) to a player (to: their id; 0 takes it back)
      if (url.pathname === '/dev/lend' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceLend(Number(url.searchParams.get('id')), Number(url.searchParams.get('to') ?? 0), Number(url.searchParams.get('ms') ?? 0));
        return json(r, 200, cors);
      }

      // test hook for local runs only: how long a vehicle breakdown lasts in a town room (ms=…, or clear for 3 minutes)
      if (url.pathname === '/dev/wrecks' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceWrecks(url.searchParams.get('ms'));
        return json(r, 200, cors);
      }

      // test hook for local runs only: force a world event in a town room (on=1|0, or clear to follow the clock)
      if (url.pathname === '/dev/event' && env.DEV_TOOLS === '1' && ['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const on = url.searchParams.get('on');
        const r = await env.TOWN.get(env.TOWN.idFromName(room)).forceEvent(String(url.searchParams.get('name')), on === 'clear' ? null : on === '1');
        return json(r, 200, cors);
      }

      // what's mirrored on Sui (public ids, queue size, recent transaction digests)
      if (url.pathname === '/chain') {
        return json(await env.LEDGER.get(env.LEDGER.idFromName('main')).chainStatus(), 200, cors);
      }

      if (url.pathname === '/arena/join') {
        const want = url.searchParams.get('mode');
        const mode = want === 'snowball' || want === 'brawl' ? want : 'sumo';
        const room = await env.LEDGER.get(env.LEDGER.idFromName('main')).pickArena(mode);
        return json({ room }, 200, cors);
      }

      if (url.pathname === '/arena-ws') {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected a websocket' }, 426, cors);
        const origin = req.headers.get('Origin');
        if (origin && !Object.keys(cors).length) return json({ error: 'origin not allowed' }, 403, {});
        const room = url.searchParams.get('room') ?? 'sumo-1';
        if (!/^(sumo|snowball|brawl)-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const stub = env.ARENA.get(env.ARENA.idFromName(room));
        const fwd = new Request(req, { headers: new Headers(req.headers) });
        fwd.headers.set('x-room', room);
        return stub.fetch(fwd);
      }

      if (url.pathname === '/ws') {
        if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected a websocket' }, 426, cors);
        const origin = req.headers.get('Origin');
        if (origin && !Object.keys(cors).length) return json({ error: 'origin not allowed' }, 403, {});
        const room = url.searchParams.get('room') ?? 'town-1';
        if (!/^town-\d{1,3}$/.test(room)) return json({ error: 'bad room' }, 400, cors);
        const stub = env.TOWN.get(env.TOWN.idFromName(room));
        const fwd = new Request(req, { headers: new Headers(req.headers) });
        fwd.headers.set('x-room', room);
        return stub.fetch(fwd);
      }

      return json({ error: 'not found' }, 404, cors);
    } catch (e) {
      return json({ error: String(e?.message ?? e) }, 400, cors);
    }
  },
};

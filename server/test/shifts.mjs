// Shift jobs (lane M2) against `wrangler dev` (DEV_TOOLS=1): each job deals its shift from the run's seed, pays for the
// work the server can check (shared/shifts.js) and refuses what no hands could do; the pay counts toward the side-job
// cap (400 a day), not the games' one; guests play for nothing.
import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { SHIFTS, COUNTER, tickets, patience, MIN_TAP, dents, bites, FISH, SIDE_CAP } from '../../shared/shifts.js';

const API = process.env.API ?? 'http://127.0.0.1:8788';
const ORIGIN = 'http://localhost:5173';
let fails = 0;
const ok = (c, msg) => {
  console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!c) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const signIn = async () => {
  const kp = new Ed25519Keypair();
  const addr = kp.getPublicKey().toSuiAddress();
  const { nonce } = await (await fetch(`${API}/auth/nonce?addr=${addr}`, { headers: { Origin: ORIGIN } })).json();
  const { signature } = await kp.signPersonalMessage(new TextEncoder().encode(`Flurry Town sign-in: ${nonce}`));
  const { token } = await (await fetch(`${API}/auth/verify`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ addr, nonce, signature }) })).json();
  return { addr, token };
};
const post = (token, path, body) => fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const start = async (token, job) => {
  const t0 = Date.now();
  const r = await (await post(token, '/runs/start', { game: `shift:${job}` })).json();
  return { ...r, t0 };
};
// finish once the server's clock has caught up with the claim (a claim can't run ahead of the shift)
const finish = async (token, run, claim, lastMs) => {
  const wait = run.t0 + lastMs + 250 - Date.now();
  if (wait > 0) await sleep(wait);
  return post(token, '/runs/finish', { runId: run.runId, ...claim });
};
const refused = async (token, run, claim, why, lastMs = 0) => {
  const wait = run.t0 + lastMs + 250 - Date.now(); // (so it's refused for the reason given, not for running ahead)
  if (wait > 0) await sleep(wait);
  const r = await post(token, '/runs/finish', { runId: run.runId, ...claim });
  ok(r.status === 400, `refused: ${why} (${(await r.json()).error ?? r.status})`);
};

const a = await signIn();
ok(!!a.token, 'a worker signs in');

// ---- the counter jobs: an honest few tickets (a human pace: 600 ms an item), one missed
for (const job of Object.keys(COUNTER)) {
  const run = await start(a.token, job);
  ok(!!run.runId && Number.isFinite(run.seed), `${SHIFTS[job].title}: a shift is dealt`);
  const list = tickets(job, run.seed);
  const log = [];
  let t = 0;
  for (let i = 0; i < 3; i++) {
    if (i === 1) {
      t += patience(list[i].steps.length); // this customer gave up waiting
      log.push([i, t, 0]);
    } else {
      t += list[i].steps.length * 600;
      log.push([i, t, 1]);
    }
  }
  if (job === 'barista') {
    const fast = [[0, list[0].steps.length * MIN_TAP - 50, 1]];
    await refused(a.token, run, { log: fast }, 'a ticket done faster than hands can go');
    await refused(a.token, run, { log: [[0, 900, 0]] }, 'a customer who gave up too soon');
    await refused(a.token, run, { log: [[1, 5000, 1]] }, 'skipping a ticket');
    await refused(a.token, run, { log: [[0, 60000, 1]] }, 'a ticket done long after the customer left');
  }
  const r = await finish(a.token, run, { log }, t);
  const v = await r.json();
  ok(r.status === 200 && v.score === 2 && v.reward === 2 * 2, `${SHIFTS[job].title}: 2 done and 1 missed pays ${v.reward} (2 Flakes, doubled for the day's first shift)`);
}

// ---- the garage hand: knock out the first dents, each while it's there
{
  const run = await start(a.token, 'mechanic');
  const list = dents(run.seed);
  await refused(a.token, run, { hits: [[0, list[0].at - 200]] }, 'a dent knocked out before it appeared');
  await refused(a.token, run, { hits: [[0, list[0].at + list[0].life + 500]] }, 'a dent knocked out after it had set');
  await refused(a.token, run, { hits: [[0, list[0].at + 300], [0, list[0].at + 600]] }, 'the same dent twice');
  // two dents up at once, knocked 80 ms apart (each one there at the time)
  const k = list.findIndex((d, i) => list[i + 1] && list[i + 1].at + 200 <= d.at + d.life);
  ok(k >= 0, 'two dents are up at the same time somewhere in the shift');
  if (k >= 0) {
    const t1 = list[k + 1].at + 200;
    const before = list.slice(0, k).map((d, i) => [i, d.at + 400]);
    await refused(a.token, run, { hits: [...before, [k, t1], [k + 1, t1 + 80]] }, 'two knocks closer than a mallet swings', t1 + 80);
  }
  const hits = list.slice(0, 4).map((d, i) => [i, d.at + 400]);
  const r = await finish(a.token, run, { hits }, hits[hits.length - 1][1]);
  const v = await r.json();
  ok(r.status === 200 && v.score === 4 && v.reward === 2 * 2, `Garage hand: 4 dents pay ${v.reward} (2, doubled)`);
}

// ---- ice fishing: strike while the fish is on
{
  const run = await start(a.token, 'fishing');
  const list = bites(run.seed);
  await refused(a.token, run, { catches: [[0, list[0].at - 100]] }, 'striking before the bite');
  await refused(a.token, run, { catches: [[0, list[0].at + list[0].window + 400]] }, 'striking after the fish had gone');
  await refused(a.token, run, { catches: [[0, list[0].at + 50]] }, 'a strike faster than anyone reacts');
  const catches = list.slice(0, 2).map((b, i) => [i, b.at + 300]);
  const pay = list.slice(0, 2).reduce((s, b) => s + FISH[b.fish].pay, 0);
  const r = await finish(a.token, run, { catches }, catches[1][1]);
  const v = await r.json();
  ok(r.status === 200 && v.score === pay && v.reward === pay * 2, `Ice fishing: ${list.slice(0, 2).map((b) => FISH[b.fish].name).join(' and ')} pay ${v.reward} (${pay}, doubled)`);
}

// ---- Aurora Hour in your own town doubles shift pay (the town's room says which zone you play in)
{
  const c = await signIn();
  const now = new Date();
  let z = 22.5 - (now.getUTCHours() + now.getUTCMinutes() / 60); // a zone where it's half past ten at night now
  while (z < -12) z += 24;
  while (z > 14) z -= 24;
  z = Math.round(z * 4) / 4;
  const { room } = await (await fetch(`${API}/join?tz=${z}`)).json();
  const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${room}`, { headers: { Origin: ORIGIN } });
  const inbox = [];
  ws.onmessage = (e) => inbox.push(JSON.parse(e.data));
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: 'hello', token: c.token, name: 'Night baker', tz: z }));
  for (let i = 0; i < 100 && !inbox.some((m) => m.t === 'welcome'); i++) await sleep(50);
  await sleep(300); // (the room tells the ledger which zone)
  const run = await start(c.token, 'baker');
  const list = tickets('baker', run.seed);
  let t = 0;
  const log = [0, 1].map((i) => [i, (t += list[i].steps.length * 600), 1]);
  const v = await (await finish(c.token, run, { log }, t)).json();
  ws.close();
  ok(v.aurora === true && v.reward === 2 * 2 * 2, `Aurora Hour in your town (zone ${z}): 2 loaves pay ${v.reward} (2, doubled for the day's first shift and again for the aurora)`);
}

// ---- the side-job cap: its own 400 a day, apart from the games' 600
{
  const b = await signIn();
  const g1 = await (await fetch(`${API}/dev/grant?addr=${b.addr}&n=300&side=1`)).json();
  const g2 = await (await fetch(`${API}/dev/grant?addr=${b.addr}&n=95&side=1`)).json();
  ok(g1.added === 300 && g2.added === 95, `395 Flakes from side jobs today (${g1.added} + ${g2.added})`);
  const run = await start(b.token, 'barista');
  const list = tickets('barista', run.seed);
  let t = 0;
  const log = [0, 1, 2, 3, 4].map((i) => [i, (t += list[i].steps.length * 600), 1]);
  const v = await (await finish(b.token, run, { log }, t)).json();
  ok(v.reward === SIDE_CAP - 395 && v.capped === true && v.balance === SIDE_CAP, `a shift worth 12 adds only the ${v.reward} left under the cap (balance ${v.balance}, capped)`);
  const games = await (await fetch(`${API}/dev/grant?addr=${b.addr}&n=100`)).json();
  ok(games.added === 100 && games.today === 100, `the games' cap is untouched: 100 more from games (${games.today} of 600 today)`);
}

// ---- guests play for nothing
{
  const run = await start(null, 'sorter');
  const list = tickets('sorter', run.seed);
  const t = list[0].steps.length * 600;
  const v = await (await finish(null, run, { log: [[0, t, 1]] }, t)).json();
  ok(v.score === 1 && v.reward === 0, 'a guest sorts a parcel and is paid nothing');
}

console.log(fails ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);

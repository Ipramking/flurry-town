// Missions (lane F1): story missions and repeatable side jobs, as data. A giver, and a list of steps the server runs
// (server/src/missions.js) and checks one by one (the Flakes rule):
//   goto     { at: [x, z], r }                  reach a place
//   talk     { npc, line }                       speak to someone
//   collect  { items: [[x, z], ...], item }      pick things up
//   deliver  { item, to: npc, line } | { item, at, r }   take it to someone, or somewhere
//   escort   { npc, at, r }                      one of the townsfolk follows you there: don't lose them
//   chase    { from: [x, z], seconds, kind }     someone runs: catch them before the time's up
//   race     { at, r, seconds }                  get there before the time's up
//   survive  { seconds, at?, r? }                hold out (and stay in the area)
//   defend   { at, r, foes, seconds, lives }     raiders head for a spot: snowball them before they get there
// Any step: text (the objective line); checkpoint (a fail goes back to the last one); seconds (a timer: chase, race,
// survive and defend need one). A mission: { title, giver, intro, steps, pay, side (a repeatable side job), needs }.
import { STORIES } from './stories.js';

export const STEP_KINDS = ['goto', 'talk', 'collect', 'deliver', 'escort', 'chase', 'race', 'survive', 'defend', 'bounty', 'rescue', 'taxi', 'plough'];
export const SIDE_DECAY = 0.75; // a side job pays a little less each repeat on the same day

// story missions pay once (a replay is for fun); side jobs pay under the side-job cap, a quarter less each repeat today
export function missionPay(def, { ever = 0, today = 0 } = {}) {
  if (!def?.side) return ever ? 0 : (def?.pay ?? 0);
  return Math.round((def.pay ?? 0) * SIDE_DECAY ** today);
}

// what's wrong with a mission's shape, if anything (the content test and the dev hook use it)
export function badMission(def) {
  if (!def || typeof def !== 'object') return 'not a mission';
  if (!def.title || !Array.isArray(def.steps) || !def.steps.length || def.steps.length > 12) return 'a mission needs a title and 1 to 12 steps';
  if (!(Number(def.pay) >= 0) || def.pay > 200) return 'pay must be 0 to 200 Flakes';
  const pt = (a) => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite);
  for (const [i, s] of def.steps.entries()) {
    const bad = (why) => `step ${i + 1} (${s?.kind}): ${why}`;
    if (!STEP_KINDS.includes(s?.kind)) return bad('unknown kind');
    if (!s.text) return bad('needs a text');
    if ((s.kind === 'goto' || s.kind === 'race') && !pt(s.at)) return bad('needs at');
    if (s.kind === 'talk' && !s.npc) return bad('needs an npc');
    if (s.kind === 'collect' && !(Array.isArray(s.items) && s.items.length && s.items.length <= 10 && s.items.every(pt))) return bad('needs 1 to 10 items');
    if (s.kind === 'deliver' && !s.to && !pt(s.at)) return bad('needs to (an npc) or at');
    if (s.kind === 'escort' && (!s.npc || !pt(s.at))) return bad('needs an npc and at');
    if (s.kind === 'chase' && !pt(s.from)) return bad('needs from');
    if (s.kind === 'defend' && (!pt(s.at) || !(s.foes > 0 && s.foes <= 8))) return bad('needs at and 1 to 8 foes');
    if (s.kind === 'bounty' && (!s.foe || !(s.count > 0 && s.count <= 10))) return bad('needs a foe kind and a count (1 to 10)');
    if (s.kind === 'rescue' && (!pt(s.from) || !pt(s.at))) return bad('needs from (where they are) and at (where to take them)');
    if (s.kind === 'taxi' && (!s.npc || !pt(s.at))) return bad('needs a passenger (npc) and at');
    if (s.kind === 'plough' && !(s.count > 0 && s.count <= 80)) return bad('needs a count of stretches (1 to 80)');
    if (['chase', 'race', 'survive', 'defend', 'rescue', 'taxi'].includes(s.kind) && !(s.seconds > 0 && s.seconds <= 600)) return bad('needs seconds (up to 600)');
  }
  return null;
}

// every mission, by id: the story arcs (lane F2) and the side jobs (lane F4)
export const MISSIONS = { ...STORIES };

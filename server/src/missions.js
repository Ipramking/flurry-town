// Missions (lane F1), mixed into the TownRoom: the server runs each player's mission step by step (shared/missions.js)
// and checks every step itself: where they are, who they spoke to, what they picked up, who followed them, who they
// caught, how long they held out. Timers, checkpoints (a fail goes back to the last one) and fail conditions (out of
// time, knocked out, the one you were escorting lost); then the pay, once for a story mission, and under the side-job
// cap (a little less each repeat today) for a side job.
import { MISSIONS, missionPay, badMission } from '../../shared/missions.js';
import { FOES } from '../../shared/wilds.js';
import { WAYPOINTS, STATIC_OBSTACLES } from './townmap.js';
import { NPC, TALK_RANGE, whereIs } from './npcs.js';

const r2 = (v) => Math.round(v * 100) / 100;
const far = (a, x, z) => Math.hypot(a.x - x, a.z - z);
const STEP_MS = 250; // how often a step is looked at
const CATCH_R = 2.5; // close enough to catch a runner
const LOST_MS = 8000; // an escort more than 30 m away for this long is lost

// out of the big things (igloos, the tree): followers and runners don't walk through walls
function pushOut(e) {
  for (const [ox, oz, orr] of STATIC_OBSTACLES) {
    const d = Math.hypot(e.x - ox, e.z - oz);
    if (d < orr + 0.5 && d > 0.001) {
      e.x = ox + ((e.x - ox) / d) * (orr + 0.5);
      e.z = oz + ((e.z - oz) / d) * (orr + 0.5);
    }
  }
}

export const MissionMethods = {
  missionDef(id) {
    return MISSIONS[id] ?? this.devMissions?.get(id) ?? null;
  },

  // tests (DEV_TOOLS): a mission to run, checked for shape first
  registerDevMission(id, def) {
    const bad = badMission(def);
    if (bad) return { ok: false, error: bad };
    (this.devMissions ??= new Map()).set(String(id), { ...def, id: String(id) });
    return { ok: true };
  },

  // every mission there is: the stories, the side jobs, and (local tests) any dev missions with a giver
  allMissions() {
    return [...Object.entries(MISSIONS), ...[...(this.devMissions ?? new Map())].filter(([, d]) => d.giver)];
  },

  // the phone's Missions app (lane F3): every arc, each mission done, open (who gives it, and where) or locked
  missionList(p) {
    const done = p.missionsDone ?? new Set();
    return this.allMissions().map(([id, def]) => {
      const open = (def.needs ?? []).every((n) => done.has(n));
      const g = def.giver ? this.npcEnt(def.giver) : null;
      return {
        id,
        arc: def.arc ?? (def.side ? 'Side jobs' : 'Missions'),
        title: def.title,
        pay: def.pay ?? 0,
        side: !!def.side,
        state: p.mission?.id === id ? 'now' : done.has(id) && !def.side ? 'done' : open ? 'open' : 'locked',
        after: open ? null : (def.needs ?? []).filter((n) => !done.has(n)).map((n) => this.missionDef(n)?.title ?? n),
        who: NPC[def.giver]?.name ?? null,
        where: def.giver ? whereIs(def.giver) : null,
        x: g ? Math.round(g.x * 10) / 10 : null,
        z: g ? Math.round(g.z * 10) / 10 : null,
      };
    });
  },

  // the missions a finished one opens up: their givers text you (lane F3)
  textUnlocked(p, doneId) {
    const done = p.missionsDone ?? new Set();
    for (const [id, def] of this.allMissions()) {
      if (done.has(id) || !def.giver || !(def.needs ?? []).includes(doneId) || !(def.needs ?? []).every((n) => done.has(n))) continue;
      const text = `${def.intro ?? 'I could use your help.'} Come and find me at ${whereIs(def.giver)}.`;
      if (p.ws) this.send(p.ws, { t: 'ask', npc: def.giver, name: NPC[def.giver]?.name ?? def.giver, text, phone: true, mission: id });
    }
  },

  // the missions someone can give you now (they show in the conversation)
  missionsFrom(key, p) {
    if (p.mission) return [];
    const done = p.missionsDone ?? new Set();
    return Object.entries(MISSIONS)
      .filter(([id, def]) => def.giver === key && (def.side || !done.has(id)) && (def.needs ?? []).every((n) => done.has(n)))
      .map(([id]) => id);
  },

  async startMission(ws, p, id) {
    const def = this.missionDef(id);
    if (!def) return this.send(ws, { t: 'toast', text: 'There is no such mission.' });
    if (p.mission) return this.send(ws, { t: 'toast', text: 'Finish your mission first (or give it up in the phone).' });
    if (this.quests.has(p.id)) return this.send(ws, { t: 'toast', text: "Finish the job you're on first." });
    if (!(def.needs ?? []).every((n) => p.missionsDone?.has(n))) return this.send(ws, { t: 'toast', text: 'Not yet: there is something to do before this one.' });
    if (def.giver && !def.phone) {
      const g = this.npcEnt(def.giver);
      if (!g || far(g, p.x, p.z) > TALK_RANGE + 2) return; // missions start face to face (or by phone: lane F3)
    }
    p.mission = { id, step: 0, checkpoint: 0, started: Date.now(), fails: 0 };
    if (def.intro) this.send(ws, { t: 'toast', text: `${NPC[def.giver]?.name ?? 'Someone'}: "${def.intro}"` });
    this.enterStep(p);
  },

  quitMission(p, why = 'You gave the mission up.') {
    if (!p.mission) return;
    const m = p.mission;
    this.clearStep(p);
    p.mission = null;
    if (p.ws) this.send(p.ws, { t: 'mission', id: m.id, over: true, failed: why });
  },

  step(p) {
    return this.missionDef(p.mission.id)?.steps[p.mission.step] ?? null;
  },

  enterStep(p, now = Date.now()) {
    const m = p.mission;
    const s = this.step(p);
    m.stepAt = now;
    m.deadline = s.seconds ? now + s.seconds * 1000 : null;
    m.away = null;
    m.metUp = false;
    if (s.checkpoint) m.checkpoint = m.step;
    if (s.kind === 'collect') {
      m.items = new Map();
      for (const [x, z] of s.items) {
        const id = this.nextItem++;
        m.items.set(id, { x, z });
        if (p.ws) this.send(p.ws, { t: 'item', id, kind: s.look ?? 'lost', label: s.item ?? 'it', x, z, on: 1 });
      }
    }
    if (s.kind === 'escort') {
      const b = this.bots.find((q) => q.npc === s.npc);
      if (b) {
        b.follow = p.id;
        b.talkUntil = 0;
        b.inside = false;
        m.follower = s.npc;
      }
    }
    if (s.kind === 'chase') m.foes = [this.missionFoe(p, s.kind2 ?? 'bandit', s.from[0], s.from[1], 'runner', { speed: s.speed ?? 6 }).id];
    if (s.kind === 'defend') {
      m.lives = s.lives ?? 3;
      m.stopped = 0;
      m.foes = [];
      for (let i = 0; i < s.foes; i++) {
        const a = (i / s.foes) * Math.PI * 2 + 0.4;
        const d = (s.r ?? 26) + 4;
        m.foes.push(this.missionFoe(p, 'bandit', s.at[0] + Math.sin(a) * d, s.at[1] + Math.cos(a) * d, 'raider', { wait: now + 1500 + i * 2500, speed: 2.4 }).id);
      }
    }
    this.missionSend(p);
  },

  // what the player's objective line shows: the step, its target, and the time left
  missionSend(p, extra = {}) {
    if (!p.ws || !p.mission) return;
    const m = p.mission;
    const def = this.missionDef(m.id);
    const s = this.step(p);
    // where to point the player: who to talk to or deliver to, who to catch, or the place (an escort: where you're
    // taking them, not them)
    const target =
      s.kind === 'talk' ? (s.npc === 'friend' ? null : { npc: s.npc }) : s.kind === 'escort' && !m.metUp ? { npc: s.npc } : s.kind === 'deliver' && s.to ? { npc: s.to } : s.kind === 'chase' ? { foe: m.foes?.[0] } : s.at ? { x: s.at[0], z: s.at[1] } : null;
    this.send(p.ws, { t: 'mission', id: m.id, title: def.title, n: m.step + 1, of: def.steps.length, kind: s.kind, text: s.text, target, left: m.deadline ? Math.max(0, m.deadline - Date.now()) : null, lives: m.lives ?? null, ...extra });
  },

  // every step, looked at four times a second
  missionTick(now) {
    if (now - (this.missionAt ?? 0) < STEP_MS) return;
    this.missionAt = now;
    for (const p of this.players.values()) if (p.mission) this.checkStep(p, now);
  },

  checkStep(p, now) {
    const m = p.mission;
    const s = this.step(p);
    if (!s) return this.quitMission(p, 'That mission is gone.');
    const timed = s.kind === 'chase' || s.kind === 'race';
    if (timed && m.deadline && now > m.deadline) return this.failStep(p, s.kind === 'chase' ? 'They got away!' : 'Out of time!');
    if (['escort', 'chase', 'survive', 'defend'].includes(s.kind) && p.koUntil > now) return this.failStep(p, 'Knocked out!');
    const r = s.r ?? 4;
    if (s.kind === 'goto' || s.kind === 'race' || (s.kind === 'deliver' && !s.to)) {
      if (far(p, s.at[0], s.at[1]) <= r) this.nextStep(p);
    } else if (s.kind === 'escort') {
      const b = this.bots.find((q) => q.npc === s.npc);
      if (!b) return this.failStep(p, 'They went home.');
      if (far(b, s.at[0], s.at[1]) <= (s.r ?? 5)) return this.nextStep(p);
      if (!m.metUp) {
        if (far(b, p.x, p.z) <= 12) {
          m.metUp = true; // together now: point at where you're taking them
          this.missionSend(p);
        }
        return;
      }
      if (far(b, p.x, p.z) > 30) {
        m.away ??= now;
        if (now - m.away > LOST_MS) return this.failStep(p, `You lost ${NPC[s.npc]?.name ?? 'them'}!`);
      } else m.away = null;
    } else if (s.kind === 'chase') {
      const f = this.foes.find((q) => q.id === m.foes?.[0]);
      if (f && far(f, p.x, p.z) <= CATCH_R) this.nextStep(p, `Caught ${FOES[f.kind]?.name ?? 'them'}!`);
    } else if (s.kind === 'survive') {
      if (s.at && far(p, s.at[0], s.at[1]) > (s.r ?? 20)) return this.failStep(p, 'You left the area!');
      if (now >= m.deadline) this.nextStep(p);
    } else if (s.kind === 'defend') {
      if (m.lives <= 0) return this.failStep(p, 'They got through!');
      if (now >= m.deadline || (m.foes.length === 0 && m.stopped > 0)) this.nextStep(p);
    }
  },

  failStep(p, why) {
    const m = p.mission;
    this.clearStep(p);
    m.fails++;
    m.step = m.checkpoint;
    if (p.ws) this.send(p.ws, { t: 'mission', id: m.id, failed: why });
    this.enterStep(p);
  },

  nextStep(p, note = null) {
    const m = p.mission;
    this.clearStep(p);
    m.step++;
    if (m.step >= this.missionDef(m.id).steps.length) return this.completeMission(p);
    this.enterStep(p);
    if (note && p.ws) this.send(p.ws, { t: 'toast', text: note });
  },

  // whatever the last step left about: its items, its follower, its foes
  clearStep(p) {
    const m = p.mission;
    if (!m) return;
    for (const id of m.items?.keys() ?? []) if (p.ws) this.send(p.ws, { t: 'item', id, on: 0 });
    m.items = null;
    if (m.follower) {
      const b = this.bots.find((q) => q.npc === m.follower);
      if (b) {
        b.follow = null;
        b.planKey = null; // back to their day
      }
      m.follower = null;
    }
    for (const id of m.foes ?? []) {
      const f = this.foes.find((q) => q.id === id);
      if (f) this.dropMissionFoe(f);
    }
    m.foes = [];
  },

  async completeMission(p) {
    const m = p.mission;
    const def = this.missionDef(m.id);
    p.mission = null;
    let counts = { ever: 0, today: 0 };
    if (p.guest) counts = { ever: p.missionsDone?.has(m.id) ? 1 : 0, today: p.missionsToday?.get(m.id) ?? 0 };
    else {
      try {
        counts = await this.ledger().missionCounts(p.addr, m.id);
      } catch {
        /* the ledger's busy: pay as if it's the first time (the ledger still records it) */
      }
    }
    const pay = Math.round(missionPay(def, counts) * (def.side && this.events?.aurora ? 2 : 1));
    const credited = pay > 0 ? await this.reward(p.ws, p, pay, def.side ? `shift:mission:${m.id}` : `mission:${m.id}`, { side: !!def.side }) : 0;
    (p.missionsDone ??= new Set()).add(m.id);
    if (p.guest) (p.missionsToday ??= new Map()).set(m.id, (p.missionsToday.get(m.id) ?? 0) + 1);
    else this.ledger().missionDone(p.addr, m.id).catch(() => {});
    if (def.giver && NPC[def.giver]) await this.npcEvent(def.giver, p, 'mission', def.title).catch(() => {});
    if (p.ws) this.send(p.ws, { t: 'mission', id: m.id, title: def.title, over: true, done: true, reward: credited, replay: !def.side && counts.ever > 0 });
    this.textUnlocked(p, m.id); // whoever gives the next one texts you (lane F3)
  },

  // a step that's a conversation: "talk to her", "take it to him"
  missionTalk(ws, p, key) {
    const s = this.step(p);
    // (talk to 'friend': anyone you're friends with, lane F2)
    const talkTo = s?.kind === 'talk' && (s.npc === key || (s.npc === 'friend' && p.perks?.friends?.includes(key)));
    if (!s || !(talkTo || (s.kind === 'deliver' && s.to === key))) return false;
    const def = NPC[key];
    const line = s.line ?? (s.kind === 'deliver' ? `For me? Thank you!` : `Ah, ${p.name}. Good to see you.`);
    this.npcSay(key, line, 'happy', p);
    this.send(ws, { t: 'npc', npc: key, name: def?.name ?? key, line, choices: [['bye', 'Right!']], mood: 'happy' });
    this.nextStep(p);
    return true;
  },

  missionTake(ws, p, id) {
    const m = p.mission;
    const it = m?.items?.get(id);
    if (!it || far(p, it.x, it.z) > 2.6) return false;
    m.items.delete(id);
    this.send(ws, { t: 'item', id, on: 0, taken: 1 });
    if (!m.items.size) this.nextStep(p);
    else this.missionSend(p, { got: this.step(p).items.length - m.items.size });
    return true;
  },

  // ---- the people a mission brings in
  missionFoe(p, kind, x, z, role, extra = {}) {
    const S = FOES[kind] ?? FOES.bandit;
    const f = { id: this.nextId++, kind, x, z, ry: 0, a: 'idle', hp: S.hp, state: 'mission', cd: 0, mission: p.id, role, home: [x, z], ...extra };
    this.foes.push(f);
    this.broadcast({ t: 'join', id: f.id, name: S.name, fur: S.fur, acc: S.acc ?? [], bot: true, foe: kind, scale: S.scale ?? 1, x: r2(x), z: r2(z), ry: 0 });
    return f;
  },

  dropMissionFoe(f) {
    const i = this.foes.indexOf(f);
    if (i >= 0) this.foes.splice(i, 1);
    this.broadcast({ t: 'leave', id: f.id });
    const p = this.players.get(f.mission);
    if (p?.mission?.foes) p.mission.foes = p.mission.foes.filter((id) => id !== f.id);
  },

  // runners run (from node to node, away from you); raiders walk at the spot; both go down to two snowballs
  stepMissionFoe(f, dt, now) {
    const p = this.players.get(f.mission);
    if (!p?.mission) return this.dropMissionFoe(f);
    if (f.state === 'dizzy') {
      if (f.role === 'runner') return this.nextStep(p, 'Down they go! Caught!'); // a snowball stops a runner too
      if (f.role === 'raider') p.mission.stopped = (p.mission.stopped ?? 0) + 1;
      this.dropMissionFoe(f);
      if (f.role === 'raider') this.missionSend(p, { stopped: p.mission.stopped });
      return;
    }
    if (f.wait && now < f.wait) {
      f.a = 'idle';
      return;
    }
    let tx;
    let tz;
    if (f.role === 'runner') {
      const d = far(f, p.x, p.z);
      if (!f.goal || far(f, f.goal[0], f.goal[1]) < 1.5 || (d < 6 && far(p, f.goal[0], f.goal[1]) < d)) {
        // the next node: the one in reach furthest from you
        let best = null;
        for (const [wx, wz] of WAYPOINTS) {
          const own = Math.hypot(wx - f.x, wz - f.z);
          if (own < 6 || own > 45) continue;
          const score = Math.hypot(wx - p.x, wz - p.z) - own * 0.3;
          if (!best || score > best.score) best = { score, at: [wx, wz] };
        }
        f.goal = best?.at ?? [f.x + (f.x - p.x), f.z + (f.z - p.z)];
      }
      [tx, tz] = f.goal;
    } else {
      const s = this.step(p);
      [tx, tz] = s?.at ?? [f.x, f.z];
      if (far(f, tx, tz) < 3) {
        p.mission.lives = (p.mission.lives ?? 1) - 1; // one got through
        this.dropMissionFoe(f);
        this.missionSend(p, { lives: p.mission.lives });
        return;
      }
    }
    const d = Math.hypot(tx - f.x, tz - f.z) || 1;
    const v = Math.min(f.speed ?? 3, d / dt);
    f.x += ((tx - f.x) / d) * v * dt;
    f.z += ((tz - f.z) / d) * v * dt;
    f.ry = Math.atan2(tx - f.x, tz - f.z);
    f.a = v > 3.5 ? 'run' : 'walk';
    pushOut(f);
  },

  // an escort: one of the townsfolk follows you, a couple of steps behind
  followStep(b, dt) {
    const p = this.players.get(b.follow);
    if (!p) {
      b.follow = null;
      b.planKey = null;
      return;
    }
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    if (d < 2.4) {
      b.vx = b.vz = 0;
      b.a = 'idle';
      return;
    }
    const v = Math.min(d > 8 ? 5 : 2.6, (d - 2.2) / dt);
    b.vx = ((p.x - b.x) / d) * v;
    b.vz = ((p.z - b.z) / d) * v;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.ry = Math.atan2(p.x - b.x, p.z - b.z);
    b.a = v > 3.5 ? 'run' : 'walk';
    pushOut(b);
  },
};

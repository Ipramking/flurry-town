// Flurry Town game entry: title + wallet/guest sign-in, the town, your yeti, day/night, snow, and the gates to
// the mini-games (Avalanche Dash from M3, Snow Race from M4). PC only.
// Graphics: cel shading + ink, real-time shadows, bloom, aurora, sparkle, chimney smoke. Quality drops itself
// (bloom first, then shadow resolution) only if a PC can't hold 40 fps.
// URL params for testing: guest=1, phase=0..1, stats=1, at=x,z, bloom=0, shadows=0
import '@fontsource/gluten/latin-600.css'; // self-hosted fonts (OFL): no third-party request at runtime
import '@fontsource/gluten/latin-800.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { applyToon, uniforms, tintFur } from './toon.js';
import { buildTown, TOWN_IGLOOS } from './game/world.js';
import { HOSTS } from '../../shared/townsfolk.js';
import { DayNight, phaseNow } from './game/daynight.js';
import { Snowfall } from './game/snow.js';
import { ChimneySmoke, Glows, Puffs } from './game/fx.js';
import { Tracks, MARK } from './game/tracks.js';
import { Terrain } from './game/terrain.js';
import { Forest } from './game/forest.js';
import { Igloos } from './game/igloos.js';
import { WalletApp } from './ui/wallet-app.js';
import { Drifts } from './game/drifts.js';
import { Finds } from './game/finds.js';
import { Combat, holdProp } from './game/combat.js';
import { GearWheel } from './ui/gearwheel.js';
import { PatrolFx, HeatStars, PATROL_KINDS } from './game/patrol.js';
import { TOOLS } from '../../shared/gear.js';
import { rampAt, onRamp, JUMPS, RAMP, PHOTOS, PHOTO_REACH, FLAKE_REACH, FIND_COUNT } from '../../shared/collectibles.js';
import { ShiftGame } from './ui/shift.js';
import { suiWallets } from './sui/wallet.js';
import { SKU, wearWith } from '../../shared/cosmetics.js';
import { Interior } from './game/interior.js';
import { Vehicles, Ride, lean, unlean, letGo } from './game/vehicles.js';
import { heightAt, onLake, LAKE, ICE_Y, SHORE, edgeOf } from '../../shared/worldmap.js';
import { weatherAt, weatherOf } from '../../shared/weather.js';
import { localZone } from '../../shared/events.js';
import { Input } from './game/input.js';
import { FollowCam } from './game/camera.js';
import { Player, collide } from './game/player.js';
import { makeYeti, dress } from './game/yeti.js';
import { Remotes, Tags } from './game/remotes.js';
import { drawBoard, LUCKY_AT } from './game/world.js';
import { Net, WS, fetchJSON, postJSON } from './net/net.js';
import { AvalancheDash } from './games/dash.js';
import { SnowRace } from './games/race.js';
import { IceSumo } from './games/sumo.js';
import { SnowballShowdown } from './games/snowball.js';
import { Hud } from './ui/hud.js';
import { Title } from './ui/title.js';
import { Dialogue } from './ui/dialogue.js';
import { Snowmen } from './world/snowmen.js';
import { buildYeti } from './game/yeti-model.js';
import { buildSnowman } from './world/snowman-model.js';
import { Markers } from './world/markers.js';
import { Statue } from './world/statue.js';
import { Wardrobe } from './ui/wardrobe.js';
import { ShopPanel } from './ui/shops.js';
import { Mountain } from './game/mountain.js';
import { Wilds } from './game/wilds.js';
import { Campfires } from './game/campfires.js';
import { Vitals, HpBars } from './ui/vitals.js';
import { Guide } from './game/guide.js';
import { BigMap } from './ui/bigmap.js';
import { Phone } from './ui/phone.js';
import { districtAt } from '../../shared/worldmap.js';
import { COUNTERS, itemLabel } from '../../shared/health.js';
import { priceAfter } from '../../shared/standing.js';
import { FOES } from '../../shared/wilds.js';
import { FIRES, CARRY } from '../../shared/camps.js';
import { InkLod } from './game/inklod.js';
import { VILLAGE_R } from '../../shared/village.js';
import { Runs } from './game/runs.js';
import { LENT } from './game/board.js';
import { LIFT, SUMMIT, LODGE, SUMMIT_HUT, LODGE_SIZE, HUT_SIZE, COURSES } from '../../shared/mountain.js';
import { LAUNCH_TOP, SLALOM } from '../../shared/glider.js';
import { Glider } from './game/glider.js';
import { Ice } from './game/ice.js';
import { SkiFish } from './game/fish.js';
import { Rink } from './game/rink.js';
import { Skates } from './game/skates.js';
import { FrostCup } from './game/frostcup.js';
import { RENTAL, RINK, JUDGES } from '../../shared/lake.js';
import { GEAR } from '../../shared/shop.js';
import { LuckyWheel } from './ui/lucky.js';
import { Minimap } from './ui/minimap.js';
import { TrophyCase } from './ui/trophies.js';
import { Settings } from './ui/settings.js';
import { sound } from './audio/sound.js';

const P = new URLSearchParams(location.search);
const forcedPhase = P.has('phase') ? Number(P.get('phase')) : null;
const SHOWCASE_AT = new THREE.Vector3(0, 0, 6.5);

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('ft.prefs') ?? 'null');
    if (p?.fur) return p;
  } catch {
    /* private mode or blocked storage: use defaults */
  }
  return { fur: 'eef3fa', acc: ['headset'] };
}
function savePrefs(p) {
  try {
    localStorage.setItem('ft.prefs', JSON.stringify(p));
  } catch {
    /* not critical */
  }
}

async function boot() {
  const ui = document.getElementById('ui');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = P.get('shadows') !== '0';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.getElementById('game').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 1000);

  // Real bloom is opt-in (?bloom=1) for strong PCs: on the owner's laptop it halved the frame rate.
  // By default, glow halos (fx.js Glows) give the night its light for almost nothing.
  let useBloom = P.get('bloom') === '1';
  let composer = null;
  let bloom = null;
  if (useBloom) {
    const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.45, 0.8);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  try {
    await document.fonts.load('800 100px Gluten');
  } catch {
    /* fall back to the system font on the signs */
  }
  const dayNight = new DayNight(scene);
  const town = buildTown();
  applyToon(town.root);
  scene.add(town.root);
  dayNight.collectEmissives(town.root);
  // the open world round Old Town: the ground (near squares detailed, far ones simple) and the forest
  const terrain = new Terrain();
  applyToon(terrain.group);
  terrain.afterToon();
  scene.add(terrain.group);
  const forest = new Forest();
  applyToon(forest.group);
  scene.add(forest.group);
  // igloos: Old Town's, the plots on Igloo Hills, the shops on Market Row
  const igloos = new Igloos(P.get('igloos') === '0' ? [] : TOWN_IGLOOS, { none: P.get('igloos') === '0' });
  applyToon(igloos.group);
  scene.add(igloos.group);
  dayNight.collectEmissives(igloos.group);
  town.colliders.push(...igloos.colliders);
  const treeBodies = [];
  // where feet land: Old Town's raised plaza and paths, the ice on the lake and on the frozen sea past the shore
  // (lane Q), otherwise the terrain
  const baseGround = (x, z) => {
    const t = town.groundAt(x, z);
    if (t > 0) return t;
    const h = heightAt(x, z);
    if (onLake(x, z)) return Math.max(h, LAKE.y);
    return edgeOf(x, z) > SHORE - 40 ? Math.max(h, ICE_Y) : h;
  };
  // ...and up over the stunt ramps (lane F5)
  const groundAt = (x, z) => baseGround(x, z) + rampAt(x, z);
  // Mount Frosty's runs: the lodge, the Finish Tower, the chairlift, the Summit Hut, the courses (game/mountain.js)
  const mountain = new Mountain(scene, groundAt);
  const glider = new Glider(scene, groundAt, ui); // gliding off the crest (lane L4)
  const ice = new Ice(scene); // the frozen sea past the shore, and the endless ice (lane Q)
  const rink = new Rink(scene, groundAt); // Frostbite Rink on the Frozen Lake (lane N)
  const drifts = new Drifts(scene, groundAt); // snowdrifts on the roads after a blizzard, for the plough (lane F4)
  const finds = new Finds(scene, baseGround); // Golden Flakes, stunt ramps, photo spots (lane F5)
  const patrolScene = { scene, groundAt: baseGround }; // (the Snow Patrol's Cooler and roadblocks: lane D)
  town.colliders.push(...rink.colliders);
  const skates = new Skates(groundAt); // skating on the Frozen Lake (lane N3)
  const frostCup = new FrostCup(ui); // the Frost Cup: a minute of figure skating for the judges (lane N5)
  let skateEv = null; // what skating did this frame (the program listens)
  let programRun = null;
  const JUDGE_SPOT = { x: JUDGES.x - 3, z: JUDGES.z }; // in front of their table
  const startProgram = async () => {
    if (frostCup.active || !player) return;
    let ticket = null;
    try {
      if (me?.token) ticket = await postJSON('/runs/start', { game: 'figure' }, me.token);
    } catch {
      /* offline: a program that isn't saved */
    }
    programRun = ticket?.runId ?? null;
    const p = player.root.position;
    p.set(RINK.x, groundAt(RINK.x, RINK.z), RINK.z);
    player.root.rotation.set(0, Math.PI, 0);
    player.vel.set(0, 0, 0);
    if (skates.active) skates.end(player);
    follow.yaw = 0;
    frostCup.start(ticket?.seed ?? Math.floor(Math.random() * 1e6));
    hud.toast('The Frost Cup! A minute to the music: jump (Space, spin with A/D in the air), spin (hold Q), spiral (hold Shift at speed), footwork (quick A/D). Start them on the beat!', 7000);
  };
  const finishProgram = async () => {
    const res = frostCup.result();
    let verdict = '';
    if (programRun && me?.token) {
      try {
        const v = await postJSON('/runs/finish', { runId: programRun, elements: res.elements, art: res.art }, me.token);
        verdict = [v.reward ? `+${v.reward} Flakes` : '', v.best ? 'your best yet!' : ''].filter(Boolean).join(' · ');
        if (typeof v.balance === 'number') hud.setFlakes(v.balance);
      } catch {
        verdict = 'not saved (the judges were busy)';
      }
    } else if (me?.guest) verdict = 'sign in to keep your scores';
    programRun = null;
    await frostCup.reveal(res, verdict);
    setTimeout(() => frostCup.hideCards(), 8000);
  };
  let sprayT = 0;
  const fish = new SkiFish(scene, groundAt); // the ski fish that rides you home off the ice (lane Q4)
  let seaTime = 0; // how long you've been out on the open ice (the fish comes after a while, or when you're cold)
  const iceHud = document.createElement('div');
  iceHud.className = 'icehud';
  ui.appendChild(iceHud);
  const gliderTrees = [];
  // what a glider can fly into near (x, z): trees (about 7 m tall, their crowns wide), roofs, the lift's towers
  const glideObstacles = (x, z) => {
    const out = forest.colliders(x, z, gliderTrees).map((c) => ({ ...c, tall: 7, crown: c.r * 3 }));
    for (const c of town.colliders) if (Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 8) out.push(c);
    for (const c of mountain.colliders) if (Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 8) out.push(c);
    return out;
  };
  // the Ski Lodge and the Summit Hut have doors now (lane L2): timber rooms with a café, rentals and the Summit Shop
  const cabinDoor = (b, depth) => ({ x: b.x + Math.sin(b.ry) * (depth / 2 + 1.5), z: b.z + Math.cos(b.ry) * (depth / 2 + 1.5) });
  igloos.list.push(
    { x: LODGE.x, z: LODGE.z, door: cabinDoor(LODGE, LODGE_SIZE[1]), kind: 'service', key: 'lodge', title: 'Ski Lodge', name: 'Ski Lodge', room: 'lodge', shell: 'cabin' },
    { x: SUMMIT_HUT.x, z: SUMMIT_HUT.z, door: cabinDoor(SUMMIT_HUT, HUT_SIZE[1]), kind: 'service', key: 'summit', title: 'Summit Hut', name: 'Summit Hut', room: 'hut', shell: 'cabin' },
  );
  town.colliders.push(...mountain.colliders);
  // the Wilds: bandit camps, wolf dens, rogue snowmen's fields, the rogue yeti's cave; wolves, loot, Warmth
  const wilds = new Wilds(scene, groundAt, ui);
  // your Health, Padding and Warmth round the minimap; bars over hurt foes (lane C)
  const vitals = new Vitals(ui, { sound, canvas: renderer.domElement });
  const hpBars = new HpBars(ui);
  wilds.vitals = vitals;
  const foeKinds = new Map(); // foe id -> kind (for their bars)
  let slowmo = 0; // seconds of slow motion left (knocked out; off a stunt ramp)
  let slowK = 0.3; // how slow
  let stunt = null; // in the air: off which ramp (-1: none), for how long (lane F5)
  let photoHint = -1; // the photo spot you were last told about
  let fallTop = null; // the highest point of a fall
  let counterOpen = false; // a counter's menu is up (food, the clinic, the Patrol)
  // ---- directions, the big map and the Frostphone (lane J)
  const guide = new Guide(scene, groundAt);
  const routeHint = document.createElement('div');
  routeHint.className = 'routehint';
  ui.appendChild(routeHint);
  let autoStuck = 0; // seconds auto-drive hasn't been getting anywhere
  let autoTries = 0;
  let photoMode = false;
  let snapNext = false;
  const myPack = {}; // what you've found in the Wilds (name -> how many)
  const myRides = () => [...vehicles.map.values()].filter((v) => !v.rider && ((!v.npc && v.owner === vehicles.me) || (v.npc && v.lentTo === net.id)));
  const mapState = () => {
    const pp = player?.root.position;
    return {
      me: pp ? { x: pp.x + ice.off.x, z: pp.z + ice.off.z, ry: player.root.rotation.y, out: ice.distanceOut(pp.x, pp.z) } : null,
      players: [...remotes.map.values()].filter((r) => !r.bot && !r.npc && !r.foe).map((r) => ({ x: r.yeti.root.position.x, z: r.yeti.root.position.z, name: r.name })),
      rides: myRides().map((v) => ({ x: v.x, z: v.z })),
      route: guide.route?.pts ?? null,
      dest: guide.dest,
    };
  };
  const setDestination = (x, z, label) => {
    if (!player) return;
    guide.go(x, z, label, player.root.position, { walk: !ride.v });
    bigmap.update({ route: guide.route?.pts ?? null, dest: guide.dest });
    hud.toast(`Route to ${label}: ${Math.round(guide.route.length)} m. Press X and you'll be taken there.`, 3000);
  };
  // ---- "Take me home" (lane Q3): on the big map; no steering till you're there (the owner's rule)
  let homeTrip = null; // { ig, phase: 'ice' (straight in for the shore) | 'road' (along the roads to the door), dodge, dodgeDir }
  let pendingHome = null; // home on a ride: in through the door once you're off it
  const homeOf = () => igloos.list.find((i) => i.mine && i.door) ?? igloos.list.find((i) => i.inn && i.door) ?? null;
  const takeMeHome = () => {
    if (!player || mode !== 'town') return;
    if (glider.active) return hud.toast('Land first! Then the map can take you home.', 2400);
    const ig = homeOf();
    if (!ig) return hud.toast("You haven't got a home yet: the Snowdrift Inn has a room for every visitor.", 2600);
    bigmap.close();
    phone.close();
    input.keys.clear();
    const pp = player.root.position;
    homeTrip = { ig, phase: ice.depth > 0 || edgeOf(pp.x, pp.z) > SHORE - 15 ? 'ice' : 'road' };
    autoStuck = 0;
    autoTries = 0;
    if (homeTrip.phase === 'road') {
      guide.go(ig.door.x, ig.door.z, ig.title, pp, { walk: !ride.v });
      bigmap.update({ route: guide.route?.pts ?? null, dest: guide.dest });
    }
    guide.auto = true;
    hud.toast(`Taking you home to ${ig.title}. Sit back: you'll be there soon.`, 3200);
  };
  // out on the ice: straight in towards the shore (round anything in the way)
  const homeAim = (pp) => {
    const onX = Math.abs(pp.x) >= Math.abs(pp.z);
    let dx = onX ? -Math.sign(pp.x) : 0;
    let dz = onX ? 0 : -Math.sign(pp.z);
    if (homeTrip.dodge > 0) {
      const a = 0.9 * (homeTrip.dodgeDir ?? 1);
      [dx, dz] = [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];
    }
    return { x: pp.x + dx * 40, z: pp.z + dz * 40 };
  };
  const bigmap = new BigMap(ui, () => minimap.worldCanvas(), {
    onHome: () => takeMeHome(),
    onPick: (d) => setDestination(d.x, d.z, d.label),
    onClear: () => {
      guide.clear();
      bigmap.update({ route: null, dest: null });
    },
    onClose: () => {
      input.enabled = true;
      input.keys.clear();
    },
  });
  const openBigMap = () => {
    if (mode !== 'town' || !player) return;
    input.enabled = false;
    input.keys.clear();
    if (follow.locked) follow.unlock();
    bigmap.update(mapState());
    bigmap.open();
  };
  // shift jobs (lane M2): a boss's "Work a shift" starts a run that the server deals and then checks (shared/shifts.js)
  let shiftRun = null;
  const shiftGame = new ShiftGame(ui, {
    sound: (name) => sound.play(name),
    onDone: async (claim) => {
      const run = shiftRun;
      shiftRun = null;
      if (!me?.token || me.guest) return shiftGame.result({ guest: true });
      if (!run?.runId) return shiftGame.result({ error: "Not paid: the town's records were busy." });
      try {
        const v = await postJSON('/runs/finish', { runId: run.runId, ...claim }, me.token);
        if (typeof v.balance === 'number') hud.setFlakes(v.balance);
        shiftGame.result(v);
      } catch (e) {
        shiftGame.result({ error: `Not paid: ${e.message}` });
      }
    },
    onClose: () => {
      input.enabled = true;
      input.keys.clear();
    },
  });
  const startShift = async (job) => {
    if (shiftGame.active) return;
    input.enabled = false;
    input.keys.clear();
    let ticket = null;
    try {
      ticket = await postJSON('/runs/start', { game: `shift:${job}` }, me?.token);
    } catch {
      /* offline: a shift nobody pays for */
    }
    shiftRun = ticket;
    shiftGame.start(job, ticket?.seed ?? Math.floor(Math.random() * 1e9));
  };
  // the phone's Wallet app (lane K): your Sui wallet (read-only), your Flurry items, the NFTs on your igloo's walls
  let myGallery = []; // GET /me/gallery
  let perks = { discounts: {}, orgs: [], friends: [] }; // what your standing pays off (lane M4)
  let hiring = null; // the phone's Jobs app (lane M5): who's hiring now, from the server
  const toTitle = () => {
    const u = new URL(location.href);
    u.searchParams.delete('guest');
    location.href = u.toString();
  };
  const walletApp = new WalletApp({
    me: () => me,
    api: (path, init = {}) => fetchJSON(path, { ...init, headers: { ...(init.headers ?? {}), ...(me?.token ? { Authorization: `Bearer ${me.token}` } : {}) } }),
    wear: (sku) => {
      const it = SKU[sku];
      if (!it || !owned.has(sku)) return false;
      if (it.kind === 'fur') wearLook({ fur: it.item, acc: prefs.acc ?? [] });
      else wearLook({ fur: prefs.fur, acc: wearWith(prefs.acc ?? [], it.item) });
      return true;
    },
    hasHome: () => igloos.list.some((i) => i.mine),
    gallery: () => myGallery,
    setGallery: (picks) => {
      myGallery = picks;
    },
    signIn: toTitle,
    signOut: async () => {
      try {
        await suiWallets().find((w) => w.name === me?.wallet)?.features['standard:disconnect']?.disconnect();
      } catch {
        /* the wallet keeps its own connection: leaving the town is what matters */
      }
      toTitle();
    },
    render: () => phone.isOpen && phone.app === 'wallet' && phone.render(),
    toast: (text) => hud.toast(text, 2600),
  });
  const phone = new Phone(ui, {
    openMap: () => openBigMap(),
    things: () => {
      const pp = player?.root.position ?? { x: 0, z: 0 };
      return {
        rides: myRides().map((v) => ({ kind: v.kind, x: Math.round(v.x * 10) / 10, z: Math.round(v.z * 10) / 10, d: Math.hypot(v.x - pp.x, v.z - pp.z), borrowed: !!v.npc, owner: v.owner })),
        logs: camps.logs,
        items: myPack,
      };
    },
    bring: (kind) => net.ready && net.send({ t: 'bring', kind }),
    go: (x, z, label) => setDestination(x, z, label),
    friends: () => {
      const pp = player?.root.position ?? { x: 0, z: 0 };
      return [...remotes.map.values()].filter((r) => !r.bot && !r.npc && !r.foe).map((r) => ({ id: r.id, name: r.name, x: Math.round(r.yeti.root.position.x), z: Math.round(r.yeti.root.position.z), d: r.yeti.root.position.distanceTo(pp) }));
    },
    job: () => {
      if (!quest) return null;
      const at = quest.goal ? npcPos(quest.goal) : null;
      return { text: quest.text ?? quest.title ?? 'A job for the townsfolk', x: at?.x, z: at?.z, label: quest.title ?? 'your job' };
    },
    walletApp,
    hiring: () => hiring,
    askHiring: () => net.ready && net.send({ t: 'jobs' }),
    mission: () => mission,
    quitMission: () => net.ready && net.send({ t: 'mquit' }),
    missions: () => missionList,
    askMissions: () => net.ready && net.send({ t: 'missions' }),
    perks: () => perks,
    photo: () => {
      photoMode = true;
      ui.classList.add('photo');
      hud.toast('Photo mode: Space saves a photo, Esc comes back.', 2600);
    },
    settings: () => settings.toggle(),
  });
  // the big map, photo mode: their own keys while they're up
  addEventListener('keydown', (e) => {
    if (bigmap.isOpen && (e.code === 'Escape' || e.code === 'KeyN')) {
      e.preventDefault();
      bigmap.close();
    } else if (bigmap.isOpen && e.code === 'KeyX' && guide.route) {
      bigmap.close();
      guide.auto = true;
      hud.toast(`Taking you to ${guide.dest.label}. Touch a movement key to take over.`, 2600);
    } else if (photoMode && e.code === 'Escape') {
      photoMode = false;
      ui.classList.remove('photo');
    } else if (photoMode && e.code === 'Space') {
      e.preventDefault();
      snapNext = true;
    }
  });
  // what to do with your yeti while auto-drive is on: on a ride, a pretend driver at the controls
  const AUTO_RUN = { axis: () => ({ x: 0, y: 1 }), consume: () => false, running: () => true, keys: new Set() };
  const autoRideInput = (gs) => {
    let err = Math.atan2(gs.aim.x - ride.x, gs.aim.z - ride.z) - ride.heading;
    err = Math.atan2(Math.sin(err), Math.cos(err));
    const steer = Math.max(-1, Math.min(1, -err * 2.2));
    let target = 13 * Math.max(0.35, 1 - gs.sharp / 1.4) * Math.max(0.3, 1 - Math.abs(err) / 1.4);
    target = Math.min(target, gs.left * 0.7 + 2);
    const fx = Math.sin(ride.heading);
    const fz = Math.cos(ride.heading);
    const blocked = [...remotes.map.values()].some((r) => {
      if (r.inside) return false;
      const q = r.yeti.root.position;
      const d = Math.hypot(q.x - ride.x, q.z - ride.z);
      return d > 0.5 && d < 8 && ((q.x - ride.x) * fx + (q.z - ride.z) * fz) / d > 0.85;
    });
    const sp = ride.speed;
    const y = blocked ? -1 : sp < target - 0.6 ? 1 : sp > target + 1.5 ? -1 : 0;
    return { axis: () => ({ x: steer, y }), keys: new Set(), consume: () => false, running: () => false };
  };
  town.colliders.push(...wilds.colliders);
  // far buildings drop their ink outlines (a draw call each)
  const inkLod = new InkLod([scene.getObjectByName('Town'), scene.getObjectByName('Igloos'), ...wilds.spots.map((s) => s.group)]);
  const snow = new Snowfall(scene, 1500);
  const smoke = new ChimneySmoke(scene, [...town.chimneys, ...igloos.chimneys, ...mountain.chimneys, ...FIRES.map((f) => new THREE.Vector3(f.x, groundAt(f.x, f.z) + 2.2, f.z))]);
  const glows = new Glows(scene, [...town.glows, ...igloos.glows, ...mountain.glows, ...wilds.glows, ...rink.glows]);
  const input = new Input();
  const follow = new FollowCam(camera, renderer.domElement);
  follow.showcase = SHOWCASE_AT;
  const hud = new Hud(ui);
  const minimap = new Minimap(ui);
  minimap.setTrees(forest.trees);
  minimap.show(false);
  follow.groundAt = groundAt;
  const trophyCase = new TrophyCase(ui);
  // settings: mouse look, volumes, shadows (applied now, and live as they change)
  const settings = new Settings(ui, {
    onChange: (v, k) => {
      follow.sens = v.sens;
      follow.invert = v.invert;
      sound.setVolumes(v.music, v.sfx);
      if (k === 'low') applyGraphics(v.low);
      if (k === 'shadows') {
        renderer.shadowMap.enabled = v.shadows && P.get('shadows') !== '0';
        for (const s of [scene, dash?.scene, race?.scene, sumo?.scene, brawl?.scene, snowball?.scene]) {
          s?.traverse((o) => {
            if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
          });
        }
      }
    },
  });
  follow.sens = settings.values.sens;
  follow.invert = settings.values.invert;
  sound.setVolumes(settings.values.music, settings.values.sfx);
  renderer.shadowMap.enabled = settings.values.shadows && P.get('shadows') !== '0';
  // Low graphics (settings, or ?low=1): a little lower resolution, full detail only close by, a shorter view,
  // lighter snowfall
  function applyGraphics(low) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 0.8 : 1.5));
    terrain.nearIn = low ? 60 : 110;
    terrain.nearOut = low ? 80 : 135;
    igloos.nearIn = low ? 80 : 140;
    igloos.nearOut = low ? 100 : 165;
    forest.setDetail(low);
    dayNight.fogBase = { near: low ? 55 : 70, far: low ? 300 : 430 };
    snow.limit = low ? 0.55 : 1;
  }
  applyGraphics(settings.values.low || P.get('low') === '1');
  hud.el.querySelector('.gear')?.addEventListener('click', () => settings.toggle());
  // mouse look: allowed in town while nothing wants the cursor
  follow.canLock = () => mode === 'town' && !!player && !bigmap.isOpen && !phone.isOpen && !photoMode && !dialogue.isOpen && !wardrobe.isOpen && !shop?.isOpen && !lucky.isOpen && !shiftGame.active && !trophyCase.isOpen && !settings.isOpen && !hud.chatOpen && !document.querySelector('.welcome');
  let lookTold = false;
  let cursorHidden = false;
  follow.onLock = (on) => {
    if (on && !lookTold) {
      lookTold = true;
      hud.toast('Mouse look on · Esc gives you the cursor back', 2600);
    }
  };
  addEventListener('ft:trophy', (e) => trophyCase.earn(e.detail)); // from the games
  hud.el.querySelector('.who')?.addEventListener('click', () => trophyCase.toggle());
  let mapT = 0;

  // the yeti and the snowman are built in code (game/yeti-model.js, world/snowman-model.js): nothing to download
  const gltf = buildYeti();
  const snowGltf = buildSnowman();
  let prefs = loadPrefs();
  let yeti = null;
  let player = null;
  const spawnYeti = () => {
    const prev = yeti?.root;
    yeti = makeYeti(gltf, prefs);
    yeti.root.position.copy(prev ? prev.position : SHOWCASE_AT);
    yeti.root.rotation.y = prev ? prev.rotation.y : 0;
    if (prev) scene.remove(prev);
    scene.add(yeti.root);
    yeti.actions.wave?.play();
  };
  spawnYeti();

  let dash = null; // Avalanche Dash scene, built on the first visit to its gate
  let race = null; // Snow Race course, built on the first visit to its gate
  let sumo = null; // Ice Sumo arena, built on the first visit
  let brawl = null; // Ice Brawl (lane N7): the same arena, at the rink
  let snowball = null; // Snowball Showdown field, built on the first visit
  let inside = null; // inside an igloo, built on the first visit
  // during the title, shift the view so the yeti sits beside the title card
  const layout = () => {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h);
    composer?.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
    smoke.resize();
    glows.resize();
    dash?.resize();
    inside?.resize();
    race?.resize();
    sumo?.resize();
    brawl?.resize();
    snowball?.resize();
    camera.aspect = w / h;
    if (player) camera.clearViewOffset();
    else camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', layout);
  layout();

  // multiplayer: other players + bots, Flakes, chat, live board (the town still works if the server is down)
  const tags = new Tags(ui);
  const remotes = new Remotes(scene, gltf, tags);
  remotes.groundAt = groundAt;
  const net = new Net();
  // gear and scuffles (lane G): what's in your hand, aiming, the combo, the roll; Tab's gear wheel
  const combat = new Combat({ ui, dom: renderer.domElement, net, hud, sound, follow, camera });
  const wheel = new GearWheel(ui);
  // the Snow Patrol (lane D): your stars, the Cooler, roadblocks, nets
  const heatStars = new HeatStars(ui);
  const coolerClock = Object.assign(document.createElement('div'), { className: 'cooler-clock' });
  ui.appendChild(coolerClock);
  let patrolFx = null; // (made once the town's colliders are there)
  // townsfolk: snowmen at their posts (yeti NPCs come through remotes), talk, jobs, snowballs
  const puffs = new Puffs(scene, 260);
  // campfires: live flames, a kettle, a woodpile; warm up, sit, roast, cocoa, stoke, nap (game/campfires.js)
  const camps = new Campfires(scene, groundAt, { send: (m) => net.ready && net.send(m), hud, sound, puffs });
  let campMenu = null; // the fire whose menu is open
  const tracks = new Tracks(scene); // footprints and slide trails in the snow
  const vehicles = new Vehicles(scene, groundAt, tracks); // snowmobiles and sleds
  vehicles.puffs = puffs; // smoke from dented engines (lane B5)
  const ride = new Ride(groundAt); // the one you're on
  const runs = new Runs({ ui, scene, groundAt, gltf, tracks }); // a run down Mount Frosty (game/runs.js)
  runs.trackKind = MARK.CARVE;
  let liftRide = null; // { u } riding the chairlift up (0 at the bottom, 1 at the top)
  // your best board (or skis) from the Powder Garage, else a lent one
  // (or one rented at the Ski Lodge, lane L3)
  const hasGear = (sku) => owned.has(sku) || (rented.get(sku) ?? 0) > Date.now();
  const bestGear = () => ['gear:board-pro', 'gear:board-all', 'gear:board-plank', 'gear:skis'].map((sku) => hasGear(sku) && GEAR.find((g) => g.sku === sku)).find(Boolean) ?? LENT;
  // start a run: descent | avalanche | night (the descent by torchlight, after dark) | downhill | slalom
  const startRun = async (choice) => {
    const course = choice === 'downhill' ? 'downhill' : choice === 'slalom' ? 'slalom' : 'descent';
    let ticket = null;
    try {
      if (me?.token) ticket = await postJSON('/runs/start', { game: course }, me.token);
    } catch {
      /* offline: a run that isn't saved */
    }
    const plain = bestGear();
    const waxed = (rented.get('wax') ?? 0) > Date.now(); // the Summit Shop's board wax: a touch quicker
    const gear = waxed ? { ...plain, speed: (plain.speed ?? 1) * 1.03 } : plain;
    const [sx, sz] = COURSES[course].gates[0];
    player.root.position.set(sx, groundAt(sx, sz), sz);
    runs.start(course, { mode: choice === 'avalanche' ? 'avalanche' : choice === 'night' ? 'night' : 'normal', gear, player, runId: ticket?.runId ?? null });
    runs.handling = false;
    const how = plain === LENT ? 'On a lent board (buy your own at the Powder Garage, or rent one at the Ski Lodge)' : `On ${owned.has(plain.sku) ? 'your' : 'a rented'} ${plain.name.toLowerCase()}`;
    hud.toast(waxed ? `${how}, freshly waxed` : how, 2600);
  };
  // the run's over: the server checks and pays it, then the card
  const finishRun = async (res) => {
    let verdict = null;
    let note = '';
    if (res.reason === 'done' && runs.runId) {
      try {
        verdict = await postJSON('/runs/finish', { runId: runs.runId, timeMs: res.timeMs, splits: res.splits, misses: res.misses }, me.token);
        if (typeof verdict.balance === 'number') hud.setFlakes(verdict.balance);
        for (const t of verdict.trophies ?? []) trophyCase.earn(t);
        if (verdict.capped) note = "You've reached today's Flake limit. Your times still count.";
      } catch (e) {
        note = `Time not saved: ${e.message}`;
      }
    } else if (res.reason === 'done') note = me?.guest ? 'Guest run: connect a Sui wallet to save your times and earn Flakes.' : 'Town server offline: this run was not saved.';
    if (res.reason === 'done') {
      const t = (ms) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`;
      boardRows[res.course] = `Last: ${t(res.timeMs)}${res.medal ? ` (${res.medal})` : ''}`;
      mountain.setBoard(Object.entries(boardRows).map(([k, line]) => ({ course: k === 'descent' ? 'Frosty Descent' : 'Downhill', line })));
    }
    input.keys.clear();
    const pick = await runs.showResults(res, verdict, note);
    runs.stop();
    if (pick === 'again') {
      // back up the chairlift (its bottom station is a few steps from the finish)
      liftRide = { u: 0 };
      hud.toast('Back up the chairlift for another run', 2400);
    }
  };
  const boardRows = { descent: 'be the first down!', downhill: 'be the first down!' };
  dayNight.collectEmissives(vehicles.model('snowmobile', 0)); // headlights and tail lights glow at night (one material, shared by every paint job)
  const ease01 = (t) => {
    const k = Math.min(1, Math.max(0, t));
    return k * k * (3 - 2 * k);
  };
  const lerpAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  tracks.groundAt = groundAt;
  let airborne = false;
  let firstVisit = true; // this page's first time joining the town (a reconnect after a blip isn't)
  let rideCam = null; // the camera distance to go back to after a ride
  // riding views (V cycles them): the chase cam, further back, and low and close
  const RIDE_VIEWS = [{ dist: 10.5, name: 'Chase' }, { dist: 16, name: 'Far' }, { dist: 5.5, pitch: 0.06, name: 'Low' }];
  let rideView = 0;
  let lastVehHit = 0;
  // the vehicle's health while you ride it, once it's dented (lane B5)
  const vehBar = document.createElement('div');
  vehBar.className = 'vehhp';
  vehBar.innerHTML = '<span></span><i><u></u></i>';
  vehBar.style.display = 'none';
  ui.appendChild(vehBar);
  // thrown off: a big crash, or it broke down under you. A short roll off to one side (not a somersault), landing beside it
  const throwOff = () => {
    const s = Math.random() < 0.5 ? 1 : -1;
    const fx = Math.sin(ride.heading);
    const fz = Math.cos(ride.heading);
    const to = { x: ride.x + fz * s * 2.4 - fx * 0.3, z: ride.z - fx * s * 2.4 - fz * 0.3 };
    collide(to, town.colliders.concat(forest.colliders(to.x, to.z, treeBodies), vehicles.bodies()), 0.6);
    Object.assign(ride, { phase: 'thrown', t: 0, to: { x: to.x, y: groundAt(to.x, to.z), z: to.z }, side: s });
    ride.vx = ride.vz = ride.speed = 0;
    letGo(player.yeti);
    player.to('hit', { once: true, fade: 0.05 });
  };
  const AUTO_FORWARD = { axis: () => ({ x: 0, y: 1 }), consume: () => false, running: () => false }; // walking yourself a few steps
  const snowmen = new Snowmen(scene, snowGltf, tags, town.colliders);
  snowmen.groundAt = groundAt;
  const markers = new Markers(scene, puffs);
  const statue = new Statue(scene, gltf); // the Avalanche Dash record holder, in gold
  // the Wardrobe stall: wear free looks, buy premium ones (minted to your wallet)
  let owned = new Set();
  const rented = new Map(); // what you've rented till when (a glider, a board, skis) and board wax (lane L3)
  let myFlakes = 0;
  let myHomes = []; // [[plot id, owner's name, is it yours]] (Igloo Estates)
  const stored = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch {
      /* no storage */
    }
    return null;
  };
  const wearLook = (look, { tell = true } = {}) => {
    prefs = { ...prefs, fur: look.fur, acc: look.acc };
    savePrefs(prefs);
    tintFur(yeti.root, `#${look.fur}`);
    dress(yeti.root, look.acc);
    inside?.restyle(prefs);
    if (tell && net.ready) net.send({ t: 'look', fur: look.fur, acc: look.acc });
  };
  // the Lucky Igloo: a prize wheel drawn on Sui (wallets only)
  let spinsLeft;
  // the igloo's door faces the plaza: that's where you spin
  const LUCKY_DOOR = (() => {
    const d = Math.hypot(LUCKY_AT.x, LUCKY_AT.z);
    return { x: LUCKY_AT.x - (LUCKY_AT.x / d) * 2.9, z: LUCKY_AT.z - (LUCKY_AT.z / d) * 2.9 };
  })();
  const lucky = new LuckyWheel(ui, {
    onSpin: () => net.send({ t: 'spin' }),
    onClose: (npc) => {
      input.enabled = true;
      input.keys.clear();
      if (npc && npc !== 'arena' && net.ready) net.send({ t: 'bye', npc });
    },
  });
  const wardrobe = new Wardrobe(ui, {
    onEquip: (look) => wearLook(look),
    onBuy: (sku) => net.send({ t: 'buy', sku }),
    onClose: () => {
      input.enabled = true;
      input.keys.clear();
      if (counterOpen) {
        counterOpen = false;
        inside?.shopDone(); // step back from the counter
      }
      // the camera goes back where it was before the mirror
      if (mirror) Object.assign(follow, mirror);
      mirror = null;
      if (mode === 'inside') inside?.mirrorOff();
    },
  });
  // the shops' counters (Igloo Estates, the Powder Garage); the Outfit Shop's is the wardrobe, with a mirror
  const shop = new ShopPanel(ui, {
    onBuy: (sku) => net.send({ t: 'buy', sku }),
    onBuyHome: (id) => net.send({ t: 'buyHome', id }),
    onPaint: (color) => {
      stored('ft.paint', color);
      net.send({ t: 'paint', color });
    },
    onClose: () => {
      input.enabled = true;
      input.keys.clear();
      inside?.shopDone();
    },
  });
  const openShop = (spec) => {
    if (spec.key === 'outfits') return openWardrobe();
    const counter = COUNTERS[spec.key];
    if (counter) {
      // food at the cafe, a patch-up at the clinic, padding at the Snow Patrol post
      input.enabled = false;
      input.keys.clear();
      counterOpen = true;
      const off = perks.discounts?.[spec.key] ?? 0; // a friend's price (lane M4)
      const choices = Object.entries(counter.items).map(([id, it]) => [id, itemLabel({ ...it, price: priceAfter(it.price, off) })]);
      dialogue.open({ npc: `counter:${spec.key}`, name: `${counter.keeper} · ${counter.name}`, line: off ? `${counter.line} (For a friend: ${Math.round(off * 100)}% off.)` : counter.line, choices: [...choices, ['bye', 'Not now']], mood: 'happy' });
      return;
    }
    input.enabled = false;
    input.keys.clear();
    shop.open(spec.key, { flakes: myFlakes, guest: !!me?.guest, owned: [...owned], homes: myHomes, paint: stored('ft.paint') ?? 'Red', off: perks.discounts?.[spec.key] ?? 0 });
  };
  // the wardrobe: in your room at the Snowdrift Inn (and later in your own igloo)
  const openWardrobe = () => {
    input.enabled = false;
    input.keys.clear();
    wardrobe.open({ look: { fur: prefs.fur, acc: prefs.acc ?? [] }, owned, flakes: myFlakes, guest: !!me?.guest, off: perks.discounts?.outfits ?? 0 });
  };
  // a sleep in your bed: rested (jobs pay more for a while), and you start at the inn next time
  const slept = () => {
    stored('ft.bed', inside?.spec?.room === 'own' ? 'home' : 'inn'); // you start at this door next time
    if (net.ready) net.send({ t: 'rest' });
    else hud.toast('A good sleep. You start at the inn next time.', 3200);
  };
  let mirror = null; // the camera before the Wardrobe turned it round to face you
  // "Can you point me somewhere?" (any of the townsfolk, lane L1): the places nearest them, or the big map
  let wayList = [];
  let wayName = '';
  const askTheWay = (key) => {
    const at = npcPos(key) ?? player?.root.position ?? { x: 0, z: 0 };
    wayName = snowmen.byNpc(key)?.name ?? remotes.byNpc(key)?.name ?? '';
    const seen = new Set();
    wayList = bigmap.places
      .filter((q) => q.kind !== 'danger' && q.kind !== 'district')
      .map((q) => ({ q, d: Math.hypot(q.x - at.x, q.z - at.z) }))
      .sort((a, b) => a.d - b.d)
      .filter(({ q, d }) => d > 12 && !seen.has(q.label) && seen.add(q.label))
      .slice(0, 6)
      .map(({ q }) => q);
    dialogue.open({ npc: `way:${key}`, name: wayName, line: 'Where to? I can point you there.', choices: [...wayList.map((q, i) => [String(i), q.label]), ['map', 'Somewhere else (the map)'], ['bye', 'Never mind']], mood: 'talk' });
  };
  const dialogue = new Dialogue(ui, {
    onChoose: (npc, c) => {
      if (String(c).startsWith('mission:')) {
        dialogue.close();
        net.send({ t: 'mstart', id: c.slice(8) }); // a mission (lane F1)
        return;
      }
      if (String(c).startsWith('shift:')) {
        dialogue.close();
        setTimeout(() => startShift(c.slice(6)), 0); // a shift job (lane M2)
        return;
      }
      if (c === 'way' && !npc.includes(':')) return askTheWay(npc);
      if (npc.startsWith('way:')) {
        const q = wayList[Number(c)];
        if (c === 'map') {
          dialogue.close();
          openBigMap();
        } else if (q) {
          setDestination(q.x, q.z, q.label);
          dialogue.open({ npc: 'way-done', name: wayName, line: `${q.label}? That way! Follow the arrows on the snow, or press X and off you go.`, choices: [['bye', 'Thanks!']], mood: 'happy' });
        } else dialogue.close();
        return;
      }
      if (npc === 'way-done') return dialogue.close();
      if (npc.startsWith('counter:')) {
        dialogue.close();
        if (c !== 'bye' && net.ready) net.send({ t: 'counter', shop: npc.slice(8), item: c });
        return;
      }
      if (npc === 'camp') {
        dialogue.close();
        if (c !== 'bye' && campMenu && player) setTimeout(() => camps.begin(c, campMenu, player), 0);
        return;
      }
      if (npc === 'runs') {
        dialogue.close();
        if (['descent', 'avalanche', 'night', 'downhill', 'slalom'].includes(c)) setTimeout(() => startRun(c), 0);
        return;
      }
      if (npc === 'arena' || npc === 'games') {
        dialogue.close();
        if (['dash', 'race', 'sumo', 'brawl', 'snowball', 'mystery'].includes(c)) setTimeout(() => enterGame(c), 0);
        return;
      }
      net.send({ t: 'choose', npc, c });
    },
    onClose: () => {
      input.enabled = true;
      input.keys.clear();
    },
  });
  let quest = null;
  // world events (shared/events.js): Aurora Hour and Blizzard
  const events = { aurora: false, blizzard: false };
  let storm = 0;
  const setEvent = (name, on, announce) => {
    if (!(name in events) || events[name] === on) return;
    events[name] = on;
    if (name === 'aurora') dayNight.auroraOn = on;
    if (announce && on) sound.play('event');
    hud.banner(events.aurora ? 'Aurora Hour! Every job in town pays double' : events.blizzard ? 'Blizzard! Hold on to your hat' : null);
  };
  let fixK = 0;
  let lastFix = 0;
  let lastTake = 0;
  const npcPos = (key) => snowmen.byNpc(key)?.pos ?? remotes.byNpc(key)?.pos ?? null;
  // who the aim can lock on to (lane G): the Wilds' lot first, then townsfolk; other players only out past the fence
  const lockables = () => {
    const out = [];
    const me = player?.root.position;
    const wild = me && Math.hypot(me.x, me.z) > VILLAGE_R;
    for (const r of remotes.map.values()) {
      const pos = remotes.pos(r.id);
      if (!pos) continue;
      if (r.foe || r.bot) out.push({ id: r.id, pos, foe: !!r.foe });
      else if (wild && Math.hypot(pos.x, pos.z) > VILLAGE_R) out.push({ id: r.id, pos, foe: false });
    }
    for (const s of snowmen.map.values()) if (s.pos && !s.down) out.push({ id: s.id, pos: s.pos, foe: !!s.foe });
    for (const id of wilds.wolves.keys()) {
      const pos = wilds.wolfPos(id);
      if (pos) out.push({ id, pos, foe: true });
    }
    return out;
  };
  const entPos = (id) => (id === net.id ? player?.root.position : remotes.pos(id) ?? snowmen.map.get(id)?.pos ?? wilds.wolfPos(id) ?? null);
  let myTag = null;
  let lastSend = 0;
  const connect = async (who) => {
    let room = 'town-1';
    try {
      room = (await fetchJSON(`/join?tz=${localZone()}`)).room; // a town in your own time zone
    } catch {
      /* offline: stays town-1 and the connect below fails fast */
    }
    const at = player ? { x: player.root.position.x, z: player.root.position.z } : {};
    net.room = room;
    const welcome = await net.connect(`${WS}/ws?room=${room}`, { t: 'hello', token: who.token ?? null, name: who.name, fur: prefs.fur, acc: prefs.acc, paint: stored('ft.paint') ?? 'Red', tz: localZone(), fresh: firstVisit, ...at });
    if (!welcome) {
      hud.setOnline(0, false);
      hud.toast('Town server offline: exploring solo');
      return;
    }
    for (const p of welcome.players) remotes.add(p);
    for (const n of welcome.npcs ?? []) snowmen.add(n);
    ride.stop();
    vehicles.me = welcome.you.name;
    vehicles.myId = welcome.id;
    // back where you logged out last time (lane I: the server remembers it, and picks somewhere safe if that was the Wilds)
    if (firstVisit && welcome.spot && player && !P.has('at')) {
      player.root.position.set(welcome.spot.x, groundAt(welcome.spot.x, welcome.spot.z), welcome.spot.z);
      player.root.rotation.y = welcome.spot.ry;
      follow.yaw = welcome.spot.ry + Math.PI;
    }
    firstVisit = false;
    vehicles.set(welcome.vehicles);
    owned = new Set(welcome.you.owned ?? []);
    rented.clear();
    for (const [what, until] of welcome.rentals ?? []) rented.set(what, until);
    myFlakes = welcome.balance ?? 0;
    // the igloos players have bought; if you slept in yours last time, you start at its door
    vitals.setHp(welcome.hp ?? 100, welcome.pad ?? 0);
    for (const f of welcome.foes ?? []) foeKinds.set(f.id, f.kind);
    for (const f of welcome.foes ?? []) {
      if (f.kind === 'wolf') wilds.addWolf(f);
      else if (f.kind === 'rogue') snowmen.add({ id: f.id, npc: null, name: f.name, role: '', hat: f.hat, scarf: f.scarf, x: f.x, z: f.z, ry: f.ry, a: 'idle', foe: true });
      else remotes.add({ id: f.id, name: f.name, fur: f.fur, acc: f.acc, bot: true, foe: f.kind, scale: f.scale });
    }
    for (const b of welcome.loot ?? []) wilds.addBag(b);
    if (typeof welcome.warmth === 'number') wilds.setWarmth(welcome.warmth, false);
    camps.setAll(welcome.fires);
    drifts.setAll(welcome.drifts ?? []);
    finds.setFound(welcome.finds ?? []);
    // what's in your hand (lane G): snowballs to start; the gear you held last time, if it's yours
    combat.setAmmo(welcome.ammo ?? 10);
    combat.setTool('snowball', player);
    try {
      const g = localStorage.getItem('ft.tool');
      if (g && g !== 'snowball' && combat.has(g, owned)) net.send({ t: 'tool', g });
    } catch {
      /* no storage: snowballs it is */
    }
    for (const q of welcome.players) if (q.tool) holdProp(remotes.map.get(q.id)?.yeti.root, q.tool);
    // the Snow Patrol (lane D): officers out and about, who has stars, any roadblocks
    patrolFx ??= new PatrolFx(patrolScene.scene, patrolScene.groundAt, town.colliders);
    for (const u of welcome.units ?? []) remotes.add(u);
    for (const [id, n] of welcome.heats ?? []) remotes.stars(id, n);
    for (const q of welcome.players) if (q.heat) remotes.stars(q.id, q.heat);
    for (const g of [0, 1, 2, 3]) patrolFx.roadblock(g, (welcome.roadblocks ?? []).includes(g));
    heatStars.set(0);
    minimap.search = null;
    patrolFx.setCooler(0);
    camps.setLogs(welcome.logs ?? 0, player);
    for (const k of Object.keys(myPack)) delete myPack[k];
    Object.assign(myPack, welcome.pack ?? {});
    camps.checkpoint = welcome.checkpoint ?? null;
    myHomes = welcome.homes ?? [];
    if (me?.token && !me.guest) walletApp.ctx.api('/me/gallery').then((r) => (myGallery = r.picks ?? []), () => {});
    town.colliders.push(...igloos.setHomes(myHomes));
    const myIgloo = igloos.list.find((i) => i.mine && i.door);
    if (myIgloo && stored('ft.bed') === 'home' && !P.has('at') && player) {
      const out = Math.atan2(myIgloo.door.x - myIgloo.x, myIgloo.door.z - myIgloo.z);
      player.root.position.set(myIgloo.door.x + Math.sin(out) * 1.2, groundAt(myIgloo.door.x, myIgloo.door.z), myIgloo.door.z + Math.cos(out) * 1.2);
      player.root.rotation.y = out;
      follow.yaw = out + Math.PI;
    }
    // the server only lets you wear free looks and ones you own: show what it decided
    if (welcome.you.fur && (welcome.you.fur !== prefs.fur || JSON.stringify(welcome.you.acc) !== JSON.stringify(prefs.acc))) wearLook({ fur: welcome.you.fur, acc: welcome.you.acc ?? [] }, { tell: false });
    for (const [name, on] of Object.entries(welcome.events ?? {})) setEvent(name, on, false);
    hud.setFlakes(welcome.balance ?? 0);
    trophyCase.set(welcome.trophies ?? [], !!welcome.you.guest);
    if (welcome.you.guest) hud.toast('Exploring as a guest: Flakes reset when you leave');
  };
  net.on('join', (m) => {
    if (m.foe) foeKinds.set(m.id, m.foe); // (a mission's runner or raiders: lane F1)
    remotes.add(m);
  });
  net.on('leave', (m) => remotes.remove(m.id));
  net.on('s', (m) => {
    const t = performance.now();
    remotes.snapshot(m.p, t);
    snowmen.snapshot(m.p, t);
    wilds.snapshot(m.p, t);
  });
  net.on('look', (m) => remotes.look(m.id, m.fur, m.acc));
  net.on('chat', (m) => {
    const now = performance.now();
    if (m.id === net.id) return myTag && tags.say(myTag, m.text, now);
    if (!remotes.chat(m.id, m.text, now)) snowmen.chat(m.id, m.text, now);
  });
  net.on('na', (m) => snowmen.setAnim(m.id, m.a));
  net.on('event', (m) => setEvent(m.name, !!m.on, true));
  net.on('npc', (m) => {
    if (m.close) return dialogue.close();
    if (mode !== 'town') return;
    input.enabled = false;
    input.keys.clear();
    dialogue.open(m);
    sound.play('talk');
    phone.log(m.line, m.name);
  });
  // what your standing pays off (lane M4): friends, organisations, and the discount at each shop (the server charges it)
  net.on('perks', (m) => {
    perks = m;
  });
  // missions (lane F1): the objective line (the step, the time left, the lives) and a quiet route to the target
  let mission = null; // { id, title, n, of, text, target, until, lives }
  let missionList = null; // the phone's Missions app (lane F3)
  net.on('missions', (m) => {
    missionList = m.list ?? [];
    if (phone.isOpen && phone.app === 'missions') phone.render();
  });
  let missionAim = null; // where the route last pointed
  const missionLine = () => {
    if (!mission) return;
    const left = mission.until ? Math.max(0, Math.ceil((mission.until - performance.now()) / 1000)) : null;
    const time = left !== null ? ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';
    const lives = mission.lives != null ? ` · ${'♥'.repeat(Math.max(0, mission.lives))}` : mission.count != null ? ` · ${mission.got ?? 0}/${mission.count}` : '';
    hud.quest({ title: `${mission.title} · ${mission.n}/${mission.of}`, step: `${mission.text}${time}${lives}` });
  };
  const missionRoute = () => {
    if (!mission?.target || !player) return;
    const t = mission.target;
    const at = t.npc ? npcPos(t.npc) : t.foe ? entPos(t.foe) : { x: t.x, z: t.z };
    if (!at || (missionAim && Math.hypot(at.x - missionAim.x, at.z - missionAim.z) < 6)) return;
    missionAim = { x: at.x, z: at.z };
    guide.go(at.x, at.z, 'your objective', player.root.position, { walk: !ride.v });
    bigmap.update({ route: guide.route?.pts ?? null, dest: guide.dest });
  };
  setInterval(() => {
    if (!mission) return;
    missionLine();
    missionRoute();
  }, 500);
  net.on('mission', (m) => {
    if (m.failed && !m.over) {
      hud.toast(`${m.failed} Back to the last checkpoint.`, 3500);
      sound.play('ui');
      return;
    }
    if (m.over) {
      mission = null;
      missionAim = null;
      guide.clear();
      bigmap.update({ route: null, dest: null });
      if (m.done) {
        hud.quest({ title: m.title, step: m.reward ? `Mission complete! +${m.reward} Flakes` : m.replay ? 'Mission complete! (a replay: just for fun)' : 'Mission complete!', done: true });
        sound.play('quest');
      } else hud.quest({ title: 'Mission over', step: m.failed ?? '', done: true, failed: true });
      return;
    }
    const fresh = !mission || mission.n !== m.n || mission.id !== m.id;
    mission = { ...m, until: m.left != null ? performance.now() + m.left : null };
    if (fresh) {
      missionAim = null;
      sound.play('ui');
    }
    missionLine();
    missionRoute();
  });
  net.on('drifts', (m) => drifts.setAll(m.on ?? []));
  // gear and scuffles (lane G)
  net.on('tool', (m) => {
    combat.setTool(m.g, player);
    if (typeof m.ammo === 'number') combat.setAmmo(m.ammo);
    if (m.error) return hud.toast(m.error, 2600);
    try {
      localStorage.setItem('ft.tool', m.g);
    } catch {
      /* not kept: fine */
    }
  });
  net.on('ammo', (m) => {
    combat.setAmmo(m.n);
    if (m.empty) hud.toast('Out of snowballs! Hold G to scoop some up.', 2200);
    if (m.scooped) hud.toast(`A handful of snowballs: ${m.n} now.`, 1600);
  });
  net.on('held', (m) => holdProp(remotes.map.get(m.id)?.yeti.root, m.g));
  net.on('boomer', (m) => combat.boomer(scene, m));
  net.on('miss', (m) => {
    const from = entPos(m.by);
    if (from) markers.throw(from.clone().setY(from.y + 1.5), new THREE.Vector3(m.x, groundAt(m.x, m.z) + 0.3, m.z), () => {});
  });
  net.on('dodged', () => hud.toast('Dodged!', 900));
  // heat and the Snow Patrol (lane D)
  net.on('heat', (m) => {
    if (m.id !== net.id) return remotes.stars(m.id, m.n);
    const up = m.n > heatStars.n;
    heatStars.set(m.n);
    if (up) {
      hud.toast(`Snow Patrol: ${m.why ?? 'mischief'}! ${'❄'.repeat(m.n)}`, 2600);
      sound.play('ui');
    }
    if (!m.n) minimap.search = null;
  });
  net.on('search', (m) => {
    heatStars.search(!!m.on);
    minimap.search = m.on ? { x: m.x, z: m.z, r: m.r } : null;
  });
  net.on('lost', (m) => hud.toast(m.how === 'hid' ? 'They gave up looking: you lost the Snow Patrol!' : m.how === 'escaped' ? 'Out of sight, out of mind: you lost the Snow Patrol!' : 'The Snow Patrol lost you.', 3200));
  net.on('net', (m) => {
    const from = entPos(m.by);
    const to = entPos(m.to);
    if (from && to) markers.throw(from.clone().setY(from.y + 1.6), to.clone().setY(to.y + 1.2), () => {});
    if (!m.hit) return;
    setTimeout(() => patrolFx?.net(() => entPos(m.to), m.ms - 300), 300);
    if (m.to === net.id && player && !ride.v) {
      combat.stopAim();
      player.stunned = m.ms / 1000;
      player.play('hit', m.ms / 1000);
      hud.toast('Netted! Wriggle, wriggle...', 1800);
    }
  });
  net.on('caught', (m) => {
    if (!player) return;
    if (ride.v) ride.stop();
    combat.stopAim();
    vitals.knockedOut(true, 'CAUGHT');
    const fade = document.querySelector('.scene-fade') ?? Object.assign(document.createElement('div'), { className: 'scene-fade' });
    if (!fade.parentNode) ui.appendChild(fade);
    setTimeout(() => fade.classList.add('on'), 600);
    setTimeout(() => {
      player.root.position.set(m.x, groundAt(m.x, m.z), m.z);
      player.root.rotation.set(0, Math.PI / 2, 0);
      player.vel.set(0, 0, 0);
      player.stunned = 0;
      follow.yaw = -Math.PI / 2;
      vitals.knockedOut(false);
      fade.classList.remove('on');
      patrolFx?.setCooler(performance.now() + m.ms);
      hud.toast(m.fine ? `Caught! A ${m.fine} Flake fine, and ${Math.round(m.ms / 1000)} seconds in the Cooler.` : `Caught! ${Math.round(m.ms / 1000)} seconds in the Cooler.`, 4200);
    }, 1500);
  });
  net.on('free', () => {
    patrolFx?.setCooler(0);
    hud.toast("You're free to go. Keep the snowballs friendly out there!", 3200);
  });
  net.on('roadblock', (m) => patrolFx?.roadblock(m.gate, !!m.on));
  // something found (lane F5): a Golden Flake, a stunt jump, a photo spot, and what the flakes unlocked
  net.on('found', (m) => {
    finds.answered(m.kind, m.i);
    if (!m.ok) {
      if (m.dup) finds.markFound(m.kind, m.i);
      return;
    }
    finds.markFound(m.kind, m.i);
    const n = m.counts ?? {};
    const pay = m.pay ? ` (+${m.pay} Flakes)` : '';
    if (m.kind === 'flake') {
      hud.toast(`A Golden Flake! ${n.flake} of ${FIND_COUNT.flake} found${pay}`, 3000);
      sound.play('flake');
    } else if (m.kind === 'jump') {
      hud.stunt('Stunt jump!', `${n.jump} of ${FIND_COUNT.jump} stunt jumps${pay}`);
      sound.play('quest');
    } else if (m.kind === 'photo') {
      hud.toast(`Photo spot: ${PHOTOS[m.i]?.label}! ${n.photo} of ${FIND_COUNT.photo} found${pay}`, 3500);
      sound.play('quest');
    }
    if (m.owned) owned = new Set(m.owned);
    (m.unlocked ?? []).forEach((u, k) => setTimeout(() => {
      hud.stunt('Unlocked!', `${u.name}, ${u.blurb}: ${u.at} Golden Flakes found`);
      sound.play('buy');
    }, 2600 * (k + 1)));
  });
  net.on('drift', (m) => drifts.set(m.id, !!m.on));
  net.on('jobs', (m) => {
    hiring = m;
    if (phone.isOpen && phone.app === 'jobs') phone.render();
  });
  // the townsfolk asking for help (lane M3): a wave as you pass, or a message on your phone
  net.on('ask', (m) => {
    phone.log(m.text, m.name);
    hud.toast(m.phone ? `📱 ${m.name}: ${m.text}` : `${m.name} waves you over: "${m.text}"`, 5000);
    sound.play('ui');
  });
  net.on('quest', (m) => {
    quest = m.done ? null : m;
    hud.quest(m);
    if (m.done) {
      sound.play(m.failed ? 'ui' : 'quest');
      markers.clearItems();
      if (!m.failed && player) puffs.emit(player.root.position.x, 2.2, player.root.position.z, 24, { vy: 3, spread: 2.5, size: 0.45, life: 0.9, color: 0xffd27a, kind: 1, drag: 2 });
    }
  });
  net.on('item', (m) => {
    markers.item(m);
    if (m.taken) sound.play('flake');
  });
  net.on('hit', (m) => {
    const from = entPos(m.by);
    const to = entPos(m.id);
    if (from && to) markers.throw(from.clone().setY(1.5), to.clone().setY(1.3), () => player && to.distanceTo(player.root.position) < 25 && sound.play('hit'));
  });
  net.on('fix', (m) => (fixK = m.k));
  // ---- the Wilds: their attacks, your Warmth, knockouts, loot
  net.on('foeattack', (m) => {
    const from = entPos(m.id);
    const to = entPos(m.to);
    if (!from || !to) return;
    if (m.kind === 'throw') wilds.shoot(from.clone().setY(from.y + 1.6), to.clone().setY(to.y + 1.3), m.hit, puffs);
    else if (m.hit) puffs.emit(to.x, to.y + 1, to.z, 12, { vy: 1.6, spread: 1.6, size: 0.45, life: 0.5 });
    if (player && to.distanceTo(player.root.position) < 25) sound.play(m.kind === 'throw' ? 'throw' : 'shove');
  });
  net.on('warmth', (m) => {
    const out = player ? Math.hypot(player.root.position.x, player.root.position.z) > VILLAGE_R : false;
    wilds.setWarmth(m.w, out);
    if (m.w < 30 && out && !warnedCold) {
      warnedCold = true;
      hud.toast('Freezing! Get to a fire, indoors, or back inside the fence to warm up.', 3200);
    }
    if (m.w > 60) warnedCold = false;
  });
  // Health (lane C): hits, the cold, falls, being run over; mending
  let warnedHurt = false;
  net.on('hp', (m) => {
    vitals.setHp(m.hp, m.pad);
    if (m.hit) {
      vitals.hurt(m.kind);
      // a light hit staggers you (a heavy one knocked you down already: lane G)
      if (m.kind === 'hit' && player && mode === 'town' && !ride.v && !(player.stunned > 0) && !(player.hold > 0)) player.play('hit', 0.35);
      if (m.kind !== 'cold') {
        sound.play('hit');
        follow.shake = 0.3;
      }
      if (m.hp < 25 && !warnedHurt) {
        warnedHurt = true;
        hud.toast(m.kind === 'cold' ? "You're freezing! Find a fire or get indoors, fast." : 'Badly hurt! Get to the Warm-up Clinic, eat something, or rest.', 3600);
      }
    }
    if (m.hp > 40) warnedHurt = false;
  });
  net.on('served', (m) => {
    const it = COUNTERS[m.shop]?.items?.[m.item];
    if (!it) return;
    sound.play('buy');
    if (m.shop === 'clinic') hud.toast(m.free ? 'Doc Cozy patches you up. "No charge. Just stay warm out there!"' : 'Doc Cozy patches you up. Right as rain!', 3400);
    else if (it.pad) hud.toast('Your vest is mended, good as new.', 2600);
    else hud.toast(`${it.name}! ${itemLabel(it).split(' (')[1].split(')')[0]}.`, 2800);
  });
  net.on('foehurt', (m) => {
    const kind = foeKinds.get(m.id);
    const S = kind && FOES[kind];
    if (S) hpBars.show(m.id, m.hp / S.hp, kind === 'wolf' ? 1.5 : kind === 'rogue' ? 2.3 : 2.8 * (S.scale ?? 1));
  });
  let warnedCold = false;
  net.on('knock', (m) => {
    if (player && !ride.v && !runs.active) player.vel.set(m.vx, 0, m.vz);
    if (m.down && player && !ride.v && !runs.active) combat.knockedDown(player, m.down); // flat on your back (lane G)
  });
  net.on('ko', (m) => {
    // knocked out: everything fades, and you wake at the Warm-up Clinic
    if (!player) return;
    if (ride.v) ride.stop();
    if (runs.active) runs.stop();
    camps.stop(player);
    liftRide = null;
    vitals.knockedOut(true);
    slowmo = 0.9;
    slowK = 0.3;
    const fade = document.querySelector('.scene-fade') ?? Object.assign(document.createElement('div'), { className: 'scene-fade' });
    if (!fade.parentNode) ui.appendChild(fade);
    setTimeout(() => fade.classList.add('on'), 700);
    player.to('hit', { once: true, fade: 0.05 });
    setTimeout(() => {
      player.root.position.set(m.x, groundAt(m.x, m.z), m.z);
      player.root.rotation.set(0, m.ry, 0);
      player.vel.set(0, 0, 0);
      follow.yaw = m.ry + Math.PI;
      wilds.setWarmth(m.w, false);
      vitals.setHp(m.hp ?? 100, m.pad ?? vitals.pad);
      vitals.knockedOut(false);
      fade.classList.remove('on');
      const who = { bandit: 'The Grumble Gang', wolf: 'The wolves', rogue: 'The rogue snowmen', brute: 'The rogue yeti', fall: 'That fall', vehicle: 'A speeding snowmobile', crash: 'That crash' }[m.by] ?? 'The cold';
      if (m.at === 'camp') hud.toast(`${who} knocked you out! You came round by your campfire${m.fee ? ` (a bandit pinched ${m.fee} Flakes)` : ''}.`, 4200);
      else hud.toast(`${who} knocked you out! Doc Cozy warmed you up${m.fee ? ` (-${m.fee} Flakes)` : ''}.`, 4200);
    }, 1600);
  });
  // campfires
  net.on('fire', (m) => camps.setFire(m.id, m.until, m.lit, m.by === net.id));
  net.on('pile', (m) => camps.setPile(m.id, m.n));
  net.on('logs', (m) => camps.setLogs(m.n, player));
  net.on('cocoa', () => hud.toast('A hot mug of cocoa. +30 Warmth!', 2400));
  net.on('toasty', (m) => wilds.toasty(m.left));
  net.on('checkpoint', (m) => {
    camps.checkpoint = m.id;
    hud.toast('If the Wilds knock you out, you\u2019ll wake up by this fire (while it\u2019s still going).', 3400);
  });
  net.on('lootadd', (m) => wilds.addBag(m.bag));
  net.on('lootdel', (m) => wilds.removeBag(m.id));
  net.on('looted', (m) => {
    for (const it of m.items ?? []) myPack[it] = (myPack[it] ?? 0) + 1;
    sound.play('buy');
    hud.toast(`Found ${m.flakes ? `${m.flakes} Flakes` : 'no Flakes'}${m.items?.length ? `, ${m.items.join(', ')}` : ''}!`, 3000);
  });
  // someone sounded their horn: you hear it if you're near
  net.on('horn', (m) => {
    if (m.id === net.id || !player) return;
    const at = entPos(m.id);
    const d = at ? at.distanceTo(player.root.position) : 99;
    if (d < 45) sound.play('horn', 1 - d / 50);
  });
  // someone got on or off a vehicle; if it's you getting on, you're riding now
  net.on('veh', (m) => {
    vehicles.apply(m);
    const v = vehicles.map.get(m.id);
    if (v && m.rider === net.id && player && ride.v !== v) {
      // getting on: swing a leg over (or sit down), moving onto the seat
      ride.start(v);
      const pp = player.root.position;
      Object.assign(ride, { phase: 'on', t: 0, from: { x: pp.x, y: pp.y, z: pp.z, ry: player.root.rotation.y }, accS: 0, airS: 0 });
      player.vel.set(0, 0, 0);
      player.to(v.kind === 'sled' ? 'sitdown' : 'mount', { once: true, fade: 0.1 });
      rideCam = { dist: follow.dist };
      follow.dist = 10.5;
      hud.toast(v.kind === 'sled' ? 'On the sled: steer with A D, S to brake, Space to slide, find a slope! C looks back, V changes the view, F to get off' : 'On the snowmobile: W to go, S to brake, A D to steer, Space to slide. C looks back, V changes the view, F to get off', 4200);
      rideCam.pitch = follow.pitch;
      rideView = 0;
    }
  });
  // borrowing (lane I): a townsfolk lent you their ride, or took it back
  net.on('vehlend', (m) => {
    vehicles.lend(m.id, m.to);
    const v = vehicles.map.get(m.id);
    if (v && m.to === net.id) hud.toast(`You can ride ${v.owner}'s ${v.kind}: it's beside their igloo. Bring it back within ten minutes!`, 4200);
  });
  net.on('vehtaken', (m) => {
    if (ride.v && ride.v.id === m.id && player && ride.phase === 'go') throwOff();
  });
  // vehicle health (lane B5): dents, and breaking down in a poof
  net.on('vehhp', (m) => vehicles.setHp(m.id, m.hp));
  net.on('vehbreak', (m) => {
    const mine = ride.v && ride.v.id === m.id;
    const kind = mine ? ride.v.kind : null;
    const at = vehicles.breakdown(m.id);
    if (at) {
      vehicles.poof(at);
      puffs.emit(at.x, at.y + 0.6, at.z, 26, { vy: 2.6, spread: 2.6, size: 0.7, life: 1, color: 0xb9bec8, gravity: 2, drag: 1.5 });
      if (player && Math.hypot(at.x - player.root.position.x, at.z - player.root.position.z) < 45) sound.play('poof');
    }
    if (mine && player && ride.phase === 'go') {
      throwOff();
      hud.toast(`Your ${kind} broke down! It'll be back, mended, in a few minutes.`, 3800);
    }
  });
  net.on('rested', (m) => {
    hud.toast(m.bonus ? `Well rested! Jobs pay ${Math.round(m.bonus * 100)}% more for ${Math.round(m.mins)} minutes. You'll start at the inn next time.` : 'A good sleep. You start at the inn next time.', 4500);
  });
  net.on('spun', (m) => {
    if (typeof m.spinsLeft === 'number') spinsLeft = m.spinsLeft;
    lucky.result(m);
    if (m.trophies?.length) setTimeout(() => m.trophies.forEach((t) => trophyCase.earn(t)), 3700); // once the wheel lands
  });
  net.on('trophy', (m) => trophyCase.earn(m));
  net.on('rented', (m) => rented.set(m.what, m.until));
  // ---- gliding (lane L4): with a glider (yours, or rented), from the top of the ramp; the server says go
  const hasGlider = () => owned.has('gear:glider') || (rented.get('glider') ?? 0) > Date.now();
  let glideCam = null;
  const startGlide = () => {
    if (glider.active || !player || ride.v) return;
    glider.start(player);
    fallTop = null;
    glideCam = { dist: follow.dist, pitch: follow.pitch };
    follow.dist = 9.5;
    follow.pitch = 0.2;
    follow.yaw = glider.heading + Math.PI;
    hud.toast('Run for it! A/D to bank · W to dive · S to slow down. Birds circle where the air rises.', 4500);
  };
  const launchGlider = () => {
    if (glider.active || !player) return;
    if (net.ready) net.send({ t: 'launch' });
    else startGlide(); // exploring solo: fly anyway
  };
  const landGlider = (l) => {
    if (glideCam) {
      follow.dist = glideCam.dist;
      follow.pitch = glideCam.pitch;
      glideCam = null;
    }
    player.root.position.set(l.x, groundAt(l.x, l.z), l.z);
    player.vel.set(0, 0, 0);
    player.onGround = true;
    fallTop = null;
    if (l.soft) {
      player.to('idle', { fade: 0.25 });
      sound.play('land');
    } else {
      player.to('hit', { once: true, fade: 0.05 });
      sound.play('bump', 1.6);
      puffs.emit(l.x, groundAt(l.x, l.z) + 0.6, l.z, 22, { vy: 2.5, spread: 2.5, size: 0.55, life: 0.8, color: 0xffffff, gravity: 4, drag: 2 });
    }
    if (net.ready) net.send({ t: 'land', soft: l.soft, rings: l.rings, vy: Math.round(l.vy * 10) / 10, crash: !!l.crash });
    else hud.toast(l.soft ? 'Touchdown!' : 'Oof! A tumble in the snow.', 2000);
  };
  net.on('glide', (m) => m.ok && startGlide());
  net.on('landed', (m) => {
    const bits = [];
    if (m.target) bits.push(m.target.ring === 0 ? `Bullseye at ${m.target.name}!` : `On the target at ${m.target.name}, ${m.target.d} m out`);
    if (m.slalom) bits.push(`Sky Slalom in ${m.slalom.secs} s${m.slalom.medal ? `: ${m.slalom.medal}` : ''}${m.slalom.best ? ' (your best!)' : ''}`);
    else if (m.rings) bits.push(`${m.rings} of ${SLALOM.length} rings`);
    if (!m.soft) bits.push(`A hard landing: -${m.hurt ?? 0} Health`);
    if (!bits.length) bits.push(`A soft landing after ${m.secs} s in the air`);
    if (m.pay) bits.push(`+${m.pay} Flakes`);
    hud.toast(bits.join(' · '), 4500);
    if (m.pay) sound.play('quest');
  });
  net.on('shop', (m) => {
    owned = new Set(m.owned ?? [...owned]);
    if (typeof m.flakes === 'number') myFlakes = m.flakes;
    if (shop.isOpen) shop.result(m, { flakes: myFlakes, owned: [...owned] });
    else wardrobe.result(m);
    if (m.ok) sound.play('buy');
  });
  // Igloo Estates: your purchase, and everyone's homes
  net.on('home', (m) => {
    if (shop.isOpen) shop.result(m, { flakes: myFlakes, homes: myHomes });
    if (m.ok) {
      sound.play('buy');
      hud.toast(`Plot ${m.id} is yours! Your igloo is up on the Igloo Ring.`, 3500);
    }
  });
  net.on('homes', (m) => {
    myHomes = m.homes ?? [];
    town.colliders.push(...igloos.setHomes(myHomes));
    if (shop.isOpen) shop.result({ t: 'refresh' }, { flakes: myFlakes, homes: myHomes });
  });
  // someone's own snowmobile or sled: parked, gone home, repainted
  net.on('vehadd', (m) => vehicles.add(m.v));
  net.on('vehdel', (m) => {
    if (ride.v?.id === m.id) ride.stop();
    vehicles.remove(m.id);
  });
  net.on('vehpaint', (m) => vehicles.repaint(m.id, m.paint));
  net.on('toast', (m) => {
    hud.toast(String(m.text ?? ''), 2400);
    phone.log(String(m.text ?? ''));
  });
  net.on('bal', (m) => {
    if (typeof m.n === 'number') {
      hud.setFlakes(m.n);
      myFlakes = m.n;
      wardrobe.setFlakes(m.n);
      lucky.setFlakes(m.n);
    }
    if (m.capped) hud.toast('Daily Flake limit reached: come back tomorrow');
  });
  const board = { flakes: [], dash: [], race: [], sumo: [], snowball: [], page: 0 };
  const clockTime = (ms) => `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(1).padStart(4, '0')}`;
  const paintBoard = () => {
    if (board.page === 0) drawBoard(town.boardTex, board.flakes);
    else if (board.page === 1) drawBoard(town.boardTex, board.dash, { title: 'AVALANCHE DASH', sub: 'Best runs (score)' });
    else if (board.page === 2) drawBoard(town.boardTex, board.race.map((r) => ({ name: r.name, n: clockTime(r.n) })), { title: 'SNOW RACE', sub: 'Fastest down Flurry Peak' });
    else if (board.page === 3) drawBoard(town.boardTex, board.sumo, { title: 'ICE SUMO', sub: 'Most rounds won' });
    else drawBoard(town.boardTex, board.snowball, { title: 'SNOWBALLS', sub: 'Most team wins' });
  };
  net.on('board', (m) => {
    board.flakes = m.rows ?? [];
    board.dash = m.dash ?? [];
    board.race = m.race ?? [];
    board.sumo = m.sumo ?? [];
    board.snowball = m.snowball ?? [];
    paintBoard();
    statue.set(m.champion ?? null);
  });
  setInterval(() => {
    board.page = (board.page + 1) % 5;
    paintBoard();
  }, 8000);
  net.on('close', () => {
    dialogue.close();
    quest = null;
    hud.quest(null);
    markers.clearItems();
    hud.setOnline(0, false);
    hud.toast('Lost the town server: reconnecting…', 3000);
    remotes.clear();
    ride.stop();
    reconnect(1);
  });
  // a heartbeat (timers keep running in a background tab, unlike frames): the server drops players silent for 45 s
  setInterval(() => net.ready && net.send({ t: 'hb' }), 10000);
  // come back on our own after a server restart or a network blip (backing off up to 20 s)
  const reconnect = (attempt) => {
    setTimeout(async () => {
      if (!me || net.ready) return;
      await connect(me);
      if (net.ready) hud.toast('Back in town!', 2000);
      else reconnect(attempt + 1);
    }, Math.min(20000, 1500 * attempt));
  };
  hud.onChat = (text) => {
    if (net.ready) net.send({ t: 'chat', text });
    else if (myTag) tags.say(myTag, text, performance.now());
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && player && mode === 'town' && !hud.chatOpen && !dialogue.isOpen && e.target?.tagName !== 'INPUT') {
      e.preventDefault();
      input.keys.clear();
      hud.openChat();
    }
  });

  // ---- mini-games: walk up to a gate and press E
  let mode = 'town';
  let me = null;
  // inside an igloo: its own little scene, like a mini-game (game/interior.js)
  // your yeti walks itself a few steps: { yaw: the way it walks, t: for how long }
  let autoWalk = null;
  const walkFor = (yaw, t) =>
    new Promise((done) => {
      autoWalk = { yaw, t, done };
    });
  const enterIgloo = async (ig) => {
    if (mode !== 'town' || autoWalk) return;
    if (ig.room === 'lodge') ig.board = mountain.boardRows ?? null; // today's best times, on the lodge's wall
    if (!inside) inside = new Interior(renderer, gltf, { ui, onWardrobe: openWardrobe, onRest: slept, onCounter: openShop, say: (text) => hud.toast(text, 3000) });
    // in through the tunnel first, then the room (where you walk on in)
    const pp = player.root.position;
    hud.prompt(null);
    input.keys.clear();
    await walkFor(Math.atan2(ig.x - pp.x, ig.z - pp.z), 0.6);
    // everyone else: you've gone in (you're not left standing at the door)
    if (net.ready) net.send({ t: 'move', x: pp.x, z: pp.z, ry: player.root.rotation.y, a: 'inside' });
    mode = 'inside';
    input.keys.clear();
    hud.el.style.display = 'none';
    tags.layer.style.display = 'none';
    if (ig.kind === 'home') ig.gallery = ig.mine ? myGallery : []; // your NFTs on the walls (lane K3)
    await inside.visit(ig, prefs);
    mode = 'town';
    hud.el.style.display = '';
    tags.layer.style.display = '';
    input.keys.clear();
    clock.update();
    // out of the door and a couple of steps away from it, with the camera behind you
    if (ig.door) {
      const out = Math.atan2(ig.door.x - ig.x, ig.door.z - ig.z);
      player.root.position.set(ig.door.x - Math.sin(out) * 0.8, groundAt(ig.door.x, ig.door.z), ig.door.z - Math.cos(out) * 0.8);
      player.root.rotation.y = out;
      follow.yaw = out + Math.PI;
      walkFor(out, 0.6);
    }
  };
  // the Games Hall (ring 1 of Flurry Village): every game is played from here now (the gates are gone)
  const openGames = (host = null) => {
    input.enabled = false;
    input.keys.clear();
    dialogue.open({
      npc: 'games',
      name: host ? `${host} · Games Hall` : 'Games Hall',
      line: host === 'Old Bucket' ? 'Eh? A game, is it? Pick one, young yeti.' : 'Welcome to the Games Hall! What are we playing?',
      choices: [
        ['dash', 'Avalanche Dash (outrun the avalanche)'],
        ['race', 'Snow Race (downhill on a board)'],
        ['sumo', 'Ice Sumo (every yeti for themselves)'],
        ['brawl', 'Ice Brawl (at the rink: belly slides, spins, power-ups)'],
        ['snowball', 'Snowball Showdown (teams)'],
        ['mystery', 'Surprise me!'],
        ['bye', 'Not now'],
      ],
      mood: 'wave',
    });
  };
  const enterGame = async (gateId) => {
    if (mode !== 'town' || !me) return;
    if (gateId === 'arena') {
      // the Yeti Arena: pick a fight
      input.enabled = false;
      input.keys.clear();
      dialogue.open({ npc: 'arena', name: 'Yeti Arena', line: 'Two fights tonight. Push them off the ice, or snowball them silly?', choices: [['sumo', 'Ice Sumo (every yeti for themselves)'], ['snowball', 'Snowball Showdown (teams)'], ['bye', 'Not now']], mood: 'wave' });
      return;
    }
    const game = gateId === 'mystery' ? (Math.random() < 0.5 ? 'dash' : 'race') : gateId;
    if (gateId === 'mystery') hud.toast(game === 'race' ? 'The Mystery Gate opens onto... Flurry Peak!' : 'The Mystery Gate opens onto... a mystery canyon!', 2200);
    mode = game;
    input.keys.clear();
    hud.prompt(null);
    hud.el.style.display = 'none';
    tags.layer.style.display = 'none';
    try {
      if (game === 'sumo' || game === 'brawl' || game === 'snowball') await playArena(game);
      else if (game === 'race') await playRace();
      else await playDash(gateId !== 'mystery');
    } catch (e) {
      console.error(e);
      hud.toast(`Something went wrong in the game: ${e.message}`, 4000);
    }
    dash?.close();
    race?.close();
    mode = 'town';
    hud.el.style.display = '';
    tags.layer.style.display = '';
    input.keys.clear();
    clock.update(); // don't count the time spent in the game as one long town frame
  };
  const playArena = async (kind) => {
    if (kind === 'sumo' && !sumo) sumo = new IceSumo(renderer, gltf, { ui });
    if (kind === 'brawl' && !brawl) brawl = new IceSumo(renderer, gltf, { ui, kind: 'brawl' });
    if (kind === 'snowball' && !snowball) snowball = new SnowballShowdown(renderer, gltf, { ui });
    const game = kind === 'sumo' ? sumo : kind === 'brawl' ? brawl : snowball;
    game.resize();
    const res = await game.play({ prefs, token: me.token, name: me.name, guest: me.guest });
    if (typeof res?.balance === 'number') hud.setFlakes(res.balance);
  };
  const playRace = async () => {
    if (!race) {
      race = new SnowRace(renderer, gltf, { ui });
      race.resize();
    }
    let again = true;
    while (again) {
      let ticket = null;
      try {
        ticket = await postJSON('/runs/start', { game: 'race' }, me.token);
      } catch {
        /* server unreachable: a local run that isn't saved */
      }
      let ghosts = [];
      try {
        ghosts = (await fetchJSON('/ghosts?game=race&n=3')).ghosts ?? [];
        // replays stored on Walrus are read straight from a Walrus aggregator (the server's copy is the fallback)
        ghosts = await Promise.all(
          ghosts.map(async (g) => {
            if (!g.url) return g;
            try {
              const j = await (await fetch(g.url, { signal: AbortSignal.timeout(3000) })).json();
              if (j?.ghost?.samples?.length) return { ...g, data: j.ghost, walrus: true };
            } catch {
              /* the server's copy will do */
            }
            return g;
          }),
        );
      } catch {
        /* no ghosts from the server: race your own */
      }
      const result = await race.run({ prefs, ghosts });
      let verdict = null;
      let note = '';
      if (result.reason !== 'finish') note = 'Reach the finish line to set a time.';
      else if (ticket) {
        try {
          verdict = await postJSON('/runs/finish', { runId: ticket.runId, timeMs: result.timeMs, splits: result.splits, flakes: result.flakes, ghost: result.ghost }, me.token);
          if (typeof verdict.balance === 'number') hud.setFlakes(verdict.balance);
          for (const t of verdict.trophies ?? []) trophyCase.earn(t);
          if (verdict.capped) note = "You've reached today's Flake limit. Your times still count.";
        } catch (e) {
          note = `Time not saved: ${e.message}`;
        }
      } else note = 'Town server offline: this run was not saved.';
      if (me.guest) note = 'Guest run: play as much as you like. Connect a Sui wallet to save your times and earn Flakes.';
      again = await race.showResults(result, verdict, { canAgain: true, note });
    }
  };
  const playDash = async (daily) => {
    if (!dash) {
      dash = new AvalancheDash(renderer, gltf, { ui });
      dash.resize();
    }
    let again = true;
    while (again) {
      let ticket = null;
      try {
        ticket = await postJSON('/runs/start', { game: 'dash', mode: daily ? 'daily' : 'random' }, me.token);
      } catch {
        /* server unreachable: a local run that isn't saved */
      }
      const seed = ticket?.seed ?? Math.floor(Math.random() * 2 ** 31);
      const result = await dash.run(seed, { prefs, daily: daily && !!ticket });
      let verdict = null;
      let note = '';
      if (ticket) {
        try {
          verdict = await postJSON('/runs/finish', { runId: ticket.runId, ...result }, me.token);
          if (typeof verdict.balance === 'number') hud.setFlakes(verdict.balance);
          for (const t of verdict.trophies ?? []) trophyCase.earn(t);
          if (verdict.capped) note = "You've reached today's Flake limit. Your scores still count.";
        } catch (e) {
          note = `Score not saved: ${e.message}`;
        }
      } else note = 'Town server offline: this run was not saved.';
      if (me.guest) note = 'Guest run: play as much as you like. Connect a Sui wallet to save your scores and earn Flakes.';
      again = await dash.showResults(result, verdict, { canAgain: true, note });
    }
  };
  // test hooks (tools/npc.mjs): the townsfolk layer
  window.__sound = sound;
  window.__town = {
    inkLod,
    input, // (test hooks: hold keys from a script)
    net,
    ride,
    vehicles,
    follow,
    renderer,
    scene,
    get player() {
      return player;
    },
    markers,
    snowmen,
    remotes,
    get quest() {
      return quest;
    },
    get inside() {
      return inside;
    },
    play: (g) => enterGame(g), // start a game (tests)
    mountain,
    runs,
    startRun: (c) => startRun(c),
    lift: (u = 0) => (liftRide = { u }),
    get dash() {
      return dash;
    },
    get dialogueOpen() {
      return dialogue.isOpen;
    },
    guide, // lane J: directions, the big map and the phone
    walletApp, // lane K: the phone's Wallet app
    drifts, // lane F4 (tests)
    finds, // lane F5 (tests)
    combat, // lane G (tests)
    get patrolFx() {
      return patrolFx; // lane D (tests)
    },
    heatStars,
    minimap,
    wheel,
    get stunt() {
      return stunt; // lane F5 (tests)
    },
    // would a body r wide at x, z be pushed out of anything? (tests: placing the things to find, lane F5)
    blocked(x, z, r = 0.6) {
      const to = { x, z };
      collide(to, town.colliders.concat(forest.colliders(x, z, [])), r);
      return Math.hypot(to.x - x, to.z - z) > 0.01;
    },
    get mission() {
      return mission; // lane F1 (tests)
    },
    shift: shiftGame, // lane M2: shift jobs (tests)
    startShift: (job) => startShift(job),
    get me() {
      return me;
    },
    set me(v) {
      me = v; // (tests: the Wallet app as a signed-in player)
    },
    bigmap,
    phone,
    go: (x, z, label = 'there') => setDestination(x, z, label),
    openMap: () => openBigMap(),
    glider, // lane L: gliding, and walking into the lodge and the hut (tests)
    fly: () => startGlide(),
    ice, // lane Q: the frozen sea, and the way home (tests)
    fish,
    skates, // lane N: skating (tests)
    frostCup,
    startProgram: () => startProgram(),
    rink,
    takeHome: () => takeMeHome(),
    get homeTrip() {
      return homeTrip;
    },
    get mode() {
      return mode;
    },
    enter: (key) => {
      const ig = typeof key === 'object' ? key : igloos.list.find((i) => i.key === key); // (tests may bring their own igloo)
      if (ig) enterIgloo(ig);
      return !!ig;
    },
  };
  window.__game = {
    get mode() {
      return mode;
    },
    get dash() {
      return dash;
    },
    get sumo() {
      return sumo;
    },
    get snowball() {
      return snowball;
    },
    get race() {
      return race;
    },
  };

  // first visit: one card with the basics (remembered in this browser)
  const welcome = () => {
    const force = P.has('welcome');
    if (!force && (P.has('guest') || P.has('devtoken'))) return; // test shortcuts skip it
    try {
      if (!force && localStorage.getItem('ft.welcomed')) return;
      localStorage.setItem('ft.welcomed', '1');
    } catch {
      if (!force) return;
    }
    const el = document.createElement('div');
    el.className = 'welcome';
    el.innerHTML = `<h2>Welcome to Flurry Town!</h2>
      <ul>
        <li><b>WASD</b> to walk, <b>Shift</b> to run, <b>Space</b> to jump, <b>1–6</b> to emote, <b>Enter</b> to chat</li>
        <li>Earn <b>Flakes</b> by working: talk to townsfolk with <b>E</b>. They have jobs, and they remember you</li>
        <li><b>Click</b> the world and move the mouse to look around (<b>Esc</b> frees the cursor), <b>wheel</b> to zoom</li>
        <li>Gates: north <b>Avalanche Dash</b>, east <b>Snow Race</b>, west <b>Yeti Arena</b>, south <b>Mystery</b></li>
        <li>South-east of the plaza: the <b>Lucky Igloo</b>. Your free room (bed and wardrobe) is at the <b>Snowdrift Inn</b>. The map is bottom right</li>
        <li><b>T</b> shows your trophies: earn them in the games and around town, minted to your wallet</li>
        <li><b>G</b> throws a snowball, <b>Q</b> shoves (three in a row: a belly bump), <b>Z</b> rolls, <b>Tab</b> opens the gear wheel, <b>right mouse</b> aims</li>
      </ul>
      <button class="btn primary">Let's go! <kbd>Enter</kbd></button>`;
    ui.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    const done = () => {
      removeEventListener('keydown', onKey, true);
      el.classList.remove('on');
      setTimeout(() => el.remove(), 300);
    };
    const onKey = (e) => {
      if (e.code === 'Enter' || e.code === 'Escape' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        done();
      }
    };
    el.querySelector('button').onclick = done;
    setTimeout(() => addEventListener('keydown', onKey, true), 400);
  };

  let title = null;
  const start = (who) => {
    me = who;
    setTimeout(welcome, 1200);
    title?.hide();
    yeti.actions.wave?.stop();
    player = new Player(yeti);
    player.groundAt = groundAt;
    player.root.position.copy(town.spawn);
    if (P.has('at')) {
      const [x, z] = P.get('at').split(',').map(Number);
      player.root.position.set(x, groundAt(x, z), z);
    }
    player.root.rotation.y = Math.PI;
    follow.yaw = 0;
    let bed = null;
    try {
      bed = localStorage.getItem('ft.bed');
    } catch {
      /* no storage */
    }
    const innIg = bed === 'inn' && !P.has('at') ? igloos.list.find((i) => i.inn && i.door) : null;
    if (innIg) {
      // you slept at the inn: you wake up outside its door
      const out = Math.atan2(innIg.door.x - innIg.x, innIg.door.z - innIg.z);
      player.root.position.set(innIg.door.x + Math.sin(out) * 1.2, groundAt(innIg.door.x, innIg.door.z), innIg.door.z + Math.cos(out) * 1.2);
      player.root.rotation.y = out;
      follow.yaw = out + Math.PI;
    }
    follow.follow(player.root.position);
    camera.position.set(player.root.position.x, 4, player.root.position.z + 8);
    input.enabled = true;
    hud.show(who);
    myTag = tags.make(who.name, { me: true });
    layout();
    connect(who);
  };
  // test hook, local dev build only (stripped from production builds): start signed in with a session token
  if (import.meta.env.DEV && P.get('devtoken')) start({ name: P.get('name') ?? 'Tester', token: P.get('devtoken'), address: P.get('addr') ?? null, guest: false });
  else if (P.get('guest') === '1') start({ name: 'Guest', guest: true });
  else
    title = new Title(ui, {
      prefs,
      onChange: (p) => {
        prefs = p;
        savePrefs(p);
        spawnYeti();
      },
      onEnter: start,
    });

  // auto quality: only steps down if this PC can't keep up
  let slow = 0;
  // auto quality, one rung at a time: bloom, the shadow map size, then draw calls (the real cost in the village):
  // outlines only up close, then no shadows from tiny props
  let rung = 0;
  const degrade = () => {
    if (useBloom) {
      useBloom = false;
      return 'bloom off';
    }
    if (dayNight.sun.shadow.mapSize.x > 1024) {
      for (const l of [dayNight.sun, dayNight.moon]) {
        l.shadow.mapSize.set(1024, 1024);
        l.shadow.map?.dispose();
        l.shadow.map = null;
      }
      return 'shadows 1024';
    }
    if (rung === 0) {
      rung = 1;
      inkLod.far = 40;
      return 'outlines near';
    }
    if (rung === 1) {
      rung = 2;
      return `small shadows off (${inkLod.smallShadowsOff()})`;
    }
    return 'lowest';
  };

  let showStats = P.get('stats') === '1';
  addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      showStats = !showStats;
      e.preventDefault();
    }
  });
  const clock = new THREE.Timer();
  let time = 0;
  let frames = 0;
  let fpsT = 0;
  let fpsN = 0;
  window.__fps = 0;

  let lastPos = null;
  // the endless ice's box (lane Q): move you (and your ride, and the camera) by the shift, so the ice goes on
  const shiftWorld = ({ dx, dz }) => {
    const pp = player.root.position;
    pp.x += dx;
    pp.z += dz;
    follow.focus.x += dx;
    follow.focus.z += dz;
    camera.position.x += dx;
    camera.position.z += dz;
    if (ride.v) {
      ride.x += dx;
      ride.z += dz;
      ride.v.x += dx;
      ride.v.z += dz;
    }
    if (lastPos) {
      lastPos.x += dx;
      lastPos.z += dz;
    }
    if (guide.route) guide.plan(pp.x, pp.z, !ride.v); // (its points were where you were)
    fish.shift(dx, dz);
    if (net.ready) net.send({ t: 'icejump', dx, dz });
  };
  let lastWind = null;
  let stepT = 0;
  let musicT = 0;
  renderer.setAnimationLoop(() => {
    clock.update();
    // the town takes frames as long as 0.1 s at face value (the ride and the walk take smaller steps inside them), so a
    // busy laptop doesn't slow the world down; the mini-games keep their own 0.05 s limit
    let dt = Math.min(clock.getDelta(), mode === 'town' || mode === 'inside' ? 0.1 : 0.05);
    if (slowmo > 0) {
      slowmo -= dt;
      dt *= slowK; // knocked out, or a stunt jump: everything slows for a moment
    }
    time += dt;
    uniforms.uTime.value = time;
    const game = { dash, race, sumo, brawl, snowball, inside }[mode] ?? null;
    minimap.show(!!player && !game?.active && mode === 'town');
    vitals.show(!!player && !game?.active && mode === 'town');
    vitals.update(dt);
    if (player) player.speedMul = vitals.hp < 25 ? 0.82 : 1; // badly hurt, you can't run as fast
    if (follow.locked && !follow.canLock()) follow.unlock(); // a panel, the chat or a game wants the cursor
    // keyboard-only runs (Dash, Race): no cursor in the middle of the screen until a menu shows
    const runOn = (mode === 'dash' || mode === 'race') && !!game?.active && !game.ui?.querySelector('.dash-panel.on');
    if (runOn !== cursorHidden) document.body.classList.toggle('nocursor', (cursorHidden = runOn));
    if (game?.active) {
      game.update(dt, input, forcedPhase ?? phaseNow(), time);
      renderer.render(game.scene, game.camera);
      frameEnd(dt);
      return;
    }
    // a snowball (emote 6) is aimed at whoever you're facing: the server decides if it hits
    // scuffles (lane G): Q the combo, G (or 6) a snowball (hold G with none left to scoop), Z a roll, the left mouse
    // your gear, the right mouse aims, Tab the gear wheel
    const onFoot = !!player && net.ready && input.enabled && mode === 'town' && !ride.v && !runs.active && !liftRide && !glider.active && !homeTrip && !skates.active && !hud.chatOpen && !dialogue.isOpen && !phone.isOpen && !bigmap.isOpen;
    combat.enabled = onFoot && !wheel.isOpen;
    if (onFoot && !wheel.isOpen) {
      if (input.pressed.has('KeyQ')) combat.shove(player);
      if (input.pressed.has('KeyZ')) combat.dodge(player, input);
      if (input.pressed.has('Digit6') || input.pressed.has('KeyG')) combat.snowball(player);
      combat.scoop(dt, player, input.keys.has('KeyG'));
      if (combat.useNow) combat.use(player);
      if (input.keys.has('Tab')) {
        combat.stopAim();
        wheel.open({ tool: combat.tool, ammo: combat.ammo, owned });
        follow.hold = true;
      }
    } else if (!onFoot) {
      combat.useNow = false;
      if (combat.aim) combat.stopAim();
    }
    if (wheel.isOpen) {
      // the world slows while you choose
      slowmo = 0.15;
      slowK = 0.3;
      if (!input.keys.has('Tab') || !onFoot) {
        const g = wheel.close();
        follow.hold = false;
        if (g?.locked) hud.toast(`The ${TOOLS[g.locked].name.toLowerCase()} isn't yours yet: the Powder Garage sells it.`, 2600);
        else if (g) net.send({ t: 'tool', g });
      }
    }
    if (player && input.enabled && input.pressed.has('KeyM')) hud.toast(sound.toggleMute() ? 'Sound off (M)' : 'Sound on (M)', 1600);
    if (player && input.enabled && mode === 'town' && !hud.chatOpen && !dialogue.isOpen) {
      if (input.consume('KeyN')) openBigMap();
      if (input.consume('KeyP')) phone.toggle();
      if (input.consume('KeyX')) {
        if (homeTrip) hud.toast("You're on your way home: sit back, nearly there.", 1800);
        else if (!guide.route) hud.toast('Pick somewhere on the map first (N), then X takes you there.', 2600);
        else {
          guide.auto = !guide.auto;
          autoStuck = 0;
          autoTries = 0;
          hud.toast(guide.auto ? `Taking you to ${guide.dest.label}. Touch a movement key to take over.` : "You're in control.", 2400);
        }
      }
    }
    const wasGround = player?.onGround;
    let gs = null; // the guide's word this frame (lane J)
    if (homeTrip && player && mode === 'town') {
      // on your way home (lane Q3): first back in off the ice, then along the roads
      const pp = player.root.position;
      homeTrip.dodge = Math.max(0, (homeTrip.dodge ?? 0) - dt);
      if (homeTrip.phase === 'ice' && ice.depth === 0 && edgeOf(pp.x, pp.z) < SHORE - 15) {
        homeTrip.phase = 'road';
        guide.go(homeTrip.ig.door.x, homeTrip.ig.door.z, homeTrip.ig.title, pp, { walk: !ride.v });
      }
      // stuck (a ridge, a wall, a tree): a way round on the ice, a fresh route on land; after five tries, you take over
      const moved = homeTrip.last ? Math.hypot(pp.x - homeTrip.last.x, pp.z - homeTrip.last.z) : 1;
      homeTrip.last = { x: pp.x, z: pp.z };
      homeTrip.still = moved / Math.max(dt, 1e-3) < 0.5 ? (homeTrip.still ?? 0) + dt : 0;
      if (homeTrip.still > 3) {
        homeTrip.still = 0;
        homeTrip.tries = (homeTrip.tries ?? 0) + 1;
        if (homeTrip.tries > 5) {
          homeTrip = null;
          guide.auto = false;
          hud.toast("Couldn't find a way through. You take it from here.", 2600);
        } else if (homeTrip.phase === 'ice') {
          homeTrip.dodge = 1.8;
          homeTrip.dodgeDir = -(homeTrip.dodgeDir ?? 1);
        } else guide.plan(pp.x, pp.z, !ride.v);
      }
    }
    if (homeTrip && player && mode === 'town') {
      const pp = player.root.position;
      guide.auto = true;
      if (homeTrip.phase === 'ice') {
        const out = ice.distanceOut(pp.x, pp.z);
        gs = { aim: homeAim(pp), sharp: 0, left: 999, hint: `Heading home: ${out < 1000 ? `${Math.round(out / 10) * 10} m` : `${(out / 1000).toFixed(1)} km`} to the shore` };
      }
    }
    if (player && guide.route && mode === 'town' && homeTrip?.phase !== 'ice') {
      const ax = input.enabled ? input.axis() : { x: 0, y: 0 };
      if (guide.auto && (ax.x || ax.y) && !homeTrip) {
        guide.auto = false;
        hud.toast("You're in control.", 1400);
      }
      gs = guide.update(dt, player.root.position, { riding: !!ride.v });
      if (gs?.arrived) {
        sound.play('quest');
        const arrivedAt = gs.label;
        gs = null;
        if (homeTrip) {
          // home: in through the door (off your ride first)
          const ig = homeTrip.ig;
          homeTrip = null;
          guide.auto = false;
          hud.toast(`Home! ${ig.title}.`, 2400);
          if (ride.v && ride.phase === 'go') {
            const lx = Math.cos(ride.heading) * 1.5;
            const lz = -Math.sin(ride.heading) * 1.5;
            Object.assign(ride, { phase: 'off', t: 0, to: { x: ride.x + lx, y: groundAt(ride.x + lx, ride.z + lz), z: ride.z + lz } });
            ride.vx = ride.vz = ride.speed = 0;
            player.vel.set(0, 0, 0);
            player.to(ride.v.kind === 'sled' ? 'standup' : 'dismount', { once: true, fade: 0.1 });
            pendingHome = ig;
          } else pendingHome = ig;
        } else hud.toast(`You've arrived: ${arrivedAt}.`, 2600);
      }
    }
    if (pendingHome && !ride.v && player && mode === 'town' && !autoWalk) {
      const ig = pendingHome;
      pendingHome = null;
      enterIgloo(ig);
    }
    routeHint.textContent = gs?.hint ?? '';
    routeHint.classList.toggle('on', !!gs?.hint && !bigmap.isOpen);
    routeHint.classList.toggle('auto', !!guide.auto);
    ui.classList.toggle('routing', routeHint.classList.contains('on')); // toasts drop below the hint
    if (player) {
      // bodies you can't walk through: other yetis, and the tree trunks round you
      const pp = player.root.position;
      const fev = fish.update(dt, { x: pp.x, z: pp.z, ry: player.root.rotation.y, inBox: ice.depth > 0 }, (x, z) => ice.colliders(x, z));
      if (fev?.arrived) {
        // at the village gate: off you hop, and it waves goodbye
        const a = fev.arrived;
        player.root.position.set(a.x + 1.2, groundAt(a.x + 1.2, a.z), a.z);
        player.root.rotation.set(0, player.root.rotation.y, 0);
        player.vel.set(0, 0, 0);
        player.to('standup', { once: true, fade: 0.1 });
        if (net.ready) net.send({ t: 'fish', on: false });
        hud.toast('The village gate! The ski fish waves goodbye and slides back out onto the ice.', 3500);
        sound.play('quest');
      }
      if (fish.riding) {
        // sat on the ski fish's back as it whisks you home; the camera trails behind
        const s = fish.seat();
        pp.set(s.x, s.y, s.z);
        player.root.rotation.set(0, s.ry, 0);
        player.onGround = true;
        if (player.activeName !== 'sled') player.to('sled', { fade: 0.3 });
        player.yeti.mixer.update(dt);
        if (performance.now() - follow.touched > 1200) {
          let dy = s.ry + Math.PI - follow.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          follow.yaw += dy * (1 - Math.exp(-dt * 2.5));
        }
      } else if (glider.active) {
        // gliding (lane L4): the wing flies you; the camera trails behind, looking a little into the turn
        const ev = glider.update(dt, input.enabled ? input : null, glideObstacles);
        if (glider.active && performance.now() - follow.touched > 1200) {
          let dy = glider.heading + Math.PI - glider.bank * 0.35 - follow.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          follow.yaw += dy * (1 - Math.exp(-dt * 2.2));
        }
        if (ev?.takeoff) sound.play('jump');
        if (ev?.ring != null) {
          sound.play('quest');
          hud.toast(ev.ring + 1 < SLALOM.length ? `Ring ${ev.ring + 1} of ${SLALOM.length}!` : 'Sky Slalom: every ring!', 1100);
        }
        if (ev?.stall) {
          sound.play('bump', 0.8);
          hud.toast('Stall! Nose down (W) to get your speed back.', 1800);
        }
        if (ev?.landed) landGlider(ev.landed);
      } else if (liftRide) {
        // up the chairlift, sat on a chair, to the top station by the Summit Hut
        liftRide.u = Math.min(1, liftRide.u + (LIFT.speed * dt) / mountain.liftLen);
        const c = mountain.liftAt(liftRide.u);
        mountain.myChair = c;
        player.root.position.set(c.x, c.y - 0.44, c.z);
        player.root.rotation.set(0, c.ry, 0);
        if (player.activeName !== 'chair') player.to('chair', { fade: 0.3 });
        player.yeti.mixer.update(dt);
        let dy = c.ry + Math.PI - follow.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        if (performance.now() - follow.touched > 1200) follow.yaw += dy * Math.min(1, dt * 1.5);
        if (liftRide.u >= 1) {
          // off at the top, a few steps toward the Summit Hut
          liftRide = null;
          mountain.myChair = null;
          const tx = LIFT.top.x + 4;
          const tz = LIFT.top.z;
          player.root.position.set(tx, groundAt(tx, tz), tz);
          player.root.rotation.set(0, Math.PI / 2, 0);
          player.to('idle', { fade: 0.2 });
          hud.toast('The Summit Hut! Walk to the start gate to ride down.', 3000);
        }
      } else if (camps.busy) {
        // at a campfire: warming your hands, sat on a log, roasting, sipping cocoa, napping in a tent
        camps.update1(dt, input, player);
      } else if (runs.active) {
        // a run down the mountain: the board rides, the camera swings round behind you
        const res = runs.update(dt, input, town.colliders.concat(forest.colliders(pp.x, pp.z, treeBodies), mountain.bodies()));
        if (runs.state === 'run' || runs.state === 'countdown') {
          let dy = runs.ride.heading + Math.PI - follow.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          if (performance.now() - follow.touched > 1200) follow.yaw += dy * (1 - Math.exp(-dt * (1.5 + runs.ride.speed * 0.2)));
        }
        if (res && !runs.handling) {
          runs.handling = true;
          finishRun(res);
        }
      } else if (ride.v) {
        const sled = ride.v.kind === 'sled';
        ride.t += dt;
        if (ride.phase === 'on') {
          // climbing on: from where you stood onto the seat while the leg swings over
          const k = ease01(ride.t / (sled ? 0.5 : 0.6));
          player.root.position.set(ride.from.x + (ride.x - ride.from.x) * k, ride.from.y + (ride.y - ride.from.y) * k, ride.from.z + (ride.z - ride.from.z) * k);
          player.root.rotation.y = lerpAng(ride.from.ry, ride.heading, k);
          player.yeti.mixer.update(dt);
          if (ride.t > (sled ? 0.6 : 0.7)) {
            ride.phase = 'go';
            player.to(sled ? 'sled' : 'ride', { fade: 0.12 });
          }
        } else if (ride.phase === 'off') {
          // stepping off to the left
          const k = ease01(ride.t / 0.5);
          player.root.position.set(ride.x + (ride.to.x - ride.x) * k, ride.y + (ride.to.y - ride.y) * k, ride.z + (ride.to.z - ride.z) * k);
          player.yeti.mixer.update(dt);
          if (ride.t > 0.58) {
            ride.stop();
            player.root.position.set(ride.to.x, ride.to.y, ride.to.z);
            player.to('idle', { fade: 0.15 });
            if (rideCam) Object.assign(follow, { dist: rideCam.dist, pitch: rideCam.pitch ?? follow.pitch });
            rideCam = null;
            vehBar.style.display = 'none';
            if (net.ready) net.send({ t: 'dismount', x: ride.x, z: ride.z, ry: ride.heading });
          }
        } else if (ride.phase === 'thrown') {
          // thrown off: a short roll over onto a shoulder and back up, landing beside it (it used to be a full
          // somersault, which read as the rider spinning)
          const k = ease01(ride.t / 0.7);
          const cx = ride.x + (ride.to.x - ride.x) * k;
          const cz = ride.z + (ride.to.z - ride.z) * k;
          const cy = ride.y + (ride.to.y - ride.y) * k + Math.sin(k * Math.PI) * 0.9;
          player.root.rotation.set(0, ride.heading, -Math.sin(k * Math.PI) * 1.1 * (ride.side ?? 1), 'YXZ');
          player.root.position.set(cx, cy, cz);
          player.yeti.mixer.update(dt);
          if (ride.t > 0.8) {
            ride.stop();
            player.root.rotation.set(0, ride.heading, 0);
            player.root.position.set(ride.to.x, ride.to.y, ride.to.z);
            player.to('idle', { fade: 0.2 });
            puffs.emit(ride.to.x, ride.to.y + 0.3, ride.to.z, 12, { vy: 1.5, spread: 1.6, size: 0.5, life: 0.6, color: 0xffffff, gravity: 4, drag: 2 });
            sound.play('land');
            if (rideCam) Object.assign(follow, { dist: rideCam.dist, pitch: rideCam.pitch ?? follow.pitch });
            rideCam = null;
            vehBar.style.display = 'none';
            if (net.ready) net.send({ t: 'dismount', x: ride.x, z: ride.z, ry: ride.heading });
          }
        } else {
          // riding: the vehicle's physics move you; the yeti sits on it and leans with the ride
          const pilot = guide.auto && gs?.aim ? autoRideInput(gs) : null; // auto-drive at the bars (lane J5)
          const { x: steer, y: drive } = (pilot ?? input).axis();
          const hit = ride.update(dt, pilot ?? input, town.colliders.concat(forest.colliders(pp.x, pp.z, treeBodies), vehicles.bodies(ride.v.id), ice.colliders(pp.x, pp.z)));
          player.root.position.set(ride.x, ride.y, ride.z);
          player.root.rotation.y = ride.heading;
          player.onGround = !ride.air;
          stuntCheck(dt);
          player.yeti.mixer.update(dt);
          const k = Math.min(1, dt * 8);
          ride.accS += (drive - ride.accS) * k;
          ride.airS += ((ride.air ? 1 : 0) - ride.airS) * Math.min(1, dt * 5);
          // stopped a moment: the idle pose (look about, a hand on the knee); moving: the riding pose, leaning with it
          ride.stillT = Math.abs(ride.speed) < 0.4 && Math.abs(steer) < 0.1 && drive <= 0 ? (ride.stillT ?? 0) + dt : 0;
          const pose = ride.stillT > 0.8 ? (sled ? 'sledidle' : 'rideidle') : sled ? 'sled' : 'ride';
          if (player.activeName !== pose) player.to(pose, { fade: 0.35 });
          // the body leans with how hard the turn pulls; the bars and the head go with the steering
          if (ride.stillT <= 0.8) lean(player.yeti, ride.v.kind, ride.steer, ride.accS, ride.airS, Math.max(-1, Math.min(1, -ride.latG / 18)));
          else unlean(player.yeti);
          const spd = Math.abs(ride.speed);
          // snow thrown off the back in a drift, and off the runners of a fast sled
          if (!ride.air && (ride.slip > 1.6 || (sled && spd > 9)) && Math.random() < 0.6) {
            const back = sled ? 0.9 : 1.3;
            puffs.emit(ride.x - Math.sin(ride.heading) * back, ride.y + 0.15, ride.z - Math.cos(ride.heading) * back, 2, { vy: 1.1, spread: 1 + ride.slip * 0.2, size: 0.5, life: 0.6, color: 0xffffff, gravity: 3, drag: 2 });
          }
          // a knock dents it (the server keeps its health: lane B5)
          if (hit > 4 && net.ready && performance.now() - lastVehHit > 300) {
            lastVehHit = performance.now();
            net.send({ t: 'vehhit', n: Math.round(hit * 10) / 10 });
          }
          // the handbrake: a hiss of snow as the back steps out
          if (ride.handbrake && !ride.hbWas && spd > 3) sound.play('skid');
          ride.hbWas = ride.handbrake;
          if (hit > 14 && ride.v) {
            // thrown off to one side (the side away from what you hit is clear: you hit it head on)
            throwOff();
            puffs.emit(ride.x, ride.y + 0.6, ride.z, 22, { vy: 2.5, spread: 2.5, size: 0.55, life: 0.8, color: 0xffffff, gravity: 4, drag: 2 });
            sound.play('bump', 1.6);
            hud.toast('Wipeout!', 1200);
          } else if (hit > 4) {
            puffs.emit(ride.x, ride.y + 0.5, ride.z, 14, { vy: 2, spread: 2, size: 0.45, life: 0.7, color: 0xffffff, gravity: 4, drag: 2 });
            sound.play('bump', Math.min(1.5, hit / 8));
          }
          if (!sled && input.consume('KeyH')) {
            sound.play('horn');
            if (net.ready) net.send({ t: 'horn' });
          }
          // the camera swings round behind you as you drive, faster the faster you go, looking a little into the turn;
          // stopped (or while you're moving the mouse) it leaves the view to you
          // (it trails gently now: it used to snap round hard at speed). Hold C to look behind you
          const back = input.keys.has('KeyC');
          if (back || (spd > 1.2 && performance.now() - follow.touched > 1200)) {
            let dy = (back ? ride.heading : ride.heading + Math.PI - ride.steer * 0.22 * Math.min(1, spd / 8)) - follow.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            follow.yaw += dy * (1 - Math.exp(-dt * (back ? 12 : 1 + spd * 0.12)));
          }
          if (input.consume('KeyV')) {
            rideView = (rideView + 1) % RIDE_VIEWS.length;
            const view = RIDE_VIEWS[rideView];
            follow.dist = view.dist;
            follow.pitch = view.pitch ?? rideCam?.pitch ?? follow.pitch;
            hud.toast(`Camera: ${view.name}`, 900);
          }
          // its health, once it's dented
          const vhp = ride.v.hp ?? 100;
          if (vhp < 100) {
            if (vehBar.style.display === 'none') vehBar.style.display = '';
            const label = ride.v.kind === 'sled' ? 'Sled' : 'Snowmobile';
            if (vehBar.dataset.hp !== String(vhp)) {
              vehBar.dataset.hp = String(vhp);
              vehBar.querySelector('span').textContent = vhp < 25 ? `${label} · sputtering` : label;
              vehBar.querySelector('u').style.width = `${vhp}%`;
              vehBar.classList.toggle('low', vhp < 25);
            }
          } else if (vehBar.style.display !== 'none') vehBar.style.display = 'none';
        }
      } else if (autoWalk) {
        autoWalk.t -= dt;
        player.update(dt, AUTO_FORWARD, autoWalk.yaw + Math.PI, town.colliders, null);
        if (autoWalk.t <= 0) {
          const { done } = autoWalk;
          autoWalk = null;
          done();
        }
      } else if (skates.on && onLake(pp.x, pp.z) && !(guide.auto && gs?.aim)) {
        // skating (lane N3): your own glide; the camera trails you as you go
        if (!skates.active) skates.begin(player);
        const ev = skates.update(dt, player, input.enabled ? input : null, town.colliders.concat(remotes.bodies()), performance.now() / 1000);
        skateEv = ev;
        sprayT -= dt;
        if (ev?.spray && sprayT <= 0) {
          sprayT = 0.06;
          puffs.emit(pp.x, pp.y + 0.15, pp.z, 3, { vy: 1.4, spread: 1.4, size: 0.4, life: 0.5, color: 0xffffff, gravity: 3, drag: 2 });
          if (Math.random() < 0.15) sound.play('skid', 0.6);
        }
        if (ev?.landed?.clean && ev.landed.turns > 0) {
          hud.toast(`${ev.landed.name}!${ev.landed.turns > 1 ? ` (${ev.landed.turns} turns)` : ''}`, 1600);
          sound.play('quest');
        } else if (ev?.landed && !ev.landed.clean) hud.toast('Whoops! Land square: whole turns only.', 1600);
        if (ev?.bump) sound.play('bump', Math.min(1.4, ev.bump / 6));
        if (skates.speed > 1.5 && performance.now() - follow.touched > 1200) {
          let dy = skates.heading + Math.PI - follow.yaw;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          follow.yaw += dy * (1 - Math.exp(-dt * 1.6));
        }
      } else {
        if (skates.active) skates.end(player); // off the ice: walking again
        // a long frame walks in two halves (no stepping through things)
        const bodies = remotes.bodies().concat(forest.colliders(pp.x, pp.z, treeBodies), vehicles.bodies(), mountain.bodies(), wilds.bodies(), ice.colliders(pp.x, pp.z));
        const n = dt > 0.034 ? 2 : 1;
        if (guide.auto && gs?.aim) {
          // auto-walk: run along the route (lane J5)
          const yaw = Math.atan2(gs.aim.x - pp.x, gs.aim.z - pp.z);
          const bx = pp.x;
          const bz = pp.z;
          for (let i = 0; i < n; i++) player.update(dt / n, AUTO_RUN, yaw + Math.PI, town.colliders, bodies);
          // the camera eases round behind you, so you see where you're being taken (move the mouse and it's yours)
          if (performance.now() - follow.touched > 1200) {
            let dy = yaw + Math.PI - follow.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            follow.yaw += dy * (1 - Math.exp(-dt * 1.4));
          }
          autoStuck = Math.hypot(pp.x - bx, pp.z - bz) / Math.max(dt, 1e-3) < 0.4 ? autoStuck + dt : 0;
          if (autoStuck > 2.5) {
            autoStuck = 0;
            if (homeTrip) {
              /* the trip home has its own way round (and its own way out) */
            } else if (++autoTries > 2) {
              guide.auto = false;
              hud.toast("Couldn't find a way through. You take it from here.", 2600);
            } else guide.plan(pp.x, pp.z, true);
          }
        } else {
          for (let i = 0; i < n; i++) player.update(dt / n, input, follow.yaw, town.colliders, bodies);
          combat.update(dt, player, lockables()); // aiming and the lock-on (lane G)
        }
      }
      if (!ride.v) letGo(player.yeti);
    }
    if (player) {
      // footsteps in the snow, a whoosh on jumps, a thump on landing
      const pp = player.root.position;
      const moved = lastPos ? Math.hypot(pp.x - lastPos.x, pp.z - lastPos.z) / Math.max(dt, 1e-3) : 0;
      lastPos = { x: pp.x, z: pp.z };
      if (wasGround && !player.onGround) sound.play('jump');
      if (!wasGround && player.onGround) sound.play('land');
      // a long fall hurts (the server takes it from the top of the fall to the landing)
      if (!player.onGround && !ride.v && !runs.active && !glider.active && mode === 'town') fallTop = Math.max(fallTop ?? pp.y, pp.y);
      else if (fallTop !== null) {
        const drop = fallTop - pp.y;
        fallTop = null;
        if (drop > 4 && net.ready) net.send({ t: 'fall', h: Math.round(drop * 10) / 10 });
      }
      stepT -= dt;
      if (player.onGround && moved > 0.6 && stepT <= 0) {
        stepT = moved > 3.2 ? 0.27 : 0.42;
        sound.play('step', moved > 3.2 ? 1.2 : 0.8);
      }
    }
    else yeti.mixer.update(dt);
    follow.update(dt, player?.root.position, time, town.colliders);
    const focus = player ? player.root.position : SHOWCASE_AT;
    // the weather: everyone's sky agrees (shared clock); it eases in, never snaps
    const wx = P.get('weather') ? weatherOf(P.get('weather')) : weatherAt(Date.now(), localZone());
    const ease = Math.min(1, dt * 0.5);
    storm += ((events.blizzard ? 1 : wx.storm) - storm) * ease;
    snow.storm = storm;
    snow.density += (wx.snow - snow.density) * ease;
    snow.wind = { x: wx.wx, z: wx.wz, speed: wx.wind };
    dayNight.storm = storm;
    dayNight.cloud += (wx.cloud - dayNight.cloud) * ease;
    if (player) player.wind = wx.wind > 0.6 ? { x: wx.wx * (wx.wind - 0.6) * 1.6, z: wx.wz * (wx.wind - 0.6) * 1.6 } : null;
    if (Math.abs(storm - (lastWind ?? -1)) > 0.02) {
      lastWind = storm;
      sound.wind(storm);
    }
    const st = dayNight.update(forcedPhase ?? phaseNow(), camera, focus, time);
    dayNight.lastDay = st.day; // (the start gate offers the Night Run after dark)
    st.weather = events.blizzard ? 'Blizzard' : wx.label;
    musicT -= dt;
    if (musicT <= 0) {
      musicT = 1;
      sound.setNight(1 - st.day);
    }
    snow.update(dt, camera);
    terrain.update(camera.position);
    igloos.update(camera.position);
    mountain.update(dt, camera.position);
    inkLod.update(camera.position);
    wilds.update(dt, camera.position);
    // dizzy stars over whatever's just been beaten
    if (player) {
      const dz = [];
      for (const r of remotes.map.values()) if (r.dizzy) dz.push(r.yeti.root.position.clone().setY(r.yeti.root.position.y + 2.5 * r.yeti.root.scale.y));
      for (const r of snowmen.map.values()) if (r.dizzy) dz.push(r.pos.clone().setY(r.pos.y + 1.4));
      for (const w of wilds.wolves.values()) if (w.dizzy) dz.push(w.root.position.clone().setY(w.root.position.y + 1.3));
      wilds.dizzy(dz);
      wilds.setWarmth(wilds.warmth, Math.hypot(player.root.position.x, player.root.position.z) > VILLAGE_R);
    }
    // signs and name plates too far away to read aren't drawn (each is a draw call of its own)
    for (const list of [town.details, igloos.details, mountain.details]) {
      for (const d of list) {
        const show = !d.off && Math.hypot(d.x - camera.position.x, d.z - camera.position.z) < d.far;
        if (d.mesh.visible !== show) d.mesh.visible = show;
      }
    }
    // the Outskirts' camps, cabins and fishing huts: drawn only when they're near enough to see
    for (const o of town.outskirts) {
      const show = Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < 170;
      if (o.group.visible !== show) o.group.visible = show;
    }
    vehicles.update(dt, net.id, ride, remotes, camera.position, player ? { yeti: player.yeti, anim: player.anim } : null);
    forest.update(camera.position);
    smoke.update(dt, st.day, time);
    glows.update(st.day);
    camps.update(dt, camera.position, st.day, player?.root.position);
    if (player && mode === 'town') findsCheck(player.root.position);
    combat.tick(dt, entPos); // boomerangs in the air (lane G)
    if (patrolFx) {
      patrolFx.update(time);
      if (player) patrolFx.confine(player.root.position); // (in the Cooler: lane D)
      const left = patrolFx.coolerUntil - performance.now();
      coolerClock.classList.toggle('on', left > 0);
      if (left > 0) coolerClock.textContent = `In the Cooler: 0:${String(Math.ceil(left / 1000)).padStart(2, '0')}`;
    }
    glider.tick(dt);
    if (player && mode === 'town') {
      const pp = player.root.position;
      if (!glider.active) {
        const sh = ice.check(pp.x, pp.z);
        if (sh) shiftWorld(sh);
      }
      ice.update(pp.x, pp.z, dayNight);
      if (frostCup.active && frostCup.update(dt, pp.x, pp.z, skates.active ? skates.speed : 0, skateEv) === 'done') finishProgram();
      skateEv = null;
      const out = ice.distanceOut(pp.x, pp.z);
      if (!fish.active && !glider.active && !homeTrip && !ride.v && !runs.active) {
        seaTime = out > 40 ? seaTime + dt : 0;
        if (out > 60 && (seaTime > 75 || (wilds.warmth ?? 100) < 45)) {
          fish.spawn(pp.x, pp.z, player.root.rotation.y);
          hud.toast('A fish on skis is sliding over to you... "Need a lift?"', 3200);
        }
      } else if (fish.state === 'following' && out < 15) fish.state = 'leaving';
      iceHud.classList.toggle('on', out > 25 && !glider.active);
      if (out > 25) iceHud.innerHTML = `<b>${out < 1000 ? `${Math.round(out / 10) * 10} m` : `${(out / 1000).toFixed(1)} km`}</b><span>out on the frozen sea</span><em>N: the map</em>`;
    }
    hpBars.update(camera, entPos, innerWidth, innerHeight);
    if (bloom) {
      bloom.strength = 0.22 + 0.55 * (1 - st.day);
      bloom.threshold = 0.9 - 0.25 * (1 - st.day);
    }
    const now = performance.now();
    if (player) {
      const pp = player.root.position;
      if (net.ready && now - lastSend > 100) {
        lastSend = now;
        if (glider.active) net.send({ t: 'move', x: pp.x, z: pp.z, ry: player.root.rotation.y, a: 'glide', g: 'glider', y: Math.round(pp.y * 10) / 10 });
        else if (fish.riding) net.send({ t: 'move', x: pp.x, z: pp.z, ry: player.root.rotation.y, a: 'sled', g: 'fish' });
        else net.send({ t: 'move', x: pp.x, z: pp.z, ry: player.root.rotation.y, a: camps.netAnim ?? player.activeName ?? 'idle', g: runs.active ? (runs.gear?.kind === 'skis' ? 'skis' : 'board') : undefined });
      }
      remotes.update(dt, camera, now, innerWidth, innerHeight);
      snowmen.update(dt, camera, now, innerWidth, innerHeight);
      // marks in the snow: your prints (and kicked-up snow when you run), everyone else's, the snowmen's trails
      tracks.update(dt);
      const ry = player.root.rotation.y;
      if (tracks.step('me', pp.x, pp.z, ry, MARK.PAW, player.onGround && !ride.v) && player.activeName === 'run') {
        puffs.emit(pp.x - Math.sin(ry) * 0.3, 0.05, pp.z - Math.cos(ry) * 0.3, 3, { vy: 1.1, spread: 0.6, size: 0.28, life: 0.55, color: 0xffffff, gravity: 3, drag: 3 });
      }
      if (!player.onGround) airborne = true;
      else if (airborne) {
        airborne = false;
        tracks.add(pp.x, pp.z, ry, MARK.DENT, 0.9, 0.9, 0.8);
        puffs.emit(pp.x, 0.05, pp.z, 10, { vy: 1.4, spread: 1.6, size: 0.35, life: 0.6, color: 0xffffff, gravity: 3, drag: 3 });
      }
      for (const r of remotes.map.values()) {
        const rp = r.yeti.root.position;
        tracks.step(r.id, rp.x, rp.z, r.yeti.root.rotation.y, MARK.PAW, r.lod !== 'far' && r.anim.name !== 'ride' && r.anim.name !== 'sled');
      }
      for (const s of snowmen.map.values()) {
        if (s.down) continue;
        if (tracks.step(`s${s.id}`, s.pos.x, s.pos.z, s.root.rotation.y, MARK.SLIDE) && Math.random() < 0.35) {
          puffs.emit(s.pos.x, 0.08, s.pos.z, 2, { vy: 0.7, spread: 0.8, size: 0.3, life: 0.7, color: 0xffffff, gravity: 2, drag: 3 });
        }
      }
      markers.setGoal(quest?.goal ? npcPos(quest.goal) : null);
      markers.update(dt, time);
      puffs.update(dt);
      const item = markers.touching(pp);
      if (item && net.ready && now - lastTake > 300) {
        lastTake = now;
        net.send({ t: 'take', id: item });
      }
      tags.place(myTag, pp, camera, now, innerWidth, innerHeight);
      mapT -= dt;
      if (mapT <= 0) {
        mapT = 0.1;
        const dots = [];
        for (const s of snowmen.map.values()) dots.push({ x: s.pos.x, z: s.pos.z, kind: 'snowman' });
        for (const r of remotes.map.values()) {
          if (!r.yeti.root.visible && !r.npc) continue;
          const q = r.yeti.root.position;
          dots.push({ x: q.x, z: q.z, kind: r.npc ? 'yeti' : PATROL_KINDS.has(r.foe) ? 'patrol' : 'player' });
        }
        for (const it of markers.items.values()) dots.push({ x: it.x, z: it.z, kind: 'item' });
        // your own rides (and one you've borrowed): always on the map, pinned to the rim when far
        for (const v of vehicles.map.values()) if (!v.rider && ((!v.npc && v.owner === vehicles.me) || (v.npc && v.lentTo === net.id))) dots.push({ x: v.x, z: v.z, kind: 'ride' });
        const goal = quest?.goal ? npcPos(quest.goal) : null;
        if (goal) dots.push({ x: goal.x, z: goal.z, kind: 'goal' });
        if (guide.dest) dots.push({ x: guide.dest.x, z: guide.dest.z, kind: 'goal' });
        minimap.route = guide.route?.pts ?? null;
        minimap.range += ((ride.v && Math.abs(ride.speed) > 8 ? 105 : 70) - minimap.range) * 0.15;
        // you've been somewhere new: the big map's mist lifts there
        const dist = districtAt(pp.x, pp.z);
        if (dist && bigmap.discover(dist.id)) hud.toast(`Discovered: ${dist.name}`, 2600);
        if (bigmap.isOpen) bigmap.update(mapState());
        minimap.draw({ x: pp.x, z: pp.z, ry: player.root.rotation.y }, dots, time);
      }
      hud.setOnline(remotes.players + 1, net.ready, remotes.count - remotes.players + snowmen.map.size);
    }
    if (player) {
      hud.update(st);
      const p = player.root.position;
      // townsfolk first (talk, or hold E to rebuild a knocked-over snowman), then the gates
      const sm = snowmen.near(p, 3.2);
      const ym = remotes.nearNpc(p, 3.2);
      const near = sm && (!ym || sm.d <= ym.d) ? sm : ym;
      // a shopkeeper pottering by their own door mustn't block it: whichever is closer, the door or them
      const door = mode === 'town' && !ride.v ? igloos.doorNear(p) : null;
      const doorD2 = door ? Math.hypot(p.x - door.door.x, p.z - door.door.z) : Infinity;
      const folk = near && doorD2 > 1.2 && near.d < doorD2 ? near : null;
      let prompt = null;
      const doorD = Math.hypot(p.x - LUCKY_DOOR.x, p.z - LUCKY_DOOR.z);
      const atDoor = doorD < 2.8 && (!folk || doorD < folk.d); // whichever is closer: the igloo door or a townsfolk
      const home = !folk && !atDoor ? door : null; // an igloo you can walk into
      const wheels = mode === 'town' && !ride.v && !folk ? vehicles.nearFree(p) : null; // a snowmobile or sled you can hop on
      if (mode === 'town' && !dialogue.isOpen && !wardrobe.isOpen && !lucky.isOpen && !hud.chatOpen && !settings.isOpen && input.consume('KeyT')) trophyCase.toggle();
      if (mode === 'town' && !dialogue.isOpen && !wardrobe.isOpen && !lucky.isOpen && !hud.chatOpen && !trophyCase.isOpen && input.consume('KeyO')) settings.toggle();
      if (dialogue.isOpen || wardrobe.isOpen || lucky.isOpen || trophyCase.isOpen || settings.isOpen || mode !== 'town') prompt = null;
      else if (glider.active) prompt = null;
      else if (homeTrip) prompt = 'On your way home: sit back';
      else if (frostCup.active) prompt = null;
      else if (fish.riding) prompt = null;
      else if (fish.state === 'following' && !ride.v && Math.hypot(p.x - fish.x, p.z - fish.z) < 3.6) {
        prompt = 'Press E · Ride the ski fish (back to the village gate)';
        if (input.consume('KeyE') && !hud.chatOpen) {
          fish.board();
          guide.auto = false;
          seaTime = 0;
          if (net.ready) net.send({ t: 'fish', on: true });
          player.to('sitdown', { once: true, fade: 0.1 });
          hud.toast('Hold on tight! Off to the village.', 2400);
        }
      }
      else if (ride.v) {
        prompt = ride.phase === 'go' ? (ride.v.kind === 'sled' ? 'F · Get off the sled' : 'F · Get off · H · Horn') : null;
        if (ride.phase === 'go' && input.consume('KeyF') && !hud.chatOpen && Math.abs(ride.speed) < 6) {
          // climb off to the left of it (slow down first)
          const lx = Math.cos(ride.heading) * 1.5;
          const lz = -Math.sin(ride.heading) * 1.5;
          Object.assign(ride, { phase: 'off', t: 0, to: { x: ride.x + lx, y: groundAt(ride.x + lx, ride.z + lz), z: ride.z + lz } });
          ride.vx = ride.vz = ride.speed = 0;
          player.vel.set(0, 0, 0);
          player.to(ride.v.kind === 'sled' ? 'standup' : 'dismount', { once: true, fade: 0.1 });
        } else if (ride.phase === 'go' && Math.abs(ride.speed) >= 6 && input.consume('KeyF')) hud.toast('Slow down first (S)', 1200);
      } else if (wheels && !atDoor) {
        if (wheels.npc && wheels.lentTo !== net.id) prompt = `${wheels.owner}'s ${wheels.kind} · ask ${wheels.owner} if you can borrow it`;
        else {
          prompt = `Press F · Ride ${wheels.npc ? `${wheels.owner}'s ${wheels.kind}` : `the ${wheels.kind}`}`;
          if (input.consume('KeyF') && !hud.chatOpen && net.ready) net.send({ t: 'mount', id: wheels.id });
        }
      } else if (atDoor) {
        prompt = 'Press E · Lucky Igloo';
        if (input.consume('KeyE') && !hud.chatOpen) {
          input.enabled = false;
          input.keys.clear();
          lucky.open({ flakes: myFlakes, guest: !!me?.guest, spinsLeft });
        }
      } else if (folk?.down) {
        prompt = fixK > 0 && fixK < 1 ? `Rebuilding ${folk.name}… ${Math.round(fixK * 100)}%` : `Hold E · Help ${folk.name} up`;
        if (input.keys.has('KeyE') && net.ready && now - lastFix > 400) {
          lastFix = now;
          net.send({ t: 'fix', npc: folk.npc });
        }
      } else if (folk && HOSTS.has(folk.npc)) {
        // the Games Hall's hosts: their board of games
        prompt = `Press E · Games with ${folk.name}`;
        fixK = 0;
        if (input.consume('KeyE') && !hud.chatOpen) openGames(folk.name);
      } else if (folk) {
        prompt = `Press E · Talk to ${folk.name}`;
        fixK = 0;
        if (input.consume('KeyE') && !hud.chatOpen && net.ready) net.send({ t: 'talk', npc: folk.npc });
      } else if (home?.key === 'games') {
        prompt = 'Press E · Games Hall';
        if (input.consume('KeyE') && !hud.chatOpen) openGames();
      } else if (camps.busy) {
        prompt = { sit: 'Sat by the fire · E or move to get up', warm: 'Warming your hands · move to stop', nap: 'Napping in the tent · E or move to get up' }[camps.act.kind] ?? null;
      } else if (liftRide || runs.active) {
        prompt = null;
      } else if (wilds.bagNear(p)) {
        const bag = wilds.bagNear(p);
        prompt = `Press E · Search the ${bag.kind === 'chest' ? 'chest' : 'loot'}`;
        if (input.consume('KeyE') && !hud.chatOpen && net.ready) {
          net.send({ t: 'search', id: bag.id });
          player.to('pickup', { once: true, fade: 0.1 });
        }
      } else if (camps.near(p)) {
        const cp = camps.near(p);
        // the Grumble Gang's fire, while any of them are about
        const gang = cp.F.kind === 'bandit' && [...remotes.map.values()].some((r) => r.foe === 'bandit' && !r.inside && r.yeti.root.position.distanceTo(new THREE.Vector3(cp.F.x, r.yeti.root.position.y, cp.F.z)) < 22);
        if (gang) prompt = "The Grumble Gang's camp · clear them out first";
        else if (cp.what === 'tent') {
          prompt = 'Press E · Nap in the tent';
          if (input.consume('KeyE') && !hud.chatOpen) camps.begin('tent', cp.F, player);
        } else if (cp.what === 'pile') {
          prompt = `Press E · Take a log (${cp.F.n} left · carrying ${camps.logs}/${CARRY})`;
          if (input.consume('KeyE') && !hud.chatOpen) camps.begin('take', cp.F, player);
        } else {
          const st = camps.state(cp.F);
          prompt = `Press E · Campfire (${{ roaring: 'roaring', burning: 'burning', low: 'burning low', out: 'out' }[st]})`;
          if (input.consume('KeyE') && !hud.chatOpen) {
            campMenu = cp.F;
            const mnu = camps.menu(cp.F);
            input.enabled = false;
            input.keys.clear();
            dialogue.open({ npc: 'camp', name: 'Campfire', line: mnu.line, choices: mnu.choices, mood: st === 'out' ? 'sad' : 'happy' });
          }
        }
      } else if (!folk && !glider.active && Math.hypot(p.x - LAUNCH_TOP.x, p.z - LAUNCH_TOP.z) < 3.5) {
        prompt = hasGlider() ? 'Press E · Fly! Run down the ramp and away' : 'The glider launch · rent a glider at the Summit Shop or the Ski Lodge';
        if (hasGlider() && input.consume('KeyE') && !hud.chatOpen) launchGlider();
      } else if (!folk && Math.hypot(p.x - JUDGE_SPOT.x, p.z - JUDGE_SPOT.z) < 3.2) {
        prompt = skates.on ? 'Press E · The Frost Cup: skate a one-minute program for the judges' : 'The Frost Cup · borrow skates at the rental hut first';
        if (skates.on && input.consume('KeyE') && !hud.chatOpen) startProgram();
      } else if (!folk && !skates.active && Math.hypot(p.x - (RINK.x - RINK.a - 3), p.z - RINK.z) < 3) {
        prompt = 'Press E · Ice Brawl: last yeti on the ice wins (join the next round)';
        if (input.consume('KeyE') && !hud.chatOpen) enterGame('brawl');
      } else if (!folk && Math.hypot(p.x - (RENTAL.x - 2.8), p.z - RENTAL.z) < 3) {
        prompt = skates.on ? 'Press E · Give the skates back' : 'Press E · Borrow a pair of skates (free, for as long as you like)';
        if (input.consume('KeyE') && !hud.chatOpen) {
          skates.on = !skates.on;
          if (!skates.on && skates.active) skates.end(player);
          hud.toast(skates.on ? 'Skates on! On the ice: W pushes off (tap it in rhythm), A/D carve, S stops, Space jumps (spin with A/D in the air), hold Q to spin.' : 'Skates back on the shelf. Thanks!', skates.on ? 6000 : 2000);
        }
      } else if (!folk && Math.hypot(p.x - LIFT.base.x, p.z - LIFT.base.z) < 4) {
        prompt = 'Press E · Ride the chairlift up to the Summit Hut';
        if (input.consume('KeyE') && !hud.chatOpen) liftRide = { u: 0 };
      } else if (!folk && Math.hypot(p.x - SUMMIT.x, p.z - SUMMIT.z) < 5) {
        prompt = 'Press E · Ride down Mount Frosty';
        if (input.consume('KeyE') && !hud.chatOpen) {
          input.enabled = false;
          input.keys.clear();
          // after dark the descent is lit with torches: the Night Run (lane L5)
          const night = (dayNight.lastDay ?? 1) < 0.35;
          dialogue.open({ npc: 'runs', name: 'The start gate', line: night ? 'The torches are lit. Which way down?' : 'Which way down?', choices: [['descent', 'Frosty Descent (switchbacks, about a minute and a half)'], ...(night ? [['night', 'The Night Run: Frosty Descent by torchlight']] : []), ['avalanche', 'Frosty Descent: Avalanche mode'], ['downhill', 'Downhill (short, steep, with jumps)'], ['bye', 'Not now']], mood: 'wave' });
        }
      } else if (!folk && Math.hypot(p.x - COURSES.slalom.gates[0][0], p.z - COURSES.slalom.gates[0][1]) < 5) {
        prompt = 'Press E · The Slalom: nine tight gates, against the clock';
        if (input.consume('KeyE') && !hud.chatOpen) startRun('slalom');
      } else if (home?.kind === 'home' && !home.mine) {
        prompt = `${home.title} · locked`; // only its owner (and, later, their friends) can go in
      } else if (home) {
        prompt = `Press E · Enter ${home.title}`;
        if (input.consume('KeyE') && !hud.chatOpen) enterIgloo(home);
      }
      hud.prompt(prompt);
      hud.stats(showStats ? `${window.__fps} fps · ${renderer.info.render.calls} draws · ${Math.round(renderer.info.render.triangles / 1000)}k tris · ${useBloom ? 'bloom' : 'no bloom'}` : '');
    }
    if (useBloom && composer) composer.render(dt);
    else renderer.render(scene, camera);
    if (snapNext) {
      snapNext = false;
      if (player && mode === 'town') photoSpot(player.root.position);
      renderer.domElement.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `flurry-town-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        hud.toast('Photo saved.', 1400);
      });
    }
    frameEnd(dt);
  });

  // things to find (lane F5): walk into a Golden Flake; near a photo spot, a hint
  function findsCheck(pp) {
    finds.update(time, pp.x, pp.z);
    if (!net.ready) return;
    const now = performance.now();
    const i = finds.touching(pp.x, pp.z, FLAKE_REACH - 0.3);
    if (i >= 0 && finds.ask('flake', i, now)) net.send({ t: 'find', kind: 'flake', i });
    const near = PHOTOS.findIndex((s, k) => !finds.has('photo', k) && Math.abs(s.x - pp.x) < PHOTO_REACH && Math.abs(s.z - pp.z) < PHOTO_REACH && Math.hypot(s.x - pp.x, s.z - pp.z) < PHOTO_REACH - 1);
    if (near >= 0 && near !== photoHint) hud.toast(`A photo spot: ${PHOTOS[near].label}. Take a photo from here (phone, Camera), facing the view.`, 4000);
    photoHint = near;
  }

  // a photo taken at a photo spot, facing its view, counts (lane F5)
  const lookDir = new THREE.Vector3();
  function photoSpot(pp) {
    camera.getWorldDirection(lookDir);
    PHOTOS.forEach((s, i) => {
      if (finds.has('photo', i) || Math.hypot(s.x - pp.x, s.z - pp.z) > PHOTO_REACH - 0.5) return;
      const lx = s.look[0] - pp.x;
      const lz = s.look[1] - pp.z;
      const facing = (lookDir.x * lx + lookDir.z * lz) / ((Math.hypot(lx, lz) || 1) * (Math.hypot(lookDir.x, lookDir.z) || 1));
      if (facing < 0.75) return hud.toast(`Turn to face ${s.label} for the photo spot.`, 2600);
      if (net.ready && finds.ask('photo', i, performance.now())) net.send({ t: 'find', kind: 'photo', i });
    });
  }

  // stunt jumps (lane F5): off a ramp's lip, the world slows and the banner's up; down again in front of it, it counts
  function stuntCheck(dt) {
    if (ride.air && !stunt) {
      const i = JUMPS.findIndex((r) => {
        const { t, w } = onRamp(r, ride.x, ride.z);
        return Math.abs(w) <= RAMP.W / 2 + 1.5 && Math.abs(t - RAMP.LEN / 2) < 3;
      });
      stunt = { i, air: 0 };
      if (i >= 0) {
        slowmo = 1.1;
        slowK = 0.4;
        hud.stunt(finds.has('jump', i) ? 'Stunt jump' : 'Stunt jump!', null);
      }
    } else if (ride.air && stunt) {
      stunt.air += dt;
    } else if (!ride.air && stunt) {
      const { i, air } = stunt;
      stunt = null;
      if (i < 0) return;
      const { t, w } = onRamp(JUMPS[i], ride.x, ride.z);
      const clean = t > RAMP.LEN / 2 && Math.abs(w) < 10;
      if (!clean) return hud.stunt('Missed the landing', null);
      if (finds.has('jump', i)) return hud.stunt('Stunt jump', `${air.toFixed(1)} s in the air (done before)`);
      if (net.ready && finds.ask('jump', i, performance.now())) net.send({ t: 'find', kind: 'jump', i, air: Math.round(air * 100) / 100 });
    }
  }

  function frameEnd(dt) {
    input.endFrame();
    fpsT += dt;
    fpsN++;
    if (fpsT > 2) {
      window.__fps = Math.round(fpsN / fpsT);
      fpsT = 0;
      fpsN = 0;
      if (P.get('auto') !== '0' && time > 6 && window.__fps < 40) {
        if (++slow >= 2) {
          window.__quality = degrade();
          slow = 0;
        }
      } else slow = 0;
    }
    if (++frames === 5) {
      window.__ready = true;
      const ld = document.getElementById('loading');
      ld?.classList.add('gone');
      setTimeout(() => ld?.remove(), 600);
    }
  }
}

boot().catch((e) => {
  window.__error = String(e);
  console.error(e);
  const box = document.createElement('div');
  box.className = 'fatal';
  box.textContent = `Something broke while loading: ${e.message}`;
  document.getElementById('ui').appendChild(box);
});

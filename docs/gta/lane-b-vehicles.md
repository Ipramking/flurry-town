# Lane B: vehicles that drive right

**Goal:** no more spinning. Turning feels like a real snowmobile: wide at speed, never spinning on the spot. Spinning
only happens when you mean it (a handbrake slide). Then vehicle damage and a few new rides.

## Parts

- [x] **B0 Reproduce first.** Drive with scripted input (full lock at 3, 8 and 15 m/s; on snow and on the lake) and log
  the turn rate. Check all four ways the "spin" could show:
  - the local rider;
  - remote riders as other players see them (does their heading flip when it crosses 180 degrees?);
  - the crash tumble;
  - the camera swing.

  Note which one the owner means, and record a short GIF before and after.
- [ ] **B1 Turning.**
  - **Wider circles.** Snowmobile 6.5 m slow to 22 m fast (now 3.5 to 14). Sled 8 m to 26 m (now 5 to 17).
  - **A turn-rate cap** of about 1.3 rad/s. A full circle takes at least 5 s at any speed.
  - **Steering eases in** over a quarter second and **centres itself** when you let go.
  - **No turning** at a standstill or while airborne (already true for air).
  - **Done when** the B0 log shows no full-lock run turning faster than the cap.
- [ ] **B2 Handbrake slides.**
  - Space while riding locks the back: it slides out in a controlled powerslide, with a spray of snow and a hiss.
  - This is the one way to swing the back round, and it's on purpose.
  - Ice keeps its own slide.
- [ ] **B3 The rider stays in the seat.**
  - The rider's facing always equals the vehicle's.
  - Remote riders take the vehicle's heading from the server (not their own move messages), interpolated the short way
    round.
  - The crash tumble becomes a short roll off the side, then getting up.
- [ ] **B4 Camera.**
  - The chase cam trails smoothly, looks a little into the turn, and never snaps.
  - Holding the look-back key (C) shows behind you.
  - V cycles near, far and a low cinematic angle.
- [ ] **B5 Vehicle health.**
  - Each vehicle has 100. Crashes (by impact speed), Wilds hits and Patrol rams take it down.
  - Below 50 it smokes; below 25 it sputters.
  - At 0 it "poofs": a cartoon breakdown with a puff, a pop and parts bouncing off. The rider is thrown clear.
  - It comes back after 3 min: town vehicles at their stand, owned ones at the owner's home.
  - The garage (lane E5) repairs it for Flakes.
- [ ] **B6 New rides (later, each small).**
  - A **snow plough** (the plough job).
  - A **Snow Patrol snowmobile** (light bar, siren).
  - A **snow bus** (lane E4).
  - The **second sled style** (a known gap from R1).

## Files

client/src/game/vehicles.js (Ride.step, HANDLING, lean), client/src/main.js (camera swing, dismount, crash),
client/src/game/remotes.js (rider heading), server/src/town.js (vehicle health, respawn).

## Checks

- The B0 log reruns clean.
- A server test for vehicle damage, breakdown and respawn.
- Before/after GIFs of full-lock turns, a handbrake slide and a breakdown.

## What B0 found (2026-11-23)

Full lock at a steady speed (headless, client/src/game/vehicles.js `Ride`):

| Speed | Snowmobile now | Sled now |
|---|---|---|
| 3 m/s | 0.58 rad/s, full circle 10.9 s | 0.46 rad/s, 13.7 s |
| 8 m/s | 1.01 rad/s, 6.2 s | 0.89 rad/s, 7.1 s |
| 12 m/s | 1.18 rad/s, 5.3 s | 1.09 rad/s, 5.8 s |
| 19 m/s | 1.36 rad/s, 4.6 s, **2.6 g** | 1.31 rad/s, 4.8 s, 2.5 g |

The three causes of "spinning":
1. **Your own vehicle turns faster the faster it goes.** The radius grows only from 3.5 to 14 m, so at top speed you
   whip round a full circle in under 5 s at 2.6 g, with the camera snapping after you. Fix (B1): the radius comes from
   a grip limit, r = max(rMin, v² / aLat): snowmobile rMin 6.5 m, aLat 11 m/s²; sled rMin 8 m, aLat 9 m/s²; a 1.3 rad/s
   cap. The tightest turn is then about 1.2 rad/s at 8 m/s, and about 0.58 rad/s at top speed.
2. **Townsfolk drivers spin on the spot.** Their turn rate has a floor (`Math.max(sp, 2.5)`), so one stopped behind
   someone keeps rotating. Fix: turn rate = speed / 5 m, capped at 1.1 rad/s (stopped: no turning).
3. **A big crash plays a full 360° forward roll** (main.js, the 'thrown' phase). Fix (B3): a short roll off the side.

## Paused (2026-11-23)

The owner paused the work partway through lane B. The unfinished code is parked on the local branch
`wip/lane-b-vehicles`:
- **Done there (server):**
  - vehicle health (server/src/vehiclehp.js: hits, breakdown, respawn, slow mending, `/dev/wrecks` test hook);
  - `hp` in vehicle rows;
  - the townsfolk drivers' turning fix.
- **Still to do (client):**
  - B1 turning;
  - B2 handbrake (Space);
  - B3 the side roll;
  - B4 camera (smoother trailing, C to look back, V to cycle views);
  - B5 on the client: send `vehhit`, smoke under 50, sputter under 25, the poof, the health bar while riding, the
    sounds;
  - then a server test, a build, all tests, and a commit.

# Lane B: vehicles that drive right

**Goal:** no more spinning. Turning feels like a real snowmobile: wide at speed, never spinning on the spot. Spinning
only happens when you mean it (a handbrake slide). Then vehicle damage and a few new rides.

## Parts

- [ ] **B0 Reproduce first.** Drive with scripted input (full lock at 3, 8 and 15 m/s; on snow and on the lake) and log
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

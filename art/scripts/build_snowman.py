"""Snowman NPC for Flurry Town (Blender, scripted like the yeti).

Three hand-rolled snowballs (lumpy, packed snow at the joins), a coal face with glints, twig brows that act,
a carrot nose, a coal smile on its own bone (so it talks), coal buttons, stick arms with twig fingers,
and a striped knitted scarf whose main colour is the runtime tint target ("Scarf").
Hats are accessories (custom prop "accessory"), one per NPC: tophat, beanie, bucket, earmuffs.

Clips (30 fps): idle, talk, wave, happy, grumpy, sad, hop (getting about), knocked (falls back, one-shot),
down (lying in the snow, loop), rebuild (pops back up, one-shot).

Run:  blender -b --factory-startup --python art/scripts/build_snowman.py -- --out art/out
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import ftlib as ft  # noqa: E402
from ftlib import TAU, Vector, w_rigid  # noqa: E402

OUT = os.path.abspath(ft.arg("--out", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out")))
os.makedirs(OUT, exist_ok=True)
rng = random.Random(5)

ft.reset_scene(30)
MATS = ft.make_materials(["Snow", "Snowball", "SnowShade", "Ink", "EyeWhite", "Orange", "Wood", "WoodDark", "Scarf", "Gold",
                          "RockDark", "Rock", "Purple", "Pink", "Red", "Cyan"])
BONES_N = ["root", "body", "mid", "head", "hat", "mouth", "brow_L", "brow_R", "arm_L", "arm_R", "scarf"]


def mk():
    return ft.Builder(MATS, BONES_N)


SNOW, COAL, NOSE, STICK, SCARF = mk(), mk(), mk(), mk(), mk()
TOPHAT, BEANIE, BUCKET, MUFFS = mk(), mk(), mk(), mk()

# body plan (Blender: Z up, the face looks toward -Y)
BOT_C, BOT_R = Vector((0, 0, 0.46)), 0.52
MID_C, MID_R = Vector((0, 0, 1.13)), 0.38
HEAD_C, HEAD_R = Vector((0, 0, 1.62)), 0.29


def lumpy(seed, amt=0.06, squash=1.0):
    """Hand-rolled: a few soft bumps on the unit sphere, optionally squashed by its own weight."""
    r = random.Random(seed)
    bumps = [(Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.6, 1))).normalized(), r.uniform(0.5, 1.0))
             for _ in range(8)]

    def f(co):
        n = co.normalized()
        d = sum(w * max(0.0, n.dot(b)) ** 5 for b, w in bumps)
        v = co * (1.0 + amt * d)
        v.z *= squash
        return v

    return f


def on(center, radius, direction, lift=0.0):
    """Point on a ball's surface toward `direction` (lifted off it a little)."""
    d = Vector(direction).normalized()
    return Vector(center) + d * (radius + lift)


wb, wm, wh = w_rigid("body"), w_rigid("mid"), w_rigid("head")

# ---------------------------------------------------------------- snow
SNOW.sphere(BOT_C, (BOT_R, BOT_R * 0.98, BOT_R), "Snowball", wb, segs=22, rings=14, deform=lumpy(1, 0.07, 0.9))
SNOW.sphere(MID_C, (MID_R, MID_R * 0.96, MID_R), "Snowball", wm, segs=20, rings=13, deform=lumpy(2, 0.06, 0.94))
SNOW.sphere(HEAD_C, (HEAD_R, HEAD_R * 0.97, HEAD_R * 1.02), "Snowball", wh, segs=20, rings=13, deform=lumpy(3, 0.05))
# packed snow where the balls meet, and a drift skirt where it stands
SNOW.sphere((0, 0, 0.80), (0.33, 0.32, 0.075), "Snowball", wb, segs=18, rings=6)
SNOW.sphere((0, 0, 1.43), (0.22, 0.21, 0.05), "Snowball", wm, segs=16, rings=6)
SNOW.sphere((0, 0, 0.0), (0.5, 0.48, 0.05), "Snow", wb, segs=20, rings=6, deform=lumpy(4, 0.15))
for k in range(3):  # a few loose clumps at the base
    a = rng.uniform(0, TAU)
    SNOW.sphere((math.cos(a) * 0.5, math.sin(a) * 0.5, 0.02), (0.07, 0.06, 0.045), "Snow", wb, segs=8, rings=5)

# ---------------------------------------------------------------- face
for sx, side in ((1, "L"), (-1, "R")):
    eye = on(HEAD_C, HEAD_R, (0.36 * sx, -1, 0.30), -0.012)
    COAL.sphere(eye, (0.048, 0.03, 0.052), "Ink", wh, segs=10, rings=7, deform=lumpy(10 + sx, 0.25))
    COAL.sphere(eye + Vector((-0.014 * sx + 0.008, -0.028, 0.018)), (0.012, 0.008, 0.012), "EyeWhite", wh, segs=8, rings=5)
    # twig brows on their own bones, so the face can act (happy, worried, grumpy)
    b0 = on(HEAD_C, HEAD_R, (0.52 * sx, -1, 0.62), 0.01)
    b1 = on(HEAD_C, HEAD_R, (0.16 * sx, -1, 0.58), 0.01)
    STICK.polytube([b0, (b0 + b1) / 2 + Vector((0, -0.01, 0.012)), b1], 0.013, "WoodDark", w_rigid(f"brow_{side}"),
                   sides=5, taper=True)
# carrot nose: a little crooked, with grooves
nb = on(HEAD_C, HEAD_R, (0, -1, 0.02), -0.03)
tip = nb + Vector((0.025, -0.24, -0.035))
NOSE.cone(nb, tip, 0.05, 0.007, "Orange", wh, sides=9)
for t, w in ((0.3, 0.044), (0.55, 0.033)):
    p = nb.lerp(tip, t)
    d = (tip - nb).normalized()
    ring = [p + (d.cross(Vector((0, 0, 1))).normalized() * math.cos(a) + Vector((0, 0, 1)) * math.sin(a)) * w
            for a in (0.3, 1.1, 1.9)]
    STICK.polytube(ring, 0.004, "WoodDark", wh, sides=4)
# coal smile on the mouth bone
for k in range(6):
    u = (k - 2.5) / 2.5
    p = on(HEAD_C, HEAD_R, (0.42 * u, -1, -0.30 - 0.0 + 0.12 * u * u), -0.006)
    COAL.sphere(p, (0.02, 0.016, 0.019), "Ink", w_rigid("mouth"), segs=8, rings=5, deform=lumpy(20 + k, 0.3))
# coal buttons
for k, zz in enumerate((0.42, 0.12, -0.18)):
    p = on(MID_C, MID_R, (0, -1, zz), -0.01)
    COAL.sphere(p, (0.034, 0.024, 0.034), "Ink", wm, segs=9, rings=6, deform=lumpy(30 + k, 0.3))

# ---------------------------------------------------------------- stick arms with twig fingers
for sx, side in ((1, "L"), (-1, "R")):
    w = w_rigid(f"arm_{side}")
    sh = on(MID_C, MID_R, (sx, 0.05, 0.25), -0.06)
    el = sh + Vector((0.24 * sx, -0.03, 0.07))
    hand = el + Vector((0.22 * sx, -0.02, 0.13))
    STICK.polytube([sh, el, hand], 0.024, "Wood", w, sides=6, profile=lambda s: 1.0 - 0.45 * s)
    for dx, dz, ln in ((0.09, 0.08, 1.0), (0.12, -0.01, 0.85), (0.05, 0.13, 0.7)):
        f = hand + Vector((dx * sx, -0.015, dz)) * ln
        STICK.polytube([hand, f], 0.011, "Wood", w, sides=4, profile=lambda s: 1.0 - 0.6 * s)
    twig = el.lerp(hand, 0.4)
    STICK.polytube([twig, twig + Vector((0.02 * sx, -0.01, 0.09))], 0.009, "Wood", w, sides=4,
                   profile=lambda s: 1.0 - 0.6 * s)

# ---------------------------------------------------------------- knitted scarf (tint "Scarf", gold stripes)
NECK_Z, NECK_R = 1.415, 0.235
loop = []
for k in range(25):
    a = TAU * k / 24
    loop.append(Vector((math.cos(a) * NECK_R, math.sin(a) * NECK_R * 0.96, NECK_Z + 0.012 * math.sin(a * 3))))
SCARF.polytube(loop, 0.062, "Scarf", wm, sides=10)
for zoff in (-0.032, 0.032):  # two knitted stripes around
    ring = [Vector((p.x * 1.2, p.y * 1.2, p.z + zoff)) for p in loop]
    SCARF.polytube(ring, 0.013, "Gold", wm, sides=5)
# the tail hangs down the front on its own bone (it sways)
ws = w_rigid("scarf")
t0 = Vector((0.11, -0.22, 1.39))
tail = [t0, t0 + Vector((0.03, -0.07, -0.12)), t0 + Vector((0.06, -0.10, -0.26)), t0 + Vector((0.08, -0.105, -0.36))]
SCARF.polytube(tail, 0.05, "Scarf", ws, sides=4, facing=(0, -1, 0), profile=lambda s: 1.0 - 0.1 * s)
for s in (0.35, 0.7):
    i = int(s * (len(tail) - 1))
    p = tail[i].lerp(tail[i + 1], s * (len(tail) - 1) - i)
    SCARF.polytube([p + Vector((-0.05, 0, 0)), p + Vector((0.05, 0, 0))], 0.014, "Gold", ws, sides=4)
for k in range(4):  # fringe
    p = tail[-1] + Vector((-0.03 + 0.02 * k, 0, 0))
    SCARF.polytube([p, p + Vector((0.004, -0.004, -0.06))], 0.008, "Gold", ws, sides=4)

# ---------------------------------------------------------------- hats (accessories, on the hat bone)
whh = w_rigid("hat")
HAT_Z = HEAD_C.z + HEAD_R * 0.86
# top hat, a jaunty tilt
TOPHAT.cone((0, 0, HAT_Z - 0.01), (0, 0, HAT_Z + 0.025), 0.27, 0.27, "Ink", whh, sides=20)
TOPHAT.cone((0, 0, HAT_Z + 0.02), (0, 0, HAT_Z + 0.33), 0.165, 0.175, "Ink", whh, sides=18)
TOPHAT.cone((0, 0, HAT_Z + 0.03), (0, 0, HAT_Z + 0.09), 0.172, 0.174, "Red", whh, sides=18, cap=False)
TOPHAT.sphere((0.15, -0.07, HAT_Z + 0.07), (0.035, 0.03, 0.035), "Pink", whh, segs=8, rings=6)  # a flower
# beanie with a fold and a pom-pom
BEANIE.sphere((0, 0, HAT_Z - 0.06), (0.29, 0.29, 0.25), "Purple", whh, segs=18, rings=10, keep=lambda c: c.z > -0.05)
BEANIE.polytube([Vector((math.cos(TAU * k / 20) * 0.292, math.sin(TAU * k / 20) * 0.292, HAT_Z - 0.03))
                 for k in range(21)], 0.04, "Purple", whh, sides=8)
BEANIE.sphere((0, 0, HAT_Z + 0.22), (0.075, 0.075, 0.07), "Snow", whh, segs=10, rings=7, deform=lumpy(40, 0.3))
# the classic: an upturned tin bucket with a handle
BUCKET.cone((0, 0, HAT_Z - 0.04), (0, 0, HAT_Z + 0.24), 0.2, 0.15, "Rock", whh, sides=14)
BUCKET.cone((0, 0, HAT_Z - 0.05), (0, 0, HAT_Z - 0.01), 0.208, 0.205, "RockDark", whh, sides=14, cap=False)
BUCKET.polytube([Vector((0.19, 0, HAT_Z + 0.05)), Vector((0.24, -0.08, HAT_Z - 0.06)),
                 Vector((0.0, -0.2, HAT_Z - 0.12)), Vector((-0.24, -0.08, HAT_Z - 0.06)),
                 Vector((-0.19, 0, HAT_Z + 0.05))], 0.008, "RockDark", whh, sides=4)
# earmuffs: band over the head, fluffy muffs
band = [on(HEAD_C, HEAD_R, (math.cos(a), 0.0, math.sin(a)), 0.02) for a in [math.pi * k / 12 for k in range(13)]]
MUFFS.polytube(band, 0.018, "Ink", whh, sides=6)
for sx in (1, -1):
    MUFFS.sphere(on(HEAD_C, HEAD_R, (sx, 0, 0.0), 0.03), (0.06, 0.1, 0.1), "Pink", whh, segs=12, rings=8,
                 deform=lumpy(50 + sx, 0.25))

# ---------------------------------------------------------------- objects, ink widths, join
snow = SNOW.finish("Snowman_Snow", smooth_shading=True)
coal = COAL.finish("Snowman_Coal", smooth_shading=True)
nose = NOSE.finish("Snowman_Nose", smooth_shading=False)
stick = STICK.finish("Snowman_Sticks", smooth_shading=True)
scarf = SCARF.finish("Snowman_Scarf", smooth_shading=True)
hats = {"tophat": TOPHAT.finish("Acc_Tophat"), "beanie": BEANIE.finish("Acc_Beanie"),
        "bucket": BUCKET.finish("Acc_Bucket"), "earmuffs": MUFFS.finish("Acc_Earmuffs")}
for obj, th in ((snow, 0.013), (coal, 0.0), (nose, 0.006), (stick, 0.006), (scarf, 0.008)):
    obj["outline"] = th
    attr = obj.data.attributes.new("_outline", "FLOAT", "POINT")
    attr.data.foreach_set("value", [th] * len(obj.data.vertices))
for tag, obj in hats.items():
    obj["outline"] = 0.008
    obj["accessory"] = tag


def join(name, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    objs[0]["outline"] = 0.012
    return objs[0]


main = join("Snowman_Main", [snow, coal, nose, stick, scarf])

# ---------------------------------------------------------------- rig
L0 = on(MID_C, MID_R, (1, 0.05, 0.25), -0.06)
R0 = on(MID_C, MID_R, (-1, 0.05, 0.25), -0.06)
BONES = [
    ("root", (0, 0, 0.0), (0, 0, 0.15), None),
    ("body", (0, 0, 0.06), (0, 0, 0.80), "root"),
    ("mid", (0, 0, 0.80), (0, 0, 1.42), "body"),
    ("head", (0, 0, 1.42), (0, 0, 1.88), "mid"),
    ("hat", (0, 0, 1.86), (0, 0, 2.12), "head"),
    ("mouth", (0, -0.25, 1.53), (0, -0.31, 1.53), "head"),
    ("brow_L", (0.1, -0.25, 1.78), (0.1, -0.31, 1.78), "head"),
    ("brow_R", (-0.1, -0.25, 1.78), (-0.1, -0.31, 1.78), "head"),
    ("arm_L", tuple(L0), tuple(L0 + Vector((0.46, -0.05, 0.2))), "mid"),
    ("arm_R", tuple(R0), tuple(R0 + Vector((-0.46, -0.05, 0.2))), "mid"),
    ("scarf", (0.11, -0.22, 1.39), (0.19, -0.325, 1.03), "mid"),
]
rig = ft.Rig(BONES, "SnowmanRig")
accs = list(hats.values())
rig.bind(main, *accs)


# ---------------------------------------------------------------- animation
class Pose:
    def __init__(self):
        self.r, self.m = {}, {}

    def rot(self, b, rx=0.0, ry=0.0, rz=0.0):
        v = self.r.setdefault(b, [0.0, 0.0, 0.0])
        v[0] += rx
        v[1] += ry
        v[2] += rz

    def move(self, b, x=0.0, y=0.0, z=0.0):
        v = self.m.setdefault(b, [0.0, 0.0, 0.0])
        v[0] += x
        v[1] += y
        v[2] += z

    def apply(self):
        for b, v in self.r.items():
            rig.rot(b, *v)
        for b, v in self.m.items():
            rig.move(b, *v)


def sgn(side):
    return 1 if side == "L" else -1


def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def keys(t, ks):
    if t <= ks[0][0]:
        return ks[0][1]
    for (t0, v0), (t1, v1) in zip(ks, ks[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
    return ks[-1][1]


def arm(P, side, up=0.0, fwd=0.0, twist=0.0):
    """Stick arms point sideways: `up` raises the hand, `fwd` swings it toward the face side (degrees)."""
    P.rot(f"arm_{side}", rx=twist, ry=-sgn(side) * up, rz=-sgn(side) * fwd)


def brows(P, lift=0.0, angry=0.0):
    """lift: both up (surprise/joy); angry > 0 tips the inner ends down, < 0 up (worried)."""
    for side in ("L", "R"):
        P.move(f"brow_{side}", z=lift)
        P.rot(f"brow_{side}", ry=-sgn(side) * angry)


def sway(P, t, amt=1.0):
    s = math.sin(t * TAU)
    P.rot("body", ry=1.5 * s * amt, rz=2.0 * math.sin(t * TAU + 0.6) * amt)
    P.rot("mid", ry=-1.0 * s * amt)
    P.rot("head", ry=2.5 * math.sin(t * TAU + 1.2) * amt, rx=1.5 * math.sin(t * TAU * 2) * amt)
    P.rot("scarf", rx=-4 * math.sin(t * TAU + 0.8) * amt, ry=3 * s * amt)


def clip_idle(t):
    P = Pose()
    sway(P, t)
    for side in ("L", "R"):
        arm(P, side, up=-8 + 4 * math.sin(t * TAU + (0 if side == "L" else 1.3)), fwd=6)
    brows(P, lift=0.006 * max(0.0, math.sin(t * TAU * 3)) ** 8)  # the odd eyebrow flick
    P.apply()


def clip_talk(t):
    P = Pose()
    sway(P, t * 2, 0.6)
    o = abs(math.sin(t * TAU * 3))
    P.move("mouth", y=-0.004 * o, z=-0.018 * o)
    P.rot("head", rx=4 * math.sin(t * TAU * 2), rz=3 * math.sin(t * TAU))
    arm(P, "R", up=10 + 22 * (0.5 + 0.5 * math.sin(t * TAU)), fwd=28, twist=10 * math.sin(t * TAU * 2))
    arm(P, "L", up=-4, fwd=10)
    brows(P, lift=0.008 * (0.5 + 0.5 * math.sin(t * TAU * 2)))
    P.apply()


def clip_wave(t):
    P = Pose()
    sway(P, t, 0.5)
    arm(P, "R", up=70, fwd=8 + 22 * math.sin(t * TAU * 2))
    arm(P, "L", up=-10, fwd=6)
    P.rot("head", ry=-6, rz=-5)
    brows(P, lift=0.01)
    P.move("mouth", z=0.004)
    P.apply()


def clip_happy(t):
    P = Pose()
    h = abs(math.sin(t * TAU))  # two hops per loop
    P.move("root", z=0.16 * h ** 0.7)
    P.rot("body", rx=-3 * h)
    P.rot("head", rx=-6 * h, ry=4 * math.sin(t * TAU * 2))
    for side in ("L", "R"):
        arm(P, side, up=40 + 30 * h, fwd=10)
    P.rot("scarf", rx=-18 * h)
    brows(P, lift=0.014)
    P.apply()


def clip_grumpy(t):
    P = Pose()
    s = math.sin(t * TAU * 2)
    P.rot("body", rz=18, ry=-1.5)
    P.rot("head", rz=-10 + 7 * s, rx=6)  # shakes its head at you
    for side in ("L", "R"):
        arm(P, side, up=-22, fwd=-18)
    brows(P, lift=-0.006, angry=18)
    P.move("mouth", z=-0.006)
    P.rot("scarf", rx=3 * s)
    P.apply()


def clip_sad(t):
    P = Pose()
    sway(P, t, 0.4)
    P.rot("head", rx=14, ry=4)
    P.rot("mid", rx=4)
    for side in ("L", "R"):
        arm(P, side, up=-30, fwd=12)
    brows(P, lift=0.004, angry=-16)
    P.move("mouth", z=-0.01)
    P.apply()


def clip_hop(t):
    """Getting about town: little hops (snowmen have no legs)."""
    P = Pose()
    h = math.sin(t * TAU)
    up = max(0.0, h)
    P.move("root", z=0.14 * up)
    P.rot("body", rx=5 * up - 2)
    P.rot("head", rx=-3 * up)
    for side in ("L", "R"):
        arm(P, side, up=-6 + 26 * up, fwd=4)
    P.rot("scarf", rx=-12 * up)
    brows(P, lift=0.004 * up)
    P.apply()


def fallen(P, k, t=0.0):
    """k = 0 standing .. 1 lying on its back; the head rolls a little to one side."""
    P.rot("body", rx=-84 * k)
    P.rot("mid", rx=-6 * k)
    P.rot("head", rx=-8 * k, rz=18 * k)
    P.move("head", x=0.05 * k)
    for side in ("L", "R"):
        arm(P, side, up=-10 + 40 * k, fwd=-20 * k)
    P.rot("hat", rx=-30 * k)
    P.move("hat", y=0.12 * k, z=-0.05 * k)
    brows(P, lift=0.008 * k, angry=-14 * k)
    P.rot("scarf", rx=-30 * k)


def clip_knocked(t):
    P = Pose()
    k = keys(t, [(0, 0), (0.1, -0.06), (0.62, 1.04), (0.78, 0.97), (1.0, 1.0)])  # wobble, topple, settle
    fallen(P, k)
    P.apply()


def clip_down(t):
    P = Pose()
    fallen(P, 1.0)
    P.rot("head", rz=3 * math.sin(t * TAU))
    P.move("mouth", z=-0.01)
    P.apply()


def clip_rebuild(t):
    P = Pose()
    k = keys(t, [(0, 1), (0.45, 0.0), (0.6, -0.12), (0.8, 0.04), (1.0, 0)])
    fallen(P, max(0.0, k))
    if k < 0:  # overshoot: a happy little stretch
        P.move("root", z=-k * 0.6)
        for side in ("L", "R"):
            arm(P, side, up=-k * 300, fwd=8)
        brows(P, lift=0.012)
    P.apply()


for name, frames, fn in (("idle", 90, clip_idle), ("talk", 36, clip_talk), ("wave", 40, clip_wave),
                         ("happy", 30, clip_happy), ("grumpy", 40, clip_grumpy), ("sad", 60, clip_sad),
                         ("hop", 18, clip_hop), ("knocked", 36, clip_knocked), ("down", 60, clip_down),
                         ("rebuild", 30, clip_rebuild)):
    rig.clip(name, frames, fn)
rig.obj.animation_data.action = bpy.data.actions["idle"]
bpy.context.scene.frame_set(1)

print("[snowman] tris:", {o.name: ft.tri_count(o) for o in [main] + accs})
ft.save_blend(os.path.join(OUT, "snowman.blend"))
ft.export_glb([rig.obj, main] + accs, os.path.join(OUT, "snowman.glb"), animations=True)

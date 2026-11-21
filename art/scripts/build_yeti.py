"""
build_yeti.py (v3) - the Lofi-style yeti for Flurry Town, after the official 2D ink art, polished:
  - smooth bulky fur body with a hunched upper back, serrated fur only where the art has it
    (shoulder mantle, elbow tufts, hood rim, cuffs, hem), tapered ink creases,
  - rounded-rectangle blue mask: heavy lids that blink, gaze-able pupils with eye shine, brow wrinkles,
    under-eye bags, smile lines, nose lobe, rounded stacked lips with a jaw that opens, inner ears,
  - hands with curled two-joint fingers and a thumb, big blue feet with graded toes,
  - accessories from the Lofi art (hidden by default in-game): headset, red bandana, halo, LOFI jersey.
Objects (each inked separately in-game, outline width from the "outline" custom prop):
  Yeti_Body, Yeti_Fur, Yeti_FurTorso (hidden under the jersey), Yeti_Skin, Yeti_Mask, Yeti_Face, Yeti_Ink,
  Acc_Headset, Acc_Bandana, Acc_Halo, Acc_Jersey ("accessory" custom prop).
Clips: idle walk run jump wave cheer dance sit throw board talk.

Run:  blender -b --factory-startup --python build_yeti.py -- --out <dir>
"""
import os
import sys
import math
import random

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import ftlib as ft  # noqa: E402
from ftlib import Vector, Matrix, Euler, TAU, UP, DOWN, w_rigid, w_chain  # noqa: E402

OUT = os.path.abspath(ft.arg("--out", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "out")))
os.makedirs(OUT, exist_ok=True)
rng = random.Random(11)

ft.reset_scene(30)
MATS = ft.make_materials(["Fur", "Skin", "SkinLight", "EyeWhite", "Ink", "Jersey", "Snow", "Red",
                          "EmitWarm", "EmitCyan", "EmitWhite"])

LIMB_BONES = []
for _S in ("L", "R"):
    LIMB_BONES += [f"upper_arm_{_S}", f"forearm_{_S}", f"hand_{_S}", f"thigh_{_S}", f"shin_{_S}", f"foot_{_S}"]
BONE_NAMES = ["root", "hips", "chest", "neck", "head", "jaw", "eye_L", "eye_R", "lid_L", "lid_R"] + LIMB_BONES


def mk():
    return ft.Builder(MATS, BONE_NAMES)


B, TF, TT, S, M, Fc, K = mk(), mk(), mk(), mk(), mk(), mk(), mk()
HEADSET, BANDANA, HALO, JERSEY = mk(), mk(), mk(), mk()

HOOD_C, HOOD_R = (0, -0.035, 1.52), (0.34, 0.31, 0.33)
MASK_C, MASK_R = (0, -0.295, 1.50), (0.185, 0.09, 0.24)
wh = w_rigid("head")


def sgn(side):
    return 1 if side == "L" else -1


# ---------------------------------------------------------------- sculpting helpers (deform the unit sphere)
def torso_shape(co):
    x, y, z = co.x, co.y, co.z
    x *= 1.0 + 0.07 * z  # broader shoulders, a hint of waist
    if y > 0:
        y *= 1.0 + 0.22 * max(0.0, z)  # hunched upper back
    return Vector((x, y, z))


def hood_shape(co):
    x, y, z = co.x, co.y, co.z
    if y > 0:
        z *= 1.0 + 0.05 * y  # fuller at the back of the head
    return Vector((x, y, z))


def mask_shape(co):
    x, y, z = co.x, co.y, co.z
    r = (abs(x) ** 2.6 + abs(z) ** 2.6) ** (1 / 2.6)
    k = math.hypot(x, z) / r if r > 1e-6 else 1.0
    x, z = x * k, z * k  # rounded-rectangle face like the art
    x *= 1.0 + 0.10 * max(0.0, -z)  # slightly wider jaw
    return Vector((x, y, z))


# ---------------------------------------------------------------- fur body
w_torso = w_chain(["hips", "chest"], [(0, 0, 1.00)], UP, 0.16)
w_neck = w_chain(["chest", "neck", "head"], [(0, 0, 1.38), (0, 0, 1.48)], UP, 0.05)
B.sphere((0, 0, 0.93), (0.36, 0.27, 0.23), "Fur", w_rigid("hips"), segs=16, rings=10)
B.sphere((0, 0, 1.20), (0.43, 0.30, 0.40), "Fur", w_torso, segs=18, rings=12, deform=torso_shape)
B.sphere((0, 0, 1.46), (0.24, 0.22, 0.14), "Fur", w_neck, segs=12, rings=8)
B.sphere(HOOD_C, HOOD_R, "Fur", wh, segs=22, rings=14, deform=hood_shape)

LIMBS = {}
for sx, SD in ((1, "L"), (-1, "R")):
    shoulder, elbow, wrist = (0.42 * sx, 0, 1.34), (0.50 * sx, 0, 0.98), (0.53 * sx, -0.06, 0.68)
    hip, knee, ankle = (0.16 * sx, 0, 0.88), (0.17 * sx, 0, 0.50), (0.17 * sx, 0, 0.14)
    wa = w_chain([f"upper_arm_{SD}", f"forearm_{SD}", f"hand_{SD}"], [elbow, wrist], DOWN, 0.09)
    wl = w_chain([f"thigh_{SD}", f"shin_{SD}", f"foot_{SD}"], [knee, ankle], DOWN, 0.08)
    B.tube(shoulder, elbow, 0.155, 0.14, "Fur", wa, sides=12)
    B.tube(elbow, wrist, 0.14, 0.125, "Fur", wa, sides=12)
    B.tube(hip, knee, 0.18, 0.155, "Fur", wl, sides=12)
    B.tube(knee, ankle, 0.155, 0.13, "Fur", wl, sides=12)
    LIMBS[SD] = dict(shoulder=shoulder, elbow=elbow, wrist=wrist, hip=hip, knee=knee, ankle=ankle,
                     arm={f"upper_arm_{SD}", f"forearm_{SD}", f"hand_{SD}"},
                     leg={f"thigh_{SD}", f"shin_{SD}", f"foot_{SD}"})

body = B.finish("Yeti_Body", smooth_shading=True)
probe = ft.Probe(body)


# ---------------------------------------------------------------- skin: hands, feet, ears
def hand(sx, SD):
    wd = w_rigid(f"hand_{SD}")
    W0 = Vector((0.53 * sx, -0.075, 0.655))
    d = Vector((0, -0.18, -1)).normalized()  # fingers point down, a little forward
    n = Vector((-sx, 0, 0))  # palm faces the body
    fwd = (Vector((0, -1, 0)) - d * Vector((0, -1, 0)).dot(d)).normalized()  # thumb side
    R = Matrix((n.cross(d).normalized(), n, d)).transposed()

    def H(u, v, w):
        return W0 + fwd * u + n * v + d * w

    S.sphere(W0, (0.075, 0.042, 0.088), "Skin", wd, segs=12, rings=8, rot=R)  # palm
    for k, (u, ln) in enumerate(((0.050, 0.085), (0.017, 0.100), (-0.017, 0.095), (-0.050, 0.076))):
        r = 0.021 - 0.0015 * k
        b0, b1, b2 = H(u, 0.004, 0.060), H(u, 0.014, 0.060 + ln * 0.55), H(u, 0.040, 0.060 + ln * 0.98)
        S.cone(b0, b1, r, r * 0.92, "Skin", wd, sides=7, cap=False)
        S.sphere(b1, (r * 0.93,) * 3, "Skin", wd, segs=7, rings=5)
        S.cone(b1, b2, r * 0.92, r * 0.80, "Skin", wd, sides=7, cap=False)
        S.sphere(b2, (r * 0.80,) * 3, "Skin", wd, segs=7, rings=5)
    t0, t1, t2 = H(0.062, 0.022, -0.010), H(0.090, 0.046, 0.045), H(0.084, 0.064, 0.088)  # thumb
    S.cone(t0, t1, 0.026, 0.022, "Skin", wd, sides=7, cap=False)
    S.sphere(t1, (0.022,) * 3, "Skin", wd, segs=7, rings=5)
    S.cone(t1, t2, 0.022, 0.018, "Skin", wd, sides=7, cap=False)
    S.sphere(t2, (0.018,) * 3, "Skin", wd, segs=7, rings=5)


def foot(sx, SD):
    wf = w_rigid(f"foot_{SD}")
    fx = 0.17 * sx
    S.sphere((fx, -0.09, 0.080), (0.115, 0.22, 0.085), "Skin", wf, segs=12, rings=7)
    for k, r in ((-1.5, 0.045), (-0.5, 0.041), (0.5, 0.038), (1.5, 0.034)):  # big toe on the inside
        S.sphere((fx + sx * k * 0.060, -0.305, 0.066), (r, r * 1.1, r), "Skin", wf, segs=8, rings=5)


for sx, SD in ((1, "L"), (-1, "R")):
    hand(sx, SD)
    foot(sx, SD)
    S.sphere((0.345 * sx, 0.005, 1.52), (0.040, 0.095, 0.095), "Skin", wh, segs=10, rings=7)  # ear
    S.sphere((0.367 * sx, 0.005, 1.52), (0.022, 0.062, 0.062), "SkinLight", wh, segs=10, rings=6)  # inner ear

# ---------------------------------------------------------------- mask (its own mesh: inked rim) + face details
M.sphere(MASK_C, MASK_R, "Skin", wh, segs=20, rings=14, deform=mask_shape)
mask = M.finish("Yeti_Mask", smooth_shading=True)
mp = ft.Probe(mask)


def mask_y(x, z):
    loc, _n = mp.cast((x, -3.0, z), (0, 1, 0))
    return loc.y if loc is not None else MASK_C[1] - MASK_R[1]


def on_mask(x, z, off=0.0):
    return Vector((x, mask_y(x, z) - off, z))


EZ = 1.552
NOSE_Z, UP_LIP_Z, LO_LIP_Z, MOUTH_Z = 1.455, 1.385, 1.322, 1.356
EYES = {}
for sx, SD in ((1, "L"), (-1, "R")):
    ex = 0.088 * sx
    c = Vector((ex, mask_y(ex, EZ) + 0.044, EZ))  # eyeball sits deep; ~2 cm shows in front of the mask
    EYES[SD] = c
    we, wl = w_rigid(f"eye_{SD}"), w_rigid(f"lid_{SD}")
    Fc.sphere(c, (0.062, 0.066, 0.066), "EyeWhite", wh, segs=16, rings=12)
    pd = Vector((0.33, -1.0, -0.13)).normalized()  # side-eye like the art
    pc = c + pd * 0.062
    Fc.sphere(pc, (0.034, 0.016, 0.040), "Ink", we, segs=10, rings=7)  # pupil (follows the eye bone)
    Fc.sphere(pc + Vector((-0.012, -0.016, 0.016)), (0.009, 0.006, 0.010), "EmitWhite", we, segs=6, rings=4)  # shine
    tilt = Euler((0, sx * math.radians(8), 0)).to_matrix()
    lc = c + Vector((0, 0, 0.002))
    Fc.sphere(lc, (0.071, 0.074, 0.074), "Skin", wl, segs=16, rings=12, keep=lambda co: co.z >= 0.12, rot=tilt)
    zc, rr = 0.12 * 0.074, math.sqrt(1 - 0.12 ** 2)
    lid = [lc + tilt @ Vector((0.071 * rr * math.cos(math.pi * (0.15 + 0.7 * i / 12)),
                               -(0.074 * rr * math.sin(math.pi * (0.15 + 0.7 * i / 12))) - 0.003, zc))
           for i in range(13)]
    K.polytube(lid, 0.0045, "Ink", wl, sides=3, taper=True)  # lid edge (blinks with the lid)
    bag = [on_mask(ex + 0.060 * math.cos(math.radians(205 + 130 * i / 10)),
                   EZ + 0.082 * math.sin(math.radians(205 + 130 * i / 10)), 0.004) for i in range(11)]
    K.polytube(bag, 0.0030, "Ink", wh, sides=3, taper=True)  # tired under-eye bag
    for vr, a0, a1, xr in ((0.098, 28, 152, 0.080), (0.116, 40, 140, 0.072), (0.134, 55, 125, 0.060)):
        arc = [on_mask(ex + xr * math.cos(math.radians(a0 + (a1 - a0) * i / 10)),
                       EZ + vr * math.sin(math.radians(a0 + (a1 - a0) * i / 10)) * 0.9, 0.004) for i in range(11)]
        K.polytube(arc, 0.0032, "Ink", wh, sides=3, taper=True)  # brow wrinkles
    ear = [Vector((0.345 * sx + 0.0405 * sx, 0.005 + 0.055 * math.cos(math.radians(115 + 130 * i / 8)),
                   1.52 + 0.055 * math.sin(math.radians(115 + 130 * i / 8)))) for i in range(9)]
    K.polytube(ear, 0.0032, "Ink", wh, sides=3, facing=(sx, 0, 0), taper=True)  # ear "C"

ny = mask_y(0, NOSE_Z)
Fc.sphere((0, ny, NOSE_Z), (0.046, 0.038, 0.037), "SkinLight", wh, segs=12, rings=8)  # nose lobe
for sx in (1, -1):
    Fc.sphere((sx * 0.019, ny - 0.037, NOSE_Z - 0.008), (0.0085, 0.0085, 0.0085), "Ink", wh, segs=6, rings=4)
    smile = [on_mask(sx * (0.054 + 0.070 * t + 0.012 * math.sin(math.pi * t)), NOSE_Z - 0.012 - 0.072 * t, 0.004)
             for t in [i / 10 for i in range(11)]]
    K.polytube(smile, 0.0032, "Ink", wh, sides=3, taper=True)  # smile lines


def lip(z, half, r, w):
    xs = [-half + 2 * half * i / 14 for i in range(15)]
    pts = [Vector((x, mask_y(x, z) - 0.6 * r, z - 0.010 * (x / half) ** 2)) for x in xs]
    Fc.polytube(pts, r, "SkinLight", w, sides=10, profile=lambda s: 0.72 + 0.28 * math.sin(math.pi * s) ** 0.5)
    for p in (pts[0], pts[-1]):
        Fc.sphere(p, (r * 0.72,) * 3, "SkinLight", w, segs=8, rings=6)


lip(UP_LIP_Z, 0.105, 0.029, wh)
lip(LO_LIP_Z, 0.095, 0.034, w_rigid("jaw"))  # lower lip opens with the jaw
Fc.sphere((0, mask_y(0, MOUTH_Z) - 0.004, MOUTH_Z), (0.088, 0.018, 0.026), "Ink", wh, segs=12, rings=6)  # mouth
mouth = [Vector((x, mask_y(x, MOUTH_Z) - 0.017, MOUTH_Z - 0.9 * x * x - 0.004))
         for x in [(-0.118 + 0.236 * i / 12) for i in range(13)]]
Fc.polytube(mouth, 0.0042, "Ink", wh, sides=4, taper=True)


# ---------------------------------------------------------------- fur teeth: only where the art has a serrated edge
def tooth(T, loc, nor, flow, L, W, thick=0.014, flare=0.30):
    n = Vector(nor).normalized()
    f = flow - n * flow.dot(n)
    if f.length < 1e-4:
        return
    f.normalize()
    T.tuft(Vector(loc) + n * 0.004, n, f + n * flare, L, W, thick, "Fur", probe.weights, sink=0.012, side=f.cross(n))


def ring_on_axis(T, A, Bp, t, count, flow, lens, widths, allow, flare=0.30, wave=0.02, skip=0.12):
    """A wavy, irregular ring of teeth round a limb/torso axis (some skipped, sizes varied) like a fur edge."""
    A, Bp = Vector(A), Vector(Bp)
    ax = (Bp - A).normalized()
    ref = Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))
    U = ax.cross(ref).normalized()
    V = ax.cross(U).normalized()
    c = A + (Bp - A) * t
    off, ph2 = rng.random() * TAU, rng.random() * TAU
    for k in range(count):
        if rng.random() < skip:
            continue
        a = off + TAU * (k + rng.uniform(-0.2, 0.2)) / count
        rad = U * math.cos(a) + V * math.sin(a)
        loc, nor = probe.cast(c + ax * (wave * math.sin(3 * a + ph2)) + rad * 1.3, -rad)
        if loc is None or probe.dominant(loc) not in allow:
            continue
        tooth(T, loc, nor, ax if flow is None else flow, rng.uniform(*lens) * rng.uniform(0.7, 1.3),
              rng.uniform(*widths) * rng.uniform(0.8, 1.2), 0.014, flare)


def edge_line(T, A, Bp, dirs, n, lens, widths, allow):
    """Small teeth in a vertical line along a silhouette so that view gets a jagged edge."""
    A, Bp = Vector(A), Vector(Bp)
    ax = (Bp - A).normalized()
    for d0 in dirs:
        for i in range(n):
            t = 0.05 + 0.90 * (i + rng.uniform(0.0, 0.7)) / n
            d = (d0 + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0))).normalized()
            loc, nor = probe.cast(A + (Bp - A) * t + d * 1.3, -d)
            if loc is None or probe.dominant(loc) not in allow:
                continue
            tooth(T, loc, nor, ax, rng.uniform(*lens), rng.uniform(*widths), 0.012, 0.35)


ARMS = {"upper_arm_L", "upper_arm_R"}
# shoulder mantle: long shaggy fur round shoulders and upper back (the hood blocks the front, so it stays clear)
ring_on_axis(TF, (0, 0, 1.47), (0, 0, 0.47), 0.0, 28, DOWN, (0.09, 0.15), (0.06, 0.09), {"chest", "neck"} | ARMS,
             flare=0.38, wave=0.03, skip=0.05)
ring_on_axis(TF, (0, 0, 1.36), (0, 0, 0.36), 0.0, 24, DOWN, (0.07, 0.12), (0.055, 0.085), {"chest"} | ARMS,
             flare=0.32, wave=0.03, skip=0.25)
# torso rows (a separate mesh so the jersey can hide them)
for z, cnt, lens, widths, wave in ((1.08, 22, (0.05, 0.09), (0.05, 0.08), 0.03),
                                   (0.90, 22, (0.06, 0.10), (0.055, 0.085), 0.03),
                                   (0.78, 26, (0.09, 0.15), (0.06, 0.09), 0.02)):
    ring_on_axis(TT, (0, 0, z), (0, 0, z - 1.0), 0.0, cnt, DOWN, lens, widths, {"hips", "chest"}, wave=wave)
edge_line(TT, (0, 0, 1.40), (0, 0, 0.80), [Vector((0, 1, 0))], 9, (0.04, 0.075), (0.035, 0.055), {"hips", "chest"})
for SD, sx in (("L", 1), ("R", -1)):
    Lm = LIMBS[SD]
    ring_on_axis(TF, Lm["shoulder"], Lm["elbow"], 0.50, 10, None, (0.045, 0.085), (0.045, 0.068), Lm["arm"], skip=0.35)
    ring_on_axis(TF, Lm["elbow"], Lm["wrist"], 0.96, 12, None, (0.08, 0.13), (0.045, 0.07), Lm["arm"], wave=0.015)
    ring_on_axis(TF, Lm["hip"], Lm["knee"], 0.55, 10, None, (0.045, 0.085), (0.05, 0.075), Lm["leg"], skip=0.35)
    ring_on_axis(TF, Lm["knee"], Lm["ankle"], 0.96, 12, None, (0.08, 0.13), (0.05, 0.075), Lm["leg"], wave=0.015)
    edge_line(TF, Lm["shoulder"], Lm["wrist"], [Vector((sx, 0, 0))], 7, (0.04, 0.07), (0.032, 0.05), Lm["arm"])
    edge_line(TF, Lm["hip"], Lm["ankle"], [Vector((sx, 0, 0))], 7, (0.04, 0.07), (0.035, 0.055), Lm["leg"])
    for k in range(3):  # elbow tufts poking backwards
        e = Vector(Lm["elbow"]) + Vector((rng.uniform(-0.04, 0.04), 0, rng.uniform(-0.04, 0.03)))
        loc, nor = probe.cast(e + Vector((0, 1.3, 0)), Vector((0, -1, 0)))
        if loc is not None and probe.dominant(loc) in Lm["arm"]:
            tooth(TF, loc, nor, Vector((0, 0.7, -1)), rng.uniform(0.10, 0.15), rng.uniform(0.05, 0.07), 0.014, 0.55)

# hood: two rings framing the mask, rows round the back (longer up top), crown tufts sweeping back
Fv = Vector((0, -0.99, -0.12)).normalized()
Uv = Vector((1, 0, 0))
Vv = Fv.cross(Uv).normalized()
HC = Vector(HOOD_C)
for extra, lens, widths, cnt in ((0.0, (0.05, 0.09), (0.045, 0.07), 26), (0.20, (0.08, 0.13), (0.055, 0.085), 26)):
    off = rng.random() * TAU
    for k in range(cnt):
        a = off + TAU * (k + rng.uniform(-0.2, 0.2)) / cnt
        rd = Uv * math.cos(a) + Vv * math.sin(a)
        alpha = 0.66 + extra + 0.26 * max(0.0, math.sin(a)) + 0.18 * max(0.0, -math.sin(a))
        nn = Fv * math.cos(alpha) + rd * math.sin(alpha)
        loc, nor = probe.cast(HC + nn * 1.3, -nn)
        if loc is None or probe.dominant(loc) != "head":
            continue
        away = -Fv * math.sin(alpha) + rd * math.cos(alpha)
        tooth(TF, loc, nor, away, rng.uniform(*lens), rng.uniform(*widths), 0.014, 0.35)
for z, cnt, lens in ((1.36, 22, (0.07, 0.12)), (1.48, 22, (0.08, 0.13)), (1.60, 22, (0.09, 0.15)),
                     (1.72, 20, (0.09, 0.15)), (1.82, 12, (0.07, 0.12))):
    off = rng.random() * TAU
    for k in range(cnt):
        a = off + TAU * (k + rng.uniform(-0.2, 0.2)) / cnt
        rad = Vector((math.cos(a), math.sin(a), 0))
        if rad.y < -0.15:
            continue
        loc, nor = probe.cast(Vector((0, 0, z)) + rad * 1.3, -rad)
        if loc is None or probe.dominant(loc) not in {"head", "neck"}:
            continue
        tooth(TF, loc, nor, DOWN + Vector((0, 0.5, 0)), rng.uniform(*lens), rng.uniform(0.05, 0.08), 0.014, 0.38)
for _ in range(8):
    p = Vector((rng.uniform(-0.13, 0.13), rng.uniform(-0.02, 0.14), 3.0))
    loc, nor = probe.cast(p, Vector((0, 0, -1)))
    if loc is not None:
        tooth(TF, loc, nor, Vector((0, 1, -0.2)), rng.uniform(0.07, 0.11), rng.uniform(0.05, 0.075), 0.014, 0.45)


# ---------------------------------------------------------------- tapered ink crease lines along the fur
def crease(fn, n=16, r=0.0045):
    pts = []
    for i in range(n):
        origin, direction = fn(i / (n - 1))
        loc, nor = probe.cast(origin, direction)
        if loc is not None:
            pts.append(Vector(loc) + Vector(nor).normalized() * 0.003)
    if len(pts) >= 3:
        K.polytube(pts, r, "Ink", probe.weights, sides=3, taper=True)


crease(lambda t: (Vector((0.10 + 0.016 * math.sin(t * 15), 1.3, 1.40 - 0.46 * t)), Vector((0, -1, 0))), 18)
crease(lambda t: (Vector((1.3, 0.05 + 0.010 * math.sin(t * 14), 1.26 - 0.30 * t)), Vector((-1, 0, 0))), 14)
crease(lambda t: (Vector((-1.3, 0.05 + 0.010 * math.sin(t * 14), 1.26 - 0.30 * t)), Vector((1, 0, 0))), 14)


# ---------------------------------------------------------------- accessories (from the Lofi art)
def hood_point(direction, off):
    d = Vector(direction).normalized()
    loc, nor = probe.cast(HC + d * 1.3, -d)
    return (Vector(loc) + Vector(nor).normalized() * off) if loc is not None else None


# headset: dark cups over the ears with glowing cyan rings, band over the hood, mic boom with a glowing tip
for sx in (1, -1):
    ec = Vector((0.345 * sx, 0.005, 1.52))
    HEADSET.cone(ec + Vector((0.020 * sx, 0, 0)), ec + Vector((0.078 * sx, 0, 0)), 0.104, 0.096, "Ink", wh, sides=20)
    ring = [ec + Vector((0.080 * sx, 0.076 * math.cos(TAU * i / 24), 0.076 * math.sin(TAU * i / 24))) for i in range(25)]
    HEADSET.polytube(ring, 0.010, "EmitCyan", wh, sides=6, facing=(sx, 0, 0))
band = [p for p in (hood_point((math.cos(math.pi * (0.06 + 0.88 * i / 16)), 0.0, math.sin(math.pi * (0.06 + 0.88 * i / 16))), 0.035)
                    for i in range(17)) if p is not None]
HEADSET.polytube(band, 0.024, "Ink", wh, sides=8, facing=(0, 1, 0))
boom = [Vector((0.40, -0.07, 1.46)), Vector((0.36, -0.24, 1.41)), Vector((0.27, -0.37, 1.38)), Vector((0.17, -0.41, 1.375))]
HEADSET.polytube(boom, 0.008, "Ink", wh, sides=6)
HEADSET.sphere((0.155, -0.415, 1.375), (0.022, 0.022, 0.022), "EmitCyan", wh, segs=8, rings=6)

# red bandana round the hood (higher at the front), knot tails at the back, little white emblem
bpts = []
for i in range(41):
    a = TAU * i / 40
    rad = Vector((math.cos(a), math.sin(a), 0))
    z = 1.735 - 0.035 * rad.y
    loc, nor = probe.cast(Vector((0, HOOD_C[1], z)) + rad * 1.3, -rad)
    if loc is not None:
        bpts.append(Vector(loc) + Vector(nor).normalized() * 0.016)
BANDANA.polytube(bpts, 0.030, "Red", wh, sides=8, facing=(0, 0, 1))
back = max(bpts, key=lambda p: p.y)
for sx in (1, -1):
    BANDANA.polytube([back, back + Vector((sx * 0.03, 0.07, -0.05)), back + Vector((sx * 0.07, 0.11, -0.14))],
                     0.022, "Red", wh, sides=7, profile=lambda s: 1.0 - 0.5 * s)
front = min(bpts, key=lambda p: p.y)
BANDANA.sphere(front + Vector((0, -0.022, 0)), (0.030, 0.012, 0.030), "Snow", wh, segs=10, rings=6)

# halo: glowing ring floating above the head
hc, ht = Vector((0, -0.02, 2.02)), Euler((math.radians(10), 0, 0)).to_matrix()
HALO.polytube([hc + ht @ Vector((0.20 * math.cos(TAU * i / 32), 0.20 * math.sin(TAU * i / 32), 0)) for i in range(33)],
              0.020, "EmitWarm", wh, sides=8, facing=(0, 0, 1))

# LOFI jersey: a tank top cut from an inflated copy of the torso shape (clean hem, scooped neck, arm holes),
# white hem trim and the LOFI print laid onto the chest.
J_C, J_R = Vector((0, 0, 1.20)), (0.43 + 0.035, 0.30 + 0.035, 0.40 + 0.035)
J_HEM, J_TOP = -0.78, 0.62


def jersey_keep(co):
    if co.z < J_HEM or co.z > J_TOP - (0.18 if co.y < 0 else 0.0):  # lower scoop at the front
        return False
    return not (abs(co.x) > 0.70 and co.z > -0.05)  # arm holes


# torso-only weights: raising the arms must not drag the jersey's arm holes along with them
JERSEY.sphere(J_C, J_R, "Jersey", w_torso, segs=40, rings=28, keep=jersey_keep, deform=torso_shape)
H_C, H_R, H_HEM = Vector((0, 0, 0.93)), (0.36 + 0.035, 0.27 + 0.035, 0.23 + 0.035), -0.45
JERSEY.sphere(H_C, H_R, "Jersey", w_torso, segs=40, rings=20, keep=lambda co: co.z >= H_HEM)  # covers the hips
hz = math.sqrt(1 - H_HEM ** 2)
hem = [H_C + Vector((H_R[0] * hz * math.cos(TAU * i / 40), H_R[1] * hz * math.sin(TAU * i / 40), H_R[2] * H_HEM))
       for i in range(41)]
JERSEY.polytube(hem, 0.014, "Snow", w_torso, sides=6, facing=(0, 0, 1))
txt = ft.text_mesh("LOFI", size=0.15, extrude=0.007)


def on_jersey(co):
    X, Z = co.x, 1.08 + co.y  # on the belly, clear of the chin
    uz = (Z - J_C.z) / J_R[2]
    ux = X / (J_R[0] * (1 + 0.07 * uz))
    y0 = -J_R[1] * math.sqrt(max(0.0, 1 - ux * ux - uz * uz))
    return Vector((X, y0 - 0.004 - (co.z + 0.007), Z))


JERSEY.add_mesh(txt, on_jersey, "Snow", w_torso)

# ---------------------------------------------------------------- finish objects
fur = TF.finish("Yeti_Fur", smooth_shading=False)
fur_torso = TT.finish("Yeti_FurTorso", smooth_shading=False)
skin = S.finish("Yeti_Skin", smooth_shading=True)
face = Fc.finish("Yeti_Face", smooth_shading=True)
ink = K.finish("Yeti_Ink", smooth_shading=True)
headset = HEADSET.finish("Acc_Headset", smooth_shading=True)
bandana = BANDANA.finish("Acc_Bandana", smooth_shading=True)
halo = HALO.finish("Acc_Halo", smooth_shading=True)
jersey = JERSEY.finish("Acc_Jersey", smooth_shading=True)
for obj, th in ((body, 0.012), (fur, 0.0045), (fur_torso, 0.0045), (skin, 0.010), (mask, 0.009), (face, 0.005),
                (ink, 0.0), (headset, 0.008), (bandana, 0.007), (halo, 0.0), (jersey, 0.009)):
    obj["outline"] = th
    # per-vertex ink width survives merging parts into one mesh (exported as the glTF attribute _outline)
    attr = obj.data.attributes.new("_outline", "FLOAT", "POINT")
    attr.data.foreach_set("value", [th] * len(obj.data.vertices))
for obj, tag in ((headset, "headset"), (bandana, "bandana"), (halo, "halo"), (jersey, "jersey")):
    obj["accessory"] = tag


def join(name, objs):
    """Merge meshes (materials, vertex groups and _outline carry over) so the game draws far fewer primitives."""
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


main = join("Yeti_Main", [body, skin, mask, face])  # always drawn
detail = join("Yeti_Detail", [fur, ink])  # fur teeth + ink creases: dropped at a distance

# ---------------------------------------------------------------- rig
EL, ER = EYES["L"], EYES["R"]
BONES = [
    ("root", (0, 0, 0.00), (0, 0, 0.15), None),
    ("hips", (0, 0, 0.88), (0, 0, 1.00), "root"),
    ("chest", (0, 0, 1.00), (0, 0, 1.38), "hips"),
    ("neck", (0, 0, 1.38), (0, 0, 1.48), "chest"),
    ("head", (0, 0, 1.48), (0, 0, 1.85), "neck"),
    ("jaw", (0, -0.22, 1.37), (0, -0.30, 1.32), "head"),
    ("eye_L", tuple(EL), tuple(EL + Vector((0, -0.05, 0))), "head"),
    ("eye_R", tuple(ER), tuple(ER + Vector((0, -0.05, 0))), "head"),
    ("lid_L", tuple(EL), tuple(EL + Vector((0, 0, 0.05))), "head"),
    ("lid_R", tuple(ER), tuple(ER + Vector((0, 0, 0.05))), "head"),
]
for _sx, _S in ((1, "L"), (-1, "R")):
    BONES += [
        (f"upper_arm_{_S}", (0.42 * _sx, 0, 1.34), (0.50 * _sx, 0, 0.98), "chest"),
        (f"forearm_{_S}", (0.50 * _sx, 0, 0.98), (0.53 * _sx, -0.06, 0.68), f"upper_arm_{_S}"),
        (f"hand_{_S}", (0.53 * _sx, -0.06, 0.68), (0.53 * _sx, -0.10, 0.48), f"forearm_{_S}"),
        (f"thigh_{_S}", (0.16 * _sx, 0, 0.88), (0.17 * _sx, 0, 0.50), "hips"),
        (f"shin_{_S}", (0.17 * _sx, 0, 0.50), (0.17 * _sx, 0, 0.14), f"thigh_{_S}"),
        (f"foot_{_S}", (0.17 * _sx, 0, 0.14), (0.17 * _sx, -0.22, 0.07), f"shin_{_S}"),
    ]
rig = ft.Rig(BONES, "YetiRig")
parts = [main, detail, fur_torso]
accs = [headset, bandana, halo, jersey]
rig.bind(*(parts + accs))


# ---------------------------------------------------------------- animation: additive poses + clips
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


def bump(t, at, w):
    return max(0.0, 1.0 - abs(t - at) / w)


def base(P, crouch=1.0):
    """The yeti stance: pelvis tipped, chest leaning in, head up, soft knees, arms hanging just in front."""
    P.rot("hips", rx=4)
    P.move("hips", z=-0.02 * crouch)
    P.rot("chest", rx=8)
    P.rot("head", rx=-10)
    for side in ("L", "R"):
        P.rot(f"upper_arm_{side}", rx=-7, ry=-sgn(side) * 4)
        P.rot(f"forearm_{side}", rx=-10)
        P.rot(f"hand_{side}", rx=4)
        P.rot(f"thigh_{side}", rx=-6 * crouch)
        P.rot(f"shin_{side}", rx=11 * crouch)
        P.rot(f"foot_{side}", rx=-5 * crouch)


def lids(P, amount):
    P.rot("lid_L", rx=60 * amount)
    P.rot("lid_R", rx=60 * amount)


def blink(P, t, at, w=0.045):
    lids(P, bump(t, at, w) ** 0.6)


def look(P, yaw=0.0, pitch=0.0):
    for side in ("L", "R"):
        P.rot(f"eye_{side}", rx=pitch, rz=yaw)


def clip_idle(t):
    P = Pose()
    base(P)
    s = math.sin(t * TAU)
    P.move("hips", z=0.010 * s)
    P.rot("chest", rx=1.5 * s)
    P.rot("head", rx=-1.0 * s, rz=2.5 * math.sin(t * TAU + 1.0))
    for side in ("L", "R"):
        P.rot(f"upper_arm_{side}", rx=2.0 * s)
    look(P, keys(t, [(0, 6), (0.30, 6), (0.36, -7), (0.62, -7), (0.68, 6), (1, 6)]), 0)
    blink(P, t, 0.82)
    P.apply()


def gait(P, t, leg=30.0, knee=40.0, arms=24.0, elbow=25.0, bob=0.03, lean=3.0, twist=6.0):
    p = t * TAU
    P.move("hips", z=bob * abs(math.cos(p)) - bob * 0.5)
    P.rot("hips", rx=lean * 0.4, rz=twist * math.sin(p))
    P.rot("chest", rx=lean, rz=-twist * 1.3 * math.sin(p))
    P.rot("head", rx=-lean * 0.6, rz=twist * 0.5 * math.sin(p))
    for side in ("L", "R"):
        ph = p if side == "L" else p + math.pi
        th = -leg * math.sin(ph)
        sh = knee * max(0.0, math.cos(ph))
        e = elbow + 0.4 * elbow * math.sin(ph + 1.2)
        P.rot(f"thigh_{side}", rx=th)
        P.rot(f"shin_{side}", rx=sh)
        P.rot(f"foot_{side}", rx=-0.7 * (th + sh))
        P.rot(f"upper_arm_{side}", rx=arms * math.sin(ph), ry=-sgn(side) * 2)
        P.rot(f"forearm_{side}", rx=-e)
        P.rot(f"hand_{side}", rx=0.5 * e)


def clip_walk(t):
    P = Pose()
    base(P, 0.5)
    gait(P, t)
    look(P, 4, 0)
    blink(P, t, 0.55)
    P.apply()


def clip_run(t):
    P = Pose()
    base(P, 0.8)
    gait(P, t, leg=48.0, knee=85.0, arms=42.0, elbow=75.0, bob=0.07, lean=12.0, twist=9.0)
    P.rot("jaw", rx=8)
    P.apply()


def clip_jump(t):
    P = Pose()
    base(P, 0.5)
    crouch = keys(t, [(0, 0), (0.22, 1), (0.34, -0.3), (0.62, 0.4), (0.80, 1.0), (1.0, 0)])
    lift = keys(t, [(0, 0), (0.22, -0.10), (0.36, 0.10), (0.55, 0.16), (0.75, 0.02), (0.82, -0.08), (1.0, 0)])
    arms = keys(t, [(0, 0), (0.22, 45), (0.36, -150), (0.62, -120), (0.82, 30), (1.0, 0)])
    P.move("hips", z=lift)
    P.rot("chest", rx=18 * max(crouch, 0))
    P.rot("head", rx=-12 * max(crouch, 0))
    for side in ("L", "R"):
        P.rot(f"thigh_{side}", rx=-38 * crouch)
        P.rot(f"shin_{side}", rx=70 * crouch)
        P.rot(f"foot_{side}", rx=-32 * crouch)
        P.rot(f"upper_arm_{side}", rx=arms, ry=-sgn(side) * 35 * min(1.0, max(0.0, -arms) / 90))  # arms up in a V
        P.rot(f"forearm_{side}", rx=-25)
    P.rot("jaw", rx=12 * keys(t, [(0, 0), (0.4, 1), (0.7, 0)]))
    P.apply()


def clip_wave(t):
    P = Pose()
    base(P)
    w = math.sin(t * TAU * 2)
    P.rot("upper_arm_R", rx=-8, ry=96)  # elbow out at shoulder height
    P.rot("forearm_R", ry=64 + 24 * w)  # forearm up, waving side to side in the frontal plane
    P.rot("hand_R", ry=10 * w)
    P.rot("head", rz=-6, rx=-4)
    P.rot("chest", rz=-3)
    look(P, -8, -3)
    lids(P, 0.15)
    blink(P, t, 0.70)
    P.rot("jaw", rx=6)
    P.apply()


def clip_cheer(t):
    P = Pose()
    base(P, 0.4)
    s, b = math.sin(t * TAU * 2), abs(math.sin(t * TAU * 2))
    P.move("hips", z=0.05 * b)
    for side in ("L", "R"):
        P.rot(f"upper_arm_{side}", rx=-20, ry=-sgn(side) * (150 + 12 * s))
        P.rot(f"forearm_{side}", ry=-sgn(side) * (15 + 15 * s))
        P.rot(f"thigh_{side}", rx=-8 * b)
        P.rot(f"shin_{side}", rx=16 * b)
    P.rot("head", rx=-14)
    P.rot("chest", rx=-6)
    P.rot("jaw", rx=16 + 6 * s)
    lids(P, 0.35)
    P.apply()


def clip_dance(t):
    P = Pose()
    base(P, 0.6)
    p = t * TAU
    s, s2 = math.sin(p), math.sin(2 * p)
    P.move("hips", x=0.05 * s, z=-0.025 * abs(s2))
    P.rot("hips", rz=8 * s, ry=-4 * s)
    P.rot("chest", rz=-10 * s, ry=6 * s)
    P.rot("head", rx=6 * s2, rz=5 * s)
    for side in ("L", "R"):
        ph = s if side == "L" else -s
        P.rot(f"upper_arm_{side}", rx=-25 * ph - 10, ry=-sgn(side) * 18)
        P.rot(f"forearm_{side}", rx=-70)
        P.rot(f"thigh_{side}", rx=-10 - 8 * max(0.0, s2))
        P.rot(f"shin_{side}", rx=18 + 16 * max(0.0, s2))
    lids(P, 0.55)
    P.rot("jaw", rx=3)
    P.apply()


def clip_sit(t):
    P = Pose()
    P.move("hips", z=-0.37)
    P.rot("chest", rx=14)
    P.rot("head", rx=-4)
    s = math.sin(t * TAU * 6)
    for side in ("L", "R"):
        tap = s if side == "L" else -s
        P.rot(f"thigh_{side}", rx=-86, ry=-sgn(side) * 6)
        P.rot(f"shin_{side}", rx=86)
        P.rot(f"upper_arm_{side}", rx=-38, ry=sgn(side) * 6)
        P.rot(f"forearm_{side}", rx=-50 + 4 * tap)
        P.rot(f"hand_{side}", rx=30 + 6 * tap)
    look(P, 10, 12)
    lids(P, 0.2)
    blink(P, t, 0.45)
    P.apply()


def clip_throw(t):
    P = Pose()
    base(P, 0.7)
    wind = keys(t, [(0, 0), (0.35, 1), (0.55, -0.6), (0.8, -0.8), (1.0, 0)])
    P.rot("chest", rz=-24 * wind, rx=9 * max(0.0, -wind))
    P.rot("hips", rz=-10 * wind)
    P.rot("upper_arm_R", rx=(95 * wind if wind > 0 else 120 * wind), ry=30 * max(0.0, wind))
    P.rot("forearm_R", rx=-60 * max(0.0, wind) - 10)
    P.rot("upper_arm_L", rx=-50 * max(0.0, wind) + 20 * max(0.0, -wind), ry=-15)
    P.rot("thigh_L", rx=-22 * max(0.0, -wind))
    P.rot("shin_L", rx=10 * max(0.0, -wind))
    look(P, -4, -2)
    P.rot("jaw", rx=10 * max(0.0, -wind))
    P.apply()


def clip_board(t):
    """Snow Race ride: sideways on the board (regular stance, left foot toward the nose at +X). Knees bent and
    legs apart over the bindings, arms out for balance, chest and head turned left to look down the hill."""
    P = Pose()
    base(P, 0.0)
    s = math.sin(t * TAU)
    P.move("hips", z=-0.12 + 0.012 * s)
    P.rot("hips", rx=6, rz=6)
    P.rot("chest", rx=12, rz=16 + 3 * s)
    P.rot("neck", rz=14)
    P.rot("head", rx=-6, rz=28 + 2 * s)
    for side in ("L", "R"):
        g = sgn(side)
        P.rot(f"thigh_{side}", rx=-32, ry=-g * 19)
        P.rot(f"shin_{side}", rx=58)
        P.rot(f"foot_{side}", rx=-26, ry=g * 15)
    P.rot("upper_arm_L", ry=-sgn("L") * (66 + 5 * s), rx=-16)
    P.rot("forearm_L", rx=-12)
    P.rot("upper_arm_R", ry=-sgn("R") * (56 - 5 * s), rx=14)
    P.rot("forearm_R", rx=-26)
    look(P, 14, -2)
    lids(P, 0.12)
    P.apply()


def clip_grab(t):
    """Snow Race air trick: knees tucked to the chest, trailing hand grabbing the toe edge, leading arm thrown
    out, mouth open: pure joy."""
    P = Pose()
    base(P, 0.0)
    k = keys(t, [(0, 0.85), (0.5, 1.0), (1.0, 0.85)])
    P.move("hips", z=-0.04)
    P.rot("chest", rx=26 * k, rz=12)
    P.rot("neck", rz=10)
    P.rot("head", rx=-16, rz=26)
    for side in ("L", "R"):
        g = sgn(side)
        P.rot(f"thigh_{side}", rx=-64 * k, ry=-g * 15)
        P.rot(f"shin_{side}", rx=98 * k)
        P.rot(f"foot_{side}", rx=-32 * k, ry=g * 12)
    P.rot("upper_arm_R", rx=-62 * k, ry=-sgn("R") * 12)
    P.rot("forearm_R", rx=-34)
    P.rot("upper_arm_L", ry=-sgn("L") * 96, rx=-34)
    P.rot("forearm_L", rx=-8)
    look(P, 10, 4)
    lids(P, 0.0)
    P.rot("jaw", rx=12 * k)
    P.apply()


def clip_talk(t):
    P = Pose()
    base(P)
    P.rot("jaw", rx=14 * abs(math.sin(t * TAU * 3)) * (0.6 + 0.4 * math.sin(t * TAU)))
    P.rot("head", rz=3 * math.sin(t * TAU), rx=-2 * math.sin(t * TAU * 2))
    look(P, 3 * math.sin(t * TAU), 0)
    blink(P, t, 0.8)
    P.apply()


def clip_slide(t):
    """Runner slide under low arches: low crouch, leaning back, legs forward, arms swept back."""
    P = Pose()
    w = math.sin(t * TAU * 2)
    P.move("hips", z=-0.42)
    P.rot("hips", rx=-8)
    P.rot("chest", rx=-22 + 2 * w)
    P.rot("head", rx=14)
    for side in ("L", "R"):
        P.rot(f"thigh_{side}", rx=-72, ry=-sgn(side) * 8)
        P.rot(f"shin_{side}", rx=30)
        P.rot(f"foot_{side}", rx=-10)
        P.rot(f"upper_arm_{side}", rx=48, ry=-sgn(side) * 22)
        P.rot(f"forearm_{side}", rx=-15)
    look(P, 0, -8)
    P.rot("jaw", rx=10)
    P.apply()


def clip_hit(t):
    """Stumble after clipping an obstacle: fold forward, arms flail, then recover."""
    P = Pose()
    base(P, 0.8)
    k = keys(t, [(0, 0), (0.18, 1), (0.55, 0.6), (1.0, 0)])
    f = math.sin(t * TAU * 3) * k
    P.rot("chest", rx=26 * k, rz=8 * f)
    P.rot("head", rx=10 * k)
    P.move("hips", z=-0.08 * k)
    for side in ("L", "R"):
        P.rot(f"upper_arm_{side}", rx=-70 * k + 25 * f * sgn(side), ry=-sgn(side) * 35 * k)
        P.rot(f"forearm_{side}", rx=-30 * k)
        P.rot(f"thigh_{side}", rx=-20 * k)
        P.rot(f"shin_{side}", rx=30 * k)
    lids(P, 0.0)
    P.rot("jaw", rx=18 * k)
    P.apply()


for name, frames, fn in (("idle", 90, clip_idle), ("walk", 32, clip_walk), ("run", 20, clip_run),
                         ("jump", 30, clip_jump), ("wave", 40, clip_wave), ("cheer", 30, clip_cheer),
                         ("dance", 48, clip_dance), ("sit", 90, clip_sit), ("throw", 24, clip_throw),
                         ("board", 48, clip_board), ("talk", 24, clip_talk), ("slide", 24, clip_slide),
                         ("hit", 20, clip_hit), ("grab", 24, clip_grab)):
    rig.clip(name, frames, fn)
rig.obj.animation_data.action = bpy.data.actions["idle"]
bpy.context.scene.frame_set(1)

# ---------------------------------------------------------------- stats, save, export
counts = {o.name: ft.tri_count(o) for o in parts + accs}
core = sum(ft.tri_count(o) for o in parts)
print("[yeti] tris:", counts)
print(f"[yeti] character {core} tris (+ accessories {sum(ft.tri_count(o) for o in accs)})")
ft.save_blend(os.path.join(OUT, "yeti.blend"))
ft.export_glb([rig.obj] + parts + accs, os.path.join(OUT, "yeti.glb"), animations=True)
# crowd LOD: no fur teeth / ink lines (eyes, mouth, nostrils live in the main mesh so they stay)
ft.export_glb([rig.obj, main, fur_torso] + accs, os.path.join(OUT, "yeti_lod1.glb"), animations=True)

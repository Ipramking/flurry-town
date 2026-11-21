"""Snowboard prop for Snow Race (Blender, scripted like the yeti).

A twin-tip board with sidecut, rocker (nose and tail lifted), a sidewall with a glowing cyan edge stripe for the
night, a banded top sheet with a snowflake, and two bindings (base plate, highback, straps). Nose points to +X.
The yeti rides it sideways (regular stance: left foot toward the nose), bindings at x = +-0.27.

Run:
  blender -b --factory-startup --python art/scripts/build_board.py -- --out art/out
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from ftlib import Builder, arg, export_glb, make_materials, reset_scene, save_blend, tri_count  # noqa: E402

OUT = arg("--out", "art/out")
os.makedirs(OUT, exist_ok=True)

L = 1.46  # tip to tail
HALF = L / 2
T = 0.03  # deck thickness
STANCE = 0.27  # binding centres at x = +-STANCE


def half_width(x):
    """Sidecut (narrow waist) with round nose and tail."""
    w = 0.158 - 0.024 * (1 - (x / HALF) ** 2)
    r = 0.15  # radius of the rounded ends
    end = HALF - r
    if abs(x) > end:
        d = (abs(x) - end) / r
        w *= math.sqrt(max(0.0, 1 - d * d))
    return max(w, 0.012)


def rocker(x):
    """Nose and tail turn up past the bindings."""
    k = max(0.0, abs(x) - 0.43) / (HALF - 0.43)
    return 0.095 * k ** 1.8


def band(x):
    """Top sheet colours along the board."""
    a = abs(x)
    if a > 0.56:
        return "Cyan"
    if 0.5 < a <= 0.56:
        return "Gold"
    return "Jersey"


def build_deck(B):
    bm = B.bm
    # stations along the board, denser at the rounded ends
    n = 46
    xs = [HALF * math.sin((k / (n - 1) - 0.5) * math.pi) * 0.995 for k in range(n)]
    rows = []
    for x in xs:
        w = half_width(x)
        z = rocker(x)
        rows.append({
            "x": x,
            "top": (bm.verts.new((x, -w, z + T / 2)), bm.verts.new((x, w, z + T / 2))),
            "bot": (bm.verts.new((x, -w * 0.97, z - T / 2)), bm.verts.new((x, w * 0.97, z - T / 2))),
        })
    faces = []
    for a, b in zip(rows, rows[1:]):
        xm = (a["x"] + b["x"]) / 2
        # top sheet, base, both sidewalls
        f = bm.faces.new((a["top"][0], b["top"][0], b["top"][1], a["top"][1]))
        f.material_index = B.mi[band(xm)]
        f = bm.faces.new((a["bot"][1], b["bot"][1], b["bot"][0], a["bot"][0]))
        f.material_index = B.mi["Ink"]
        for s in (0, 1):
            q = (a["bot"][s], b["bot"][s], b["top"][s], a["top"][s]) if s == 0 else (a["top"][s], b["top"][s], b["bot"][s], a["bot"][s])
            f = bm.faces.new(q)
            f.material_index = B.mi["EmitCyan"]
            faces.append(f)
    # close the tips
    for r, flip in ((rows[0], True), (rows[-1], False)):
        q = (r["top"][0], r["top"][1], r["bot"][1], r["bot"][0])
        f = bm.faces.new(q if flip else tuple(reversed(q)))
        f.material_index = B.mi["EmitCyan"]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])


def build_flake(B):
    """A six-armed snowflake inlaid on the top sheet between the bindings."""
    z = T / 2 + 0.0015
    for k in range(6):
        a = k * math.pi / 3
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        p0 = Vector((0, 0, z))
        p1 = p0 + d * 0.085
        quad = [p0 + side * 0.008, p1 + side * 0.006, p1 - side * 0.006, p0 - side * 0.008]
        vs = [B.bm.verts.new(v) for v in quad]
        f = B.bm.faces.new(vs)
        f.material_index = B.mi["EyeWhite"]
        # little barbs
        for t in (0.55, 0.8):
            pb = p0 + d * (0.085 * t)
            for sg in (-1, 1):
                tip = pb + (d * 0.022 + side * 0.028 * sg)
                vs = [B.bm.verts.new(v) for v in (pb + side * 0.004 - d * 0.004, tip, pb - side * 0.004 + d * 0.004)]
                f = B.bm.faces.new(vs if sg > 0 else list(reversed(vs)))
                f.material_index = B.mi["EyeWhite"]


def build_binding(B, x):
    z0 = T / 2
    # base plate and disc
    B.box((x, 0, z0 + 0.012), (0.17, 0.2, 0.024), "RockDark")
    B.sphere((x, 0, z0 + 0.026), (0.07, 0.07, 0.008), "Gold", segs=16, rings=4)
    # highback on the heel side (+Y is the yeti's back: it faces -Y in Blender)
    hb = Matrix.Rotation(math.radians(-18), 3, "X")
    B.box((x, 0.1, z0 + 0.11), (0.15, 0.022, 0.19), "Orange", rot=hb)
    # two straps over the foot
    for dx in (-0.045, 0.05):
        pts = [Vector((x + dx, -0.095, z0 + 0.02)), Vector((x + dx, -0.07, z0 + 0.09)), Vector((x + dx, 0.0, z0 + 0.12)), Vector((x + dx, 0.07, z0 + 0.09)), Vector((x + dx, 0.095, z0 + 0.02))]
        B.polytube(pts, 0.014, "Cyan", sides=6, facing=(1, 0, 0))


def main():
    reset_scene()
    mats = make_materials(["Ink", "Jersey", "Cyan", "Gold", "EyeWhite", "RockDark", "Orange", "EmitCyan"])
    B = Builder(mats)
    build_deck(B)
    build_flake(B)
    for x in (-STANCE, STANCE):
        build_binding(B, x)
    board = B.finish("Snowboard", smooth_shading=False)
    board["outline"] = 0.01
    print(f"[board] {tri_count(board)} tris")
    save_blend(os.path.join(OUT, "snowboard.blend"))
    export_glb([board], os.path.join(OUT, "snowboard.glb"))


main()

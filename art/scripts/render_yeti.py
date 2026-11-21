"""
render_yeti.py - quick Workbench previews of the yeti (form check, not the final toon look).

Run:  blender -b --factory-startup --python render_yeti.py -- --blend yeti.blend --out <dir> [--mode views|idle|walk|run] [--engine WORKBENCH|EEVEE]
Writes <out>/sheet_<mode>.png (a contact sheet).
"""
import bpy
import math
import sys
import os
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


BLEND = os.path.abspath(arg("--blend"))
OUT = os.path.abspath(arg("--out"))
MODE = arg("--mode", "views")
ENGINE = arg("--engine", "WORKBENCH")
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=BLEND)
scene = bpy.context.scene
arm = bpy.data.objects["YetiRig"]

# world + look
world = bpy.data.worlds.new("W")
world.color = (0.035, 0.06, 0.13)
scene.world = world
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x = 480
scene.render.resolution_y = 660
scene.render.image_settings.file_format = "PNG"

if ENGINE == "WORKBENCH":
    scene.render.engine = "BLENDER_WORKBENCH"
    sh = scene.display.shading
    sh.light = "STUDIO"
    sh.color_type = "MATERIAL"
    sh.show_object_outline = True
    sh.object_outline_color = (0, 0, 0)
    scene.display.render_aa = "8"
else:
    eng = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
    scene.render.engine = next(e for e in eng if "EEVEE" in e)
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(-30))
    scene.collection.objects.link(sun)

cam_data = bpy.data.cameras.new("Cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 2.35
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
TARGET = Vector((0, 0, 1.0))


def shoot(pos, path):
    cam.location = Vector(pos)
    cam.rotation_euler = (TARGET - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def load_px(path):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    buf = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(buf)
    return buf.reshape(h, w, 4)


def save_sheet(arrs, cols, path):
    rows = (len(arrs) + cols - 1) // cols
    h, w, _ = arrs[0].shape
    sheet = np.zeros((rows * h, cols * w, 4), np.float32)
    sheet[..., 3] = 1.0
    for i, a in enumerate(arrs):
        r, c = divmod(i, cols)
        rr = rows - 1 - r  # image rows are stored bottom-up
        sheet[rr * h:(rr + 1) * h, c * w:(c + 1) * w] = a
    im = bpy.data.images.new("sheet", cols * w, rows * h, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(sheet.ravel())
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()


tmp = os.path.join(OUT, "_tmp")
os.makedirs(tmp, exist_ok=True)
shots = []

if MODE == "views":
    for name, pos in (("front", (0, -9, 0.93)), ("threeq", (-5.2, -7.0, 1.7)),
                      ("side", (9, 0, 0.93)), ("back", (0, 9, 0.93))):
        p = os.path.join(tmp, f"{name}.png")
        shoot(pos, p)
        shots.append(p)
    cols = 4
elif MODE == "face":
    cam_data.ortho_scale = 0.95
    TARGET = Vector((0, -0.2, 1.52))
    for name, pos in (("f", (0, -9, 1.52)), ("q", (-4.5, -7.2, 1.75)), ("s", (9, -1.5, 1.52))):
        p = os.path.join(tmp, f"face_{name}.png")
        shoot(pos, p)
        shots.append(p)
    cols = 3
else:
    act = bpy.data.actions[MODE]
    arm.animation_data.action = act
    if hasattr(arm.animation_data, "action_slot") and arm.animation_data.action_slot is None and len(act.slots):
        arm.animation_data.action_slot = act.slots[0]
    last = int(act.frame_range[1] - act.frame_range[0])
    n = 8
    for i in range(n):
        scene.frame_set(1 + int(i * last / n))
        p = os.path.join(tmp, f"{MODE}_{i}.png")
        shoot((-6.0, -7.0, 1.4), p)
        shots.append(p)
    cols = 4

save_sheet([load_px(p) for p in shots], cols, os.path.join(OUT, f"sheet_{MODE}.png"))
print("[render] wrote", os.path.join(OUT, f"sheet_{MODE}.png"))

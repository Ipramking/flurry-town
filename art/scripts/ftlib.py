"""
ftlib - shared Blender helpers for EVERY Flurry Town asset (characters, accessories, town kit, tracks, props).

Every model is a script: run it headless, it writes a .blend + a .glb, so assets are reproducible and tweakable.

Conventions
  - Z up, the front of anything faces -Y (glTF export turns that into +Z forward). 1 unit = 1 metre.
  - Flat-colour materials only, taken from PALETTE (no textures): tiny files, one consistent look, and the game
    swaps them for toon materials. Emissive entries start with "Emit" (the game dims/brightens them with time of day).
  - Props/buildings have their pivot at the centre of their base. Simple collision boxes are objects named COL_*.
  - Budgets (triangles): hero character <= 9k (body + fur), crowd LOD <= 3k, prop <= 1k, building <= 2.5k.
  - Merge by material: one mesh object per asset, one primitive per material, so draw calls stay low.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Euler

TAU = math.tau
UP = Vector((0, 0, 1))
DOWN = Vector((0, 0, -1))


# ------------------------------------------------------------------ script plumbing
def arg(name, default=None):
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return a[a.index(name) + 1] if name in a else default


def reset_scene(fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps
    return bpy.context.scene


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ------------------------------------------------------------------ palette (brand blues + snowy world + accents)
PALETTE = {
    # character
    "Fur": "#EEF3FA", "Skin": "#4B86C8", "SkinLight": "#86B6E6", "EyeWhite": "#F6F9FF", "Ink": "#0B1226",
    # world
    "Snow": "#EAF2FB", "Snowball": "#EAF2FB", "SnowShade": "#BCD0E8", "Ice": "#7CC3F0", "IceDeep": "#2D6EB4",
    "Rock": "#5C6C88", "RockDark": "#2C3752", "Pine": "#2F6E60", "PineDark": "#1F4B49",
    "Wood": "#7B5339", "WoodDark": "#4F3524",
    # accents (brand + cosmetics)
    "Cyan": "#38BDF8", "Lime": "#8CE04F", "Gold": "#F4C84A", "Orange": "#E8761C", "Jersey": "#2F6BD1",
    "Purple": "#8657DA", "Teal": "#1DA78C", "Pink": "#E58BD3", "Red": "#D9453D",
    "Scarf": "#D9453D",  # snowman scarf: the runtime tint target, like Fur
    # emissive: (colour, strength)
    "EmitCyan": ("#38BDF8", 3.0), "EmitWarm": ("#FFB347", 3.0),
    "EmitWindow": ("#FFD27A", 2.0), "EmitLime": ("#8CE04F", 3.0), "EmitWhite": ("#FFFFFF", 1.5),
}


def make_materials(names=None):
    mats = []
    for name in (names or PALETTE.keys()):
        spec = PALETTE[name]
        hexcol, emit = (spec if isinstance(spec, tuple) else (spec, 0.0))
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Base Color"].default_value = (*srgb(hexcol), 1.0)
        bsdf.inputs["Roughness"].default_value = 1.0
        if emit:
            bsdf.inputs["Emission Color"].default_value = (*srgb(hexcol), 1.0)
            bsdf.inputs["Emission Strength"].default_value = emit
        m.diffuse_color = (*srgb(hexcol), 1.0)
        mats.append(m)
    return mats


# ------------------------------------------------------------------ bone weights
def smooth(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def w_rigid(bone):
    return lambda p: {bone: 1.0}


def w_chain(bones, joints, axis, band):
    """Hand weight down a chain of bones smoothly as the point moves along `axis` (limbs bend without creasing)."""
    axis = Vector(axis).normalized()
    joints = [Vector(j) for j in joints]

    def f(p):
        s = [smooth(((p - j).dot(axis) + band) / (2 * band)) for j in joints]
        out = {}
        for k, b in enumerate(bones):
            prev = s[k - 1] if k > 0 else 1.0
            nxt = s[k] if k < len(s) else 0.0
            out[b] = max(prev - nxt, 0.0)
        return out

    return f


# ------------------------------------------------------------------ mesh builder
class Builder:
    """Accumulates primitives into one bmesh (one object per asset, material per face, optional bone weights)."""

    def __init__(self, materials, bone_names=None):
        self.materials = materials
        self.mi = {m.name: i for i, m in enumerate(materials)}
        self.bone_names = bone_names
        self.bi = {n: i for i, n in enumerate(bone_names)} if bone_names else None
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify() if bone_names else None

    def _weights(self, verts, wfunc):
        if self.dl is None or wfunc is None:
            return
        for v in verts:
            for b, w in wfunc(v.co.copy()).items():
                if w > 1e-4:
                    v[self.dl][self.bi[b]] = w

    def _tag(self, verts, mat, wfunc):
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = self.mi[mat]
        self._weights(verts, wfunc)

    def sphere(self, center, radii, mat, wfunc=None, segs=12, rings=8, keep=None, rot=None, deform=None):
        """Ellipsoid. keep(co) drops unit-sphere verts (caps/shells); deform(co)->co sculpts the unit sphere first."""
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=1.0)
        verts = res["verts"]
        if keep is not None:
            bmesh.ops.delete(self.bm, geom=[v for v in verts if not keep(v.co)], context="VERTS")
            verts = [v for v in verts if v.is_valid]
        if deform is not None:
            for v in verts:
                v.co = deform(v.co.copy())
        M = Matrix.Translation(Vector(center))
        if rot is not None:
            M = M @ rot.to_4x4()
        M = M @ Matrix.Diagonal((radii[0], radii[1], radii[2], 1.0))
        bmesh.ops.transform(self.bm, matrix=M, verts=verts)
        self._tag(verts, mat, wfunc)
        return verts

    def box(self, center, size, mat, wfunc=None, rot=None):
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res["verts"]
        M = Matrix.Translation(Vector(center))
        if rot is not None:
            M = M @ rot.to_4x4()
        M = M @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
        bmesh.ops.transform(self.bm, matrix=M, verts=verts)
        self._tag(verts, mat, wfunc)
        return verts

    def cone(self, base, tip, r1, r2, mat, wfunc=None, sides=8, cap=True):
        a, b = Vector(base), Vector(tip)
        d = b - a
        rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        M = Matrix.Translation((a + b) / 2) @ rot
        res = bmesh.ops.create_cone(self.bm, cap_ends=cap, cap_tris=False, segments=sides,
                                    radius1=r1, radius2=r2, depth=d.length, matrix=M)
        self._tag(res["verts"], mat, wfunc)
        return res["verts"]

    def tube(self, a, b, ra, rb, mat, wfunc=None, sides=10):
        self.cone(a, b, ra, rb, mat, wfunc, sides=sides, cap=False)
        self.sphere(a, (ra, ra, ra), mat, wfunc, segs=sides, rings=6)
        self.sphere(b, (rb, rb, rb), mat, wfunc, segs=sides, rings=6)

    def polytube(self, pts, r, mat, wfunc=None, sides=4, facing=(0, -1, 0), taper=False, profile=None):
        """Tube along a polyline (ink lines, lips, bands). taper=True fades the radius to 25% at both ends like a
        brush stroke; profile(t 0..1) -> radius multiplier for custom shapes."""
        rings, n = [], len(pts)
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            u = t.cross(Vector(facing))
            if u.length < 1e-5:
                u = t.cross(UP)
            u.normalize()
            v = t.cross(u).normalized()
            s = i / max(n - 1, 1)
            ri = r * (0.25 + 0.75 * math.sin(math.pi * s)) if taper else r
            if profile is not None:
                ri = r * profile(s)
            rings.append([self.bm.verts.new(p + (u * math.cos(TAU * k / sides) + v * math.sin(TAU * k / sides)) * ri)
                          for k in range(sides)])
        faces = []
        for i in range(n - 1):
            for k in range(sides):
                faces.append(self.bm.faces.new((rings[i][k], rings[i][(k + 1) % sides],
                                                rings[i + 1][(k + 1) % sides], rings[i + 1][k])))
        faces.append(self.bm.faces.new(rings[0]))
        faces.append(self.bm.faces.new(rings[-1][::-1]))
        bmesh.ops.recalc_face_normals(self.bm, faces=faces)
        self._tag([v for ring in rings for v in ring], mat, wfunc)

    def tuft(self, P, N, d, length, width, thick, mat, wfunc=None, sink=0.03, side=None):
        """A 4-sided pyramid blade (fur tooth, icicle, grass blade, pine bough). P on the surface, N its normal.
        Pass `side` (a tangent perpendicular to the flow) so the blade lies flat on the surface, thin along N."""
        d = d.normalized()
        if side is not None:
            a = Vector(side).normalized()
            b = Vector(N).normalized()
        else:
            ref = UP if abs(d.z) < 0.92 else Vector((1, 0, 0))
            a = d.cross(ref).normalized()
            b = d.cross(a).normalized()
        c = P - N * sink
        base = [c + a * width, c + b * thick, c - a * width, c - b * thick]
        tip = c + d * length + DOWN * (length * 0.32)
        vb = [self.bm.verts.new(v) for v in base]
        vt = self.bm.verts.new(tip)
        self._weights(vb + [vt], (lambda _p: wfunc(P)) if wfunc else None)
        for i in range(4):
            v0, v1 = vb[i], vb[(i + 1) % 4]
            n = (v1.co - v0.co).cross(vt.co - v0.co)
            mid = (v0.co + v1.co) / 2 - c
            f = self.bm.faces.new((v0, v1, vt) if n.dot(mid) >= 0 else (v1, v0, vt))
            f.material_index = self.mi[mat]

    def add_mesh(self, me, xform, mat, wfunc=None):
        """Copy a mesh datablock in, mapping each vertex through xform(co) -> world co (text, imported shapes)."""
        vmap = [self.bm.verts.new(xform(v.co.copy())) for v in me.vertices]
        for poly in me.polygons:
            try:
                f = self.bm.faces.new([vmap[i] for i in poly.vertices])
                f.material_index = self.mi[mat]
            except ValueError:
                pass  # duplicate face
        self._weights(vmap, wfunc)
        return vmap

    def finish(self, name, smooth_shading=True):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.materials:
            me.materials.append(m)
        me.polygons.foreach_set("use_smooth", [smooth_shading] * len(me.polygons))
        me.update()
        obj = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(obj)
        for bn in (self.bone_names or []):
            obj.vertex_groups.new(name=bn)
        return obj


def text_mesh(body, size=0.1, extrude=0.006, bevel=0.0):
    """Blender text -> mesh datablock (XY plane, centred, extruded along Z). Uses the built-in font."""
    cu = bpy.data.curves.new("ft_text", type="FONT")
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = bevel
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new("ft_text", cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    return me


def tri_count(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


class Probe:
    """Ray-cast a finished mesh object to place details exactly on its surface, and inherit its bone weights."""

    def __init__(self, obj):
        from mathutils.bvhtree import BVHTree
        from mathutils.kdtree import KDTree
        self.me = obj.data
        self.bvh = BVHTree.FromObject(obj, bpy.context.evaluated_depsgraph_get())
        self.kd = KDTree(len(self.me.vertices))
        for i, v in enumerate(self.me.vertices):
            self.kd.insert(v.co, i)
        self.kd.balance()
        self.names = [g.name for g in obj.vertex_groups]

    def cast(self, origin, direction):
        loc, nor, _i, _d = self.bvh.ray_cast(Vector(origin), Vector(direction).normalized())
        return loc, nor

    def weights(self, p):
        _co, i, _d = self.kd.find(Vector(p))
        return {self.names[g.group]: g.weight for g in self.me.vertices[i].groups}

    def dominant(self, p):
        w = self.weights(p)
        return max(w, key=w.get) if w else None


# ------------------------------------------------------------------ rig + animation helpers
class Rig:
    """Armature from [(name, head, tail, parent)], plus axis-aligned posing helpers and clip baking."""

    def __init__(self, bones, name="Rig"):
        self.bones = bones
        data = bpy.data.armatures.new(name)
        self.obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(self.obj)
        bpy.context.view_layer.objects.active = self.obj
        bpy.ops.object.mode_set(mode="EDIT")
        for bname, head, tail, parent in bones:
            eb = data.edit_bones.new(bname)
            eb.head, eb.tail = head, tail
            if parent:
                eb.parent = data.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        self.rest3 = {b.name: b.matrix_local.to_3x3() for b in data.bones}
        for pb in self.obj.pose.bones:
            pb.rotation_mode = "QUATERNION"

    def bind(self, *objs):
        for o in objs:
            o.parent = self.obj
            mod = o.modifiers.new("Armature", "ARMATURE")
            mod.object = self.obj

    def reset(self):
        for pb in self.obj.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)

    def rot(self, bone, rx=0.0, ry=0.0, rz=0.0):
        """Rotate a bone about the armature axes (degrees). +rx pitches forward / swings hanging limbs back."""
        R = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ").to_matrix()
        Rm = self.rest3[bone]
        self.obj.pose.bones[bone].rotation_quaternion = (Rm.inverted() @ R @ Rm).to_quaternion()

    def move(self, bone, x=0.0, y=0.0, z=0.0):
        self.obj.pose.bones[bone].location = self.rest3[bone].inverted() @ Vector((x, y, z))

    def clip(self, name, frames, fn):
        """Bake fn(phase 0..1) into a looping action (last key == first key)."""
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        self.obj.animation_data_create()
        self.obj.animation_data.action = act
        for f in range(frames + 1):
            self.reset()
            fn((f % frames) / frames)
            for pb in self.obj.pose.bones:
                pb.keyframe_insert("rotation_quaternion", frame=1 + f)
                pb.keyframe_insert("location", frame=1 + f)
        self.reset()
        return act


# ------------------------------------------------------------------ export
def save_blend(path):
    bpy.ops.wm.save_as_mainfile(filepath=path)


def export_glb(objs, path, animations=False, compress=False):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    want = dict(filepath=path, export_format="GLB", use_selection=True, export_animations=animations,
                export_skins=True, export_yup=True, export_image_format="NONE", export_cameras=False,
                export_lights=False, export_extras=True, export_attributes=True)
    if compress and "export_draco_mesh_compression_enable" in props:
        want["export_draco_mesh_compression_enable"] = True
    bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in props})
    print(f"[export] {path} ({os.path.getsize(path) / 1024:.0f} KB)")

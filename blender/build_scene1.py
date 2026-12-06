# Blender build for "الشرطي المتهم" scene 1 - interrogation room, 10s, 9:16, 30fps
# Ports the Three.js interrogation program (projects/police-suspect) into real Blender geometry.
import bpy, os, math, wave, struct
from mathutils import Vector, Euler, Matrix

import numpy as np

OUT = os.environ.get("OUT_DIR", "/tmp/blender/out")
RES_X = int(os.environ.get("RES_X", "1080"))
RES_Y = int(os.environ.get("RES_Y", "1920"))
SAMPLES = int(os.environ.get("SAMPLES", "64"))
MODE = os.environ.get("MODE", "save")          # save | stills | anim
STILLS = os.environ.get("STILLS", "1")
START = int(os.environ.get("START", "1"))
END = int(os.environ.get("END", "300"))
WAV = os.environ.get("WAV", "/tmp/police/mix.wav")
FPS = 30
os.makedirs(OUT, exist_ok=True)

# ---------- helpers ----------
M3 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))   # three(x,y,z) -> blender(x,-z,y)

def B(v):
    return Vector((v[0], -v[2], v[1]))

def BD(d):
    return (d[0], d[2], d[1])

def s2l(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hexlin(h):
    h = h.lstrip("#")
    return (s2l(int(h[0:2], 16)), s2l(int(h[2:4], 16)), s2l(int(h[4:6], 16)), 1.0)

def clamp(x, a, b):
    return max(a, min(b, x))

def smooth(a, b, x):
    t = clamp((x - a) / (b - a) if b != a else 0.0, 0.0, 1.0)
    return t * t * (3 - 2 * t)

def rot3(rx, ry, rz):
    Rt = Euler((rx, ry, rz), "XYZ").to_matrix()
    return (M3 @ Rt @ M3.transposed()).to_euler("XYZ")

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = FPS
sc.frame_start = 1
sc.frame_end = 900

coll = sc.collection

def new_mat(name, color, rough=0.6, metal=0.0, emit=None, emit_str=0.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hexlin(color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = hexlin(emit)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return m

def add_box(name, dims, loc, mat, parent=None, rot=(0, 0, 0), bev=0.30, segs=6):
    """dims/loc/rot given in three.js convention."""
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    ob = bpy.context.active_object
    ob.name = name
    bd = BD(dims)
    ob.scale = (bd[0], bd[1], bd[2])
    ob.location = B(loc)
    ob.rotation_euler = rot3(*rot)
    if mat:
        ob.data.materials.append(mat)
    if parent:
        ob.parent = parent
    mn = min(abs(bd[0]), abs(bd[1]), abs(bd[2]))
    w = min(0.30, bev * mn)
    has_bev = w > 0.0025
    for p in ob.data.polygons:
        p.use_smooth = has_bev
    if has_bev:
        bm = ob.modifiers.new("bev", "BEVEL")
        bm.width = w
        bm.segments = segs
        bm.limit_method = "ANGLE"
        bm.angle_limit = math.radians(35.0)
        bm.use_clamp_overlap = True
        bm.harden_normals = False
    return ob

def add_empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    coll.objects.link(e)
    e.location = B(loc)
    if parent:
        e.parent = parent
    e.empty_display_size = 0.2
    return e

# ---------- materials ----------
steel = new_mat("steel", "#a4b3bd", 0.24, 0.87)
black = new_mat("black", "#080c11", 0.43)
navy = new_mat("navy", "#101f38", 0.68)
skin = new_mat("skin", "#c08a60", 0.55)
skin.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.09
skin.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.32
lightskin = new_mat("lightskin", "#dcb086", 0.58)
lightskin.node_tree.nodes["Principled BSDF"].inputs["Subsurface Weight"].default_value = 0.09
skin.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.32
white = new_mat("white", "#b9c5d0", 0.42)
hoodie = new_mat("hoodie", "#30343b", 0.9)
eye_dark = new_mat("eye_dark", "#101316", 0.35)
eye_white = new_mat("eye_white", "#cfcdc2", 0.35)
table_mat = new_mat("table", "#7d8f9b", 0.34, 0.85)
floor_mat = new_mat("floor", "#101b23", 0.16, 0.25)

# concrete wall: procedural noise bump
wall_mat = new_mat("wall", "#3a4450", 0.94)
nt = wall_mat.node_tree
tex = nt.nodes.new("ShaderNodeTexNoise")
tex.inputs["Scale"].default_value = 70.0
tex.inputs["Detail"].default_value = 6.0
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.08
nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])

screen_mat = new_mat("screen", "#0a1721", 0.33, 0.0, emit="#57bce8", emit_str=0.0)

# ---------- room ----------
add_box("floor", (14, 0.16, 16), (0, -0.15, 0), floor_mat)
add_box("wall_back", (14, 9, 0.2), (0, 4.4, -6), wall_mat)
add_box("wall_left", (0.2, 9, 16), (-7, 4.4, 0), wall_mat)
add_box("wall_right", (0.2, 9, 16), (7, 4.4, 0), wall_mat)
add_box("ceiling", (14, 0.2, 16), (0, 8.8, 0), wall_mat)
add_box("wall_front", (14, 9, 0.2), (0, 4.4, 6.4), wall_mat)
add_box("rail_f", (13.9, 0.15, 0.12), (0, 0.2, 6.2), steel)
for x in range(-6, 7, 2):
    add_box("seam", (0.025, 8.6, 0.025), (x, 4.3, -5.87), black)
add_box("rail", (13.9, 0.15, 0.12), (0, 0.2, -5.8), steel)
add_box("panel", (2.5, 6, 0.12), (-4.5, 3, -5.84), new_mat("panelmat", "#172631", 0.6, 0.35))
add_box("panel_bolt", (0.1, 0.35, 0.18), (-3.55, 2.7, -5.67), steel)

# table
add_box("table_top", (4.9, 0.2, 2.6), (0, 2.55, 0), steel)
for i in range(45):
    m = new_mat("brush%d" % i, "#8598a5" if i % 3 else "#c0cbd1", 0.58, 0.7)
    add_box("brush%d" % i, (4.65, 0.002, 0.003), (0, 2.654, -1.23 + i * 0.055), m)
for x in (-1.95, 1.95):
    for z in (-0.98, 0.98):
        add_box("tleg", (0.13, 2.45, 0.13), (x, 1.22, z), steel)

def chair(z):
    g = add_empty("chair", (0, 0, z))
    add_box("seat", (2, 0.18, 1.8), (0, 1.42, 0), black, g)
    add_box("back", (2, 2, 0.18), (0, 2.4, 0.8 if z > 0 else -0.8), black, g)
    for x in (-0.8, 0.8):
        for k in (-0.65, 0.65):
            add_box("cleg", (0.1, 1.4, 0.1), (x, 0.7, k), steel, g)
    return g

chair(2.15)
chair(-2.15)

# ---------- avatars ----------
def avatar(officer):
    root = add_empty("root_" + ("officer" if officer else "suspect"), (0, 0, -2.05 if officer else 2.02))
    body = add_empty("body", (0, 0, 0), root)
    cloth = navy if officer else hoodie
    sk = skin if officer else lightskin
    add_box("torso", (1.65, 1.65, 0.85), (0, 3.05, 0), cloth, body)
    for x in (-0.46, 0.46):
        add_box("leg", (0.67, 1.45, 0.72), (x, 1.55, 0), navy if officer else black, body)
        add_box("foot", (0.73, 0.4, 1.0), (x, 0.65, 0.14), black if officer else white, body)
    head = add_empty("head", (0, 4.03, 0), body)
    add_box("skull", (1.35, 1.28, 1.18), (0, 0.5, 0), sk, head, bev=0.20, segs=7)
    for x in (-0.29, 0.29):
        add_box("eyew", (0.24, 0.14, 0.02), (x, 0.61, 0.588), eye_white, head)
        add_box("pupil", (0.095, 0.13, 0.02), (x, 0.61, 0.596), eye_dark, head)
        br = add_box("brow", (0.4, 0.07, 0.018), (x, 0.81, 0.592), eye_dark, head, bev=0.45)
        br.rotation_euler = rot3(0, 0, (-0.22 if x < 0 else 0.22) if officer else (0.25 if x < 0 else -0.25))
    mouth = add_box("mouth", (0.38, 0.065, 0.02), (0, 0.22, 0.592), eye_dark, head)
    jaw = add_box("jaw", (0.34, 0.05, 0.015), (0, 0.13, 0.59), new_mat("jawmat", "#6b3b32", 0.5), head)
    if officer:
        add_box("cap", (1.5, 0.25, 1.32), (0, 1.13, 0), black, head)
        add_box("brim", (1.5, 0.07, 0.5), (0, 1.03, 0.68), black, head)
        add_box("vest", (1.45, 1.35, 0.14), (0, 3.04, 0.49), black, body)
        add_box("badge", (0.22, 0.3, 0.05), (-0.36, 3.4, 0.6), steel, body)
        for x in (-0.42, 0.42):
            add_box("shoulder", (0.42, 0.47, 0.16), (x, 2.85, 0.6), navy, body)
        add_box("belt", (1.78, 0.18, 0.95), (0, 2.25, 0), black, body)
        add_box("buckle", (0.2, 0.22, 0.07), (0, 2.25, 0.52), steel, body)
        add_box("holster", (0.35, 0.5, 0.3), (1, 2.1, 0), black, body)
    else:
        add_box("hair", (1.43, 0.28, 1.26), (0, 1.14, -0.02), black, head)
        add_box("sideburn", (0.4, 0.22, 0.18), (-0.45, 0.94, 0.55), black, head)
        add_box("hood", (1.2, 0.18, 0.2), (0, 3.84, 0.35), black, body)
        for x in (-0.22, 0.22):
            add_box("string", (0.025, 0.55, 0.03), (x, 3.45, 0.447), white, body)
    arms = []
    for x in (-1, 1):
        a = add_empty("arm", (x * 0.96, 3.75, 0), body)
        add_box("upper", (0.58, 1.3, 0.65), (0, -0.62, 0), cloth, a)
        add_box("hand", (0.5, 0.44, 0.62), (0, -1.45, 0.04), sk, a)
        add_box("thumb", (0.17, 0.3, 0.22), (0.3 if x > 0 else -0.3, -1.3, 0.3), sk, a)
        arms.append(a)
    if officer:
        add_box("finger", (0.15, 0.42, 0.15), (0, -1.84, 0.16), sk, arms[1])
    return {"root": root, "body": body, "head": head, "mouth": mouth, "jaw": jaw, "arms": arms}

o = avatar(True)
u = avatar(False)
o["root"].rotation_euler = rot3(0, 0, 0)
u["root"].rotation_euler = rot3(0, math.pi, 0)

# phone on the table
add_box("phone", (0.46, 0.045, 0.86), (1.58, 2.69, 0.55), black)
pscreen_mat = new_mat("pscreen", "#c8dbe6", 0.35, 0.05, emit="#eaf4fb", emit_str=0.0)
add_box("phonescreen", (0.38, 0.008, 0.68), (1.58, 2.718, 0.55), pscreen_mat)
# message UI on the phone: header bar, dark bubble, two text lines
ui_dark = new_mat("ui_dark", "#12222e", 0.55, 0.0)
ui_bub = new_mat("ui_bub", "#1d3d52", 0.55, 0.0)
add_box("pui_head", (0.32, 0.004, 0.075), (1.58, 2.7235, 0.255), ui_dark, bev=0.2, segs=2)
add_box("pui_bub", (0.26, 0.004, 0.135), (1.58, 2.7235, 0.47), ui_bub, bev=0.2, segs=2)
for i, (zl, wl) in enumerate(((0.505, 0.18), (0.472, 0.21), (0.439, 0.13))):
    add_box("pui_line%d" % i, (wl, 0.004, 0.014), (1.58, 2.7245, zl), pscreen_mat, bev=0.2, segs=2)
add_box("pui_dot", (0.055, 0.004, 0.055), (1.58, 2.7235, 0.80), ui_dark, bev=0.2, segs=2)

# handcuffs
cuffs = add_empty("cuffs", (-0.45, 2.74, -0.22))
for x in (-0.3, 0.3):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.05, major_segments=28, minor_segments=10)
    r = bpy.context.active_object
    r.name = "cuffring"
    r.data.materials.append(steel)
    r.rotation_euler = rot3(math.pi / 2, 0, 0)
    r.location = B((x, 0, 0))
    r.parent = cuffs
    add_box("latch", (0.17, 0.1, 0.1), (x + 0.14, 0, 0.13), steel, cuffs)
for i in range(3):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.075, minor_radius=0.018, major_segments=14, minor_segments=8)
    r = bpy.context.active_object
    r.name = "cufflink"
    r.data.materials.append(steel)
    r.rotation_euler = rot3(0 if i % 2 else math.pi / 2, 0, 0)
    r.location = B(((i - 1) * 0.09, 0, 0))
    r.parent = cuffs

# CCTV monitor on the back wall
add_box("monitor_frame", (2.6, 1.75, 0.23), (3.6, 4.2, -5.73), black)
scr = add_box("monitor_screen", (2.38, 1.5, 0.03), (3.6, 4.2, -5.58), screen_mat)
# fictional surveillance frame on the screen: lit room, dark figure, black object in hand
def cctv(name, w, h, x, y, col, em, z=-5.548):
    m = new_mat("cctv_" + name, col, 0.85, 0.0, emit=col, emit_str=em)
    return add_box("cctv_" + name, (w, h, 0.004), (x, y, z), m, bev=0.10, segs=2)
CX, CY = 3.6, 4.2
cctv("bg", 2.34, 1.46, CX, CY, "#243531", 0.42, z=-5.551)         # dim green-grey room
cctv("floorband", 2.34, 0.46, CX, CY - 0.50, "#5b7268", 0.62, z=-5.548)   # lit floor
cctv("wallline", 2.34, 0.02, CX, CY + 0.06, "#33463f", 0.5, z=-5.546)
cctv("door", 0.40, 1.00, CX - 0.46, CY - 0.14, "#cddbd3", 0.85, z=-5.544)  # bright doorway
cctv("doorhead", 0.46, 0.09, CX - 0.46, CY + 0.40, "#8ba095", 0.6, z=-5.543)
cctv("head", 0.30, 0.30, CX + 0.10, CY + 0.30, "#05080a", 0.02, z=-5.540)
cctv("neck", 0.14, 0.10, CX + 0.10, CY + 0.12, "#05080a", 0.02, z=-5.540)
cctv("torso", 0.46, 0.60, CX + 0.10, CY - 0.16, "#05080a", 0.02, z=-5.540)
cctv("legs", 0.40, 0.46, CX + 0.10, CY - 0.62, "#05080a", 0.02, z=-5.540)
cctv("arm", 0.34, 0.12, CX - 0.13, CY - 0.10, "#05080a", 0.02, z=-5.539)
cctv("gun", 0.13, 0.17, CX - 0.34, CY - 0.06, "#020406", 0.01, z=-5.538)
cctv("small_fig", 0.16, 0.52, CX - 0.28, CY - 0.40, "#0a1013", 0.05, z=-5.537)
cctv("rec", 0.075, 0.075, CX + 0.50, CY + 0.62, "#c0392b", 1.8, z=-5.536)
for sx in (-1, 1):
    for sy in (-1, 1):
        cctv("tick_h%d%d" % (sx, sy), 0.22, 0.030, CX + sx * 0.52, CY + sy * 0.62, "#6fa38a", 0.9, z=-5.535)
        cctv("tick_v%d%d" % (sx, sy), 0.030, 0.22, CX + sx * 0.63, CY + sy * 0.52, "#6fa38a", 0.9, z=-5.535)

# lights
def add_light(kind, name, loc, energy, color="#ffffff", size=0.5, target=None, radius=None):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = hexlin(color)[:3]
    if kind == "AREA":
        ld.size = size
    if kind == "POINT":
        ld.shadow_soft_size = size
    if kind == "SPOT":
        ld.spot_size = math.radians(size)
        ld.spot_blend = 0.65
        ld.shadow_soft_size = radius if radius else 0.3
    ob = bpy.data.objects.new(name, ld)
    coll.objects.link(ob)
    ob.location = B(loc)
    if target:
        d = B(target) - B(loc)
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob

add_box("fixture", (2.9, 0.18, 0.7), (0, 7.25, 0), black)
add_box("fixture_tube", (2.6, 0.06, 0.5), (0, 7.12, 0), new_mat("tube", "#fff0cf", 0.4, 0.0, emit="#fff0cf", emit_str=18.0))
for x in (-1.1, 1.1):
    add_box("wire", (0.025, 1.45, 0.025), (x, 8, 0), steel)

add_light("SPOT", "key", (0, 7.05, 0), 4200.0, "#ffd9a0", size=52, target=(0, 2, 0), radius=0.45)
add_light("AREA", "fill", (3.8, 4, 1), 700.0, "#83badb", size=4.0, target=(0, 3, 0))
add_light("POINT", "rim", (-3, 5, -3), 900.0, "#649fc2", size=0.5)
phone_light = add_light("POINT", "phonelight", (1.58, 2.95, 0.55), 0.0, "#7fd8ff", size=0.25)
add_light("AREA", "face_officer", (1.6, 5.2, 1.5), 45.0, "#ffe4c2", size=2.2, target=(0, 4.4, -1.2))
add_light("AREA", "face_suspect", (-1.6, 5.2, 0.2), 45.0, "#dfeafa", size=2.2, target=(0, 4.4, 2.4))
add_light("POINT", "rim_officer", (0.4, 5.4, -4.4), 260.0, "#7fb6e0", size=0.7)
add_light("AREA", "wallwash_s", (0.0, 5.6, 4.4), 90.0, "#9cc0dd", size=3.0, target=(0, 4.0, 6.3))
add_light("AREA", "wallwash_o", (0.0, 5.6, -4.2), 90.0, "#9cc0dd", size=3.0, target=(0, 4.0, -6.0))
add_light("POINT", "rim_suspect", (-0.6, 4.6, 4.3), 200.0, "#9ec6e8", size=0.7)
screen_light = add_light("POINT", "screenlight", (3.6, 4.2, -4.7), 0.0, "#5dc8ff", size=0.6)

# world
world = bpy.data.worlds.new("w")
sc.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = hexlin("#0b1a22")
bg.inputs[1].default_value = 0.16

# ---------- camera ----------
cd = bpy.data.cameras.new("cam")
cd.sensor_fit = "VERTICAL"
cd.sensor_height = 24.0
cd.sensor_width = 36.0
cd.dof.use_dof = True
cd.dof.aperture_fstop = 4.0
cd.clip_start = 0.05
cd.clip_end = 200
cam = bpy.data.objects.new("cam", cd)
coll.objects.link(cam)
sc.camera = cam

# ---------- audio envelope ----------
def envelope(path, n):
    try:
        w = wave.open(path)
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = w.readframes(w.getnframes())
        a = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
        if ch > 1:
            a = a.reshape(-1, ch).mean(axis=1)
        a = np.abs(a) / 32768.0
        out = []
        step = sr // FPS
        for i in range(n):
            seg = a[i * step:(i + 1) * step]
            out.append(float(np.sqrt((seg ** 2).mean())) if len(seg) else 0.0)
        m = max(out) or 1.0
        return [x / m for x in out]
    except Exception as ex:
        print("env failed", ex)
        return [0.0] * n

env = envelope(WAV, 300)

# ---------- animation ----------
HO = (0.0, 4.42, -1.2)    # officer head centre (three.js coords)
HS = (0.0, 4.45, 2.45)    # suspect head centre

HO = (0.0, 4.42, -1.2)    # officer head centre (three.js coords)
HS = (0.0, 4.45, 2.45)    # suspect head centre

FO = (0.0, 4.52, -0.6)    # officer face plane (three.js coords)
FS = (0.0, 4.52, 1.85)    # suspect face plane
HO = (0.0, 4.55, -1.1)    # officer head centre
HS = (0.0, 4.55, 2.35)    # suspect head centre
PHONE = (1.58, 2.72, 0.55)
MON = (3.6, 4.2, -5.6)
TOTAL = 30.0              # seconds: three 10 s scenes

def off_face(t):
    """world point of the officer's face, following body lean + root slide"""
    th = 0.1 + smooth(1.2, 1.8, t) * 0.1 + smooth(6.5, 8.6, t) * 0.13 + smooth(20.0, 23.5, t) * 0.10
    rz = -2.05 + smooth(20.0, 23.5, t) * 0.5
    return (0.0, 4.53 * math.cos(th), rz + 4.53 * math.sin(th))

def cam_at(t):
    # Scene 1 - the interrogation begins
    if t < 1.2:                      # macro low angle: cuffs slam the table
        q = smooth(0, 1.2, t)
        return (-1.9 + q * 0.12, 3.36 + q * 0.08, 1.15), (-0.45, 2.72, -0.15), 34
    if t < 3.0:                      # officer, medium shot, slow push in
        q = smooth(1.2, 3.0, t)
        return (3.4 - q * 0.25, 4.6, 4.3 - q * 0.3), HO, 34
    if t < 5.8:                      # suspect, medium shot, slow push in
        q = smooth(3.0, 5.8, t)
        return (-3.4 + q * 0.25, 4.6, -3.05 + q * 0.3), HS, 34
    if t < 6.65:                     # officer, tighter as he leans in
        return (2.4, 4.55, 2.9), HO, 34
    if t < 8.9:                      # slow push in on the officer
        q = smooth(6.65, 8.9, t)
        return (2.4 - q * 0.5, 4.55 - q * 0.05, 2.9 - q * 0.7), HO, 34 - q * 4
    if t < 9.32:                     # suspect eyes close-up
        return (0.9, 4.45, 0.75), FS, 46
    if t < 9.65:                     # the monitor powering on
        return (1.9, 4.35, 0.85), MON, 28
    if t < 10.0:                     # back to the suspect
        q = smooth(9.65, 10, t)
        return (-2.4 + q * 0.1, 4.5, -2.2 + q * 0.1), HS, 34
    # Scene 2 - the camera evidence
    if t < 12.6:                     # the CCTV screen comes alive
        q = smooth(10.0, 12.6, t)
        return (3.15 - q * 0.10, 4.35, -2.45 + q * 0.10), MON, 40 - q * 3
    if t < 15.4:                     # officer points at the screen
        q = smooth(12.6, 15.4, t)
        return (3.35 - q * 0.2, 4.6, 4.2 - q * 0.25), HO, 34
    if t < 17.4:                     # the phone buzzes on the table
        q = smooth(15.4, 17.4, t)
        return (2.9 - q * 0.2, 3.95, 2.15 - q * 0.2), PHONE, 40
    if t < 20.0:                     # the suspect reads it
        q = smooth(17.4, 20.0, t)
        return (-3.3 + q * 0.2, 4.6, -3.0 + q * 0.25), HS, 34
    # Scene 3 - the reveal
    if t < 24.0:                     # officer leans across the table
        q = smooth(20.0, 24.0, t)
        f = off_face(t)
        return (-2.95 + q * 0.12, 4.62 - q * 0.04, 5.05 - q * 0.30), (f[0], f[1] - 0.10, f[2] - 0.10), 60 - q * 4
    if t < 26.6:                     # the suspect's reaction
        q = smooth(24.0, 26.6, t)
        return (-4.40 + q * 0.25, 5.25, -3.55 + q * 0.25), (0.0, 4.45, 2.05), 40
    return (-2.4, 4.5, -1.9), HS, 32   # hard cut to black

prev = None
for f in range(1, 901):
    t = (f - 1) / FPS
    pos, tar, fov = cam_at(t)
    p = B(pos)
    d = B(tar) - p
    cam.location = p
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cd.lens = (cd.sensor_height / 2.0) / math.tan(math.radians(fov) / 2.0)
    cd.dof.focus_distance = max(0.6, (B(tar) - p).length)
    cam.keyframe_insert("location", frame=f)
    cam.keyframe_insert("rotation_euler", frame=f)
    cd.keyframe_insert("lens", frame=f)
    cd.dof.keyframe_insert("focus_distance", frame=f)

# ---------- blackout card for the final cut ----------
bpy.ops.mesh.primitive_plane_add(size=1.0)
blackcard = bpy.context.active_object
blackcard.name = "blackcard"
bm = new_mat("blackcard", "#000000", 1.0)
bm.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.0
blackcard.data.materials.append(bm)
for f in range(1, 901):
    t = (f - 1) / FPS
    pos, tar, fov = cam_at(t)
    p = B(pos); d = (B(tar) - p).normalized()
    blackcard.location = p + d * 0.35
    blackcard.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    sc_ = 0.0 if t < 26.6 else 12.0
    blackcard.scale = (sc_, sc_, sc_)
    blackcard.keyframe_insert("location", frame=f)
    blackcard.keyframe_insert("rotation_euler", frame=f)
    blackcard.keyframe_insert("scale", frame=f)

# bodies
def kf(ob, path, frame, value=None):
    if path == "rotation_euler":
        ob.rotation_euler = value
    elif path == "location":
        ob.location = value
    elif path == "scale":
        ob.scale = value
    ob.keyframe_insert(path, frame=frame)

def talk(t, a, b):
    return 1.0 if a <= t < b else 0.0

for f in range(1, 901):
    t = (f - 1) / FPS
    if t < 10.0:
        amp = env[min(int(t * FPS), 299)]
    else:
        amp = 0.55 + 0.45 * math.sin(t * 23.0)
    talkO = talk(t, 1.2, 3.08) + talk(t, 5.8, 7.96) + talk(t, 12.8, 15.2) + talk(t, 20.2, 23.8)
    talkU = talk(t, 3.0, 4.96)
    mo = 1 + amp * 3.0 if talkO else 1.0
    mu = 1 + amp * 3.5 if talkU else 1.0
    kf(o["mouth"], "scale", f, (0.38, 0.03, 0.065 * mo))
    kf(u["mouth"], "scale", f, (0.38, 0.03, 0.065 * mu))
    kf(o["jaw"], "location", f, B((0, 0.13 - (mo - 1) * 0.05, 0.605)))
    kf(u["jaw"], "location", f, B((0, 0.13 - (mu - 1) * 0.05, 0.605)))

    # officer body: upright, then leaning across the table in scene 3
    lean = smooth(20.0, 23.5, t) * 0.10
    ob_rot = 0.1 + smooth(1.2, 1.8, t) * 0.1 + smooth(6.5, 8.6, t) * 0.13 + lean
    kf(o["body"], "rotation_euler", f, rot3(ob_rot, 0, 0))
    kf(o["root"], "location", f, B((0, 0, -2.05 + smooth(20.0, 23.5, t) * 0.5)))
    kf(o["head"], "rotation_euler", f, rot3(-0.07 + math.sin(t * 5) * 0.018, 0, 0))

    a0 = (-0.25, 0, -0.08)
    a1 = (-0.35, 0, 0.06)
    if t < 1.2:
        a1 = (-1.2 + 0.85 * smooth(0, 0.38, t), 0, 0.06)
    elif t < 3:
        a1 = (-1.15 + 0.1 * math.sin(t * 7), 0, -0.18)
    elif t < 5.8:
        a1 = (-0.35, 0, 0.06)
    elif t < 8.9:
        a1 = (-1.2 + 0.55 * math.exp(-((t - 6.02) / 0.16) ** 2), 0, 0.06)
    elif t < 12.6:
        a1 = (-0.35, 0, 0.06)
    elif t < 15.4:                    # pointing at the monitor
        a1 = (-1.05, 0, 0.55 + 0.06 * math.sin(t * 6))
    elif t < 20.0:
        a1 = (-0.35, 0, 0.06)
    else:                             # leaning, arm planted on the table
        a1 = (-0.30, 0, 0.06)
    kf(o["arms"][0], "rotation_euler", f, rot3(*a0))
    kf(o["arms"][1], "rotation_euler", f, rot3(*a1))

    # suspect: reacts, then looks down at the phone
    ub = -0.1 - smooth(3, 3.55, t) * 0.12
    kf(u["body"], "rotation_euler", f, rot3(ub, 0, 0))
    up = 1.0 - smooth(20.2, 21.6, t)
    lookdown = smooth(17.6, 18.6, t) * 0.55 * up
    kf(u["head"], "rotation_euler", f, rot3(lookdown, (smooth(8.9, 9.6, t) * -0.72 + smooth(17.6, 18.6, t) * 0.25) * up, 0.025 * math.sin(t * 3)))
    for i, a in enumerate(u["arms"]):
        base = -0.5 - smooth(3, 3.6, t) * 0.75
        if 17.4 < t < 20.0:
            base = -0.35
        kf(a, "rotation_euler", f, rot3(base, 0, (1 if i else -1) * (0.12 + smooth(3, 3.7, t) * 0.25)))

    drop = (1 - smooth(0, 0.37, t)) * 1.25 if t < 0.37 else (0.2 * math.sin((t - 0.37) / 0.48 * math.pi) if t < 0.85 else 0.0)
    kf(cuffs, "location", f, B((-0.45, 2.74 + drop, -0.22)))
    kf(cuffs, "rotation_euler", f, rot3(0, -0.25 + smooth(0, 0.85, t) * 0.4, 0))

    # CCTV monitor: on in scene 1's last beat, full in scene 2, flickering
    if t < 9.15:
        on = 0.0
    elif t < 9.7:
        on = smooth(9.15, 9.7, t)
    elif t < 12.4:
        on = 1.0
    else:
        on = 1.0 + 0.12 * math.sin(t * 31.0) + 0.06 * math.sin(t * 57.0)
    if 26.4 <= t:
        on = 0.0
    screen_mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = on * 1.0
    screen_mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].keyframe_insert("default_value", frame=f)
    screen_light.data.energy = on * 16.0
    screen_light.data.keyframe_insert("energy", frame=f)

    # phone screen: dark until the message arrives at 16.0
    p_on = smooth(16.0, 16.35, t) * (0.85 + 0.15 * math.sin(t * 9.0)) if t < 17.4 else 0.55
    if t >= 20.0:
        p_on = 0.0
    pscreen_mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = p_on * 1.9
    pscreen_mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].keyframe_insert("default_value", frame=f)
    phone_light.data.energy = p_on * 7.0
    phone_light.data.keyframe_insert("energy", frame=f)


# ---------- render settings ----------
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
sc.cycles.diffuse_bounces = 3
sc.cycles.glossy_bounces = 3
sc.cycles.transmission_bounces = 2
sc.cycles.use_fast_gi = False
sc.cycles.use_motion_blur = True
sc.cycles.motion_blur_shutter = 0.35
sc.render.resolution_x = RES_X
sc.render.resolution_y = RES_Y
sc.render.resolution_percentage = 100
sc.render.film_transparent = False
sc.render.use_persistent_data = True
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.9

# compositor: subtle bloom
sc.use_nodes = True
ntree = sc.node_tree
for n in list(ntree.nodes):
    ntree.nodes.remove(n)
rl = ntree.nodes.new("CompositorNodeRLayers")
glare = ntree.nodes.new("CompositorNodeGlare")
glare.glare_type = "FOG_GLOW"
glare.quality = "MEDIUM"
glare.mix = -0.25
glare.threshold = 1.9
glare.size = 5
comp = ntree.nodes.new("CompositorNodeComposite")
ntree.links.new(rl.outputs["Image"], glare.inputs["Image"])
ntree.links.new(glare.outputs["Image"], comp.inputs["Image"])

sc.render.image_settings.file_format = "PNG"
sc.render.filepath = os.path.join(OUT, "frames", "f_")

blend_path = os.path.join(OUT, "police_scene1.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
print("SAVED", blend_path)

DC = os.environ.get("DEBUG_CAM", "")
if DC:
    px, py, pz, tx, ty, tz, fv = [float(x) for x in DC.split(",")]
    p3 = B((px, py, pz)); t3 = B((tx, ty, tz))
    cam.location = p3
    cam.rotation_euler = (t3 - p3).to_track_quat("-Z", "Y").to_euler()
    cd.lens = (cd.sensor_height / 2.0) / math.tan(math.radians(fv) / 2.0)
    cam.animation_data_clear()
    for o in bpy.data.objects:
        if o.animation_data and o.type in {"MESH", "EMPTY", "LIGHT"}:
            pass
    sc.frame_set(1)
    sc.render.filepath = os.path.join(OUT, "debug.png")
    bpy.ops.render.render(write_still=True)
    print("DEBUG", sc.render.filepath)

if MODE == "stills":
    for fs in STILLS.split(","):
        f = int(fs)
        sc.frame_set(f)
        sc.render.filepath = os.path.join(OUT, "still_%03d.png" % f)
        bpy.ops.render.render(write_still=True)
        print("STILL", sc.render.filepath)
elif MODE == "anim":
    sc.frame_start = START
    sc.frame_end = END
    sc.render.filepath = os.path.join(OUT, "frames", "f_")
    bpy.ops.render.render(animation=True)
    print("ANIM DONE", START, END)

"""Rebuild the Liwa opening sequence offline with Blender's Python module.

Use Python 3.13 with bpy==5.3.1 and Pillow. From the repo root run
python tools/render_oasis.py --output dashboard/assets/descent
Use --frames 0 30 59 --width 720 --output /tmp/liwa for a quick preview.
"""

import argparse
import random
import tempfile
from math import atan2, sin, cos, pi, sqrt
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.noise import noise, fractal
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--frames", type=int, nargs="+", default=range(60))
parser.add_argument("--width", type=int, default=1280)
parser.add_argument("--samples", type=int, default=6)
parser.add_argument("--metal", action="store_true")
args = parser.parse_args()
args.output.mkdir(parents=True, exist_ok=True)
random.seed(63)
rand = random.uniform
tau = pi * 2
up = Vector((0, 0, 1))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
if args.metal:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    for device in prefs.devices:
        device.use = device.type == "METAL"
    scene.cycles.device = "GPU"
scene.cycles.samples = args.samples
scene.cycles.max_bounces = 2
scene.cycles.diffuse_bounces = 1
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = False
scene.render.use_persistent_data = True
scene.render.film_transparent = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = args.width
scene.render.resolution_y = int(args.width * 0.8)
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.world = bpy.data.worlds.new("Skylight")
scene.world.color = (0.37, 0.46, 0.57)


def sunlight(angle, strength, color):
    bpy.ops.object.light_add(type="SUN")
    lamp = bpy.context.object
    lamp.rotation_euler = Vector(angle).to_track_quat("Z", "Y").to_euler()
    lamp.data.angle = 0.08
    lamp.data.energy = strength
    lamp.data.color = color


sunlight((4, -1, 4), 6, (1, 0.79, 0.54))
sunlight((-2, 5, 2.5), 5.5, (1, 0.82, 0.44))
sunlight((1, -4, -0.45), 1.4, (1, 0.89, 0.74))


def material(name, color, grain=0, depth=0.01, rough=0.85, translucency=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = rough
    if translucency:
        emission = shader.inputs["Emission Color"]
        emission.default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = translucency
    if grain:
        tex = nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = grain
        tex.inputs["Detail"].default_value = 6
        tex.inputs["Roughness"].default_value = 0.68
        link(nodes.new("ShaderNodeTexCoord").outputs["Object"], tex.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Distance"].default_value = depth
        bump.inputs["Strength"].default_value = 0.65
        link(tex.outputs[0], bump.inputs["Height"])
        link(bump.outputs["Normal"], shader.inputs["Normal"])
        ramp = nodes.new("ShaderNodeValToRGB")
        a, b = ramp.color_ramp.elements
        a.position, b.position = 0.31, 0.72
        a.color = (*[c * 0.32 for c in color], 1)
        b.color = (*[c * 1.48 for c in color], 1)
        link(tex.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], shader.inputs["Base Color"])
    return m


stone = [
    material("Sandstone", color, 7, 0.036)
    for color in [
        (0.34, 0.16, 0.065),
        (0.54, 0.31, 0.15),
        (0.17, 0.073, 0.036),
        (0.28, 0.13, 0.05),
        (0.45, 0.235, 0.09),
    ]
]
sand = material("Dune sand", (0.75, 0.44, 0.19), 4, 0.016)
water = material("Irrigation channel", (0.011, 0.27, 0.25), 6, 0.005, 0.13)
bark = material("Bark", (0.20, 0.085, 0.025), 21, 0.023)
greens = [
    material("Fronds", col, rough=0.52, translucency=0.13)
    for col in [
        (0.018, 0.08, 0.014),
        (0.043, 0.14, 0.012),
        (0.083, 0.25, 0.012),
        (0.22, 0.35, 0.023),
        (0.37, 0.48, 0.04),
    ]
]
reed = material("Dry leaves", (0.43, 0.24, 0.052))
dates = material("Dates", (0.68, 0.19, 0.016))


class Geometry:
    def __init__(self, materials):
        self.materials = materials
        self.vertices, self.faces, self.indices = [], [], []

    def point(self, xyz):
        self.vertices.append(tuple(xyz))
        return len(self.vertices) - 1

    def face(self, points, index=0):
        self.faces.append(points)
        self.indices.append(index)

    def bridge(self, a, b, mat=0):
        for i in range(len(a)):
            self.face((a[i - 1], a[i], b[i], b[i - 1]), mat)

    def finish(self, name, smooth=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat in self.materials:
            mesh.materials.append(mat)
        mesh.polygons.foreach_set("material_index", self.indices)
        if smooth:
            mesh.polygons.foreach_set("use_smooth", [True] * len(self.faces))
        mesh.update()
        scene.collection.objects.link(bpy.data.objects.new(name, mesh))


def extent(a):
    return (
        1
        + 0.067 * sin(3 * a + 1.4)
        + 0.055 * cos(5 * a - 0.8)
        + 0.032 * sin(10 * a)
        + 0.016 * sin(21 * a)
    )


def radius(x, y):
    return sqrt((x / 4.7) ** 2 + (y / 3.35) ** 2) / extent(atan2(y / 3.35, x / 4.7))


def channel(x, y):
    return abs(x + 0.63 * y - 0.56 * sin(1.55 * y) - 0.16) - (0.39 + 0.095 * cos(y * 3))


def height(x, y):
    valley = min(1, max(0, channel(x, y) * 2.6))
    undulations = (
        0.09
        + 0.17 * noise((x * 0.63, y * 0.63, 1))
        + 0.083 * fractal((x * 1.6, y * 1.6, 0.4), 0.9, 2, 4)
    )
    return -0.095 + min(1, max(0, 0.46 + channel(x, y) * 7)) * 0.18 + valley * undulations


# Weathered surface, strata and a broken, narrowing underside.
land = Geometry([sand, *stone])
n = 384
angles = [i * tau / n for i in range(n)]
edge = [(4.7 * cos(a) * extent(a), 3.35 * sin(a) * extent(a)) for a in angles]
prev = [land.point((0, 0, height(0, 0)))] * n
for k in range(1, 134):
    ring = []
    for x, y in edge:
        x, y = x * k / 133, y * k / 133
        ring.append(land.point((x, y, height(x, y))))
    if k == 1:
        for j in range(n):
            land.face((prev[0], ring[j - 1], ring[j]))
    else:
        land.bridge(ring, prev)
    prev = ring
levels = [
    (0, 0.995, 1),
    (-0.14, 1, 2),
    (-0.25, 0.966, 1),
    (-0.29, 0.972, 3),
    (-0.42, 0.99, 4),
    (-0.73, 0.97, 5),
    (-0.81, 0.935, 3),
    (-0.89, 0.95, 2),
    (-1.22, 0.91, 1),
    (-1.5, 0.84, 4),
    (-1.57, 0.8, 3),
    (-1.65, 0.82, 2),
    (-1.85, 0.78, 5),
    (-2.26, 0.65, 4),
    (-2.5, 0.52, 3),
    (-2.62, 0.47, 1),
    (-2.87, 0.36, 4),
    (-3.5, 0.08, 3),
    (-3.55, 0.001, 4),
]
for level, scale, mat in levels:
    ring = []
    for x, y in edge:
        v = Vector((x, y, level))
        f = min(1, 0.25 - level)
        r = scale * (1 + f * (0.13 * fractal(v * 0.85, 0.85, 2, 5) + 0.035 * noise(v * 6)))
        z = level + f * (0.16 * noise(v * 0.45) + 0.066 * fractal(v * 1.65, 0.8, 2, 4)) + x * 0.023
        ring.append(land.point((x * r + 0.22 * level, y * r, z)))
    land.bridge(ring, prev, mat)
    prev = ring
land.finish("Island")
stream = Geometry([water])
# Clip the water to the banks, so it never sticks through sandstone strata.
prev = None
for row in range(181):
    y = -3.6 + row * 0.04
    center = -0.63 * y + 0.56 * sin(1.55 * y) + 0.16
    bank = -channel(center, y) + 0.15
    strip = []
    for col in range(59):
        x = center + bank * (col / 29 - 1)
        strip.append(stream.point((x, y, 0)) if radius(x, y) < 0.999 else None)
    if prev:
        for col in range(1, len(strip)):
            quad = (prev[col - 1], prev[col], strip[col], strip[col - 1])
            if None not in quad:
                stream.face(quad)
    prev = strip
stream.finish("Canal")

# Talus and outcrops. Keep the rock faces angular and the stream bed open.
stones = Geometry(stone + [dates])


def boulder(center, size, mat, facets=8):
    x, y, z = center
    w, h, d = size
    prev = None
    a0 = rand(0, tau)
    for zscale, r in [(-1, 0.4), (-0.45, 1), (0.47, 0.94), (0.94, 0.52)]:
        ring = []
        for i in range(facets):
            a = a0 + (i + rand(-0.16, 0.16)) * tau / facets
            s = r * rand(0.78, 1.16)
            ring.append(
                stones.point(
                    (x + cos(a) * w * s, y + sin(a) * h * s, z + d * (zscale + rand(-0.16, 0.16)))
                )
            )
        if prev:
            stones.bridge(prev, ring, mat)
        else:
            stones.face(tuple(reversed(ring)), mat)
        prev = ring
    stones.face(ring, mat)


for i in range(4400):
    a = rand(0, tau)
    r = rand(0.91, 1) if i < 300 else sqrt(random.random())
    x, y = 4.7 * cos(a) * extent(a) * r, 3.35 * sin(a) * extent(a) * r
    if channel(x, y) < -0.04:
        continue
    size = rand(0.04, 0.25) if i < 300 else rand(0.009, 0.058)
    boulder(
        (x, y, height(x, y) - size * 0.3),
        (size, size * rand(0.65, 1), size * rand(0.43, 0.95)),
        random.randrange(5),
        5,
    )
for i in range(480):
    a = rand(0, tau)
    z, scale, mat = random.choice(levels[4:-2])
    r = scale * extent(a) * 0.96
    s = rand(0.12, 0.43)
    boulder(
        (cos(a) * 4.7 * r + 0.22 * z, sin(a) * 3.35 * r, z), (s, s * 0.96, s * rand(0.55, 1.1)), mat - 1
    )

trees = Geometry([bark, reed])
foliage = Geometry([*greens, reed])


def palm(x, y, h):
    base = Vector((x, y, height(x, y) - 0.05))
    lean = Vector((rand(-0.2, 0.2), rand(-0.18, 0.18), 0))

    def stem(t):
        return base + up * (t * h) + lean * h * (t - 0.55 * t * t)

    prev = None
    for k in range(46):
        t = k / 45
        radius = h * (0.035 + 0.016 * abs(2 * t - 1) ** 4) * (0.85 if k % 2 else 1.06)
        ring = [
            trees.point(stem(t) + Vector((cos(a) * radius, sin(a) * radius, rand(-0.014, 0.014))))
            for a in angles[::32]
        ]
        if prev:
            trees.bridge(prev, ring)
        prev = ring
    for k in range(6):
        a = rand(0, tau)
        boulder(
            stem(0.88) + Vector((cos(a) * 0.074, sin(a) * 0.074, 0)) * h,
            (0.042 * h, 0.042 * h, 0.074 * h),
            5,
            5,
        )

    for j in range(38):
        a = j * 2.39996 + rand(-0.12, 0.12)
        axis = Vector((cos(a), sin(a), 0))
        side = Vector((-axis.y, axis.x, 0))
        growth = j / 38
        length = h * rand(0.51, 0.76)
        rise = 0.21 + growth * 0.88
        bend = rand(0.5, 0.75)

        def leaf(t):
            return stem(0.9 + growth * 0.14) + length * (
                axis * t * (1 - 0.84 * growth**4) + up * (rise * t - bend * t**2)
            )

        tint = random.choice([0, 1, 1, 2, 2, 3]) if j > 4 else random.choice([0, 1, 5])
        for k in range(26):
            t = k / 26
            width = length * (1 - t) * 0.008
            root, end = leaf(t), leaf(t + 1 / 26)
            foliage.face(
                [
                    foliage.point(p)
                    for p in [
                        root - side * width,
                        end - side * width,
                        end + side * width,
                        root + side * width,
                    ]
                ],
                tint,
            )
            if k < 3:
                continue
            for sign in (-1, 1):
                vector = side * sign * rand(0.5, 0.83) + axis * 0.65 - up * rand(0.18, 0.65)
                span = length * rand(0.12, 0.23) * sin(t * pi) ** 0.55
                mid = root + vector * span * 0.5 + up * span * 0.14
                tip = root + vector * span
                w = (end - root) * rand(0.34, 0.7)
                foliage.face([foliage.point(v) for v in [root, mid - w, tip, mid + w]], tint)


for loc in [
    (2.58, -0.36, 2.24),
    (3.3, 0.55, 1.66),
    (1.55, 0.55, 1.52),
    (0.8, 1.43, 1.16),
    (2.6, 1.89, 1.42),
    (3.61, -0.76, 0.86),
    (-1.5, -1.2, 1.36),
    (-2.42, -1.07, 0.98),
    (-2.9, 0.36, 1.49),
    (-2.17, 0.86, 1.1),
    (-3.7, -0.55, 0.68),
    (-0.44, -2.13, 0.7),
    (0.73, -2.26, 0.46),
    (2.44, -1.52, 0.84),
    (0.14, 0.27, 0.59),
    (-1.4, 2.22, 0.91),
]:
    palm(*loc)

for i in range(7400):
    x, y = rand(-4.7, 4.7), rand(-3.35, 3.35)
    if radius(x, y) > 0.99 or channel(x, y) < 0.06:
        continue
    field = -1.8 < x < -0.47 and -1.2 < y < 0.9
    if field:
        x = round(x * 4) / 4
    elif noise((x * 1.6, y * 1.6, 5)) < -0.03 and channel(x, y) > 0.31:
        continue
    z = height(x, y)
    h = rand(0.045, 0.19) * (0.98 if field else 1)
    tint = random.choice([0, 1, 2, 2, 3, 4]) if not field else 2
    for k in range(12):
        a = rand(0, tau)
        base = Vector((x + rand(-0.06, 0.06), y + rand(-0.06, 0.06), z - 0.045))
        tip = base + Vector((cos(a), sin(a), rand(0.6, 1.35))) * h
        mid = (base + tip) / 2 + up * h * 0.28
        side = Vector((-sin(a), cos(a), 0)) * h * rand(0.06, 0.19)
        foliage.face([foliage.point(p) for p in [base, mid - side, tip, mid + side]], tint)
trees.finish("Palm trunks")
foliage.finish("Palm canopy and crops")
stones.finish("Boulders")

bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.lens = 54
with tempfile.TemporaryDirectory() as temp:
    for frame in args.frames:
        t = frame / 59
        pitch = 0.39 + 0.82 * t
        az = -0.16 + 0.85 * t
        target = Vector((0.1, -0.25 * t, -0.15 * (1 - t)))
        direction = Vector((sin(az) * cos(pitch), -cos(az) * cos(pitch), sin(pitch)))
        camera.location = target + direction * (17.9 - 2.1 * t + 3.6 * t * t)
        camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(Path(temp) / "frame.png")
        bpy.ops.render.render(write_still=True)
        with Image.open(scene.render.filepath) as image:
            image.save(args.output / f"{frame:02}.webp", quality=88 if not frame else 78, method=4)
        print("Completed frame", frame, flush=True)

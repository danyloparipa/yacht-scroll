# Builds M/Y CO (Benetti Oasis 40M, GA BO119) in Blender, renders previews and exports a GLB for the website.
# Run: Blender -b -P co_yacht.py -- <outdir> [preview]
# Axes: x stern 0 -> bow 40.8 m, y to port, z up from the waterline. All numbers in metres, read off the 1:75 GA.
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '/tmp'
PREVIEW = len(argv) > 1 and argv[1] == 'preview'

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def interp(pts, x):
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1: return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]
def smooth(t): t = max(0, min(1, t)); return t * t * (3 - 2 * t)

# ---------------- materials (Principled only, so they survive glTF export)
def mat(name, col, rough=0.4, metal=0.0, coat=0.0, alpha=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat and 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = coat
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: m.blend_method = 'BLEND'
    return m
M = dict(
    hull=mat('hull_white', (0.86, 0.87, 0.88), 0.16, coat=0.6),
    glass=mat('glass_dark', (0.012, 0.016, 0.02), 0.04, 0.55),
    teak=mat('teak', (0.30, 0.18, 0.10), 0.62),
    top=mat('hardtop_grey', (0.055, 0.062, 0.07), 0.38),
    black=mat('black', (0.012, 0.012, 0.014), 0.32),
    steel=mat('steel', (0.75, 0.77, 0.79), 0.18, 1.0),
    cush=mat('cushion', (0.70, 0.67, 0.61), 0.9),
    water=mat('pool_water', (0.06, 0.42, 0.48), 0.04),
    rail=mat('rail_glass', (0.55, 0.66, 0.70), 0.05, alpha=0.28),
    stripe=mat('stripe_dark', (0.02, 0.03, 0.045), 0.3),
    name=mat('name_letters', (0.05, 0.055, 0.06), 0.3, 0.6),
)

def obj(name, me, m=None, smooth_angle=None):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if m: me.materials.append(m)
    if smooth_angle is not None:
        for p in me.polygons: p.use_smooth = True
        es = o.modifiers.new('split', 'EDGE_SPLIT'); es.split_angle = math.radians(smooth_angle)
    return o

# ---------------- hull lines
HB = [(0, 3.95), (2, 4.15), (4, 4.2), (26, 4.2), (28, 4.14), (30, 4.06), (32, 3.85), (34, 3.5), (35, 3.3), (36, 3.0), (37, 2.6), (38, 2.15), (39, 1.6), (39.8, 1.0), (40.4, 0.45), (40.8, 0.08)]
KEEL = [(0, -0.4), (4, -0.95), (10, -1.6), (14, -1.95), (30, -1.95), (35, -1.6), (37.5, -1.0), (39.0, -0.25), (39.7, 0.4), (40.3, 1.6), (40.8, 4.0)]
# sheer: beach club 1.0 aft, main aft deck 2.7, hull shell up to 4.6 from the salon forward, rising to 4.95 at the stem
TOP = [(0, 1.0), (5.55, 1.0), (5.6, 2.7), (8.55, 2.7), (8.6, 4.6), (33, 4.6), (37, 4.78), (40.8, 4.98)]
T = [0.0, 0.03, 0.08, 0.16, 0.28, 0.42, 0.58, 0.74, 0.88, 0.96, 1.0]
W = [0.0, 0.32, 0.6, 0.8, 0.92, 0.975, 0.995, 1.0, 1.0, 0.997, 0.99]  # round bilge, slight flare to the sheer

def section(x):
    zt = interp(TOP, x); zk = interp(KEEL, x)
    if zk > zt - 0.3: zk = zt - 0.3
    pts = []
    for t, w in zip(T, W):
        z = zk + t * (zt - zk)
        rake = (1 - t) * 0.7 if x > 34 else 0.0   # stem rakes back below the sheer
        pts.append((x, max(0.03, interp(HB, min(40.8, x + rake))) * w, z))
    return pts
def hb_at(x, z):
    # hull half-breadth at height z on station x (used to lay glazing and portholes on the skin)
    s = section(x)
    for (x0, y0, z0), (x1, y1, z1) in zip(s, s[1:]):
        if z0 <= z <= z1: return y0 + (y1 - y0) * (z - z0) / max(1e-6, z1 - z0)
    return s[-1][1]

xs = sorted(set([round(x, 3) for x in [0, 0.15, 0.4] + [i * 0.25 for i in range(2, 22)] + [5.55, 5.6] + [5.6 + i * 0.25 for i in range(1, 12)] + [8.55, 8.6] + [8.6 + i * 0.25 for i in range(1, 129)] + [40.7, 40.8] if x <= 40.8]))
bm = bmesh.new(); rings = []
for x in xs:
    half = section(x)
    ring = [bm.verts.new((p[0], -p[1], p[2])) for p in reversed(half[1:])] + [bm.verts.new(half[0])] + [bm.verts.new(p) for p in half[1:]]
    rings.append(ring)
deck_faces = []
for a, b in zip(rings, rings[1:]):
    for i in range(len(a) - 1): bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    deck_faces.append(bm.faces.new((a[-1], b[-1], b[0], a[0])))
bm.faces.new(list(rings[0])); bm.faces.new(list(reversed(rings[-1])))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('hull'); bm.to_mesh(me); bm.free()
hull = obj('HULL', me, M['hull'], 38)
me.materials.append(M['teak'])
for p in me.polygons:
    if p.normal.z > 0.9 and p.center.z > 0.5 and p.center.x < 8.5: p.material_index = 1  # aft decks teak

def prism_xy(name, pts, z0, z1, m, bevel=0.0, seg=3):
    bm = bmesh.new(); vs = [bm.verts.new((x, y, z0)) for x, y in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z = z1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = obj(name, me, m)
    if bevel: b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False
    return o
def prism_xz(name, pts, y0, y1, m, bevel=0.0):
    bm = bmesh.new(); vs = [bm.verts.new((x, y0, z)) for x, z in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.y = y1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = obj(name, me, m)
    if bevel: b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    return o
def rounded(x0, x1, hw, rf=0.0, ra=0.0, n=14):
    pts = [(x0 + ra * hw, -hw)]
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi * i / n; pts.append((x1 - rf * hw + rf * hw * math.cos(a), hw * math.sin(a)))
    for i in range(n + 1):
        a = math.pi / 2 + math.pi * i / n; pts.append((x0 + ra * hw + ra * hw * math.cos(a), hw * math.sin(a)))
    out = []
    for p in pts:
        if not out or abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) > 1e-4: out.append(p)
    if abs(out[0][0] - out[-1][0]) + abs(out[0][1] - out[-1][1]) < 1e-4: out.pop()
    return out
def hull_plan(x0, x1, inset, z=4.6, step=0.3):
    n = max(2, int((x1 - x0) / step) + 1); xs = [x0 + (x1 - x0) * i / (n - 1) for i in range(n)]
    return [(x, -(hb_at(x, z) - inset)) for x in xs] + [(x, hb_at(x, z) - inset) for x in reversed(xs)]

# ---------------- glazing laid on the hull skin (both sides): a strip between bottom(x) and top(x)
def skin_strip(name, x0, x1, bot, top, m, off=0.018, nx=80, nz=6):
    bm = bmesh.new()
    for s in (-1, 1):
        grid = []
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx; zb, zt = bot(x), top(x)
            if zt < zb: zt = zb
            col = []
            for j in range(nz + 1):
                z = zb + (zt - zb) * j / nz
                col.append(bm.verts.new((x, s * (hb_at(x, z) + off), z)))
            grid.append(col)
        for i in range(nx):
            for j in range(nz):
                q = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
                bm.faces.new(q if s > 0 else tuple(reversed(q)))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return obj(name, me, m, 50)
def taper(x, x0, x1, a0, a1):
    # 0 in the middle of a strip, rising to 1 over a0 metres at the aft end and a1 metres at the forward end
    if x < x0 + a0: return 1 - smooth((x - x0) / a0)
    if x > x1 - a1: return smooth((x - (x1 - a1)) / a1)
    return 0.0
# main deck: one long band, pointed at both ends, as in her photographs
skin_strip('GLASS_main', 11.2, 36.6, lambda x: 3.02 + 1.12 * taper(x, 11.2, 36.6, 1.6, 4.2) ** 1.6, lambda x: 4.16 - 0.04 * taper(x, 11.2, 36.6, 1.6, 4.2), M['glass'])
# the "smile" below the band, amidships
skin_strip('GLASS_smile', 26.6, 31.6, lambda x: 3.02 - 0.46 * math.sin(math.pi * (x - 26.6) / 5.0) ** 0.8, lambda x: 3.03, M['glass'], nx=40, nz=3)
# aft main deck window, swept
skin_strip('GLASS_aft', 8.9, 11.0, lambda x: 3.2 + 0.7 * smooth((x - 8.9) / 2.1) * 0, lambda x: 4.1, M['glass'], nx=20, nz=4)
# lower deck guest windows and the dark waterline stripe
skin_strip('GLASS_low_a', 15.7, 19.5, lambda x: 0.8, lambda x: 1.36, M['glass'], nx=30, nz=2)
skin_strip('GLASS_low_b', 21.4, 25.6, lambda x: 0.8, lambda x: 1.36, M['glass'], nx=30, nz=2)
skin_strip('STRIPE_wl', 0.3, 39.4, lambda x: 0.18, lambda x: 0.34, M['stripe'], nx=160, nz=1, off=0.012)
skin_strip('STRIPE_sheer', 8.8, 39.6, lambda x: interp(TOP, x) - 0.2, lambda x: interp(TOP, x) - 0.14, M['stripe'], nx=160, nz=1, off=0.012)
# portholes
pm = bpy.data.meshes.new('porthole'); bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=True, segments=24, radius=0.17); bm.to_mesh(pm); bm.free()
for i, x in enumerate([27.4, 27.9, 29.3, 29.8, 31.2, 32.8, 33.3]):
    for s in (-1, 1):
        o = obj(f'PORT_{i}_{s}', pm, M['glass'] if not pm.materials else None)
        o.location = (x, s * (hb_at(x, 1.25) + 0.02), 1.25); o.rotation_euler = (math.pi / 2 * -s, 0, 0)
# the name, both sides, under the sheer amidships
for s in (-1, 1):
    cu = bpy.data.curves.new(f'NAME_{s}', 'FONT'); cu.body = 'CO'; cu.size = 0.42; cu.extrude = 0.012; cu.align_x = 'CENTER'; cu.space_character = 1.15
    o = bpy.data.objects.new(f'NAME_{s}', cu); sc.collection.objects.link(o); cu.materials.append(M['name'])
    o.location = (20.5, s * (hb_at(20.5, 4.35) + 0.02), 4.22); o.rotation_euler = (math.pi / 2, 0, 0 if s < 0 else math.pi)

# ---------------- aft: wings, main aft deck, salon glass, beach club
for s in (-1, 1):
    pts = [(1.6, 1.0)] + [(1.6 + 7.0 * k / 20, 1.0 + 3.6 * smooth(k / 20) ** 1.25) for k in range(1, 21)] + [(8.6, 1.0)]
    y = s * 4.18
    prism_xz(f'WING_{s}', pts, y - s * 0.22, y, M['hull'], 0.04)
prism_xy('AFT_main_deck', hull_plan(5.6, 8.6, 0.25, 2.7), 2.55, 2.72, M['teak'])
prism_xy('SALON_aft_glass', [(8.5, -3.7), (8.62, -3.7), (8.62, 3.7), (8.5, 3.7)], 2.72, 4.45, M['glass'])
prism_xy('POOL_rim', rounded(0.8, 3.6, 1.45, 0.3, 0.3), 1.0, 1.14, M['hull'], 0.03)
prism_xy('POOL_water', rounded(0.95, 3.45, 1.3, 0.3, 0.3), 1.0, 1.15, M['water'])
prism_xy('BEACH_sunpad', rounded(4.0, 5.3, 1.6, 0.1, 0.1), 1.0, 1.38, M['cush'], 0.07)
for k, x in enumerate((5.6, 5.95, 6.3)): prism_xy(f'STEP_{k}', [(x - 0.35, -1.6), (x, -1.6), (x, 1.6), (x - 0.35, 1.6)], 1.0, 1.0 + 0.55 * (k + 1), M['teak'])

# ---------------- upper deck
prism_xy('UPPER_aft_deck', hull_plan(7.0, 11.8, 0.05, 4.6), 4.38, 4.62, M['hull'], 0.03)
prism_xy('UPPER_aft_teak', hull_plan(7.2, 11.8, 0.3, 4.6), 4.62, 4.64, M['teak'])
prism_xy('UPPER_house_base', rounded(11.6, 30.4, 3.7, 0.95, 0.0, 18), 4.6, 5.0, M['hull'], 0.04)
prism_xy('UPPER_house_glass', rounded(11.75, 30.2, 3.6, 0.95, 0.0, 18), 5.0, 6.42, M['glass'])
# the overhanging roof (sun deck floor): thick white visor with a soft edge, wider and longer than the house
prism_xy('VISOR', rounded(10.4, 31.4, 4.05, 0.85, 0.3, 20), 6.42, 6.86, M['hull'], 0.12, 4)
prism_xy('SUN_teak', rounded(10.9, 30.6, 3.7, 0.8, 0.3, 20), 6.86, 6.88, M['teak'])
prism_xy('FORE_teak', hull_plan(30.6, 38.9, 0.28, 4.6), 4.6, 4.62, M['teak'])

def box(name, c0, c1, m, bevel=0.0):
    (x0, y0, z0), (x1, y1, z1) = c0, c1
    return prism_xy(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, m, bevel)
# glass balustrades
for s in (-1, 1):
    box(f'RAIL_sun_{s}', (11.2, s * 3.75 - 0.02, 6.88), (28.6, s * 3.75 + 0.02, 7.9), M['rail'])
    box(f'RAIL_upaft_{s}', (7.3, s * 4.05 - 0.02, 4.64), (11.6, s * 4.05 + 0.02, 5.65), M['rail'])
box('RAIL_sun_aft', (11.1, -3.75, 6.88), (11.16, 3.75, 7.9), M['rail'])
box('RAIL_upaft_aft', (7.2, -4.0, 4.64), (7.26, 4.0, 5.65), M['rail'])
# sun deck furniture
prism_xy('SUN_lounge_aft', rounded(11.6, 14.6, 2.8, 0.15, 0.15), 6.88, 7.32, M['cush'], 0.08)
prism_xy('SUN_pads', rounded(23.6, 28.4, 2.4, 0.3, 0.1), 6.88, 7.25, M['cush'], 0.08)
prism_xy('SUN_bar', rounded(18.2, 21.0, 0.6, 0.5, 0.5), 6.88, 7.95, M['top'], 0.05)
# upper aft deck sofa and table
prism_xy('UPAFT_sofa', [(9.4, -2.6), (11.4, -2.6), (11.4, 2.6), (9.4, 2.6)], 4.64, 5.1, M['cush'], 0.08)
bpy.ops.mesh.primitive_cylinder_add(radius=0.9, depth=0.08, location=(8.6, 0, 5.3)); t = bpy.context.active_object; t.name = 'UPAFT_table'; t.data.materials.append(M['teak'])

# ---------------- hardtop, swept supports, the black arch with two domes and the mast
prism_xy('HARDTOP', rounded(12.0, 26.8, 3.35, 0.55, 0.25, 16), 9.0, 9.24, M['top'], 0.06)
for s in (-1, 1):
    pts = [(18.9, 6.88), (21.3, 6.88), (18.5, 9.02), (16.7, 9.02)]
    prism_xz(f'HT_strut_{s}', pts, s * 2.95 - 0.15, s * 2.95 + 0.15, M['top'], 0.04)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.06, depth=2.14, location=(12.5, s * 3.0, 7.95)); p = bpy.context.active_object; p.name = f'HT_post_{s}'; p.data.materials.append(M['steel'])
    box(f'ARCH_leg_{s}', (15.9, s * 1.05 - 0.13, 9.24), (16.9, s * 1.05 + 0.13, 10.45), M['black'], 0.03)
box('ARCH_deck', (15.6, -2.5, 10.45), (17.2, 2.5, 10.6), M['black'], 0.03)
for s in (-1, 1):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.64, depth=0.55, location=(16.4, s * 1.85, 10.88), vertices=48); d = bpy.context.active_object; d.name = f'DOME_base_{s}'; d.data.materials.append(M['black'])
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.64, location=(16.4, s * 1.85, 11.15), segments=48, ring_count=24); d = bpy.context.active_object; d.name = f'DOME_top_{s}'; d.data.materials.append(M['black'])
    for p in d.data.polygons: p.use_smooth = True
bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=5.4, location=(16.4, 0, 13.3), vertices=16); m_ = bpy.context.active_object; m_.name = 'MAST'; m_.data.materials.append(M['black'])
box('MAST_spreader_a', (16.3, -1.2, 14.4), (16.5, 1.2, 14.5), M['black'])
box('MAST_spreader_b', (16.3, -0.8, 15.3), (16.5, 0.8, 15.38), M['black'])
box('RADAR_pedestal', (16.15, -0.25, 11.6), (16.65, 0.25, 11.95), M['black'])
radar = box('RADAR', (15.2, -0.09, 11.95), (17.6, 0.09, 12.1), M['black'])
for v in radar.data.vertices: v.co -= Vector((16.4, 0, 12.02))
radar.location = (16.4, 0, 12.02)  # pivot at its centre so the website can spin it

# ---------------- foredeck: jacuzzi, sunpad, sofas, bow rail
prism_xy('JACUZZI_rim', rounded(33.4, 36.0, 1.1, 1.0, 1.0, 24), 4.6, 5.0, M['hull'], 0.05)
prism_xy('JACUZZI_water', rounded(33.6, 35.8, 0.92, 1.0, 1.0, 24), 4.6, 4.96, M['water'])
prism_xy('FORE_pad', rounded(31.0, 33.0, 1.7, 0.1, 0.1), 4.62, 5.02, M['cush'], 0.08)
for s in (-1, 1): prism_xy(f'FORE_sofa_{s}', rounded(30.9, 33.1, 0.5, 0.3, 0.3), 4.62, 5.12, M['cush'], 0.08)
for s in (-1, 1):
    cu = bpy.data.curves.new(f'BOWRAIL_{s}', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.03; cu.bevel_resolution = 2
    sp = cu.splines.new('POLY'); n = 30; sp.points.add(n - 1)
    for i in range(n):
        x = 30.6 + i * (40.3 - 30.6) / (n - 1); sp.points[i].co = (x, s * (hb_at(x, 4.6) - 0.12), interp(TOP, x) + 0.95, 1)
    o = bpy.data.objects.new(f'BOWRAIL_{s}', cu); sc.collection.objects.link(o); cu.materials.append(M['steel'])

# ---------------- previews
if PREVIEW:
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; sky = w.node_tree.nodes.new('ShaderNodeTexSky')
    try: sky.sky_type = 'MULTIPLE_SCATTERING'
    except Exception:
        try: sky.sky_type = 'NISHITA'
        except Exception: pass
    sky.sun_elevation = math.radians(38); sky.sun_rotation = math.radians(140)
    w.node_tree.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 0.35
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
    sun.data.energy = 3.2; sun.data.angle = math.radians(1.5); sun.rotation_euler = (math.radians(52), 0, math.radians(-130))
    sea = bpy.data.meshes.new('sea'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=600); bm.to_mesh(sea); bm.free()
    so = obj('SEA', sea, mat('sea', (0.006, 0.035, 0.06), 0.12)); so.location = (20, 0, 0.0)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    try: sc.cycles.device = 'GPU'; bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'METAL'; bpy.context.preferences.addons['cycles'].preferences.get_devices(); [setattr(d, 'use', True) for d in bpy.context.preferences.addons['cycles'].preferences.devices]
    except Exception: sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.view_settings.view_transform = 'AgX'
    for name, loc in [('p1_aft_quarter', (-22, -30, 17)), ('p2_bow_quarter', (68, -30, 13)), ('p3_side', (20.4, -62, 7)), ('p4_high', (-6, 34, 40))]:
        cam.location = loc; d = Vector((20.4, 0, 4.5)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)

# ---------------- export (yacht only)
for o in list(sc.objects):
    if o.name in ('SEA', 'sun', 'cam'): o.select_set(False)
    else: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'co.glb'), export_format='GLB', use_selection=True, export_apply=True, export_cameras=False, export_lights=False, export_yup=True)
print('DONE', len(sc.objects))

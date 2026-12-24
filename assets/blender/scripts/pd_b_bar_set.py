"""Entrega B - set de barra: barra de potencia, disco calibrado y collar.
Idempotente: vuelve a crear todo con prefijo PD_/MAT_ en la escena propia PD_Dev.
En segundo plano (blender -b) además guarda el .blend y exporta los tres .glb crudos; en una sesión con ventana solo construye.

DIMENSIONES PROVISIONALES (referencia de barra de potencia estándar). NO son datos confirmados de Power Dragon:
se reemplazan con la ficha del producto. También son provisionales el paso del
moleteado, los anillos de marca, el relieve del disco y el tipo de collar. El rótulo del disco (peso, colores, marcas de
calibración, logo) está vacío a propósito: pendiente de ficha."""
import bpy, bmesh, math, sys, os, importlib
import numpy as np
from mathutils import Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import pd_common as pc
importlib.reload(pc)

sc = pc.get_scene()
pc.purge(("PD_B_", "PD_barra", "PD_disco", "PD_collar", "PD_stage_B", "PD_img_barra", "PD_img_disco", "MAT_barra", "MAT_disco", "MAT_collar",
          "MAT_stage_B", "PD_World_B"))
RED = pc.hex_rgba(pc.BRAND_RED_HEX)

# ------------------------------------------------------------------ provisional dimensions (metres)
R_SHAFT, R_SLEEVE = 0.0145, 0.0250
X_STOP = 0.670                      # outer face of the sleeve shoulder: plates rest here
R_PLATE, R_BORE, R_BUSH = 0.2250, 0.0253, 0.0310
T_HUB, T_BUSH = 0.0145, 0.0148      # half thickness of the plate hub and of its bushing (bushings touch each other)
LABEL_R0, LABEL_R1, X_WEB = 0.0900, 0.1960, 0.0100
W_COLLAR, R_COLLAR = 0.0130, 0.0430  # collar half width and outer radius
PLATES_PER_SIDE = 2
AXIS_Z = R_PLATE                    # the loaded bar rests on its plates

# ------------------------------------------------------------------ materials
KNURL_AROUND = 56                                       # diamonds around the shaft (integer, so there is no seam)
CELL_V = 2 * math.pi * R_SHAFT / KNURL_AROUND           # diamond size around the shaft
CELL_U = CELL_V / math.tan(math.radians(30))            # diamond size along the shaft: grooves at 30 deg to the axis
KNURL_PITCH = CELL_U * math.sin(math.radians(30))       # distance between parallel grooves (about 1.41 mm)
TILE_CELLS = (4, 8)                                     # diamonds per tile (along, around); 56 / 8 = 7 tiles around
KNURL_TILE = (CELL_U * TILE_CELLS[0], CELL_V * TILE_CELLS[1])


def knurl_height(size=512, seed=7):
    """Pyramids left by two families of crossed V grooves; tileable. Slight per-groove depth variation."""
    v, u = np.mgrid[0:size, 0:size] / size
    a, b = u * TILE_CELLS[0], v * TILE_CELLS[1]
    rng = np.random.default_rng(seed)
    out = []
    for s in (a + b, a - b):
        n = np.floor(s + 0.5).astype(int)
        dist = np.abs(s - np.round(s)) * 2              # 0 in the groove, 1 half way between grooves
        # (i, j) -> (i + 4, j) and (i, j + 8) shift the index by 4 and 8: a period of 4 keeps the tile closed
        out.append(dist + rng.uniform(0.0, 0.10, 4)[n % 4])
    h = np.minimum(np.minimum(out[0], out[1]), 0.90)    # tips slightly blunted
    return np.clip((h - 0.06) / 0.84, 0, 1)


m_steel = pc.make_mat("MAT_barra-potencia_steel", (0.16, 0.16, 0.168, 1), 1.0, 0.32)
m_knurl = pc.make_mat("MAT_barra-potencia_knurl", (0.25, 0.25, 0.26, 1), 1.0, 0.42)
img_knurl = pc.tile_normal_image("PD_img_barra-potencia_normal_512", knurl_height(), KNURL_TILE, 0.00036)
pc.apply_tile_normal(m_knurl, img_knurl, KNURL_TILE)
m_sleeve = pc.make_mat("MAT_barra-potencia_sleeve", (0.78, 0.79, 0.81, 1), 1.0, 0.17)
m_paint = pc.make_mat("MAT_disco-calibrado_paint", (0.056, 0.058, 0.063, 1), 0.0, 0.27)
m_label = pc.make_mat("MAT_disco-calibrado_label", (0.078, 0.080, 0.085, 1), 0.0, 0.36)
m_bush = pc.make_mat("MAT_disco-calibrado_bushing", (0.60, 0.61, 0.63, 1), 1.0, 0.26)
m_turned = pc.make_mat("MAT_disco-calibrado_hub", (0.40, 0.405, 0.42, 1), 1.0, 0.44)   # bare turned steel, provisional finish
TURN_TILE = (0.0032, 0.0032)
_ridge = np.convolve(np.tile(np.random.default_rng(3).uniform(0, 1, 128), 3), np.ones(5) / 5, mode='same')[128:256]
img_turned = pc.tile_normal_image("PD_img_disco-calibrado_normal_128", np.tile(_ridge, (8, 1)), TURN_TILE, 0.000022)
pc.apply_tile_normal(m_turned, img_turned, TURN_TILE)
m_cbody = pc.make_mat("MAT_collar-barra_body", (0.36, 0.365, 0.38, 1), 1.0, 0.33)
m_chard = pc.make_mat("MAT_collar-barra_hardware", (0.115, 0.115, 0.122, 1), 1.0, 0.34)
m_clever = pc.make_mat("MAT_collar-barra_lever", RED, 0.0, 0.34)
for m in (m_steel, m_knurl, m_sleeve, m_paint, m_label, m_bush, m_turned, m_cbody, m_chard, m_clever):
    m.use_backface_culling = True                       # exports as single-sided: cheaper on phones

# ------------------------------------------------------------------ collections
root = pc.collection("PD_B_set-de-barra", sc)
c_bar = pc.collection("PD_B_barra-potencia", sc, root)
c_plate = pc.collection("PD_B_disco-calibrado", sc, root)
c_collar = pc.collection("PD_B_collar-barra", sc, root)
c_show = pc.collection("PD_B_assembly", sc, root)
c_stage = pc.collection("PD_B_stage", sc, root)


# ------------------------------------------------------------------ mesh helpers
def area_normals(me, angle_deg=50.0):
    """Area-weighted corner normals: flat faces stay flat and only the small fillets carry the gradient."""
    cos_t = math.cos(math.radians(angle_deg))
    nrm = [p.normal.copy() for p in me.polygons]
    wn = [p.normal * p.area for p in me.polygons]
    at_vert = [[] for _ in me.vertices]
    for p in me.polygons:
        for v in p.vertices:
            at_vert[v].append(p.index)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    out = []
    for p in me.polygons:
        for v in p.vertices:
            n = wn[p.index].copy()
            for q in at_vert[v]:
                if q != p.index and nrm[q].dot(nrm[p.index]) > cos_t:
                    n += wn[q]
            out.append(n.normalized())
    me.normals_split_custom_set(out)
    return me


def finish(me, dz):
    """Apply the offset that puts the product origin at its base, then set the normals."""
    me.transform(Matrix.Translation((0, 0, dz)))
    me.update()
    return area_normals(me)


def mirror_x(profile):
    return [(-x, r) for (x, r) in reversed(profile)]


def box_bm(size, center, bevel, segments=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, calc_uvs=True)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, profile=0.5, affect='EDGES')
    bmesh.ops.translate(bm, vec=center, verts=bm.verts)
    return bm


def cyl_bm(radius, length, axis, center, seg=24, bevel=0.0005):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=radius, radius2=radius, depth=length, calc_uvs=True)
    if bevel:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-7]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=2, profile=0.5, affect='EDGES')
    if axis != 'Z':
        ax, ang = {'X': ('Y', math.pi / 2), 'Y': ('X', math.pi / 2)}[axis]
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, ax))
    bmesh.ops.translate(bm, vec=center, verts=bm.verts)
    return bm


def sweep_bm(path, half_w, half_t, n=16, power=3.2):
    """Sweep a rounded rectangle (half_w along X, half_t in plane) along a path in the YZ plane, with closed ends."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    path = np.asarray(path)
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    rings = []
    for i, (y, z) in enumerate(path):
        ny, nz = -tan[i][1], tan[i][0]
        ring = []
        for k in range(n):
            t = 2 * math.pi * (k + 0.5) / n
            c, s = math.cos(t), math.sin(t)
            a = math.copysign(abs(c) ** (2 / power), c) * half_w[i]
            b = math.copysign(abs(s) ** (2 / power), s) * half_t[i]
            ring.append(bm.verts.new((a, y + ny * b, z + nz * b)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            f = bm.faces.new((rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]))
            for lp, uv in zip(f.loops, ((length[i], k), (length[i], k + 1), (length[i + 1], k + 1), (length[i + 1], k))):
                lp[uvl].uv = (uv[0], uv[1] / n * 0.03)
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def join(name, parts):
    """Join bmeshes / meshes into one mesh with a single material slot and a UVMap layer."""
    out = bmesh.new()
    out.loops.layers.uv.new("UVMap")
    for p in parts:
        me = p
        if isinstance(p, bmesh.types.BMesh):
            me = bpy.data.meshes.new("PD_B_tmp"); p.to_mesh(me); p.free()
        if me.uv_layers:
            me.uv_layers[0].name = "UVMap"
        out.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); out.to_mesh(me); out.free()
    return me


# ------------------------------------------------------------------ bar (axis = X, centred; origin at the base)
BAR_DZ = 0.0315
RING = 0.405                                            # smooth ring marks, half distance (provisional)
zones = [(-0.660, 0), (-0.600, 1), (-RING - 0.0025, 0), (-RING + 0.0025, 1), (-0.260, 0), (-0.120, 1), (0.120, 0),
         (0.260, 1), (RING - 0.0025, 0), (RING + 0.0025, 1), (0.600, 0), (0.660, 0)]
me = pc.spin_mesh("PD_barra-potencia_shaft", [(x, R_SHAFT) for x, _ in zones], 64, mat_ids=[m for _, m in zones[:-1]],
                  uv_ref_r=R_SHAFT)
ob_shaft = pc.new_obj("PD_barra-potencia_shaft", finish(me, BAR_DZ), c_bar, [m_steel, m_knurl])

sleeve = [(0.6600, 0.0143), (0.6600, 0.0157), (0.6553, 0.0160), (0.6550, 0.0163), (0.6550, 0.0295), (0.6556, 0.0308),
          (0.6570, 0.0315), (0.6680, 0.0315), (0.6694, 0.0309), (X_STOP, 0.0297), (X_STOP, R_SLEEVE),
          (1.0540, R_SLEEVE), (1.0546, 0.0242), (1.0574, 0.0242), (1.0580, R_SLEEVE), (1.0945, R_SLEEVE),
          (1.0975, 0.0243), (1.0994, 0.0225), (1.1000, 0.0205), (1.1000, 0.0186), (1.0972, 0.0182), (1.0972, 0.0128),
          (1.0986, 0.0122), (1.0986, 0.0)]
parts_bar = [ob_shaft]
for side, prof in (("R", sleeve), ("L", mirror_x(sleeve))):
    nm = "PD_barra-potencia_sleeve_" + side
    parts_bar.append(pc.new_obj(nm, finish(pc.spin_mesh(nm, prof, 72, sharp_deg=50, uv_ref_r=R_SLEEVE), BAR_DZ), c_bar, [m_sleeve]))

# ------------------------------------------------------------------ plate (axis = X, centred; origin at the base)
SEG_PLATE = 120
# half section, from the bushing seat to the rim: hub with groove, recessed web, rim with groove
half = [(T_HUB, R_BUSH), (T_HUB, 0.0660), (0.0136, 0.0664), (0.0136, 0.0678), (T_HUB, 0.0682), (T_HUB, 0.0800),
        (0.0142, 0.0812), (0.0135, 0.0821), (0.0108, 0.0840), (0.0102, 0.0848), (X_WEB, 0.0860), (X_WEB, LABEL_R0),
        (X_WEB, LABEL_R1), (X_WEB, 0.2000), (0.0102, 0.2012), (0.0108, 0.2020), (0.0132, 0.2036), (0.0138, 0.2044),
        (0.0140, 0.2056), (0.0140, 0.2130), (0.0132, 0.2134), (0.0132, 0.2148), (0.0140, 0.2152), (0.0140, 0.2212),
        (0.0137, 0.2231), (0.0128, 0.2244), (0.0114, R_PLATE)]
plate_prof = [(-x, r) for x, r in half] + list(reversed(half))
plate_mat = [0] * (len(plate_prof) - 1)
plate_mat[0] = plate_mat[-1] = 1                        # hub contact faces: bare turned steel
me = pc.spin_mesh("PD_disco-calibrado_body", plate_prof, SEG_PLATE, sharp_deg=50, mat_ids=plate_mat, uv_ref_r=0.1)
# the web band between LABEL_R0 and LABEL_R1 is left open: the label surfaces fill it flush (nothing overlaps, no z-fighting)
bm = bmesh.new(); bm.from_mesh(me)
gone = [f for f in bm.faces if LABEL_R0 < math.hypot(*f.calc_center_median()[1:]) < LABEL_R1
        and abs(abs(f.calc_center_median().x) - X_WEB) < 1e-6]
bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(me); bm.free()
ob_plate = pc.new_obj("PD_disco-calibrado_body", finish(me, R_PLATE), c_plate, [m_paint, m_turned])

ob_labels = []
for side, sgn in (("outer", 1), ("inner", -1)):
    nm = "PD_disco-calibrado_label_" + side
    prof = [(sgn * X_WEB, LABEL_R1), (sgn * X_WEB, LABEL_R0)][::sgn]
    me = pc.spin_mesh(nm, prof, SEG_PLATE, uv_ref_r=0.1)
    uv = me.uv_layers["UVMap"].data                     # planar 0..1 over the label's bounding square, readable on both faces
    for lp in me.loops:
        co = me.vertices[lp.vertex_index].co
        uv[lp.index].uv = (0.5 + sgn * co.y / (2 * LABEL_R1), 0.5 + co.z / (2 * LABEL_R1))
    ob = pc.new_obj(nm, finish(me, R_PLATE), c_plate, [m_label])
    ob["pd_label"] = "empty: weight, colours, calibration marks and logo pending product sheet"
    ob_labels.append(ob)

b = 0.0006
bush = [(-T_BUSH, R_BORE + b), (-T_BUSH, R_BUSH - b), (-T_BUSH + b, R_BUSH), (T_BUSH - b, R_BUSH), (T_BUSH, R_BUSH - b),
        (T_BUSH, R_BORE + b), (T_BUSH - b, R_BORE), (-T_BUSH + b, R_BORE), (-T_BUSH, R_BORE + b)]
me = pc.spin_mesh("PD_disco-calibrado_bushing", bush, 64, sharp_deg=50, uv_ref_r=0.03)
ob_bush = pc.new_obj("PD_disco-calibrado_bushing", finish(me, R_PLATE), c_plate, [m_bush])
parts_plate = [ob_plate, *ob_labels, ob_bush]

# ------------------------------------------------------------------ collar: split ring + lugs + bolt + cam lever (placeholder type)
W, RO = W_COLLAR, R_COLLAR
ring = [(-W, R_BORE + 0.0008), (-W, RO - 0.0030), (-W + 0.0009, RO - 0.0009), (-W + 0.0030, RO), (-0.0072, RO),
        (-0.0066, RO - 0.0009), (0.0066, RO - 0.0009), (0.0072, RO), (W - 0.0030, RO), (W - 0.0009, RO - 0.0009),
        (W, RO - 0.0030), (W, R_BORE + 0.0008), (W - 0.0008, R_BORE), (-W + 0.0008, R_BORE), (-W, R_BORE + 0.0008)]
GAP = math.radians(3.4)                                 # half opening of the split, at the top
me = pc.spin_mesh("PD_B_tmp_ring", ring, 88, sharp_deg=50, uv_ref_r=RO, theta0=math.pi / 2 + GAP,
                  theta1=math.pi / 2 - GAP + 2 * math.pi, closed=False)
bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])   # solid faces at the split
LUG_IN, LUG_T, Z_BOLT = 0.0020, 0.0090, 0.0515
lugs = [box_bm((0.0200, LUG_T, 0.0300), (0, s * (LUG_IN + LUG_T / 2), 0.0455), 0.0028) for s in (1, -1)]
me_body = join("PD_collar-barra_body", [bm, *lugs])
Y_LUG = LUG_IN + LUG_T
R_CAM = 0.0080
Y_CAM = -(Y_LUG + 0.0015 + R_CAM)                       # cam resting on its washer, washer on the lug
hard = [cyl_bm(0.0033, 0.0335, 'Y', (0, (Y_LUG + 0.0065 + Y_CAM) / 2, Z_BOLT), 20),
        cyl_bm(0.0068, 0.0015, 'Y', (0, -(Y_LUG + 0.00075), Z_BOLT), 28, 0.0003),
        cyl_bm(0.0066, 0.0050, 'Y', (0, Y_LUG + 0.0025, Z_BOLT), 6, 0.0004),
        cyl_bm(0.0030, 0.0220, 'X', (0, Y_CAM, Z_BOLT), 20)]
me_hard = join("PD_collar-barra_hardware", hard)
# lever: hinged on the cam pin, folded around the ring; angle measured from the top towards -Y
phi0, r0 = math.degrees(math.atan2(-Y_CAM, Z_BOLT)), math.hypot(Y_CAM, Z_BOLT)
phi = np.linspace(phi0, 152, 34)
k_phi = [phi0, 34, 48, 64, 85, 110, 128, 140, 152]
rad = np.interp(np.linspace(phi0, 152, 400), k_phi, [r0, 0.0545, 0.0515, 0.0492, 0.0480, 0.0480, 0.0492, 0.0515, 0.0555])
kern = np.hanning(61); kern /= kern.sum()
rad = np.convolve(np.pad(rad, 30, mode='edge'), kern, mode='valid')
r_path = np.interp(phi, np.linspace(phi0, 152, 400), rad)
p = np.radians(phi)
path = np.stack([-r_path * np.sin(p), r_path * np.cos(p)], axis=1)
half_w = np.interp(phi, [phi0, 45, 95, 125, 146, 150, 152], [0.0062, 0.0062, 0.0072, 0.0092, 0.0092, 0.0080, 0.0050])
half_t = np.interp(phi, [phi0, 45, 95, 125, 146, 150, 152], [0.0040, 0.0034, 0.0031, 0.0034, 0.0032, 0.0026, 0.0014])
me_lever = join("PD_collar-barra_lever", [cyl_bm(R_CAM, 0.0170, 'X', (0, Y_CAM, Z_BOLT), 32, 0.0010), sweep_bm(path, half_w, half_t)])
COLLAR_DZ = -min(v.co.z for m in (me_body, me_hard, me_lever) for v in m.vertices)   # the lever tip hangs below the ring
parts_collar = [pc.new_obj(m.name, finish(m, COLLAR_DZ), c_collar, [mt])
                for m, mt in ((me_body, m_cbody), (me_hard, m_chard), (me_lever, m_clever))]

for ob, axis_h in [(o, BAR_DZ) for o in parts_bar] + [(o, R_PLATE) for o in parts_plate] + [(o, COLLAR_DZ) for o in parts_collar]:
    ob["pd_status"] = "placeholder"                     # exported as glTF extras
    ob["pd_axis_height_m"] = round(axis_h, 5)                     # height of the bar axis above the product origin

# hide standalone product collections (shown only through the assembly)
for c in (c_bar, c_plate, c_collar):
    c.hide_viewport = True   # viewport only
    c.hide_render = True     # and render

# ------------------------------------------------------------------ assembly (shares meshes with the products), symmetric load


def inst(prefix, srcs, x, dz):
    for src in srcs:
        ob = bpy.data.objects.new("PD_B_assembly_" + prefix + "_" + src.name.split("_")[-1], src.data)
        ob.location = (x, 0, AXIS_Z - dz)
        pc.link(ob, c_show)


inst("bar", parts_bar, 0, BAR_DZ)
for side, sgn in (("R", 1), ("L", -1)):
    for i in range(PLATES_PER_SIDE):
        inst(f"plate_{side}{i}", parts_plate, sgn * (X_STOP + T_BUSH * (2 * i + 1)), R_PLATE)
    inst(f"collar_{side}", parts_collar, sgn * (X_STOP + T_BUSH * 2 * PLATES_PER_SIDE + W_COLLAR), COLLAR_DZ)

# ------------------------------------------------------------------ stage: neutral light, red only as an accent
cam = pc.setup_stage(sc, c_stage, (2.35, -2.75, 0.95), (0.06, 0, 0.20), lens=50, floor_size=30, tag="B", key=60, rim=9, fill=22)
m_floor = pc.make_mat("MAT_stage_B_floor", (0.030, 0.030, 0.033, 1), 0.0, 0.50)   # own copy: the shared one belongs to every stage
bpy.data.objects["PD_stage_B_floor"].data.materials[0] = m_floor


def strip(name, loc, target, energy, size, color=(1, 1, 1)):
    """Long softbox: gives the chrome and the paint a clean highlight to reflect."""
    ld = bpy.data.lights.new("PD_stage_B_" + name, 'AREA')
    ld.shape = 'RECTANGLE'; ld.size, ld.size_y = size; ld.energy = energy; ld.color = color
    ob = bpy.data.objects.new("PD_stage_B_" + name, ld)
    ob.location = loc
    ob.rotation_euler = (pc.Vector(target) - pc.Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return pc.link(ob, c_stage)


strip("strip_top", (0, 0.5, 2.0), (0, 0, 0.2), 45, (3.2, 0.35))
strip("strip_side", (2.6, -0.9, 1.1), (0.7, 0, 0.2), 30, (0.5, 1.6), (1.0, 0.96, 0.9))
strip("face", (3.4, -1.0, 0.9), (0.7, 0, 0.2), 48, (1.2, 1.2))
strip("back", (2.9, 2.7, 0.75), (0.7, 0, 0.22), 52, (1.0, 0.8), (0.94, 0.97, 1.0))

w = sc.world; nt = w.node_tree; nt.nodes.clear()        # soft studio gradient for reflections, dark for the camera
tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.0, (0.07, 0.07, 0.074, 1)
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.9, (0.34, 0.35, 0.37, 1)
bg_env, bg_cam = nt.nodes.new("ShaderNodeBackground"), nt.nodes.new("ShaderNodeBackground")
bg_cam.inputs["Color"].default_value = (0.041, 0.042, 0.046, 1)
lp, mix, out = nt.nodes.new("ShaderNodeLightPath"), nt.nodes.new("ShaderNodeMixShader"), nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(tc.outputs["Generated"], sep.inputs[0]); nt.links.new(sep.outputs["Z"], ramp.inputs[0])
nt.links.new(ramp.outputs[0], bg_env.inputs["Color"]); nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
nt.links.new(bg_env.outputs[0], mix.inputs[1]); nt.links.new(bg_cam.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs[0])
sc.eevee.use_raytracing = True

pc.show_in_viewport(sc, 'MATERIAL', True)

# ------------------------------------------------------------------ report and outputs (files only in background)


def tris(objects):
    return sum(len(p.vertices) - 2 for o in objects for p in o.data.polygons)


PRODUCTS = {"barra-potencia": parts_bar, "disco-calibrado": parts_plate, "collar-barra": parts_collar}
RESULT = {"tris": {k: tris(v) for k, v in PRODUCTS.items()}, "knurl_pitch_mm": round(KNURL_PITCH * 1000, 3),
          "assembly_objects": len(c_show.objects)}
if bpy.app.background and not os.environ.get("PD_SKIP_OUTPUTS"):
    RESULT["blend"] = pc.save_blend(sc, "set-de-barra")
    RESULT["glb_kb"] = {k: round(os.path.getsize(pc.export_glb(v, k)) / 1024, 1) for k, v in PRODUCTS.items()}
print("PD_B", RESULT)

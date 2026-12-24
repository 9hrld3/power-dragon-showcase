"""Power Dragon - shared Blender helpers (Blender 5.x). All datablocks use the PD_ / MAT_ prefix.
Rule: never touch objects/scenes that are not ours."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix

SCENE_NAME = "PD_Dev"
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
BRAND_RED_HEX = "#DE3230"   # provisional, sampled from the PNG wordmark; replace with the official vector


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h, a=1.0):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


def get_scene(name=SCENE_NAME):
    sc = bpy.data.scenes.get(name) or bpy.data.scenes.new(name)
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 1.0
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    # closest match to the web viewer (three.js NeutralToneMapping); AgX washes out the brand red
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    return sc


def collection(name, scene, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    host = parent or scene.collection
    if col.name not in host.children:
        host.children.link(col)
    return col


def purge(prefixes):
    """Remove only datablocks whose name starts with one of our prefixes."""
    if isinstance(prefixes, str):
        prefixes = (prefixes,)
    pre = tuple(prefixes)
    for ob in list(bpy.data.objects):
        if ob.name.startswith(pre):
            bpy.data.objects.remove(ob, do_unlink=True)
    for coll_name in ("meshes", "curves", "lights", "cameras", "materials", "images", "collections", "worlds"):
        coll = getattr(bpy.data, coll_name)
        for d in list(coll):
            if d.name.startswith(pre) and d.users == 0:
                coll.remove(d)


def make_mat(name, base=(0.8, 0.8, 0.8, 1.0), metallic=0.0, rough=0.5, **extra):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    for k, v in extra.items():
        key = k.replace("_", " ")
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = v
    return m


def spin_mesh(name, profile, segments=64, sharp_deg=10.0, mat_ids=None, uv_ref_r=0.02,
              theta0=0.0, theta1=2 * math.pi, closed=True):
    """Solid of revolution around +X. profile = [(x, r), ...] traversed counter-clockwise around the
    cross-section (outside on the left) so normals point outwards. UVs are in metres: u = length along the profile
    (so flat faces are not collapsed), v = arc length at uv_ref_r."""
    n = len(profile)
    verts, rings, ring_of = [], [], {}
    nseg = segments if closed else segments
    cnt = segments if closed else segments + 1
    for k, (x, r) in enumerate(profile):
        if r < 1e-9:
            verts.append((x, 0.0, 0.0)); rings.append([len(verts) - 1]); ring_of[len(verts) - 1] = -1
        else:
            idx = []
            for j in range(cnt):
                th = theta0 + (theta1 - theta0) * j / segments
                verts.append((x, r * math.cos(th), r * math.sin(th)))
                idx.append(len(verts) - 1); ring_of[len(verts) - 1] = k
            rings.append(idx)
    faces, uvs, fmat = [], [], []
    ulen = [0.0]
    for k in range(1, n):
        ulen.append(ulen[-1] + math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]))

    def uv(k, jj):
        th = theta0 + (theta1 - theta0) * jj / segments
        return (ulen[k], th * uv_ref_r)

    for k in range(n - 1):
        a, b = rings[k], rings[k + 1]
        for j in range(segments if closed else segments):
            j2 = (j + 1) % segments if closed else j + 1
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                faces.append((a[0], b[j2], b[j])); uvs += [uv(k, j + 1), uv(k + 1, j + 1), uv(k + 1, j)]
            elif len(b) == 1:
                faces.append((a[j], a[j2], b[0])); uvs += [uv(k, j), uv(k, j + 1), uv(k + 1, j)]
            else:
                faces.append((a[j], a[j2], b[j2], b[j]))
                uvs += [uv(k, j), uv(k, j + 1), uv(k + 1, j + 1), uv(k + 1, j)]
            fmat.append(mat_ids[k] if mat_ids else 0)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    layer = me.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", [c for p in uvs for c in p])
    me.polygons.foreach_set("material_index", fmat)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    # sharp edges where the profile turns more than sharp_deg
    sharp = set()
    for k in range(1, n - 1):
        x0, r0 = profile[k - 1]; x1, r1 = profile[k]; x2, r2 = profile[k + 1]
        a1 = math.atan2(r1 - r0, x1 - x0); a2 = math.atan2(r2 - r1, x2 - x1)
        d = abs((a2 - a1 + math.pi) % (2 * math.pi) - math.pi)
        if math.degrees(d) >= sharp_deg:
            sharp.add(k)
    for e in me.edges:
        a, b = e.vertices
        ra, rb = ring_of[a], ring_of[b]
        if ra == rb and ra in sharp:
            e.use_edge_sharp = True
    me.update()
    return me


def link(obj, col):
    col.objects.link(obj)
    return obj


def new_obj(name, mesh, col, mats=(), loc=(0, 0, 0), rot=(0, 0, 0)):
    ob = bpy.data.objects.new(name, mesh)
    for m in mats:
        mesh.materials.append(m)
    ob.location = loc
    ob.rotation_euler = rot
    return link(ob, col)


def bevel_ring_curve(name, a, b, z=0.0, thickness=0.0025, points=96, cyclic=True, loc=(0, 0, 0), z_fn=None, theta0=0.0):
    """Ellipse (semi-axes a,b) swept with a round profile -> mesh. Used for piping and bands."""
    cu = bpy.data.curves.new(name + "_crv", 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = thickness
    cu.bevel_resolution = 3
    sp = cu.splines.new('POLY')
    sp.points.add(points - 1)
    for i in range(points):
        t = 2 * math.pi * i / points
        th = theta0 + t
        sp.points[i].co = (a * math.cos(th), b * math.sin(th), (z_fn(th) if z_fn else z), 1.0)
    sp.use_cyclic_u = cyclic
    tmp = bpy.data.objects.new(name + "_tmp", cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg), depsgraph=dg)
    me.name = name
    bpy.data.objects.remove(tmp, do_unlink=True)
    bpy.data.curves.remove(cu)
    return me


def setup_stage(scene, col, cam_loc, cam_target, lens=60.0, floor_size=8.0, tag="x",
                key=900, rim=260, fill=120):
    w = bpy.data.worlds.get("PD_World_" + tag) or bpy.data.worlds.new("PD_World_" + tag)
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.012, 0.012, 0.014, 1)
    bg.inputs["Strength"].default_value = 1.0
    scene.world = w
    # floor
    fm = bpy.data.meshes.new("PD_stage_%s_floor" % tag)
    s = floor_size / 2
    fm.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    fm.update()
    mat = make_mat("MAT_stage_floor", (0.035, 0.035, 0.038, 1), 0.0, 0.62)
    new_obj("PD_stage_%s_floor" % tag, fm, col, [mat])
    # lights: warm key, red rim, cool fill
    def area(nm, loc, target, energy, color, size):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = energy; ld.color = color; ld.size = size
        ob = bpy.data.objects.new(nm, ld); ob.location = loc
        d = Vector(target) - Vector(loc)
        ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        return link(ob, col)
    tx, ty, tz = cam_target
    area("PD_stage_%s_key" % tag, (tx + 1.8, ty - 2.2, tz + 2.4), cam_target, key, (1.0, 0.93, 0.82), 2.2)
    area("PD_stage_%s_rim_red" % tag, (tx - 2.6, ty + 1.8, tz + 1.2), cam_target, rim, hex_rgba(BRAND_RED_HEX)[:3], 1.2)
    area("PD_stage_%s_fill" % tag, (tx - 1.2, ty - 2.8, tz + 0.8), cam_target, fill, (0.75, 0.85, 1.0), 2.0)
    # camera
    cd = bpy.data.cameras.new("PD_stage_%s_cam" % tag); cd.lens = lens; cd.clip_end = 100
    cam = bpy.data.objects.new("PD_stage_%s_cam" % tag, cd); cam.location = cam_loc
    d = Vector(cam_target) - Vector(cam_loc)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    link(cam, col)
    scene.camera = cam
    return cam


def show_in_viewport(scene, shading='MATERIAL', camera_view=True):
    """Switch the active window to our scene for screenshots; remember how it was so it can be restored."""
    win = bpy.context.window
    if win is None:   # headless (blender -b): no UI to switch
        return
    store = bpy.app.driver_namespace.setdefault("pd_prev", {})
    if "scene" not in store:
        store["scene"] = win.scene.name
        for area in win.screen.areas:
            if area.type == 'VIEW_3D':
                sp = area.spaces.active
                store["shading"] = sp.shading.type
                store["persp"] = sp.region_3d.view_perspective
    win.scene = scene
    for area in win.screen.areas:
        if area.type == 'VIEW_3D':
            sp = area.spaces.active
            sp.shading.type = shading
            if camera_view:
                sp.region_3d.view_perspective = 'CAMERA'


def restore_ui():
    store = bpy.app.driver_namespace.get("pd_prev")
    if bpy.context.window is None or not store:
        return "nothing to restore"
    win = bpy.context.window
    win.scene = bpy.data.scenes[store["scene"]]
    for area in win.screen.areas:
        if area.type == 'VIEW_3D':
            sp = area.spaces.active
            if "shading" in store:
                sp.shading.type = store["shading"]
            if "persp" in store:
                sp.region_3d.view_perspective = store["persp"]
    bpy.app.driver_namespace.pop("pd_prev", None)
    return "restored to " + win.scene.name


# ---------------------------------------------------------------- glTF-safe detail (tileable normal maps)
def tile_normal_image(name, height, tile_m, depth_m):
    """Tangent-space normal map (OpenGL, +Y up) from a tileable height array in 0..1, shape (rows, cols), row 0 = v 0.
    tile_m = (width, height) of one tile in metres; depth_m = real depth of the relief."""
    h = np.asarray(height, dtype=np.float64) * depth_m
    rows, cols = h.shape
    du = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * tile_m[0] / cols)
    dv = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * tile_m[1] / rows)
    nrm = np.stack([-du, -dv, np.ones_like(h)], axis=-1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    px = np.ones((rows, cols, 4), dtype=np.float32)
    px[..., :3] = nrm * 0.5 + 0.5
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    img = bpy.data.images.new(name, cols, rows, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px.ravel())
    img.update()
    img.pack()
    return img


def apply_tile_normal(mat, img, tile_m, strength=1.0, uv_map="UVMap"):
    """Plug a tileable normal map into a material whose UVs are in metres (exports as KHR_texture_transform)."""
    nt = mat.node_tree
    uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = uv_map
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / tile_m[0], 1 / tile_m[1], 1)
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
    nm = nt.nodes.new("ShaderNodeNormalMap"); nm.uv_map = uv_map; nm.inputs["Strength"].default_value = strength
    nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], tex.inputs[0])
    nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], nt.nodes["Principled BSDF"].inputs["Normal"])


# ---------------------------------------------------------------- outputs (local files, not versioned)
def save_blend(scene, slug):
    """Write only our scene and its dependencies; never the rest of the open session."""
    path = os.path.join(ROOT, "assets", "blender", slug, slug + ".blend")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.data.libraries.write(path, {scene}, fake_user=False)
    return path


def export_glb(objects, slug):
    """Export the given objects (visible or not) as a raw .glb. Background Blender only."""
    if not bpy.app.background:
        raise RuntimeError("export_glb runs in background Blender only (it would switch the open session's scene)")
    path = os.path.join(ROOT, "assets", "exports", slug + ".glb")
    tmp = bpy.data.scenes.new("PD_export_tmp")
    for ob in objects:
        tmp.collection.objects.link(ob)
    with bpy.context.temp_override(scene=tmp, view_layer=tmp.view_layers[0]):
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_active_scene=True, export_apply=True,
                                  export_yup=True, export_extras=True, export_cameras=False, export_lights=False)
    bpy.data.scenes.remove(tmp)
    return path

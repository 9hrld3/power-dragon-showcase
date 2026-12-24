"""Render helper: renders the active PD_Dev scene from named camera spots into assets/references/_previews."""
import bpy, os
from mathutils import Vector

def shot(name, cam_loc, target, lens=50, path=None, samples=32, scene="PD_Dev"):
    sc = bpy.data.scenes[scene]
    cam = sc.camera
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    sc.render.filepath = os.path.join(path, name + ".png")
    try:
        sc.eevee.taa_render_samples = samples
    except Exception:
        pass
    bpy.ops.render.render(write_still=True, scene=scene)
    return sc.render.filepath

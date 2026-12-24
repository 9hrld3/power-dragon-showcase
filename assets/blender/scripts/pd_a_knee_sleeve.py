"""Entrega A - rodillera de powerlifting 7 mm (knee sleeve). Slug: rodillera-powerlifting.
Idempotente. Escena propia PD_A. Eje del tubo = Z, frente de la rodilla = -Y, costura trasera = +Y.
MODELO PROVISIONAL: dimensiones (30 cm, 7 mm, contorno), corte, silueta y costuras son de una rodillera generica,
NO datos confirmados de Power Dragon. Se reemplazan con la ficha del producto.
Logo: assets/brand (PNG provisional).
PD_NO_LOGO=1 (variable de entorno) exporta <slug>-unbranded.glb: parche liso, sin logo ni texto; no toca el .blend ni el .glb normal.
En segundo plano (blender -b) guarda el .blend y exporta el .glb crudo; con ventana solo construye la escena."""
import bpy, math, sys, os, bisect, importlib
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import pd_common as pc
importlib.reload(pc)

BRAND = os.path.join(pc.ROOT, "assets", "brand")
SLUG = "rodillera-powerlifting"
N = "PD_" + SLUG + "_"
NO_LOGO = os.environ.get("PD_NO_LOGO") == "1"

sc = pc.get_scene("PD_A")
pc.purge(("PD_A_", "PD_rodillera", "MAT_rodillera", "MAT_stage_A", "PD_stage_A", "PD_World_A", "PD_img_rodillera", "PD_img_logo-full"))

# ---------------------------------------------------------------- parameters (metres, provisional)
L = 0.300               # overall length, binding included
T = 0.007               # neoprene wall thickness (7 mm)
A0, B0 = 0.070, 0.058   # outer ellipse semi-axes as worn (x = width, y = depth): circumference ~ 0.41 m
BACK_CUT = 0.020        # edges are cut lower at the back of the knee
BEND = 0.010            # the tube is cut slightly flexed: the knee side bows forward
BIND = 0.0006           # how far the red binding stands proud of the neoprene
BIND_W = 0.0070         # visible width of the binding
SEGS = 112
N_OUT, N_IN, N_RIM = 30, 12, 6
RR = T / 2
KNIT = (0.0128, 0.0128)   # one tile of the knit maps: 12 wales x 14 courses
WEAVE = (0.0060, 0.0060)  # one tile of the woven tape / label
RED = pc.hex_rgba(pc.BRAND_RED_HEX)
TH0 = math.pi / 2         # theta of the seam (back, +Y)
Z0 = 0.022                # sits on the pedestal in the scene; the .glb is exported at z = 0

# silhouette: smooth quartic through 5 stations (calf -> thigh)
_t = np.linspace(0, 1, 5)
KX = np.polyfit(_t, (0.955, 0.935, 0.985, 1.040, 1.065), 4)
KY = np.polyfit(_t, (0.950, 0.940, 1.020, 1.045, 1.055), 4)


def cut(th):
    s = max(0.0, math.sin(th))
    return BACK_CUT * s * s


def zmap(th, z):
    c = cut(th)
    m = BIND + 0.0005                        # keeps the binding inside 0..L
    return m + c + (z / L) * (L - 2 * m - 2 * c)


def skin(th, z):
    """Outer neoprene surface. z is nominal (0..L); the back cut is applied here, for every part."""
    t = z / L
    a, b = A0 * float(np.polyval(KX, t)), B0 * float(np.polyval(KY, t))
    back = max(0.0, math.sin(th)) ** 2
    # two very soft folds behind the knee, where the material compresses
    crease = -0.0027 * back * (math.exp(-((t - 0.41) / 0.040) ** 2) + math.exp(-((t - 0.57) / 0.040) ** 2))
    k = 1.0 + crease / 0.06
    y0 = BEND * ((2 * t - 1) ** 2 - 1)
    return Vector((a * k * math.cos(th), b * k * math.sin(th) + y0, zmap(th, z)))


def surf(th, z, d=0.0):
    """Point at distance d from the outer surface along its true normal."""
    e, f = 1e-3, 2e-4
    n = (skin(th + e, z) - skin(th - e, z)).cross(skin(th, z + f) - skin(th, z - f)).normalized()
    return skin(th, z) + n * d


# arc length from the seam at mid height: shared by UVs, stitches and label
N_TAB = 4096
tab_th = [TH0 + 2 * math.pi * i / N_TAB for i in range(N_TAB + 1)]
tab_s = [0.0]
_p = skin(tab_th[0], L / 2)
for _i in range(1, N_TAB + 1):
    _q = skin(tab_th[_i], L / 2)
    tab_s.append(tab_s[-1] + (_q - _p).length)
    _p = _q
PERIM = tab_s[-1]
S_FRONT = tab_s[N_TAB // 2]


def u_scale(tile_w):
    """Stretch u a hair (< 2 %) so a whole number of tiles closes the loop."""
    return round(PERIM / tile_w) * tile_w / PERIM


def theta_at(s):
    s = s % PERIM
    i = max(1, bisect.bisect_left(tab_s, s))
    f = (s - tab_s[i - 1]) / max(1e-12, tab_s[i] - tab_s[i - 1])
    return tab_th[i - 1] + f * (tab_th[i] - tab_th[i - 1])


def at(s, z, d):
    return surf(theta_at(s), z, d)


# ---------------------------------------------------------------- mesh helpers
def make_mesh(name, verts, faces, uvs=None, mats=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if uvs is not None:
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for p in uvs for c in p])
    if mats is not None:
        me.polygons.foreach_set("material_index", mats)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    return me


def loop_mesh(name, prof, closed, tile_w, mats=None, sharp=()):
    """Sweep a (d, z) profile around the sleeve. UVs in metres; the u seam falls under the back seam strip."""
    us = u_scale(tile_w)
    ths = [TH0 + 2 * math.pi * j / SEGS for j in range(SEGS)]
    uj = [tab_s[round(j * N_TAB / SEGS)] * us for j in range(SEGS + 1)]
    verts = [surf(th, z, d) for d, z in prof for th in ths]
    n = len(prof)
    v = [0.0]
    for k in range(1, n + 1):
        a, b = prof[k - 1], prof[k % n]
        v.append(v[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    faces, uvs, fm = [], [], []
    for k in range(n if closed else n - 1):
        k2 = (k + 1) % n
        for j in range(SEGS):
            j2 = (j + 1) % SEGS
            faces.append((k * SEGS + j, k * SEGS + j2, k2 * SEGS + j2, k2 * SEGS + j))
            uvs += [(uj[j], v[k]), (uj[j + 1], v[k]), (uj[j + 1], v[k + 1]), (uj[j], v[k + 1])]
            fm.append(mats[k] if mats else 0)
    me = make_mesh(name, verts, faces, uvs, fm)
    for e in me.edges:
        a, b = (q // SEGS for q in e.vertices)
        if a == b and a in sharp:
            e.use_edge_sharp = True
    return me


class Stitches:
    """Threads laid on the surface: each one is a low arch whose ends sink into the fabric (12 triangles)."""
    def __init__(self):
        self.v, self.f = [], []

    def add(self, s, z, ang, length, width, d, h=0.00035):
        """ang = direction on the surface: 0 follows the girth, pi/2 follows the length."""
        base, ca, sa = len(self.v), math.cos(ang), math.sin(ang)
        for a, w, hh in ((-0.5, 0.35, -0.00025), (-0.33, 1.0, h), (0.33, 1.0, h), (0.5, 0.35, -0.00025)):
            for c, top in ((-0.5, False), (0.0, True), (0.5, False)):
                along, across = a * length, c * width * w
                ds, dz = along * ca - across * sa, along * sa + across * ca
                self.v.append(at(s + ds, z + dz, d + (hh if top else -0.00025)))
        for i in range(3):
            for j in range(2):
                q = base + i * 3 + j
                self.f.append((q, q + 3, q + 4, q + 1))

    def mesh(self, name):
        return make_mesh(name, self.v, self.f)


# ---------------------------------------------------------------- textures
def knit_height(px=512, wales=12, courses=14):
    """Jersey face: columns of interlocked V stitches (the lining laminated on neoprene)."""
    x = (np.arange(px) + 0.5) / px * wales
    y = (np.arange(px) + 0.5) / px * courses
    X, Y = np.meshgrid(x, y)
    a = np.abs(X % 1.0 - 0.5)                               # 0 = centre of the wale, 0.5 = groove between wales
    rng = np.random.default_rng(7)
    # slow, tileable irregularity of the yarn so the grid does not look printed
    wob = np.zeros((px, px))
    for _ in range(14):
        fx, fy = rng.integers(-3, 4), rng.integers(-3, 4)
        wob += np.sin(2 * np.pi * (fx * X / wales + fy * Y / courses) + rng.uniform(0, 2 * np.pi))
    wob /= np.abs(wob).max()
    p = (Y - 2.1 * a + 0.10 * wob) % 1.0
    yarn = np.sqrt(np.clip(1 - (2 * p - 1) ** 2, 0, 1))     # round strand
    leg = np.sqrt(np.clip(1 - ((a - 0.23) / 0.272) ** 2, 0, 1))   # deeper groove between wales
    h = leg * (0.55 + 0.45 * yarn) + 0.05 * wob
    h = (h + np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 5
    return (h - h.min()) / (h.max() - h.min())


def tile_color_image(name, height, lo, hi, tint=(1, 1, 1)):
    """Base colour from the same relief: yarn tops lighter, grooves darker. Unlike the normal map it keeps the
    fabric readable under frontal light, and mipmaps fade it to an even black. lo / hi are linear values."""
    lin = (lo + (hi - lo) * height)[..., None] * np.array(tint)
    srgb = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * lin ** (1 / 2.4) - 0.055)
    px = np.ones(height.shape + (4,), dtype=np.float32)
    px[..., :3] = srgb
    img = bpy.data.images.new(name, height.shape[1], height.shape[0], alpha=False)
    img.pixels.foreach_set(px.ravel())
    img.update()
    img.pack()
    return img


def weave_height(px=256, n=12):
    """2/2 twill for the binding tape and the woven label."""
    g = (np.arange(px) + 0.5) / px * n
    X, Y = np.meshgrid(g, g)
    over = ((np.floor(X) + np.floor(Y)) % 4) < 2
    warp = np.sqrt(np.clip(1 - (2 * (X % 1) - 1) ** 2, 0, 1))
    weft = np.sqrt(np.clip(1 - (2 * (Y % 1) - 1) ** 2, 0, 1))
    return np.where(over, 0.4 + 0.6 * warp, 0.3 + 0.5 * weft)


def dilate(m):
    p = np.pad(m, 1)
    out = np.zeros_like(m)
    for dy in range(3):
        for dx in range(3):
            out |= p[dy:dy + m.shape[0], dx:dx + m.shape[1]]
    return out


def resample(img, h, w):
    """Separable Catmull-Rom resize (upscaling)."""
    def axis(a, n):
        x = (np.arange(n) + 0.5) * a.shape[0] / n - 0.5
        i0 = np.floor(x).astype(int)
        out = 0
        for o in range(-1, 3):
            t = np.abs(x - (i0 + o))
            k = np.where(t < 1, 1.5 * t ** 3 - 2.5 * t ** 2 + 1, -0.5 * t ** 3 + 2.5 * t ** 2 - 4 * t + 2)
            out = out + a[np.clip(i0 + o, 0, a.shape[0] - 1)] * k[:, None, None]
        return out
    return axis(axis(img, h).transpose(1, 0, 2), w).transpose(1, 0, 2)


def logo_matte():
    """Logo as premultiplied RGBA (sRGB values, row 0 = bottom), cropped to its drawing.
    The provisional cut-out PNG keeps a white fringe, so alpha is recovered from the untouched original on white:
    each edge pixel is un-mixed as  alpha * neighbour colour + (1 - alpha) * white. Drawing and colours stay as they are."""
    img = bpy.data.images.load(os.path.join(BRAND, "original-logo-full-627x489.png"), check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    C = px.reshape(h, w, 4)[..., :3].astype(np.float64)
    white = C.min(-1) > 0.92
    core = ~dilate(~white)                       # white areas at least 3 px wide = background
    bg = core
    for _ in range(30):                          # follow the white into the gaps of the letters
        bg = dilate(bg) & (C.min(-1) > 0.80)
    # pocket between claw and tail (x 296-332, y 286-309 from the top): enclosed background, too small to be detected
    pocket = np.zeros_like(bg)
    pocket[h - 309:h - 286, 296:332] = True
    pale = (C.min(-1) > 0.55) & (C.max(-1) - C.min(-1) < 0.16)
    bg |= pocket & pale
    near = bg
    for _ in range(14):
        near = dilate(near)
    bg = bg | (near & white)                     # counters and gaps between letters, closed off from the outside
    band = dilate(dilate(bg)) & ~bg
    D = C - 1.0                                  # colour measured from white
    best_len, best_res = np.full((h, w), -1.0), np.full((h, w), 9.0)
    F, alpha = C.copy(), np.where(bg, 0.0, 1.0)
    fallback, fb_alpha = C.copy(), np.where(band, 0.0, alpha)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            E = np.roll(D, (dy, dx), (0, 1))
            ln2 = (E ** 2).sum(-1) + 1e-9
            a = np.clip((D * E).sum(-1) / ln2, 0, 1)
            res = np.linalg.norm(D - a[..., None] * E, axis=-1)
            ok = band & (res < 0.07) & (ln2 > best_len)
            F[ok], alpha[ok], best_len[ok] = (E + 1)[ok], a[ok], ln2[ok]
            fb = band & (res < best_res) & (ln2 > 0.15)
            fallback[fb], fb_alpha[fb], best_res[fb] = (E + 1)[fb], a[fb], res[fb]
    miss = band & (best_len < 0.15)
    F[miss], alpha[miss] = fallback[miss], fb_alpha[miss]
    # wordmark and (R): one flat ink on white, so alpha is simply how far each pixel is from white towards that ink
    text = np.zeros_like(bg)
    text[:h - 367, :] = True
    text[h - 96:, 397:] = True
    ink = np.array([int(pc.BRAND_RED_HEX[i:i + 2], 16) / 255 for i in (1, 3, 5)]) - 1.0
    a = np.clip((D @ ink) / (ink @ ink), 0, 1)
    F[text] = np.where((a > 0.93)[..., None], C, ink + 1.0)[text]
    alpha[text] = a[text]
    alpha = np.clip((alpha - 0.10) / 0.85, 0, 1)  # drop JPEG noise around the drawing
    ys, xs = np.where(alpha > 0.5)
    y0, y1, x0, x1 = max(ys.min() - 2, 0), ys.max() + 3, max(xs.min() - 2, 0), xs.max() + 3
    return np.dstack([F * alpha[..., None], alpha])[y0:y1, x0:x1]


LW, LH, LZ, LR = 0.074, 0.062, 0.150, 0.006      # label width, height, centre, corner radius
LABEL_SRGB = 0.085                                # label ground, near black


def label_image(px_w=1024, logo_frac=0.82):
    """Woven label artwork: logo composited on the label ground, opaque (no blending needed on the web)."""
    px_h = round(px_w * LH / LW)
    art = logo_matte()
    lw = round(px_w * logo_frac)
    lh = round(lw * art.shape[0] / art.shape[1])
    up = np.clip(resample(art, lh, lw), 0, 1)
    out = np.ones((px_h, px_w, 4), dtype=np.float32)
    out[..., :3] = LABEL_SRGB
    y0, x0 = (px_h - lh) // 2, (px_w - lw) // 2
    reg = out[y0:y0 + lh, x0:x0 + lw, :3]
    reg[:] = up[..., :3] + reg * (1 - up[..., 3:4])
    img = bpy.data.images.new("PD_img_rodillera_label_basecolor_1024", px_w, px_h, alpha=False)
    img.pixels.foreach_set(np.clip(out, 0, 1).ravel())
    img.update()
    img.pack()
    return img


# ---------------------------------------------------------------- materials
_h = knit_height()
img_knit = pc.tile_normal_image("PD_img_rodillera_knit_normal_512", _h, KNIT, 0.00022)
img_knit_col = tile_color_image("PD_img_rodillera_knit_basecolor_512", _h, 0.007, 0.040)
print("PD_A knit base colour, linear mean: %.4f" % (0.007 + 0.033 * _h.mean()))
_w = weave_height()
img_weave = pc.tile_normal_image("PD_img_rodillera_weave_normal_256", _w, WEAVE, 0.00020)
img_tape_col = tile_color_image("PD_img_rodillera_tape_basecolor_256", np.clip((_w - 0.3) / 0.45, 0, 1), 0.45, 1.0, RED[:3])


def cloth(name, base, rough, sheen=0.0, **extra):
    """The glTF exporter ignores Sheen Weight and writes sheenColorFactor = Sheen Tint, so weight stays at 1 and the
    dark tint sets the intensity: Blender and the web read the same value."""
    m = pc.make_mat(name, base, 0.0, rough, **extra)
    m.use_backface_culling = True                # every part is closed or sunk in the fabric: single-sided on the web
    if sheen:
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Sheen Weight"].default_value = 1.0
        bsdf.inputs["Sheen Tint"].default_value = (sheen, sheen, sheen * 1.05, 1)
        bsdf.inputs["Sheen Roughness"].default_value = 0.5
    return m


m_body = cloth("MAT_rodillera_neoprene", (0.03, 0.03, 0.03, 1), 0.80, sheen=0.12)
m_lining = cloth("MAT_rodillera_lining", (0.030, 0.030, 0.032, 1), 0.92)
m_piping = cloth("MAT_rodillera_piping", RED, 0.70)
m_thread = cloth("MAT_rodillera_thread", pc.hex_rgba("#A9A9AD"), 0.75)
m_label = cloth("MAT_rodillera_label", (1, 1, 1, 1), 0.70)
pc.apply_tile_normal(m_body, img_knit, KNIT, 1.0)
pc.apply_tile_normal(m_lining, img_knit, KNIT, 0.7)
pc.apply_tile_normal(m_piping, img_weave, WEAVE, 1.0)
for _m, _img in ((m_body, img_knit_col), (m_piping, img_tape_col)):      # colour shares the mapping of the relief
    _nt = _m.node_tree
    _c = _nt.nodes.new("ShaderNodeTexImage")
    _c.image = _img
    _nt.links.new(next(n for n in _nt.nodes if n.type == 'MAPPING').outputs[0], _c.inputs[0])
    _nt.links.new(_c.outputs["Color"], _nt.nodes["Principled BSDF"].inputs["Base Color"])
pc.apply_tile_normal(m_label, img_weave, (WEAVE[0] / LW, WEAVE[1] / LH), 0.6)   # label UVs run 0..1
if NO_LOGO:                                      # plain patch: the logo file is never read
    _g = pc.srgb_to_linear(LABEL_SRGB)
    m_label.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (_g, _g, _g, 1)
else:
    _tex = m_label.node_tree.nodes.new("ShaderNodeTexImage")
    _tex.image = label_image()
    m_label.node_tree.links.new(_tex.outputs["Color"], m_label.node_tree.nodes["Principled BSDF"].inputs["Base Color"])

# ---------------------------------------------------------------- collections / product parts
root = pc.collection("PD_A_" + SLUG, sc)
c_prod = pc.collection("PD_A_product", sc, root)
c_stage = pc.collection("PD_A_stage", sc, root)


def part(suffix, mesh, mats):
    ob = pc.new_obj(N + suffix, mesh, c_prod, mats, loc=(0, 0, Z0))
    ob["pd_status"] = "provisional"
    return ob


# body: neoprene outside and around the rims (hidden by the binding), lining inside
prof, pm = [], []
for i in range(N_OUT + 1):                       # outer wall, up
    prof.append((0.0, RR + (L - 2 * RR) * i / N_OUT)); pm.append(0)
for i in range(1, N_RIM + 1):                    # top rim
    a = math.pi * i / N_RIM
    prof.append((-RR + RR * math.cos(a), L - RR + RR * math.sin(a))); pm.append(0)
pm[-1] = 1
for i in range(1, N_IN + 1):                     # inner wall, down
    prof.append((-T, (L - RR) - (L - 2 * RR) * i / N_IN)); pm.append(1)
pm[-1] = 0
for i in range(1, N_RIM):                        # bottom rim
    a = math.pi + math.pi * i / N_RIM
    prof.append((-RR + RR * math.cos(a), RR + RR * math.sin(a))); pm.append(0)
part("body", loop_mesh(N + "body", prof, True, KNIT[0], pm), [m_body, m_lining])

# red binding: a tape folded over each rim. Uses the same skin(), so it follows the back cut
RC = 0.0016                                      # corner radius: flat faces and a firm fold, like a ribbon
W2 = T / 2 + BIND
_half = [(W2 - 0.0010, BIND_W), (W2 - 0.0001, BIND_W), (W2, BIND_W - 0.0003), (W2, RC - BIND)]
_half += [(W2 - RC + RC * math.cos(a), RC - BIND - RC * math.sin(a)) for a in (math.pi / 6, math.pi / 3, math.pi / 2)]
tape = [(x - T / 2, z) for x, z in _half] + [(-x - T / 2, z) for x, z in _half[::-1]]
_cut = (1, 2, len(tape) - 3, len(tape) - 2)      # crisp cut edge of the ribbon
part("piping_bottom", loop_mesh(N + "piping_bottom", tape[::-1], False, WEAVE[0], sharp=_cut), [m_piping])
part("piping_top", loop_mesh(N + "piping_top", [(d, L - z) for d, z in tape], False, WEAVE[0], sharp=_cut), [m_piping])

# back seam: flat strip whose ends go under the binding (0.4 mm high, binding stands 0.6 mm)
NS, SW = 40, 0.0045
cols = [(-1, -0.0003), (-0.86, 0.0004), (-0.12, 0.0004), (0, 0.0001), (0.12, 0.0004), (0.86, 0.0004), (1, -0.0003)]
vs, fs, uv = [], [], []
zs = [0.0045 + (L - 0.009) * i / NS for i in range(NS + 1)]
for z in zs:
    vs += [at(c * SW, z, d) for c, d in cols]
for i in range(NS):
    for j in range(len(cols) - 1):
        q = i * len(cols) + j
        fs.append((q, q + 1, q + 1 + len(cols), q + len(cols)))
        uv += [(cols[j][0] * SW, zs[i]), (cols[j + 1][0] * SW, zs[i]), (cols[j + 1][0] * SW, zs[i + 1]), (cols[j][0] * SW, zs[i + 1])]
part("seam", make_mesh(N + "seam", vs, fs, uv), [m_body])

# stitching: a row on each side of the seam, one on each binding, one around the label
st = Stitches()
z_in = BIND_W - 0.0008                            # first and last stitch slip under the ribbon
for side in (-1, 1):
    n = 68
    for i in range(n):
        st.add(side * 0.0062, z_in + (L - 2 * z_in) * (i + 0.5) / n, math.pi / 2, 0.0028, 0.0007, 0.0)
for z in (0.0052, L - 0.0052):
    n = 104
    for i in range(n):
        st.add(PERIM * (i + 0.5) / n, z, 0.0, 0.0026, 0.0006, BIND, 0.00025)

# label: rounded patch, 0.8 mm thick, opaque artwork
LD = 0.0008
rows = [LR * (1 - math.cos(math.pi / 2 * i / 5)) for i in range(6)]
rows = rows + [LR + (LH - 2 * LR) * i / 8 for i in range(1, 8)] + [LH - r for r in rows[::-1]]
NC = 20


def half_width(y, inset=0.0):
    r, e = LR - inset, min(y, LH - y) - inset
    return LW / 2 - inset - (r - math.sqrt(max(0.0, r * r - (r - e) ** 2)) if e < r else 0.0)


vs, fs, uv, uvv = [], [], [], []
for y in rows:
    hw = half_width(y)
    for i in range(NC + 1):
        x = -hw + 2 * hw * i / NC
        vs.append(at(S_FRONT + x, LZ - LH / 2 + y, LD)); uvv.append((x / LW + 0.5, y / LH))
for r in range(len(rows) - 1):
    for i in range(NC):
        q = r * (NC + 1) + i
        fs.append((q, q + 1, q + NC + 2, q + NC + 1))
edge = [i for i in range(NC + 1)] + [r * (NC + 1) + NC for r in range(1, len(rows))]
edge += [(len(rows) - 1) * (NC + 1) + i for i in range(NC - 1, -1, -1)] + [r * (NC + 1) for r in range(len(rows) - 2, 0, -1)]
b0 = len(vs)
for q in edge:                                   # skirt that sinks into the fabric
    x, y = (uvv[q][0] - 0.5) * LW, uvv[q][1] * LH
    vs.append(at(S_FRONT + x * 1.006, LZ + (y - LH / 2) * 1.006, -0.0003)); uvv.append(uvv[q])
for i in range(len(edge)):
    j = (i + 1) % len(edge)
    fs.append((edge[i], b0 + i, b0 + j, edge[j]))
for f in fs:
    uv += [uvv[q] for q in f]
me_label = make_mesh(N + "label", vs, fs, uv)
_rim = set(edge)
for e in me_label.edges:                         # crisp edge: a flat woven patch, not a cushion
    if e.vertices[0] in _rim and e.vertices[1] in _rim:
        e.use_edge_sharp = True
part("label", me_label, [m_label])

ins = 0.0024                                     # stitch line, inset from the label edge
hx, hy, rr = LW / 2 - ins, LH / 2 - ins, LR - ins
nx, ny = 22, 18
for i in range(nx):
    x = (hx - rr) * (2 * (i + 0.5) / nx - 1)
    for y in (-hy, hy):
        st.add(S_FRONT + x, LZ + y, 0.0, 0.0020, 0.00045, LD, 0.00018)
for i in range(ny):
    y = (hy - rr) * (2 * (i + 0.5) / ny - 1)
    for x in (-hx, hx):
        st.add(S_FRONT + x, LZ + y, math.pi / 2, 0.0020, 0.00045, LD, 0.00018)
for qx, qz, a0 in ((1, 1, 0.0), (-1, 1, 0.5), (-1, -1, 1.0), (1, -1, 1.5)):
    for i in range(2):
        a = math.pi * (a0 + 0.25 * i + 0.125)
        st.add(S_FRONT + qx * (hx - rr) + rr * math.cos(a), LZ + qz * (hy - rr) + rr * math.sin(a), a + math.pi / 2,
               0.0018, 0.00045, LD, 0.00018)
part("stitches", st.mesh(N + "stitches"), [m_thread])

# ---------------------------------------------------------------- stage (pedestal with red glow ring)
m_ped = pc.make_mat("MAT_stage_A_pedestal", (0.020, 0.020, 0.022, 1), 0.0, 0.75, Specular_IOR_Level=0.2)
me_ped = pc.spin_mesh("PD_A_pedestal", [(0.0, 0.0), (0.0, 0.150), (0.016, 0.150), (0.022, 0.1440), (0.022, 0.0)], 96, uv_ref_r=0.1)
pc.new_obj("PD_A_pedestal", me_ped, c_stage, [m_ped], rot=(0, -math.pi / 2, 0))
m_glow = pc.make_mat("MAT_stage_A_glow", RED, 0.0, 0.5)
_b = m_glow.node_tree.nodes["Principled BSDF"]
_b.inputs["Emission Color"].default_value = RED
_b.inputs["Emission Strength"].default_value = 1.0
me_glow = pc.bevel_ring_curve("PD_A_pedestal_glow", 0.1475, 0.1475, z=0.0195, thickness=0.0016, points=128)
pc.new_obj("PD_A_pedestal_glow", me_glow, c_stage, [m_glow])

cam = pc.setup_stage(sc, c_stage, (0.55, -0.95, 0.42), (0.0, 0.0, 0.165), lens=60, floor_size=6.0, tag="A",
                     key=125, rim=125, fill=50)
# a red rim light stains black fabric and the lining: here the rim is neutral and red stays in the product
for _n, _c in (("rim_red", (1.0, 0.97, 0.94)), ("key", (1.0, 0.97, 0.94)), ("fill", (0.94, 0.97, 1.0))):
    bpy.data.objects["PD_stage_A_" + _n].data.color = _c


def add_light(nm, loc, energy, size):
    ld = bpy.data.lights.new(nm, 'AREA')
    ld.energy, ld.size = energy, size
    ob = pc.link(bpy.data.objects.new(nm, ld), c_stage)
    ob.location = loc
    ob.rotation_euler = (Vector((0, 0, 0.165)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


add_light("PD_stage_A_top", (0.0, 0.35, 1.9), 12, 1.0)              # soft overhead: opens the interior
add_light("PD_stage_A_side", (2.6, 1.5, 1.2), 105, 1.4)             # grazing light opposite to the rim
# seamless backdrop: the floor curves up into a wall all around, so there is no horizon from any side
_cyc = [(0.0, 0.0), (0.0, 3.8)] + [(1.5 - 1.5 * math.cos(a), 3.8 + 1.5 * math.sin(a)) for a in (math.pi / 16 * i for i in range(1, 9))] + [(5.0, 5.3)]
_fl = bpy.data.objects["PD_stage_A_floor"]
_old = _fl.data
_fl.data = pc.spin_mesh("PD_A_backdrop", _cyc, 96, sharp_deg=60)
_fl.rotation_euler = (0, -math.pi / 2, 0)
bpy.data.meshes.remove(_old)
_fl.data.materials.append(pc.make_mat("MAT_stage_A_floor", (0.05, 0.05, 0.053, 1), 0.0, 0.9, Specular_IOR_Level=0.1))
pc.show_in_viewport(sc, 'MATERIAL', True)

product = list(c_prod.objects)
RESULT = {"tris": sum(len(p.vertices) - 2 for o in product for p in o.data.polygons),
          "objects": len(product), "perimeter_m": round(PERIM, 4), "knit_u_scale": round(u_scale(KNIT[0]), 4),
          "z_min": round(min(v.co.z for o in product for v in o.data.vertices), 5),
          "z_max": round(max(v.co.z for o in product for v in o.data.vertices), 5)}

# ---------------------------------------------------------------- outputs (background only)
if bpy.app.background:
    if not NO_LOGO:
        RESULT["blend"] = pc.save_blend(sc, SLUG)
    for o in product:
        o.location = (0, 0, 0)                   # origin at the base of the product
    try:
        RESULT["glb"] = pc.export_glb(product, SLUG + ("-unbranded" if NO_LOGO else ""))
    finally:
        for o in product:
            o.location = (0, 0, Z0)
print("PD_A", RESULT)

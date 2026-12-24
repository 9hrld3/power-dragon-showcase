"""Entrega C - maniqui de powerlifter vestido, con puntos tactiles HS_*.
Idempotente. Escena propia PD_C. Frente = -Y, arriba = +Z, izquierda del maniqui = +X. Unidades en metros.
MEDIDAS PROVISIONALES (figura generica de ~1,75 m); las prendas NO son datos confirmados de Power Dragon.
Malla y zapatos: genericos, sin marca, sin product_slug.

Metodo: el cuerpo es un campo de distancia (musculos fundidos entre si) convertido en malla con OpenVDB.
Las prendas salen de ese mismo campo, asi que calzan sin atravesarlo.

PD_NO_LOGO=1 (variable de entorno) exporta mannequin-unbranded.glb: sin dragon ni logo en la etiqueta; no toca el .blend ni el .glb normal.
En segundo plano (blender -b) guarda, exporta, comprueba y renderiza; con ventana solo construye la escena.
Uso: blender -b --factory-startup --python-exit-code 1 -P pd_c_mannequin.py [-- --no-render] [-- --views front,back]"""
import bpy, bmesh, math, sys, os, json, ast, importlib
import numpy as np
import openvdb as vdb
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import pd_common as pc
import pd_render_helper as rh
importlib.reload(pc)

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
BRAND = os.path.join(pc.ROOT, "assets", "brand")
PREVIEWS = os.path.join(pc.ROOT, "assets", "references", "_previews")
RED = pc.hex_rgba(pc.BRAND_RED_HEX)
NO_LOGO = os.environ.get("PD_NO_LOGO") == "1"

sc = pc.get_scene("PD_C")
pc.purge(("PD_C_", "PD_mannequin", "HS_", "MAT_mannequin", "PD_stage_C", "MAT_stage_C", "PD_World_C", "PD_img_C"))


def V(*a):
    return np.array(a, dtype=np.float64)


# ---------------------------------------------------------------- pose (left side, mirrored in X)
HIP, KNEE, ANKLE = V(.105, .030, .930), V(.200, -.045, .500), V(.208, .045, .090)
SHOULDER, ELBOW = V(.212, .035, 1.400), V(.338, .135, 1.172)
BAR_Z, BAR_R = 1.440, .0145
HAND_X = .520
TOE_OUT = math.radians(18)


# ---------------------------------------------------------------- distance-field toolkit
class Field:
    """Dense distance grid over a box. Primitives are evaluated only near themselves."""
    def __init__(self, lo, hi, h, fill=.2):
        self.lo, self.h = np.array(lo, float), h
        self.n = (np.ceil((np.array(hi) - self.lo) / h)).astype(int) + 1
        self.a = np.full(self.n, fill, dtype=np.float32)

    def add(self, fn, lo, hi, k=.02, pad=.07):
        i0 = np.maximum(((np.array(lo) - pad - self.lo) / self.h).astype(int), 0)
        i1 = np.minimum(((np.array(hi) + pad - self.lo) / self.h).astype(int) + 2, self.n)
        if (i1 <= i0).any():
            return
        ax = [(self.lo[i] + self.h * np.arange(i0[i], i1[i])).astype(np.float32) for i in range(3)]
        X, Y, Z = np.meshgrid(*ax, indexing='ij', sparse=True)
        d = fn(X, Y, Z)
        s = tuple(slice(i0[i], i1[i]) for i in range(3))
        self.a[s] = smin(self.a[s], d, k)

    def mirrored(self):
        """Full field from the x >= 0 half (lo.x must be 0)."""
        f = Field.__new__(Field)
        f.h, f.lo = self.h, self.lo.copy()
        f.a = np.concatenate([self.a[:0:-1], self.a], axis=0)
        f.lo[0] = -self.h * (self.a.shape[0] - 1)
        f.n = np.array(f.a.shape)
        return f

    def like(self, a):
        f = Field.__new__(Field)
        f.h, f.lo, f.n, f.a = self.h, self.lo, self.n, a.astype(np.float32)
        return f

    def points(self):
        ax = [(self.lo[i] + self.h * np.arange(self.n[i])).astype(np.float32) for i in range(3)]
        return np.meshgrid(*ax, indexing='ij', sparse=True)

    def sample(self, P):
        q = (np.asarray(P) - self.lo) / self.h
        q = np.clip(q, 0, self.n - 1.001)
        i = q.astype(int); f = q - i
        out = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                    out = out + w * self.a[i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz]
        return out

    def grad(self, P, e=None):
        e = e or self.h
        P = np.asarray(P)
        return np.stack([(self.sample(P + d) - self.sample(P - d)) / (2 * e) for d in np.eye(3) * e], axis=-1)

    def blurred(self, r, passes=2):
        a = self.a.copy()
        for _ in range(passes):
            for axis in range(3):
                p = np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(3)], mode='edge')
                c = np.cumsum(p, axis=axis, dtype=np.float64)
                n = a.shape[axis]
                a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(c, range(0, n), axis)) / (2 * r + 1)).astype(np.float32)
        return a

    def quads(self, iso=0.0):
        g = vdb.FloatGrid(1.0)
        g.copyFromArray(self.a)
        p, q = g.convertToQuads(iso)
        return p.astype(np.float64) * self.h + self.lo, q.astype(np.int64)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def smax(a, b, k):
    return -smin(-a, -b, k)


def unit(v):
    return v / np.linalg.norm(v)


def table(rows, n=200):
    """Smoothed lookup tables from (t, value...) rows."""
    rows = np.array(rows, float)
    t = np.linspace(rows[0, 0], rows[-1, 0], n)
    ker = np.hanning(int(n * .16) | 1); ker /= ker.sum()
    cols = []
    for c in range(1, rows.shape[1]):
        y = np.interp(t, rows[:, 0], rows[:, c])
        cols.append(np.convolve(np.pad(y, len(ker) // 2, mode='reflect', reflect_type='odd'), ker, 'valid'))
    return t, cols


def loft(A, B, front, rows, cap=.03):
    """Limb from A to B. rows = (t, half width, half depth, side offset, front offset)."""
    L = np.linalg.norm(B - A); w = (B - A) / L
    v = unit(front - w * np.dot(front, w)); u = np.cross(v, w)
    if u[0] < 0:
        u = -u                              # u always points to the outer side
    t_, cols = table(rows)

    def f(X, Y, Z):
        dx, dy, dz = X - A[0], Y - A[1], Z - A[2]
        s = dx * w[0] + dy * w[1] + dz * w[2]
        t = np.clip(s / L, 0, 1)
        ru, rv, ou, ov = (np.interp(t, t_, c).astype(np.float32) for c in cols)
        a = dx * u[0] + dy * u[1] + dz * u[2] - ou
        b = dx * v[0] + dy * v[1] + dz * v[2] - ov
        rho = np.maximum(np.sqrt((a / ru) ** 2 + (b / rv) ** 2), .15)
        d = np.sqrt(a * a + b * b) * (1 - 1 / rho)
        d = np.where(rho <= .15, -np.minimum(ru, rv), d)
        return smax(d, np.maximum(-s, s - L), cap)
    m = max(max(r[1], r[2]) + max(abs(r[3]), abs(r[4])) for r in rows)
    return f, np.minimum(A, B) - m, np.maximum(A, B) + m


def ell(c, r, rot=(0, 0, 0)):
    """Ellipsoid; rot = XYZ euler degrees."""
    c, r = V(*c), V(*r)
    R = np.array(Matrix.Rotation(math.radians(rot[2]), 3, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 3, 'X'))

    def f(X, Y, Z):
        dx, dy, dz = X - c[0], Y - c[1], Z - c[2]
        q = [R[0, i] * dx + R[1, i] * dy + R[2, i] * dz for i in range(3)]
        k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3)))
        k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f, c - r.max(), c + r.max()


def cap(A, B, ra, rb):
    A, B = V(*A), V(*B)
    w = B - A; L2 = float(w @ w)

    def f(X, Y, Z):
        t = np.clip(((X - A[0]) * w[0] + (Y - A[1]) * w[1] + (Z - A[2]) * w[2]) / L2, 0, 1)
        return np.sqrt((X - A[0] - t * w[0]) ** 2 + (Y - A[1] - t * w[1]) ** 2 + (Z - A[2] - t * w[2]) ** 2) - (ra + (rb - ra) * t)
    m = max(ra, rb)
    return f, np.minimum(A, B) - m, np.maximum(A, B) + m


def on(A, B, t, side=0., front=0., fdir=V(0, -1, 0)):
    """Point on a bone with an outward/front offset, for placing muscles."""
    w = unit(B - A); v = unit(fdir - w * (fdir @ w)); u = np.cross(v, w)
    if u[0] < 0:
        u = -u
    return A + (B - A) * t + u * side + v * front


def muscle(A, B, t, side, front, r, fdir=V(0, -1, 0)):
    """Ellipsoid aligned with a bone; r = (side, front, along)."""
    w = unit(B - A); v = unit(fdir - w * (fdir @ w)); u = np.cross(v, w)
    if u[0] < 0:
        u = -u
    c = A + (B - A) * t + u * side + v * front

    def f(X, Y, Z):
        d = (X - c[0], Y - c[1], Z - c[2])
        q = [d[0] * e[0] + d[1] * e[1] + d[2] * e[2] for e in (u, v, w)]
        k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3)))
        k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f, c - max(r), c + max(r)


# ---------------------------------------------------------------- body
H = .004
half = Field((0, -.24, -.01), (.62, .27, 1.77), H)
FRONT = V(0, -1, 0)


def torso_fn(X, Y, Z):
    # z, centre y, half width, depth to the front, depth to the back
    z_, (cy, hw, df, db) = table([
        (.84, .030, .150, .095, .100), (.90, .030, .168, .105, .110), (.97, .030, .172, .112, .108),
        (1.04, .026, .163, .116, .098), (1.12, .018, .160, .116, .094), (1.21, .012, .170, .116, .102),
        (1.30, .012, .180, .116, .114), (1.37, .018, .172, .106, .118), (1.43, .030, .130, .086, .104),
        (1.48, .038, .074, .062, .076), (1.52, .038, .052, .050, .056)])
    z = np.clip(Z, z_[0], z_[-1])
    cy, hw, df, db = (np.interp(z, z_, c).astype(np.float32) for c in (cy, hw, df, db))
    b = Y - cy
    rb = np.where(b < 0, df, db)
    n = 2.35
    rho = np.maximum((np.abs(X / hw) ** n + np.abs(b / rb) ** n) ** (1 / n), .2)
    d = np.sqrt(X * X + b * b) * (1 - 1 / rho)
    d = np.where(rho <= .2, -.08, d)
    return smax(d, np.maximum(z_[0] - Z, Z - z_[-1]), .05)


half.add(torso_fn, (0, -.12, .84), (.2, .16, 1.52), .001)
for prim, k in [
    (cap((0, .048, 1.44), (0, .014, 1.59), .059, .046), .025),                   # neck
    (cap((.026, .024, 1.47), (.043, .012, 1.585), .017, .012), .02),              # sternomastoid
    (cap((.026, .062, 1.515), (.165, .062, 1.440), .032, .046), .045),           # trapezius
    (ell((.090, .098, 1.365), (.095, .050, .095), (0, 0, -12)), .04),            # upper back
    (ell((.140, .062, 1.245), (.055, .068, .130), (0, 10, 0)), .04),             # latissimus
    (ell((.038, .100, 1.130), (.032, .028, .150)), .035),                        # spinal erectors
    (ell((.084, -.076, 1.330), (.098, .044, .066), (0, 14, 14)), .028),          # pectoral
    (ell((.040, -.085, 1.160), (.045, .030, .120)), .035),                       # abdomen
    (ell((.088, .100, .905), (.088, .076, .092), (0, 0, 10)), .045),             # glute
    (ell((.135, .035, .880), (.045, .075, .110)), .06),                          # hip side
    (cap((0, -.026, 1.548), (0, .004, 1.470), .034, .042), .03),                 # throat
    # head: smooth mannequin egg, no face
    (ell((0, .004, 1.657), (.079, .097, .088)), .015),
    (ell((0, -.032, 1.592), (.057, .062, .076), (-8, 0, 0)), .03),
    (ell((0, -.066, 1.545), (.031, .026, .024)), .025),                          # chin
]:
    half.add(*prim, k)

# legs
thigh = loft(HIP, KNEE, FRONT, [
    (0, .090, .108, .006, -.004), (.18, .100, .114, .006, 0), (.40, .098, .108, .004, .006), (.62, .084, .092, .002, .006),
    (.80, .064, .072, 0, .002), (.92, .058, .063, 0, 0), (1, .055, .058, 0, 0)])
calf = loft(KNEE, ANKLE, FRONT, [
    (0, .054, .056, 0, 0), (.10, .053, .056, 0, -.004), (.22, .059, .064, 0, -.012), (.36, .064, .069, .001, -.015),
    (.52, .0585, .062, .001, -.011), (.70, .0445, .048, 0, -.004), (.86, .0355, .041, 0, 0), (1, .028, .034, 0, 0)])
half.add(*thigh, .05)
half.add(*calf, .03)
for prim, k in [
    (muscle(HIP, KNEE, .78, -.036, .030, (.034, .036, .070)), .025),      # vastus medialis
    (muscle(HIP, KNEE, .55, .046, .024, (.044, .052, .140)), .03),        # vastus lateralis
    (muscle(HIP, KNEE, .45, .002, .062, (.046, .040, .160)), .03),        # rectus femoris
    (muscle(HIP, KNEE, .52, .004, -.060, (.060, .046, .140)), .035),      # hamstrings
    (muscle(HIP, KNEE, .22, -.050, -.006, (.050, .072, .120)), .04),      # adductors
    (ell(KNEE + V(0, -.044, .006), (.030, .020, .034)), .022),            # patella
    (muscle(KNEE, ANKLE, .29, -.027, -.040, (.036, .036, .085)), .02),    # gastrocnemius, inner
    (muscle(KNEE, ANKLE, .26, .027, -.037, (.034, .034, .075)), .02),     # gastrocnemius, outer
    (muscle(KNEE, ANKLE, .34, .022, .022, (.030, .028, .115)), .025),     # tibialis
]:
    half.add(*prim, k)

# the bar rests on the back: find where the surface is
_ys = np.linspace(.0, .24, 481)
_back = max(_ys[np.where(half.sample(np.stack([np.full_like(_ys, x), _ys, np.full_like(_ys, BAR_Z)], -1)) < 0)[0]].max() for x in np.linspace(0, .15, 16))
BAR_Y = float(_back + .0095 + BAR_R)
WRIST = V(HAND_X - .028, BAR_Y + .020, BAR_Z - .078)

upper = loft(SHOULDER, ELBOW, FRONT, [
    (0, .058, .064, 0, 0), (.25, .058, .064, 0, 0), (.50, .053, .061, 0, 0), (.75, .046, .050, 0, 0), (1, .040, .043, 0, 0)])
UP = unit(ELBOW - SHOULDER)
BIC = V(0, -1, .55)       # the biceps faces forward and up
half.add(*upper, .035)
fore = loft(ELBOW, WRIST, V(0, -1, 0), [
    (0, .040, .042, 0, 0), (.15, .046, .047, 0, .002), (.32, .047, .046, 0, .003), (.55, .039, .036, 0, 0),
    (.80, .030, .025, 0, 0), (1, .029, .022, 0, 0)])
half.add(*fore, .028)
for prim, k in [
    (ell((.236, .032, 1.392), (.066, .074, .088), (0, -26, 0)), .03),                       # deltoid
    (ell((.205, -.020, 1.385), (.052, .046, .072), (0, -20, 0)), .03),                      # front deltoid
    (cap(on(SHOULDER, ELBOW, .38, 0, .024, BIC), on(SHOULDER, ELBOW, .76, 0, .020, BIC), .040, .030), .02),    # biceps
    (cap(on(SHOULDER, ELBOW, .30, .008, -.026, BIC), on(SHOULDER, ELBOW, .70, .004, -.022, BIC), .042, .032), .022),  # triceps
    (ell(ELBOW + V(.004, .026, -.012), (.022, .022, .022)), .02),
    (muscle(ELBOW, WRIST, .20, .016, .012, (.032, .034, .075)), .02),          # brachioradialis
]:
    half.add(*prim, k)
body = half.mirrored()
print("PD: body field ready, bar y = %.3f" % BAR_Y)


# ---------------------------------------------------------------- hand (own finer grid)
def hand_field():
    f = Field((HAND_X - .10, BAR_Y - .065, BAR_Z - .19), (HAND_X + .085, BAR_Y + .085, BAR_Z + .065), .0022, .05)
    pad = .03

    def bar_pt(x, r, deg):      # polar position around the bar: 0 = back, 90 = top, 180 = front
        a = math.radians(deg)
        return (x, BAR_Y + r * math.cos(a), BAR_Z + r * math.sin(a))
    f.add(*fore, .001, pad)
    xs = [HAND_X + (i - 1.5) * .0205 for i in range(4)]
    k_r = [.0345, .0355, .0345, .0325]
    for i, x in enumerate(xs):
        wx = WRIST[0] + (i - 1.5) * .0125
        f.add(*cap((wx, WRIST[1], WRIST[2] + .004), bar_pt(x, k_r[i], 22), .0165, .0125), .012, pad)
    f.add(*ell((WRIST[0] - .020, WRIST[1] - .006, WRIST[2] + .034), (.019, .017, .034), (0, 12, 0)), .014, pad)    # thenar
    f.add(*ell((WRIST[0] + .026, WRIST[1] - .002, WRIST[2] + .038), (.014, .016, .034), (0, 8, 0)), .012, pad)     # hypothenar
    fingers = f.like(np.full(f.n, .05))
    for i, x in enumerate(xs):
        g = f.like(np.full(f.n, .05))
        s = (.98, 1.03, 1.0, .88)[i]
        r = .0098 * s
        pts = [bar_pt(x, k_r[i], 22), bar_pt(x, .0355, 88), bar_pt(x, .0300, 158), bar_pt(x, .0262, 215)]
        for (a, b, ra, rb) in ((pts[0], pts[1], r * 1.14, r * 1.05), (pts[1], pts[2], r * 1.05, r * .97), (pts[2], pts[3], r * .97, r * .86)):
            g.add(*cap(a, b, ra, rb), .003, pad)
        fingers.a = smin(fingers.a, g.a, .0022)
    f.a = smin(f.a, fingers.a, .007)
    x0 = xs[0]
    th = [(WRIST[0] - .024, WRIST[1] - .010, WRIST[2] + .030), (x0 - .022, BAR_Y + .006, BAR_Z - .0285),
          (x0 - .017, BAR_Y - .023, BAR_Z - .019), (x0 - .010, BAR_Y - .031, BAR_Z + .004)]
    for a, b, ra, rb in ((th[0], th[1], .0145, .0118), (th[1], th[2], .0118, .0108), (th[2], th[3], .0108, .0092)):
        f.add(*cap(a, b, ra, rb), .005, pad)
    return f


hand = hand_field()


# ---------------------------------------------------------------- mesh toolkit
class Part:
    """Accumulates geometry with explicit vertex normals, so low poly counts still shade smoothly."""
    def __init__(self):
        self.v, self.n, self.f, self.m, self.uv, self.count = [], [], [], [], [], 0

    def add(self, v, faces, normals=None, mat=0, uv=None):
        v = np.asarray(v, float)
        faces = [tuple(int(i) for i in f) for f in faces]
        if normals is None:
            normals = area_normals(v, faces)
        self.v.append(v); self.n.append(np.asarray(normals, float))
        self.f += [tuple(i + self.count for i in f) for f in faces]
        self.m += list(mat) if hasattr(mat, '__len__') else [mat] * len(faces)
        # uv: per vertex array, or list of per-corner tuples
        if uv is None:
            uv = np.zeros((len(v), 2))
        if isinstance(uv, list):
            self.uv += uv
        else:
            self.uv += [tuple(uv[i]) for f in faces for i in f]
        self.count += len(v)

    def mirror(self):
        p = Part()
        p.v = [a * (-1, 1, 1) for a in self.v]; p.n = [a * (-1, 1, 1) for a in self.n]
        p.count, p.m = self.count, list(self.m)
        i = 0
        for f in self.f:
            c = self.uv[i:i + len(f)]; i += len(f)
            p.f.append(f[::-1]); p.uv += c[::-1]
        return p

    def merge(self, o):
        self.f += [tuple(i + self.count for i in f) for f in o.f]
        self.v += o.v; self.n += o.n; self.m += o.m; self.uv += o.uv; self.count += o.count
        return self

    def obj(self, name, mats, col, parent=None, props=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.concatenate(self.v).tolist(), [], self.f)
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(self.uv, dtype=np.float32).ravel())
        me.polygons.foreach_set("material_index", self.m)
        me.polygons.foreach_set("use_smooth", [True] * len(self.f))
        me.update()
        n = np.concatenate(self.n); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        me.normals_split_custom_set_from_vertices(n.tolist())
        ob = pc.new_obj(name, me, col, mats)
        ob.parent = parent
        for k, val in (props or {}).items():
            ob[k] = val
        return ob


def area_normals(v, faces):
    n = np.zeros_like(v)
    for f in faces:
        p = v[list(f)]
        c = np.cross(p[1] - p[0], p[2] - p[0]) if len(f) == 3 else np.cross(p[2] - p[0], p[3] - p[1])
        for i in f:
            n[i] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def boundary_edges(faces):
    seen = {}
    for f in faces:
        for a, b in zip(f, tuple(f[1:]) + (f[0],)):
            seen[(a, b)] = seen.get((a, b), 0) + 1
    return [(a, b) for (a, b) in seen if (b, a) not in seen]


def iso_patch(field, iso, region, tris, snap=True, keep_big=True):
    """Surface field == iso limited to region(P) > 0, with the edge snapped to region == 0 and reduced to ~tris."""
    P, Q = field.quads(iso)
    r = region(P)
    Q = Q[(r[Q] > 0).sum(1) >= 3]
    # drop stray islands
    bm = bmesh.new()
    vs = {}
    for i in np.unique(Q):
        vs[i] = bm.verts.new(P[i])
    for q in Q:
        try:
            bm.faces.new([vs[i] for i in q])
        except ValueError:
            pass
    if keep_big:
        bm.faces.ensure_lookup_table(); bm.faces.index_update()
        tag, groups = set(), []
        for f0 in bm.faces:
            if f0.index in tag:
                continue
            stack, g = [f0], []
            tag.add(f0.index)
            while stack:
                f = stack.pop(); g.append(f)
                for e in f.edges:
                    for o in e.link_faces:
                        if o.index not in tag:
                            tag.add(o.index); stack.append(o)
            groups.append(g)
        big = max(len(g) for g in groups)
        bmesh.ops.delete(bm, geom=[f for g in groups if len(g) < .12 * big for f in g], context='FACES')
    if snap:
        bv = [v for v in bm.verts if any(e.is_boundary for e in v.link_edges)]
        p = np.array([v.co for v in bv])
        idx = {v: i for i, v in enumerate(bv)}
        nb = [[idx[e.other_vert(v)] for e in v.link_edges if e.is_boundary] for v in bv]
        pair = np.array([q if len(q) == 2 else (i, i) for i, q in enumerate(nb)])
        for it in range(16):
            if it < 12:                     # even out the staircase left by the voxels
                p = .5 * p + .25 * (p[pair[:, 0]] + p[pair[:, 1]])
            e = 1e-3
            gr = np.stack([(region(p + d) - region(p - d)) / (2 * e) for d in np.eye(3) * e], -1)
            n = field.grad(p); n /= np.linalg.norm(n, axis=1, keepdims=True)
            gr -= n * (gr * n).sum(1, keepdims=True)
            step = region(p)[:, None] * gr / np.maximum((gr * gr).sum(1, keepdims=True), .05)
            p = p - np.clip(step, -.004, .004)
            p = p - n * (field.sample(p) - iso)[:, None]
        for v, c in zip(bv, p):
            v.co = c
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=field.h * .22)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    me = bpy.data.meshes.new("PD_C_tmp"); bm.to_mesh(me); n0 = len(bm.faces); bm.free()
    ob = bpy.data.objects.new("PD_C_tmp", me)
    bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new("d", 'DECIMATE'); md.ratio = min(1.0, tris / n0)
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    v = np.array([x.co for x in out.vertices]); f = [tuple(p.vertices) for p in out.polygons]
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(out)
    n = field.grad(v); n /= np.linalg.norm(n, axis=1, keepdims=True)
    inner = np.ones(len(v), bool); inner[[i for e in boundary_edges(f) for i in e]] = False
    v[inner] -= (n * np.clip(field.sample(v) - iso, -.002, .002)[:, None])[inner]
    return v, f, n


def rim(part, v, f, n, thick, mat=0, uv=None, where=None):
    """Turn the open edge inwards so the cloth shows its thickness."""
    ed = [e for e in boundary_edges(f) if where is None or (where(v[e[0]]) and where(v[e[1]]))]
    ids = sorted({i for e in ed for i in e}); pos = {i: k for k, i in enumerate(ids)}
    m = len(ids)
    out = np.zeros((m, 3))
    for a, b in ed:
        o = np.cross(v[b] - v[a], n[a] + n[b])
        out[pos[a]] += o; out[pos[b]] += o
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    nn = n[ids]
    vv = np.concatenate([v[ids], v[ids] - nn * thick * .4 + out * thick * .25, v[ids] - nn * thick])
    nr = np.concatenate([nn + out * .4, out, out])
    fs = []
    for a, b in ed:
        a, b = pos[a], pos[b]
        fs += [(b, a, a + m, b + m), (b + m, a + m, a + 2 * m, b + 2 * m)]
    part.add(vv, fs, nr, mat, None if uv is None else np.tile(uv, (len(vv), 1)))


def tube(part, field, centre, axes, rows, nseg, iso=0.0, rmax=.16, smooth=1, hull=False, arc=None, uv0=0.0):
    """Wrap a band around whatever is inside `field`.
    centre(s), axes(s) -> frame at arc length s; rows = groups of [(s, offset, material)], each group shades as one surface."""
    all_s = sorted({r[0] for g in rows for r in g})
    a0, a1 = arc or (0, 2 * math.pi)
    na = nseg if arc is None else nseg + 1
    th = a0 + (a1 - a0) * np.arange(na) / nseg
    rr = np.arange(.012, rmax, .0015)
    rad = {}
    R = []
    for s in all_s:
        c = centre(s); u, v = axes(s)
        d = np.cos(th)[:, None] * u + np.sin(th)[:, None] * v
        phi = field.sample(c + d[:, None, :] * rr[None, :, None]) - iso
        first = np.where((phi > 0).any(1), (phi > 0).argmax(1), len(rr) - 1)
        first = np.maximum(first, 1)
        p0, p1 = phi[np.arange(na), first - 1], phi[np.arange(na), first]
        R.append(rr[first - 1] + .0015 * np.clip(-p0 / np.where(p1 - p0 == 0, 1, p1 - p0), 0, 1))
    R = np.array(R)
    if hull:
        for i in range(len(R)):
            x, y = R[i] * np.cos(th), R[i] * np.sin(th)
            dirs = np.linspace(0, 2 * math.pi, 360, endpoint=False)
            sup = (x[:, None] * np.cos(dirs) + y[:, None] * np.sin(dirs)).max(0)
            c = np.cos(th[:, None] - dirs)
            R[i] = np.where(c > .05, sup / np.maximum(c, .05), 9).min(1)
    for _ in range(smooth):
        if arc is None:
            R = np.maximum(R, (np.roll(R, 1, 1) + np.roll(R, -1, 1) + 2 * R) / 4)
        q = np.pad(R, ((1, 1), (0, 0)), mode='edge')
        R = np.maximum(R, (q[:-2] + q[2:] + 2 * R) / 4)
    for s, r in zip(all_s, R):
        rad[s] = r
    girth = 2 * math.pi * float(R.mean())
    ulen = girth * (th - a0) / (2 * math.pi)
    for g in rows:
        P, UVv = [], []
        run = 0.0; prev = None
        for (s, off, m) in g:
            u, v = axes(s)
            p = centre(s) + (rad[s] + off)[:, None] * (np.cos(th)[:, None] * u + np.sin(th)[:, None] * v)
            if prev is not None:
                run += float(np.linalg.norm(p - prev, axis=1).mean())
            prev = p; P.append(p); UVv.append(run)
        P = np.concatenate(P)
        fs, uv, ms = [], [], []
        for k in range(len(g) - 1):
            for j in range(nseg):
                j2 = (j + 1) % na
                a, b, c, d = k * na + j, k * na + j2, (k + 1) * na + j2, (k + 1) * na + j
                x0 = ulen[j]; x1 = ulen[j] + girth * (a1 - a0) / (2 * math.pi) / nseg
                fs.append((a, b, c, d)); ms.append(g[k][2])
                uv += [(x0, g[0][0] + UVv[k]), (x1, g[0][0] + UVv[k]), (x1, g[0][0] + UVv[k + 1]), (x0, g[0][0] + UVv[k + 1])]
        nrm = area_normals(P, fs)
        mid = np.concatenate([np.repeat(centre(s)[None], na, 0) for (s, _, _) in g])
        if len(g) > 2 and ((P - mid) * nrm).sum() < 0 or (len(g) == 2 and g[0][1] == g[1][1] and ((P - mid) * nrm).sum() < 0):
            fs2, uv2 = [], []
            for i, f in enumerate(fs):
                fs2.append(f[::-1]); uv2 += uv[4 * i:4 * i + 4][::-1]
            fs, uv, nrm = fs2, uv2, -nrm
        part.add(P, fs, nrm, ms, uv)

    def surface(s, t, off):
        """Point on the band at arc length s, angle t, at distance off from what it wraps."""
        k = np.array([np.interp(t % (2 * math.pi), np.append(th, 2 * math.pi), np.append(rad[q], rad[q][0])) for q in all_s])
        u, v = axes(s)
        return centre(s) + (np.interp(s, all_s, k) + off) * (math.cos(t) * u + math.sin(t) * v)
    return surface


def rbox(part, c, size, bevel, mat=0, R=None, seg=2, bend=0.0):
    """Bevelled box; bend = curvature (1/m) that wraps it around the waist."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES', profile=.5)
    if bend:
        for x in np.linspace(-.5, .5, 6)[1:-1] * size[0]:
            bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), plane_co=(x, 0, 0), plane_no=(1, 0, 0))
        for v in bm.verts:
            v.co.y += (v.co.x + c[0]) ** 2 * bend / 2
    bm.normal_update(); bm.verts.index_update()
    v = np.array([x.co for x in bm.verts]); n = np.array([x.normal for x in bm.verts]); f = [tuple(x.index for x in q.verts) for q in bm.faces]
    bm.free()
    if R is not None:
        v, n = v @ np.array(R).T, n @ np.array(R).T
    part.add(v + np.asarray(c), f, n, mat)


def rod(part, a, b, r, mat=0, seg=12):
    a, b = V(*a), V(*b); w = unit(b - a)
    u = unit(np.cross(w, V(.3, .9, .2))); v = np.cross(w, u)
    t = 2 * math.pi * np.arange(seg) / seg
    d = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
    j = np.arange(seg); j2 = (j + 1) % seg
    part.add(np.concatenate([a + d * r, b + d * r]), np.stack([j, j2, j2 + seg, j + seg], 1), np.concatenate([d, d]), mat)
    for c, s in ((a, -1), (b, 1)):
        fs = [(i, i2, seg) if s > 0 else (i2, i, seg) for i, i2 in zip(j, j2)]
        part.add(np.concatenate([c + d * r, [c]]), fs, np.tile(w * s, (seg + 1, 1)), mat)


# ---------------------------------------------------------------- garment regions (positive = covered by the garment)
def absx(P):
    P = np.array(P, float); P[..., 0] = np.abs(P[..., 0]); return P


def along(P, A, B):
    w = B - A; L = np.linalg.norm(w); w = w / L
    d = absx(P) - A; s = d @ w
    return s, np.linalg.norm(d - s[..., None] * w, axis=-1), L


HEM_Z, SLEEVE_T, SHORT_T, BELT_Z0, BELT_Z1 = .885, .60, .545, 1.010, 1.110
SL_UP, SL_DN = .148, .122          # knee sleeve reach above / below the joint


def r_shirt(P):
    Pz = np.asarray(P)
    s, d, L = along(P, SHOULDER, ELBOW)
    sleeve = np.where((d < .115) & (s > .4 * L) & (absx(P)[..., 0] > .20), SLEEVE_T * L - s, .3)
    x, y, z = Pz[..., 0], Pz[..., 1], Pz[..., 2]
    neck = (1.500 + .50 * (y + .03) + 1.2 * np.minimum(np.abs(x), .15) ** 2 - z) / 1.12     # sloped neckline, lower at the front
    neck = np.where(z > 1.36, neck, .3)
    # beyond the elbow side everything is outside
    s2, d2, _ = along(P, ELBOW, WRIST)
    away = np.where((s2 > .0) & (d2 < .09), -.1, .3)
    return np.minimum(np.minimum(sleeve, neck), np.minimum(z - HEM_Z, away))


def r_shorts(P):
    s, d, L = along(P, HIP, KNEE)
    return np.minimum(SHORT_T * L - s, .915 - np.asarray(P)[..., 2])


TH_DIR, CA_DIR = unit(HIP - KNEE), unit(ANKLE - KNEE)


def knee_path(s):       # s: metres, + up the thigh, - down the calf; rounded at the joint
    b = .06
    if s > b: return KNEE + TH_DIR * s
    if s < -b: return KNEE - CA_DIR * s
    t = (s + b) / (2 * b)
    p0, p2 = KNEE + CA_DIR * b, KNEE + TH_DIR * b
    return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * KNEE + t * t * p2


def knee_axes(s):
    w = unit(knee_path(s + .004) - knee_path(s - .004))
    u = unit(V(1, 0, 0) - w * w[0])
    return u, np.cross(w, u)


def r_sleeve(P):
    a, da, _ = along(P, KNEE, HIP); b, db, _ = along(P, KNEE, ANKLE)
    up = np.where(a > 0, SL_UP - a, .3); dn = np.where(b > 0, SL_DN - b, .3)
    return np.where(np.minimum(da, db) < .15, np.minimum(up, dn), -.1)


FO_L = float(np.linalg.norm(WRIST - ELBOW)); FO = unit(WRIST - ELBOW)
WR0, WR1 = FO_L - .078, FO_L + .010      # wrist wrap extent along the forearm


def r_visible(P):
    """Body skin that can be seen (2 cm of overlap stays under each garment)."""
    g = .018
    s, d, _ = along(P, ELBOW, WRIST)
    arm = np.where((s > .05) & (d < .08), (WR0 + .03) - s, .3)
    foot = np.asarray(P)[..., 2] - .075
    return np.minimum.reduce([g - r_shirt(P), g - r_shorts(P), g - r_sleeve(P), arm, foot])


# ---------------------------------------------------------------- materials
def cloth(name, col, rough=.85, sheen=None):
    m = pc.make_mat(name, col, 0.0, rough)
    if sheen:       # glTF keeps the tint and ignores the weight, so intensity lives in the tint
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Sheen Weight"].default_value = 1.0
        b.inputs["Sheen Roughness"].default_value = .45
        b.inputs["Sheen Tint"].default_value = (*sheen, 1)
    return m


# blacks sit at 0.025-0.040 linear and each garment has its own tone and finish, so they separate without help from the light
SHIRT = (.034, .034, .0365)                                                             # matt cotton, neutral
m_skin = pc.make_mat("MAT_mannequin_body", (.27, .27, .28, 1), 0.0, .58)
m_shirt = cloth("MAT_mannequin_shirt", (*SHIRT, 1), .92, (.03, .03, .033))
m_shorts = cloth("MAT_mannequin_singlet", (.050, .058, .078, 1), .55, (.05, .055, .07))   # blue grey, satin
m_knit = cloth("MAT_mannequin_knee_sleeve", (.040, .040, .041, 1), .80, (.12, .12, .126))  # neoprene as in delivery A
m_wrap = cloth("MAT_mannequin_wrist_wrap", (.032, .032, .034, 1), .88, (.08, .08, .084))
m_trim = cloth("MAT_mannequin_trim_red", RED, .70)
m_ribbon = cloth("MAT_mannequin_sleeve_ribbon", (1, 1, 1, 1), .70)
m_seam = cloth("MAT_mannequin_sleeve_seam", (1, 1, 1, 1), .80, (.12, .12, .126))
m_belt = pc.make_mat("MAT_mannequin_belt", (.034, .030, .028, 1), 0.0, .38)              # leather: the darkest, warm, with a soft highlight
m_steel = pc.make_mat("MAT_mannequin_steel", (.30, .30, .315, 1), 1.0, .42)
m_plate = pc.make_mat("MAT_mannequin_buckle_plate", (.085, .085, .09, 1), 1.0, .50)
m_shoe = pc.make_mat("MAT_mannequin_shoe", (.040, .040, .044, 1), 0.0, .78)
m_sole = pc.make_mat("MAT_mannequin_shoe_sole", (.150, .150, .155, 1), 0.0, .80)
m_strap = pc.make_mat("MAT_mannequin_shoe_strap", (.115, .115, .122, 1), 0.0, .75)
m_label = pc.make_mat("MAT_mannequin_label", (1, 1, 1, 1), 0.0, .70)
m_bar = pc.make_mat("MAT_mannequin_bar", (.42, .42, .44, 1), 1.0, .34)


def to_srgb(c):
    c = np.asarray(c, float)
    return np.where(c <= .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def image(name, rgb):
    h, w = rgb.shape[:2]
    px = np.ones((h, w, 4), dtype=np.float32); px[..., :3] = np.clip(rgb, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
    return img


def base_image(mat, img, extension='EXTEND'):
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img; tex.extension = extension
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])


def from_delivery_a(*names):
    """Borrow functions and constants of the approved knee sleeve without running its script (it builds a scene)."""
    tree = ast.parse(open(os.path.join(HERE, "pd_a_knee_sleeve.py"), encoding="utf-8").read())
    keep = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names
            or isinstance(n, ast.Assign) and any(q.id in names for t in n.targets for q in ast.walk(t) if isinstance(q, ast.Name))]
    env = {"bpy": bpy, "np": np, "os": os, "math": math, "pc": pc, "BRAND": BRAND}
    exec(compile(ast.Module(keep, []), "pd_a_knee_sleeve.py", "exec"), env)
    return [env[n] for n in names]


a_dilate, a_resample, a_logo_matte, a_knit_height, KNIT, LAB_W, LAB_H, LABEL_SRGB = from_delivery_a(
    "dilate", "resample", "logo_matte", "knit_height", "KNIT", "LW", "LH", "LABEL_SRGB")


def clean_fringe(a):
    """The cut-out keeps a white fringe. As in logo_matte() of delivery A, each pale edge pixel is un-mixed as
    alpha * neighbour colour + (1 - alpha) * white; the drawing inside is not touched."""
    C, alpha = a[..., :3].astype(np.float64), a[..., 3].astype(np.float64)
    grey = (C.max(-1) - C.min(-1) < .22) & (C.min(-1) > .16)
    # pockets of background closed in by the drawing: black areas whose outline is mostly white fringe (ink never has it)
    todo = (C.max(-1) < .04) & (alpha > .5)
    pockets, holes = 0, np.zeros_like(todo)
    while todo.any():
        area_ = np.zeros_like(todo); area_[tuple(np.argwhere(todo)[0])] = True
        while True:
            grown = a_dilate(area_) & todo
            if (grown == area_).all():
                break
            area_ = grown
        todo &= ~area_
        ring = a_dilate(a_dilate(area_)) & ~a_dilate(area_)
        if area_.sum() >= 12 and grey[ring].mean() > .30:
            holes |= area_; pockets += 1
    # compression specks inside a pocket: close the pocket (dilate, then erode), which never moves its outline outwards,
    # and take only dark colourless pixels, so the ink and the colours of the drawing stay whole
    shut = holes
    for _ in range(2):
        shut = a_dilate(shut)
    for _ in range(2):
        shut = ~a_dilate(~shut)
    holes |= shut & (C.max(-1) < .16) & (C.max(-1) - C.min(-1) < .12)
    alpha[holes] = 0
    band = alpha < .02
    for _ in range(3):
        band = a_dilate(band)
    band &= alpha >= .02
    inner = (alpha > .98) & ~band
    pale = band & grey
    D = C - 1.0
    best, F, al = np.full(alpha.shape, 9.0), C.copy(), alpha.copy()
    for dy in range(-4, 5):
        for dx in range(-4, 5):
            E = np.roll(D, (dy, dx), (0, 1))
            t = np.clip((D * E).sum(-1) / ((E ** 2).sum(-1) + 1e-9), 0, 1)
            cost = np.linalg.norm(D - t[..., None] * E, axis=-1) + .01 * math.hypot(dx, dy)
            ok = pale & np.roll(inner, (dy, dx), (0, 1)) & ((E ** 2).sum(-1) > 1.2) & (cost < best)
            F[ok], al[ok], best[ok] = (E + 1)[ok], (alpha * t)[ok], cost[ok]
    al[pale & (best > 8)] = 0
    print("PD: dragon fringe, %d pale edge pixels cleaned, %d closed pockets opened" % (pale.sum(), pockets))
    return np.dstack([F, al]).astype(np.float32)


def dragon_texture(size=512, margin=20):
    """Dragon flattened over the shirt colour: one opaque texture, no alpha sorting on the web."""
    src = bpy.data.images.load(os.path.join(BRAND, "power-dragon-dragon.png"), check_existing=False)
    w, h = src.size
    a = np.empty(w * h * 4, dtype=np.float32); src.pixels.foreach_get(a); a = a.reshape(h, w, 4)
    bpy.data.images.remove(src)
    a = clean_fringe(a)
    fit = (size - 2 * margin) / max(w, h)
    yy, xx = np.meshgrid(np.arange(size), np.arange(size), indexing='ij')
    sx, sy = (xx - size / 2) / fit + w / 2, (yy - size / 2) / fit + h / 2
    ok = (sx >= 0) & (sx < w - 1) & (sy >= 0) & (sy < h - 1)
    sx, sy = np.clip(sx, 0, w - 1.001), np.clip(sy, 0, h - 1.001)
    ix, iy = sx.astype(int), sy.astype(int); fx, fy = (sx - ix)[..., None], (sy - iy)[..., None]
    pm = a.copy(); pm[..., :3] *= pm[..., 3:]
    c = (pm[iy, ix] * (1 - fx) + pm[iy, ix + 1] * fx) * (1 - fy) + (pm[iy + 1, ix] * (1 - fx) + pm[iy + 1, ix + 1] * fx) * fy
    c = c * ok[..., None]
    base_image(m_shirt, image("PD_img_C_shirt_dragon", c[..., :3] + to_srgb(SHIRT) * (1 - c[..., 3:])))


def label_texture(px=384, logo_frac=.82):
    """Woven label of delivery A at low resolution, with its stitch line painted in."""
    W2, H2 = 2 * px, 2 * round(px * LAB_H / LAB_W)
    art = a_logo_matte()
    lw = round(W2 * logo_frac); lh = round(lw * art.shape[0] / art.shape[1])
    up = np.clip(a_resample(art, lh, lw), 0, 1)
    out = np.full((H2, W2, 3), LABEL_SRGB)
    y0, x0 = (H2 - lh) // 2, (W2 - lw) // 2
    out[y0:y0 + lh, x0:x0 + lw] = up[..., :3] + out[y0:y0 + lh, x0:x0 + lw] * (1 - up[..., 3:4])
    y, x = np.meshgrid(np.arange(H2), np.arange(W2), indexing='ij')
    mm = W2 / LAB_W / 1000
    e = np.minimum.reduce([x, W2 - 1 - x, y, H2 - 1 - y]) / mm
    run = np.where(np.minimum(x, W2 - 1 - x) < np.minimum(y, H2 - 1 - y), y, x) / mm
    out[(np.abs(e - 3.0) < .28) & (run % 3.4 < 2.1)] = .66
    out = out.reshape(H2 // 2, 2, W2 // 2, 2, 3).mean((1, 3))
    base_image(m_label, image("PD_img_C_label", out))


THREAD = pc.hex_rgba("#A9A9AD")[:3]          # stitching is painted: no triangles
STITCH = .0038                               # one stitch and its gap
SEAM_W = .0176


def stitch_textures(n=64):
    """Red ribbon with one dashed row, and the back seam with a dashed row on each side; both tile along the thread."""
    y, x = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij')
    red = np.tile(np.array(RED[:3]), (n, n, 1))
    red[(np.abs(x - .5) < .34) & (np.abs(y - .55) < .055)] = THREAD
    base_image(m_ribbon, image("PD_img_C_ribbon", to_srgb(red)), 'REPEAT')
    knit = np.tile(np.array((.036, .036, .037)), (n, n, 1))
    off = np.abs(x - .5) * SEAM_W
    knit[off < .0005] = .012
    knit[(np.abs(off - .0062) < .00036) & (np.abs(y - .5) < .34)] = THREAD
    base_image(m_seam, image("PD_img_C_seam", to_srgb(knit)), 'REPEAT')


stitch_textures()
if NO_LOGO:                 # the brand files are never read
    m_label.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*[pc.srgb_to_linear(LABEL_SRGB)] * 3, 1)
else:
    dragon_texture()
    label_texture()


img_knit = pc.tile_normal_image("PD_img_C_knit_normal", a_knit_height(192), KNIT, .00026)     # same knit as delivery A
pc.apply_tile_normal(m_knit, img_knit, KNIT, 1.0)
pc.apply_tile_normal(m_wrap, img_knit, KNIT, .9)

# ---------------------------------------------------------------- collections and root
root_col = pc.collection("PD_C_mannequin", sc)
c_prod = pc.collection("PD_C_parts", sc, root_col)
c_stage = pc.collection("PD_C_stage", sc, root_col)
root = pc.link(bpy.data.objects.new("PD_mannequin", None), c_prod)
root.empty_display_size = .2
root["pd_status"] = "placeholder"

catalog = json.load(open(os.path.join(pc.ROOT, "data", "catalog.json"), encoding="utf-8"))
SLUG = {p["hotspot"]: p["slug"] for p in catalog["products"] if p.get("hotspot")}
GENERIC = {"pd_generic": True}


def product(hs):
    return {"product_slug": SLUG[hs], "pd_status": "placeholder"}


# ---------------------------------------------------------------- body mesh
p = Part()
v, f, n = iso_patch(body, 0.0, r_visible, 4000, snap=False, keep_big=False)
p.add(v, f, n)


def r_hand(P):
    return (np.asarray(P) - ELBOW) @ FO - (WR0 + .02)


v, f, n = iso_patch(hand, 0.0, r_hand, 1500, snap=False)
hp = Part(); hp.add(v, f, n)
p.merge(hp).merge(hp.mirror())
p.obj("PD_mannequin_body", [m_skin], c_prod, root, GENERIC)

# ---------------------------------------------------------------- shirt: softened body + a few folds
soft = body.blurred(4)
X, Y, Z = body.points()
aX = np.abs(X)
fold = (.0030 * np.sin((Z * 1.0 + aX * .9 + Y * .35) * 150) * np.exp(-((Z - 1.155) / .045) ** 2) * np.clip((aX - .05) / .08, 0, 1)
        + .0030 * np.sin((Z * .8 - aX * 1.1) * 135) * np.exp(-(((aX - .215) / .05) ** 2 + ((Z - 1.27) / .06) ** 2))
        + .0020 * np.sin((aX * 1.0 + Z * .15 + Y * .8) * 95) * np.exp(-((Z - .925) / .055) ** 2))
shirt_f = body.like(smin(soft - .0095, body.a - .0055, .006) - fold)
v, f, n = iso_patch(shirt_f, 0.0, r_shirt, 2900)
DR_W, DR_Z = .318, 1.270
fc = np.array([v[list(t)].mean(0) for t in f])
uv = []
for t, c in zip(f, fc):
    uv += [((v[i][0] / DR_W + .5), ((v[i][2] - DR_Z) / DR_W + .5)) if c[1] < 0 else (.002, .002) for i in t]
p = Part(); p.add(v, f, n, 0, uv)
rim(p, v, f, n, .004, uv=(.002, .002))


# collar rib: a raised band around the neckline
def r_collar(P):
    return np.where(np.asarray(P)[..., 2] > 1.38, np.minimum(r_shirt(P), .017 - r_shirt(P)), -.1)


v, f, n = iso_patch(shirt_f, .0022, r_collar, 320)
p.add(v, f, n, 0, np.full((len(v), 2), .002)); rim(p, v, f, n, .0035, uv=(.002, .002))
p.obj("PD_mannequin_shirt", [m_shirt], c_prod, root, product("HS_torso"))

# ---------------------------------------------------------------- generic singlet (visible part: shorts)
shorts_f = body.like(smin(body.blurred(2) - .0035, body.a - .0028, .004))
v, f, n = iso_patch(shorts_f, 0.0, r_shorts, 2300)
p = Part(); p.add(v, f, n)
rim(p, v, f, n, .003, where=lambda q: q[2] < .88)
p.obj("PD_mannequin_singlet", [m_shorts], c_prod, root, GENERIC)

# ---------------------------------------------------------------- knee sleeves (light version of delivery A)
TK = .0065
BW = .0080                                   # flat ribbon folded over each rim, as in delivery A
ss = [float(x) for x in np.linspace(SL_UP - BW + .001, -SL_DN + BW - .001, 12)]


def ribbon(e, d):                            # e = rim position, d = direction towards the middle of the sleeve
    face = [(e + d * .0012, TK + .0012, 1), (e + d * BW, TK + .0012, 1)]
    fold = [(e, -.003, 1), (e, TK - .0004, 1), (e + d * .0012, TK + .0012, 1)]
    lip = [(e + d * BW, TK + .0012, 1), (e + d * (BW + .0002), TK - .001, 1)]
    return [fold, face, lip] if d < 0 else [lip[::-1], face[::-1], fold[::-1]]


p = Part()
on_sleeve = tube(p, body, knee_path, knee_axes, ribbon(SL_UP, -1) + [[(s, TK, 0) for s in ss]] + ribbon(-SL_DN, 1), 36, smooth=3)
# ribbon uv: a whole number of stitches around, 0..1 across the flat face; folds stay plain red
NS, n_knit = 36, 36 * (len(ss) - 1)
girth = max(u for u, _ in p.uv); around = round(girth / STITCH)
flat = {2 * NS + i for i in range(NS)} | {5 * NS + n_knit + i for i in range(NS)}
for i, m in enumerate(p.m):
    if m == 1:
        c = p.uv[4 * i:4 * i + 4]; lo = min(v for _, v in c)
        p.uv[4 * i:4 * i + 4] = [(u / girth * around, (.02 if v - lo < 1e-5 else .98) if i in flat else .1) for u, v in c]
# back seam: one raised strip with its stitching painted on
vs, uvs, fs = [], [], []
cols = [(-.5, -.0004), (-.27, .0009), (0, .0010), (.27, .0009), (.5, -.0004)]
for s in ss:
    r_ = np.linalg.norm(on_sleeve(s, math.pi / 2, TK) - knee_path(s))
    vs += [on_sleeve(s, math.pi / 2 + a * SEAM_W / r_, TK + d) for a, d in cols]
    uvs += [(a + .5, s / STITCH) for a, _ in cols]
for i in range(len(ss) - 1):
    fs += [(5 * i + j, 5 * i + 5 + j, 5 * i + 6 + j, 5 * i + 1 + j) for j in range(4)]
vs = np.array(vs)
if area_normals(vs, fs)[:, 1].sum() < 0:
    fs = [f[::-1] for f in fs]
p.add(vs, fs, None, 3, np.array(uvs))


def label_patch(flip):
    """Woven label on the front of the knee: 6 x 4 cells with cut corners and a skirt that sinks into the fabric."""
    q = Part(); nx, ny, cen = 6, 4, (SL_UP - SL_DN) / 2
    r_ = np.linalg.norm(on_sleeve(cen, 1.5 * math.pi, TK) - knee_path(cen))
    st = [(i / nx - .5, j / ny - .5) for j in range(ny + 1) for i in range(nx + 1)]
    st = [(x * .955, y * .945) if abs(x) == .5 and abs(y) == .5 else (x, y) for x, y in st]

    # heights are measured along the surface: over a bent knee the front is longer than the axis of the leg
    s_ = np.linspace(cen - .05, cen + .05, 101)

    def at_height(ang, h):
        q_ = np.array([on_sleeve(s, ang, TK) for s in s_])
        arc = np.append(0, np.cumsum(np.linalg.norm(np.diff(q_, axis=0), axis=1)))
        return float(np.interp(h, arc - arc[50], s_))

    def lay(pts, off, k=1.0):
        out = []
        for x, y in pts:
            ang = 1.5 * math.pi + x * LAB_W * k / r_
            out.append(on_sleeve(at_height(ang, y * LAB_H * k), ang, TK + off))
        return np.array(out)
    top = lay(st, .0016)
    fc = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    if area_normals(top, fc)[:, 1].sum() > 0:
        fc = [f[::-1] for f in fc]
    uv = np.array([((-x if flip else x) + .5, y + .5) for x, y in st])
    q.add(top, fc, None, 2, uv)
    ed = boundary_edges(fc)
    ids = [e[0] for e in ed]; at = {i: k for k, i in enumerate(ids)}; m = len(ids)
    side = np.concatenate([top[ids], lay([st[i] for i in ids], -.0006, 1.01)])
    q.add(side, [(at[b], at[a], at[a] + m, at[b] + m) for a, b in ed], None, 2, np.tile((.5, .01), (2 * m, 1)))
    return q


for side in "LR":
    q = Part().merge(p).merge(label_patch(side == "R"))
    (q if side == "L" else q.mirror()).obj("PD_mannequin_knee_sleeve_" + side, [m_knit, m_ribbon, m_label, m_seam], c_prod, root, product("HS_knee"))


# ---------------------------------------------------------------- wrist wraps (two overlapping turns, red edge lines)
def fo_path(s): return ELBOW + FO * s
def fo_axes(s):
    u = unit(V(0, -1, 0) - FO * (V(0, -1, 0) @ FO))
    return u, np.cross(FO, u)


W = WR1 - WR0
def wrow(k, off, m): return (WR0 + W * k, off, m)
rows = [
    [wrow(0, -.003, 0), wrow(0, .0035, 0), wrow(.03, .0045, 0), wrow(.12, .0045, 1), wrow(.17, .0045, 0), wrow(.36, .0045, 0), wrow(.52, .0040, 0)],
    [wrow(.50, .0035, 0), wrow(.50, .0072, 0), wrow(.52, .0080, 0), wrow(.62, .0080, 1), wrow(.67, .0080, 0), wrow(.83, .0080, 1), wrow(.88, .0080, 0), wrow(.97, .0080, 0), wrow(1, .0065, 0), wrow(1, -.003, 0)],
]
# the wrap closes over forearm + heel of the hand
p = Part(); tube(p, hand, fo_path, fo_axes, rows, 26, smooth=3, rmax=.055)
p.obj("PD_mannequin_wrist_wrap_L", [m_wrap, m_trim], c_prod, root, product("HS_wrist"))
p.mirror().obj("PD_mannequin_wrist_wrap_R", [m_wrap, m_trim], c_prod, root, product("HS_wrist"))

# ---------------------------------------------------------------- lever belt
BC = V(0, .020, 0)
def belt_path(s): return BC + V(0, 0, s)
def belt_axes(s): return V(1, 0, 0), V(0, 1, 0)


TB = .011
z0, z1 = BELT_Z0, BELT_Z1
rows = [
    [(z0, -.004, 0), (z0, TB - .003, 0), (z0 + .0025, TB, 0), (z0 + .009, TB, 1), (z0 + .0115, TB, 0), ((z0 + z1) / 2, TB, 0),
     (z1 - .0115, TB, 1), (z1 - .009, TB, 0), (z1 - .0025, TB, 0), (z1, TB - .003, 0), (z1, -.004, 0)]]
p = Part(); tube(p, shirt_f, belt_path, belt_axes, rows, 56, smooth=2, hull=True, rmax=.26)
bv = np.concatenate(p.v)
front_y = bv[np.abs(bv[:, 0]) < .03][:, 1].min()
zc = (z0 + z1) / 2
fy = front_y
BEND = 1 / .19                                                                  # follows the curve of the belt
def lift(x): return x * x * BEND / 2


rbox(p, (0, fy - .0010, zc), (.104, .0042, .066), .0012, 3, seg=1, bend=BEND)          # base plate
rbox(p, (.004, fy - .0062, zc), (.080, .0036, .044), .0014, 2, seg=2, bend=BEND)       # lever, lying on the plate
rbox(p, (.050, fy - .0072, zc), (.016, .0036, .030), .0014, 2, seg=2, bend=.6 * BEND)  # lip to pull it open
rod(p, (-.038, fy - .0040 + lift(.038), zc - .027), (-.038, fy - .0040 + lift(.038), zc + .027), .0036, 2)    # hinge
for sz in (-.026, .026):
    for sx in (-.046, .046):
        rod(p, (sx, fy + lift(sx), zc + sz), (sx, fy - .0044 + lift(sx), zc + sz), .0042, 2, 10)
p.obj("PD_mannequin_belt", [m_belt, m_trim, m_steel, m_plate], c_prod, root, product("HS_waist"))


# ---------------------------------------------------------------- generic squat shoes (built toes to -Y, then turned out)
def shoe():
    LEN, HEEL = .288, .062                       # length, heel overhang behind the ankle
    l_, (wo, wi, top) = table([                  # l from the heel, outer / inner half width, height of the upper
        (0, .037, .036, .088), (.20, .039, .037, .108), (.34, .039, .036, .110), (.48, .042, .037, .092),
        (.62, .048, .042, .068), (.75, .050, .045, .053), (.88, .050, .047, .046), (1, .048, .046, .036)])

    ends = np.sqrt(np.clip(1 - np.clip((l_ - .76) / .24, 0, 1) ** 2.3, 0, 1)) * np.sqrt(np.clip(1 - np.clip((.13 - l_) / .13, 0, 1) ** 2.3, 0, 1))
    so, si = wo * ends, wi * ends               # the sole closes fully round, the upper stays blunt
    wo, wi = wo * np.maximum(ends, .60), wi * np.maximum(ends, .60)

    def sole_top(l):
        return np.interp(l, [0, .32, .58, .80, 1], [.044, .038, .017, .013, .016])
    g = Field((-.075, -.27, 0), (.075, .09, .17), .003, .05)

    def upper_fn(X, Y, Z):
        l = np.clip((HEEL - Y) / LEN, 0, 1)
        w = np.where(X > 0, np.interp(l, l_, wo), np.interp(l, l_, wi)).astype(np.float32)
        zb = sole_top(l) - .012
        hh = np.interp(l, l_, top) - zb
        over = np.maximum(HEEL - LEN - Y, Y - HEEL)      # signed, so it only rounds the two ends
        rho = np.maximum((np.abs(X / w) ** 2.5 + np.abs((Z - zb) / hh) ** 2.5) ** .4, .15)
        rl = np.sqrt(X * X + (Z - zb) ** 2)
        return smax(rl * (1 - 1 / rho), over - .002, .030)
    g.add(upper_fn, (-.05, HEEL - LEN, 0), (.05, HEEL, .11), .001)
    g.add(*cap((0, -.001, .098), (0, -.013, .17), .0425, .0450), .022)      # collar hugs the ankle

    def lpos(P): return (HEEL - np.asarray(P)[..., 1]) / LEN
    def r_up(P):
        P = np.asarray(P)
        return np.minimum(P[..., 2] - sole_top(lpos(P)) + .007, .136 + .30 * P[..., 1] - P[..., 2])
    q = Part()
    v, f, n = iso_patch(g, 0.0, r_up, 700); q.add(v, f, n, 0)
    rim(q, v, f, n, .006, where=lambda c: c[2] > .09)

    def r_strap(P):
        P = np.asarray(P)
        return np.minimum(np.minimum(.0135 - np.abs((lpos(P) - .46) * LEN), P[..., 2] - sole_top(lpos(P)) + .003), .125 - P[..., 2])
    v, f, n = iso_patch(g, .0028, r_strap, 90); q.add(v, f, n, 2); rim(q, v, f, n, .0035, 2)
    # tongue and laces, laid on the instep in front of the strap
    def drape(l, x, off):
        P = np.stack([np.full(400, x), np.full(400, HEEL - l * LEN), np.linspace(.15, .02, 400)], -1)
        c = P[np.argmax(g.sample(P) < 0)]
        n = g.grad(c); return c + n / np.linalg.norm(n) * off

    def strip(cols, mat):
        P = np.array([a for c in cols for a in c]); w = len(cols[0])
        fs = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(len(cols) - 1) for j in range(w - 1)]
        if area_normals(P, fs)[:, 2].sum() < 0:
            fs = [a[::-1] for a in fs]
        q.add(P, fs, None, mat)
    strip([[drape(l, x, o) for x, o in ((-.016, -.0006), (-.014, .0010), (0, .0014), (.014, .0010), (.016, -.0006))]
           if l < .75 else [drape(l, x, -.0015) for x in (-.016, -.014, 0, .014, .016)] for l in np.linspace(.50, .76, 6)], 0)
    for l in (.565, .615, .665, .715):
        strip([[drape(l + d / LEN, x, o if abs(x) < .02 else -.0012) for d, o in ((-.0036, -.0008), (-.0016, .0032), (.0016, .0032), (.0036, -.0008))]
               for x in (-.023, -.0185, -.010, 0, .010, .0185, .023)], 2)
    # sole with raised heel
    m = 36
    t = np.linspace(0, 1, m // 2 + 1); t = (1 - np.cos(math.pi * t)) / 2
    ring = [(np.interp(a, l_, so) + .0045, a) for a in t] + [(-np.interp(a, l_, si) - .0045, a) for a in t[::-1]]
    ox = np.array([x for x, a in ring]); la = np.array([a for x, a in ring]); oy = HEEL + .004 - la * (LEN + .008)
    k = len(ring); c = np.array([0, HEEL - LEN / 2])

    def lay(z, s): return np.stack([ox * s, (oy - c[1]) * (1 - (1 - s) * .3) + c[1], z * np.ones(k)], 1)
    P = np.concatenate([lay(0, .95), lay(.004, 1), lay(sole_top(la) - .002, 1), lay(sole_top(la) + .001, .97)])
    fs = [(r * k + j, r * k + (j + 1) % k, (r + 1) * k + (j + 1) % k, (r + 1) * k + j) for r in range(3) for j in range(k)]
    nn = area_normals(P, fs)
    if (nn[k:2 * k, 0] * ox).sum() < 0:
        fs = [a[::-1] for a in fs]
    q.add(P, fs, None, 1)
    lid = lay(sole_top(la) + .001, .97); fl = [(j, k - 1 - j, k - 2 - j, j + 1) for j in range(k // 2 - 1)]
    nl = area_normals(lid, fl)
    if nl[:, 2].sum() < 0:
        fl = [a[::-1] for a in fl]
    q.add(lid, fl, None, 1)
    # place: turn the toes out and move under the ankle
    c_, s_ = math.cos(TOE_OUT), math.sin(TOE_OUT)
    R = np.array([[c_, -s_, 0], [s_, c_, 0], [0, 0, 1]])
    q.v = [a @ R.T + V(ANKLE[0], ANKLE[1], 0) for a in q.v]; q.n = [a @ R.T for a in q.n]
    return q


p = shoe()
p.obj("PD_mannequin_shoe_L", [m_shoe, m_sole, m_strap], c_prod, root, GENERIC)
p.mirror().obj("PD_mannequin_shoe_R", [m_shoe, m_sole, m_strap], c_prod, root, GENERIC)

# ---------------------------------------------------------------- plain bar (no brand, no plates, no hotspot; can be hidden)
half_prof = [(-1.10, 0), (-1.10, .0225), (-1.0975, .025), (-.685, .025), (-.685, .036), (-.655, .036), (-.655, BAR_R)]
prof = half_prof + [(-x, r) for x, r in half_prof[::-1]]
me = pc.spin_mesh("PD_mannequin_bar", prof, 18)
ob = pc.new_obj("PD_mannequin_bar", me, c_prod, [m_bar], loc=(0, BAR_Y, BAR_Z))
ob.parent = root; ob["pd_generic"] = True
bpy.context.view_layer.update()

# ---------------------------------------------------------------- hotspots
def surface_point(origin, d, extra=.02):
    """Point just outside the outermost garment along a direction."""
    origin, d = V(*origin), unit(V(*d))
    t = np.linspace(0, .3, 601)
    phi = shirt_f.sample(origin + t[:, None] * d)
    return origin + d * (t[np.where(phi < 0)[0].max()] + extra)


spots = {
    "HS_torso": (surface_point((0, 0, DR_Z), (0, -1, 0)), "HS_torso"),
    "HS_waist": (V(0, fy - .035, zc), "HS_waist"),
    "HS_knee_L": (surface_point(KNEE, (.15, -1, 0)), "HS_knee"),
    "HS_wrist_L": (fo_path((WR0 + WR1) / 2) + V(0, -.055, 0), "HS_wrist"),
}
for nm in ("HS_knee", "HS_wrist"):
    spots[nm + "_R"] = (spots[nm + "_L"][0] * (-1, 1, 1), nm)
for nm, (pos, key) in spots.items():
    e = pc.link(bpy.data.objects.new(nm, None), c_prod)
    e.empty_display_type = 'SPHERE'; e.empty_display_size = .02
    e.location = pos; e.parent = root; e["product_slug"] = SLUG[key]

# ---------------------------------------------------------------- stage and extra rim lights
pc.setup_stage(sc, c_stage, (0, -4, 1.2), (0, 0, .95), lens=60, floor_size=14, tag="C", key=150, rim=150, fill=90)


def area(nm, loc, target, energy, color, size):
    ld = bpy.data.lights.new("PD_stage_C_" + nm, 'AREA'); ld.energy = energy; ld.color = color; ld.size = size
    ob = pc.link(bpy.data.objects.new("PD_stage_C_" + nm, ld), c_stage); ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


# neutral rims on both sides: a red rim stains the black fabric, red stays in the product (as in delivery A)
NEUTRAL = (1, .97, .94)
bpy.data.objects["PD_stage_C_rim_red"].data.color = NEUTRAL
area("rim_right", (2.6, 1.8, 2.15), (0, 0, .95), 150, NEUTRAL, 1.2)
area("low_front", (.4, -3.6, 1.8), (0, 0, .45), 75, (1, .96, .92), 1.6)
area("low_back_left", (1.5, 2.6, .75), (.1, 0, .5), 45, NEUTRAL, 1.0)       # lifts the black sleeves from behind
area("low_back_right", (-1.5, 2.6, .75), (-.1, 0, .5), 45, NEUTRAL, 1.0)
# seamless backdrop with a faint glow of its own: lighter than the void and without a horizon line
_cyc = [(0, 0), (0, 5.6)] + [(1.8 - 1.8 * math.cos(a), 5.6 + 1.8 * math.sin(a)) for a in (math.pi / 16 * i for i in range(1, 9))] + [(7, 7.4)]
_fl = bpy.data.objects["PD_stage_C_floor"]; _old = _fl.data
_fl.data = pc.spin_mesh("PD_stage_C_backdrop", _cyc, 96, sharp_deg=60)
_fl.rotation_euler = (0, -math.pi / 2, 0)
bpy.data.meshes.remove(_old)
m_back = pc.make_mat("MAT_stage_C_floor", (.007, .007, .0075, 1), 0.0, .9, Specular_IOR_Level=.1)
m_back.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (.95, .97, 1.0, 1)
m_back.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = .034
_fl.data.materials.append(m_back)
pc.show_in_viewport(sc, 'MATERIAL', True)

# ---------------------------------------------------------------- report, export, check
parts = [o for o in c_prod.objects]
tris = {}
for o in parts:
    if o.type == 'MESH':
        o.data.calc_loop_triangles(); tris[o.name] = len(o.data.loop_triangles)
for k_, t_ in tris.items():
    print("PD: %-34s %6d" % (k_, t_))
print("PD: total triangles", sum(tris.values()))
VIEWS = {
    "front": ((0, -5.2, 1.15), (0, 0, .88), 70, (900, 1100)),
    "three_quarter": ((2.7, -4.1, 1.35), (0, 0, .88), 70, (900, 1100)),
    "side": ((5.0, -.5, 1.1), (0, 0, .88), 70, (900, 1100)),
    "back": ((-1.9, 4.6, 1.4), (0, 0, .88), 70, (900, 1100)),
    "mobile": ((0, -5.2, 1.05), (0, 0, .90), 91.6, (720, 1280)),       # 9:16, 1.15 m visible: the bar is cropped on purpose
    "torso": ((.45, -2.3, 1.35), (0, 0, 1.28), 62, (1100, 1000)),
    "hand": ((.75, -1.0, 1.45), (.47, .10, 1.38), 80, (900, 800)),
    "knees": ((.7, -1.9, .65), (.05, 0, .42), 62, (1000, 1000)),
    "knees_back": ((-.6, 1.9, .65), (0, 0, .45), 62, (1000, 1000)),
    "shoes": ((.95, -1.2, .45), (.2, -.03, .08), 62, (900, 700)),
}

# ---------------------------------------------------------------- outputs (background only)
if bpy.app.background:
    if not NO_LOGO:
        print("PD: blend", pc.save_blend(sc, "mannequin"))
    glb = pc.export_glb(parts, "mannequin" + ("-unbranded" if NO_LOGO else ""))
    raw = open(glb, "rb").read()
    gl = json.loads(raw[20:20 + int.from_bytes(raw[12:16], "little")])
    nodes = {q.get("name"): q for q in gl["nodes"]}
    for nm, (_, key) in spots.items():
        got = nodes.get(nm, {}).get("extras", {}).get("product_slug")
        if got != SLUG[key]:
            raise RuntimeError("hotspot %s missing or wrong in the glb: %r" % (nm, got))
        print("PD: glb", nm, got, [round(c, 3) for c in nodes[nm].get("translation", [])])
    print("PD: glb %.0f KB, %d nodes, %d materials, %d images, extensions %s" % (
        len(raw) / 1024, len(gl["nodes"]), len(gl["materials"]), len(gl.get("images", [])), gl.get("extensionsUsed")))
    images = sorted(q.get("name", "?") for q in gl.get("images", []))
    print("PD: glb images", images)
    if NO_LOGO and images != ["PD_img_C_knit_normal", "PD_img_C_ribbon", "PD_img_C_seam"]:
        raise RuntimeError("unexpected image in the unbranded glb: %r" % images)
    if "--no-render" not in ARGS and not NO_LOGO:
        want = ARGS[ARGS.index("--views") + 1].split(",") if "--views" in ARGS else list(VIEWS)
        os.makedirs(PREVIEWS, exist_ok=True)
        for k_ in want:
            cam, tgt, lens, res = VIEWS[k_]
            sc.render.resolution_x, sc.render.resolution_y = res
            rh.shot("C_" + k_, cam, tgt, lens, PREVIEWS, scene="PD_C")

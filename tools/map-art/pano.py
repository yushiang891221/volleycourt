# 水田四周的遠景：Blender 算圖（Cycles、顯示卡）。用法：blender -b --factory-startup -t 4 -P pano.py -- <sky|land|comp> <倍率 0.25/1> <取樣>
# 座標：Blender (X, Y, Z 向上) = 遊戲 (x, -z, y)；全景圖正中間＝遊戲 +x，往右＝遊戲 +z（跟 three.js 的 equirect 一樣）
import bpy, sys, math, os, time
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; MODE, K, SPP = A[0], float(A[1]), int(A[2]); T0 = time.time()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(7); SUN = np.array([0.455, -0.573, 0.682]); EL0, EL1 = -4.5, 18.0; CAMH = 2.1
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def setup(w, h, film=False):
    S.render.engine = 'CYCLES'; P = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            P.compute_device_type = t; P.get_devices()
            if any(d.type == t for d in P.devices):
                for d in P.devices: d.use = d.type == t
                break
        except Exception as e: print('device', e)
    C = S.cycles; C.device = 'GPU'; C.samples = SPP; C.use_adaptive_sampling = True; C.adaptive_threshold = 0.03; C.use_denoising = True
    C.max_bounces = 8; C.diffuse_bounces = 3; C.glossy_bounces = 3; C.transmission_bounces = 4; C.transparent_max_bounces = 12; C.sample_clamp_indirect = 6
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = w, h, 100; S.render.film_transparent = film
    S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'
    cd = bpy.data.cameras.new('c'); cd.type = 'PANO'; cd.clip_end = 60000
    for o in (cd, getattr(cd, 'cycles', None)):
        try: o.panorama_type = 'EQUIRECTANGULAR'
        except Exception: pass
    c = bpy.data.objects.new('c', cd); S.collection.objects.link(c); c.location = (0, 0, CAMH); c.rotation_euler = (math.pi / 2, 0, -math.pi / 2); S.camera = c

def world(strength=0.11):
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; N.clear()
    s = N.new('ShaderNodeTexSky'); en = [e.identifier for e in s.bl_rna.properties['sky_type'].enum_items]
    s.sky_type = next(e for e in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING') if e in en); s.sun_disc = False; s.sun_elevation = math.asin(SUN[2]); s.sun_rotation = math.atan2(SUN[0], SUN[1])
    for k, v in dict(altitude=0.0, air_density=1.0, dust_density=1.6, aerosol_density=1.6, ozone_density=1.4).items():
        try: setattr(s, k, v)
        except Exception: pass
    b = N.new('ShaderNodeBackground'); b.inputs[1].default_value = strength; o = N.new('ShaderNodeOutputWorld'); L.new(s.outputs[0], b.inputs[0]); L.new(b.outputs[0], o.inputs[0])
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4.6; l.color = (1, 0.93, 0.82); l.angle = 0.012; q = bpy.data.objects.new('sun', l); S.collection.objects.link(q)
    from mathutils import Vector; q.rotation_euler = Vector(SUN).to_track_quat('Z', 'Y').to_euler()

def mesh(name, V, F, mat, UV=None, col=None, smooth=False, link=True):
    V = np.asarray(V, np.float32).reshape(-1, 3); F = np.asarray(F, np.int32); n = F.shape[1]
    m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(0, F.size, n, dtype=np.int32))
    try: m.polygons.foreach_set('loop_total', np.full(len(F), n, np.int32))
    except Exception: pass
    m.polygons.foreach_set('use_smooth', np.full(len(F), bool(smooth)))
    if col is not None: a = m.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c4 = np.ones((len(V), 4), np.float32); c4[:, :3] = col; a.data.foreach_set('color', c4.ravel())
    m.update(); m.materials.append(mat); o = bpy.data.objects.new(name, m)
    if link: S.collection.objects.link(o)
    return o

HAZE = (0.50, 0.63, 0.80); HL = 6500.0
def material(name, build, haze=True):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); sh = build(N, L); o = N.new('ShaderNodeOutputMaterial')
    if haze:   # 空氣感：越遠越淡、越藍
        c = N.new('ShaderNodeCameraData'); d = N.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = -HL; e = N.new('ShaderNodeMath'); e.operation = 'EXPONENT'; i = N.new('ShaderNodeMath'); i.operation = 'SUBTRACT'; i.inputs[0].default_value = 1
        p = N.new('ShaderNodeLightPath'); k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; E = N.new('ShaderNodeEmission'); E.inputs[0].default_value = (*HAZE, 1); E.inputs[1].default_value = 0.95; x = N.new('ShaderNodeMixShader')
        L.new(c.outputs['View Distance'], d.inputs[0]); L.new(d.outputs[0], e.inputs[0]); L.new(e.outputs[0], i.inputs[1]); L.new(i.outputs[0], k.inputs[0]); L.new(p.outputs['Is Camera Ray'], k.inputs[1]); L.new(k.outputs[0], x.inputs[0]); L.new(sh, x.inputs[1]); L.new(E.outputs[0], x.inputs[2]); sh = x.outputs[0]
    L.new(sh, o.inputs[0]); return m

def leafmat(name, c0, c1, trans=0.45, rough=0.55, vcol=False):   # 葉子：會透光，每一株顏色差一點
    def b(N, L):
        oi = N.new('ShaderNodeObjectInfo'); r = N.new('ShaderNodeMix'); r.data_type = 'RGBA'; r.inputs[6].default_value = (*c0, 1); r.inputs[7].default_value = (*c1, 1); L.new(oi.outputs['Random'], r.inputs[0]); c = r.outputs[2]
        if vcol: v = N.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs[0].default_value = 1; L.new(c, m.inputs[6]); L.new(v.outputs[0], m.inputs[7]); c = m.outputs[2]
        p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = rough; L.new(c, p.inputs['Base Color']); t = N.new('ShaderNodeBsdfTranslucent'); L.new(c, t.inputs[0]); x = N.new('ShaderNodeMixShader'); x.inputs[0].default_value = trans; L.new(p.outputs[0], x.inputs[1]); L.new(t.outputs[0], x.inputs[2]); return x.outputs[0]
    return material(name, b)
def plain(name, c, rough=0.8, metal=0.0, noise=0.0, scale=1.0):
    def b(N, L):
        p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
        if noise: t = N.new('ShaderNodeTexCoord'); n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6; L.new(t.outputs['Object'], n.inputs[0]); m = N.new('ShaderNodeMapRange'); m.inputs[1].default_value = 0.3; m.inputs[2].default_value = 0.7; m.inputs[3].default_value = 1 - noise; m.inputs[4].default_value = 1 + noise * 0.4; L.new(n.outputs[0], m.inputs[0]); v = N.new('ShaderNodeMix'); v.data_type = 'RGBA'; v.blend_type = 'MULTIPLY'; v.inputs[0].default_value = 1; v.inputs[6].default_value = (*c, 1); L.new(m.outputs[0], v.inputs[7]); L.new(v.outputs[2], p.inputs['Base Color'])
        return p.outputs[0]
    return material(name, b)

def scatter(name, child, P, ang, scale):   # 一個物件擺很多份（面實例）：P (n,3)
    n = len(P); c, s = np.cos(ang) * scale / 2, np.sin(ang) * scale / 2; z = np.zeros(n)
    ax, ay = np.stack([c, s, z], 1), np.stack([-s, c, z], 1); V = np.stack([P - ax - ay, P + ax - ay, P + ax + ay, P - ax + ay], 1).reshape(-1, 3); F = np.arange(n * 4).reshape(n, 4)
    m = bpy.data.meshes.new(name); m.from_pydata([], [], []); o = mesh(name, V, F, plain_dummy()); o.instance_type = 'FACES'; o.use_instance_faces_scale = True; o.instance_faces_scale = 1; o.show_instancer_for_render = False; child.parent = o; return o
_pd = None
def plain_dummy():
    global _pd
    _pd = _pd or plain('dummy', (1, 1, 1)); return _pd

def rice_patch(seed, mat, size=2.0, h=0.78, blades=16):   # 兩公尺見方的稻子，一叢一叢、一行一行
    r = np.random.default_rng(seed); xs = np.arange(0.12, size, 0.25); ys = np.arange(0.1, size, 0.2); gx, gy = np.meshgrid(xs, ys); c = np.stack([gx.ravel(), gy.ravel()], 1) - size / 2; c += r.normal(0, 0.015, c.shape); c = np.repeat(c, blades, 0); n = len(c)
    a = r.uniform(0, 6.283, n); ln = r.uniform(0.05, 0.36, n); H = h * r.uniform(0.68, 1.08, n); w = r.uniform(0.005, 0.009, n); d = np.stack([np.cos(a), np.sin(a)], 1); t = np.stack([-d[:, 1], d[:, 0]], 1); b = c + d * 0.02
    rows = []
    for f, wd, z in ((0, 0.8, 0), (0.35, 1.0, 0.5), (0.75, 0.75, 0.86), (1.15, 0.12, 0.97)):
        p = b + d * (ln * f ** 1.6)[:, None]; q = t * (w * wd)[:, None]; zz = (H * z)[:, None]; rows += [np.hstack([p - q, zz]), np.hstack([p + q, zz])]
    V = np.stack(rows, 1).reshape(-1, 3); i = np.arange(n)[:, None] * 8; F = np.concatenate([i + np.array([[k, k + 1, k + 3, k + 2]]) for k in (0, 2, 4)]); br = np.repeat(r.uniform(0.75, 1.25, n), 8); g = np.tile(np.repeat([0.45, 0.8, 1.05, 1.25], 2), n); col = np.stack([br * g * 1.02, br * g, br * g * 0.9], 1)
    return mesh(f'rice{seed}', V, F, mat, col=col)

def tree(seed, leaf, bark, h=9.0, sp=1.0, n=9000):   # 闊葉樹：一團一團的樹冠，葉子一片一片
    r = np.random.default_rng(seed); k = r.integers(9, 15); C = []
    for i in range(k): a = r.uniform(0, 6.283); q = r.uniform(0, 1) ** 0.6 * h * 0.30 * sp; C.append((math.cos(a) * q, math.sin(a) * q, h * r.uniform(0.42, 0.86), h * r.uniform(0.13, 0.22) * sp))
    C = np.array(C); w = C[:, 3] ** 2; ci = r.choice(k, n, p=w / w.sum()); D = r.normal(size=(n, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D[:, 2] = np.where(D[:, 2] < -0.25, -D[:, 2], D[:, 2]); rad = C[ci, 3] * r.uniform(0.72, 1.06, n); P = C[ci, :3] + D * rad[:, None] * np.array([1, 1, 0.8])
    s = r.uniform(0.09, 0.2, n) * h / 9; u = np.cross(D + r.normal(0, 0.6, D.shape), [0.13, 0.31, 0.94]); u /= np.linalg.norm(u, axis=1)[:, None] + 1e-6; v = np.cross(D, u); v += r.normal(0, 0.35, v.shape); u *= s[:, None]; v *= s[:, None] * 0.7
    V = np.stack([P - u, P - v * 0.8, P + u, P + v], 1).reshape(-1, 3); br = np.repeat(np.clip(0.55 + 0.6 * (rad / C[ci, 3] - 0.72) / 0.34, 0.4, 1.2) * r.uniform(0.8, 1.2, n), 4); o = mesh(f'tree{seed}', V, np.arange(n * 4).reshape(n, 4), leaf, col=np.stack([br] * 3, 1))
    TV, TF = [], []
    def limb(p, q, a, b):
        p, q = np.array(p, float), np.array(q, float); d = (q - p) / np.linalg.norm(q - p); e = np.cross(d, [0.3, 0.9, 0.1]); e /= np.linalg.norm(e); f = np.cross(d, e); i0 = len(TV)
        for j in range(7): t = j / 7 * 6.283; TV.extend([p + (e * math.cos(t) + f * math.sin(t)) * a, q + (e * math.cos(t) + f * math.sin(t)) * b])
        for j in range(7): x, y = i0 + j * 2, i0 + (j + 1) % 7 * 2; TF.append((x, y, y + 1, x + 1))
    top = (0, 0, h * 0.42); limb((0, 0, -0.2), top, h * 0.026, h * 0.018)
    for c in C[:9]: limb(top, c[:3], h * 0.012, h * 0.004)
    t = mesh(f'trunk{seed}', TV, TF, bark); t.parent = o; return join(o, t)
def join(o, *rest):
    for q in bpy.context.selected_objects: q.select_set(False)
    for q in rest: q.parent = None; q.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); return o

def palm(seed, leaf, bark, h=11.0, fr=10, L=2.3, thin=0.09):   # 檳榔、椰子：葉子是一根根羽狀小葉
    r = np.random.default_rng(seed); V, F, col = [], [], []; bend = r.uniform(-0.5, 0.5)
    for i in range(fr):
        a = i / fr * 6.283 + r.uniform(-0.2, 0.2); up = r.uniform(0.25, 1.15); d = np.array([math.cos(a), math.sin(a), 0]); sd = np.array([-d[1], d[0], 0]); pr = None
        for j in range(26):
            t = (j + 1) / 26; p = np.array([bend, 0, h]) + d * L * (math.sin(t * 1.5) * math.cos(up * (1 - t * 0.5))) + np.array([0, 0, L * (math.sin(up) * t * 1.15 - 1.05 * t * t)]); ll = L * 0.36 * math.sin(min(1, t * 1.25 + 0.12) * 2.75)
            if j > 2:
                for s in (-1, 1): tip = p + sd * s * ll + d * ll * 0.45 + np.array([0, 0, -ll * r.uniform(0.25, 0.65)]); w = d * L * 0.018; k = len(V); V += [p - w, p + w, tip]; F.append((k, k + 1, k + 2)); b = r.uniform(0.7, 1.2); col += [[b * 0.8] * 3, [b * 0.8] * 3, [b * 1.1] * 3]
            pr = p
    o = mesh(f'palm{seed}', V, F, leaf, col=np.array(col)); TV, TF = [], []
    for j in range(9):
        z = h * j / 8; x = bend * (j / 8) ** 2
        for q in range(7): t = q / 7 * 6.283; w = thin * (1.25 if j == 0 else 1) * (1.3 if j == 8 else 1); TV.append((x + math.cos(t) * w, math.sin(t) * w, z))
        if j:
            for q in range(7): A0 = (j - 1) * 7 + q; B0 = (j - 1) * 7 + (q + 1) % 7; TF.append((A0, B0, B0 + 7, A0 + 7))
    return join(o, mesh(f'ptr{seed}', TV, TF, bark))

BOX = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
class Boxes:
    def __init__(s): s.d = {}
    def add(s, mat, x, y, z, w, d, h, rot, o=(0, 0)):   # 中心 x,y、底 z
        c, q = math.cos(rot), math.sin(rot); L = s.d.setdefault(mat, ([], [])); k = len(L[0])
        for zz in (z, z + h):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): lx, ly = x + a * w / 2, y + b * d / 2; L[0].append((o[0] + lx * c - ly * q, o[1] + lx * q + ly * c, zz))
        L[1].extend([tuple(i + k for i in f) for f in BOX])
    def done(s):
        for i, (m, (V, F)) in enumerate(s.d.items()): mesh(f'box{i}', V, F, m)

def land():
    leafA = leafmat('rice', (0.13, 0.24, 0.025), (0.20, 0.30, 0.035), 0.5, 0.5, True); leafB = leafmat('riceY', (0.27, 0.30, 0.045), (0.36, 0.34, 0.06), 0.5, 0.5, True)
    leafT = leafmat('tree', (0.06, 0.135, 0.026), (0.13, 0.20, 0.042), 0.45, 0.5, True); leafP = leafmat('palm', (0.05, 0.11, 0.02), (0.09, 0.16, 0.03), 0.3, 0.4, True); bark = plain('bark', (0.16, 0.12, 0.08), 0.9, 0, 0.4, 3); pbark = plain('pbark', (0.30, 0.28, 0.22), 0.85, 0, 0.4, 4)
    # 田：一塊一塊，田埂、農路；有的剛插秧還是水、有的快黃了
    CX, CY, B = 58.0, 34.0, 1.1; NX, NY = 13, 21; kind = {}
    for i in range(-NX, NX + 1):
        for j in range(-NY, NY + 1): kind[i, j] = R.choice(['g', 'g', 'g', 'y', 'w'], p=[0.3, 0.2, 0.2, 0.16, 0.14])
    kind[0, 0] = 'g'
    def ground(N, L):   # 遠處的稻田（60 公尺外用顏色和凹凸，近的是真的稻子）
        t = N.new('ShaderNodeTexCoord'); a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = 0.85
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 0.9; n.inputs['Detail'].default_value = 8; n.inputs['Roughness'].default_value = 0.65; L.new(t.outputs['Object'], n.inputs[0]); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = 0.3; mr.inputs[2].default_value = 0.7; mr.inputs[3].default_value = 0.6; mr.inputs[4].default_value = 1.3; L.new(n.outputs[0], mr.inputs[0])
        n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 0.05; n2.inputs['Detail'].default_value = 4; L.new(t.outputs['Object'], n2.inputs[0]); m2 = N.new('ShaderNodeMapRange'); m2.inputs[1].default_value = 0.3; m2.inputs[2].default_value = 0.7; m2.inputs[3].default_value = 0.8; m2.inputs[4].default_value = 1.2; L.new(n2.outputs[0], m2.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(mr.outputs[0], mu.inputs[0]); L.new(m2.outputs[0], mu.inputs[1])
        v = N.new('ShaderNodeMix'); v.data_type = 'RGBA'; v.blend_type = 'MULTIPLY'; v.inputs[0].default_value = 1; L.new(a.outputs[0], v.inputs[6]); L.new(mu.outputs[0], v.inputs[7]); L.new(v.outputs[2], p.inputs['Base Color']); return p.outputs[0]
    gm = material('field', ground); soil = plain('soil', (0.20, 0.15, 0.085), 0.95, 0, 0.5, 0.6); water = plain('water', (0.05, 0.045, 0.03), 0.06)
    V, F, C = [], [], []
    def quad(L, x0, y0, x1, y1, z, c=None): k = len(L[0]); L[0].extend([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]); L[1].append((k, k + 1, k + 2, k + 3)); c is not None and L[2].extend([c] * 4)
    fld, wat = ([], [], []), ([], [], []); rp = {'g': [], 'y': [], 'w': []}; pm = {'g': (0.115, 0.19, 0.028), 'y': (0.27, 0.27, 0.05)}
    for (i, j), k in kind.items():
        x0, x1, y0, y1 = (i - .5) * CX + B, (i + .5) * CX - B, (j - .5) * CY + B, (j + .5) * CY - B
        if k == 'w': quad(wat, x0, y0, x1, y1, 0.05)
        else: q = R.uniform(0.8, 1.2); quad(fld, x0, y0, x1, y1, 0.0, tuple(np.array(pm[k]) * q))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if math.hypot(cx, cy) < 150:
            gx, gy = np.meshgrid(np.arange(x0 + 1, x1 - .9, 2.0), np.arange(y0 + 1, y1 - .9, 2.0)); rp[k].append(np.stack([gx.ravel(), gy.ravel(), np.full(gx.size, 0.0)], 1))
        elif k != 'w': quad(fld, x0, y0, x1, y1, 0.62, tuple(np.array(pm[k]) * 1.05))   # 遠的直接抬到稻子的高度
    mesh('fields', fld[0], fld[1], gm, col=np.array(fld[2])); mesh('waters', wat[0], wat[1], water); s = 26000; mesh('soil', [(-s, -s, -0.06), (s, -s, -0.06), (s, s, -0.06), (-s, s, -0.06)], [(0, 1, 2, 3)], plain('far', (0.12, 0.17, 0.045), 0.95, 0, 0.5, 0.004))
    bv, bf = [], []   # 田埂：長草的土堤
    for i in range(-NX, NX + 1): quad((bv, bf, []), (i + .5) * CX - B, -NY * CY, (i + .5) * CX + B, NY * CY, 0.16)
    for j in range(-NY, NY + 1): quad((bv, bf, []), -NX * CX, (j + .5) * CY - B, NX * CX, (j + .5) * CY + B, 0.17)
    mesh('bund', bv, bf, plain('bund', (0.15, 0.17, 0.05), 0.95, 0, 0.6, 1.3))
    for k, mt, hh, bl in (('g', leafA, 0.80, 13), ('y', leafB, 0.86, 13), ('w', leafA, 0.34, 3)):
        P = np.concatenate(rp[k]) if rp[k] else np.zeros((0, 3)); d = np.hypot(P[:, 0], P[:, 1]); P = P[(d > 16) & (d < 135)]; pick = R.integers(0, 3, len(P))
        for v in range(3): q = P[pick == v]; len(q) and scatter(f'{k}{v}', rice_patch(ord(k) * 10 + v, mt, h=hh, blades=bl), q, R.integers(0, 2, len(q)) * math.pi, np.ones(len(q)))
    # 田埂上的草
    grass = rice_patch(900, leafmat('grass', (0.12, 0.18, 0.03), (0.24, 0.25, 0.06), 0.4, 0.6, True), size=2.0, h=0.42, blades=12); P = []
    for i in range(-3, 4):
        for y in np.arange(-150, 150, 1.8): P += [((i + .5) * CX - 0.9, y, 0.1), ((i + .5) * CX + 0.9, y, 0.1)]
    for j in range(-5, 5):
        for x in np.arange(-150, 150, 1.8): P += [(x, (j + .5) * CY - 0.9, 0.1), (x, (j + .5) * CY + 0.9, 0.1)]
    P = np.array(P); d = np.hypot(P[:, 0], P[:, 1]); P = P[(d > 17) & (d < 150)]; scatter('grass', grass, P, R.uniform(0, 6.28, len(P)), R.uniform(0.5, 1.0, len(P)))
    # 樹：沿著田邊一排一排、村子旁邊一叢一叢
    TR = [tree(20 + i, leafT, bark, h, sp, 9000) for i, (h, sp) in enumerate([(12, 1.05), (9, 1.3), (15, 0.85), (8, 1.15), (11, 1.4)])]; TP = [[] for _ in TR]
    def put(x, y, s=1.0): TP[R.integers(0, len(TR))].append((x, y, 0.05, s * R.uniform(0.75, 1.25)))
    for (ax, ay, bx, by, dn) in [(170, -330, 185, 60, 5.5), (-260, 150, 40, 196, 6), (-205, -250, -196, 90, 7), (60, -255, 300, -245, 6.5), (190, 140, 420, 170, 7), (-420, -120, -400, 260, 6), (-60, 330, 420, 360, 6), (112, -60, 118, 34, 9), (-60, 116, 34, 121, 8), (-126, 8, -122, 96, 8), (-20, -128, 88, -124, 9)]:
        L = math.hypot(bx - ax, by - ay)
        for t in np.arange(0, L, dn):
            if math.sin(t * 0.045 + ax) > -0.55: put(ax + (bx - ax) * t / L + R.normal(0, 2.2), ay + (by - ay) * t / L + R.normal(0, 2.2))
    for _ in range(900): a = R.uniform(0, 6.283); d = R.uniform(330, 1500); put(math.cos(a) * d, math.sin(a) * d, R.uniform(0.9, 1.4))
    vil = [(158, -52), (-172, 40), (70, 168), (-96, -178), (250, 160), (-250, -150), (30, -230), (300, -120), (-60, 260)]
    for x, y in vil:
        for _ in range(16): put(x + R.normal(0, 26), y + R.normal(0, 20), R.uniform(0.6, 1.0))
    for t, p in zip(TR, TP): p = np.array(p); scatter('T' + t.name, t, p[:, :3], R.uniform(0, 6.28, len(p)), p[:, 3])
    PL = [palm(40 + i, leafP, pbark, h, 9, L, th) for i, (h, L, th) in enumerate([(11, 2.1, 0.085), (13, 2.2, 0.085), (9, 3.2, 0.15)])]; PP = [[] for _ in PL]
    for gx, gy, w, n in [(96, 58, 14, 30), (-104, -58, 16, 34), (128, -100, 18, 34), (-64, 112, 14, 28), (190, 80, 20, 34), (-170, 100, 20, 34), (52, -140, 16, 26), (20, 170, 16, 24)]:
        for i in range(n): PP[0 if R.random() < 0.55 else 1].append((gx + (i % 8) * 2.6 + R.normal(0, .4), gy + (i // 8) * 2.8 + R.normal(0, .4), 0.05, R.uniform(0.85, 1.1)))
    for x, y in vil:
        for _ in range(5): PP[2].append((x + R.normal(0, 24), y + R.normal(0, 18), 0.05, R.uniform(0.8, 1.1)))
    for t, p in zip(PL, PP): p = np.array(p); scatter('P' + t.name, t, p[:, :3], R.uniform(0, 6.28, len(p)), p[:, 3])
    # 農舍、鐵皮屋：水泥透天厝、頂樓鐵皮加蓋、不鏽鋼水塔
    BX = Boxes(); wall = [plain('w1', (0.72, 0.68, 0.60), .8, 0, .18, .5), plain('w2', (0.60, 0.61, 0.60), .85, 0, .22, .5), plain('w3', (0.66, 0.55, 0.45), .8, 0, .2, .5), plain('w4', (0.80, 0.79, 0.75), .7, 0, .15, .5)]; glass = plain('glass', (0.03, 0.04, 0.05), .15); roof = [plain('r1', (0.42, 0.10, 0.07), .55, 0, .25, .4), plain('r2', (0.10, 0.22, 0.34), .5, 0, .2, .4), plain('r3', (0.45, 0.46, 0.46), .45, .3, .25, .4), plain('r4', (0.16, 0.30, 0.20), .5, 0, .2, .4)]; steel = plain('steel', (0.7, 0.71, 0.72), .25, 1.0); door = plain('door', (0.35, 0.36, 0.38), .5, .3)
    for x, y in vil:
        base = math.atan2(-y, -x) + math.pi / 2
        for n in range(R.integers(6, 10)):
            o = (x + R.normal(0, 24), y + R.normal(0, 15)); rot = round((base + R.normal(0, 0.1)) / (math.pi / 8)) * math.pi / 8 + R.normal(0, 0.04); wm = wall[R.integers(4)]; rm = roof[R.integers(4)]
            if R.random() < 0.3:   # 鐵皮倉庫
                w, d, h = R.uniform(12, 22), R.uniform(9, 14), R.uniform(4, 6); BX.add(rm, 0, 0, 0, w, d, h, rot, o); BX.add(roof[2], 0, 0, h, w + .8, d + .8, .25, rot, o)
                for s in (-1, 1): BX.add(door, w * .22, s * d / 2, 0, w * .26, .1, h * .75, rot, o); BX.add(glass, -w * .2, s * d / 2, h * .5, w * .22, .1, .9, rot, o)
                continue
            w, d, fl = R.uniform(6, 13), R.uniform(8, 12), R.integers(1, 4); H = fl * 3.2; BX.add(wm, 0, 0, 0, w, d, H, rot, o); BX.add(wm, 0, 0, H, w + .3, d + .3, .7, rot, o)
            for f in range(fl):
                nw = max(2, int(w // 3))
                for s in (-1, 1):
                    BX.add(wm, 0, s * (d / 2 + .35), f * 3.2 + 3.05, w, .7, .16, rot, o)
                    for i in range(nw): BX.add(door if f == 0 and i == 0 else glass, (i + .5) / nw * w - w / 2, s * d / 2, f * 3.2 + (0.1 if f == 0 and i == 0 else 1.0), w / nw * .58, .08, 2.4 if f == 0 and i == 0 else 1.35, rot, o)
                for s in (-1, 1):
                    for i in (-.25, .2): BX.add(glass, s * w / 2, i * d, f * 3.2 + 1.1, .08, 1.3, 1.1, rot, o)
            if R.random() < .6: BX.add(rm, w * .05, 0, H + 2.9, w * .9, d * .8, .18, rot, o); BX.add(roof[2], w * .05, 0, H, w * .82, d * .7, 2.8, rot, o) if R.random() < .5 else [BX.add(steel, a * w * .4, b * d * .35, H, .12, .12, 2.9, rot, o) for a in (-1, 1) for b in (-1, 1)]
            else: BX.add(steel, w * .25, d * .2, H + .6, 1.4, 1.4, 1.9, rot, o)
    # 電線桿和電線（沿著農路）、路燈
    pole, wire = plain('pole', (0.52, 0.51, 0.48), .9, 0, .2, 2), plain('wire', (0.03, 0.03, 0.03), .6); WV, WF = [], []
    for (ax, ay, bx, by) in [(84, -420, 92, 420), (-420, -86, 420, -94), (-150, -420, -142, 420), (-420, 152, 420, 160)]:
        L = math.hypot(bx - ax, by - ay); dx, dy = (bx - ax) / L, (by - ay) / L; rot = math.atan2(dy, dx); pv = None
        for t in np.arange(0, L, 42.0):
            o = (ax + dx * t, ay + dy * t); BX.add(pole, 0, 0, 0, .28, .28, 10.5, rot, o); BX.add(steel, 0, 0, 9.6, .1, 2.0, .1, rot, o); BX.add(steel, 0, 0, 8.6, .1, 1.5, .1, rot, o); R.random() < .3 and BX.add(steel, .3, .35, 7.4, .5, .5, .9, rot, o)
            if pv is not None:
                for off, z in ((-.9, 9.75), (0, 9.75), (.9, 9.75), (-.6, 8.75), (.6, 8.75), (0, 7.2)):
                    a, b = np.array([pv[0] - dy * off, pv[1] + dx * off]), np.array([o[0] - dy * off, o[1] + dx * off]); w = .02 if z > 8 else .035
                    for q in range(12):
                        t0, t1 = q / 12, (q + 1) / 12; p0, p1 = a + (b - a) * t0, a + (b - a) * t1; z0, z1 = z - 3.2 * t0 * (1 - t0), z - 3.2 * t1 * (1 - t1); k = len(WV); WV += [(*p0, z0 - w), (*p1, z1 - w), (*p1, z1 + w), (*p0, z0 + w)]; WF.append((k, k + 1, k + 2, k + 3))
            pv = o
    mesh('wires', WV, WF, wire); BX.done()
    # 遠山：兩層，隔著空氣變淡變藍
    from mathutils import noise as mn, Vector
    for li, (rad, hh, dep, sd, c) in enumerate([(8200, 1050, 3000, 3.0, (0.045, 0.085, 0.035)), (15500, 3000, 5600, 11.0, (0.045, 0.07, 0.045))]):
        n, m = 1400, 26; V = np.zeros((n * m, 3), np.float32)
        for i in range(n):
            a = i / n * 6.283185; base = max(0.0, mn.fractal(Vector((math.cos(a) * 1.7 + sd, math.sin(a) * 1.7, sd)), 1.0, 2.0, 3) * .5 + .52)
            for j in range(m):
                v = j / (m - 1); d = rad + dep * (v - .5); x, y = math.cos(a) * d, math.sin(a) * d; prof = math.sin(v * math.pi) ** .8; f = mn.ridged_multi_fractal(Vector((x / 2300 + sd, y / 2300, sd)), 1.0, 2.1, 7, 1.0, 2.0); V[i * m + j] = (x, y, -30 + hh * prof * base * (.35 + .42 * f))
        I, J = np.meshgrid(np.arange(n), np.arange(m - 1), indexing='ij'); a0 = (I * m + J).ravel(); b0 = (((I + 1) % n) * m + J).ravel(); mesh(f'mt{li}', V, np.stack([a0, b0, b0 + 1, a0 + 1], 1), plain(f'mt{li}', c, .95, 0, .5, .004), smooth=True)

def clouds():   # 積雲：真的立體的雲層，太陽照得到的那面亮、底下灰
    m = bpy.data.materials.new('cloud'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); g = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], sep.inputs[0])
    def mth(op, a, b=None, c=None, cl=False):
        n = N.new('ShaderNodeMath'); n.operation = op; n.use_clamp = cl
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def noise(sc, det, rough):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = rough; L.new(g.outputs['Position'], n.inputs[0]); return n.outputs[0]
    z = mth('DIVIDE', mth('SUBTRACT', sep.outputs[2], 1000), 1300); n1, n2 = noise(1 / 2600, 1.5, .5), noise(1 / 700, 9, .62)
    base = mth('MULTIPLY', z, 14, cl=True); shape = mth('ADD', mth('MULTIPLY', n1, 1.15), mth('MULTIPLY', n2, .62)); thr = mth('ADD', .985, mth('MULTIPLY', mth('POWER', mth('MAXIMUM', z, 0), 1.3), .34)); d = mth('MULTIPLY', mth('MULTIPLY', mth('SUBTRACT', shape, thr), 16, cl=True), base)
    v = N.new('ShaderNodeVolumePrincipled'); v.inputs['Color'].default_value = (.995, .995, .995, 1); v.inputs['Anisotropy'].default_value = .45; L.new(mth('MULTIPLY', d, .06), v.inputs['Density']); o = N.new('ShaderNodeOutputMaterial'); L.new(v.outputs[0], o.inputs['Volume'])
    s = 9500; V = [(x * s, y * s, zz) for zz in (1000, 2300) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; ob = mesh('cloud', V, BOX, m); C = S.cycles; C.volume_bounces = 12; C.max_bounces = 16
    for k, val in dict(volume_step_rate=1.4, volume_preview_step_rate=1.4, volume_max_steps=320, volume_biased=True).items():
        try: setattr(C, k, val)
        except Exception as e: print('vol', k, e)

def render(name): S.render.filepath = os.path.join(OUT, name + '.exr'); print('準備', round(time.time() - T0, 1)); bpy.ops.render.render(write_still=True); print('完成', name, round(time.time() - T0, 1))
def load(name): im = bpy.data.images.load(os.path.join(OUT, name + '.exr')); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)   # 由下往上
if MODE == 'rice':
    TW, TH = 2.4, 0.95; setup(int(2048 * K), int(2048 * K * TH / TW), True); world()
    c = S.camera; c.data.type = 'ORTHO'; c.data.ortho_scale = TW; c.location = (0, -8, TH / 2); c.rotation_euler = (math.pi / 2, 0, 0)
    for q in S.objects:
        if q.type == 'LIGHT': from mathutils import Vector; q.rotation_euler = Vector((-0.35, -0.75, 0.75)).to_track_quat('Z', 'Y').to_euler()
    lm = leafmat('rice', (0.13, 0.24, 0.025), (0.22, 0.31, 0.04), 0.5, 0.5, True); r2 = np.random.default_rng(5)
    for row in range(3):
        for i in range(12):
            x = (i + .5) * .2 - 1.2 + r2.normal(0, .02); o = rice_patch(500 + row * 20 + i, lm, size=0.24, h=0.80, blades=34)
            for sh in (-TW, 0, TW): q = o if sh == 0 else o.copy(); sh != 0 and S.collection.objects.link(q); q.location = (x + sh, row * .16, 0)
    render('rice')
elif MODE == 'sky': setup(int(4096 * K), int(2048 * K)); world(); clouds(); render('sky')
elif MODE == 'land':
    setup(int(8192 * K), int(4096 * K), True); world(); land(); S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x = 0, 1; S.render.border_min_y, S.render.border_max_y = (90 + EL0) / 180, (90 + EL1) / 180; render('land')
elif MODE == 'comp':
    sky, ld = load('sky'), load('land'); c3 = sky[..., :3]; gr = np.clip(1 - (c3.max(-1) - c3.min(-1)) / np.maximum(c3.max(-1), 1e-3) * 1.9, 0, 1)[..., None]; sky[..., :3] = c3 * (1 + .75 * gr) * np.array([1.0, 1.0, 1.03]); ld[..., :3] = ld[..., :3] * 1.18; ld[..., :3] += .012 * ld[..., 3:]   # 雲提亮成白的、樹的暗處提一點
    H, W = ld.shape[:2]; sh, sw = sky.shape[:2]
    def samp(im, u, v): h, w = im.shape[:2]; x = u * w - .5; y = np.clip(v * h - .5, 0, h - 1.001); x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]; a = im[y0, x0 % w]; b = im[y0, (x0 + 1) % w]; c = im[np.minimum(y0 + 1, h - 1), x0 % w]; d = im[np.minimum(y0 + 1, h - 1), (x0 + 1) % w]; return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
    U, Vv = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); el = EL0 + (EL1 - EL0) * Vv; bg = samp(sky, U, (el + 90) / 180)[..., :3]
    hz = np.array(HAZE) * .95; k = np.clip(1 - el / 6.0, 0, 1)[..., None] ** 1.8 * .7; bg = bg * (1 - k) + hz * k; band = bg * (1 - ld[..., 3:]) + ld[..., :3]   # 地平線附近的空氣，跟遠山的霧同一個顏色
    ow, oh = int(4096 * min(1, K * 1)), int(2048 * min(1, K * 1)); U, Vv = np.meshgrid((np.arange(ow) + .5) / ow, (np.arange(oh) + .5) / oh); el = Vv * 180 - 90; full = samp(sky, U, Vv)[..., :3]; k = np.clip(1 - el / 6.0, 0, 1)[..., None] ** 1.8 * .7; full = full * (1 - k) + hz * k
    f = max(1, W // ow); sm = band[:H // f * f, :W // f * f].reshape(H // f, f, W // f, f, 3).mean((1, 3)); inb = (el > EL0) & (el < EL1); full[inb] = samp(sm, U, np.clip((el - EL0) / (EL1 - EL0), 0, 1))[inb]; low = el <= EL0; full[low] = sm[:3].mean((0, 1)) * .8
    S.view_settings.view_transform = 'AgX'
    try: S.view_settings.look = 'AgX - Medium High Contrast'
    except Exception as e: print(e)
    S.view_settings.exposure = float(A[3]) if len(A) > 3 else 0.0; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGB'; S.render.image_settings.color_depth = '8'
    for n, a in (('band', band), ('full', full)):
        h, w = a.shape[:2]; im = bpy.data.images.new(n, w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((h, w, 4), np.float32); px[..., :3] = a; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, n + '.png'), scene=S); print(n, w, h, 'mean', a.mean((0, 1)))
    rc = load('rice'); h, w = rc.shape[:2]; al = np.clip(rc[..., 3:], 0, 1); un = np.where(al > .02, rc[..., :3] / np.maximum(al, .02), 0)
    im = bpy.data.images.new('rice', w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((h, w, 4), np.float32); px[..., :3] = un; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, 'rice.png'), scene=S); Image = None; np.save(os.path.join(OUT, 'rice_a.npy'), al[::-1, :, 0])
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.view_settings.exposure = -0.75; f2 = full[:oh // 4 * 4].reshape(oh // 4, 4, ow // 4, 4, 3).mean((1, 3)); h, w = f2.shape[:2]   # 倒影用：還沒調過色的，遊戲自己會調
    im = bpy.data.images.new('refl', w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((h, w, 4), np.float32); px[..., :3] = f2; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, 'refl.png'), scene=S)
    print('天空地平線附近平均', sky[int(sh * .52), :, :3].mean(0), '頭頂', sky[int(sh * .95), :, :3].mean(0))

# 雪地遠景：blender -b --factory-startup -t 4 -P far_snow.py -- <倍率> <取樣>　輸出 out/winter.exr（只有地景，天空透明）
import sys, os
_a = sys.argv[sys.argv.index('--') + 1:]; sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['winter'] + _a
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pano.py'), encoding='utf-8').read().split("if MODE == 'rice'")[0])
EL1 = 30.0; HAZE = (0.10, 0.175, 0.34); HL = 7000.0
MOON = np.array([-0.42, 0.76, 0.5]); MOON = MOON / np.linalg.norm(MOON)
_p = np.random.default_rng(3).permutation(2048); _v = np.random.default_rng(4).random(2048)
def nd(x, y):
    ix, iy = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); fx, fy = x - ix, y - iy
    h = lambda a, b: _v[(_p[a & 2047] + b) & 2047]
    a, b, c, d = h(ix, iy), h(ix + 1, iy), h(ix, iy + 1), h(ix + 1, iy + 1); s = lambda f: f * f * f * (f * (f * 6 - 15) + 10); q = lambda f: 30 * f * f * (f * (f - 2) + 1)
    u, v = s(fx), s(fy); k = a - b - c + d; return a + (b - a) * u + (c - a) * v + k * u * v, q(fx) * ((b - a) + k * v), q(fy) * ((c - a) + k * u)
def ero(x, y, n=11):   # 像被水沖過的山：越陡的地方細節越少，山脊尖、山溝順
    a = np.zeros_like(x); b = 1.0; dx = np.zeros_like(x); dy = np.zeros_like(x)
    for i in range(n): v, p, q = nd(x, y); dx += p; dy += q; a += b * v / (1 + dx * dx + dy * dy); b *= .5; x, y = (0.8 * x - 0.6 * y) * 2, (0.6 * x + 0.8 * y) * 2
    return a
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def height(x, y, n=11):
    d = np.hypot(x, y); an = nd(x / np.maximum(d, 1) * 1.6 + 9, y / np.maximum(d, 1) * 1.6 + 4)[0]
    hill = ss(45, 500, d) * (nd(x / 260 + 3, y / 260 + 8)[0] - .28) * 46 + ss(45, 160, d) * nd(x / 60, y / 60)[0] * 3
    e = ss(1100, 5200, d); r = ero(x / 2100 + 5.3, y / 2100 + 2.1, n); return hill * (1 - e * .6) + e * (0.30 + 1.05 * an) * 1950 * np.maximum(r - .20, -.02) + ss(300, 1500, d) * 14
def world2():
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links; N.clear(); g = N.new('ShaderNodeTexCoord'); s = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Generated'], s.inputs[0]); r = N.new('ShaderNodeValToRGB'); L.new(s.outputs[2], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = 0; e[0].color = (.115, .20, .40, 1); e[1].position = .6; e[1].color = (.022, .045, .15, 1); b = N.new('ShaderNodeBackground'); b.inputs[1].default_value = 1.35; o = N.new('ShaderNodeOutputWorld'); L.new(r.outputs[0], b.inputs[0]); L.new(b.outputs[0], o.inputs[0])
    l = bpy.data.lights.new('m', 'SUN'); l.energy = 1.5; l.color = (.72, .85, 1); l.angle = .02; q = bpy.data.objects.new('m', l); S.collection.objects.link(q); from mathutils import Vector; q.rotation_euler = Vector(MOON).to_track_quat('Z', 'Y').to_euler()
def snowrock(N, L):   # 緩的地方是雪、陡的地方露出岩石，風把雪吹成一條一條
    g = N.new('ShaderNodeNewGeometry'); z = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Normal'], z.inputs[0])
    def noise(sc, det, st=None):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = .62
        if st: mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = st; L.new(g.outputs['Position'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs[0])
        else: L.new(g.outputs['Position'], n.inputs[0])
        return n.outputs[0]
    def m(op, a, b):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b)): (setattr(n.inputs[i], 'default_value', v) if isinstance(v, (int, float)) else L.new(v, n.inputs[i]))
        return n.outputs[0]
    f = m('ADD', z.outputs[2], m('MULTIPLY', m('SUBTRACT', noise(1 / 45, 9), .5), .52)); f = m('ADD', f, m('MULTIPLY', m('SUBTRACT', noise(1 / 260, 5, (1, 1, 4)), .5), .35)); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .56; mr.inputs[2].default_value = .80; L.new(f, mr.inputs[0])
    rk = N.new('ShaderNodeMix'); rk.data_type = 'RGBA'; rk.inputs[6].default_value = (.035, .036, .042, 1); rk.inputs[7].default_value = (.13, .125, .125, 1); L.new(noise(1 / 30, 8, (1, 1, 5)), rk.inputs[0])
    c = N.new('ShaderNodeMix'); c.data_type = 'RGBA'; c.inputs[7].default_value = (.80, .84, .90, 1); L.new(rk.outputs[2], c.inputs[6]); L.new(mr.outputs[0], c.inputs[0]); p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .75; L.new(c.outputs[2], p.inputs['Base Color'])
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .55; b.inputs['Distance'].default_value = 9; L.new(noise(1 / 38, 10), b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); return p.outputs[0]
def fir(seed, mat, h=12.0, w=2.6, snow=.55):   # 雪松：一層一層往下垂的枝條，枝條上面壓著雪
    r = np.random.default_rng(seed); V, C = [], []
    for k in range(34):
        t = (k + r.uniform(-.3, .3)) / 34; z0 = h * (.06 + .92 * t) + r.normal(0, .12); L0 = w * (1 - t) ** .85 * r.uniform(.8, 1.12) + .12; nb = int(7 + 6 * (1 - t))
        for b in range(nb):
            a = r.uniform(0, 6.283); z0 += r.normal(0, .07); d = np.array([math.cos(a), math.sin(a), 0]); s = np.array([-d[1], d[0], 0]); L1 = L0 * r.uniform(.75, 1.1); m = max(3, int(L1 * 7))
            u = (np.arange(m) + .5) / m; P = d[None] * (u * L1)[:, None]; P[:, 2] = z0 - (.10 + .42 * (1 - t)) * L1 * u ** 1.5 + .10 * L1 * u ** 3; wd = L1 * .21 * np.sin(np.clip(u * 1.15 + .2, 0, 1) * 2.85) + .05; ln = L1 / m * 1.0
            for q in range(3):   # 綠的針葉：三片交叉、往下掛
                o = r.normal(0, .035, (m, 3)); up = np.array([0, 0, 1.0]); sd = s * math.cos((q - 1) * .75) + up * math.sin((q - 1) * .75) * .8; A = P + o - sd * wd[:, None] - d * ln * .4; B = P + o + sd * wd[:, None] - d * ln * .4; E = P + o + d * ln * .95; E2 = P + o - d * ln * .75
                V.append(np.stack([E2, B, E, A], 1).reshape(-1, 3)); g = np.repeat(r.uniform(.6, 1.15, m) * (.45 + .6 * u), 4); C.append(np.stack([g * .040, g * .085, g * .060], 1))
            k2 = r.random(m) < snow * (.55 + .5 * u); P2 = P[k2] + np.array([0, 0, .055]); w2 = wd[k2] * r.uniform(.55, .95, k2.sum())   # 雪
            if len(P2):
                for lift, sc in ((0, 1.0), (.05, .6)): A = P2 - s * (w2 * sc)[:, None]; B = P2 + s * (w2 * sc)[:, None]; tl = d * .75 - np.array([0, 0, .8]); E = P2 + tl * (ln * .8 + .10) * sc; E2 = P2 - d * ln * .8 * sc; Q = np.stack([E2, B, E, A], 1).reshape(-1, 3); Q[:, 2] += lift - np.tile([0, .10, 0, .10], len(P2)); V.append(Q); C.append(np.full((len(Q), 3), .78) * np.array([.95, .98, 1.04]))
    V, C = np.concatenate(V), np.concatenate(C); return mesh(f'fir{seed}', V, np.arange(len(V)).reshape(-1, 4), mat, col=C)
def firmat(N, L):
    v = N.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .8; L.new(v.outputs[0], p.inputs['Base Color']); return p.outputs[0]
def ring(name, r0, r1, na, nr, mat):
    rr = r0 * (r1 / r0) ** (np.arange(nr) / (nr - 1)); th = np.arange(na) / na * 2 * np.pi; T, Rr = np.meshgrid(th, rr, indexing='ij'); x, y = (np.cos(T) * Rr).ravel(), (np.sin(T) * Rr).ravel(); V = np.stack([x, y, height(x, y)], 1)
    I, J = np.meshgrid(np.arange(na), np.arange(nr - 1), indexing='ij'); a = (I * nr + J).ravel(); b = (((I + 1) % na) * nr + J).ravel(); mesh(name, V, np.stack([a, a + 1, b + 1, b], 1), mat, smooth=True)
W_, H_ = int(8192 * K), int(4096 * K); setup(W_, H_, True); world2(); sm = material('sr', snowrock); q = max(.4, min(1, K * 1.6))
ring('near', 20, 900, int(1800 * q), int(300 * q), sm); ring('mt', 880, 11000, int(6400 * q), int(520 * q), sm); print('山', round(time.time() - T0, 1))
fm = material('fir', firmat); F = [fir(60 + i, fm, h, w, s) for i, (h, w, s) in enumerate([(13, 2.5, .6), (10, 2.3, .5), (16, 2.8, .55), (8, 2.0, .7), (12, 2.1, .4)])]
n = 60000; a = R.uniform(0, 6.283, n); d = 85 * (3200 / 85) ** R.random(n); x, y = np.cos(a) * d, np.sin(a) * d; de = nd(x / 90 + 30, y / 90)[0] * .5 + nd(x / 340 + 3, y / 340 + 60)[0] * .6
h = height(x, y, 6); e = 6.0; sl = np.hypot(height(x + e, y, 6) - h, height(x, y + e, 6) - h) / e
ok = (de + R.normal(0, .06, n) > np.where(d < 190, .66, .54)) & (sl < 1.0) & (h < 330 + 90 * de); x, y, h, d = x[ok], y[ok], h[ok], d[ok]; print('樹', len(x)); pick = R.integers(0, 5, len(x))
for i, f in enumerate(F): o = pick == i; scatter(f'S{i}', f, np.stack([x[o], y[o], h[o] - .3], 1), R.uniform(0, 6.283, o.sum()), R.uniform(.5, 1.2, o.sum()))
S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x = 0, 1; S.render.border_min_y, S.render.border_max_y = (90 + EL0) / 180, (90 + EL1) / 180
render('winter')
a = load('winter'); H, W = a.shape[:2]; print(W, H, '不透明', a[..., 3].mean(), '平均', a[..., :3][a[..., 3] > .5].mean(0))
T = np.linspace(0, 1, H)[:, None, None]; bg = np.array([.115, .20, .40]) * 1.35 * (1 - T) + np.array([.05, .09, .24]) * 1.35 * T; c = bg * (1 - a[..., 3:]) + a[..., :3]
S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .3; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGB'; S.render.image_settings.color_depth = '8'
im = bpy.data.images.new('p', W, H, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((H, W, 4), np.float32); px[..., :3] = c; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, 'winter.png'), scene=S); np.save(os.path.join(OUT, 'winter_a.npy'), a[::-1, :, 3].astype(np.float16)); print('總共', round(time.time() - T0, 1))

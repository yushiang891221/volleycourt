# 沙灘遠景：-P far_beach.py -- <sky|land|comp> <倍率> <取樣>　天空（立體的雲）＋海平線上的小島，海是遊戲自己畫的
import sys, os
_m, _a = sys.argv[sys.argv.index('--') + 1], sys.argv[sys.argv.index('--') + 2:]; sys.argv = sys.argv[:sys.argv.index('--') + 1] + [_m] + _a
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pano.py'), encoding='utf-8').read().split("if MODE == 'rice'")[0]
src = src.replace('SUN = np.array([0.455, -0.573, 0.682])', 'SUN = np.array([-0.62, 0.62, 0.30]) / 0.9268').replace('EL0, EL1 = -4.5, 18.0', 'EL0, EL1 = -1.5, 31.0').replace('l.energy = 4.6; l.color = (1, 0.93, 0.82)', 'l.energy = 4.8; l.color = (1, 0.86, 0.68)')
src = src.replace('mth(\'ADD\', .985,', 'mth(\'ADD\', .975,').replace('mth(\'MULTIPLY\', d, .06)', 'mth(\'MULTIPLY\', d, .10)'); src = src.replace('noise(1 / 2600, 1.5, .5), noise(1 / 700, 9, .62)', 'noise(1 / 1750, 1.5, .5), noise(1 / 480, 10, .64)'); assert '.975' in src and 'd, .10' in src and '1 / 1750' in src
exec(src); HAZE = (0.62, 0.74, 0.86); HL = 5200.0
w3 = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'winter.py'), encoding='utf-8').read(); exec(w3[w3.index('_p = np.random'):w3.index('def height(')])   # 地形雜訊共用
ISL = [(-1500, 2300, 520, 210, 1.7), (-700, 3300, 760, 300, 2.3), (900, 2500, 430, 150, 1.5), (2300, 3600, 1100, 420, 2.6), (3600, 500, 700, 240, 1.6), (-3900, 900, 1200, 460, 2.2), (-2700, -2600, 800, 260, 1.8), (1700, -3600, 1000, 330, 2.4), (330, 1500, 110, 70, 1.3), (520, 1640, 70, 45, 1.2), (-2300, 1650, 150, 95, 1.3)]   # x, y, 半長, 高, 長寬比
def isl_h(x, y, I):
    cx, cy, L, H, k = I; a = math.atan2(cy, cx) + math.pi / 2; u = ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / L; v = (-(x - cx) * math.sin(a) + (y - cy) * math.cos(a)) / (L / k)
    r = np.hypot(u, v) + (nd(x / L * 2.2 + cx, y / L * 2.2 + cy)[0] - .5) * .55; e = np.clip(1 - r, 0, 1); f = ero(x / L * 1.5 + cx * .01, y / L * 1.5 + cy * .01, 9); return H * (ss(0, .1, e) * .10 + ss(.02, .75, e) * (f * 1.05 - .05)) - 3 * (e <= 0)
def rockgreen(N, L):   # 緩的地方是樹林、陡的露出灰白的岩壁、水邊一圈浪打的淺色岩石
    g = N.new('ShaderNodeNewGeometry'); z = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Normal'], z.inputs[0]); q = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], q.inputs[0])
    n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1 / 25; n.inputs['Detail'].default_value = 9; L.new(g.outputs['Position'], n.inputs[0]); a = N.new('ShaderNodeMath'); a.operation = 'ADD'; L.new(z.outputs[2], a.inputs[0]); L.new(n.outputs[0], a.inputs[1])
    mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = 1.02; mr.inputs[2].default_value = 1.18; L.new(a.outputs[0], mr.inputs[0]); lo = N.new('ShaderNodeMapRange'); lo.inputs[1].default_value = 3; lo.inputs[2].default_value = 8; L.new(q.outputs[2], lo.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; L.new(mr.outputs[0], mu.inputs[0]); L.new(lo.outputs[0], mu.inputs[1])
    rk = N.new('ShaderNodeMix'); rk.data_type = 'RGBA'; rk.inputs[6].default_value = (.16, .13, .10, 1); rk.inputs[7].default_value = (.46, .41, .34, 1); L.new(n.outputs[0], rk.inputs[0]); c = N.new('ShaderNodeMix'); c.data_type = 'RGBA'; L.new(rk.outputs[2], c.inputs[6]); c.inputs[7].default_value = (.035, .075, .018, 1); L.new(mu.outputs[0], c.inputs[0]); p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .9; L.new(c.outputs[2], p.inputs['Base Color']); return p.outputs[0]
KARST = [[-278, -42, 120, 34, 1.3], [-288, 2, 150, 40, 2.9], [-272, 42, 110, 32, 4.1], [-318, -62, 95, 30, 5.7], [-322, 32, 130, 38, 7.2], [-260, -78, 72, 22, 8.4], [-342, -12, 140, 45, 9.6], [-246, -92, 17, 14, 8.8]]   # 跟遊戲現在的石山同一個位置（x、z、高、粗、亂數），轉 90 度到海那一側
def lime(N, L):   # 石灰岩：灰白的壁、一條一條往下流的深色水痕、黃褐色的鐵鏽
    g = N.new('ShaderNodeNewGeometry')
    def noise(sc, st, det=8, ro=.6): n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = ro; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = st; L.new(g.outputs['Position'], mp.inputs[0]); L.new(mp.outputs[0], n.inputs[0]); return n.outputs[0]
    def mr(v, a, b, c=0, d=1): m = N.new('ShaderNodeMapRange'); m.inputs[1].default_value, m.inputs[2].default_value, m.inputs[3].default_value, m.inputs[4].default_value = a, b, c, d; L.new(v, m.inputs[0]); return m.outputs[0]
    def mix(f, a, b):
        m = N.new('ShaderNodeMix'); m.data_type = 'RGBA'; L.new(f, m.inputs[0])
        for i, v in ((6, a), (7, b)): (L.new(v, m.inputs[i]) if not isinstance(v, tuple) else setattr(m.inputs[i], 'default_value', (*v, 1)))
        return m.outputs[2]
    c = mix(mr(noise(1 / 22, (1, 1, .35)), .35, .68), (.24, .225, .20), (.50, .47, .41)); c = mix(mr(noise(1 / 30, (1, 1, .3), 6), .54, .70, 0, .75), c, (.36, .215, .11)); c = mix(mr(noise(1 / 5.5, (1, 1, .06), 6), .52, .66, 0, .8), c, (.075, .07, .065))
    p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .9; L.new(c, p.inputs['Base Color']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .8; b.inputs['Distance'].default_value = 2.2; L.new(noise(1 / 7, (1, 1, .45), 10, .65), b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal']); return p.outputs[0]
def cliffs(leaf, bark):
    lm = material('lime', lime); PT = []
    def grab(V, F, big):   # 平的地方、岩台長樹；太陡的偶爾冒一叢
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; nn = np.cross(b - a, c - a); ar = np.linalg.norm(nn, axis=1); nz = np.abs(nn[:, 2]) / np.maximum(ar, 1e-6); z = V[F[:, 0], 2]; cl = nd(V[F[:, 0], 0] / 9 + z / 14, V[F[:, 0], 1] / 9 - z / 17)[0]
        w = np.where(nz > .42, 1.0, np.where(cl > .74, .30, 0)) + (z < 13) * (cl > .35) * .8; pr = w * ar * big * (z > 2.0); k = R.random(len(F)) < pr; PT.append(np.column_stack([a[k] - np.array([0, 0, .8]), np.where(nz[k] > .42, 1.0, .55)]))
    from mathutils import Vector
    for q in S.objects:   # 石山擋住太陽會整片黑：遠景改從左前方打光
        if q.type == 'LIGHT': q.rotation_euler = Vector((-.80, -.34, .50)).to_track_quat('Z', 'Y').to_euler()
    for x, z, H, Rr, sd in KARST:
        H *= .84
        na, ny = 820, 560; T, Y = np.meshgrid(np.arange(na) / na * 2 * np.pi, np.linspace(0, 1, ny), indexing='ij'); y = -3 + (H + 3) * Y; ca, sa = np.cos(T), np.sin(T); q = lambda f, g, o: nd(ca * f + sd * 7 + o, sa * f + y * g + sd * 3)[0]
        dome = np.where(Y > .86, np.sqrt(np.maximum(0, (1 - Y) / .14)) ** .8, 1); led = np.exp(-((((y + 9 * q(2, .02, 5)) / 23 + sd) % 1 - .5) / .07) ** 2)   # 岩台
        r = Rr * (1.06 - .20 * Y + .10 * np.sin(Y * 3 + sd)) * (.70 + .46 * q(1.7, .010, 0) + .20 * q(4.5, .03, 9) + .085 * q(12, .07, 20) + .04 * q(34, .2, 40)) ; r -= Rr * .07 * np.abs(np.sin(T * 15 + 5 * q(3, .015, 3))) ** .6; r += led * 2.6 * (.4 + q(5, .05, 60)); r *= dome; r *= 1 - .10 * np.exp(-((y - 1.5) / 2.2) ** 2)   # 水邊被浪淘空一圈
        top = np.where(Y > .86, (q(3.0, 0, 77) - .4) * 14 * (Y - .86) / .14, 0); gx, gz = x + ca * r * (1 + .22 * math.sin(sd)), z + sa * r; V = np.stack([-gz, -gx, y + top], -1).reshape(-1, 3); I, J = np.meshgrid(np.arange(na), np.arange(ny - 1), indexing='ij'); a0 = (I * ny + J).ravel(); b0 = (((I + 1) % na) * ny + J).ravel(); F = np.stack([a0, b0, b0 + 1, a0 + 1], 1); mesh(f'k{sd}', V, F, lm, smooth=True); grab(V, F, .052)
    C = np.array([[-10, -5], [-10.5, 5], [-8, 12], [0, 14.5], [8, 12], [10.5, 5], [10, -5]]) * 2.6; tt = np.linspace(0, 6, 420); cx, cz = [np.interp(tt, np.arange(7), C[:, i]) for i in (0, 1)]
    for _ in range(60): cx[1:-1] = (cx[:-2] + cx[1:-1] * 2 + cx[2:]) / 4; cz[1:-1] = (cz[:-2] + cz[1:-1] * 2 + cz[2:]) / 4
    tx, tz = np.gradient(cx), np.gradient(cz); ln = np.hypot(tx, tz); nx, nz_ = -tz / ln, tx / ln; na = 260; A, B = np.meshgrid(np.arange(420), np.arange(na) / na * 2 * np.pi, indexing='ij'); rr = 10.5 * (.72 + .45 * nd(A / 40 + 3, np.sin(B) * 1.6 + 8)[0] + .22 * nd(A / 11, np.sin(B) * 4 + np.cos(B) * 3)[0] + .08 * nd(A / 3.5, B * 6)[0]); lx = cx[A] + nx[A] * np.cos(B) * rr; lz = cz[A] + nz_[A] * np.cos(B) * rr; ly = np.sin(B) * rr * 1.6; ph = -28 * math.pi / 180
    V = np.stack([123 + lx * math.cos(ph) - ly * math.sin(ph), 231 + lx * math.sin(ph) + ly * math.cos(ph), lz], -1).reshape(-1, 3); I, J = np.meshgrid(np.arange(419), np.arange(na), indexing='ij'); a0 = (I * na + J).ravel(); b0 = (I * na + (J + 1) % na).ravel(); F = np.stack([a0, b0, b0 + na, a0 + na], 1); mesh('arch', V, F, lm, smooth=True); up = V[F[:, 0], 2] > 38; grab(V, F[up], .05)
    P = np.concatenate(PT); print('石山上的樹', len(P)); TT = [tree(180 + i, leaf, bark, h, s, 2600) for i, (h, s) in enumerate([(9, 1.35), (7, 1.6), (11, 1.1)])]; pk = R.integers(0, 3, len(P))
    for i, t in enumerate(TT): o = pk == i; scatter(f'KT{i}', t, P[o, :3], R.uniform(0, 6.28, o.sum()), R.uniform(.55, 1.15, o.sum()) * P[o, 3])
if MODE == 'sky': setup(int(4096 * K), int(2048 * K)); world(); clouds(); render('bsky')
elif MODE == 'land':
    setup(int(8192 * K), int(4096 * K), True); world(); mt = material('isl', rockgreen); leaf = leafmat('t', (.035, .085, .014), (.09, .15, .03), .4, .55, True); bark = plain('b', (.16, .12, .08)); TR = [tree(80 + i, leaf, bark, h, s, 1500) for i, (h, s) in enumerate([(13, 1.3), (10, 1.5), (16, 1.1)])]; P = []
    for i, I in enumerate(ISL):
        cx, cy, Ln, H, k = I; n = 420; t = np.linspace(-1.4, 1.4, n) * Ln; X, Y = np.meshgrid(cx + t, cy + t, indexing='ij'); h = isl_h(X.ravel(), Y.ravel(), I); V = np.stack([X.ravel(), Y.ravel(), h], 1); a = np.arange(n - 1); A, B = np.meshgrid(a, a, indexing='ij'); q = (A * n + B).ravel(); F = np.stack([q, q + n, q + n + 1, q + 1], 1); F = F[h[F].max(1) > -2]; mesh(f'i{i}', V, F, mt, smooth=True)
        m = int(min(26000, Ln * Ln * .055)); x, y = cx + R.uniform(-1.2, 1.2, m) * Ln, cy + R.uniform(-1.2, 1.2, m) * Ln; h = isl_h(x, y, I); e = 4.0; sl = np.hypot(isl_h(x + e, y, I) - h, isl_h(x, y + e, I) - h) / e; ok = (h > 5) & (sl < 1.15); P.append(np.stack([x[ok], y[ok], h[ok] - 1.5], 1))
    cliffs(leaf, bark); P = np.concatenate(P); print('樹', len(P)); pk = R.integers(0, 3, len(P))
    for i, t in enumerate(TR): o = pk == i; scatter(f'S{i}', t, P[o], R.uniform(0, 6.28, o.sum()), R.uniform(.7, 1.3, o.sum()))
    S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x = 0, 1; S.render.border_min_y, S.render.border_max_y = (90 + EL0) / 180, (90 + EL1) / 180; render('bland')
else:
    sky, ld = load('bsky'), load('bland'); H, W = ld.shape[:2]; sh, sw = sky.shape[:2]; c3 = sky[..., :3]; gr = np.clip(1 - (c3.max(-1) - c3.min(-1)) / np.maximum(c3.max(-1), 1e-3) * 1.9, 0, 1)[..., None]; lum = c3 @ np.array([.21, .72, .07]); sky = (lum[..., None] + (c3 - lum[..., None]) * (1.22 - .22 * gr)) * (1 + 1.05 * gr) * np.array([1, .995, 1.0])
    def samp(im, u, v): h, w = im.shape[:2]; x = u * w - .5; y = np.clip(v * h - .5, 0, h - 1.001); x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]; return (im[y0, x0 % w] * (1 - fx) + im[y0, (x0 + 1) % w] * fx) * (1 - fy) + (im[np.minimum(y0 + 1, h - 1), x0 % w] * (1 - fx) + im[np.minimum(y0 + 1, h - 1), (x0 + 1) % w] * fx) * fy
    hz = np.array(HAZE) * .95; ab = lambda c, el: (lambda k: c * (1 - k) + hz * k)(np.clip(1 - el / 5.0, 0, 1)[..., None] ** 1.8 * .55); U, V = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); el = EL0 + (EL1 - EL0) * V; band = ab(samp(sky, U, np.maximum(el, .15) / 180 + .5), np.maximum(el, 0)); band = band * (1 - ld[..., 3:]) + ld[..., :3]
    U, V = np.meshgrid((np.arange(sw) + .5) / sw, (np.arange(sh) + .5) / sh); el = np.maximum(V * 180 - 90, .15); full = ab(samp(sky, U, el / 180 + .5), el)
    S.view_settings.view_transform = 'AgX'
    try: S.view_settings.look = 'AgX - Medium High Contrast'
    except Exception as e: print(e)
    S.view_settings.exposure = .22; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGB'; S.render.image_settings.color_depth = '8'
    for n, a in (('bband', band), ('bfull', full)): h, w = a.shape[:2]; im = bpy.data.images.new(n, w, h, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((h, w, 4), np.float32); px[..., :3] = a; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, n + '.png'), scene=S); print(n, w, h)

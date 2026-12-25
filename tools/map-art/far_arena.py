# 體育館四周：-P far_arena.py -- <倍率> <取樣>　站在球場中間 3 公尺高看一圈（仰角 -6～56 度）。看台、觀眾、座椅、欄杆、屋頂板；場上的燈真的照下來、從地板反彈到前幾排
import sys, os
_a = sys.argv[sys.argv.index('--') + 1:]; sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['arena'] + _a
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pano.py'), encoding='utf-8').read().split("if MODE == 'rice'")[0].replace('EL0, EL1 = -4.5, 18.0; CAMH = 2.1', 'EL0, EL1 = -6.0, 56.0; CAMH = 3.0'); exec(src)
AX, AZ, AR = 22.0, 17.0, 5.0
def path(step=.5):   # 跟遊戲 arenaPath 同一條線：直線＋圓角。x, z, 朝外 nx, nz, 是不是走道
    out = []; hx, hz = AX - AR, AZ - AR; AW = .6
    def side(ax, az, bx, bz, nx, nz, bl):
        L = math.hypot(bx - ax, bz - az); ux, uz = (bx - ax) / L, (bz - az) / L
        for b in range(bl):
            s0 = L * b / bl + (AW if b else 0); s1 = L * (b + 1) / bl - (AW if b < bl - 1 else 0); n = max(3, int((s1 - s0) / step))
            for i in range(n): s = s0 + (s1 - s0) * i / n; out.append((ax + ux * s, az + uz * s, nx, nz, 0))
            if b < bl - 1: out.append((ax + ux * s1, az + uz * s1, nx, nz, 1))
    def cor(cx, cz, a0):
        for i in range(16): a = a0 + math.pi / 2 * i / 16; out.append((cx + math.cos(a) * AR, cz + math.sin(a) * AR, math.cos(a), math.sin(a), 0))
    h = math.pi / 2; side(-hx, -AZ, hx, -AZ, 0, -1, 4); cor(hx, -hz, -h); side(AX, -hz, AX, hz, 1, 0, 3); cor(hx, hz, 0); side(hx, AZ, -hx, AZ, 0, 1, 4); cor(-hx, hz, h); side(-AX, hz, -AX, -hz, -1, 0, 3); cor(-hx, -hz, math.pi); out.append(out[0]); return np.array(out)
Pt = path(); at = lambda p, d, y: (p[0] + p[2] * d, -(p[1] + p[3] * d), y)
class Acc:
    def __init__(s): s.V, s.F = [], []
    def band(s, o0, y0, o1, y1, only=None):
        for i in range(1, len(Pt)):
            q, a = Pt[i - 1], Pt[i]
            if (only == 'aisle' and not q[4]) or (only == 'seat' and q[4]): continue
            k = len(s.V); s.V += [at(q, o0, y0), at(a, o0, y0), at(a, o1, y1), at(q, o1, y1)]; s.F.append((k, k + 1, k + 2, k + 3))
    def done(s, n, m): return mesh(n, s.V, s.F, m)
def emit(n, c, e):
    def b(N, L): x = N.new('ShaderNodeEmission'); x.inputs[0].default_value = (*c, 1); x.inputs[1].default_value = e; return x.outputs[0]
    return material(n, b, False)
_pl = plain; plain = lambda *a, **k: _pl(*a, **k)
HL = 1e9
con, dark, steel, rail = plain('con', (.20, .205, .215), .85, 0, .35, 1.3), plain('dark', (.045, .05, .06), .8, 0, .3, .8), plain('steel', (.10, .11, .125), .5, .6), plain('rail', (.45, .46, .48), .3, 1.0)
A, D, E = Acc(), Acc(), Acc(); SP = []   # 座位：x, y(-z), 高, 面向
A.band(0, 0, 0, 1.0); A.band(0, 1.02, .5, 1.02); A.band(.5, 1.02, .5, .9)
def seats(d, y):
    run = []
    def flush():
        if len(run) < 2: return
        P = np.array([at(p, d, y) for p in run]); N_ = np.array([[p[2], -p[3]] for p in run]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, :2], axis=0), axis=1))]); n = int(L[-1] / .54); pad = (L[-1] - n * .54) / 2
        for k in range(n): t = pad + (k + .5) * .54; SP.append([np.interp(t, L, P[:, 0]), np.interp(t, L, P[:, 1]), y, math.atan2(np.interp(t, L, N_[:, 1]), np.interp(t, L, N_[:, 0]))])
    for i, p in enumerate(Pt):
        run.append(p)
        if p[4] or (i and Pt[i - 1][4]):
            if p[4]: flush(); run = []
            else: run = [p]
    flush()
def tier(o0, y0, n, dep, rise):
    for k in range(n):
        a, y = o0 + dep * k, y0 + rise * k; A.band(a, y, a + dep, y); A.band(a + dep, y, a + dep, y + rise); seats(a + .55, y)
        A.band(a + dep * .5, y + rise * .5, a + dep, y + rise * .5, 'aisle'); A.band(a + dep * .5, y, a + dep * .5, y + rise * .5, 'aisle'); E.band(a + dep - .02, y + .03, a + dep - .02, y + .06, 'aisle')
    return o0 + dep * n, y0 + rise * n
o1, y1 = tier(.5, .9, 10, .85, .42); D.band(o1 + 2.4, y1, o1 + 2.4, 6.1); A.band(o1, y1, o1 + 2.4, y1); oF = o1 - .9; D.band(o1 + 2.4, 6.1, oF, 6.1); D.band(oF, 6.1, oF, 6.95); o2, y2 = tier(oF + .15, 6.6, 12, .85, .56); D.band(o2, y2, o2, 21)
A.done('con', con); D.done('dark', dark); E.done('steps', emit('st', (1, .8, .5), .6))
# 欄杆：一樓、二樓最前面；走道旁邊
BX = Boxes(); G = Acc(); G.band(oF + .05, 6.95, oF + .05, 7.55)
for i in range(1, len(Pt)):
    for d, y, h in ((.12, 1.02, .55), (oF + .05, 6.95, .75)):
        a, b = at(Pt[i - 1], d, y + h), at(Pt[i], d, y + h); L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L > .01: BX.add(rail, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, y + h, L + .02, .05, .05, 0) if abs(a[1] - b[1]) < .01 else BX.add(rail, 0, 0, y + h, L + .02, .05, .05, math.atan2(b[1] - a[1], b[0] - a[0]), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)); i % 3 == 0 and BX.add(rail, a[0], a[1], y, .05, .05, h, 0)
def glass(N, L): p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value = (.5, .6, .65, 1); p.inputs['Roughness'].default_value = .08; p.inputs['Alpha'].default_value = .16; return p.outputs[0]
G.done('glass', material('glass', glass, False))
# 一樓後面的走廊：亮著的門、販賣部的光
dr, ex = emit('door', (1, .72, .42), .10), emit('exit', (.05, .9, .35), .35)
for i, p in enumerate(Pt):
    if False: x, y, z = at(p, o1 + 2.3, y1); t = math.atan2(-p[3], p[2]) + math.pi / 2; BX.add(dr, 0, 0, z, 1.9, .08, 2.15 if y1 + 2.15 < 6 else 5.9 - y1, t, (x, y)); BX.add(ex, 0, -.1, min(5.85, z + 2.0) - .25, .5, .06, .16, t, at(p, oF + .1, 0)[:2])
# 屋頂：波浪板、大鋼樑、風管、檢修走道
rf = plain('roof', (.055, .06, .07), .7, .2, .3, .3)
for i in range(-46, 47): BX.add(rf, i * .9, 0, 20.4 + .16 * (i % 2), .92, 76, .1, 0)
for z in range(-30, 31, 6): BX.add(steel, 0, z, 19.6, 84, .28, .7, 0); [BX.add(steel, x, z, 19.0, .09, .09, .7, 0) for x in range(-40, 41, 2)]; BX.add(steel, 0, z, 18.9, 84, .16, .14, 0)
for x in range(-36, 37, 12): BX.add(steel, x, 0, 19.2, .3, 70, .9, 0)
duct = plain('duct', (.32, .33, .35), .35, .8, .15, .5)
for z in (-12.6, 12.6): BX.add(duct, 0, z, 17.9, 60, 1.0, .9, 0); [BX.add(steel, x, z, 17.8, .08, 1.12, 1.1, 0) for x in range(-30, 31, 3)]; [BX.add(steel, x, z * .82, 17.65, .6, .5, .22, 0) for x in range(-27, 28, 6)]
BX.done()
# 觀眾：圓滑的身體坐著，衣服、頭髮、姿勢都不一樣；椅子
def caps(V, F, C, p, q, r0, r1, c, n=10):
    p, q = np.array(p, float), np.array(q, float); d = q - p; L = np.linalg.norm(d); d /= L; e = np.cross(d, [.3, .9, .2]); e /= np.linalg.norm(e); f = np.cross(d, e); prof = [(-r0 * .98, .2), (-r0 * .7, .72), (0, 1), (L * .33, 1), (L * .66, 1), (L, 1), (L + r1 * .7, .72), (L + r1 * .98, .2)]; k = len(V)
    for h, s in prof:
        t = min(1, max(0, h / L)); r = (r0 + (r1 - r0) * t) * s
        for i in range(n): a = i / n * 6.283; V.append(p + d * h + (e * math.cos(a) + f * math.sin(a)) * r); C.append(c)
    for j in range(len(prof) - 1):
        for i in range(n): F.append((k + j * n + i, k + j * n + (i + 1) % n, k + (j + 1) * n + (i + 1) % n, k + (j + 1) * n + i))
def person(s, mat):   # 面向 -x（球場），坐著；座面高 .43
    r = np.random.default_rng(900 + s); V, F, C = [], [], []; sk = [(.62, .42, .30), (.55, .36, .25), (.42, .26, .17), (.70, .50, .38)][r.integers(4)]; sh = [(.55, .10, .06), (.05, .30, .28), (.60, .60, .58), (.05, .07, .16), (.25, .26, .28), (.62, .42, .08), (.10, .18, .42), (.35, .06, .12), (.75, .73, .70), (.08, .08, .09)][s % 10]; pt = [(.04, .05, .09), (.12, .12, .13), (.18, .14, .09), (.05, .06, .12)][r.integers(4)]; hr = [(.02, .016, .012), (.05, .03, .018), (.10, .06, .03), (.012, .012, .014)][r.integers(4)]; ln = r.uniform(-.05, .16); w = r.uniform(.92, 1.08); z = .47
    caps(V, F, C, (0, 0, z + .08), (-ln, 0, z + .42), .15 * w, .165 * w, sh); caps(V, F, C, (-ln, -.12 * w, z + .46), (-ln, .12 * w, z + .46), .075, .075, sh); hd = (-ln * 1.5 - .01, r.uniform(-.03, .03), z + .70); caps(V, F, C, (-ln * 1.1, 0, z + .5), hd, .05, .05, sk); caps(V, F, C, (hd[0], hd[1], hd[2] - .035), (hd[0], hd[1], hd[2] + .035), .088, .098, sk)
    caps(V, F, C, (hd[0] + .028, hd[1], hd[2] + .01), (hd[0] + .012, hd[1], hd[2] + .062), .098, .1, hr); r.random() < .4 and caps(V, F, C, (hd[0] + .06, hd[1], hd[2]), (hd[0] + .09, hd[1], hd[2] - .19), .085, .06, hr)
    for q in (-1, 1): kn = (-.44, q * r.uniform(.09, .17), z + .05); caps(V, F, C, (-.02, q * .09, z + .05), kn, .085, .065, pt); caps(V, F, C, kn, (-.42 + r.uniform(-.06, .1), kn[1], .1), .06, .045, pt); caps(V, F, C, (-.40, kn[1], .06), (-.55, kn[1], .05), .045, .04, (.5, .5, .5) if r.random() < .4 else (.05, .05, .05))
    m = r.random()
    for q in (-1, 1):
        so = np.array([-ln, q * .2 * w, z + .45])
        if m < .16 or (m < .3 and q > 0): el = so + [-.06, q * .08, .22]; ha = el + [-.05, -q * .05, .26]   # 舉手
        elif m < .55: el = so + [-.10, q * .03, -.24]; ha = np.array([-.34 - ln, q * .035, z + .27])   # 鼓掌
        else: el = so + [-.06, q * .05, -.26]; ha = np.array([-.33, q * .1, z + .15])
        caps(V, F, C, so, el, .052, .045, sh); caps(V, F, C, el, ha, .042, .034, sk if r.random() < .75 else sh); caps(V, F, C, ha, ha + (ha - el) * .18, .036, .03, sk)
    return mesh(f'p{s}', V, F, mat, col=np.array(C), smooth=True)
def cloth(N, L): v = N.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = .62; h.inputs['Value'].default_value = .8; L.new(v.outputs[0], h.inputs['Color']); p = N.new('ShaderNodeBsdfPrincipled'); p.inputs['Roughness'].default_value = .8; L.new(h.outputs[0], p.inputs['Base Color']); return p.outputs[0]
cm = material('cloth', cloth, False); SP = np.array(SP); n = len(SP); print('座位', n); pk = R.integers(0, 24, n); full = R.random(n) < .90
sb = plain('seat', (.02, .06, .20), .45); SV = Boxes(); SV.add(sb, 0, 0, .40, .40, .46, .05, 0); SV.add(sb, .22, 0, .46, .05, .46, .42, 0); SV.add(steel, .05, 0, 0, .06, .4, .4, 0); SV.done(); seat = [o for o in S.objects if o.name.startswith('box')][-2:]; seat = join(seat[0], seat[1])
def put(nm, o, P): scatter(nm, o, P[:, :3], P[:, 3], np.ones(len(P)))
put('SE', seat, SP)
for i in range(24):
    k = (pk == i) & full
    if k.any(): Q = SP[k].copy(); Q[:, 3] += R.normal(0, .12, k.sum()); put(f'PP{i}', person(i, cm), Q)
# 地板（只拿來反光）、燈、場邊看板的光
q = mesh('fl', [(-22, -17, 0), (22, -17, 0), (22, 17, 0), (-22, 17, 0)], [(0, 1, 2, 3)], plain('fl', (.20, .16, .14), .5)); q2 = mesh('ct', [(-9, -4.5, .01), (9, -4.5, .01), (9, 4.5, .01), (-9, 4.5, .01)], [(0, 1, 2, 3)], plain('ct', (.42, .13, .06), .45))
LD = Acc(); LD.band(-.01, .05, -.01, 1.0); LD.done('led', emit('led', (.20, .32, .42), .55)); L2 = Acc(); L2.band(oF - .01, 6.12, oF - .01, 6.93); _o = L2.done('led2', emit('led2', (.12, .2, .5), .25)); _o.visible_camera = False   # 二樓燈帶遊戲自己畫，這裡只留它的光
from mathutils import Vector
for z in (-9.6, 9.6):
    for i in range(13):
        l = bpy.data.lights.new('s', 'SPOT'); l.energy = 1500; l.color = (1, .96, .88); l.spot_size = 1.0; l.spot_blend = .8; l.shadow_soft_size = .3; o = bpy.data.objects.new('s', l); S.collection.objects.link(o); o.location = (-15 + 30 * i / 12, z, 15.1); tx = o.location.x * .55; o.rotation_euler = (o.location - Vector((tx, z * .2, 0))).to_track_quat('Z', 'Y').to_euler()
fr = bpy.data.lights.new('f', 'AREA'); fr.shape = 'RECTANGLE'; fr.size = 30; fr.size_y = 18; fr.energy = 520; fr.color = (1, .95, .88); o = bpy.data.objects.new('f', fr); S.collection.objects.link(o); o.location = (0, 0, 13); o.visible_camera = False   # 場上大片燈光的餘光：四邊一樣多，前排亮、越後面越暗
up = bpy.data.lights.new('u', 'AREA'); up.energy = 260; up.color = (.55, .7, 1); up.size = 50; o = bpy.data.objects.new('u', up); S.collection.objects.link(o); o.location = (0, 0, 17.4); o.visible_camera = False   # 屋頂下一點點微光，看台上層不會死黑
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.01, .014, .025, 1)
setup(int(8192 * K), int(4096 * K)); S.cycles.max_bounces = 5; S.cycles.diffuse_bounces = 3; S.render.use_border = True; S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_max_x = 0, 1; S.render.border_min_y, S.render.border_max_y = (90 + EL0) / 180, (90 + EL1) / 180; render('arena')
a = load('arena'); H, W = a.shape[:2]
lum = a[..., :3] @ np.array([.21, .72, .07]); rows = lambda e0, e1: lum[int(H * (e0 - EL0) / (EL1 - EL0)):int(H * (e1 - EL0) / (EL1 - EL0))]
for nm, e in (('一樓', (-3, 5)), ('二樓', (12, 20)), ('屋頂', (30, 50))): q = rows(*e); print(nm, '左右前後', [round(float(q[:, int(W * k / 8) - W // 40:int(W * k / 8) + W // 40].mean()), 4) for k in (1, 2, 3, 4, 5, 6, 7)])
k_ = .017 / max(1e-6, float(rows(-3, 5).mean())); a[..., :3] *= k_; print('亮度乘', round(k_, 2)); print(W, H, '平均', a[..., :3].mean((0, 1))); S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = 0.0; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGB'; S.render.image_settings.color_depth = '8'
im = bpy.data.images.new('p', W, H, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; px = np.ones((H, W, 4), np.float32); px[..., :3] = a[..., :3]; im.pixels.foreach_set(px.ravel()); im.save_render(os.path.join(OUT, 'arena.png'), scene=S); print('總共', round(time.time() - T0, 1))

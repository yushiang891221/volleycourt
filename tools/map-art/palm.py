# 椰子樹的葉子（兩種：青的、有點老的）：-P palm.py -- <倍率> <取樣>　從正上方拍一片真的羽狀葉（中間一根葉軸、兩邊各七十幾片細長小葉），存成去背圖
import sys, os
_a = sys.argv[sys.argv.index('--') + 1:]; sys.argv = sys.argv[:sys.argv.index('--') + 1] + ['palm'] + _a
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pano.py'), encoding='utf-8').read().split("if MODE == 'rice'")[0]; exec(src)
SUN = np.array([-.35, .30, .88]); W, L_ = 1.36, 4.08
def frond(x0, seed, dry, mt, mr):
    r = np.random.default_rng(seed); V, F, C = [], [], []; n = 74
    for i in range(n):
        t = (i + .5) / n; y = .22 + t * 3.62
        for s in (-1, 1):
            if r.random() < .03 + dry * .05: continue
            ln = .70 * min(1, (t * 5.5) ** .6 + .25) * (1 - max(0, t - .45) ** 1.6 * 1.55) * r.uniform(.9, 1.08); a = math.radians(66 - 36 * t + r.normal(0, 4)); tw = r.normal(0, .25); w = .024 * r.uniform(.85, 1.15) * (1 - .35 * t); bend = r.uniform(.15, .5); p = np.array([x0 + s * .012, y, 0.0]); k0 = len(V); m = 7
            base = np.array([.10, .185, .024]) * r.uniform(.72, 1.25); base = base * (1 - dry * .5) + np.array([.24, .20, .05]) * dry * .5 * r.uniform(.6, 1.3)
            for j in range(m + 1):
                u = j / m; aa = a - bend * u * .8; d = np.array([s * math.sin(aa), math.cos(aa), 0]); q = np.array([-d[1], d[0], 0]); ww = w * (math.sin(math.pi * min(1, u * .82 + .18)) ** .7 if u < .98 else .06); z = .05 + .10 * u - .42 * u * u * ln
                c = base * (1 - .1 * u) + (np.array([.26, .19, .07]) * max(0, u - (.93 - dry * .25)) * 5 if u > .9 - dry * .25 else 0)
                V += [p + q * ww + [0, 0, z - ww * (.6 + tw)], p + [0, 0, z], p - q * ww + [0, 0, z - ww * (.6 - tw)]]; C += [c * 1.0, c * 1.5, c * 1.0]; p = p + d * ln / m
            for j in range(m): b = k0 + j * 3; F += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
    mesh('leaf', V, F, mt, col=np.array(C), smooth=True)
    V, F = [], []
    for j in range(25):
        t = j / 24; w = .030 * (1 - t) + .004; V += [(x0 - w, t * 3.9, .05), (x0, t * 3.9, .05 + w * 1.4), (x0 + w, t * 3.9, .05)]
        if j: b = j * 3; F += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
    mesh('rib', V, F, mr, smooth=True)
mt = leafmat('pl', (1, 1, 1), (1, 1, 1), .35, .45, True); mr = plain('rib', (.30, .31, .07), .5)
frond(-W / 2, 3, 0, mt, mr); frond(W / 2, 8, .55, mt, mr)
setup(int(1024 * K), int(1536 * K), True); world(.2); c = S.camera; c.data.type = 'ORTHO'; c.data.ortho_scale = L_; c.location = (0, L_ / 2 - .06, 9); c.rotation_euler = (0, 0, 0); render('palm')
a = load('palm')[::-1]; np.save(os.path.join(OUT, 'palm.npy'), a); print(a.shape, '蓋住', round(float((a[..., 3] > .5).mean()), 3), '總共', round(time.time() - T0, 1))

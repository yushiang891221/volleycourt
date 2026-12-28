# 練球室的光先算好（2026-12-28 樣板一球）：窗戶的天光＋太陽從窗戶照進來＋牆和地板互相反光＋角落、屋樑下變暗 → 一張 512×256 的小圖
#   用法：python tools/bake-gym-light.py 輸出.png　　需要 numpy、Pillow。改了球館大小、窗戶要重算（數字照 HALL_FIXED 和 03-venue-build.js 的 buildBuilding）
#   紅＝整體多亮（乘上去；球場中間＝1）　綠＝太陽照到多少（加上去）　藍＝牆面不均勻（乘上去，0.5＝不變）
#   位置：左上 256×204 地板、右上 256×204 屋頂、下面 512×48 四面牆攤開（z-、x+、z+、x- 照順序，共 122 公尺）
import sys, numpy as np
from PIL import Image
L, W, EAVE, RISE = 34.0, 27.0, 10.0, 13.5 * 0.18
HX, HZ = L / 2, W / 2
SUN = np.array([24.0, 0, 32.0]); SUN = SUN / np.hypot(SUN[0], SUN[2]); SLOPE = 1.2   # 方向跟人的影子一樣（sun 24,60,32）；窗戶的光放斜一點，光斑才照得進來（仍在邊線外）
roofy = lambda z: EAVE + RISE * (1 - np.abs(z) / HZ)
# 窗戶：每面牆一跨一扇，寬 3.6、高 1.6、底 6.4（入口那扇沒有）
WIN = []
for (ln, fx) in ((L, lambda t: (t - HX, -HZ, 0, 1)), (W, lambda t: (HX, t - HZ, -1, 0)), (L, lambda t: (HX - t, HZ, 0, -1)), (W, lambda t: (-HX, HZ - t, 1, 0))):
    n = int(ln / 6 + 0.5)
    for i in range(n):
        x, z, nx, nz = fx(ln * (i + 0.5) / n)
        if nz == -1 and abs(x + 7) < 3.5: continue
        WIN.append((x, z, nx, nz))
def winlight(P, N):   # 每一點看得到多少窗戶（天光）
    out = np.zeros(len(P))
    for x, z, nx, nz in WIN:
        for a in (-1.35, -0.45, 0.45, 1.35):
            for h in (6.8, 7.6):
                D = np.array([x + a * abs(nz), h, z + a * abs(nx)]) - P; r2 = (D * D).sum(1) + 0.05; r = np.sqrt(r2)
                out += np.clip((D * N).sum(1) / r, 0, 1) * np.clip(-(D[:, 0] * nx + D[:, 2] * nz) / r, 0, 1) / r2 * 0.72
    return out / np.pi
def sunlight(P, N, soft=0.05):   # 沿著太陽方向往回走，從窗戶出去的才照得到；邊緣柔一點（牆在圖裡一格 24 公分，要更柔才不會有鋸齒）
    d = np.array([SUN[0], 1 / SLOPE, SUN[2]]); d /= np.linalg.norm(d); out = np.zeros(len(P))
    for x, z, nx, nz in WIN:
        if d[0] * nx + d[2] * nz >= 0: continue
        den = d[0] * nx + d[2] * nz; t = ((x - P[:, 0]) * nx + (z - P[:, 2]) * nz) / den; Q = P + d * np.maximum(t, 0)[:, None]
        a = (Q[:, 0] - x) * abs(nz) + (Q[:, 2] - z) * abs(nx); h = Q[:, 1]; s = soft + 0.012 * np.maximum(t, 0)
        e = lambda v: np.clip(0.5 + v / (2 * s), 0, 1)
        out = np.maximum(out, (t > 0.02) * e(1.8 - np.abs(a)) * e(np.abs(a) - 0.06) * e(h - 6.4) * e(8.0 - h))
    return out * np.clip((N * d).sum(1), 0, 1)
def grid(n, m): return np.meshgrid((np.arange(n) + 0.5) / n, (np.arange(m) + 0.5) / m)
nr = np.array([0, -1.0, 0])
def floorP(n, m): u, v = grid(n, m); P = np.stack([u.ravel() * L - HX, 0 * u.ravel(), v.ravel() * W - HZ], 1); return P, np.tile([0, 1.0, 0], (len(P), 1))
def roofP(n, m):
    u, v = grid(n, m); z = v.ravel() * W - HZ; P = np.stack([u.ravel() * L - HX, roofy(z), z], 1); N = np.stack([0 * z, -np.ones_like(z), -np.sign(z) * RISE / HZ], 1); return P, N / np.linalg.norm(N, axis=1)[:, None]
def wallP(n, m):   # 四面牆攤開
    u, v = grid(n, m); s = u.ravel() * 122; h = (1 - v.ravel()) * EAVE; P = np.zeros((len(s), 3)); N = np.zeros_like(P); P[:, 1] = h
    for a, b, f, nn in ((0, 34, lambda q: (q - HX, 0 * q - HZ), (0, 1)), (34, 61, lambda q: (0 * q + HX, q - 34 - HZ), (-1, 0)), (61, 95, lambda q: (q - 61 - HX, 0 * q + HZ), (0, -1)), (95, 122.1, lambda q: (0 * q - HX, q - 95 - HZ), (1, 0))):
        k = (s >= a) & (s < b); P[k, 0], P[k, 2] = f(s[k]); N[k, 0], N[k, 2] = nn
    return P, N
# 粗的一公尺一塊先算反光（三次），再用它們照細的
cf, cr, cw = floorP(34, 27), roofP(34, 27), wallP(122, 10); CP = np.concatenate([cf[0], cr[0], cw[0]]); CN = np.concatenate([cf[1], cr[1], cw[1]])
CR = np.concatenate([np.full(918, 0.42), np.full(918, 0.3), np.full(1220, 0.62)])
def gather(P, N, B):
    out = np.zeros(len(P), np.float64)
    for i in range(0, len(P), 2000):
        D = CP[None] - P[i:i + 2000, None]; r2 = (D * D).sum(2) + 0.35; c1 = np.clip((D * N[i:i + 2000, None]).sum(2), 0, None); c2 = np.clip(-(D * CN[None]).sum(2), 0, None)
        out[i:i + 2000] = (c1 * c2 / (r2 * r2) @ B) / np.pi
    return out
SK, SU = 5.0, 1.6
E0 = winlight(CP, CN) * SK + sunlight(CP, CN) * SU; B = E0 * CR
for _ in range(3): B = (E0 + gather(CP, CN, B)) * CR
def shade(P, N): return winlight(P, N) * SK + gather(P, N, B)
def edge(d, r, k): return 1 - k * np.exp(-np.maximum(d, 0) / r)   # 兩個面交接的地方變暗
F, R, Q = floorP(256, 204), roofP(256, 204), wallP(512, 48)
f, r, w = shade(*F), shade(*R), shade(*Q)
P = F[0]; f *= edge(HX - np.abs(P[:, 0]), 1.4, 0.5) * edge(HZ - np.abs(P[:, 2]), 1.4, 0.5)
mid = f.reshape(204, 256)[68:136, 60:196].mean(); amb = 0.06   # 場上中間＝1；留一點底光，角落不會死黑
tone = lambda v, k=1.0: np.clip(amb + (1 - amb) * (v / mid) ** 1.35 * k, 0, 1.6)
P = R[0]; beams = np.min(np.abs(P[:, 0][:, None] - np.linspace(-HX + 0.25, HX - 0.25, 7)[None]), 1)
r = tone(r) * 0.6 * edge(beams, 0.35, 0.3) * edge(HX - np.abs(P[:, 0]), 0.8, 0.3) * edge(HZ - np.abs(P[:, 2]), 0.7, 0.4)
P = Q[0]; onz = np.abs(Q[1][:, 2]) > 0.5; corner = np.where(onz, HX - np.abs(P[:, 0]), HZ - np.abs(P[:, 2]))
w = tone(w) * (0.62 + 0.42 * np.clip(P[:, 1] / 5.0, 0, 1)) * edge(corner, 1.4, 0.42) * edge(P[:, 1], 0.5, 0.35) * edge(EAVE - P[:, 1], 1.0, 0.5)
f = tone(f)
# 牆面不均勻：大片的淡淡色差＋靠近地板稍微髒一點
rng = np.random.default_rng(12)
def noise(n, m, cx, cy):
    g = rng.random((cy + 1, cx + 1)); g[:, -1] = g[:, 0]; return np.asarray(Image.fromarray((g * 255).astype('uint8')).resize((n, m), Image.BICUBIC), float) / 255 - 0.5
nw = (noise(512, 48, 120, 9) * 0.5 + noise(512, 48, 44, 5) * 0.5).ravel() * 0.2 - 0.09 * np.exp(-P[:, 1] / 0.7) * (0.6 + noise(512, 48, 160, 6).ravel())
A = np.zeros((256, 512, 3)); A[:, :, 2] = 0.5
put = lambda y, x, a, h, wd, c: A.__setitem__((slice(y, y + h), slice(x, x + wd), c), a.reshape(h, wd))
put(0, 0, f / 1.6, 204, 256, 0); put(0, 256, r / 1.6, 204, 256, 0); put(204, 0, w / 1.6, 48, 512, 0)
put(0, 0, sunlight(*F), 204, 256, 1); put(204, 0, sunlight(*Q, 0.26), 48, 512, 1); put(204, 0, 0.5 + nw, 48, 512, 2); A[252:] = A[251]
im = np.clip(A * 255 + rng.random(A.shape) * 0.999, 0, 255).astype('uint8')   # 加一點點雜訊，漸層不會一條一條
Image.fromarray(im).save(sys.argv[1]); print('窗', len(WIN), '地板 %.2f～%.2f' % (f.min(), f.max()), '牆 %.2f～%.2f' % (w.min(), w.max()), '屋頂 %.2f～%.2f' % (r.min(), r.max()), '場上最暗 %.2f 最亮 %.2f' % (f.reshape(204, 256)[68:136, 60:196].min(), f.reshape(204, 256)[68:136, 60:196].max()), '場上太陽', sunlight(*F).reshape(204, 256)[68:136, 60:196].max())

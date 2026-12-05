"""排球貼圖：18 片比賽球（黃＋寶藍）的顏色圖、法線圖、粗糙度圖，不印任何字樣或商標。材質在 js/ball-look.js。

結構（四面體旋轉對稱）：
- 4 個藍色 Y 字會合點，由 6 條細長 S 形藍片連起來
- 圍出 4 大塊黃色，每塊中間用 Y 字接縫分成 3 片（共 12 片）→ 6＋12＝18 片
形狀：RHO、接縫走向都是從 5 個角度的參考照片擬合出來的（藍黃分界誤判 0.5～1.0%）。

用法：python art/ball_texture.py   → 輸出 assets/img/ball/ball_color.jpg、ball_normal.webp、ball_rough.jpg
產生後把 js/ball-look.js 的 TEX_VER 加 1，瀏覽器才會抓新的貼圖
"""
import os
import numpy as np
from PIL import Image

W, H = 2048, 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ball')
os.makedirs(OUT, exist_ok=True)
YELLOW = np.array([255, 178, 0], float)
BLUE = np.array([6, 24, 122], float)
N_DIMPLE, DIMPLE_R, DIMPLE_D = 6300, 0.0105, 0.0017     # 間距約 0.048 個球半徑；點小而疏
SAME_W, SAME_D, SAME_AO = 0.022, 0.0100, 0.14           # 同色片之間：V 形凹縫（兩側圓肩往縫底收），壓暗維持同色
EDGE_W, EDGE_D, EDGE_AO = 0.020, 0.0090, 0.20           # 藍黃交界：一樣是 V 形，不描黑線
PUFF_W, PUFF_D = 0.085, 0.0085                          # 每片往中間微微鼓起
TIP, TIP_R = 0.965, 58.6                                # 黃色尖角：在一圈（120 度）中的位置、離黃色中心幾度
# 黃色區邊界離黃色中心幾度（120 度分 60 格，照片擬合值）
RHO = [57.9, 57.9, 57.3, 57.3, 57.3, 56.7, 56.1, 56.1, 55.6, 55.0, 54.4, 53.9, 52.7, 52.7, 51.6, 51.0, 50.4, 49.3, 48.7, 48.1,
       47.0, 45.8, 45.3, 44.1, 43.5, 42.4, 41.8, 40.7, 40.1, 40.1, 39.0, 39.0, 38.4, 38.4, 37.8, 37.8, 37.8, 37.8, 37.8, 37.8,
       38.4, 38.4, 39.0, 39.0, 39.5, 40.1, 40.7, 41.8, 42.4, 43.5, 44.7, 45.3, 47.6, 48.7, 51.0, 53.3, 55.6, 57.9, 58.4, 57.9]

th, ph = np.meshgrid((np.arange(H) + 0.5) / H * np.pi, (np.arange(W) + 0.5) / W * 2 * np.pi, indexing='ij')
st = np.sin(th)
P = np.stack([-np.cos(ph) * st, np.cos(th), np.sin(ph) * st], -1)      # 跟 three.js SphereGeometry 的 UV 一致

BV = np.array([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) / 3 ** .5      # 藍色會合點
YV = -BV                                                                          # 黃色中心
E1 = np.array([BV[(i + 1) % 4] - v * (BV[(i + 1) % 4] @ v) for i, v in enumerate(YV)])
E1 /= np.linalg.norm(E1, axis=1, keepdims=True)
E2 = np.cross(YV, E1)

# 邊界曲線：從尖角到下一個尖角，用平滑多項式；兩端固定在同一個高度
k = ((np.arange(60) + 0.5) / 60 - TIP) % 1
keep = (k > 0.015) & (k < 0.985)
u = 2 * k[keep] - 1
A = np.stack([(1 - u * u) * u ** n for n in range(8)], 1)
coef = np.linalg.lstsq(A, np.array(RHO)[keep] - TIP_R, rcond=None)[0]


def rho(f):
    a = 2 * ((f - TIP) % 1) - 1
    return np.radians(TIP_R + sum(c * (1 - a * a) * a ** n for n, c in enumerate(coef)))


def at(i, f, r):
    """第 i 個黃色中心的極座標（f＝幾個 120 度、r＝弧度）→ 球面上的點"""
    a = f * 2 * np.pi / 3
    return np.cos(r)[:, None] * YV[i] + np.sin(r)[:, None] * (np.cos(a)[:, None] * E1[i] + np.sin(a)[:, None] * E2[i])


def stamp(points, reach):
    """每個像素離最近一個點多遠（只算 reach 以內）"""
    out = np.full((H, W), 9.0)
    rp = int(reach / np.pi * H) + 2
    for X, Y, Z in points:
        t0 = np.arccos(np.clip(Y, -1, 1))
        row = int(t0 / np.pi * H)
        rows = np.arange(max(0, row - rp), min(H, row + rp + 1))
        s = np.sin(t0) - reach
        half = W // 2 if s <= 0.02 else min(W // 2, int(reach / s / (2 * np.pi) * W * 1.1) + 2)
        c = int(np.arctan2(Z, -X) / (2 * np.pi) * W)
        cols = np.arange(W) if half >= W // 2 else np.arange(c - half, c + half + 1) % W
        ix = np.ix_(rows, cols)
        out[ix] = np.minimum(out[ix], np.linalg.norm(P[ix] - (X, Y, Z), axis=-1))
    return out


edge_pts, same_pts = [], []
fs = np.linspace(TIP, TIP + 1, 420, endpoint=False)
ry = np.radians(np.linspace(0, 40, 170))
rb = np.radians(np.linspace(TIP_R, 70.53, 60))
fy = np.interp(np.degrees(ry), [0, 13, 25, 36.5, 40], [0.655, 0.643, 0.607, 0.553, 0.535])      # 黃色 Y 字縫（微彎）
fy = np.convolve(np.pad(fy, 12, 'edge'), np.ones(25) / 25, 'valid')
fb = np.interp(np.degrees(rb), [TIP_R, 63, 65.5, 70.53], [TIP, 0.987, 0.992, 1.0])              # 藍色 Y 字縫
for i in range(4):
    for j in range(3):
        edge_pts.append(at(i, fs + j, rho(fs)))
        ok = ry <= rho(fy)
        same_pts.append(at(i, fy[ok] + j, ry[ok]))
        same_pts.append(at(i, fb + j, rb))
d_edge = stamp(np.concatenate(edge_pts), 0.14)
d_same = stamp(np.concatenate(same_pts), 0.14)

dots = P @ YV.T
idx = dots.argmax(-1)
r = np.arccos(np.clip(dots.max(-1), -1, 1))
f = np.mod(np.arctan2((P * E2[idx]).sum(-1), (P * E1[idx]).sum(-1)), 2 * np.pi / 3) / (2 * np.pi / 3)
blue = r > rho(f)

# ---- 凹點（球面上平均分布）
i = np.arange(N_DIMPLE) + 0.5
py = 1 - 2 * i / N_DIMPLE
pr = np.sqrt(1 - py * py)
pa = i * np.pi * (3 - 5 ** .5)
dd = stamp(np.stack([np.cos(pa) * pr, py, np.sin(pa) * pr], -1), 0.02)
t = np.clip(1 - (dd / DIMPLE_R) ** 2, 0, 1)
near = np.minimum(d_edge, d_same)
dimple = t * t * (3 - 2 * t) * np.clip((near - 0.018) / 0.012, 0, 1)

# ---- 高度 → 法線
g_same, g_edge = np.exp(-d_same / SAME_W), np.exp(-d_edge / EDGE_W)      # 越靠近縫越陡，縫底是一條細摺痕
crease = np.exp(-(near / 0.006) ** 2)
puff = 1 - np.exp(-(near / PUFF_W) ** 2)
height = PUFF_D * puff - np.maximum(SAME_D * g_same, EDGE_D * g_edge) - DIMPLE_D * dimple
du, dv = 2 * np.pi / W * np.maximum(st, 0.02), np.pi / H
hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * du)
hy = (np.vstack([height[:1], height[:-1]]) - np.vstack([height[1:], height[-1:]])) / (2 * dv)
n = np.stack([-hx, -hy, np.ones_like(hx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)

# ---- 顏色、粗糙度
m = np.clip(np.where(blue, d_edge, -d_edge) / 0.004 + 0.5, 0, 1)[..., None]
shade = (1 - np.maximum(SAME_AO * g_same, EDGE_AO * g_edge)) * (1 - 0.09 * crease) * (1 - 0.08 * dimple)
col = (YELLOW * (1 - m) + BLUE * m) * shade[..., None]
rough = 0.42 + 0.08 * dimple + 0.30 * crease      # 圓肩保持原本的亮度才有反光，只有縫底變霧

Image.fromarray(col.clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_color.jpg'), quality=92, subsampling=0)
Image.fromarray(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_normal.webp'), lossless=True, method=6)   # 12-05：無損 WebP，比 PNG 小、畫質完全一樣
Image.fromarray((rough.clip(0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_rough.jpg'), quality=90)
w = st / st.sum()
print('藍色佔 %.1f%%，凹點佔 %.1f%%，邊界擬合最大誤差 %.1f 度' % (
    (blue * w).sum() * 100, ((dd < DIMPLE_R) * w).sum() * 100, np.abs(A @ coef + TIP_R - np.array(RHO)[keep]).max()))

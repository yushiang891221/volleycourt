"""第二款球「紅白藍 18 片」：顏色圖、法線圖、粗糙度圖。不印任何字樣或商標。材質在 js/ball-look.js。

結構（傳統 18 片球）：
- 球面像骰子分成 6 面，每面 3 條平行長片（6×3＝18 片）
- 相鄰兩面的長片互相垂直：X 面照 Y 切、Y 面照 Z 切、Z 面照 X 切
- 每一面中間那條白色，兩邊一紅一藍
質感是膠面（橡膠球）：表面光滑亮面、沒有小凹點，接縫是淺淺的壓模溝（使用者 12-06：照片那顆是膠面，不是皮面）。

用法：python art/ball_texture_tricolor.py   → 輸出 assets/img/ball/tricolor/ball_color.jpg、ball_normal.webp、ball_rough.jpg
產生後把 js/ball-look.js 的 TEX_VER 加 1
"""
import os
import numpy as np
from PIL import Image

W, H = 2048, 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ball', 'tricolor')
os.makedirs(OUT, exist_ok=True)
RED = np.array([192, 6, 26], float)          # 比照片深：遊戲的 AgX 色調會把紅色洗成粉紅
WHITE = np.array([238, 238, 236], float)
BLUE = np.array([10, 58, 168], float)
STRIP = np.radians(15)                                   # 一面 90 度分三條，分界在 ±15 度
N_DIMPLE, DIMPLE_R, DIMPLE_D = 6300, 0.0105, 0.0       # 膠面：不要凹點（深度 0）
SEAM_W, SEAM_D, SEAM_AO = 0.011, 0.0055, 0.22           # 壓模溝：比皮面球窄、淺
PUFF_W, PUFF_D = 0.06, 0.0035                            # 每片幾乎不鼓（橡膠一體成型）

th, ph = np.meshgrid((np.arange(H) + 0.5) / H * np.pi, (np.arange(W) + 0.5) / W * 2 * np.pi, indexing='ij')
st = np.sin(th)
P = np.stack([-np.cos(ph) * st, np.cos(th), np.sin(ph) * st], -1)      # 跟 three.js SphereGeometry 的 UV 一致

A = np.abs(P)
face = A.argmax(-1)                                      # 0＝X 面、1＝Y 面、2＝Z 面
split = (face + 1) % 3                                   # 這一面照哪個軸切成三條
pi = np.take_along_axis(A, face[..., None], -1)[..., 0]
pj = np.take_along_axis(P, split[..., None], -1)[..., 0]
ang = np.arctan2(pj, pi)                                 # 在這一面裡的角度（-45～45 度）
strip = np.where(ang < -STRIP, 0, np.where(ang > STRIP, 2, 1))
sign = np.take_along_axis(P, face[..., None], -1)[..., 0] > 0

# 顏色：中間白，兩邊紅藍；正反兩面對調，相鄰面不會整片同色
outer_first = np.where(sign ^ (face == 1), 0, 2)         # 哪一條是紅色
col_id = np.where(strip == 1, 1, np.where(strip == outer_first, 0, 2))
PAL = np.stack([RED, WHITE, BLUE])
base = PAL[col_id]

# 離接縫多遠（弧度近似）：面內兩條分界＋骰子的邊
d_strip = np.minimum(np.abs(pj * np.cos(STRIP) - pi * np.sin(STRIP)), np.abs(pj * np.cos(STRIP) + pi * np.sin(STRIP)))
As = np.sort(A, -1)
d_edge = (As[..., 2] - As[..., 1]) / np.sqrt(2)
near = np.minimum(d_strip, d_edge)


def stamp(points, reach):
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


# ---- 凹點
i = np.arange(N_DIMPLE) + 0.5
py = 1 - 2 * i / N_DIMPLE
pr = np.sqrt(1 - py * py)
pa = i * np.pi * (3 - 5 ** .5)
dd = stamp(np.stack([np.cos(pa) * pr, py, np.sin(pa) * pr], -1), 0.02)
t = np.clip(1 - (dd / DIMPLE_R) ** 2, 0, 1)
dimple = (DIMPLE_D > 0) * t * t * (3 - 2 * t) * np.clip((near - 0.018) / 0.012, 0, 1)

# ---- 高度 → 法線
g = np.exp(-near / SEAM_W)
crease = np.exp(-(near / 0.006) ** 2)
puff = 1 - np.exp(-(near / PUFF_W) ** 2)
height = PUFF_D * puff - SEAM_D * g - DIMPLE_D * dimple
du, dv = 2 * np.pi / W * np.maximum(st, 0.02), np.pi / H
hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * du)
hy = (np.vstack([height[:1], height[:-1]]) - np.vstack([height[1:], height[-1:]])) / (2 * dv)
n = np.stack([-hx, -hy, np.ones_like(hx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)

# ---- 顏色、粗糙度（色塊交界稍微柔一點，貼圖縮小時才不會鋸齒）
k = 3
soft = base.copy()
for ax in (0, 1):
    soft = sum(np.roll(soft, s, ax) for s in range(-k, k + 1)) / (2 * k + 1)
blend = np.clip(near / 0.006, 0, 1)[..., None]
col = (soft * (1 - blend) + base * blend)
shade = (1 - SEAM_AO * g) * (1 - 0.10 * crease) * (1 - 0.08 * dimple)
col = col * shade[..., None]
rough = 0.24 + 0.40 * crease      # 亮面（材質再乘 0.8），只有溝底霧

Image.fromarray(col.clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_color.jpg'), quality=92, subsampling=0)
Image.fromarray(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_normal.webp'), lossless=True, method=6)
Image.fromarray((rough.clip(0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, 'ball_rough.jpg'), quality=90)
w = st / st.sum()
print('紅 %.1f%%  白 %.1f%%  藍 %.1f%%' % tuple(((col_id == c) * w).sum() * 100 for c in range(3)))

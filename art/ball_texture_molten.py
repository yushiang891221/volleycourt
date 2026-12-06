"""第三款球「紅綠白 S 形」（Molten 5000 那種風格）：顏色圖、法線圖、粗糙度圖。不印任何字樣或商標。材質在 js/ball-look.js。

結構：跟 ball_texture_tricolor.py 一樣是骰子 6 面 × 3 條＝18 片，但每條分界彎成 S 形（看起來像旋轉的彎片）。
每一面中間那條白色比較寬，兩邊一紅一綠。
表面：PU 軟皮，滿滿的小六角形紋（凸起的六角格＋細溝），霧面。

用法：python art/ball_texture_molten.py   → 輸出 assets/img/ball/molten/ball_color.jpg、ball_normal.webp、ball_rough.jpg、icon.webp
先用 4096×2048 算，再縮成 2048×1024（六角紋才不會鋸齒）。產生後把 js/ball-look.js 的 TEX_VER 加 1
"""
import os
import numpy as np
from PIL import Image

W, H = 4096, 2048
OW, OH = 2048, 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ball', 'molten')
os.makedirs(OUT, exist_ok=True)
RED = np.array([196, 16, 36], np.float32)
GREEN = np.array([0, 138, 92], np.float32)
WHITE = np.array([240, 240, 236], np.float32)
STRIP = np.radians(17)                 # 白色那條：±17 度（比紅綠寬）
SWIRL = np.radians(16)                 # S 形彎曲的幅度
SEAM_W, SEAM_D, SEAM_AO = 0.010, 0.0060, 0.20
HEX = 0.072                            # 六角格大小（面上的 tan 座標）
HEX_W, HEX_D, HEX_AO = 0.045, 0.0011, 0.10   # 六角溝寬（以格子大小的比例）、深度、壓暗

th, ph = np.meshgrid(((np.arange(H) + 0.5) / H * np.pi).astype(np.float32), ((np.arange(W) + 0.5) / W * 2 * np.pi).astype(np.float32), indexing='ij')
st = np.sin(th)
P = np.stack([-np.cos(ph) * st, np.cos(th), np.sin(ph) * st], -1)
del ph

A = np.abs(P)
face = A.argmax(-1)
split, third = (face + 1) % 3, (face + 2) % 3
pi = np.take_along_axis(A, face[..., None], -1)[..., 0]
pj = np.take_along_axis(P, split[..., None], -1)[..., 0]
pk = np.take_along_axis(P, third[..., None], -1)[..., 0]
sign = np.take_along_axis(P, face[..., None], -1)[..., 0] > 0
ang = np.arctan2(pj, pi)               # 切條方向的角度
bng = np.arctan2(pk, pi)               # 沿著條的方向（-45～45 度）
bend = SWIRL * np.sin(2 * bng) * np.where(sign, 1, -1)   # S 形：沿著條走，分界左右擺
a2 = ang - bend
strip = np.where(a2 < -STRIP, 0, np.where(a2 > STRIP, 2, 1))
outer_first = np.where(sign ^ (face == 1), 0, 2)
col_id = np.where(strip == 1, 1, np.where(strip == outer_first, 0, 2))
PAL = np.stack([RED, WHITE, GREEN])
base = PAL[col_id]

r = np.sqrt(pi * pi + pj * pj)
d_strip = np.minimum(np.abs(np.sin(a2 - STRIP)), np.abs(np.sin(a2 + STRIP))) * r * np.cos(2 * SWIRL)
As = np.sort(A, -1)
d_edge = (As[..., 2] - As[..., 1]) / np.sqrt(2)
near = np.minimum(d_strip, d_edge)
del As, A

# ---- 六角紋（每一面自己的格子；面上座標＝tan）
u, v = pj / pi / HEX, pk / pi / HEX
R3 = np.sqrt(3)
def hexcell(x, y):
    ax, ay = np.mod(x, 1.0) - 0.5, np.mod(y, R3) - R3 / 2
    bx, by = np.mod(x - 0.5, 1.0) - 0.5, np.mod(y - R3 / 2, R3) - R3 / 2
    use_a = ax * ax + ay * ay < bx * bx + by * by
    gx, gy = np.abs(np.where(use_a, ax, bx)), np.abs(np.where(use_a, ay, by))
    return 0.5 - np.maximum(gx, gx * 0.5 + gy * R3 / 2)    # 離六角邊多遠（格子單位，中心＝0.5）
hd = hexcell(u, v)
del u, v
groove = np.exp(-(hd / HEX_W) ** 2) * np.clip((near - 0.004) / 0.006, 0, 1)   # 接縫旁邊不畫六角溝
dome = np.clip(hd / 0.5, 0, 1) ** 0.5

# ---- 高度 → 法線
g = np.exp(-near / SEAM_W)
crease = np.exp(-(near / 0.004) ** 2)
height = -SEAM_D * g - HEX_D * groove + HEX_D * 0.4 * dome
du, dv = 2 * np.pi / W * np.maximum(st, 0.02), np.pi / H
hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * du)
hy = (np.vstack([height[:1], height[:-1]]) - np.vstack([height[1:], height[-1:]])) / (2 * dv)
n = np.stack([-hx, -hy, np.ones_like(hx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
del hx, hy, height

# ---- 顏色、粗糙度（霧面 PU；六角溝更霧）
shade = (1 - SEAM_AO * g) * (1 - 0.10 * crease) * (1 - HEX_AO * groove)
col = base * shade[..., None]
rough = 0.55 + 0.15 * groove + 0.25 * crease

def save(arr, name, **kw):
    Image.fromarray(arr).resize((OW, OH), Image.LANCZOS).save(os.path.join(OUT, name), **kw)
save(col.clip(0, 255).astype(np.uint8), 'ball_color.jpg', quality=92, subsampling=0)
save(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8), 'ball_normal.webp', lossless=True, method=6)
save((rough.clip(0, 1) * 255).astype(np.uint8), 'ball_rough.jpg', quality=90)
w = st / st.sum()
print('紅 %.1f%%  白 %.1f%%  綠 %.1f%%' % tuple(((col_id == c) * w).sum() * 100 for c in range(3)))

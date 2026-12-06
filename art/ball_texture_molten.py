"""第三款球「紅綠白 S 形」（Molten 5000 那種風格）：顏色圖、法線圖、粗糙度圖。不印任何字樣或商標。材質在 js/ball-look.js。

結構（12-06 使用者看參考圖後改）：綠、紅、白照順序排成彎帶，繞一圈 2 組（6 條，照特寫照片：捲的中心有 6 條彎片收進去），像風車一樣往兩個中心捲（螺旋）。
綠和紅的形狀完全一樣，只是錯開位置；白色自己一種：在中間最寬、往捲的中心收尖。沒有三片撞在一起的 Y 字交接。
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
RED = np.array([176, 4, 22], np.float32)       # 比照片深：遊戲的 AgX 色調會洗淡
GREEN = np.array([0, 104, 66], np.float32)
WHITE = np.array([240, 240, 236], np.float32)
TWIST = 1.4                            # 螺旋捲的程度（越大越捲）
NPER = 2                               # 綠紅白一組，繞一圈有幾組
WHITE_W, WHITE_GROW = 0.26, 0.12       # 白色佔一組的比例：捲的中心 0.26、中間 0.38（照正面照：紅綠跟白差不多寬）
SEAM_W, SEAM_D, SEAM_AO = 0.010, 0.0060, 0.20
HEX = 0.088                            # 六角格大小（面上的 tan 座標）：照正面照約球直徑的 1/13，線很細
HEX_W, HEX_D, HEX_AO = 0.040, 0.0010, 0.16   # 六角溝寬（以格子大小的比例）、深度、壓暗（白色區淡一半）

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
lat = np.arcsin(np.clip(P[..., 1], -1, 1))
tw = TWIST * np.tanh(2 * lat)
u = np.mod((np.arctan2(P[..., 2], P[..., 0]) + tw) * NPER / (2 * np.pi), 1.0)
wW = WHITE_W + WHITE_GROW * np.cos(lat) ** 2
wG = (1 - wW) / 2
col_id = np.where(u < wG, 0, np.where(u < 2 * wG, 1, 2))      # 0 紅、1 綠、2 白（照參考圖：往下捲的順序是綠、紅、白）
PAL = np.stack([RED, GREEN, WHITE])
base = PAL[col_id]

# 離色帶分界多遠：相位差 ÷ 相位的梯度
du_ = np.minimum(np.minimum(u, 1 - u), np.minimum(np.abs(u - wG), np.abs(u - 2 * wG)))
grad = np.sqrt((1 / np.maximum(np.cos(lat), 0.05)) ** 2 + (TWIST * 2 * (1 - np.tanh(2 * lat) ** 2)) ** 2)
near = du_ * (2 * np.pi / NPER) / grad
del du_, grad, tw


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
shade = (1 - SEAM_AO * g) * (1 - 0.10 * crease) * (1 - HEX_AO * np.where(col_id == 2, 0.5, 1.0) * groove)
col = base * shade[..., None]
rough = 0.55 + 0.15 * groove + 0.25 * crease

def save(arr, name, **kw):
    Image.fromarray(arr).resize((OW, OH), Image.LANCZOS).save(os.path.join(OUT, name), **kw)
save(col.clip(0, 255).astype(np.uint8), 'ball_color.jpg', quality=92, subsampling=0)
save(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8), 'ball_normal.webp', lossless=True, method=6)
save((rough.clip(0, 1) * 255).astype(np.uint8), 'ball_rough.jpg', quality=90)
w = st / st.sum()
print('紅 %.1f%%  綠 %.1f%%  白 %.1f%%' % tuple(((col_id == c) * w).sum() * 100 for c in range(3)))

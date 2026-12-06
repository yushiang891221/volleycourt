"""第三款球「紅綠白 S 形」（Molten 5000 那種風格）：顏色圖、法線圖、粗糙度圖。不印任何字樣或商標。材質在 js/ball-look.js。

結構（12-06 查證：V5M5000 是 18 片球）：跟傳統 18 片一樣，骰子 6 面 × 每面 3 片，相鄰兩面互相垂直。
每一面＝綠＋白＋紅三片（12-06 照片比對後改成對角線模型）：
- 白色：從一個角斜到對角的 S 形，中間寬、兩頭收尖；6 片白尖都收在隔開的 4 個角，每個角三片白尖旋成風車
- 紅、綠：同一個形狀轉 180 度——紅是「上緣寬、沿左邊往下收尖」的鉤，綠是「下緣寬、沿右邊往上收尖」
表面：PU 皮革（細顆粒起伏），滿滿的小六角形紋（凸起的六角格＋細溝），霧面。

用法：python art/ball_texture_molten.py   → 輸出 assets/img/ball/molten/ball_color.jpg、ball_normal.webp、ball_rough.jpg、icon.webp
先用 4096×2048 算，再縮成 2048×1024（六角紋才不會鋸齒）。產生後把 js/ball-look.js 的 TEX_VER 加 1
"""
import os
import numpy as np
from PIL import Image

W, H = (512, 256) if os.environ.get('LOWRES') else (4096, 2048)
OW, OH = 2048, 1024
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'img', 'ball', 'molten')
os.makedirs(OUT, exist_ok=True)
RED = np.array([206, 72, 70], np.float32)     # 12-06 照實拍：珊瑚紅、湖水綠，飽和度低一點
GREEN = np.array([22, 150, 118], np.float32)
WHITE = np.array([240, 240, 236], np.float32)
BEND, HALF, TAPER = 0.22, 0.20, 0.8   # 白色 S 彎多少、最寬處一半（面上座標）、兩頭收尖快慢
SEAM_W, SEAM_D, SEAM_AO = 0.010, 0.0060, 0.20
HEX = 0.088                            # 六角格大小（面上的 tan 座標）：照正面照約球直徑的 1/13，線很細
HEX_W, HEX_D, HEX_AO = 0.045, 0.0016, 0.22   # 六角溝寬（以格子大小的比例）、深度、壓暗（白色區淡一半）

th, ph = np.meshgrid(((np.arange(H) + 0.5) / H * np.pi).astype(np.float32), ((np.arange(W) + 0.5) / W * 2 * np.pi).astype(np.float32), indexing='ij')
st = np.sin(th)
P = np.stack([-np.cos(ph) * st, np.cos(th), np.sin(ph) * st], -1)
del ph

# 每一面轉到同一個方向（四面體對稱：x→y→z 輪轉、兩軸同時翻面），白色 S 才會都從同一組角走到對角
x_, y_, z_ = P[..., 0], P[..., 1], P[..., 2]
A = np.abs(P); face = A.argmax(-1)
X = np.choose(face, [x_, y_, z_]); Y = np.choose(face, [y_, z_, x_]); Z = np.choose(face, [z_, x_, y_])
neg = X < 0
X = np.abs(X); Y = np.where(neg, -Y, Y)
fid = face * 2 + neg
u, v = Y / X, Z / X              # 面上座標（-1～1）
del x_, y_, z_
hu, hv = u / HEX, v / HEX
# 對角線模型（12-06 照片比對）：白色 S 從一角斜到對角、兩頭收尖；紅＝上緣＋沿左邊往下收尖的鉤，綠＝轉 180 度（下緣＋沿右邊往上）
# 白色尖端全部收在 4 個角（三片白尖旋成風車），另外 4 個角是紅綠鉤的轉角
s_ = (u + v) / 2; t_ = (v - u) / 2
tc = -BEND * np.sin(np.pi * s_); hw = HALF * np.clip(1 - s_ * s_, 0, 1) ** TAPER
col_id = np.where(t_ > tc + hw, 0, np.where(t_ < tc - hw, 1, 2))   # 0 紅、1 綠、2 白
RG_FLIP = int(os.environ.get('RG_FLIP', 31))   # 每面紅綠哪邊（tools 算過 64 種，同色相碰最少）
flip = ((RG_FLIP >> fid) & 1).astype(bool) & (col_id < 2)
col_id = np.where(flip, 1 - col_id, col_id)
PAL = np.stack([RED, GREEN, WHITE])
base = PAL[col_id]

# 離接縫多遠：兩條白色邊界（面上距離換成球面角度）＋骰子的邊
dts = -BEND * np.pi * np.cos(np.pi * s_)
dhs = HALF * TAPER * np.clip(1 - s_ * s_, 1e-4, 1) ** (TAPER - 1) * (-2 * s_)
g1 = np.abs(t_ - tc - hw) / (np.sqrt(0.5) * np.sqrt(1 + (dts + dhs) ** 2))
g2 = np.abs(t_ - tc + hw) / (np.sqrt(0.5) * np.sqrt(1 + (dts - dhs) ** 2))
d_curve = np.minimum(g1, g2) * X ** 1.5
As = np.sort(A, -1)
d_edge = (As[..., 2] - As[..., 1]) / np.sqrt(2)
near = np.minimum(d_curve, d_edge)
del As, s_, t_, tc, hw, dts, dhs, g1, g2, u, v, Y, Z

# ---- 六角紋（每一面自己的格子；面上座標＝tan）
u, v = hu, hv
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
rng = np.random.default_rng(7)   # 皮革細紋：小顆粒起伏（每顆六角格上面也有）
grain = rng.standard_normal((H // 4, W // 4)).astype(np.float32)
grain = np.asarray(Image.fromarray(grain).resize((W, H), Image.BICUBIC))
height = -SEAM_D * g - HEX_D * groove + HEX_D * 0.5 * dome + 0.00012 * grain
du, dv = 2 * np.pi / W * np.maximum(st, 0.02), np.pi / H
hx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * du)
hy = (np.vstack([height[:1], height[:-1]]) - np.vstack([height[1:], height[-1:]])) / (2 * dv)
n = np.stack([-hx, -hy, np.ones_like(hx)], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
del hx, hy, height

# ---- 顏色、粗糙度（霧面 PU；六角溝更霧）
shade = (1 - SEAM_AO * g) * (1 - 0.10 * crease) * (1 - HEX_AO * np.where(col_id == 2, 0.5, 1.0) * groove)
col = base * shade[..., None]
rough = 0.60 + 0.04 * grain + 0.12 * groove + 0.22 * crease   # 皮革霧面，帶一點點斑駁

def save(arr, name, **kw):
    Image.fromarray(arr).resize((OW, OH), Image.LANCZOS).save(os.path.join(OUT, name), **kw)
save(col.clip(0, 255).astype(np.uint8), 'ball_color.jpg', quality=92, subsampling=0)
save(((n * .5 + .5) * 255).round().clip(0, 255).astype(np.uint8), 'ball_normal.webp', lossless=True, method=6)
save((rough.clip(0, 1) * 255).astype(np.uint8), 'ball_rough.jpg', quality=90)
w = st / st.sum()
print('紅 %.1f%%  綠 %.1f%%  白 %.1f%%' % tuple(((col_id == c) * w).sum() * 100 for c in range(3)))

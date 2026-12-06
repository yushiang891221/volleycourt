"""第三款球「紅綠白 S 形」（Molten 5000 那種風格）：顏色圖、法線圖、粗糙度圖。不印任何字樣或商標。材質在 js/ball-look.js。

結構（12-06 查證：V5M5000 是 18 片球）：跟傳統 18 片一樣，骰子 6 面 × 每面 3 片，相鄰兩面互相垂直。
每一面＝綠＋白＋紅三片：
- 白色：中間一條斜斜的 S 形長片，寬度固定
- 紅、綠：同一個形狀轉 180 度——一頭寬、另一頭收尖的彎片，夾住白色的兩邊（紅寬的那頭對著綠尖的那頭）
所以全球綠 6 片、紅 6 片、白 6 片；看不到的地方也都是同樣的三片組，不是把看得到的那面往外延伸。
表面：PU 軟皮，滿滿的小六角形紋（凸起的六角格＋細溝），霧面。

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
RED = np.array([176, 4, 22], np.float32)       # 比照片深：遊戲的 AgX 色調會洗淡
GREEN = np.array([0, 104, 66], np.float32)
WHITE = np.array([240, 240, 236], np.float32)
SWIRL_A, SWIRL_R = np.radians(float(os.environ.get('SWIRL_A', 40))), np.radians(26)   # 交會點的旋轉：最多轉幾度、影響範圍（越遠轉越少）
SHAPE = os.environ.get('SHAPE', 'swoosh')   # lens：白色是中間寬、兩頭尖的彎葉片（使用者說最接近）；swoosh：白色等寬 S、紅綠一頭尖
LENS_HALF, LENS_TAPER, LENS_BEND = 24.0, 0.7, 14.0   # 葉片最寬處的一半（度）、收尖快慢、S 形彎曲（度）
CORNERS = os.environ.get('CORNERS', 'tetra')   # 哪些角扭成風車：tetra＝隔開的 4 個角、all＝8 個角、none
TIP, WIDE = np.radians(4), np.radians(43)   # 白色上緣在這一面兩端的位置（離面中心的角度）：白色寬 36 度（跟紅綠最寬處差不多），紅綠一頭寬 43 度、另一頭 11 度
SEAM_W, SEAM_D, SEAM_AO = 0.010, 0.0060, 0.20
HEX = 0.088                            # 六角格大小（面上的 tan 座標）：照正面照約球直徑的 1/13，線很細
HEX_W, HEX_D, HEX_AO = 0.040, 0.0010, 0.16   # 六角溝寬（以格子大小的比例）、深度、壓暗（白色區淡一半）

th, ph = np.meshgrid(((np.arange(H) + 0.5) / H * np.pi).astype(np.float32), ((np.arange(W) + 0.5) / W * 2 * np.pi).astype(np.float32), indexing='ij')
st = np.sin(th)
P = np.stack([-np.cos(ph) * st, np.cos(th), np.sin(ph) * st], -1)
del ph

# 六角格用沒扭過的位置（格子大小才平均）
A0 = np.abs(P); f0 = A0.argmax(-1); i0 = np.take_along_axis(A0, f0[..., None], -1)[..., 0]
hu = np.take_along_axis(P, ((f0 + 1) % 3)[..., None], -1)[..., 0] / i0 / HEX
hv = np.take_along_axis(P, ((f0 + 2) % 3)[..., None], -1)[..., 0] / i0 / HEX
del A0, f0, i0

# 8 個三面交會點附近整個旋轉一下（越靠近轉越多）：直邊扭成彎的，交會點變成風車狀（照特寫照片）
for cx in (-1, 1):
    for cy in (-1, 1):
        for cz in (-1, 1):
            c = np.array([cx, cy, cz], np.float32) / np.sqrt(3)
            cosd = P @ c
            if CORNERS == 'none' or (CORNERS == 'tetra' and cx * cy * cz != -1): continue   # 只轉紅綠尖端收進來的那 4 個角（xyz＝-1，像四面體互相隔開）；寬頭交會的另外 4 個角不轉
            ang_ = SWIRL_A * np.exp(-(np.arccos(np.clip(cosd, -1, 1)) / SWIRL_R) ** 2)
            ca, sa = np.cos(ang_)[..., None], np.sin(ang_)[..., None]
            P = P * ca + np.cross(c, P) * sa + c * cosd[..., None] * (1 - ca)
            del cosd, ang_, ca, sa

A = np.abs(P)
face = A.argmax(-1)
split, third = (face + 1) % 3, (face + 2) % 3
pi = np.take_along_axis(A, face[..., None], -1)[..., 0]
pj = np.take_along_axis(P, split[..., None], -1)[..., 0]
pk = np.take_along_axis(P, third[..., None], -1)[..., 0]
sign = np.take_along_axis(P, face[..., None], -1)[..., 0] > 0
ang = np.degrees(np.arctan2(pj, pi))   # 橫過三片的方向（-45～45 度）
bng = np.degrees(np.arctan2(pk, pi)) * np.where(sign, -1, 1)   # 沿著片的方向；反面那一面翻過來，6 面才都是同一個旋轉方向（正負照正面照的白色 S 方向）
mid, amp = np.degrees(TIP + WIDE) / 2, np.degrees(WIDE - TIP) / 2
if SHAPE == 'lens':
    cen = LENS_BEND * np.sin(np.radians(bng * 2))
    hw = LENS_HALF * np.clip(np.cos(np.radians(bng * 2)), 0, 1) ** LENS_TAPER
    up, lo = cen + hw, cen - hw
else:
    up = mid + amp * np.sin(np.radians(bng * 2))       # 白／紅的分界：S 形，兩端變平（片尖順著邊收進去）
    lo = -(mid + amp * np.sin(np.radians(-bng * 2)))   # 白／綠的分界＝上面那條轉 180 度
col_id = np.where(ang > up, 0, np.where(ang < lo, 1, 2))      # 0 紅、1 綠、2 白
# 每一面哪一邊放紅、哪一邊放綠（6 個位元：X+ X- Y+ Y- Z+ Z-）；用 tools 算過 64 種，挑同色相碰最少的
RG_FLIP = int(os.environ.get('RG_FLIP', 17))   # 17：同色相碰最少的幾組之一，交會點最像特寫照片（紅、白、綠交錯旋進去）
flip = ((RG_FLIP >> (face * 2 + (~sign).astype(int))) & 1).astype(bool) & (col_id < 2)
col_id = np.where(flip, 1 - col_id, col_id)
PAL = np.stack([RED, GREEN, WHITE])
base = PAL[col_id]

# 離接縫多遠：兩條 S 形分界（除以斜率修正）＋骰子的邊（片的頭尾）
slope = np.abs((LENS_BEND if SHAPE == 'lens' else amp) * 2 * np.radians(1) * np.cos(np.radians(bng * 2)))
r = np.sqrt(pi * pi + pj * pj)
d_curve = np.minimum(np.abs(np.sin(np.radians(ang - up))), np.abs(np.sin(np.radians(ang - lo)))) * r / np.sqrt(1 + (slope * 57.3 / 57.3) ** 2)
As = np.sort(A, -1)
d_edge = (As[..., 2] - As[..., 1]) / np.sqrt(2)
near = np.minimum(d_curve, d_edge)
del As, ang, up, lo, slope, r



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

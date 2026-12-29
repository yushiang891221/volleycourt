// 球鞋款式（2026-12-15 使用者：「類似 asics mizuno 那種球鞋 但不要直接抄襲」）
// 排球鞋的味道：鞋面漸層、側邊拼接片、鞋頭鞋跟補強片、跟鞋面不同色的中底、生膠色或彩色大底；花紋自己設計，不畫任何牌子的標誌或招牌線條。
// 做法：鞋子貼圖是一張攤開的照片 → 先算「貼圖上每一點是鞋子的哪裡」（位置圖，同一個模型只算一次），
//   每一款照位置畫顏色，再疊一點原本照片的明暗（網布洞、縫線、鞋底紋路），看起來還是真的鞋。
import * as THREE from 'three';

// 12-15 第二版（使用者給五張實拍排球鞋參考）：大多白色鞋身、側邊一個大圖案、厚中底、深色鞋口內裡、彩色大底；
//   側邊圖案自己設計（一道由鞋跟往前上方掃的刀鋒形＋細邊線），不用任何牌子的條紋或鳥形標誌。
// c：up 鞋面、mesh 鞋頭網布、g 側邊圖案、gl 圖案邊線、heel 鞋跟片、col 鞋口內裡、mid 中底、plate 中底鞋跟硬片、sole 大底、lace 鞋帶、dot 小點綴色
// g：curve 兩道平行彎條、curve1 一道粗彎條（12-15 第三版）
export const SHOE_STYLES = [
  { n: '基本款' },
  { n: '經典・白黑', g: 'curve', c: { up: '#F5F5F3', mesh: '#E4E5E8', g: '#2A2B30', gl: '#F5F5F3', heel: '#D3D5DA', col: '#2A2B30', mid: '#F2F2F0', plate: '#55565C', sole: '#BFC1C6', lace: '#F5F5F3', dot: '#2A2B30' } },
  { n: '白銀', g: 'curve', c: { up: '#F7F7F6', mesh: '#E8E9EC', g: '#A9ADB5', gl: '#D5D8DE', heel: '#D6D9DF', col: '#E2E3E7', mid: '#F4F4F2', plate: '#C9CCD2', sole: '#E6E7EA', lace: '#F7F7F6', dot: '#A9ADB5' } },
  { n: '白紅・黑口', g: 'curve1', c: { up: '#F6F6F4', mesh: '#E6E7EA', g: '#1E1F24', gl: '#F6F6F4', heel: '#DADBDF', col: '#1E1F24', mid: '#F3F3F1', plate: '#D9DADD', sole: '#C4C6CB', lace: '#F6F6F4', dot: '#E0262E' } },
  { n: '白灰・青底', g: 'curve', c: { up: '#F6F7F6', mesh: '#E5E8E8', g: '#9DA3A8', gl: '#F6F7F6', heel: '#D3DBD8', col: '#CFE3DA', mid: '#F3F4F3', plate: '#B9DDD0', sole: '#1F5A5E', lace: '#F6F7F6', dot: '#1F5A5E' } },
  { n: '白金', g: 'curve', c: { up: '#F7F6F2', mesh: '#ECEAE3', g: '#C9A24A', gl: '#E6D3A0', heel: '#E2DAC4', col: '#3A3428', mid: '#F5F3EE', plate: '#C9A24A', sole: '#D9D5CB', lace: '#F7F6F2', dot: '#C9A24A' } },
  { n: '全黑', g: 'curve1', c: { up: '#202125', mesh: '#2C2D33', g: '#F0F0EE', gl: '#202125', heel: '#18191C', col: '#121315', mid: '#26272C', plate: '#3C3D44', sole: '#16171A', lace: '#202125', dot: '#F0F0EE' } },
  { n: '海軍藍・生膠底', g: 'curve', c: { up: '#1B2A55', mesh: '#243566', g: '#F3F3F0', gl: '#1B2A55', heel: '#142042', col: '#101830', mid: '#F3F3F0', plate: '#1B2A55', sole: '#B87A45', lace: '#F3F3F0', dot: '#F3F3F0' } },
  { n: '紅白', g: 'curve1', c: { up: '#D7262E', mesh: '#C92028', g: '#F6F6F4', gl: '#D7262E', heel: '#B81E25', col: '#1E1F24', mid: '#F6F6F4', plate: '#1E1F24', sole: '#1E1F24', lace: '#F6F6F4', dot: '#F6F6F4' } },
  { n: '螢光黃・黑', g: 'curve', c: { up: '#E3F23A', mesh: '#D6E62E', g: '#1E1F24', gl: '#E3F23A', heel: '#1E1F24', col: '#1E1F24', mid: '#F3F3F1', plate: '#1E1F24', sole: '#1E1F24', lace: '#1E1F24', dot: '#1E1F24' } },
  { n: '白藍', g: 'curve', c: { up: '#F5F6F8', mesh: '#E3E7EE', g: '#2350C8', gl: '#F5F6F8', heel: '#D3DBEA', col: '#1A2C66', mid: '#F3F4F6', plate: '#2350C8', sole: '#2350C8', lace: '#F5F6F8', dot: '#2350C8' } },
  // 12-25 商店賣的兩雙（使用者挑的）
  { n: '櫻花粉', g: 'curve', c: { up: '#FBEFF2', mesh: '#F6DCE4', g: '#F27FA5', gl: '#FFFFFF', heel: '#F7BFD0', col: '#D9557F', mid: '#FFFFFF', plate: '#F27FA5', sole: '#F9A9C0', lace: '#FFFFFF', dot: '#D9557F' } },
  { n: '夜光', g: 'curve', c: { up: '#17181D', mesh: '#22242B', g: '#5BFFB0', gl: '#17181D', heel: '#101115', col: '#5BFFB0', mid: '#23252C', plate: '#5BFFB0', sole: '#5BFFB0', lace: '#5BFFB0', dot: '#5BFFB0' } },  // 12-25 第 2 批，商店賣的四雙（使用者全部都要）
  { n: '冰晶藍', g: 'curve', c: { up: '#E9F6FD', mesh: '#CFEAF8', g: '#35B4F0', gl: '#FFFFFF', heel: '#A9DCF5', col: '#1C6FA8', mid: '#FFFFFF', plate: '#7FD2F7', sole: '#7FD2F7', lace: '#FFFFFF', dot: '#1C6FA8' } },
  { n: '熔岩', g: 'curve1', c: { up: '#1B1819', mesh: '#2A2122', g: '#FF5A1F', gl: '#FFC247', heel: '#C9280F', col: '#FF5A1F', mid: '#1F1B1C', plate: '#FFB02E', sole: '#FF4A14', lace: '#FFB02E', dot: '#FFC247' } },
  { n: '香檳金', g: 'curve', c: { up: '#E8CF9A', mesh: '#DDBF82', g: '#FFF8E6', gl: '#B98A35', heel: '#C99C48', col: '#5A3F1C', mid: '#FFFBF0', plate: '#C99C48', sole: '#B98A35', lace: '#FFF8E6', dot: '#5A3F1C' } },
  { n: '薄荷', g: 'curve1', c: { up: '#C9F2E1', mesh: '#B4E8D3', g: '#FFFFFF', gl: '#3FBF95', heel: '#6FD6B2', col: '#1F7F62', mid: '#FFFFFF', plate: '#3FBF95', sole: '#FF9DB5', lace: '#FFFFFF', dot: '#FF9DB5' } },
  { n: '潑漆', g: 'none', pat: 'splat', c: { up: '#F7F7F5', mesh: '#ECECEA', g: '#FF3D8B', gl: '#FFFFFF', heel: '#F7F7F5', col: '#1B1C22', mid: '#FFFFFF', plate: '#1B1C22', sole: '#FF3D8B', lace: '#1B1C22', dot: '#16B8F3' } },
  { n: '豹紋', g: 'none', pat: 'leopard', c: { up: '#E6AE5E', mesh: '#E6AE5E', g: '#1B1512', gl: '#E6AE5E', heel: '#1B1512', col: '#1B1512', mid: '#FFF6E6', plate: '#1B1512', sole: '#1B1512', lace: '#1B1512', dot: '#E6AE5E' } },
  { n: '鯊魚', g: 'none', pat: 'shark', c: { up: '#4E7FA3', mesh: '#4E7FA3', g: '#FFFFFF', gl: '#4E7FA3', heel: '#3A6485', col: '#1E3345', mid: '#F4F7F9', plate: '#3A6485', sole: '#1E3345', lace: '#F4F7F9', dot: '#D5213C' } },
];

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (h) => { const c = new THREE.Color(h).getRGB({}, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };   // sRGB 0～1（貼圖本來就是 sRGB）
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
// 12-29 畫鞋時現在這一點的顏色放這三個數字：set 換成一個顏色、lay 疊上一個顏色 t 成（0＝不變）。以前每疊一次就新建一個小陣列，一雙鞋幾百萬個，慢手機停 0.5 秒
let cr = 0, cg = 0, cb = 0;
const set = (q) => { cr = q[0]; cg = q[1]; cb = q[2]; }, lay = (q, t) => { if (t === 0) return; cr += (q[0] - cr) * t; cg += (q[1] - cg) * t; cb += (q[2] - cb) * t; };

// 12-28 第 3 批：整雙鞋面的花紋。q＝鞋面上實際的位置（公尺左右），所以圖案不會在接縫斷掉
const rand = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const SPLAT = Array.from({ length: 120 }, (_, i) => ({ x: rand(i) * 0.31, y: 0.02 + rand(i + 191) * 0.09, z: (rand(i + 382) - 0.5) * 0.11, r: 0.005 + rand(i + 573) ** 1.7 * 0.021, p: rand(i + 364) * 6, c: hex(['#FF3D8B', '#FFD400', '#16B8F3', '#6A3DF0'][i % 4]) }));
// 每一小格附近有哪些潑漆（第一次用到才算）：一點只看自己那格的，不用 120 個都看
const NEAR = new Map(), CELL = 0.012, near = (x, y, z) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL), k = Math.floor(z / CELL), n = (i * 64 + j) * 64 + k; let l = NEAR.get(n); if (!l) NEAR.set(n, l = SPLAT.filter((b) => { const g = (v, a) => Math.max(a * CELL - v, 0, v - (a + 1) * CELL); return Math.hypot(g(b.x, i), g(b.y, j), g(b.z, k)) <= b.r * 1.5; })); return l; };
const PAT = {
  splat: (u, r, s) => { const x = u * 0.3, y = r * 0.13, z = s * 0.05; for (const b of near(x, y, z)) { const dx = x - b.x, dy = y - b.y, dz = z - b.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > b.r * 1.5) continue; const a = Math.atan2(dy, dx), R = b.r * (0.9 + 0.09 * Math.sin(a * 3 + b.p) + 0.07 * Math.sin(a * 7 + b.p * 2) + 0.5 * Math.max(0, Math.sin(a * 2 + b.p * 3) * Math.sin(a * 11 + b.p)) ** 6); lay(b.c, 1 - sm(R - 0.0008, R + 0.0008, d)); } },
  leopard: (u, r, s, y, H, heel) => { if (heel > 0.5) return; set(LEO[2]); const G = 0.0175, q0 = u * 0.3 / G, q1 = r * 0.13 / G, q2 = s * 0.05 / G, f0 = Math.floor(q0), f1 = Math.floor(q1), f2 = Math.floor(q2); let best = 9, bi = 0, bx = 0, by = 0;
    for (let m = 0; m < 81; m += 3) { const a = f0 + LEON[m], b = f1 + LEON[m + 1], e = f2 + LEON[m + 2], gx = Math.max(a + 0.2 - q0, 0, q0 - a - 0.8), gy = Math.max(b + 0.2 - q1, 0, q1 - b - 0.8), gz = Math.max(e + 0.2 - q2, 0, q2 - e - 0.8); if (gx * gx + gy * gy + gz * gz >= best) continue;   // 這格最近也比現在的遠，不用看
      const n = a * 57 + b * 113 + e * 271 + 900; let t = LEOC.get(n); if (!t) LEOC.set(n, t = [0.2 + 0.6 * rand(n), 0.2 + 0.6 * rand(n + 0.37), 0.2 + 0.6 * rand(n + 0.71)]); const dx = q0 - a - t[0], dy = q1 - b - t[1], dz = q2 - e - t[2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bi = n; bx = dx; by = dy; } } best = Math.sqrt(best);
    const R = 0.42 + 0.1 * rand(bi + 0.5), w = 0.15, a = Math.atan2(by, bx), gap = Math.sin(a * 3 + rand(bi + 0.9) * 6) > -0.55 ? 1 : 0; lay(LEO[1], 1 - sm(R - 0.03, R + 0.03, best)); lay(LEO[0], gap * sm(R - w - 0.04, R - w + 0.02, best) * (1 - sm(R + 0.04, R + 0.1, best))); },
  // 鯊魚：藍灰的背、白肚子、鞋頭一張露牙齒的大嘴、側面眼睛和鰓
  shark: (u, r, s, y, H) => { const v = y / H, side = Math.abs(s); lay(SHK.w, 1 - sm(0.2, 0.225, v + 0.05 * Math.sin(u * 9)));
    const o = sm(0.56, 0.8, u), lo = 0.1, hi = lo + 0.62 * o; if (o > 0) { const inn = sm(lo - 0.02, lo + 0.01, v) * (1 - sm(hi - 0.01, hi + 0.02, v)); lay(SHK.k, sm(lo - 0.075, lo - 0.05, v) * (1 - sm(hi + 0.05, hi + 0.075, v)) * sm(0.56, 0.58, u)); lay(SHK.r, inn); const t = Math.abs((((u * 16 + s * 1.5) % 1) + 1) % 1 - 0.5) * 2, L = 0.25 * o; lay(SHK.w, inn * Math.max(1 - sm(0, 0.05, v - lo - L * t), 1 - sm(0, 0.05, hi - v - L * (1 - t)))); }
    if (side > 0.2) { const ex = (u - 0.52) * 0.24, ey = (v - 0.7) * H * 0.105, d = Math.hypot(ex, ey * 1.25), lid = ey - ex * 0.55; lay(SHK.k, 1 - sm(0.0098, 0.0106, d)); lay(SHK.w, (1 - sm(0.0078, 0.0086, d)) * (1 - sm(0.002, 0.003, lid))); lay(SHK.k, 1 - sm(0.0032, 0.0038, Math.hypot(ex - 0.001, ey + 0.001)));
      for (const g of [0.3, 0.345, 0.39]) lay(SHK.k, (1 - sm(0.005, 0.008, Math.abs(u - g - 0.03 * (v - 0.5)))) * sm(0.32, 0.36, v) * (1 - sm(0.66, 0.7, v))); }
  },
};
const LEON = []; for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) for (const k of [0, -1, 1]) LEON.push(i, j, k);
const LEOC = new Map(), LEO = [hex('#22160F'), hex('#C07A2C'), hex('#E6AE5E')], SHK = { w: hex('#FFFFFF'), k: hex('#14222E'), r: hex('#D5213C') };

// 位置圖：每一點 [u 鞋跟 0→鞋頭 1, h 鞋底 0→鞋口 1, lat 內側 -1→外側 +1, ny 往上的程度]；mask 0＝沒有面、1＝鞋子、2＝襪子（右下角那塊，不畫）
let POS = new WeakMap();
function* posMap(geo, W, H) {   // yield＝這裡可以停一下（paintShoeSoon 用）
  let M = POS.get(geo); if (M && M.W === W) return M;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, ix = geo.index.array, sock = (i) => uv.getX(i) > 0.76 && uv.getY(i) > 0.845;
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
  for (let i = 0; i < p.count; i++) { if (sock(i)) continue; const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const xc = (x0 + x1) / 2, xh = (x1 - x0) / 2, A = new Float32Array(W * H * 5), K = new Uint8Array(W * H);
  const NB = 24, TOP = new Float32Array(NB);   // 鞋口高度：每一段（鞋跟→鞋頭）兩側最高點（不算腳背鞋舌，側邊圖案才不會被擠歪）
  for (let i = 0; i < p.count; i++) { if (sock(i) || Math.abs((Math.abs(p.getX(i)) - xc) / xh) < 0.55) continue; const b = Math.min(NB - 1, Math.floor((p.getZ(i) - z0) / (z1 - z0) * NB)); TOP[b] = Math.max(TOP[b], (p.getY(i) - y0) / (y1 - y0)); }
  for (let b = 1; b < NB; b++) if (!TOP[b]) TOP[b] = TOP[b - 1];
  for (let b = NB - 2; b >= 0; b--) if (!TOP[b]) TOP[b] = TOP[b + 1];
  const T2 = TOP.slice(); for (let b = 0; b < NB; b++) TOP[b] = (T2[Math.max(0, b - 1)] + T2[b] * 2 + T2[Math.min(NB - 1, b + 1)]) / 4;   // 順一下
  const top = (u) => { const f = Math.min(NB - 1.001, Math.max(0, u * NB - 0.5)), b = Math.floor(f); return TOP[b] + (TOP[Math.min(NB - 1, b + 1)] - TOP[b]) * (f - b); };
  // 12-29 商店球鞋分頁慢手機一次停 0.5～1 秒：數字先拿出來再算（以前每一點都從小陣列裡找），結果一樣
  const N = p.count, VA = new Float64Array(N * 5), UX = new Float64Array(N), UY = new Float64Array(N), SK = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const u = (p.getZ(i) - z0) / (z1 - z0), r = (p.getY(i) - y0) / (y1 - y0); VA[i * 5] = u; VA[i * 5 + 1] = Math.min(1, r / top(u)); VA[i * 5 + 2] = (Math.abs(p.getX(i)) - xc) / xh; VA[i * 5 + 3] = n.getY(i); VA[i * 5 + 4] = r; UX[i] = uv.getX(i) * W; UY[i] = uv.getY(i) * H; SK[i] = sock(i) ? 2 : 1; }
  for (let t = 0; t < ix.length; t += 3) {
    const i0 = ix[t], i1 = ix[t + 1], i2 = ix[t + 2], ax = UX[i0], ay = UY[i0], bx = UX[i1], by = UY[i1], cx = UX[i2], cy = UY[i2], v0 = i0 * 5, v1 = i1 * 5, v2 = i2 * 5, kind = SK[i0];
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
    const e0 = by - cy, e1 = cx - bx, e2 = cy - ay, e3 = ax - cx;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5, a = (e0 * (px - cx) + e1 * (py - cy)) / d, b = (e2 * (px - cx) + e3 * (py - cy)) / d, c = 1 - a - b;
      if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const k = y * W + x, o = k * 5; K[k] = kind;
      A[o] = VA[v0] * a + VA[v1] * b + VA[v2] * c; A[o + 1] = VA[v0 + 1] * a + VA[v1 + 1] * b + VA[v2 + 1] * c; A[o + 2] = VA[v0 + 2] * a + VA[v1 + 2] * b + VA[v2 + 2] * c; A[o + 3] = VA[v0 + 3] * a + VA[v1 + 3] * b + VA[v2 + 3] * c; A[o + 4] = VA[v0 + 4] * a + VA[v1 + 4] * b + VA[v2 + 4] * c;
    }
    if (t % 96 === 0) yield;
  }
  // 往外多塗幾圈（貼圖縮小、接縫處才不會露出原本照片的黑邊）
  for (let pass = 0; pass < 4; pass++) { const K2 = K.slice(); for (let y = 0; y < H; y++) { if (y % 32 === 0) yield; for (let x = 0; x < W; x++) { const k = y * W + x; if (K[k]) continue; const j = x + 1 < W && K[k + 1] === 1 ? k + 1 : x > 0 && K[k - 1] === 1 ? k - 1 : y + 1 < H && K[k + W] === 1 ? k + W : y > 0 && K[k - W] === 1 ? k - W : -1; if (j < 0) continue; K2[k] = 1; A.copyWithin(k * 5, j * 5, j * 5 + 5); } } K.set(K2); }
  M = { W, H, A, K }; POS.set(geo, M); return M;
}

const SEAM = [0.42, 0.43, 0.46], dark = (c, k) => [c[0] * k, c[1] * k, c[2] * k], band = (y, lo, hi, e = 0.012) => { const a = sm(lo - e, lo + e, y); return a === 0 ? 0 : a * (1 - sm(hi - e, hi + e, y)); };
// 側邊一道彎條。中心線：鞋跟這邊低、往鞋帶孔那邊彎上去（從鞋帶孔斜斜往後下方，靠鞋跟那邊圓圓地轉彎往上翹）
function stripe(C, u, r, off, w, u0) {
  const m = sm(u0 - 0.01, u0 + 0.02, u) * sm(0.66, 0.62, u); if (m === 0) return;
  const x = u - 0.31, yc = 0.4 + off + 0.8 * Math.sqrt(x * x + 0.004) + 0.36 * x;
  lay(C.gl, band(r, yc - w - 0.016, yc + w + 0.016, 0.005) * m); lay(C.g, band(r, yc - w, yc + w, 0.006) * m);
}
// 一點的顏色：u 鞋跟 0→鞋頭 1、h 鞋底 0→鞋口 1（照每段鞋口高度）、s 內側 -1→外側 +1、ny 朝上的程度、r 真正的高度（整雙鞋最低 0→最高 1，畫中底和側邊圖案用，線條才是直的）。結果放在 cr、cg、cb
function paint(S, u, h, s, ny, r) {
  const C = S.cc, side = Math.abs(s);
  // 大底：最底下一圈＋腳底；鞋頭往上包一點
  const OUT = 0.06 + 0.12 * sm(0.88, 0.98, u) * (ny > -0.2 ? 1 : 0);
  if (ny < -0.6 || h < OUT) { set(C.sole); return; }
  // 中底：厚（鞋跟更厚），中間一道壓紋；外側鞋跟一塊硬片；上緣一條細縫線
  const MID = 0.34 - 0.14 * sm(0.4, 0.95, u);   // 中底上緣（真正高度）：鞋跟厚、往鞋頭變薄
  if (r < MID) {
    const m = (r - OUT) / (MID - OUT);
    set(C.mid);
    { const w = 0.12 * Math.sin(u * 7); lay(S.k.mid, band(m, 0.42 + w, 0.5 + w, 0.03)); }   // 壓紋
    const pl = (0.62 - u) * 2.4 - m;   // 鞋跟硬片：後面高、往前斜下去
    lay(C.plate, sm(-0.05, 0.05, pl) * sm(0.02, 0.08, u) * sm(0.15, 0.3, m) * (s > 0.2 ? 1 : 0.6));
    lay(C.dot, band(m, 0.3, 0.55, 0.02) * band(u, 0.5, 0.56, 0.01) * (s > 0.3 ? 1 : 0));   // 外側小點綴
    if (S.pat === 'splat') PAT.splat(u, r, s);
    lay(SEAM, band(m, 0.9, 1.02, 0.015) * 0.85); return;   // 中底跟鞋面之間的縫線
  }
  const hu = Math.max(0, (h - 0.4) / 0.6);   // 鞋面上的高度 0～1（大約）
  set(C.up);
  const lace = ny > 0.3 && side < 0.42 && u > 0.36 && u < 0.84;   // 鞋帶區（腳背）
  // 鞋頭網布：細點點
  const mesh = sm(0.6, 0.68, u) * (lace ? 0 : 1);
  if (mesh) { const dots = 0.5 + 0.5 * Math.sin(u * 260) * Math.sin(hu * 160); const M = C.mesh, Q = S.k.mesh; cr += (M[0] + (Q[0] - M[0]) * dots - cr) * mesh; cg += (M[1] + (Q[1] - M[1]) * dots - cg) * mesh; cb += (M[2] + (Q[2] - M[2]) * dots - cb) * mesh; }
  // 12-15 第三版（使用者「再像 asics 一點」）：鞋面是一片一片車上去的——鞋底上緣一圈護片（鞋頭包高）、鞋跟硬片，邊緣都有車線；
  //   側邊兩道從鞋帶孔往後下方彎到鞋跟的平行彎條（不交叉，不是任何牌子的標誌）
  const MIDr = 0.34 - 0.14 * sm(0.4, 0.95, u), OV = S.k.ov, SEW = S.k.sew;
  const sew = (e) => (e <= 0.006 || e >= 0.016 ? 0 : band(e, 0.008, 0.014, 0.002) * (Math.sin(u * 520 + r * 260) > -0.3 ? 1 : 0));   // 車線：邊緣往裡面一點點的虛線
  const e1 = MIDr + 0.07 + 0.1 * sm(0.78, 0.97, u) - r;   // 鞋底上緣護片（>0＝在護片裡）
  if (!lace) { lay(OV, sm(-0.003, 0.003, e1) * sm(0.3, 0.4, u)); lay(SEW, sew(e1) * sm(0.32, 0.42, u)); }
  const e2 = 0.12 + 0.14 * sm(0.88, 0.42, r) - u;   // 鞋跟硬片（後面整片、下面往前多包一點）
  lay(C.heel, sm(-0.003, 0.003, e2)); lay(SEW, sew(e2) * sm(0.95, 0.85, h));
  if (S.pat && !lace) PAT[S.pat](u, r, s, r - MIDr, Math.max(0.02, r / Math.max(0.05, h) - MIDr), sm(-0.003, 0.003, e2));
  if (!lace && side > 0.25 && S.g !== 'none') {
    if (S.g === 'curve1') stripe(C, u, r, 0.02, 0.045, 0.15); else { stripe(C, u, r, -0.01, 0.03, 0.14); stripe(C, u, r, 0.085, 0.026, 0.18); }
  }
  if (lace) {   // 鞋舌＋一條一條的鞋帶＋鞋帶孔
    lay(S.k.tongue, 0.7);
    const q = ((u - 0.38) / 0.075) % 1;
    lay(S.k.lace, band(q, 0.12, 0.55, 0.06) * band(side, -1, 0.3, 0.05) * sm(0.37, 0.4, u) * sm(0.83, 0.8, u));
    lay(C.dot, band(q, 0.25, 0.45, 0.05) * band(side, 0.34, 0.41, 0.012) * sm(0.37, 0.4, u) * sm(0.83, 0.8, u));
  }
  lay(C.col, sm(0.955, 0.985, h) * sm(0.42, 0.34, u));   // 鞋口滾邊（深色內裡露出來的一圈）
}

// 畫一款：src＝原本鞋子貼圖（照片），geo＝鞋子模型；回傳畫好的畫布（襪子那塊原封不動，給 shoeTex 換襪子顏色）
const OUT = new Map();
// 12-29 iPhone 有其他真人時比賽中當掉的比例是跟電腦打的 4～5 倍，特殊球鞋只有真人會穿：位置圖男女各一份、一份 21 MB，原稿一款 4 MB，畫完就沒用了 → 15 秒沒再畫就放掉（做好的鞋子貼圖在 avatar-real.js，不受影響）
let idle = 0;
const later = () => { clearTimeout(idle); idle = setTimeout(shoeFree, 15000); idle?.unref?.(); };
export function shoeFree() { clearTimeout(idle); POS = new WeakMap(); for (const c of OUT.values()) c.width = c.height = 0; OUT.clear(); }
const keyOf = (geo, style) => style + '|' + geo.uuid;
export const shoeDone = (geo, style) => !SHOE_STYLES[style]?.c || OUT.has(keyOf(geo, style));
export function paintShoe(src, geo, style) { const g = work(src, geo, style); let r; do r = g.next(); while (!r.done); return r.value; }
// 12-29 分小段畫（慢手機一雙要 0.5 秒）：每做 ms 毫秒就等 rest() 讓畫面動。一雙一雙排著畫
let line = Promise.resolve();
export function paintShoeSoon(src, geo, style, rest, ms = 5) {
  const p = line.then(async () => { const g = work(src, geo, style); let r, t = performance.now(); while (!(r = g.next()).done) if (performance.now() - t > ms) { await rest(); t = performance.now(); } return r.value; });
  line = p.catch(() => {}); return p;
}
function* work(src, geo, style) {
  const S = SHOE_STYLES[style]; if (!S || !S.c) return null;
  const key = keyOf(geo, style); if (OUT.has(key)) return OUT.get(key);
  later(); if (!S.cc) S.cc = Object.fromEntries(Object.entries(S.c).map(([k, v]) => [k, hex(v)]));
  const C = S.cc; S.k ||= { mid: dark(C.mid, 0.82), mesh: dark(C.mesh, 0.88), ov: mix(C.up, C.heel, 0.6), sew: dark(C.heel, 0.7), tongue: mix(C.up, C.mesh, 0.5), lace: dark(C.lace, 0.97) };   // 每一點都一樣的顏色先算好
  const W = src.width, H = src.height, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);   // willReadFrequently＝畫布放記憶體：放顯示卡的話，做鞋子貼圖時讀回來手機一次停 0.3～0.4 秒
  const img = x.getImageData(0, 0, W, H), D = img.data; yield; const M = yield* posMap(geo, W, H);
  yield; let lumS = 0, lumN = 0; for (let k = 0; k < W * H; k += 7) if (M.K[k] === 1) { lumS += D[k * 4] + D[k * 4 + 1] + D[k * 4 + 2]; lumN++; } const avg = lumS / (lumN * 3) || 128;
  for (let y = 0; y < H; y++) { if (y % 4 === 0) yield; row(S, M, D, y * W, y * W + W, avg); }
  x.putImageData(img, 0, 0); OUT.set(key, c); later(); yield; return c;
}
function row(S, M, D, from, to, avg) {
  for (let k = from; k < to; k++) {
    if (M.K[k] !== 1) continue;
    const a = M.A; paint(S, a[k * 5], a[k * 5 + 1], a[k * 5 + 2], a[k * 5 + 3], a[k * 5 + 4]); const L = (D[k * 4] + D[k * 4 + 1] + D[k * 4 + 2]) / 3 / avg, d = 1 + (Math.min(1.12, Math.max(0.88, L)) - 1) * 0.5;
    D[k * 4] = Math.min(255, cr * 255 * d); D[k * 4 + 1] = Math.min(255, cg * 255 * d); D[k * 4 + 2] = Math.min(255, cb * 255 * d);
  }
}

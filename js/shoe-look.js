// 球鞋款式（2026-12-15 使用者：「類似 asics mizuno 那種球鞋 但不要直接抄襲」）
// 排球鞋的味道：鞋面漸層、側邊拼接片、鞋頭鞋跟補強片、跟鞋面不同色的中底、生膠色或彩色大底；花紋自己設計，不畫任何牌子的標誌或招牌線條。
// 做法：鞋子貼圖是一張攤開的照片 → 先算「貼圖上每一點是鞋子的哪裡」（位置圖，同一個模型只算一次），
//   每一款照位置畫顏色，再疊一點原本照片的明暗（網布洞、縫線、鞋底紋路），看起來還是真的鞋。
import * as THREE from 'three';

// c＝顏色表，p＝畫法（見下面 paint）；名字之後裝備面板會顯示
export const SHOE_STYLES = [
  { n: '基本款' },
  { n: '疾風・白藍', c: { up: '#F4F5F7', a: '#1F4FD8', b: '#27C3E8', heel: '#16244A', mid: '#F7F7F5', sole: '#B9773F', lace: '#16244A', line: '#27C3E8' }, p: 'swift' },
  { n: '烈焰・紅黑', c: { up: '#E2262B', a: '#FF7A1A', b: '#E2262B', heel: '#18181C', mid: '#F4F4F2', sole: '#18181C', lace: '#18181C', line: '#18181C' }, p: 'blaze' },
  { n: '夜影・黑黃', c: { up: '#1B1C20', a: '#2A2C33', b: '#1B1C20', heel: '#101114', mid: '#1B1C20', sole: '#D9F21C', lace: '#4A4D57', line: '#D9F21C' }, p: 'night' },
  { n: '櫻花・白粉', c: { up: '#FBF7F8', a: '#F59BB8', b: '#F8C9D8', heel: '#E86E96', mid: '#FBF7F8', sole: '#F59BB8', lace: '#E86E96', line: '#E86E96' }, p: 'swift' },
  { n: '極光・紫綠', c: { up: '#5B2FC9', a: '#5B2FC9', b: '#19D3B6', heel: '#2A1661', mid: '#F2F2F4', sole: '#2A1661', lace: '#F2F2F4', line: '#F2F2F4' }, p: 'fade' },
  { n: '純白', c: { up: '#F6F6F4', a: '#E2E3E6', b: '#E2E3E6', heel: '#E2E3E6', mid: '#F6F6F4', sole: '#C7C9CE', lace: '#B4B7BE', line: '#C7C9CE' }, p: 'swift' },
  { n: '閃電・藍黃', c: { up: '#13265E', a: '#FFD21F', b: '#FFD21F', heel: '#0C1838', mid: '#F4F4F2', sole: '#13265E', lace: '#F4F4F2', line: '#FFD21F' }, p: 'bolt' },
  { n: '海潮・青白', c: { up: '#F3F7F8', a: '#0E9FB5', b: '#7FD9E6', heel: '#0B5E6E', mid: '#0E9FB5', sole: '#F3F7F8', lace: '#0B5E6E', line: '#0B5E6E' }, p: 'tide' },
  { n: '日落・橘紫', c: { up: '#FF8A3D', a: '#FF5470', b: '#7A3BD1', heel: '#3A1A66', mid: '#FFE9D6', sole: '#3A1A66', lace: '#FFE9D6', line: '#FFE9D6' }, p: 'fade' },
];

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hex = (h) => { const c = new THREE.Color(h).getRGB({}, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };   // sRGB 0～1（貼圖本來就是 sRGB）
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

// 位置圖：每一點 [u 鞋跟 0→鞋頭 1, h 鞋底 0→鞋口 1, lat 內側 -1→外側 +1, ny 往上的程度]；mask 0＝沒有面、1＝鞋子、2＝襪子（右下角那塊，不畫）
const POS = new WeakMap();
function posMap(geo, W, H) {
  let M = POS.get(geo); if (M && M.W === W) return M;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, ix = geo.index.array, sock = (i) => uv.getX(i) > 0.76 && uv.getY(i) > 0.845;
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
  for (let i = 0; i < p.count; i++) { if (sock(i)) continue; const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const xc = (x0 + x1) / 2, xh = (x1 - x0) / 2, A = new Float32Array(W * H * 4), K = new Uint8Array(W * H);
  const NB = 24, TOP = new Float32Array(NB);   // 鞋口高度：每一段（鞋跟→鞋頭）最高點
  for (let i = 0; i < p.count; i++) { if (sock(i)) continue; const b = Math.min(NB - 1, Math.floor((p.getZ(i) - z0) / (z1 - z0) * NB)); TOP[b] = Math.max(TOP[b], (p.getY(i) - y0) / (y1 - y0)); }
  for (let b = 1; b < NB; b++) if (!TOP[b]) TOP[b] = TOP[b - 1];
  const top = (u) => { const f = Math.min(NB - 1.001, Math.max(0, u * NB - 0.5)), b = Math.floor(f); return TOP[b] + (TOP[Math.min(NB - 1, b + 1)] - TOP[b]) * (f - b); };
  const vals = (i) => { const u = (p.getZ(i) - z0) / (z1 - z0); return [u, Math.min(1, (p.getY(i) - y0) / (y1 - y0) / top(u)), (Math.abs(p.getX(i)) - xc) / xh, n.getY(i)]; };
  for (let t = 0; t < ix.length; t += 3) {
    const I = [ix[t], ix[t + 1], ix[t + 2]], P = I.map((i) => [uv.getX(i) * W, uv.getY(i) * H]), V = I.map(vals), kind = sock(I[0]) ? 2 : 1;
    const minX = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), maxX = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), maxY = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    const d = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]); if (Math.abs(d) < 1e-9) continue;
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5, a = ((P[1][1] - P[2][1]) * (px - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / d, b = ((P[2][1] - P[0][1]) * (px - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / d, c = 1 - a - b;
      if (a < -0.02 || b < -0.02 || c < -0.02) continue;
      const k = y * W + x; K[k] = kind; for (let q = 0; q < 4; q++) A[k * 4 + q] = V[0][q] * a + V[1][q] * b + V[2][q] * c;
    }
  }
  // 往外多塗幾圈（貼圖縮小、接縫處才不會露出原本照片的黑邊）
  for (let pass = 0; pass < 4; pass++) { const K2 = K.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (K[k]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (K[j] === 1) { K2[k] = 1; for (let q = 0; q < 4; q++) A[k * 4 + q] = A[j * 4 + q]; break; } } } K.set(K2); }
  M = { W, H, A, K }; POS.set(geo, M); return M;
}

// 一點的顏色：u 鞋跟 0→鞋頭 1、h 鞋底 0→鞋口 1、s 內側 -1→外側 +1、ny 朝上的程度
function paint(S, u, h, s, ny) {
  const C = S.cc, side = Math.abs(s), band = (y, lo, hi, e = 0.015) => sm(lo - e, lo + e, y) * (1 - sm(hi - e, hi + e, y));
  // 大底：最底下一圈＋腳底；排球鞋的大底在鞋頭往上包一點
  const OUT = 0.07 + 0.13 * sm(0.86, 0.98, u) * (ny > -0.2 ? 1 : 0);
  if (ny < -0.6 || h < OUT) return C.sole;
  // 中底：鞋跟厚、鞋頭薄；上緣一條細線
  const MID = 0.3 + 0.08 * sm(0.55, 0.05, u);
  if (h < MID) {
    let c = C.mid;
    if (S.p === 'blaze') c = mix(C.mid, C.line, sm(0.3, 0.05, u) * 0.9);   // 鞋跟那段中底黑
    if (S.p === 'night' || S.p === 'tide') c = mix(c, C.line, band(h, MID - 0.045, MID - 0.02, 0.008));
    if (S.p === 'fade') c = mix(c, C.b, band(h, OUT + 0.02, OUT + 0.045, 0.008) * sm(0.85, 0.7, u));
    return c;
  }
  const hu = (h - MID) / (1 - MID);   // 鞋面上的高度 0～1
  let c = S.p === 'fade' || S.p === 'blaze' ? mix(C.a, C.b, sm(0.95, 0.15, u)) : C.up;   // 漸層：鞋頭 a → 鞋跟 b
  const lace = ny > 0.3 && side < 0.42 && u > 0.36 && u < 0.84;   // 鞋帶區（腳背）
  if (!lace) {
    if (S.p === 'swift') {   // 疾風：中足到鞋跟一大片斜拼接，前面收尖，上緣細線
      const hi = 0.2 + 1.1 * (0.72 - u), f = sm(hi + 0.03, hi - 0.03, hu) * sm(0.78, 0.62, u) * sm(0.03, 0.12, u);
      c = mix(c, mix(C.a, C.b, sm(0.15, 0.65, u)), f);
      c = mix(c, C.line, band(hu, hi + 0.02, hi + 0.07, 0.012) * sm(0.74, 0.6, u) * sm(0.08, 0.16, u));
    }
    if (S.p === 'night') for (const k of [0, 0.2]) { const y = 0.1 + k + 0.9 * (0.72 - u); c = mix(c, C.line, band(hu, y - 0.035, y + 0.035, 0.012) * sm(0.15, 0.24, u) * sm(0.8, 0.66, u)); }
    if (S.p === 'bolt') { const z = 0.42 + 0.2 * Math.abs(((u * 5) % 2) - 1) - 0.1; c = mix(c, C.a, band(hu, z - 0.07, z + 0.07, 0.015) * sm(0.12, 0.2, u) * sm(0.86, 0.74, u)); }
    if (S.p === 'tide') for (const k of [0, 1, 2]) { const y = 0.15 + k * 0.22 + 0.05 * Math.sin(u * 16 + k * 1.7); c = mix(c, k === 1 ? C.a : C.b, band(hu, y - 0.045, y + 0.045, 0.012) * sm(0.1, 0.2, u) * sm(0.86, 0.72, u)); }
    if (S.p === 'blaze') { const y = 0.05 + 1.3 * (u - 0.12); c = mix(c, C.line, sm(y + 0.03, y - 0.03, hu) * sm(0.62, 0.52, u) * 0.95); }
    if (S.p === 'fade') c = mix(c, C.line, band(hu, 0.08, 0.13, 0.01) * sm(0.15, 0.25, u) * sm(0.85, 0.75, u));
  }
  // 鞋頭補強（包住腳趾那圈）、鞋跟補強（硬杯）
  c = mix(c, C.heel, sm(0.9, 0.95, u) * sm(0.3, 0.2, hu) * (S.p === 'blaze' ? 0 : 0.85));
  c = mix(c, C.heel, sm(0.17, 0.11, u) * sm(0.92, 0.8, hu));
  if (lace) {   // 鞋舌＋一條一條的鞋帶
    c = mix(c, mix(C.up, [0.5, 0.5, 0.52], 0.12), 0.6);
    const q = ((u - 0.38) / 0.075) % 1, bar = band(q, 0.12, 0.55, 0.06) * band(side, -1, 0.3, 0.06);
    c = mix(c, C.lace, bar * sm(0.37, 0.4, u) * sm(0.83, 0.8, u));
  }
  c = mix(c, C.heel, sm(0.95, 0.99, h) * sm(0.6, 0.45, u) * 0.7);   // 鞋口滾邊   // 鞋口內裡
  return c;
}

// 畫一款：src＝原本鞋子貼圖（照片），geo＝鞋子模型；回傳畫好的畫布（襪子那塊原封不動，給 shoeTex 換襪子顏色）
const OUT = new Map();
export function paintShoe(src, geo, style) {
  const S = SHOE_STYLES[style]; if (!S || !S.c) return null;
  const key = style + '|' + geo.uuid; if (OUT.has(key)) return OUT.get(key);
  if (!S.cc) S.cc = Object.fromEntries(Object.entries(S.c).map(([k, v]) => [k, hex(v)]));
  const W = src.width, H = src.height, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, W, H), D = img.data, M = posMap(geo, W, H);
  let lumS = 0, lumN = 0; for (let k = 0; k < W * H; k += 7) if (M.K[k] === 1) { lumS += D[k * 4] + D[k * 4 + 1] + D[k * 4 + 2]; lumN++; } const avg = lumS / (lumN * 3) || 128;
  for (let k = 0; k < W * H; k++) {
    if (M.K[k] !== 1) continue;
    const a = M.A, col = paint(S, a[k * 4], a[k * 4 + 1], a[k * 4 + 2], a[k * 4 + 3]), L = (D[k * 4] + D[k * 4 + 1] + D[k * 4 + 2]) / 3 / avg, d = 1 + (Math.min(1.25, Math.max(0.7, L)) - 1) * 0.32;
    D[k * 4] = Math.min(255, col[0] * 255 * d); D[k * 4 + 1] = Math.min(255, col[1] * 255 * d); D[k * 4 + 2] = Math.min(255, col[2] * 255 * d);
  }
  x.putImageData(img, 0, 0); OUT.set(key, c); return c;
}

// 第七天限量 T 恤：黑、白兩色，四款字可選（一款一個位置）。
// 畫布座標跟 jersey.js 的 drawJerseyTorso 一樣：寬 w＝整圈身體，正面中心 x＝w/2，背面中心在 x＝0 和 x＝w（接縫兩邊各一半）。
// 字體用 LXGW WenKai TC（楷書，有繁體），再加飛白、墨點做出毛筆感；花紋都是自己畫的，不照任何參考圖。

import { J2027, draw2027, ready2027, load2027 } from './jersey-2027.js';

export const LIMITED_TEES = [
  { text: '一接懸命', role: 'LIBERO', ink: '#F4F1EA', accent: '#D8262E', deco: 'enso', white: { ink: '#161616', accent: '#D8262E' } },
  { text: '神隼狂舉', role: 'SETTER', ink: '#E9EEF2', accent: '#3FB7C9', deco: 'wing', white: { ink: '#161616', accent: '#1C8FA3' } },
  { text: '禁止通行', role: 'BLOCKER', ink: '#F2C230', accent: '#9E1B22', deco: 'cross', white: { ink: '#161616', accent: '#E2A812' } },
  { text: '一鎚定音', role: 'SPIKER', ink: '#FFFFFF', accent: '#1E7BFF', deco: 'bolt', white: { ink: '#0E2C6B', accent: '#1E7BFF' } },
];
// 兩種底色：黑 T、白 T（白 T 的字和裝飾色換成 white 裡的）
export const LIMITED_COLORS = { black: '#121212', white: '#F4F3EF' };
export const LIMITED_BODY = LIMITED_COLORS.black;
export const LIMITED_FONT = 'LXGW WenKai TC';
// 第 5 款（tee＝4）＝盃賽獎品「2027」白球衣，花紋在 js/jersey-2027.js；不能在七天任務領，前四名才有（supabase/099）
export const TEE_CUP = 4;
// 要等什麼才畫得完整：獎品等圖，其他款等字型
export const teeReady = (kind) => (kind === TEE_CUP ? ready2027() : limitedFontsReady());
export const ensureTee = (kind) => (kind === TEE_CUP ? load2027() : ensureLimitedFonts());
export const teeBase = (kind) => (kind === TEE_CUP ? { body: J2027.body, trim: J2027.trim, sleeve: J2027.sleeve } : { body: LIMITED_BODY, trim: '#222222' });

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// 一個毛筆字：先畫在小畫布上，挖掉幾條飛白，再貼回去
function brushChar(x, ch, cx, cy, size, color, rot, r, bold = 0.05) {
  const n = Math.ceil(size * 1.5), c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  g.translate(n / 2, n / 2); g.rotate(rot); g.scale(1 + (r() - 0.5) * 0.08, 1 + (r() - 0.5) * 0.08);
  g.font = `700 ${size}px "${LIMITED_FONT}"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  g.lineJoin = 'round'; g.strokeStyle = color; g.lineWidth = size * bold; g.strokeText(ch, 0, 0); g.fillText(ch, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';   // 飛白：斜斜的細刷痕
  for (let i = 0; i < 26; i++) {
    const y = r() * n, len = n * (0.2 + r() * 0.5), x0 = r() * n - len * 0.3;
    g.strokeStyle = `rgba(0,0,0,${0.35 + r() * 0.5})`; g.lineWidth = 0.6 + r() * size * 0.012;
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y - len * 0.18); g.stroke();
  }
  x.drawImage(c, cx - n / 2, cy - n / 2);
  x.fillStyle = color;   // 墨點
  for (let i = 0; i < 4; i++) { const a = r() * 7, d = size * (0.55 + r() * 0.35); x.globalAlpha = 0.7; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, size * (0.008 + r() * 0.02), 0, 7); x.fill(); }
  x.globalAlpha = 1;
}

// 毛筆粗線（裝飾用）：沿著點串畫，越後面越細，帶飛白
function brushStroke(x, pts, width, color, r) {
  x.save(); x.strokeStyle = color; x.lineCap = 'round';
  for (let k = 0; k < 9; k++) {   // 好幾條細線疊起來，邊緣就會毛毛的
    const off = (k / 8 - 0.5) * width, a = 0.55 + r() * 0.45;
    x.globalAlpha = a; x.lineWidth = width * (0.16 + r() * 0.1);
    x.beginPath();
    pts.forEach(([px, py, nx, ny, t], i) => { const o = off * (1 - t * 0.7); const X = px + nx * o, Y = py + ny * o; i ? x.lineTo(X, Y) : x.moveTo(X, Y); });
    x.stroke();
  }
  x.restore();
}
function circlePts(cx, cy, rad, a0, a1, n = 60) {
  const p = []; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + (a1 - a0) * t; p.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, Math.cos(a), Math.sin(a), t]); } return p;
}
function linePts(x0, y0, x1, y1, n = 30) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, p = [];
  for (let i = 0; i <= n; i++) { const t = i / n; p.push([x0 + dx * t, y0 + dy * t, nx, ny, t]); } return p;
}

// 背面大圖後面的裝飾
function deco(x, kind, cx, cy, s, col, r) {
  if (kind === 'enso') brushStroke(x, circlePts(cx, cy, s * 0.95, -2.2, 3.6), s * 0.22, col, r);   // 一圈沒封口的紅色圓
  else if (kind === 'wing') {   // 隼的翅膀：一排往外甩的羽毛
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const y = cy - s * 0.55 + i * s * 0.17, x0 = cx + side * s * 0.35, len = s * (1.05 - i * 0.09);
      brushStroke(x, linePts(x0, y, x0 + side * len, y - s * (0.35 - i * 0.02)), s * 0.07, col, r);
    }
  } else if (kind === 'cross') {   // 兩筆交叉：禁止
    brushStroke(x, linePts(cx - s * 0.95, cy - s * 0.95, cx + s * 0.95, cy + s * 0.95), s * 0.3, col, r);
    brushStroke(x, linePts(cx + s * 0.95, cy - s * 0.95, cx - s * 0.95, cy + s * 0.95), s * 0.3, col, r);
  } else if (kind === 'bolt') {   // 閃電劈下來
    const p = [[0.55, -1.15], [-0.05, -0.1], [0.25, -0.05], [-0.5, 1.15]].map(([a, b]) => [cx + a * s, cy + b * s]);
    for (let i = 0; i < p.length - 1; i++) brushStroke(x, linePts(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]), s * (0.2 - i * 0.04), col, r);
  }
}

// 紅色小印章「限量」
function seal(x, cx, cy, s, r, body) {
  x.save(); x.translate(cx, cy); x.rotate(-0.06);
  x.fillStyle = '#C8231F'; x.fillRect(-s / 2, -s / 2, s, s);
  x.font = `700 ${s * 0.4}px "${LIMITED_FONT}"`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = body;   // 印章的字用衣服底色（不挖洞，貼圖疊上去才不會透出底下的東西）
  x.fillText('限', 0, -s * 0.2); x.fillText('量', 0, s * 0.22);
  x.restore();
}

// 整件 T 恤（kind＝0～3）；num 先不印（T 恤款），留著參數以後要加號碼再用
// color＝'black'（預設）或 'white'
export function drawLimitedTee(x, w, h, kind, num, color = 'black') {
  if (kind === TEE_CUP) return draw2027(x, w, h);
  const base = LIMITED_TEES[kind] || LIMITED_TEES[0], r = rng(0x5EED + kind * 977);
  const body = LIMITED_COLORS[color] || LIMITED_COLORS.black, t = color === 'white' ? { ...base, ...base.white } : base;
  const bold = color === 'white' ? 0.075 : 0.05;   // 白底深色字看起來比較細（黑底白字會暈開），筆畫加粗才像毛筆
  x.fillStyle = body; x.fillRect(0, 0, w, h);
  // 正面：胸口一行小字＋英文位置
  const fs = w * 0.056, fx = w * 0.5, fy = h * 0.34;
  [...t.text].forEach((ch, i) => brushChar(x, ch, fx + (i - 1.5) * fs * 1.05, fy, fs, t.ink, (r() - 0.5) * 0.1, r, bold));
  x.save(); x.font = `${w * 0.024}px Anton`; x.textAlign = 'center'; x.fillStyle = t.accent; x.fillText(t.role + ' · VOLLEYBALL', fx, fy + fs * 1.05); x.restore();
  // 正面下擺右下角（看的人的右邊）小字 2026
  x.save(); x.font = `${w * 0.02}px Anton`; x.textAlign = 'right'; x.fillStyle = t.ink; x.globalAlpha = 0.9; x.fillText('2026', fx + w * 0.135, h * 0.965); x.restore();
  // 背面：裝飾在後、四個大字分兩直行（右行先讀），印章在左下
  for (const bx of [0, w]) {
    const s = w * 0.125, cy = h * 0.5;
    deco(x, t.deco, bx, cy, s, t.accent, rng(0xDEC0 + kind));
    const ch = [...t.text], cs = w * 0.095, rr = rng(0xB0 + kind * 31);
    const cols = [[bx + cs * 0.55, [ch[0], ch[1]]], [bx - cs * 0.55, [ch[2], ch[3]]]];
    cols.forEach(([cx, pair], ci) => pair.forEach((c, i) => brushChar(x, c, cx, cy + (i - 0.5) * cs * 1.08 + (ci ? cs * 0.18 : -cs * 0.1), cs, t.ink, (rr() - 0.5) * 0.16, rr, bold)));
    seal(x, bx - cs * 1.25, cy + cs * 1.2, w * 0.028, rr, body);
    x.save(); x.font = `${w * 0.024}px Anton`; x.textAlign = 'center'; x.fillStyle = t.ink; x.globalAlpha = 0.85; x.fillText(t.role, bx, h * 0.9); x.restore();
  }
}

// 遊戲裡穿的時候：楷書和 Anton 只下載這件衣服用到的字（沒下載好就先畫，好了再重畫）
const TEE_TEXT = LIMITED_TEES.map((t) => t.text + t.role).join('') + '限量2026PLAY ONE7';
let teeFonts = null;
export const limitedFontsReady = () => teeFonts === true;
export function ensureLimitedFonts() {
  if (teeFonts === true || typeof document === 'undefined' || !document.fonts) return Promise.resolve(true);
  if (teeFonts) return teeFonts;
  teeFonts = new Promise((ok) => {
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@700&family=Anton&text=' + encodeURIComponent(TEE_TEXT) + '&display=swap';
    l.onload = () => ok(); l.onerror = () => ok(); document.head.append(l);
  }).then(() => Promise.race([Promise.all([document.fonts.load(`700 64px "${LIMITED_FONT}"`, TEE_TEXT), document.fonts.load('64px Anton', 'LIBERO20267')]), new Promise((ok) => setTimeout(ok, 6000))]))
    .catch(() => {}).then(() => { teeFonts = true; return true; });
  return teeFonts;
}

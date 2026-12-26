// 噴漆（12-07）：內建圖案，全部用畫布畫（不用圖檔），遊戲貼圖和「球衣與裝備 → 噴漆」縮圖共用
//   選哪一張只存在這台裝置（vb.spray）；別人看到的是你噴出去時送的圖案代號，不會傳圖片
export const SPRAY_KEY = 'vb.spray';
const C = { red: '#F2542D', teal: '#17B3A3', yellow: '#FFC93C', navy: '#1B2A4A', white: '#FFF8EC', pink: '#FF7AA8' };
const FONT = (px) => `900 ${px}px Anton, Impact, "Arial Black", "Microsoft JhengHei", "PingFang TC", sans-serif`;

function outlineText(g, text, x, y, px, fill, stroke, lw = px * 0.16) {
  g.font = FONT(px); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = lw; g.strokeStyle = stroke; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
}
function star(g, cx, cy, n, r0, r1, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, r = i % 2 ? r1 : r0; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}
function ball(g, cx, cy, r) {   // 排球：三組彎曲色帶繞成風車（黃、藍、白），外加高光
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = C.white; g.fill(); g.clip();
  g.lineWidth = r * 0.06; g.strokeStyle = C.navy; g.lineJoin = 'round';
  const cols = [C.yellow, '#2F6FD6', C.yellow];
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 3, ox = cx + Math.cos(a) * r * 1.02, oy = cy + Math.sin(a) * r * 1.02;
    g.beginPath(); g.arc(ox, oy, r * 1.02, 0, Math.PI * 2); g.arc(ox, oy, r * 0.68, 0, Math.PI * 2, true);
    g.fillStyle = cols[i]; g.fill('evenodd'); g.stroke();
  }
  const hl = g.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 0, cx - r * 0.4, cy - r * 0.45, r * 0.9);
  hl.addColorStop(0, 'rgba(255,255,255,.55)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = hl; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.restore(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.lineWidth = r * 0.09; g.strokeStyle = C.navy; g.stroke();
}
const DRAW = {
  ball(g) { ball(g, 128, 128, 96); },
  ace(g) {
    g.fillStyle = C.red; star(g, 128, 128, 12, 120, 82, 0.13); g.fill(); g.lineWidth = 8; g.strokeStyle = C.navy; g.stroke();
    g.save(); g.translate(128, 132); g.transform(1, 0, -0.18, 1, 0, 0); outlineText(g, 'ACE', 0, 0, 100, C.yellow, C.navy); g.restore();
  },
  block(g) {   // 攔網：八角形「禁止通行」（一行）
    g.fillStyle = C.red; g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; g.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116); } g.closePath();
    g.fill(); g.lineWidth = 10; g.strokeStyle = C.white; g.stroke();
    outlineText(g, '禁止通行', 128, 130, 46, C.white, C.navy, 8);
  },
  boom(g) {   // 重扣：球＋速度線＋BOOM
    g.lineCap = 'round'; g.strokeStyle = C.teal;
    for (const [y, l, w] of [[70, 110, 14], [110, 140, 18], [150, 120, 14]]) { g.lineWidth = w; g.beginPath(); g.moveTo(20, y + 30); g.lineTo(20 + l, y); g.stroke(); }
    ball(g, 168, 92, 62);
    g.save(); g.translate(128, 200); g.rotate(-0.08); outlineText(g, 'BOOM', 0, 0, 70, C.yellow, C.red, 12); g.restore();
  },
  gg(g) {
    g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2); g.fillStyle = C.teal; g.fill(); g.lineWidth = 10; g.strokeStyle = C.navy; g.stroke();
    outlineText(g, 'GG', 128, 136, 120, C.white, C.navy, 14);
  },
  wink(g) {   // 眨眼吐舌笑臉
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fillStyle = C.yellow; g.fill(); g.lineWidth = 10; g.strokeStyle = C.navy; g.stroke();
    g.fillStyle = C.navy; g.beginPath(); g.ellipse(90, 100, 13, 20, 0, 0, Math.PI * 2); g.fill();
    g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(148, 102); g.quadraticCurveTo(166, 86, 184, 102); g.stroke();
    g.beginPath(); g.moveTo(70, 150); g.quadraticCurveTo(128, 200, 186, 150); g.stroke();
    g.beginPath(); g.ellipse(140, 180, 20, 24, 0, 0, Math.PI); g.fillStyle = C.pink; g.fill(); g.lineWidth = 6; g.stroke();
  },
  crown(g) {
    g.beginPath(); g.moveTo(34, 190); g.lineTo(24, 78); g.lineTo(80, 128); g.lineTo(128, 52); g.lineTo(176, 128); g.lineTo(232, 78); g.lineTo(222, 190); g.closePath();
    g.fillStyle = C.yellow; g.fill(); g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = C.navy; g.stroke();
    g.fillStyle = C.red; for (const [x, y] of [[24, 78], [128, 52], [232, 78]]) { g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); g.stroke(); }
    g.fillStyle = C.navy; g.fillRect(40, 196, 176, 24);
    outlineText(g, 'MVP', 128, 158, 52, C.white, C.navy, 9);
  },
  veg(g) {   // 對面好菜：一把小白菜（稍微寫實，不寫字）——白色長梗、上面皺皺的綠葉，從同一個根散開
    let sd = 11; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const leaf = (ang, L, W, dark, ph) => {
      g.save(); g.translate(128, 240); g.rotate(ang);
      const y0 = -L * 0.42, y1 = -L;   // 葉片從梗的上半段開始長到頂
      const stalkW = (y) => 12 - (-y / L) * 7;   // 梗：下面寬、往上細
      // 梗
      const S = new Path2D(); S.moveTo(-stalkW(0), -2); for (let y = 0; y >= y0 - 20; y -= 4) S.lineTo(-stalkW(y), y); for (let y = y0 - 20; y <= 0; y += 4) S.lineTo(stalkW(y), y); S.quadraticCurveTo(0, 6, -stalkW(0), -2); S.closePath();
      let gr = g.createLinearGradient(-13, 0, 13, 0); gr.addColorStop(0, '#C9DBB2'); gr.addColorStop(0.45, '#FBFDF4'); gr.addColorStop(1, '#D6E5C2'); g.fillStyle = gr; g.fill(S);
      g.strokeStyle = 'rgba(150,175,120,.55)'; g.lineWidth = 1.2; for (const f of [-0.45, 0.4]) { g.beginPath(); for (let y = -4; y >= y0; y -= 6) g.lineTo(f * stalkW(y), y); g.stroke(); }
      g.lineWidth = 2; g.strokeStyle = '#8FA57A'; g.stroke(S);
      // 葉片：邊緣波浪皺摺
      const B = new Path2D(), N = 48, half = (t) => W * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.75) * (0.55 + 0.45 * t), edge = (t, side) => half(t) + (t > 0.08 ? Math.sin(t * 44 + ph + side) * 3.2 + (rr() - 0.5) * 3 : 0);
      B.moveTo(0, y0); for (let k = 1; k <= N; k++) { const t = k / N; B.lineTo(edge(t, 0), y0 + (y1 - y0) * t); } for (let k = N; k >= 0; k--) { const t = k / N; B.lineTo(-edge(t, 2), y0 + (y1 - y0) * t); } B.closePath();
      g.save(); g.clip(B);
      gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#BFDF84'); gr.addColorStop(0.35, '#7DB653'); gr.addColorStop(1, '#4B8A34'); g.fillStyle = gr; g.fillRect(-W - 10, y1 - 10, W * 2 + 20, y0 - y1 + 20);
      gr = g.createLinearGradient(-W, 0, W, 0); gr.addColorStop(0, `rgba(20,55,12,${0.3 + dark})`); gr.addColorStop(0.5, `rgba(20,55,12,${dark * 0.6})`); gr.addColorStop(1, 'rgba(255,255,230,.06)'); g.fillStyle = gr; g.fillRect(-W - 10, y1 - 10, W * 2 + 20, y0 - y1 + 20);
      for (let k = 0; k < 110; k++) {   // 皺摺：一點暗、一點亮
        const t = rr(), x = (rr() * 2 - 1) * half(t) * 0.95, y = y0 + (y1 - y0) * t, r = 3 + rr() * 4, a = rr() * 6;
        g.lineWidth = 1.6; g.strokeStyle = 'rgba(25,60,15,.32)'; g.beginPath(); g.arc(x, y, r, a, a + 1.8); g.stroke();
        g.strokeStyle = 'rgba(225,245,190,.35)'; g.beginPath(); g.arc(x + 1, y + 1, r, a + 3, a + 4.4); g.stroke();
      }
      g.lineCap = 'round';   // 葉脈：主脈白、側脈往上彎
      for (let k = 0; k < 9; k++) { const t = 0.12 + k * 0.095, y = y0 + (y1 - y0) * t, w = half(t); for (const sgn of [-1, 1]) { g.lineWidth = 2.6 - k * 0.15; g.strokeStyle = 'rgba(236,246,214,.5)'; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(sgn * w * 0.45, y - 6, sgn * w * 0.92, y - 22); g.stroke(); } }
      g.restore();
      g.lineWidth = 2.2; g.strokeStyle = '#2E5A24'; g.lineJoin = 'round'; g.stroke(B);
      const M = new Path2D(); M.moveTo(-6, y0 + 4); M.quadraticCurveTo(-3, (y0 + y1) / 2, 0, y1 + 16); M.quadraticCurveTo(3, (y0 + y1) / 2, 6, y0 + 4); M.closePath();   // 主脈接著白梗往上
      gr = g.createLinearGradient(-6, 0, 6, 0); gr.addColorStop(0, '#DDE9C6'); gr.addColorStop(0.5, '#FAFDF2'); gr.addColorStop(1, '#DDE9C6'); g.fillStyle = gr; g.fill(M);
      g.restore();
    };
    leaf(-0.42, 196, 48, 0.12, 0.5); leaf(0.4, 204, 48, 0.1, 2.1); leaf(-0.15, 222, 52, 0.05, 1.3); leaf(0.16, 214, 50, 0, 3.4);
    g.beginPath(); g.ellipse(128, 242, 22, 5, 0, 0, Math.PI * 2); g.fillStyle = '#E9EFD9'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#8FA57A'; g.stroke();   // 切口
  },
  qmark(g) {   // 12-16 使用者「我要送一個問號的噴漆」「隊友沒打好可以去噴問號」：點 Threads（大廳上面那一排、系統郵件）就送，supabase/049_follow_spray.sql
    const q = (x, y, px, rot, fill) => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `900 ${px}px "Arial Black", "Segoe UI Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText('?'), x0 = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y0 = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;   // 照字實際的框置中（使用者：問號沒置中）
      g.lineWidth = px * 0.14; g.strokeStyle = C.navy; g.strokeText('?', x0, y0); g.fillStyle = fill; g.fillText('?', x0, y0); g.restore(); };
    q(128, 128, 220, 0, C.yellow);   // 使用者：「不要兩邊的問號，一個大問號就好」
  },
  mybad(g) {   // 12-17「我的我的」（失誤認錯：排球人只會說我的我的）：半身大頭抓頭＋汗滴；邀請好友完成新手教學才送，supabase/055_invite_spray.sql；草稿 volleygame\噴漆草稿
    const line = (pts, w) => { g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = C.navy; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    g.fillStyle = C.navy;
    g.beginPath(); g.moveTo(10, 256); g.bezierCurveTo(12, 210, 42, 194, 98, 192); g.bezierCurveTo(154, 194, 184, 210, 186, 256); g.closePath(); g.fill();   // 肩膀
    line([[92, 186], [98, 166]], 36);   // 脖子
    g.beginPath(); g.arc(98, 134, 54, 0, Math.PI * 2); g.fill();   // 大頭
    line([[150, 214], [212, 134]], 34); line([[212, 134], [162, 102]], 28);   // 手肘抬高抓頭（使用者：不要白邊、不要手指）
    g.save(); g.translate(146, 96); g.rotate(-0.35); g.beginPath(); g.ellipse(0, 0, 24, 19, 0, 0, Math.PI * 2); g.fillStyle = C.navy; g.fill(); g.restore();   // 手掌
    g.fillStyle = C.teal; g.strokeStyle = C.navy; g.lineWidth = 4;   // 汗滴
    for (const [x, y, r] of [[28, 112, 11], [20, 152, 8], [196, 84, 9]]) { g.beginPath(); g.moveTo(x, y - r * 2); g.quadraticCurveTo(x + r * 1.3, y, x, y + r); g.quadraticCurveTo(x - r * 1.3, y, x, y - r * 2); g.fill(); g.stroke(); }
    g.save(); g.translate(96, 38); g.rotate(-0.05);   // 對話框「我的我的」
    g.beginPath(); g.roundRect(-72, -28, 144, 56, 22); g.moveTo(12, 20); g.lineTo(-10, 50); g.lineTo(-24, 20);
    g.lineWidth = 16; g.strokeStyle = C.navy; g.lineJoin = 'round'; g.stroke(); g.fillStyle = C.yellow; g.fill();
    outlineText(g, '我的我的', 0, 2, 34, C.red, C.navy, 6); g.restore();
  },
  fire(g) {   // 火焰 NICE
    const flame = (s, col) => { g.save(); g.translate(128, 196); g.scale(s, s); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-90, 0, -96, -80, -50, -120); g.bezierCurveTo(-46, -80, -20, -76, -18, -96); g.bezierCurveTo(-24, -140, 0, -170, 26, -186); g.bezierCurveTo(16, -140, 70, -120, 70, -80); g.bezierCurveTo(80, -100, 74, -116, 70, -124); g.bezierCurveTo(110, -80, 96, 0, 0, 0); g.closePath(); g.fillStyle = col; g.fill(); g.lineWidth = 9 / s; g.strokeStyle = C.navy; g.stroke(); g.restore(); };
    flame(1, C.red); flame(0.6, C.yellow);
    g.save(); g.translate(128, 212); g.rotate(-0.06); outlineText(g, 'NICE', 0, 0, 62, C.white, C.navy, 11); g.restore();
  },
};
// 12-07 使用者：先只留這三款，當七天任務第 2、4、6 天的禮物（supabase/038_week_sprays.sql）
//   其他畫好的（ball、boom、gg、wink、crown、fire）先收起來，DRAW 裡留著，之後要開放再加回這裡
export const SPRAYS = {
  ace: { name: 'ACE', from: '七天任務第 2 天' }, block: { name: '禁止通行', from: '七天任務第 4 天' }, veg: { name: '對面好菜', from: '七天任務第 6 天' },
  qmark: { name: '問號', from: '追蹤 Threads，到系統郵件領' },
  mybad: { name: '我的我的', from: '邀請好友完成新手教學' },   // 12-17 系統郵件「邀請好友送噴漆」（js/invite.js）
};
export const SPRAY_IDS = Object.keys(SPRAYS);

// 小亂數（同一個代號每次畫出來都一樣）
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// 畫一張噴漆：邊緣加一圈噴霧點、整張帶點顆粒，看起來像噴上去的
export function drawSpray(id, size = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'); if (!g) return cv;
  g.save(); g.scale(size / 256, size / 256);
  const r = rng([...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  (DRAW[id] || DRAW.ball)(g);
  g.restore();
  // 噴霧：在畫好的形狀周圍灑小點
  const img = g.getImageData(0, 0, size, size), a = img.data, n = size * size, out = new Uint8ClampedArray(a);
  const sc = size / 256;
  for (let k = 0; k < 2400 * sc * sc; k++) {
    const x = (r() * size) | 0, y = (r() * size) | 0, i = (y * size + x) * 4;
    if (a[i + 3] > 0) continue;
    const dx = Math.round((r() - 0.5) * 10 * sc), dy = Math.round((r() - 0.5) * 10 * sc), x2 = x + dx, y2 = y + dy;
    if (x2 < 0 || y2 < 0 || x2 >= size || y2 >= size) continue;
    const j = (y2 * size + x2) * 4; if (a[j + 3] < 200) continue;
    out[i] = a[j]; out[i + 1] = a[j + 1]; out[i + 2] = a[j + 2]; out[i + 3] = 90 + r() * 120;
  }
  for (let p = 0; p < n; p++) { const i = p * 4; if (out[i + 3] > 0 && r() < 0.06) out[i + 3] *= 0.55; }   // 顆粒
  img.data.set(out); g.putImageData(img, 0, 0);
  return cv;
}

// 擁有哪些：帳號裡的（七天任務面板讀到時存一份在 vb.sprays）；測試站全部都能用（跟 js/ball-look.js 的 TEST_SITE 同一條規則）
const OWN_KEY = 'vb.sprays';
export const SPRAY_TEST_SITE = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export function ownedSprays() {
  if (SPRAY_TEST_SITE) return SPRAY_IDS.slice();
  try { const v = JSON.parse(localStorage.getItem(OWN_KEY) || '[]'); return Array.isArray(v) ? v.filter((k) => SPRAYS[k]) : []; } catch (_) { return []; }
}
export function setOwnedSprays(list) { try { localStorage.setItem(OWN_KEY, JSON.stringify((list || []).filter((k) => SPRAYS[k]))); } catch (_) { /* ignore */ } }
export function addOwnedSpray(k) { if (SPRAYS[k]) setOwnedSprays([...new Set([...ownedSprays(), k])]); }
// 正在用的：選過而且有的；沒選過就用第一張有的；一張都沒有＝''
export function mySpray() {
  const own = ownedSprays();
  try { const v = localStorage.getItem(SPRAY_KEY); if (v && own.includes(v)) return v; } catch (_) { /* ignore */ }
  return own[0] || '';
}
export function setMySpray(id) { if (!SPRAYS[id]) return; try { localStorage.setItem(SPRAY_KEY, id); } catch (_) { /* ignore */ } }

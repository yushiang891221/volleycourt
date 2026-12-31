// 盃賽獎品球衣「2027」：白底、正面 2（排球）27、背面羊頭撞破球衣（2027 羊年），黑連肩袖、金領口金袖口。元旦盃前四名才有。
//   12-31 使用者：「不夠帥」「這是遊戲」「要確保圖片品質，不是向量圖形」「用 blender 畫」「羊頭不要那麼恐怖、不要那麼立體寫實」「2027 在前面、羊頭在後面」「不要寫 champion」「前面不要裂痕」「裂痕再少一點」（背面只留羊旁邊一圈）「新的羊比較好，但顏色配色原本 blender 的比較好」（黑金紅）
//   圖是 Blender 建模上色算出來的（交接/角色工具/造型間/獎品2027/ram2.py、compose2.py），已經照布料每個高度拉長多少先壓過，穿上身球才是圓的。
//   畫布座標跟 jersey.js 的 drawJerseyTorso 一樣：正面中心 x＝w/2，背面中心在 x＝0 和 x＝w（接縫兩邊各一半）。
export const J2027 = { name: '2027', body: '#FBFAF6', ink: '#0B1B3A', hot: '#D8330A', sun: '#FFA400', trim: '#A87400', sleeve: '#0A0A0F' };   // trim 看起來比較暗：遊戲燈光會變亮，畫面上才是金色

// 排球：一格一格算出 18 片（六個面、每面三條，相鄰的面方向錯開），跟真的球一樣，不用圖檔
let ball = null;
export function ball2027(size = 384) {
  if (ball && ball.width === size) return ball;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), im = g.createImageData(size, size), D = im.data, rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const INK = rgb(J2027.ink), COL = [rgb(J2027.sun), rgb('#FFFFFF'), rgb(J2027.hot)];
  const ax = -0.5, ay = 0.62, az = 0.2, [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  const SEAM = 0.036, RIM = 0.925, SS = 3, at = (u, v) => {   // u、v＝-1～1；回傳顏色，球外面回 null
    const d = u * u + v * v; if (d > 1) return null; if (d > RIM * RIM) return INK;
    let x = u / RIM, y = -v / RIM, z = Math.sqrt(Math.max(0, 1 - x * x - y * y)), t;
    t = x * cz - y * sz; y = x * sz + y * cz; x = t; t = x * cy + z * sy; z = -x * sy + z * cy; x = t; t = y * cx - z * sx; z = y * sx + z * cx; y = t;
    const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), k = X >= Y && X >= Z ? 0 : Y >= Z ? 1 : 2, m = [X, Y, Z][k];
    const Q = (n) => Math.atan(n / m) / (Math.PI / 4), a = k === 0 ? Q(y) : k === 1 ? Q(z) : Q(x), b = k === 0 ? Q(z) : k === 1 ? Q(x) : Q(y);   // a＝橫過三條的方向
    if (1 - Math.abs(a) < SEAM || 1 - Math.abs(b) < SEAM || Math.abs(Math.abs(a) - 1 / 3) < SEAM) return INK;
    return COL[a < -1 / 3 ? 0 : a < 1 / 3 ? 1 : 2];
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let r = 0, gg = 0, b = 0, n = 0;
    for (let p = 0; p < SS; p++) for (let q = 0; q < SS; q++) { const s = at(((i + (p + 0.5) / SS) / size) * 2 - 1, ((j + (q + 0.5) / SS) / size) * 2 - 1); if (s) { r += s[0]; gg += s[1]; b += s[2]; n++; } }
    if (n) { const o = (j * size + i) * 4; D[o] = r / n; D[o + 1] = gg / n; D[o + 2] = b / n; D[o + 3] = Math.round((n / (SS * SS)) * 255); }
  }
  g.putImageData(im, 0, 0); return (ball = c);
}

// 一排「2 球 2 7」；W＝整排多寬（照寬度縮放：手臂垂下來也遮不到頭尾的字），球跟數字一樣高
function row(x, cx, cy, W) {
  x.save(); x.font = '200px Anton, Impact, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  const m2 = x.measureText('2'), w2 = m2.width, w7 = x.measureText('7').width, H = m2.actualBoundingBoxAscent || 172, gap = H * 0.05, k = W / (w2 * 2 + w7 + H + gap * 3), h = H * k, base = cy + h / 2; let px = cx - W / 2;
  x.font = `${200 * k}px Anton, Impact, sans-serif`;
  const put = (t, w) => { x.fillStyle = J2027.ink; x.fillText(t, px, base); px += (w + gap) * k; };
  put('2', w2); x.drawImage(ball2027(), px, cy - h / 2, h, h); px += h + gap * k; put('2', w2); put('7', w7);
  x.restore(); return h;
}
// 整件的圖：有人穿才下載。還沒到＝先畫白的，抓不到＝改用下面程式畫的簡單版（字和球）
export const ART = { img: null, bad: false, wait: null };
export const ready2027 = () => !!ART.img || ART.bad;
export function load2027() {
  if (ready2027() || typeof Image === 'undefined') return Promise.resolve();
  return (ART.wait ||= new Promise((ok) => {
    const m = new Image(); m.onload = () => (m.decode ? m.decode().catch(() => {}) : Promise.resolve()).then(() => { ART.img = m; ok(); });   // 先在背景解開，畫上去時才不會頓
    m.onerror = () => { ART.bad = true; ok(); };
    m.src = new URL('../assets/img/tee2027.webp?v=3', import.meta.url).href;
  }));
}
export function draw2027(x, w, h) {
  x.fillStyle = J2027.body; x.fillRect(0, 0, w, h);
  if (ART.img) { x.drawImage(ART.img, 0, 0, w, h); return; }
  if (!ART.bad) return;
  const small = (t, cx, y, s, col) => { x.save(); x.font = `${s}px Anton, Impact, sans-serif`; x.textAlign = 'center'; x.fillStyle = col; if ('letterSpacing' in x) x.letterSpacing = `${s * 0.18}px`; x.fillText(t, cx, y); x.restore(); };
  const put = (cx, cy, W, s) => { const H = row(x, cx, cy, W); small('PLAY ONE', cx, cy + H / 2 + s * 1.9, s, J2027.hot); };
  put(w / 2, h * 0.40, w * 0.23, w * 0.021);   // 造型部門試過四種：再寬、再高，「7」的右上角會被袖子帶歪
  for (const bx of [0, w]) put(bx, h * 0.42, w * 0.275, w * 0.023);
}

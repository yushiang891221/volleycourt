// ---- 比賽介面的大小（2026-12-26 使用者：「小地圖 記分板 都會隨著滾輪 被調整 能否固定一個最剛好的大小 然後鎖定 剩下由玩家自己調」）
//   原因：Ctrl 是蹲下，按著 Ctrl 滾滾輪＝瀏覽器放大縮小網頁，整個介面跟著變，而且瀏覽器會一直記著那個比例。
//   1. 比賽頁擋掉瀏覽器的縮放（Ctrl＋滾輪、Ctrl＋加減號、Ctrl＋0）。
//   2. 大小改成照畫面高度算（--hud：1080 高＝1，1440 高＝1.15），以前已經被縮放過的人也會回到同一個大小。
//   3. 玩家自己調：設定 → 畫面的「小地圖大小」「記分板大小」。手機照舊（--hud＝1）。
const HUD = { k: 1 };
function hudCalc(iw, ih, ow, phone) {
  if (phone) return 1;
  // 瀏覽器現在縮放幾倍：視窗外寬不受縮放影響、內寬會；對得上瀏覽器的縮放檔位才算（側邊欄、開發工具撐開的不算）
  const r = ow > 0 && iw > 0 ? ow / iw : 1, z = [1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3].find((q) => Math.abs(r / q - 1) < 0.03) || 1;
  const h = Math.min(ih, (iw * 9) / 16) * z;
  return Math.max(0.72, Math.min(1.6, Math.sqrt(h / 1080))) / z;
}
function hudPref(k) { const v = typeof VBSettings !== 'undefined' ? +VBSettings.values[k] : 100; return Math.max(0.6, Math.min(1.5, (Number.isFinite(v) ? v : 100) / 100)); }
function hudFit() {
  HUD.k = Math.round(hudCalc(innerWidth, innerHeight, window.outerWidth, typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW) * 200) / 200;
  const s = document.documentElement.style; s.setProperty('--hud', HUD.k); s.setProperty('--sb', Math.round(HUD.k * hudPref('boardSize') * 1000) / 1000);
}
hudFit(); addEventListener('resize', hudFit); addEventListener('vb-settings-change', hudFit);
addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false, capture: true });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && /^(Equal|Minus|Digit0|Numpad(Add|Subtract|0))$/.test(e.code)) e.preventDefault(); }, true);

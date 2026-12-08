// 介面調整：把設定（JSON）變成 CSS。平台畫面（即時預覽）和平台伺服器（存檔）共用這一份，兩邊結果一定一樣。
// 設定格式：{ desktop: { 選擇器: 調整 }, mobile: { 選擇器: 調整 } }
//   調整 = { s: 大小倍數, x: 往右 px, y: 往下 px, o: 透明度 0～1, hide: true, org: 縮放中心 'tl'|'t'|'tr'|'l'|'c'|'r'|'bl'|'b'|'br' }
// 用 CSS 的 scale／translate 屬性（不是 transform）：會跟元件原本的 transform（例如置中用的 translate(-50%)）疊加，不會蓋掉
export const SCOPES = {
  desktop: ':root:not(.m-touch)',   // 電腦版
  mobile: ':root.m-touch',            // 手機版（js/mobile-gate.js 在觸控裝置的 <html> 加 m-touch，大廳和比賽都一樣）
};
const ORG = { tl: '0 0', t: '50% 0', tr: '100% 0', l: '0 50%', c: '50% 50%', r: '100% 50%', bl: '0 100%', b: '50% 100%', br: '100% 100%' };
export const SEL_OK = /^[#.\w\s>+~:()\[\]="'^$*|,-]{1,200}$/u;

export function cleanTweak(t) {
  if (!t || typeof t !== 'object') return null;
  const n = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
  const o = { s: Math.round(n(t.s, 0.3, 3, 1) * 100) / 100, x: Math.round(n(t.x, -2000, 2000, 0)), y: Math.round(n(t.y, -2000, 2000, 0)), o: Math.round(n(t.o, 0, 1, 1) * 100) / 100 };
  if (t.hide) o.hide = true;
  if (ORG[t.org]) o.org = t.org;
  if (t.name) o.name = String(t.name).slice(0, 40);
  if (!o.hide && o.s === 1 && !o.x && !o.y && o.o === 1) return null;   // 沒調＝不用寫
  return o;
}
export function cleanData(d) {
  const out = { desktop: {}, mobile: {} };
  for (const dev of ['desktop', 'mobile']) for (const [sel, t] of Object.entries(d?.[dev] || {})) {
    if (!SEL_OK.test(sel) || /[{};@\\]/.test(sel)) continue;
    const c = cleanTweak(t); if (c) out[dev][sel.trim()] = c;
  }
  out.items = (Array.isArray(d?.items) ? d.items : []).map(cleanItem).filter(Boolean).slice(0, 80);
  out.texts = {};   // 12-08 改原本元件的文字（電腦、手機共用）：{ 選擇器: [第 1 段字, 第 2 段字, …] }，一段＝元件裡一塊文字（例如標題的 PLAY 和橘色 ONE）
  for (const [sel, arr] of Object.entries(d?.texts || {})) {
    if (!SEL_OK.test(sel) || /[{};@\\]/.test(sel) || !Array.isArray(arr) || !arr.length || arr.length > 12) continue;
    out.texts[sel.trim()] = arr.map((s) => String(s ?? '').slice(0, 300));
  }
  return out;
}
export function toCss(d) {
  const lines = [];
  for (const dev of ['desktop', 'mobile']) for (const [sel, t] of Object.entries(d[dev] || {})) {
    const full = sel.split(',').map((s) => `${SCOPES[dev]} ${s.trim()}`).join(', ');
    if (t.hide) { lines.push(`${full} { display: none !important; }`); continue; }
    const p = [];
    if (t.s !== 1) p.push(`scale: ${t.s} !important`);
    if (t.x || t.y) p.push(`translate: ${t.x}px ${t.y}px !important`);
    if (t.o !== 1) p.push(`opacity: ${t.o} !important`);
    if (t.org && t.s !== 1) p.push(`transform-origin: ${ORG[t.org]} !important`);
    lines.push(`${full} { ${p.join('; ')}; }${t.name ? ' /* ' + t.name.replace(/\*\//g, '') + ' */' : ''}`);
  }
  return lines.join('\n');
}

// ---------- 12-08 新增的物件（文字、圖片）----------
// 使用者：開始畫面這種地方想自己加東西、刪東西、拖位置。物件存在同一份設定的 items 裡：
//   { id, dev: 'desktop'|'mobile', page: 'game'|'intro'|'lobby', kind: 'text'|'img', text, src, x, y（畫面百分比，物件中心）,
//     size（文字 px）, w（圖片寬 px）, color, bold, bg（文字底色，可省略）, o（透明度）, rot（旋轉度數）, link（點了開新分頁，可省略） }
// 遊戲裡由 js/ui-tune-items.js（平台存檔時產生）照這份畫出來；平台預覽用同一個 renderItems，兩邊一定一樣
export const ITEM_PAGES = ['game', 'intro', 'lobby'];
const HEX = /^#[0-9a-f]{6}$/i;
export function cleanItem(it) {
  if (!it || typeof it !== 'object' || !/^[a-z0-9]{4,16}$/.test(it.id || '')) return null;
  const n = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
  const o = { id: it.id, dev: it.dev === 'mobile' ? 'mobile' : 'desktop', page: ITEM_PAGES.includes(it.page) ? it.page : 'lobby', kind: it.kind === 'img' ? 'img' : 'text',
    x: Math.round(n(it.x, -10, 110, 50) * 10) / 10, y: Math.round(n(it.y, -10, 110, 50) * 10) / 10, o: Math.round(n(it.o, 0, 1, 1) * 100) / 100, rot: Math.round(n(it.rot, -180, 180, 0)) };
  if (o.kind === 'text') {
    o.text = String(it.text ?? '').slice(0, 200); if (!o.text.trim()) return null;
    o.size = Math.round(n(it.size, 8, 240, 28)); o.color = HEX.test(it.color) ? it.color : '#ffffff'; if (it.bold) o.bold = true;
    if (HEX.test(it.bg)) o.bg = it.bg;
  } else {
    if (!/^assets\/img\/ui-tune\/[\w-]{1,40}\.(png|jpe?g|webp|gif)$/.test(it.src || '')) return null;
    o.src = it.src; o.w = Math.round(n(it.w, 8, 2000, 200));
  }
  if (/^https:\/\/[^\s"'<>]{1,300}$/.test(it.link || '')) o.link = it.link;
  return o;
}
// 畫出物件（這個函式會被原樣抄進 js/ui-tune-items.js，所以不能用到外面的變數）
export function renderItems(doc, items) {
  for (const e of doc.querySelectorAll('[data-ut-item]')) e.remove();
  const hasIntro = !!doc.getElementById('intro');
  const st = doc.createElement('style'); st.setAttribute('data-ut-item', 'css');
  st.textContent = ':root.m-touch [data-ut-dev=desktop], :root:not(.m-touch) [data-ut-dev=mobile] { display: none !important; }';
  doc.head.append(st);
  for (const it of items || []) {
    const parent = it.page === 'game' ? (hasIntro ? null : doc.body) : !hasIntro ? null : it.page === 'intro' ? doc.getElementById('intro') : (doc.getElementById('lobby-shell') || doc.body);
    if (!parent) continue;
    let el;
    if (it.kind === 'img') { el = doc.createElement('img'); el.src = it.src; el.alt = ''; el.draggable = false; el.style.width = it.w + 'px'; el.style.height = 'auto'; }
    else {
      el = doc.createElement('div'); el.textContent = it.text;
      Object.assign(el.style, { fontSize: it.size + 'px', color: it.color, fontWeight: it.bold ? '800' : '500', whiteSpace: 'pre', lineHeight: '1.2', textAlign: 'center',
        textShadow: it.bg ? 'none' : '0 2px 6px rgba(0,0,0,.45)', background: it.bg || 'transparent', padding: it.bg ? '.25em .6em' : '0', borderRadius: it.bg ? '.3em' : '0' });
    }
    let box = el;
    if (it.link) { box = doc.createElement('a'); box.href = it.link; box.target = '_blank'; box.rel = 'noopener'; box.append(el); }
    box.setAttribute('data-ut-item', it.id); box.setAttribute('data-ut-dev', it.dev);
    Object.assign(box.style, { position: 'fixed', left: it.x + '%', top: it.y + '%', translate: '-50% -50%', rotate: (it.rot || 0) + 'deg', opacity: String(it.o ?? 1),
      zIndex: '60', pointerEvents: it.link ? 'auto' : 'none', margin: '0', display: 'block' });
    parent.append(box);
  }
}
// 改原本元件的文字：只換字、不動裡面的標籤（標題的橘色 ONE、提醒裡的連結都留著）。段數對不上（遊戲改版了）就不動
// 這個函式也會被原樣抄進 js/ui-tune-items.js，不能用到外面的變數
export function applyTexts(doc, texts) {
  const segs = (el) => { const w = doc.createTreeWalker(el, 4), out = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim()) out.push(n); return out; };
  for (const el of doc.querySelectorAll('[data-ut-orig]')) { const o = JSON.parse(el.getAttribute('data-ut-orig')), s = segs(el); if (s.length === o.length) s.forEach((n, i) => { n.nodeValue = o[i]; }); el.removeAttribute('data-ut-orig'); }
  for (const [sel, arr] of Object.entries(texts || {})) {
    let list = []; try { list = doc.querySelectorAll(sel); } catch (e) { continue; }
    for (const el of list) { const s = segs(el); if (s.length !== arr.length) continue; el.setAttribute('data-ut-orig', JSON.stringify(s.map((n) => n.nodeValue))); s.forEach((n, i) => { n.nodeValue = arr[i]; }); }
  }
}
// js/ui-tune-items.js 的內容
export function itemsJs(items, texts) {
  return `/* 介面調整「新增的物件」：Play One 管理平台產生的，不要手改（下次存檔會被蓋掉）。設定原檔在 css/ui-tune.css 開頭 */
(function () {
  var ITEMS = ${JSON.stringify(items || [])}, TEXTS = ${JSON.stringify(texts || {})};
  if (!ITEMS.length && !Object.keys(TEXTS).length) return;
  var renderItems = ${renderItems.toString().replace(/^function renderItems/, 'function')};
  var applyTexts = ${applyTexts.toString().replace(/^function applyTexts/, 'function')};
  function go() { try { applyTexts(document, TEXTS); } catch (e) { console.warn('[介面調整] 文字改不了', e); } try { if (ITEMS.length) renderItems(document, ITEMS); } catch (e) { console.warn('[介面調整] 物件畫不出來', e); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
`;
}

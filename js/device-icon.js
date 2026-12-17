// 12-18 使用者「玩家使用什麼裝置在 loading 的頁面還有大廳組隊的頁面上用一個小 icon（不要 emoji）來顯示在名牌旁邊」
//   裝置：phone 手機、tablet 平板（觸控、螢幕短邊 700 以上）、pc 電腦。圖示＝線條（跟著文字顏色），滑鼠移上去／讀螢幕軟體唸出名稱
const NAMES = { phone: '手機', tablet: '平板', pc: '電腦' };
const PATHS = {
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M11 18.3h2"/>',
  tablet: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.2"/><path d="M11 17.3h2"/>',
  pc: '<rect x="2.5" y="4" width="19" height="12" rx="1.6"/><path d="M8.5 20h7M12 16v4"/>',
};
export function devKind() {
  try { return !matchMedia('(pointer: coarse)').matches ? 'pc' : Math.min(screen.width, screen.height) < 700 ? 'phone' : 'tablet'; } catch (e) { return 'pc'; }
}
export const devOk = (k) => (typeof k === 'string' && Object.hasOwn(NAMES, k) ? k : '');
export function devIcon(k) {
  k = devOk(k); if (!k) return null;
  const s = document.createElement('span'); s.className = 'dev-ic'; s.dataset.dev = k; s.title = NAMES[k];
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', NAMES[k]);
  s.style.cssText = 'display:inline-block;width:1.05em;height:1.05em;margin-left:.3em;vertical-align:-.1em;opacity:.85;flex:none';
  s.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block">${PATHS[k]}</svg>`;
  return s;
}

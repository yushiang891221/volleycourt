// 整個遊戲共用的線條圖示（12-24 使用者「整個遊戲嚴禁emoji」）：金幣、郵件、記分板的球…都從這裡拿
//   用法：uiIcon('ball') 回傳一段 <svg>（跟字一樣高、跟著字的顏色）；uiIconEl('ball') 回傳元素；iconText('coin', '120') 回傳「圖示＋字」的元素清單
//   成就、牌位、炫技、球隊徽章是彩色的，在 js/art-icons.js。新圖示：24×24、只用線、不要填色
const P = {
  // 球場
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 12 6 5.4M12 12l9-1M12 12l-3 8.5M9 3.5c4 1 7 4 8 8M3.5 15c4 1 8-1 10-4"/>',
  bolt: '<path d="M13 2.5 5 13.500h6L10 21.500l9-12h-6.500z"/>',
  both: '<circle cx="12" cy="12" r="4.5"/><path d="M1.5 12h3M3 6.5l2.5 1.5M3 17.5l2.5-1.5M22.5 12h-3M21 6.5 18.5 8M21 17.5 18.5 16"/>',
  // 介面
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><path d="M12 9.500v5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.3 2"/>',
  home: '<path d="M3.5 11.5 12 4l8.5 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>',
  bulb: '<path d="M8.5 15.500C6.8 14.3 6 12.5 6 10.500a6 6 0 0 1 12 0c0 2-.8 3.8-2.5 5v2h-7zM9.5 20.500h5"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  note: '<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/>',
  heart: '<path d="M12 20C6 16 3.5 12.8 3.5 9.300A4.6 4.6 0 0 1 12 6.800a4.6 4.6 0 0 1 8.5 2.500C20.5 12.8 18 16 12 20z"/>',
  gift: '<rect x="4" y="11" width="16" height="10" rx="1"/><path d="M3 7.500h18V11H3zM12 7.500V21M12 7.500C10 3.5 6.5 3 6.5 5.200c0 1.6 2.5 2.3 5.5 2.3 3 0 5.5-.7 5.5-2.3 0-2.2-3.5-1.7-5.5 2.300z"/>',
  phones: '<path d="M4 15v-2.500a8 8 0 0 1 16 0V15"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/>',
  shirt: '<path d="M8 3 4 5.5 2.5 10l3 1.200V21h13v-9.800l3-1.200L20 5.5 16 3c-.6 1.6-2.1 2.6-4 2.600S8.6 4.6 8 3Z"/>',
  chat: '<path d="M4 5h16v11.500h-8.500L7 20.500v-4H4z"/><path d="M8 9.200h8M8 12.500h5"/>',
  mega: '<path d="M4 10v4h3l8 4V6L7 10z"/><path d="M18 9.500c1.3 1.5 1.3 3.5 0 5M8 14.500l1 4.500h2"/>',
  mail: '<rect x="3" y="6" width="18" height="12.5" rx="1.5"/><path d="M3.5 7.5 12 14l8.5-6.5"/>',
  can: '<rect x="7" y="9" width="8" height="12" rx="1.5"/><path d="M9 9V6h4v3M11 6V4h3M17.5 4h.01M19.5 2.500h.01M19.5 6h.01M17.5 7.500h.01"/>',
  play: '<path d="M7 4.500v15l12-7.500z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.500a4 4 0 0 1 8 0V11"/>',
  unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.500a4 4 0 0 1 7.7-1.5"/>',
  out: '<path d="M7 17 17 7M9 7h8v8"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
};
export const ICON_NAMES = Object.keys(P);
export const uiIcon = (k, extra = '') => (Object.hasOwn(P, k) ? `<svg class="ui-ic${extra ? ' ' + extra : ''}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;vertical-align:-.14em">${P[k]}</svg>` : '');
export function uiIconEl(k) { const t = document.createElement('template'); t.innerHTML = uiIcon(k); return t.content.firstChild || document.createTextNode(''); }
// 放在字前面：el.replaceChildren(...iconText('coin', 120))
export const iconText = (k, text) => [uiIconEl(k), document.createTextNode(' ' + text)];

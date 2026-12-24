// 炫技動作、噴漆罐的線條圖示（12-22 畫的）：球衣與裝備面板、比賽裡的 T 輪盤共用
const SVG = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON_CAN = SVG('<rect x="7" y="9" width="8" height="12" rx="1.5"/><path d="M9 9V6h4v3M11 6V4h3M17.5 4h.01M19.5 2.5h.01M19.5 6h.01M17.5 7.5h.01"/>');
const EMO_ICON = {
  langzi: SVG('<path d="M6 3l2 9-3 6h6"/><circle cx="17" cy="15" r="4"/><path d="M14.5 12.5c1.5 1.5 3.5 2 5.5 1.5"/>'),
  hi5: SVG('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4a1.5 1.5 0 0 1 3 0v7"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3 14.5a1.6 1.6 0 0 1 2.4-2L8 15"/>'),
  taunt: SVG('<circle cx="12" cy="12" r="9"/><path d="M8.5 9.5h.01M15.5 9.5h.01"/><path d="M8 14h8"/><path d="M10.5 14v2a1.5 1.5 0 0 0 3 0v-2"/>'),
  bonk: SVG('<path d="M7 14V7.5a1.5 1.5 0 0 1 3 0V12"/><path d="M10 11V5.5a1.5 1.5 0 0 1 3 0v6"/><path d="M13 11.5V7a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-.5a5.5 5.5 0 0 1-4.2-2L3 16a1.5 1.5 0 0 1 2.3-1.9L7 16"/><path d="M18.5 4.5 21 3M19.5 8H22"/>'),
  shanshen: SVG('<circle cx="15" cy="4.5" r="2"/><path d="M13 8l-3 4 3 2.5-1.5 5.5"/><path d="M10 12l-3.5 1M13 8l3.5 2.5 2.5-.5"/><path d="M2 9h4M1 13h3M2 17h4"/>'),
  gouxiong: SVG('<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="6.5" r="2.5"/><circle cx="12" cy="13" r="7.5"/><path d="M10 12h.01M14 12h.01"/><ellipse cx="12" cy="16" rx="2.5" ry="1.8"/>'),
  yaotou: SVG('<circle cx="12" cy="12" r="7"/><path d="M9.5 11h.01M14.5 11h.01M10 14.5c1.2.8 2.8.8 4 0"/><path d="M2.5 9.5c-.7 1.6-.7 3.4 0 5M21.5 9.5c.7 1.6.7 3.4 0 5"/>'),
  thumb: SVG('<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.3 0 2.3 1 2 2.3L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>'),
  clap: SVG('<path d="M9 12.5 5.5 9a1.4 1.4 0 0 1 2-2l3.5 3.5"/><path d="M8 7.5 6.5 6a1.4 1.4 0 0 1 2-2l5 5"/><path d="M11.5 6.5a1.4 1.4 0 0 1 2-2l4 4a6 6 0 0 1-8.5 8.5L4.5 12.5a1.4 1.4 0 0 1 2-2"/><path d="M18 2.5l.8-1.5M20.5 4.5 22 4"/>'),
  cheer: SVG('<path d="M4 20l4.5-11 6.5 6.5z"/><path d="M14 4v2M19 9h2M17.5 5.5 19 4M12.5 9.5c1-1.5 2.5-2 4-1.5"/>'),
  fire: SVG('<path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-8.5-1 2-2 2.8-3 3 0-2.5-.5-4.5-2.5-6.5 0 3.5-3 5.5-3 9.5a6 6 0 0 0 6 6.5"/><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-1.5 1.5-2.5 2.5-4 1 1.5 2.5 2.5 2.5 4A2.5 2.5 0 0 1 12 21"/>'),
  wall: SVG('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19"/>'),
  crown: SVG('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>'),
};
export const emoIcon = (k) => (typeof k === 'string' && k.startsWith('sp') ? ICON_CAN : EMO_ICON[k] || EMO_ICON.hi5);

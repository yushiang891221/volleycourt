// 設計隊徽的畫面（12-24 使用者「只要拼的」「多種零件」「可以選擇要不要把隊名放上去」）：左邊看成品，右邊選零件；每個選項直接畫出換上去的樣子
import { FRAMES, PATTERNS, GLYPHS, DECOS, COLORS, DEFAULT_CREST, decodeCrest, encodeCrest, randomCrest, crestSvg } from './team-crest.js';

export const CREST_CSS = `
.cr-ed{display:grid;grid-template-columns:230px minmax(0,1fr);gap:22px;height:100%;min-height:0}
.cr-view{display:flex;flex-direction:column;align-items:center;gap:10px;min-height:0;overflow-y:auto;scrollbar-width:thin}
.cr-big{line-height:0;font-size:200px}.cr-mini{display:flex;align-items:center;gap:8px;max-width:100%;font-size:42px;line-height:0}.cr-mini b{min-width:0;font-size:16px;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cr-btns{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}
.cr-pick{display:flex;flex-direction:column;min-height:0;gap:10px}
.cr-tabs{display:flex;flex:none;gap:6px}
#team-hub .cr-tabs button{padding:8px 18px;border:0;background:rgba(255,244,223,.14);color:inherit;font:900 16px/1.2 'Noto Sans TC',sans-serif;cursor:pointer}
#team-hub .cr-tabs button[aria-selected=true]{background:#FFB81C;color:#101723}
.cr-opts{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;padding:3px}
.cr-cols{display:grid;gap:8px;margin-bottom:12px}.cr-col{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.cr-col>b{flex:none;width:64px;font-size:14px}
#team-hub .cr-col button{flex:none;width:30px;height:30px;padding:0;border:2px solid rgba(255,244,223,.35);background:var(--k);cursor:pointer}
#team-hub .cr-col button.cr-own{width:auto;padding:0 10px;background:rgba(255,244,223,.14);color:inherit;font:900 13px/1 'Noto Sans TC',sans-serif}
#team-hub .cr-col button[aria-pressed=true]{border-color:#101723;outline:3px solid #FFB81C}
.cr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
#team-hub .cr-grid button{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;padding:8px 2px 7px;border:0;background:rgba(255,244,223,.09);color:inherit;font:700 13px/1.2 'Noto Sans TC',sans-serif;cursor:pointer}
.cr-grid span{font-size:70px;line-height:0}#team-hub .cr-grid button[aria-pressed=true]{box-shadow:inset 0 0 0 3px #FFB81C}
html.m-touch .cr-ed{grid-template-columns:140px minmax(0,1fr);gap:10px}html.m-touch .cr-view{gap:6px}html.m-touch .cr-big{font-size:112px}html.m-touch .cr-mini{display:none}
html.m-touch .cr-pick{gap:6px}html.m-touch .cr-cols{gap:4px;margin-bottom:6px}html.m-touch .cr-col{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:3px}html.m-touch .cr-col>b{position:sticky;left:-3px;z-index:1;width:auto;padding:4px 6px;background:#3a3d44;font-size:12px}html.m-touch #team-hub .cr-col button{width:26px;height:26px}html.m-touch #team-hub .cr-col button.cr-own{width:auto;white-space:nowrap}html.m-touch #team-hub .cr-tabs button{padding:6px 12px;font-size:14px}html.m-touch .cr-grid{grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px}html.m-touch .cr-grid span{font-size:50px}html.m-touch #team-hub .cr-grid button{font-size:12px;padding:5px 1px}
`;
// 分頁：[零件欄位, 分頁名, 零件表, 這一頁可以換的顏色]
const TABS = [['frame', '外框', FRAMES, [['rim', '邊框']]], ['pat', '底紋', PATTERNS, [['a', '顏色一'], ['b', '顏色二']]], ['glyph', '圖案', GLYPHS, [['gcol', '圖案顏色']]], ['deco', '裝飾', DECOS, []]];
const esc = (s) => String(s).replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);

/** host＝放進哪裡；code＝從哪個隊徽開始改；saveText＝存檔鈕的字；canSave；onSave(code)、onClose()、onChange(code)（換分頁回來接著改） */
export function crestDesigner(host, { code, teamName, saveText, canSave, onSave, onClose, onChange }) {
  let o = decodeCrest(code) || { ...DEFAULT_CREST }, tab = 'frame';
  host.innerHTML = `<div class="cr-ed"><div class="cr-view"><div class="cr-big"></div><div class="cr-mini"><span></span><b>${esc(teamName)}</b></div>
      <label><input type="checkbox" class="cr-name">放上隊名</label>
      <div class="cr-btns"><button type="button" class="th-btn" data-cr="random">隨機</button><button type="button" class="th-btn" data-cr="close">取消</button><button type="button" class="th-btn orange" data-cr="save"${canSave ? '' : ' disabled'}>${esc(saveText)}</button></div></div>
    <div class="cr-pick"><div class="cr-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-ct="${k}">${t}</button>`).join('')}</div><div class="cr-opts"></div></div></div>`;
  const $ = (s) => host.querySelector(s), opts = $('.cr-opts');
  const look = (k, v) => crestSvg({ ...o, [k]: v, ...(k !== 'deco' ? { deco: 'none', name: false } : {}) }, teamName);   // 選外框、底紋、圖案時不畫裝飾和隊名，形狀才看得清楚
  const paint = () => {
    $('.cr-big').innerHTML = $('.cr-mini span').innerHTML = crestSvg(o, teamName); $('.cr-name').checked = o.name;
    for (const b of opts.querySelectorAll('button')) { const { k, v } = b.dataset; b.setAttribute('aria-pressed', o[k] === v); const s = b.querySelector('span'); if (s) s.innerHTML = look(k, v); }
    onChange?.(encodeCrest(o));
  };
  const drawTab = () => {
    const [key, , parts, cols] = TABS.find((t) => t[0] === tab);
    for (const b of host.querySelectorAll('[data-ct]')) b.setAttribute('aria-selected', b.dataset.ct === tab);
    opts.innerHTML = (cols.length ? `<div class="cr-cols">${cols.map(([k, t]) => `<div class="cr-col"><b>${t}</b>${k === 'gcol' ? '<button type="button" class="cr-own" data-k="gcol" data-v="own">原色</button>' : ''}${Object.entries(COLORS).map(([v, [n, h]]) => `<button type="button" data-k="${k}" data-v="${v}" style="--k:${h}" title="${n}" aria-label="${n}"></button>`).join('')}</div>`).join('')}</div>` : '')
      + `<div class="cr-grid">${Object.entries(parts).map(([v, [n]]) => `<button type="button" data-k="${key}" data-v="${v}"><span></span>${n}</button>`).join('')}</div>`;
    opts.scrollTop = 0; paint();
    for (const c of opts.querySelectorAll('.cr-col')) { const b = c.querySelector('[aria-pressed=true]'); if (b) c.scrollLeft = b.offsetLeft - c.offsetLeft - c.clientWidth / 2; }   // 手機的顏色是一排：滑到選中的那個
  };
  const el = host.firstElementChild;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.ct) { tab = d.ct; drawTab(); } else if (d.k) { o = { ...o, [d.k]: d.v }; paint(); }
    else if (d.cr === 'random') { o = randomCrest(o.name); paint(); } else if (d.cr === 'close') onClose(); else if (d.cr === 'save') onSave(encodeCrest(o));
  });
  $('.cr-name').addEventListener('change', (e) => { o = { ...o, name: e.target.checked }; paint(); });
  drawTab();
}

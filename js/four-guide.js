// 12-28 使用者「第一次玩一般模式4VS4時要有一個站位表」「跟大家介紹要怎麼打前2後2 後2要做什麼事情 怎麼防守」：三張，可以翻頁、可以跳過、之後能再打開
//   位置直接讀 js/court-formations.js（遊戲真的用的那份）；誰接、誰舉、誰攔照 engine/ai.js 的 vmSmallPossession、vmPositionSetters、vmSmallBlockers
//   12-28 跟電腦球員部門對過；吊球那句是給真人的打法建議（電腦照格子派人，前半場的吊球是前排接），遊戲裡沒有「這球誰接」的提示，不會打架
//   openFourGuide({ k })：k＝我站第幾格（0 後排右、1 後排左、2 前排左、3 前排右）。大廳、載入畫面都還沒選位 → 點哪一格就把那格標成「你」
import './court-formations.js';
const SEEN = 'vb.guide4', M = 40, OPP = 2.3, W = 9 * M, H = (9 + OPP) * M;
let mem = false, dlg = null, page = 0, me = null;
export const seenFourGuide = () => { if (mem) return true; try { return localStorage.getItem(SEEN) === '1'; } catch { return false; } };
function markSeen() { mem = true; try { localStorage.setItem(SEEN, '1'); } catch { /* 存不了：這次開著的時候不再跳 */ } }

const PAGES = [
  { t: '站哪裡', say: ['發球、接球', '接球', '扣球、攔網', '舉球、攔網'], lines: ['前排兩人、後排兩人，一人一格', '拿回發球權，全隊照箭頭換一格', '換到後排右的人發球'] },
  { t: '我們進攻', say: ['接球', '接球', '助跑扣球', '網前舉球'], lines: ['球落在誰那格，誰接', '前排右舉球；他接了，就換前排左舉', '後排也能扣，要在三米線後面起跳'] },
  { t: '對面進攻', say: ['守右半邊', '守左半邊', '攔網', '攔網'], lines: ['前排兩個到網前，跟著對面扣球的人攔', '後排兩個一人守一半，不能攔網', '對面吊球，離球近的後排往前補'] },
];
const lang = () => window.VBI18n?.lang || 'zh';   // 「你」放在圓圈裡，英文、日文要短、要小一點
const JA = { 後排右: '後衛右', 後排左: '後衛左', 前排左: '前衛左', 前排右: '前衛右' };   // 圖上放不下「フロントレフト」
const C = () => globalThis.CourtFormations, P = (d, L) => [(4.5 - L) * M, (d + OPP) * M];   // 網子在上面、面向網子的左邊就在左邊
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const line = (a, b, cls, bend = 0) => { const [x0, y0] = a, [x1, y1] = b, mx = (x0 + x1) / 2 - (y1 - y0) * bend, my = (y0 + y1) / 2 + (x1 - x0) * bend; return `<path class="${cls}" d="M${x0} ${y0}Q${mx} ${my} ${x1} ${y1}" marker-end="url(#fg-${cls})"/>`; };
const via = (a, c, b, cls) => `<path class="${cls}" d="M${a.join(' ')}Q${c.join(' ')} ${b.join(' ')}" marker-end="url(#fg-${cls})"/>`;
const step = (n, [x, y]) => `<g class="st"><circle cx="${x}" cy="${y}" r="14"/><text x="${x}" y="${y + 7}">${n}</text></g>`;

function art(i) {
  const Z = C().get(4), home = Z.map((_, k) => C().home(4, k)), pg = PAGES[i];
  // 每一張大家站的地方：1 站位；2 舉球的到網前、沒舉的退開；3 前排到網前，靠對面扣球的那邊
  const at = i === 0 ? home.map(([d, L]) => [d, L]) : i === 1 ? [[6.3, home[0][1]], [6.3, home[1][1]], [2.8, 2.7], [.9, -1.95]] : [home[0], home[1], [.95, 2.5], [.95, 1.3]];
  const zone = Z.map((z, k) => { const [x0, y0] = P(z.d0, z.l1), [x1, y1] = P(z.d1, z.l0); return `<rect data-k="${k}" class="z ${z.front ? 'f' : 'b'}${me === k ? ' me' : ''}" x="${x0 + 3}" y="${y0 + 3}" width="${x1 - x0 - 6}" height="${y1 - y0 - 6}" rx="8"/>`; }).join('');
  const who = Z.map((z, k) => { const [x, y] = P(...at[k]), tight = i === 2 && z.front, up = i === 1 && k === 3;
    const top = i === 0 && z.front, t = tight ? '' : `<text class="nm" x="${x}" y="${y + (top ? -55 : 43)}"${lang() === 'ja' ? ' data-raw' : ''}>${lang() === 'ja' ? JA[z.name] || z.name : z.name}</text><text class="sy" x="${x}" y="${y + (top ? -31 : 67)}">${pg.say[k]}</text>`;
    return `<g class="p ${z.front ? 'f' : 'b'}${me === k ? ' me' : ''}" data-k="${k}"><circle cx="${x}" cy="${y}" r="${up ? 21 : 23}"/><text class="no${me === k ? ' u-' + lang() : ''}" x="${x}" y="${y + 9}" data-raw>${me === k ? { en: 'You', ja: '自分' }[lang()] || '你' : k + 1}</text>${t}</g>`; }).join('');
  let over = '', under = '';
  if (i === 0) { const o = 1.05, c = home.map(([d, L]) => P(d - .1, L)), go = (a, b, dx, dy) => line([c[a][0] + dx * o * M, c[a][1] + dy * o * M], [c[b][0] - dx * o * M, c[b][1] - dy * o * M], 'turn'); over = go(0, 1, -1, 0) + line([c[1][0] - 73, c[1][1] - 20], [c[2][0] - 73, c[2][1] + 40], 'turn') + go(2, 3, 1, 0) + line([c[3][0] + 73, c[3][1] + 40], [c[0][0] + 73, c[0][1] - 20], 'turn'); }
  // 球路都走字和人的旁邊：①對面打來 ②接給網前 ③舉到左邊
  if (i === 1) over = via(P(-1.7, .2), P(2.6, .55), P(5.75, 1.7), 'ball') + via(P(5.95, 1.45), P(1.5, .35), P(1, -1), 'ball') + via(P(.55, -1.42), P(.1, .8), P(.6, 3), 'ball') + line(P(2.05, 2.75), P(1.15, 3.2), 'run') + step(1, P(5.55, 2.9)) + step(2, P(.9, -3)) + step(3, P(.6, 3.75));
  if (i === 2) { const h = P(-1.15, 1.9); over = `<g class="op"><circle cx="${h[0]}" cy="${h[1]}" r="23"/></g><text class="sy l" x="${h[0] + 31}" y="${h[1] + 3}">對手</text>` + via(P(-.75, 2.55), P(1.2, 4.3), P(5.75, 3), 'hit') + via(P(-.75, 1.25), P(1.2, -.7), P(5.75, -1.7), 'hit');
    under = `<g class="wall"><rect x="${P(0, 3.2)[0]}" y="${P(.12, 0)[1]}" width="${2.6 * M}" height="10" rx="5"/></g><text class="sy" x="${P(0, 1.9)[0]}" y="${P(2.2, 0)[1]}">一起攔網</text>`; }
  const [n0, ny] = P(0, 4.5), y3 = P(3, 0)[1];
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${pg.t}"><defs>${['turn', 'ball', 'run', 'hit'].map((k) => `<marker id="fg-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path class="mk ${k}" d="M0 0 10 5 0 10z"/></marker>`).join('')}</defs>
    <rect class="far" width="${W}" height="${ny}"/><rect class="near" y="${ny}" width="${W}" height="${9 * M}"/><text class="side" x="${i === 2 ? W - 12 : 12}" y="26" ${i === 2 ? 'text-anchor="end"' : ''}>對面</text>${zone}
    <path class="m3" d="M0 ${y3}H${W}"/>${i === 1 ? `<text class="m3t" x="${W - 8}" y="${y3 + 22}">三米線</text>` : ''}<path class="net" d="M${n0} ${ny}H${W}"/>${under}${who}${over}</svg>`;
}

// 不用 <dialog>：大廳會替每個 dialog 加外框、手機還會再縮放一次（小手機會超出畫面）→ 自己一層，直接掛在 html 下面，尺寸照螢幕算；標題、清單用 div，才不會吃到大廳的樣式
const CSS = `#four-guide{position:fixed;inset:0;z-index:2147482500;display:grid;place-items:center;background:rgba(5,10,20,.66);font-family:"Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;text-align:left;user-select:none;-webkit-user-select:none}#four-guide [hidden],#four-guide[hidden]{display:none!important}#four-guide *{box-sizing:border-box}
#four-guide .fg{--h:min(540px,calc(100dvh - 12px));position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);width:min(860px,calc(100vw - 16px - env(safe-area-inset-left) - env(safe-area-inset-right)));height:var(--h);overflow:hidden;border-radius:10px;background:#101F3F;color:#FFF4DF;box-shadow:0 18px 50px rgba(0,0,0,.5)}
#four-guide .fg-art{height:var(--h);padding:12px 0 12px 12px}#four-guide svg{display:block;height:100%;width:auto;border-radius:6px}
#four-guide .fg-tx{display:flex;flex-direction:column;min-width:0;padding:18px 22px 16px 24px}
#four-guide button{all:unset;box-sizing:border-box;text-align:center;cursor:pointer;font-family:inherit;font-weight:900;border-radius:6px;-webkit-tap-highlight-color:transparent}
#four-guide .fg-tabs{display:flex;gap:6px;margin-right:44px}#four-guide .fg-tabs button{flex:1;min-height:36px;padding:0 4px;background:rgba(255,244,223,.12);color:#FFF4DF;font-size:16px;line-height:36px;white-space:nowrap}#four-guide .fg-tabs [aria-current]{background:#FFB81C;color:#101723}
#four-guide .fg-h{margin:auto 0 10px;font-size:36px;font-weight:900;line-height:1.2}
#four-guide .fg-l{margin:0 0 auto;display:grid;gap:14px;font-size:21px;font-weight:700;line-height:1.45}#four-guide .fg-l div{padding-left:14px;border-left:5px solid #FFB81C}
#four-guide .fg-tip{margin:12px 0 0;font-size:16px;font-weight:700;color:#FFD977}#four-guide [data-k]{cursor:pointer}#four-guide .fg-b{display:flex;gap:10px;justify-content:flex-end;margin-top:14px}#four-guide .fg-b button{min-height:46px;padding:0 26px;background:rgba(255,244,223,.16);color:#FFF4DF;font-size:19px;line-height:46px}#four-guide .fg-b .go{background:#FFB81C;color:#101723}
#four-guide .fg-x{position:absolute;top:12px;right:12px;width:44px;height:44px;color:#FFF4DF;font-size:22px;line-height:44px}#four-guide button:focus-visible{outline:3px solid #FFF4DF;outline-offset:2px}
#four-guide .far{fill:#22345E}#four-guide .near{fill:#C24E33}#four-guide .z{fill:rgba(255,184,28,.2)}#four-guide .z.b{fill:rgba(16,31,63,.28)}#four-guide .z.me{fill:rgba(255,184,28,.5)}
#four-guide .m3{stroke:#FFF4DF;stroke-width:3;opacity:.75}#four-guide .net{stroke:#fff;stroke-width:8}#four-guide svg text{font-weight:900;fill:#FFF4DF}#four-guide .side{font-size:19px;opacity:.75}#four-guide .m3t{font-size:16px;text-anchor:end;opacity:.9}
#four-guide .p circle{fill:#FFF4DF}#four-guide .p.b circle{fill:#8FD8CF}#four-guide .p.me circle{fill:#FFB81C;stroke:#101723;stroke-width:4}#four-guide .no{font-size:24px;text-anchor:middle;fill:#101723!important}html[lang=en] #four-guide .nm{font-size:19px}html[lang=en] #four-guide .sy{font-size:19px}#four-guide .no.u-en{font-size:19px}#four-guide .no.u-ja{font-size:19px}#four-guide .nm{font-size:21px;text-anchor:middle}#four-guide .sy{font-size:22px;text-anchor:middle;fill:#FFD977!important}#four-guide .sy.l{text-anchor:start}
#four-guide .op circle{fill:#E5484D}#four-guide .op .no{font-size:19px;fill:#fff!important}#four-guide .wall rect{fill:#FFB81C}
#four-guide path.turn,#four-guide path.ball,#four-guide path.run,#four-guide path.hit{fill:none;stroke-width:6;stroke-linecap:round}#four-guide path.turn{stroke:#fff}#four-guide path.ball{stroke:#FFD94A;stroke-dasharray:2 11}#four-guide path.run{stroke:#fff}#four-guide path.hit{stroke:#FF8A8D;stroke-dasharray:2 11}
#four-guide path.mk{stroke:none}#four-guide .mk.turn,#four-guide .mk.run{fill:#fff}#four-guide .mk.ball{fill:#FFD94A}#four-guide .mk.hit{fill:#FF8A8D}
#four-guide .st circle{fill:#FFD94A}#four-guide .st text{font-size:19px;text-anchor:middle;fill:#101723!important}
@media(max-height:480px){#four-guide .fg-art{padding:8px 0 8px 8px}#four-guide .fg-tx{padding:12px 16px 12px 18px}#four-guide .fg-h{font-size:27px;margin-bottom:8px}#four-guide .fg-l{gap:9px;font-size:18px}}
@media(max-height:480px) and (max-width:720px){#four-guide .fg-h{font-size:24px}#four-guide .fg-l{gap:7px;font-size:16px}#four-guide .fg-tabs button{font-size:14px}#four-guide .fg-tip{margin-top:6px;font-size:14px}#four-guide .fg-b{margin-top:8px}#four-guide .fg-b button{min-height:42px;line-height:42px;font-size:17px}}
@media(max-aspect-ratio:1/1){#four-guide .fg{height:auto;max-height:calc(100dvh - 12px);grid-template-columns:1fr}#four-guide .fg-art{height:46dvh;padding:56px 0 0}#four-guide svg{margin:0 auto}#four-guide .fg-h{margin-top:14px;font-size:28px}#four-guide .fg-l{gap:9px;font-size:18px}}`;

const $ = (q) => dlg.querySelector(q), opened = () => !!dlg && !dlg.hidden;
function draw() {
  const pg = PAGES[page]; $('.fg-art').innerHTML = art(page); $('.fg-h').textContent = pg.t; dlg.dataset.page = page + 1;
  $('.fg-l').replaceChildren(...pg.lines.map((t) => el('div', '', t)));
  dlg.querySelectorAll('.fg-tabs button').forEach((b, i) => (i === page ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  $('.fg-tip').hidden = me != null; const [back, next] = dlg.querySelectorAll('.fg-b button'); back.hidden = page === 0; next.textContent = page === PAGES.length - 1 ? '知道了' : '下一張';
}
export function closeFourGuide(seen = false) { if (seen) markSeen(); if (opened()) dlg.hidden = true; }
export function openFourGuide({ k = null, at = 0 } = {}) {
  me = Number.isInteger(k) && k >= 0 && k < 4 ? k : null; page = at;
  if (!dlg) {
    const st = el('style'); st.textContent = CSS; document.head.append(st);
    dlg = el('div'); dlg.id = 'four-guide'; const box = el('div', 'fg'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '4 對 4 站位表');
    const tx = el('div', 'fg-tx'), tabs = el('div', 'fg-tabs'), b = el('div', 'fg-b'), back = el('button', '', '上一張'), next = el('button', 'go', '下一張'), x = el('button', 'fg-x', '✕'); x.setAttribute('aria-label', '關閉');
    PAGES.forEach((p, i) => { const t = el('button', '', p.t); t.onclick = () => { page = i; draw(); }; tabs.append(t); });
    back.onclick = () => { page--; draw(); }; next.onclick = () => { if (page === PAGES.length - 1) closeFourGuide(true); else { page++; draw(); } }; x.onclick = () => closeFourGuide(true);
    b.append(back, next); tx.append(tabs, el('div', 'fg-h'), el('div', 'fg-l'), el('div', 'fg-tip', '點一格，看你站那裡要做什麼'), b); box.append(el('div', 'fg-art'), tx, x); dlg.append(box); for (const e of dlg.querySelectorAll('button')) e.type = 'button';
    $('.fg-art').onclick = (e) => { const g = e.target.closest?.('[data-k]'); if (g) { me = +g.dataset.k; draw(); } };
    dlg.addEventListener('click', (e) => { if (e.target === dlg) closeFourGuide(true); });
    for (const t of ['pointerdown', 'mousedown', 'wheel', 'contextmenu', 'keyup']) dlg.addEventListener(t, (e) => e.stopPropagation());   // 不要穿過去按到後面
    addEventListener('keydown', (e) => { if (!opened()) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeFourGuide(true); } }, true);
    document.documentElement.append(dlg);
  }
  draw(); dlg.hidden = false; $('.go').focus({ preventScroll: true }); return dlg;
}

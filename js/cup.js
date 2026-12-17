// 12-17 使用者「想要做一個招開比賽的介面 然後就是可以個人報名…要通知玩家在該時間上限若無該隊棄權…先試辦一個6打6真人的一場比賽」
//   12-17 使用者「應該是要多拉一個介面在球隊跟練習的中間」→ 大廳上方分頁列「練習」和「球隊」中間多一格「比賽」（要報名／要報到時亮紅點）
//   12-17 使用者「主要盃賽裡面會有類似春高這種賽程表 依據報名隊伍數量 然後每個隊伍可以點進去看參賽人員
//   如果是個人報名就以英文代號abcd 然後個人可以點進去加入隊伍 然後比賽主要介面上會可以選擇各個盃賽名稱,舉辦時間,報名隊伍數」
//   → 點「比賽」：盃賽清單（名稱、舉辦時間、報名隊伍數、狀態）→ 點一場：左邊春高那種兩邊往中間打的賽程表、右邊 A、B、C… 隊
//     → 點一隊看隊員、加入／換隊／退出；報到時間到了上面出現「報到」。
//   12-17 使用者「辦比賽的人可以收金幣 但同時他也要花金幣 然後會有辦比賽面板 要10等以上才可以辦比賽 5等才可以參加」
//   「辦比賽至少要三個人一起附屬才可以辦 所以主辦人會有三個」「主辦人如果有人退出 就全部費用還回去取消比賽」
//   → 清單上方「辦比賽」：填比賽＋另外兩位主辦的暱稱 → 籌備中（只有主辦看得到）→ 兩位在自己的比賽清單按同意 → 公開報名；
//     開辦費 1000 三人分攤；報名費 0～500 加入時付；任何主辦退出／拒絕就整場取消、全退。
//   資料在 Supabase（supabase/058_cups.sql）；抽籤、開房、帶人進場、記結果由台北伺服器做（server/shared/cup.mjs）。
//   省流量（12-17 使用者「這感覺會是一個很大的資料量 要盡量壓低」）：清單存在本機 3 分鐘（進大廳不重讀）；
//     視窗開著：清單每 60 秒、一場每 30 秒帶版本號檢查（沒變只回一行）；伺服器說「有更新」只在視窗開著才讀；到了報到開放／截止／開賽才再讀。
const CLOSE_MIN = 5, SEAT = 6;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const L = (i) => String.fromCharCode(65 + i);   // 0 → A
let cups = [], cur = null, view = 'list', roster = null, armed = '', skew = 0, dlg = null, tab = null, openTimer = 0, edgeTimer = 0, busy = false, msg = '';

async function api(op, id, arg) {
  if (globalThis.__vbCupApi) return globalThis.__vbCupApi(op, id, arg);   // 開發預覽用的假資料
  const { authMode, getAccountService } = await import('./auth.js');
  if (authMode() !== 'account') return null;
  const s = await getAccountService(); if (!s || !(await s.signedIn()) || !s.cup) return null;
  return s.cup(op, id, arg);
}
const now = () => Date.now() + skew;
const t = (c, k) => Date.parse(c[k]);
const checkinAt = (c) => t(c, 'starts_at') - c.checkin_min * 60e3, closeAt = (c) => t(c, 'starts_at') - CLOSE_MIN * 60e3;
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const day = (ms) => { const d = new Date(ms), w = '日一二三四五六'[d.getDay()]; return `${d.getMonth() + 1}/${d.getDate()}（${w}）${hm(ms)}`; };
const fmt = (c) => `${c.score_to} 分・${c.best_of === 1 ? '一局' : c.best_of === 3 ? '三局兩勝' : '五局三勝'}`;
const live = (c) => ['draft', 'open', 'drawn', 'playing'].includes(c.status);
const coinsChanged = () => import('./progress.js').then((P) => P.loadProgress({ force: true })).catch(() => {});   // 付了／退了金幣：大廳金幣數字跟著變

// 現在玩家該做什麼（分頁紅點）
function todo(c) {
  if (c && c.status === 'draft' && c.host === 'ask') return 'host';
  if (!c || c.status !== 'open') return '';
  const n = now(), me = c.me;
  if (!me) return n < t(c, 'signup_until') ? 'join' : '';
  if (!me.checked && n >= checkinAt(c) && n < closeAt(c)) return 'checkin';
  return '';
}
function statusText(c) {
  const n = now();
  if (c.status === 'open') return n < t(c, 'signup_until') && n < checkinAt(c) ? '報名中' : n < closeAt(c) ? '報到中' : '抽籤中';
  return { draft: '籌備中', drawn: '已抽籤', playing: '比賽中', done: '已結束', cancelled: '已取消' }[c.status] || '';
}

// ---------- 賽程表（跟伺服器 server/shared/cup.mjs 同一套籤位） ----------
function seedOrder(size) {
  let s = [1];
  while (s.length < size) { const n = s.length * 2; s = s.flatMap((x) => [x, n + 1 - x]); }
  return s;
}
function roundName(r, R) { const k = R - 1 - r; return k === 0 ? '決賽' : k === 1 ? '準決賽' : r === 0 ? '預賽' : '複賽'; }
// 還沒抽籤：照目前報名的隊數畫一張空的（隊伍寫「?」）
function blankBracket(n) {
  let size = 2; while (size < n) size *= 2;
  const slot = seedOrder(size).map((s) => (s <= n ? -2 : null)), rounds = [];
  for (let k = size / 2, r = 0; k >= 1; k /= 2, r++) rounds.push(Array.from({ length: k }, (_, i) => (r ? { a: -1, b: -1, st: 'wait' } : { a: slot[i * 2], b: slot[i * 2 + 1], st: 'wait' })));
  for (const m of rounds[0]) if (m.a == null || m.b == null) m.st = 'bye';
  return { size, out: [], rounds };
}

// 畫成 SVG：左半邊往右打、右半邊往左打、中間決賽（像春高的組合表）；贏的線變橘色
function bracketSvg(br, mine, best) {
  const R = br.rounds.length, P = br.size, half = Math.max(1, P / 2);
  const rowH = 34, labW = 60, colW = R > 3 ? 40 : 54, gap = 110, top = Math.max(30, 78 - half * rowH / 2);   // 隊少的時候上面留空間給「冠軍」那格
  const sideW = labW + Math.max(0, R - 1) * colW, W = sideW * 2 + gap, H = top + half * rowH + 34, mid = W / 2;
  const X = (left, x) => (left ? x : W - x);
  const leafY = (j) => top + ((j % half) + 0.5) * rowH;
  const ny = (r, i) => (r === 0 ? (leafY(i * 2) + leafY(i * 2 + 1)) / 2 : (ny(r - 1, i * 2) + ny(r - 1, i * 2 + 1)) / 2);
  const nx = (r) => labW + (r + 1) * colW;
  const lines = [], labels = [], notes = [], heads = [];
  const label = (tm, left, y) => {
    if (tm == null) return;
    const x = left ? 2 : W - labW + 4, w = labW - 6, known = tm >= 0;
    labels.push(`<g class="bt${tm === mine ? ' me' : ''}${known ? '' : ' unk'}"${known ? ` data-team="${tm}" role="button" tabindex="0" aria-label="${L(tm)} 隊"` : ''}>`
      + `<rect x="${x}" y="${y - 12}" width="${w}" height="24" rx="4"/><text x="${x + w / 2}" y="${y + 5}" text-anchor="middle">${known ? L(tm) + ' 隊' : '?'}</text></g>`);
  };
  const score = (m) => {
    if (m.ff) return '不戰';
    const s = best > 1 && Array.isArray(m.sets) ? m.sets : m.sc;
    return Array.isArray(s) ? `${s[0]}:${s[1]}` : '';
  };
  const note = (m, x, y, anchor) => {
    if (m.st === 'play') notes.push(`<text class="cb-live" x="${x}" y="${y}" text-anchor="${anchor}">比賽中</text>`);
    else if (m.st === 'done') { const s = score(m); if (s) notes.push(`<text class="cb-sc" x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`); }
  };
  // 前面幾輪（兩邊各自往中間）
  for (let r = 0; r < R - 1; r++) {
    const n = br.rounds[r].length;
    br.rounds[r].forEach((m, i) => {
      const left = i < n / 2, xn = nx(r), yn = ny(r, i);
      for (const k of [0, 1]) {
        let xc, yc, tm;
        if (r === 0) {
          tm = k ? m.b : m.a; if (tm == null) continue;
          if (m.st === 'bye') { xc = labW; yc = yn; label(tm, left, yn); }
          else { xc = labW; yc = leafY(i * 2 + k); label(tm, left, yc); }
        } else { const c = br.rounds[r - 1][i * 2 + k]; xc = nx(r - 1); yc = ny(r - 1, i * 2 + k); tm = k ? m.b : m.a; }
        const won = m.st === 'done' && tm != null && tm >= 0 && m.w === tm;
        lines.push(`<path class="${won ? 'w' : ''}" d="M${X(left, xc)} ${yc}H${X(left, xn)}V${yn}"/>`);
      }
      if (m.st !== 'bye') note(m, X(left, xn + 5), yn - 6, left ? 'start' : 'end');
    });
    if (r === 0 || br.rounds[r].length) {
      heads.push(`<text x="${labW + (r + 0.5) * colW}" y="16" text-anchor="middle">${roundName(r, R)}</text>`);
      heads.push(`<text x="${W - labW - (r + 0.5) * colW}" y="16" text-anchor="middle">${roundName(r, R)}</text>`);
    }
  }
  // 決賽
  const f = br.rounds[R - 1][0], yF = R === 1 ? leafY(0) : ny(R - 2, 0);
  for (const k of [0, 1]) {
    const left = k === 0, tm = k ? f.b : f.a, xc = R === 1 ? labW : nx(R - 2);
    if (R === 1) label(tm, left, yF);
    const won = f.st === 'done' && tm >= 0 && f.w === tm;
    lines.push(`<path class="${won ? 'w' : ''}" d="M${X(left, xc)} ${yF}H${mid}"/>`);
  }
  heads.push(`<text class="cb-final" x="${mid}" y="16" text-anchor="middle">決賽</text>`);
  if (f.st === 'done' && f.w >= 0) {
    lines.push(`<path class="w" d="M${mid} ${yF}V${yF - 22}"/>`);
    labels.push(`<g class="bt champ${f.w === mine ? ' me' : ''}" data-team="${f.w}" role="button" tabindex="0" aria-label="冠軍 ${L(f.w)} 隊"><rect x="${mid - 42}" y="${yF - 50}" width="84" height="28" rx="5"/>`
      + `<text x="${mid}" y="${yF - 31}" text-anchor="middle">冠軍 ${L(f.w)} 隊</text></g>`);
  }
  note(f, mid, yF + 18, 'middle');
  return `<svg class="cup-svg" viewBox="0 0 ${W} ${H}" style="max-width:${Math.round(W * 1.7)}px" role="img" aria-label="賽程表"><g class="cb-h">${heads.join('')}</g><g class="cb-l">${lines.join('')}</g>${notes.join('')}${labels.join('')}</svg>`;
}

// ---------- 畫面 ----------
const CSS = `
#tab-cup:disabled { cursor: default; color: rgba(255,244,223,.6); } #tab-cup .cup-soon { margin-left: .25em; padding: .1em .35em; border-radius: .2em; background: rgba(16,23,35,.55); color: #FFF4DF; font-size: .58em; font-weight: 800; letter-spacing: 0; vertical-align: .15em; white-space: nowrap; }
#tab-cup .cup-dot { display: inline-block; width: 8px; height: 8px; margin-left: 5px; vertical-align: 3px; border-radius: 50%; background: #F2545B; box-shadow: 0 0 0 2px rgba(16,23,35,.6); animation: cup-blink 1.2s ease-in-out infinite; }
@keyframes cup-blink { 50% { opacity: .3; } }
#cup-panel { width: min(1000px, calc(100vw - 24px)); height: min(660px, calc(100dvh - 24px)); max-height: none; padding: 0; border: 2px solid #101723; border-radius: 8px; background: #0B1B3A; color: #FFF4DF;
  box-shadow: 6px 6px 0 rgba(16,23,35,.6); font: 15px/1.5 system-ui, sans-serif; overflow: hidden; }
#cup-panel[open] { display: flex; flex-direction: column; }
#cup-panel::backdrop { background: rgba(5,10,20,.6); }
#cup-panel header { flex: none; display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: #FFB81C; color: #101723; }
#cup-panel header h2 { flex: 1; min-width: 0; margin: 0; font-size: 19px; font-weight: 900; color: #101723; -webkit-text-fill-color: #101723; background: none; text-shadow: none; letter-spacing: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cup-panel header button { flex: none; width: 34px; height: 34px; min-height: 0; padding: 0; border: 0; border-radius: 6px; background: #101723; color: #FFB81C; font: 900 18px/34px system-ui, sans-serif; cursor: pointer; }
#cup-panel header button[hidden] { display: none; }
#cup-panel .cup-in { flex: 1; min-height: 0; overflow: auto; padding: 12px 14px 14px; }
#cup-panel .cup-empty { margin: 30px 0; text-align: center; color: #A9B6D1; }
/* 清單 */
#cup-panel .cl-head, #cup-panel .cl { display: grid; grid-template-columns: minmax(0, 1.6fr) 1.2fr .8fr .8fr; align-items: center; gap: 10px; }
#cup-panel .cl-head { padding: 0 14px 6px; font-size: 13px; color: #A9B6D1; }
#cup-panel .cl { width: 100%; margin: 0 0 8px; padding: 12px 14px; border: 2px solid rgba(255,244,223,.14); border-radius: 6px; background: rgba(255,244,223,.06); color: #FFF4DF; font: 700 16px/1.3 system-ui, sans-serif; text-align: left; cursor: pointer; }
#cup-panel .cl:hover { border-color: #FFB81C; }
#cup-panel .cl .n { font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#cup-panel .cl .mine { margin-left: 8px; padding: 1px 6px; border-radius: 4px; background: #D8583A; font-size: 12px; }
#cup-panel .cup-dot { display: inline-block; width: 8px; height: 8px; margin-right: 6px; vertical-align: 2px; border-radius: 50%; background: #F2545B; animation: cup-blink 1.2s ease-in-out infinite; }
#cup-panel .st { justify-self: start; padding: 2px 8px; border-radius: 4px; font-size: 13px; background: rgba(255,244,223,.12); }
#cup-panel .st.open { background: #1E9489; } #cup-panel .st.draft { background: #7A5BB5; } #cup-panel .st.playing { background: #D8583A; } #cup-panel .st.drawn { background: #2B57A8; }
#cup-panel .cl-top { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; } #cup-panel .cl-top span { font-size: 13px; color: #A9B6D1; }
#cup-panel .cl-top button { min-height: 40px; padding: 0 22px; border: 2px solid #101723; border-radius: 6px; font: 900 16px system-ui, sans-serif; cursor: pointer; }
#cup-panel .cl .mine.ask { background: #7A5BB5; }
#cup-panel .cup-hosts { font-size: 13px; color: #C9D3E6; }
#cup-panel .cup-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 12px; align-content: start; max-width: 760px; margin: 0 auto; }
#cup-panel .cup-form .w2 { grid-column: span 2; } #cup-panel .cup-form p.w2, #cup-panel .cup-form button.w2 { grid-column: 1 / -1; }
#cup-panel .cup-form label { display: flex; flex-direction: column; gap: 4px; margin: 0; font-size: 13px; color: #A9B6D1; }
#cup-panel .cup-form input, #cup-panel .cup-form select { min-height: 38px; padding: 0 10px; border: 1px solid rgba(255,244,223,.25); border-radius: 5px; background: #10264d; color: #FFF4DF; font: 700 15px system-ui, sans-serif; }
#cup-panel .cup-form button { min-height: 44px; border: 2px solid #101723; border-radius: 6px; font: 900 16px system-ui, sans-serif; cursor: pointer; } #cup-panel .cup-form button:disabled { opacity: .5; cursor: default; }
#cup-panel .cup-note { margin: 0; font-size: 13px; color: #A9B6D1; }
/* 一場 */
#cup-panel .cup-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 10px; }
#cup-panel .cup-when { font-size: 16px; font-weight: 900; }
#cup-panel .cup-facts { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
#cup-panel .cup-facts li { padding: 1px 8px; border: 1px solid rgba(255,244,223,.25); border-radius: 4px; font-size: 13px; color: #C9D3E6; }
#cup-panel .cup-facts li.gold { border-color: #FFB81C; color: #FFB81C; }
#cup-panel .cup-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 10px; padding: 8px 10px; border-radius: 6px; background: rgba(255,244,223,.08); }
#cup-panel .cup-state { flex: 1; min-width: 160px; font-weight: 800; }
#cup-panel .cup-bar button, #cup-panel .cup-ros button.go { min-height: 38px; padding: 0 18px; border: 2px solid #101723; border-radius: 6px; font: 900 15px system-ui, sans-serif; cursor: pointer; }
#cup-panel .b1 { background: #D8583A; color: #FFF4DF; } #cup-panel .b2 { background: #1B3366; color: #C9D3E6; }
#cup-panel .b0 { background: transparent; border-color: rgba(255,244,223,.25) !important; color: #A9B6D1; cursor: default !important; }
#cup-panel .cup-msg { margin: -4px 0 8px; color: #FF8A80; font-size: 13px; }
#cup-panel .cup-body { display: grid; grid-template-columns: minmax(0, 1fr) 250px; gap: 12px; align-items: start; }
#cup-panel .cup-br { min-width: 0; overflow-x: auto; padding: 6px 4px; border-radius: 6px; background: rgba(0,0,0,.18); }
#cup-panel .cup-svg { display: block; width: 100%; height: auto; min-width: 420px; margin: 0 auto; }
#cup-panel .cup-cap { margin: 4px 6px 0; font-size: 13px; color: #A9B6D1; text-align: center; }
#cup-panel .cb-h text { fill: #A9B6D1; font: 700 12px system-ui, sans-serif; } #cup-panel .cb-h .cb-final { fill: #FFB81C; font-weight: 900; }
#cup-panel .cb-l path { fill: none; stroke: rgba(255,244,223,.35); stroke-width: 2; } #cup-panel .cb-l path.w { stroke: #F28C38; stroke-width: 3.5; }
#cup-panel .cb-sc { fill: #FFF4DF; font: 800 11px system-ui, sans-serif; } #cup-panel .cb-live { fill: #FF8A5C; font: 800 11px system-ui, sans-serif; }
#cup-panel .bt rect { fill: #1B3366; stroke: rgba(255,244,223,.3); stroke-width: 1.5; } #cup-panel .bt text { fill: #FFF4DF; font: 900 13px system-ui, sans-serif; pointer-events: none; }
#cup-panel .bt[data-team] { cursor: pointer; } #cup-panel .bt[data-team]:hover rect { stroke: #FFB81C; stroke-width: 2.5; }
#cup-panel .bt.me rect { fill: #D8583A; } #cup-panel .bt.unk rect { fill: rgba(255,244,223,.06); stroke-dasharray: 3 3; } #cup-panel .bt.unk text { fill: #6F7E9C; }
#cup-panel .bt.champ rect { fill: #FFB81C; stroke: #101723; } #cup-panel .bt.champ text { fill: #101723; }
#cup-panel .cup-side h3 { margin: 0 0 6px; font-size: 14px; color: #A9B6D1; }
#cup-panel .ct-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 6px; }
#cup-panel .ct { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-height: 64px; padding: 6px 4px; border: 2px solid rgba(255,244,223,.16); border-radius: 6px; background: rgba(255,244,223,.06); color: #FFF4DF; font: 700 12px/1.3 system-ui, sans-serif; cursor: pointer; }
#cup-panel .ct:hover { border-color: #FFB81C; } #cup-panel .ct b { display: block; font: 900 24px/1.1 system-ui, sans-serif; }
#cup-panel .ct.me { background: #D8583A; border-color: #101723; } #cup-panel .ct.full { opacity: .75; } #cup-panel .ct.out { opacity: .45; }
#cup-panel .ct small { display: block; color: #C9D3E6; } #cup-panel .ct.me small { color: #FFF4DF; }
#cup-panel .cup-ros { padding: 10px; border: 2px solid #FFB81C; border-radius: 6px; background: #10264d; }
#cup-panel .cup-ros .rh { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; }
#cup-panel .cup-ros .rh button { width: 30px; height: 30px; min-height: 0; padding: 0; border: 0; border-radius: 5px; background: rgba(255,244,223,.12); color: #FFF4DF; font: 900 16px system-ui, sans-serif; cursor: pointer; }
#cup-panel .cup-ros .rh b { font-size: 20px; } #cup-panel .cup-ros .rh span { color: #A9B6D1; font-size: 13px; }
#cup-panel .cup-ros ol { margin: 0 0 10px; padding: 0; list-style: none; }
#cup-panel .cup-ros li { display: flex; justify-content: space-between; gap: 6px; padding: 5px 8px; border-bottom: 1px solid rgba(255,244,223,.08); }
#cup-panel .cup-ros li.empty { color: #6F7E9C; } #cup-panel .cup-ros li i.no { color: #8A93A8; } #cup-panel .cup-ros li i { font-style: normal; font-size: 12px; color: #7FE0C9; } #cup-panel .cup-ros li.me { color: #FFB81C; font-weight: 900; }
#cup-panel .cup-ros button.go { width: 100%; }
html.m-touch #cup-panel { width: calc(100vw - 16px); height: calc(100dvh - 16px); font-size: 14px; }
html.m-touch #cup-panel .cup-in { padding: 8px 10px 10px; }
html.m-touch #cup-panel .cup-body { grid-template-columns: minmax(0, 1fr) 200px; gap: 8px; }
html.m-touch #cup-panel .cup-svg { min-width: 0; max-height: calc(100dvh - 150px); }   /* 手機橫放：整張賽程表看得到，不用上下捲 */
html.m-touch #cup-panel .cup-top { margin-bottom: 6px; } html.m-touch #cup-panel .cup-bar { margin-bottom: 6px; padding: 4px 8px; }
@media (max-width: 640px) { #cup-panel .cup-body { grid-template-columns: 1fr; } #cup-panel .cl, #cup-panel .cl-head { grid-template-columns: minmax(0, 1.4fr) 1.2fr .7fr; } #cup-panel .cl .st, #cup-panel .cl-head .h4 { display: none; } }`;

// 12-17 使用者「可以上正式站 但是要小標寫尚未開放(所有人不管幾等都沒辦法點進去)」「我測試站就是可以暢通無阻進去試用各種功能也可以加很多個自己當主辦」
//   → 正式站：分頁顯示「比賽 尚未開放」、點不進去、也不讀資料；測試站照常（測試員帳號在資料庫 059 放寬）
const CUP_OPEN = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let tester = false;   // 測試員（supabase/059）：辦比賽不限等級、主辦可以只有自己

// 分頁列「練習」和「球隊」中間的「比賽」（分頁列在 index.html：nav.lobby-tabs；手機版會被搬進上方列，按鈕跟著走）
function drawTab() {
  if (!document.getElementById('cup-css')) { const st = document.createElement('style'); st.id = 'cup-css'; st.textContent = CSS; document.head.append(st); }
  if (!tab || !tab.isConnected) {
    const nav = document.querySelector('nav.lobby-tabs'); if (!nav) return;
    tab = document.getElementById('tab-cup') || document.createElement('button'); tab.id = 'tab-cup'; tab.type = 'button'; tab.onclick = () => openCup();
    nav.insertBefore(tab, document.getElementById('tab-team') || null);
  }
  if (!CUP_OPEN) { tab.disabled = true; tab.innerHTML = '比賽<small class="cup-soon">尚未開放</small>'; tab.setAttribute('aria-label', '比賽（尚未開放）'); return; }
  const all = cups.map(todo), need = ['checkin', 'host', 'join'].find((k) => all.includes(k)) || '';   // 報到最急、再來是邀你主辦
  tab.innerHTML = `比賽${need ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}`;
  tab.setAttribute('aria-label', need === 'checkin' ? '比賽（要報到）' : need === 'host' ? '比賽（有人邀你一起主辦）' : need === 'join' ? '比賽（可以報名）' : '比賽');
}

function listHtml() {
  const top = '<div class="cl-top"><button type="button" class="b1" data-go="host">辦比賽</button><span>10 等以上・找兩位一起主辦</span></div>';
  if (!cups.length) return top + '<p class="cup-empty">目前沒有比賽</p>';
  const order = cups.slice().sort((a, b) => (live(b) - live(a)) || (live(a) ? t(a, 'starts_at') - t(b, 'starts_at') : t(b, 'starts_at') - t(a, 'starts_at')));
  return top + '<div class="cl-head"><span>盃賽名稱</span><span>舉辦時間</span><span>報名隊伍</span><span class="h4">狀態</span></div>'
    + order.map((c) => `<button type="button" class="cl" data-cup="${c.id}"><span class="n">${todo(c) ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}${esc(c.name)}${c.host === 'ask' && c.status === 'draft' ? '<span class="mine ask">邀你主辦</span>' : c.host ? '<span class="mine">主辦</span>' : ''}${c.me ? `<span class="mine">${L(c.me.team)} 隊</span>` : ''}</span>`
      + `<span>${day(t(c, 'starts_at'))}</span><span>${c.nteams} 隊</span><span class="st ${c.status === 'open' ? 'open' : c.status}">${statusText(c)}</span></button>`).join('');
}

// 自己的隊還在比（回到比賽鈕）
function myAlive(c) {
  const me = c.me, br = c.bracket; if (!me || !br?.rounds) return false;
  return br.rounds.flat().some((m) => (m.a === me.team || m.b === me.team) && (m.st === 'play' || m.st === 'wait'));
}
function stateLine(c) {
  const n = now(), me = c.me, br = c.bracket;
  if (c.status === 'draft') { const wait = (c.hosts || []).filter((h) => !h.ok).length; return c.host === 'ask' ? '邀你一起主辦' : `籌備中・等 ${wait} 位主辦同意`; }
  if (c.status === 'cancelled') return `已取消${c.why ? '・' + esc(c.why) : ''}`;
  if (c.status === 'done') { const f = br?.rounds?.[br.rounds.length - 1]?.[0]; return f && f.w >= 0 ? `${L(f.w)} 隊奪冠${me && me.team === f.w ? '・恭喜！' : ''}` : '已結束'; }
  if (c.status === 'drawn' || c.status === 'playing') {
    if (me && br?.out?.includes(me.team)) return `${L(me.team)} 隊報到不足，棄權`;
    if (me && !me.checked) return '你沒有報到';
    const head = c.status === 'drawn' ? `已抽籤・${hm(t(c, 'starts_at'))} 開賽` : '比賽中';
    if (!me) return head;
    if (!myAlive(c)) return `${head}・${L(me.team)} 隊止步`;
    return `${head}・你在 ${L(me.team)} 隊`;
  }
  if (!me) return n < t(c, 'signup_until') ? '點一隊加入' : '報名已截止';
  if (n < checkinAt(c)) return `你在 ${L(me.team)} 隊・${hm(checkinAt(c))} 開放報到`;
  if (n < closeAt(c)) return `你在 ${L(me.team)} 隊・報到到 ${hm(closeAt(c))}`;
  return '抽籤中';
}
function barButtons(c) {
  const n = now(), me = c.me, out = [];
  if (c.status === 'draft' && c.host === 'ask') return [['yes', '同意主辦（付 333 金幣）', 1], ['no', '拒絕', 2]];
  if ((c.host === 'lead' || c.host === 'co') && ['draft', 'open'].includes(c.status) && n < closeAt(c)) out.push(['edit', '編輯', 2], ['quit', armed === 'quit' ? '再按一次：整場取消、全退' : '退出主辦', 2]);
  if (c.status === 'open' && me && n >= checkinAt(c) && n < closeAt(c)) out.push(me.checked ? ['', '已報到', 0] : ['checkin', '報到', 1]);
  if (c.status === 'playing' && me && me.checked && myAlive(c)) out.push(['enter', '回到比賽', 1]);
  return out;
}
const teamsOf = (c) => new Map((c.teams || []).map((x) => [x.t, x.names || []]));
function teamsHtml(c) {
  const T = teamsOf(c), out = new Set(c.bracket?.out || []), open = c.status === 'open' || c.status === 'draft', showCheck = open ? now() >= checkinAt(c) : true;
  const idx = open ? Array.from({ length: c.max_teams }, (_, i) => i) : [...T.keys()].sort((a, b) => a - b);
  if (!idx.length) return '<p class="cup-empty">沒有隊伍</p>';
  return `<h3>隊伍</h3><div class="ct-grid">${idx.map((i) => {
    const names = T.get(i) || [], ok = names.filter((x) => x.checked).length;
    const sub = out.has(i) ? '棄權' : `${names.length}/${SEAT}${showCheck && names.length ? `・報到 ${ok}` : ''}`;
    return `<button type="button" class="ct${c.me?.team === i ? ' me' : ''}${names.length >= SEAT ? ' full' : ''}${out.has(i) ? ' out' : ''}" data-team="${i}"><b>${L(i)}</b><small>${sub}</small></button>`;
  }).join('')}</div>`;
}
function rosterHtml(c, i) {
  const names = teamsOf(c).get(i) || [], me = c.me, n = now(), canJoin = c.status === 'open' && n < t(c, 'signup_until');
  const rows = names.map((x) => `<li class="${x.me ? 'me' : ''}"><span>${esc(x.name)}${x.me ? '（你）' : ''}</span>${x.checked ? '<i>已報到</i>' : c.status !== 'open' ? '<i class="no">沒報到</i>' : ''}</li>`).join('')
    + Array.from({ length: Math.max(0, SEAT - names.length) }, () => `<li class="empty"><span>${c.status === 'open' ? '空位' : '電腦補上'}</span></li>`).join('');
  let btn = '';
  if (c.status === 'open' && me?.team === i && n < closeAt(c)) btn = '<button type="button" class="go b2" data-op="leave">退出比賽</button>';
  else if (canJoin && names.length < SEAT) btn = `<button type="button" class="go b1" data-op="join" data-t="${i}">${me ? '換到這隊' : c.fee > 0 ? `加入這隊（${c.fee} 金幣）` : '加入這隊'}</button>`;
  else if (canJoin) btn = '<button type="button" class="go b0" disabled>這隊滿了</button>';
  return `<div class="cup-ros"><div class="rh"><button type="button" data-ros="x" aria-label="回到隊伍">‹</button><b>${L(i)} 隊</b><span>${names.length}/${SEAT}</span></div><ol>${rows}</ol>${btn}</div>`;
}
function detailHtml(c) {
  const br = c.bracket?.rounds ? c.bracket : blankBracket(Math.max(2, c.nteams || 0));
  const btn = barButtons(c), out = c.bracket?.out || [];
  const cap = !c.bracket?.rounds ? (c.status === 'open' ? `${hm(closeAt(c))} 抽籤` : '') : out.length ? `棄權　${out.map((x) => L(x) + ' 隊').join('、')}` : '';
  return `<div class="cup-top"><span class="cup-when">${day(t(c, 'starts_at'))} 開賽</span>
      <ul class="cup-facts"><li>6 對 6</li><li>${fmt(c)}</li>${c.min_lv > 1 ? `<li>Lv${c.min_lv} 以上</li>` : ''}<li>每隊至少 ${c.min_humans} 人報到</li><li>${c.fee > 0 ? `報名費 ${c.fee} 金幣` : '免報名費'}</li><li class="gold">冠軍稱號「${esc(c.title)}」</li></ul>
      ${(c.hosts || []).length ? `<span class="cup-hosts">主辦 ${c.hosts.map((h) => esc(h.name) + (h.ok ? '' : '（待同意）')).join('・')}</span>` : ''}</div>
    <div class="cup-bar"><span class="cup-state">${stateLine(c)}</span>${btn.map(([op, label, k]) => `<button type="button" class="b${k}"${op ? ` data-op="${op}"` : ' disabled'}${busy ? ' disabled' : ''}>${label}</button>`).join('')}</div>
    ${msg ? `<p class="cup-msg" role="status">${esc(msg)}</p>` : ''}
    <div class="cup-body"><div class="cup-br">${bracketSvg(br, c.me?.checked || c.status === 'open' ? c.me?.team : undefined, c.best_of)}${cap ? `<p class="cup-cap">${cap}</p>` : ''}</div>
      <div class="cup-side">${roster != null ? rosterHtml(c, roster) : teamsHtml(c)}</div></div>`;
}

// 辦比賽表單（10 等以上）
function nextEight() { const d = new Date(now() + 24 * 3600e3); d.setHours(20, 0, 0, 0); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
let myLv = 0;
// 辦比賽表單；e＝要修改的那場（12-17 使用者「按辦了就不能編輯了這不對」→ 主辦報名截止前都能改，supabase/060）
const localDt = (ms) => { const d = new Date(ms), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const opts = (list, v) => list.map(([val, txt]) => `<option value="${val}"${String(val) === String(v) ? ' selected' : ''}>${txt}</option>`).join('');
function hostHtml(e) {
  const low = !e && !tester && myLv && myLv < 10, feeLock = e && e.n > 0;
  const top = e ? '' : low ? '<p class="w2 cup-msg">10 等以上才能辦比賽</p>' : tester ? '<p class="w2 cup-note">測試員：不限等級、不收錢、主辦可以留空（只有自己）</p>' : '';
  return `<form class="cup-form" autocomplete="off">${top}
    <label class="w2">比賽名稱<input name="cupname" maxlength="20" required autocomplete="off" placeholder="例：週末友誼盃" value="${e ? esc(e.name) : ''}"></label>
    <label class="w2">開賽時間<input name="starts_at" type="datetime-local" required value="${e ? localDt(t(e, 'starts_at')) : nextEight()}"></label>
    <label>每局<select name="score_to">${opts([[25, 25], [21, 21], [15, 15]], e?.score_to ?? 25)}</select></label>
    <label>局數<select name="best_of">${opts([[3, '三局兩勝'], [1, '一局'], [5, '五局三勝']], e?.best_of ?? 3)}</select></label>
    <label>最多幾隊<input name="max_teams" type="number" min="2" max="16" step="1" required value="${e?.max_teams ?? 8}"></label>
    <label>每隊至少報到<select name="min_humans">${opts([1, 2, 3, 4, 5, 6].map((x) => [x, x]), e?.min_humans ?? 3)}</select></label>
    <label>報名費<input name="fee" type="number" min="0" max="500" step="10" value="${e ? e.fee : 100}"${feeLock ? ' disabled title="已經有人報名，不能改"' : ''}></label>
    <label>冠軍稱號<input name="cuptitle" maxlength="12" autocomplete="off" placeholder="不填＝名稱＋冠軍" value="${e ? esc(e.title) : ''}"></label>
    ${e ? '' : `<label>一起主辦<input name="co1" maxlength="20"${tester ? ' placeholder="可留空"' : ' required placeholder="暱稱"'}></label>
    <label>一起主辦<input name="co2" maxlength="20"${tester ? ' placeholder="可留空"' : ' required placeholder="暱稱"'}></label>
    <p class="w2 cup-note">開辦費 1000 三人分攤・兩位同意後公開・有主辦退出就取消全退・報名費打完三人平分（最多 3000）</p>`}
    ${msg ? `<p class="w2 cup-msg" role="status">${esc(msg)}</p>` : ''}
    <button type="submit" class="w2 b1"${busy || low ? ' disabled' : ''}>${e ? '儲存' : tester ? '發起' : '發起（付 334 金幣）'}</button></form>`;
}
async function submitHost(f) {
  if (busy) return;
  const v = Object.fromEntries(new FormData(f)), at = new Date(v.starts_at), mt = Math.round(+v.max_teams);
  if (!(at > 0)) { msg = '開賽時間不對'; drawDlg(); return; }
  if (!(mt >= 2 && mt <= 16)) { msg = '隊伍數 2～16'; drawDlg(); return; }
  const edit = view === 'edit' && cur;
  busy = true; msg = ''; drawDlg();
  try {
    const p = { name: v.cupname, score_to: +v.score_to, best_of: +v.best_of, max_teams: mt, min_humans: +v.min_humans, title: v.cuptitle };
    if (v.fee != null) p.fee = Math.max(0, Math.min(500, Math.round(+v.fee || 0)));   // 有人報名後報名費欄是鎖的（不送）
    if (!edit || Math.abs(at - t(cur, 'starts_at')) >= 60e3) p.starts_at = at.toISOString();   // 開賽時間沒動就不送（不然會被「至少 15 分鐘後」擋）
    const r = edit ? await api('edit', cur.id, p) : await api('host', null, { ...p, co: [v.co1, v.co2] });
    if (r && r.id) { take(r); cur = r; view = 'cup'; roster = null; if (!edit) coinsChanged(); }
  } catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; drawDlg();
}

function drawDlg() {
  if (!dlg?.open) return;
  const h2 = dlg.querySelector('h2'), back = dlg.querySelector('.cup-back'), box = dlg.querySelector('.cup-in');
  if (view === 'host' || view === 'edit') { const e = view === 'edit' ? cur : null; h2.textContent = e ? '修改比賽' : '辦比賽'; back.hidden = false; const keep = box.querySelector('form') ? Object.fromEntries(new FormData(box.querySelector('form'))) : null;
    box.innerHTML = hostHtml(e); if (keep) for (const [k, val] of Object.entries(keep)) { const el = box.querySelector(`[name="${k}"]`); if (el) el.value = val; } return; }
  if (view === 'cup' && cur) { h2.textContent = cur.name; back.hidden = false; const y = box.scrollTop; box.innerHTML = detailHtml(cur); box.scrollTop = y; }
  else { h2.textContent = '比賽'; back.hidden = true; box.innerHTML = listHtml(); }
}

async function showCup(id) {
  view = 'cup'; roster = null; msg = '';
  const c = cups.find((x) => x.id === id);
  cur = cur && cur.id === id ? cur : c ? { ...c } : null; drawDlg();
  await loadCur(id);
}
async function loadCur(id = cur?.id) {
  if (!id) return;
  try {
    const v = await api('get', id, cur && cur.id === id && cur.teams ? cur.ver : null);
    if (v && v.same) { skew = Date.parse(v.now) - Date.now() || skew; return; }   // 沒變：不重畫
    if (v && v.id) { take(v); cur = v; }
  } catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  drawDlg();
}
function take(v) {   // 一場的最新資料也更新到清單（紅點、隊伍數）
  skew = Date.parse(v.now) - Date.now() || skew;
  const { teams, bracket, ...card } = v;
  cups = cups.some((x) => x.id === v.id) ? cups.map((x) => (x.id === v.id ? { ...x, ...card } : x)) : cups.concat(card);
  try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), skew, list: cups })); } catch {}
  drawTab();
}

async function act(op, team) {
  const c = cur; if (!c || busy) return;
  if (op === 'quit' && armed !== 'quit') { armed = 'quit'; drawDlg(); setTimeout(() => { if (armed === 'quit') { armed = ''; drawDlg(); } }, 4000); return; }   // 退出主辦會取消整場：按兩次
  armed = '';
  if (op === 'edit') { view = 'edit'; msg = ''; drawDlg(); return; }
  if (op === 'enter') { window.VBPartyBridge?.send?.({ k: 'cup-enter' }); msg = '帶你回到比賽…'; drawDlg(); return; }
  busy = true; msg = ''; drawDlg();
  try { const v = await api(op, c.id, team); if (v && v.id) { take(v); cur = v; if (op === 'leave') roster = null; if (op !== 'checkin') coinsChanged(); } }
  catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; draw();
}

export async function openCup(id) {
  if (!CUP_OPEN) return;
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'cup-panel'; dlg.setAttribute('aria-label', '比賽');
    dlg.innerHTML = '<header><button type="button" class="cup-back" aria-label="回到比賽清單" hidden>‹</button><h2></h2><button type="button" class="cup-x" aria-label="關閉">✕</button></header><div class="cup-in"></div>';
    dlg.addEventListener('click', (e) => {
      const el = e.target;
      if (el === dlg || el.closest('.cup-x')) { dlg.close(); return; }
      if (el.closest('.cup-back') && view === 'edit') { view = 'cup'; msg = ''; drawDlg(); return; }   // 修改比賽：返回那一場
      if (el.closest('.cup-back')) { view = 'list'; cur = null; roster = null; msg = ''; armed = ''; drawDlg(); return; }
      if (el.closest('[data-go="host"]')) { view = 'host'; msg = ''; api('me').then((r) => { tester = !!r?.tester; if (view === 'host') drawDlg(); }, () => {}); import('./progress.js').then((P) => { const p = P.cachedProgress?.(); myLv = p ? P.levelOf(p.exp) : 0; if (view === 'host') drawDlg(); }).catch(() => {}); drawDlg(); return; }
      const row = el.closest('[data-cup]'); if (row) { showCup(Number(row.dataset.cup)); return; }
      if (el.closest('[data-ros]')) { roster = null; drawDlg(); return; }
      const b = el.closest('[data-op]'); if (b && !b.disabled) { act(b.dataset.op, b.dataset.t != null ? Number(b.dataset.t) : undefined); return; }
      const tm = el.closest('[data-team]'); if (tm) { roster = Number(tm.dataset.team); msg = ''; drawDlg(); }
    });
    dlg.addEventListener('submit', (e) => { const f = e.target.closest('.cup-form'); if (f) { e.preventDefault(); submitHost(f); } });
    dlg.addEventListener('keydown', (e) => { const tm = e.target.closest?.('g[data-team]'); if (tm && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); roster = Number(tm.dataset.team); drawDlg(); } });
    dlg.addEventListener('close', () => { clearInterval(openTimer); openTimer = 0; msg = ''; });
    document.body.append(dlg);
  }
  if (!dlg.open) dlg.showModal();
  if (id != null) showCup(id); else { view = 'list'; cur = null; roster = null; drawDlg(); load(true); }   // 點開比賽：讀最新的一次
  // 視窗開著才定時檢查：一場 30 秒（帶版本號，沒變只回一行）、清單 60 秒
  clearInterval(openTimer); let k = 0;
  openTimer = setInterval(() => { if (document.visibilityState !== 'visible') return; k++; if (view === 'cup') loadCur(); else if (view === 'list' && k % 2 === 0) load(true); }, 30e3);
}

function draw() {
  drawTab(); drawDlg();
  // 下一個時間點（報到開放、報到截止、開賽）過 5 秒再讀一次：紅點、按鈕跟著變
  clearTimeout(edgeTimer);
  const n = now(), next = cups.filter((c) => c.status === 'open' || c.status === 'drawn').flatMap((c) => [checkinAt(c), closeAt(c), t(c, 'starts_at')]).filter((x) => x > n).sort((a, b) => a - b)[0];
  edgeTimer = setTimeout(() => { load(true); if (view === 'cup' && dlg?.open) loadCur(); }, next ? Math.min(next - n + 5000 + Math.random() * 20e3, 6 * 3600e3) : 60 * 60e3);   // 加亂數：大家不要同一秒一起讀
}

const CACHE = 'vb.cups', CACHE_MS = 3 * 60e3;
export async function load(force = false) {
  if (!CUP_OPEN) { draw(); return; }   // 正式站還沒開放：不讀
  if (!force) {   // 3 分鐘內讀過就用本機存的（回大廳、換頁不重讀）
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && Date.now() - c.at < CACHE_MS && Array.isArray(c.list)) { cups = c.list; skew = c.skew || 0; draw(); return; } } catch {}
  }
  try {
    const list = await api('list');
    if (!Array.isArray(list)) return;
    cups = list; const s = list[0] && Date.parse(list[0].now); if (s) skew = s - Date.now();
    try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), skew, list })); } catch {}
  } catch (e) { if (e?.notReady) cups = []; }
  draw();
}

// 伺服器提醒（大廳連線 k:'cup'）：報到開放、開賽前 10 分鐘還沒報到、抽好籤、一場打完
addEventListener('vb-cup', (e) => {
  if (!CUP_OPEN) return;
  const m = e.detail || {}, id = m.cup?.id;
  if (m.e === 'checkin') { load(true).then(() => { if (id != null && !(dlg?.open && view === 'cup' && cur?.id === id)) openCup(id); }); return; }
  if (!dlg?.open) return;   // 「有更新」（抽籤、一場打完）：視窗沒開就不讀，開的時候再讀
  setTimeout(() => { if (view === 'cup' && cur?.id === id) loadCur(); else if (view === 'list') load(true); }, Math.random() * 8000);   // 錯開：幾十個人不要同一秒一起讀
});
window.VBCup = { load, open: openCup };
drawTab(); load();

// WEB-010 比賽結算面板：等級＋分數、戰力六角圖、五個評分面向長條圖、這場數據、文字解說、經驗金幣、全場排名
// gym.html 在開房比賽結束時呼叫 showMatchResult(...)；經驗算好後再呼叫 setMatchReward(...)
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HEX = ['攻擊', '攔網', '發球', '接球', '舉球', '穩定'];
const BARS = [['c', '得分貢獻', 40], ['f', '效率', 10], ['p', '參與度', 15], ['r', '位置表現', 25], ['w', '比賽結果', 10]];   // 12-22 跟 vmRateMatch 的權重一起改
const ROLE = { st: '舉球', rc: '接球', sp: '攻擊', bt: '攔網' };
const GRADE_COL = { S: '#FFD84F', A: '#7CE0A3', B: '#6FB7FF', C: '#C9B6FF', D: '#FF8A80' };

function css() {
  if (document.getElementById('mr-css')) return;
  const s = document.createElement('style'); s.id = 'mr-css';
  s.textContent = `
/* 12-18 使用者「整個可以再改好看一點、顯示數據的方式也是」：海報風重排（斜切色塊、Anton 大數字、少字）
   評分怎麼來改成一條分段長條：每段＝那一項拿到幾分（滿分照比重 40／10／15／25／10），五段加起來就是總分 */
#mr-panel { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: transparent; padding: 16px; font-family: inherit; }
#mr-panel[hidden] { display: none; }
.mr-box { width: min(1100px, 100%); max-height: 100%; overflow: auto; background: rgba(14,22,38,.52); text-shadow: 0 1px 2px rgba(0,0,0,.75); color: #fff; border-top: 5px solid #F2B705; border-radius: 4px; padding: 0 22px 14px; box-shadow: 0 18px 50px rgba(0,0,0,.4); }
.mr-box.lost { border-top-color: #6FB7FF; }
.mr-head { display: flex; align-items: center; gap: 18px; padding: 14px 0 12px; border-bottom: 1px solid rgba(255,255,255,.16); }
.mr-grade { flex: none; width: 84px; height: 74px; display: grid; place-items: center; color: #0E1626; font-family: Anton, sans-serif; font-size: 56px; line-height: 1; text-shadow: none; clip-path: polygon(16% 0, 100% 0, 84% 100%, 0 100%); }
.mr-ttl { min-width: 0; } .mr-ttl h3 { margin: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 10px; font-size: 30px; font-weight: 900; letter-spacing: .08em; line-height: 1.1; }
.mr-ttl p { margin: 6px 0 0; color: #C8D0DC; font-size: 13px; } .mr-ttl p b { margin: 0 6px; font-family: Anton, sans-serif; font-weight: 400; font-size: 22px; color: #fff; letter-spacing: .04em; vertical-align: -2px; }
.mr-mvp, .mr-tag { display: inline-block; padding: 3px 12px 2px; background: #F2B705; color: #0E1626; font-family: Anton, sans-serif; font-weight: 400; font-size: 17px; letter-spacing: .1em; line-height: 1.2; text-shadow: none; clip-path: polygon(10% 0, 100% 0, 90% 100%, 0 100%); }
.mr-best-loser { display: inline-block; margin-left: 6px; padding: 2px 9px; background: #6FB7FF; color: #0E1626; font-size: 12px; font-weight: 900; line-height: 1.35; text-shadow: none; letter-spacing: 0; clip-path: polygon(8% 0, 100% 0, 92% 100%, 0 100%); }
.mr-spk { margin-left: auto; text-align: right; line-height: 1.2; } .mr-spk b { font-family: Anton, sans-serif; font-weight: 400; font-size: 36px; color: #FFB81C; } .mr-spk span { font-size: 13px; color: #FFF4DF; } .mr-spk small { display: block; color: #B8C2D0; font-size: 12px; }
.mr-score { margin-left: auto; padding-left: 18px; border-left: 1px solid rgba(255,255,255,.2); text-align: center; } .mr-spk + .mr-score { margin-left: 0; }
.mr-score b { display: block; font-family: Anton, sans-serif; font-weight: 400; font-size: 58px; line-height: .95; } .mr-score small { color: #B8C2D0; font-size: 12px; letter-spacing: .3em; }
.mr-cols { display: grid; grid-template-columns: 240px minmax(0, 1fr) 250px; gap: 22px; margin-top: 14px; align-items: start; }
.mr-cols h4, .mr-rank h5 { margin: 0 0 8px; font-size: 12px; font-weight: 900; color: #F2B705; letter-spacing: .2em; }
.mr-hex svg { width: 100%; height: auto; display: block; }
.mr-mixbar { display: flex; height: 18px; background: rgba(255,255,255,.1); clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%); }
.mr-mixbar span { height: 100%; border-right: 2px solid rgba(14,22,38,.9); transition: width .7s; } .mr-mixbar span:last-child { border-right: 0; }
.mr-mixleg { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
.mr-mixleg div { min-width: 0; } .mr-mixleg span::before { content: ''; display: inline-block; width: 9px; height: 9px; margin-right: 5px; background: var(--c); vertical-align: 0; } .mr-mixleg span { display: block; font-size: 12.5px; color: #DDE3EC; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mr-mixleg b { font-family: Anton, sans-serif; font-weight: 400; font-size: 24px; line-height: 1.15; } .mr-mixleg small { color: #9AA6B8; font-size: 12px; margin-left: 2px; }
.mr-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin: 14px 0 0; }
.mr-stats div { min-width: 0; padding: 6px 9px 5px; background: rgba(255,255,255,.07); border-left: 3px solid var(--c, #8C97A8); } .mr-stats .wide { grid-column: span 2; }
.mr-stats b { display: block; font-family: Anton, sans-serif; font-weight: 400; font-size: 26px; line-height: 1.1; } .mr-stats small { display: block; color: #C8D0DC; font-size: 12px; }
.mr-stats em { margin-left: 5px; font-family: inherit; font-style: normal; font-size: 12.5px; font-weight: 800; vertical-align: 5px; } .mr-stats .up, .mr-say .up { color: #7CE0A3; } .mr-stats .dn, .mr-say .dn { color: #FF8A80; }
.mr-say { margin: 10px 0 0; font-size: 13px; line-height: 1.6; color: #E6EBF2; } .mr-say p { margin: 0; } .mr-say p + p { margin-top: 2px; }
.mr-say b.up, .mr-say b.dn { display: inline-block; margin-right: 8px; padding: 0 7px; font-size: 12px; line-height: 1.5; color: #0E1626; text-shadow: none; } .mr-say b.up { background: #7CE0A3; } .mr-say b.dn { background: #FF8A80; }
.mr-reward { display: flex; align-items: center; gap: 12px; margin-top: 12px; font-size: 14px; } .mr-reward b { white-space: nowrap; }
.mr-reward .lv { flex: 1; } .mr-reward .lv i { display: block; height: 6px; background: rgba(255,255,255,.12); overflow: hidden; margin-top: 4px; } .mr-reward .lv i span { display: block; height: 100%; background: #6FB7FF; transition: width .8s; }
.mr-reward small { color: #B8C2D0; }
.mr-reward .mr-login { min-height: 0; padding: 7px 18px; border: 1px solid rgba(94,224,200,.55); border-radius: 15px; background: rgba(94,224,200,.1); color: #5EE0C8; font: inherit; font-weight: 800; cursor: pointer; }
.mr-rank { display: flex; flex-direction: column; gap: 14px; } .mr-rank h5 { color: #B8C2D0; letter-spacing: .12em; } .mr-rank h5.mr-mine { color: #F2B705; }
.mr-rank div.row { display: flex; align-items: center; gap: 8px; margin-top: 3px; padding: 5px 8px; background: rgba(255,255,255,.05); font-size: 13.5px; cursor: pointer; }
.mr-rank div.row.me { background: rgba(242,183,5,.16); } .mr-rank div.row:hover { background: rgba(255,255,255,.1); } .mr-rank div.row.me:hover { background: rgba(242,183,5,.26); }
.mr-rank .g { flex: none; width: 24px; height: 22px; display: grid; place-items: center; background: var(--gc, #fff); color: #0E1626; font-family: Anton, sans-serif; font-size: 15px; text-shadow: none; clip-path: polygon(18% 0, 100% 0, 82% 100%, 0 100%); }
.mr-rank .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mr-rank .n .mr-tag { margin-left: 6px; padding: 1px 7px 0; font-size: 12px; vertical-align: 1px; }
.mr-rank .s { font-family: Anton, sans-serif; font-size: 18px; font-variant-numeric: tabular-nums; } .mr-rank div.row::after { content: '›'; color: #8C97A8; font-weight: 800; }
.mr-rank .mr-like { flex: none; min-width: 32px; height: 26px; padding: 0 7px; display: inline-grid; place-items: center; border: 1px solid rgba(255,216,79,.55); border-radius: 13px; background: rgba(255,216,79,.1); color: #FFD84F; cursor: pointer; } .mr-rank .mr-like:hover { background: rgba(255,216,79,.25); } .mr-rank .mr-like.on { border-color: transparent; background: #FFD84F; color: #1B2638; cursor: default; }   /* 12-16 點讚 */
.mr-rank .mr-friend { flex: none; height: 26px; margin-left: 4px; padding: 0 8px; border: 1px solid rgba(94,224,200,.55); border-radius: 13px; background: rgba(94,224,200,.1); color: #5EE0C8; font-family: inherit; font-weight: 800; font-size: 12px; line-height: 1; cursor: pointer; white-space: nowrap; } .mr-rank .mr-friend:hover { background: rgba(94,224,200,.25); } .mr-rank .mr-friend:disabled { opacity: .7; cursor: default; } .mr-rank .mr-friend[hidden] { display: none; } .mr-rank .mr-aff { flex: none; margin-left: 4px; padding: 0 8px; height: 22px; line-height: 22px; border-radius: 11px; background: rgba(255,184,28,.14); color: #FFB81C; font-weight: 800; font-size: 12px; white-space: nowrap; }   /* 12-16 加好友 */
.mr-liked { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); padding: 8px 16px; border-radius: 18px; background: #FFD84F; color: #1B2638; font-weight: 900; font-size: 15px; box-shadow: 0 6px 18px rgba(0,0,0,.35); z-index: 100000; animation: mrLiked 3.2s ease forwards; pointer-events: none; text-shadow: none; } @keyframes mrLiked { 0% { opacity: 0; transform: translate(-50%, -8px); } 10%, 80% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; } }
.mr-rank div.row.on { box-shadow: inset 0 0 0 1.5px #FFD84F; } .mr-rank div.row:focus-visible { outline: 2px solid #FFD84F; outline-offset: 1px; }
@media (pointer: coarse) { .mr-rank div.row { padding: 8px 8px; } }
.mr-ttl h3 button { min-height: 0; padding: 3px 10px; border: 1px solid rgba(255,255,255,.35); border-radius: 999px; background: transparent; color: #DDE3EC; font: inherit; font-size: 12.5px; font-weight: 700; letter-spacing: 0; cursor: pointer; }
.mr-foot { display: flex; align-items: center; gap: 12px; margin-top: 14px; }
.mr-ranked { flex: 1; min-width: 0; padding: 7px 12px; background: rgba(11,54,43,.85); border-left: 3px solid #7be495; color: #f1ead9; font-size: 15px; } .mr-ranked .up { color: #7be495; font-weight: 800; } .mr-ranked .down { color: #ff8a80; font-weight: 800; } .mr-ranked strong { color: #E5B869; } .mr-ranked .mr-why { display: block; margin-top: 2px; font-size: .78em; color: #C9D3C8; } .mr-ranked .mr-shield { display: inline; margin-left: 10px; color: #FFD84F; }
.mr-btns { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-left: auto; } .mr-btns button { min-height: 0; padding: 9px 24px; background: #F2B705; color: #0E1626; border: 0; font: inherit; font-weight: 900; letter-spacing: .06em; cursor: pointer; text-shadow: none; clip-path: polygon(8% 0, 100% 0, 92% 100%, 0 100%); }
.mr-btns button.mr-share { background: #1E9489; color: #FFF4DF; } .mr-btns button.mr-leave { background: rgba(255,255,255,.14); color: #DDE3EC; } .mr-btns button:disabled { opacity: .6; cursor: default; }
.mr-again-note { margin-right: auto; color: #B8C2D0; font-size: 13px; }
/* 12-18 使用者（傳別的遊戲結算畫面，選「結算時看得到球場」）：背景不壓暗、面板半透明（再說「不夠透明」→ .8 改 .5，字加陰影）；「看球場」整個收起來，只留上方一顆「看結算」叫回來 */
.mr-head .mr-peek { flex: none; align-self: flex-start; min-height: 0; padding: 4px 12px; border: 1px solid rgba(255,255,255,.4); border-radius: 999px; background: rgba(255,255,255,.08); color: #FFF4DF; font: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer; white-space: nowrap; }
.mr-head .mr-peek:hover { background: rgba(255,255,255,.18); }
.mr-unpeek { display: none; }
#mr-panel.peek { background: transparent; pointer-events: none; } #mr-panel.peek .mr-box { display: none; }
#mr-panel.peek .mr-unpeek { display: block; position: fixed; left: 50%; top: calc(max(8px, env(safe-area-inset-top, 0px)) + 56px); transform: translateX(-50%); pointer-events: auto; min-height: 0; padding: 9px 24px; border: 2px solid #101723; border-radius: 999px; background: #F2B705; color: #1B2638; font: inherit; font-size: 15px; font-weight: 900; cursor: pointer; box-shadow: 0 0 0 2px #FFF4DF, 0 8px 20px rgba(0,0,0,.35); }
/* 12-18 使用者（手機實拍）「背景太多東西，這樣看不太懂，但我想要保留透明的部分」：結算開著時，後面的按鍵、名牌、狀態字、測試鍵先藏起來，只留球場和人 */
body:has(#mr-panel:not([hidden])) #walk-ui, body:has(#mr-panel:not([hidden])) .label-layer, body:has(#mr-panel:not([hidden])) #po-testdock { visibility: hidden !important; }
.mr-rank .mr-ai { flex: none; padding: 0 5px; border: 1px solid rgba(255,255,255,.3); color: #9AA6B8; font-size: 10.5px; font-weight: 800; line-height: 1.5; letter-spacing: .05em; }
/* 窄的電腦視窗：名單放到下面 */
@media (max-width: 999px) and (min-height: 561px) {
  .mr-cols { grid-template-columns: 220px minmax(0, 1fr); } .mr-rank { grid-column: 1 / -1; flex-direction: row; } .mr-rank > div { flex: 1; min-width: 0; }
}
/* 12-14 使用者：手機「評分面板太大整個炸掉，還需要捲動」→ 橫拿手機：六角圖｜評分＋數據｜名單 三欄一頁看完，文字解說不放 */
@media (max-height: 560px) and (orientation: landscape) {
  #mr-panel { padding: max(6px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(6px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
  .mr-box { width: 100%; height: 100%; max-height: 430px; display: flex; flex-direction: column; overflow: hidden; padding: 0 12px 8px; border-top-width: 4px; background: rgba(14,22,38,.62); }   /* 手機整片蓋滿：後面的按鍵透上來會亂，比電腦版深一點 */
  .mr-head { gap: 12px; padding: 6px 0; } .mr-grade { width: 50px; height: 42px; font-size: 32px; } .mr-ttl h3 { font-size: 19px; gap: 8px; } .mr-ttl p { margin-top: 2px; font-size: 11px; } .mr-ttl p b { font-size: 16px; }
  .mr-mvp { font-size: 13px; padding: 2px 9px 1px; } .mr-spk b { font-size: 22px; } .mr-spk span, .mr-spk small { font-size: 10.5px; } .mr-score { padding-left: 12px; } .mr-score b { font-size: 34px; } .mr-score small { display: none; }
  .mr-cols { flex: 1; min-height: 0; margin-top: 6px; gap: 12px; align-items: center; grid-template-columns: minmax(110px, 22%) minmax(0, 1fr) minmax(170px, 27%); grid-template-rows: minmax(0, 1fr); }
  .mr-rank { align-self: stretch; justify-content: center; min-height: 0; overflow-y: auto; }
  .mr-cols h4, .mr-say { display: none; } .mr-hex svg { max-height: 46vh; }
  .mr-mixbar { height: 11px; } .mr-mixleg { gap: 5px; margin-top: 5px; } .mr-mixleg span, .mr-mixleg small { font-size: 10px; } .mr-mixleg b { font-size: 17px; }
  .mr-stats { gap: 4px; margin-top: 8px; } .mr-stats div { padding: 2px 5px 1px; } .mr-stats b { font-size: 17px; } .mr-stats small { font-size: 9.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .mr-stats em { font-size: 10px; vertical-align: 3px; }
  .mr-reward { margin-top: 6px; font-size: 11.5px; gap: 8px; } .mr-reward .lv i { height: 4px; margin-top: 2px; }
  .mr-rank { gap: 6px; align-self: center; } .mr-rank h5 { margin: 0 0 1px; font-size: 10px; } .mr-rank div.row { margin-top: 2px; padding: 3px 6px; gap: 5px; font-size: 11.5px; } .mr-rank .s { font-size: 14px; } .mr-rank .g { width: 18px; height: 17px; font-size: 12px; }
  .mr-rank div.row:nth-last-child(n+5), .mr-rank div.row:nth-last-child(n+5) ~ div.row { padding: 1px 6px; font-size: 10.5px; }
  .mr-foot { margin-top: 6px; gap: 8px; } .mr-ranked { padding: 3px 10px; font-size: 12px; } .mr-ranked .mr-why { display: inline; margin-left: 8px; }
  .mr-btns { flex-wrap: nowrap; } .mr-btns button { white-space: nowrap; padding: 6px 18px; font-size: 13px; } .mr-again-note { font-size: 11px; }
  .mr-btns [data-hldl], .mr-btns .mr-share { padding: 6px 12px; font-size: 12px; }
  /* 積分賽有「跟隊友繼續／再一起打」時按鈕一多，積分那行被擠成一條細長的 → 積分＋隊友選擇放第一排、按鈕放第二排靠右 */
  .mr-foot:has(.mr-go) { flex-wrap: wrap; justify-content: flex-end; row-gap: 5px; } .mr-foot:has(.mr-go) .mr-btns { display: contents; }
  .mr-foot:has(.mr-go) .mr-ranked { order: 0; flex: 1 1 55%; } .mr-foot:has(.mr-go) .mr-again-note { order: 1; flex: 1 1 30%; margin: 0; text-align: right; } .mr-foot:has(.mr-go) .mr-btns button { order: 2; } .mr-foot:has(.mr-go) [data-hldl] { margin-right: 0 !important; }
  .mr-box:has(.mr-rank.big) .mr-head { padding: 4px 0; } .mr-box:has(.mr-rank.big) .mr-grade { width: 44px; height: 36px; font-size: 27px; } .mr-box:has(.mr-rank.big) .mr-ttl h3 { font-size: 16px; } .mr-box:has(.mr-rank.big) .mr-score b { font-size: 30px; }
  /* 12-18 手機 6 對 6：12 個人的名單擠在右欄，蓋到下面的按鈕 → 人多就縮成一行一行的小字（還是放不下就右欄自己捲） */
  .mr-rank.big { gap: 3px; justify-content: flex-start; } .mr-rank.big h5 { margin: 0; font-size: 9.5px; line-height: 1.3; }
  .mr-rank.big div.row, .mr-rank.big div.row:nth-last-child(n+5), .mr-rank.big div.row:nth-last-child(n+5) ~ div.row { margin-top: 1px; padding: 1px 6px; font-size: 10.5px; line-height: 1.3; }
  .mr-rank.big .g { width: 15px; height: 14px; font-size: 10.5px; } .mr-rank.big .s { font-size: 12.5px; } .mr-rank.big .n .mr-tag, .mr-rank.big .mr-best-loser { font-size: 9px; padding: 0 5px; line-height: 1.4; } .mr-rank.big .mr-ai { font-size: 8.5px; padding: 0 3px; line-height: 1.3; }
  .mr-rank.big .mr-like, .mr-rank.big .mr-friend { height: 16px; min-width: 22px; padding: 0 5px; font-size: 10px; } .mr-rank.big .mr-like svg { width: 11px; height: 11px; }
}
@media (max-height: 365px) and (orientation: landscape) {
  .mr-head { padding: 4px 0; } .mr-grade { width: 40px; height: 34px; font-size: 26px; } .mr-ttl h3 { font-size: 16px; } .mr-ttl p { font-size: 10px; } .mr-score b { font-size: 28px; }
  .mr-stats b { font-size: 14px; } .mr-stats small { font-size: 9px; } .mr-mixleg b { font-size: 14px; }
  .mr-rank { gap: 3px; } .mr-rank h5 { font-size: 9.5px; } .mr-rank div.row, .mr-rank div.row:nth-last-child(n+5), .mr-rank div.row:nth-last-child(n+5) ~ div.row { padding: 1px 5px; font-size: 10px; }
  .mr-btns button { padding: 4px 14px; font-size: 12px; } .mr-ranked { padding: 3px 8px; font-size: 11px; }
}
`;
  document.head.append(s);
}

// 六角圖（SVG）
function hexSvg(v) {
  const W = 300, H = 270, cx = W / 2, cy = H / 2 + 4, R = 92, pt = (i, k) => { const a = -Math.PI / 2 + (i * Math.PI) / 3; return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k]; };
  const poly = (k) => HEX.map((_, i) => pt(i, k).map((x) => x.toFixed(1)).join(',')).join(' ');
  const grid = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${poly(k)}" fill="${k === 1 ? 'rgba(255,255,255,.04)' : 'none'}" stroke="rgba(255,255,255,${k === 1 ? 0.3 : 0.13})"/>`).join('');
  const spokes = HEX.map((_, i) => { const [x, y] = pt(i, 1); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.13)"/>`; }).join('');
  const val = HEX.map((_, i) => pt(i, Math.max(0.04, (v[i] | 0) / 100)).map((x) => x.toFixed(1)).join(',')).join(' ');
  const dots = HEX.map((_, i) => { const [x, y] = pt(i, Math.max(0.04, (v[i] | 0) / 100)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.6" fill="#FFD84F" stroke="#0E1626" stroke-width="1"/>`; }).join('');
  const labels = HEX.map((n, i) => { const [x, y] = pt(i, 1.24); return `<text x="${x.toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" fill="#E6EBF2" font-size="13" font-weight="800">${n}</text><text x="${x.toFixed(1)}" y="${(y + 15).toFixed(1)}" text-anchor="middle" fill="#FFD84F" font-size="16" font-family="Anton, sans-serif">${v[i] | 0}</text>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="戰力六角圖：${HEX.map((n, i) => `${n} ${v[i] | 0}`).join('、')}">${grid}${spokes}<polygon points="${val}" fill="rgba(60,199,180,.42)" stroke="#5EE0C8" stroke-width="2.2" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

// 文字解說：兩句就好（12-18 改版：少字）——最強的一項＋最該加強的一項
//   以前拿五項裡最低的當「加強」：參與度 50＝跟隊友碰得一樣多，常被說成「參與度偏低」；改成每項自己的門檻、差最多的那項才講
function commentary(my, st, isMvp, won) {
  const hx = my.hx || [0, 0, 0, 0, 0, 0], top = hx.indexOf(Math.max(...hx));
  const strong = Math.max(...hx) < 30 ? '' : [
    `扣球拿下 ${st.k} 分（攻擊 ${st.sp} 次）`,
    `攔網得 ${st.b} 分、攔網碰球 ${st.bt} 次`,
    `發球 ${st.sv} 次${st.a ? `、直接得 ${st.a} 分` : ''}${st.es ? `、失誤 ${st.es}` : '、沒有失誤'}`,
    `接了 ${st.rc} 球${st.eb ? `、失誤 ${st.eb}` : '、沒有失誤'}${st.fs ? `、救回 ${st.fs} 顆` : ''}`,
    `${st.sn ? `好舉球 ${st.sg}／${st.sn}` : `舉球 ${st.st} 次`}、助攻 ${st.as} 分`,
    `整場只失誤 ${st.e} 次`,
  ][top];
  const LOW = { c: [55, '多找機會進攻、得分'], f: [80, `少一點冒險的球（這場失誤 ${st.e} 次）`], p: [40, '多跑位、主動去接球'],
    r: [60, { st: '舉球再穩一點', rc: '減少接飛', sp: '多看對面空檔', bt: '攔網時機抓準' }[my.m] || '多做自己位置的工作'], w: [won ? -1 : 50, '和隊友一起把比分拉開'] };
  const low = Object.entries(LOW).map(([k, [lim, t]]) => [lim - (my[k] | 0), t]).sort((a, b) => b[0] - a[0])[0];
  const tip = low[0] > 0 ? low[1] : '';
  return `${strong ? `<p><b class="up">強項</b>${esc(strong)}</p>` : ''}${tip ? `<p><b class="dn">加強</b>${esc(tip)}</p>` : ''}`;
}

// 開面板
// WEB-030 積分賽：伺服器結算完送來這場的加減分（可能比結算面板晚一點到）
let rankedPending = null;
// 2026-12-16 使用者「每一項的加減分加總跟積分對不上」：積分不是各項加總 → 拆開寫：基本（看對手強弱）× 表現（評分比隊上平均高多少）
const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v);
function whyHtml(r) {
  if (!Number.isFinite(r.base) || !r.delta) return '';
  const g = r.gap | 0, opp = Math.abs(g) < 50 ? '兩隊差不多強' : `對手平均比你${g < 0 ? '低' : '高'} ${Math.abs(g)} 分`;
  const pf = +r.pf || 0, mul = pf ? (r.won ? 1 + pf : 1 - pf) : 1;
  return `<span class="mr-why">基本 ${sgn(r.base)}（${r.left ? '中途離開' : opp}${r.mb | 0 ? `，含比分 +${r.mb | 0}` : ''}）${pf ? ` × 表現 ${mul.toFixed(2).replace(/0$/, '')}` : ''} → ${sgn(r.delta)}</span>`;
}
function renderRanked() {
  const d = document.getElementById('mr-panel'), r = rankedPending; if (!d || !r) return;
  let el = d.querySelector('.mr-ranked'); if (!el) { el = document.createElement('div'); el.className = 'mr-ranked'; d.querySelector('.mr-btns')?.before(el); }
  if (r.cup) {   // 12-17 盃賽：不算積分。決賽顯示冠軍（稱號）／亞軍；其他場顯示這輪贏輸、下一場是哪一輪
    const tail = r.place === 1 ? `<span class="up">冠軍</span>${r.title ? `　獲得稱號「${esc(r.title)}」` : ''}` : r.place === 2 ? '<strong>亞軍</strong>' : r.place === 3 ? '<strong>季軍</strong>'
      : r.stay ? `<${r.won ? 'span class="up"' : 'strong'}>${r.won ? '獲勝' : '落敗'}</${r.won ? 'span' : 'strong'}>${r.next ? `　下一場${esc(r.next)}，回大廳等開打` : ''}`   // 12-24 循環／分組賽、準決賽輸了還有季軍戰：不是止步
      : r.won ? `<span class="up">晉級</span>${r.next ? `　下一場${esc(r.next)}，回大廳等開打` : ''}` : '<strong>止步</strong>';
    el.innerHTML = `<b>${esc(r.name || '盃賽')}</b> ${r.round ? esc(r.round) + ' ' : ''}${tail}`
      + (r.saved ? '' : '<span class="mr-why">結果稍後補記</span>');
    return;
  }
  if (!r.saved) { el.textContent = '這場積分沒有記錄（伺服器暫時無法寫入）'; return; }
  const sign = r.delta > 0 ? '+' : r.delta < 0 ? '−' : '±';
  el.innerHTML = `<b>積分賽</b> <span class="${r.delta >= 0 ? 'up' : 'down'}">${sign}${Math.abs(r.delta)}</span> → <strong>${r.after}</strong> 分　${r.tier ? esc(r.tier) : `開啟天梯模式 ${Math.min(5, r.placed)}/5`}`
    + whyHtml(r)
    + (r.shieldUsed ? `<div class="mr-shield">保段盾牌擋下掉段（剩 ${r.shields} 個）</div>` : r.shieldGot ? `<div class="mr-shield">升段！拿到 ${r.shields} 個保段盾牌</div>` : '');
}
export function setRankedResult(mine, all) { if (!mine) return; rankedPending = { ...mine, saved: !!all?.saved }; renderRanked(); }

// 12-07 資安：成績是房主（可能是別的玩家）送來的 → 放進畫面前只留合法值（等級 S～D、分數、六角圖都只收數字），塞程式碼也只會變成 C／0
const cleanRate = (r) => r && typeof r === 'object' ? { ...r, gr: ['S', 'A', 'B', 'C', 'D'].includes(r.gr) ? r.gr : 'C', rt: Math.max(0, Math.min(100, +r.rt || 0)) | 0,
  g: Object.fromEntries(['k', 'b', 'a', 'as', 'rc', 'fs', 'sg', 'sf', 'e'].map((k) => [k, Math.max(-99, Math.min(99, +r.g?.[k] || 0))])),
  hx: Array.isArray(r.hx) ? r.hx.slice(0, 6).map((x) => Math.max(0, Math.min(100, +x || 0))) : [0, 0, 0, 0, 0, 0] } : null;
// 這場數據（扣球得分、接球…）：別人的也是房主送來的 → 只收數字
const ST = ['k', 'b', 'a', 'as', 'rc', 'fs', 't', 'e', 'sp', 'bt', 'sv', 'es', 'eb', 'st', 'sn', 'sg', 'sf', 'av', 'op', 'kb', 'bx', 'ek', 'et', 'em', 'ef'];
const cleanSt = (p) => p && typeof p === 'object' ? Object.fromEntries(ST.map((k) => [k, Math.max(0, +p[k] || 0) | 0])) : null;
// 12-18 評分怎麼來：每一項拿到幾分（分數 × 比重），四捨五入時補到加起來剛好等於總分（12-16 使用者在意「加總對不上」）
const MIX_COL = { c: '#FF6B3D', f: '#FFD84F', p: '#3CC7B4', r: '#6FB7FF', w: '#F4E9D8' };
function mixPts(r) {
  const raw = BARS.map(([k, , w]) => ((r[k] | 0) * w) / 100), pts = raw.map(Math.floor);
  let left = (r.rt | 0) - pts.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - pts[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0 && pts[i] < BARS[i][2]) { pts[i]++; left--; } });
  return pts;
}
const barsHtml = (r) => { const pts = mixPts(r); return `<div class="mr-mix"><div class="mr-mixbar">${BARS.map(([k, n], i) => `<span style="width:${pts[i]}%;background:${MIX_COL[k]}" title="${n} ${pts[i]}"></span>`).join('')}</div>
        <div class="mr-mixleg">${BARS.map(([k, n, w], i) => `<div style="--c:${MIX_COL[k]}" title="${n}：這項 ${r[k] | 0} 分 × ${w}%"><span>${n}</span><b>${pts[i]}</b><small>/${w}</small></div>`).join('')}</div></div>`; };
// 12-14：每一格寫這種動作讓總分加幾分、扣幾分；失誤寫清楚是哪一種
const pm = (v) => { v = Math.round((+v || 0) * 10) / 10; return v ? ` <em class="${v > 0 ? 'up' : 'dn'}">${v > 0 ? '+' : '−'}${Math.abs(v)}</em>` : ''; };
const ERR = [['ek', '攻擊'], ['es', '發球'], ['eb', '接球'], ['et', '舉球'], ['em', '漏接'], ['ef', '犯規']];
const errText = (st) => ERR.filter(([k]) => st[k]).map(([k, n]) => `${n}\u00a0${st[k] | 0}`).join('・');
const statsHtml = (st, g = {}) => `<div class="mr-stats">
          <div style="--c:#FF6B3D"><b>${st.k + (st.op | 0)}${pm(g.k)}</b><small>攻擊得分${st.kb ? `・被攔\u00a0${st.kb | 0}` : ''}</small></div><div style="--c:#FF6B3D"><b>${st.b}${pm(g.b)}</b><small>攔網得分${st.bx ? `・被打手\u00a0${st.bx | 0}` : ''}</small></div><div style="--c:#FF6B3D"><b>${st.a + (st.av | 0)}${pm(g.a)}</b><small>發球得分</small></div><div style="--c:#FFD84F"><b>${st.as}${pm(g.as)}</b><small>助攻</small></div>
          <div style="--c:#3CC7B4"><b>${st.rc}${pm(g.rc)}</b><small>接球</small></div><div style="--c:#3CC7B4"><b>${st.fs}${pm(g.fs)}</b><small>救球</small></div><div style="--c:#8C97A8"><b>${st.t}</b><small>碰球</small></div><div style="--c:#FF8A80" title="${errText(st)}"><b>${st.e}${pm(g.e)}</b><small>失誤${errText(st) ? `：${errText(st)}` : ''}</small></div>
          ${st.sn ? `<div class="wide" style="--c:#6FB7FF"><b>${st.sg}／${st.sn}${pm(g.sg)}</b><small>好舉球</small></div><div class="wide" style="--c:#6FB7FF"><b>${st.sf}${pm(g.sf)}</b><small>救球舉球（隊友接不到位還舉好）</small></div>` : ''}
        </div>`;
// 12-16 使用者：結算放這場最快的扣球、最高打點，下面一句等級對照（只寫等級，不寫真實球員名字；「105以上寫大專公開組等級」）
const SPK_TIER = [[135, '跟世界紀錄等級的重扣一樣快！'], [128, '國際賽頂尖主攻等級'], [118, '職業聯賽主攻等級'], [105, '大專公開組等級'], [90, '高中校隊等級'], [0, '練下去就會變快！']];
const spkHtml = (k) => { const km = Math.round(Number(k?.k) || 0), h = Number(k?.h) || 0; if (!(km > 0 && km < 200)) return '';
  return `<div class="mr-spk"><b>${km}</b><span> km/h 最快扣球${h > 1 && h < 5 ? `・最高打點 ${h.toFixed(2)} m` : ''}</span><small>${SPK_TIER.find(([v]) => km >= v)[1]}</small></div>`; };
// 12-24 新帳號打完第一場（練習不會開結算）：回大廳才介紹功能，見 js/lobby-guide.js
function guideReady() { try { if (localStorage.getItem('po.guide.must') === '1') localStorage.setItem('po.guide.must', '2'); } catch { /* 不能存：就不介紹 */ } }
export function showMatchResult({ won, final, scoreLabel = '最終比分', spk = null, my, isMvp, st, rate, perf, mvp, bestLoser, teams, myTeam, me, nameOf, teamLabel }) {
  guideReady();
  my = cleanRate(my) || cleanRate({}); rate = Object.fromEntries(Object.entries(rate && typeof rate === 'object' ? rate : {}).map(([k, v]) => [k, cleanRate(v)]).filter(([, v]) => v));
  css();
  let d = document.getElementById('mr-panel');
  if (!d) { d = document.createElement('div'); d.id = 'mr-panel'; document.body.append(d); }
  // 2026-12-14 使用者「為什麼我的隊友只有 67 分」→ 點名字看那個人的五項分數、六角圖、這場數據；點自己的名字或「看我的」回來
  const who = [];
  const one = (id) => { const self = id === me, t = (teams[myTeam] || []).includes(id) ? myTeam : 1 - myTeam; return { self, r: self ? my : rate[id], s: self ? st : cleanSt(perf?.[id]), win: t === myTeam ? won : !won, top: self ? isMvp : id === mvp }; };
  const headHtml = (id) => { const { self, r, top } = one(id); return `<div class="mr-grade" style="background:${GRADE_COL[r.gr] || '#fff'}">${r.gr}</div>
      <div class="mr-ttl"><h3 id="mr-t">${self ? (won ? '贏了' : '比賽結束') : esc(nameOf(id))}${top ? '<span class="mr-mvp">MVP</span>' : ''}${id === bestLoser ? '<span class="mr-best-loser">敗方最佳</span>' : ''}${self ? '' : '<button type="button" data-mine>看我的</button>'}</h3><p>${esc(scoreLabel)} <b>${esc(final)}</b>・這場主要負責：${ROLE[r.m] || '—'}</p></div>
      ${self ? spkHtml(spk) : ''}<div class="mr-score"><b>${r.rt}</b><small>評分</small></div><button type="button" class="mr-peek" data-peek>看球場</button>`; };
  const hexHtml = (id) => `<h4>戰力</h4>${hexSvg(one(id).r.hx || [])}`;
  const bodyHtml = (id) => { const { r, s, win, top } = one(id); return `<h4>評分怎麼來</h4>
        ${barsHtml(r)}
        ${s ? `${statsHtml(s, r.g)}
        <div class="mr-say">${commentary(r, s, top, win)}</div>` : ''}`; };
  const canLike = !guest() && (LIKE_ALL || (typeof location !== 'undefined' && /[?&]ranked=1(&|$)/.test(location.search || ''))) && typeof window.VBLike === 'function';   // 對電腦沒有按鈕
  likes = canLike ? { me, nameOf, sent: new Set(), wait: new Map(), d } : null;
  const likeBtn = (id, k) => (likes && id !== me && !/^ai/.test(id) ? `<button type="button" class="mr-like" data-like="${k}" data-lid="${esc(id)}" aria-label="幫 ${esc(nameOf(id))} 點讚" title="點讚"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v11H3V10zm0 0 4-8a2.4 2.4 0 0 1 3 2.9L13 10h6.2a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.8 21H7"/></svg></button>` : '');
  // 12-16 使用者「打完跟真人的比賽，加『再一起打一場』『加好友』」：每個真人旁邊一顆「＋好友」（積分賽、自訂房都有；按了才讀好友資料，不多花流量）
  const friendBtn = (id, k) => (!guest() && id !== me && !/^ai/.test(id) ? `<button type="button" class="mr-friend" data-friend="${k}" hidden aria-label="加 ${esc(nameOf(id))} 好友" title="加好友">＋好友</button>` : '');
  const rows = (t) => (teams[t] || []).filter((id) => rate[id]).sort((a, b) => rate[b].rt - rate[a].rt).map((id) => { const k = who.push(id) - 1; return `<div class="row${id === me ? ' me on' : ''}" role="button" tabindex="0" data-who="${k}"><span class="g" style="--gc:${GRADE_COL[rate[id].gr]}">${rate[id].gr}</span><span class="n">${esc(nameOf(id))}${id === mvp ? '<span class="mr-tag">MVP</span>' : ''}${id === bestLoser ? '<span class="mr-best-loser">敗方最佳</span>' : ''}</span>${/^ai/.test(id) ? '<span class="mr-ai" title="電腦球員（不能點讚、加好友）">AI</span>' : ''}${likeBtn(id, k)}${friendBtn(id, k)}<span class="s">${rate[id].rt}</span></div>`; }).join('');
  d.innerHTML = `<div class="mr-box${won ? '' : ' lost'}" role="dialog" aria-modal="true" aria-labelledby="mr-t">
    <div class="mr-head">${headHtml(me)}</div>
    <div class="mr-cols">
      <section class="mr-hex">${hexHtml(me)}</section>
      <section>
        <div class="mr-body">${bodyHtml(me)}</div>
        <div class="mr-reward" data-reward><small>經驗值計算中…</small></div>
      </section>
      <aside class="mr-rank${(teams[0] || []).length + (teams[1] || []).length > 6 ? ' big' : ''}"><div><h5 class="mr-mine">${esc(teamLabel(myTeam))}${teamLabel(myTeam) === '你們' ? '' : '（你們）'}</h5>${rows(myTeam)}</div><div><h5>${esc(teamLabel(1 - myTeam))}</h5>${rows(1 - myTeam)}</div></aside>
    </div>
    <div class="mr-foot"><div class="mr-btns"><button type="button" data-close>確定</button></div></div></div><button type="button" class="mr-unpeek" data-unpeek>看結算</button>`;
  d.classList?.remove('peek');   // （自動檢查用的假頁面沒有 classList）
  renderRanked();
  globalThis.window?.VBTouchRelease?.();   // 12-27 結算出來：手機還按著的搖桿、按鍵全部當放開（src/gym/game/17-touch.js）
  d.hidden = false;
  // 12-16 使用者「已經是好友就不要再顯示加好友」「好友默契值，一起玩就累積」：先藏＋好友，讀到好友名單後：好友換成「默契 +3／+1」（同隊 3、對手 1，見 supabase/052），不是好友才露出＋好友；沒登入就都不露
  (guest() ? Promise.resolve([]) : window.__mrFriends ? Promise.resolve(window.__mrFriends) : import('./friends.js').then((m) => m.friendNames())).then((fr) => {   /* __mrFriends：只給測試塞假好友名單 */ if (!d.isConnected) return; const F = new Map(fr.map((x) => [x.n, x.aff]));
    d.querySelectorAll('[data-friend]').forEach((b) => { const id = who[+b.dataset.friend], nm = id && nameOf(id); if (!F.has(nm)) { b.hidden = false; return; }
      const s = document.createElement('span'); s.className = 'mr-aff'; s.textContent = '默契 +' + ((teams[myTeam] || []).includes(id) ? 3 : 1); s.title = '好友默契值（一起打就會累積）'; b.replaceWith(s); }); }).catch(() => {});
  const view = (id) => {
    if (id !== me && !rate[id]) return;
    d.querySelector('.mr-head').innerHTML = headHtml(id); d.querySelector('.mr-hex').innerHTML = hexHtml(id); d.querySelector('.mr-body').innerHTML = bodyHtml(id);
    d.querySelector('[data-reward]').style.visibility = id === me ? '' : 'hidden';   // 經驗、金幣是自己的：看別人時藏起來，位置留著（名單才不會跳動）
    d.querySelectorAll('[data-who]').forEach((x) => x.classList.toggle('on', who[+x.dataset.who] === id));
    d.querySelector('.mr-box').scrollTo({ top: 0, behavior: 'smooth' });   // 手機、矮視窗：名單在最下面，捲回上面才看得到
  };
  d.onclick = (e) => {
    if (e.target.closest('[data-peek]')) { d.classList.add('peek'); return; }
    if (e.target.closest('[data-unpeek]')) { d.classList.remove('peek'); return; }
    const lb = e.target.closest('[data-like]');
    const fb = e.target.closest('[data-friend]');
    if (fb) { const id = who[+fb.dataset.friend], nm = id && nameOf(id); if (!nm || fb.disabled) return; fb.disabled = true; fb.textContent = '送出中…';
      import('./friends.js').then((m) => m.addFriend(nm)).then((msg) => { fb.textContent = '✓'; toast(msg); }).catch((err) => { fb.disabled = false; fb.textContent = '＋好友'; toast(err?.message || '加好友失敗，請稍後再試'); }); return; }
    if (lb && lb.dataset?.like != null) { const id = who[+lb.dataset.like]; if (likes && id && !likes.sent.has(id)) likeSend(id); return; }   // 12-16 點讚：不切換看那個人
    const x = e.target.closest('[data-who], [data-mine]'); if (x) view(x.dataset.who == null ? me : who[+x.dataset.who]); };
  d.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-who]')) { e.preventDefault(); view(who[+e.target.dataset.who]); } };
  const ranked = typeof location !== 'undefined' && /[?&]ranked=1(&|$)/.test(location.search || '');   /* WEB-029 積分賽：打完自動回大廳 */
  let returned = false;
  const home = () => {
    if (returned) return; returned = true;
    try { localStorage.setItem('po.lobby.page', 'home'); sessionStorage.removeItem('vb.ranked'); } catch (_) {}
    /* 12-18 使用者：「我先按離開按取消 或是按繼續 然後按取消 阿人都走光了我也沒辦法出去」：比賽頁離開前會跳瀏覽器「確定離開？」（09-replay.js beforeunload），
       這裡是自己按的回大廳、比賽已經打完，不用再問；以前按了取消就停在這頁、按鈕都鎖住出不去 */
    window.__leavingOk = true;
    (window.VBExit || ((u) => { location.href = u; }))(window.VBLobby.home());
    setTimeout(() => {   // 保險：萬一還是沒離開（瀏覽器擋下），一秒半後把「回大廳」叫回來，還能再按
      if (document.visibilityState === 'hidden') return;
      returned = false; const b = d.querySelector('[data-close]'); if (b) { b.hidden = false; b.textContent = '回大廳'; }
    }, 1500);
  };
  // 積分賽：按鈕寫「回大廳」，按了才回（2026-11-20 使用者：打完跳出面板 → 可以先下載精華影片 → 自己按離開才回大廳；不自動倒數，不然影片還沒下載就被帶走）
  const btn = d.querySelector('[data-close]');
  if (ranked) btn.textContent = '回大廳';
  btn.onclick = () => { d.hidden = true; if (ranked) home(); };
  // 12-16 分享成績圖：照這場最好的項目，從自己那個動作最好看的一瞬間拍一張（gym 09-z-share.js）
  if (window.VBShareCard && window.VBShareCard.has()) {
    const sb = document.createElement('button'); sb.type = 'button'; sb.className = 'mr-share'; sb.textContent = '分享成績圖';
    sb.onclick = () => window.VBShareCard.open({ won, score: String(final || '').replace(/^局數\s*/, '').replace(/（.*$/, ''), name: nameOf(me), hx: my.hx, st, spk });
    d.querySelector('.mr-btns').prepend(sb);
  }
  // 12-09 使用者：積分賽打完可以跟上一場的隊友繼續配對、或離開隊伍（同隊有真人隊友才出現；伺服器等同隊都選好或 30 秒）
  if (again) { clearTimeout(again.timer); clearInterval(again.resend); } again = null;
  const cup = /[?&]cup=\d+/.test(globalThis.location?.search || '');   // 12-17 盃賽：沒有「再一起打」「跟隊友繼續」
  const mates = ranked && !cup ? (teams[myTeam] || []).filter((id) => id && id !== me && !/^ai/.test(id)) : [];
  // 12-16「再一起打一場」：對面也有真人 → 兩邊都有人按就直接開新的一場、原班人馬（server.mjs againFinish）；只有隊友 → 照舊「跟隊友繼續配對」
  const foes = [];   // 12-18 使用者「對手是真人也不會要跟對手再一場」：只有「跟隊友繼續配對」（伺服器 againBoth 也關了）
  if ((mates.length || foes.length) && typeof window.VBTeamAgain === 'function') {
    const wrap = d.querySelector('.mr-btns'), mk = (cls, text) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; return b; };
    const note = document.createElement('span'); note.className = 'mr-again-note';
    const go = mk('mr-go', foes.length ? '再一起打一場' : '跟隊友繼續配對'), leave = mk('mr-leave', mates.length ? '離開隊伍' : '回大廳');
    btn.hidden = true; wrap.prepend(note, go, leave);
    again = { mates: [...mates, ...foes], foes: foes.length > 0, me, nameOf, votes: {}, home, picked: null, note, go, leave };
    go.onclick = () => {
      if (again.picked != null) return;
      if (!window.VBTeamAgain(true)) { home(); return; }
      again.picked = true; go.disabled = leave.disabled = true; go.textContent = again.foes ? '等大家選擇…' : '等隊友選擇…'; drawAgain();
      again.timer = setTimeout(home, 35000);   // 伺服器 30 秒一定會決定；保險
      // 12-11 使用者回報「隊友按了繼續、換我按繼續就卡住」：台北紀錄只收到隊友那一票 → 伺服器回報的名單裡沒有我就重送（伺服器重複的不算）
      const t0 = Date.now(), a = again;
      a.resend = setInterval(() => { if (again !== a || a.votes[me] != null || Date.now() - t0 > 28000) { clearInterval(a.resend); return; } window.VBTeamAgain(true); }, 2500);
    };
    leave.onclick = () => { if (again.picked != null) return; again.picked = false; window.VBTeamAgain(false); go.disabled = leave.disabled = true; setTimeout(home, 300); };
    drawAgain();
  }
}
// 12-16 使用者「結束後可以幫隊友或對手點讚，累積讚數看人氣」：名單每個真人旁邊一顆讚（伺服器檢查、記到帳號）
//   12-22 使用者「每個模式都可以按但是一天只能對一個人按一次」「對同一個人只能按一次」：同一個人一天一次。
//   等伺服器回 like-ok 才亮「已讚」；回 like-ok 帶 no＝沒算（today 今天讚過了、login 有人沒登入），只回給按的人
let likes = null;
const guest = () => !!globalThis.VBGuest?.on;   // 12-24 訪客（沒登入，js/guest.js）：不能點讚、加好友
const LIKE_ALL = true;   // 12-22 使用者「讚是每個模式都可以按」：12-23 00:05 資料庫 074 和台北 b4e9122 都換好了才打開
function toast(text) { const n = document.createElement('div'); n.className = 'mr-liked'; n.textContent = text; document.body.append(n); setTimeout(() => n.remove(), 3200); }
function likeMark(id, text = '已讚') {
  if (!likes) return;
  for (const b of likes.d.querySelectorAll('[data-lid]')) if (b.dataset.lid === id) { b.classList.add('on'); b.disabled = true; b.title = text; b.setAttribute('aria-label', text); }
}
function likeOff(id, off) { for (const b of likes?.d.querySelectorAll('[data-lid]') || []) if (b.dataset.lid === id) b.disabled = off; }
function likeSend(id) {
  if (!window.VBLike(id)) return toast('連線中斷，沒辦法點讚');
  const L = likes; L.sent.add(id); likeOff(id, true);
  L.wait.set(id, setTimeout(() => { L.wait.delete(id); L.sent.delete(id); if (likes === L) { likeOff(id, false); toast('點讚沒有送出，對方可能已經離開房間'); } }, 6000));
}
function likeDone(id) { clearTimeout(likes.wait.get(id)); likes.wait.delete(id); }
export function setLiked(x) {
  if (!likes || !x) return;
  if (x.from === likes.me && x.to) {
    likeDone(x.to); likes.sent.add(x.to);
    if (x.no === 'today') { likeMark(x.to, '今天讚過了'); toast(`今天已經讚過 ${likes.nameOf(x.to)} 了`); }
    else if (x.no) toast(x.no === 'login' ? '兩個人都登入才能點讚' : '這次沒辦法點讚');
    else likeMark(x.to);
  }
  if (x.no) return;
  if (x.to === likes.me && x.from && x.from !== likes.me) {   // 有人幫我點讚：面板上冒一下
    const box = likes.d.querySelector('.mr-box'); if (!box) return;
    const n = document.createElement('div'); n.className = 'mr-liked'; n.textContent = `${likes.nameOf(x.from)} 幫你點讚`;
    box.append(n); setTimeout(() => n.remove(), 3200);
  }
}
let again = null;
function drawAgain() {
  if (!again) return;
  /* 12-18 使用者「排球菜鳥選擇中、羅解選擇中那個不用寫」：不再一個一個列誰選了什麼；最後的結果（隊伍組好了、隊友沒有要繼續…）照樣寫在這裡 */
  again.note.textContent = '';
}
// 伺服器送來誰選了什麼
export function setAgainVotes(votes) {
  if (!again || !votes || typeof votes !== 'object') return;
  again.votes = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, !!v])); drawAgain();
  // 大家都選好了，伺服器卻沒通知結果（訊息掉了）：5 秒後自己回大廳，不要一直卡在「等隊友選擇」
  const a = again;
  if (a.picked === true && [a.me, ...a.mates].every((id) => a.votes[id] != null)) { clearTimeout(a.timer); a.timer = setTimeout(a.home, 5000); }
}
// 伺服器決定了：組成隊伍就記下來，回大廳後隊長那邊自動開始配對（js/lobby-party.js）
export function againGo(d) {
  if (!again || again.picked !== true || !d) return;
  clearTimeout(again.timer);
  if (d.rematch && d.rematch.room) {   // 12-16 再一起打一場：伺服器已經開好新的一場，直接進去（跟大廳 mm-found 一樣）
    const m = d.rematch; clearInterval(again.resend); again.note.textContent = '大家都要再打！進入下一場…';
    try { sessionStorage.setItem('vb.ranked', JSON.stringify({ room: m.room, mode: m.mode, me: m.me, plan: m.plan })); } catch (_) { setTimeout(again.home, 900); return; }
    const q = new URLSearchParams({ site: 'bs-shenjing', room: m.room, mode: m.mode, ranked: '1', me: m.me }); if (m.host) q.set('host', '1'); window.VBLobby?.carry?.(q);
    setTimeout(() => { (window.VBExit || ((u) => { location.href = u; }))(`gym.html?${q}`); }, 900); return;
  }
  if (d.party) { try { sessionStorage.setItem('po.again', JSON.stringify({ mode: ['4v4', '6v6'].includes(d.mode) ? d.mode : '2v2', leader: !!d.leader, at: Date.now() })); } catch (_) {} again.note.textContent = '隊伍組好了，回大廳繼續配對'; }
  else again.note.textContent = d.late ? '選擇時間已經過了，回大廳' : d.fail ? '開不了新的一場，回大廳' : again.foes ? '對面沒有要再打，回大廳' : '隊友沒有要繼續，回大廳';
  clearInterval(again.resend);
  setTimeout(again.home, 900);
}

// 經驗、金幣、等級條（record_match 回來後）
export function setMatchReward(r, prog, perLevel = 500) {
  const el = document.querySelector('#mr-panel [data-reward]'); if (!el) return;
  if (!r) { el.innerHTML = '<small>沒有登入帳號，這場不記經驗</small>'; return; }
  const exp = (prog && prog.exp) | 0, lv = Math.floor(exp / perLevel) + 1, inLv = exp % perLevel;
  el.innerHTML = `<b>+${r.exp} 經驗</b><b>+${r.coins} 金幣</b><div class="lv"><small>Lv${lv}${r.levelUp ? '　升級了！' : ''}　${inLv} / ${perLevel}</small><i><span style="width:0%"></span></i></div>`;
  requestAnimationFrame(() => { const b = el.querySelector('.lv span'); if (b) b.style.width = `${(inLv / perLevel) * 100}%`; });
}
// 12-24 訪客（沒登入）打完：可以再打一場、回大廳；經驗金幣那一格換成一句登入提醒，不強迫（12-23 是打完一場就要登入）
export function setTrialEnd({ home, again, login, tip, spike }) {   // spike＝還沒自己助跑扣到過球：主按鈕換成「練扣球」（12-28）
  const d = document.getElementById('mr-panel'), r = d?.querySelector('[data-reward]'), b = d?.querySelector('[data-close]'); if (!b) { home(); return; }
  if (r && login) { r.innerHTML = `<small>${esc(tip)}</small><button type="button" class="mr-login">登入</button>`; r.querySelector('button').onclick = login; } else if (r) r.innerHTML = '<small>練習，不算戰績</small>';   // 12-26 練習的「跟電腦打」
  const go = document.createElement('button'); go.type = 'button'; go.className = 'mr-go'; go.textContent = '再打一場'; go.onclick = again; b.before(go);
  if (spike) { const p = document.createElement('button'); p.type = 'button'; p.className = 'mr-go'; p.textContent = '練扣球'; p.onclick = spike; go.className = 'mr-leave'; go.before(p); }
  b.textContent = '回大廳'; b.className = 'mr-leave'; b.onclick = home;
}
export function setMatchRewardError(msg) { const el = document.querySelector('#mr-panel [data-reward]'); if (el) el.innerHTML = `<small>${esc(msg)}</small>`; }

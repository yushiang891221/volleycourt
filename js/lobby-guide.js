// 大廳功能介紹（2026-11-20 使用者：剛創好角色的那一次，讓玩家看到每個功能的介紹；改成一次只介紹一個，點一下換下一個）
//   12-07 使用者：只有新帳號（剛捏好角色，js/intro.js 記 po.guide.must）一定要看完、不能略過，看完就不再出現；公告裡的「看大廳功能介紹」拿掉了
//   12-24 使用者（管理網頁）選「打完第一場再看」：新帳號一進大廳直接能打；打完第一場回到大廳才出現。只改時間，一定要看完照舊。
//     po.guide.must：'1'＝新帳號還沒打完第一場（js/intro.js；當訪客時打完過的直接是 '2'）→ '2'＝打完了、回大廳要出現（js/match-result.js）→ 看完就拿掉
//   每一步：畫面變暗、只有這個按鈕是亮的＋金框，旁邊一張說明卡（第幾個／共幾個、上一步／下一步／略過）；點畫面任何地方＝下一步
//   位置每一步照按鈕實際在畫面上的位置算；看不到的按鈕（手機收起來、沒加入球隊）就跳過
(() => {
  'use strict';
  const SEEN = 'po.guide.lobby.v1', MUST = 'po.guide.must';
  // [要標的元素, 名稱, 說明, 說明卡放哪一邊（up 上、down 下、left 左、right 右）]
  const ITEMS = [
    ['.match-card', '積分賽', '選 2 對 2 或 6 對 6，按「開始配對」。', 'left'],
    ['#m-invite', '邀請隊友', '點這裡邀請好友組隊。', 'up'],   // 手機版
    ['.party-slot.empty-slot button', '邀請隊友', '點「＋」邀請好友組隊。', 'up'],
    ['#my-summary', '我的資料', '你的等級、經驗、金幣和稱號。', 'down'],
    ['.lobby-tabs [data-page="custom"]', '自訂房間', '自己開房間，或加入朋友的房間。', 'down'],
    ['#practice', '練習', '新手教學和專項練習。', 'down'],
    ['#tab-team', '球隊', '建立或加入球隊。', 'down'],
    ['.players.panel .panel-head', '在線玩家', '點一下玩家可以看資料、加好友。', 'right'],
    ['.m-tb-right .m-tb-btn:has([data-icon="chat"])', '聊天', '大廳聊天室。', 'down'],   // 手機版
    ['.m-tb-right .m-tb-btn:has([data-icon="users"])', '在線玩家', '點名字可以看資料、加好友。', 'down'],   // 手機版
    ['#more-open', '選單', '系統設定、公告、系統郵件、匿名建議都在這裡。', 'up'],
    ['#profile-open', '個人檔案', '等級、對戰紀錄、能力分級和成就都在這裡，也能換稱號。', 'up'],
    ['#mail-open', '系統郵件', '活動禮物和通知會寄到這裡。', 'down'],   // 12-16 郵件搬到上方
    ['#system-settings', '系統設定', '調整按鍵、畫面品質、視角和音效。', 'up'],
    ['#news-open', '公告', '看最新的公告和活動。', 'up'],
    ['#equip-open', '球衣與裝備', '換球衣、護膝、帽子和配件，也能自己設計球衣。', 'up'],
    ['#friends-open', '好友', '好友名單，看誰在線上、邀請好友一起打。', 'up'],
    ['#team-open', '球隊主頁', '球隊的公佈欄、聊天室和商店。', 'up'],
    ['#rank-open', '天梯排行榜', '看積分賽的排名，跟大家比一比。', 'up'],
    ['.m-tb-right .m-tb-btn:has(.m-burger)', '更多', '公告、成就、裝備、好友、球隊、排行榜都在這裡。', 'down'],   // 手機版
    ['#feedback-open', '匿名建議', '匿名留言給作者，每週可領 500 金幣。', 'up'],
  ];
  // 12-24 新大廳（js/lobby-new.js）的位置
  const ITEMS_NEW = [
    ['.l2-card[data-k="rank"]', '積分賽', '點一下，選 2 對 2 或 6 對 6 就開始配對。', 'right'],
    ['.l2-card[data-k="room"]', '自訂房間', '自己開房間，或加入別人的房間。', 'right'],
    ['.l2-card[data-k="cup"]', '大型盃賽', '報名、報到和看賽程都在這裡。', 'right'],
    ['.l2-card[data-k="free"]', '練習', '新手教學、自由練習、挑戰模式、排球小教室。', 'right'],
    ['.l2-ic[data-l2=fr]', '好友', '好友名單，看誰在線上、邀請好友一起打。', 'down'],
    ['.l2-side .l2-stk:nth-child(1)', '球衣', '換球衣、護膝、帽子和配件，也能調整外觀。', 'left'],
    ['.l2-side .l2-stk:nth-child(2)', '球隊', '建立或加入球隊。', 'left'],
    ['.l2-side .l2-stk:nth-child(3)', '排行', '看積分賽的排名。', 'left'],
    ['.l2-top', '功能', '任務、郵件、好友、公告和設定。有新消息會亮紅點，排到前面。', 'down'],
    ['.l2-chat', '聊天', '大廳、房間、球隊三個聊天室。', 'up'],
    ['.l2-me', '我的資料', '等級、金幣、段位和讚。點一下看個人檔案。', 'down'],
  ];
  const css = `
#po-guide{position:fixed;inset:0;z-index:2147483000;font-family:'Noto Sans TC',system-ui,sans-serif;color:#FFF4DF;cursor:pointer}
#po-guide svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#po-guide .pog-hl{fill:none;stroke:#FFB81C;stroke-width:3.5;stroke-dasharray:10 6;filter:drop-shadow(3px 3px 0 #101723)}
#po-guide .pog-line{stroke:#FFB81C;stroke-width:2.5}
#po-guide .pog-dot{fill:#FFB81C;stroke:#101723;stroke-width:2}
#po-guide .pog-card{position:absolute;width:min(300px,calc(100vw - 24px));padding:14px 16px 12px;border-radius:6px;background:radial-gradient(rgba(255,244,223,.09) 1.3px,transparent 1.7px) 0 0/11px 11px,linear-gradient(160deg,#12264D,#0B1B3A);border:2px solid #101723;box-shadow:0 0 0 3px #FFF4DF,8px 8px 0 3px rgba(16,23,35,.6);cursor:default}
#po-guide .pog-card.center{left:50%;top:50%;transform:translate(-50%,-50%);width:min(340px,calc(100vw - 32px));padding:20px;text-align:center}
#po-guide .pog-card h2{margin:0 0 8px;font-size:19px;font-weight:900;letter-spacing:.04em;color:#FFF4DF;text-shadow:2px 2px 0 #D8583A}
#po-guide .pog-card.center h2{font-size:23px;text-shadow:3px 3px 0 #D8583A}
#po-guide .pog-card p{margin:0 0 12px;font-size:14px;color:#EADFC8;line-height:1.6}
#po-guide .pog-foot{display:flex;align-items:center;gap:8px}
#po-guide .pog-card.center .pog-foot{justify-content:center}
#po-guide .pog-n{margin-right:auto;white-space:nowrap;flex-shrink:0;font:400 13px/1 Anton,'Noto Sans TC',sans-serif;letter-spacing:.06em;color:#101723;background:#FFB81C;padding:4px 10px;clip-path:polygon(4px 0,100% 0,calc(100% - 4px) 100%,0 100%)}
#po-guide button{font:inherit;font-size:13px;font-weight:900;padding:6px 14px;border-radius:4px;cursor:pointer;border:1.5px solid rgba(255,244,223,.35);background:#0A1733;color:#FFF4DF}
#po-guide button:hover{border-color:#FFB81C}
#po-guide button.main{border:2px solid #101723;border-radius:0;background:#FFB81C;color:#101723;clip-path:polygon(7px 0,100% 0,calc(100% - 7px) 100%,0 100%);padding:6px 18px}
#po-guide button.main:hover{background:#FFC94A}
#po-guide .pog-card.center button.main{font-size:15px;padding:9px 26px}`;
  let root = null, steps = [], at = -1;
  const visible = (el) => { if (!el || el.closest('[hidden]') || el.closest('[inert]')) return null; const r = el.getBoundingClientRect(), s = getComputedStyle(el); if (r.width < 4 || r.height < 4 || s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return null; if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return null; return r; };
  const svgNS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => { const n = document.createElementNS(svgNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  function close() {
    if (!root) return; root.remove(); root = null;
    removeEventListener('resize', relayout); removeEventListener('scroll', relayout, true); removeEventListener('keydown', onKey, true);
    try { localStorage.setItem(SEEN, '1'); localStorage.removeItem(MUST); } catch (_) {}
  }
  function go(i) { if (!root) return; if (i >= steps.length) { close(); return; } at = Math.max(-1, i); draw(); }
  function onKey(e) {
    const k = e.key; if (!['Escape', 'Enter', ' ', 'ArrowRight', 'ArrowLeft'].includes(k)) return;
    e.preventDefault(); e.stopPropagation();
    if (k === 'Escape') return; /* 不能略過 */ if (k === 'ArrowLeft') go(at - 1); else go(at + 1);
  }
  function relayout() { if (root) draw(); }
  function card(cls, html) { const c = document.createElement('div'); c.className = 'pog-card' + (cls ? ' ' + cls : ''); c.innerHTML = html; c.addEventListener('click', (e) => e.stopPropagation()); root.append(c); return c; }
  function draw() {
    const W = innerWidth, H = innerHeight;
    root.replaceChildren();
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}` }), mask = svgEl('mask', { id: 'pog-mask' });
    mask.append(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#fff' }));
    const defs = svgEl('defs', {}); defs.append(mask); svg.append(defs);
    svg.append(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: 'rgba(11,27,58,.82)', mask: 'url(#pog-mask)' }));
    root.append(svg);
    if (at < 0) {   // 開頭：歡迎卡
      const c = card('center', `<h2>歡迎來到 PLAY ONE</h2><p>花一點時間認識大廳的 ${steps.length} 個功能，點畫面任何地方就會換下一個。</p><div class="pog-foot"><button type="button" class="main" data-next>開始介紹</button></div>`);
      c.querySelector('[data-next]').addEventListener('click', () => go(0));
      c.querySelector('[data-next]').focus({ preventScroll: true });
      return;
    }
    const s = steps[at], el = [...document.querySelectorAll(s.sel)].find((e) => visible(e));
    if (!el) { go(at + 1); return; }   // 這一步的按鈕剛好看不到：跳過
    const r = el.getBoundingClientRect(), last = at === steps.length - 1;
    const c = card('', `<h2></h2><p></p><div class="pog-foot"><span class="pog-n">${at + 1} / ${steps.length}</span>${at > 0 ? '<button type="button" data-prev>上一步</button>' : ''}<button type="button" class="main" data-next>${last ? '開始玩吧' : '下一步'}</button></div>`);
    c.querySelector('h2').textContent = s.name; c.querySelector('p').textContent = s.text;
    c.querySelector('[data-next]').addEventListener('click', () => go(at + 1));
    c.querySelector('[data-prev]')?.addEventListener('click', () => go(at - 1));
    // 說明卡位置：照指定的方向放在按鈕旁邊，超出畫面就夾回來；放不下就換到對面
    const w = c.offsetWidth, h = c.offsetHeight, gap = 34, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let side = s.side;
    if (side === 'up' && r.top - gap - h < 8) side = 'down'; else if (side === 'down' && r.bottom + gap + h > H - 8) side = 'up';
    if (side === 'left' && r.left - gap - w < 8) side = 'right'; else if (side === 'right' && r.right + gap + w > W - 8) side = 'left';
    let x, y, ax, ay;
    if (side === 'up' || side === 'down') { x = cx - w / 2; y = side === 'up' ? r.top - gap - h : r.bottom + gap; ax = cx; ay = side === 'up' ? r.top : r.bottom; }
    else { const yy = Math.min(cy, r.top + 60); x = side === 'right' ? r.right + gap : r.left - gap - w; y = yy - h / 2; ax = side === 'right' ? r.right : r.left; ay = yy; }
    x = Math.min(W - w - 8, Math.max(8, x)); y = Math.min(H - h - 8, Math.max(8, y));
    c.style.left = x + 'px'; c.style.top = y + 'px';
    const tx = side === 'up' || side === 'down' ? Math.min(x + w - 16, Math.max(x + 16, ax)) : side === 'right' ? x : x + w, ty = side === 'up' ? y + h : side === 'down' ? y : Math.min(y + h - 12, Math.max(y + 12, ay));
    // 這個按鈕挖亮＋金框＋線
    const pad = 5, box = { x: r.left - pad, y: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2, rx: 9 };
    mask.append(svgEl('rect', { ...box, fill: '#000' }));
    svg.append(svgEl('rect', { ...box, class: 'pog-hl' }));
    svg.append(svgEl('line', { x1: ax, y1: ay, x2: tx, y2: ty, class: 'pog-line' }));
    svg.append(svgEl('circle', { cx: ax, cy: ay, r: 3.5, class: 'pog-dot' }));
    c.querySelector('[data-next]').focus({ preventScroll: true });
  }
  function open() {
    if (root) return;
    if (!document.getElementById('po-guide-css')) { const s = document.createElement('style'); s.id = 'po-guide-css'; s.textContent = css; document.head.append(s); }
    // 只介紹現在看得到的按鈕（沒加入球隊就沒有球隊主頁）
    steps = (window.VBLobbyNew ? ITEMS_NEW : ITEMS).map(([sel, name, text, side]) => ({ sel, name, text, side })).filter((s) => [...document.querySelectorAll(s.sel)].some((e) => visible(e)));
    root = document.createElement('div'); root.id = 'po-guide'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', '大廳功能介紹');
    root.addEventListener('click', () => go(at + 1));   // 點畫面任何地方＝下一步
    document.documentElement.append(root);   // 放在 body 外面：大廳會依視窗大小把 body 縮放（zoom），放在裡面位置會被多放大一次
    at = -1; draw();
    addEventListener('resize', relayout); addEventListener('scroll', relayout, true); addEventListener('keydown', onKey, true);
  }
  // 新帳號打完第一場回到大廳：已取好暱稱、沒有其他視窗開著時自動出現（電腦、手機都會）
  function seen() { try { return localStorage.getItem(MUST) !== '2'; } catch (_) { return true; } }   // 12-07 只有新帳號才自動出現；12-24 打完第一場之後
  const auto = setInterval(() => {
    if (seen() || root) { clearInterval(auto); return; }
    if (document.documentElement.classList.contains('guest')) return;   // 登出了變訪客：等他登入回來
    const shell = document.getElementById('lobby-shell');
    if (!shell || shell.inert || !globalThis.VBIntro?.entered) return;
    if (document.querySelector('dialog[open]')) return;   // 12-07 使用者：手機的新帳號也要看（手機版介紹看得到的按鈕：邀請、聊天、在線、設定、更多…）
    if (!globalThis.VBSettings?.values?.nickname) return;
    if (!visible(document.querySelector(window.VBLobbyNew ? '.l2-card' : '.match-card'))) return;
    clearInterval(auto); setTimeout(() => { if (!document.querySelector('dialog[open]')) open(); }, 600);
  }, 1000);
  globalThis.PlayOneGuide = { open, close };
})();

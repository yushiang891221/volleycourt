'use strict';
// 12-29 使用者「所有手機和電腦的按鍵都要確保按了能及時有反應 沒辦法的至少要有回饋」：大廳和它開出來的面板共用這一支，新加的鍵不用另外接
//   data-press＝按下去（碰到就變，至少看得到 0.14 秒）　data-busy＝在等伺服器（0.1 秒還沒好才出現，等的時候再按不會重複送）　data-no＝現在不能按（抖一下；data-why 或 title 有寫原因就跳短句）
//   不想要：data-press-off（按下去不變）、data-busy-off（不等、不擋）。檢查 tests/verify-lobby-press.cjs
(() => {
  const Q = 'button, a[href], summary, label, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="radio"]', TYPE = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"])';
  const FREE = '.l2-ic, .l2-stk, .l2-card, .l2-me, .k-x, [data-busy-off], [data-close]', SW = '[role="radio"], [role="tab"], [role="switch"], [aria-pressed], [aria-expanded]';   // SW＝切換類的：照樣變處理中，但不擋再按。FREE＝開關面板的：自己會先出外框，再按一次＝收起來
  const css = document.createElement('style');   // 放在最前面的 @layer：裡面的 !important 贏過各面板自己的
  css.textContent = `@layer press {
    /* 12-29 使用者「目前沒有感受」：跟比賽的鍵同一套（src/gym/style.css 的 .ticon.on）＝按下去那一刻整顆換成米白、深色字、縮小，沒有過場；放開 0.28 秒彈回 */
    [data-press]:where(:not([data-press="s"])) { background: #FFF4DF !important; color: #101723 !important; text-shadow: none !important; filter: none !important; scale: .88 !important; transition: none !important; } [data-press="w"] { scale: .95 !important; }
    [data-press]:where(:not([data-press="s"])) :not(img, canvas, svg *) { color: #101723 !important; text-shadow: none !important; }
    .l2-card[data-press], .l2-stk[data-press], .l2-m[data-press] { background: none !important; } .l2-stk[data-press] b { background: #FFB81C !important; } .l2-stk[data-press] .art { filter: brightness(1.4) !important; }
    .l2-card[data-press] :is(.o, .n), .l2-m[data-press] :is(.o, .n) { background: #FFF4DF !important; transition: none !important; } .l2-card[data-press] .pw { opacity: .45 !important; }   /* 有圖的大條：底換成米白，圖變淡，字才看得到 */
    [data-press] { outline: none !important; }   /* 手機以前的回饋（mobile-gate.js .tap-on）會再框一圈白色方框，斜切的鍵看起來很怪 */
    /* 一整列的開關（設定）：整列變米白太大片，列只淡淡亮一下，變米白的是開關自己 */
    [data-press="s"] { background: rgba(255,244,223,.14) !important; transition: none !important; } [data-press="s"] :is([type="checkbox"], [type="radio"]) { background: #FFF4DF !important; scale: .88 !important; transition: none !important; }
    [data-busy] { opacity: .6 !important; cursor: progress !important; background-image: linear-gradient(#FFB81C, #FFB81C) !important; background-repeat: no-repeat !important; background-size: 34% 4px !important; }
    button:disabled { pointer-events: none !important; }   /* 鎖住的鍵電腦瀏覽器不送滑鼠：讓後面那層收到，再看是不是按在它上面（dead） */
    [data-no] { filter: grayscale(1) brightness(.5) !important; }
    .po-why { position: fixed !important; z-index: 99999 !important; translate: -50% -100% !important; padding: 7px 14px !important; background: #101723 !important; color: #FFF4DF !important; font: 700 15px/1.3 'Noto Sans TC', sans-serif !important; white-space: nowrap !important; pointer-events: none !important; clip-path: polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%) !important; }
  }`;
  document.head.prepend(css);

  const now = () => performance.now(), off = (e) => e.matches(':disabled, [aria-disabled="true"]') || !!e.closest('fieldset:disabled');
  function find(e) {
    const at = e.composedPath?.()[0] || e.target; if (!(at instanceof Element) || at.closest(TYPE)) return null;
    let b = at.closest(Q); if (b?.matches('label') && (!b.control || b.control.matches(TYPE))) b = null;
    if (!b) for (let x = at; x && x !== document.body; x = x.parentElement) if (x.onclick || x.dataset.act) return getComputedStyle(x).cursor === 'pointer' ? x : null;   // 不是按鈕標籤、但做成可以按的
    return b;
  }

  // 按在鎖住的鍵上：回傳那顆（先挑位置對的，再暫時放行、問瀏覽器最上面是不是它；被別的面板蓋住的不算）
  function dead(e) {
    const c = e.changedTouches?.[0] || e, x = c.clientX, y = c.clientY; if (!(x || y)) return null;
    const l = [...document.querySelectorAll('button:disabled')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && getComputedStyle(b.parentElement).pointerEvents !== 'none'; }); if (!l.length) return null;
    for (const b of l) b.style.setProperty('pointer-events', 'auto', 'important');
    const t = document.elementFromPoint(x, y); for (const b of l) b.style.removeProperty('pointer-events');
    return l.find((b) => b.contains(t)) || null;
  }

  // 彈回、抖、處理中的動畫都用這個播，不寫在 css 的 animation：寫在那裡會蓋掉鍵自己的進場動畫，播完它又從頭滑進來一次
  //   （12-29「練習」那條放開後會從最下面重新滑上去，剛好蓋住「跟電腦打」，這時按會按到「練習」）
  const play = (e, k, o) => { try { return e.animate(k, o); } catch { return null; } }, EA = 'cubic-bezier(.2,.9,.3,1)';
  // ── 按下去 ──
  let held = null;
  function down(b) {
    if (b.closest('[data-press-off]')) return; if (held && held.b !== b) up(0);
    const c = b.matches('label') && b.control, w = c && b.contains(c) && c.offsetWidth > 8 && getComputedStyle(c).opacity > .1 ? 's' : b.offsetWidth > 200 ? 'w' : ''; clearTimeout(b._pu); b._pa?.cancel(); b.removeAttribute('data-up'); b.dataset.press = w; held = { b, t: now() };
  }
  function up(min = 140) {
    const h = held; held = null; if (!h) return; const w = h.b.dataset.press || '';
    h.b._pu = setTimeout(() => { h.b.removeAttribute('data-press'); h.b.dataset.up = w; h.b._pa = play(w === 's' ? h.b.control : h.b, [{ scale: w === 'w' ? .95 : .88, offset: 0, easing: EA }, { scale: w === 'w' ? 1.02 : 1.06, offset: .55, easing: EA }, { scale: 1, offset: 1 }], 280); h.b._pu = setTimeout(() => h.b.removeAttribute('data-up'), 290); }, Math.max(0, min - (now() - h.t)));
  }
  // 要整塊重畫的面板先問：裡面有沒有鍵還按著、或剛放開還在彈回（這時換掉，那一下會白按）
  window.VBPressing = (box) => !!box.querySelector('[data-press], [data-up]');
  // ── 現在不能按 ──
  let tip = null, saidT = 0, saidB = null;
  function no(b) {
    if (b === saidB && now() - saidT < 250) return; saidT = now(); saidB = b;   // 同一下會收到 pointerdown 和 touchstart 兩次，只抖一次；換一顆就要抖
    b.removeAttribute('data-no'); void b.offsetWidth; b.dataset.no = b.offsetWidth > 200 ? 'w' : ''; const d = b.offsetWidth > 200 ? 4 : 7; play(b, [0, -d, d, -d, d, 0].map((x, i) => ({ translate: `${x}px 0`, offset: [0, .15, .35, .55, .75, 1][i] })), { duration: 260, composite: 'add' }); setTimeout(() => b.removeAttribute('data-no'), 270);
    const why = b.dataset.why || b.title; if (!why || why.length > 24) return;
    tip?.remove(); const r = b.getBoundingClientRect(), t = tip = document.createElement('span'); t.className = 'po-why'; t.setAttribute('role', 'status'); t.textContent = why;
    (b.closest('dialog[open]') || document.body).append(t); const f = t.offsetParent?.getBoundingClientRect?.(), half = t.offsetWidth / 2 + 6;
    t.style.left = Math.max(half, Math.min(innerWidth - half, r.x + r.width / 2)) + 'px'; t.style.top = Math.max(40, r.y - 6) + 'px';
    const g = t.getBoundingClientRect(), dx = Math.max(half, Math.min(innerWidth - half, r.x + r.width / 2)) - (g.x + g.width / 2), dy = Math.max(40, r.y - 6) - g.bottom; if (Math.abs(dx) + Math.abs(dy) > 2) { t.style.left = parseFloat(t.style.left) + dx + 'px'; t.style.top = parseFloat(t.style.top) + dy + 'px'; }   // 面板有縮放時座標不是從畫面左上角算
    setTimeout(() => t.remove(), 1600);
  }
  const O = { capture: true, passive: true };
  const press = (e) => { if (e.type === 'pointerdown' && e.button > 0) return; const d = dead(e), b = d || find(e); if (!b) return; if (d || off(b)) no(b); else if (e.type === 'pointerdown') down(b); };
  addEventListener('pointerdown', press, O); addEventListener('touchstart', press, O);   // 有些瀏覽器鎖住的鍵只送 touchstart
  addEventListener('pointerup', () => up(), O); addEventListener('pointercancel', () => up(0), O); addEventListener('blur', () => up(0));

  // ── 要等的：看這一下點擊送出了什麼 ──
  const W = new Map(); let cur = null, sync = false;   // W：鍵 → { n＝還沒回來的, hold＝不能再按 }
  const show = (b, s) => { if (W.get(b) === s && s.n > 0 && b.isConnected) { b.dataset.busy = ''; s.anim = play(b, [{ backgroundPosition: '0 100%' }, { backgroundPosition: '100% 100%' }], { duration: 800, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); } };
  function wait(b, hold) {
    let s = W.get(b); if (!s) { W.set(b, s = { n: 0, hold: false }); s.show = setTimeout(() => show(b, s), Math.max(0, 100 - (now() - cur.t))); s.cap = setTimeout(() => end(b, s), 10000); }
    s.n++; s.hold ||= hold && !s.free; let done = false;
    if (sync) s.sure = true; else if (hold && !s.sure) setTimeout(() => { if (!s.sure) s.hold = false; }, 3000);   // 不是按下去那一刻送的，可能是背景剛好在讀：最多擋 3 秒
    return () => { if (done) return; done = true; if (cur?.b === b) cur.last = now(); if (--s.n <= 0) setTimeout(() => { if (s.n <= 0) end(b, s); }, 60); };   // 接著再送下一個的：同一件事，繼續等
  }
  function end(b, s) { if (W.get(b) !== s) return; clearTimeout(s.show); clearTimeout(s.cap); W.delete(b); s.anim?.cancel(); b.removeAttribute('data-busy'); }
  addEventListener('click', (e) => {
    if (sync && !e.isTrusted) return;   // 按這顆、程式代按另一顆：算在玩家按的那顆
    if (e.isTrusted && dead(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // 不要變成按到後面那張卡
    const b = find(e); if (!b || off(b)) return;
    if (W.get(b)?.hold) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    for (const [o, s] of W) if (o !== b) { s.free = true; s.hold = false; }   // 中間按過別顆：再按那顆不是連點，不能擋（12-29 背景讀取剛好算到它，按了沒反應）
    if (!held && !b.hasAttribute('data-press') && !b.hasAttribute('data-up')) { down(b); up(); }   // 鍵盤、補按的
    cur = b.matches(FREE) ? null : { b, t: now(), last: now() }; sync = true; setTimeout(() => { sync = false; });
  }, true);
  const mine = () => cur && now() - cur.last < 50 ? cur.b : null;   // 太寬會把背景的讀取算進來（12-29）
  const F = globalThis.fetch;
  globalThis.fetch = function (q, o) {
    const p = F.apply(this, arguments), b = mine(); if (!b || o?.keepalive) return p;
    const u = String(q?.url || q), post = /post|put|patch|delete/i.test(o?.method || q?.method || ''); if (!post && !/supabase|\/api\//.test(u)) return p;   // 圖片、模型不算
    const ok = wait(b, post && !b.matches(SW)); p.then(ok, ok); return p;
  };
  if (/\/gym(\.html)?$/.test(location.pathname)) return;   // 比賽頁一秒送很多次，跟按鍵無關：只看 fetch
  const S = WebSocket.prototype.send;
  WebSocket.prototype.send = function () { const b = sync ? mine() : null; if (b) { const ok = wait(b, !b.matches(SW)); this.addEventListener('message', ok, { once: true }); setTimeout(ok, 3000); } return S.apply(this, arguments); };
})();

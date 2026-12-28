// ---------------------------------------------------------------- 手機：另一指還按著時，一般按鍵也點得到（12-27）
// 12-27 玩家回報「右上角的兩個按鍵都不能點，打完結算都不能點」。實測：螢幕上只要還有別根手指（搖桿、接、右半邊轉視角），瀏覽器就不送 click，
//   ☰、視角、設定、結算的鍵全部沒反應 → 手指在鍵上放開時：
//   ・還有別指按著＝不會有 click，當場補一下
//   ・只有這一指＝等 0.12 秒（12-28 以前 0.35，使用者「手機很容易按鍵沒反應」），真的沒來才補（iPhone 常漏報手指放開，可能以為還有手指在），並記一筆
//   ・☰、視角、陀螺儀畫成斜角，切掉的左上、右下角點下去會穿到球場（☰ 約 18% 的面積；12-28 正式站 15 分鐘就有 6 次）→ 點在整個方框裡都算
//   補過以後遲到的那個 click 吞掉，不會變成按兩下。搖桿、接舉扣攔、炫技自己收手指，不經過這裡
{
  const SEL = 'button, a[href], [role=button], [data-who], [data-mine]', SKIP = '#vpad, #joy, .joy-zone, #temo, #tfeel';
  const D = new Map(), noted = new Set(); let real = -1e9, made = -1e9, mx = 0, my = 0, late = 0, scrolled = -1e9, saw = false;
  const name = (el) => !el ? '沒有' : (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '')).slice(0, 60);
  const panel = () => { const p = $('mr-panel'); return p && !p.hidden ? p : null; };
  const note = (msg, x) => { if (noted.has(msg)) return; noted.add(msg); window.errReport?.note('game', msg, { ...x, res: panel() ? 1 : 0, ph: VM.on ? VM.phase : '' }, true); };   /* true＝跟打完那包或離開時一起送，不單獨寫一次資料庫 */   // 同一種一頁只記一次
  const fire = (b, c) => { made = performance.now(); mx = c.clientX; my = c.clientY; b.click(); };   // c＝手指放開的位置：晚到的點擊會在同一個地方
  const shown = (b) => b && !b.disabled && b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden';
  const inBox = (b, x, y, m = 0) => { const r = b.getBoundingClientRect(); return x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m; };
  const busy = () => !$('game-loading').hidden || !!document.querySelector('dialog[open], .pt-menu:not([hidden])');   // 載入畫面、視窗、練習選單蓋著是正常的
  const edge = (el, x, y) => el === renderer.domElement && walk.on && !panel() && !busy() ? [$('tmenu'), $('tview'), $('tfeel'), document.querySelector('.tgyro')].find((b) => shown(b) && inBox(b, x, y, 3)) || null : null;   // 點到球場，但其實在斜角鍵的方框裡
  // 點得到嗎：鍵還在、沒鎖住、放開的地方最上層還是它
  const live = (b, x, y) => b.isConnected && !b.disabled && b.contains(document.elementFromPoint(x, y));
  // 沒點到鍵，但那個位置有看得到的鍵＝被別的東西蓋住：記下最上層是什麼（只看玩家回報的那幾顆，開著視窗時不算）
  const covered = (el, c) => {
    const x = c.clientX, y = c.clientY;
    if (busy()) return;
    const p = panel(); if (p && p.classList.contains('peek')) return;
    // 結算的鍵也是斜角，手機上又小顆：點到切掉的角、或差 6 點以內，都算那顆（12-28 紀錄：「被蓋住」一半是點在結算鍵的角落，最上層是那排鍵的底）
    if (p) { const d = (b) => { const r = b.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); }, b = [...p.querySelectorAll('.mr-btns button, .mr-peek')].filter((q) => shown(q) && el.contains(q) && inBox(q, x, y, 6)).sort((m, n) => d(m) - d(n))[0]; if (b) { tbAdd('tapE'); fire(b, c); return; } }
    if (noted.has('按鍵被蓋住點不到')) return;
    for (const b of p ? p.querySelectorAll('.mr-btns button, .mr-peek') : [$('tmenu'), $('tview')]) {
      if (shown(b) && inBox(b, x, y)) { note('按鍵被蓋住點不到', { key: name(b), top: name(el) }); return; }
    }
  };
  const O = { capture: true, passive: true }, sync = (e) => { const on = new Set([...e.touches].map((q) => q.identifier)); for (const k of D.keys()) if (!on.has(k)) D.delete(k); };   // 漏報放開的手指清掉
  if (TOUCH.on) {
    addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      if (performance.now() - made < 6000 && Math.hypot(e.clientX - mx, e.clientY - my) < 30) { late = performance.now(); made = -1e9; e.preventDefault(); e.stopImmediatePropagation(); return; }   // 已經補過了（中間沒有再按新的一下，見下面 touchstart；改用滑鼠、鍵盤按的也不吞）
      real = performance.now(); saw = true;
    }, true);
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && edge(e.target, e.clientX, e.clientY)) e.stopImmediatePropagation(); }, true);   // 點斜角：球場不要收到（會變成轉視角、丟球）
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') made = -1e9; }, O); addEventListener('keydown', () => { made = -1e9; }, O);
    addEventListener('scroll', () => { scrolled = performance.now(); }, O);
    addEventListener('touchstart', (e) => {
      sync(e); made = -1e9;   // 又按了新的一下：後面的 click 是新的，不能吞
      for (const c of e.changedTouches) { const el = c.target, b = el.closest?.(SEL) || null; const s = b ? null : edge(el, c.clientX, c.clientY); D.set(c.identifier, { el, s, b: b && !b.closest(SKIP) ? b : null, other: !!el.closest?.(SKIP), x: c.clientX, y: c.clientY, t: performance.now(), ts: e.timeStamp }); }
    }, O);
    addEventListener('touchcancel', (e) => { for (const c of e.changedTouches) D.delete(c.identifier); }, O);
    addEventListener('touchend', (e) => {
      const now = performance.now(), gone = new Map([...e.changedTouches].map((c) => [c.identifier, D.get(c.identifier)])); sync(e);
      for (const c of e.changedTouches) {
        const d = gone.get(c.identifier);
        // 按了多久：照手指真的按下、放開的時間。畫面卡的時候「放開」會晚很多才輪到這裡，照現在的時間算會變成按太久
        const held = d ? Math.min(now - d.t, e.timeStamp > d.ts ? e.timeStamp - d.ts : Infinity) : 0;
        if (!d || held > 3000 || Math.hypot(c.clientX - d.x, c.clientY - d.y) > 14) continue;   // 按很久、滑開了＝不是點（12-28 以前 1 秒就不算：畫面卡的時候隨便一點就超過，線上慢機器時好時壞）
        if (d.s) { if (shown(d.s)) { tbAdd('tapE'); fire(d.s, c); } continue; }
        if (!d.b) { if (!d.other) covered(d.el, c); continue; }
        if (!live(d.b, c.clientX, c.clientY)) continue;
        if (e.touches.length) { tbAdd('tapM'); fire(d.b, c); continue; }
        if (held > 500 || d.t - scrolled < 300) continue;   // 長按、點一下停住捲動：瀏覽器本來就不算點
        const b = d.b; setTimeout(() => {
          if (real >= now - 5 || scrolled >= d.t || D.size || e.defaultPrevented || !live(b, c.clientX, c.clientY)) return;
          tbAdd('tapS'); const x = { key: name(b), was: saw ? 1 : 0 }, t0 = performance.now(), say = () => note('點了沒反應，已補上', { ...x, late: late > t0 ? Math.round(late - now) : 0 });
          if (b.tagName === 'A') say(); else setTimeout(say, 1600);   // was＝這一頁之前點得到；late＝後來才到的 click 晚了幾毫秒，0＝一直沒來（連結會離開這頁，先記）
          fire(b, c);
        }, 120);
      }
    }, O);
  }
}

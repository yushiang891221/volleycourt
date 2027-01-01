'use strict';
// 12-28 使用者「手機很容易有點按鍵沒反應」：大廳的按鍵補救（球館那頁在 src/gym/game/17-z-tap.js）
//   手機有時候不送「點擊」：另一指還碰著螢幕、畫面正忙、iPhone 覺得畫面剛變過。手指在鍵上放開後 0.12 秒還沒收到就補一下；
//   後來才到的那個點擊吞掉，不會變成按兩下。滑動、捲動、長按不算點
(() => {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const SEL = 'button, a[href], [role=button], [role=tab]', D = new Map(), O = { capture: true, passive: true }; let real = -1e9, made = -1e9, mx = 0, my = 0, scrolled = -1e9, noted = false;
  const name = (el) => (el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className || '').trim().split(/\s+/).slice(0, 2).join('.')).slice(0, 60);
  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    if (performance.now() - made < 6000 && Math.hypot(e.clientX - mx, e.clientY - my) < 30) { made = -1e9; e.preventDefault(); e.stopImmediatePropagation(); return; }   // 已經補過了；中間有再按新的一下就不會走到這裡（touchstart 清掉；改用滑鼠、鍵盤按的也清掉，不會誤吞）
    real = performance.now();
  }, true);
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') made = -1e9; }, O); addEventListener('keydown', () => { made = -1e9; }, O);
  addEventListener('scroll', () => { scrolled = performance.now(); }, O);
  addEventListener('touchstart', (e) => {
    made = -1e9; const on = new Set([...e.touches].map((q) => q.identifier)); for (const k of D.keys()) if (!on.has(k)) D.delete(k);
    for (const c of e.changedTouches) D.set(c.identifier, { b: c.target.closest?.(SEL) || null, x: c.clientX, y: c.clientY, ts: e.timeStamp, t: performance.now(), e });
  }, O);
  addEventListener('touchcancel', (e) => { for (const c of e.changedTouches) D.delete(c.identifier); }, O);
  addEventListener('touchend', (e) => {
    const now = performance.now();
    for (const c of e.changedTouches) {
      const d = D.get(c.identifier); D.delete(c.identifier);
      if (!d?.b || e.timeStamp - d.ts > 500 || d.t - scrolled < 300 || Math.hypot(c.clientX - d.x, c.clientY - d.y) > 14) continue;
      const b = d.b; setTimeout(() => {
        if (real >= now - 5 || scrolled >= d.t || e.defaultPrevented || d.e.defaultPrevented || !b.isConnected || b.disabled || !b.contains(document.elementFromPoint(c.clientX, c.clientY))) return;
        if (!noted) { noted = true; if (Math.random() < 0.1 || /[?&]errlog\b/.test(location.search)) window.errReport?.note('game', '大廳點了沒反應，已補上', { key: name(b), multi: e.touches.length, k: 10 }); }   /* 12-28 補救已經證實有效：只抽 1／10（k＝一筆代表幾次） */
        made = performance.now(); mx = c.clientX; my = c.clientY; b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));   // 盃賽對戰表的隊伍是圖形（svg），沒有 .click()
      }, 120);
    }
  }, O);
})();

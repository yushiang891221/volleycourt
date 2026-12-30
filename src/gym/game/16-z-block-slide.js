// ---------------------------------------------------------------- 手機：按住「攔網」滑，手移多快（12-30）
// 使用者「測試站上有得試差異嗎」：快＝滑約 42 像素手就到底（跟攔網教學停住時一樣）、原本＝要 125 像素。只管在「攔網」鍵上滑；滑空白處照舊
//   測試站左邊「測試」裡切換（存在這台裝置；練習的網址加 &blks=0／1 也可以，訪客第一場不能加），沒切過先用快的；正式站照原本，等他試過再決定
let blkFast = false;
(function blkFastInit() {
  let test = false;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    if (test) blkFast = (new URLSearchParams(location.search).get('blks') ?? localStorage.getItem('vbBlkSlide')) !== '0';
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!test || !(PHONE_VIEW || BIG_TOUCH) || typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    // 12-30 使用者「選不到」：一顆輪流切看不出另一個選項在哪 → 兩顆直接選，選到的亮起來，排在「測試」正下面
    const el = document.createElement('div'), B = [['快', true], ['原本', false]].map(([t, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.v = v; return b; });
    el.style.cssText = 'padding:4px 4px 4px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638ee;color:#DDE3EC;font:700 13px system-ui,sans-serif;white-space:nowrap'; el.append('攔網移手 ', ...B);
    const show = () => { for (const b of B) b.style.cssText = `min-width:44px;min-height:34px;margin-left:4px;padding:4px 10px;border:0;border-radius:6px;font:700 14px system-ui,sans-serif;cursor:pointer;touch-action:none;background:${b.v === blkFast ? '#F2B705' : '#ffffff22'};color:${b.v === blkFast ? '#101723' : '#DDE3EC'}`; };
    for (const b of B) {
      const pick = (e) => { e.preventDefault(); e.stopPropagation(); blkFast = b.v; try { localStorage.setItem('vbBlkSlide', blkFast ? '1' : '0'); } catch (er) { /* ignore */ } show(); };
      b.addEventListener('pointerdown', pick); b.addEventListener('click', pick);
    }
    show(); testDock(el); const d = el.parentElement; d.insertBefore(el, d.children[1]);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();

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
    const el = document.createElement('button'); el.type = 'button';
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 10px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '攔網移手 ' + (blkFast ? '快' : '原本'); };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); blkFast = !blkFast; try { localStorage.setItem('vbBlkSlide', blkFast ? '1' : '0'); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();

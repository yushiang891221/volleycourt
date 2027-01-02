// 12-24 大廳新版（影片背景）／舊版（3D 角色站台）二選一：網址加 ?ui=old 切回舊版、?ui=new 切回新版，記在這台裝置。
// 要在 <head> 一開始跑：css/lobby-mobile.css、js/lobby-hud.js、js/lobby-mobile.js 看到 html.lb2 就不作用。
(() => {
  'use strict';
  const KEY = 'po.lobby.ui', q = new URLSearchParams(location.search).get('ui');
  // 12-24 使用者「全上」：正式站也用新大廳。要退回舊大廳就把 OPEN 改回 false（測試站的網址跟 js/ball-look.js 的 TEST_SITE 同一套）
  const OPEN = true, base = OPEN || /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'new' : 'old';
  let ui = base;
  try { if (q === 'old' || q === 'new') localStorage.setItem(KEY, q); ui = localStorage.getItem(KEY) || base; } catch { ui = q || base; }
  const isNew = ui !== 'old';
  window.VBLobbyNew = isNew;
  document.documentElement.classList.toggle('lb2', isNew);
  // 電腦新版：照 1280×720 排，整頁等比放大到視窗大小（手機由 js/mobile-gate.js 縮）
  if (isNew) { const fit = () => { if (innerWidth && innerHeight) document.documentElement.style.setProperty('--l2z', Math.max(.6, Math.min(3, Math.min(innerWidth / 1280, innerHeight / 720))).toFixed(4)); }; fit(); addEventListener('resize', fit); }
  const css = (h) => `<link rel="stylesheet" href="${h}">`;
  // 舊版專用的樣式、程式只在舊版載；順序跟原本一樣（document.write 才排得進同一個位置）
  window.VBLobbyPick = {
    head() { if (!isNew) document.write(css('css/lobby-mobile.css?v=1224b') + '<script src="js/lobby-mobile.js" defer></scr' + 'ipt><script src="js/lobby-hud.js?v=1225s" defer></scr' + 'ipt>'); },
    ranked() { if (!isNew) document.write(css('css/lobby-ranked.css?v=1224c')); },
    module() { document.write(`<script type="module" src="js/${isNew ? 'lobby-new.js?v=270102' : 'lobby-ranked.js?v=1230'}"></scr` + 'ipt><script type="module" src="js/guest-lobby.js?v=270102"></scr' + 'ipt>'); },
    tail() { document.write(isNew ? css('css/lobby-new.css?v=270102') + css('css/lobby-kit.css?v=1230b') : css('css/lobby-hud.css?v=1224')); },
  };
})();

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const intro = $('intro'), motion = matchMedia('(prefers-reduced-motion: reduce)');
  const state = window.VBIntro = { entered: false };
  import('./guest.js').catch(() => {});   // 12-24 訪客模式：掛上 window.VBGuest（哪些功能鎖住）
  let creatorReady = false;
  let stage = 'intro', spinFrame = 0, stopSpike, deadline;

  let account = false;
  async function enterLobby(immediate = false, login = false) {
    if (stage === 'leaving' || stage === 'lobby' || stage === 'creator') return;
    if (!creatorReady) {
      stage = 'creator'; clearTimeout(deadline); cancelAnimationFrame(spinFrame);
      stopSpike?.(); stopSpike = null;
      try {
        intro.close(); intro.hidden = true;
        const { accountGate } = await import('./account-flow.js');
        account = await accountGate({ login }) !== 'guest';   // 12-24 沒登入也進大廳（訪客），鎖住的功能看 js/guest.js
        if (/[?&](code|error|error_description)=/.test(location.search)) {   // 只拿掉 Google 帶回來的，組隊連結的代碼留著（以前整段清掉）
          const q = new URLSearchParams(location.search); for (const k of ['code', 'state', 'error', 'error_code', 'error_description']) q.delete(k);
          history.replaceState(null, '', location.pathname + (String(q) ? '?' + q : ''));
        }
        const { needsCreator } = await import('./appearance.js');
        if (account && needsCreator()) {
          const { editAppearance } = await import('./character-panel.js');
          intro.close(); intro.hidden = true;
          await editAppearance('create');
          try { localStorage.setItem('po.guide.must', localStorage.getItem('vb.trial.done') === '1' ? '2' : '1'); } catch {}   // 新帳號：12-24 起打完第一場才介紹功能（js/lobby-guide.js）；當訪客時打完過的，這次進大廳就看
        }
        creatorReady = true;
        // 12-23 使用者「開始遊戲那裏先改成不用選伺服器」：直接進大廳，連 js/servers.js pickServer 選的那台（選過的／清單第一台）
        // 沒登入時點了房間網址：登入完接回那個房間
        const room = account && await import('./guest-trial.js').then(m => m.takeRoom()).catch(() => null);
        if (room) { const u = room; if (globalThis.VBGo) VBGo(u); else location.href = u; return; }
      } catch (err) {
        console.error('[進大廳] 失敗', err);   /* 看得到真正的原因 */
        stage = 'intro'; intro.hidden = false;
        $('intro-content').hidden = false; $('anim3d').hidden = true;
        $('phase').hidden = true; $('skip-playing').hidden = true;
        $('start').disabled = false; $('ball-start').disabled = false;
        $('start').textContent = '載入或儲存失敗，按此重試';
        { let why = $('start-why'); if (!why) { why = document.createElement('p'); why.id = 'start-why'; why.style.cssText = 'color:#f3d9b0;font-size:13px;margin:8px auto 0;max-width:520px;text-align:center'; $('start').after(why); } why.textContent = '原因：' + String((err && err.message) || err || '未知').slice(0, 160); }
        intro.showModal(); return;
      }
    }
    stage = 'leaving'; clearTimeout(deadline); cancelAnimationFrame(spinFrame);
    stopSpike?.(); stopSpike = null;
    intro.classList.add('leaving');
    document.body.classList.add('intro-skip'); // 淡出時讓大廳跟著出現
    // Keep the modal and inert guard until the fade has completely finished.
    const finish = () => {
      intro.close(); intro.hidden = true;
      $('lobby-shell').inert = false;
      document.body.classList.remove('intro-active');
      stage = 'lobby'; state.entered = true;
      $('create').focus({ preventScroll: true });
      dispatchEvent(new Event('vb-lobby-enter'));
      if (account) import('./guest.js').then(m => { const key = m.takeBack(); if (key) dispatchEvent(new CustomEvent('vb-guest-back', { detail: key })); }).catch(() => {});   // 訪客按了鎖住的功能才登入：接回那一頁
    };
    if (immediate || motion.matches) finish(); else setTimeout(finish, 420);
  }

  // 沒登入的人第一次按「開始遊戲」先直接打一場 2 對 2（有教學），打過就進訪客的大廳（js/guest-trial.js）
  let offer = null, starting = false;
  const guest = () => (offer ||= import('./guest-trial.js').then(m => m.trialOffer()).catch(() => ({ guest: false, url: null })));
  async function start() {
    if (stage !== 'intro' || starting) return;
    starting = true; const o = await guest(); starting = false;
    if (stage !== 'intro') return;
    if (!o.url) { enterLobby(); return; }
    stage = 'trial'; cancelAnimationFrame(spinFrame); $('start').disabled = true; $('ball-start').disabled = true;
    { const u = o.url; if (globalThis.VBGo) VBGo(u); else location.href = u; }
  }
  // 老玩家的入口：「開始遊戲」下面的「使用 Google 登入」（登入的人不顯示）
  function loginEntry() {
    guest().then(o => {
      let b = $('ts-login'); if (b) b.hidden = !o.guest;
      if (b || !o.guest) return;
      b = document.createElement('button'); b.type = 'button'; b.id = 'ts-login'; b.textContent = '使用 Google 登入';
      b.addEventListener('click', () => enterLobby(false, true)); $('intro-content')?.append(b);   // 瀏覽器太舊時整頁已經換成說明（js/mobile-gate.js），不在了
    });
  }

  if (location.hostname === 'volleycourt-static.pages.dev') $('old-host-note').hidden = false;   // 12-14 開始畫面不放說明字：從舊網址進來的人才提醒換網址
  intro.addEventListener('keydown', e => { if (e.key === 'Tab') intro.classList.add('kb'); });   // 用鍵盤選按鈕時才畫框
  $('start').addEventListener('click', start);
  $('ball-start').addEventListener('click', start);
  for (const id of ['skip', 'skip-playing']) $(id).addEventListener('click', () => enterLobby());
  intro.addEventListener('cancel', e => { e.preventDefault(); enterLobby(); });
  motion.addEventListener('change', () => {
    if (motion.matches && (stage === 'loading' || stage === 'playing')) enterLobby();
    else if (stage === 'intro') { cancelAnimationFrame(spinFrame); spin(0); }
  });
  addEventListener('hashchange', () => { if (location.hash === '#lobby') enterLobby(); });
  addEventListener('pagehide', () => { cancelAnimationFrame(spinFrame); stopSpike?.(); clearTimeout(deadline); });
  addEventListener('pageshow', e => {
    if (!e.persisted) return;
    offer = null;   // 按上一頁回來：可能剛體驗完
    if (stage === 'trial') { stage = 'intro'; $('start').disabled = false; $('ball-start').disabled = false; }
    if (stage === 'intro') loginEntry();
    if (stage === 'intro') spin(0);
    else if (stage === 'loading' || stage === 'playing') enterLobby(true);
  });
  window.__vbGuestTest?.bar(intro);   // 測試站、本機才有：用訪客身分測試（js/mobile-gate.js）
  if (location.hash === '#lobby' || /[?&](code|error)=/.test(location.search)) { enterLobby(true); return; }   // 從 Google 登入回來就直接接著走
  // 12-16 開始畫面右下角版本號（版本號在 js/err-report.js 的 APP_VER）
  if (window.PLAYONE_VER && !$('ts-ver')) { const v = document.createElement('div'); v.id = 'ts-ver'; v.textContent = 'v' + window.PLAYONE_VER; v.style.cssText = 'position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));z-index:5;font:600 13px/1 system-ui,sans-serif;letter-spacing:.06em;color:#FFF4DF;background:rgba(16,23,35,.55);padding:4px 8px;border-radius:4px;pointer-events:none'; intro.append(v); }
  if (!intro.open) intro.showModal();
  $('start').focus({ preventScroll: true });
  loginEntry();

  // 開場的球：Play One 的球圖，慢慢轉、上下浮動
  const bc = $('ball'), bctx = bc.getContext('2d');
  const ballImg = new Image();
  ballImg.src = 'assets/img/brand/ball-512.webp';
  ballImg.onload = () => { if (stage === 'intro' && motion.matches) spin(0); };
  function spin(ts) {
    if (stage !== 'intro' && stage !== 'loading') return;
    if (!bctx) return;
    bctx.clearRect(0, 0, 600, 600);
    drawBall(bctx, 300, 300 + (motion.matches ? 0 : Math.sin(ts / 700) * 10), 230, motion.matches ? .4 : ts * .00036);
    if (!motion.matches) spinFrame = requestAnimationFrame(spin);
  }
  spin(0);
  function drawBall(ctx, x, y, r, rot) {
    if (!ballImg.complete || !ballImg.naturalWidth) return;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(ballImg, -r, -r, 2 * r, 2 * r);
    ctx.restore();
  }

})();

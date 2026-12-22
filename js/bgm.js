'use strict';
// 主畫面與大廳的背景音樂：小聲、循環播放；跟著「系統設定」的主音量、音樂音量與靜音。
// 瀏覽器不允許一打開就出聲，所以等玩家第一次點擊或按鍵才開始播。
(() => {
  // 設定裡「音樂音量」顯示 100% 時，實際只播 10%（背景音樂要比音效小聲）
  const BASE = 0.10;
  const music = new Audio('assets/bgm/lobby-theme.mp3?v=3')   /* 12-16 從原檔重壓 96kbps（使用者選）：3.3 → 2.6 MB；換數字瀏覽器才會抓新的 */;
  music.loop = true;
  music.preload = 'none';   // 12-05 流量：以前開頁就下載整首 5MB；現在第一次真的播放才開始邊下邊播（靜音的玩家完全不用下載）
  music.volume = 0;
  let started = false, fadeTimer = 0, ducked = false, gv = null;
  /* 12-17 使用者「手機音效設定好像是沒有作用的」「確保任何裝置 IOS ANDROID 都可以適用」：iPhone 的 <audio>.volume 一直是 1、程式調不動
     → 聲音接到 Web Audio 的音量鈕（GainNode）上，iPhone、安卓、電腦都調得動；不支援 Web Audio 才退回 .volume。別的檔也用（VBVol.wrap） */
  let AC = null;
  const ctx = () => { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) try { AC = new C(); } catch (_) {} } if (AC && AC.state !== 'running') AC.resume().catch(() => {}); return AC; };
  function wrap(el) {
    try { const c = ctx(); if (!c) throw 0; const src = c.createMediaElementSource(el), g = c.createGain(); g.gain.value = el.volume; src.connect(g).connect(c.destination); el.volume = 1; return { get v() { return g.gain.value; }, set v(x) { g.gain.value = Math.max(0, x); } }; }
    catch (_) { return { get v() { return el.volume; }, set v(x) { el.volume = Math.max(0, Math.min(1, x)); } }; }
  }
  globalThis.VBVol = { wrap, ctx };
  const getV = () => (gv ? gv.v : music.volume), setV = (x) => { if (gv) gv.v = x; else music.volume = Math.max(0, Math.min(1, x)); };   // ducked：12-16 關於遊戲「創作想法」有自己的音樂，大廳音樂先停

  const settings = () => globalThis.VBSettings?.values || { volume: 100, music: 100, mute: false };
  const pct = v => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100;
  const target = () => { const s = settings(); return s.mute || ducked ? 0 : BASE * pct(s.music) * pct(s.volume); };

  function fadeTo(goal, ms = 1200, then) {
    clearInterval(fadeTimer);
    const from = getV(), steps = Math.max(1, Math.round(ms / 50));
    let i = 0;
    fadeTimer = setInterval(() => {
      i++;
      setV(from + (goal - from) * i / steps);
      if (i >= steps) { clearInterval(fadeTimer); then?.(); }
    }, 50);
  }
  // 12-16 使用者「手機大廳音樂跟創作故事的音樂同時放」：play() 晚一點才成功，這時可能已經要安靜（剛點進創作想法、靜音）→ 直接暫停。
  //   iPhone 不能用程式調音量（volume 設 0 沒用），所以不能靠淡到 0 當安靜
  /* 12-22 使用者「如果是沙灘跟體育館就是放大廳的歌 如果是雪地就是放聖誕節的那個歌」：大廳背景抽到雪地（js/lobby-court.js 設 PO_LOBBY_VENUE）
     第一次播之前換成雪地比賽那首聖誕歌（preload none，還沒下載過，換了不浪費）；只換一次，播到一半不換 */
  let picked = false;
  const pickSong = () => { if (picked) return; picked = true; if (globalThis.PO_LOBBY_VENUE === 'snow') music.src = 'assets/bgm/snow-rock-dj.mp3?v=1'; };
  function resume(ms = 1200) { pickSong(); gv = gv || wrap(music); ctx(); return music.play().then(() => { if (target() <= 0) { clearInterval(fadeTimer); music.pause(); return; } fadeTo(target(), ms); }); }
  // 別的畫面要放自己的音樂：duck(true) 大廳音樂淡出暫停，duck(false) 接著播
  globalThis.VBBgm = {
    duck(on) {
      ducked = !!on;
      if (!started) return;
      if (ducked) fadeTo(0, 700, () => { if (ducked) music.pause(); });
      else if (target() > 0 && !document.hidden) resume(1200).catch(() => {});
    },
    target: () => { const s = settings(); return s.mute ? 0 : BASE * pct(s.music) * pct(s.volume); },
    level: () => (music.paused ? 0 : getV()),   // 現在實際的音量（檢查用）
  };

  function start() {
    if (started || window.__vbGated) return;   // 手機還在「加到主畫面」教學頁：不播
    started = true;
    removeEventListener('pointerdown', start, true);
    removeEventListener('keydown', start, true);
    if (target() <= 0) return;   // 12-05：靜音或音樂音量 0：先不播（也就不用下載），打開音量時再播
    resume().catch(() => { started = false; listen(); });
  }
  function listen() {
    addEventListener('pointerdown', start, true);
    addEventListener('keydown', start, true);
  }
  listen();
  addEventListener('pointerdown', () => { if (AC && AC.state !== 'running') AC.resume().catch(() => {}); }, true);   // 12-17：iPhone 切回來 Web Audio 會停住，點一下就恢復

  addEventListener('vb-settings-change', () => {
    if (!started) return;
    if (music.paused && target() > 0 && !document.hidden) resume(200).catch(() => {});
    else if (target() <= 0) fadeTo(0, 200, () => { if (target() <= 0) music.pause(); });   /* 關靜音：iPhone 音量調不動，淡完要真的暫停 */
    else fadeTo(target(), 200);
  });
  // 切到別的分頁就暫停，回來再接著播
  document.addEventListener('visibilitychange', () => {
    if (!started) return;
    if (document.hidden) music.pause();
    else if (target() > 0) resume(600).catch(() => {});
  });
  // 一按進房間、練習模式（開始載入下一頁）就淡出，不要等新頁面載完
  addEventListener('beforeunload', () => { if (started) fadeTo(0, 400); });
  addEventListener('pagehide', () => { clearInterval(fadeTimer); music.pause(); });
  // 從房間按「上一頁」回到大廳時（瀏覽器直接拿舊頁面出來），音樂接著播
  addEventListener('pageshow', e => { if (e.persisted && started && !document.hidden && target() > 0) resume(600).catch(() => {}); });
})();

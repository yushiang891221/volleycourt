'use strict';
// 主畫面與大廳的背景音樂：小聲、循環播放；跟著「系統設定」的主音量、音樂音量與靜音。
// 瀏覽器多半不准網頁一打開就出聲：先試，被擋就等第一次點擊或按鍵。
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
  const ctx = () => { if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (C) try { AC = new C(); AC.addEventListener('statechange', woke); } catch (_) {} } if (AC && AC.state !== 'running') AC.resume().catch(() => {}); return AC; };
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
      if (!started) { if (!ducked) first(); return; }
      if (ducked) fadeTo(0, 700, () => { if (ducked) music.pause(); });
      else if (target() > 0 && !document.hidden) resume(1200).catch(() => {});
    },
    target: () => { const s = settings(); return s.mute ? 0 : BASE * pct(s.music) * pct(s.volume); },
    level: () => (music.paused ? 0 : getV()),   // 現在實際的音量（檢查用）
  };

  /* 12-24 使用者「音樂不是從進網頁就開始播」「開始遊戲畫面是沒有聲音的」：
     一打開先試（常來玩的、加到主畫面的，有些瀏覽器會放行）。先問 Web Audio 能不能出聲，放行了才去抓歌；被擋就等第一次點擊或按鍵，這之前不下載。
     手機的 pointerdown 瀏覽器不算「點了」（手指放開才算），以前只聽這個，手機常要點第二下才有聲音 → 觸控改聽 pointerup／touchend／click */
  const sounding = () => !music.paused && (!AC || AC.state === 'running');
  const venueKnown = () => window.VBLobbyNew !== false || !!globalThis.PO_LOBBY_VENUE || document.readyState === 'complete';   // 舊大廳要先知道抽到哪個背景才知道放哪首
  let trying = false;
  function first() {
    if (started || window.__vbGated || document.hidden || target() <= 0 || !venueKnown()) return;   // __vbGated：手機還在「加到主畫面」教學頁；靜音或音量 0：不播也不下載
    if (sounding()) { started = true; fadeTo(target(), 250); return; }
    resume(250).then(() => { if (sounding()) started = true; }).catch(() => {}).then(paint);
  }
  function probe() {   // 沒人點的時候：確定能出聲才開始
    if (trying) { if (AC?.state === 'running') first(); return; }
    if (started || window.__vbGated || document.hidden || target() <= 0 || !venueKnown()) return;
    trying = true;
    const c = ctx(); if (!c) { first(); return; }
    if (c.state === 'running') first();
  }
  function woke() { if (AC.state === 'running') first(); paint(); }   // 聲音開關醒了：還沒播就播、喇叭圖示跟著換。每次開都要聽，靜音的人後來才打開聲音也一樣
  function gesture(e) {
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    if (e.target?.closest?.('#ts-sound')) return;   // 喇叭自己處理
    if (!started) first();
    else if (music.paused && target() > 0 && !document.hidden) { if (music.error) music.load(); resume(200).catch(() => {}); }   // 沒網路、來電打斷停掉的：再點一下接著播
    else if (AC && AC.state !== 'running') AC.resume().catch(() => {});   // 12-17：iPhone 切回來 Web Audio 會停住，點一下就恢復
  }
  for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, gesture, { capture: true, passive: true });

  // 開始畫面右上角的喇叭：現在有沒有聲音看圖就知道。沒聲音時點＝開始播（靜音的順便打開），有聲音時點＝靜音（跟設定的靜音同一個）
  let icon = null;
  function paint() {
    if (!icon) return;
    const on = sounding() && target() > 0;
    icon.classList.toggle('off', !on); icon.setAttribute('aria-label', on ? '關閉聲音' : '開啟聲音');
  }
  function mountIcon() {
    const box = document.getElementById('intro-content'); if (!box || icon) return;
    icon = document.createElement('button'); icon.type = 'button'; icon.id = 'ts-sound';
    icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="no" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
    icon.addEventListener('click', () => {
      const S = globalThis.VBSettings, v = settings();
      if (sounding() && target() > 0) { S?.update({ mute: true }); return; }
      if (target() <= 0) S?.update({ mute: false, volume: v.volume || 100, music: v.music || 100 });
      if (!started) first(); else if (AC && AC.state !== 'running') AC.resume().catch(() => {});
    });
    box.append(icon); paint();
  }
  for (const t of ['playing', 'pause']) music.addEventListener(t, paint);
  mountIcon(); probe();
  document.addEventListener('DOMContentLoaded', () => { mountIcon(); probe(); });
  addEventListener('load', probe);

  addEventListener('vb-settings-change', () => {
    paint();
    if (!started) { if (navigator.userActivation?.isActive === false) probe(); else first(); return; }   // 登入後帶回名字也會走到這裡，那不是玩家點的
    if (music.paused && target() > 0 && !document.hidden) resume(200).catch(() => {});
    else if (target() <= 0) fadeTo(0, 200, () => { if (target() <= 0) music.pause(); });   /* 關靜音：iPhone 音量調不動，淡完要真的暫停 */
    else fadeTo(target(), 200);
  });
  // 切到別的分頁就暫停，回來再接著播
  document.addEventListener('visibilitychange', () => {
    if (!started) { probe(); return; }
    if (document.hidden) music.pause();
    else if (target() > 0) resume(600).catch(() => {});
  });
  // 一按進房間、練習模式（開始載入下一頁）就淡出，不要等新頁面載完
  addEventListener('beforeunload', () => { if (started) fadeTo(0, 400); });
  addEventListener('pagehide', () => { clearInterval(fadeTimer); music.pause(); });
  // 從房間按「上一頁」回到大廳時（瀏覽器直接拿舊頁面出來），音樂接著播
  addEventListener('pageshow', e => { if (e.persisted && started && !document.hidden && target() > 0) resume(600).catch(() => {}); });
})();

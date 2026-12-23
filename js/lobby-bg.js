// 12-24 背景輪播影片：開始畫面和大廳共用同一層（進大廳時不會斷）。
//   五段隨機排、連續兩次打開不會同一段；先出現靜止圖，影片能播了再淡入；只下載輪到的那一段（sw.js 會存在裝置，第二次不重抓）。
//   省電模式、省流量、減少動態、自動播放被擋 → 只輪靜止圖。切到背景分頁、手機打開面板時停住。
//   換影片：assets/video/lobby/ 同檔名蓋過去、把下面的 VER 加 1（不加的話玩家會一直看到舊的）。
(() => {
  'use strict';
  if (window.VBLobbyNew === false) return;   // 舊大廳（正式站現在、?ui=old）照原本的開始畫面，不載影片
  const VER = 2, DIR = 'assets/video/lobby/', KEY = 'po.lobby.bg';
  // 12-24 使用者「錄好了先給我看」：影片他看過同意前先輪原本大廳的三張底圖。同意後把影片放進 DIR、VIDEO 改成 true
  const VIDEO = false;
  const CLIPS = !VIDEO ? [['arena', 'arena'], ['beach', 'beach'], ['snow', 'snow']] : [['hall3', 'arena'], ['hall1', 'arena'], ['beach1', 'beach'], ['snow3', 'snow'], ['beachtop', 'beach']];
  const de = document.documentElement, phone = de.classList.contains('m-touch') || matchMedia('(pointer: coarse)').matches;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
  const url = (n, x) => (VIDEO ? `${DIR}${n}${x}?v=${VER}` : `assets/img/lobby/plate-${n}${phone ? '-m' : ''}.jpg`);
  const root = document.createElement('div'); root.id = 'lb-bg'; root.setAttribute('aria-hidden', 'true');
  let last = ''; try { last = localStorage.getItem(KEY) || ''; } catch {}
  // 洗牌：第一段不要跟上次打開的一樣
  const order = CLIPS.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  if (order[0][0] === last) order.push(order.shift());
  let at = 0, layer = null, onlyStill = still || !VIDEO, ready = false, timer = 0;
  const holds = new Set();

  function make(clip) {   // 一段＝靜止圖＋（可以播的話）影片
    const el = document.createElement('div'); el.className = 'lb-l';
    el.style.backgroundImage = `url("${url(clip[0], '.webp')}")`;
    return { el, clip, video: null };
  }
  function show(next) {
    const old = layer; layer = next; if (!next.el.isConnected) root.append(next.el);
    de.dataset.bg = next.clip[1];
    try { localStorage.setItem(KEY, next.clip[0]); } catch {}
    requestAnimationFrame(() => requestAnimationFrame(() => next.el.classList.add('on')));
    if (old) setTimeout(() => { drop(old); }, 1300);
  }
  function drop(l) { if (l.video) { l.video.pause(); l.video.removeAttribute('src'); l.video.load(); l.video = null; } l.el.remove(); }
  function load(l) {   // 開始抓影片
    if (l.video || onlyStill) return;
    const v = l.video = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.preload = 'auto'; v.disablePictureInPicture = true;
    v.src = url(l.clip[0], phone || innerWidth * (devicePixelRatio || 1) < 1100 ? '-540.mp4' : '-720.mp4');
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    v.addEventListener('timeupdate', () => { if (l === layer && v.duration && v.duration - v.currentTime < 5) prepare(); if (l === layer && v.duration && v.duration - v.currentTime < .9) next(); });
    v.addEventListener('ended', () => { if (l === layer) next(); });
    v.addEventListener('error', () => { if (l.video === v) { v.remove(); l.video = null; if (l === layer) wait(); } });
    l.el.append(v);
  }
  function play(l) {
    if (!l?.video || holds.size) return;
    l.video.play()?.catch((e) => { if (e?.name !== 'NotAllowedError') return; onlyStill = true; if (l.video) { l.video.remove(); l.video = null; } wait(); });   // 省電模式不給自動播：改輪靜止圖
  }
  let coming = null;
  function prepare() { if (coming) return; at = (at + 1) % order.length; coming = make(order[at]); root.append(coming.el); load(coming); }
  function next() { if (holds.size) return; prepare(); const n = coming; coming = null; show(n); play(n); if (!n.video) wait(); }
  function wait() { clearTimeout(timer); timer = setTimeout(() => { if (holds.size) wait(); else if (!layer?.video) next(); }, 14000); }   // 靜止圖：14 秒換一張

  function hold(name, on) {
    const was = holds.size; if (on) holds.add(name); else holds.delete(name);
    if (!was && holds.size) layer?.video?.pause(); else if (was && !holds.size && ready) play(layer);
  }
  window.VBLobbyBg = { hold, get clip() { return layer?.clip[0]; } };

  function mount() {
    document.body.prepend(root); show(make(order[0]));
    document.addEventListener('visibilitychange', () => hold('hidden', document.hidden)); hold('hidden', document.hidden);
    addEventListener('pagehide', () => hold('leave', true)); addEventListener('pageshow', () => hold('leave', false));
    // 手機：面板打開就停住（手機一邊模糊一邊播影片會很燙）
    if (phone) new MutationObserver(() => hold('panel', !!document.querySelector('dialog[open]:not(#intro)'))).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    // 等畫面能按了才抓影片，不跟大廳搶網路
    const go = () => setTimeout(() => { ready = true; load(layer); play(layer); if (onlyStill) wait(); }, 300);
    if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();

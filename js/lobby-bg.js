// 12-24 背景輪播影片：開始畫面和大廳共用同一層（進大廳時不會斷）。
//   五段隨機排、連續兩次打開不會同一段；先出現靜止圖，影片能播了再淡入；只下載輪到的那一段（sw.js 會存在裝置，第二次不重抓）。
//   省電模式、省流量、減少動態、自動播放被擋 → 只輪靜止圖。切到背景分頁、手機打開面板時停住。
//   換影片：assets/video/lobby/ 同檔名蓋過去、把下面的 VER 加 1（不加的話玩家會一直看到舊的）。
(() => {
  'use strict';
  if (window.VBLobbyNew === false) return;   // 舊大廳（正式站現在、?ui=old）照原本的開始畫面，不載影片
  const VER = 4, DIR = 'assets/video/lobby/', KEY = 'po.lobby.bg';
  // 12-24 使用者看過五部影片後說「可以，放進大廳」。要退回原本大廳的三張底圖就改成 false
  const VIDEO = true;
  const CLIPS = !VIDEO ? [['arena', 'arena'], ['beach', 'beach'], ['snow', 'snow']] : [['hall3', 'arena'], ['hall1', 'arena'], ['beach1', 'beach'], ['snow3', 'snow'], ['beachtop', 'beach']];
  const de = document.documentElement, phone = de.classList.contains('m-touch') || matchMedia('(pointer: coarse)').matches;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData;
  // 12-24 使用者「手機的影片有點糊」「電腦也是一樣要清楚的喔」：都用 1920×1080。能播 HEVC 用 -1080（約 6 MB），不能播的電腦用 -1080a（H.264，約 9 MB），手機用 -720（約 5 MB）；
  //   有的裝置說能播、其實播不了：出錯就往下退一種，全部不行才放靜止圖。
  const hevc = (() => { try { return !!document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L120.B0"'); } catch { return false; } })();
  const KINDS = [hevc && '-1080', !phone && '-1080a', '-720'].filter(Boolean); let kind = 0;   // kind＝這台現在用哪一種（退過就一直用退到的）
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
    const k = Math.max(l.kind || 0, kind); l.kind = k; v.src = url(l.clip[0], KINDS[k] + '.mp4');
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    v.addEventListener('timeupdate', () => { if (l === layer && v.duration && v.duration - v.currentTime < 12) prepare(); if (l === layer && v.duration && v.duration - v.currentTime < .9) next(); });
    v.addEventListener('ended', () => { if (l === layer) next(); });
    v.addEventListener('error', () => fail(l, v));
    v.addEventListener('loadeddata', () => { if (!v.videoWidth) fail(l, v); });   // 只有聲音軌解得開、沒有畫面
    l.el.append(v);
  }
  function fail(l, v) {   // 這一種播不了：同一段換下一種再試
    if (l.video !== v) return; const net = v.error?.code === 2;   // 網路斷掉不算這台播不了
    v.remove(); l.video = null; l.kind = (l.kind || 0) + 1; if (!net) kind = Math.min(KINDS.length - 1, Math.max(kind, l.kind));
    if (l.kind < KINDS.length) { load(l); if (l === layer) play(l); } else if (l === layer) wait();
  }
  function play(l) {
    if (!l?.video || holds.size) return;
    const v = l.video; clearTimeout(l.t); l.t = setTimeout(() => { if (l.video === v && l === layer && !holds.size && !v.paused && v.readyState >= 3 && !v.currentTime) fail(l, v); }, 6000);   // 檔案到了卻一直不動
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

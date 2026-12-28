// 12-24 背景輪播影片：開始畫面和大廳共用同一層（進大廳時不會斷）。
//   三段隨機排（12-25 使用者「換掉五部」：換成新宣傳片切的三段；舊五部原檔在 volleygame\大廳影片\成品）、連續兩次打開不會同一段；先出現靜止圖，影片能播了再淡入；只下載輪到的那一段（sw.js 會存在裝置，第二次不重抓）。
//   省電模式、省流量、減少動態、自動播放被擋 → 只輪靜止圖。切到背景分頁、手機打開面板時停住。
//   換影片：assets/video/lobby/ 同檔名蓋過去、把下面的 VER 加 1（不加的話玩家會一直看到舊的）。
(() => {
  'use strict';
  // 12-28 使用者「按了之後……拖一下才轉進 loading 畫面」：以前按下去停在舊畫面，等球館那頁來了才變。
  //   進球館一律用 VBGo(網址)：馬上蓋上跟球館載入畫面一樣的底、音樂先收乾淨，畫出來了再換頁。重複按只算第一次
  let going = false;
  window.VBGo = (to) => {
    if (going) return; going = true;
    const c = document.createElement('div'); c.id = 'vb-go'; c.setAttribute('role', 'status'); c.textContent = '載入中…';
    c.style.cssText = 'position:fixed;inset:0;z-index:2147483600;margin:0;border:0;padding:0;width:auto;height:auto;max-width:none;max-height:none;background:#0B1424;color:#FFF4DF;display:grid;place-items:center;font:700 16px/1.5 "Noto Sans TC",sans-serif;letter-spacing:.08em';
    if ('popover' in c) c.popover = 'manual'; document.body.append(c); try { c.showPopover?.(); } catch { /* 開著視窗的舊手機：蓋不到視窗上面也沒關係 */ }
    window.VBBgm?.leave?.(); window.VBLobbyBg?.hold('leave', true);
    let done = false; const nav = () => { if (done) return; done = true; location.href = to; };
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(nav, 90))); setTimeout(nav, 400);   // 等蓋住的畫面真的畫出來、聲音淡完；分頁在背景時沒有畫面更新，0.4 秒也走
    setTimeout(() => { if (going) { going = false; c.remove(); } }, 20000);   // 20 秒還在這頁＝沒走成，讓他能再按
  };
  addEventListener('pageshow', (e) => { if (e.persisted) { going = false; document.getElementById('vb-go')?.remove(); } });   // 按上一頁回來
  if (window.VBLobbyNew === false) return;   // 舊大廳（正式站現在、?ui=old）照原本的開始畫面，不載影片
  const VER = 5, DIR = 'assets/video/lobby/', KEY = 'po.lobby.bg';
  // 12-24 使用者看過五部影片後說「可以，放進大廳」。要退回原本大廳的三張底圖就改成 false
  const VIDEO = true;
  const CLIPS = !VIDEO ? [['arena', 'arena'], ['beach', 'beach'], ['snow', 'snow']] : [['pick1', 'arena'], ['pick2', 'arena'], ['pick3', 'arena']];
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
    const k = Math.max(l.kind || 0, kind); l.kind = k; v.src = url(l.clip[0], KINDS[k] + '.mp4'); l.stored = false;
    if (window.caches) caches.match(v.src).then((r) => { if (r && l.video === v) l.stored = true; }).catch(() => {});   // 本來就存著的：播不了就真的播不了
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    v.addEventListener('timeupdate', () => { if (l === layer && v.duration && v.duration - v.currentTime < 12) prepare(); if (l === layer && v.duration && v.duration - v.currentTime < .9) next(); });
    v.addEventListener('ended', () => { if (l === layer) next(); });
    v.addEventListener('error', () => fail(l, v));
    v.addEventListener('loadeddata', () => { if (!v.videoWidth) fail(l, v); });   // 只有聲音軌解得開、沒有畫面
    l.el.append(v);
  }
  // iPhone、Mac 的 Safari 對邊下載邊播很挑：播不了先等它存好，同一種再試一次；試過還是不行才換下一種
  const apple = /AppleWebKit/.test(navigator.userAgent) && !/Chrome\/|Android/.test(navigator.userAgent);
  async function again(l, v) {
    l.retried = true; const src = v.currentSrc || v.src; v.remove(); l.video = null;
    for (let i = 0; i < 40 && l.el.isConnected; i++) { if (await caches.match(src).catch(() => null)) break; await new Promise((r) => setTimeout(r, 500)); }
    if (!l.el.isConnected || l.video) return; load(l); if (l === layer) play(l);
  }
  function fail(l, v) {   // 這一種播不了：同一段換下一種再試
    if (l.video !== v) return; const net = v.error?.code === 2;   // 網路斷掉不算這台播不了
    if (apple && !l.retried && !l.stored && navigator.serviceWorker?.controller && window.caches) { again(l, v); return; }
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
  // 12-27 使用者「先改這個」：手機離開大廳（進球館）時把影片真的放掉，不只暫停——iPhone 進球館頭幾秒常整頁關掉，可能是大廳的記憶體還沒還。底下的靜止圖留著；按上一頁回來再載同一段
  function free() {
    if (coming) { drop(coming); coming = null; at = (at + order.length - 1) % order.length; }
    if (layer) { clearTimeout(layer.t); layer.back = !!layer.video; layer.video = null; }   // 先清掉：放掉時跳的錯不算「這台播不了」
    for (const v of root.querySelectorAll('video')) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
  }
  window.VBLobbyBg = { hold, get clip() { return layer?.clip[0]; } };

  function mount() {
    document.body.prepend(root); show(make(order[0]));
    document.addEventListener('visibilitychange', () => hold('hidden', document.hidden)); hold('hidden', document.hidden);
    addEventListener('pagehide', () => { hold('leave', true); if (phone) free(); }); addEventListener('pageshow', () => { if (layer.back) { layer.back = false; load(layer); } hold('leave', false); });
    // 手機：面板打開就停住（手機一邊模糊一邊播影片會很燙）
    if (phone) new MutationObserver(() => hold('panel', !!document.querySelector('dialog[open]:not(#intro)'))).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    // 程式都到了就抓影片，不等圖片（12-24 使用者「影片好像沒有一進去就開始播欸都等很久」）。第一次來還沒有存檔程式（sw.js）：等整頁好、它接手後再抓，才會存起來、不用再下載一次
    const go = () => { ready = true; load(layer); play(layer); if (onlyStill) wait(); };
    if (document.readyState === 'complete') go(); else if (navigator.serviceWorker?.controller) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go(); } else addEventListener('load', () => setTimeout(go, 300), { once: true });
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();

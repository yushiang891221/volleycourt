// 12-24 訪客模式：大廳按「快速 2 對 2」、結算按「再打一場」後的等待畫面（倒數、跟電腦打、返回）。連線和規則在 js/guest-queue.js，樣式在 css/guest-wait.css，這裡只管畫面和換頁。
//   用法：import('./guest-wait.js').then((m) => m.guestQuick())。重複按沒關係，同時只會有一個。
//   第一場（還沒打完體驗場）不配對，直接去體驗場，那場有教學。
//   12-24 傍晚使用者「都先只跟電腦好了」：GUEST_MATCH 關著，兩個按鈕都直接跟電腦打，不連台北、不開等待畫面。
//   使用者說要開訪客配對時，只要把它改成 true（台北的 guest.json 也要是 on）。
import { startGuestQueue, GUEST_WAIT } from './guest-queue.js';
import { guestName, TRIAL_URL } from './guest.js';
import { trialDone } from './guest-trial.js';

export const GUEST_MATCH = false;

// 樣式到了才讓人叫 guestQuick（不然會先閃一下沒排版的字）；一秒半還沒到就先開
if (GUEST_MATCH && !document.getElementById('guest-wait-css')) {
  const l = document.createElement('link'); l.id = 'guest-wait-css'; l.rel = 'stylesheet'; l.href = 'css/guest-wait.css?v=1224a';
  const got = new Promise((r) => { l.onload = l.onerror = r; setTimeout(r, 1500); }); document.head.append(l); await got;
}

let dlg = null, q = null, leaving = false;
const go = (url) => { leaving = true; if (window.VBGo) VBGo(url); else location.href = url; };

export function guestQuick({ start = startGuestQueue, leave = go } = {}) {
  if (dlg || leaving) return;
  if (!GUEST_MATCH || !trialDone()) { leave(TRIAL_URL); return; }
  const d = dlg = document.createElement('dialog'); d.id = 'guest-wait'; d.setAttribute('aria-labelledby', 'gw-t');
  d.innerHTML = '<p class="gw-t" id="gw-t" role="status" tabindex="-1" autofocus>正在找別的訪客</p><p class="gw-me"></p><p class="gw-n"></p><div class="gw-bar"><i></i></div><div class="gw-b"><button type="button" class="back">返回</button><button type="button" class="go">跟電腦打</button></div>';
  const $ = (s) => d.querySelector(s), num = $('.gw-n'), bar = $('.gw-bar i');
  const left = (n) => { const v = Math.max(0, Math.min(GUEST_WAIT, Number.isFinite(n) ? n : 0)); num.textContent = v; bar.style.transform = `scaleX(${v / GUEST_WAIT})`; };
  const enter = (text, url) => { d.classList.add('in'); $('.gw-t').textContent = text; num.textContent = 'GO'; leave(url); };
  $('.gw-me').textContent = guestName(); left(GUEST_WAIT);
  $('.back').onclick = () => d.close(); $('.go').onclick = () => q?.playBots();
  d.addEventListener('cancel', (e) => { if (d.classList.contains('in')) e.preventDefault(); });   // Esc＝返回；已經在進場就不能取消
  d.addEventListener('close', () => { q?.cancel(); q = null; if (dlg === d) dlg = null; d.remove(); });
  document.body.append(d); d.showModal();
  q = start({
    name: guestName(),
    onState: (s) => { if (s.name) $('.gw-me').textContent = s.name; left(s.left); },   // 號碼跟別人重複時伺服器會換一個
    onFound: (url) => enter('找到了，進場中', url),
    onBots: () => enter('跟電腦打，進場中', TRIAL_URL),
  });
}
// 從比賽按上一頁回來（整頁從記憶裡還原）：收掉舊的畫面，可以再按
addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; dlg?.close(); } });

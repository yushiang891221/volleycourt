// 12-24 訪客模式：大廳按「快速 2 對 2」後的等待畫面（倒數、跟電腦打、返回）。連線和規則在 js/guest-queue.js，這裡只管畫面和換頁。
//   用法：import('./guest-wait.js').then((m) => m.guestQuick())。重複按沒關係，同時只會有一個。
//   第一場（還沒打完體驗場）不配對，直接去體驗場，那場有教學。
import { startGuestQueue, GUEST_WAIT } from './guest-queue.js';
import { guestName, TRIAL_URL } from './guest.js';
import { trialDone } from './guest-trial.js';

const CSS = `
#guest-wait { box-sizing: border-box !important; position: fixed !important; inset: 0 !important; margin: auto !important; width: 430px !important; min-width: 0 !important; max-width: 94vw !important; height: max-content !important; min-height: 0 !important; padding: 26px 30px 28px !important; border: 0 !important; border-radius: 9px !important; overflow: hidden !important;
  background: rgba(10,20,40,.95) !important; color: #FFF4DF !important; box-shadow: 0 14px 44px rgba(0,0,0,.55) !important; font: 900 17px/1.3 'Noto Sans TC', system-ui, sans-serif !important; text-align: center !important; }
#guest-wait::before, #guest-wait::after { content: none !important; }
#guest-wait::backdrop { background: rgba(6,12,26,.55) !important; }
#guest-wait .gw-t { margin: 0; font-size: 24px; } #guest-wait .gw-me { margin: 4px 0 0; color: #C9D3E6; font-size: 16px; font-weight: 700; }
#guest-wait .gw-n { margin: 14px 0 12px; font: 400 92px/1 Anton, sans-serif; color: #FFB81C; font-variant-numeric: tabular-nums; }
#guest-wait .gw-bar { height: 6px; margin: 0 0 22px; border-radius: 3px; background: rgba(255,244,223,.18); overflow: hidden; } #guest-wait .gw-bar i { display: block; height: 100%; background: #FFB81C; transform-origin: 0 50%; transition: transform 1s linear; }
#guest-wait .gw-b { display: flex; gap: 12px; }
#guest-wait button { all: unset; box-sizing: border-box; flex: 1; height: 52px; font: 900 19px/52px 'Noto Sans TC', system-ui, sans-serif; text-align: center; white-space: nowrap; cursor: pointer; background: rgba(255,244,223,.22); color: #FFF4DF; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
#guest-wait button.go { flex: 1.5; background: #FFB81C; color: #101723; } #guest-wait button:hover { filter: brightness(1.1); } #guest-wait button:focus-visible { text-decoration: underline; text-underline-offset: 5px; }
#guest-wait.in .gw-b, #guest-wait.in .gw-bar { visibility: hidden; }
`;
let dlg = null, q = null, leaving = false;
const go = (url) => { leaving = true; location.href = url; };

export function guestQuick({ start = startGuestQueue, leave = go } = {}) {
  if (dlg || leaving) return;
  if (!trialDone()) { leave(TRIAL_URL); return; }
  if (!document.getElementById('guest-wait-css')) { const st = document.createElement('style'); st.id = 'guest-wait-css'; st.textContent = CSS; document.head.append(st); }
  const d = dlg = document.createElement('dialog'); d.id = 'guest-wait'; d.setAttribute('aria-labelledby', 'gw-t');
  d.innerHTML = '<p class="gw-t" id="gw-t" role="status">正在找別的訪客</p><p class="gw-me"></p><p class="gw-n"></p><div class="gw-bar"><i></i></div><div class="gw-b"><button type="button" class="back">返回</button><button type="button" class="go">跟電腦打</button></div>';
  const $ = (s) => d.querySelector(s), num = $('.gw-n'), bar = $('.gw-bar i');
  const left = (n) => { const v = Math.max(0, Math.min(GUEST_WAIT, Number.isFinite(n) ? n : 0)); num.textContent = v; bar.style.transform = `scaleX(${v / GUEST_WAIT})`; };
  const enter = (text, url) => { d.classList.add('in'); $('.gw-t').textContent = text; num.textContent = 'GO'; leave(url); };
  $('.gw-me').textContent = guestName(); left(GUEST_WAIT);
  $('.back').onclick = () => d.close(); $('.go').onclick = () => q?.playBots();
  d.addEventListener('cancel', (e) => { if (d.classList.contains('in')) e.preventDefault(); });   // Esc＝返回；已經在進場就不能取消
  d.addEventListener('close', () => { q?.cancel(); q = null; if (dlg === d) dlg = null; d.remove(); });
  document.body.append(d); d.showModal(); $('.go').focus({ preventScroll: true });
  q = start({
    name: guestName(),
    onState: (s) => { if (s.name) $('.gw-me').textContent = s.name; left(s.left); },   // 號碼跟別人重複時伺服器會換一個
    onFound: (url) => enter('找到了，進場中', url),
    onBots: () => enter('跟電腦打，進場中', TRIAL_URL),
  });
}
// 從比賽按上一頁回來（整頁從記憶裡還原）：收掉舊的畫面，可以再按
addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; dlg?.close(); } });

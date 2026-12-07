// 12-07 遊玩時數：上線就算（大廳、練習、比賽都算）。登入後每 60 秒呼叫一次 online_ping（supabase/037），
// 秒數由資料庫用「距離上次回報多久」算；分頁在背景時不回報（隔太久資料庫會把那段空檔當成下線，不算）。
const EVERY = 120000;   // 12-07 省資料庫流量：60 → 120 秒（資料庫隔 150 秒內都算連續上線，時數不會少）
let timer = null, busy = false;
async function ping() {
  if (busy || document.visibilityState !== 'visible') return;
  busy = true;
  try {
    const { getAccountService, authMode } = await import('./auth.js');
    if (authMode() !== 'account') return;
    const s = await getAccountService(); if (!s || !(await s.signedIn()) || !s.onlinePing) return;
    const total = await s.onlinePing();
    if (Number.isFinite(Number(total))) dispatchEvent(new CustomEvent('vb-online-time', { detail: Number(total) }));
  } catch { /* 沒登入、離線、還沒執行 037：都不影響遊戲 */ } finally { busy = false; }
}
export function startOnlineTime() {
  if (timer) return;
  ping(); timer = setInterval(ping, EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
}
export function formatOnline(sec) { const h = (Number(sec) || 0) / 3600; return h < 10 ? h.toFixed(1) : String(Math.floor(h)); }

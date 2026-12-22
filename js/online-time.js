// 12-07 遊玩時數：上線就算（大廳、練習、比賽都算）。登入後每 60 秒呼叫一次 online_ping（supabase/037），
// 秒數由資料庫用「距離上次回報多久」算；分頁在背景時不回報（隔太久資料庫會把那段空檔當成下線，不算）。
const EVERY = 120000;   // 12-07 省資料庫流量：60 → 120 秒（資料庫隔 150 秒內都算連續上線，時數不會少）
// 12-22 再省（使用者「1要做」）：資料庫執行過 supabase/073（隔 210 秒內都算連續）時心跳會帶 w，才改成每 3 分鐘；
//   073 還沒執行就照舊每 2 分鐘，不然每次都隔超過 150 秒、遊玩時數完全不會加。一天約少 3,000 次 heartbeat。
const EVERY_LONG = 180000, TICK = 15000;   // 每 15 秒看一次：實際間隔 175～190 秒，加網路延遲也不會超過 210
const W = 'vb.beat.w';
const every = () => { try { return Number(sessionStorage.getItem(W)) >= 200 ? EVERY_LONG : EVERY; } catch { return EVERY; } };
let timer = null, busy = false, lastAt = 0;
// 12-16 省 Supabase 流量（使用者「三招都做」）：合併心跳 heartbeat（supabase/050）一次做完遊玩時數、最後上線＋今天裝置、同帳號檢查、好友紅點，
//   以前這四件事各自每 2～5 分鐘打一次。結果用事件發出去：vb-online-time（時數）、vb-beat（{ s: 現在登記的裝置代碼, b: 好友紅點 }）；
//   session-guard、friends、last-seen 看到 beatOn() 就不自己查。還沒執行 050：記 '0'，這個分頁都用舊的 online_ping，其他照舊各自查。
const BEAT = 'vb.beat';
export const beatOn = () => { try { return sessionStorage.getItem(BEAT) === '1'; } catch { return false; } };
const setBeat = (v) => { try { sessionStorage.setItem(BEAT, v); } catch { /* 不能存：每次都先試 */ } };
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const DEV = !coarse ? 'pc' : Math.min(screen.width, screen.height) >= 700 ? 'pad' : 'phone';   // 跟 last-seen.js 同一種分法
async function ping() {
  if (busy || document.visibilityState !== 'visible' || Date.now() - lastAt < 20000) return;   // 一直切分頁：20 秒內不重複
  busy = true;
  try {
    const { getAccountService, authMode } = await import('./auth.js');
    if (authMode() !== 'account') return;
    const s = await getAccountService(); if (!s || !(await s.signedIn()) || !s.onlinePing) return;
    let mode = null; try { mode = sessionStorage.getItem(BEAT); } catch { /* 沒有就試 */ }
    if (mode !== '0' && s.rpc) {
      try {
        const r = await s.rpc('heartbeat', { p_dev: DEV }); lastAt = Date.now(); setBeat('1');
        try { sessionStorage.setItem(W, String(Number(r?.w) || 0)); } catch { /* 不能存：照舊每 2 分鐘 */ }
        if (Number.isFinite(Number(r?.t))) dispatchEvent(new CustomEvent('vb-online-time', { detail: Number(r.t) }));
        try { if (r?.b) sessionStorage.setItem('vb.c.badge', JSON.stringify(r.b)); } catch { /* 不能存就算了 */ }   // 好友紅點：換頁後 friends.js 先拿這個顯示（事件可能比它早到）
        dispatchEvent(new CustomEvent('vb-beat', { detail: { s: r?.s || null, b: r?.b || null } }));
        return;
      } catch (e) { if (/還沒開通/.test(e?.message || '')) setBeat('0'); else return; }   // 找不到函式（050 還沒執行）才換舊的；網路斷了等下一次
    }
    const total = await s.onlinePing(); lastAt = Date.now();
    if (Number.isFinite(Number(total))) dispatchEvent(new CustomEvent('vb-online-time', { detail: Number(total) }));
  } catch { /* 沒登入、離線、還沒執行 037：都不影響遊戲 */ } finally { busy = false; }
}
export function startOnlineTime() {
  if (timer) return;
  ping(); timer = setInterval(() => { if (Date.now() - lastAt >= every() - 5000) ping(); }, TICK);   // 每 15 秒看一次時間到了沒（只在本機看，不連線）
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
}
export function formatOnline(sec) { const h = (Number(sec) || 0) / 3600; return h < 10 ? h.toFixed(1) : String(Math.floor(h)); }

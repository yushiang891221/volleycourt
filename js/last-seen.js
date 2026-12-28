import { getAccountService } from './auth.js';
const beatOn = () => { try { return sessionStorage.getItem('vb.beat') === '1'; } catch { return false; } };   // 12-16 合併心跳（js/online-time.js、supabase/050）可用：記號在這個分頁；不 import 那個檔，免得開著的舊分頁新舊程式對不上
// 12-28 剛進大廳：第一次心跳馬上會帶回同樣的東西，等它（最多 8 秒）；沒有心跳可用才自己查
const waitBeat = () => new Promise((ok) => { try { if (sessionStorage.getItem('vb.beat')) return ok(); } catch { return ok(); } const t = setTimeout(ok, 8000); addEventListener('vb-beat', () => { clearTimeout(t); ok(); }, { once: true }); });

// 12-11 留存統計：順便記今天用什麼裝置（跟錯誤紀錄同一種分法：手機／平板／電腦），supabase/045 touch_seen_dev。
//   045 還沒執行時改用舊的 touch_seen，之後這一頁都用舊的（不會每次都失敗再重試）；網路斷掉這次就跳過。
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const DEV = !coarse ? 'pc' : Math.min(screen.width, screen.height) >= 700 ? 'pad' : 'phone';
let timer = null, oldFn = false;
export function startLastSeen() {
  if (timer !== null) return;
  const touch = async () => {
    if (document.hidden || beatOn()) return;   // 12-07 省資料庫流量：分頁在背景不回報
    try {
      const service = await getAccountService();
      if (!service || !await service.signedIn()) return;
      if (!oldFn) {
        try { await service.rpc('touch_seen_dev', { p_dev: DEV }); return; } catch (e) { if (!/還沒開通/.test(e.message)) return; oldFn = true; }   // 找不到函式（PGRST202）才換舊的
      }
      await service.rpc('touch_seen');
    } catch { /* 尚未執行 013 或網路中斷，不影響頁面。 */ }
  };
  waitBeat().then(touch);
  timer = setInterval(touch, 5 * 60 * 1000);
}

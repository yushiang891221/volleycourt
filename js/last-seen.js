import { getAccountService } from './auth.js';

let timer = null;
export function startLastSeen() {
  if (timer !== null) return;
  const touch = async () => {
    if (document.hidden) return;   // 12-07 省資料庫流量：分頁在背景不回報
    try {
      const service = await getAccountService();
      if (service && await service.signedIn()) await service.rpc('touch_seen');
    } catch { /* 尚未執行 013 或網路中斷，不影響頁面。 */ }
  };
  touch();
  timer = setInterval(touch, 5 * 60 * 1000);
}

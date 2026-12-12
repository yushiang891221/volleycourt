// 12-12 使用者：監控頁「線上人數 10、線上玩家 4」對不上。台北實查有連線 10 分鐘、24 分鐘完全沒動靜還算在線：
//   手機切走、網路斷掉時沒有收到關閉通知，系統要兩小時才會發現。那些人會一直留在名單上，也會讓房間不關、拖住「沒人比賽才更新」。
// 伺服器每 30 秒送一個 WebSocket 內建的 ping（瀏覽器自己會回，分頁在背景也會回，網頁不用改）；連續 2 分鐘都沒回才切掉，之後照平常斷線的流程走。
export function keepAlive(wss, { every = 30000, dead = 120000, log = console.log } = {}) {
  const timer = setInterval(() => {
    const now = Date.now(); let cut = 0;
    for (const ws of wss.clients) {
      if (ws.readyState !== 1) continue;
      if (!ws.aliveAt) { ws.aliveAt = now; ws.on('pong', () => { ws.aliveAt = Date.now(); }); }
      if (now - ws.aliveAt > dead) { cut++; ws.terminate(); continue; }
      try { ws.ping(); } catch { /* 正在關，下一輪就不在名單了 */ }
    }
    if (cut) log('[連線] 清掉沒有回應的連線', cut);
  }, every);
  timer.unref?.();
  return () => clearInterval(timer);
}

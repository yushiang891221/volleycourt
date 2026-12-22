// 12-21 使用者「已經在比賽裡面了 但有一個沒來現在大家都在那邊等」：盃賽比賽房最多等 10 分鐘，主辦（或測試帳號）可以按「不等了，直接開打」
//   誰看得到按鈕：在大廳盃賽面板看過這場、自己是主辦或測試員（js/cup.js 記在 sessionStorage vb.cup.run）；真的能不能按由台北伺服器查資料庫（cup_can_run）
//   按兩次才送（第一次變「再按一次」）；伺服器回：
//     {}      → 大家不用再等，沒到的位子電腦補，馬上開選位（07-net.js 的 cupWaitUntil 收到就當時間到了）
//     { ff }  → 有真人的隊一個都沒來：不開打，15 秒內判那隊棄賽（server/shared/cup.mjs）
//     { no }  → 不是主辦（1）、或查不到（2）
const CUPGO = { el: null, armed: 0, sent: 0, done: false, ff: '' };
function cupCanRun(id) {
  try { return JSON.parse(sessionStorage.getItem('vb.cup.run') || '[]').includes(Number(id)); } catch (_) { return false; }
}
function cupGoBtn(show) {
  if (typeof document === 'undefined') return;
  if (!show || CUPGO.done) { if (CUPGO.el) { CUPGO.el.remove(); CUPGO.el = null; } return; }
  if (CUPGO.el) { cupGoPlace(CUPGO.el); return; }
  const b = document.createElement('button'); b.type = 'button'; b.id = 'cup-go'; b.textContent = '不等了，直接開打';
  b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:100001;min-height:42px;padding:0 20px;'
    + 'border:2px solid #101723;border-radius:8px;background:#FFB81C;color:#101723;font:900 15px system-ui,sans-serif;cursor:pointer;pointer-events:auto;box-shadow:0 3px 0 #101723';
  for (const t of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) b.addEventListener(t, (e) => e.stopPropagation());   // 不要被當成點畫面（鎖滑鼠、發球）
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - CUPGO.armed > 4000) {   // 第一次：先確認（沒到的位子會由電腦補）
      CUPGO.armed = now; b.textContent = '再按一次：沒到的位子電腦補';
      setTimeout(() => { if (CUPGO.el === b && Date.now() - CUPGO.armed >= 4000) b.textContent = '不等了，直接開打'; }, 4100);
      return;
    }
    CUPGO.armed = 0;
    if (now - CUPGO.sent < 5000) return;
    CUPGO.sent = now; b.textContent = '確認中…';
    NET.tx?.publish?.('cup-go', {});
  });
  document.body.append(b); CUPGO.el = b; cupGoPlace(b);
}
// 還在進場畫面（#game-loading 蓋全畫面，大家等人時多半停在這裡）：放在中間「盃名・輪名」那條下面；進場畫面收了就放上方
function cupGoPlace(b) {
  const gl = document.getElementById('game-loading'), on = !!gl && getComputedStyle(gl).display !== 'none' && gl.style.opacity !== '0';
  b.style.top = on ? 'calc(50% + 40px)' : 'calc(env(safe-area-inset-top, 0px) + 104px)';
}
function cupGoMsg(d) {
  if (d && d.no) {
    toast(d.no === 1 ? '只有這場的主辦可以這樣做' : '現在連不上，等一下再按', 3500);
    if (CUPGO.el) CUPGO.el.textContent = '不等了，直接開打';
    if (d.no === 1) { CUPGO.done = true; cupGoBtn(false); }
    return;
  }
  CUPGO.done = true; cupGoBtn(false);
  if (d && d.ff) { const why = CUPGO.ff = `${d.ffn ? String(d.ffn).slice(0, 26) : String(d.ff).slice(0, 12) + ' 隊'}一個都沒來，馬上判棄賽`;   /* ffn：隊名（12-22 球隊賽），舊伺服器只有代號 */ NET.cupWaitTxt = why; netStatus(why, 'warn'); toast(why, 5000); return; }
  NET.cupGo = 1;
  toast('主辦說不等了：沒到的位子電腦補，馬上選位', 4000);
}

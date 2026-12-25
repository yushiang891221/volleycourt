// 12-21 使用者「已經在比賽裡面了 但有一個沒來現在大家都在那邊等」：盃賽比賽房最多等 10 分鐘，主辦（或測試帳號）可以按「不等了，直接開打」
//   誰看得到按鈕：在大廳盃賽面板看過這場、自己是主辦或測試員（js/cup.js 記在 sessionStorage vb.cup.run）；真的能不能按由台北伺服器查資料庫（cup_can_run）
//   按兩次才送（第一次變「再按一次」）；伺服器回：
//     {}      → 大家不用再等，沒到的位子電腦補，馬上開選位（07-net.js 的 cupWaitUntil 收到就當時間到了）
//     { ff }  → 主辦判沒來的隊棄賽（server/shared/cup.mjs 馬上判）
//     { no }  → 不是主辦（1）、查不到（2）、不能判棄賽（3：沒來的隊剛剛有人進來了）、房間裡沒有球員（4：沒人能開賽）
// 12-25 使用者「讓主辦處理 讓主辦決定」：有一隊整隊沒來時多一顆「判沒來的隊棄賽」；「直接開打」＝整隊也由電腦補
const CUPGO = { el: null, b: [], armed: 0, op: 0, sent: 0, done: false, ff: '' };
const CUPGO_TXT = [['不等了，直接開打', '再按一次：沒到的位子電腦補'], ['判沒來的隊棄賽', '再按一次：判棄賽']];
function cupCanRun(id) {
  try { return JSON.parse(sessionStorage.getItem('vb.cup.run') || '[]').includes(Number(id)); } catch (_) { return false; }
}
function cupGoBtn(show, ff) {
  if (typeof document === 'undefined') return;
  if (!show || CUPGO.done) { if (CUPGO.el) { CUPGO.el.remove(); CUPGO.el = null; } return; }
  if (CUPGO.el) { CUPGO.b[1].hidden = !ff; cupGoPlace(CUPGO.el); return; }
  const box = document.createElement('div'); box.id = 'cup-go-box';
  box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);z-index:100001;display:flex;gap:10px;justify-content:center;width:max-content;max-width:96vw;pointer-events:none';
  CUPGO.b = CUPGO_TXT.map(([txt, sure], k) => {
    const b = document.createElement('button'); b.type = 'button'; b.id = k ? 'cup-go-ff' : 'cup-go'; b.textContent = txt; b.hidden = !!k && !ff;
    b.style.cssText = `min-height:42px;padding:0 20px;border:2px solid #101723;border-radius:8px;background:${k ? '#FFF4DF' : '#FFB81C'};color:#101723;font:900 15px system-ui,sans-serif;cursor:pointer;pointer-events:auto;box-shadow:0 3px 0 #101723`;
    for (const t of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) b.addEventListener(t, (e) => e.stopPropagation());   // 不要被當成點畫面（鎖滑鼠、發球）
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = Date.now();
      if (CUPGO.op !== k || now - CUPGO.armed > 4000) {   // 第一次：先確認
        CUPGO.op = k; CUPGO.armed = now; cupGoText(); b.textContent = sure;
        setTimeout(() => { if (Date.now() - CUPGO.armed >= 4000) cupGoText(); }, 4100);
        return;
      }
      CUPGO.armed = 0;
      if (now - CUPGO.sent < 5000) return;
      CUPGO.sent = now; b.textContent = '確認中…';
      NET.tx?.publish?.('cup-go', k ? { ff: 1 } : {});
    });
    box.append(b); return b;
  });
  document.body.append(box); CUPGO.el = box; cupGoPlace(box);
}
function cupGoText() { CUPGO.b.forEach((b, k) => { b.textContent = CUPGO_TXT[k][0]; }); }
// 還在進場畫面（#game-loading 蓋全畫面，大家等人時多半停在這裡）：放在中間「盃名・輪名」那條下面；進場畫面收了就放上方
function cupGoPlace(b) {
  const gl = document.getElementById('game-loading'), on = !!gl && getComputedStyle(gl).display !== 'none' && gl.style.opacity !== '0';
  b.style.top = on ? 'calc(50% + 40px)' : 'calc(env(safe-area-inset-top, 0px) + 104px)';
}
function cupGoMsg(d) {
  if (d && d.no) {
    toast(d.no === 1 ? '只有這場的主辦可以這樣做' : d.no === 3 ? '現在不能判棄賽' : d.no === 4 ? '房間裡還沒有球員' : '現在連不上，等一下再按', 3500);
    cupGoText();
    if (d.no === 1) { CUPGO.done = true; cupGoBtn(false); }
    return;
  }
  if (d && d.fresh) {   // 打到一半人都走光、伺服器當作沒開打：這頁要是沒重新整理（切去別的 App、斷網後自動連回），舊的那場還開著 → 當下就停掉，不然以為還在打、主辦再按開打也沒反應
    if (VM.on) vmStop(true);
    NET.srvStalled = false; NET.cupGo = 0; NET.cupWaitTxt = ''; CUPGO.done = false; CUPGO.ff = ''; CUPGO.sent = 0;
    NET.cupFresh = 1; return;   // 07-net.js 不再當成「打過了」
  }
  CUPGO.done = true; cupGoBtn(false);
  if (d && d.ff) { const why = CUPGO.ff = `${d.ffn ? String(d.ffn).slice(0, 26) : String(d.ff).slice(0, 12) + ' 隊'}沒來，主辦判棄賽`;   /* ffn：隊名（12-22 球隊賽），舊伺服器只有代號 */ NET.cupWaitTxt = why; netStatus(why, 'warn'); toast(why, 5000); return; }
  NET.cupGo = 1;
  toast('主辦說不等了：沒到的位子電腦補，馬上選位', 4000);
}

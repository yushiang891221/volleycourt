// 12-24 使用者（管理網頁「積分賽切到別的視窗，先讓電腦代打？」）：「要代打」
//   以前切到別的分頁，連線還活著、網頁照樣回報收到畫格，伺服器不知道人不在，角色就站著不動。
//   → 人不在的時候不回報（match-frame-ack）：伺服器照斷線那套，5 秒後電腦代打（host.mjs SUB_MS）；5 秒內回來等於沒事
//   → 回來馬上要回自己的位置；人還沒回來之前不要（room-match-sync），不然會換來換去
// 不在＝分頁藏起來；電腦再加「視窗失去焦點」（鍵盤滑鼠都不會進遊戲）。手機不看焦點。盃賽不做（有替補那一套）
const AWAY = { back: -1e9, el: null, timer: 0 };
function vmAway() {
  if (!netRanked() || CUP_WATCH || /[?&]cup=\d+/.test(location.search)) return false;
  return document.hidden || (!coarse() && !document.hasFocus());
}
// 送訊息的出口（07-net.js cfTransport）先問：這一則現在不要送？
function vmAwayMute(t) { return (t === 'match-frame-ack' || (t === 'room-match-sync' && VM.subMe)) && vmAway(); }
// 剛切回來要回位置：不是網頁卡住，不用等伺服器的「換回冷卻」（5～30 秒）
function vmAwayFresh() { return !!VM.subMe && performance.now() - AWAY.back < 10000; }
function vmAwayNote() {   // 電腦在幫你打的時候，畫面中間留一句
  const show = !!VM.subMe && (vmAway() || performance.now() - AWAY.back < 4000);
  if (!AWAY.el) { if (!show) return; AWAY.el = document.createElement('div'); AWAY.el.id = 'away-note'; AWAY.el.setAttribute('role', 'status'); ($('stage') || document.body).append(AWAY.el); }
  if (show) AWAY.el.textContent = vmAway() ? '電腦先幫你打，點一下換你' : '換你了';
  AWAY.el.hidden = !show; clearTimeout(AWAY.timer); if (show) AWAY.timer = setTimeout(vmAwayNote, 500);
}
if (netRanked()) {
  const back = () => setTimeout(() => { if (vmAway()) return; AWAY.back = performance.now(); if (VM.subMe) { VM.backAsk = 0; vmAskBack(); vmAwayNote(); } }, 0);
  addEventListener('focus', back); document.addEventListener('visibilitychange', () => { if (!document.hidden) back(); });
}

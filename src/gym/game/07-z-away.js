// 12-24 使用者（管理網頁「積分賽切到別的視窗，先讓電腦代打？」）：「要代打」
//   以前切到別的分頁，連線還活著、網頁照樣回報收到畫格，伺服器不知道人不在，角色就站著不動。
//   → 人不在的時候，回報（match-frame-ack）改送「我離開了」{ away }：伺服器照斷線那套，5 秒後電腦代打（host.mjs SUB_MS）；5 秒內回來等於沒事
//     （12-24 晚以前是完全不送，伺服器紀錄分不出「切走」和「真的卡住」；舊伺服器收到 { away } 當成沒回報，一樣會代打）
//   → 回來馬上要回自己的位置；人還沒回來之前不要（room-match-sync），不然會換來換去
// 不在＝分頁藏起來；電腦再加「視窗失去焦點」（鍵盤滑鼠都不會進遊戲）。手機不看焦點。盃賽不做（有替補那一套）
// 瀏覽器說沒焦點也可能是錯的：失去焦點之後還按得到鍵、點得到畫面，或滑鼠還鎖在遊戲裡 → 人明明在玩，不算離開（live）
const AWAY = { live: false, from: 0, tok: -1e9, back: -1e9, el: null, timer: 0 };   // from＝什麼時候離開的；tok＝剛回來、可以馬上換回一次
const vmAwayOn = () => netRanked() && !CUP_WATCH && !/[?&]cup=\d+/.test(location.search);
function vmAwayWhy() {   // ''＝人在；'hid'＝頁面藏起來；'blur'＝點到別的視窗
  if (!vmAwayOn()) return '';
  const why = document.hidden ? 'hid' : !coarse() && !document.hasFocus() && !AWAY.live && !document.pointerLockElement ? 'blur' : '';   // 用 hasFocus 看，不看 blur：點到頁面裡的小框架不算離開
  if (why && !AWAY.from) AWAY.from = performance.now();
  return why;
}
function vmAway() { return !!vmAwayWhy(); }
// 送訊息的出口（07-net.js cfTransport）先問：這一則現在不要送？（被代打、人還沒回來：不要回位置）
function vmAwayMute(t) { return t === 'room-match-sync' && !!VM.subMe && vmAway(); }
// 回報畫格：人不在就改成「我離開了」；w＝這一版網頁會說自己離開（伺服器才知道沒說的就是真的沒回應）
function vmAwayAck(d) { if (!vmAwayOn()) return d; const away = vmAwayWhy(); return away ? { away } : { ...d, w: 1 }; }
function vmAwayTell() { if (VM.on && VM.wire && VM.hostId === 'srv' && vmAway()) NET.tx?.publish('match-frame-ack', {}); }   // 離開的當下就說：手機藏起來後整頁會停住，等不到下一次回報
// 真的離開過、剛回來：第一次要回位置不用等伺服器的「換回冷卻」（5～30 秒）。只有一次，之後再問、網路斷線、網頁卡住都照原本的
function vmAwayFresh() { if (!VM.subMe || performance.now() - AWAY.tok > 10000) return false; AWAY.tok = -1e9; return true; }
// 被代打是因為離開（不是斷線）？手機整頁停住時，「被代打」的消息會等回來後才收到
function vmAwayLeft() { return vmAway() || performance.now() - AWAY.tok < 10000; }
function vmAwayNote() {   // 電腦在幫你打的時候，畫面中間留一句
  const show = !!VM.subMe && (vmAway() || performance.now() - AWAY.back < 4000);
  if (!AWAY.el) { if (!show) return; AWAY.el = document.createElement('div'); AWAY.el.id = 'away-note'; AWAY.el.setAttribute('role', 'status'); ($('stage') || document.body).append(AWAY.el); }
  if (show) AWAY.el.textContent = vmAway() ? '電腦先幫你打，點一下換你' : '換你了';
  AWAY.el.hidden = !show; clearTimeout(AWAY.timer); if (show) AWAY.timer = setTimeout(vmAwayNote, 500);
}
{   // 不是積分賽：vmAway 一律 false、AWAY.from 不會有值，什麼都不做（放在 07 這段：13 那段會被教學的檢查整段拿去單獨跑）
  const look = () => setTimeout(() => {
    if (vmAway()) { vmAwayTell(); return; } if (!AWAY.from) return;
    const now = performance.now(), long = now - AWAY.from >= 4000; AWAY.from = 0; AWAY.back = now; if (long) AWAY.tok = now;
    if (VM.subMe) { VM.backAsk = 0; vmAskBack(); vmAwayNote(); }
  }, 0);
  addEventListener('focus', look); addEventListener('blur', () => { AWAY.live = false; look(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) vmAwayTell(); look(); });
  // 真的按鍵、點畫面才算（程式自己送的不算；滑鼠移過、滾輪不算，視窗在後面也會收到）
  for (const k of ['keydown', 'pointerdown']) addEventListener(k, (e) => { if (AWAY.live || !e.isTrusted) return; AWAY.live = true; if (AWAY.from) look(); }, true);
}

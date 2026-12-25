// ---- 12-25 使用者「剛好在打完比賽的那一刻回到比賽會不會當掉 而且剛剛我回到比賽甚麼都沒出現」「我現在卡在90%很久了」
// 換頁回到比賽的那幾秒，比賽剛好打完：伺服器只回結算（或房間已經收掉、什麼都不回），剛打開的網頁沒有這場的開賽資料 → 載入畫面停在 90%，或進到空球場
// → 收到結算、或連上 8 秒都沒有任何比賽資料：說打完了（有比分就寫），3 秒後回大廳
//   只管「進來之前就已經開打」的積分賽、盃賽（網址有 back，或這一頁之前打過這場）；剛配到、還在等人的不管。觀眾有自己的畫面（07-z-cup-watch.js）
const MGONE = { on: false, live: false, done: false, at: 0, asked: false, plan: null };
function mgoneStart(was, plan) { MGONE.on = !!was; MGONE.live = MGONE.done = MGONE.asked = false; MGONE.at = Date.now(); MGONE.plan = plan; }
function mgoneMsg(t, d, from) {   // 伺服器送來的比賽訊息；回 true＝已經處理掉
  if (!MGONE.on || MGONE.done || MGONE.live || from !== 'srv') return false;
  if (t === 'vm' && d?.e === 'result') { if (VM.on) return false; mgoneBye(d); return true; }
  if (t === 'match-frame' || t === 'st' || (t === 'vm' && d)) MGONE.live = true;   // 還在打
  return false;
}
function mgoneStep() {   // netJoin 的積分賽計時器每 0.25 秒叫一次
  if (!MGONE.on || MGONE.done || MGONE.live) return;
  if (VM.on) { MGONE.live = true; return; }
  const ms = Date.now() - MGONE.at;
  if (ms > 4000 && !MGONE.asked) { MGONE.asked = true; NET.tx?.publish('room-match-sync', { fresh: 1 }); }   // 再問一次，免得剛好漏掉
  if (ms > 8000) { MGONE.at = Date.now() - 6000; Promise.resolve(NET.tx?.alive ? NET.tx.alive(1500) : true).then((ok) => { if (ok && MGONE.on && !MGONE.live && !MGONE.done && !VM.on) mgoneBye(null); }); }   // 連線不通的不算打完（會自己重連），2 秒後再看
}
function mgoneScore(d) {   // 自己隊的分數在前面；三戰兩勝寫局數
  const two = (a) => Array.isArray(a) && a.length === 2 && a.every(Number.isInteger), s = two(d?.sets) && Math.max(...d.sets) > 1 ? d.sets : two(d?.sc) ? d.sc : null; if (!s) return '';
  const k = Array.isArray(MGONE.plan?.picks) ? MGONE.plan.picks.indexOf(NET.me) : -1; return k >= MGONE.plan?.count ? `${s[1]}:${s[0]}` : `${s[0]}:${s[1]}`;
}
function mgoneBye(d) {
  MGONE.done = true; clearInterval(NET.rankedTimer);
  const sc = mgoneScore(d), msg = sc ? `這場已經打完了（${sc}），帶你回大廳` : '這場已經打完了，帶你回大廳', el = $('entry-fail');
  netStatus(msg);
  if (el && !$('game-loading')?.hidden) { el.textContent = msg; el.hidden = false; } else toast(msg, 4000);
  try { localStorage.setItem('po.lobby.page', 'home'); sessionStorage.removeItem('vb.ranked'); } catch (e) { /* 存不了就算了 */ }
  setTimeout(() => { window.__leavingOk = true; location.href = window.VBLobby?.home() || 'index.html#lobby'; }, 3000);
}

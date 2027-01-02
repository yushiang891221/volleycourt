// ---------------------------------------------------------------- 教學停住時的出口（12-30 使用者選「沒做到也往下教」：停住的每一步也一樣，不能有人卡死在那裡離開）
// 停 7 秒還沒做到：示範（手機＝亮一個會動的圓點：按哪顆、搖桿往哪推、往哪拖；電腦＝字卡上的鍵一跳一跳，移滑鼠畫方向）
// 再 7 秒有在按、還是沒做到：這一步幫他做，這顆後面的步驟也做給他看；打完說「沒關係　打球時再提醒你」，這一課就過去（teachMiss）
// 完全沒動的人（可能離開了）：只示範，繼續停著等他
//   S.help＝這顆有幫過忙（走路那段不用他一直推）；S.auto＝這一步現在就幫他做（各課的 xxxDid 看這個）
var TSTUCK = { more: 7, help: 7, idle: 4, show: 1.5, drop: 4, act: false };
// 他有沒有在動。一定要排在各課的按鍵處理前面（00-imports-setup.js）：按錯鍵會被那邊擋下來，以前這裡收不到，只按錯鍵的人被當成沒在動、一直沒人幫（12-30 用大廳教學量到）
function stuckSeen(e) { if (TSTUCK && (e.type === 'keydown' || e.type === 'pointerdown' || e.type === 'pointermove')) TSTUCK.act = true; }
if (typeof addEventListener === 'function') addEventListener('pointermove', stuckSeen, { capture: true, passive: true });
// 訪客第一場用 TEACH；大廳的新手教學（攻擊、攔網會停住）用 LOB。12-30 使用者在大廳教學卡住：以前只接了第一場
const LOB = { el: null, clock: null };
function stuckLobby() { if (SPK || BLKT || SRVT) { LOB.el = spkEl(); LOB.clock = teachClock(); } else if (!LOB.stkUi) return; teachStuck(LOB); }
// 大廳教學這一顆是遊戲幫他做的：算過，下一步不停、換他自己做
function stuckLobbyDone(r) { if (!LOB.helped) return; LOB.helped = ''; if (r.void) return; spkWord(r.ok ? '就是這樣' : '沒關係', '換你自己試一次'); r.ok = true; }
function stuckAt(T) {   // 現在停在哪一步：[哪一課, 哪一步, 那一課的狀態]
  if (SRVT) return T.clock.held ? ['serve', SRVT.ph, SRVT] : null;
  if (!T.clock.held) return /^toss/.test(T.prompt) && walk.hold && !walk.jserve ? ['serve', 'toss', walk.hold] : null;   // 等他拋球：時間沒停，也一樣會一直等
  const S = SPK || SETT || BLKT || RECT; return S ? [SPK ? 'spike' : SETT ? 'set' : BLKT ? 'block' : 'recv', S.ph, S] : null;
}
function teachStuck(T = TEACH) {
  const W = T.clock.real(), dt = Math.min(0.1, (W - (T.stkW || W)) / 1000), a = stuckAt(T); T.stkW = W;
  if (TSTUCK.act || Math.hypot(walk.joy?.x || 0, walk.joy?.y || 0) > 0.3 || walk.keys?.size) { TSTUCK.act = false; T.actT = W; }
  if (!a || VBSettings.isOpen || walk.paused) { stuckShow(T, null); return; }
  const [k, ph, S] = a, id = k + ph; if (T.stkS !== S) { T.stkS = S; T.stk = {}; T.helped = ''; }
  const q = T.stk[id] || (T.stk[id] = { t: 0, h: 0 }); if (T.stkId !== id) { T.stkId = id; S.auto = false; }   // 同一步停停走走也一直加，不會因為推一下就從頭算
  q.t += dt; const more = S.help || q.t >= TSTUCK.more; if (more && (S.help || W - (T.actT || -1e9) < TSTUCK.idle * 1000)) q.h += dt;
  stuckShow(T, more ? id : null, ph, S);
  if (q.h < (S.help ? TSTUCK.show : TSTUCK.help)) return;
  if (k === 'serve') { if (ph === 'turn') { S.auto = true; return; } if (ph === 'hit') jumpServeHit('std'); else if (!walk.serve && vmServeOK()) tossServe(0); q.h = 0; return; }
  S.help = S.auto = true; T.helped = k; if (k === 'recv' && (ph === 'press?' || vbSetPhone())) S.taps = 3;   // 接球：第三下起本來就當成按住
  if (q.h > (q.d || (q.d = q.h + TSTUCK.drop))) stuckDrop(k, S);
}
function stuckDrop(k, S) {   // 幫了還是過不去：這顆直接放掉
  if (k === 'spike') { const done = S.done; spkStop(); done({ stage: S.stage, ok: false, why: '' }); } else (k === 'set' ? settDone : k === 'block' ? blktDone : rectDone)(false, '');
}
// ---- 示範：畫一次就好，換一步才重畫
function stuckShow(T, id, ph, S) {
  if (T.stkUi === id) return; T.stkUi = id; document.documentElement.classList.toggle('tc-more', !!id);
  let el = T.el.querySelector('.tc-demo'); if (!id) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.innerHTML = '<i></i>'; T.el.append(el); }
  const phone = document.body.classList.contains('touch-ui'), drag = ph === 'move?' || ph === 'turn', push = ph === 'run?' || ph === 'go?' && (id[0] === 'b' || id[0] === 's' && settSelf()); let x = 0, y = 0, dx = 0, dy = 0;
  if (drag) { const b = phone && document.querySelector(`#vpad button[data-act="${ph === 'turn' ? 'spike' : 'block'}"]`)?.getBoundingClientRect(); x = b?.width ? b.left + b.width / 2 : innerWidth * 0.5; y = b?.width ? b.top + b.height / 2 : innerHeight * 0.64; dx = (ph === 'turn' ? S.dir() * (S.s.tn?.side || 1) : S.dir) * 70; }
  else if (!phone) { el.hidden = true; return; }
  else if (push) {   // 搖桿往哪推：扣球往前；其他朝黃圈（照畫面的方向）
    x = innerWidth * 0.13 + 54; y = innerHeight * 0.86 - 54; dy = -30;
    if (S.at) { const v = typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw, X = S.at[0] - walk.x, Z = S.at[1] - walk.z, d = Math.hypot(X, Z) || 1; dx = 30 * (X * Math.cos(v) - Z * Math.sin(v)) / d; dy = 30 * (X * Math.sin(v) + Z * Math.cos(v)) / d; }
  } else { const b = document.querySelector(`#vpad button[data-act="${document.documentElement.dataset.tc}"]`)?.getBoundingClientRect(); if (!b || !b.width) { el.hidden = true; return; } x = b.left + b.width / 2; y = b.top + b.height / 2; }
  el.className = 'tc-demo ' + (drag ? 'drag' : push ? 'push' : 'tap'); el.style.cssText = `left:${x}px;top:${y}px;--dx:${dx}px;--dy:${dy}px`; el.hidden = false;
}

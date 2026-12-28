// ---------------------------------------------------------------- 體驗場（沒登入，在自己這台跟電腦打 2 對 2；12-24 起不限場數，第一場才教）
// 開始畫面按「開始遊戲」→ gym.html?site=…&trial=1（守門在 00-imports-setup.js、js/guest-trial.js）
// 你＋電腦隊友 對 兩個電腦，全部在自己這台跑：不連大廳、不連房間、不記戰績
const TRIAL_RULES = { to: 5, taught: 3 /* 12-28 教的球不算分，教完自己打到 3 分，整場才不會拖長 */, lv: 1, mate: 2 };   // 先到 5 分（約 2～3 分鐘）、對手「新手」、隊友強一級（接得到球，新玩家才有球可以打）
function trialHome() { window.__leavingOk = true; VBExit(window.VBLobby?.home() || 'index.html#lobby'); }
// 12-24 結算按「再打一場」：先找別的訪客，最多 15 秒，沒有就跟電腦打（使用者選的）；按「返回」回到結算。跟大廳的「快速 2 對 2」同一個等待畫面
function trialAgain() {
  const leave = (url) => { window.__leavingOk = true; VBExit(url); };
  import('./js/guest-wait.js').then((m) => m.guestQuick({ leave })).catch(() => leave(TRIAL_URL));
}
function trialStart() {
  const c = state.items.find((i) => i.id === roomMainCourt()), sg = -1; if (!c) { entryFail?.('找不到球場，請重新整理'); return; }
  window.__mrFriends = [];   // 結算不去讀好友名單
  Object.assign(VM_OPT, { mode: '2', to: TRIAL_RULES.to, lv: TRIAL_RULES.lv, sets2: 1 }); VM_BOTS = {};
  [walk.x, walk.z] = toWorldOf(c, sg * 6, sg * 2.1); walk.vel = [0, 0]; walk.keys.clear();
  const [nx, nz] = toWorldOf(c, 0, sg * 2.1); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
  mrecReset(`trial-${Date.now().toString(36)}`);
  vmStart(c, sg, null);
  const mate = VM.ai.get('aiT'); if (mate) mate.lv = TRIAL_RULES.mate;
  for (const a of VM.ai.values()) a.slow = a.team === 1;   // 12-23 使用者：對面電腦打的球改到最慢，訪客自己打的照常（engine/ai.js AI_SLOW_SPK）；隊友也慢的話得不了分、一場從 4 分拖到 5.5 分鐘，所以隊友照常
  VM.srvTeam = VM.firstSrv = 1; VM.srvIdx[0] = 1; vmDropHeld(); vmSetupServe();   // 第一球對面發：先學走位、接球；我們拿到發球權時先輪到玩家發
  VBSettings.session?.({ nameTags: false });   // 12-23 使用者「訪客模式一進去就預設不要有名牌不然會擋到視野」：只有這一場，不存；想看可以到設定打開
  if (!trialDone()) teachStart();   // 邊打邊教（13-z-trial-teach.js）。12-24：這台裝置打完過一場就不再教。還沒打完過的每次進來都教（12-23 使用者「暫停等訪客按按鍵的機制又沒了」：以前學會一次就記住，沒打完再進來就完全不停）
}
if (TRIAL || VS_AI) {
  document.documentElement.classList.add('trial');   // 藏掉用不到的按鈕（房間玩家、結束比賽）：style.css
  // 計分板的「離開」、選單的「結束比賽」：一般會留在球場上自由練習，體驗場改成直接離開（沒打完不算用掉）
  document.addEventListener('click', (e) => { if (e.target.closest?.('#vm-x, #w-end')) { e.stopImmediatePropagation(); e.preventDefault(); trialHome(); } }, true);
}

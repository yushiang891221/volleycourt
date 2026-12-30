// ---------------------------------------------------------------- 多人連線：一間房最多 4 人，互相看得到、共用一顆球
// 連線方式：有設定 Cloudflare 房間伺服器（rt-worker/，api/rt-config 給網址）就用它，連不上或沒設定才用 Ably（api/rt-token 發通行證）；
// 網址加 &localnet 時改用同一個瀏覽器的分頁互傳（不用帳號，開發測試用）
// hitN：擊球序號，只有「擊球、接球、撿球」才會加一；位置更新沿用同一個序號，不會蓋掉別人的擊球。
// 同一個序號兩個人同時打到：代號比較大的那一下算數（每台電腦都用同一條規則，結果一致）
let ROOM = null;
let ROOM_UI = null, roomLaunched = -1, roomPlaced = -1, roomOpened = -1, roomAskT = -1e9;   // roomOpened＝這一場是我（房主）自己開的，不是接手別人開好的
let rankedPlacedOnCourt = false;
const roomDefaultCount = () => { const m = new URLSearchParams(location.search).get('mode'); return /^[1-6]v[1-6]$/.test(m || '') && m[0] === m[2] ? Number(m[0]) : 2; };
function rankedPreferredHost() {
  if (new URLSearchParams(location.search).get('ranked') !== '1') return '';
  try {
    const saved = JSON.parse(sessionStorage.getItem('vb.ranked'));
    return saved?.room === new URLSearchParams(location.search).get('room') && saved?.me === NET.me && typeof saved.plan?.host === 'string' ? saved.plan.host : '';
  } catch (_) { return ''; }
}
function roomCourtOf(id) {
  const p = id === vmMe() ? walk : NET.peers.get(id); if (!p) return null;
  const ct = courtAt(p.x, p.z, true); return ct && Math.abs(ct.lx) <= 9 && Math.abs(ct.lz) <= 4.5 ? ct.c.id : null;
}
// 站在哪個半場：左隊（球場座標 x<0，開賽 sd=-1）＝0、右隊＝1；網子附近或場外＝null
function roomSideOf(id) {
  const p = id === vmMe() ? walk : NET.peers.get(id); if (!p) return null;
  const ct = courtAt(p.x, p.z, true); return ct && Math.abs(ct.lx) >= 0.3 && Math.abs(ct.lx) <= 12 && Math.abs(ct.lz) <= 7 ? (ct.lx < 0 ? 0 : 1) : null;
}
function rankedPlacementPlan() {
  try { const saved = JSON.parse(sessionStorage.getItem('vb.ranked')); return saved?.room === NET.room && saved?.me === NET.me ? saved.plan : null; }
  catch (_) { return null; }
}
function rankedPlaceOnCourt(court, plan = rankedPlacementPlan()) {
  if (rankedPlacedOnCourt) return true;
  if (!court || !plan || !Array.isArray(plan.picks)) return false;
  const slot = plan.picks.indexOf(NET.me), n = plan.count;
  if (slot < 0) return false;
  const team = Math.floor(slot / n), k = slot % n, sd = team === 0 ? -1 : 1;
  const [depth, left] = n === 6 ? V6_BASE[k] : n === 2 ? [6, k === 0 ? 2.1 : -2.1] : CourtFormations.home(n, k);
  [walk.x, walk.z] = toWorldOf(court, sd * depth, sd * left); walk.vel = [0, 0]; walk.keys.clear();
  const [nx, nz] = toWorldOf(court, 0, sd * left); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
  rankedPlacedOnCourt = true; window.wakeRender?.(1000); return true;
}
// 12-16 使用者「比賽沒開成是很大的問題，一定要確保比賽能開成」：積分賽以前只靠負責開場那個人的網頁一步步開（選位 → 請伺服器開賽），
//   他卡住、斷線、找不到球場，大家就等到「進場失敗」。保險：任何一個進場的真人，同一個階段等太久都直接請伺服器照配對名單開賽
//   （伺服器一場只開一次，已經開了就只回開賽資料；大家收到開賽資料就進場，13-match-6v6 的 vmOnNet 不看房間階段）
//   等待 40 秒（正常最多等隊友 30 秒就開選位）、選位 45 秒（21 秒＋晚到加時）、比賽中卻沒開賽 12 秒（正常 1～4 秒）；每 8 秒最多問一次
// 12-25 盃賽開賽前先選好的位置（plan.pre，12 格代號）：選好的坐那格，其他人補空的
function preSeats(plan) {
  const n = plan.count, pre = Array.isArray(plan.pre) && plan.pre.length === n * 2 ? plan.pre : [];
  return [0, 1].map((t) => { const team = plan.picks.slice(t * n, t * n + n), row = Array.from({ length: n }, (_, k) => { const id = pre[t * n + k]; return id && team.includes(id) && pre.indexOf(id) === t * n + k ? id : null; }); for (const id of team) if (id && !row.includes(id)) row[row.indexOf(null)] = id; return row; });
}
function rankedStartGuard(court, plan) {
  if (VM.on || !court || !plan || !Array.isArray(plan.picks) || !NET.tx || !/^cf/.test(NET.tx.kind || '')) return;
  if (plan.cup && cupHold(plan) && !plan.picks.every(id => !id || id === NET.me || NET.peers.has(id))) return;   // 12-20 盃賽：等所有人最多 10 分鐘
  const ph = ROOM?.snapshot?.flow?.phase || 'waiting', st = NET.rkStuck || (NET.rkStuck = { ph, at: Date.now() }), now = Date.now();
  if (st.ph !== ph) { st.ph = ph; st.at = now; }
  if (now - st.at < (ph === 'playing' ? 12000 : ph === 'pick' ? 45000 : 40000) || now - (NET.rkAskAt || 0) < 8000) return;
  NET.rkAskAt = now; NET.rkAsk = (NET.rkAsk || 0) + 1;
  const n = plan.count, seats = preSeats(plan);
  const names = { ...(plan.names || {}) }; names[vmMe()] = NET.name;
  NET.tx.publish('srv-start', { c: { id: court.id, x: court.x, z: court.z, rot: court.rot }, sg: -1, six: n !== 2, count: n, seats, names, frameAck: 1, rules: { ...JSON.parse(JSON.stringify(ROOM?.snapshot || {})), count: n, lv: plan.lv, to: plan.to, bestOf: plan.bestOf, map: MAPX.kind || '' } });   /* 伺服器只照配對名單：座位、強度、分數都不信網頁送的 */
  console.warn('[積分] 等太久沒開賽，直接請伺服器開', ph, NET.rkAsk);
}
// 12-20 使用者「開賽時間開始後十分鐘比賽房如果還沒開始 就會看是誰還沒報到完成 如果都完成就直接開始 如果報到又不見了就是棄賽 如果打到一半斷線就是AI接手 連回來才繼續操控」
//   盃賽比賽房：人到齊就開；沒到齊最多等到開房後 10 分鐘（plan.cup.at＋wait，伺服器給的），到了就在場的人照常開、沒來的位子電腦補
//   （有真人的隊一個都沒來＝棄賽，伺服器判，見 server/shared/cup.mjs）。打到一半斷線＝電腦代打、連回來換回本人（積分賽本來就這樣）
function cupWaitUntil(plan) { return plan?.cup && !NET.cupGo ? (Number(plan.cup.at) || 0) + (Number(plan.cup.wait) || 600000) : 0; }   // NET.cupGo：主辦按了不等了（07-z-cup-go.js）
// 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：有主辦的盃賽（plan.cup.hosted）時間到了還有一隊整隊沒來 → 不自己開打，等主辦按
function cupGone(plan) {   // 整隊真人都沒進來的是哪幾隊（0 左、1 右）
  const n = plan.count, here = id => id === NET.me || NET.peers.has(id);
  return [0, 1].filter(t => { const ids = plan.picks.slice(t * n, (t + 1) * n).filter(Boolean); return ids.length > 0 && !ids.some(here); });
}
const cupHold = plan => Date.now() < cupWaitUntil(plan) || (!!plan?.cup?.hosted && !NET.cupGo && cupGone(plan).length > 0);
function roomReady() {
  if (!ROOM) { toast('正在確認房間連線'); return; }
  ROOM.toggleReady();
}
// 12-17 使用者「不用走上場就可以準備」：拿掉「先走到球場上」（12-15 加的 rf-away）；房間的球場＝館裡第一面排球場
function roomMainCourt() { const c = state.items.find(i => CAT[i.type].court === 'vb' && i.mode !== 'lines'); return c ? c.id : null; }
function roomStart() { if (!ROOM?.begin()) toast(document.querySelector('#room-flow.rf-maint #room-flow-note')?.textContent || '由房主開始；至少一人準備'); }
function roomRulesChanged(rules) {
  VB.ts = 0.7; renderRoomRules();   /* 12-16 全部模式統一 70%（12-16 晚使用者「固定都70%就好」）（房主不能再選球速） */ ROOM_UI?.render(); peerTagsAll();
  mapRoomRule(rules);   /* 12-12 自訂房間房主選的場地（室內／沙灘）：準備、選位時就換好；自己在比賽中不換（mapRoomRule 看 VM.on），比賽中才進來的觀眾也會換對 */
  const f = rules.flow;
  if (f.phase === 'waiting' && netRanked() && VM.on && VM.hostId === 'srv' && VM.phase !== 'over') return;   /* 12-10：積分賽連回比賽時房間只剩自己（狀態是等待）：伺服器那場還在打，不要停 */
  if (f.phase === 'waiting') { if (rules.isHost && roomLaunched >= 0 && NET.tx) NET.tx.publish('srv-stop', {}); if (VM.on) vmStop(true); roomLaunched = -1; roomPlaced = -1; rankedPlacedOnCourt = false; mapRoomRule(rules); return; }   /* 結束比賽：也叫伺服器停掉那一場（不然它還在送資料，大家又自動跟上） */
  if (f.phase === 'pick') roomOpened = rules.isHost ? f.round : -1;
  if (f.phase === 'pick' || f.phase === 'playing') vbWarmSeats(f.phase === 'pick' && f.ready.length >= rules.count * 2 ? f.ready : f.picks, rules.count);   // 12-12 開局卡頓：選位時就先準備電腦球員
  if (netRanked() && f.phase === 'pick') {
    const c = state.items.find(i => i.id === f.court) || state.items.find(i => i.type === 'vb');
    if (rankedPlaceOnCourt(c)) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
    return;
  }
  if (f.phase !== 'playing') return;
  if (netRanked() && VM.srvDone) return;   /* 12-26 積分賽已經收到結算：對手先離開、我變成房主時，不要再請伺服器開賽（電腦代打中打完的人 VM.on 是關的，以前會一直請、冒出「連線中斷」）。積分賽每一場都重新開網頁，不會擋到下一場 */
  srvWaitSay(f.round);
  if (!rules.isHost && !VM.on && NET.tx) NET.tx.publish('room-match-sync', {});
  const c = state.items.find(i => i.id === f.court) || state.items.find(i => i.type === 'vb'); if (!c) return;   /* 12-16 錯誤紀錄：球場代號每支手機載入時各自產生，選位是別人開的（代開、或我晚到接房主）就找不到 → 以前直接停在這裡，不上場也不請伺服器開賽＝比賽永遠不開 */
  // Place each participant once, before the engine distributes service positions.
  const slot = f.picks.indexOf(vmMe());
  if (slot >= 0 && roomPlaced !== f.round) {
    roomPlaced = f.round;
    if (netRanked()) {
      rankedPlacedOnCourt = false;
      if (rankedPlaceOnCourt(c, { picks: f.picks, count: rules.count })) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
    } else {
      const team = Math.floor(slot / rules.count), k = slot % rules.count, sd = team === 0 ? -1 : 1;
      const [depth,left] = rules.count === 6 ? V6_BASE[k] : rules.count === 2 ? [6,k === 0 ? 2.1 : -2.1] : CourtFormations.home(rules.count,k);
      [walk.x,walk.z] = toWorldOf(c,sd*depth,sd*left); walk.vel = [0,0]; walk.keys.clear();
      const [nx,nz] = toWorldOf(c,0,sd*left); walk.yaw = Math.atan2(walk.x-nx,walk.z-nz);
    }
  }
  if (rules.isHost && roomLaunched !== f.round && VM.on && VM.hostId === 'srv') { roomLaunched = f.round; return; }   /* 12-09：原房主斷線、我接房主時比賽已經在伺服器打了，不要再叫它開一場 */
  /* 12-24 使用者「不是只有我 是所有人」：這場不是我開的（我接了房主、或重開網頁回來）而我還沒收到比賽 → 台北可能正在打，先問，不能叫它重開（比分會歸零） */
  if (rules.isHost && !netRanked() && roomLaunched !== f.round && roomOpened !== f.round && !VM.on && srvRoom() && NET.srvDown !== f.round) { srvAskFirst(f.round); return; }
  if (rules.isHost && roomLaunched !== f.round && typeof SRV_MODE !== 'undefined' && SRV_MODE && NET.srvDown !== f.round && NET.tx && /^cf/.test(NET.tx.kind || '')) {   /* B5：請伺服器開賽 */
    roomLaunched = f.round; NET.srvFailed = false; const round = f.round, line = NET.tx.line?.(), began = performance.now(); let none = 0, ask = null;
    const over = () => VM.on || (netRanked() && VM.srvDone) || NET.srvFailed || !ROOM?.isHost || roomLaunched !== round || ROOM.snapshot?.flow?.phase !== 'playing' || ROOM.snapshot.flow.round !== round;
    setTimeout(async function waitForJudge() {   /* 積分賽持續等伺服器；一般房間才允許本機接手 */
      if (over()) return;
      if (netRanked()) { srvJudgeStalled('等待伺服器開賽'); setTimeout(waitForJudge, 1500); return; }
      /* 12-24 我自己的連線不通（或中間斷過）：不是伺服器沒回應 → 不接手，連回來先問台北有沒有開 */
      NET.tx?.publish('room-match-sync', {});   /* 已經開打的話，台北會再送一次開賽資料（不會重開） */
      if (NET.tx?.alive) { const ok = await NET.tx.alive(1500) && NET.tx?.line?.() === line; if (over()) return; if (!ok) { netStatus('連線不穩：等伺服器回應中', 'warn'); roomLaunched = -1; roomOpened = -1; srvAskFirst(round); return; } }
      /* 12-25 使用者「時間拉長一點 再換房主」：4 秒 → 15 秒。中間再請台北開一次，只在確定它沒開的時候：同一條連線照順序處理，問了三次、每次問一聲都有回，卻沒送開賽資料＝沒有這場（已經開打的不能重送，台北會從 0:0 重來） */
      if (performance.now() - began < 15000) { if (++none === 3) NET.tx?.publish('srv-start', ask); setTimeout(waitForJudge, 500); return; }
      NET.srvDown = round; roomLaunched = -1; NET.tx?.publish('srv-stop', {}); netStatus('伺服器沒回應：這場改由房主電腦裁判', 'warn'); roomRulesChanged(ROOM.snapshot);   /* 只有這一場；下一場還是先請伺服器 */
    }, 4000);
    const seats = [f.picks.slice(0, rules.count), f.picks.slice(rules.count)].map(t => t.map(id => id || null));
    const names = {}; for (const id of seats.flat()) if (id) names[id] = id === vmMe() ? NET.name : NET.peers.get(id)?.n || '';   /* 伺服器不知道暱稱：開賽時一起給（播報、結算才不會寫「球友」） */
    ask = { c: { id: c.id, x: c.x, z: c.z, rot: c.rot }, sg: -1, six: rules.count !== 2, count: rules.count, seats, names, frameAck: 1, rules: { ...JSON.parse(JSON.stringify(rules)), map: MAPX.kind || '' } }; NET.tx.publish('srv-start', ask);   /* 沙灘地圖：伺服器裁判也不算牆、天花板 */
    netStatus('比賽由台北伺服器裁判', 'ok');
    return;
  }
  if (rules.isHost && roomLaunched !== f.round) {
    if (netRanked()) { srvJudgeStalled('這場需要伺服器裁判'); return; }
    roomLaunched = f.round;
    const seats = [f.picks.slice(0,rules.count),f.picks.slice(rules.count)];
    // Existing host-side assistance expects the host's team at engine index 0.
    // Flip only internal team indices/sign; the selected physical left/right stays unchanged.
    const right = seats[1].includes(vmMe()), sg = right ? 1 : -1;
    if (right) seats.reverse();
    vmApplyRoomRules(rules);   // 房主設定（企聯等 AI 強度、每局分數、局數）
    if (rules.count !== 2) vm6Start(c,sg,{},seats); else vmStart(c,sg,null,[],seats);
  }
}
function srvRoom() { return typeof SRV_MODE !== 'undefined' && SRV_MODE && !!NET.tx && /^cf/.test(NET.tx.kind || ''); }
// 開賽等超過 2 秒：準備列的位置留一句「等台北伺服器回應」（每個人都看得到；js/room-flow-ui.js 看 __srvWait），開打、換場、退回等待就收掉
function srvWaitSay(round) {
  const key = NET.room + ':' + round;   // 一場只看一次：打完、結算時房間還是「比賽中」，不能又冒出來
  if (netRanked() || GUEST_SEAT || !srvRoom() || NET.waitKey === key || !ROOM?.snapshot?.flow.picks.includes(vmMe())) return; NET.waitKey = key;
  const began = performance.now();
  (function look() {
    if (NET.waitKey !== key) return;
    const f = ROOM?.snapshot?.flow, stay = !VM.on && !NET.srvFailed && f?.phase === 'playing' && f.round === round, show = stay && performance.now() - began > 2000 ? round : null;
    if ((window.__srvWait ?? null) !== show) { window.__srvWait = show; ROOM_UI?.render(); }
    if (stay) setTimeout(look, 300);
  })();
}
// 房主接手的人：先問台北這場有沒有在打。有＝它會送開賽資料，直接跟上；連線是通的、問了三次都沒有＝真的沒開，才請它開
function srvAskFirst(round) {
  const now = performance.now(); if (now - roomAskT < 4000) return; roomAskT = now;
  let left = 3;
  const same = () => ROOM?.isHost && !VM.on && ROOM.snapshot?.flow?.phase === 'playing' && ROOM.snapshot.flow.round === round && roomOpened !== round;
  (async function ask() {
    if (!same()) return; roomAskT = performance.now();
    NET.tx?.publish('room-match-sync', {});
    const ok = NET.tx?.alive ? await NET.tx.alive(1500) : true;
    if (!same()) return;
    if (ok && --left <= 0) { roomAskT = -1e9; roomOpened = round; roomRulesChanged(ROOM.snapshot); return; }
    setTimeout(ask, ok ? 100 : 1500);
  })();
}
// B5：伺服器裁判出問題（開賽失敗、比賽途中出錯）→ 停掉這場，房主電腦接手重開這一場
// 12-24 使用者「不是只有我 是所有人」「現在整個當掉了 甚至回不去遊戲」：房主網路頓 3 秒，就把大家的比賽停掉、改在他的電腦從 0:0 重開，他再斷線全房間停住
//   → 收不到資料一律只是等（跟積分賽一樣），台北真的說「出錯」才接手
// 積分賽（網址 ranked=1）：只有伺服器裁判的結果算數，絕對不能改由房主電腦接手——
//   2026-11-20 使用者回報 5:5 突然判輸：網頁以為伺服器斷線就停掉、改在自己電腦開一場，伺服器那場其實還在打（人站著不動被電腦一直得分），打完照伺服器的結果扣分
function netRanked() { return typeof location !== 'undefined' && new URLSearchParams(location.search).get('ranked') === '1'; }
// 收不到伺服器資料：不停、不接手，顯示「連線中斷」並一直請伺服器重送；資料回來就照常繼續
function srvJudgeStalled(why) {
  if (NET.rkGone) return;   // 12-26 這場被主辦停掉了：畫面已經寫原因，不用再說連線不穩
  if (!NET.srvStalled) NET.goneN = 0;
  NET.srvStalled = true;
  const now = performance.now();
  if (now - (NET.stallAsk || 0) > 1500) { NET.stallAsk = now; const w = VM.wire; NET.tx?.publish('room-match-sync', { stalled: true, session: w?.session, frame: w?.order.frame, received: w?.received, rejected: w?.rejected, rxAge: w?.rxAt == null ? null : Math.round(now - w.rxAt) }); if (!netRanked() && VM.on && w) srvGoneCheck(w); }
  if (now - (NET.stallSay || 0) > 4000) { NET.stallSay = now; netStatus(netRanked() ? '連線中斷：等伺服器回應中' : '連線不穩：等伺服器回應中', 'warn'); vmSay('連線不穩：等伺服器回應中', 'warn', 3000); console.warn('[伺服器裁判]', why); }
}
// 一般房間：連線明明是通的（問一聲馬上有回），比賽資料卻一直沒有＝台北那場已經不在了（重開機、全部的人同時斷線房間被收掉）→ 收回等待，不要永遠停著
//   還有別人在房間時等久一點（30 秒），免得只有我收不到就把大家的比賽收掉；只剩自己 9 秒
function srvGoneCheck(w) {
  if (!NET.tx?.alive) return;
  NET.tx.alive(1400).then(ok => {
    if (!NET.srvStalled || VM.wire !== w || !VM.on || VM.host) return;
    NET.goneN = ok ? (NET.goneN || 0) + 1 : 0; if (NET.goneN < (NET.peers.size ? 20 : 6)) return;
    NET.goneN = 0; NET.srvStalled = false; console.warn('[伺服器裁判] 這場已經不在伺服器上');
    globalThis.errReport?.note('game', '一般房間：連線正常但伺服器上沒有這場，收回等待', { sc: String(VM.sc) });
    netStatus('這場已經中斷，請重新準備', 'warn'); toast('這場已經中斷，請重新準備', 5000);
    vmStop(true); if (ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end();
  });
}
function srvJudgeFailed(why) {
  if (GUEST_SEAT) { guestJudgeFailed(why); return; }   // 12-24 訪客房：等一下，真的回不來就改跟電腦打（13-z-guest-room.js）
  if (/超過 3 秒/.test(why)) { srvJudgeStalled(why); return; }   // 只是收不到：等，不停、不接手
  if (netRanked()) {   // 積分賽：伺服器真的出錯（開賽失敗、比賽途中出錯）就這場不算，回大廳；不在本機重開
    NET.srvFailed = true;
    if (VM.on && !VM.host && VM.hostId === 'srv') vmStop(true);
    netStatus('伺服器出錯：這場不計分，請回大廳重新配對', 'warn'); toast('伺服器出錯：這場不計分，請回大廳重新配對', 6000); console.warn('[伺服器裁判]', why); globalThis.errReport?.note('game', '伺服器裁判出錯，積分賽不計分', { why: String(why).slice(0, 200) }); return;
  }
  if (VM.on && !VM.host && VM.hostId === 'srv') vmStop(true);
  const f = ROOM?.snapshot?.flow;
  if (ROOM?.isHost && f?.phase === 'playing' && NET.srvDown !== f.round) { NET.srvDown = f.round; roomLaunched = -1; NET.tx?.publish('srv-stop', {}); netStatus('伺服器裁判出問題：這場改由房主電腦裁判', 'warn'); roomRulesChanged(ROOM.snapshot); }
  console.warn('[伺服器裁判]', why);
}
function roomSpectator() { return VM.on && vmTeamOf(vmMe()) < 0; }
// 沒上場的人走不進比賽中的場地（12-27 使用者「走進別人場地會一直閃閃閃……就設一道牆走不進去比賽中的場地就好」）
//   以前走進去 0.3 m 就整個人移回場邊，按著走就一直來回跳（從底線走進去還會橫移 5 m）→ 改成真的牆：停在邊上、貼著邊走會滑過去，鏡頭同一格一起修正
//   牆在底線外 1.7 m、邊線外 1.2 m（跟以前被移回去的地方一樣，觀眾照樣站得到旁邊）；上場的人、被電腦代打的人、坐著的人、打完以後都不擋
const COURT_WALL = { X: 10.7, Z: 5.7, p: null, no: 0 };   // p＝上一格站的地方（牆外）；no＝四周都站不下時，隔一秒再找
function roomKeepSpectatorOut() {
  const W = COURT_WALL, p = W.p; W.p = null;
  if (!NET.on || !roomSpectator() || !VM.c || VM.phase === 'over' || walk.sit || CW.on || RP.on) return;
  const [x, z] = vmL(walk.x, walk.z), inside = (a, c) => Math.abs(a) < W.X - 1e-6 && Math.abs(c) < W.Z - 1e-6;
  if (!inside(x, z)) { W.p = [walk.x, walk.z]; return; }
  const free = (a, c) => { const w = vmW(a, c), q = collide(...w); return Math.hypot(q[0] - w[0], q[1] - w[1]) < 0.01 ? w : null; };   // 那裡沒有被椅子、裁判台佔著
  let q = null;
  if (p) { const [px, pz] = vmL(...p); if (!inside(px, pz) && Math.hypot(x - px, z - pz) < 0.9) q = (Math.abs(pz) >= W.Z - 1e-6 ? free(x, Math.sign(pz) * W.Z) : free(Math.sign(px) * W.X, z)) || p; }   // 走過來的：貼在牆上；那裡站不下就停在原地
  const walked = !!q;
  if (!q) {   // 開賽時就站在場內（或被放進來）：一次移到最近、站得下的場邊
    if (performance.now() < W.no) return;
    const L = []; for (let d = -5; d <= 5; d += 0.5) for (const s of [-1, 1]) { L.push([clamp(x + d, -W.X, W.X), s * W.Z]); L.push([s * W.X, clamp(z + d, -W.Z, W.Z)]); }
    for (const [a, c] of L.sort((a, c) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(c[0] - x, c[1] - z))) if ((q = free(a, c))) break;
    if (!q) { W.no = performance.now() + 1000; return; }
  }
  if (walk.target && (!walked || Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.003)) { walk.target = null; targetMark.visible = false; }   // 點場內的地板走過去：頂到牆就停
  camera.position.x += q[0] - walk.x; camera.position.z += q[1] - walk.z; walk.x = q[0]; walk.z = q[1]; W.p = q;
}
// ---- 房主規定比賽視角（2026-12-02 使用者）：比賽開始後，場上的人只能用第一（或第三）人稱；回到等待時解除，換回自己原本的視角。觀眾不限、積分賽一律自由
const ROOM_VIEW = { rule: 'free', told: -1 };
function roomViewChanged(rules) {
  funModeChanged(rules);   // 娛樂模式（07-z-fun-mode.js）
  const f = rules.flow, view = rules.fun === 'cloth' ? 'first' : rules.view;   /* 黑布模式一律第一人稱（2026-12-07 使用者：第三人稱鏡頭比網子高，會從黑布上面偷看） */ ROOM_VIEW.rule = f.phase === 'playing' && !netRanked() && view ? view : 'free';
  if (ROOM_VIEW.rule === 'free' || ROOM_VIEW.told === f.round || !f.picks.includes(vmMe())) return;
  ROOM_VIEW.told = f.round; const round = f.round;
  setTimeout(() => { if (roomViewLock() && ROOM?.snapshot.flow.round === round) toast(`房主規定：這場只能用${roomViewName()}`, 2600); }, 2800);   // 等開場的提示消失再說，才不會被蓋掉
}
function roomViewLock() { return ROOM_VIEW.rule !== 'free' && VM.on && vmTeamOf(vmMe()) >= 0 ? ROOM_VIEW.rule : ''; }
const roomViewName = () => (ROOM_VIEW.rule === 'third' ? '第三人稱' : '第一人稱');
function isRoomHost() { return new URLSearchParams(location.search).has('practice') || !!(ROOM && ROOM.isHost); }
function renderRoomRules() {
  const host = isRoomHost(); $('w-host').hidden = !host || new URLSearchParams(location.search).has('practice');   /* 12-16 練習模式的房主設定本來只剩球速，球速統一 70% 後整個藏起來 */
  if (new URLSearchParams(location.search).get('ranked') === '1') { $('w-host').hidden = true; $('room-panel').hidden = true; return; }
  if (!host) $('room-panel').hidden = true;
  if (!NET.on) { $('room-list').textContent = (VBSettings.values.nickname || '球友') + '（你・房主）'; }
  else $('room-title').textContent = '房間 ' + NET.room + (host ? ' · 你是房主' : ROOM && ROOM.host ? ' · 房主：' + (NET.peers.get(ROOM.host)?.n || '球友') : ' · 確認房主中…');
}
addEventListener('pagehide', () => { NET.pageGone = true; netLeave(true); NET.pageGone = false; });   // 12-25 重新整理、關掉網頁（不是按離開）：跟伺服器說清楚，只剩他一個真人時比賽留 20 秒
// B5：伺服器當房主。開賽一律請台北伺服器開（房主網址加 &srv=0 才不用；伺服器 4 秒沒開賽，這一場就自動改回房主電腦裁判，並請伺服器停掉）（伺服器的代號是 srv），大家都當加入者照伺服器的結果顯示；
// 加入者不用改網址：收到 srv 送來的開賽就跟上（房間伺服器不讓任何人用 srv 這個代號連進來，假冒不了）
const SRV_ID = 'srv';
const SRV_MODE = new URLSearchParams(location.search).get('srv') !== '0';   /* 預設由台北伺服器裁判；網址加 &srv=0 才改回房主電腦裁判（除錯用） */
const NET = { on: false, room: '', me: '', name: '', tx: null, peers: new Map(), lastSt: 0, lastBall: 0, hitN: 0, hitBy: '', ownBall: false, lastSent: null, lat: new Map(), pingT: 0 };
// 12-10 錯誤紀錄（js/err-report.js）每筆附上當下比賽狀態
if (globalThis.errReport) globalThis.errReport.ctx = () => ({ room: NET.on ? 1 : 0, tx: NET.tx?.kind || (NET.tx ? 'ably' : ''), n: NET.peers.size, vm: VM.on ? (VM.host ? 'host' : VM.hostId === SRV_ID ? 'srv' : 'peer') : 0, ph: VM.on ? VM.phase : undefined, sc: VM.on ? VM.sc.join(':') : undefined, map: MAPX.kind || 'gym', pr: +renderer.getPixelRatio().toFixed(2) /* 12-28 清晰度拉高了：看閃退是不是跟它有關 */, six: VM.on ? (VM.six ? 1 : 0) : undefined, vo: VC.mic ? 2 : VC.pcs.size ? 1 : undefined /* 12-29 iPhone 連線對戰比較常當掉：看是不是 6 對 6、語音（2＝自己開麥、1＝接著別人） */ });
// 某個人傳過來的訊息大概晚了幾秒到（量出來的一半來回時間＋一格畫面；還沒量到先當 0.1 秒）
const netLat = (id) => clamp(((NET.lat.get(id) ?? 100) + 16) / 1000, 0.02, 0.35);
const NET_MAX = 20;
(LOBBY_MODE || GUEST ? null : window.VBGameLobby)?.start(   /* 大廳模式：上層的大廳已經連著，不要再算一次人 */() => ({
  name: VBSettings.values.nickname || '球友',
  practice: new URLSearchParams(location.search).has('practice'),
  active: NET.on, code: NET.room, isHost: !!ROOM?.isHost,
  playing: ROOM?.snapshot.flow.phase === 'playing', count: NET.peers.size + 1, mode: `${ROOM?.count || roomDefaultCount()}v${ROOM?.count || roomDefaultCount()}`,
  latency: NET.lat.size ? Math.round([...NET.lat.values()].reduce((a,b) => a+b,0)/NET.lat.size) : null,
}));
const NET_COLORS = ['#F2B705', '#E5484D', '#3E63DD', '#30A46C', '#8E4EC6', '#F76B15', '#12A594', '#D6409F', '#0090FF', '#978365', '#E54666', '#46A758'];
function loadScript(src, integrity) { return new Promise((ok, bad) => { const s2 = document.createElement('script'); if (integrity) { s2.integrity = integrity; s2.crossOrigin = 'anonymous'; } s2.src = src; s2.onload = ok; s2.onerror = bad; document.head.appendChild(s2); }); }
// 流量保護：比賽每分鐘 660 則、其他時間 240 則；超量才放慢位置更新。
const NETQ = { ts: [], slow: 1, warned: false, sent: 0 };
// 連線量測（設定 → 顯示 FPS 時一起顯示）：收到幾筆、斷糧幾格（別人的動作緩衝空了）
const NETSTAT = { inN: 0, starve: 0, in0: 0, out0: 0, starve0: 0 };
/* 12-22 使用者「電腦玩 6v6 覺得有延遲不順」：只記數字（不多送任何訊息）→ 比賽順暢度紀錄：ack＝自己擊球到伺服器確認的毫秒、gap＝打球中伺服器畫格的間隔、lat＝單程延遲、abandon＝等不到確認放棄的次數。每場開打清空 */
globalThis.NETLAG = { ack: [], gap: [], lat: [], abandon: 0, reset() { this.ack.length = 0; this.gap.length = 0; this.lat.length = 0; this.abandon = 0; }, add(a, v) { if (a.length < 400) a.push(Math.round(v)); } };
function netCount() {
  const now = performance.now(); NETQ.ts.push(now); NETQ.sent++; while (NETQ.ts.length && now - NETQ.ts[0] > 60000) NETQ.ts.shift();
  const lim = (VM.on ? (VM.wire ? 1440 : 660) : 240) * (netFast() ? 4 : 1), n = NETQ.ts.length, slow = n > lim * 1.5 ? 4 : n > lim ? 2 : 1;   // 比賽中上限放寬（每分鐘 660 則）
  if (slow > NETQ.slow && !NETQ.warned) { NETQ.warned = true; console.info('[即時] 訊息太多，自動放慢位置更新'); }
  NETQ.slow = slow;
}
// 台北伺服器（自己的房間伺服器，kind 是 cf／cf-backup）不按則數收費：位置送得比較密、播放緩衝比較短；走 Ably 時維持原本的節奏
function netFast() { return !!(NET.tx && /^cf/.test(NET.tx.kind || '')); }
async function ablyTransport(room, cid = NET.me) {
  async function requestToken() {
    const response = await fetch('api/rt-token?clientId=' + encodeURIComponent(cid) + '&room=' + encodeURIComponent(room), {
      cache: 'no-store', headers: {Authorization: 'Bearer ' + await gameAccount.accessToken()}
    });
    if (!response.ok) throw new Error('無法取得連線授權');
    return response.json();
  }
  let first = await requestToken();
  if (!window.Ably) await loadScript('https://cdn.jsdelivr.net/npm/ably@2.20.0/build/ably.min.js', 'sha384-Exy570Krf7RW18/n7BG+MaboxanwideT/Sti10sPnnJUczgSDU76E30HWPCBfiaB');   // 12-07 資安：鎖內容指紋（jsdelivr、unpkg 兩邊比對過），被換掉瀏覽器就拒絕執行
  const client = new window.Ably.Realtime({ clientId: cid, echoMessages: false, authCallback: (_, callback) => {
    const result = first ? Promise.resolve(first) : requestToken();
    first = null;
    result.then(value => callback(null, value), error => callback(error.message, null));
  } });
  // Ably 的萬用權限只認「命名空間:*」，房間頻道用 vb-room:代碼
  const ch = client.channels.get('vb-room:' + room);
  await Promise.race([ch.attach(), new Promise((_, bad) => setTimeout(() => bad(new Error('timeout')), 12000))]).catch((e) => { client.close(); throw new Error(e && e.code === 40160 ? 'denied' : 'attach'); });
  return {
    publish: (t, d) => { netCount(); ch.publish(t, d).catch((e) => console.warn('[即時] 送出失敗', t, e && e.message)); },
    subscribe: (fn) => ch.subscribe((m) => fn(m.name, m.data, m.clientId)),
    enter: (info) => ch.presence.enter(info),
    members: async () => (await ch.presence.get()).map((m) => ({ id: m.clientId, ...(m.data || {}) })),
    onPresence: (fn) => ch.presence.subscribe((m) => fn(m.action, m.clientId, m.data || {})),
    close: () => { try { ch.presence.leave(); client.close(); } catch (e) { /* ignore */ } },
  };
}
function localTransport(room, cid = NET.me) {
  const bc = new BroadcastChannel('vb-room-' + room), members = new Map(); let onMsg = null, onPres = null, mine = null;
  const bcPost = bc.postMessage.bind(bc); bc.postMessage = (m) => { if (m && m.t && !String(m.t).startsWith('__')) netCount(); bcPost(m); };   // 本機測試也照樣計數
  bc.onmessage = (e) => {
    const { t, d, from } = e.data || {};
    if (t === '__enter' || t === '__here') { const isNew = !members.has(from); members.set(from, d); if (isNew && onPres) onPres('enter', from, d); if (t === '__enter' && mine) bc.postMessage({ t: '__here', d: mine, from: cid }); return; }
    if (t === '__leave') { members.delete(from); onPres && onPres('leave', from, d); return; }
    onMsg && onMsg(t, d, from);
  };
  return {
    publish: (t, d) => bc.postMessage({ t, d, from: cid }),
    subscribe: (fn) => { onMsg = fn; },
    enter: async (info) => { mine = info; members.set(cid, info); bc.postMessage({ t: '__enter', d: info, from: cid }); },
    members: async () => { await new Promise((r) => setTimeout(r, 250)); return [...members].map(([id, d]) => ({ id, ...d })); },
    onPresence: (fn) => { onPres = fn; },
    close: () => { bc.postMessage({ t: '__leave', d: {}, from: cid }); bc.close(); },
  };
}
// 12-15 使用者「把這些問題都解決不要再發生」：錯誤紀錄的「心跳逾時」8 成、「斷了 1006」3 成是分頁在背景（手機切到別的 App 連線本來就會停），
//   切回來第一秒計時器一跑就算逾時。→ 在背景、剛切回來 15 秒內的斷線照樣重連，但不記成錯誤；切回來就馬上問一聲，2 秒沒回音直接換新連線（不用再等 12 秒）
const NET_VIS = { shown: Date.now(), pokes: new Set() };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) { NET_VIS.shown = Date.now(); for (const f of NET_VIS.pokes) try { f(); } catch (e) { /* 一條連線壞了不影響別條 */ } } });
const netQuiet = () => typeof document !== 'undefined' && (document.hidden || Date.now() - NET_VIS.shown < 15000);
// Cloudflare 房間伺服器（rt-worker/）：WebSocket 直接連，伺服器只轉發；斷線自動重連（最多 8 次、約 20 秒；盃賽約 10 分鐘），重連後重新報到、補上這段時間進出的人
async function cfTransport(room, cid, base) {
  const guest = GUEST_SEAT;   // 12-24 訪客房：走自己的網址、用座位的票，沒有登入通行證
  const members = new Map(), mainNet = cid === NET.me; let joined = false, back = false;
  // re＝第一次進房：伺服器認得出是剛斷線、當掉的同一個人，就把原本的代號還給他（送 as），座位跟著回來，場上不會有兩個他
  const url = () => base + (guest ? '/guest-room/' : '/room/') + encodeURIComponent(room) + '?id=' + encodeURIComponent(cid) + '&b=1' + (mainNet && !guest && !joined ? '&re=1' : '');
  let lines = 0, watchPing = 0, ws = null, onMsg = null, onPres = null, mine = null, closed = false, tries = 0, ping = 0, lastMessage = Date.now();
  // 12-15 錯誤紀錄「比賽連線斷了 1008（rate limit）」：伺服器一秒收到超過 160 則就斷線（超過 80 則的本來就丟掉不轉）→ 一秒超過 70 則的先不送，不會被斷線；記一次是哪幾種送太快
  const burst = { t: 0, n: 0, drop: {}, noted: false };
  const open = async () => {
    const token = guest ? guest.key : typeof DEV_LOCAL !== 'undefined' && DEV_LOCAL ? 'dev.local.token' : await gameAccount.accessToken();   /* 本機開發（localhost＋&dev）用測試通行證，只有開了 ALLOW_DEV_TOKEN 的本機伺服器收 */
    return new Promise((ok, bad) => {
    const w = new WebSocket(url(), ['volleycourt', token]); let done = false;
    const to = setTimeout(() => { if (!done) { done = true; try { w.close(); } catch (e) { /* ignore */ } bad(new Error('timeout')); } }, 6000);
    w.onmessage = (e) => {
      lastMessage = Date.now();
      if (e.data === 'pong') { if (watchPing) { const h = (performance.now() - watchPing) / 2, o = NET.lat.get(SRV_ID); watchPing = 0; NET.lat.set(SRV_ID, o == null ? h : o * 0.7 + h * 0.3); } return; }   // 盃賽觀眾：比賽的 ping 伺服器不回，用連線自己的心跳量延遲（只拿來顯示）
      let m; try { m = JSON.parse(e.data); } catch (er) { return; }
      if (m.k === 'm') { const t0 = performance.now(); onMsg && onMsg(m.t, m.d, m.f); const d = performance.now() - t0; if (d >= 30) globalThis.vbPerfJob?.('收' + m.t, d); return; }   /* 12-15 開局卡頓紀錄：哪種資料處理很久 */
      if (m.k === 'mb') { if (onMsg && Array.isArray(m.m)) for (const x of m.m) if (Array.isArray(x)) onMsg('st', x[1], x[0]); return; }   // 12-07：伺服器把同房大家的位置合成一包（6 打 6 減少訊息數）
      if (m.k === 'p') { if (m.a === 'leave') members.delete(m.id); else members.set(m.id, { id: m.id, ...(m.d || {}) }); onPres && onPres(m.a, m.id, m.d || {}); return; }
      if (m.k === 'as') { if (!done && mainNet && /^[\w-]{1,40}$/.test(m.id)) { cid = NET.me = m.id; back = m.rs || true; } return; }
      if (m.k === 'hello') {
        const before = new Set(members.keys()); members.clear(); for (const x of m.members) members.set(x.id, x);
        if (!done) { done = true; clearTimeout(to); ok(w); return; }
        if (onPres) { for (const id of before) if (!members.has(id)) onPres('leave', id, {}); for (const x of m.members) onPres('enter', x.id, x); }   // 重連：斷線那段時間有人進出
      }
    };
    w.onclose = (e) => {
      if (w === leaving) return;   // 自己要換掉的那條（下面 ahead）：伺服器關掉它是正常的
      if (mainNet && CUP_WATCH && (e.code === 4003 || e.code === 4004 || e.code === 4029)) { closed = true; clearInterval(ping); cwGone(e.code); }   // 12-18 盃賽觀眾：比賽結束、觀眾席滿了 → 不重連，告訴他、回大廳
      if (guest && (e.code === 4003 || e.code === 4004)) { closed = true; clearInterval(ping); }   // 12-24 訪客房收掉了：不用重連（還在打的話 guestJudgeFailed 會改跟電腦打）
      if (e.code === 4001 && w === ws) {
        closed = true; clearInterval(ping);
        if (mainNet) { NET.srvFailed = true; if (VM.on) vmStop(true); netStatus('已在其他分頁連線，這個分頁已停止重連；請使用最新開啟的遊戲分頁', 'warn'); }
      }
      if (!done) { done = true; clearTimeout(to); bad(new Error('closed ' + e.code)); return; }
      if (w === ws && !closed) { if (mainNet && !netQuiet()) globalThis.errReport?.note('net', '比賽連線斷了 ' + e.code, { reason: String(e.reason || '').slice(0, 60), vm: VM.on ? 1 : 0, ago: Math.round((Date.now() - lastMessage) / 1000) }); if (VM.on) noteCut(); reconnect(); }   /* 12-10 錯誤紀錄：意外斷線（自己關的、被別的分頁頂掉的不算） */
    };
  });
  };
  /* 12-25 換新連線：先接上新的，再關舊的。以前先關舊的，房間只有我一個真人（跟電腦打）時，伺服器看到沒人了就把比賽收掉，連回來那場已經不在
     新的接上時伺服器會自己把同一個人的舊連線換掉（4001，ws 已經不是它，不會當成被別的分頁頂掉）；試了 3 次還接不上就先關舊的 */
  let old = null, bye = 1000;   // bye＝這頁要關的時候用哪個代碼：按離開 1000（伺服器馬上收房）、關網頁或重新整理 4010（留 20 秒）；正在接的新連線也要用同一個
  const dropOld = (why) => { const s = old; old = null; if (s) try { s.close(4000, why || 'swapped'); } catch (e) { /* ignore */ } };
  const swap = (why) => { dropOld(why); old = ws; ws = null; old.onmessage = null; reconnect(true); };
  /* 12-25 使用者「今天伺服器真的很不穩定一直發生斷線」：有些網路固定在連上約 300 秒時把連線切掉，每次停約 6 秒
     → 這台曾經在那個時間停過，之後就在約 240 秒、死球的時候先接好一條新的再放掉舊的（玩家感覺不到）。沒停過的人不換，伺服器不會多負擔 */
  let born = Date.now(), leaving = null, ahead = false, aheadAt = 0;   // born＝這條連線什麼時候接上；aheadAt＝上次提早換失敗，隔 10 秒再試
  const noteCut = () => {   // 這條連線停住（或被切）的時候已經連了多久
    if (!mainNet || guest || (typeof document !== 'undefined' && document.hidden)) return; const age = Math.round((lastMessage - born) / 1000);
    if (age >= 270 && age <= 330) try { localStorage.setItem('vb.netcut', JSON.stringify({ age, t: Date.now() })); } catch (e) { /* ignore */ }
  };
  const cutAge = () => { try { const c = JSON.parse(localStorage.getItem('vb.netcut')); return c && c.age >= 270 && c.age <= 330 && Date.now() - c.t < 14 * 86400000 ? c.age : 0; } catch (e) { return 0; } };   // 兩星期沒再發生就忘掉
  const swapAhead = async () => {
    const cur = ws, t0 = Date.now(); ahead = true; leaving = cur; let w = null;
    try { w = await open(); } catch (e) { aheadAt = Date.now(); }
    ahead = false;
    if (closed) { try { w?.close(bye, 'bye'); } catch (e) { /* ignore */ } return; }
    if (!w) { leaving = null; if (cur.readyState !== 1) { ws = null; reconnect(true); } return; }   // 新的接不上：舊的還活著就繼續用
    ws = w; tries = 0; keepAlive(); hello(); setTimeout(() => { if (cur.readyState === 1) try { cur.close(4000, 'swapped'); } catch (e) { /* ignore */ } }, 1000);   // 伺服器平常自己會關舊的；沒關到才由這裡關
    if (!swapAhead.said) { swapAhead.said = true; globalThis.errReport?.note('net', '網路固定時間會斷：死球時先換好新連線', { ms: Date.now() - t0 }); }
  };
  const swapDue = () => {   // 要不要現在提早換：死球（不是輪到我發球）就換；快到時間還等不到死球就直接換
    const cut = cutAge(), age = (Date.now() - born) / 1000; if (!cut || CUP_WATCH || guest || age < cut - 60 || Date.now() - aheadAt < 10000 || Date.now() - lastMessage > 1000) return false;
    return age > cut - 15 || VM.phase === 'dead' || VM.phase === 'serve' && vmServer() !== NET.me;
  };
  const hello = () => { if (mine) ws.send(JSON.stringify({ k: 'enter', d: mine })); if (!(mainNet && vmAwayMute('room-match-sync'))) ws.send(JSON.stringify({ k: 'm', t: 'room-match-sync', d: {} })); if (mainNet && NET.on) renderMpList(); };   // 接上新的：報到、要一次現在的比賽
  const reconnect = async (now) => {   // now＝自己發現停住的：第一次馬上接，不先等 0.6 秒
    clearInterval(ping);
    if (closed) { dropOld(); return; }
    if (tries >= 3) dropOld('heartbeat timeout');
    // 12-26 盃賽（選手、觀眾）不放棄，再試約 10 分鐘：斷線超過 22 秒的人以前停在比賽畫面，主辦判定了、打完了都不知道
    if (tries >= (mainNet && (CUP_WATCH || typeof location !== 'undefined' && /[?&]cup=\d/.test(location.search)) ? 120 : 8)) { if (mainNet) { netStatus('連線中斷了，請重新進入房間', 'warn'); globalThis.errReport?.note('net', '重連一直失敗，放棄連線', { n: tries, vm: VM.on ? 1 : 0 }); } return; }
    tries++; if (mainNet) netStatus('連線中斷，重新連線中…', 'busy');
    await new Promise((r) => setTimeout(r, now ? 0 : Math.min(5000, 600 * tries)));
    if (closed) { dropOld(); return; }
    try { ws = await open(); dropOld(); if (closed) { ws.close(bye, 'bye'); return; } tries = 0; keepAlive(); hello(); } catch (e) { reconnect(); }
  };
  const keepAlive = () => {
    clearInterval(ping); born = lastMessage = Date.now(); lines++; let tick = 0;
    ping = setInterval(() => {
      if (!ws || closed || ahead) return;
      /* 12-10 錯誤紀錄：iPhone 比賽中「12 秒沒有回應」——台北紀錄：手機送得上來、伺服器送下去的卡住（TCP 重傳），換一條新連線 0.1 秒就好。
         伺服器裁判的比賽每 0.4 秒內一定有畫格：比賽中 5 秒沒收到任何東西就換新連線（分頁在背景時計時器不準，照舊 12 秒） */
      const live = mainNet && VM.on && VM.hostId === SRV_ID && !VM.srvDone && VM.phase !== 'over' && !(typeof document !== 'undefined' && document.hidden);
      if (Date.now() - lastMessage > (live ? 5000 : 12000)) {
        // TCP 可能仍顯示 OPEN，資料卻卡在重傳；不能只等瀏覽器的 close 事件。
        if (mainNet && !netQuiet()) globalThis.errReport?.note('net', live ? '比賽中 5 秒沒收到伺服器資料，換新連線' : '比賽連線 12 秒沒有回應（心跳逾時）', { vm: VM.on ? 1 : 0 }); if (live) noteCut(); swap('heartbeat timeout'); return;
      }
      if (live && ws.readyState === 1 && swapDue()) { swapAhead(); return; }
      if (++tick % 4 === 0 && ws.readyState === 1) { if (mainNet && CUP_WATCH) watchPing = performance.now(); ws.send('ping'); }
    }, 1000);
  };
  // 12-25 自訂房間第一次進房逾時就馬上再連一次：載入時畫面卡住，伺服器回了也來不及看；斷線再進來時伺服器還要先敲舊連線（最多 2.5 秒），第二次就不用等了
  try { ws = await open(); } catch (e) { if (e?.message !== 'timeout' || !mainNet || guest || netRanked()) throw e; ws = await open(); }
  joined = true; keepAlive();
  const poke = () => {   // 切回來：馬上問一聲，2 秒內沒任何回音＝連線其實已經死了，直接換
    if (closed || !ws || ws.readyState !== 1 || Date.now() - lastMessage < 2500) return;
    const asked = Date.now(); try { ws.send('ping'); } catch (e) { /* 送不出去就等下面換新的 */ }
    setTimeout(() => { if (!closed && ws && lastMessage < asked && !ahead) swap('back from background'); }, 2000);
  };
  NET_VIS.pokes.add(poke);
  return {
    kind: 'cf', back,   // back＝斷線再進來，拿回了原本的代號
    line: () => lines,   // 第幾條連線（斷線重連過就會變）
    alive: (ms) => new Promise((res) => {   // 連線現在通不通：問一聲，ms 內有任何回音
      const s = ws, t0 = Date.now(); if (closed || s?.readyState !== 1) { setTimeout(() => res(false), ms); return; }
      try { s.send('ping'); } catch (e) { /* 送不出去＝不通 */ }
      setTimeout(() => res(!closed && ws === s && lastMessage >= t0 && s.readyState === 1), ms);
    }),
    publish: (t, d) => {
      netCount(); if (closed || ws?.readyState !== 1) return;
      if (mainNet) { if (vmAwayMute(t)) return; if (t === 'match-frame-ack') d = vmAwayAck(d); if (t === 'room-match-sync' && vmAwayFresh()) d = { ...d, fresh: 1 }; }   /* 12-24 積分賽切到別的視窗：先讓電腦代打（07-z-away.js） */
      const now = Date.now(); if (now - burst.t > 1000) { burst.t = now; burst.n = 0; }
      if (++burst.n > 70) { burst.drop[t] = (burst.drop[t] || 0) + 1; if (!burst.noted && mainNet) { burst.noted = true; setTimeout(() => globalThis.errReport?.note('net', '一秒送超過 70 則，多的先不送（以前會被伺服器斷線）', { types: JSON.stringify(burst.drop).slice(0, 150), vm: VM.on ? 1 : 0 }), 1500); } return; }
      ws.send(JSON.stringify({ k: 'm', t, d }));
    },
    subscribe: (fn) => { onMsg = fn; },
    enter: async (info) => { mine = info; if (!closed && ws?.readyState === 1) ws.send(JSON.stringify({ k: 'enter', d: info })); },
    members: async () => [...members.values()],
    onPresence: (fn) => { onPres = fn; },
    close: (code = 1000) => { closed = true; bye = code; clearInterval(ping); NET_VIS.pokes.delete(poke); dropOld('bye'); try { ws.close(code, code === 1000 ? 'bye' : 'page gone'); } catch (e) { /* ignore */ } },
  };
}
// 連線設定：網站的 api/rt-config 回傳房間伺服器網址（Vercel 環境變數 RT_CF_URL）和先用哪一個（RT_PREFER：ably 預設／cf）
// 本機測試可以在網址加 &cf=ws://localhost:8787（加了就先用 Cloudflare）
let RT_CFG = undefined;
async function rtConfig() {
  if (RT_CFG !== undefined) return RT_CFG;
  const devCf = typeof DEV_LOCAL !== 'undefined' && DEV_LOCAL && new URLSearchParams(location.search).get('cf');   /* 本機開發：&cf=ws://localhost:8787 直接連本機房間伺服器 */
  if (devCf && /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(devCf)) return (RT_CFG = { cf: devCf, prefer: 'cf' });
  RT_CFG = { ...await rtSettings() };   // 12-28 js/servers.js：這台裝置記 6 小時、問不到就用記住的或寫好的台北（網站後台一天 10 萬次用完也進得了房間）
  /* 選伺服器：網址的 server（球隊戰）＞這台電腦選過的＞清單第一台 */
  if (Array.isArray(RT_CFG.servers) && RT_CFG.servers.length) { const s = pickServer(RT_CFG.servers); if (s && s.url) RT_CFG = { ...RT_CFG, cf: s.url, server: s }; }
  return RT_CFG;
}
// 選連線方式：&localnet＝同一個瀏覽器的分頁互傳；兩種都有設定時先用 prefer 那個（預設 Ably：台灣通常比較快），
// 連不上（例如 Ably 每月額度用完、被擋）就自動改用另一個——整個帳號額度用完時大家會一起換過去，同一間房還是看得到彼此
async function rtTransport(room, cid) {
  if (new URLSearchParams(location.search).has('localnet')) return localTransport(room, cid);
  const { cf, prefer } = await rtConfig();
  const tryCf = async () => cfTransport(room, cid, cf);
  if (cf && prefer === 'cf') { try { return await tryCf(); } catch (e) { NET.cfErr = String(e && e.message || e).slice(0, 40); /* 12-16：記下房間伺服器連不上的原因，進場失敗紀錄一起送 */
      /* 12-28 記住的網址可能是舊的（換主機）：重新問（5 分鐘最多一次），真的換了就先試新的，再不行才走 Ably */
      await rtSettings(true); RT_CFG = undefined; const now = (await rtConfig()).cf; if (now && now !== cf) { try { return await cfTransport(room, cid, now); } catch (e2) { NET.cfErr = String(e2 && e2.message || e2).slice(0, 40); } }
      console.info('[即時] 房間伺服器連不上，改用 Ably', e && e.message); } const tx = await ablyTransport(room, cid); tx.kind = 'ably-backup'; return tx; }
  try { const tx = await ablyTransport(room, cid); tx.kind = 'ably'; return tx; }
  catch (e) { if (!cf) throw e; console.info('[即時] Ably 連不上，改用房間伺服器', e && e.message); const tx = await tryCf(); tx.kind = 'cf-backup'; return tx; }
}
// 12-15 積分賽進場等太久失敗時，一起記下當時的連線狀態（下次就知道是連不上、沒人開場、還是隊友沒來）
window.rankedDiag = () => {
  let plan = null; try { plan = JSON.parse(sessionStorage.getItem('vb.ranked'))?.plan; } catch (_) { /* 沒有就算了 */ }
  const picks = Array.isArray(plan?.picks) ? plan.picks.filter(Boolean) : [], here = (id) => id === NET.me || NET.peers.has(id);
  return { err: [NET.cfErr, NET.joinErr].filter(Boolean).join(' / '), on: NET.on ? 1 : 0, kind: NET.tx?.kind || '', ph: ROOM?.snapshot?.flow?.phase || '', iHost: ROOM?.isHost ? 1 : 0, planHost: plan?.host ? (plan.host === NET.me ? 'me' : here(plan.host) ? 'in' : 'out') : '', ask: NET.rkAsk || 0,   /* 12-16 保險：直接請伺服器開了幾次 */ peers: NET.peers.size, real: picks.length, realIn: picks.filter(here).length, st: String($('room-status')?.textContent || '').slice(0, 40) };
};
function netStatus(msg, kind) { const el = $('room-status'); if (el) { el.textContent = msg; el.dataset.kind = kind || ''; } }
function roomCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s2 = ''; for (let i = 0; i < 5; i++) s2 += a[Math.floor(Math.random() * a.length)]; return s2; }
function inviteLink(room) { const u = new URL(location.href); u.searchParams.delete('debug'); u.searchParams.delete('host'); u.searchParams.set('room', room); return u.toString(); }
async function netJoin(room) {
  rankedPlacedOnCourt = false; window.__rankedPlacementReady = false;
  room = String(room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64);
  if (!room) { netStatus('請輸入房間代碼', 'warn'); return; }
  if (NET.on) netLeave(true);
  if (new URLSearchParams(location.search).get('ranked') === '1') {
    const me = new URLSearchParams(location.search).get('me') || '';
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(me)) { netStatus('配對代號無效，請回大廳重新配對', 'warn'); return; }
    NET.me = me;
  }
  NET.me = NET.me || 'p' + Math.random().toString(36).slice(2, 9);
  const typed = VBSettings.values.nickname;
  NET.name = [...(typed || '球友' + NET.me.slice(-3))].slice(0, 12).join('');

  netStatus('連線中…', 'busy');
  let tx;
  try { tx = await rtTransport(room, NET.me); }
  catch (e) { NET.joinErr = String(e && e.message || e).slice(0, 60); netStatus(e.message === 'noserver' ? '多人連線暫時無法使用，請稍後再試或回大廳進入練習模式' : e.message === 'denied' ? '目前無法加入這個房間，請稍後再試' : '連不上即時連線服務，請稍後再試（公司或學校網路可能擋住）', 'warn');
    /* 12-16 錯誤紀錄：同一支 iPhone 連三場配對都連不上就停在這裡，隊友等到失敗 → 積分賽每 4 秒自動再試，最多 6 次（進場最多等 75 秒） */
    if (new URLSearchParams(location.search).get('ranked') === '1' && (NET.joinTries = (NET.joinTries || 0) + 1) <= 6) setTimeout(() => { if (!NET.on) netJoin(room); }, 4000);
    return; }
  NET.tx = tx; NET.room = room; NET.on = true; NET.peers.clear();
  tx.subscribe((t, d, f) => (t === 'vc' || t === 'vc-ice' ? globalThis.vbVoice?.msg(t, d, f) : mgoneMsg(t, d, f) || netOnMessage(t, d, f)));   // 12-21 比賽語音的牽線訊息另外處理（07-z-voice.js）
  tx.onPresence((action, id, d) => { if (id === NET.me) return; if (action === 'leave' || action === 'absent') netDropPeer(id); else if (!netSubbed(id)) netPeer(id, d); renderMpList(); });
  let others;
  try { others = (await tx.members()).filter((m) => m.id !== NET.me); } catch (e) { tx.close(); NET.on = false; NET.tx = null; netStatus('進不了房間，請稍後再試', 'warn'); return; }
  if (others.length >= NET_MAX) { tx.close(); NET.on = false; NET.tx = null; netStatus(`房間 ${room} 已經滿了（最多 ${NET_MAX} 人）`, 'warn'); return; }
  const used = new Set(others.map((m) => m.c)), color = NET_COLORS.find((c) => !used.has(c)) || NET_COLORS[0];
  NET.color = color;
  ROOM = createRoomSettings({ id: NET.me, creator: new URLSearchParams(location.search).get('host') === '1', preferredHost: rankedPreferredHost(), count: roomDefaultCount(), courtOf: roomCourtOf, mainCourt: roomMainCourt, sideOf: roomSideOf, keepPlaying: () => netRanked() || (VM.on ? VM.hostId === 'srv' : srvRoom()),   /* 12-24 我還在載入、沒收到比賽：台北可能正在打，不能把大家收回等待 */ send: d => { if (NET.on && NET.tx) NET.tx.publish('room-settings', d); }, changed: (r) => { roomViewChanged(r); roomRulesChanged(r); } });
  if (!CUP_WATCH) await tx.enter({ n: NET.name, c: color, dv: matchMedia('(pointer: coarse)').matches ? (Math.min(screen.width, screen.height) < 700 ? 'phone' : 'tablet') : 'pc' });   /* 12-18 用什麼裝置（載入畫面名條旁的小圖示，js/device-icon.js 同一套分法） */
  SPAWN.early = others.map((m) => m.id);   // 比我早到的人：我排開時避開他們（07-z-room-spawn.js）
  for (const m of others) netPeer(m.id, m, true);   // 本來就在房裡的人不跳「進來了」
  netStatus(`已進入房間 ${room}（${others.length + 1}/${NET_MAX} 人）${tx.kind === 'cf' || tx.kind === 'ably' ? '' : '・備用線路（跟走主線路的人看不到彼此）'}`, 'ok');
  ROOM.start();
  if (tx.back?.flow && !others.length) ROOM.resume?.(tx.back);   // 12-25 房裡只有我一個真人：沒人能告訴我這場的設定，用伺服器留的
  if (tx.back) NET.tx.publish('room-match-sync', { fresh: 1 });   // 12-24 自訂房間比賽打到一半回來：跟伺服器要開賽資料，回自己的位置接著打
  if (CUP_WATCH) { cwStart(); NET.tx.publish('room-match-sync', {}); netStatus(`觀眾席・房間 ${room}`, 'ok'); return; }   // 12-18 盃賽觀眾：坐觀眾席、只要開賽資料（07-z-cup-watch.js）
  if (new URLSearchParams(location.search).get('ranked') === '1') {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem('vb.ranked')); } catch (_) {}
    const plan = saved?.room === room && saved?.me === NET.me ? saved.plan : null;
    const q = new URLSearchParams(location.search);
    let since = 0, started = false; const joinedAt = Date.now();
    // 12-11 使用者：「遊戲一結束，卻直接叫玩家繼續選位置」＝打完回到等待時，負責開場的人先回大廳 → 房主換成留下來的人，
    //   他的網頁以為「開場的人 15 秒都沒進來」就代開（fill，12-10 f809b9c）又開一次選位。這場打過（看過比賽中）就不再開選位、不再把人搬回站位；重新整理也記得（sessionStorage）
    const doneKey = 'vb.ranked.done';
    let played = (() => { try { return sessionStorage.getItem(doneKey) === room; } catch (_) { return false; } })();
    mgoneStart(q.has('back') || played, plan);   // 12-25 進來之前就開打的：打完了要說、帶回大廳（07-z-match-gone.js）
    NET.tx.publish('room-match-sync', { fresh: 1 });   /* 12-11 fresh＝剛打開網頁連回來（不是同一頁卡住）：伺服器不用等「換回冷卻」 */   /* 12-10 錯誤紀錄「配對球員沒有完成進場」：連回還在打的比賽、房間沒別人（沒人告訴我「比賽中」）→ 直接跟伺服器要開賽資料 */
    NET.rankedTimer = setInterval(() => {
      ROOM_UI?.render(); mgoneStep(); if (MGONE.done) return;
      // 2026-11-20 使用者：配對進場不要站在大廳門口——一進來就站到自己隊的半場（自己在配對名單上的那個位置）
      const court = state.items.find(i => i.type === 'vb');
      const flow = ROOM?.snapshot?.flow;
      if (!played && !rankedPlacedOnCourt && plan && flow?.phase === 'waiting') { if (rankedPlaceOnCourt(court, plan) && plan.cup) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); } }   /* 12-20 盃賽：最多等 10 分鐘，先站上場（不然 75 秒就「進場失敗」） */
      if (NET.cupFresh) { NET.cupFresh = 0; if (!VM.on) { played = false; VM.srvDone = false; try { sessionStorage.removeItem(doneKey); } catch (_) {} } }   // 12-25 盃賽打到一半人都走光：這場重新開
      const gone = plan?.cup && !played && !VM.on ? cupGone(plan) : [], wait4 = gone.length > 0 && !!plan.cup.hosted && !NET.cupGo && Date.now() >= cupWaitUntil(plan);
      if (plan?.cup && !played && (flow?.phase === 'waiting' || wait4)) {   /* wait4：選位時有一隊又走光了，也停下來等主辦（不然只看到連線中斷、主辦沒有鈕） */
        const ids = plan.picks.filter(Boolean), here = ids.filter(id => id === NET.me || NET.peers.has(id)).length, until = cupWaitUntil(plan), d = new Date(until);
        cupGoBtn(here < ids.length && !NET.cupGo && cupCanRun(plan.cup.id), gone.length === 1);   // 12-21 主辦才看得到「不等了，直接開打」
        const txt = here >= ids.length ? '人到齊了，馬上開打' : NET.cupGo ? '主辦說不等了，馬上開打' : CUPGO.ff ? CUPGO.ff : wait4 ? `${gone.map(t => plan.cup.tn?.[t] || '對手').join('、')}還沒有人進場・等主辦決定` : `等球員進場 ${here}/${ids.length}・最晚 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} 開打`;
        if (NET.cupWaitTxt !== txt) { NET.cupWaitTxt = txt; netStatus(txt); toast(txt, 2500); }
      }
      else if (flow?.phase === 'pick' && !rankedPlacedOnCourt && plan && rankedPlaceOnCourt(court, plan)) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
      else if (flow?.phase === 'playing' && !rankedPlacedOnCourt && rankedPlaceOnCourt(court, { picks: flow.picks, count: ROOM?.snapshot?.count || plan?.count })) { window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }
      if (!played && VM.on) { cupGoBtn(false);   /* 開打了：主辦的鈕收掉 */   /* 12-16：以前房間一到「比賽中」就算打過，但伺服器沒開成（VM 沒開）時保險也跟著停 → 改成真的開打了才算 */ played = true; try { sessionStorage.setItem(doneKey, room); } catch (_) {}
        if (plan?.cup) toast(`${String(plan.cup.name || '盃賽').slice(0, 20)}・${String(plan.cup.round || '').slice(0, 16)} 開打`, 4000); }   /* 12-20 使用者「沒有寫預賽第幾輪 或是複賽 決賽半決賽」 */
      if (played) return;   // 這場已經開打過：結束後不再自動開選位
      rankedStartGuard(court, plan);   // 12-16 等太久沒開賽：直接請伺服器開
      const fill = !!(ROOM?.isHost && q.get('host') !== '1' && !q.has('back') && !VM.on && plan?.host && plan.host !== NET.me && !NET.peers.has(plan.host) && Date.now() - joinedAt > 15000);   /* 12-10：負責開場的人 15 秒都沒進來（以前大家等 45 秒後進場失敗）→ 我代開 */
      if (!ROOM || (q.get('host') !== '1' && !fill) || !ROOM.isHost) return;
      if (!plan || !Array.isArray(plan.picks)) { netStatus('配對資料遺失，請回大廳重新配對', 'warn'); clearInterval(NET.rankedTimer); return; }
      const present = id => id === NET.me || NET.peers.has(id);
      if (started) {   // 選位中：晚到的隊友加進來一起選（以前超過 15 秒才進來就變觀眾、站在門口）
        if (ROOM.snapshot.flow.phase === 'pick' && typeof ROOM.addReady === 'function') for (const id of plan.picks) if (id && present(id) && !ROOM.snapshot.flow.ready.includes(id)) ROOM.addReady(id);
        return;
      }
      if (!since) since = Date.now();
      if ((!fill || plan.cup) && !plan.picks.every(id => id === null || present(id)) && (plan.cup ? cupHold(plan) : Date.now() - since < 30000)) return;   /* 盃賽：等到開房 10 分鐘 */   /* 等所有真人進場：最多 30 秒（載入慢的電腦以前 15 秒會被丟下） */
      if (!court || ROOM.snapshot.flow.phase !== 'waiting') return;
      if (typeof ROOM.startPlannedPick === 'function') {   /* 先選位置（只能選自己隊上的） */
        const lock = {}; plan.picks.forEach((id, i) => { if (id) lock[id] = i < plan.count ? 0 : 1; });
        started = ROOM.startPlannedPick({ lock, court: court.id, count: plan.count, lv: plan.lv, to: plan.to, bestOf: plan.bestOf, secs: 21, pre: plan.pre });   /* 2026-12-06：選位面板等進場動畫（到 100% 後停 5 秒）收掉才打開，多給 6 秒，看得到面板的時間還是約 15 秒 */
        return;
      }
      const picks = plan.picks.map(id => id && present(id) ? id : null);
      if (typeof ROOM.startPlanned !== 'function') { netStatus('房間流程尚未更新，請回大廳', 'warn'); clearInterval(NET.rankedTimer); return; }
      started = ROOM.startPlanned({ ...plan, picks, court: court.id });
    }, 250);
  }
  $('room-title').textContent = '房間 ' + room;
  renderMpList();
}
function netLeave(quiet) {
  vbWarmClear();
  globalThis.vbVoice?.stop();   // 12-21 語音：離開房間就斷、麥克風還給系統
  clearInterval(NET.rankedTimer);
  RoomChat.reset();
  for (const bubble of chatBubbles.values()) { clearTimeout(bubble.timer); scene.remove(bubble.label); bubble.label.element.remove(); }
  chatBubbles.clear();
  window.VBGameLobby?.leave();
  if (!NET.on) return;
  if (ROOM) { ROOM.close(); ROOM = null; } ROOM_VIEW.rule = 'free'; funModeChanged(null); if (!netRanked() && !new URLSearchParams(location.search).has('map')) mapSwitch('');
  try { NET.tx.close(NET.pageGone ? 4010 : 1000); } catch (e) { /* ignore */ }
  for (const id of [...NET.peers.keys()]) netDropPeer(id);
  NET.on = false; NET.tx = null; NET.ownBall = false;
  renderMpList();
  if (!quiet) netStatus('已離開房間', '');
}
function renderMpList() {
  const ul = $('room-list'); if (!ul) return;
  ul.innerHTML = NET.on ? [`<li><i style="background:${netColor(NET.color)}"></i>${esc(NET.name)}（你）</li>`, ...[...NET.peers.values()].map((p2) => `<li><i style="background:${netColor(p2.c)}"></i><span data-player="${esc(p2.n)}" title="按右鍵查看更多">${esc(p2.n)}</span></li>`)].join('') : '';
  $('room-count').textContent = `${NET.on ? NET.peers.size + 1 : 1} / 20 人 · 名單`;
  if (NET.on) netStatus(`房間 ${NET.room}：${NET.peers.size + 1}/${NET_MAX} 人${NET.tx && /backup/.test(NET.tx.kind || '') ? '・備用線路' : ''}`, 'ok');
}
// 對方的人形：身體顏色＝他的代表色，頭上有名字；手的姿勢跟著他（舉球舉高、墊球往前下）

// 所有玩家與 AI 統一使用內建人形；通用造型工具保留給後續外觀系統。
const myChar = () => (readLook() ? myLookCode() : normalizeLook(readLook()));   // 外觀＋裝備
// 我是不是左撇子（2026-12-14，捏臉頁「慣用手」）：扣球、發球、拋球的手和打點左右相反；一格會問好幾次，半秒看一次外觀就好
const MY_HAND = { t: -1e9, v: false };
function myLeft() { const now = performance.now(); if (now - MY_HAND.t > 500) { MY_HAND.t = now; const R = decodeLook(myChar()).real; MY_HAND.v = !!(R && R.hand); } return MY_HAND.v; }
// 卡通著色：三階明暗（亮、中、暗）；發光的部分不受光（會被泛光帶出光暈）
const TOON_RAMP = (() => { const t = new THREE.DataTexture(new Uint8Array([88, 165, 220, 255]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toonCache = new Map();
function toon(c, kind) {   // kind：'glow' 發光、'ds' 兩面都畫（敞開的外套、帽子內側）
  const k = c + (kind || ''); if (toonCache.has(k)) return toonCache.get(k);
  const m = kind === 'glow' ? new THREE.MeshBasicMaterial({ color: c, toneMapped: false }) : new THREE.MeshToonMaterial({ color: c, gradientMap: TOON_RAMP, side: kind === 'ds' ? THREE.DoubleSide : THREE.FrontSide });
  toonCache.set(k, m); return m;
}
const chGeo = new Map(), cg = (k, f) => { let q = chGeo.get(k); if (!q) { q = f(); chGeo.set(k, q); } return q; };
const latheGeo = (pts, seg = 18, p0 = 0, pl = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg, p0, pl);
// 四肢：從關節往下長 len；上粗下細、中段微鼓（肌肉）、兩端圓
const limbGeo = (r0, r1, len, bulge = 0.08) => cg(`limb${r0}|${r1}|${len}|${bulge}`, () => latheGeo([[0, -len - r1 * 0.9], [r1 * 0.75, -len - r1 * 0.62], [r1, -len], [((r0 + r1) / 2) * (1 + bulge), -len * 0.45], [r0, -len * 0.08], [r0 * 0.8, r0 * 0.5], [0, r0 * 0.85]], 14));
// 軀幹剖面 [高度, 半徑]（腰窄、胸寬、肩膀收進脖子）；女生肩窄、腰細
const TORSO = {
  m: [[-0.085, 0], [-0.08, 0.11], [0, 0.126], [0.08, 0.13], [0.18, 0.143], [0.28, 0.166], [0.35, 0.176], [0.402, 0.155], [0.432, 0.09], [0.445, 0.05], [0.447, 0]],
  f: [[-0.085, 0], [-0.08, 0.112], [0, 0.118], [0.08, 0.112], [0.18, 0.128], [0.28, 0.15], [0.35, 0.158], [0.4, 0.14], [0.43, 0.085], [0.445, 0.045], [0.447, 0]],
};
const torsoR = (P, y) => { for (let i = 1; i < P.length; i++) if (y <= P[i][0]) { const [ya, ra] = P[i - 1], [yb, rb] = P[i], t = (y - ya) / (yb - ya || 1); return ra + (rb - ra) * t; } return 0; };
// 同一個身形放大 d 的一段（衣服、配色條）：y0～y1
const torsoBand = (P, y0, y1, d, n = 8, rMin = 0) => { const pts = []; for (let i = 0; i <= n; i++) { const y = y0 + ((y1 - y0) * i) / n; pts.push([Math.max(rMin, torsoR(P, Math.max(-0.07, y))) + d, y]); } return pts; };
// 同一個部位、同一個材質的小零件合併成一個（一個人約 40 次繪製，不然會上百次）
function chMerge(top) {
  const groups = []; top.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const grp of groups) {
    const byM = new Map();
    for (const o of grp.children) if (o.isMesh) { o.updateMatrix(); if (!byM.has(o.material)) byM.set(o.material, []); byM.get(o.material).push(o); }
    for (const [m, list] of byM) {
      if (list.length < 2) continue;
      const geos = list.map((o) => { const q = (o.geometry.index ? o.geometry : o.geometry).clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') q.deleteAttribute(k); q.applyMatrix4(o.matrix); return q; });
      const mg = mergeGeometries(geos); geos.forEach((q) => q.dispose()); if (!mg) continue;
      for (const o of list) grp.remove(o);
      grp.add(new THREE.Mesh(mg, m));
    }
  }
  top.traverse((o) => { if (o.isMesh) o.castShadow = true; });
}
// 頭（hc＝頭骨中心）：橢球半徑
const HRX = 0.118, HRY = 0.13, HRZ = 0.122;
// 頭髮：頭頂、後腦兩片髮殼＋一束一束的髮絲（瀏海、側邊、後面）＋各髮型的馬尾、雙馬尾、包頭、捲髮、辮子、刺刺
const HAIR = {
  pony: { bangs: 7, bang: 0.06, side: 0.15, back: 0.09, n: 9, pony: 0.46, ponyEl: 0.95 },
  long: { bangs: 6, bang: 0.065, sweep: 0.15, side: 0.3, back: 0.4, n: 11 },
  twists: { cap: 1.2, curls: 46, curlR: 0.024, side: 0.02 },
  braids: { cap: 1.15, side: 0.06, back: 0.08, n: 7, braids: 5 },
  short: { cap: 1.12, bangs: 6, bang: 0.04, side: 0.035, back: 0.05, n: 9, top: 7 },
  spiky: { cap: 1.12, bangs: 5, bang: 0.07, sweep: 0.2, side: 0.05, back: 0.07, n: 9, spikes: 13, spike: 0.1 },
  slick: { cap: 1.0, back: 0.04, n: 9, slick: true },
  pigtails: { bangs: 7, bang: 0.06, side: 0.1, back: 0.08, n: 9, pig: 0.44 },
  messy: { cap: 1.12, bangs: 6, bang: 0.07, side: 0.06, back: 0.07, n: 9, spikes: 10, spike: 0.075 },
  wavy: { bangs: 4, bang: 0.07, sweep: -0.35, side: 0.2, back: 0.24, n: 11, wave: true },
  afro: { cap: 1.25, curls: 70, curlR: 0.03, puffs: true },
  bob: { bangs: 9, bang: 0.065, side: 0.15, back: 0.13, n: 11 },
  bun: { bangs: 6, bang: 0.055, side: 0.07, back: 0.06, n: 9, bun: true },
};
function makeChibi(C) {
  const g = new THREE.Group(), body = new THREE.Group(), root = new THREE.Group(); g.add(body); body.add(root);
  const fem = !!C.fem, P = fem ? TORSO.f : TORSO.m, T = toon, rnd = (() => { let x = 0; for (const ch of C.name) x = (x * 31 + ch.charCodeAt(0)) % 9973; return () => ((x = (x * 9301 + 49297) % 233280) / 233280); })();
  const add = (geo, m, x = 0, y = 0, z = 0, parent = root, s) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (s) o.scale.set(s[0], s[1], s[2]); parent.add(o); return o; };
  const sph = (r, m, x, y, z, parent, s, ws = 14, hs = 10) => add(cg(`s${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs)), m, x, y, z, parent, s);
  const cyl = (r0, r1, h, m, x, y, z, parent, s, open) => add(cg(`c${r0}|${r1}|${h}|${!!open}`, () => new THREE.CylinderGeometry(r0, r1, h, 16, 1, !!open)), m, x, y, z, parent, s);
  const box = (w, h, d, m, x, y, z, parent) => add(cg(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)), m, x, y, z, parent);
  const tor = (R, r, m, x, y, z, parent, s, rx = Math.PI / 2) => { const o = add(cg(`t${R}|${r}`, () => new THREE.TorusGeometry(R, r, 8, 30)), m, x, y, z, parent, s); o.rotation.x = rx; return o; };
  const skin = T(C.skin), top = T(C.top[0]), ac = T(C.top[1]), J = C.jk;
  // ---- 腿：大腿、護膝、小腿、襪子、鞋（鞋面＋鞋底）；長褲就整條褲管、短褲是大腿上一截
  const pantsM = C.pants && !C.shorts ? T(C.pants) : null, shortsM = T(C.shorts || C.pants || '#2B2B2B'), legM = pantsM || skin;
  const shoeM = T(C.shoe[0]), soleM = T(C.shoe[1] || '#F2F2F0'), padM = T(C.pad || '#24262C');
  const legs = [], knees = [], feet = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.092, 0.98, 0); root.add(hip);
    add(limbGeo(pantsM ? 0.088 : 0.08, pantsM ? 0.068 : 0.06, 0.46), legM, 0, 0, 0, hip);
    if (!pantsM) cyl(0.09, 0.085, 0.2, shortsM, 0, -0.07, 0, hip);
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    add(limbGeo(pantsM ? 0.068 : 0.06, pantsM ? 0.052 : 0.043, 0.46, 0.14), legM, 0, 0, 0, knee);
    sph(0.07, padM, 0, -0.01, 0.024, knee, [1, 1.1, 0.72]);   // 護膝
    if (!pantsM && !C.boots) cyl(0.049, 0.046, 0.13, T('#F2F2F0'), 0, -0.39, 0, knee);   // 襪子
    const ank = new THREE.Group(); ank.position.y = -0.46; knee.add(ank);
    if (C.boots) cyl(0.062, 0.058, 0.2, shoeM, 0, 0.06, 0.004, ank);   // 靴筒
    sph(0.058, shoeM, 0, -0.02, 0.05, ank, [0.95, 0.72, 2.05]);   // 鞋面
    box(0.104, 0.026, 0.25, soleM, 0, -0.047, 0.046, ank);   // 鞋底
    legs.push(hip); knees.push(knee); feet.push(ank);
  }
  add(latheGeo([[0, 0.875], [0.12, 0.88], [0.152, 0.93], [0.152, 1.0], [0.132, 1.06], [0, 1.066]]), pantsM || shortsM, 0, 0, 0, root, [1, 1, 0.78]);   // 骨盆／褲頭
  if (C.belt) { tor(0.14, 0.014, T(C.belt), 0, 1.035, 0, root, [1, 0.78, 1]); box(0.05, 0.035, 0.012, T('#C9C2B0'), 0, 1.035, 0.112, root); }
  if (J && J.len === 'coat') {   // 長大衣下擺：從腰到膝蓋，前面敞開
    const cp = []; for (let i = 0; i <= 6; i++) cp.push([0.24 - (0.075 * i) / 6, 0.5 + (0.46 * i) / 6]);
    add(latheGeo(cp, 22, 0.62, Math.PI * 2 - 1.24), T(J.c, 'ds'), 0, 0, 0, root, [1, 1, 0.82]);
    for (const s of [-1, 1]) add(latheGeo(cp.map(([r, y]) => [r + 0.004, y]), 2, s > 0 ? 0.62 : Math.PI * 2 - 0.62 - 0.1, 0.1), T(J.c2 || J.c, 'ds'), 0, 0, 0, root, [1, 1, 0.82]);
  }
  // ---- 上身：有腰身的軀幹（前後扁）＋胸前配色＋外套
  const spine = new THREE.Group(); spine.position.y = 1.03; root.add(spine);
  const tz = [1, 1, 0.72];
  add(latheGeo(P.map(([y, r]) => [r, y]), 20), top, 0, 0, 0, spine, tz);
  add(latheGeo(torsoBand(P, 0.25, 0.285, 0.004, 3), 20, -1.1, 2.2), ac, 0, 0, 0, spine, tz);   // 胸前一條配色
  add(latheGeo(torsoBand(P, -0.02, 0.4, 0.005, 10), 3, -0.035, 0.07), ac, 0, 0, 0, spine, tz);   // 中線拉鍊
  if (C.collarTop) add(latheGeo([[0.068, 0.41], [0.07, 0.48], [0.074, 0.5]], 16), top, 0, 0, 0, spine);
  if (J) {
    const gap = J.open ? 0.4 : 0, yb = J.len === 'short' ? 0.12 : -0.17, jm = T(J.c, 'ds'), j2 = T(J.c2 || J.c, 'ds');
    const pts = torsoBand(P, yb, 0.43, 0.018, 14, 0).map(([r, y]) => [y < 0.02 ? Math.max(r, 0.172) : r, y]);
    add(latheGeo(pts, 22, gap, Math.PI * 2 - gap * 2), jm, 0, 0, 0, spine, tz);
    if (gap) for (const s of [-1, 1]) add(latheGeo(pts.map(([r, y]) => [r + 0.003, y]), 2, s > 0 ? gap : Math.PI * 2 - gap - 0.12, 0.12), j2, 0, 0, 0, spine, tz);   // 門襟滾邊
    else add(latheGeo(pts.map(([r, y]) => [r + 0.003, y]), 2, -0.03, 0.06), j2, 0, 0, 0, spine, tz);
    add(latheGeo(torsoBand(P, yb, yb + 0.03, 0.022, 2, 0).map(([r, y]) => [y < 0.02 ? Math.max(r, 0.176) : r, y]), 22, gap, Math.PI * 2 - gap * 2), j2, 0, 0, 0, spine, tz);   // 下擺收邊
    if (J.collar === 'high') add(latheGeo([[0.074, 0.405], [0.08, 0.47], [0.088, 0.515]], 18, gap ? 0.55 : 0, gap ? Math.PI * 2 - 1.1 : Math.PI * 2), j2, 0, 0, 0, spine);
    if (J.collar === 'fur') tor(0.105, 0.04, T(J.fur || '#E3E0D6'), 0, 0.42, -0.01, spine, [1, 0.78, 1]);
    if (J.collar === 'hood') sph(0.105, jm, 0, 0.405, -0.11, spine, [1.2, 0.62, 0.7]);
  }
  // ---- 手：肩頭、上臂（短袖露手臂／長袖）、前臂、手掌（掌心朝身體）＋拇指
  const slvM = J ? T(J.c) : C.sleeve ? T(C.sleeve) : C.metal ? skin : null, glM = C.gl ? T(C.gl) : skin, bio = C.bionic ? T(C.bionic) : null, ar = bio ? 1.3 : 1;
  const arms = [], elbows = [], hands = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * (fem ? 0.178 : 0.194), 0.392, 0); spine.add(sh);
    sph(0.054 * (bio ? 1.25 : 1), bio || slvM || top, 0, -0.012, 0, sh);
    const t = slvM ? 0.008 : 0;
    add(limbGeo(0.05 * ar + t, 0.041 * ar + t, 0.33, 0.12), bio || slvM || skin, 0, 0, 0, sh);
    if (!slvM && !bio) cyl(0.064, 0.06, 0.12, top, 0, -0.045, 0, sh);   // 短袖
    if (C.pads) sph(0.078, T(C.pads), 0, 0.035, 0, sh, [1, 0.6, 1.05]);
    const el = new THREE.Group(); el.position.y = -0.33; sh.add(el);
    add(limbGeo(0.042 * ar + t, 0.033 * ar + t * 1.2, 0.3, 0.14), bio || slvM || skin, 0, 0, 0, el);
    if (slvM && J && J.c2) cyl(0.047, 0.047, 0.03, T(J.c2), 0, -0.28, 0, el);   // 袖口
    if (C.wrist) tor(0.043 * ar, 0.011, T(C.wrist, 'glow'), 0, -0.24, 0, el);
    const hd = new THREE.Group(); hd.position.y = -0.3; el.add(hd);
    sph(0.05, glM, 0, -0.048, 0.004, hd, [0.48 * ar, 1.12, 0.9]);
    sph(0.017, glM, sx * -0.004, -0.028, 0.036, hd, [0.8, 1.7, 0.85]);
    arms.push(sh); elbows.push(el); hands.push(hd);
  }
  // ---- 頭：脖子、頭骨＋下巴臉頰、耳朵、鼻子；臉：眼白、虹膜、瞳孔、反光、上睫毛、眉毛、嘴
  cyl(0.046, 0.052, 0.12, C.metal ? T('#3A4048') : skin, 0, 0.47, 0, spine);
  const head = new THREE.Group(); head.position.y = 0.5; spine.add(head);
  const hc = new THREE.Group(); hc.position.set(0, 0.132, 0.006); hc.scale.setScalar(1.08); head.add(hc);   // 頭稍微大一點（遠遠看也認得出臉）
  if (!C.metal) {
    sph(1, skin, 0, 0, 0, hc, [HRX, HRY, HRZ], 26, 18);
    sph(1, skin, 0, -0.055, 0.022, hc, [0.092, 0.08, 0.098], 22, 14);
    for (const sx of [-1, 1]) sph(0.03, skin, sx * HRX * 0.96, -0.015, -0.006, hc, [0.42, 1, 0.75]);
    const ns = add(cg('nose', () => new THREE.ConeGeometry(0.012, 0.028, 8)), skin, 0, -0.033, 0.121, hc); ns.rotation.x = Math.PI / 2;
  }
  const dk = T('#1C1A1E'), browM = T(C.hair ? C.hair[1] : '#3A2C22');
  if (!C.faceless) {
    const iris = T(C.eyes, C.glow ? 'glow' : ''), wh = T('#FBFBF8'), hl = T('#FFFFFF', 'glow');
    for (const sx of [-1, 1]) {
      const ex = sx * 0.043, ey = -0.004, ez = 0.108;
      sph(1, wh, ex, ey, ez, hc, [0.026, 0.021, 0.012]);
      sph(1, iris, ex, ey - 0.001, ez + 0.007, hc, [0.0145, 0.0168, 0.008]);
      sph(1, dk, ex, ey - 0.001, ez + 0.0105, hc, [0.0068, 0.0085, 0.004]);
      sph(1, hl, ex + 0.0055, ey + 0.0065, ez + 0.0125, hc, [0.0036, 0.0036, 0.002]);
      const lid = box(0.054, fem ? 0.008 : 0.006, 0.01, dk, ex, ey + 0.0195, ez + 0.003, hc); lid.rotation.z = sx * -0.12;
      const br = box(0.044, 0.008, 0.008, browM, ex + sx * 0.002, ey + 0.043, ez + 0.003, hc); br.rotation.z = sx * (C.brow ?? -0.08);
    }
    box(0.03, 0.005, 0.006, T('#8E4B45'), 0, -0.078, 0.114, hc);
  }
  // ---- 頭髮
  if (C.hair) {
    const H = HAIR[C.hair[0]] || HAIR.short, hm = T(C.hair[1]), sm = C.hair[2] ? T(C.hair[2]) : hm, up = new THREE.Vector3(0, 1, 0);
    const S = (az, el, k = 1.04) => new THREE.Vector3(HRX * Math.sin(az) * Math.cos(el) * k, HRY * Math.sin(el) * k, HRZ * Math.cos(az) * Math.cos(el) * k);
    const lockGeo = (len, w) => cg(`L${len.toFixed(3)}|${w.toFixed(3)}`, () => { const q = new THREE.ConeGeometry(w, len, 7); q.rotateX(Math.PI); q.translate(0, -len / 2, 0); return q; });
    const lock = (p, dir, len, w, m = hm, flat = 0.55) => {   // 一束頭髮：從 p 往 dir 長，扁的那面貼著頭
      const o = add(lockGeo(len, w), m, p.x, p.y, p.z, hc), Y = dir.clone().normalize().negate(), n = p.clone().normalize(), Z = n.sub(Y.clone().multiplyScalar(n.dot(Y))); if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1); Z.normalize();
      o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z)); o.scale.z = flat; return o;
    };
    const k = 1.055, capT = H.cap || 1.12;
    add(cg(`hcap${capT}`, () => new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, capT)), hm, 0, 0.004, -0.004, hc, [HRX * k, HRY * k, HRZ * k]);
    add(cg(`hback${H.back > 0.2 ? 2.3 : 1.85}`, () => new THREE.SphereGeometry(1, 28, 16, Math.PI - 0.62, Math.PI + 1.24, 0, H.back > 0.2 ? 2.3 : 1.85)), hm, 0, 0.004, -0.008, hc, [HRX * k, HRY * k, HRZ * k]);
    if (H.bangs) for (let i = 0; i < H.bangs; i++) {
      const u = i / (H.bangs - 1) - 0.5, az = u * 1.55 + (H.sweep || 0) * 0.25, p = S(az, 0.6, 1.05);
      lock(p, new THREE.Vector3(Math.sin(az) * 0.3 + (H.sweep || 0) * (0.6 + u), -1, 0.34), H.bang * (0.8 + rnd() * 0.45), 0.03, i === 1 && C.hair[2] ? sm : hm);
    }
    if (H.side) for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const az = sx * (1.2 + i * 0.25), p = S(az, 0.42, 1.05); lock(p, new THREE.Vector3(Math.sin(az) * 0.12, -1, 0.06 - i * 0.06), H.side * (0.85 + rnd() * 0.3) + 0.03, 0.036); }
    if (H.back) for (let i = 0; i < (H.n || 9); i++) { const az = 1.9 + (i / ((H.n || 9) - 1)) * (Math.PI * 2 - 3.8), p = S(az, 0.32, 1.05); lock(p, new THREE.Vector3(Math.sin(az) * (H.wave ? 0.3 : 0.14), -1, Math.cos(az) * (H.back > 0.2 ? 0.42 : 0.22)), H.back * (0.85 + rnd() * 0.3) + 0.04, 0.045, i === 2 && C.hair[2] ? sm : hm); }
    if (H.top) for (let i = 0; i < H.top; i++) { const az = (i / H.top) * Math.PI * 2, p = S(az, 1.15, 1.04); lock(p, p.clone().normalize().add(new THREE.Vector3(0, 0.3, 0.4)), 0.06, 0.035); }
    if (H.spikes) for (let i = 0; i < H.spikes; i++) { const az = (i / H.spikes) * Math.PI * 2 + rnd() * 0.3, el = 0.75 + rnd() * 0.6, p = S(az, el, 1.02); lock(p, p.clone().normalize().add(new THREE.Vector3(0, 0.6, -0.25)), H.spike * (0.8 + rnd() * 0.5), 0.04, i % 4 === 0 && C.hair[2] ? sm : hm, 0.7); }
    if (H.curls) for (let i = 0; i < H.curls; i++) {   // 捲髮／小辮子：一顆一顆貼在頭上（臉的前面不放）
      const az = rnd() * Math.PI * 2, el = 0.15 + rnd() * 1.35; if (Math.cos(az) > 0.55 && el < 0.85) continue;
      const p = S(az, el, 1.08 + (H.puffs ? 0.12 : 0)); sph(H.curlR, i % 7 === 0 && C.hair[2] ? sm : hm, p.x, p.y, p.z, hc);
    }
    if (H.puffs) for (const sx of [-1, 1]) { const p = S(sx * 1.1, 0.95, 1.35); sph(0.085, hm, p.x, p.y, p.z, hc); }
    if (H.pony) { const p = S(Math.PI, H.ponyEl, 1.04); sph(0.034, sm, p.x, p.y, p.z, hc); lock(p, new THREE.Vector3(0, -1, -0.45), H.pony, 0.05, hm, 0.75); }
    if (H.pig) for (const sx of [-1, 1]) { const p = S(sx * 2.15, 0.62, 1.06); sph(0.03, T('#59E0FF', 'glow'), p.x, p.y, p.z, hc); lock(p, new THREE.Vector3(sx * 0.35, -1, -0.15), H.pig, 0.05, hm, 0.8); }
    if (H.bun) { const p = S(Math.PI, 0.85, 1.22); sph(0.06, hm, p.x, p.y, p.z, hc); }
    if (H.braids) for (let i = 0; i < H.braids; i++) { const az = Math.PI + (i - (H.braids - 1) / 2) * 0.32, p = S(az, 0.2, 1.05); for (let j = 0; j < 6; j++) sph(0.019, hm, p.x + Math.sin(az) * 0.01 * j, p.y - 0.045 * j, p.z - 0.012 * j, hc); sph(0.012, T('#E8C35A'), p.x, p.y - 0.28, p.z - 0.07, hc); }
    void up;
  }
  // ---- 配件
  for (const [kind, col] of C.acc || []) {
    const am = T(col), gm = T(col, 'glow');
    if (kind === 'beanie') { add(cg('beanie', () => new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, 1.4)), am, 0, 0.02, -0.006, hc, [HRX * 1.16, HRY * 1.14, HRZ * 1.16]); tor(HRX * 1.13, 0.024, am, 0, 0.045, -0.004, hc, [1, HRZ / HRX, 1]); }
    if (kind === 'cap') { add(cg('capdome', () => new THREE.SphereGeometry(1, 26, 14, 0, Math.PI * 2, 0, 1.45)), am, 0, 0.012, -0.004, hc, [HRX * 1.14, HRY * 1.1, HRZ * 1.14]); const b = add(cg('capbrim', () => new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20, 1, false, -Math.PI / 2, Math.PI)), am, 0, 0.05, 0.08, hc, [1, 1, 0.9]); b.rotation.x = 0.12; }
    if (kind === 'goggles') { tor(HRX * 1.12, 0.013, T('#2B2B2B'), 0, 0.075, -0.004, hc, [1, HRZ / HRX, 1]); for (const sx of [-1, 1]) sph(0.034, T('#FFB25A', 'glow'), sx * 0.047, 0.088, HRZ * 1.02, hc, [1, 0.8, 0.5]); }
    if (kind === 'glassesRound') { for (const sx of [-1, 1]) tor(0.024, 0.0045, am, sx * 0.043, -0.004, 0.124, hc, undefined, 0); box(0.035, 0.005, 0.005, am, 0, 0.004, 0.126, hc); }
    if (kind === 'glassesRect') for (const sx of [-1, 1]) { box(0.05, 0.03, 0.004, new THREE.MeshBasicMaterial({ color: '#B9D6FF', transparent: true, opacity: 0.35 }), sx * 0.043, -0.004, 0.124, hc); box(0.052, 0.006, 0.006, am, sx * 0.043, 0.012, 0.125, hc); }
    if (kind === 'headband') tor(HRX * 1.08, 0.014, am, 0, 0.07, -0.004, hc, [1, HRZ / HRX, 1], Math.PI / 2 - 0.15);
    if (kind === 'gasMask') { sph(1, am, 0, -0.05, 0.05, hc, [0.098, 0.065, 0.085]); for (const sx of [-1, 1]) { const c2 = cyl(0.026, 0.026, 0.045, T('#1E2A20'), sx * 0.06, -0.07, 0.1, hc); c2.rotation.z = sx * 1.1; } sph(0.012, T('#4CC66A', 'glow'), 0, -0.06, 0.134, hc); }
    if (kind === 'faceMask') { sph(1, am, 0, -0.012, 0.035, hc, [0.112, 0.125, 0.098]); sph(0.011, T(C.eyes, 'glow'), 0, 0.012, 0.133, hc); box(0.09, 0.006, 0.006, T('#BFB9AC'), 0, -0.055, 0.128, hc); }
    if (kind === 'hat') { cyl(0.22, 0.22, 0.014, am, 0, 0.085, 0, hc); cyl(0.12, 0.128, 0.11, am, 0, 0.15, 0, hc); cyl(0.13, 0.13, 0.02, T('#7A6A5A'), 0, 0.1, 0, hc); }
    if (kind === 'beret') { const o = cyl(HRX * 1.18, HRX * 1.08, 0.06, am, 0.03, 0.115, -0.01, hc); o.rotation.z = -0.28; tor(HRX * 1.05, 0.012, T('#2B2B2B'), 0, 0.075, -0.004, hc, [1, HRZ / HRX, 1]); }
    if (kind === 'beard') { add(cg('beard', () => new THREE.SphereGeometry(1, 22, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)), am, 0, -0.035, 0.03, hc, [0.098, 0.1, 0.1]); box(0.075, 0.016, 0.02, am, 0, -0.058, 0.118, hc); }
    if (kind === 'beardShort') { add(cg('beard', () => new THREE.SphereGeometry(1, 22, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5)), am, 0, -0.045, 0.026, hc, [0.094, 0.072, 0.1]); }
    if (kind === 'goatee') { box(0.03, 0.035, 0.016, am, 0, -0.1, 0.105, hc); box(0.05, 0.008, 0.01, am, 0, -0.063, 0.118, hc); }
    if (kind === 'robotHead') {
      const mm = T('#9AA4AE'), md = T('#3A4048');
      add(cg('rbox', () => new THREE.BoxGeometry(0.22, 0.22, 0.22, 2, 2, 2)), mm, 0, 0.01, 0, hc);
      box(0.24, 0.07, 0.03, md, 0, 0.0, 0.11, hc); box(0.19, 0.035, 0.012, gm, 0, 0.0, 0.127, hc);   // 面罩＋發光的眼
      cyl(0.012, 0.012, 0.08, md, 0.07, 0.15, -0.02, hc); sph(0.016, gm, 0.07, 0.19, -0.02, hc);
      box(0.24, 0.03, 0.2, md, 0, 0.12, 0, hc);
    }
    if (kind === 'hoodUp') { add(cg('hoodUp', () => new THREE.SphereGeometry(1, 26, 18, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, 2.25)), T(col, 'ds'), 0, 0.012, -0.012, hc, [0.165, 0.175, 0.17]); add(cg('hoodTip', () => new THREE.ConeGeometry(0.12, 0.2, 14)), am, 0, 0.13, -0.09, hc).rotation.x = -0.75; }
    if (kind === 'bionicEye') { tor(0.022, 0.006, T('#2B2B2B'), -0.043, -0.004, 0.122, hc, undefined, 0); sph(0.012, gm, -0.043, -0.004, 0.124, hc); }
    if (kind === 'earrings') for (const sx of [-1, 1]) sph(0.011, am, sx * HRX * 0.98, -0.055, 0.0, hc);
    if (kind === 'butterfly') for (const sx of [-1, 1]) { const o = sph(0.03, gm, 0.075 + sx * 0.022, 0.1, 0.06, hc, [1, 0.7, 0.25]); o.rotation.z = sx * 0.5; }
    if (kind === 'orb') sph(0.032, gm, 0, 0.33, 0.13, spine);
    if (kind === 'bolt') for (const sx of [-1, 1]) { const o = box(0.016, 0.24, 0.016, gm, sx * 0.13, 0.17, 0.085, spine); o.rotation.z = sx * 0.35; }
  }
  chMerge(g);
  return { g, body, root, spine, head, hc, arms, elbows, hands, legs, knees, feet, phase: 0, rig: true, L1: 0.46, L2: 0.52, hipH: 0.98, chibi: true };
}
// 別人比賽以外穿的球衣：球隊球衣（物件）或個人球衣（代碼字串，J4）；格式不對就當沒穿
const tjOk = (j) => (typeof j === 'string' ? (decodeJersey(j) ? { design: j } : null) : j && typeof j === 'object' && Number.isInteger(j.tee) && j.tee >= 0 && j.tee < 5 ? { tee: j.tee } /* 12-07 限量黑 T；4＝盃賽獎品 2027 */ : j && typeof j === 'object' && /^#[0-9a-fA-F]{6}$/.test(j.body || '') ? { name: String(j.name || '').slice(0, 12), body: j.body, trim: j.trim, num: j.num } : null);
// 自己穿的球衣（送給別人用）：每秒最多讀一次本機設定；個人球衣送代碼字串、球隊球衣送物件、沒穿送 0
function myWornForNet(now) {
  if (!NET.worn || now - NET.worn.at > 1000) { const w = readWornJersey(); NET.worn = { at: now, v: w ? (w.design || w) : 0 }; }
  return NET.worn.v;
}
function makeAvatar(color, ch, team = -1, tj = null, soon = false) {   // tj＝自己的球衣（12-07 起比賽中也穿，不受隊服規定）；soon＝新角色排隊做（開賽一次十幾個人，12-12 開局卡頓）
  const kitArg = tj || teamKit(team), look = decodeLook(ch);
  const av = makeToyAvatar(look, kitArg);
  av.g.scale.setScalar(AV_SCALE);   // 遊戲裡整個人放大一點（維持 Q 版比例；捏臉畫面不放大）
  av.gameKit = teamKit(team); av.left = !!(look.real && look.real.hand);   // 左撇子：有分左右手的動作整個對調（avDrive）
  if (REAL_ON && soon) av.realSoon = attachRealSoon(av, look, kitArg, 1, () => avInScene(av), () => REAL_AVS.add(av));
  else if (REAL_ON && attachReal(av, look, kitArg, 1)) REAL_AVS.add(av);   // 新角色：公仔照舊在算（看不見），新角色每一格跟著它擺姿勢（js/avatar-real.js）
  return av;
}
function avInScene(av) { let o = av.g; while (o.parent) o = o.parent; return o === scene; }
let rankedPreview = null;
window.rankedPeerLook = (id, late) => { const p = NET.peers.get(id); return p && (late || p.tj !== undefined) ? p.ch || null : null; };   // 12-25：外觀每次都送、球衣最多 4 秒才送一次 → 球衣也到了才算知道（以前先畫成隊服，之後不會重畫）；late＝不能再等，沒球衣也先畫
window.rankedPeerDev = (id) => NET.peers.get(id)?.dv || '';   // 12-18 載入畫面名條旁的裝置圖示
window.rankedPeerTj = (id) => tjOk(NET.peers.get(id)?.tj);   // 12-07 載入畫面也穿對方自己的球衣   // 新載入畫面（js/match-loading.js）用：連線玩家的外觀
window.renderRankedLoadingCharacters = () => {
  try {
    const data = JSON.parse(sessionStorage.getItem('vb.ranked') || 'null'), plan = data?.plan;
    const canvas = $('rl-character-canvas'); if (!plan || !canvas) return;
    const count = plan.count || 2, six = count > 2, n = count, me = new URLSearchParams(location.search).get('me');
    const mySlot = plan.picks?.indexOf(me) ?? -1, home = mySlot >= 0 ? Math.floor(mySlot / n) : 0, order = [home, 1 - home];
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!rankedPreview) {
      const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
      gl.setPixelRatio(dpr); gl.setSize(canvas.clientWidth, canvas.clientHeight, false); gl.outputColorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4df, 0x34435b, 2.1)); const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-4, 8, 10); sc.add(key);
      const cam = new THREE.OrthographicCamera(-5, 5, 3.1, -3.1, 0.1, 60); cam.position.set(0, 1.45, 24); cam.lookAt(0, 1.45, 0);
      rankedPreview = { gl, sc, cam, made: '' };
    }
    const R = rankedPreview; R.gl.setPixelRatio(dpr); R.gl.setSize(canvas.clientWidth, canvas.clientHeight, false);
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight), halfH = six ? 4.4 : 3.2, halfW = halfH * aspect;
    R.cam.left = -halfW; R.cam.right = halfW; R.cam.top = halfH; R.cam.bottom = -halfH; R.cam.updateProjectionMatrix();
    const stamp = JSON.stringify({ picks: plan.picks, me, peers: [...NET.peers].map(([id, p]) => [id, p.ch || '', p.tj || 0]) });
    if (R.made !== stamp) {
      while (R.sc.children.length > 2) R.sc.remove(R.sc.children[R.sc.children.length - 1]);
      const edge = matchMedia('(max-width: 900px)').matches ? .99 : .98;
      for (let shown = 0; shown < 2; shown++) {
        const t = order[shown];
        for (let k = 0; k < n; k++) {
          const slot = t * n + k, id = plan.picks?.[slot], peer = id === me ? null : NET.peers.get(id);
          const look = (id ? (id === me ? myChar() : peer?.ch) : null) || aiLook(plan.roster?.[slot]?.bid || (id ? `loading-${id}` : `ai${t}${k}`));   // 12-14 使用者：載入畫面跟遊戲裡同名字的人長得不一樣 → 照帳號（bid）
          const av = makeAvatar(t ? '#22A99B' : '#F28A3D', look, t, id === me ? readWornJersey() : tjOk(peer?.tj)), g = av.g;
          const x = six
            ? -halfW * edge + (2 * halfW * edge) * (k + .5) / n
            : (shown ? 1 : -1) * halfW * (shown ? (k ? .72 : .28) : (k ? .28 : .72));
          g.position.set(x, six ? (shown ? -1.55 : 1.55) : -0.15, 0); g.rotation.y = 0; g.scale.multiplyScalar(six ? 1.45 : 2.0); R.sc.add(g);
          const portrait = document.querySelector(`#ranked-loading [data-roster-slot="${slot}"] .rl-avatar`);
          if (portrait && portrait.dataset.look !== look) portrait.dataset.look = look;
        }
      }
      R.made = stamp;
    }
    window.renderRankedLoadingPortraits?.();
    R.gl.render(R.sc, R.cam);
  } catch (e) { console.warn('[配對載入角色] 顯示失敗', e); }
};
addEventListener('resize', () => { if (rankedPreview) window.renderRankedLoadingCharacters(); });
// 新角色不要伸進排球網（只動畫面）：每面排球場的網子（場地中線、左右各 5.5 m、上緣 2.43 m）
let NET_SEG = null, NET_SEG_F = -1;   // 同一張畫面每個人都問兩次、答案一樣：一張只算一次（12-25 省計算）
setRealObstacles(() => { if (!NET_SEG || NET_SEG_F !== frameNo) { NET_SEG_F = frameNo; NET_SEG = state ? state.items.filter((it) => { const def = CAT[it.type]; return def && def.court && (it.mode === 'lines' ? def.court : it.use || def.court) === 'vb' && !STOW.has(it.id); }).map((it) => [...toWorldOf(it, 0, -5.5), ...toWorldOf(it, 0, 5.5), 2.43]) : []; } return NET_SEG; });
// 墊球時身邊最近的球（畫面上的球心，0.95 m 內才算；兩肩中間量）
const RB_S = new THREE.Vector3(), RB_P = new THREE.Vector3();
// 12-10 使用者「電腦也要用正確部位碰球」：電腦接球、攔網、舉球常在球離身體 0.9～1.1 m 時碰（判定照舊），手臂搆不到 →
//   觸球動作中（av._tk，扣球除外：spikeOnBall 自己補）照球路預測 0.3 秒內最靠近兩肩中間的那一點；剛碰完 0.15 秒用碰球那一點（js/avatar-real.js 身體往那邊跨）
const ST_P = new THREE.Vector3(), ST_F = new THREE.Vector3();
function realStepBall(av) {
  av._stepW = 0; if (!av.arms || !av._tk || av._tk === 'spike') return null;
  av.arms[0].getWorldPosition(RB_S).add(av.arms[1].getWorldPosition(RB_P)).multiplyScalar(0.5);
  const now = performance.now(); let best = null;
  for (const m of LIVE_BALLS) {
    const U = m.userData; if (!m.parent || !ballShown(m) || U.held) continue;
    if (U.lock && U.lock.av === av && now - U.lock.t0 < 150) { best = (av._stb || (av._stb = new THREE.Vector3())).copy(U.lock.C); av._stepW = 1; break; }
    const hv = ballAimV(U); if (!hv || hv.lengthSq() < 1) continue; m.updateWorldMatrix(true, false); ST_F.setFromMatrixPosition(m.matrixWorld);
    let dc = ST_F.distanceTo(RB_S), tc = -1;
    for (let t = 0.02; t <= 0.3; t += 0.02) { ST_P.set(ST_F.x + hv.x * t, ST_F.y + hv.y * t - 4.9 * t * t, ST_F.z + hv.z * t); const d = ST_P.distanceTo(RB_S); if (d < dc) { dc = d; tc = t; } }
    if (tc < 0 || dc > 1.8) continue;   // 正在飛走、或不會靠近
    let w = 1 - tc / 0.3; w = w * w * (3 - 2 * w); if (w <= av._stepW) continue;
    av._stepW = w; best = (av._stb || (av._stb = new THREE.Vector3())).set(ST_F.x + hv.x * tc, ST_F.y + hv.y * tc - 4.9 * tc * tc, ST_F.z + hv.z * tc);
  }
  return best;
}
// 12-24 使用者「球已經很靠網了想要舉的話基本上一定是用單手舉，用靠近網子的那一隻手，正舉跟背舉都可以」：
//   舉球姿勢時，球再 0.9 秒內會到手邊、而且那時離網 ONE_NET 內 → av._one＝{ sd 哪隻手, w 程度, back 背舉, push 已經推出去 }（js/avatar-real.js oneSetHand 照這個擺）
//   一次舉球只決定一次（中途不換手）；自己、別人、電腦、重播都在這裡看球算，不多送連線訊息。只動畫面，判定、球路不變
const ONE_NET = 0.55, ONE_FAST = 9, ST_V = new THREE.Vector3();   // 球心離網幾公尺內算貼網；水平比這個快（重扣、發球）的球照舊兩手
function realOneSet(av, dt) {
  const O = av._one || (av._one = { on: false, near: false, seen: false, w: 0, sd: 'r', back: false, push: false }), now = performance.now();
  if (av._tk !== 'set') { O.on = O.seen = O.near = false; O.t = 0; O.w = Math.max(0, O.w - dt * 5); return; }
  O.t = (O.t || 0) + dt; O.back = !!av._setBk; O.push = !!av._setPs;
  if (!O.seen) {   // 球快到手邊（0.3 秒內）才定案：之前隊友可能又碰到球、路線會變
    av.arms[0].getWorldPosition(RB_S).add(av.arms[1].getWorldPosition(RB_P)).multiplyScalar(0.5); RB_S.y += 0.5;
    const own = av === TP.av && walk.on && !RP.on, g = 4.9 * VB.ts * VB.ts;   // 自己：直接看遊戲裡的球（LIVE_BALLS 只有畫面上看得到的球，第一人稱時球在頭上就沒有）
    for (const it of own ? balls : LIVE_BALLS) {
      const m = own ? it.m : it;
      const U = m.userData; if (!m.parent || U.held || (own ? it.rest > 0.3 : !ballShown(m))) continue; let hit = false, sure = true, tcLock = false;
      if (U.lock && U.lock.av === av && now - U.lock.t0 < 150) { ST_P.copy(U.lock.C); hit = tcLock = true; }   // 電腦有時碰到球那一格才擺姿勢
      else {
        const hv = own ? ST_V.copy(it.v).multiplyScalar(VB.ts) : ballAimV(U); if (!hv || hv.lengthSq() < 1 || Math.hypot(hv.x, hv.z) > ONE_FAST) continue;
        m.updateWorldMatrix(true, false); ST_F.setFromMatrixPosition(m.matrixWorld); let dc = ST_F.distanceTo(RB_S), tc = -1;
        for (let t = 0.03; t <= 0.9; t += 0.03) { const x = ST_F.x + hv.x * t, y = ST_F.y + hv.y * t - g * t * t, z = ST_F.z + hv.z * t, d = Math.hypot(x - RB_S.x, y - RB_S.y, z - RB_S.z); if (d < dc) { dc = d; tc = t; ST_P.set(x, y, z); } }
        hit = tc > 0 && tc < 0.85 && dc < 1.2; sure = tc < 0.3;
      }
      if (!hit || tcLock && O.t > 0.1 && !O.near) continue;   // 已經兩手碰到球了：不要碰完才換單手
      const ct = courtAt(ST_P.x, ST_P.z, true); if (!ct || Math.abs(ct.lx) > ONE_NET + (O.near ? 0.08 : 0)) { O.near = false; break; }
      if (O.near && O.w > 0.15) break;   // 手已經舉起來就不換手
      const nz = (i) => { av.arms[i].getWorldPosition(RB_P); return Math.abs(toLocalOf(ct.c, RB_P.x, RB_P.z)[0]); }, r = nz(0), l = nz(1);   // 兩邊肩膀離網多遠
      O.sd = Math.abs(r - l) > 0.05 ? (r < l ? 'r' : 'l') : av.left ? 'l' : 'r'; O.near = true; O.seen = sure; break;   // 正對網子（兩邊一樣近）用慣用手
    }
  }
  O.on = O.near && (O.on || av.body.position.y > 0.05);   // 12-24 使用者「單手要用一定要跳」：離地才單手（落地後把這一下做完）；站著照舊兩手
  O.w = clamp(O.w + (O.on ? 9 : -5) * dt, 0, 1);
}
// 12-10 扣球：離揮臂那邊肩膀 1.3 m 內最近的球（只動畫面：手伸到球上）
function realSpikeBall(av) {
  if (!av.arms) return null; av.arms[av.left ? 1 : 0].getWorldPosition(RB_S);
  let best = null, bd = 2.6;   // 1.3 m 內揮臂手才伸過去（spikeOnBall 自己看距離）；遠一點是給輔助手提早收（offArmTuck）
  for (const m of LIVE_BALLS) { if (!m.parent || !ballShown(m) || m.userData.held) continue; m.updateWorldMatrix(true, false); RB_P.setFromMatrixPosition(m.matrixWorld); const d = RB_P.distanceTo(RB_S); if (d < bd) { bd = d; best = (av._sbv || (av._sbv = new THREE.Vector3())).copy(RB_P); } }
  return best;
}
function realBumpBall(av) {
  if (!av.arms) return null; av.arms[0].getWorldPosition(RB_S).add(av.arms[1].getWorldPosition(RB_P)).multiplyScalar(0.5);
  let best = null, bd = 0.95;
  for (const m of LIVE_BALLS) { if (!m.parent || !ballShown(m) || m.userData.held) continue; m.updateWorldMatrix(true, false); RB_P.setFromMatrixPosition(m.matrixWorld); const d = RB_P.distanceTo(RB_S); if (d < bd) { bd = d; best = (av._bbv || (av._bbv = new THREE.Vector3())).copy(RB_P); } }
  return best;
}
// 12-26 使用者「人物動作不好看 不自然」「球跟人的關係也都拿捏得不好」：以前接球只有兩隻手臂繞著肩膀轉去找球，人站著不動，球打在手肘上方或離手很遠
//   → 先算出「會在哪裡、再幾秒碰到球」（av._rcv），人提早 0.3 秒踏步、轉身、沉下去就球（js/avatar-real.js recvReach），球到的時候前臂剛好在那裡
//   自己＝照遊戲判定那一套往前算（11-z-fp-body.js fpbRecvAt）；別人、電腦、重播＝照畫面上球的速度算。只動畫面，判定、球路、連線資料都不變
const RCV_LEAD = 0.45, RCV_P = new THREE.Vector3();
// 接球、舉球用的時鐘（毫秒）：重播照錄影裡的時間走。以前用真的時間，重播一轉慢動作「再幾秒碰球」就從 0.15 跳成 0.37，人倒退一格（12-26 第一人稱量到）
let SHARE_CLK = null;   // 分享圖一瞬間重播一段錄影時用錄影的時間（09-z-share.js）；用真的時間的話手還沒舉起來就拍了
const rcvClock = () => RP.on ? RP.t * 1000 : SHARE_CLK ?? performance.now();
function rcvFix(A, now) { for (const k of ['at', 'hit', 'tk']) if (A[k] > now) A[k] = -1e9; }   // 重播往回跳、進出重播：時鐘變小，舊的時間作廢
// 12-26 使用者「人做動作前都會抖 舉球 扣球 接球」：接、舉、扣、攔都先猜「球再幾秒、在哪裡碰到」，以前拿一格的位移除以一格的時間當球速，每格的時間會差一兩毫秒 →
//   球速每格差一成、猜的點每格跳 4～10 公分（144 張的螢幕更多），人就跟著抖。現在三件事：
//   1. 球速用最近 80 毫秒的路線算（aimVel → U.av），時間用球真正走的那個時鐘；球一轉向就重新算
//   2. 找碰球點不再一格一格 15 毫秒跳（aimScan 找到後再細分）  3. 猜的點和時間平滑過（aimSoft），越接近碰球跟得越緊
const AIM_WIN = 80, ballAimV = (U) => U.av || U.hv;
function aimClock() { return !VM.on || VM.host || RP.on || !frameT || lastT - frameT > 100 ? lastT : frameT; }   // 球畫在哪裡是照這個時鐘；不能用 performance.now()，每格會差一兩毫秒
function aimVel(U, p) {
  const T = aimClock(), H = U.ha || (U.ha = []), k = VB.ts || 1, G = 9.8 * k * k, L = H[H.length - 1];
  if (L && T - L.t < 0.5) return;
  if (L && T - L.t > 250) { H.length = 0; U.av = null; }
  if (H.length) {
    const d = (T - L.t) / 1000, vx = (p.x - L.x) / d, vy = (p.y - L.y) / d - G * d / 2, vz = (p.z - L.z) / d, v = U.av;
    if (v && H.length > 1 && Math.hypot(vx - v.x, vy - (v.y - G * d), vz - v.z) > 2.5 + 0.2 * v.length()) { H.splice(0, H.length - 1); U.turn = (U.turn || 0) + 1; }   // 被打到、落地、碰網：只看轉向之後的
  }
  H.push({ t: T, x: p.x, y: p.y, z: p.z }); while (H.length > 2 && T - H[1].t >= AIM_WIN) H.shift();
  if (H.length < 2) return; const a = H[0], D = (T - a.t) / 1000; (U.av || (U.av = new THREE.Vector3())).set((p.x - a.x) / D, (p.y - a.y) / D - G * D / 2, (p.z - a.z) / D);
}
// cost(t)＝那時候離碰球位置多遠（超出高度範圍回 Infinity）；end(t)＝之後不用再找；stop＝小於這個就算碰到（電腦的規則）
function aimScan(lead, lim, cost, end, stop = 0, dt = 0.015) {
  let bt = -1, bc = lim, hit = false; for (let t = 0; t <= lead; t += dt) { if (end && end(t)) break; const c = cost(t); if (c < bc) { bc = c; bt = t; } if (stop && c < stop) { hit = true; bt = t; break; } }
  if (bt < 0) return null;
  if (hit) { let lo = Math.max(0, bt - dt), hi = bt; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (cost(m) < stop) hi = m; else lo = m; } bt = hi; }
  else { let lo = Math.max(0, bt - dt), hi = Math.min(lead, bt + dt); for (let i = 0; i < 7; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (cost(a) <= cost(b)) hi = b; else lo = a; } const m = (lo + hi) / 2, c = cost(m); if (c <= bc) { bt = m; bc = c; } }
  return { t: bt, c: bc };
}
// 同一顆球、沒有轉向＝這一格的點和時間從上一格平滑過去，不會一格跳開。aimNear＝找的時候偏向上一格猜的地方：球在人前面、後面都差不多近時，以前會前後跳 1 公尺
const aimSame = (A, m) => { const S = A.sf; return !!S && S.m === m && S.turn === (m.userData.turn || 0) && Math.abs(aimClock() - S.at) < 100; };
const aimNear = (A, m) => { if (!aimSame(A, m)) return () => 0; const S = A.sf, T = S.t - (aimClock() - S.at) / 1000; return (t) => 0.9 * Math.min(0.4, Math.abs(t - T)); };
function aimSoft(A, m) {
  const now = aimClock(), S = A.sf || (A.sf = { p: new THREE.Vector3(), t: 0, at: -1e9, m: null, turn: 0 });
  if (aimSame(A, m)) { const d = Math.max(0, now - S.at) / 1000, k = 1 - Math.exp(-d / (0.012 + 0.2 * Math.min(A.t, 0.4))), t = S.t - d; A.p.copy(S.p.lerp(A.p, k)); A.t = S.t = Math.max(0, t + (A.t - t) * k); }
  else { S.p.copy(A.p); S.t = A.t; }
  S.at = now; S.m = m; S.turn = m.userData.turn || 0;
}
function realRecvAim(av) {
  const A = av._rcv || (av._rcv = { p: new THREE.Vector3(), t: 9, on: false, at: -1e9, hit: -1e9, lk: null, fp: false }), pn = performance.now(), now = rcvClock(), sp = RP.on ? RP.speed : 1; av._spd = av.fall || av._fa > 0.01 ? 1 : sp; /* 撲救時整個人已經照慢動作走（rpDiveK） */ rcvFix(A, now); A.on = false; A.fp = av === TP.av && FPBODY.act;
  if (!av.arms || !av.real || av._tk !== 'bump' && !(av.real.bumpW > 0.05) || (av._fa || 0) > 0.05 || av._db) return A;
  for (const m of LIVE_BALLS) { const L = m.userData.lock; if (!m.parent || !L || L.av !== av || L === A.lk || pn - L.t0 > 150 || now - A.hit < 600) continue;   // 剛碰到球（連線、重播時同一下會認到兩次，只算第一次）
    if (now - A.at > 150) A.p.copy(L.C); A.lk = L; A.hit = now - (pn - L.t0) * sp; }
  if (now - A.hit < 600) { A.t = 0; A.on = now - A.hit < 90; return A; }   // 碰到後前臂在原地停一下，再收回來
  if (av._tk === 'bump') A.tk = now; else if (av._tk || now - (A.tk || -1e9) > 130) return A;   // 電腦的姿勢有時在碰球前一兩格就先收掉：再撐一下
  if (av === TP.av && walk.on && !RP.on) { const P = fpbRecvAt(), t = P ? FPBODY.rt / (VB.ts || 1) : 9; if (P && t < RCV_LEAD) { A.p.copy(P); A.t = t; A.on = true; A.at = now; } return rcvStay(A, now); }
  if (RP.on && RP.A && RP.A.tracks) { const h = rcvRpHit(av); if (h) { A.p.set(h.x, h.y, h.z); A.t = Math.max(0, h.t - RP.t); if (A.t < RCV_LEAD) { A.on = true; A.at = now; } } return rcvStay(A, now); }
  const g = av.g.position, ry = av.g.rotation.y, st = av.real.step, sx = st ? st.v.x : 0, sz = st ? st.v.z : 0, k = VB.ts || 1, G2 = 4.9 * k * k; let bc = 0.95, ai = false; for (const a of VM.ai.values()) if (a.av === av) { ai = true; break; }
  let bm = null; for (const m of LIVE_BALLS) {
    const U = m.userData, hv = ballAimV(U); if (!m.parent || !ballShown(m) || U.held || !hv || hv.lengthSq() < 1 || hv.y > 1) continue;   // 往上飛的球＝已經碰過了
    m.updateWorldMatrix(true, false); const B = RCV_P.setFromMatrixPosition(m.matrixWorld), Y = (t) => B.y + hv.y * t - G2 * t * t, nr = aimNear(A, m);
    const q = aimScan(RCV_LEAD, bc, (t) => { const y = Y(t); if (y < 0.25 || y > 1.6) return Infinity; const dx = B.x + hv.x * t - g.x - sx * t, dz = B.z + hv.z * t - g.z - sz * t;
      return (ai ? Math.abs(Math.hypot(dx, dz) - 0.8) : Math.hypot(dx - Math.sin(ry) * 0.8, dz - Math.cos(ry) * 0.8)) + Math.abs(y - 1) * 0.6 + nr(t); }, (t) => Y(t) < 0.25, ai ? 0.12 : 0, clamp(0.05 / hv.length(), 0.003, 0.015));   // 電腦碰球的規則：離身體 0.8 公尺、1 公尺高，差 12 公分內就碰（engine/ai.js vmAiRole）
    if (q) { bc = q.c; bm = m; A.p.set(B.x + hv.x * q.t, Y(q.t), B.z + hv.z * q.t); A.t = q.t; A.on = true; A.at = now; }
  }
  if (bm) aimSoft(A, bm);
  return rcvStay(A, now);
}
// 重播：球什麼時候、在哪裡轉彎都錄好了，直接拿來用（不用猜）；球在畫面上走的是錄到的那幾個點，所以碰球點取轉彎的那一點
function rcvRpHit(av, lo = 0, hi = 1.7) {   // lo～hi＝碰球點的高度範圍（接球 1.7 公尺以下、舉球 1.2 以上）
  const g = av.g.position; let best = null, bd = 1.5;
  for (const h of RP.A.hits) {
    if (h.t < RP.t - 0.03) continue; if (h.t > RP.t + RCV_LEAD) break;
    if (h.rc === undefined) { h.rc = null; let c = 0.9; for (const T of RP.A.tracks.values()) for (let i = Math.max(1, rpTrackIdx(T, h.t - 0.08)); i < T.length - 1 && T[i].t < h.t + 0.08; i++) {
      const a = T[i - 1], b = T[i], d = T[i + 1], ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, bx = d.x - b.x, by = d.y - b.y, bz = d.z - b.z, q = (ax * bx + ay * by + az * bz) / ((Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz)) || 1);
      if (q < c && !b.held && Math.hypot(b.x - h.x, b.z - h.z) < 2) { c = q; h.rc = b; } } }
    const b = h.rc; if (!b || b.y > hi || b.y < lo) continue;
    const d = Math.hypot(b.x - g.x, b.z - g.z); if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function rcvStay(A, now) { if (!A.on && now - A.at < 70 && A.t < 0.07) { A.hit = now; A.t = 0; A.on = true; } return A; }   // 球到了、已經彈走（畫面還沒認出是誰碰的）：這一格就是碰到球
// 12-26 舉球（跟接球同一套）：以前球一進到手臂範圍手就伸上去抓、黏著球往下滑，人還浮起來 11 公分、腿打直；球走了 0.1 秒手才推
//   → 先算出會在哪裡、再幾秒碰到球（av._snd），人提早踏過去、膝蓋沉下去，手在額頭上方等；碰到後腿和手一起往出球的方向推（js/avatar-real.js setReach）
//   on 等球中（t 再幾秒、p 碰球點）；push 碰到後幾秒（-1＝沒有）、out 球往哪飛。電腦舉球球會在手上停一下（av._sh，07-z-ai-look.js）：停的時候算等球，離手才開始推
function realSetAim(av) {
  const A = av._snd || (av._snd = { p: new THREE.Vector3(), out: new THREE.Vector3(0, 1, 0), t: 9, on: false, at: -1e9, hit: -1e9, push: -1, lk: null, m: null, fp: false }), pn = performance.now(), now = rcvClock(), sp = RP.on ? RP.speed : 1; rcvFix(A, now); A.on = false; A.push = -1; A.fp = av === TP.av && FPBODY.act;
  if (!av.arms || !av.real || av._db || (av._fa || 0) > 0.05) return A;
  if (av._spk && now - av._spk.hit >= 0 && now - av._spk.hit < 600) { A.hit = -1e9; return A; }   // 剛扣完球：同一下不算舉球
  const h = av._sh; if (h && av._reachB && pn - h.t0 < (h.hold || 70)) { A.p.copy(av._reachB); A.t = 0; A.on = true; A.at = now; A.hit = -1e9; A.hs = h; A.m = h.b.m; return A; }
  if (A.hs) { A.hit = now; A.lk = A.m && A.m.userData.lock; A.hs = null; }
  else for (const m of LIVE_BALLS) { const L = m.userData.lock; if (!m.parent || !L || L.av !== av || L === A.lk || L === A.no || pn - L.t0 > 150) continue; if (av._tk && av._tk !== 'set') A.no = L;   /* 這一下是扣、攔、發：之後姿勢放掉了也不能改算舉球 */
    if ((av._tk ? av._tk !== 'set' : L.kind !== 'set')) continue;   /* 正在扣球、攔網的人碰到球不算舉球（球速不到 12 時會被猜成舉球 → 扣完兩手又舉高） */ A.lk = L; if (now - A.hit < 600) continue; if (now - A.at > 150) A.p.copy(L.C); A.hit = now - (pn - L.t0) * sp; A.m = m; }
  if (now - A.hit < 600) { A.push = (now - A.hit) / 1000; const b = A.m && A.m.userData.ball, v = b && b.v && b.v.lengthSq() > 4 ? b.v : A.m && A.m.userData.hv; if (A.push < 0.08) { if (v && v.lengthSq() > 4 && v.y > 0) A.out.copy(v).normalize(); else A.out.set(0, 1, 0); } return A; }
  if (av._tk === 'set') A.tk = now; else if (av._tk || now - (A.tk || -1e9) > 130) return A;
  if (RP.on && RP.A && RP.A.tracks) { const q = rcvRpHit(av, 1.2, 4); if (q) { A.p.set(q.x, q.y, q.z); A.t = Math.max(0, q.t - RP.t); if (A.t < RCV_LEAD) { A.on = true; A.at = now; } } return sndStay(A, now); }
  const g = av.g.position, ry = av.g.rotation.y, own = av === TP.av && walk.on, st = av.real.step, sx = st ? st.v.x : 0, sz = st ? st.v.z : 0, k = VB.ts || 1, G2 = 4.9 * k * k; let ai = false; for (const a of VM.ai.values()) if (a.av === av) { ai = true; break; }
  const H = own ? (TP.saved ? TP.saved.p.y : camera.position.y) /* 第三人稱時鏡頭在背後，眼睛的位置存在 TP.saved */ - (walk.blApp ? walk.blApp.y : 0) + 0.3 : g.y + av.body.position.y + (ai ? 2.24 : 1.9) - (av._lowK || 0) * 0.42; let bc = 0.8, bm = null;   // 手碰球的高度：自己＝遊戲判定那一點（11-volley-control.js vbManualSetHand）
  for (const it of own ? balls : LIVE_BALLS) {
    const m = own ? it.m : it, U = m.userData, hv = own ? RB_P.copy(it.v).multiplyScalar(k) : ballAimV(U); if (!m.parent || U.held || !hv || hv.lengthSq() < 1 || hv.y > 2 || (own ? it.rest > 0.3 : !ballShown(m))) continue;
    m.updateWorldMatrix(true, false); const B = RCV_P.setFromMatrixPosition(m.matrixWorld), Y = (t) => B.y + hv.y * t - G2 * t * t, nr = aimNear(A, m);
    const q = aimScan(RCV_LEAD, bc, (t) => { const y = Y(t); return y < H - 0.4 || y > H + 0.4 ? Infinity : Math.hypot(B.x + hv.x * t - g.x - sx * t - Math.sin(ry) * 0.3, B.z + hv.z * t - g.z - sz * t - Math.cos(ry) * 0.3) + Math.abs(y - H) * 0.9 + nr(t); }, (t) => Y(t) < H - 0.4);
    if (q) { bc = q.c; bm = m; A.p.set(B.x + hv.x * q.t, Y(q.t), B.z + hv.z * q.t); A.t = q.t; A.on = true; A.at = now; A.m = m; }
  }
  if (bm) aimSoft(A, bm);
  return sndStay(A, now);
}
function sndStay(A, now) { if (!A.on && now - A.at < 70 && A.t < 0.07) { A.hit = now; A.push = 0; A.out.set(0, 1, 0); } return A; }   // 球到了、已經彈走
// 12-26 扣球（跟接球、舉球同一套）：以前碰球時人被多拉高、手肘常是彎的，打完手一直指著飛走的球，人被拖著往前 30～40 公分
//   → 先算出再幾秒打到（av._spk）：剩 0.16 秒手肘先帶、碰球那一刻手剛好打直，之後一路往下揮（spkPose＋js/avatar-real.js spikeOnBall）。打到球的時機、球路都不變
function realHitAim(av) {
  const A = av._spk || (av._spk = { p: new THREE.Vector3(), out: new THREE.Vector3(0, 0, 1), t: 9, on: false, at: -1e9, hit: -1e9, push: -1, lk: null, m: null }), pn = performance.now(), now = rcvClock(), sp = RP.on ? RP.speed : 1; rcvFix(A, now); A.on = false; A.push = -1; A.q = null;
  if (!av.arms || !av.real || av._db || (av._fa || 0) > 0.05 || av._srvBall) return A;
  for (const m of LIVE_BALLS) { const L = m.userData.lock; if (!m.parent || !L || L.av !== av || L === A.lk || pn - L.t0 > 150 || av._tk !== 'spike') continue; A.lk = L; if (now - A.hit < 600) continue; if (now - A.at > 150) A.p.copy(L.C); A.hit = now - (pn - L.t0) * sp; A.m = m; }
  if (now - A.hit < 600) { A.push = (now - A.hit) / 1000; const b = A.m && A.m.userData.ball, v = b && b.v && b.v.lengthSq() > 9 ? b.v : A.m && A.m.userData.hv; if (A.push < 0.06 && v && v.lengthSq() > 9) A.out.copy(v).normalize(); return A; }
  const own = av === TP.av && walk.on && !RP.on, y0 = av.body.position.y, smp = typeof VBSettings !== 'undefined' && !!VBSettings.sample; A.pre = false;
  const wa = own && walk.air, yb = av.g.position.y + y0, dY = (now - (A.yt ?? -1e9)) / 1000;   // 人現在往上、往下多快（別人的看上一格差多少）
  A.vy = !smp || y0 < 0.05 ? 0 : wa ? wa.vy : dY > 0.001 && dY < 0.1 ? clamp((yb - A.yb) / dY, -6, 6) : dY > 0 && dY <= 0.001 ? A.vy || 0 : 0; if (!(dY > 0 && dY <= 0.001)) { A.yt = now; A.yb = yb; }
  //   12-29 樣板一球：站著打也先算好碰球點；蓄力等放開時（A.pre）身體先靠過去（js/avatar-contact.js），手照舊等放開才揮
  const wait = smp && own && !!(walk.charge || walk.chargeArm && !walk.air) && !walk.swing && !av._srvBall; if (!wait && (av._tk !== 'spike' || (y0 < 0.05 && !smp) || (own && !(walk.swing && !walk.swing.done && !walk.swing.dump)))) return A;
  const stay = () => { if (!A.on && now - A.at < 70 && A.t < 0.07) { A.hit = now; A.push = 0; } return A; };
  if (RP.on && RP.A && RP.A.tracks) { const q = rcvRpHit(av, 1.9, 4.5); if (q) { A.p.set(q.x, q.y, q.z); A.t = Math.max(0, q.t - RP.t); if (A.t < RCV_LEAD) { A.on = true; A.at = now; A.out.set(Math.sin(av.g.rotation.y), -0.35, Math.cos(av.g.rotation.y)).normalize(); } } return stay(); }
  const at0 = A.at, g = av.g.position, ry = av.g.rotation.y, k = VB.ts || 1, G2 = 4.9 * k * k, hx = g.x + Math.sin(ry) * 0.35, hy = own ? (TP.saved ? TP.saved.p.y : camera.position.y) - (walk.blApp ? walk.blApp.y : 0) + 0.75 /* 11-volley-control.js vbHand */ : g.y + y0 + 2.3, hz = g.z + Math.cos(ry) * 0.35; let bc = 0.75, bm = null;
  //   12-30 使用者「引臂手有點卡卡的或是拉不起來」：以前當成手停在原地，跳起來迎著快攻的球時一直算成「馬上就到」→ 手還沒拉開就伸直、舉在上面等 0.1 秒 → 起跳的上下（自己的連往前飄）也算進去。只動畫面，打到球的時機照舊
  const hg = A.vy ? (wa && wa.g || JUMP_G) / 2 : 0, hvx = smp && wa ? wa.vx || 0 : 0, hvz = smp && wa ? wa.vz || 0 : 0;
  for (const it of own ? balls : LIVE_BALLS) {   // 自己的用遊戲裡的真球速：低頭時球在畫面外，畫面上的球速（hv）沒有值，手就不會提早伸出去
    const m = own ? it.m : it, U = m.userData, hv = own ? RB_P.copy(it.v).multiplyScalar(k) : ballAimV(U); if (!m.parent || U.held || !hv || hv.lengthSq() < 0.2 || (own ? it.rest > 0.3 : !ballShown(m))) continue;
    m.updateWorldMatrix(true, false); const B = RCV_P.setFromMatrixPosition(m.matrixWorld);
    const q = aimScan(0.3, bc, (t) => Math.hypot(B.x + hv.x * t - hx - hvx * t, B.y + hv.y * t - G2 * t * t - hy - A.vy * t + hg * t * t, B.z + hv.z * t - hz - hvz * t)); if (q && (own || !smp || q.t > 0.04 || now - at0 < 100) /* 電腦打貼身快攻：剛起跳球就在旁邊一起往上，不是球到了 → 手先拉著，真的打到才揮 */) { const t = q.t; bc = q.c; bm = m; A.p.set(B.x + hv.x * t, B.y + hv.y * t - G2 * t * t, B.z + hv.z * t); A.t = t; A.on = true; A.at = now; A.m = m; A.out.set(Math.sin(ry), -0.35, Math.cos(ry)).normalize(); }
  }
  const rel = (p, t) => (A.q || (A.q = new THREE.Vector3())).set(p.x - hvx * t, p.y - A.vy * t + hg * t * t, p.z - hvz * t);   // 碰球點扣掉自己到時候還會移動多少＝現在手該往哪裡伸（不扣，身體會提早被拉高 15 公分）
  if (wait) { A.on = false; if (bm) { A.pre = true; (A.pp || (A.pp = new THREE.Vector3())).copy(rel(A.p, A.t)); A.pt = A.t; } A.at = -1e9; return A; }
  if (bm) { aimSoft(A, bm); rel(A.p, A.t); if (!(now - at0 < 100 && now >= at0)) A.T0 = smp ? clamp(A.t, 0.05, 0.11) : 0.16; }   // T0＝從開始揮到打到有幾秒：剩得少就整套跟著變快，不會第一格就跳到一半；最長 0.11 秒：0.16 的話點一下就起跳的球，手會先伸直等 0.08 秒
  return stay();
}
// 12-26 攔網（跟接、舉、扣同一套）：av._blk ＝ st 0 沒有／1 在空中／2 剛落地、t 再幾秒碰到球、p 碰球點、push 碰到後幾秒。只動畫面
const blkState = (av) => av._blk || (av._blk = { st: 0, up: -1e9, dn: -1e9, at: -1e9, hit: -1e9, push: -1, p: new THREE.Vector3(), t: 9, on: false, lk: null, s0: null, fly: false, y: 0 });
const blkEase = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function blkPose(av, P, air) {
  if (!av.real || !P.sh) return P; const A = blkState(av), now = rcvClock(), bk = !!P.bk && !av.fall && !av._srvBall, y = av.body.position.y;
  rcvFix(A, now); for (const k of ['up', 'dn']) if (A[k] > now) { A[k] = -1e9; A.st = 0; }
  const snap = () => (av._b ? avMix(av._b, av._b, 0) : null);
  if (bk && A.st !== 1 && !(A.st === 2 && !air)) { A.st = 1; A.up = now; A.s0 = snap(); A.fly = false; A.y = y; A.dw = false; A.hit = -1e9; A.on = false; }
  else if (A.st === 1 && (!bk || (A.fly && !air))) { A.st = A.fly && !air ? 2 : 0; A.dn = now; A.s0 = snap(); }
  if (A.st === 1) {
    if (air) A.fly = true; const t = (now - A.up) / 1000, S = A.s0, far = S ? clamp(Math.abs(S.sh[0][0] - AVP.blkRise.sh[0][0]) / 2, 0, 1) : 0, T1 = 0.14 * far;
    let u = blkEase((t - T1) / 0.15); if (A.on && A.t < 0.1) u = Math.max(u, 1 - A.t / 0.1); if (A.push >= 0) u = 1;   // 球快到了：手直接到位
    let Q = t < T1 && u <= 0 ? avMix(S, AVP.blkRise, blkEase(t / T1)) : avMix(AVP.blkRise, P, u);
    const down = y < A.y - 1e-4 || (y === A.y && A.dw); A.dw = down; A.y = y;
    if (down && y < 0.5 && !A.on && now - A.hit > 250) Q = avMix(Q, AVP.blkDown, blkEase((0.5 - y) / 0.4));   // 往下掉、沒有球要來：手收回臉前
    return { ...Q, bk: 1, kf: 1, touch: 'block' };
  }
  if (A.st === 2) {
    const t = (now - A.dn) / 1000, base = bk ? AVP.idle : P; if (t > 0.42 || base.touch || base.hd || base.emo || av.fall || air) { A.st = bk ? 2 : 0; return base; }
    return { ...(t < 0.1 && A.s0 ? avMix(A.s0, AVP.blkLand, blkEase(t / 0.1)) : avMix(AVP.blkLand, base, blkEase((t - 0.1) / 0.32))), kf: 1, touch: undefined };
  }
  return P;
}
// 球再幾秒到手上：判定的位置在網子自己這邊 12 公分（11-volley-control.js vbBlockTest、12-match-2v2.js vmBlockTest）
function realBlkAim(av) {
  const A = blkState(av), pn = performance.now(), now = rcvClock(), sp = RP.on ? RP.speed : 1; if (RP.on && !RP.playing) return A;
  A.on = false; A.push = -1; if (A.st !== 1 || !av.arms) return A;
  for (const m of LIVE_BALLS) { const L = m.userData.lock; if (!m.parent || !L || L.av !== av || L === A.lk || pn - L.t0 > 150) continue; A.lk = L; A.hit = now - (pn - L.t0) * sp; if (now - A.at > 150) A.p.copy(L.C); }
  if (now - A.hit < 500) { A.push = (now - A.hit) / 1000; return A; }
  const g = av.g.position, fx = Math.sin(av.g.rotation.y), fz = Math.cos(av.g.rotation.y), ct = courtAt(g.x, g.z, true), cf = clamp(ct ? Math.abs(ct.lx) - 0.12 : 0.43, 0.2, 0.75), k = RP.on ? RP.speed : VB.ts || 1; let bt = 0.3;
  for (const m of LIVE_BALLS) {
    const U = m.userData, hv = ballAimV(U); if (!m.parent || !ballShown(m) || U.held || !hv) continue; m.updateWorldMatrix(true, false); const B = RCV_P.setFromMatrixPosition(m.matrixWorld), vf = hv.x * fx + hv.z * fz; if (vf > -1.5 * k) continue;
    const t = ((B.x - g.x) * fx + (B.z - g.z) * fz - cf) / -vf; if (t < -0.02 || t >= bt) continue; const x = B.x + hv.x * t, y = B.y + hv.y * t - 4.9 * k * k * t * t, z = B.z + hv.z * t;
    if (y < 2 || y > 4 || Math.abs((x - g.x) * fz - (z - g.z) * fx) > 0.85) continue; bt = t; A.p.set(x, y, z); A.t = Math.max(0, t) * (RP.on ? sp : 1); A.on = true; A.at = now;
  }
  return A;
}
// 扣球的姿勢照「再幾秒打到」排：手肘先帶 → 打直碰球 → 往下揮到身體另一側
function spkPose(av, P, air) {
  const A = av._spk; if (!A || !air || !P.hd || av.fall || av._emo || av._srvBall) return P; let Q = null;
  if (A.push >= 0 && A.push < 0.34) Q = A.push < 0.03 ? AVP.spikeHit : avMix(AVP.spikeHit, AVP.spikeFollow, (A.push - 0.03) / 0.17);
  else if (A.on && A.t < 0.16 && P.touch === 'spike') {   // 原地跳不拱背（12-14 使用者）：身體本來是直的就用直的帶手肘，不然碰球前腿會突然往後勾一下。第一人稱照舊（改了球會更靠畫面上緣）
    const Ld = av._fpv ? AVP.airLead : avMix(AVP.jpLead, AVP.airLead, (-0.05 - P.hip[0]) / 0.2), t = A.t * 0.16 / (A.T0 || 0.16); Q = t > 0.06 ? avMix(P, Ld, Math.max(0, 0.16 - t) / 0.08) : avMix(Ld, AVP.spikeHit, (0.06 - t) / 0.045);
  }
  if (!Q) return P; return { ...Q, hd: 1, kf: 1, touch: A.push > 0.05 ? undefined : 'spike' };   // 打到後手就不再去找球
}
// 平台要貼的那顆球：碰到之前先擺到碰球點等球（球一到就彈走，不會黏在手臂上滑）；碰到後停住，不追著飛走的球
function realRecvBall(av, cur) {
  const A = av._rcv, now = rcvClock(); if (!A) return cur;
  if (now - A.hit < 600) return now - A.hit < 90 ? A.p : null;
  if (!A.on) return cur; if (!cur) return A.p;
  const w = clamp(1 - (A.t - 0.05) / 0.2, 0, 1); return (A.b || (A.b = new THREE.Vector3())).copy(cur).lerp(A.p, w * w * (3 - 2 * w));
}
// 墊球碰到那一下：球貼在前臂上，但碰在手肘那端或超過手腕 → 沿著前臂挪到中段（前臂 45%～85% 之間，最多 16 cm；只動畫面）
function realBumpSlide(av, p) {
  const B = av.real && av.real.B, out = new THREE.Vector3(); if (!B || !B.lowerarm_l) return out;
  const E = B.lowerarm_l.getWorldPosition(new THREE.Vector3()).add(B.lowerarm_r.getWorldPosition(RB_P)).multiplyScalar(0.5), H = B.hand_l.getWorldPosition(new THREE.Vector3()).add(B.hand_r.getWorldPosition(RB_P)).multiplyScalar(0.5);
  const u = H.sub(E), len = u.length(); if (len < 0.05) return out; u.divideScalar(len);
  const t = p.clone().sub(E).dot(u) / len, tt = clamp(t, 0.45, 0.85);
  //   12-29 樣板一球：判定常比球真的落到前臂早一格（球一格飛 15 公分），球在離手 7 公分的地方就彈走 → 差的那一點也補上，最多 11 公分，之後跟舉球一樣照球的時間慢慢接回去
  if (typeof VBSettings !== 'undefined' && VBSettings.sample) { const N = E.clone().addScaledVector(u, tt * len), q = p.clone().addScaledVector(u, clamp((tt - t) * len, -0.16, 0.16)), d = q.clone().sub(N), l = d.length(); if (l > 0.02) return out.copy(q).addScaledVector(d, clamp(BALL_R * BALL_VIS + 0.035 - l, -0.11, 0.03) / l).sub(p); }
  if (Math.abs(tt - t) < 0.01) return out;
  return out.copy(u).multiplyScalar(clamp((tt - t) * len, -0.16, 0.16));
}
// 12-30 使用者「看回放、看 AI 魚躍接球的時候球都會穿模」：撲救碰到那一格球一格飛 30 公分，常常已經陷進前臂或手掌裡 →
//   兩隻手各自算（手肘到指尖），球推到剛好貼在表面；離手還有一點距離就拉近貼上。最多挪 18 公分，之後照球的時間慢慢接回真正的球路。只動畫面
function diveBallOff(av, p, outOnly = false) {   // outOnly＝只往外推，不拉近（還沒碰到、或已經飛走的時候）
  const B = av.real && av.real.B, q = p.clone(), out = new THREE.Vector3(); if (!B || !B.lowerarm_l) return out;
  const need = BALL_R * BALL_VIS + 0.04, A = ['l', 'r'].map((s) => { const e = B['lowerarm_' + s].getWorldPosition(new THREE.Vector3()), h = B['hand_' + s].getWorldPosition(new THREE.Vector3()), u = h.clone().sub(e), l = u.length() || 1e-3; return { e, u: u.divideScalar(l), l: l + 0.12 }; });
  const gap = (a) => RB_P.copy(q).sub(a.e).addScaledVector(a.u, -clamp(RB_P.dot(a.u), 0, a.l)).length();   // RB_P＝手上最近的點指向球心
  let g = Infinity; for (const a of A) { const d = gap(a); if (d < g) { g = d; out.copy(RB_P); } }
  if (!outOnly && g > need && g < 1) q.addScaledVector(out, -Math.min(0.11, g - need) / g);
  for (let i = 0; i < 4; i++) for (const a of A) { const d = gap(a); if (d < need - 1e-3 && d > 1e-3) q.addScaledVector(RB_P, (need - d) / d); }
  return out.copy(q).sub(p).clampLength(0, 0.18);
}
// 畫面要畫之前：場上看得到的新角色都跟著自己的公仔擺好
// 12-17 使用者「每張地圖能盡量減少運算的就減少」：本機量 6 對 6，12 個人的動作（骨架、姿勢）每格約 2.3 ms，是手機最花時間的一塊 →
//   手機上：網子對面、離鏡頭 11 m 以上的人動作隔一格才算一次（30 張／秒，遠處看不出來）；畫面外的人 6 格算一次（轉回來時不會停在很久以前的姿勢）；
//   正在碰球、拿球、發球、撲救的人照樣每格算（手要對到球）；看精華重播照舊每格算。只影響畫面，比賽判定不看這些模型
// 12-17 第二輪（使用者「不影響遊玩、玩家沒感覺的拿掉或降低」）：隔一格只在這支手機每秒超過 40 張時才做（遠處的人動作至少 30 張／秒，不會看起來一頓一頓）；
//   手機已經因為卡降過畫質（gameLite ≥ 1），中距離（8 m 以上）也隔一格
const RS_BP = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];   // 球的位置（realSync 每格算一次，球附近的人不降級）
const RS_F = new THREE.Frustum(), RS_M = new THREE.Matrix4(), RS_S = new THREE.Sphere(); let rsN = 0, rsLast = 0, rsDt = 16, rsSlowPc = false;
// 12-25 使用者「繼續把安卓 6 對 6 拉到 50 張」「先上測試站看」：遠處的人隔格算以前只在每秒 40 張以上才開（怕一頓一頓），最卡的手機反而省不到 → 放寬到每秒 20 張；
//   不到 50 張時沒算的那格不再停在舊動作：算好的那格先畫「上一次跟這次的中間」，下一格才畫到位 → 手腳照樣每格都在動（只晚半步，約一格），踩地的腳也不會一格滑一格停
const RSH = { ms: 50, mid: 20 };   // 平均一格不到 ms 毫秒才隔格；超過 mid 毫秒才補中間
function rsPut(R, P, Q, u = 0.5) {   // 骨頭擺成 P（有給 Q＝擺成 P、Q 中間，u＝靠 Q 幾成）
  const b = R.skel.bones, n = b.length, o = R.root, v = 1 - u;
  for (let i = 0; i <= n; i++) {
    const j = i * 4, q = i < n ? b[i].quaternion : o.quaternion; if (!Q) { q.set(P[j], P[j + 1], P[j + 2], P[j + 3]); continue; }
    const g = P[j] * Q[j] + P[j + 1] * Q[j + 1] + P[j + 2] * Q[j + 2] + P[j + 3] * Q[j + 3] < 0 ? -v : v, x = P[j] * g + Q[j] * u, y = P[j + 1] * g + Q[j + 1] * u, z = P[j + 2] * g + Q[j + 2] * u, w = P[j + 3] * g + Q[j + 3] * u, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    q.set(x * l, y * l, z * l, w * l);
  }
  const k = n * 4 + 4; if (Q) o.position.set(P[k] * v + Q[k] * u, P[k + 1] * v + Q[k + 1] * u, P[k + 2] * v + Q[k + 2] * u); else o.position.set(P[k], P[k + 1], P[k + 2]);
}
function rsMid(R, now, m = 0) {   // 剛算好的姿勢記下來，畫面上先擺中間；m＝幾張算一次（12-29 站著沒事的人：分 m 步走到，骨架畫圖前本來就會整個更新，這裡不多算一次）
  const b = R.skel.bones, n = b.length, o = R.root, H = R.hp || (R.hp = { a: new Float64Array(n * 4 + 7), b: new Float64Array(n * 4 + 7), t: 0, mid: false }), P = H.b; H.b = H.a; H.a = P;   // a＝上一次、b＝這次
  for (let i = 0; i <= n; i++) { const q = i < n ? b[i].quaternion : o.quaternion, j = i * 4; H.b[j] = q.x; H.b[j + 1] = q.y; H.b[j + 2] = q.z; H.b[j + 3] = q.w; }
  const k = n * 4 + 4; H.b[k] = o.position.x; H.b[k + 1] = o.position.y; H.b[k + 2] = o.position.z;
  H.m = 0; if (H.t && now - H.t < 200) { rsPut(R, H.a, H.b, m ? 1 / m : 0.5); H.mid = true; H.m = m; H.i = 1; if (!m && o.treeLite) o.treeLite(); } H.t = now;
}
function rsTrue(R) { const H = R && R.hp; if (H && H.mid) { H.mid = false; rsPut(R, H.b); } }   // 擺到位（沒算的那格、下一次重算之前）
function rsNext(R) { const H = R.hp; if (H && H.mid && H.m && ++H.i < H.m) rsPut(R, H.a, H.b, H.i / H.m); else rsTrue(R); }   // 沒算的那格：往前走一步，最後一步剛好到位
function realSync() {
  if (!REAL_ON) return; const now = performance.now();
  let k = 0; rsN++; rsDt = rsDt * 0.9 + Math.min(100, now - (rsLast || now)) * 0.1; rsLast = now;   /* 最近每格大約幾 ms（平滑過） */
  /* 12-17 使用者問「電腦可以到多少 fps」→ 正式站電腦約四分之一只有 27～34 張，卡在處理器（每格遊戲自己算 20～29 ms）；
     本機量：每格約一半花在這裡（12 個人的手腳，每格約 3 萬次矩陣運算，比畫整個畫面還多）→ 電腦慢的時候（平均一格超過 18 ms＝不到約 55 張）
     也用手機那套：畫面外、8 m 外的人手腳隔格算（位置每格照樣更新）；回到 14 ms 以內就關掉。快的電腦完全不變 */
  if (!PHONE_VIEW) { if (rsDt > 18) rsSlowPc = true; else if (rsDt < 14) rsSlowPc = false; }
  /* 12-22 使用者「做，先上測試站」（效能線量：電腦 6 對 6 動作計算約每格 1.7～2.2 ms 是最大一塊）：電腦場上 10 人以上時平常就用這套（以前要慢到 18 ms 才開）：
     只有「離球 5 m 以上、沒在做球類動作」的遠處／畫面外的人隔格算；球附近的人一律每格算（手要對到球）；位置照樣每格更新，只影響畫面，判定不看這些模型 */
  const pcMany = !PHONE_VIEW && REAL_AVS.size >= 10;
  const lod = (PHONE_VIEW || rsSlowPc || pcMany) && !RP.on;
  let nb = 0; if (lod) for (const m of LIVE_BALLS) { if (!m.parent || !ballShown(m) || nb >= RS_BP.length) continue; m.updateWorldMatrix(true, false); RS_BP[nb++].setFromMatrixPosition(m.matrixWorld); }
  const far = 8, half = rsDt < RSH.ms;   /* 12-17 使用者「降熱度又提升 FPS」選「遠處球員動作隔格算」：手機一律 8 m 外隔一格（以前沒降畫質時 11 m）；人的位置每格照樣更新，只有手腳姿勢隔格 */
  if (lod) { camera.updateMatrixWorld(); RS_M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); RS_F.setFromProjectionMatrix(RS_M); }
  for (const av of REAL_AVS) {
    let vis = true, o = av.g; for (; o; o = o.parent) { if (!o.visible) { vis = false; break; } if (o === scene) break; }
    if (!o) { if (av._rgone == null) av._rgone = now; else if (now - av._rgone > 10000) REAL_AVS.delete(av); continue; } av._rgone = null;
    if (!vis) continue;
    const fdt = Math.min(0.1, (now - (av._rsFt || now)) / 1000); av._rsFt = now; k++;   /* 12-17 改名 _rsFt：以前叫 _ft，跟 avDrive 撲救計時 av._ft 同名，把撲救時間蓋成時鐘 → 所有人撲救都直接跳到站起來（使用者「撲救的時候都站著」） */
    let mid = false, calm = 0;
    if (lod && av.real && av._rt && !(av._tk || av._srvBall || av.real.bumpW > 0.05 || (av._db && av._dbw > 0.05) || (av._held && av._held.visible))) {
      const e = av.g.matrixWorld.elements; RS_S.center.set(e[12], e[13] + 1, e[14]); RS_S.radius = 3;
      let nearB = false; for (let i = 0; i < nb; i++) if (RS_BP[i].distanceToSquared(RS_S.center) < 25) { nearB = true; break; }   /* 離球 5 m 內不降級 */
      const step = nearB ? 1 : !RS_F.intersectsSphere(RS_S) ? (!PHONE_VIEW ? 3 : renderer.shadowMap.enabled ? 2 : 6) /* 電腦有影子：畫面外的人影子可能在畫面裡，不能太久才動一次 */ : half && typeof LIFE !== 'undefined' && LIFE.calm && LIFE.calm(av) ? (mid = true, calm = rsDt < 35 ? 3 : 2) /* 12-29 手機：站著沒事、離球遠的人近的也隔張算，中間平均接過去（07-z-ready.js） */ : half && RS_S.center.distanceTo(camera.position) > far ? (mid = av !== TP.av && rsDt > RSH.mid, 2) : 1;
      if (step > 1 && (rsN + k) % step !== 0) { if (calm) rsNext(av.real); else { rsTrue(av.real); if (av.real.root.treeLite) av.real.root.treeLite(); } footShAdd(av); moveFxAv(av, fdt); mfxTrailAv(av, av.real && av.real.B, fdt); continue; }   /* 這格不算動作，腳底暗影、特效照常 */
    }
    const dt = Math.min(0.1, (now - (av._rt || now)) / 1000) * rpDiveK(av); av._rt = now; rsTrue(av.real);
    av._sball = av.real ? (av._srvBall ? av._srvBall.position : av._tk === 'spike' ? realSpikeBall(av) : null) : null;   /* 12-10 發球：拋起來的球（av._srvBall，13-match-6v6.js vmTossBall、自己發球 06-interact.js） */   /* 扣球：揮臂手找球（js/avatar-real.js spikeOnBall） */
    av._stepB = av.real ? realStepBall(av) : null; if (av.real && av.arms) realOneSet(av, dt);
    av._bball = (av._tk === 'bump' || (av.real && av.real.bumpW > 0.05) || (av._db && av._dbw > 0.05)) ? realBumpBall(av) : null; av._bballR = BALL_R * BALL_VIS;   /* 墊球：手平台貼到身邊的球（avatar-real.js bumpOnBall） */
    if (av.real) { realSetAim(av); realHitAim(av); realBlkAim(av); realRecvAim(av); if (av._bball || av._rcv.on) av._bball = realRecvBall(av, av._bball); }
    if (av === TP.av) fpbBefore(av);   // 12-17 第一人稱看自己的身體：接球平台先擺到會碰到球的那一點   // 第一人稱畫自己：上一格縮掉的脖子先放回來，動作照原本的身體算
    if (BALL_OPEN.wet) paddyLie(av, false);
    try { driveReal(av, dt); if (BALL_OPEN.wet) paddyLie(av, true); /* 水田：趴下的人浮在水面上，不會整個人沉進水裡 */ } catch (e) { if (!av._rerr) { av._rerr = 1; console.warn('[real]', e); } }
    if (typeof RPZ !== 'undefined') { if (RP.on || av._self) rpzApply(av); else if (RPZ.m.size) rpzTake(av); }   /* 重播照當下的骨架播（09-y-replay-pose.js） */
    if (mid) rsMid(av.real, now, calm); else if (av.real && av.real.hp) av.real.hp.t = 0;
    if (av === TP.av) fpbAfter(av);   // 第一人稱畫自己：藏頭、眼睛對準鏡頭（11-z-fp-body.js）
    else if (RP.on) hlPovAfter(av);   // 精華的第一人稱（09-replay.js）
    if (av._held && av._held.visible) { avHeldBall(av, av._held.position); av._held.userData.held = true; }   // 手上的球：模型擺好姿勢後放到手掌中間（影子才會在手上）
    footShAdd(av); moveFxAv(av, fdt); mfxTrailAv(av, av.real && av.real.B, fdt);   // 腳底貼地的暗影（07-z-foot-shadow.js）、起跳落地撲救的特效（07-z-move-fx.js）
  }
  if (typeof RPZ !== 'undefined') rpzEnd();
  footShDone(); moveFxTrails(Math.min(0.1, (now - (MFX2.last || now)) / 1000)); MFX2.last = now;
}
function refreshPeerAppearance(p2) {
  if (!VM.on && ROOM?.snapshot?.flow?.phase === 'pick') vbWarmHeads();   /* 12-13：選位時才收到的外觀，小地圖頭像也先拍好 */
  (NET.looks ||= new Map()).set(p2.id, { ch: p2.ch, tj: p2.tj || null, c: p2.c });   // 12-11：記下他最後的外觀，斷線後電腦代打用他的角色（vmSubAi）
  const kt = peerKitTeam(p2.id), kit = teamKit(kt);   /* 12-29 分好隊就先換，不等開打（07-z-peer-kit.js） */
  const tj = tjOk(p2.tj), tjKey = tj ? JSON.stringify(tj) : '';   // WEB-010 球隊球衣；12-07 比賽中也穿自己的球衣
  if (tj && p2.avTj === tjKey && p2.avCode === p2.ch) p2.av.gameKit = kit;   /* 12-29 穿自己的球衣：哪一隊都長一樣，不用整個人重做 */
  if (p2.av.gameKit === kit && p2.avCode === p2.ch && (p2.avTj || '') === tjKey) return;
  const old = p2.av, av = makeAvatar(p2.c, p2.ch, kt, tj, true); p2.avTj = tjKey;
  av.g.position.copy(old.g.position); av.g.rotation.copy(old.g.rotation);
  av.body.position.copy(old.body.position); av.phase = old.phase;
  av.g.add(p2.tag);
  if (p2.racket) av.hands[0].add(p2.racket);
  scene.remove(old.g); scene.add(av.g); p2.av = av; p2.avCode = p2.ch;
}
// ---- 全身姿勢（弧度）：sh＝肩膀 [往前抬（負）, 往外張]、el＝手肘彎、hip＝大腿往前抬、kn＝膝蓋彎、sp＝上身前傾（負＝後仰）、tw＝上身轉、arm＝跑步時手要不要擺
// 參考排球動作：接球低重心、前臂伸直併攏成平台；舉球雙手在額頭前、手肘彎成窗戶再一起推出去；扣球起跳拉弓（右手肘高、左手指球）、揮臂、收在身體另一側；攔網雙手伸直往網子上方壓
const AVP = {
  idle: { sh: [[-0.08, 0.1], [-0.08, 0.1]], el: [0.3, 0.3], hip: [0.02, 0.02], kn: [0.06, 0.06], sp: 0.04, tw: 0 },
  ready: { sh: [[-0.62, 0.22], [-0.62, 0.22]], el: [0.95, 0.95], hip: [0.85, 0.85], kn: [1.3, 1.3], hab: [0.2, 0.2], sp: 0.58, tw: 0, arm: 0.15, gait: 0.6 },
  crouch: { sh: [[-0.75, 0.2], [-0.75, 0.2]], el: [0.7, 0.7], hip: [1.25, 1.25], kn: [1.95, 1.95], hab: [0.28, 0.28], sp: 0.72, tw: 0, arm: 0.1, gait: 0.45 },   // 按住 Ctrl 蹲低：膝蓋彎更多、重心更低   // 接球準備：腳比肩寬、膝蓋彎、重心往前、雙手在腰前
  bump: { sh: [[-0.98, -0.14], [-0.98, -0.14]], el: [0.02, 0.02], hip: [1.35, 1.35], kn: [2.08, 2.08], hab: [0.2, 0.2], sp: 0.65,   /* 12-10 使用者「蹲接應該更低」：髖 82→56 cm（比蹲低 62 還低） */ tw: 0, arm: 0, gait: 0.5 },   // 墊球：手臂打直併攏成平台、壓低
  bumpStand: { sh: [[-0.98, -0.14], [-0.98, -0.14]], el: [0.02, 0.02], hip: [0.75, 0.75], kn: [1.1, 1.1], hab: [0.18, 0.18], sp: 0.45,   /* 12-10 使用者「單純按 V 高一點點」：髖 104→91 cm（站著 109） */ tw: 0, arm: 0, gait: 0.5 },   // 站著墊球（沒按 Ctrl）：膝蓋微彎，重心比蹲接高
  bumpHit: { sh: [[-1.12, -0.14], [-1.12, -0.14]], el: [0, 0], hip: [0.55, 0.55], kn: [0.8, 0.8], hab: [0.16, 0.16], sp: 0.36, tw: 0, arm: 0, gait: 0.4 },   // 墊到球：腿往上送、平台抬到胸前（手不甩）
  setReady: { sh: [[-2.6, 0.7], [-2.6, 0.7]], el: [1.5, 1.5], shr: [1.5, 1.5], /* 2026-12-01：量新角色的骨頭調的，兩手腕隔約 34 公分（以前 60 公分，像舉雙手投降）、手肘往外 */ hip: [0.38, 0.3], kn: [0.68, 0.55], hab: [0.08, 0.08], sp: -0.04, tw: 0, arm: 0, gait: 0.6 },   // 舉球準備：雙手在額頭前上方（手肘張開成窗戶）
  setPush: { sh: [[-2.98, 0.16], [-2.98, 0.16]], el: [0.18, 0.18], hip: [0.1, 0.06], kn: [0.14, 0.1], hab: [0.06, 0.06], sp: -0.14, tw: 0, arm: 0, gait: 0.4 },   // 舉出去：腿、手一起伸直往上推
  // 背舉準備、碰球（2026-12-01 使用者照片）：手肘往外打開、雙手在頭頂上方包住球、上身後仰、抬頭看球。shr＝上臂繞自己轉（手肘往外、前臂才能往內收）
  setBackReady: { sh: [[-2.9, 0.6], [-2.9, 0.6]], el: [1.4, 1.4], shr: [1.35, 1.35], hip: [0.12, 0.05], kn: [0.35, 0.3], hab: [0.1, 0.1], sp: -0.38, head: [-0.95, 0], tw: 0, arm: 0, gait: 0.5 },
  setBack: { sh: [[-3.2, 0.12], [-3.2, 0.12]], el: [0.12, 0.12], hip: [-0.05, -0.05], kn: [0.12, 0.12], sp: -0.48, head: [-0.9, 0], tw: 0, arm: 0, gait: 0.4 },   // 背舉：上身往後仰
  hold: { sh: [[-0.85, -0.1], [-0.85, -0.1]], el: [1.0, 1.0], hip: [0.03, 0.03], kn: [0.08, 0.08], sp: 0.04, tw: 0, arm: 0 },
  approach: { sh: [[1.0, 0.18], [1.0, 0.18]],   /* 12-14 使用者「擺臂手臂折太多」：手往後抬到大約水平（加上身前傾約 93°）；以前 1.7 會抬到肩膀上面 */ el: [0.12, 0.12], hip: [0.8, 0.45], kn: [1.3, 0.95], hab: [0.1, 0.1], sp: 0.62, tw: 0, arm: 0, gait: 0.8 },   // 助跑最後一步：雙手甩到後面、蹲低
  takeoff: { sh: [[-2.75, 0.22], [-2.75, 0.22]], el: [0.18, 0.18], hip: [0.12, 0.08], kn: [0.22, 0.18], sp: 0.02, tw: 0, arm: 0, gait: 0, shy: [0.07, 0.07] },   // 起跳：雙手從後面往上甩（帶著身體往上）、腿蹬直
  // 12-14 使用者「修攻擊擺臂到躬身制空」：雙手由後 → 經過身體兩側往前 → 往上甩（avAirPose 照時間接），拉弓時肚子往前頂、大腿往後、小腿勾起來，在空中慢慢拉得更開
  swBack: { sh: [[0.95, 0.16], [0.95, 0.16]], el: [0.05, 0.05], hip: [0.5, 0.25], kn: [0.8, 0.6], hab: [0.06, 0.06], sp: 0.42, tw: 0, head: [-0.15, 0], arm: 0, gait: 0 },
  swLow: { sh: [[-0.35, 0.1], [-0.35, 0.1]], el: [0.1, 0.1], hip: [0.14, 0.04], kn: [0.28, 0.2], hab: [0.04, 0.04], sp: 0.16, tw: 0, head: [-0.2, 0], arm: 0, gait: 0 },
  bowOpen: { sh: [[-1.6, 0.45], [-2.0, 0.45]], el: [1.6, 0.12], hip: [-0.17, -0.17], kn: [0.75, 0.75], hab: [0.05, 0.05], bow: 0.75, sp: -0.22, tw: -0.8, head: [-0.25, 0.55], arm: 0, gait: 0 },
  airHang: { sh: [[-2.0, 0.12], [-2.2, 1.2]], el: [1.5, 0.08], hip: [-0.52, -0.52], kn: [1.6, 1.6], hab: [0.07, 0.07], bow: 0.65, sp: -0.58, tw: -1.4, head: [-0.1, 1.22], arm: 0, gait: 0 },
  airUp: { sh: [[-2.0, 0.2], [-2.2, 1.2]], el: [1.45, 0.1],   /* 12-14 使用者：輔助手（沒扣球那隻）伸向身體中間正前方，以前往外歪 40 公分；左撇子照鏡像 */   /* 2026-11-25 使用者：右手別拉到頭後面，在右耳旁稍微後方一點 */ hip: [-0.37, -0.37], kn: [1.25, 1.25], hab: [0.06, 0.06], bow: 1, sp: -0.45, tw: -1.35, head: [-0.12, 1.2], arm: 0, gait: 0 },   /* 頭轉回來看前方的球（上身側身、臉朝網子） */   /* 2026-11-25 照預覽頁與使用者給的參考照：上身側身約 80°（右肩往後）、左手往斜上指著球、右手肘抬到肩膀高、前臂直立、手在頭後上方（不貼頭） */
  spikeElbow: { sh: [[-2.75, 0.55], [-1.2, 0.6]], el: [2.05, 0.9], hip: [-0.35, -0.15], kn: [1.4, 1.1], hab: [0.06, 0.05], sp: -0.2, tw: -0.55, head: [-0.1, 0.55], arm: 0, gait: 0 },   // 揮臂第一段：上身轉回一半、手肘先往前上帶、前臂和手還留在頭後（蓄力），碰到球才甩出去   // 空中拉弓：身體往後彎成弓、右手肘拉高到耳後、左手指球、小腿往後收
  spikeHit: { sh: [[-3.0, 0.1], [-0.85, 0.3]], el: [0.05, 1.3], hip: [0.5, 0.32], kn: [0.8, 0.6], sp: 0.34, tw: 0.25, head: [0, -0.25],   /* 上身從側身一路轉回來再過頭一點＝甩出去；頭看前方 */ arm: 0, gait: 0, shy: [0.1, 0] },   // 擊球：收腹把弓放掉，右手在最高點往前下壓、左手收到腰
  spikeFollow: { sh: [[-0.4, -0.38], [-0.3, 0.28]], el: [0.4, 1.1], hip: [0.7, 0.5], kn: [1.0, 0.8], sp: 0.55, tw: 0.5, head: [0, -0.45], arm: 0, gait: 0.3 },   /* 2026-11-25 上身繼續往前轉（右肩往前） */   // 收手：手揮到身體另一側
  // 跳發拋球（2026-11-25 照預覽頁）：左手把球帶到身體中線胸前 → 從中線往正上方伸直高拋、抬頭看球；右手放鬆垂在身側
  jsPrep: { sh: [[0.15, 0.15], [-0.95, -0.32]], el: [0.35, 0.75], hip: [0.12, 0.3], kn: [0.25, 0.35], sp: 0.12, tw: 0, head: [0.05, 0], arm: 0, gait: 0 },
  jsToss: { sh: [[0.3, 0.18], [-2.95, -0.14]], el: [0.3, 0.06], hip: [0.02, 0.2], kn: [0.06, 0.2], sp: -0.12, tw: 0, head: [-0.7, 0], arm: 0, gait: 0, shy: [0, 0.08] },
  jsWatch: { sh: [[0.25, 0.15], [-0.55, 0.05]], el: [0.3, 0.4], hip: [0.1, 0.2], kn: [0.2, 0.3], sp: 0.08, tw: 0, head: [-0.6, 0], arm: 0, gait: 0.6 },
  // 跳發的腳步（右撇子；腳 0＝右、1＝左）：拋完看球小碎步 → 左大步 → 右大步（雙手往後擺）→ 左腳併上
  jsShufR: { sh: [[0.25, 0.15], [-0.4, 0.1]], el: [0.3, 0.45], hip: [0.38, -0.08], kn: [0.6, 0.3], hab: [0.06, 0.06], sp: 0.16, tw: 0, head: [-0.6, 0], arm: 0, gait: 0 },
  jsShufL: { sh: [[0.25, 0.15], [-0.4, 0.1]], el: [0.3, 0.45], hip: [-0.08, 0.38], kn: [0.3, 0.6], hab: [0.06, 0.06], sp: 0.16, tw: 0, head: [-0.6, 0], arm: 0, gait: 0 },
  jsStepL: { sh: [[-0.45, 0.15], [-0.45, 0.15]], el: [0.3, 0.3], hip: [-0.4, 0.75], kn: [0.4, 0.55], hab: [0.08, 0.08], sp: 0.35, tw: 0, head: [-0.5, 0], arm: 0, gait: 0 },
  jsStepR: { sh: [[1.4, 0.18], [1.4, 0.18]], el: [0.12, 0.12], hip: [0.85, -0.45], kn: [0.75, 0.45], hab: [0.1, 0.1], sp: 0.55, tw: 0, head: [-0.5, 0], arm: 0, gait: 0 },
  // 2026-12-14 使用者「第三人稱沒有手做拋球的細節」：飄球＝雙手在腰前捧球、屈膝 → 兩手一起往上送到臉前、掌心朝上張開；跳發＝左手托球沉到腰前、右手放開往後 → 左手打直往上送（前面的 jsToss）
  tossDip: { sh: [[0.35, 0.2], [-0.62, -0.22]], el: [0.4, 0.95], hip: [0.35, 0.5], kn: [0.6, 0.7], sp: 0.22, tw: 0.12, head: [0.1, 0], arm: 0, gait: 0 },
  toss2Dip: { sh: [[-0.6, -0.08], [-0.6, -0.08]], el: [1.0, 1.0], hip: [0.45, 0.45], kn: [0.75, 0.75], sp: 0.24, tw: 0, head: [0.05, 0], arm: 0, gait: 0 },
  toss2Up: { sh: [[-2.3, 0.02], [-2.3, 0.02]], el: [0.35, 0.35], hip: [0.02, 0.1], kn: [0.05, 0.12], sp: -0.08, tw: 0, head: [-0.5, 0], arm: 0, gait: 0.4, shy: [0.05, 0.05] },
  serveToss: { sh: [[-2.4, 0.6], [-2.9, 0.1]], el: [1.9, 0.1], hip: [0.05, 0.25], kn: [0.12, 0.3], sp: -0.12, tw: 0.35, arm: 0 },
  blockReady: { sh: [[-2.15, 0.28], [-2.15, 0.28]], el: [1.7, 1.7], hip: [0.35, 0.35], kn: [0.7, 0.7], sp: 0.08, tw: 0, arm: 0 },
  block: { sh: [[-2.78, 0.08], [-2.78, 0.08]], el: [0.05, 0.05], hip: [0.12, 0.12], kn: [0.3, 0.3], sp: 0.08, tw: 0, arm: 0, gait: 0, shy: [0.08, 0.08], bk: 1 },   // 攔網：雙手伸直往網子對面上方壓（bk：照時間排的攔網，blkPose）
  // 12-26 攔網一整套（blkPose）：起跳手從臉前往上推（以前從身體兩側一格甩到頭上）→ 封網 → 往下掉時手收到臉前 → 落地屈膝
  blkRise: { sh: [[-2.0, 0.2], [-2.0, 0.2]], el: [1.85, 1.85], hip: [0.06, 0.06], kn: [0.1, 0.1], sp: 0.03, tw: 0, arm: 0, gait: 0 },
  blkDown: { sh: [[-1.85, 0.2], [-1.85, 0.2]], el: [1.5, 1.5], hip: [0.3, 0.3], kn: [0.45, 0.45], sp: 0.12, tw: 0, arm: 0, gait: 0 },
  blkLand: { sh: [[-1.0, 0.24], [-1.0, 0.24]], el: [1.6, 1.6], hip: [0.62, 0.62], kn: [1.05, 1.05], hab: [0.1, 0.1], sp: 0.28, tw: 0, arm: 0, gait: 0.5 },
  land: { sh: [[-0.55, 0.35], [-0.55, 0.35]], el: [0.75, 0.75], hip: [0.9, 0.9], kn: [1.5, 1.5], hab: [0.16, 0.16], sp: 0.45, tw: 0, arm: 0, gait: 0.5 },   // 落地：雙腳張開彎膝緩衝
  dive: { sh: [[-3.05, 0.22], [-3.05, 0.22]], el: [0.05, 0.05], hip: [-0.12, 0.05], kn: [0.25, 0.75], sp: -0.2, tw: 0, arm: 0, gait: 0 },   // 往前撲（魚躍）：雙手往前伸、抬頭挺胸、腳往後伸
  sideDive: { sh: [[-3.0, 0.35], [-1.1, -0.25]], el: [0.05, 1.5], hip: [0.3, 0.8], kn: [0.45, 1.25], hab: [0.05, 0.2], sp: 0.12, tw: 0.25, arm: 0, gait: 0 },   // 往右邊撲（側倒）：右手往球的方向伸長、左手收在胸前、腿彎著側躺；往左撲＝左右對調
  down: { sh: [[-1.55, 0.55], [-1.55, 0.55]], el: [1.45, 1.45], hip: [0.05, 0.15], kn: [0.25, 0.55], sp: 0, tw: 0, arm: 0, gait: 0 },   // 撲完趴在地上：雙手撐地準備起來
  downSide: { sh: [[-2.3, 0.55], [-1.25, 0.65]], el: [0.5, 1.25], hip: [0.65, 0.95], kn: [1.05, 1.45], hab: [0.05, 0.15], sp: 0.25, tw: 0.2, arm: 0, gait: 0 },   // 側倒在地上：手撐著、腿收起來準備翻身站起
  // 魚躍（參考實際動作）：飛出去身體接近水平、雙手往前伸、抬頭挺胸、腿往後伸直 → 手先撐地、手肘彎緩衝、小腿開始往上翹 → 胸口貼地往前滑、小腿翹高（蠍子）
  diveFly: { sh: [[-3.05, 0.15], [-3.05, 0.15]], el: [0.05, 0.05], hip: [-0.18, -0.08], kn: [0.12, 0.3], hab: [0.04, 0.04], sp: -0.32, tw: 0, arm: 0, gait: 0 },
  diveCatch: { sh: [[-2.15, 0.45], [-2.15, 0.45]], el: [0.75, 0.75], hip: [-0.12, -0.12], kn: [0.95, 1.15], hab: [0.06, 0.06], sp: -0.5, tw: 0, arm: 0, gait: 0 },
  diveSlide: { sh: [[-2.65, 0.45], [-2.0, 0.6]], el: [0.35, 0.95], hip: [-0.06, 0.08], kn: [1.75, 1.95], hab: [0.08, 0.1], sp: -0.58, tw: 0, arm: 0, gait: 0 },
  // 魚躍（2026-11-19 使用者給的分解圖）：蹬地飛撲、單手往球伸 → 雙前臂和手肘先著地、抬頭 → 胸口著地、手肘貼地往前滑、雙腿懸空 → 腹部貼地、腿還抬著 → 大腿貼地順勢滑 → 雙手推地起身
  diveReach: { sh: [[-3.0, 0.05], [-2.3, 0.35]], el: [0.05, 0.45], hip: [-0.15, -0.05], kn: [0.25, 0.5], hab: [0.05, 0.08], sp: -0.25, tw: 0.1, arm: 0, gait: 0, head: [-0.35, 0] },
  diveForearm: { sh: [[-1.85, 0.32], [-1.85, 0.32]], el: [1.45, 1.45], hip: [-0.5, -0.45], kn: [0.45, 0.6], hab: [0.06, 0.06], sp: -0.45, tw: 0, arm: 0, gait: 0, head: [-0.75, 0] },
  diveChest: { sh: [[-1.85, 0.34], [-1.85, 0.34]], el: [1.5, 1.5], hip: [-0.55, -0.5], kn: [0.55, 0.7], hab: [0.06, 0.06], sp: -0.5, tw: 0, arm: 0, gait: 0, head: [-0.8, 0] },
  diveBelly: { sh: [[-1.8, 0.34], [-1.8, 0.34]], el: [1.5, 1.5], hip: [-0.38, -0.34], kn: [0.75, 0.9], hab: [0.06, 0.06], sp: -0.38, tw: 0, arm: 0, gait: 0, head: [-0.7, 0] },
  diveThigh: { sh: [[-1.75, 0.34], [-1.75, 0.34]], el: [1.45, 1.45], hip: [-0.08, -0.06], kn: [0.95, 1.1], hab: [0.06, 0.06], sp: -0.22, tw: 0, arm: 0, gait: 0, head: [-0.55, 0] },
  // 側接（往右；往左＝鏡像）：右腳往旁邊大跨一步蹲很低、左腳往旁邊伸直，上身往球那邊壓低、雙手併攏往下伸 → 坐到右邊屁股上、右手往球伸長 → 往後滾成仰躺、腳翹起來
  sideLunge: { sh: [[-1.05, -0.1], [-1.05, -0.32]], el: [0.02, 0.02], hip: [1.05, 0.15], kn: [1.85, 0.05], hab: [0.75, 0.65], sp: 0.72, tw: -0.85, arm: 0, gait: 0 },
  sideFall: { sh: [[-3.0, 0.35], [-0.9, 0.65]], el: [0.05, 1.2], hip: [1.05, 0.65], kn: [1.45, 1.05], hab: [0.3, 0.3], sp: 0.22, tw: 0.3, arm: 0, gait: 0 },
  sideRoll: { sh: [[-2.4, 0.95], [-1.6, 0.95]], el: [0.3, 0.6], hip: [1.75, 1.55], kn: [1.0, 1.35], hab: [0.1, 0.25], sp: -0.1, tw: 0.1, arm: 0, gait: 0 },
  // 照影片補的：魚躍起步的低弓箭步（右腳在前蹲很低、左腳往後伸直、右手往球伸低）；滾翻的側躺（球那側的手沿著地板往頭上伸）、腳翻過肩膀時縮成一團、最後跪著雙手撐地
  diveLunge: { sh: [[-1.45, 0.08], [-0.85, 0.22]], el: [0.05, 0.35], hip: [1.25, -0.25], kn: [1.75, 0.18], hab: [0.06, 0.06], sp: 0.55, tw: 0, arm: 0, gait: 0 },
  sideFlat: { sh: [[-3.05, 0.25], [-0.55, 0.55]], el: [0.05, 0.5], hip: [0.35, 0.2], kn: [0.35, 0.45], hab: [0.1, 0.15], sp: 0.1, tw: 0.2, arm: 0, gait: 0 },
  sideTuck: { sh: [[-2.1, 0.55], [-1.7, 0.75]], el: [1.0, 1.2], hip: [2.0, 2.0], kn: [2.1, 2.1], hab: [0.12, 0.12], sp: 0.55, tw: 0, arm: 0, gait: 0 },
  sit: { sh: [[-0.3, 0.14], [-0.3, 0.14]], el: [0.7, 0.7], hip: [1.5, 1.5], kn: [1.45, 1.45], hab: [0.1, 0.1], sp: 0.08, tw: 0, arm: 0, gait: 0 },   // 坐著（椅子、沙發、裁判椅）
  kneel: { sh: [[-1.25, 0.22], [-1.25, 0.22]], el: [0.15, 0.15], hip: [1.45, 1.45], kn: [2.3, 2.3], hab: [0.14, 0.14], sp: 0.45, tw: 0, arm: 0, gait: 0 },
  // 撲救起身（2026-12-06）：身體前傾約 55 度、雙手撐地，右腳收到胸口下面（左腳還在後面跪著）→ 單膝跪的弓箭步：右腳踩在前面、左膝跪地、上身直起來（腳 0＝右、1＝左）
  getKnee: { sh: [[-0.95, 0.15], [-0.95, 0.15]], el: [0.1, 0.1], hip: [1.55, 0.95], kn: [2.05, 1.6], hab: [0.14, 0.12], sp: 0.1, tw: 0, arm: 0, gait: 0, head: [-0.5, 0] },
  getLunge: { sh: [[-0.45, 0.2], [-0.45, 0.2]], el: [0.85, 0.85], hip: [1.6, 0.25], kn: [1.5, 1.5], hab: [0.12, 0.1], sp: 0.15, tw: 0, arm: 0, gait: 0, head: [-0.2, 0] },
  // 互動：擊掌（舉手等、拍下去）、嘲諷（挺胸、雙手掌心朝上比「來啊」）
  hi5Up: { sh: [[-2.95, 0.3], [-2.95, 0.3]], el: [0.15, 0.15], hip: [0.05, 0.05], kn: [0.1, 0.1], sp: -0.06, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手舉高等隊友
  hi5Two: { sh: [[-2.9, 0.2], [-2.9, 0.2]], el: [0.75, 0.75], hip: [0.08, 0.08], kn: [0.18, 0.18], sp: 0.0, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手舉到面前上方、靠過去
  hi5Hit: { sh: [[-2.62, 0.12], [-2.62, 0.12]], el: [0.15, 0.15], hip: [0.14, 0.14], kn: [0.26, 0.26], sp: 0.16, tw: 0, arm: 0, gait: 1, palm: 1 },   // 雙手往前推、身體往前靠：掌心拍在一起
  // 12-26 使用者「拍手 比讚的動作都不對」「他們做的都是擊掌的動作」：以前借用 hi5Up（雙手舉高）。手確實的位置、手指在 js/avatar-real.js gesOnHand
  thumb: { sh: [[-1.55, 0.5], [0.02, 0.12]], el: [0.9, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.06, 0.06], sp: -0.04, tw: 0, arm: 0, gait: 1 },
  clap: { sh: [[-0.95, 0.25], [-0.95, 0.25]], el: [1.5, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.06, 0.06], sp: 0.03, tw: 0, arm: 0, gait: 1 },
  wall: { sh: [[-1.9, 0.35], [0.35, 0.75]], el: [2.2, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.1, 0.1], sp: -0.04, tw: 0, arm: 0, gait: 1 },   // 掛電話（12-27 使用者，以前叫推牆）
  taunt: { sh: [[-0.8, 0.2], [-1.6, 0]], el: [1.6, 2.2], hip: [0.12, 0.12], kn: [0.25, 0.25], hab: [0.12, 0.12], sp: 0, tw: 0, arm: 0, gait: 0.5 },   // 12-27 使用者：一手遮鼻子嘴巴、一手在胸前左右搧、身體左右搖、腳左右踩
  // 12-30 使用者挑的：搖手指、噓、拍灰塵、指隊友、抱歉、撞胸（等人回）。手確實的位置在 js/avatar-emotes.js
  nono: { sh: [[-0.9, 0.3], [0.35, 0.75]], el: [2.0, 1.5], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.1, 0.1], sp: -0.03, tw: 0, arm: 0, gait: 1 },
  shh: { sh: [[-1.2, 0.1], [0.02, 0.12]], el: [2.2, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: 0.06, tw: 0, arm: 0, gait: 1 },
  dust: { sh: [[-1.1, -0.3], [0.02, 0.15]], el: [2.0, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: -0.03, tw: 0, arm: 0, gait: 1 },
  point: { sh: [[-1.4, 0.2], [0.02, 0.12]], el: [0.4, 0.25], hip: [0.05, 0.05], kn: [0.12, 0.12], hab: [0.08, 0.08], sp: 0, tw: 0, arm: 0, gait: 1 },
  sorry: { sh: [[-0.95, 0.25], [-0.95, 0.25]], el: [1.9, 1.9], hip: [0.05, 0.05], kn: [0.1, 0.1], hab: [0.03, 0.03], sp: 0.05, tw: 0, arm: 0, gait: 1 },
  chest: { sh: [[-0.3, 0.7], [-0.3, 0.7]], el: [0.7, 0.7], hip: [0.08, 0.08], kn: [0.18, 0.18], hab: [0.1, 0.1], sp: -0.04, tw: 0, arm: 0, gait: 1 },
  wipe: { sh: [[-1.3, 0.1], [-0.9, 0.3]], el: [0.4, 0.8], hip: [1.6, 1.6], kn: [2.2, 2.2], hab: [0.3, 0.3], sp: 0.7, tw: 0, arm: 0, gait: 0, head: [0.05, 0] },   // 擦地板：蹲到底、膝蓋打開、上身往前壓
  star: { sh: [[-0.05, 1.45], [-0.05, 1.45]], el: [0.12, 0.12], hip: [0.02, 0.02], kn: [0.06, 0.06], hab: [0.42, 0.42], sp: 0, tw: 0, arm: 0, gait: 0, head: [0.05, 0] },   // 躺平：大字
  star2: { sh: [[-0.05, 1.45], [-0.05, 1.5]], el: [0.12, 0.2], hip: [0.02, 0.02], kn: [0.06, 0.1], hab: [0.42, 0.45], sp: 0, tw: 0, arm: 0, gait: 0, head: [0.02, 0.4] },
  // 球拍：準備（拍頭在前上方）、上手（拉拍→擊球→收拍）、側身抽球
  rkReady: { sh: [[-1.2, 0.6], [-0.8, 0.25]], el: [1.5, 0.9], hip: [0.55, 0.55], kn: [0.95, 0.95], sp: 0.35, tw: 0, arm: 0 },
  rkOverCock: { sh: [[-2.6, 0.75], [-2.7, 0.1]], el: [2.1, 0.2], hip: [0.2, 0.4], kn: [0.3, 0.6], sp: -0.25, tw: 0.5, arm: 0 },
  rkOverHit: { sh: [[-3.05, 0.1], [-1.2, 0.2]], el: [0.05, 1.0], hip: [0.2, 0.3], kn: [0.3, 0.5], sp: 0.05, tw: -0.1, arm: 0 },
  rkOverFollow: { sh: [[-0.7, -0.5], [-0.5, 0.2]], el: [0.4, 1.1], hip: [0.4, 0.3], kn: [0.6, 0.5], sp: 0.4, tw: -0.5, arm: 0 },
  rkSideBack: { sh: [[-1.2, 1.3], [-0.9, 0.2]], el: [0.9, 0.8], hip: [0.6, 0.4], kn: [1.0, 0.7], sp: 0.3, tw: 0.7, arm: 0 },
  rkSideFollow: { sh: [[-1.5, -0.6], [-0.6, 0.3]], el: [0.6, 0.9], hip: [0.5, 0.5], kn: [0.9, 0.9], sp: 0.3, tw: -0.6, arm: 0 },
};
// 12-14 使用者「躬身不夠久」：swUp＝手往上甩時身體就開始往後彎；airLead＝手肘往前帶時身體和腿還是弓的，碰到球才收
// 12-15 使用者給教學影片：不要 high draw（扣球手先舉到頭頂再往下拉）→ 改拉弓式：扣球手往前甩到肩膀高就直接把手肘往後拉到耳朵旁，輔助手照樣往上指。手最高點從頭頂上 0.5 m 降到耳朵旁 0.29 m
AVP.plantArm = { ...AVP.approach, sh: [[-0.2, 0.12], [-0.2, 0.12]], el: [0.12, 0.12], gait: 0 };   // 踩地最後一下：雙手甩到身體兩側往前、腿還蹲著
AVP.swUp = { ...AVP.takeoff, sh: [[-1.7, 0.25], [-2.75, 0.22]], el: [0.55, 0.18], hip: [-0.12, -0.12], kn: [0.52, 0.52], sp: -0.16, head: [-0.2, 0.2] };
// 12-26 拱背從手機鏡頭（背後）看得出來：以前慢慢拉、打到球前一刻才最彎（早一點打到只剩 0.08 秒）→ 離地 0.17 秒就拉到底、彎深一點，撐到碰球前 0.06 秒才收
//   bow＝再多彎幾成（avBow）：第三人稱、別人、電腦、重播才加；第一人稱不加（加了輔助手和袖子會貼近鏡頭、擋到球）。手的時間、起跳、打球時間都不變
AVP.airLead = { ...AVP.spikeElbow, hip: [-0.46, -0.46], kn: [1.5, 1.5], hab: [0.07, 0.07], bow: 0.9, sp: -0.4, tw: -0.7, head: [-0.1, 0.7] };
function avBow(P) { const w = P.bow; return { ...P, bow: 0, sp: P.sp - 0.24 * w, hip: P.hip.map((x) => x - 0.22 * w), kn: P.kn.map((x) => x + 0.36 * w) }; }
// 12-14 使用者「原地跳就是一般跳，不拉弓不躬身，可以用在跳舉；助跑跳得高才拉弓躬身」「躬身兩隻腳要一樣高」（上面 bowOpen～airHang 左右腳改成一樣）
//   jpDip＝稍微蹲、jpUp＝雙手順勢抬到臉前、jpTop＝手停在胸前等球（隨時可以舉）；jpCock／jpLead＝原地跳起來又按攻擊：只抬手，身體和腿直的
AVP.jpDip = { sh: [[0.4, 0.2], [0.4, 0.2]], el: [0.5, 0.5], hip: [0.55, 0.55], kn: [0.95, 0.95], hab: [0.08, 0.08], sp: 0.26, tw: 0, arm: 0, gait: 0 };
AVP.jpUp = { sh: [[-1.35, 0.22], [-1.35, 0.22]], el: [1.0, 1.0], hip: [0.06, 0.06], kn: [0.14, 0.14], hab: [0.05, 0.05], sp: 0.02, tw: 0, arm: 0, gait: 0 };
AVP.jpTop = { sh: [[-1.05, 0.3], [-1.05, 0.3]], el: [1.35, 1.35], hip: [0.14, 0.14], kn: [0.34, 0.34], hab: [0.06, 0.06], sp: 0.04, tw: 0, arm: 0, gait: 0 };
AVP.jpCock = { ...AVP.airUp, bow: 0, hip: [0.04, 0.04], kn: [0.28, 0.28], hab: [0.06, 0.06], sp: -0.1 };
AVP.jpLead = { ...AVP.spikeElbow, hip: [0.04, 0.04], kn: [0.28, 0.28], hab: [0.06, 0.06], sp: -0.06 };
AVP.gndUp = { ...AVP.airUp, bow: 0, hip: [-0.18, 0.12], kn: [1.3, 0.95], hab: [0, 0], sp: -0.3 };   // 站在地上拉弓（教練、沒跳就揮）：腿不往後勾，跟以前一樣
AVP.srvDraw = { ...avMix(AVP.idle, AVP.gndUp, 0.85), hip: [-0.12, 0.2], kn: [0.3, 0.3], head: [-0.5, 0], bow: 0, touch: undefined, hd: 1 };   // 站著發球拋完球：手往後拉、眼睛看球、前後腳站穩
// 會碰到球的姿勢：球靠近時手臂自動伸過去（avTouch）。spike＝右手、set＝雙手、bump＝雙手前臂、block＝雙手
for (const [k, t] of Object.entries({ setReady: 'set', setPush: 'set', setBack: 'set', setBackReady: 'set', bump: 'bump', bumpStand: 'bump', bumpHit: 'bump', airUp: 'spike', gndUp: 'spike', airHang: 'spike', airLead: 'spike', jpCock: 'spike', jpLead: 'spike', spikeElbow: 'spike', spikeHit: 'spike', block: 'block' })) AVP[k].touch = t;
// 有分慣用手的動作（2026-12-14 使用者：可以選左撇子，身體轉向也要不一樣）：表裡都是右撇子的樣子，左撇子在 avDrive 整個左右對調
for (const k of ['approach', 'plantArm', 'takeoff', 'swBack', 'swLow', 'swUp', 'airLead', 'jpCock', 'jpLead', 'bowOpen', 'airHang', 'airUp', 'gndUp', 'spikeElbow', 'spikeHit', 'spikeFollow', 'jsPrep', 'jsToss', 'jsWatch', 'jsShufR', 'jsShufL', 'jsStepL', 'jsStepR', 'tossDip', 'serveToss']) AVP[k].hd = 1;
function avMix(a, b, t) {
  t = clamp(t, 0, 1); const L = (x, y) => x + (y - x) * t, ha = a.hab || [0, 0], hb = b.hab || [0, 0];
  return { sh: [0, 1].map((i) => [L(a.sh[i][0], b.sh[i][0]), L(a.sh[i][1], b.sh[i][1])]), el: [0, 1].map((i) => L(a.el[i], b.el[i])), hip: [0, 1].map((i) => L(a.hip[i], b.hip[i])), kn: [0, 1].map((i) => L(a.kn[i], b.kn[i])), hab: [0, 1].map((i) => L(ha[i], hb[i])), shr: [0, 1].map((i) => L(a.shr?.[i] || 0, b.shr?.[i] || 0)), ankle: [0, 1].map(i => L(a.ankle?.[i] || 0, b.ankle?.[i] || 0)), head: [0, 1].map(i => L(a.head?.[i] || 0, b.head?.[i] || 0)), lean: L(a.lean || 0, b.lean || 0), bow: L(a.bow || 0, b.bow || 0), sp: L(a.sp, b.sp), tw: L(a.tw || 0, b.tw || 0), arm: L(a.arm ?? 1, b.arm ?? 1), gait: L(a.gait ?? 1, b.gait ?? 1), shy: [0, 1].map((i) => L((a.shy || [0, 0])[i], (b.shy || [0, 0])[i])), touch: t < 0.5 ? a.touch || b.touch : b.touch || a.touch, palm: (t < 0.5 ? a : b).palm, hd: a.hd || b.hd };
}
// 攻擊起跳後的空中動作：t＝離地幾秒。自己第三人稱、別人、電腦、重播都用這個。擊球最高點約 0.45 秒
//   12-14 使用者「躬身不夠久」：弓提早在 0.2 秒就拉開（以前 0.33），之後到打之前都撐著、慢慢再拉開一點（制空）
// 12-15 使用者給影片「從助跑、擺臂、起跳到拉弓打球的流暢度」：真人是踩地蹲下時雙手就從後面往下往前甩、離地那一刻手已經到前面肩膀高（手帶著身體往上）
//   以前按下跳的 0.1 秒雙手停在後面、離地後才開始擺 → 看起來先跳才擺手、中間斷一下。現在往後甩、往下甩放在踩地（avPrepPose），空中從手在身體兩側接著往上；起跳時機、高度、打球時間都不變
const AIR_K = [[0, 'swLow'], [0.05, 'swUp'], [0.1, 'bowOpen'], [0.17, 'airUp'], [0.45, 'airHang']];
// 助跑起跳的踩地（按下跳到離地 0.1 秒）：t＝踩地幾秒。雙手先甩到後面、再往下甩到身體兩側，蹲低前傾
function avPrepPose(t) { const u = clamp((t - 0.025) / 0.075, 0, 1), P = avMix(AVP.approach, AVP.plantArm, u * u * (3 - 2 * u)); P.kf = 1; return P; }
function avAirPose(t) {
  let i = 0; while (i < AIR_K.length - 2 && t >= AIR_K[i + 1][0]) i++;
  const [ta, a] = AIR_K[i], [tb, b] = AIR_K[i + 1], u = clamp((t - ta) / (tb - ta), 0, 1), P = avMix(AVP[a], AVP[b], i === 0 || i === AIR_K.length - 2 ? u * (2 - u) : u);
  P.kf = 1; return P;
}
// 原地跳（沒助跑）：t＝離地幾秒。自己、別人（動作代號 29）、重播都用這個
function avJumpPose(t) { return t < 0.13 ? avMix(AVP.jpDip, AVP.jpUp, t / 0.13) : avMix(AVP.jpUp, AVP.jpTop, (t - 0.13) / 0.22); }
// 左右對調的姿勢（往左撲＝往右撲的鏡像）
const AVP_MIR = new WeakMap();   // WeakMap：混出來的姿勢每一格都是新的，不能一直留著
// 拋球整套動作：t＝開始拋了幾秒、rel＝球離手的時間、two＝雙手（飄球）。自己第三人稱、別人、電腦、重播都用這個
function avTossPose(t, rel, two) {
  const A = two ? AVP.toss2Dip : AVP.tossDip, B = two ? AVP.toss2Up : AVP.jsToss, C = two ? AVP.idle : AVP.jsWatch, s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  if (t < rel * 0.45) return avMix(AVP.hold, A, s(t / (rel * 0.45)));
  if (t < rel + 0.14) return avMix(A, B, s((t - rel * 0.45) / (rel * 0.5)));   // 離手後手還留在上面 0.14 秒（送球的餘勢）
  return avMix(B, C, s((t - rel - 0.14) / 0.3));
}
// 電腦發球：拋完球揮臂手就往後拉開、手肘抬高，拋球那隻手指著球，等球掉下來（12-26 使用者「手不知道從哪裡伸出來打 拋球手的動作也沒做」：以前拋完兩手放下來站著，要打了才突然舉手）。T＝幾秒打到
function avServeArm(t, rel, T, two) {
  const P = avTossPose(t, rel, two), t0 = rel + 0.06, u = clamp((t - t0) / Math.max(0.1, Math.min(0.32, T - 0.2 - t0)), 0, 1); return u > 0 ? avMix(P, AVP.srvDraw, u * u * (3 - 2 * u)) : P;
}
// 拋球時托球的手：球離手前手掌貼在球下面，離手後 0.12 秒放開（js/avatar-real.js tossOnBall）。b＝球的 mesh
function avTossHand(av, b, t, rel, two) { av._toB = b && t < rel + 0.12 ? { p: b.position, two, w: t < rel ? clamp(t / 0.08, 0, 1) : 1 - (t - rel) / 0.12 } : null; }
function avMirror(P) { if (AVP_MIR.has(P)) return AVP_MIR.get(P); const sw = (a) => (a ? [a[1], a[0]] : a), M = { ...P, sh: sw(P.sh), el: sw(P.el), hip: sw(P.hip), kn: sw(P.kn), hab: sw(P.hab), shr: sw(P.shr), shy: sw(P.shy), ankle: sw(P.ankle), head: P.head && [P.head[0], -P.head[1]], lean: -(P.lean || 0), tw: -(P.tw || 0) }; AVP_MIR.set(P, M); return M; }
// 撲救的姿勢：dir＝撲出去的方向（自己身體的角度：0＝正前方、−π/2＝右手邊、π/2＝左手邊）；down＝已經倒在地上
const DIVE_D = [0, -Math.PI / 2, Math.PI / 2];
// 撲救動作的關鍵格（照實際影片）：[秒, 髖往撲的方向移多少, 髖多高, 往前倒（弧度）, 往撲的那側倒（弧度）, 姿勢]；中間平滑接
//   魚躍：低弓箭步往前倒 → 貼地平飛、腳往後上翹 → 手撐地（頭比腳低、腳翹高）→ 胸口滑出去 → 趴著準備撐起來
//   左右滾翻：側弓箭步、雙手往球那側伸到地上 → 坐到球那側屁股上、手伸長 → 側躺 → 腳從肩膀上方翻過去（整個人往球那側翻一圈）→ 跪著雙手撐地 → 站起來
// 最後一欄＝這一格哪裡貼地（avGroundSolve）：0＝空中（只防穿地）、1＝全身最低點貼地（腳、手撐地、跪）、2＝軀幹貼地（胸口、屁股、背、肩膀），穿進地板的手腳自己轉上來，不會把整個人撐高
const DIVE_KF = {
  // 2026-12-06 使用者：撲完站起來腳亂閃、用不可能的角度把腳伸直 → 以前趴著／跪著就結束，再整個慢慢混回站姿（腳穿過奇怪的角度、身體還從 0.95 m 外滑回來）
  //   現在加起身的關鍵格：撐起來 → 一腳收到胸口下面（四肢著地）→ 單膝跪的弓箭步、上身直起來 → 站起來（準備姿勢）；髖慢慢移回腳底，像跨一步起身，整段 1.2 秒內做完（倒地時間不變）
  fwd: [[0, 0, 0.98, 0, 0, 'ready', 1], [0.12, 0.1, 0.55, 0.8, 0, 'diveLunge', 1], [0.26, -0.5, 0.42, 1.4, 0, 'diveReach', 0], [0.36, -0.75, 0.3, 1.78, 0, 'diveForearm', 1], [0.48, -0.85, 0.1, 1.7, 0, 'diveChest', 2], [0.6, -0.9, 0.06, 1.6, 0, 'diveBelly', 2], [0.74, -0.93, 0.04, 1.52, 0, 'diveThigh', 2], [0.84, -0.95, 0.12, 1.4, 0, 'down', 1], [0.96, -0.8, 0.4, 0.95, 0, 'getKnee', 1], [1.08, -0.45, 0.62, 0.4, 0, 'getLunge', 1], [1.2, 0, 0.9, 0.1, 0, 'ready', 1]],
  side: [[0, 0, 0.98, 0, 0, 'idle', 1], [0.2, 0.12, 0.55, 0.35, 0.35, 'sideLunge', 1], [0.38, 0.2, 0.1, 0.15, 1.15, 'sideFall', 2], [0.54, 0.25, 0.04, -0.15, 1.55, 'sideFlat', 2], [0.7, 0.35, 0.3, 0.0, 3.0, 'sideTuck', 2], [0.84, 0.45, 0.25, 0.2, 4.6, 'sideTuck', 2], [0.96, 0.5, 0.3, 0.4, Math.PI * 2, 'kneel', 1], [1.08, 0.3, 0.62, 0.35, Math.PI * 2, 'getLunge', 1], [1.2, 0, 0.9, 0.1, Math.PI * 2, 'ready', 1]],
  // 髖的高度只是大概：真正的高度由 avGroundSolve 照貼地的部位往上抬或往下壓到剛好貼著地板
};
// fish＝魚躍（true）／側倒滾翻（false）；沒給就照方向分：球在左右兩側、或在身後 → 側倒滾翻（2026-11-19 使用者：魚躍只用在球在前方或遠處，往旁邊、往後魚躍很怪）
function avDiveKey(dir, t, fish) {
  const sn = Math.sin(dir), slip = fish === 'slip' && !!DIVE_KF.slip, side = slip ? false : fish === true ? false : fish === false ? true : Math.abs(sn) > 0.6 || Math.cos(dir) < -0.3, K = slip ? DIVE_KF.slip : side ? DIVE_KF.side : DIVE_KF.fwd, M = (p) => (side && sn > 0 ? avMirror(AVP[p]) : AVP[p]);
  let i = 0; while (i < K.length - 2 && t >= K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], u0 = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), u = u0 * u0 * (3 - 2 * u0), L = (j) => a[j] + (b[j] - a[j]) * u;
  return { side, sn, d: L(1), y: L(2), pitch: L(3), roll: L(4), pose: u >= 1 ? M(b[5]) : avMix(M(a[5]), M(b[5]), u), ga: a[6] ?? 1, gb: b[6] ?? 1, u };
}
// ---- 撲救貼地（2026-11-19 使用者：打滾像離地板一段距離在空中滾）
//   以前只有「最低點低於地板就整個人往上抬」：側滾時伸直的手、腳撐著，軀幹離地 30～77 cm；也不會往下貼，撲出去前兩格腳浮空
//   現在照關鍵格指定的部位貼地（往上抬、往下壓都會）；軀幹貼地時，穿進地板的手腳以肩膀／髖為軸轉上來平貼地板，最後才整個人防穿地
function avGroundChains(av) {
  const P = av._gp || (av._gp = avGroundPts(av)), pick = (os) => P.map((p, i) => (os.includes(p[0]) ? i : -1)).filter((i) => i >= 0);
  return { all: P.map((_, i) => i), torso: pick([av.spine, av.root, av.head]), limbs: [0, 1].flatMap((i) => [[av.arms[i], pick([av.arms[i], av.elbows[i], av.hands[i]])], [av.legs[i], pick([av.legs[i], av.knees[i], av.feet[i]].filter(Boolean))]]) };
}
function avLowest(av, idx, out) { let m = Infinity; for (const i of idx) { const [o, x, y, z] = av._gp[i]; GP_V.set(x, y, z).applyMatrix4(o.matrixWorld); if (GP_V.y < m) { m = GP_V.y; if (out) out.copy(GP_V); } } return m; }
// 一隻手／腳穿進地板：整節以肩膀（髖）為軸轉，讓最低點剛好在地板上（水平方向不變，像手腳平貼在地上）
function avLimbUp(av, bone, idx, gy) {
  for (let it = 0; it < 3; it++) {
    const m = avLowest(av, idx, TCH.T); if (m >= gy - 0.003) return;
    bone.getWorldPosition(TCH.S); const v = TCH.g.copy(TCH.T).sub(TCH.S), len = v.length(), dy = gy - TCH.S.y;
    if (len < 1e-4 || Math.abs(dy) >= len) return;   // 肩膀／髖本身在地板下：交給最後的整個人往上抬
    let hx = v.x, hz = v.z, hl = Math.hypot(hx, hz);
    if (hl < 1e-3) { av.g.getWorldPosition(TCH.V); hx = TCH.S.x - TCH.V.x; hz = TCH.S.z - TCH.V.z; hl = Math.hypot(hx, hz) || 1; }
    const h = Math.sqrt(len * len - dy * dy); TCH.V.set((hx / hl) * h, dy, (hz / hl) * h);
    TCH.q.setFromUnitVectors(v.normalize(), TCH.V.normalize());
    bone.getWorldQuaternion(TCH.qp); TCH.qw.copy(TCH.q).multiply(TCH.qp); bone.parent.getWorldQuaternion(TCH.qp).invert();
    bone.quaternion.copy(TCH.qp.multiply(TCH.qw)); bone.updateMatrixWorld(true);
  }
}
function avGroundSolve(av, DK, fa) {
  const R = av.root, sc = av.g.scale.y || 1, gy = av.g.getWorldPosition(GP_V).y + 0.022, C = av._gch || (av._gch = avGroundChains(av));   // 場地表面比 0 高一點（最多約 2.2 cm）
  const lift = (mode) => (mode === 3 ? 0 : mode === 2 ? gy - avLowest(av, C.torso) : mode === 1 ? gy - avLowest(av, C.all) : Math.max(0, gy - avLowest(av, C.all)));
  let L = DK.ga === DK.gb ? lift(DK.ga) : lift(DK.ga) * (1 - DK.u) + lift(DK.gb) * DK.u;
  if (L < 0) L *= fa;   // 剛撲出去／正在起來（fa＜1）只防穿地，不硬往下壓
  R.position.y += L / sc; R.updateMatrixWorld(true);
  if (DK.ga === 3 || DK.gb === 3) return;   // 12-31 躺平坐起來到站直：公仔的頭很大、屁股沒有量的點，照軀幹貼地會把人壓進地板、腿被推到空中；真人模型自己會貼地
  for (const [bone, idx] of C.limbs) avLimbUp(av, bone, idx, gy);
  const m = avLowest(av, C.all); if (m < gy) { R.position.y += (gy - m) / sc; R.updateMatrixWorld(true); }
}
function avDivePose(dir, down) { const sn = Math.sin(dir), side = Math.abs(sn) > 0.6, P = down ? (side ? AVP.downSide : AVP.down) : side ? AVP.sideDive : AVP.dive; return side && sn > 0 ? avMirror(P) : P; }
// 攔網的姿勢加上雙手往左右移（s＞0＝往人物的右手邊；右手往外張、左手往內收）
// 接球斜平台（全身，第三人稱和別人看到的你）：t＞0＝右手高、左手低；t＜0 反過來。12-23 使用者「手就不要左右伸了」：身體不扭，手留在身體正前方
const RECV_FOOT = 1;
function avRecvPose(P, t) {
  if (!t || !P || !P.sh) return P; const k = clamp(t / 0.8, -1, 1);
  //   上身側倒約 24 度（一邊肩膀壓低）：肩膀往一邊、手臂往另一邊，剛好抵消，手還在中間；頭扶正看前面
  // 12-23 使用者「平台斜的時候前後腳，微微的前後」「身體朝接向的方向打開」：滑鼠往左（t＜0，球往右飛）＝左腳在前、身體微微朝右開；滑鼠往右反過來。要整個反過來只改 RECV_FOOT 的正負
  //   骨盆和腳由 js/avatar-real.js footStep 照 stg 轉開；上身跟著開一點，手臂平台由 recvCenter 拉回身體正前方
  const o = k * RECV_FOOT; return { ...P, shy: [0.06 * k, -0.06 * k], lean: (P.lean || 0) - k * 0.42, tw: (P.tw || 0) + o * 0.09, stg: o };
}
function avBlockPose(s) { if (!s) return AVP.block; const k = s * 1.1; return { ...AVP.block, sh: [[-2.78, 0.08 + k], [-2.78, 0.08 - k]], tw: -k * 0.3 }; }
// 套用姿勢：姿勢本身（接球、舉球…）每個關節平滑靠過去；走路／跑步的步伐另外疊上去（不會被平滑吃掉，步伐才有力）
//   步伐：照速度在走路和跑步之間漸變——擺腿幅度、膝蓋在擺盪期收起來、支撐腳微彎緩衝、腳掌貼地／後腳蹬地踮腳尖
//   手跟對側的腳一起擺（跑步手肘彎 90 度）；骨盆和肩膀反向扭轉；加速時整個人前傾、轉彎時往內倒；站著時呼吸、重心左右微移
// 撲救中接球對準真正的球（12-09 使用者「平台要對準真正的球」）：新角色（js/avatar-real.js diveBump）照這個把墊球平台伸向球、平台面向球飛來的方向
//   av._db＝要碰球的點（球正飛過來＝預測 0.5 秒內最靠近胸口的那一點；碰到之後＝擊球點，平台停在那裡）、av._dbv＝球飛來的速度、av._dbw＝比重（球越遠越小）
const DB_C = new THREE.Vector3(), DB_B = new THREE.Vector3(), DB_F = new THREE.Vector3(), DB_V = new THREE.Vector3();
// 12-27 使用者「魚躍碰到球…感覺都是用別的部位碰到」：碰球前 0.05 秒球剛好在手上，真的碰到那一刻身體已經衝過頭、球在臉和手肘旁邊
//   → 先算「再幾秒、在哪裡碰到」（av._dbT 秒、av._db 位置），撲出去時身體就配合那一刻（js/avatar-mocap.js diveMeet）。只動畫面
//   自己＝照遊戲判定那一套往前算（11-volley-control.js vbRecvStep）；電腦、別人＝球掉到約 0.5 m、或最靠近人的那一刻
function avDivePlan(av, m, going) {
  const p = DB_B, own = av === TP.av && walk.on, b = m.userData.ball, g = 9.8 * VB.ts * VB.ts, v = own ? b && DB_V.copy(b.v).multiplyScalar(VB.ts) : (av._dvAi && dvlBallV(b)) || m.userData.av || m.userData.hv; if (!v || v.lengthSq() < 0.5) return null;   // 球在畫面上每秒走 球速 × VB.ts
  const at = (u) => [p.x + v.x * u, p.y + v.y * u - (g * u * u) / 2, p.z + v.z * u];
  const N = !own && av._dvN;   // 連線的別人：位置已經對到現在（netDiveAt），用跟他本人一樣的判定往前算
  if (own || N) {
    const dv = own ? walk.dive : { t: N.ph, vx: N.vx, vz: N.vz }, r = own ? walk.recv : null; if (own && (!dv || !r || !r.dive)) return null;
    const Z = own ? vbRecvZone(r) : { cx: N.cx, cz: N.cz, R: 0.6, top: 1, low: 0.06, hy: 0.35 }; let cx = Z.cx, cz = Z.cz, pc = null;
    const cost = (q) => { const dh = Math.hypot(q[0] - cx, q[2] - cz); return dh > Z.R || q[1] < Z.low || q[1] > Z.top ? null : dh + Math.abs(q[1] - Z.hy) * 0.6; };
    for (let u = 0, t = dv.t; t < 0.46; u += 1 / 120, t += 1 / 120) {
      const q = at(u), c = t < 0.12 ? null : cost(q);
      if (c != null) { const n = cost(at(u + 1 / 60)); if (n == null || n >= c - 1e-4 || (pc && c > pc[0] + 1e-3) || q[1] < 0.12) { pc = [c, u, ...q]; break; } pc = [c, u, ...q]; }   // 跟判定一樣：手先不動，球下一格會更遠＝就是現在碰
      const e = Math.min(1, t / 0.45), k = e < 0.6 ? 1 : 1 - ((e - 0.6) / 0.4) * 0.85; cx += dv.vx * k / 120; cz += dv.vz * k / 120;
    }
    if (own) return pc;
    if (pc) return v.y - g * pc[1] < 0 ? [Math.hypot(pc[2] - av.g.position.x - N.vx * pc[1], pc[4] - av.g.position.z - N.vz * pc[1]), ...pc.slice(1)] : null;
  }
  const G = av.g.position, w = av._dvv || [0, 0]; let pc = null;
  if (av._dvAi) {   // 12-30 電腦：照它自己的規則（engine/ai.js）。追球撲＝球低於 0.9 公尺、離他 1.3 公尺內就碰；接重扣＝最靠近身體那一刻。離他多遠要用遊戲位置算（畫面上的人已經先退好，07-z-dive-lead.js）
    const S = av._dvAi, hard = S.hard; let last = null; if (v.y >= 0 && !going) return null;
    for (let u = 0; u < 0.6; u += 1 / 120) { const q = at(u), dh = Math.hypot(q[0] - S.px - S.vx * u, q[2] - S.pz - S.vz * u), c = dh + (q[1] > 0.65 ? 1 : 0); if (q[1] < 0.12) return null;
      if (q[1] < 0.5 || (hard ? last != null && c > last && q[1] < 0.9 : q[1] < 0.9 && dh < 1.3)) return dh < 1.75 && v.y - g * u < 0 ? [Math.min(dh, 1.29), u, ...q] : null; last = c; }
    return null;
  }
  for (let u = 0; u < 0.6; u += 1 / 120) { const q = at(u), dh = Math.hypot(q[0] - G.x - w[0] * u, q[2] - G.z - w[1] * u); if (pc && (dh > pc[0] || q[1] < 0.5)) break; pc = [dh, u, ...q]; }
  return pc && (pc[1] > 0 || going) && v.y - g * pc[1] < 0 && pc[0] < 2 && pc[3] < 1.3 && pc[1] < 0.55 ? pc : null;   // 已經彈起來、從旁邊過去的球不追；本來就在接的那顆還在往下掉（還沒碰到）→ 繼續跟
}
function avDiveBall(av, dt) {
  { const n = av.g.position, o = av._dvp; if (dt > 1e-4) { if (o && Math.hypot(n.x - o[0], n.z - o[1]) < 12 * dt + 0.05) { const w = av._dvv || (av._dvv = [0, 0]); w[0] += ((n.x - o[0]) / dt - w[0]) * 0.5; w[1] += ((n.z - o[1]) / dt - w[1]) * 0.5; } else av._dvv = [0, 0]; av._dvp = [n.x, n.z]; } }   // 這個人現在每秒移動多少
  if (RP.on) {   // 回放：碰球的時間、位置開始播之前就從球路算好了（09-replay.js rpDives），手直接等在那裡
    const H = av._rdh, s = H ? H.t - RP.t : 0; if (H && s > -0.45) {
      (av._db || (av._db = new THREE.Vector3())).copy(H.P); (av._dbv || (av._dbv = new THREE.Vector3())).copy(H.v); (av._dbB || (av._dbB = new THREE.Vector3())).copy(H.P); av._dbT = s; av._dvm = H.far > 1.3 ? 1 : 0.6;
      av._dbw = s > 0 ? clamp((0.5 - s) / 0.2, 0, 1) : clamp(1 - (-s - 0.2) / 0.25, 0, 1); av._dbL = s <= 0; return;
    }
    av._dbL = false; av._dbB = null; av._dbT = null; if (av._db) av._dbw = Math.max(0, (av._dbw || 0) - dt * 2.5); return;
  }
  const T0 = av._dbT; av._dbT = null; if (T0 == null) av._dvm = 0.6;   // 身體最多補幾公尺：平常 0.6；別人的畫面會晚一點點，碰球那刻人還離球 1.3 m 以上 → 多補到 1
  (av.spine || av.g).getWorldPosition(DB_C);
  let best = null, bd = 4.5;
  for (const m of LIVE_BALLS) { if (!m.parent || !ballShown(m)) continue; m.updateWorldMatrix(true, false); DB_F.setFromMatrixPosition(m.matrixWorld); const d = DB_F.distanceTo(DB_C); if (d < bd) { bd = d; best = m; DB_B.copy(DB_F); } }
  if (!best && av._dvAi && VM.ball && dvlBallV(VM.ball)) { const m = VM.ball.m; m.updateWorldMatrix(true, false); DB_F.setFromMatrixPosition(m.matrixWorld); if (DB_F.distanceTo(DB_C) < 4.5) { best = m; DB_B.copy(DB_F); } }   // 球在鏡頭外也要對到球：重播會拍到
  const LK = best && best.userData.lock, hv = best && best.userData.hv; av._dbN = best && T0 != null && T0 < 0.05 ? (av._dbM || (av._dbM = new THREE.Vector3())).copy(DB_B) : null;   // 球現在在哪（剛碰到那一下，人要讓開）
  if (LK && LK.av === av) { (av._db || (av._db = new THREE.Vector3())).copy(LK.C); av._dbw = clamp(1 - ((performance.now() - LK.t0) / 1000 - 0.2) / 0.25, 0, 1); av._dbL = true; av._dbT = -(performance.now() - LK.t0) / 1000; return; }   // 碰到球之後只盯擊球點一下（約 0.2 秒後慢慢放掉）：碰球記錄會留約 1 秒，一直盯著，人滑過去之後頭就轉回去看後面地上（12-09 使用者：頭往右撇）
  const pl = best && !av._fpv ? avDivePlan(av, best, T0 != null) : null;
  if (pl) { if (pl[0] > 1.3 && !(av === TP.av && walk.on)) av._dvm = 1; (av._db || (av._db = new THREE.Vector3())).set(pl[2], pl[3], pl[4]); (av._dbv || (av._dbv = new THREE.Vector3())).copy(av === TP.av && walk.on ? DB_V : (av._dvAi && dvlBallV(best.userData.ball)) || best.userData.av || hv); (av._dbB || (av._dbB = new THREE.Vector3())).copy(DB_B); av._dbT = Math.max(1e-3, pl[1]); av._dbw = clamp((0.5 - pl[1]) / 0.2, 0, 1); av._dbL = false; return; }
  const own = av === TP.av && walk.on;
  if (T0 != null && av._db && (own ? T0 < 0.05 && T0 > -0.03 : T0 > -0.45)) { av._dbT = own ? Math.min(0, T0 - dt) : T0 - dt; if (T0 < -0.2) av._dbw = Math.max(0, (av._dbw || 0) - dt * 4); return; }   // 剛碰到、碰球紀錄下一格才會有：手留在碰球點（別人：球先彈走、人的畫面晚一點才到，也照原本算好的點接完）
  if (hv && hv.lengthSq() > 1 && hv.dot(DB_F.copy(DB_C).sub(DB_B)) > 0) {
    let dc = bd; DB_F.copy(DB_B);   // 球路上第一個進到手搆得到（胸口 0.95 m 內）的點＝會碰到球的地方；一直搆不到就取最靠近的點
    for (let t = 0.02; t <= 0.5 && dc > 0.95; t += 0.02) { const x = DB_B.x + hv.x * t, y = Math.max(BALL_R, DB_B.y + hv.y * t - 4.9 * t * t), z = DB_B.z + hv.z * t, d = Math.hypot(x - DB_C.x, y - DB_C.y, z - DB_C.z); if (d < dc) { dc = d; DB_F.set(x, y, z); } }
    (av._db || (av._db = new THREE.Vector3())).copy(DB_F); (av._dbv || (av._dbv = new THREE.Vector3())).copy(hv); av._dbw = clamp((3.5 - dc) / 1.5, 0, 1); av._dbL = false; (av._dbB || (av._dbB = new THREE.Vector3())).copy(DB_B); return;   /* _dbB＝球現在在哪、_dbL＝已經碰到了（新角色魚躍照這些推算碰球那刻身體飛到哪） */
  }
  av._dbL = false; av._dbB = null;
  if (av._db) av._dbw = Math.max(0, (av._dbw || 0) - dt * 2.5);   // 球飛走、停在地上：平台留在剛剛的方向慢慢放掉，不會突然甩開
}
const DIVE_HV = new THREE.Vector3(), GP_V = new THREE.Vector3();
// 檢查會不會碰到地板的點：鞋底四角、膝蓋（護膝前後）、手、手肘、肩、頭（前後左右和頂）、胸口、屁股
function avGroundPts(av) {
  const P = [];
  if (av.feet) for (const f of av.feet) for (const x of [-0.052, 0.052]) for (const z of [-0.08, 0.17]) P.push([f, x, -0.062, z]);
  else for (const k of av.knees) P.push([k, 0, -0.5, 0.05]);
  for (const k of av.knees) P.push([k, 0, 0, 0.075], [k, 0, 0, -0.05]);
  for (const h of av.hands) P.push([h, 0, -0.03, 0], [h, 0, -0.12, 0], [h, 0.045, -0.08, 0], [h, -0.045, -0.08, 0], [h, 0, -0.08, 0.035], [h, 0, -0.08, -0.035]);   // 手掌、手指
  for (const e of av.elbows) P.push([e, 0, 0, 0], [e, 0.05, 0, 0], [e, -0.05, 0, 0], [e, 0, 0, 0.05], [e, 0, 0, -0.05], [e, 0, -0.15, 0.04], [e, 0, -0.15, -0.04], [e, 0.04, -0.15, 0], [e, -0.04, -0.15, 0]);   // 手肘、前臂
  for (const a of av.arms) P.push([a, 0, 0, 0]);
  // 頭：Q 版的頭是半徑 0.27 m 的大球、球心在頭節點上方 0.27 m（avatar-toy.js 的 HEAD_R、hy）；以前用半徑 0.17、高 0.13，翻滾時頭會陷進地板
  //   球面上取 6 個正方向＋8 個斜角，頭頂、後腦、側邊、臉都檢查得到
  const hc = av.chibi ? 0.268 : 0.13, hr = av.chibi ? 0.27 : 0.12, hs = av.chibi ? [1.04, 0.95, 0.98] : [1, 1, 1], q3 = 1 / Math.sqrt(3);
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[1, -1].flatMap((a) => [1, -1].flatMap((b) => [[a * q3, q3, b * q3], [a * q3, -q3, b * q3]]))]) P.push([av.head, x * hr * hs[0], hc + y * hr * hs[1], z * hr * hs[2]]);
  for (const [x, y, z] of [[0, 0.3, 0.15], [0, 0.3, -0.15], [0.18, 0.35, 0], [-0.18, 0.35, 0]]) P.push([av.spine, x, y, z]);
  for (const [x, y, z] of [[0, 0.9, 0.13], [0, 0.9, -0.13], [0.15, 0.95, 0], [-0.15, 0.95, 0]]) P.push([av.root, x, y, z]);
  return P;
}
const rpDiveK = (av) => (RP.on && (av.fall || av._fa > 0.01) ? RP.speed : 1);   // 12-27 精華慢動作：撲救也跟著慢（以前照真實時間撲，球還沒到人就撲完了）
const avTree = (av) => (av.g.treeLite ? av.g.treeLite() : av.g.updateMatrixWorld(true));   // 只重算公仔的關節（js/fast-tree.js）
// 比讚、拍手：手漸漸伸過去、做完漸漸放下（av._ges＝{ k, t 做了幾秒, w 0～1 }，js/avatar-real.js gesOnHand 用）
// 12-27 使用者「拍手的動作沒有音效 應該跟擊掌那個一樣」：兩手碰在一起那一下出聲（擊掌同一段錄音），從那個人的位置傳出來；自己、別人、電腦、重播都走這裡（js/avatar-real.js GES＝第幾秒碰到）
const clapN = (t) => (t < GES.first ? 0 : Math.floor((t - GES.first) / GES.beat + 1e-6) + 1);
function clapSnd(av, G, t) { if (G && G.k === 'clap' && !av._mute && t - G.t < 0.2 && clapN(t) > clapN(G.t)) sfx('five', 2, av.g.getWorldPosition(new THREE.Vector3()).setY(1.35)); }
function gesStep(av, P, sp = 0) {
  const now = performance.now(), G = av._ges; if (!P.ges && !G) return;
  const w0 = G && (!P.ges || G.k === P.ges) ? G.w : 0, dt = G ? Math.min(0.1, (now - G.at) / 1000) : 0.016; if (P.ges === 'clap') clapSnd(av, G, P.gt || 0);
  if (P.ges) av._ges = { k: P.ges, t: P.gt || 0, w: Math.min(1, w0 + dt / 0.13), at: now, mv: clamp(sp / 0.8, 0, 1) };   // mv＝正在走：腳不要自己踩
  else { G.w -= dt / 0.2; G.t += dt; G.at = now; if (G.w <= 0) av._ges = null; }
}
// 12-29 使用者「撲救反應感覺不夠即時」：動作前面 0.05 秒幾乎站著不動 → 從 0.04 秒那裡開始播，到 0.2 秒（蹬出去）追平，碰球、落地、起身的時間都不變
//   下午再說「這個感覺還要再更即時」：量到最久的是起手的弓箭步，0.2 秒才離地 → 弓箭步縮到 0.1 秒做完就飛出去，之後慢慢追平，0.45 秒落地那一刻跟以前一樣
//   側倒 0.1 秒就倒下去了，照早上那版
const diveT = (t) => (t < 0.2 ? t + 0.04 * (1 - (t / 0.2) ** 2) : t), diveTF = (t) => (t >= 0.45 ? t : t < 0.1 ? 0.05 + 1.6 * t : 0.21 + (t - 0.1) * 0.24 / 0.35);
function avDrive(av, P, k, sp = 0, air = false) {
  if (!av.rig) return;
  gesStep(av, P, sp);
  P = spkPose(av, P, air); if (P.bow && !av._fpv) P = avBow(P); P = blkPose(av, P, air); P = lifePose(av, P, sp, air);   // 12-24 沒碰球的人：防守墊步、得分失分反應（07-z-life.js）
  av._swg = !!P.hd && (P.arm ?? 1) < 0.5;   // 攻擊擺臂、拋球：手不跟跑步擺（avatar-mocap.js）
  av._lowK = air ? 0 : P.low || 0;   // 蹲著舉球：真人模型不要為了搆球把人往上抬（js/avatar-real.js）
  if (P.kf) k = Math.max(k, 0.75);   // 已經照時間排好的動作：緊跟著，不要再慢半拍
  if (av.left && (P.hd || P.ges)) P = avMirror(P);
  { const n0 = performance.now(), g0 = P.stg || 0; if (g0) av._stgT = n0; av._stgOn = n0 - (av._stgT || -1e9) < 900; av._stg = av._stgOn ? (av._stg || 0) + (g0 - (av._stg || 0)) * 0.2 : 0; }   // 接球斜平台的前後腳（avRecvPose → avatar-real.js footStep）；放開後 0.9 秒內把腳收回來
  av._palm = !!P.palm; av._emo = P.emo || null;   /* 炫技中（新角色手不穿身體） */
  const now = performance.now(), dt = Math.max(0.001, Math.min(0.1, (now - (av._t || now - 16)) / 1000) * rpDiveK(av)); av._t = now;   /* 精華開頭速度是 0：不能變 0，下面會拿來除（0÷0 之後這個人整場都看不到） */
  // 撲救（av.fall＝{a 0～1, d 方向, t 撲出去幾秒}）：姿勢照時間換（avDiveAnim）；沒給 t 就自己計時
  const F = P.lie ? { a: 1, d: 0, fish: 'lie', t: 0 } : av.fall, fT = F ? clamp(F.a, 0, 1) : 0;   // 12-30 躺平：倒多少由 P.lie 自己排好
  if (F && !av._fOn) av._ft = av._fr = 0; av._fOn = !!F;
  av._fa = (av._fa || 0) + (fT - (av._fa || 0)) * (1 - Math.exp(-dt * (fT > (av._fa || 0) ? 9 : 3.2)));
  if (F) { av._fd = F.d; av._ff = F.fish; av._fr = F.t != null ? F.t : (av._fr || 0) + dt; av._fw = F.fish === 'slip' ? null : F.fish === true || (F.fish == null && Math.abs(Math.sin(F.d)) <= 0.6) ? diveTF : diveT; av._ft = av._fw ? av._fw(av._fr) : av._fr; }
  if (P.lie) { av._fa = 1; av._lieK = { ...P.lie, pose: P }; av._lieT = P.lie.t; av._lieB = 0; }
  else if (!F && av._ff === 'lie' && av._fa > 0) { const q = !air && typeof emoLieUp === 'function' ? emoLieUp(av, dt, sp > 0.6 || !!P.hd || !!P.touch) : null; if (q) { av._fa = 1; av._lieK = q; } else av._fa = 0; }   // 被打斷：照起身的順序快快做完（emoLieUp）；站直了就結束
  const fa = av._fa, fd = av._fd || 0, ft = av._ft || 0;
  const DK = fa > 0.01 ? (av._ff === 'lie' ? av._lieK : avDiveKey(fd, ft, av._ff)) : null;
  if (DK && av._ff !== 'lie') avDiveBall(av, dt); else if (av._db || av._dvp) { av._db = null; av._dbw = 0; av._dbT = null; av._dvp = null; }
  if (DK) {
    const P0 = P; P = fa > 0.995 ? DK.pose : avMix(P0, DK.pose, fa); k = Math.max(k, 0.35);
    // 起身（撲救結束、fa 往 0 退）：腿先收回身體下面，不要上身都起來了腿還照撲出去的樣子往後伸直拖在地上（2026-11-24 使用者：撲救站起來腳被拉成很斜）
    if (!F && fa < 0.995) { const Lg = avMix(P0, DK.pose, fa * fa); P = { ...P, hip: Lg.hip, kn: Lg.kn, hab: Lg.hab, ankle: Lg.ankle }; }
  }
  const B = av._b || (av._b = { sh: [[P.sh[0][0], P.sh[0][1]], [P.sh[1][0], P.sh[1][1]]], el: [...P.el], hip: [...P.hip], kn: [...P.kn], hab: [...(P.hab || [0, 0])], shy: [...(P.shy || [0, 0])], shr: [...(P.shr || [0, 0])], sp: P.sp, tw: P.tw || 0, arm: P.arm ?? 1, gait: P.gait ?? 1 });
  const L = (a, b) => a + (b - a) * k;
  const kl = air && P.hd && !P.kf && !F ? Math.min(k, 0.28) : k, Lg = (a, b) => a + (b - a) * kl;   // 空中揮臂：手先甩，勾在後面的腿慢一點收回來（不然兩格就變直）
  // 12-10 使用者「修接球」：預備→墊球→觸球→收回，以前每格追剩下的 40%（第一格就最快、約 0.12 秒到位）→ 手像被甩過去、甩回來。
  //   接球這一類（姿勢是墊球、或剛離開墊球 0.7 秒內）手臂和腿改成先加速再減速（臨界阻尼，約 0.25 秒到位、速度最快約每秒 400 度）；自己、電腦、別人、重播都走這裡
  if (P.touch === 'bump') av._bmT = now;
  const soft = av._bmT && now - av._bmT < 700 && (!P.touch || P.touch === 'bump') && !air && !F, SV = soft ? (av._sv || (av._sv = new Float32Array(16))) : null; if (!soft) av._sv = null;
  const S = (x, y, j) => { const w = av._quick && P.touch === 'bump' ? (j % 5 > 2 || j === 10 ? 27 : 21) : 17 /* 12-26 自己第三人稱按接球：腿和身體 27、手 21（一樣先加速再減速），約 0.15 秒蹲到 */, T = Math.min(dt, 0.05), n = Math.ceil(w * T / 0.35), h = T / n;   /* 分小步算：張數低（30 張）時一大步算會越甩越大，人整個掉到地上 */
    for (let i = 0; i < n; i++) { SV[j] += (w * w * (y - x) - 2 * w * SV[j]) * h; x += SV[j] * h; } return x; };
  if (soft) for (let i = 0; i < 2; i++) { B.sh[i][0] = S(B.sh[i][0], P.sh[i][0], i * 5); B.sh[i][1] = S(B.sh[i][1], P.sh[i][1], i * 5 + 1); B.el[i] = S(B.el[i], P.el[i], i * 5 + 2); B.hip[i] = S(B.hip[i], P.hip[i], i * 5 + 3); B.kn[i] = S(B.kn[i], P.kn[i], i * 5 + 4); }
  for (let i = 0; i < 2; i++) { if (!soft) { B.sh[i][0] = L(B.sh[i][0], P.sh[i][0]); B.sh[i][1] = L(B.sh[i][1], P.sh[i][1]); B.el[i] = L(B.el[i], P.el[i]); B.hip[i] = Lg(B.hip[i], P.hip[i]); B.kn[i] = Lg(B.kn[i], P.kn[i]); } B.hab[i] = L(B.hab[i], (P.hab || [0, 0])[i]); B.shy[i] = L(B.shy[i], (P.shy || [0, 0])[i]); B.shr[i] = L(B.shr[i], (P.shr || [0, 0])[i]); }
  B.sp = soft ? S(B.sp, P.sp, 10) : L(B.sp, P.sp); B.tw = soft ? S(B.tw, P.tw || 0, 11) : L(B.tw, P.tw || 0); B.arm = L(B.arm, P.arm ?? 1); B.gait = L(B.gait, P.gait ?? 1);
  B.ankle = [0, 1].map(i => L(B.ankle?.[i] || 0, P.ankle?.[i] || 0));
  B.head = [0, 1].map(i => L(B.head?.[i] || 0, P.head?.[i] || 0)); B.lean = soft ? S(B.lean || 0, P.lean || 0, 12) : L(B.lean || 0, P.lean || 0);
  // 速度、加速度、轉彎速度（都平滑過，不會一頓一頓）
  av._v = (av._v ?? 0) + ((air ? 0 : sp) - (av._v ?? 0)) * (1 - Math.exp(-dt * 7)); const v = av._v;
  const accRaw = (v - (av._vp ?? v)) / dt; av._vp = v; av._acc = (av._acc || 0) + (accRaw - (av._acc || 0)) * Math.min(1, dt * 5);
  let dry = av.g.rotation.y - (av._ry ?? av.g.rotation.y); dry = Math.atan2(Math.sin(dry), Math.cos(dry)); av._ry = av.g.rotation.y; av._turn = (av._turn || 0) + (dry / dt - (av._turn || 0)) * Math.min(1, dt * 6);
  const w = clamp((v - 1.6) / 2.4, 0, 1), on = clamp(v / 0.8, 0, 1), stride = 1.25 + 1.4 * w;   // w：0＝走、1＝跑；stride＝一個完整步伐（左右各一步）走多遠
  av.gp = ((av.gp || 0) + (dt * Math.PI * 2 * v) / stride) % (Math.PI * 200);
  // 12-08 新角色的腳步改由 avatar-real.js footStep 決定（踩地的腳釘住、照移動方向跨步）：交給它時這裡的公仔不擺腿（擺了真人模型的腳會在地上滑）；
  //   手臂、骨盆扭轉照它的步伐相位擺（右腳落地＝gp π/2），側併步手少擺、往後退身體不前傾
  const stp = av.real && av.real.step, stW = stp ? stp.W : 0, mvF = stW > 0.01 ? (av._mvF ?? 1) : 1;
  av._step = !!av.real && !air && !F && fa < 0.2 && !av._emo && av.realSeat == null && B.gait > 0.15;
  if (stW > 0.01 && stp.mov) av.gp = Math.PI / 2 + Math.PI * 2 * stp.ph;
  const g2 = B.gait, A = on * (0.36 + 0.36 * w) * g2 * (1 - stW), armA = on * (0.28 + 0.6 * w) * B.arm * (1 - stW * 0.65 * (1 - Math.abs(mvF))), ext = [0, 0];
  const dipA = air || fa > 0.01 || !av._br ? 0 : Math.acos(clamp(1 - av._br.dip / (av.g.scale.y || 1) / ((av.L1 || 0.44) + (av.L2 || 0.46)), 0.3, 1));   // A2：低球要蹲低多少 → 髖、膝多彎（大腿往前 a、膝蓋 2a，腳底不動、身體降低）
  // 12-25 剛離地那一格整個人會突然高 9 公分、下一格又掉回來（起跳看起來先沉一下）：腳才離地 4 公分腳尖就整個壓下去、插進地板，下面「不陷進地板」就把人往上抬
  //   → 腳尖照離地高度慢慢壓，離地 15 公分才壓到底
  const toeH = clamp(Math.max(0, av.body.position.y) / 0.15, 0, 1), toeU = toeH * toeH * (3 - 2 * toeH);
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1, ph = av.gp + i * Math.PI, s = Math.sin(ph), c = Math.cos(ph);
    const hipG = A * s + dipA;   // 往前擺為正
    const knG = on * g2 * (1 - stW) * ((0.3 + 1.15 * w) * Math.pow(Math.max(0, Math.cos(ph + 0.45)), 1.6) + (0.06 + 0.22 * w) * Math.max(0, -c));   // 擺盪期收腿、支撐期緩衝
    const a = av.arms[i], e = av.elbows[i], h = av.legs[i], kn = av.knees[i], armG = armA * Math.sin(ph + Math.PI);
    if (a.userData.y0 == null) a.userData.y0 = a.position.y; a.position.y = a.userData.y0 + B.shy[i];
    a.rotation.y = 0; a.rotation.x = B.sh[i][0] - armG;   /* rotation.y 歸零：avTouch 會把手臂整個轉向球 */ a.rotation.z = sx * (B.sh[i][1] + on * 0.06 * w + (1 - on) * 0.012 * Math.sin(now / 900 + i));
    if (Math.abs(B.shr[i]) > 1e-3) a.rotateY(-sx * B.shr[i]);   // 上臂繞自己轉（正的＝前臂往內收、手肘往外）
    e.rotation.x = -(B.el[i] + B.arm * on * (0.18 + 1.25 * w) + B.arm * 0.12 * w * Math.max(0, Math.sin(ph + Math.PI)));
    h.rotation.x = -(B.hip[i] + hipG); h.rotation.y = 0; /* 歸零：撲救貼地（avLimbUp）會把整條腿轉過去 */ kn.rotation.x = B.kn[i] + knG + 2 * dipA; h.rotation.z = sx * B.hab[i];
    const hh = -h.rotation.x, kk = kn.rotation.x; ext[i] = ((av.L1 || 0.44) * Math.cos(hh) + (av.L2 || 0.46) * Math.cos(hh - kk)) * Math.cos(B.hab[i]);
    if (av.feet) av.feet[i].rotation.z = -h.rotation.z;
    if (av.feet) { const flat = -(h.rotation.x + kn.rotation.x) * 0.9; av.feet[i].rotation.x = air ? flat + (0.45 - flat) * toeU : flat + on * (1 - stW) * (0.2 + 0.4 * w) * Math.max(0, -s) * (c > 0 ? 1 : 0.35); }   // 腳掌貼地；後腳離地前踮腳尖；空中腳尖朝下（照離地高度慢慢壓，見 toeU）
  }
  if (av.feet) for (let i = 0; i < 2; i++) av.feet[i].rotation.x += B.ankle[i];
  // 身體：加速前傾、轉彎內倒（以腳底為軸）、骨盆扭轉；上身反向扭、往前傾；頭保持看前方
  const R = av.root, lean = air ? 0 : clamp(av._acc * 0.035 * mvF, -0.12, 0.2) + 0.08 * w * on * mvF, bank = air ? 0 : clamp(-av._turn * v * 0.03, -0.2, 0.2), idle = 1 - on;
  av._lean = (av._lean || 0) + (lean - (av._lean || 0)) * Math.min(1, dt * 8); av._bank = (av._bank || 0) + (bank + idle * 0.012 * Math.sin(now / 1400) - (av._bank || 0)) * Math.min(1, dt * 8);
  // 撲救的身體：照關鍵格擺好髖的位置和身體的角度（魚躍往前倒、滾翻往球那側整圈翻過去），腳底不再當軸；起來時慢慢撐起
  let rx = av._lean, rz = av._bank;
  if (DK) {
    const sg = Math.sign(DK.sn) || 1, dRoll = DK.side ? Math.atan2(Math.sin(DK.roll), Math.cos(DK.roll)) : 0;
    const dx = DK.pitch, dz = DK.side ? -dRoll * sg : 0;   /* 魚躍：身體先轉向撲的方向（下面的 rotation.y），再往前倒 */
    const fr = F ? fa : fa * fa;   /* 起身時身體的倒向也先回正（不然身體還倒著、腿就斜斜往後拖在地上） */
    rx = fr > 0.9 ? dx : av._lean * (1 - fr) + dx * fr; rz = fr > 0.9 ? dz : av._bank * (1 - fr) + dz * fr;
  }
  R.rotation.order = 'YXZ'; R.rotation.set(rx, on * (0.08 + 0.06 * w) * Math.sin(av.gp) * (1 - fa) + (DK && !DK.side ? fd * fa : 0), rz);   // YXZ：先轉向、再前傾／側倒（魚躍往斜前方、遠處撲時整個人轉過去面向球）
  av.spine.rotation.x = B.sp + dipA * 0.6 + 0.1 * w * on + idle * 0.014 * Math.sin(now / 650);   // 跑步上身前傾；站著時呼吸
  av.spine.rotation.z = B.lean;
  av.spine.rotation.y = B.tw - on * (0.16 + 0.1 * w) * Math.sin(av.gp);
  av.head.rotation.x = -B.sp * 0.6 - R.rotation.x * 0.7 * (1 - 0.6 * fa) - 0.1 * w * on; av.head.rotation.z = -R.rotation.z * 0.6 * (1 - fa);
  av.head.rotation.x += B.head[0]; av.head.rotation.y = B.head[1];
  const drop = air ? 0 : Math.max(0, (av.hipH || 0.9) - Math.max(ext[0], ext[1]));
  if (DK) {   // 髖要在關鍵格的位置：根節點（腳底）＝髖的位置 − 轉過的「腳底到髖」
    const hp = DIVE_HV.set(0, av.hipH || 0.9, 0).applyEuler(R.rotation), tx = Math.sin(fd) * DK.d, tz = Math.cos(fd) * DK.d;
    R.position.x = (tx - hp.x) * fa; R.position.z = (tz - hp.z) * fa; const fy = av._ff === 'lie' ? fa * fa : fa; /* 躺平被打斷：高度跟身體的傾斜一起收 */ R.position.y = -drop * (1 - fy) + (DK.y - hp.y) * fy; av._rootY = R.position.y;
  } else {   // 跳躍：Q 版角色比判定用的身高矮，畫面上的離地高度乘 AV_JUMP_K（等於起跳速度和重力乘同倍數：到頂時間不變、手能到網子上方；判定不變）
    R.position.x = 0; R.position.z = 0; av._rootY = av._rootY == null ? R.position.y : av._rootY; av._rootY += (-drop - av._rootY) * (1 - Math.exp(-dt * 22));
    const jk = P.touch === 'block' ? AV_JUMP_BLOCK : AV_JUMP_K; av._jk = av._jk == null ? jk : av._jk + (jk - av._jk) * (1 - Math.exp(-dt * 10));   // 攔網跳得比攻擊高一點；換姿勢時慢慢換，不會突然一跳
    R.position.y = av._rootY + (av.chibi ? Math.max(0, av.body.position.y) * (av._jk - 1) : 0);
  }
  // 不陷進地板（翻滾時身體、跑步時鞋尖鞋跟）：全身最低的點比地板低，就把整個人往上抬
  avTree(av);   /* 12-25 省計算：這裡只需要公仔自己的關節，真人骨架等 realSync 擺姿勢時才算（以前這裡多算一整副，馬上又被蓋掉） */
  if (DK) { avGroundSolve(av, DK, av._ff === 'lie' ? fa * fa : fa); if (av._ff === 'lie') { av._rootY = R.position.y; } /* 12-30 躺平：記貼好地的高度，不然站直那一格整個人往上跳 26 公分 */ }   // 撲救：照關鍵格指定的部位貼地（往上、往下都會），手腳不再把人撐高
  else {
    const gy = av.g.getWorldPosition(GP_V).y; let minY = Infinity;
    for (const [o, x, y, z] of av._gp || (av._gp = avGroundPts(av))) { GP_V.set(x, y, z).applyMatrix4(o.matrixWorld); if (GP_V.y < minY) minY = GP_V.y; }   /* 12-24 省計算：上面剛整個算過位置，直接用，不要每個點都從頭往上再算一次（結果一樣） */
    if (minY < gy + 0.022) { R.position.y += (gy + 0.022 - minY) / (av.g.scale.y || 1); avTree(av); }   // 場地表面比 0 高一點（最多約 2.2 cm）
  }
  av._tk = P.touch && fa < 0.5 ? P.touch : null; av._setBk = av._tk === 'set' && (P.head?.[0] || 0) < -0.5; av._setPs = av._tk === 'set' && P.el[0] < 0.6; /* 背舉、推出去（realOneSet 用） */ av._reachW = 0; av._drv = performance.now(); LIVE_AVS.add(av);   /* 擊球瞬間鎖定（touchPass）要知道誰在場上、正在做什麼動作 */
  if (av._tk) avTouch(av, av._tk);
  if (avBodyReach(av, dt) && av._tk) avTouch(av, av._tk, true);   // A2：上身傾過去之後手再對準一次
  avKickApply(av, now);
}
// A3 撞擊回饋（2026-11-19）：碰到球那一下身體先吃到力（立刻、0.1 秒內退掉），手鎖在球上（0.08～0.12 秒）放開後手臂接著做跟隨動作；
//   球越快力道越大。扣球＝上身往前收、手往下甩；接球＝重球把手壓低、膝蓋緩衝，接著手往上送；舉球＝手肘先吃一下再推出去；攔網＝手和上身被往後推
function avKick(av, kind, speed, now) { if (!av || !['spike', 'bump', 'set', 'block'].includes(kind)) return; av._kick = { kind, t0: now, amp: clamp(speed / 18, 0.35, 1), arms: (TCH_CFG[kind] && tchArms(av, kind)) || [0, 1] }; }
function avKickApply(av, now) {
  const K = av._kick; if (!K) return;
  const t = (now - K.t0) / 1000; if (t > 0.5) { av._kick = null; return; }
  const a = K.amp, body = (t < 0.04 ? t / 0.04 : Math.exp(-(t - 0.04) / 0.11)) * a, arm = Math.exp(-(((t - 0.14) / 0.08) ** 2)) * a, S = av.spine;
  for (const i of K.arms) {
    const A = av.arms[i], E = av.elbows[i];
    if (K.kind === 'spike') A.rotation.x += 0.9 * arm + 0.2 * body;
    else if (K.kind === 'bump') A.rotation.x += 0.28 * body - 0.22 * arm;
    else if (K.kind === 'set') { E.rotation.x += -0.35 * body + 0.3 * arm; A.rotation.x += 0.08 * body; }
    else if (K.kind === 'block') A.rotation.x -= (av.real ? 0.12 : 0.32) * body;
  }
  if (K.kind === 'spike') S.rotation.x += 0.28 * body + 0.12 * arm;
  else if (K.kind === 'bump') { S.rotation.x += 0.06 * body; for (const kn of av.knees) kn.rotation.x += 0.16 * body - 0.08 * arm; }
  else if (K.kind === 'set') for (const kn of av.knees) kn.rotation.x += 0.1 * body;
  else if (K.kind === 'block') { S.rotation.x -= (av.real ? 0.08 : 0.16) * body; av.head.rotation.x -= 0.1 * body; }
}
// ---- 手真的碰到球（2026-11-18 使用者：手和球中間不能有空隙；自己第三人稱、別人看你、電腦、重播都一樣）
//   1. 球靠近「會碰球的姿勢」時，手臂自動伸向球真正的位置：先照距離算手肘要彎多少（兩節手臂），再把整隻手臂轉過去對準（avTouch）；只迎向飛過來的球，地上、滾動的球不動，也不把球拉向手
//   2. 擊球那一瞬間（畫面上球突然轉向）：找出碰球的人，手臂伸向擊球點，擊球那一格球在手上、馬上接回真正的飛行路線（touchPass，0.08～0.12 秒，不停留；使用者嫌像手黏球）
//      判定的手比畫面上的人物手長（判定手高 2.37 m、畫面 1.91 m，觸球範圍約 1 m），沒有這一步會看到手和球中間隔著一段空隙
//   扣球＝右手手掌貼球後面、舉球＝雙手包住球的後下方、接球＝雙手前臂併攏墊在球下面、攔網＝雙手手掌擋在球前面、撲救＝靠近那隻手的手掌
//   只動畫面（ballPullOn），物理和判定不變
const TCH = { S: new THREE.Vector3(), M: new THREE.Vector3(), E: new THREE.Vector3(), H: new THREE.Vector3(), F: new THREE.Vector3(), T: new THREE.Vector3(), B: new THREE.Vector3(), Bb: new THREE.Vector3(), n: new THREE.Vector3(), r: new THREE.Vector3(), g: new THREE.Vector3(), P: new THREE.Vector3(), V: new THREE.Vector3(), q: new THREE.Quaternion(), qw: new THREE.Quaternion(), qp: new THREE.Quaternion(), UP: new THREE.Vector3(0, 1, 0) };
const TCH_CFG = { spike: { arms: [0], band: 0.45, bend: true, maxBend: 0.45 }, set: { arms: [0, 1], band: 0.7, bend: true }, bump: { arms: [0, 1], band: 0.7, bend: false }, block: { arms: [0, 1], band: 0.5, bend: false }, reach: { arms: null, band: 0.4, bend: true, maxBend: 0.6 } };
const TCH_LEFT = [1], tchArms = (av, kind) => (kind === 'spike' && av.left ? TCH_LEFT : TCH_CFG[kind].arms);   // 左撇子用左手扣
const HIT_LOCK = { spike: [0.22, 0], block: [0.18, 0], set: [0.2, 0], bump: [0.2, 0], reach: [0.18, 0] };   // 擊球後畫面上的球從手上接回真正飛行路線要多久（秒）、前面幾成完全貼著。2026-11-19 使用者回報球在空中折一下、舉球卡一下：以前 0.08～0.12 秒、舉球先貼一下，手和球差 0.5 m 時接回去會看到明顯轉折 → 不貼、拉長、頭尾平滑
function ballShown(m) { for (let o = m; o; o = o.parent) { if (!o.visible) return false; if (o === scene) return true; } return false; }
// 手臂末端（碰球的點）：手掌＝手腕再往外 5 cm；前臂＝手肘到手腕 6 成的地方（不管哪種骨架都用世界座標算）
function avTouchEnd(av, i, kind, out) { av.elbows[i].getWorldPosition(TCH.E); av.hands[i].getWorldPosition(TCH.H); return kind === 'bump' ? out.lerpVectors(TCH.E, TCH.H, 0.6) : out.copy(TCH.H).sub(TCH.E).normalize().multiplyScalar(0.05 * (av.g.scale.x || 1)).add(TCH.H); }
function avShoulders(av) { av.arms[0].getWorldPosition(TCH.S); av.arms[1].getWorldPosition(TCH.M); TCH.M.add(TCH.S).multiplyScalar(0.5); av.elbows[0].getWorldPosition(TCH.E); av.hands[0].getWorldPosition(TCH.H); return TCH.S.distanceTo(TCH.E) + TCH.E.distanceTo(TCH.H) + 0.05 * (av.g.scale.x || 1); }   // TCH.M＝兩肩中間；回傳手臂長
// 手臂伸向球心在 B 的球（w＝伸多少 0～1）；TCH.P＝各手「碰球點 − 該碰的位置」的平均（把球挪這麼多就剛好貼在手上），回傳那段距離
function avReachTo(av, kind, B, w) {
  const C = TCH_CFG[kind], Rv = BALL_R * BALL_VIS, sc = av.g.scale.x || 1;
  avShoulders(av);
  TCH.r.setFromMatrixColumn(av.g.matrixWorld, 0).normalize().negate();   // 人物的右手邊（arms[0] 在 -x 那側）
  TCH.n.copy(B).sub(TCH.M).normalize();
  let arms = tchArms(av, kind);
  if (!arms) { av.arms[0].getWorldPosition(TCH.S); const d0 = TCH.S.distanceTo(B); av.arms[1].getWorldPosition(TCH.S); arms = [d0 <= TCH.S.distanceTo(B) ? 0 : 1]; }
  TCH.P.set(0, 0, 0);
  for (const i of arms) {
    const sd = i === 0 ? 1 : -1, arm = av.arms[i], el = av.elbows[i];
    arm.getWorldPosition(TCH.S);
    const T = TCH.T.copy(B);
    if (kind === 'spike' || kind === 'reach') T.addScaledVector(TCH.g.copy(B).sub(TCH.S).normalize(), -(Rv + 0.015));
    else if (kind === 'set') T.addScaledVector(TCH.n, -Rv * 0.5).addScaledVector(TCH.UP, -Rv * 0.4).addScaledVector(TCH.r, sd * Rv * 0.78);
    else if (kind === 'block') T.addScaledVector(TCH.n, -Rv * 0.8).addScaledVector(TCH.r, sd * Rv * 0.55);
    else T.addScaledVector(TCH.UP, -(Rv + 0.04 * sc)).addScaledVector(TCH.r, sd * 0.045 * sc);
    // 手肘：兩節手臂照目標距離算要彎多少（接球、攔網手臂打直；扣球幾乎打直）
    avTouchEnd(av, i, kind, TCH.F); el.getWorldPosition(TCH.E);
    const a = TCH.S.distanceTo(TCH.E), c = TCH.E.distanceTo(TCH.F), dT = clamp(TCH.S.distanceTo(T), Math.abs(a - c) + 1e-3, a + c - 1e-3);
    const bend = C.bend ? clamp(Math.PI - Math.acos(clamp((a * a + c * c - dT * dT) / (2 * a * c), -1, 1)), 0, C.maxBend || 2.4) : 0;
    el.rotation.x += (-bend - el.rotation.x) * w; arm.updateMatrixWorld(true);
    // 整隻手臂轉過去，讓碰球的點對準目標
    avTouchEnd(av, i, kind, TCH.F);
    TCH.g.copy(TCH.F).sub(TCH.S).normalize(); TCH.V.copy(T).sub(TCH.S).normalize();
    TCH.q.setFromUnitVectors(TCH.g, TCH.V); TCH.qw.identity().slerp(TCH.q, w);
    arm.getWorldQuaternion(TCH.qp); TCH.qw.multiply(TCH.qp); arm.parent.getWorldQuaternion(TCH.qp).invert();
    arm.quaternion.copy(TCH.qp.multiply(TCH.qw)); arm.updateMatrixWorld(true);
    avTouchEnd(av, i, kind, TCH.F); TCH.P.add(TCH.F.sub(T));
  }
  TCH.P.multiplyScalar(1 / arms.length); return TCH.P.length();
}
// 1. 球靠近時手先伸過去（擊球前：自己、別人在等球時就看得到手迎向球）
function avTouch(av, kind, noBody = false) {
  if (!TCH_CFG[kind] || !av.arms || !av.hands) return;
  if (kind === 'set' && av._sh) { const w = ailHoldBall(av, av._reachB || (av._reachB = new THREE.Vector3())); if (w != null) { av._reachW = w; if (av._bodyKeep && !noBody) av._bodyT = av._bodyKeep; return; } }   /* 12-25 電腦舉球：球還在手上，手跟著畫面上的球（07-z-ai-look.js） */
  const Rv = BALL_R * BALL_VIS, reach = avShoulders(av);
  let best = null, bd = Infinity;
  for (const m of LIVE_BALLS) {
    if (!m.parent) { LIVE_BALLS.delete(m); continue; }
    if (!ballShown(m)) continue;
    m.updateWorldMatrix(true, false); TCH.Bb.setFromMatrixPosition(m.matrixWorld);
    const d = TCH.Bb.distanceTo(TCH.M); if (d < bd) { bd = d; best = m; TCH.B.copy(TCH.Bb); }
  }
  if (!best) return;
  if (best.userData.lock) { const LK = best.userData.lock; if (LK.av === av) {
    // 舉球：手只貼著擊球點 0.1 秒就放開去做推出去的動作。鎖定會一直留到球快落地（約 1 秒），以前這段時間手都被拉在公仔的手那裡（2026-12-01）
    if (kind === 'set') { (av._reachB || (av._reachB = new THREE.Vector3())).copy(LK.C); av._reachW = 1 - clamp(((performance.now() - LK.t0) / 1000 - 0.055) / 0.045, 0, 1); } else av._reachW = 1;
    if (av._bodyKeep && !noBody && kind !== 'block') av._bodyT = av._bodyKeep; } return; }   // 擊球瞬間交給 touchPass（身體維持剛剛傾過去的樣子）
  // 只迎向「飛過來」的球：停在地上、滾動、慢慢飄走的球手不動（2026-11-18 使用者：球停在地上手會亂甩）
  const hv = best.userData.hv; if (!hv || hv.lengthSq() < 1 || TCH.B.y < 0.5 || hv.dot(TCH.g.copy(TCH.M).sub(TCH.B)) <= 0) return;
  const ex = bd - reach - Rv, band = TCH_CFG[kind].band;
  // A2 身體去找球：肩膀到球比手臂長多少，就用上身往球那邊傾（以腳底為軸）、蹲低或往上跳去補（avBodyReach 套用）；球越近補越多
  //   照球的飛行路線預測 0.5 秒內最靠近肩膀的那一點（＝會在哪裡碰到），觸球前 0.35 秒開始動、到觸球那一刻剛好補滿
  if (!noBody && kind !== 'block') {   /* 12-11 使用者「攔網動作感覺會刻意去找那顆球」：攔網上身不往球傾（手先擺好封網，js/avatar-real.js 3b 只順著球挪一點） */
    let tc = 0, dc = bd; TCH.Bb.copy(TCH.B);
    for (let t = 0.02; t <= 0.5; t += 0.02) { TCH.F.set(TCH.B.x + hv.x * t, TCH.B.y + hv.y * t - 4.9 * t * t, TCH.B.z + hv.z * t); const d = TCH.F.distanceTo(TCH.M); if (d < dc) { dc = d; tc = t; TCH.Bb.copy(TCH.F); } }
    let wt = clamp(1 - tc / 0.35, 0, 1), wd = clamp(1 - ex / (band + 1.2), 0, 1); wt = wt * wt * (3 - 2 * wt); wd = wd * wd * (3 - 2 * wd);   // wt＝照預測時間、wd＝照現在距離（對手比預測早出手時靠這個）
    if (wd > wt) { TCH.Bb.copy(TCH.B); dc = bd; }
    const exP = dc - reach - Rv, wb = Math.max(wt, wd);
    if (exP > 0.02 && exP < 2 && wb > 0.01) {
      av.g.getWorldQuaternion(TCH.qp).invert(); const D = TCH.V.copy(TCH.Bb).sub(TCH.M).setLength(exP * wb).applyQuaternion(TCH.qp);
      av.g.getWorldPosition(TCH.F); const h = Math.max(0.5, TCH.M.y - TCH.F.y), A = BODY_REACH.lean;
      av._bodyT = av._bodyKeep = { z: clamp(Math.asin(clamp(D.z / h, -1, 1)), -A, A), x: clamp(-Math.asin(clamp(D.x / h, -1, 1)), -A, A), dip: kind === 'spike' || kind === 'block' ? 0 : clamp(-D.y, 0, BODY_REACH.dip), up: kind === 'bump' ? 0 : clamp(D.y, 0, BODY_REACH.up) };
    }
  }
  if (kind === 'block' && TCH_CFG.block.still) return;   // 12-24 使用者「手會一直抖」：球很快，一兩格就把手拉下去 50 公分碰球、球走了又彈回來。攔網手擺好就好，只順著球挪一點（js/avatar-real.js 3b）
  let w = clamp(1 - ex / band, 0, 1); w = w * w * (3 - 2 * w); if (w < 0.01) return;
  if (kind === 'set') (av._reachB || (av._reachB = new THREE.Vector3())).copy(av === TP.av ? fpbSetTarget(av, TCH.B) : TCH.B);   /* 舉球：新角色的手直接對準真正的球（js/avatar-real.js） */   /* 12-17 第一人稱看自己的身體：自己的手先擺到會碰到球的那一點等球（11-z-fp-body.js） */
  av._reachW = Math.max(av._reachW || 0, w);   /* 新角色（js/avatar-real.js）照這個比重把手對準公仔的手；球不在旁邊時手照姿勢本身擺 */
  avReachTo(av, kind, TCH.B, w);   // 擊球前只動手、不把球拉向手（使用者：像手去黏球）
}
// A2（2026-11-19）身體去找球（只改畫面，判定不變）：lean＝上身最多傾幾弧度、dip＝最多蹲低幾公尺
const BODY_REACH = { lean: 0.32, dip: 0.32, up: 0.8 };   // up＝球比手高時整個人最多往上多跳幾公尺（舉高球＝跳舉、扣球跳更高迎球）
function avBodyReach(av, dt) {   // 12-26 接球不在這裡傾：以前球還遠就先衝出去 25 公分又縮回來，改由 js/avatar-real.js recvReach 照碰球點踏步過去
  // 扣球也不用：這裡會把整個人再拉高最多 80 公分（給矮公仔搆球用），真人模型手夠長，拉高後頭跑到球旁邊、手彎著打
  const T = av.real && (av._tk === 'bump' || (av._tk === 'set' && av.body.position.y < 0.05) || (av._tk === 'spike' && av.body.position.y > 0.05) || av._tk === 'block') ? null : av._bodyT, S = av._br || (av._br = { x: 0, z: 0, dip: 0 }); av._bodyT = null;
  const k = 1 - Math.exp(-dt * (T ? 14 : 5));
  S.x += ((T ? T.x : 0) - S.x) * k; S.z += ((T ? T.z : 0) - S.z) * k; S.dip += ((T ? T.dip : 0) - S.dip) * k; S.up = (S.up || 0) + ((T ? T.up : 0) - (S.up || 0)) * k;
  if (Math.abs(S.x) + Math.abs(S.z) + S.up < 1e-3) return false;
  const R = av.root; R.rotation.x += S.z; R.rotation.z += S.x; R.position.y += S.up / (av.g.scale.y || 1); R.updateMatrixWorld(true); return true;
}
// A0 量測（網址加 &debug）：每次鎖定擊球記一筆「手伸到底還差多遠」＝畫面要把球拉多少才貼到手上（越小越真實）
const TOUCH_LOG = [];
function touchLog(L, src) { if (!window.__gym) return; const kd = L.ev ? L.kind : L.av._tk || L.kind, g = avReachTo(L.av, kd, L.C, 1), r3 = (v) => [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)]; L.av.g.getWorldPosition(TCH.F); TOUCH_LOG.push({ src, kind: kd, gap: +g.toFixed(3), tk: L.av._tk, C: r3(L.C), M: r3(TCH.M), at: r3(TCH.F), off: r3(TCH.P), br: L.av._br ? [+L.av._br.x.toFixed(2), +L.av._br.z.toFixed(2), +L.av._br.dip.toFixed(2), +(L.av._br.up || 0).toFixed(2)] : null, keep: !!L.av._bodyKeep }); if (TOUCH_LOG.length > 400) TOUCH_LOG.shift(); }
// A1 擊球事件：遊戲擊球（vbLaunch）當下就告訴動畫「哪顆球、什麼動作」，下一格直接鎖定碰球的人，不用等球轉向再猜（猜會慢一格、會猜錯人和動作）
//   連線收到別人的擊球、重播仍用 touchPass 裡的偵測
const TCH_KIND = { spike: 'spike', hit: 'spike', tip: 'spike', serve: 'spike', set: 'set', bump: 'bump', block: 'block' };
function touchEvent(m, kind) { if (m && m.userData) m.userData.tev = { t: performance.now(), kind: TCH_KIND[kind] || 'reach' }; }
// 2. 擊球瞬間：每一格畫之前看每顆球有沒有突然轉向（＝被打到），有就鎖定碰球的人，手伸向擊球點、球先貼在手上再飛走
function touchPass() {
  const now = performance.now(); if (now - (touchPass.t || 0) < 4) return; touchPass.prev = touchPass.t || 0; touchPass.t = now;
  for (const m of LIVE_BALLS) {
    const U = m.userData;
    if (!m.parent || !ballShown(m) || U.held) { U.hp = null; U.hv = U.av = null; U.ha = null; U.lock = null; continue; }   // 拿在手上的球（第三人稱、別人手上）跟著手動，不算擊球
    const p = TCH.B.setFromMatrixPosition(m.matrixWorld), dtm = U.hp ? (now - U.ht) / 1000 : 0; aimVel(U, p);
    if (U.tev) {   // A1：遊戲剛擊球——擊球點＝上一格畫面上的球，找離它最近、正在做那個動作的人
      const E = U.tev; U.tev = null;
      if (now - E.t < 150 && U.hp && !window.__tchEvOff) {
        let who = null, wd = Infinity;
        for (const av of LIVE_AVS) {
          if (now - av._drv > 150 || !av.g.parent || !ballShown(av.g)) continue;
          const reach = avShoulders(av), d = TCH.M.distanceTo(U.hp) - reach - BALL_R * BALL_VIS, sc = d - (av._tk === E.kind ? 0.4 : av._tk || (av._fa || 0) > 0.5 ? 0.2 : 0);
          if (d < 1.6 && sc < wd) { wd = sc; who = av; }
        }
        if (who) { U.lock = { av: who, t0: now, C: U.hp.clone(), kind: (who._fa || 0) > 0.5 ? 'reach' : E.kind, ev: true }; touchLog(U.lock, 'event'); avKick(who, U.lock.kind, U.hv ? U.hv.length() : 8, now); }
      }
    }
    if (U.hp && dtm > 0.004 && dtm < 0.25) {
      const v = TCH.Bb.copy(p).sub(U.hp).divideScalar(dtm);
      if (v.lengthSq() > 45 * 45) { U.hv = U.av = null; U.ha = null; U.hp.copy(p); U.ht = now; U.lock = null; continue; }   // 球被瞬間移走（重新發球、換場）不算擊球
      if (U.hv && U.hv.lengthSq() > 4 && v.lengthSq() > 4 && U.hv.angleTo(v) > 0.45 && U.hp.y > 0.4 && p.y > 0.4 && !(U.lock && now - U.lock.t0 < 120)) {
        const Rv = BALL_R * BALL_VIS, sp = v.length(); let who = null, wd = Infinity;
        for (const av of LIVE_AVS) {
          if (now - av._drv > 150 || !av.g.parent || !ballShown(av.g)) { if (now - av._drv > 3000) LIVE_AVS.delete(av); continue; }
          const reach = avShoulders(av), d = TCH.M.distanceTo(U.hp) - reach - Rv, lim = av._tk ? 1.4 : 0.6, sc = d - (av._tk ? 0.3 : 0);
          if (d < lim && sc < wd) { wd = sc; who = av; }
        }
        if (who) { avShoulders(who); const dy = U.hp.y - TCH.M.y; U.lock = { av: who, t0: now, C: U.hp.clone(), kind: dy > 0.25 ? (sp > 12 ? 'spike' : 'set') : dy < -0.15 ? 'bump' : 'reach' }; touchLog(U.lock, 'detect'); avKick(who, who._tk || U.lock.kind, U.hv.length(), now); }
      }
      U.hv = (U.hv || new THREE.Vector3()).copy(v);
    }
    U.hp = (U.hp || new THREE.Vector3()).copy(p); U.ht = now;
    // 12-30 撲救：碰到的前後一兩格，球也不能陷進手和前臂裡（判定常比手晚一格，球一格飛 15～30 公分）→ 陷進去多少就往外推多少
    let dvA = null; for (const av of LIVE_AVS) if ((av._fa || 0) > 0.1 && av.fall && av.real && now - av._drv < 150 && av.g.parent && ballShown(av.g) && Math.hypot(av.g.position.x - p.x, av.g.position.z - p.z) < 1.9) { dvA = av; break; }
    const keep = (o) => { if (!dvA) return o; const e = diveBallOff(dvA, TCH.Bb.copy(p).add(o), true); return o.add(e); };
    const L = U.lock; if (!L) { if (dvA) { const o = keep(TCH.V.set(0, 0, 0)); if (o.lengthSq() > 1e-5) U.pull = { x: o.x, y: o.y, z: o.z, w: 1, t: now }; } continue; }
    const kd = L.ev ? L.kind : L.av._tk || L.kind, LK = HIT_LOCK[kd] || HIT_LOCK.reach, u = (now - L.t0) / 1000 / LK[0];
    // 2026-11-20 使用者：球路會飄、不像正常拋物線。原因是下面「畫面上的球接回真正位置」用頭尾平滑（smoothstep）在 0.2 秒內縮完，
    //   等於在球上多加一段很大的加速度（差 0.5 m 時約 ±25 m/s²），球看起來在空中轉彎。
    //   改成照「球的時間」等速縮小：差距對時間是直線，二次微分＝0，畫面上的球加速度跟真正的重力完全一樣（只是從手上出發），
    //   縮完的時間 tau＝球落地前的 8 成（0.15～1.0 球秒）：舉球、接球約 1 秒，扣球約 0.25 秒；差距 0.5 m 時速度只差 0.5～2 m/s，看不出轉折。
    if (L.tau == null) { const bo = m.userData.ball, v = bo && bo.v, g = 9.8 - (bo && bo.acc ? bo.acc.y : 0); let tf = 0.6; if (v && g > 0) { const y = Math.max(0, p.y - BALL_R); tf = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * y))) / g; } L.tau = clamp(tf * 0.8, 0.15, 1.0); }
    const ub = (now - L.t0) / 1000 * (VB.ts || 1) / L.tau;   // 球的時間（房間球速放慢時球的時間也慢）
    if ((u >= 1 && ub >= 1) || !LIVE_AVS.has(L.av)) { U.lock = null; continue; }
    const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    if (u < 1 && !(kd === 'block' && TCH_CFG.block.still)) avReachTo(L.av, kd, L.C, 1 - sm(((now - L.t0) / 1000 / 0.1 - 0.55) / 0.45));   // 手只在擊球點停 0.1 秒（跟以前一樣），之後交給跟隨動作（avKick）
    // 球心：先在「剛好貼著手」的位置（擊球點＋手還差的距離），再照球的時間等速接回真正的位置
    const rb = L.av.real && (kd === 'bump' || (kd === 'reach' && (L.av._fa || 0) > 0.1));   // 12-30 撲救也照真人模型的前臂貼（以前用看不見的舊公仔的手算，球剛碰到那一格被拉進手臂裡 10～16 公分）
    if (!L.off) { L.off = kd === 'block' && TCH_CFG.block.still ? new THREE.Vector3() : rb ? ((L.av._fa || 0) > 0.1 ? diveBallOff : realBumpSlide)(L.av, p) : TCH.V.copy(L.C).add(TCH.P).sub(p).clone(); if (L.off.length() > 0.08 && !rb) L.off.setLength(0.08); }   /* 12-10：真人模型墊球是手平台去貼球（bumpOnBall），球只沿著前臂挪到中段（快球一格飛 20 cm，碰到時可能已經滑到手肘） */   // 2026-11-23：畫面上最多把球挪 8 cm 貼到手上，不會看到球被硬拉過去
    const hold = keep(TCH.V.copy(L.off).multiplyScalar(Math.max(0, 1 - ub))); U.pull = { x: hold.x, y: hold.y, z: hold.z, w: 1, t: now };
  }
}
scene.onBeforeRender = touchPass;
// 姿勢代碼（連線、回放、AI 共用）→ 全身姿勢；t＝這個動作做到哪（0～1）
function avPoseOf(code, t = 0.5, ready = false) {
  switch (code) {
    case 1: return AVP.hold;
    case 2: return t < 0.15 ? AVP.setReady : AVP.setPush;
    case 3: return t < 0.3 ? AVP.bumpHit : avMix(AVP.bumpHit, AVP.bump, (t - 0.3) / 0.5);
    case 4: return t < 0.05 ? avMix(AVP.spikeElbow, AVP.spikeHit, t / 0.05) : t < 0.12 ? AVP.spikeHit : avMix(AVP.spikeHit, AVP.spikeFollow, (t - 0.12) / 0.45);   /* 別人看到的你：手肘先帶一下再甩 */   // A3：t＝0 就是碰到球（以前先花 0.18 從舉手揮過來，手臂比球晚約 0.06 秒到）
    case 5: return avAirPose(t * 0.45);
    case 29: return avJumpPose(t * 0.45);   // 原地跳（不拉弓）
    case 30: return AVP.jpCock;   // 原地跳起來按攻擊：只抬手
    case 13: return AVP.approach;
    case 20: return AVP.setReady;   // 舉球前雙手先舉到額頭上方等球（AI 碰球前擺手，重播也照這個畫）
    case 21: return AVP.bump;       // 接球前先把前臂平台擺好
    case 22: return AVP.setBackReady;   // 背舉：按住 E 等球
    case 23: return t < 0.15 ? AVP.setBackReady : AVP.setBack;   // 背舉推出去
    case 19: return t < 0.3 ? AVP.bumpHit : avMix(AVP.bumpHit, AVP.bumpStand, (t - 0.3) / 0.5);   // 站著接球
    case 18: return AVP.crouch;
    case 6: return AVP.rkReady;
    case 7: return t < 0.4 ? avMix(AVP.rkOverCock, AVP.rkOverHit, t / 0.4) : avMix(AVP.rkOverHit, AVP.rkOverFollow, (t - 0.4) / 0.6);
    case 8: return avMix(AVP.rkSideBack, AVP.rkSideFollow, t);
    case 9: return AVP.block;
    case 10: case 11: case 12: return avDivePose(DIVE_D[code - 10], t > 1);
    case 24: return AVP.slipBack || AVP.idle;
    case 25: case 26: return avTossPose(t * 0.45, AI_TOSS_REL, code === 25);
    case 27: return avTossPose(t * 0.45, JS_REL, false); case 28: return avTossPose(t * 0.45, JS_REL, true);   // 真人拋球（27 單手高拋、28 雙手矮拋）
      // 12-10 電腦拋球發球（engine/ai.js srvPlan；跳發 26 起跳後照 avDrive 的空中姿勢）   // 踩到香蕉往後摔（07-z-fun-items2）
    case 14: return AVP.hi5Up;
    case 15: return AVP.hi5Hit;
    case 17: return AVP.hi5Two;
    case 16: return emoPose('taunt', t * 0.45);
    case 31: return emoPose('thumb', t * 0.45); case 32: return emoPose('clap', t * 0.45); case 33: return emoPose('wall', t * 0.45);
    case 34: return emoPose('nono', t * 0.45); case 35: return emoPose('shh', t * 0.45); case 36: return emoPose('dust', t * 0.45); case 37: return emoPose('point', t * 0.45); case 38: return emoPose('sorry', t * 0.45); case 39: return AVP.chest;
    default: return ready ? AVP.ready : AVP.idle;
  }
}
// 名條：6 對 6 時前面加位置簡稱（S、OP、OH、M）
function setTagText(el, text) {   /* 2026-12-06 使用者：名條固定長度；放不下的（以前取的 9～12 字暱稱）把字壓窄塞進去，不截字 */
  el.replaceChildren(); const s = document.createElement('span'); s.textContent = text; el.append(s);
  const c = setTagText.c || (setTagText.c = document.createElement('canvas').getContext('2d')); c.font = "12px 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
  const w = c.measureText(text).width * 1.04 / 12, room = 9.8;   /* 都用「幾個字寬」算：名條 10.8 個字、扣左右留白各半個（style.css .mp-tag） */
  if (w > room) { s.style.cssText = `display:inline-block;width:${w}em;transform:scaleX(${room / w});transform-origin:left center`; el.style.textOverflow = 'clip'; } else el.style.textOverflow = '';
}
function peerTag(p2) { const tag = VM.on && VM.six && VM.role && VM.role[p2.id] ? `${V6_TAG[VM.role[p2.id]]}・${p2.n}` : p2.n; return tag + (ROOM?.snapshot.flow.ready.includes(p2.id) && ROOM.snapshot.flow.phase !== 'playing' ? uiT(' · 準備') : ''); }
function peerTagsAll() { for (const p2 of NET.peers.values()) if (p2.tag) setTagText(p2.tag.element, peerTag(p2)); }
// 12-05 資安：同房玩家送來的顏色、名字不可信——顏色只收 #RRGGBB，名字去掉控制字元、限長度（以前顏色原樣放進名單 innerHTML，可塞程式偷登入憑證）
function netColor(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#3E63DD'; }
function netNick(n, fb = '球友') { const t = [...String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '')].slice(0, 24).join('').trim(); return t || fb; }
// 12-25 使用者「我打他會跑出影分身」：隊友切走、由電腦代打時，他的網頁常常還開著、照樣送位置 → 以前會把他本人再加回場上（同一個人變兩個，站在原地）。代打中不收他的位置，換回來（unsub）才收
const netSubbed = (id) => VM.on && VM.ai.has(id);
function netPeer(id, d, quiet) {
  let p2 = NET.peers.get(id);
  if (!p2) {
    const av = makeAvatar(netColor(d.c), undefined, -1, null, true);
    const el = document.createElement('div'); el.className = 'mp-tag'; setTagText(el, netNick(d.n));
    const tag = new CSS2DObject(el); tag.position.set(0, 2.05, 0); av.g.add(tag);
    scene.add(av.g);
    p2 = { id, n: netNick(d.n), c: netColor(d.c), av, tag, x: 0, z: 0, y: 0, yaw: 0, pose: 0, ball: null, buf: [], vx: 0, vz: 0 };
    NET.peers.set(id, p2); if (ROOM) ROOM.join(id);
    NET.tjAt = -Infinity;   // 12-25 有人進來：下一筆就帶球衣，不用等 4 秒
    if (NET.on && !quiet) toast(`${p2.n} 進來了`);
  } else { p2.n = netNick(d.n, p2.n); setTagText(p2.tag.element, peerTag(p2)); }
  if (d && ['phone', 'tablet', 'pc'].includes(d.dv)) p2.dv = d.dv;
  return p2;
}
// 12-09 積分賽結算面板（js/match-result.js）：「跟隊友繼續」go＝1、「離開隊伍」go＝0，送給伺服器
window.VBLike = (id) => { if (!NET.on || !NET.tx || typeof id !== 'string') return false; NET.tx.publish('like', { to: id }); return true; };   // 12-16 積分賽打完點讚（伺服器檢查、記數）
window.VBTeamAgain = (go) => { if (!NET.on || !NET.tx) return false; NET.tx.publish('team-again', { go: go ? 1 : 0 }); return true; };
function netDropPeer(id) {
  const p2 = NET.peers.get(id); if (!p2) return;
  scene.remove(p2.av.g); p2.tag.element.remove(); if (p2.ball) scene.remove(p2.ball); rkPeerAi(p2, null);
  NET.peers.delete(id); if (ROOM) ROOM.leave(id); toast(`${p2.n} 離開了`);
}
// 姿勢代碼：0 一般、1 拿球、2 舉球、3 墊球、4 攻擊／發球
// ---- T：互動——按住 T 叫出選單（左、右、上、下四格，8 格分兩頁），放開 T 或點一下確定
//   擊掌：先舉手邀請（最多 2.5 秒）；身邊 3.5 m 內的隊友這段時間也按 T 選擊掌；死球時自己半場的 AI 隊友會跑過來
//     → 大家往中間靠，手掌對手掌拍（兩個人面對面；三個人以上圍一圈，左右手各拍旁邊的人）；旁邊沒人回就放下手
//   嘲諷：對對面挺胸比「來啊」，名條上冒表情（大家都看得到）
const EMO = { menu: null, hi5: new Map(), WIN: 2500, R: 3.5, GAP: 1.02, RING: 1.2 };   // 擊掌時兩個人隔多遠（m）：GAP＝兩人面對面、RING＝圍一圈時跟隔壁的人（手臂要往外伸得出去，太近手肘會折起來）
/* 關鍵格的 dt 是從上一格到這一格的秒數，ease 控制該段，move 為角色右方／前方公尺。 */
const langziArmsDown = { sh: [[Math.PI / 2, Math.PI / 2], [Math.PI / 2, Math.PI / 2]], el: [Math.PI / 2, Math.PI / 2] };
const EMO_KEYS = {
  langzi: [
    { dt: 0, pose: 'idle', move: [0, 0] },
    { dt: 0.22, pose: { ...AVP.idle, hip: [0.12, 0.12], kn: [0.23, 0.23], sp: 0.12, tw: -Math.PI / 12 }, move: [0, 0] },
    { dt: 0.36, pose: { ...langziArmsDown, hip: [0.26, 0.26], kn: [0.52, 0.52], sp: 0.26, tw: -Math.PI / 12 }, move: [0, 0] },
    { dt: 0.12, pose: { ...langziArmsDown, hip: [0.1, 0.35], kn: [0.8, 0.6], sp: 0, tw: -0.3, lean: 0, head: [0.3, -0.65], ankle: [-0.65, 0] }, move: [0, 0] },
    { dt: 0.09, pose: { ...langziArmsDown, hip: [-0.35, 0.35], kn: [1.55, 0.65], hab: [0.32, 0.05], sp: 0, tw: -0.4, lean: 0, head: [0.35, -0.85], ankle: [-0.85, 0] }, ease: 'out', kick: 0, move: [0, 0] },
    { dt: 0.58, pose: { ...langziArmsDown, hip: [-0.35, 0.35], kn: [1.55, 0.65], hab: [0.32, 0.05], sp: 0, tw: -0.4, lean: 0, head: [0.35, -0.85], ankle: [-0.85, 0] }, move: [0, 0] },
    { dt: 0.18, pose: { sh: [[0.4, 0.3], [0.4, 0.3]], el: [0.36, 0.36], hip: [-0.42, 0.3], kn: [1.65, 0.7], sp: 0.12, tw: 0.2, lean: 0.12, head: [0.2, 0.6], ankle: [-0.7, 0] }, move: [0, 0] },
    { dt: 0.09, pose: { sh: [[-1.65, 1.25], [-1.65, 1.25]], el: [1.5, 1.5], hip: [0.9, 0.3], kn: [0.2, 0.5], hab: [-0.65, 0.06], sp: 0.1, tw: 0.35, lean: 0.16, head: [0.3, 0.8], ankle: [-0.75, 0] }, ease: 'out', kick: 0, move: [0, 0] },
    { dt: 0.18, pose: { sh: [[-1.65, 1.25], [-1.65, 1.25]], el: [1.5, 1.5], hip: [0.9, 0.3], kn: [0.2, 0.5], hab: [-0.65, 0.06], sp: 0.1, tw: 0.35, lean: 0.16, head: [0.3, 0.8], ankle: [-0.75, 0] }, move: [0, 0] },
    { dt: 0.37, pose: 'idle', move: [0, 0] },
  ],
  gouxiong: [   /* 狗熊哆嗦毛（照示範影片，第 6 版：加快、一次跳兩遍）：整體蹲低、踩步時一腳前一腳後、上身前彎側倒扭轉跟著手；手連續畫圈（垂下→張平→V→頭頂合→臉前交叉→張開）兩圈；節拍 0.099 秒、動作之間連續不停頓（spline），甩手和拍手用力甩過頭再彈回；只在 13 個踩步移動，繞小圈（半徑約 0.35 m）回到原點 */
    { dt: 0, pose: 'idle', move: [0, 0] },
    { dt: 1.1, pose: 'idle', ease: 'linear', move: [0, 0] },   /* 2026-12-06 使用者：先喊「狗熊哆嗦毛」，音樂「隆冬鏘」（音檔 1.26 秒）進來才開始跳；這 1.1 秒站著喊，接下來 0.2 秒蹲下剛好接上第一拍 */
    { dt: 0.198, pose: { sh: [[-0.35, 0.15], [-0.35, 0.15]], el: [0.45, 0.45], hip: [0.4, 0.4], kn: [0.75, 0.75], hab: [0.15, 0.15], sp: 0.18 }, ease: 'spline', move: [0, 0] },
    { dt: 0.099, pose: { sh: [[-0.55, -0.35], [-0.35, 0.55]], el: [0.4, 0.5], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.35, lean: -0.38, tw: 0.32, head: [0.25, -0.2] }, ease: 'spline', move: [0.163, 0.032] },
    { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'out', move: [0.288, 0.121] },
    { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'spline', move: [0.288, 0.121] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.12, lean: -0.1, tw: 0.05, head: [-0.15, 0] }, ease: 'spline', move: [0.288, 0.121] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'out', move: [0.288, 0.121] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'spline', move: [0.288, 0.121] },
    { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.45, 0.05], kn: [0.95, 0.85], hab: [0.45, 0.4], sp: 0.35, lean: 0.05, tw: -0.12 }, ease: 'spline', move: [0.288, 0.121] },
    { dt: 0.099, pose: { sh: [[-1.05, 0.7], [-1.05, 0.7]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.28, lean: 0.1, tw: -0.08 }, ease: 'spline', move: [0.288, 0.121] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.2, lean: 0.25, tw: -0.28 }, ease: 'spline', move: [0.347, 0.246] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'out', move: [0.347, 0.246] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'spline', move: [0.347, 0.246] },
    { dt: 0.063, pose: { sh: [[-0.7, 1.6], [-0.45, 1.62]], el: [0.05, 0.05], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'out', move: [0.327, 0.379] },
    { dt: 0.0495, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [0.327, 0.379] },
    { dt: 0.0594, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [0.327, 0.379] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.18, lean: 0.15, tw: 0.2 }, ease: 'spline', move: [0.232, 0.49] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'out', move: [0.084, 0.552] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'spline', move: [0.084, 0.552] },
    { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.05, 0.45], kn: [0.85, 0.95], hab: [0.4, 0.45], sp: 0.35, lean: -0.05, tw: 0.12 }, ease: 'spline', move: [0.084, 0.552] },
    { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'out', move: [0.084, 0.552] },
    { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [0.084, 0.552] },
    { dt: 0.0792, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [0.084, 0.552] },
    { dt: 0.099, pose: { sh: [[-0.55, -0.35], [-0.35, 0.55]], el: [0.4, 0.5], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.35, lean: -0.38, tw: 0.32, head: [0.25, -0.2] }, ease: 'spline', move: [-0.084, 0.552] },
    { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'out', move: [-0.232, 0.49] },
    { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.25, lean: -0.25, tw: 0.15 }, ease: 'spline', move: [-0.232, 0.49] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.12, lean: -0.1, tw: 0.05, head: [-0.15, 0] }, ease: 'spline', move: [-0.232, 0.49] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'out', move: [-0.232, 0.49] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.1, lean: 0, head: [-0.1, 0] }, ease: 'spline', move: [-0.232, 0.49] },
    { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.45, 0.05], kn: [0.95, 0.85], hab: [0.45, 0.4], sp: 0.35, lean: 0.05, tw: -0.12 }, ease: 'spline', move: [-0.232, 0.49] },
    { dt: 0.099, pose: { sh: [[-1.05, 0.7], [-1.05, 0.7]], el: [0.95, 0.95], hip: [0.45, 0.05], kn: [0.8, 0.7], hab: [0.45, 0.4], sp: 0.28, lean: 0.1, tw: -0.08 }, ease: 'spline', move: [-0.232, 0.49] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.2, lean: 0.25, tw: -0.28 }, ease: 'spline', move: [-0.327, 0.379] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'out', move: [-0.327, 0.379] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [-0.15, 0.65], kn: [0.65, 0.8], hab: [0.2, -0.3], sp: 0.25, lean: 0.42, tw: -0.3, head: [0.15, 0.25] }, ease: 'spline', move: [-0.327, 0.379] },
    { dt: 0.063, pose: { sh: [[-0.7, 1.6], [-0.45, 1.62]], el: [0.05, 0.05], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'out', move: [-0.347, 0.246] },
    { dt: 0.0495, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [-0.347, 0.246] },
    { dt: 0.0594, pose: { sh: [[-0.75, 1.35], [-0.5, 1.4]], el: [0.25, 0.25], hip: [-0.5, 0.65], kn: [0.25, 0.95], hab: [0.3, 0.15], sp: 0.38, lean: 0.45, tw: -0.32, head: [0.2, 0.3] }, ease: 'spline', move: [-0.347, 0.246] },
    { dt: 0.099, pose: { sh: [[-2.35, 0.75], [-2.35, 0.75]], el: [0.55, 0.55], hip: [0.65, -0.15], kn: [0.8, 0.65], hab: [-0.3, 0.2], sp: 0.18, lean: 0.15, tw: 0.2 }, ease: 'spline', move: [-0.288, 0.121] },
    { dt: 0.063, pose: { sh: [[-2.85, -0.42], [-2.85, -0.42]], el: [0.95, 0.95], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'out', move: [-0.163, 0.032] },
    { dt: 0.0495, pose: { sh: [[-2.85, -0.25], [-2.85, -0.25]], el: [0.85, 0.85], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.12, lean: 0, tw: 0.05 }, ease: 'spline', move: [-0.163, 0.032] },
    { dt: 0.099, pose: { sh: [[-1.75, -0.55], [-1.75, -0.55]], el: [1.6, 1.6], hip: [0.05, 0.45], kn: [0.85, 0.95], hab: [0.4, 0.45], sp: 0.35, lean: -0.05, tw: 0.12 }, ease: 'spline', move: [-0.163, 0.032] },
    { dt: 0.063, pose: { sh: [[-0.15, 1.62], [-0.15, 1.62]], el: [0.05, 0.05], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'out', move: [-0.163, 0.032] },
    { dt: 0.0495, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [-0.163, 0.032] },
    { dt: 0.0792, pose: { sh: [[-0.25, 1.4], [-0.25, 1.4]], el: [0.25, 0.25], hip: [0.05, 0.45], kn: [0.7, 0.8], hab: [0.4, 0.45], sp: 0.22, lean: -0.1 }, ease: 'spline', move: [-0.163, 0.032] },
    { dt: 0.27, pose: 'idle', ease: 'smooth', move: [0, 0] },
  ],
  yaotou: [   /* 搖頭晃腦（第 3 版，照使用者觀察）：馬步、左右腳輪流原地踏步；固定的手前臂橫放在胸口稍下，會動的手一直高過肩膀；頭不規則亂晃；右手快速甩出 → 在外面停久一點（附點的長）→ 很快甩回來（短）跟橫在胸前的左手擊掌，重複 4 次 */
    { dt: 0, pose: 'idle', move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.08, head: [0.05, 0.45], lean: 0.113 }, ease: 'spline', move: [0, 0] },
    { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [-0.08, -0.3], lean: -0.075, tw: -0.12 }, ease: 'out', move: [0, 0] },
    { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.1, 0.12], lean: 0.03, tw: -0.1 }, ease: 'spline', move: [0, 0] },
    { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [0, -0.55], lean: -0.138, tw: 0.1 }, ease: 'out', move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.06, 0.35], lean: 0.087, tw: 0.05 }, ease: 'spline', move: [0, 0] },
    { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [-0.05, -0.15], lean: -0.037, tw: -0.12 }, ease: 'out', move: [0, 0] },
    { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.08, 0.5], lean: 0.125, tw: -0.1 }, ease: 'spline', move: [0, 0] },
    { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [-0.06, -0.4], lean: -0.1, tw: 0.1 }, ease: 'out', move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.02, 0.2], lean: 0.05, tw: 0.05 }, ease: 'spline', move: [0, 0] },
    { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [0.07, -0.5], lean: -0.125, tw: -0.12 }, ease: 'out', move: [0, 0] },
    { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [-0.04, 0.4], lean: 0.1, tw: -0.1 }, ease: 'spline', move: [0, 0] },
    { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [0.05, -0.05], lean: -0.013, tw: 0.1 }, ease: 'out', move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [-0.08, 0.55], lean: 0.138, tw: 0.05 }, ease: 'spline', move: [0, 0] },
    { dt: 0.12, pose: { sh: [[-0.35, 1.95], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.7, 0.35], kn: [1.15, 0.65], hab: [0.3, 0.45], sp: 0.04, head: [0.04, -0.35], lean: -0.087, tw: -0.12 }, ease: 'out', move: [0, 0] },
    { dt: 0.28, pose: { sh: [[-0.4, 1.85], [-0.45, -0.45]], el: [0.4, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.05, head: [0.06, 0.25], lean: 0.063, tw: -0.1 }, ease: 'spline', move: [0, 0] },
    { dt: 0.08, pose: { sh: [[-1, -0.35], [-0.45, -0.45]], el: [0.25, 1.55], hip: [0.35, 0.7], kn: [0.65, 1.15], hab: [0.45, 0.3], sp: 0.12, head: [-0.02, -0.45], lean: -0.113, tw: 0.1 }, ease: 'out', move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-1.15, -0.15], [-0.45, -0.45]], el: [0.35, 1.55], hip: [0.35, 0.35], kn: [0.65, 0.65], hab: [0.45, 0.45], sp: 0.1, head: [0.05, 0.1], lean: 0.025, tw: 0.05 }, ease: 'spline', move: [0, 0] },
    { dt: 0.3, pose: 'idle', ease: 'smooth', move: [0, 0] },
  ],
  shanshen: [
    { dt: 0, pose: 'idle', move: [0, 0] },
    { dt: 0.15, pose: { sh: [[0, 0.12], [0, 0.12]], el: [0.12, 0.12] }, ease: 'smooth', move: [0, 0] },
    { dt: 0.25, pose: { sh: [[-0.35, -0.5], [-0.1, 0.5]], el: [0.65, 0.2], tw: 0.2 }, ease: 'smooth', move: [0, 0] },
    { dt: 0.05, pose: { sh: [[-0.15, 0.9], [-0.3, -0.9]], el: [0.12, 0.2], hip: [0.08, -0.18], kn: [0.2, 0.12], hab: [-0.25, -0.18], tw: -0.08 }, ease: 'linear', move: [0.28, 0] },
    { dt: 0.07, pose: { sh: [[-0.1, 1.5], [-0.28, -1.4]], el: [0.12, 0.18], hip: [0.25, -0.25], kn: [0.48, 0.08], hab: [0.48, 0.65], tw: -0.12 }, ease: 'out', move: [0.7, 0] },
    { dt: 0.15, pose: { sh: [[-0.1, 1.5], [-0.28, -1.4]], el: [0.12, 0.18], hip: [0.25, -0.25], kn: [0.48, 0.08], hab: [0.48, 0.65], tw: -0.12 }, ease: 'linear', move: [0.7, 0] },
    { dt: 0.3, pose: 'idle', ease: 'smooth', move: [0.7, 0] },
  ],
  /* 12-30 使用者「可以從口袋掏出毛巾，然後再放回去」：站著掏 → 蹲下擦三趟 → 站起來塞回去；手和毛巾在 js/avatar-emotes.js（TOWEL 的秒數要跟這裡一樣） */
  towel: [
    { dt: 0, pose: 'idle', move: [0, 0] },
    { dt: 0.34, pose: { hip: [0.06, 0.06], kn: [0.14, 0.14], sp: 0.1, tw: -0.1 }, move: [0, 0] },
    { dt: 0.4, pose: { hip: [0.2, 0.2], kn: [0.4, 0.4], sp: 0.12 }, move: [0, 0] },
    { dt: 0.34, pose: 'wipe', move: [0, 0] },
    { dt: 1.34, pose: 'wipe', move: [0, 0] },
    { dt: 0.36, pose: { hip: [0.06, 0.06], kn: [0.14, 0.14], sp: 0.1, tw: -0.1 }, move: [0, 0] },
    { dt: 0.2, pose: { hip: [0.05, 0.05], kn: [0.12, 0.12], sp: 0.1, tw: -0.1 }, move: [0, 0] },
    { dt: 0.32, pose: 'idle', move: [0, 0] },
  ],
  /* 12-30 躺平：直直往後倒成大字 → 躺一下 → 捲起上身、手撐地坐起來 → 兩腳輪流踩回屁股前面 → 身體往前、屁股離地（重心到腳上）→ 蹲著站直（12-31 使用者「應該先坐起來再站起來」）。lie＝[髖往前移多少, 髖多高, 身體往前倒幾弧度, 哪裡貼地（1 最低點、2 軀幹、3 不調：髖和腳的位置已經算好，腳踩在原地）]，跟撲救的關鍵格一樣用（avDrive）；腳一直在原地 */
  lie: [
    { dt: 0, pose: 'idle', lie: [0, 0.98, 0, 1], move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-0.25, 1.1], [-0.25, 1.1]], el: [0.2, 0.2], hip: [0, 0], kn: [0.06, 0.06], sp: -0.06, head: [-0.1, 0] }, lie: [-0.09, 0.97, -0.09, 1], move: [0, 0] },
    { dt: 0.2, pose: { sh: [[-0.35, 1.35], [-0.35, 1.35]], el: [0.15, 0.15], hip: [0.02, 0.02], kn: [0.08, 0.08], hab: [0.1, 0.1], sp: -0.04, head: [0.15, 0] }, ease: 'linear', lie: [-0.24, 0.88, -0.45, 1], move: [0, 0] },
    { dt: 0.17, pose: { sh: [[-0.2, 1.45], [-0.2, 1.45]], el: [0.15, 0.15], hip: [0.05, 0.05], kn: [0.08, 0.08], hab: [0.25, 0.25], sp: 0, head: [0.3, 0] }, ease: 'linear', lie: [-0.38, 0.13, -1.5, 2], move: [0, 0] },
    { dt: 0.1, pose: { sh: [[-0.45, 1.4], [-0.45, 1.4]], el: [0.3, 0.3], hip: [0.3, 0.22], kn: [0.25, 0.2], hab: [0.3, 0.3], sp: 0.05, head: [0.2, 0] }, ease: 'out', lie: [-0.38, 0.17, -1.46, 2], move: [0, 0] },
    { dt: 0.14, pose: 'star', lie: [-0.38, 0.12, -1.5, 2], move: [0, 0] },
    { dt: 0.8, pose: 'star2', lie: [-0.38, 0.12, -1.5, 2], move: [0, 0] },
    { dt: 0.17, pose: { sh: [[0.6, 0.75], [0.6, 0.75]], el: [0.8, 0.8], hip: [0.49, 0.49], kn: [0.36, 0.36], hab: [0.3, 0.3], ankle: [0.18, 0.18], sp: 0.35, head: [0.3, 0] }, ease: 'linear', lie: [-0.38, 0.09, -1.2, 3], move: [0, 0] },
    { dt: 0.17, pose: { sh: [[1, 0.5], [1, 0.5]], el: [0.55, 0.55], hip: [1.07, 1.07], kn: [0.71, 0.71], hab: [0.24, 0.24], ankle: [0.52, 0.52], sp: 0.4, head: [0.15, 0] }, ease: 'linear', lie: [-0.375, 0.08, -0.8, 3], move: [0, 0] },
    { dt: 0.16, pose: { sh: [[0.82, 0.35], [0.82, 0.35]], el: [0.12, 0.12], hip: [1.87, 1.58], kn: [1.44, 1.01], hab: [0.2, 0.2], ankle: [0.74, 0.51], sp: 0.27, head: [0.05, 0] }, ease: 'linear', lie: [-0.36, 0.075, -0.45, 3], move: [0, 0] },
    { dt: 0.15, pose: { sh: [[0.62, 0.32], [0.62, 0.32]], el: [0.1, 0.1], hip: [2.12, 2.09], kn: [1.84, 1.55], hab: [0.2, 0.2], ankle: [0.31, 0.58], sp: 0.32, head: [0, 0] }, ease: 'linear', lie: [-0.34, 0.075, -0.28, 3], move: [0, 0] },
    { dt: 0.15, pose: { sh: [[0.15, 0.3], [0.15, 0.3]], el: [0.1, 0.1], hip: [2.5, 2.5], kn: [1.96, 1.96], hab: [0.2, 0.2], ankle: [-0.05, -0.05], sp: 0.38, head: [-0.1, 0] }, ease: 'linear', lie: [-0.31, 0.09, 0.1, 3], move: [0, 0] },
    { dt: 0.14, pose: { sh: [[-0.35, 0.25], [-0.35, 0.25]], el: [0.2, 0.2], hip: [2.65, 2.65], kn: [2.23, 2.23], hab: [0.18, 0.18], ankle: [-0.46, -0.46], sp: 0.36, head: [-0.35, 0] }, ease: 'linear', lie: [-0.22, 0.17, 0.5, 3], move: [0, 0] },
    { dt: 0.14, pose: { sh: [[-1, 0.18], [-1, 0.18]], el: [0.5, 0.5], hip: [2.29, 2.29], kn: [2.15, 2.15], hab: [0.16, 0.16], ankle: [-0.67, -0.67], sp: 0.26, head: [-0.45, 0] }, ease: 'linear', lie: [-0.15, 0.28, 0.68, 3], move: [0, 0] },
    { dt: 0.16, pose: { sh: [[-0.7, 0.15], [-0.7, 0.15]], el: [0.5, 0.5], hip: [1.46, 1.46], kn: [1.66, 1.66], hab: [0.12, 0.12], ankle: [-0.48, -0.48], sp: 0.18, head: [-0.3, 0] }, ease: 'linear', lie: [-0.08, 0.43, 0.46, 3], move: [0, 0] },
    { dt: 0.16, pose: { sh: [[-0.25, 0.12], [-0.25, 0.12]], el: [0.35, 0.35], hip: [0.69, 0.69], kn: [0.93, 0.93], hab: [0.06, 0.06], ankle: [-0.2, -0.2], sp: 0.08, head: [-0.1, 0] }, ease: 'linear', lie: [-0.03, 0.56, 0.18, 3], move: [0, 0] },
    { dt: 0.18, pose: 'idle', lie: [0, 0.62, 0, 1], move: [0, 0] },
  ],
};
function emoKeyDuration(key) { return EMO_KEYS[key].reduce((sum, frame) => sum + frame.dt, 0); }
function emoKeyPose(pose) {
  return { ...AVP.idle, ...(typeof pose === 'string' ? AVP[pose] : pose), arm: 0, gait: 0 };
}
function emoKeySpline(P, u) {
  P = P.map((p) => avMix(p, p, 0));   /* 先補齊所有欄位（腳踝、肩、頭、側傾…），左右鏡像才不會讀到空的 */
  const w = [(-u * u * u + 2 * u * u - u) / 2, (3 * u * u * u - 5 * u * u + 2) / 2, (-3 * u * u * u + 4 * u * u + u) / 2, (u * u * u - u * u) / 2];
  const mix = (vals) => typeof vals[1] === 'number' ? vals.reduce((sum, v, k) => sum + (typeof v === 'number' ? v : vals[1]) * w[k], 0) : Array.isArray(vals[1]) ? vals[1].map((_, j) => mix(vals.map((v) => (Array.isArray(v) ? v[j] : undefined)))) : vals[2];
  const out = {}; for (const key of Object.keys(P[1])) out[key] = mix(P.map((p) => p[key])); return out;
}
function emoKeySample(key, time, dir = 1) {
  const frames = EMO_KEYS[key];
  let start = 0, i = 1;
  while (i < frames.length - 1 && time > start + frames[i].dt) { start += frames[i].dt; i++; }
  const a = frames[i - 1], b = frames[i], u = clamp((time - start) / b.dt, 0, 1);
  const ease = b.ease === 'linear' ? u : b.ease === 'out' ? 1 - (1 - u) ** 2 : u * u * (3 - 2 * u);
  /* spline：穿過前後的關鍵姿勢、中間不停頓（Catmull-Rom），跳舞的連續動作用；其他照舊 */
  let pose = b.ease === 'spline' ? emoKeySpline([frames[Math.max(0, i - 2)], a, b, frames[Math.min(frames.length - 1, i + 1)]].map((f) => emoKeyPose(f.pose)), u) : avMix(emoKeyPose(a.pose), emoKeyPose(b.pose), ease);
  if (dir < 0) pose = { ...pose, sh: [pose.sh[1], pose.sh[0]], el: [pose.el[1], pose.el[0]], hip: [pose.hip[1], pose.hip[0]], kn: [pose.kn[1], pose.kn[0]], hab: [pose.hab[1], pose.hab[0]], shy: [pose.shy[1], pose.shy[0]], tw: -pose.tw, ankle: [pose.ankle[1], pose.ankle[0]], head: [pose.head[0], -pose.head[1]], lean: -pose.lean };
  pose = { ...pose, emo: key };   /* 標記炫技：新角色看到就把手推出身體外（js/avatar-real.js armClear） */
  if (key === 'towel') { pose.ges = key; pose.gt = time; }   // 手和毛巾照時間擺（js/avatar-emotes.js）
  if (a.lie) { const e = clamp(ease, 0, 1), L = (j) => a.lie[j] + (b.lie[j] - a.lie[j]) * e; pose.lie = { side: false, sn: 0, d: L(0), y: L(1), pitch: L(2), roll: 0, ga: a.lie[3], gb: b.lie[3], u: e, t: time }; }   // 躺平：整個人倒下去（avDrive、大廳 emoteDrive）
  return { pose, move: [dir * (a.move[0] + (b.move[0] - a.move[0]) * ease), a.move[1] + (b.move[1] - a.move[1]) * ease], done: time >= emoKeyDuration(key) };
}
/* 12-31 躺平做到一半被打斷（輪到自己發球、被打、按了別的）：也要先坐起來再站，不能像木板一樣整片立起來。
     av._lieT＝做到第幾秒：還沒倒多少就倒著放回去；已經躺下就馬上接著起身，約 0.8 秒；要打球、要跑就更快。回傳 null＝站好了 */
const LIE_UP = 1.61, LIE_FLAT = 0.72, LIE_FALL = 0.4;   // 開始起身、已經躺平、收不住要倒下去的那一秒（EMO_KEYS.lie）
function emoLieUp(av, dt, hurry) {
  const end = emoKeyDuration('lie'); let t = av._lieT; if (t == null) return null;
  if (!av._lieB) av._lieB = t < LIE_FALL ? -1 : 1;
  t += dt * (av._lieB < 0 ? -2 : hurry ? 3.4 : 1.9); if (av._lieB > 0 && t > LIE_FLAT && t < LIE_UP) t = LIE_UP;   // 倒到一半：先躺到地上，不躺著等，馬上坐起來
  av._lieT = t; if (t <= 0 || t >= end) { av._lieT = null; return null; }
  const pose = emoKeySample('lie', t).pose; return { ...pose.lie, pose };
}
function emoKeyPosition(event, time) {
  /* 從起點以固定 1 cm 子步重播曲線，碰到阻擋就停，與兩端 FPS 無關。 */
  let x = event.x, z = event.z, start = 0;
  const frames = EMO_KEYS[event.k];
  for (let i = 1; i < frames.length; i++) {
    const end = Math.min(time, start + frames[i].dt), sample = emoKeySample(event.k, end, event.dir);
    const dx = Math.cos(event.yaw) * sample.move[0] - Math.sin(event.yaw) * sample.move[1];
    const dz = -Math.sin(event.yaw) * sample.move[0] - Math.cos(event.yaw) * sample.move[1];
    const tx = event.x + dx, tz = event.z + dz, count = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / 0.01));
    const sx = (tx - x) / count, sz = (tz - z) / count;
    for (let j = 0; j < count; j++) {
      const nx = x + sx, nz = z + sz, hit = collide(nx, nz);
      if (Math.hypot(hit[0] - nx, hit[1] - nz) > 0.00001) return [x, z];
      x = nx; z = nz;
    }
    start += frames[i].dt;
    if (time <= start) break;
  }
  return [x, z];
}
// 12-23 使用者「死球時間指的是從落地得分到隊友把球拋起來那一刻」「所有動作球拋出去就只能強制暫停，因為比賽還是優先」
//   → 全部動作（輪盤炫技、擊掌、巴頭、嘲諷）都看同一件事：這一球拋出去了沒（emoTossed）。拋出去＝不能再做、正在做的也馬上停
const emoServer = () => (VM.host ? vmServer() : VM.srvId);
function emoTossed() {   // 這一球已經拋出去（同一球記住，拋完到打出去之間不會又變回可以做）
  if (!VM.on || VM.phase !== 'serve') { EMO.tossLock = null; return !!VM.on && VM.phase === 'rally'; }
  const server = emoServer(), L = EMO.tossLock; if (L && L.server === server && L.seq === VM.srvSeq) return true;
  if (!(server === vmMe() ? walk.serve || walk.jserve : vmTossOut(server) != null)) return false;   // 自己發球：開始拋的動作就算（手要拿來拋球）
  EMO.tossLock = { server, seq: VM.srvSeq }; return true;
}
// 12-25 使用者「想要讓扁人這個炫技可以在球賽進行中的時候使用」「要有分，有些炫技不行、有些可以」：回合進行中（球拋出去到落地）能用的只有這張表
//   可以＝短的、不會定住自己；不行＝擊掌、嘲諷、噴漆、會走會跑或做很久的（閃身步、狗熊、浪子踢球、搖頭晃腦 3.2 秒不能動）
const EMO_RALLY = new Set(['bonk', 'thumb', 'clap', 'cheer', 'fire', 'wall', 'crown']);
function emoKeyBlocked(id, k) {
  const tossed = emoTossed();
  return tossed && vmTeamOf(id) >= 0 && !(k && EMO_RALLY.has(k));
}
const emoLive = () => VM.on && emoTossed();   // 回合進行中做的動作（live）：球拋出去不用停，但一打球就放掉
function emoActing() { return !!(walk.air || walk.dive || walk.down > 0 || walk.recv || walk.swing || walk.setQ || walk.setAim || walk.ohQ || walk.jumpPrep || walk.spike || walk.charge || walk.serve || walk.jserve || walk.hold); }   // 自己正在打球（接、舉、扣、跳、撲、發）
// 正要碰球的人：發球的人、正在打球的人、球 0.9 秒內會到身邊的人 → 不能打人；被打只有頭甩一下、手照樣打球（07-z-bonk.js K.soft）
function emoHot(id) {
  if (VM.phase === 'serve' && id === emoServer()) return true;
  if (id === vmMe() && emoActing()) return true;
  const a = VM.ai.get(id), p2 = NET.peers.get(id); if (a && (a.y > 0 || a.vy > 0 || a.swingT > 0.1 || a.appr || a.blk || a.run || a.ext || a.down > 0 || (!VM.host && a.pose > 0 && !(a.pose >= 13 && a.pose <= 17)))) return true;   // 連線時電腦在做什麼只看得到姿勢（13～17＝跑、擊掌、嘲諷）
  if (!a && p2 && (p2.pose || p2.y > 0.1)) return true;
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find((q) => q.room), p = emoPos(id); if (!b || !p || b.rest > 0.3) return false;
  for (let t = 0; t <= 0.9; t += 0.1) { const s = t * (VB.ts || 1), y = b.m.position.y + b.v.y * s - 4.9 * s * s; if (y > 0 && y < 3.2 && Math.hypot(b.m.position.x + b.v.x * s - p.x, b.m.position.z + b.v.z * s - p.z) < 1.3) return true; }
  return false;
}
// 自己現在有沒有在做動作（擊掌、巴頭也算）
function emoMineOn() {
  const me = vmMe(), e = walk.emote; if (e && (e.keyframes || performance.now() < e.until)) return true;
  if (BONK.on.has(me)) return true;
  for (const H of EMO.hi5.values()) if (H.stage !== 'off' && H.members.has(me)) return true;
  return false;
}
// 換下一球排站位：不是發球的人正在做動作 → 做完再過去（最慢等到拋球）；發球的人不等（emoServeFree）
function emoLater(go) { if (!emoMineOn()) return false; EMO.later = { go, t: performance.now() }; return true; }
// 輪到自己發球：身上的動作全部收掉，才不會被拉回做動作的地方、不能拋球
function emoServeFree() {
  EMO.later = null; bonkEnd(vmMe()); for (const H of EMO.hi5.values()) emoHi5Leave(H, vmMe());
  walk.emote = null; EMO.mine = null;
}
// 按了發球：自己的輪盤動作還在做就先停（比賽優先，不能因為做動作發不出去）
function emoServeGo() { if (walk.emote?.keyframes && VM.on && VM.phase === 'serve' && emoServer() === vmMe() && walk.hold && performance.now() >= VM.whT) walk.emote = null; return !walk.emote?.keyframes; }
function emoKeyDirection() {
  const right = walk.keys.has('d') || walk.keys.has('arrowright'), left = walk.keys.has('a') || walk.keys.has('arrowleft');
  if (right !== left) return right ? 1 : -1;
  EMO.nextDir = -(EMO.nextDir || -1);
  return EMO.nextDir;
}
function emoKeyActive() { return !!walk.emote?.keyframes; }
function emoKeyStart(key) {
  if (!myWheel().includes(key)) return;
  if (emoKeyBlocked(vmMe())) { toast('發球後到死球前不能用'); return; }
  if (emoKeyActive() || walk.air || walk.dive || walk.down > 0 || walk.sit || walk.paused || walk.spike || walk.serve || walk.jserve || window.__rkOn) return;
  const now = performance.now(), dir = key === 'langzi' || key === 'towel' || key === 'lie' ? 1 : emoKeyDirection();
  walk.emote = { k: key, keyframes: true, t0: now, until: now + emoKeyDuration(key) * 1000, dir, x: walk.x, z: walk.z, yaw: walk.yaw, match: VM.on, srv: VM.phase === 'serve' && emoServer() === vmMe() };
  walk.target = null; targetMark.visible = false; walk.vel = [0, 0];
  walk.recv = null; walk.jumpPrep = null; walk.ohQ = null; walk.setQ = null; walk.swing = null; walk.charge = null; walk.chargeArm = null;
  if (skill.mode) { skill.mode = null; skill.dip = 0; $('wk-combo').hidden = true; }
  if (SETM.m) setMenuClose(false);
  if (NET.on) NET.tx.publish('emo', { e: 'em', k: key, id: vmMe(), dir, x: walk.x, z: walk.z, yaw: walk.yaw });
  emoVoice(key, walk.x, walk.z, emoKeyDuration(key));   /* 喊招式名稱 */
}
function emoKeyWalk() {
  const event = walk.emote;
  if (!event?.keyframes) return false;
  if (emoKeyInterrupted(event, vmMe(), walk.x, walk.z) || walk.dive || walk.down > 0) { walk.emote = null; return false; }
  const time = (performance.now() - event.t0) / 1000;
  [walk.x, walk.z] = emoKeyPosition(event, time); walk.vel = [0, 0]; walk.target = null; walk.yaw = event.yaw;
  if (event.k === 'langzi') langziStep(event, time);
  if (event.k === 'lie') emoLieCam(time);
  if (event.k === 'towel') { const u = clamp(Math.min((time - 0.7) / 0.38, (2.76 - time) / 0.34), 0, 1); walk.ekL = 0.85 * u * u * (3 - 2 * u); walk.ekF = 0.3 * u; }
  if (time >= emoKeyDuration(event.k)) walk.emote = null;
  return true;
}
// 12-30 第一人稱躺平：鏡頭跟著頭躺下去、坐起來、站起來（05-walk.js 用），看的方向不動；做到一半被打斷也一直跟到站好（沒給 time＝看身體做到第幾秒）
function emoLieCam(time) {
  const av = TP.av; if (time == null) { if (!av || av._ff !== 'lie' || av._lieT == null) return false; time = av._lieT; }
  const L = emoKeySample('lie', time, 1).pose.lie, h = av && av.real && av.real.B && av.real.B.head, m = h && h.matrixWorld.elements, u = clamp(Math.min(time / 0.15, (emoKeyDuration('lie') - time) / 0.2), 0, 1);   // m＝頭剛才真的在哪裡
  walk.ekF = u * (m ? -(m[12] - walk.x) * Math.sin(walk.yaw) - (m[14] - walk.z) * Math.cos(walk.yaw) : L.d + 1.2 * Math.sin(L.pitch));
  walk.ekA = u * 0.5 * clamp(-L.pitch / 0.4, 0, 1);   // 躺著時鏡頭放到下巴前面（11-z-fp-body.js）：看得到胸口和腳，看不到自己的脖子
  walk.ekL = u * (EYE - Math.max(0.42, m ? m[13] + 0.05 : L.y + 0.64 * Math.cos(L.pitch))); return true;
}
/* WEB-022：由髖、膝與外展角算踢腳接觸點，座標為人物右方／前方。 */
function langziFoot(event, frame) {
  const i = frame.kick, p = emoKeyPose(frame.pose), side = i === 0 ? 1 : -1;
  const extension = 0.44 * Math.cos(p.hip[i]) + 0.46 * Math.cos(p.hip[i] - p.kn[i]);
  const right = event.dir * side * (0.12 + extension * Math.sin(p.hab[i]));
  const forward = 0.44 * Math.sin(p.hip[i]) + 0.46 * Math.sin(p.hip[i] - p.kn[i]);
  const dx = Math.cos(event.yaw) * right - Math.sin(event.yaw) * forward;
  const dz = -Math.sin(event.yaw) * right - Math.cos(event.yaw) * forward;
  return { x: event.x + dx, z: event.z + dz, dx, dz };
}
function langziCanKick() {
  if (!VM.on) return true;
  return ['point', 'serve'].includes(VM.phase) && !emoKeyBlocked(VM.host ? vmServer() : VM.srvId);
}
function langziLaunch(b, velocity) {
  b.v.set(...velocity); b.rest = 0; b.room = false; b.langzi = true;
  b.spike = null; b.acc = null; b.float = null; b.spinW = null; b.snap = null; b.err = null;
  b.floorHit = null; b.floorReport = null; b.floorEv = false; b.mine = false;
  if (VM.ball === b) VM.ball = null;
}
function langziStep(event, time) {
  if (event.kicked || !langziCanKick()) return;
  let at = 0;
  for (const frame of EMO_KEYS.langzi) {
    at += frame.dt;
    if (frame.kick == null || at > time || at <= (event.kickTime || 0)) continue;
    event.kickTime = at;
    const foot = langziFoot(event, frame);
    const b = balls.find(q => q.m.position.y <= BALL_R + 0.08 && q.v.length() < 1.5 && Math.hypot(q.m.position.x - foot.x, q.m.position.z - foot.z) <= 0.8);
    if (!b) continue;
    const speed = 7 + Math.random() * 3, angle = (25 + Math.random() * 15) * Math.PI / 180;
    const yaw = Math.atan2(foot.dx, foot.dz) + (Math.random() - 0.5) * 0.12, horizontal = speed * Math.cos(angle);
    b.kickSource = { p: b.m.position.toArray(), room: !!b.room, h: NET.hitN, by: NET.hitBy, id: b.kickId || null };
    langziLaunch(b, [Math.sin(yaw) * horizontal, speed * Math.sin(angle), Math.cos(yaw) * horizontal]);
    event.kicked = true;
    if (VM.on && !vmIsPractice() && vmTeamOf(vmMe()) >= 0) MREC.local.lk = (MREC.local.lk || 0) + 1;
    if (NET.on) netBallHit(b, 'kick');
    return;
  }
}
function langziSend(b) {
  b.kickId = NET.me + '-' + Date.now() + '-' + (NET.kickN = (NET.kickN || 0) + 1);
  const message = netBallMsg(b, 'kick');
  Object.assign(message, { kid: b.kickId, source: b.kickSource, match: VM.on ? (VM.host ? MREC.id : VM.langziMatch) : '', seq: VM.on ? (VM.host ? VM.srvSeq : VM.langziSeq) : null });
  NET.tx.publish('ball', message);
}
function langziReceive(d, from) {
  if (!langziCanKick() || d.by !== from || typeof d.kid !== 'string' || d.kid.length > 120) return;
  if (d.match !== (VM.on ? (VM.host ? MREC.id : VM.langziMatch) : '') || (VM.on && d.seq !== (VM.host ? VM.srvSeq : VM.langziSeq))) return;
  if (![d.p, d.v, d.source?.p].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) return;
  const speed = Math.hypot(...d.v);
  if (speed < 6.99 || speed > 10.01 || d.p[1] > BALL_R + 0.08) return;
  if (d.source.room && (d.source.h !== NET.hitN || d.source.by !== NET.hitBy)) return;
  const seen = NET.kickSeen || (NET.kickSeen = new Set());
  if (seen.has(d.kid)) return;
  seen.add(d.kid); if (seen.size > 256) seen.delete(seen.values().next().value);
  let b = d.source.id ? balls.find(q => q.kickId === d.source.id) : null;
  if (!b && d.source.room && d.source.h === NET.hitN && d.source.by === NET.hitBy) b = balls.find(q => q.room);
  if (!b) b = balls.find(q => !q.room && q.v.length() < 1.5 && q.m.position.distanceTo(new THREE.Vector3(...d.source.p)) < 0.8);
  if (!b) { const m = newBallMesh(); ballsGroup.add(m); b = { m, v: new THREE.Vector3() }; m.userData.ball = b; balls.push(b); }
  b.kickSource = d.source; b.m.position.set(...d.p); langziLaunch(b, d.v); b.kickId = d.kid;
}
function emoKeyReceive(d) {
  if (netSubbed(d.id)) return;
  if (![d.x, d.z, d.yaw].every(Number.isFinite) || ![-1, 1].includes(d.dir) || emoKeyBlocked(d.id)) return;
  const peer = NET.peers.get(d.id) || netPeer(d.id, {});
  if (!peer.last) { peer.last = { t: performance.now(), x: d.x, z: d.z, yaw: d.yaw, y: 0, vx: 0, vz: 0 }; peer.buf = [peer.last]; }
  peer.keyEmote = { k: d.k, dir: d.dir, x: d.x, z: d.z, yaw: d.yaw, t0: performance.now() - netLat(d.id) * 1000, match: VM.on, srv: VM.phase === 'serve' && emoServer() === d.id };
  peer.jump = null;
  emoVoice(d.k, d.x, d.z, emoKeyDuration(d.k));   /* 別人用炫技也聽得到喊招式名稱 */
}
function emoKeyInterrupted(event, id, x, z) {
  if (VM.on && VM.phase === 'serve' && !event.srv && id === emoServer()) return true;   /* 12-23 換他發球了：別人畫面上也不要把他留在做動作的地方 */
  return emoKeyBlocked(id) || event.match !== VM.on || balls.some((ball) => ball.rest < 0.3 && ball.m.position.y > 0.2 && ball.m.position.y < 2.1 && Math.hypot(ball.m.position.x - x, ball.m.position.z - z) < 0.35);
}
function emoKeyPeer(peer, now) {
  const event = peer.keyEmote, time = Math.max(0, (now - event.t0) / 1000);
  const stop = emoKeyInterrupted(event, peer.id, peer.x, peer.z);
  const [x, z] = stop ? [peer.x, peer.z] : emoKeyPosition(event, time);
  peer.keyPose = stop ? AVP.idle : emoKeySample(event.k, time, event.dir).pose;
  if (stop || time >= emoKeyDuration(event.k)) {
    peer.keyEmote = null; peer.pose = 0;
    /* 丟掉動作前的延遲位置，下一筆狀態才恢復一般同步。 */
    const row = { ...peer.last, t: now, x, z, yaw: event.yaw, y: 0, vx: 0, vz: 0 };
    peer.buf = [row]; peer.netTime = now; peer.netEx = peer.netEz = 0; peer.netLanded = true;
    peer.keyStateAfter = now + netLat(peer.id) * 1000;
  }
  return [x, z, event.yaw, 0];
}
const emoTeam = (id) => (VM.on ? vmTeamOf(id) : 'all');
const emoName = (id) => (VM.names && VM.names[id]) || (NET.peers.get(id) || {}).n || '隊友';
const emoD = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
// 12-24 使用者：輪盤 8 格＝兩頁，叫出來後按 T 換頁（按住 T 滾滑鼠滾輪也行）。放開 T 時有指到就做、沒指到就留 4 秒等換頁；只有一頁時跟以前一樣放開就關
function emoMenuOpen() {
  if (EMO.menu) { if (!emoMenuPage()) emoMenuClose(false); return; }
  if (walk.dive || walk.down > 0 || walk.sit || walk.paused || window.__rkOn) return;
  if (EMO.fan && EMO.fan()) return;   // 手機：扇形（17-touch.js）
  // WEB-010：T 輪盤一頁四格（左、右、上、下），放的是玩家在「球衣與裝備 → 炫技」選的
  const all = myWheel(); EMO.menu = { all, pages: wheelPages(all), page: all.slice(0, 4).some(Boolean) ? 0 : 1 }; $('emo-menu').hidden = false; emoMenuFill();
}
function emoMenuFill() {
  const m = EMO.menu, menu = $('emo-menu'); clearTimeout(EMO.menuT); menu.querySelectorAll('button').forEach((b) => b.remove());
  Object.assign(m, { dx: 0, dy: 0, pick: null, stay: false, no: null, w: m.all.slice(m.page * 4, m.page * 4 + 4) });
  m.w.forEach((k, i) => { if (!k) return; const b = document.createElement('button'), c = document.createElement('span'), t = document.createElement('b'), w = wheelInfo(k); b.type = 'button'; b.dataset.emo = k; b.dataset.slot = i; b.setAttribute('aria-label', w.name);
    c.className = w.spray ? 'ew-c spr' : 'ew-c'; if (w.spray) c.append(emoSprayPic(w.spray)); else c.innerHTML = emoIcon(k); t.textContent = w.name; c.append(t); c.insertAdjacentHTML('beforeend', EMO_LOCK); b.append(c); menu.append(b); });
  menu.dataset.empty = [0, 1, 2, 3].filter((i) => !m.w[i]).join(' '); menu.dataset.pages = m.pages;
  if (m.pages > 1) { const b = document.createElement('button'); b.type = 'button'; b.className = 'emo-pg'; b.dataset.page = `${m.page + 1}/2`; b.setAttribute('aria-label', '換頁'); b.innerHTML = EMO_MOUSE + `<span>${m.page + 1}/2</span>`; menu.append(b); }
  emoMenuOff(); emoMenuDraw();
}
// 滾輪圖示（中間換頁提示）；噴漆縮圖畫一次就留著
const EMO_MOUSE = '<svg viewBox="0 0 24 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5.5 12 2l4 3.5"/><rect x="5" y="9" width="14" height="22" rx="7"/><path d="M12 14v5" stroke-width="3"/><path d="M8 34.5 12 38l4-3.5"/></svg>';
const EMO_LOCK = `<i class="lk">${uiIcon('lock')}</i>`;   // 不能用的那格才看得到
const emoPics = new Map();
function emoSprayPic(id) { let c = emoPics.get(id); if (!c) emoPics.set(id, c = drawSpray(id, 160)); return c; }
function emoMenuOff() {   /* 球拋出去後不能用的那幾格變淡、加鎖 */
  const m = EMO.menu; if (!m) return; const el = $('emo-menu'), no = m.w.map((k) => !!k && emoKeyBlocked(vmMe(), k)), key = no.map(Number).join('');
  el.classList.toggle('off', no.some(Boolean) && m.w.every((k, i) => !k || no[i])); if (m.no === key) return; m.no = key;
  el.dataset.lock = no.map((x, i) => (x ? i : '')).filter((x) => x !== '').join(' '); for (const x of el.querySelectorAll('[data-emo], [data-n]')) x.classList.toggle('no', no[x.dataset.slot ?? x.dataset.n]);
}
function emoMenuPage() { const m = EMO.menu; if (!m || m.pages < 2) return false; m.page = 1 - m.page; emoMenuFill(); return true; }
function emoMenuUp() { const m = EMO.menu; if (!m) return; if (m.pick || m.pages < 2) { emoMenuClose(true); return; } m.stay = true; clearTimeout(EMO.menuT); EMO.menuT = setTimeout(() => emoMenuClose(false), 4000); }   /* 放開 T */
function emoMenuMove(dx, dy = 0) {
  const m = EMO.menu; if (!m) return; m.dx += dx; m.dy += dy; const far = Math.hypot(m.dx, m.dy) / 56; if (far > 1) { m.dx /= far; m.dy /= far; }   /* 停在圓裡：往反方向撥一下就換到對面那格 */
  const ax = Math.abs(m.dx), ay = Math.abs(m.dy), slot = Math.max(ax, ay) < 25 ? -1 : ax >= ay ? (m.dx < 0 ? 0 : 1) : (m.dy < 0 ? 2 : 3);
  m.pick = slot >= 0 ? m.w[slot] || null : null; emoMenuDraw();
}
function emoMenuDraw() { const m = EMO.menu; if (!m) return; $('emo-menu').dataset.pick = m.pick ? m.w.indexOf(m.pick) : ''; for (const el of $('emo-menu').querySelectorAll('[data-emo]')) el.classList.toggle('on', el.dataset.emo === m.pick); }
function emoMenuClose(ok) { const m = EMO.menu; if (!m) return; clearTimeout(EMO.menuT); EMO.menu = null; $('emo-menu').hidden = true; if (ok && m.pick) emoDo(m.pick); }
{
  let rolled = 0;
  addEventListener('wheel', (e) => { if (!EMO.menu || EMO.menu.pages < 2 || !e.deltaY) return; e.preventDefault(); e.stopPropagation(); if (performance.now() - rolled < 180) return; rolled = performance.now(); const stay = EMO.menu.stay; emoMenuPage(); if (stay) emoMenuUp();   /* T 已經放開：換頁後照樣 4 秒自己收 */ }, { passive: false, capture: true });
  addEventListener('keydown', (e) => { if (EMO.menu?.stay && [' ', 'b', 'v', 'f', 'sf', 'oh'].includes(VBSettings.key(e))) emoMenuClose(false); }, true);   // 輪盤留著時按了打球的鍵：先收起來
  addEventListener('blur', () => emoMenuClose(false)); document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) emoMenuClose(false); });
  // 沒鎖定滑鼠時直接點（手機在 17-touch.js 接）
  $('emo-menu').addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || !EMO.menu) return; e.preventDefault(); e.stopPropagation(); if (e.button === 2) emoMenuClose(false); else if (b.dataset.emo) { EMO.menu.pick = b.dataset.emo; emoMenuClose(true); } else emoMenuPage(); });
}
function emoDo(k) {
  if (!myWheel().includes(k)) return;
  if (sprayOfWheel(k)) { sprayDo(sprayOfWheel(k)); return; }   // 12-07 噴漆也在 T 輪盤
  if (Object.hasOwn(EMO_KEYS, k)) { emoKeyStart(k); return; }
  const me = vmMe(), now = performance.now();
  if (emoKeyBlocked(me, k)) { toast('發球後到死球前不能用'); return; }   /* 12-23 使用者：所有動作球拋出去就停 */
  if (k === 'taunt') { walk.emote = { k: 'taunt', t0: now, until: now + GES_SEC.taunt * 1000 }; toast('嘲諷！', 1100); if (NET.on) NET.tx.publish('emo', { e: 'taunt', id: me }); return; }
  if (k === 'bonk') { bonkDo(); return; }   // 12-16 巴隊友頭（07-z-bonk.js）
  if (k !== 'hi5' && k !== 'chest' && EMOTES[k]) { if (emoLive() && emoHot(me)) return; const to = k === 'point' ? pointWho(me) : undefined; if (to) pointGo(me, to);   /* 12-30 指隊友：指剛剛舉球給你的人（07-z-chest.js） */ walk.emote = { k: GES_SEC[k] ? k : 'up', hi5: 0, t0: now, until: now + (GES_SEC[k] || 1.1) * 1000, live: emoLive() }; toast(EMOTES[k].name, 1100); if (NET.on) NET.tx.publish('emo', to ? { e: 'em', k, id: me, to } : { e: 'em', k, id: me }); return; }   // WEB-010 解鎖的表情：頭上冒圖示
  if (walk.hold) { toast('手上有球，先發球或放下球才能擊掌', 1400); return; }
  // 旁邊（3.5 m 內）有同隊的人正舉手等擊掌 → 回他；沒有就自己舉手邀請
  //   12-30 撞胸（c＝1）用同一套：有人在等撞胸時，選撞胸或擊掌都算回他（隊友的輪盤可能沒放撞胸）
  const mp = emoPos(me); let sid = me, c = k === 'chest' ? 1 : 0;
  for (const H of EMO.hi5.values()) if (H.stage === 'wait' && (H.c || !c) && H.team === emoTeam(me) && H.by !== me) { const bp = emoPos(H.by); if (bp && mp && emoD(bp, mp) <= EMO.R + 0.3 && !emoNet(bp, mp)) { sid = H.by; c = H.c || 0; break; } }
  emoHi5Join(sid, me, emoTeam(me), c);
  if (NET.on) NET.tx.publish('emo', c ? { e: 'hi5', s: sid, id: me, tm: emoTeam(me), c } : { e: 'hi5', s: sid, id: me, tm: emoTeam(me) });
}
function emoHi5Join(sid, id, team, c = 0) {
  if (VM.on && VM.phase === 'serve' && id === emoServer()) return;   /* 要發球的人不參加 */
  const now = performance.now(); let H = EMO.hi5.get(sid);
  if (H && H.stage !== 'wait') { if (now < H.end + 600 || H.stage !== 'off') return; H = null; }
  if (!H) { H = { sid, by: sid, team, c: c ? 1 : 0, t0: now, members: new Set(), plan: [], stage: 'wait', end: 0, last: now }; EMO.hi5.set(sid, H); if (VM.on && VM.host) emoAiPlan(H); }
  if (H.members.has(id)) return;
  if (id !== sid && !VM.ai.has(id)) { const p = emoPos(id), q = emoPos(sid); if (!p || !q || emoD(p, q) > EMO.R + 0.6 || emoNet(p, q)) return; }   // 離太遠的不算（電腦隊友會自己跑過來）
  if (id !== sid) { const own = EMO.hi5.get(id); if (own && own.stage === 'wait') { emoHi5Off(own, now); EMO.hi5.delete(id); } }   // 自己原本也在等人：改加入別人那一組
  H.members.add(id); H.last = now; const left = H.t0 + EMO.WIN - now;
  if (id === vmMe()) { walk.emote = { k: H.c ? 'cbw' : 'up', t0: now, until: now + left }; toast(H.c ? (id === sid ? '等旁邊的隊友一起撞胸…' : '一起撞胸！') : id === sid ? '舉手等旁邊的隊友按 T 回擊掌…' : '回擊掌！', 1400); return; }
  const a = VM.ai.get(id); if (a) { a.pose = 14; a.swingT = left / 1000 + 0.1; }
  emoBubble(id, H.c ? 'chest' : 'hi5');
  if (id === sid && !a && H.c && emoTeam(vmMe()) === team) { const mp = emoPos(vmMe()), q = emoPos(id); if (!(mp && q && emoNet(mp, q))) toast(`${emoName(id)} 想撞胸：走到他旁邊選撞胸或擊掌`, 1800); }
  else if (id === sid && !a && emoTeam(vmMe()) === team) { const mp = emoPos(vmMe()), q = emoPos(id); if (!(mp && q && emoNet(mp, q))) toast(mp && q && emoD(mp, q) <= EMO.R ? `${emoName(id)} 想擊掌：按住 T 往左回擊掌` : `${emoName(id)} 想擊掌：走到他旁邊按 T`, 1600); }
}
// AI 隊友（主機、伺服器決定）：死球到拋球前，9 m 內（自己半場）的都會跑過來一起擊掌（12-14 使用者「沒有多人擊掌」：以前要剛好站在 2.5 m 內才回，場上大家隔 3 m 以上，幾乎湊不到人）
//   12-23 使用者「撐到拋球」：以前吹哨前 0.3 秒就不行。也拿掉 12-16 的「擊掌中下一球、哨音往後等」（emoHold）：使用者「不會因為要做動作而強制影響發球時間節奏」
function emoHi5Ok() { return !VM.on || VM.phase === 'dead' || VM.phase === 'over' || (VM.phase === 'serve' && !emoTossed()); }
function emoAiPlan(H) {
  if (H.team === 'all' || !emoHi5Ok()) return;
  /* 12-17 正式站錯誤紀錄「VM.team[H.team] is not iterable」（自訂房 4v4）：不在場上的人（隊伍 -1）或舊版沒帶隊伍的擊掌 → 沒有電腦隊友要過來，直接略過 */
  const T = VM.team[H.team]; if (!Array.isArray(T)) return;
  const c = emoPos(H.by); if (!c) return;
  for (const id of T) { if (!VM.ai.has(id) || id === H.by || (VM.phase === 'serve' && id === vmServer())) continue; /* 吹哨後只有旁邊的人回，不要從遠的地方跑來、來不及接發球 */ const p = emoPos(id); if (p && !emoNet(p, c) && emoD(p, c) <= (VM.phase === 'serve' && performance.now() >= VM.whT ? EMO.R : 9) && fxRandom() < 0.92) H.plan.push({ id, at: H.t0 + 60 + fxRandom() * 190 }); }
  if (H.c && H.plan.length > 1) { const d = (q) => emoD(emoPos(q.id), c); H.plan = [H.plan.reduce((m, q) => (d(q) < d(m) ? q : m))]; }   // 撞胸只要一個人過來
}
function emoPos(id) {
  if (id === vmMe()) return new THREE.Vector3(walk.x, 2.1, walk.z);
  // 12-25 使用者「已經貼在 AI 臉上打了也沒成功，但有時候卻又成功」：連線時電腦由伺服器動，這台的 a.x、a.z 停在開場那一點 → 揮拳、擊掌都找錯地方（連線只中 2%）。改看畫面上的人站哪
  const a = VM.ai.get(id); if (a) { if (!VM.host && a.av) return new THREE.Vector3(a.av.g.position.x, 2.1 + a.y, a.av.g.position.z); const [x, z] = vmW(a.x, a.z); return new THREE.Vector3(x, 2.1 + a.y, z); }
  const p2 = NET.peers.get(id); return p2 ? Number.isFinite(p2.x) ? new THREE.Vector3(p2.x, 2.1, p2.z) : new THREE.Vector3(p2.av.g.position.x, 2.1, p2.av.g.position.z) : null;
}
function emoSet(id, k, sec) { const now = performance.now(); if (id === vmMe()) walk.emote = { k, t0: now, until: now + sec * 1000 }; else { const a = VM.ai.get(id); if (a) { a.pose = k === 'slap' ? 15 : 17; a.swingT = sec; } } }
// 12-25 使用者「做炫技的時候明明隔著網子卻會讓人為了打到人而穿過網子」：找人時隔著網子的不算（emoNet），靠過去時也不能跨過網子（emoKeep）
const EMO_NET = 0.35;   // 離網子至少多遠（m，跟電腦球員一樣）
function emoSide(s, x, z) { const dx = s[2] - s[0], dz = s[3] - s[1], L = Math.hypot(dx, dz) || 1; return { d: ((x - s[0]) * dz - (z - s[1]) * dx) / L, t: ((x - s[0]) * dx + (z - s[1]) * dz) / L, L, nx: dz / L, nz: -dx / L }; }   // 離網子這條線多遠（正負＝哪一邊）、在網子的哪一段
const emoSegs = () => (VM.on && VM.c ? [[...toWorldOf(VM.c, 0, -5.5), ...toWorldOf(VM.c, 0, 5.5)]] : solidSegs(false));   // 比賽中只有這一場的排球網（重疊的羽球網網頁會收起來，伺服器沒收，不能算）
function emoNet(p, q, segs = emoSegs()) {   // 兩個點中間有沒有網子
  return segs.some((s) => { const a = emoSide(s, p.x, p.z), b = emoSide(s, q.x, q.z); if (a.d * b.d >= 0) return false; const t = a.t + (b.t - a.t) * a.d / (a.d - b.d); return t > -0.1 && t < a.L + 0.1; });
}
function emoKeep(p, q, pad = EMO_NET) {   // 從 p 走到 q：會跨過網子或太貼網，就停在自己這一邊
  let { x, z } = q;
  for (const s of emoSegs()) {
    const a = emoSide(s, p.x, p.z), b = emoSide(s, x, z), sg = a.d < 0 ? -1 : 1; if (b.d * sg >= pad) continue;
    if (!(b.t > -pad && b.t < b.L + pad) && !emoNet(p, { x, z }, [s])) continue;
    x += b.nx * (sg * pad - b.d); z += b.nz * (sg * pad - b.d);
  }
  return { x, z };
}
// 靠過去、轉向中間（自己和 AI；連線的人在他自己的畫面做，位置會傳過來）。sec＝還有幾秒要到位
function emoMove(id, q, C, sec) {
  if (id === vmMe()) q = emoKeep(walk, q);
  if (id === vmMe()) { const k = Math.min(1, EMO.dt / Math.max(EMO.dt, sec)); walk.x += (q.x - walk.x) * k; walk.z += (q.z - walk.z) * k; let d = Math.atan2(-(C.x - walk.x), -(C.z - walk.z)) - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.yaw += d * Math.min(1, EMO.dt * 14); return; }
  const a = VM.ai.get(id); if (!a) return; a.faceW = { x: C.x, z: C.z }; if (!VM.host) return; emoAiTo(a, q);
  if (sec < 0.4) { const k = Math.min(1, EMO.dt / Math.max(EMO.dt, sec)), g = a.hi5To; a.x += (g.x - a.x) * k; a.z += (g.z - a.z) * k; if (sec <= 0) a.vx = a.vz = 0; }   // 最後 0.4 秒對準站位，拍的時候已經站好
}
function emoAiTo(a, q) { const [ax, az] = vmW(a.x, a.z), k = emoKeep({ x: ax, z: az }, q), [x, z] = vmL(k.x, k.z); a.hi5To = { x, z }; }   // engine/ai.js 照這裡走過去（用跑的，不是拉過去）
// 還有沒有真人隊友在旁邊、還沒回（有就等滿 2.5 秒，沒有就不用乾等）
function emoHi5Humans(H) { const c = emoPos(H.by); for (const p2 of NET.peers.values()) { if (H.members.has(p2.id) || emoTeam(p2.id) !== H.team) continue; const p = emoPos(p2.id); if (c && p && emoD(p, c) <= EMO.R + 0.6 && !emoNet(p, c)) return true; } return false; }
// 人到齊：兩個人面對面；三個人以上圍一圈，每個人的左手拍左邊的人、右手拍右邊的人（每隻手都有對到一個手掌）
function emoHi5Go(H, ids) {
  if (VM.on && VM.phase === 'serve') ids = ids.filter((id) => id !== emoServer());
  const now = performance.now(), ps = ids.map((id) => [id, emoPos(id)]).filter((q) => q[1]), n = ps.length, C = new THREE.Vector3(); if (n < 2) return;
  for (const i of ids) H.members.add(i);
  for (const [, p] of ps) C.add(p); C.divideScalar(n);
  const r = (n === 2 ? EMO.GAP : EMO.RING) / (2 * Math.sin(Math.PI / n)); Object.assign(C, emoKeep(C, C, r + EMO_NET));   // 太靠網：整圈往自己這邊挪，才不會有人站到網子上
  const an = ps.map(([id, p], i) => ({ id, p, t: emoD(p, C) < 1e-3 ? i : Math.atan2(p.z - C.z, p.x - C.x) })).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  let sx = 0, sz = 0; an.forEach((o, i) => { const t = o.t - i * 2 * Math.PI / n; sx += Math.cos(t); sz += Math.sin(t); }); const base = Math.atan2(sz, sx);   // 平均分開站，轉到大家走最少的角度
  H.C = C; H.to = new Map(); H.ring = an.map((o) => o.id); let far = 0;
  an.forEach((o, i) => { const t = base + i * 2 * Math.PI / n, q = { x: C.x + Math.cos(t) * r, z: C.z + Math.sin(t) * r }; H.to.set(o.id, q); far = Math.max(far, emoD(o.p, q)); });
  H.stage = 'gather'; H.t1 = now; H.tS = now + clamp(far / 5 + 0.3, 0.5, 1.0) * 1000;   // 先走到定位站好再拍（12-23 使用者「前搖有點太長」：以前 0.85～1.8 秒，改成小跑過去 0.5～1 秒）
  for (const id of H.ring) emoSet(id, H.c && id === vmMe() ? 'cbw' : 'gather', (H.tS - now) / 1000 + 0.2);
}
function emoAvOf(id) { if (id === vmMe()) return TP.av; const a = VM.ai.get(id); return a ? a.av : NET.peers.get(id)?.av; }
// 兩肩中間現在在哪（身體會前傾，跟腳站的位置差幾公分）→ 碰掌點取兩個人肩膀的正中間，兩邊手臂伸得一樣長
function emoShXZ(av, B, p) {
  let dx = 0, dz = 0; if (B && av.g.visible) { const l = B.upperarm_l.matrixWorld.elements, r = B.upperarm_r.matrixWorld.elements; dx = clamp((l[12] + r[12]) / 2 - p.x, -0.3, 0.3); dz = clamp((l[14] + r[14]) / 2 - p.z, -0.3, 0.3); }
  if (!av) return { sx: p.x, sz: p.z }; const o = av._hi5sh || (av._hi5sh = [dx, dz]); o[0] += (dx - o[0]) * 0.35; o[1] += (dz - o[1]) * 0.35; return { sx: p.x + o[0], sz: p.z + o[1] };
}
// 每一格：算每一對手掌碰在一起的點。兩個人用的是同一點、掌心方向相反 → 畫面上一定貼在一起（照現在畫面上的位置算，連線慢一點也對得到）
function emoHi5Hands(H, now) {
  const ts = (now - H.tS) / 1000, s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const w = s((ts + 0.4) / 0.22) * (1 - s((ts - 0.4) / 0.25)), back = ts < 0 ? 0.1 * s(-ts / 0.12) : 0.12 * s((ts - 0.28) / 0.2);   // 先收回 10 cm，0.12 秒拍上去，貼住 0.28 秒再分開
  const P = H.ring.map((id) => { const av = emoAvOf(id), p = id === vmMe() ? { x: walk.x, z: walk.z } : av ? av.g.position : emoPos(id), B = av && av.real && av.real.B; return p && { id, av, x: p.x, z: p.z, ...emoShXZ(av, B, p), sh: H.sh?.get(id) ?? (B && av.g.visible ? (B.upperarm_l.matrixWorld.elements[13] + B.upperarm_r.matrixWorld.elements[13]) / 2 : 1.4) }; });
  if (P.some((p) => !p)) return; if (!H.sh && ts > -0.4) H.sh = new Map(P.map((p) => [p.id, clamp(p.sh, 1.15, 1.6)]));
  const out = P.map(() => ({ w, back }));
  const touch = (i, hi, j, hj, dx, dz) => {   // i 的 hi 手和 j 的 hj 手碰在一起；dx、dz＝往旁邊挪多少
    const A = P[i], D = P[j], n = new THREE.Vector3(D.x - A.x, 0, D.z - A.z), d = n.length() || 1; n.divideScalar(d);
    // 高度取兩個人肩膀中間再高一點；身高不同時左右挪一下，兩邊手臂伸得一樣長
    const y = (A.sh + D.sh) / 2 + 0.32, va = y - 0.085 - A.sh, vd = y - 0.085 - D.sh, g = Math.max(0.3, Math.hypot(D.sx - A.sx, D.sz - A.sz)), f = clamp((g * g + vd * vd - va * va) / (2 * g * g), 0.35, 0.65);
    const p = new THREE.Vector3(A.sx + (D.sx - A.sx) * f + dx, y, A.sz + (D.sz - A.sz) * f + dz);
    out[i][hi] = { p, n }; out[j][hj] = { p, n: n.clone().negate() };
  };
  if (P.length === 2) { const d = emoD(P[0], P[1]) || 1, lx = (P[1].z - P[0].z) / d * 0.15, lz = -(P[1].x - P[0].x) / d * 0.15; touch(0, 'l', 1, 'r', lx, lz); touch(0, 'r', 1, 'l', -lx, -lz); }
  else P.forEach((p, i) => { const j = (i + 1) % P.length, q = P[j], mx = H.C.x - (p.x + q.x) / 2, mz = H.C.z - (p.z + q.z) / 2, m = Math.hypot(mx, mz) || 1, k = Math.min(0.08, m * 0.3) / m; touch(i, 'l', j, 'r', mx * k, mz * k); });
  H.pts = out.map((o) => o.l.p);
  P.forEach((p, i) => { if (p.av) p.av._hi5 = out[i]; if (p.id === vmMe()) EMO.mine = out[i]; });
}
function emoHi5Off(H, now) {
  H.stage = 'off'; H.end = now;
  for (const id of H.members) { const a = VM.ai.get(id), av = emoAvOf(id); if (a) { a.faceW = null; a.hi5To = null; } if (av) av._hi5 = av._hi5sh = null; }
  if (H.members.has(vmMe())) { EMO.mine = null; if (walk.emote && ['up', 'gather', 'slap', 'cbw'].includes(walk.emote.k) && H.ring) walk.emote = null; }
}
// 輪到發球的人離開擊掌：剩兩個人以上、還沒拍到 → 其他人照樣拍；不然就散
function emoHi5Leave(H, id) {
  if (H.stage === 'off' || !H.members.has(id)) return;
  const now = performance.now(), a = VM.ai.get(id), av = emoAvOf(id), early = H.stage === 'wait' || H.stage === 'gather';
  if (H.by === id || !early || H.members.size < (H.stage === 'wait' ? 2 : 3)) emoHi5Off(H, now);
  H.members.delete(id); if (a) { a.faceW = null; a.hi5To = null; emoAiDrop(a); } if (av) av._hi5 = av._hi5sh = null;
  if (H.stage === 'gather') { if (!H.c) emoHi5Go(H, [...H.members]); else if (H.ring && H.ring.includes(id)) emoHi5Off(H, now); }   // 撞胸就兩個人：走掉一個就散；走掉的是沒輪到的第三個人，那兩個照撞
}
function emoAiDrop(a) { if (VM.host && (a.pose === 14 || a.pose === 15 || a.pose === 17)) { a.pose = 0; a.swingT = 0; } }   // 電腦的手馬上放下來
// 球拋出去：所有動作強制停（自己、電腦、每一組擊掌、巴頭）
function emoStopAll(now) {
  for (const H of EMO.hi5.values()) if (H.stage !== 'off') { emoBusyMark(H.members, now); emoHi5Off(H, now); for (const id of H.members) { const a = VM.ai.get(id); if (a) emoAiDrop(a); } }
  for (const [by, K] of [...BONK.on]) { if (K.live) continue; if (now - K.t0 < K.at + BONK.TAIL) emoBusyMark([by], now); bonkEnd(by); }
  if (walk.emote && !walk.emote.live && emoTeam(vmMe()) !== -1) walk.emote = null;
}
// 剛剛還在做動作的人（越位用：動作把人帶離站位，球一拋被強制停，不能算他站錯）
function emoBusyMark(ids, now = performance.now()) { const M = EMO.busyT || (EMO.busyT = new Map()); for (const id of ids) M.set(id, now); }
function emoBusy(id) {
  const now = performance.now(), e = NET.peers.get(id)?.keyEmote;
  if (id === vmMe() && emoMineOn()) return true;
  if (e && now - e.t0 < emoKeyDuration(e.k) * 1000 + 600) return true;
  for (const H of EMO.hi5.values()) if (H.members.has(id) && (H.stage !== 'off' || now - H.end < 1200)) return true;
  const K = BONK.on.get(id); if (K && now - K.t0 < K.at + BONK.TAIL + 600) return true;   // 伺服器不畫巴頭，記錄會留著 → 看時間
  return now - (EMO.busyT?.get(id) ?? -1e9) < 1200;
}
function emoStep(dt) {
  EMO.dt = dt || 1 / 60;
  const now = performance.now(), tossed = emoTossed();
  if (VM.on && VM.phase === 'serve' && !tossed) { const srv = emoServer(); for (const H of EMO.hi5.values()) emoHi5Leave(H, srv); if (srv !== vmMe()) bonkEnd(srv); }
  if (tossed) emoStopAll(now);
  if (walk.emote?.live && emoActing()) walk.emote = null;   // 回合中：一打球就把手放下來
  if (EMO.later && (!VM.on || VM.phase === 'rally' || VM.phase === 'over' || now - EMO.later.t > 12000)) EMO.later = null;   // 加入的人「去站位」可能比「換發球」早到一點，所以不看是不是發球階段
  if (EMO.later && !emoMineOn()) { const L = EMO.later; EMO.later = null; L.go(); }
  for (const [sid, H] of EMO.hi5) {
    const mine = H.members.has(vmMe()), chest = H.c && typeof chestHands === 'function';
    if (H.stage === 'wait') {
      if (chest) chestHands(H, now);
      for (const p of H.plan) if (!p.done && now >= p.at) { p.done = true; if (!emoHi5Ok() || [...EMO.hi5.values()].some((q) => q !== H && q.stage !== 'off' && q.members.has(p.id))) continue; emoHi5Join(sid, p.id, H.team); if (NET.on) NET.tx.publish('emo', H.c ? { e: 'hi5', s: sid, id: p.id, tm: H.team, c: 1 } : { e: 'hi5', s: sid, id: p.id, tm: H.team }); }
      const c = emoPos(H.by);
      if (c) for (const id of H.members) { const a = VM.ai.get(id), p = a && emoPos(id), d = p ? emoD(p, c) : 0; if (a && id !== H.by && d > 0.01) { a.faceW = { x: c.x, z: c.z }; if (VM.host) emoAiTo(a, d > 1.1 ? { x: c.x + (p.x - c.x) / d, z: c.z + (p.z - c.z) / d } : p); } }
      // 舉手的那個人決定什麼時候拍（連線時通知大家同一組人一起拍）：完全沒人回才等滿 2.5 秒
      //   12-23 使用者「前搖有點太長」：有人回了 0.25 秒內沒有新的人加入就走（以前 0.45）；電腦還在跑過來最多等到 0.6 秒；旁邊還有真人沒回最多等到 1.5 秒（以前都等滿 2.5 秒）
      const lead = H.by === vmMe(), near = () => [...H.members].every((id) => { if (!VM.ai.has(id)) return true; const p = emoPos(id); return p && c && emoD(p, c) < 1.8; });
      if (lead && H.members.size > 1 && now - H.last > 250 && (now - H.t0 > 600 || near()) && (now - H.t0 > 1500 || !emoHi5Humans(H))) { const m = chest ? chestPair(H, [...H.members]) : [...H.members]; if (NET.on) NET.tx.publish('emo', { e: 'hi5go', s: sid, id: sid, m }); emoHi5Go(H, m); continue; }
      if (now < H.t0 + EMO.WIN + (lead ? 0 : 400)) continue;
      if (H.members.size < 2) { if (mine) { walk.emote = null; toast(H.c ? '旁邊沒人一起撞胸' : '旁邊沒人回擊掌', 1500); } emoHi5Off(H, now); continue; }
      { const m = chest ? chestPair(H, [...H.members]) : [...H.members]; if (lead && NET.on) NET.tx.publish('emo', { e: 'hi5go', s: sid, id: sid, m }); emoHi5Go(H, m); }
    } else if (H.stage === 'gather' || H.stage === 'slap') {
      for (const [id, q] of H.to) emoMove(id, q, H.C, (H.tS - 220 - now) / 1000);
      if (chest) chestHands(H, now); else emoHi5Hands(H, now);
      if (H.stage === 'gather' && now >= H.tS) {   // 手掌拍在一起
        H.stage = 'slap'; for (const id of H.ring) emoSet(id, H.c && id === vmMe() ? 'cbw' : 'slap', 0.65);
        if (chest) { chestHit(H); continue; }
        for (const p of H.pts || []) vbBurst(p, '#F2B705', H.ring.length > 2 ? 12 : 14, 2.4);
        sfx('five', H.ring.length, new THREE.Vector3(H.C.x, 1.75, H.C.z));
        if (H.ring.includes(vmMe())) toast(`擊掌 ×${H.ring.length}`, 1500);
      }
      if (H.stage === 'slap' && now > H.tS + 680) emoHi5Off(H, now);
    } else if (now > H.end + 3000) EMO.hi5.delete(sid);
  }
  if (typeof chestTick === 'function') chestTick(); emoHi5Fp(); bonkStep();   // bonkStep 在 emoHi5Fp 之後：第一人稱巴頭的手蓋過去
}
// 第一人稱也看得到自己的手舉起來拍過去（06-interact.js applyPose 的 hi5）
function emoHi5Fp() {
  const on = walk.emote && !walk.emote.keyframes && ['up', 'gather', 'slap'].includes(walk.emote.k) && walk.emote.hi5 !== 0 && !walk.hold && !walk.air && !walk.serve && !walk.jserve && !walk.swing && !tpActive();
  if (on) { pose = 'hi5'; hands.visible = true; EMO.fp = 1; if (EMO.mine) walk.pitch += (0.1 - walk.pitch) * Math.min(1, EMO.dt * 8); }
  else if (EMO.fp) { EMO.fp = 0; if (pose === 'hi5') { pose = 'hold'; hands.visible = !!walk.hold; } }
}
/* Chat labels are independent of name tags, which can be hidden or refreshed. */
const chatBubbles = new Map();
function chatBubble(id, text) {
  if (id !== NET.me && !NET.peers.has(id)) return;
  let bubble = chatBubbles.get(id);
  if (!bubble) {
    const el = document.createElement('div'); el.className = 'room-chat-bubble';
    bubble = { label: new CSS2DObject(el), timer: null }; chatBubbles.set(id, bubble); scene.add(bubble.label);
  }
  bubble.label.element.textContent = text;
  clearTimeout(bubble.timer);
  bubble.timer = setTimeout(() => { scene.remove(bubble.label); bubble.label.element.remove(); chatBubbles.delete(id); }, 4000);
  chatBubbleStep();
}
function chatBubbleStep() {
  for (const [id, bubble] of chatBubbles) {
    const peer = NET.peers.get(id), self = id === NET.me;
    bubble.label.visible = self ? tpActive() : !!peer;
    if (self) bubble.label.position.set(walk.x, 2.5 + (walk.air?.y || 0), walk.z);
    else if (peer) { bubble.label.position.copy(peer.av.g.position); bubble.label.position.y += 2.5; }
  }
}
RoomChat.configure({
  online: () => NET.on,
  enabled: () => !LOBBY_MODE && !GUEST,   // 大廳背景的球館不放聊天；12-24 訪客不能聊天
  available: () => walk.on && !walk.paused && !VBSettings.isOpen,
  inMatch: () => VM.on || !!(window.VBTutorial && ['running', 'success', 'complete'].includes(window.VBTutorial.view().phase)),   /* 12-10 使用者：比賽中完全不顯示（教學中也不顯示）；12-11 練習模式的選單、拋球練習（menu／setup／drill／lessons）不算教學，可以聊天 */
  matchChat: () => NET.on && VM.on,   /* 12-16 自訂房比賽中可以打字（只房間頻道、不冒泡泡）；積分賽只有隊伍頻道（下面 teamOnly） */
  teamOnly: () => /[?&]ranked=1(&|$)/.test(location.search),   /* 12-16 使用者「匹配模式隊友之間可以打字 但沒辦法全頻」：台北只轉給隊友（server/rt/server.mjs rankedTeamChat），這裡再擋一次舊版伺服器 */
  mate: id => { const t = vmTeamOf(NET.me); return t >= 0 ? vmTeamOf(id) === t : true; },
  team: (op, arg) => teamApi(op, arg),
  mount: () => $('walk-ui'),
  identity: () => ({ id: NET.me, n: NET.name }),
  publish: data => NET.tx.publish('chat', data),
  notice: text => toast(text),
  hold: () => {
    walk.keys.clear(); fly.keys.clear(); walk.target = null; walk.vel = [0, 0]; walk.crouch = false;
    walk.joy.x = walk.joy.y = 0; targetMark.visible = false;
    setMenuClose(false); emoMenuClose(false); unlockMouse();
  },
  release: () => { walk.keys.clear(); updateLockHint(); },
  bubble: chatBubble
});
function emoBubble(id, k) {   /* k＝炫技代號；both＝兩個人同時碰到球 */
  const a = VM.ai.get(id), p2 = NET.peers.get(id), el = (a && a.tag && a.tag.element) || (p2 && p2.tag && p2.tag.element); if (!el) return;
  let b = el.querySelector('.emo-b'); if (!b) { b = document.createElement('span'); b.className = 'emo-b'; el.prepend(b); }
  b.innerHTML = k === 'both' ? uiIcon('both') : emoIcon(k); clearTimeout(b._t); b._t = setTimeout(() => b.remove(), 2200);
}
// 擊掌的連線訊息：網頁和台北伺服器（電腦隊友由它控制）都要跑
function emoHi5Net(d, from) {
  if (from && d.id !== from && !VM.ai.has(d.id)) return;
  if (d.e === 'hi5') {
    emoHi5Join(d.s || d.id, d.id, d.tm, d.c === 1 ? 1 : 0);
    const me = vmMe(), own = EMO.hi5.get(me), H2 = EMO.hi5.get(d.id);   // 兩個人幾乎同時舉手：代號小的當發起人，另一個自動加入
    if (d.s === d.id && d.id < me && own && own.stage === 'wait' && H2 && H2.stage === 'wait' && H2.team === own.team && H2.c === own.c && ![...own.members].some((id) => id !== me && !VM.ai.has(id))) { emoHi5Join(d.id, me, own.team, own.c); if (H2.members.has(me)) NET.tx.publish('emo', own.c ? { e: 'hi5', s: d.id, id: me, tm: own.team, c: 1 } : { e: 'hi5', s: d.id, id: me, tm: own.team }); }
    return;
  }
  const H = EMO.hi5.get(d.s); if (!H || H.stage !== 'wait' || d.id !== H.by || !Array.isArray(d.m)) return;
  emoHi5Go(H, [...new Set(d.m)].filter((id) => typeof id === 'string' && emoTeam(id) === H.team && emoPos(id)).slice(0, 12));
}
function emoOnNet(d, from) {
  if (d.e === 'bonk') { bonkNet(d, from); return; }   // 12-16 巴頭（07-z-bonk.js）
  if (d.e === 'em' && Object.hasOwn(EMO_KEYS, d.k)) { emoKeyReceive({ ...d, id: from || d.id }); return; }
  if (d.e === 'taunt') { emoBubble(d.id, 'taunt'); if (VM.on && emoTeam(d.id) >= 0 && emoTeam(d.id) !== emoTeam(vmMe())) toast(`${emoName(d.id)} 在嘲諷你們`, 1400); }
  else if (d.e === 'em' && EMOTES[d.k]) { emoBubble(d.id, d.k); if (d.k === 'point') pointGo(from || d.id, d.to); }   // WEB-010
}
const GES_SEC = { thumb: 1.1, clap: 1.1, wall: 1.7, taunt: 2, nono: 1.5, shh: 1.5, dust: 1.5, point: 1.3, sorry: 1.6, chest: 1.3 };   // 有自己手勢的表情做幾秒（手在 js/avatar-real.js gesOnHand；大廳 js/lobby-court.js 也用這份）
function emoPose(k, t) {
  if (k === 'slap') return AVP.hi5Hit;
  if (k === 'gather') return AVP.hi5Two;
  if (k === 'cbw') return AVP.chest;   // 撞胸（比賽裡）：手和跳由 07-z-chest.js 算
  if (GES_SEC[k]) return { ...AVP[k], ges: k, gt: t };
  return AVP.hi5Up;
}
// 蹲著舉球（12-25 使用者「第三人稱看是沒有蹲下舉球的」）：蹲多低 0～1 跟著姿勢一起送（舉球時借用接球角度的 rt 欄位，伺服器不用改）、錄進重播第 10 欄
const SET_CODE = new Set([2, 20, 22, 23]);
function setLowK() { return walk.air || walk.dive || walk.down > 0 ? 0 : clamp((walk.low || 0) / 0.45, 0, 1); }
function avSetLow(P, k, push) { k = clamp(k || 0, 0, 1) * (push ? 0.75 : 1); const C = AVP.crouch; return k < 0.02 ? P : { ...avMix(P, { ...P, hip: C.hip, kn: C.kn, hab: C.hab, sp: P.sp + 0.25, gait: C.gait }, k), low: k }; }   /* 腿蹲低、背稍微前傾，手照舊；推出去時腿往上送 */
const avSetPose = (code, t, low) => { const P = avPoseOf(code, t); return P && low > 0 && SET_CODE.has(code) ? avSetLow(P, low, P === AVP.setPush || P === AVP.setBack) : P; };
function myPoseCode() { if (walk.emote?.keyframes) return 0; if (walk.dive || walk.down > 0) { if (walk.diveFish === 'slip') return 24; /* 道具模式踩到香蕉：往後摔 */ const sn = Math.sin(walk.diveDir || 0); return walk.diveFish ? 10 : sn < 0 ? 11 : 12; } if (walk.emote && performance.now() < walk.emote.until) return { taunt: 16, slap: 15, gather: 17, thumb: 31, clap: 32, wall: 33, nono: 34, shh: 35, dust: 36, point: 37, sorry: 38, cbw: 39 }[walk.emote.k] || 14; if (window.__rkOn) { const P = RK.P[RK.my]; return P.swing ? (P.swing.over ? 7 : 8) : 6; } if (walk.air && walk.air.block) return 9; if (walk.spike) return walk.spike.hit ? 4 : walk.air ? 5 : 1; if (walk.serve) return walk.serve.hit ? 4 : 1; if (walk.swing) return walk.swing.done ? 4 : walk.air ? (walk.air.plain ? 30 : 5) : 4; if (walk.jserve && walk.jserve.free && !walk.jserve.hit && !walk.air && !walk.jumpPrep && walk.jserve.t < (walk.jserve.auto ? walk.jserve.auto.toss : JS_REL + 0.4)) return walk.jserve.spin ? 27 : 28; /* 拋球中：別人也看得到手勢 */   /* A3：真的碰到球才送扣球動作（以前一按就送，提早按的話別人先看到揮完的手） */ if (walk.ohQ) return 2; if (walk.air && !vbAirSet()) return walk.air.swung && !walk.charge ? 4 : walk.air.plain ? (walk.charge ? 30 : 29) : 5; /* 空中舉球（跳舉）：照舉球的手送 */ if (walk.flash > 0 && pose === 'setBackOut') return 23; if (walk.setAim || walk.setQ?.manual) return walk.setAim?.back || walk.setQ?.manual?.back ? 22 : 20; if (walk.setQ) return 2; if (walk.recv) return walk.crouch ? 3 : 19; if (skill.mode === 'set' || pose === 'setPush') return 2; if (skill.mode === 'bump' || pose === 'bumpHit') return walk.crouch ? 3 : 19; return walk.hold ? 1 : vbApproachK() > 0.4 ? 13 : walk.crouch && !walk.air ? 18 : 0; }
// WEB-018 network correction only.
function netSmoothBall(b, dt, courts) {
  const p = b.m.position, before = p.clone();
  const dx = p.x - walk.x, dz = p.z - walk.z;
  const speed2 = b.v.x * b.v.x + b.v.z * b.v.z;
  const ahead = clamp(-(dx * b.v.x + dz * b.v.z) / Math.max(speed2, 0.001), 0, 0.4 * VB.ts);
  const coming = dx * b.v.x + dz * b.v.z < 0 || speed2 < 1;   /* WEB-023：球往我這邊來（或幾乎不動）才算近身；隊友在旁邊把球打走時照樣柔和修正，不會瞬移 */
  const near = (Math.hypot(dx, dz) <= 3 && coming) || Math.hypot(dx + b.v.x * ahead, dz + b.v.z * ahead) <= 3;
  const age = b.errTime || 0, next = Math.min(0.25, age + dt);
  const remaining = t => 1 - 3 * (t / 0.25) ** 2 + 2 * (t / 0.25) ** 3;
  const k = near ? Math.min(1, dt * 10) : 1 - remaining(next) / Math.max(1e-9, remaining(age));
  b.errTime = near ? 0 : next;
  p.addScaledVector(b.err, k); b.err.multiplyScalar(1 - k);
  for (const c of courts) {
    if (b.room && !NET.ownBall) continue; /* 遠端路線以 n 事件確認碰網，不以顯示修正線段判斷。 */
    const [a0, z0] = toLocalOf(c, before.x, before.z), [a1, z1] = toLocalOf(c, p.x, p.z);
    if (a0 * a1 >= 0) continue;
    const f = a0 / (a0 - a1), y = before.y + (p.y - before.y) * f, z = z0 + (z1 - z0) * f;
    if (Math.abs(z) < 5.3 && y < NETS[state.net].h + BALL_R) { p.add(b.err); b.err = null; break; }
  }
  if (b.err && b.err.lengthSq() < 1e-5) b.err = null;
}
/* 12-14 使用者：「多真人還是會卡、會順移」→ tests/verify-peer-smooth.cjs 量出三個原因（網路好也有）：
     1. 起跳那一刻要把「畫面慢半拍」的約 1 m 在 0.1 秒內補完 → 每秒衝 10 m 以上。現在分攤到跳到最高點之前（netJumpAnchor 的 left）
     2. 站著時 0.3 秒才送一次，播放緩衝照這個間隔加長到 0.4 秒，一起跑就落後一大截。現在只看「在動的時候」真正需要多少緩衝（netNeed）
     3. 資料晚到：人停住，到了再每秒 8 m 追 → 現在照他原本的速度繼續跑（慢慢收），新資料到了差多少就記在 ex／ez，用走路的速度慢慢修掉
   只改收的一方，訊息不變 */
function netPeerSnapshot(p2, d, now) {
  const stamp = Number.isFinite(d.tm) ? d.tm * 1000 : null;
  /* 12-11 使用者：手機閃退連回來，接球一直被判失誤 → 紀錄：伺服器記的他離球 6～9 m（他畫面上球在手上）。
     tm 是對方網頁開了幾秒：重新整理會從 0 算、手機切背景時鐘會停 → 新位置全被當成「比上一筆舊」丟掉，位置一直卡在斷線前。
     晚超過 3 秒＝對方換了一頁或時鐘停過：重新對時，不是封包順序亂 */
  if (stamp != null && p2.netStamp != null && p2.netOffset != null && now - (stamp + p2.netOffset) > 3000) { p2.netStamp = null; p2.netOffset = null; p2.netNeed = null; p2.netLate = null; p2.keyStateAfter = null; p2.buf = []; }
  if (p2.keyStateAfter != null && (stamp == null ? now : stamp + (p2.netOffset ?? now - stamp)) < p2.keyStateAfter) return false;
  p2.keyStateAfter = null;
  if (stamp != null && p2.netStamp != null && stamp <= p2.netStamp) return false;
  const hadState = !!p2.last, buf = p2.buf || (p2.buf = []);
  if (stamp != null && p2.netOffset == null) p2.netOffset = now - stamp;
  /* 12-06 使用者：看朋友會瞬移、朋友看我不會＝對方上傳忽快忽慢（無線網路、手機），偶爾晚到 100 ms 以上，緩衝見底只能停住再追。
     比預期早到就把基準往前移 */
  let late = 0;
  if (stamp != null) {
    late = now - (stamp + p2.netOffset);
    /* 對時基準移動：已經收到的位置、播放時間一起移，畫面上的人不動（以前只移新的 → 前後幾筆擠在一起播完，人衝一下）；
       最近 60 筆都晚到＝對方時鐘比較慢或換了路線，把基準往後移（以前打越久積越多，落後越多） */
    const L = p2.netLate || (p2.netLate = []); let mv = late < 0 ? late : 0; L.push(late);
    if (!mv && L.length >= 60) { const lo = Math.min(...L); if (lo > 4) mv = lo; else L.length = 0; }
    if (mv) { late -= mv; p2.netOffset += mv; for (const q of buf) q.t += mv; if (p2.netTime != null) p2.netTime += mv; if (p2.jump && p2.jump.from != null) p2.jump.from += mv; if (p2.dvR) p2.dvR.t0 += mv; if (p2.netNeed) p2.netNeed = p2.netNeed.map((v) => Math.max(0, v - mv)); if (mv > 0) L.length = 0; else for (let i = 0; i < L.length; i++) L[i] -= mv; }
  }
  const t = Math.max((buf[buf.length - 1]?.t ?? -Infinity) + 0.001, stamp == null ? now : stamp + p2.netOffset);
  if (stamp != null) p2.netStamp = stamp;
  const row = { t, x: d.x, z: d.z, y: d.y || 0, yaw: d.yaw, vx: d.vx || 0, vz: d.vz || 0 };
  const prev = buf[buf.length - 1], before = p2.netTime != null && prev ? netPeerSample(buf, p2.netTime) : null;
  if (prev && stamp != null && t - prev.t < 450 && Math.hypot(row.x - prev.x, row.z - prev.z) > 0.03) {   /* 他在動：要留多少緩衝，這筆才趕得上（晚到多少＋離上一筆多久），記最近 40 筆 */
    const N = p2.netNeed || (p2.netNeed = []); N.push(late + t - prev.t); if (N.length > 40) N.shift();
    if (N.length >= 4) p2.netWant = N.slice().sort((a, b) => a - b)[Math.floor((N.length - 1) * 0.9)];
  }
  buf.push(p2.netLanded && p2.land && row.y > 0 ? { ...row, x: p2.land[0], z: p2.land[1], vx: 0, vz: 0 } : row);   /* 畫面上已經落地，才收到他還在空中時送的位置：比較舊，不要把人往後拉 */
  while (buf.length > 2 && (buf[1].t < t - 1000 || buf.length > 30)) buf.shift();
  p2.last = { ...row, t: now };
  if (before && !p2.jump) {   /* 這筆讓「現在該畫在哪」變了多少（剛剛是推算的、或他被移到別的地方）：記成差距，慢慢修，不跳過去 */
    const L = buf[buf.length - 1], hop = Math.hypot(L.x - prev.x, L.z - prev.z) > Math.max(0.6, (L.t - prev.t) * 0.012);   // 這一筆裡就移動了每秒 12 m 以上＝換位置，不是跑過去的
    if (hop) buf.splice(0, buf.length, { ...L, t: Math.min(L.t - 0.001, p2.netTime), vx: 0, vz: 0 }, L);
    const after = netPeerSample(buf, p2.netTime); p2.netEx = (p2.netEx || 0) + before.x - after.x; p2.netEz = (p2.netEz || 0) + before.z - after.z;
  }
  if (d.jp && d.jp.s !== p2.jpS && d.jp.y0 != null && p2.jump && p2.jump.vy != null) {   // 對方放開空白鍵提早落下：從他現在的高度接著算
    p2.jpS = d.jp.s; const L = p2.jump.sv != null ? clamp((late - p2.jump.sv) / 1000, 0, 0.35) : Math.min(0.35, netLat(p2.id) + late / 1000), g = d.jp.g || JUMP_G;
    Object.assign(p2.jump, { g, vy: d.jp.vy - g * L, y: d.jp.y0 + d.jp.vy * L - 0.5 * g * L * L });
  }
  if (d.jp && d.jp.s !== p2.jpS) {
    const first = p2.jpS == null; p2.jpS = d.jp.s;
    if (!first || hadState || row.y > 0) {
      const sv = p2.tossP && !p2.tossP.end && !VM.host ? p2.tossP.lag : null;   /* 12-29 發球的跳躍：照消息到的時間跳，不往前補延遲——跟拋球、揮手、真的球同一個時間（13-match-6v6.js peerTossTime） */
      const L = sv != null ? clamp((late - sv) / 1000, 0, 0.35) : Math.min(0.35, netLat(p2.id) + late / 1000), g = d.jp.g || JUMP_G;   /* 這筆晚到多少也要算：不然畫面上比本人晚落地 */
      p2.jump = d.jp.vy ? { g, vy: d.jp.vy - g * L, y: d.jp.vy * L - 0.5 * g * L * L } : { h: d.jp.h, T: d.jp.T, t: L };
      if (sv != null) p2.jump.sv = sv;
      p2.netLanded = false; netJumpAnchor(p2, row, late, true);
    }
  } else if (p2.jump) netJumpAnchor(p2, row, late, false);
  if (!p2.jump && row.y === 0) p2.netLanded = false;
  return true;
}
const NET_SM = { lo: 80, hi: 260, pad: 10, tau: 0.22, fix: 3, snap: 3 };   // 緩衝下限／上限（ms）、多留、往前推算多久收完（秒）、修差距最快每秒幾 m、差多少就直接到位
function netPeerSample(buf, time) {   // 某個時間點他在哪；超過最新一筆就照最後的速度往前推，慢慢收住
  let l = buf[0], r = l, i = 0;
  for (let q = 0; q < buf.length; q++) { const row = buf[q]; if (row.t <= time) { l = row; i = q; } r = row; if (row.t >= time) break; }
  if (r.t > l.t) {
    const f = clamp((time - l.t) / (r.t - l.t), 0, 1);
    return { x: l.x + (r.x - l.x) * f, z: l.z + (r.z - l.z) * f, yaw: l.yaw + Math.atan2(Math.sin(r.yaw - l.yaw), Math.cos(r.yaw - l.yaw)) * f, starve: 0 };
  }
  let x = l.x, z = l.z, starve = 0;
  if (time > l.t) {
    const p = buf[i - 1], gap = p ? l.t - p.t : 0; let vx = l.vx, vz = l.vz;
    if (gap > 20 && gap < 200) { vx = (l.x - p.x) * 1000 / gap; vz = (l.z - p.z) * 1000 / gap; }   // 送來的速度是平滑過的（停下來還會剩一截）：有前一筆就用實際走的距離算
    const sp = Math.hypot(vx, vz), k = Math.min(1, 7 / Math.max(sp, 0.001)) * NET_SM.tau * (1 - Math.exp(-(time - l.t) / 1000 / NET_SM.tau));
    x += vx * k; z += vz * k; starve = sp > 0.3 ? 1 : 0;
  }
  return { x, z, yaw: l.yaw, starve };
}
/* 12-14 使用者：「有人反應會順移」「第三人稱看別人扣球都沒有打到球、離很遠」→ 以前真人一起跳就瞬間拉到起跳點、整段空中釘在那裡，
     落地才拉回去；可是他本人空中還往前飛（助跑扣球每秒 1.5～3 m）→ 擊球那一刻畫面上的人離球 1～1.8 m，落地再瞬移一次。
   現在空中照「現在時間」跟著他飛：起跳先用助跑速度的 0.35 倍估（vbJump 的空中速度），之後每收到一筆位置就照實際速度重算；
   畫面上原本的位置和新位置的差距（e）很快淡掉，不瞬移。只改收的一方，訊息不變 */
function netJumpAnchor(p2, row, late, start) {
  const j = p2.jump, age = j.sv != null ? clamp((late - j.sv) / 1000, 0, 0.35) : Math.min(0.35, netLat(p2.id) + late / 1000);
  let vx = row.vx * 0.35, vz = row.vz * 0.35;
  if (!start) {
    const from = p2.buf.find((q) => q.t >= j.from && q.t >= row.t - 170);
    if (from && row.t - from.t > 40) { const s = 1000 / (row.t - from.t); vx = clamp((row.x - from.x) * s, -6, 6); vz = clamp((row.z - from.z) * s, -6, 6); } else { vx = j.vx; vz = j.vz; }
  } else j.from = row.t;
  if (start) j.left = j.vy > 0 ? clamp(j.vy / j.g * 0.85, 0.16, 0.45) : 0.2;   /* 差距在跳到最高點（擊球）之前平均補完：看起來像助跑的衝勁接著往前，不是瞬間衝過去 */
  Object.assign(j, { x: row.x, z: row.z, vx, vz, age });
  j.ex = (p2.x ?? row.x) - (row.x + vx * age); j.ez = (p2.z ?? row.z) - (row.z + vz * age);
  if (p2.seen == null || Math.hypot(j.ex, j.ez) > 3) j.ex = j.ez = 0;   // 差太多（斷線回來）：直接到位
}
/* 12-27 使用者「為什麼魚躍碰到球…感覺都是用別的部位碰到」：連線看別人撲救，球畫在「現在」、人畫在 0.1～0.3 秒前
     → 他真的碰到球那一刻，畫面上的人還在 1 公尺後面，只能靠把身體硬拖過去。
   撲救的路線是固定的（vbDive：0.45 秒、速度照離落點多遠；05-walk.js：後段減速、落地滑或滾）→ 照他最新送來的位置，把還在路上的這段時間也走完，
   人就跟球同一個時間；差的那一段在碰到球之前平均補完。只改收的一方、只改畫面，訊息不變；裁判那台（VM.host）照舊 */
const DV_LAG = 0.03;   // 撲出去到第一筆送出來，平均隔多久（秒）
function netDiveD(t, fish) {   // 撲出去 t 秒總共走多遠（以撲的速度為 1）
  const a = Math.min(t, 0.27), w = clamp((t - 0.27) / 0.18, 0, 1), c = fish ? 0.4 : 0.45; let d = a + 0.18 * (w - (c * w * w) / 2);
  if (fish) { const u = clamp((t - 0.45) / 0.22, 0, 1); d += 0.132 * (u - u ** 2.5 / 2.5); } else { const u = clamp((t - 0.45) / 0.6, 0, 1); d += 0.15 * (1 - (1 - u) ** 2.2); }
  return d;
}
function netDiveAt(p2, S, dt, now) {   // 回傳 [x, z]，沒在撲＝null
  const on = p2.pose >= 10 && p2.pose <= 12 && !VM.host && !p2.jump, L = p2.buf[p2.buf.length - 1]; let D = p2.dvR;   // dvR＝撲救路線（dv 已經是「他用什麼裝置」，別用同一個名字）
  if (!on) { if (D) { p2.dvR = null; p2.av._dvN = null; p2.netEx = p2.x - S.x; p2.netEz = p2.z - S.z; } return null; }   // 站起來了：從畫面上的位置接著走
  const fish = p2.pose === 10, ago = (now - L.t) / 1000 + netLat(p2.id);
  if (!D) {
    if (ago > 0.6 || p2.seen == null) return null;
    let vx = -Math.sin(L.yaw), vz = -Math.cos(L.yaw), sp = 5, b = VM.on && VM.ball;   // 魚躍：送來的朝向就是撲的方向
    const pr = b && b.m && !b.rest ? vbPredict(b.m.position, b.v, 0.3, b) : null, dx = pr ? pr.x - L.x : 0, dz = pr ? pr.z - L.z : 0, d = Math.hypot(dx, dz);
    if (!fish) { const k = p2.pose === 11 ? -1 : 1; [vx, vz] = [vz * k, -vx * k]; }
    if (pr && d > 0.05 && d < 5 && (dx * vx + dz * vz) / d > (fish ? 0.8 : 0)) { sp = clamp(d / 0.4, 3.5, 7.5); vx = dx / d; vz = dz / d; }   // 跟 vbDive 一樣：往球的落點撲
    D = p2.dvR = { t0: L.t, x0: L.x, z0: L.z, vx: vx * sp, vz: vz * sp, ph: DV_LAG + ago, ex: 0, ez: 0, left: clamp(0.34 - DV_LAG - ago, 0.1, 0.28) };
  } else D.ph += dt;
  const at = DV_LAG + (L.t - D.t0) / 1000, goal = Math.min(at + ago, at + 0.4); D.ph += (goal - D.ph) * Math.min(1, dt * 8);
  if (L.t !== D.rt) {   // 新的一筆：照實際走的重算速度，跟畫面的差距記下來慢慢補
    const w = netDiveD(at, fish) - netDiveD(DV_LAG, fish); if (w > 0.05 && at < 0.5) { const vx = (L.x - D.x0) / w, vz = (L.z - D.z0) / w, v = Math.hypot(vx, vz), m = Math.min(1, 8 / Math.max(v, 1e-3)); D.vx = vx * m; D.vz = vz * m; }
    const f = netDiveD(D.ph, fish) - netDiveD(at, fish); D.rt = L.t; D.at = at; D.x = L.x; D.z = L.z;
    D.ex = p2.x - (L.x + D.vx * f); D.ez = p2.z - (L.z + D.vz * f); if (Math.hypot(D.ex, D.ez) > 3) D.ex = D.ez = 0;
  }
  const f = netDiveD(D.ph, fish) - netDiveD(D.at, fish), e = Math.hypot(D.ex, D.ez), k = e < 1e-4 ? 0 : 1 - Math.min(dt / Math.max(0.09, D.left), 6 * dt / e, 1); D.left -= dt; D.ex *= k; D.ez *= k;   // 平均補完，但最多每秒多 6 m（網路慢、差很多時不要一下衝過去；剩的由身體前伸補）
  { const o = netDiveD(D.at, fish), a = Math.min(D.ph, 0.27), w = clamp((D.ph - 0.27) / 0.18, 0, 1), q = a + 0.18 * (w - 0.425 * w * w) - o, n = p2.av._dvN || (p2.av._dvN = {}); n.ph = D.ph; n.vx = D.vx; n.vz = D.vz; n.cx = D.x + D.vx * q - Math.sin(L.yaw) * 0.55; n.cz = D.z + D.vz * q - Math.cos(L.yaw) * 0.55; }   // 他本人碰球的手在哪（vbRecvZone）
  return [D.x + D.vx * f + D.ex, D.z + D.vz * f + D.ez];
}
function netPeerPlayback(p2, dt, now) {
  if (p2.keyEmote) return emoKeyPeer(p2, now);
  if (typeof RH !== 'undefined' && RH.on) { const px = Number.isFinite(p2.x) ? p2.x : p2.av.g.position.x, pz = Number.isFinite(p2.z) ? p2.z : p2.av.g.position.z, o = rhXZ(p2.id, px, pz, dt); if (o) return [o[0], o[1], Math.atan2(o[2].x - o[0], o[2].z - o[1]) - Math.PI, 0]; }   // 12-18 結算：圍圈的位置、面向中間（07-z-result-hi5.js）
  const buf = p2.buf, latest = buf[buf.length - 1], ms = dt * 1000, fast = typeof netFast === 'function' && netFast();
  /* 播放時間：比現在晚一點點（netDelay），讓下一筆來得及到；要調整時放慢／加快一點點播，不停格也不跳 */
  p2.netDelay = clamp((p2.netWant ?? (fast ? 90 : 220)) + NET_SM.pad, fast ? NET_SM.lo : 120, fast ? NET_SM.hi : 400);
  const goal = now - p2.netDelay, run = p2.netTime == null ? goal : p2.netTime + ms;
  const time = p2.netTime == null || Math.abs(goal - run) > 900 ? Math.max(goal, p2.netTime ?? -Infinity) : run + clamp(goal - run, -0.25 * ms, 0.2 * ms); p2.netTime = time;
  const S = netPeerSample(buf, time); let { x, z, yaw } = S;
  if (S.starve && typeof NETSTAT === 'object') NETSTAT.starve++;   /* 連線量測：在動的人緩衝裡沒有新資料，只能往前推算；站著不動的人本來就送得少，不算 */
  { const e = Math.hypot(p2.netEx || 0, p2.netEz || 0);   // 差距：越大修越快，最快每秒 NET_SM.fix；真的差太多（斷線回來、換位置）直接到位
    const k = e < 1e-4 || e > NET_SM.snap || p2.seen == null ? 0 : Math.max(Math.exp(-dt * 6), 1 - NET_SM.fix * dt / e);
    p2.netEx = (p2.netEx || 0) * k; p2.netEz = (p2.netEz || 0) * k; x += p2.netEx; z += p2.netEz; }
  const k = p2.seen == null || Math.hypot(x - p2.x, z - p2.z) > NET_SM.snap ? 1 : 1 - Math.exp(-dt * 30);   // 轉彎的角磨圓一點
  x = p2.x + (x - p2.x) * k; z = p2.z + (z - p2.z) * k;
  yaw = p2.yaw + Math.atan2(Math.sin(yaw - p2.yaw), Math.cos(yaw - p2.yaw)) * (k === 1 ? 1 : 1 - Math.exp(-dt * 18));
  p2.seen = true;
  let y = p2.netLanded ? 0 : p2.last.y;
  { const D = p2.pose >= 10 || p2.dvR ? netDiveAt(p2, S, dt, now) : null; if (D) { x = D[0]; z = D[1]; } }
  const j = p2.jump;
  if (j) {
    j.age = Math.min(j.age + dt, 0.5);   /* 沒收到新位置最多往前推 0.5 秒 */
    const kp = Math.max(0, 1 - dt / Math.max(0.1, j.left)); j.left -= dt; j.ex *= kp; j.ez *= kp;   /* 差距照剩下的時間平均補 */
    x = j.x + j.vx * j.age + j.ex; z = j.z + j.vz * j.age + j.ez;
    if (j.vy != null) { j.y += j.vy * dt - 0.5 * j.g * dt * dt; j.vy -= j.g * dt; y = Math.max(0, j.y); }
    else { j.t += dt; y = j.h * Math.sin(Math.PI * Math.min(1, j.t / j.T)); }
    if ((j.vy != null && j.y <= 0 && j.vy < 0) || (j.vy == null && j.t >= j.T)) {
      y = 0; p2.jump = null; p2.netLanded = true; p2.land = [x, z];
      const at = latest.y > 0 ? [x, z] : [latest.x, latest.z]; p2.netEx = x - at[0]; p2.netEz = z - at[1];   /* 他已經落地跑開了：差的那一段慢慢修 */
      p2.netTime = Math.max(p2.netTime, latest.t); p2.buf = [{ ...latest, x: at[0], z: at[1], vx: 0, vz: 0 }];   /* 從畫面上落地的地方接著走，不拉回 */
    }
  }
  return [x, z, yaw, y];
}
// Match protocol 2: only the host advances the accepted touch sequence.
function vmWireInit(host, data = VM.startData) {
  const session = host ? `${NET.me}:${Date.now()}:${gameRandom().toString(36).slice(2)}` : data.session;
  VM.wire = { session, order: host ? new VBMatchSync.Authority(session) : new VBMatchSync.Receiver(session), frame: 0, sent: -Infinity, dirty: true, history: [], seen: new Map(), offset: null, pending: null, event: null, eventSeen: '', serial: Math.floor(Math.random() * 1e6) * 1000 /* 12-11：閃退重開的網頁從 1 重算會撞到伺服器記著的舊編號（拿到舊的結果、新的擊球沒算）→ 每頁從隨機大數開始 */ };
  if (host) Object.assign(data, { wire: 2, session });
  NET.ownBall = host; NET.hitBy = host ? NET.me : VM.hostId;
}
/* 12-06：轉速每一軸最多 190（收的一方超過 200 會把整格丟掉，落地後滾動轉速＝球速÷半徑，重扣會超過；舊版網頁也照 200 檢查） */
function vmWireSpin(w) { if (!w) return undefined; const m = Math.max(Math.abs(w.x), Math.abs(w.y), Math.abs(w.z)); const k = m > 190 ? 190 / m : 1; return [w.x * k, w.y * k, w.z * k]; }
function vmWireBall(b) {
  return { p: b.m.position.toArray(), v: b.v.toArray(), q: b.m.quaternion.toArray(), s: vmWireSpin(b.spinW), a: b.acc?.toArray(), f: b.float ? [b.float.t, b.float.w, b.float.ph, b.float.a] : undefined, floor: b.floorHit?.slice(), sf: b.setFault, j: b.jump0, hh: b.hh ?? undefined };   /* hh：扣球手的高度（12-17 排行榜打點，11-volley-control vbHandH） */
}
function vmWireApply(b, data) {
  b.m.position.set(...data.p); b.v.set(...data.v); b.m.quaternion.set(...(data.q || [0, 0, 0, 1]));
  b.spinW = data.s ? new THREE.Vector3(...data.s) : null; b.acc = data.a ? new THREE.Vector3(...data.a) : null;
  b.float = data.f ? { t: data.f[0], w: data.f[1], ph: data.f[2], a: data.f[3] } : null;
  b.floorHit = data.floor || null; b.floorReport = !!data.floor; b.floorT = performance.now();
  b.err = null; b.snap = null; b.waitFloor = null; b.floorEv = false; b.rest = 0; b.wireLocal = false; if (!data.floor) { b.floorHeld = null; b.floorEase = null; }   /* 新的球路來了：切回照主機的球 */
  b.jump0 = data.j || null; b.setFault = data.sf || null; b.room = true;
}
function vmWireGetBall() {
  let b = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find(q => q.room && !q.langzi);
  if (!b) { const m = newBallMesh(); b = { m, v: new THREE.Vector3(), rest: 0, room: true }; m.userData.ball = b; ballsGroup.add(m); balls.push(b); }
  VM.ball = b; return b;
}
function vmWireHit(b, kind, quality) {
  const w = VM.wire;
  if (VM.netPaused) { if (kind === 'serve' && !VM.host) w.mySrv = b; return; }   /* 發球沒送出去：記著，伺服器畫面沒球時把球還給發球的人（vmSrvLost） */
  if (vmTeamOf(vmMe()) < 0 && !VM.host) return;
  if (!['serve', 'bump', 'set', 'spike', 'hit', 'tip', 'block'].includes(kind)) return;
  b.room = true; b.floorHit = null; b.floorReport = null; b.waitFloor = null; b.err = null;
  const data = vmWireBall(b);
  if (walk.air?.x0 != null) data.j = [walk.air.x0, walk.air.z0];
  if (VM.host) {
    w.order.seq++; NET.hitN = w.order.seq; NET.ownBall = true; NET.hitBy = NET.me;
    w.event = { seq: w.order.seq, actor: vmMe(), kind, quality, p: data.p }; w.dirty = true;
  } else {
    // Predict the local action immediately, but never claim authority over its result.
    if (kind === 'serve') w.mySrv = b;
    if (w.pending) return;
    const now = performance.now(), request = { session: w.session, round: w.order.round, base: w.order.seq, id: ++w.serial, at: now + (w.offset || 0), kind, quality, ball: data, ...(kind === 'set' && b.setTo ? { to: b.setTo } : {}), ...(VM.magHint ? { mag: VM.magHint } : {}) };   /* to＝快攻給誰（原本的訊息多一個欄位，不多送訊息） */
    VM.ball = b; b.wireRemote = true;
    w.pending = { request, since: now, sent: now, seen: w.eventSeen }; b.wirePrediction = { ball: data, at: now };
    NET.tx.publish('match-claim', request);
  }
}
function vmWireClaim(d, from) {
  const w = VM.wire, now = performance.now();
  if (!VM.host || !d || d.session !== w.session || vmTeamOf(from) < 0 || !Number.isInteger(d.id)) return;
  const key = `${from}:${d.id}`;
  if (w.seen.has(key)) { NET.tx.publish('match-ack', { session: w.session, to: from, id: d.id, accepted: w.seen.get(key) }); w.dirty = true; return; }
  /* 審核放寬（2026-11-16 玩家回報擊球常被判不成立）：時間差 150 ms 內、離裁判那邊的球 1.3 m 內、人離球 4.5 m 內都算；網路慢到 0.9 秒內的請求也收 */
  let valid = VBMatchSync.validBall(d.ball) && Number.isFinite(d.at) && d.at <= now + 150 && d.at >= now - 900;
  if (valid && VM.phase === 'serve') valid = d.kind === 'serve' && from === vmServer();
  else if (valid && VM.phase === 'rally' && d.kind !== 'serve') {
    const at = clamp(d.at, now - 900, now);
    const history = w.history.filter(h => h.seq === d.base && Math.abs(h.at - at) < 150 && !h.floor);
    /* 道具模式的磁鐵（07-z-fun-items2）：剛送過 fun-item mag 的人，請求帶 mag＝球被吸之前的位置 → 球路照那個位置對、人離那顆球 9.5 m 內、吸到手上的位置離人 2.5 m 內；一次用掉 */
    const mg = Array.isArray(d.mag) && d.mag.length === 3 && d.mag.every(Number.isFinite) && d.kind === 'bump' && VM.magAt && VM.magAt.get(from) > now - 1500 ? d.mag : null;
    const bp = mg || d.ball.p;
    valid = history.some(h => Math.hypot(...h.p.map((n, i) => n - bp[i])) < 1.3);
    const peer = NET.peers.get(from)?.last;
    valid = valid && !!peer && (mg ? Math.hypot(peer.x - mg[0], peer.z - mg[2]) < 9.5 && Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]) < 2.5 : Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]) < 4.5);
    if (valid && mg) { VM.magAt.delete(from); VM.magClaim = true; }
  } else valid = false;
  const accepted = !!(valid && w.order.claim(d)), magTouch = !!VM.magClaim; VM.magClaim = false;   /* 磁鐵吸到手上那一下：vmOnTouch 不算隊友一起碰（12-match vmSimMate） */
  w.seen.set(key, accepted); if (w.seen.size > 128) w.seen.delete(w.seen.keys().next().value);
  NET.tx.publish('match-ack', { session: w.session, to: from, id: d.id, accepted });
  if (!accepted) { w.dirty = true; return; }
  const b = vmWireGetBall(); vmWireApply(b, d.ball); b.hh = Number.isFinite(d.ball.hh) ? d.ball.hh : null; b.mine = false; b.lk = d.kind; b.setTo = d.kind === 'set' && typeof d.to === 'string' && d.to.length <= 64 ? d.to : null;
  NET.hitN = w.order.seq; NET.hitBy = NET.me; NET.ownBall = true;
  w.event = { seq: w.order.seq, actor: from, kind: d.kind, quality: clamp(Number(d.quality) || 1, 0, 1.5), p: d.ball.p, id: d.id };
  VM.magNoSim = magTouch; try { vmOnTouch(b, from, d.kind); } finally { VM.magNoSim = false; } vbImpact(b, d.kind, w.event.quality);
  // Advance only the accepted outgoing flight, using elapsed host time.
  if (VM.phase === 'rally') {
    const age = clamp((now - d.at) / 1000, 0, .35);
    // Let normal swept collision steps handle the network catch-up, not a position teleport.
    b.wireCatchup = age;
  }
  w.dirty = true;
}
// ---- 12-25 使用者「球不順」「觀眾觀賽的時候球跟軌跡都沒有正常的畫」：畫面上的球每收到一筆就被往回拉一下、對時偏了球會停住再跳 ----
// 對時：主機時間 − 自己的時間。每一筆（主機送出的時間 − 收到的時間）最大的那筆＝網路最快的一次，真正的差距一定不會比它小
//   量得到延遲（pong）就用量的，只有明顯不合理才改；量不到（盃賽觀眾，伺服器不回）就照最快的那筆，不往前猜
//   只看最近 2～4 秒：卡住一下晚到的那幾筆不會把時間拉歪（以前差 0.6 秒就整個改成晚到的時間，之後十幾秒球都停一下跳一下）
function vmWireClock(w, at, now, from) {
  const o = at - now, q = w.clk || (w.clk = { max: o, prev: -Infinity, t: now, last: now });
  if (now - q.t > 2000) { q.prev = q.max; q.max = o; q.t = now; } else if (o > q.max) q.max = o;
  const fast = Math.max(q.max, q.prev), aim = fast + (typeof CUP_WATCH !== 'undefined' && CUP_WATCH ? 0 : netLat(from) * 1000);
  if (w.offset == null || fast - w.offset > 100 || w.offset - fast > 600) w.offset = w.offsetN ? fast : aim;   /* 12-11：手機切背景回來時鐘會差好幾秒 → 重新對時。12-26 量過延遲的只對到最快那筆：這時量到的延遲可能剛被一次晚到的回應拉高，加上去時間會超前，伺服器會退掉擊球；下一次量延遲再補準 */
  else if (!w.offsetN) w.offset = Math.max(aim, w.offset - 0.01 * (now - q.last));
  else if (fast > w.offset) w.offset = fast;
  q.last = now;
}
// 畫面上這顆球照原本那條球路走到現在會在哪：收到新球路時拿這個比，不能拿上一格的位置比（會多算上一格到現在走的那段，球每次都被往回拉）
function vmWireAt(b, now) {
  const L = b.wirePath; if (!L || VM.netPaused) return b.m.position.clone();
  const p = new THREE.Vector3(...VBMatchSync.sample(L.ball, clamp((now - L.t0) / 1000, 0, .35) * VB.ts, BALL_R, 0).p);
  if (L.ball.floor) p.y = b.m.position.y;   /* 落地後等裁判：畫面上是低低彈，高度照畫面的 */
  return p;
}
// 這條球路在自己時間的起點。用球場自己的時間（d.time，球剛好在那一刻的位置），不用送出的時間（d.at）：伺服器那一格算得久一點，送出就晚幾毫秒，球每收到一筆就抖一下
//   球場時間跟送出時間的差慢慢跟；一下差 30 毫秒以上（暫停、伺服器頓一下）就直接照新的
function vmWireT0(w, d) {
  if (!Number.isFinite(d.time)) return d.at - w.offset;
  const k = d.at - d.time * 1000; w.simK = w.simK == null || Math.abs(k - w.simK) > 30 ? k : w.simK + (k - w.simK) * .05;
  return d.time * 1000 + w.simK - w.offset;
}
// 這一格的時間（螢幕換這一張的時間，14-loop.js tick）：整格都用同一個。用「現在」的話，每格開始得早一點晚一點，球走的距離就忽長忽短；精華記的時間也是這個
function vmWireNow() { const t = performance.now(); return typeof frameT === 'number' && Math.abs(t - frameT) < 100 ? frameT : t; }
// 畫面上的球跟球路差多少（慢慢收掉的那一段）加到 p：光帶、錄影都要照畫面上的位置
function vmWireShown(b, p) {
  if (!(VM.on && VM.wire && !VM.host && b === VM.ball)) return p;
  if (b.floorEase) { const k = Math.exp(-(performance.now() - b.floorEase.t0) / 80); return k < 0.02 ? p : p.addScaledVector(b.floorEase.e, k); }
  return b.wireVisualError ? p.add(b.wireVisualError) : p;
}
function vmWireReceive(d, from) {
  const w = VM.wire, previousRound = w.order.round;
  if (VM.host || from !== VM.hostId) return;
  w.received = (w.received || 0) + 1;
  if (!w.order.accept(d)) { w.rejected = (w.rejected || 0) + 1; return; }
  { const t = performance.now(); if (w.rxAt && VM.phase === 'rally' && d.phase === 'rally' && t - w.rxAt < 3000) globalThis.NETLAG?.add(globalThis.NETLAG.gap, t - w.rxAt); w.rxAt = t; }   /* 看門狗：最後一次收到房主（伺服器）的比賽畫格（打球中兩格的間隔也記下來） */
  if (from === 'srv' && (w.ackAt == null || w.rxAt - w.ackAt >= 800)) { w.ackAt = w.rxAt; NET.tx?.publish('match-frame-ack', { session: d.session, frame: d.frame }); }
  if (!!d.paused !== !!VM.netPaused) { VM.netPaused = !!d.paused; if (!VM.netPaused && VM.ball) VM.ball.wirePath = null;   /* 12-26 恢復的第一格：停住時的舊球路不能照暫停的時間往前推，球會跳一下再滑回來 */ netStatus(VM.netPaused ? '比賽已暫停：等待玩家恢復連線' : '連線已恢復：比賽繼續', VM.netPaused ? 'warn' : 'ok'); }
  if (VM.netPaused && w.rxAt - (w.pauseSay || 0) > 2500) { w.pauseSay = w.rxAt; vmSay('比賽已暫停：等待連線恢復', 'warn', 3000); }
  if (VM.hostId === 'srv' && NET.srvStalled) { NET.srvStalled = false; netStatus(VM.netPaused ? '比賽已暫停：等待玩家恢復連線' : '已恢復連線：比賽由伺服器裁判', VM.netPaused ? 'warn' : 'ok'); }
  if (d.round !== previousRound && d.server !== NET.me) vmDropHeld();
  const now = performance.now();
  vmWireClock(w, d.at, now, from); d.t0 = vmWireT0(w, d);   /* t0：這條球路在自己時間的起點；對時改了，下一筆才跟著改（差的那段慢慢收，不會跳） */
  if (Number.isFinite(d.time)) for (const row of d.ai || []) {
    const ai = VM.ai.get(row[0]); if (!ai) continue;
    ai.netOffset = d.at - d.time * 1000 - w.offset;
    vmAiSnapshot(ai, row, now);
  }
  w.latest = d; VM.sc = vmNums2(d.sc) || VM.sc; VM.phase = d.phase; VM.srvId = d.server; VM.tc = d.tc; if (d.x || VM.ext) vmExtSync(d.x);
  NET.hitN = d.seq; NET.hitBy = from; NET.ownBall = false;
  if (w.pending && (d.round !== w.pending.request.round || d.seq > w.pending.request.base)) { globalThis.NETLAG?.add(globalThis.NETLAG.ack, performance.now() - w.pending.since); w.pending = null; }
  if (d.round !== previousRound) w.mySrv = null;
  vmNoBallWatch(w, d, now);
  if (!d.ball) { if (!w.pending) { const lost = !!w.mySrv && balls.includes(w.mySrv); w.mySrv = null; vmClearBalls(); VM.ball = null; if (lost) vmSrvLost(d); } return; }
  w.mySrv = null;   /* 伺服器那邊有球了＝發球算數 */
  const b = vmWireGetBall(), hadFrame = !!b.wireFrame;
  const seen = !hadFrame && d.event && d.event.kind === 'serve' && d.event.actor !== NET.me ? tossHandoff(d.event.actor) : null;   /* 12-14：發球的第一格，從拋起來的球接過去 */
  const flown = !seen && !!b.wirePath, before = seen ? seen.clone() : vmWireAt(b, now); if (b.wireVisualError) before.add(b.wireVisualError);
  if (flown && b.dvHold) { before.copy(b.dvHold.p); if (d.event && d.event.actor === b.dvHold.id) b.dvHold = null; }   /* 12-30 電腦撲救：球貼在他手上等消息，消息到了就從手上飛走（07-z-dive-lead.js） */
  b.wireRemote = true;
  if (!w.pending && !(d.ball.floor && b.wireLocal)) {   /* 已經落地、本機在算彈跳：同一個落地的球路不要再把球拉回落點 */
    b.wirePrediction = null; vmWireApply(b, d.ball);
    const age = VM.netPaused ? 0 : clamp((now - d.t0) / 1000, 0, .35), flight = VBMatchSync.sample(d.ball, age * VB.ts, BALL_R, age);
    const error = before.sub(new THREE.Vector3(...flight.p));
    b.m.position.set(...flight.p); b.v.set(...flight.v);   /* 球的轉向在本機自己轉（vmWireRemoteStep），不用伺服器的：伺服器那邊球不會轉 */
    if (seen) b.srvEase = true; else if (!d.event || d.event.kind !== 'serve') b.srvEase = false;   /* 發球從拋球接過去的那一段：慢一點滑到位（0.13 秒），網路差也不要中途跳掉 */
    b.wireVisualError = (hadFrame || seen || flown) && error.length() < (b.srvEase ? 6 : 4) ? error : null;   /* 12-14：2→4 m，網路晚到時重扣的球差 2～3 m，用滑的、不要一格跳過去 */
  }
  b.wireFrame = d;
  const event = d.event, eventKey = `${d.round}:${event?.seq}:${event?.n || 0}`;
  if (event && w.eventSeen !== eventKey) {
    w.eventSeen = eventKey; b.lk = event.kind; b.mine = event.actor === NET.me; if (event.kind === 'block' && !b.mine) b.blkEase = now;   /* 別人攔到：畫面上的球已經多飛過網一點，快快彈回去，不要慢慢滑、從網子中間穿過 */
    if (event.kind === 'set') vbMarkSet(b);
    if (typeof hlTouch === 'function') hlTouch(event.actor, event.kind, d.ball && Array.isArray(d.ball.v) ? Math.hypot(...d.ball.v) : 0);   /* 加入者也記碰球（精華剪輯用） */
    if (event.actor !== NET.me) {
      sfx(event.kind, event.quality, new THREE.Vector3(...event.p));
      if (typeof moveFxHit === 'function') moveFxHit(event.kind, event.quality ?? 1, new THREE.Vector3(...event.p), b.v, b);   /* 12-14 連線時別人、電腦碰球也有自己的特效 */
      if (typeof vbFxTrack === 'function' && Array.isArray(event.p)) vbFxTrack(b, event.kind, event.p[0], event.p[2], event.p[1]);   /* 別人／電腦碰球也記位置：關燈模式攔回去才亮禁止通行（自己碰的在 vbImpact 已經記了） */
      if (typeof vbTrailStart === 'function') vbTrailStart(b, event.quality ?? 1, event.kind);   /* 12-25 使用者「觀眾觀賽的時候球跟軌跡都沒有正常的畫」：以前連線只有自己碰的那一下有光帶，別人、電腦碰球沿用舊的那條（觀眾整場都沒有） */
    }
  }
}
// 12-09 玩家回報「發球時球不見」：打出去的發球沒被裁判確認（網路卡、比賽暫停），伺服器那邊還在等發球、場上沒球 → 本機的球被清掉。
//   以前什麼都沒說、手上也沒球（只能等 8 秒判失誤）；現在把球還給發球的人再發一次
/* 12-10 使用者：2對2 正常在打、沒斷線，輪到自己發球卻沒有球（原因還沒抓到）→ 伺服器說輪到我發、我手上沒球也沒在發，1.5 秒就自己拿球
   （不用等伺服器更新）；同時回報當下狀況給裁判寫進紀錄，下次知道是哪一種 */
function vmNoBallWatch(w, d, now) {
  w.curR = d.round; { const gap = now - (w.seenF ?? now); w.seenF = now; if (VM.netPaused && w.seenAt) w.seenAt += gap; }   // 暫停的時間不算進「早就過了該吹哨的時間」，不然一恢復就自己先吹
  if (d.phase !== 'serve' || d.server !== NET.me || d.ball || VM.netPaused) { w.noBallAt = null; return; }
  vmMyServe(w, d.round, now); vmWhistleLost(w, now);
  if (walk.hold || walk.jserve || walk.serve || walk.tossChg || w.pending || balls.length) { w.noBallAt = null; return; }
  if (w.noBallAt == null) { w.noBallAt = now; return; }
  if (now - w.noBallAt < 1500) return;
  w.noBallAt = null;
  const info = { got: VM.srvGot === d.round ? 1 : 0, drop: VM.dropAt ? Math.round((now - VM.dropAt) / 100) / 10 : -1, rp: typeof RP !== 'undefined' && RP.on ? 1 : 0, hl: typeof RP !== 'undefined' && RP.hl ? 1 : 0, pz: walk.paused ? 1 : 0, emo: walk.emote?.k || '', sit: walk.sit ? 1 : 0, dv: walk.dive || walk.down > 0 ? 1 : 0, hid: typeof document !== 'undefined' && document.hidden ? 1 : 0, tc: typeof coarse === 'function' && coarse() ? 1 : 0, sk: skill.mode || '' };
  try { NET.tx?.publish('vm', { e: 'noBall', id: NET.me, round: d.round, info }); } catch (e) { /* 回報失敗不影響拿球 */ }
  globalThis.errReport?.note('game', '輪到自己發球卻沒有球（已自動補球）', { ...info, sc: VM.sc.join(':') });
  const heard = Number.isFinite(VM.whT) && VM.whT <= now;   // 已經聽到哨音：從現在開始顯示 8 秒；還沒吹哨就等哨音
  vmPrepServe(VM.srvSide ?? VM.sg);
  if (heard) { VM.whT = now; VM.srvDl = now + 8000; VM.cdN = null; }
}
// 12-27 玩家回報「有時會發生無法發球的問題」：輪到我發球、球已經在手上，等哨音那 2.5 秒網路卡住換了新連線 → 哨音那則訊息掉了、不會再送，
//   伺服器補發的「換你發球」又因為手上有球不理 → 網頁一直以為還沒吹哨，怎麼按都沒反應，最後被判 8 秒。
//   修法：記住這一球什麼時候輪到我；早就過了該吹哨的時間（第一球 10.5 秒、之後 2.5 秒）、伺服器的畫面也一直有在來，還沒聽到＝哨音掉了 → 自己吹，從現在算 8 秒
function vmMyServe(w, r, now) { if (w.seenR !== r) { w.seenR = r; w.seenAt = now; w.srvNo = null; } }
function vmWhistleLost(w, now) {
  if (!walk.hold || VM.phase !== 'serve' || Number.isFinite(VM.whT) || now - w.seenAt < (VM.sc[0] + VM.sc[1] ? 2500 : 10500) + 700) return;
  vmWhistle(); globalThis.errReport?.note('game', '發球沒聽到哨音（已自動補上）', { s: Math.round((now - w.seenAt) / 100) / 10, no: vmSrvNoText(w) });
}
// 按了發球卻被擋下來：記下原因和次數（只留在這台），這一球真的被判「超過 8 秒」才回報一次
function vmSrvNo(k) { const w = VM.wire; if (!w || VM.host) return; const n = w.srvNo || (w.srvNo = {}); n[k] = (n[k] || 0) + 1; }
function vmSrvNoText(w) { return Object.entries(w.srvNo || {}).map(([k, n]) => k + n).join(' '); }
function vmSrvLate(why) {
  const w = VM.wire; if (!w || VM.host || w.seenR == null || w.seenR < (w.curR ?? 0) || !/發球超過 8 秒/.test(why || '')) return;
  globalThis.errReport?.note('game', '自己發球被判超過 8 秒', { no: vmSrvNoText(w), ball: walk.hold ? 1 : 0, wh: Number.isFinite(VM.whT) ? 1 : 0, pz: walk.paused ? 1 : 0, rp: typeof RP !== 'undefined' && RP.on ? 1 : 0, emo: walk.emote?.k || '', hid: typeof document !== 'undefined' && document.hidden ? 1 : 0, sc: VM.sc.join(':') });
}
function vmSrvLost(d) {
  if (walk.jserve?.hit) walk.jserve = null; if (walk.serve?.hit) walk.serve = null;   /* 已經打出去那一下的收尾動作不用等了 */
  if (d.phase === 'serve' && d.server === NET.me && !walk.hold && !walk.jserve && !walk.serve) { VM.grabOK = true; grabBall(); VM.grabOK = false; toast('發球沒傳到裁判，再發一次', 2200); }
  else toast('發球沒傳到裁判', 1800);
}
function vmWireRemoteStep(b, dt) {
  const w = VM.wire, now = vmWireNow(), prediction = w.pending && b.wirePrediction;
  const frame = b.wireFrame || w.latest;
  if (!prediction && !frame?.ball) return;
  const ball = prediction ? prediction.ball : frame.ball;
  const t0 = prediction ? prediction.at : frame.t0 ?? frame.at - (w.offset || 0), age = VM.netPaused ? 0 : clamp((now - t0) / 1000, 0, .35);
  b.wirePath = { ball, t0, k: prediction ? 'p' + w.pending.request.id : `${frame.round}:${frame.seq}:${frame.event?.seq}:${frame.event?.n || 0}` };   /* k：這條球路是哪一下碰球打出來的（認碰網用，03-venue-net-sway.js） */
  const flight = VBMatchSync.sample(ball, age * VB.ts, BALL_R, age);
  b.m.position.set(...flight.p); b.v.set(...flight.v); if (b.float && ball.f) b.float.t = ball.f[0] + age * VB.ts;   /* 飄球飄到哪一拍：落點圈要用 */
  if (BALL_OPEN.sand && !BALL_OPEN.wet) {   /* 沙灘：落地就陷進沙裡停在落點，不彈也不滾（伺服器那邊有沒有更新都一樣）；救球被收下時新的球路來了照常飛起來 */
    if (!ball.floor && b.v.y < -0.5) { b.fallV = -b.v.y; b.fallD = [b.v.x, b.v.z]; } else if (b.v.y > 0 && !ball.floor) b.fallV = 0;
    if (ball.floor) b.m.position.set(ball.floor[0], BALL_R, ball.floor[1]);
    if (ball.floor || b.m.position.y <= BALL_R + 1e-5) {
      ballSandLand(b, b.fallV || 6, b.fallV ? b.fallD : null); b.wireVisualError = null; b.wirePath = null; b.floorHeld = null; b.floorEase = null;
      if (ball.floor && !prediction) {
        const fk = ball.floor.join(',');
        if (b.fxFloorK !== fk) { b.fxFloorK = fk; vbFloorImpact(b, new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]), b.fallV || 6); }
        if (VM.phase !== 'rally') { b.floorHit = ball.floor.slice(); b.floorReport = true; b.waitFloor = null; b.wireLocal = true; b.wireCatchup = 0; }   /* 判分了：交給本機（有人走過去可以再踢、再撿） */
      }
      return;
    }
  }
  {   /* 旋轉：照主機給的轉速在本機轉（以前每次收到都把轉向拉回伺服器的值，扣球看起來不會轉） */
    const s0 = !ball.f && !ball.floor && ball.s, w = s0 ? Math.hypot(s0[0], s0[1], s0[2]) : 0;
    if (w > 0.01 && b.m.position.y > BALL_R + 0.03) { const r = w >= 28 ? clamp(Math.hypot(...flight.v) * 0.9, 10, 26) : Math.min(w, 26); b.m.rotateOnWorldAxis(SPIN_AX.set(s0[0] / w, s0[1] / w, s0[2] / w), Math.min(r * dt, BALL_SPIN_STEP)); }
  }
  if (b.wireVisualError) b.wireVisualError.multiplyScalar(Math.exp(-dt / (b.srvEase ? .13 : now - (b.blkEase || 0) < 300 ? .035 : .08)));
  { const h = typeof dvlHeld === 'function' && !prediction && !ball.floor ? dvlHeld(b) : null; if (h) (b.wireVisualError ||= new THREE.Vector3()).copy(h).sub(b.m.position); }
  /* 12-11 使用者：「看到已經落地了，下一秒球還繼續打」→ 裁判看到球落地後，附近有真人會先等 0.6 秒（他的救球可能還在路上，12-match vmJudge），
     以前加入者一收到落地就放落地波紋、球照彈起來，接著救球被裁判收下、球又飛起來。現在裁判還沒判分（還在 rally）時，球先停在落點、不放落地效果，
     判分了（或等超過 0.8 秒）才照常彈跳；救球被收下＝球從地板邊被撈起來 */
  if (ball.floor && !prediction && VM.phase === 'rally') {
    const fk = ball.floor.join(','), now2 = performance.now();
    if (b.floorHoldK !== fk) { b.floorHoldK = fk; b.floorHoldAt = now2; }
    if (now2 - b.floorHoldAt < 800) {
      /* 12-12 使用者：「球落地都會頓一下」（四個真人，伺服器裁判幾乎每球都等 0.6 秒）→ 不再把球釘在落點不動：
         照伺服器那顆球的彈跳往前走，但高度只畫 35%（落地後低低彈、滾），救球被收下時一樣是從地板附近撈起來；落地白圈、壓扁在落地當下就放 */
      const P = b.m.position; P.y = BALL_R + Math.max(0, P.y - BALL_R) * 0.35; b.v.set(0, 0, 0); b.acc = null; b.float = null;
      if (b.wireVisualError) b.wireVisualError.y = 0;   /* 12-26 球先到地板、等裁判說落地才往前：左右的差距慢慢收掉，不要一下跳過去（高度照低彈） */
      if (b.fxFloorK !== fk && typeof vbFloorImpact === 'function') { b.fxFloorK = fk; vbFloorImpact(b, new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]), (BALL_OPEN.wet ? wetImpact(Math.abs(ball.v[1])) : Math.abs(ball.v[1]) / 0.62)); }
      b.floorHeld = vmWireShown(b, P.clone()); return;
    }
  }
  if (ball.floor && !prediction) {   /* 落地後：直接用房主回報的位置和速度（已經彈起來了），交給本機物理接著彈跳滾動，不再釘在落點 */
    b.m.position.set(ball.p[0], Math.max(BALL_R, ball.p[1]), ball.p[2]); b.v.set(...ball.v); b.acc = null; b.float = null;
    const fk = ball.floor.join(',');   /* 主機會重送同一個落地：同一個落地只放一次落地效果（以前每收到一次就再閃一次） */
    if (!b.wireLocal && b.fxFloorK !== fk && typeof vbFloorImpact === 'function') { b.fxFloorK = fk; vbFloorImpact(b, ball.floor.length >= 2 ? new THREE.Vector3(ball.floor[0], BALL_R, ball.floor[1]) : b.m.position, (BALL_OPEN.wet ? wetImpact(Math.abs(b.v.y)) : Math.abs(b.v.y) / 0.62)); }   /* 落地效果放在真正的落點（ball.floor＝[x, z]）：收到時球已經彈起來往前跑了，以前用現在位置＝波紋偏掉（2026-12-11 使用者：波紋位置錯） */ b.floorHit = ball.floor.slice(); b.floorReport = true; b.waitFloor = null; b.wireLocal = true; b.wireCatchup = age; b.wirePath = null;
    if (!b.floorHeld && b.wireVisualError) b.floorHeld = b.m.position.clone().add(b.wireVisualError);   /* 12-26 落地和判分同時收到：一樣用滑的接上 */
    b.wireVisualError = null;
  }
  if (!VM.netPaused && !prediction && !ball.floor && vmTeamOf(vmMe()) >= 0) vbBlockTest(b, dt * VB.ts);
}
// 12-12 剛結束低彈：從畫面上的位置短短滑到真正位置（0.08 秒內淡掉），不瞬移
//   12-26 使用者「球落地之後不規則亂彈」：以前拿還沒補時間的位置比，下一格補上去等於多跑一次，球瞬間衝到前面 1～2 公尺再滑回來 → 補到現在（updateBalls）之後才比
function vmWireLand(b, dt) {
  const e = b.floorHeld.clone().sub(b.m.position); e.x += b.v.x * dt * VB.ts; e.z += b.v.z * dt * VB.ts; b.floorHeld = null;   /* floorHeld 是上一格的位置：加上這一格走的，不然球會頓一格 */
  if (e.length() < 4) b.floorEase = { e, t0: performance.now() };
}
function vmWireRender(begin) {
  const b = VM.on && VM.wire && !VM.host && VM.ball;
  if (!b) return;
  if (begin && b.floorEase) {   /* 12-12 落地低彈接回正常彈跳：差距照時間淡掉（本機算彈跳時 wireVisualError 不會衰減，所以另外記） */
    const k = Math.exp(-(performance.now() - b.floorEase.t0) / 80); if (k < 0.02) b.floorEase = null;
    else { b.wireRenderPosition = b.m.position.clone(); b.m.position.addScaledVector(b.floorEase.e, k); return; }
  }
  if (begin && b.wireVisualError) { b.wireRenderPosition = b.m.position.clone(); b.m.position.add(b.wireVisualError); }
  else if (!begin && b.wireRenderPosition) { b.m.position.copy(b.wireRenderPosition); b.wireRenderPosition = null; }
}
function vmWireTick() {
  if (!VM.on || !VM.wire || !NET.on) return;
  const w = VM.wire, now = performance.now();
  if (!VM.host) {
    if (VM.hostId === 'srv' && !VM.srvDone && VM.phase !== 'over' && now - (w.rxAt || w.startAt || (w.startAt = now)) > 3000) { srvJudgeFailed('超過 3 秒沒收到伺服器的比賽資料'); return; }   /* 2026-11-20：打完以後伺服器本來就不再送，不能當成斷線（以前會在背景自動開一局） */
    const p = w.pending;
    if (p && now - p.since > 1000) { if (globalThis.NETLAG) globalThis.NETLAG.abandon++; w.pending = null; if (VM.ball) VM.ball.wirePrediction = null; }
    else if (p && now - p.sent > 200) { p.sent = now; NET.tx.publish('match-claim', p.request); }
    return;
  }
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : null;
  if (b) w.history.push({ at: now, seq: w.order.seq, p: b.m.position.toArray(), floor: !!b.floorHit });
  while (w.history.length && w.history[0].at < now - 1100) w.history.shift();   /* 要涵蓋審核時往回找的 0.9 秒 */
  if (!w.dirty && now - w.sent < (VM.phase === 'rally' ? (typeof netFast === 'function' && netFast() ? 66 : 100) : (typeof netFast === 'function' && netFast() ? 200 : 400))) return;
  w.sent = now; w.dirty = false;
  NET.tx.publish('match-frame', { session: w.session, frame: ++w.frame, round: w.order.round, seq: w.order.seq, at: now, time: VM.t, ai: vmStatePayload().ai, ball: b ? vmWireBall(b) : null, event: w.event, sc: VM.sc, phase: VM.phase, server: vmServer(), tc: VM.phase === 'rally' && VM.touch.team >= 0 && !VM.touch.serve ? [VM.touch.team, VM.touch.n, VM.touch.last, VM.touch.blk ? 1 : 0] : null, x: VM.ext ? [VM.ext.team, VM.ext.out] : undefined });
}
function vmJudgePenetration() {
  if (!VM.host || VM.phase !== 'rally') return;
  for (const team of [0, 1]) for (const id of VM.team[team]) {
    const ai = VM.ai.get(id), peer = NET.peers.get(id)?.last;
    const p = ai ? { x: ai.x, z: ai.z, y: ai.y } : id === vmMe() ? { x: vmL(walk.x, walk.z)[0], z: vmL(walk.x, walk.z)[1], y: walk.air?.y || 0 } : peer ? { x: vmL(peer.x, peer.z)[0], z: vmL(peer.x, peer.z)[1], y: peer.y || 0 } : null;
    // Approximate the sole as 20 cm: touching the centre line is still permitted.
    if (p && p.y < .08 && Math.abs(p.z) < 4.5 && p.x * vmSide(team) < -.2 && Math.abs(p.x) < 9) { vmPoint(1 - team, `越過中線犯規（${vmName(id)}的腳完全進入對方球場）`, undefined, id); return; }
  }
}
// 自己這一下被裁判退掉：跳一句提示。12-26 使用者「拿掉」：隊友（真人或電腦）同時碰到、先算他的，就不用說
//   退掉的通知常比「隊友碰到了」的畫面早到一點 → 等 0.3 秒再看：送出以後新的那一下是不是隊友碰的
function vmWireRefused(w) {
  const { request, seen } = w.pending; w.pending = null; if (VM.ball) VM.ball.wirePrediction = null;
  setTimeout(() => {
    if (!VM.on || VM.wire !== w) return;
    const d = w.latest, who = d?.event?.actor;
    if (d?.round === request.round && w.eventSeen !== seen && who !== NET.me && vmTeamOf(who) === vmTeamOf(vmMe())) return;
    toast(`這一下${{ serve: '發球', bump: '接球', set: '舉球', spike: '扣球', hit: '擊球', tip: '吊球', block: '攔網' }[request.kind] || '擊球'}裁判沒算到（球照裁判那邊的走）`, 1600);
  }, 300);
}
function netOnMessage(t, d, from) {
  if (from === NET.me) return;
  if (typeof NETSTAT === 'object') NETSTAT.inN++;   /* 連線量測：每秒收到幾筆 */
  if (VM.on && VM.wire) {
    if (t === 'match-claim') { vmWireClaim(d, from); return; }
    if (t === 'match-frame') { vmWireReceive(d, from); return; }
    if (t === 'match-ack') {
      if (from === VM.hostId && d.session === VM.wire.session && d.to === NET.me && d.id === VM.wire.pending?.request.id && !d.accepted) vmWireRefused(VM.wire);   /* 以前被拒絕沒有任何提示，球會突然甩到別的方向 */
      return;
    }
    if (t === 'ball' && d.w !== 'kick') return;
  }
  if (t === 'hl-skip') { if (VM.on && VM.host) vmHlSkip(from); hlSkipSeen(from); return; }   /* 12-16 精華跳過（09-replay.js、12-match-2v2.js） */
  if (t === 'chat') { RoomChat.receive(d, from); return; }
  if (t === 'room-settings') { if (ROOM) ROOM.receive(d, from); return; }
  if (t === 'ranked-result') { if (from === 'srv' && d && d.list) import('./js/match-result.js').then(mr => mr.setRankedResult?.(d.list[NET.me], d)).catch(() => {});
    if (from === 'srv' && Array.isArray(d?.cup?.podium)) {   /* 12-20 使用者「打完全確定名次的是不是要有頒獎畫面」：決賽打完，房間裡的人（選手、觀眾）蓋一層頒獎畫面 */
      let mine; try { const sv = JSON.parse(sessionStorage.getItem('vb.ranked') || 'null'), pl = sv?.plan, k = pl?.picks?.indexOf(NET.me) ?? -1; if (pl?.cup && k >= 0) mine = pl.cup.teams?.[k < pl.count ? 0 : 1]; } catch (_) { /* 觀眾沒有自己的隊 */ }
      setTimeout(() => import('./js/cup-podium.js').then(m => m.showPodium(d.cup, mine)).catch(() => {}), 1200);
    } return; }   /* WEB-030 積分賽加減分 */
  if (t === 'like-ok') { if (from === 'srv' && d) import('./js/match-result.js').then(mr => mr.setLiked?.(d)).catch(() => {}); return; }   /* 12-16 誰幫誰點了讚 */
  if (t === 'team-again' || t === 'team-again-go') { if (from === 'srv' && d) import('./js/match-result.js').then(mr => t === 'team-again' ? mr.setAgainVotes?.(d.votes) : mr.againGo?.(d)).catch(() => {}); return; }   /* 12-09 積分賽打完：跟隊友繼續／離開隊伍 */
  if (t === 'match-reward') { if (from === 'srv') srvRewardGot(d); return; }   /* 12-05：伺服器替我記好的戰績 */
  if (t === 'srv-fail') { if (from === 'srv') srvJudgeFailed(d?.why || '伺服器裁判出錯'); return; }   /* B5：伺服器開賽失敗／比賽途中出錯 */
  if (t === 'srv-maint') { if (from === 'srv') { NET.srvFailed = true; const why = String(d?.why || '伺服器準備維修，暫時不開新的一場').slice(0, 120); netStatus(why, 'warn'); toast(why, 6000); if (ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end(); } return; }   /* 12-18 維修前打不完：伺服器不開這一場，退回等待（不改由房主電腦裁判，維修重開一樣會斷） */
  if (t === 'cup-go') { if (from === 'srv') cupGoMsg(d); return; }   // 12-21 盃賽主辦按了「不等了，直接開打」的回覆（07-z-cup-go.js）
  if (t === 'cup-in' || t === 'cup-bench' || t === 'cup-bl') { if (from === 'srv' && typeof cupSeatMsg === 'function') cupSeatMsg(t, d); return; }   /* 12-22 盃賽替補（07-z-cup-watch.js） */
  if (t === 'rk-over') { if (from === 'srv' && VM.on && !VM.srvDone && VM.phase !== 'over') netOnMessage('rk-cancel', { why: '這場已經打完了，帶你回大廳' }, 'srv'); return; }   // 12-26 盃賽斷線很久才連回來，那場已經打完收掉了
  if (t === 'rk-cancel') { if (from === 'srv') { NET.srvFailed = true; clearInterval(NET.rankedTimer); const why = String(d?.why || '這場取消（不計分）').slice(0, 80); if (NET.rkGone) return; NET.rkGone = 1; try { localStorage.setItem('vb.cup.over', String(NET.room || '')); } catch (_) { /* 存不了：大廳會再說一次 */ } netStatus(why, 'warn'); cwGone(why); setTimeout(() => { try { localStorage.setItem('po.lobby.page', 'home'); sessionStorage.removeItem('vb.ranked'); } catch (_) {} window.__leavingOk = true; VBExit(window.VBLobby?.home() || 'index.html#lobby'); }, 4000); } return; }   /* 12-26 打到一半被主辦判定：原因用畫面中間的大字（以前是一行小字，手機看不清楚）。12-18 再一起打一場：有一邊的人都沒進來，伺服器取消這場（server.mjs rk.rematch），回大廳 */
  if (t === 'room-match-sync') { if (ROOM?.isHost && VM.on && VM.host && VM.startData) { NET.tx.publish('vm', VM.startData); vmBroadcast(true); } return; }
  if (t === 'ping') { NET.tx.publish('pong', { to: from, t: d.t, hostTime: performance.now() }); return; }   // 量延遲
  if (t === 'pong') { if (d.to === NET.me) { const half = (performance.now() - d.t) / 2, o = NET.lat.get(from); NET.lat.set(from, o == null ? half : o * 0.7 + half * 0.3); if (VM.wire && !VM.host && from === VM.hostId && Number.isFinite(d.hostTime)) { const offset = d.hostTime + half - performance.now(); VM.wire.offsetN = (VM.wire.offsetN || 0) + 1; VM.wire.offset = VM.wire.offset == null || VM.wire.offsetN === 1 ? offset : VM.wire.offset * .8 + offset * .2; }   /* 第一次量到就直接用（開賽時的估計可能差 0.1 秒），之後再慢慢平均 */ } return; }
  if (t === 'st') {
    if (from === 'srv' && d.vm && VM.on && !VM.host && from === VM.hostId) {   /* B5：伺服器不是球員，只拿它的比賽狀態 */
      vmOnNet({ e: 'st', ...d.vm }, from);
      if (d.vm.phase === 'over' && ROOM?.isHost && ROOM.snapshot?.flow?.phase === 'playing') ROOM.end();   /* 伺服器打完，房主把房間流程收回等待 */
      return;
    }
    if (from === 'srv') return;   /* 伺服器不是球員：其他時候送來的狀態不要當成一個人（以前會多一個看不到的「伺服器裁判」，斷糧也被它灌高） */
    if (netSubbed(from)) return;
    const p2 = NET.peers.get(from) || netPeer(from, { n: d.n, c: d.c });
    // 位置與朝向依個別真人時間軸播放，動作保留最新狀態。
    if (!netPeerSnapshot(p2, d, performance.now())) return;
    if (d.vm && !VM.on && (!ROOM || from === ROOM.host || (from === 'srv' && ROOM.snapshot?.flow?.phase === 'playing')) && performance.now() - (NET.matchSyncAt || -Infinity) > 1000) {   /* 伺服器的比賽：房間在比賽中才跟上 */
      NET.matchSyncAt = performance.now();
      NET.tx.publish('room-match-sync', {});
    }
    if (d.vm && VM.on && !VM.host && from === VM.hostId) vmOnNet({ e: 'st', ...d.vm }, from);
    const dch = normalizeLook(d.ch);
    if ('tj' in d) p2.tj = d.tj || null;   // WEB-010 球隊球衣／J4 個人球衣：只有換衣服或每 4 秒才帶，沒帶就照舊（先存再換外觀，馬上穿上）
    p2.ch = dch; refreshPeerAppearance(p2);
    if ((d.tt || '') !== (p2.tt || '')) { p2.tt = String(d.tt || '').slice(0, 12); setTagText(p2.tag.element, peerTag(p2)); }   // WEB-010 稱號
    if (d.n && p2.n !== netNick(d.n)) { p2.n = netNick(d.n); setTagText(p2.tag.element, peerTag(p2)); renderMpList(); }
    p2.pose = d.p; p2.rk = d.rk || null; rkPeerAi(p2, d.ai); p2.sta = d.sta ?? null;
    p2.tossing = !!d.ts; if (p2.tossing) p2.tossAt = performance.now(); p2.hasBall = !!d.b;   /* 手上有球／正在拋（裁判拿到球才開始算 8 秒，vmServeClock） */ p2.bs = d.bs || 0; p2.rt = d.rt || 0;   /* 接球平台的角度 */ p2.qb = !!d.qb; p2.qw = d.qw === 'A' || d.qw === 'B' || d.qw === 'C' ? d.qw : '';   /* 舉球員選了哪一種快攻（A、B、C＝背後；電腦隊友要先跑過去）。qb＝只有 B 快，舊版台北只認得這個 */   // 攔網雙手往哪邊移
    peerTossSync(p2, d, from);
    if (d.b) { if (!p2.ball) { p2.ball = newBallMesh(); scene.add(p2.ball); } if (d.ts && !p2.ball.visible) p2.ball.position.set(...d.b); p2.ballT = d.b; p2.ball.visible = !(d.ts && VM.on && !VM.host && VM.phase === 'rally'); /* 已經發出去了、他的狀態晚到：不要又多一顆 */ }
    else if (p2.ball && !(p2.tossP && p2.tossP.end)) p2.ball.visible = false;   // 拋球剛結束：先留著，真的球出現才換（peerTossDraw）
    // 12-10 使用者「看隊友拋球沒看到完整從手上離開到發出去」：拋球的位置約 0.07 秒才收到一次，以前慢慢靠過去（拖在後面、飄）。
    //   收到兩個位置就照拋物線算出球速（不多傳東西），中間每一格照重力往前推（畫在 2142 行附近 peerTossPos）
    if (d.b && d.ts) { const now = performance.now(), q = new THREE.Vector3(...d.b), S = p2.tsS; let v = null;
      if (S && now - S.t < 300 && now - S.t > 15) { const h = (now - S.t) / 1000; v = q.clone().sub(S.p).divideScalar(h); v.y -= 4.9 * h; if (S.v) v.lerp(S.v.clone().setY(S.v.y - 9.8 * h), 0.4); }
      p2.tsS = { p: q, v, t: now }; } else p2.tsS = null;
  } else if (t === 'ball') {
    if (d.w === 'kick') { langziReceive(d, from); return; }
    if (d.w !== 'serve' && balls.some(q => q.langzi && q.kickSource?.room && q.kickSource.h === d.h && q.kickSource.by === d.by)) return;
    if (VM.on && vmTeamOf(from) < 0 && from !== VM.hostId) return;
    // 擊球序號：比我新的＝別人打到了；一樣的序號而且是現在負責的人＝一般位置更新；一樣的序號但不同人＝同時打到，代號大的算
    if (VM.on && d.w === 'throw') return;   // 比賽中有人把手上的球丟出來：不理，不會取代比賽球
    // 比賽中輪到的人發出去的那一下：不管序號一定收（序號剛好被別的事件超過時，主機會整個忽略發球＝球不見、不判分）
    const srvHit = VM.on && d.w === 'serve' && VM.phase === 'serve' && d.by === (VM.host ? vmServer() : VM.srvId);
    if (d.g && (d.h !== NET.hitN || d.by !== NET.hitBy || from !== d.by)) return;
    const newer = d.h > NET.hitN || srvHit, sameOwner = d.h === NET.hitN && d.by === NET.hitBy, tie = d.h === NET.hitN && d.by !== NET.hitBy && d.by > NET.hitBy;
    if (!newer && !sameOwner && !tie) { if (d.w && VM.on) console.warn('[連線] 忽略一下擊球', d.w, d.by, d.h, NET.hitN, NET.hitBy); return; }
    if (newer || tie) { NET.hitN = Math.max(NET.hitN, d.h); NET.hitBy = d.by; NET.ownBall = false; }
    if (VM.on && !VM.host && roomSpectator() && VM.watchFrames) {
      if ((newer || tie) && ['serve', 'hit', 'spike', 'tip', 'bump', 'set', 'block'].includes(d.w)) {
        sfx(d.w, d.q ?? 1, new THREE.Vector3(...d.p));
      }
      return;
    }
    let b = balls.find((q) => q.room);
    if (b && sameOwner && b.floorReport) return; /* 落地後舊校正不能覆蓋落點。 */
    const P = new THREE.Vector3(d.p[0], d.p[1], d.p[2]);
    if (!b) { const m = newBallMesh(); ballsGroup.add(m); b = { m, v: new THREE.Vector3(), rest: 0, room: true }; m.userData.ball = b; balls.push(b); b.m.position.copy(P); }
    if (VM.on && !VM.host) VM.ball = b;
    // 訊息裡的球是對方「送出那一刻」的位置；傳到我這裡已經過了一小段時間（約 0.1 秒），不能照舊位置把球拉回去（會閃）
    //   新的擊球：沿著新的路線往前補上延遲那一段，再在約 0.25 秒內平滑靠過去
    //   一般校正：在對方的路線上找離我這顆球最近的一點；差不到 35 cm 就不動，差多了才慢慢拉過去
    const V = new THREE.Vector3(d.v[0], d.v[1], d.v[2]), A = d.a ? new THREE.Vector3(d.a[0], d.a[1], d.a[2]) : new THREE.Vector3(), gy = -9.8 + A.y;
    const at = (tau) => [new THREE.Vector3(P.x + V.x * tau + 0.5 * A.x * tau * tau, Math.max(BALL_R, P.y + V.y * tau + 0.5 * gy * tau * tau), P.z + V.z * tau + 0.5 * A.z * tau * tau), new THREE.Vector3(V.x + A.x * tau, V.y + gy * tau, V.z + A.z * tau)];
    const cur = b.m.position; let tgt = null, vel = null;
    if (newer || tie) [tgt, vel] = at(netLat(from) * VB.ts);   // 照這個人實際的延遲往前補
    else { let best = 1e9; for (let tau = 0; tau <= 0.6 * VB.ts; tau += 0.01) { const [q, w] = at(tau), dd = q.distanceTo(cur); if (dd < best) { best = dd; tgt = q; vel = w; } } if (best < 0.35) tgt = null; }
    if (tgt) { b.err = tgt.clone().sub(cur); b.errTime = 0; b.v.copy(vel); }
    b.acc = d.a ? A.clone() : null; if (newer || tie || !b.float) b.float = d.f ? { t: d.f[0], w: d.f[1], ph: d.f[2], a: d.f[3] } : null; if (newer || tie) { b.floorHit = null; b.floorReport = null; b.floorEv = false; b.waitFloor = null; }
    b.rest = 0; b.spike = d.k ? { c: state.items.find((c) => c.id === d.k.c) || null, sg: d.k.sg } : null; if (b.spike && !b.spike.c) b.spike = null;
    if (newer) recHit({ x: P.x, y: P.y, z: P.z, v: b.v.length(), by: d.by, kind: d.w || 'hit' });
    if (newer || tie) { b.mine = false; if (d.w === 'set') vbMarkSet(b); }
    if ((newer || tie) && d.w) {
      b.lk = d.w;
      if (d.w !== 'set') { b.setT = null; if (VB.setSpot?.b === b) VB.setSpot = null; }
      if (['serve', 'hit', 'spike', 'tip', 'bump', 'set', 'block'].includes(d.w)) vbImpact(b, d.w, d.q ?? 1);
    }
    if (newer || tie) b.spinW = d.s ? new THREE.Vector3(d.s[0], d.s[1], d.s[2]) : null;
    if (d.n && sameOwner) { const [q2, w2] = at(0.05 * VB.ts); cur.copy(q2); b.v.copy(w2); b.err = null; b.floorHit = null; }   // 碰網：照負責的人那邊的結果直接對齊（不會在你這邊過網、他那邊掛網）
    if (d.g && sameOwner && Array.isArray(d.g) && d.g.length === 2 && d.g.every(Number.isFinite)) {
      const wf = b.waitFloor; b.floorHit = d.g.slice(); b.floorReport = true; b.floorT = performance.now(); b.waitFloor = null;
      if (BALL_OPEN.sand && !BALL_OPEN.wet) { const fv = wf ? wf.v : b.v, hit = Math.abs(fv.y) || 6; cur.set(d.g[0], BALL_R, d.g[1]); ballSandLand(b, hit, [fv.x, fv.z]); vbFloorImpact(b, cur, hit); } else { cur.set(d.g[0], BALL_R, d.g[1]); b.v.copy(V); } b.err = null; b.snap = null; b.acc = null; b.float = null;
    }
    if (newer) { b.jump0 = d.j || null; b.setFault = d.sf || null; b.hh = Number.isFinite(d.hh) ? d.hh : null; vmOnTouch(b, d.by, d.w); }
    for (const q of balls.filter((q2) => q2 !== b && q2.room)) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
  } else if (t === 'ball-sound') {
    if (from !== NET.hitBy || !['floor', 'wall', 'net', 'tape', 'antenna'].includes(d.kind)) return;
    if (!Array.isArray(d.p) || d.p.length !== 3 || !d.p.every(Number.isFinite) || !Number.isFinite(d.seq)) return;
    const peer = NET.peers.get(from); if (!peer || d.seq <= (peer.soundSeq || 0)) return;
    peer.soundSeq = d.seq;
    sfx(d.kind, clamp(Number(d.q) || 1, 0, 1.5), new THREE.Vector3(...d.p));
  } else if (t === 'emo') { if (d.e === 'hi5' || d.e === 'hi5go') emoHi5Net(d, from); else emoOnNet(d, from);
  } else if (t === 'spray') { sprayOnNet(d, from);
  } else if (t === 'vm') { vmOnNet(d, from);
  } else if (t === 'rk') { rkOnNet(d, from);
  } else if (t === 'grab') {
    if (VM.on) return;   // 比賽中不能拿球：別人拿球的訊息不理（不然比賽球會被收走）
    if (d.h < NET.hitN || (d.h === NET.hitN && d.by <= NET.hitBy)) return;
    NET.hitN = d.h; NET.hitBy = d.by; NET.ownBall = false;
    for (const q of balls.filter((q2) => q2.room)) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
  }
}
// 我碰到／丟出球：這顆變成房間共用的球，由我廣播它的位置與速度
function netFloorHit(b) {
  if (!NET.on || !b.room || !NET.ownBall || b.floorReport) return;
  b.floorReport = true;
  if (VM.on && VM.wire) { VM.wire.dirty = true; return; }
  const m = netBallMsg(b); m.g = b.floorHit.slice();
  NET.tx.publish('ball', m); /* 每段球權第一次落地才送，不更動一般校正節奏。 */
}
function netBallHit(b, kind, quality = 1) {
  if (kind === 'kick') { if (NET.on) langziSend(b); return; }
  if (VM.on && VM.wire) { vmWireHit(b, kind, quality); return; }
  if (b.langzi && VM.on) return;
  b.langzi = false;
  if (!NET.on) return;
  for (const q of balls) if (q !== b && q.room) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
  b.floorHit = null; b.floorReport = null; b.floorEv = false;
  b.room = true; NET.hitN++; NET.hitBy = NET.me; NET.ownBall = true; NET.lastBall = performance.now(); b.err = null;
  NET.tx.publish('ball', { ...netBallMsg(b, kind), q: quality });
}
function recHit(e) { if (typeof recEvent === 'function') recEvent('hit', e); }
function netBallMsg(b, kind) {
  const m = { h: NET.hitN, by: NET.me, p: b.m.position.toArray().map((v) => +v.toFixed(3)), v: b.v.toArray().map((v) => +v.toFixed(3)) };
  if (kind) m.w = kind;
  if (b.spike && b.spike.c) m.k = { c: b.spike.c.id, sg: b.spike.sg };
  if (b.acc) m.a = b.acc.toArray().map((q) => +q.toFixed(2));
  if (b.spinW) m.s = b.spinW.toArray().map((q) => +q.toFixed(1));
  if (b.setFault) m.sf = b.setFault;
  if (kind === 'spike' && Number.isFinite(b.hh)) m.hh = b.hh;   /* 扣球手的高度（排行榜打點） */
  if (b.float) m.f = [+b.float.t.toFixed(3), +b.float.w.toFixed(3), +b.float.ph.toFixed(3), +b.float.a.toFixed(2)];
  if ((kind === 'spike' || kind === 'tip' || kind === 'hit') && walk.air && walk.air.x0 != null) m.j = [+walk.air.x0.toFixed(2), +walk.air.z0.toFixed(2)];   // 起跳點：開局的人照這個判後排攻擊（不用猜你在哪起跳）
  return m;
}
function netGrab() { if (!NET.on) return; NET.hitN++; NET.hitBy = NET.me; NET.ownBall = false; NET.tx.publish('grab', { h: NET.hitN, by: NET.me }); }
// 一個人的人形：位置、朝向、動作、手上的球（netTick 每格每個人叫一次）
function peerBlkReady(p2, x, z, y) {
  if (p2.pose || p2.keyPose || y > 0.02 || !VM.on || VM.phase !== 'rally' || !VM.ball || !balls.includes(VM.ball)) return false;
  const [lx] = vmL(x, z), b = VM.ball.m.position; return Math.abs(lx) < 1.3 && vmL(b.x, b.z)[0] * lx < 0;
}
function netPeerTick(p2, dt, now, k) {
  refreshPeerAppearance(p2);
  const Ls = p2.last; if (!Ls) return;
  const ox = p2.x, oz = p2.z;
  p2.keyPose = null;
  const [x, z, yaw, y] = netPeerPlayback(p2, dt, now);
  p2.vx = (x - ox) / Math.max(dt, 1e-3); p2.vz = (z - oz) / Math.max(dt, 1e-3);
  const sp = Math.hypot(p2.vx, p2.vz);
  p2.x = x; p2.z = z; p2.y = y; p2.yaw = yaw; p2.posAt = now;   // posAt：這一格的位置算好了（netPeerFail 用）
  sqFromMotion(p2, x, z, y, dt);   /* WEB-023：別的真人的腳步聲 */
  // 12-26 起跳的訊息到的時候他已經跳起來了（連線時間）：以前畫面上第一格就從地上變高快 50 公分 → 差的那段分 0.08～0.2 秒補完。只改畫面（seeY），判定用的 p2.y 不變
  if (p2.jump && p2.eaS !== p2.jpS) { p2.eaS = p2.jpS; const o = p2.seeY == null ? 0 : y - p2.seeY - Math.max(0, p2.jump.vy || 0) * dt; if (Math.abs(o) > 0.03) { p2.eaO = clamp(o, -1.5, 1.5); p2.eaT = p2.eaL = clamp(Math.abs(o) / 4, 0.08, 0.2); } }
  if (!p2.jump) p2.eaT = 0; else if (p2.eaT > 0) p2.eaT -= dt;
  const sy = p2.seeY = Math.max(0, p2.eaT > 0 ? y - p2.eaO * p2.eaT / p2.eaL : y);
  const av = p2.av; av.g.position.set(x, 0, z); av.g.rotation.y = yaw + Math.PI; av.body.position.y = sy;
  // 走路：速度越快腿擺越大；空中時兩腳收起
  av.phase += dt * Math.min(12, sp * 5.5);
  // 手臂：0 一般（跟著走路擺）、1 拿球、2 舉球（兩手高舉）、3 墊球（兩手併攏往前下）、4 攻擊（右手高舉）、5 跳
  if (p2.rk && p2.racketK !== p2.rk) { if (p2.racket) av.hands[0].remove(p2.racket); p2.racket = makeRacket(p2.rk); av.hands[0].add(p2.racket); p2.racketK = p2.rk; }
  else if (!p2.rk && p2.racket) { av.hands[0].remove(p2.racket); p2.racket = null; p2.racketK = null; }
  // 姿勢代碼換了就從頭做一次那個動作（扣球揮臂、舉球推出去…）
  if (p2.pose !== p2.poseC) { p2.poseC = p2.pose; p2.poseT = p2.dvR ? Math.min(0.2, p2.dvR.ph) : 0; } p2.poseT = (p2.poseT || 0) + dt;
  av.fall = p2.pose >= 10 && p2.pose <= 12 ? { a: 1, d: DIVE_D[p2.pose - 10], t: p2.poseT } : p2.pose === 24 ? { a: 1, d: 0, fish: 'slip', t: p2.poseT } : null;   // 撲救：整個人往撲的方向倒
  avDrive(av, p2.keyPose || (peerBlkReady(p2, x, z, y) ? AVP.blockReady : p2.pose === 9 ? avBlockPose(p2.bs) : p2.rt && [3, 18, 19, 21].includes(p2.pose) ? avRecvPose(avPoseOf(p2.pose, p2.poseT / 0.45), p2.rt) : avSetPose(p2.pose, p2.poseT / 0.45, p2.rt)), p2.keyPose ? 1 : Math.min(1, k * 1.3), p2.keyPose ? 0 : sp, y > 0.08);   /* 攔網偏移與關鍵影格姿勢 */
  av._held = p2.ball && p2.ballT && p2.pose === 1 && av.hands ? p2.ball : null; if (p2.ball) p2.ball.userData.held = !!av._held; if (p2.ball && p2.ballT) { const S = p2.tsS; if (av._held) avHeldBall(av, p2.ball.position); else if (peerTossDraw(p2, av, dt)) { /* 照拋物線畫好了 */ } else if (p2.tossing && S && S.v) { const h = Math.min(0.25, (performance.now() - S.t) / 1000); p2.ball.position.lerp(S.p.clone().addScaledVector(S.v, h).add(new THREE.Vector3(0, -4.9 * h * h, 0)), 0.6); } else p2.ball.position.lerp(new THREE.Vector3(...p2.ballT), k); }   // 別人拿著球：畫在他兩手中間
  if (p2.aiAv && p2.aiT) { const A = p2.aiAv, T = p2.aiT; A.g.position.lerp(new THREE.Vector3(T[0], 0, T[1]), k); A.g.rotation.y = T[2]; avDrive(A, avPoseOf(T[3], 0.5), k, 0); }
}
// 略過出錯的人：裁判判站位、同時碰球要用他的位置（vmPos 讀 p2.x、p2.z），這一格還沒算出來就用他最後送來的，不能凍在舊的地方
function netPeerFail(p2, now, e) {
  const L = p2.last; if (p2.posAt !== now && L && Number.isFinite(L.x) && Number.isFinite(L.z)) { p2.x = L.x; p2.z = L.z; p2.y = Number.isFinite(L.y) ? L.y : 0; }
  NET.softErr('peer', e);
}
function netTick(dt, now) {
  if (!NET.on) return;
  /* 比賽每 5 秒量一次延遲；剛開賽的加入者先密集量 4 次（每 0.5 秒）校正跟房主的時鐘。房主是伺服器（srv）時它不算玩家，也要量（B5） */
  const srvHost = VM.on && !VM.host && VM.hostId === 'srv', calibrating = VM.on && !VM.host && VM.wire && (VM.wire.offsetN || 0) < 4;
  if ((NET.peers.size || srvHost) && now - NET.pingT > (calibrating ? 500 : VM.on ? 5000 : 3000)) { NET.pingT = now; NET.tx.publish('ping', { t: now }); }
  // 我的狀態：移動中每秒 3 次、站著每 2 秒 1 次；帶上移動速度，別人用速度往前推算，畫面不用等下一筆
  const kv = 1 - Math.exp(-dt * 10); NET.vx = (NET.vx || 0) + (((walk.x - (NET.px ?? walk.x)) / Math.max(dt, 1e-3)) - (NET.vx || 0)) * kv; NET.vz = (NET.vz || 0) + (((walk.z - (NET.pz ?? walk.z)) / Math.max(dt, 1e-3)) - (NET.vz || 0)) * kv; NET.px = walk.x; NET.pz = walk.z;
  const toss = walk.jserve && !walk.jserve.hit ? walk.jserve.ball : walk.serve && !walk.serve.hit ? walk.serve.ball : null;   // 正在拋球發球
  let bp = null; if (walk.hold || toss) { const v = new THREE.Vector3(); (toss || walk.hold).getWorldPosition(v); bp = v.toArray().map((q) => +q.toFixed(2)); }
  const st = { tm: +(now / 1000).toFixed(3), sta: staGame() ? +STA.v.toFixed(2) : undefined, x: +walk.x.toFixed(2), z: +walk.z.toFixed(2), y: +(window.__rkOn ? RK.P[RK.my].jy || 0 : walkUpY()).toFixed(2), yaw: +((walk.bodyYaw ?? walk.yaw) + ((walk.dive || walk.down > 0) && walk.diveFish ? walk.diveDir || 0 : 0)).toFixed(3), /* 撲救倒地時送鎖住的身體方向；斜前方魚躍＝轉向撲的方向（別人那邊魚躍一律往正前） */ p: myPoseCode(), n: NET.name, tt: myTitle() || undefined, c: NET.color, ch: myChar() || 'none', b: bp, bs: walk.air && walk.air.block && walk.blkShift ? +walk.blkShift.toFixed(2) : undefined, rt: walk.recv && walk.recv.hold && walk.recvTilt ? +walk.recvTilt.toFixed(2) : walk.low > 0.03 && SET_CODE.has(myPoseCode()) ? +setLowK().toFixed(2) : undefined, rk: window.__rkOn ? RK.k : undefined, ai: window.__rkOn ? rkAiState() : undefined, vx: +NET.vx.toFixed(2), vz: +NET.vz.toFixed(2), jp: NET.jp || undefined, qb: walk.setAim?.qb || walk.setQ?.manual?.qb ? 1 : undefined, qw: walk.setAim?.qw || walk.setQ?.manual?.qw || undefined };
  // 2 對 2 的主機：比分、階段、AI 位置一起放在自己的狀態裡送（不另外送）；有事（得分、換發球、觸球數變了）馬上送
  if (VM.on && VM.host) { st.vm = vmStatePayload(); if (NET.vmPend) { Object.assign(st.vm, NET.vmPend); NET.vmPend = null; } }
  /* 12-16 省流量（使用者「更即時更順暢」）：有比賽畫格（match-frame）時，AI 位置畫格裡每 0.07～0.1 秒就有一份，狀態（st）又帶一份＝重複送
     （6 對 6 伺服器每人每秒 18.5 KB，一半是這個）→ 狀態裡的 AI 每 2 秒才帶完整一次（中途加入、補資料用），其他時候送空的（舊網頁照樣讀得懂） */
  if (st.vm && VM.wire && Array.isArray(st.vm.ai)) { if (now - (NET.aiFullAt || 0) > 2000) NET.aiFullAt = now; else st.vm.ai = []; }
  const L = NET.lastSent, poseChanged = !L || st.p !== L.p, moved = !L || JSON.stringify(st.ai) !== JSON.stringify(L.ai) || Math.hypot(st.x - L.x, st.z - L.z) > 0.05 || Math.hypot(st.vx - L.vx, st.vz - L.vz) > 0.4 || Math.abs(st.yaw - L.yaw) > 0.07 || Math.abs((st.rt || 0) - (L.rt || 0)) > 0.1 || Math.abs(st.y - L.y) > 0.05 || !!st.b !== !!L.b || (VM.on && VM.host);
  // 球衣：換了衣服、或每 4 秒才帶一次（新進來的人也拿得到），平常不帶，訊息比較小（12-07 起比賽中也帶：自己的球衣比賽也穿）
  { const wv = myWornForNet(now), wk = JSON.stringify(wv); if (wk !== NET.tjKey || now - (NET.tjAt || 0) > 4000) st.tj = wv; }
  /* 12-14 使用者「看別人發球，球有點瞬移」：拋球一開始就把出手點、初速、已經拋了幾秒送出去（只帶前 0.5 秒），對方照同一條拋物線自己畫，不用一筆一筆追位置 */
  { const js = walk.jserve; if (js && js.free && !js.hit && js.t < JS_REL + 0.1) st.tp = [js.from.x, js.from.y, js.from.z, js.v0.x, js.v0.y, js.v0.z, js.t, js.spin ? 1 : 0].map((q) => +q.toFixed(2)); }
  if (toss || (walk.tossChg && walk.hold)) st.ts = 1;   // 拋球中（12-09 起按住蓄力也算）：主機知道你正在發，不會在拋球途中判 8 秒（以前蓄力拖過時限，手上的球會突然被收走）
  const rally = VM.on && VM.phase === 'rally';
  const fast = netFast();
  const gap = fast ? (toss ? 66 : document.hidden ? 10000 : rally ? (moved ? 66 : 300) : moved ? 100 : 1000) : toss ? 80 : VM.on && VM.host ? (document.hidden ? 10000 : rally ? 150 : 400) * NETQ.slow :(document.hidden ? 10000 : rally ? (moved ? 150 : 600) : moved ? 330 : 2000) * NETQ.slow;
  if (NET.forceSt || (poseChanged && now - NET.lastSt > (fast ? 60 : 120)) || !!st.ts !== !!(L && L.ts) || !!st.qb !== !!(L && L.qb) || st.qw !== (L ? L.qw : undefined) || now - NET.lastSt > gap) {   /* 開始／結束發球：馬上送 */ NET.forceSt = false; NET.lastSt = now; NET.lastSent = st; NET.tx.publish('st', st); if ('tj' in st) { NET.tjKey = JSON.stringify(st.tj); NET.tjAt = now; } }
  // 我負責的球：擊球那一下已經送了（位置＋速度，大家各自算物理）；飛行中每秒校正 1 次就好
  const rb = !VM.wire && NET.ownBall && balls.find((q) => q.room);
  if (rb && rb.rest < 0.5 && now - NET.lastBall > (VM.on && VM.phase === 'rally' ? 400 : 1000) * NETQ.slow) { NET.lastBall = now; NET.tx.publish('ball', netBallMsg(rb)); }
  // 對方的人形：緩衝位置與朝向；起跳、動作維持現在時間。
  const k = 1 - Math.exp(-dt * 14);
  for (const p2 of NET.peers.values()) {   // 12-26 NET.softErr：只有伺服器主持比賽時才有（server/match/host.mjs）——一個人的畫面出錯只略過他、寫紀錄，不停整場；網頁沒有設，照樣丟出來
    if (!NET.softErr) { netPeerTick(p2, dt, now, k); continue; }
    try { netPeerTick(p2, dt, now, k); } catch (e) { netPeerFail(p2, now, e); }
  }
}

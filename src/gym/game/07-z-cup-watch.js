// ---------------------------------------------------------------- 盃賽觀眾（12-18）
// 使用者「觀眾也可以進到比賽場地去看」「讓觀眾只能進到一個現在觀眾席的位置」：
//   大廳觀眾席（js/cup.js goWatch）帶進來：網址 ranked=1&watch=1&cup=編號&me=wch…
//   進房只收不送（07-net.js netJoin：不送自己的樣子、不送位置；伺服器也不轉觀眾送的任何東西），別人看不到觀眾、選手不多吃流量；
//   坐在觀眾席上看：只能轉頭，左右鍵（手機點上面的箭頭）換位子；不能走、不能碰球；手機的搖桿、按鍵都收起來
const CUP_WATCH = typeof location !== 'undefined' && (() => { try { const q = new URLSearchParams(location.search); return q.get('watch') === '1' && q.get('ranked') === '1' && /^wch[A-Za-z0-9_-]{4,30}$/.test(q.get('me') || ''); } catch (e) { return false; } })();
const CW = { on: false, view: 2, seat: 0, keyAt: 0, ui: null, asked: 0, askT: 0, fov: 60, idle: false };
// 座位（世界座標；球場中心在原點）：[名字, x, 眼睛高, z, 視野角度]。視野比平常窄（像拿望遠鏡），遠的位子球場才不會只有一小塊。體育館照 03-z-map-arena.js 看台（一樓每排深 0.85、高 0.42；二樓從 8.25 m 起每排高 0.56），
//   坐在兩排之間（前一排觀眾的頭在眼睛下面）；側邊坐在中間的走道上，前面不會被擋。沙灘照 03-z-map-scene.js 看台（六階、每階深 0.85、高 0.45）
function cwSeats() {
  if (mapSoft()) return [['場邊中間', 0, 2.3, 14.4, 60], ['場邊左邊', -9.5, 2.3, 13.9, 58], ['場邊右邊', 9.5, 2.3, 13.9, 58]];   // 12-22 沙灘、雪地看台拆掉了（使用者「室外的拿掉」）：觀眾看不到人，鏡頭放在場邊、比人高一點（看得到整個場）
  return [['一樓側邊', 0, 3.35, ARENA_Z + 3.25, 50], ['二樓側邊', 0, 10.0, ARENA_Z + 11.8, 36], ['端線後面', ARENA_X + 3.2, 3.35, 0, 48]];   // 照場邊擋板算（12-18 擋板拉近 1.5 m，座位跟著走）
}
function cwSit(k) {
  const S = cwSeats(); CW.seat = ((k % S.length) + S.length) % S.length;
  const [, x, eye, z, fov] = S[CW.seat]; CW.fov = fov;
  walk.sit = { x, z, eye, it: { rot: 0, type: 'seat' } }; walk.x = x; walk.z = z; walk.target = null; walk.keys.clear?.();
  walk.yaw = Math.atan2(x, z); walk.pitch = -Math.atan2(eye - 1.2, Math.hypot(x, z));   // 看向球場中間、往下看一點
  window.wakeRender?.(600);
}
// 12-25 換看法：0 自動導播、1 全場（07-z-cup-z-cast.js），2 起是上面三個位子。12-26 使用者「你不是說會有多種模式可以選嗎」→ 選「五種直接排出來選」：以前藏在 ‹ › 裡沒人發現
function cwView(k) {
  const n = cwSeats().length + 2; CW.view = ((k % n) + n) % n; const cast = CW.view < 2;
  cwSit(cast ? 0 : CW.view - 2); castSet(cast);
  if (CW.ui) CW.ui.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === CW.view));
}
// 每一格（05-walk.js updateWalk 一開始就交給這裡）：鏡頭在座位上，只能轉頭
function cwStep(dt) {
  const s = walk.sit; if (!s) { cwSit(CW.seat); return; }
  const k = walk.keys, now = performance.now(), L = k.has('arrowleft') || k.has('a'), R = k.has('arrowright') || k.has('d');
  if ((L || R) && now - CW.keyAt > 350) { CW.keyAt = now; cwView(CW.view + (R ? 1 : -1)); }
  if (typeof hands !== 'undefined' && hands) hands.visible = false;
  if (now - CAST.idleAt > 4000 !== CW.idle) { CW.idle = !CW.idle; document.body.classList.toggle('cw-idle', CW.idle); }   // 4 秒沒動：只留現在這一種的名字，動一下五種都回來
  vbParts(dt);   // 12-25 擊球粒子要有人清：以前坐觀眾席不會清，看越久場上留越多、越來越卡（一般觀戰 05-walk.js 本來就有清）
  vbRings();   // 12-30 觀眾席也有落點圈
  if (CW.view < 2) castStep(dt, CW.view);
  else {
    camera.position.set(s.x, s.eye, s.z);
    camera.rotation.order = 'YXZ'; camera.rotation.set(clamp(walk.pitch, -1.2, 1.0), walk.yaw, 0);
    if (Math.abs(camera.fov - CW.fov) > 0.01) { camera.fov = CW.fov; camera.updateProjectionMatrix(); }
  }
  // 還沒收到開賽資料：每 3 秒再要一次（伺服器只回給自己）
  if (!VM.on && NET.on && NET.tx && now - CW.askT > 3000 && CW.asked < 60) { CW.askT = now; CW.asked++; NET.tx.publish('room-match-sync', {}); }
}
// 進房之後（07-net.js netJoin）：坐下、收起操作、上面排出五種看法，按哪個換哪個
function cwStart() {
  CW.on = true; if (typeof FPBODY !== 'undefined') FPBODY.lv = 0;   // 不畫自己的身體
  document.body.classList.add('cup-watch');
  VBSettings.session?.({ nameTags: true });   // 12-25 使用者在觀眾席「看不到它們到底是真人玩家還是電腦在玩」：自己上場時關掉名牌的人，看比賽時名牌照樣打開（電腦寫「AI・」）；只有這一頁，不存，設定裡可以關
  if (!document.getElementById('cw-css')) {
    const st = document.createElement('style'); st.id = 'cw-css';
    st.textContent = `body.cup-watch .vpad, body.cup-watch .joy-zone, body.cup-watch .joy, body.cup-watch .tview, body.cup-watch .tflip, body.cup-watch .tlay, body.cup-watch .tgyro, body.cup-watch #xhair, body.cup-watch #room-flow, body.cup-watch #sta, body.cup-watch #wk-cross, body.cw-gone #vm-call { display: none !important; }
body:is([data-show~="tab-board"], #_[hidden]) #cw-bar { visibility: hidden; }   /* 12-25 按住 Tab 看計分板：換位子這條先收起來，不要疊在比分上 */
#cw-bar { position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 58px); transform: translateX(-50%); z-index: 70; display: flex; gap: 4px; padding: 4px; max-width: 96vw; border-radius: 8px; background: rgba(16,23,35,.82); pointer-events: auto; }
@keyframes cwb { 50% { opacity: .3; } }
#cw-bar button { min-height: 40px; min-width: 0; padding: 0 14px; border: 0; border-radius: 5px; background: transparent; color: #FFF4DF; font: 800 15px/1 system-ui, sans-serif; white-space: nowrap; cursor: pointer; }
#cw-bar button:hover { background: rgba(255,244,223,.16); } #cw-bar button[aria-pressed=true] { background: #FFB81C; color: #101723; }
#cw-bar button[data-cw="0"]::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 7px; border-radius: 50%; background: #E5484D; vertical-align: 1px; animation: cwb 1s ease-in-out infinite; }
body.touch-ui #cw-bar button { padding: 0 11px; font-size: 14px; }
body.cw-idle #cw-bar { background: transparent; } body.cw-idle #cw-bar button[aria-pressed=false] { display: none; }
body.cw-idle #cw-bar button { min-height: 26px; padding: 0 10px; background: rgba(16,23,35,.6); color: #FFF4DF; font-size: 13px; }`;
    document.head.append(st);
  }
  if (!CW.ui) {
    const el = document.createElement('div'); el.id = 'cw-bar'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '觀眾席位子');
    el.innerHTML = ['自動導播', '全場', ...cwSeats().map((q) => q[0])].map((n, i) => `<button type="button" data-cw="${i}">${n}</button>`).join('');
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); const b = e.target.closest('[data-cw]'); if (b) { e.preventDefault(); cwView(Number(b.dataset.cw)); } });
    for (const t of ['mousedown', 'click', 'touchstart']) el.addEventListener(t, (e) => e.stopPropagation());
    document.body.append(el); CW.ui = el;
  }
  cwView(CW.view);
  // 12-21 主辦在觀眾席也可以按「不等了，直接開打」（還沒開打時）；開打了就收掉
  //   12-26 打到一半關房、主辦自己也斷線：連回來時伺服器說這場要重新開（cup-go fresh → NET.cupFresh），按鈕再出來；打完的不會再出來
  let played = false;
  if (cupCanRun(new URLSearchParams(location.search).get('cup'))) CW.goT = setInterval(() => { if (NET.cupFresh) { NET.cupFresh = 0; played = false; } if (VM.on) played = true; cupGoBtn(!played, true); }, 1000);
  window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready'));   // 載入畫面不用等「隊伍進場」
}
// 伺服器把觀眾請出去（4004 比賽結束、4003 這場不在了、4029 觀眾席坐滿 30 位）：一句話＋回大廳
//   12-26 選手也用：code 給文字＝主辦判定、重打、退賽的原因（07-net.js rk-cancel）
//   27-01-02 網路斷了一直接不回去也用：多一顆「再試一次」（again）
function cwGoneOff() { NET.goneUp = NET.goneN = 0; document.getElementById('cw-gone')?.remove(); document.body.classList.remove('cw-gone'); window.__leavingOk = false; }
function cwGone(code, again) {
  if (document.getElementById('cw-gone')) return;
  window.__leavingOk = true; document.body.classList.add('cw-gone');   // 後面的「連線不穩」大字不用再跳
  const el = document.createElement('div'); el.id = 'cw-gone'; el.setAttribute('role', 'alertdialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(10,16,28,.72);color:#FFF4DF;font:900 22px system-ui,sans-serif;text-align:center';
  el.innerHTML = `<p style="margin:0;padding:0 24px">${typeof code === 'string' ? '' : code === 4029 ? '觀眾席坐滿了' : code === 4004 ? '這場比賽結束了' : '這場比賽已經結束'}</p><button type="button" style="min-height:46px;padding:0 28px;border:2px solid #101723;border-radius:8px;background:#FFB81C;color:#101723;font:900 17px system-ui,sans-serif;cursor:pointer">回大廳</button>`;
  if (typeof code === 'string') { const p = el.querySelector('p'); p.textContent = code; p.style.fontSize = 'clamp(30px, 4.4vw, 60px)'; try { document.exitPointerLock?.(); } catch (e) { /* 沒鎖 */ } }   // 裡面有隊名：當文字放
  el.querySelector('button').addEventListener('click', () => { try { sessionStorage.removeItem('vb.ranked'); } catch (e) { /* 不能存 */ } VBExit(window.VBLobby?.home() || 'index.html#lobby'); });
  if (again) { const b = el.querySelector('button'), n = b.cloneNode(); n.textContent = '再試一次'; n.onclick = again; b.before(n); }
  for (const t of ['pointerdown', 'mousedown', 'keydown', 'wheel']) el.addEventListener(t, (e) => e.stopPropagation());
  document.body.append(el); el.querySelector('button').focus();
}
if (CUP_WATCH && typeof window !== 'undefined' && /[?&]debug\b/.test(location.search)) window.VBCupWatch = { seat: (k) => cwView(k + 2), view: (k) => cwView(k), seats: () => cwSeats().map((s) => s[0]), start: () => { if (!CW.on) cwStart(); }, state: () => ({ on: CW.on, sit: walk.sit && { ...walk.sit, it: 0 }, cam: camera.position.toArray().map((v) => +v.toFixed(2)), fov: camera.fov, walkOn: walk.on, rp: RP.on, tp: tpActive(), map: MAPX.kind }) };   // 本機檢查用：沒有房間也能坐上去看位子

// ---------------------------------------------------------------- 12-22 盃賽替補（supabase/071 每隊 6～8 人；使用者「局間可換＋斷線先替補」）
//   伺服器（server/rt/server.mjs cupBenchSwap）叫我：cup-in＝我是觀眾席的替補，用這個座位代號重新進房上場；cup-bench＝我被換下，改成觀眾；
//   cup-bl＝替補名單（每隊 [{ k, n 名字, in 在觀眾席 }]），局間休息、暫停的面板用（13-z-set-break.js）
const CUPB = { bl: null, at: 0, ask: 0, arm: '' };
function cupSeatMsg(t, d) {
  if (!d || typeof d !== 'object') return;
  if (t === 'cup-bl') { if (Array.isArray(d.bl) && d.bl.length === 2) { CUPB.bl = d.bl.map((x) => (Array.isArray(x) ? x.slice(0, 8) : [])); CUPB.at = performance.now(); if (BRK.on) brkUi(); } return; }
  const room = String(d.room || ''); if (!room || room !== (NET.room || new URLSearchParams(location.search).get('room'))) return;
  const q = new URLSearchParams(location.search);
  if (t === 'cup-in' && CUP_WATCH && /^[A-Za-z0-9_-]{2,64}$/.test(String(d.me || ''))) {
    try { sessionStorage.setItem('vb.ranked', JSON.stringify({ room, mode: d.mode || '6v6', me: d.me, plan: d.plan })); } catch (e) { return; }
    q.delete('watch'); q.delete('benched'); q.set('me', d.me); q.set('back', '1'); q.set('subin', '1');
    location.replace(`gym.html?${q}`); return;
  }
  if (t === 'cup-bench' && !CUP_WATCH) {
    q.set('watch', '1'); q.delete('back'); q.delete('host'); q.delete('subin'); q.set('benched', '1');
    q.set('me', 'wch' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6));
    location.replace(`gym.html?${q}`);
  }
}
// 局間休息、暫停的面板：要最新的替補名單（5 秒內要過就不再要）
function cupBenchAsk() { const now = performance.now(); if (NET.on && NET.tx && now - CUPB.ask > 5000) { CUPB.ask = now; NET.tx.publish('cup-bl', {}); } }
// 「換某某上場」：按兩次才送（第一次變成「再按一次：你下場」）
function cupBenchPick(k, n) {
  const key = k + ':' + n;
  if (CUPB.arm !== key) { CUPB.arm = key; brkUi(); setTimeout(() => { if (CUPB.arm === key) { CUPB.arm = ''; if (BRK.on) brkUi(); } }, 4000); return; }
  CUPB.arm = ''; brkUi(); if (NET.on && NET.tx) NET.tx.publish('cup-sub', { k, n }); toast('換替補上場中…', 2500);
}
// 剛換上場／剛被換下：說一聲（網址 subin／benched，從上面兩個轉過來）
if (typeof location !== 'undefined') { try { const q = new URLSearchParams(location.search); if (q.get('subin') === '1' || q.get('benched') === '1') setTimeout(() => { if (typeof toast === 'function') toast(q.get('subin') === '1' ? '換你上場' : '你換下場了', 3000); }, 2500); } catch (e) { /* ignore */ } }

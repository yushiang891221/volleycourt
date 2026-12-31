// ---------------------------------------------------------------- loop
ROOM_UI = createRoomFlowUI({getRoom:()=>ROOM,me:vmMe,name:id=>id===vmMe()?(NET.name || VBSettings.values.nickname || '你'):NET.peers.get(id)?.n || '球友',release:()=>{unlockMouse();walk.keys.clear();},ready:roomReady,start:roomStart});
if (new URLSearchParams(location.search).has('practice') && !VS_AI) {
  ROOM = createRoomSettings({id:'me',creator:true,count:roomDefaultCount(),courtOf:roomCourtOf,mainCourt:roomMainCourt,sideOf:roomSideOf,send:()=>{},changed:r=>{roomViewChanged(r);roomRulesChanged(r);}}); ROOM.start();
  TUT_COACH.pv ||= { third: () => pfPracT() && pfThird(), noArrow: () => false, end() {} };   // 電腦：練習也先給第三人稱（12-29）→ 餵球的人站旁邊；手機的在 17-touch.js 換掉
  const tutorialScript = document.createElement('script');
  tutorialScript.src = 'js/tutorial.js';
  tutorialScript.onload = () => {
    let tutPhase = '';
    window.VBTutorial = window.VBTutorialFactory.create({ coach: TUT_COACH, changed: (v) => { if (v.phase !== tutPhase) { tutPhase = v.phase; if (typeof updateZoneCard === 'function' && walk.on) updateZoneCard(true); } } });   // 教學開始／結束：重畫上方球場按鈕列
    window.VBTutorial.mount(document);
    tutAutoOpen();
  };
  document.head.append(tutorialScript);
}
// 廣角鏡頭開著時，名牌這類網頁文字也要移到畫面上實際的位置（CSS2DRenderer 照一般鏡頭算，這裡照同樣的格式改寫）
const _lensV = new THREE.Vector3();
function lensLabels() {
  if (LENS.k <= 0) return;
  const w = renderer.domElement.clientWidth / 2, h = renderer.domElement.clientHeight / 2;
  scene.traverseVisible((o) => {
    if (!o.isCSS2DObject || o.element.style.display === 'none') return;
    _lensV.setFromMatrixPosition(o.matrixWorld).project(camera); lensNdc(_lensV);
    o.element.style.transform = `translate(${-100 * o.center.x}%,${-100 * o.center.y}%)translate(${_lensV.x * w + w}px,${-_lensV.y * h + h}px)`;
  });
}
const GLC = renderer.getContext();
function resize() {
  HOST_BOX.w = host.clientWidth; HOST_BOX.h = host.clientHeight; HOST_BOX.cv = null;
  const w = CREATOR_SHOT ? innerWidth : host.clientWidth || 1, h = CREATOR_SHOT ? innerHeight : host.clientHeight || 1;
  renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
  labelRenderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  if (!gtao.enabled) gtao.setSize(1, 1);   /* 12-10 手機常被收回 WebGL：角落陰影（GTAO）關著時它的三張全畫面暫存圖也放掉（開回來 applyQuality 會再 resize） */
  camera.aspect = w / h; camera.updateProjectionMatrix();
  window.wakeRender && window.wakeRender();
}
new ResizeObserver(resize).observe(host);
let renderUntil = 0, lastCamKey = '', frameNo = 0, lastT = performance.now(), frameT = 0;   // frameT＝螢幕換這一張的時間（連線的球照它走，07-net.js vmWireNow）
window.wakeRender = (ms = 700) => { renderUntil = Math.max(renderUntil, performance.now() + ms); };
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'click', 'touchmove']) addEventListener(ev, () => window.wakeRender(), { passive: true, capture: true });
addEventListener('resize', () => window.wakeRender(400));
// 顯示 FPS（設定 → 畫面）：每 0.5 秒更新一次，也記這段時間最慢的一格（卡頓）
const FPS = { n: 0, t0: 0, worst: 0, last: 0, el: null, dn: 0, u: 0, r: 0, l: 0, calls: 0, pn: 0 };   /* dn 之後：這段時間畫了幾格、更新／畫圖／名牌各累計幾 ms、畫圖指令累計幾次、真的有畫的格數 */
// 連線量測一行：延遲（到別人的單程，量 ping 的一半）、每秒收／送幾筆、斷糧（別人的動作緩衝空掉）佔幾 %；線路是台北伺服器還是 Ably
function netStatLine(ms) {
  if (!NET.on) return '';
  const lat = NET.lat.size ? Math.round([...NET.lat.values()].reduce((a, b) => a + b, 0) / NET.lat.size) : null;
  const inN = NETSTAT.inN - NETSTAT.in0, outN = NETQ.sent - NETSTAT.out0, starve = NETSTAT.starve - NETSTAT.starve0, peers = Math.max(1, NET.peers.size);
  NETSTAT.in0 = NETSTAT.inN; NETSTAT.out0 = NETQ.sent; NETSTAT.starve0 = NETSTAT.starve;
  const sec = ms / 1000, frames = Math.max(1, FPS.n) * peers, kind = NET.tx?.kind || '', line = /^cf/.test(kind) ? '台北' : /ably/.test(kind) ? 'Ably' : '本機測試';
  return `
${line}・延遲 ${lat == null ? '量測中' : lat + ' ms'}・收 ${Math.round(inN / sec)}／秒・送 ${Math.round(outN / sec)}／秒・斷糧 ${Math.round(starve / frames * 100)}%`;
}
/* 12-22 使用者「手機板那個太長一條了 擋到遊戲畫面」：手機改短字（更＝更新、畫＝畫圖、名＝名牌、他＝其他、指＝指令、解＝解析、延＝延遲、斷＝斷糧，單位 ms 省略），數字照舊 */
function fpsShort(t) {
  if (!document.body.classList.contains('touch-ui')) return t;
  return t.replace('最慢一格 ', '慢').replace('每格 ', '格').replace('：', ' ').replace('更新 ', '更').replace('畫圖 ', '畫').replace('名牌 ', '名').replace('其他 ', '他')
    .replace('指令 ', '指').replace('解析 ', '解').replace('降 ', '降').replace('延遲 ', '延').replace('收 ', '收').replace('送 ', '送').replace('斷糧 ', '斷')
    .replace(/ ?ms/g, '').replace(/／秒/g, '').replace(/・/g, ' ');
}
function fpsTick(now) {
  if (!VBSettings.values.showFps) { if (FPS.el) FPS.el.hidden = true; FPS.last = now; return; }
  if (!FPS.el) { FPS.el = document.createElement('div'); FPS.el.id = 'fps-box'; FPS.el.style.cssText = 'white-space:pre;text-align:right;position:fixed;z-index:50;padding:4px 10px;border-radius:6px;background:#0b1220d9;color:#9ff0c8;font:13px/1.4 monospace;pointer-events:none'; document.body.appendChild(FPS.el); }
  FPS.el.hidden = false; if (FPS.last) FPS.worst = Math.max(FPS.worst, now - FPS.last); FPS.last = now; FPS.n++;
  if (!FPS.t0) FPS.t0 = now; else if (now - FPS.t0 >= 500) { const dn = Math.max(1, FPS.dn), ms = (v) => (v / dn).toFixed(1), frame = (now - FPS.t0) / Math.max(1, FPS.n);
    FPS.el.textContent = fpsShort(`FPS ${Math.round(FPS.n * 1000 / (now - FPS.t0))}・最慢一格 ${Math.round(FPS.worst)} ms` + (FPS.dn ? `\n每格 ${frame.toFixed(1)}：更新 ${ms(FPS.u)}・畫圖 ${ms(FPS.r)}・名牌 ${ms(FPS.l)}・其他 ${Math.max(0, frame - (FPS.u + FPS.r + FPS.l) / dn).toFixed(1)} ms\n指令 ${Math.round(FPS.calls / Math.max(1, FPS.pn))}・解析 ${renderer.getPixelRatio().toFixed(2)}・降 ${typeof gameLite === 'number' ? gameLite : '-'}` : '') + netStatLine(now - FPS.t0));
    FPS.n = 0; FPS.t0 = now; FPS.worst = 0; FPS.dn = FPS.u = FPS.r = FPS.l = FPS.calls = FPS.pn = 0; }
}
/* 12-11 錯誤紀錄：iPhone 進場 1～3 秒偶爾「Importing a module script failed」（同時 player-social.css 載不到＝好友模組這條）以前沒接住 →
   接住、3 秒後換網址再試一次；還是不行就記下是好友模組（好友紅點不影響打球） */
const startFriends = (n) => import(n ? './js/friends.js?r=' + n : './js/friends.js').catch((e) => { if (!n) setTimeout(() => startFriends(1), 3000); else globalThis.errReport?.note('load', '好友模組載不到（friends.js）', { err: String((e && e.message) || e) }); return null; })
  .then((m) => m?.startBadge(() => ROOM?.snapshot.flow.phase === 'playing'));
startFriends(0);
// 2026-12-07 手機發燙：90／120Hz 螢幕的手機以前每秒畫 90～120 張 → 手機最多 60 張（電腦不限）；陰影隔一張才重算；面板（dialog）蓋住球場時每秒只畫 8 張
const PHONE_PACE = { next: 0, paint: 0, shadow: 0 };
// 12-31 載入畫面（#game-loading，不透明、蓋滿）還蓋著、還沒開打：後面的球館玩家看不到，每秒只畫 8 張（以前手機 30、電腦全速，等隊友進場時白白發燙）。只跳過「畫」，更新照舊：連更新一起放慢試過，準備工作跟著慢、進場多 0.3 秒。
//   預先準備在等「真的畫過一格」時馬上補一格（vbWarmShown 把 paint 歸零），小地圖頭像在排隊時也照畫；開始淡出（done）就恢復
const entryCovered = () => { const L = PHONE_PACE.cover ||= document.getElementById('game-loading'); return !!L && !L.hidden && !L.classList.contains('done') && !VM.on; };
/* 12-21 為了手機不燙，死球到別人發球出去前每秒只畫 30 張 → 12-23 使用者「這樣連拋球都降偵了 而且死球也是遊戲的一環 這樣流暢度好差」：
   拿掉，死球、等發球、拋球都跟比賽中一樣最多 60 張；選單、暫停、大廳、結算照舊 30；12-23 使用者「重播也改成 60 張」：得分重播也 60（重播時 walk.paused 是開的，要先判斷重播），重播中打開設定時 30；12-25 使用者「精華 FPS 太低、好卡」：做成影片時也 60（以前 30，影片本身也只有 30 格） */
function phoneCalm() { try { if (RP.on) return typeof VBSettings !== 'undefined' && !!VBSettings.isOpen; return LOBBY_MODE || !walk.on || walk.paused || !!window.__rkOn || (VM.on && VM.phase === 'over') || !staGame(); } catch (e) { return false; } }   // 不是正在比賽／練習的畫面
if (typeof window !== 'undefined' && /[?&]debug/.test(location.search)) window.__phoneCalm = phoneCalm;   /* 除錯用（網址有 debug 才放出來） */
const DLGS = document.getElementsByTagName('dialog');   // 會自己跟著增減的名單：先看有沒有開著的，沒有就不用問瀏覽器找整頁（12-25 省計算，每張畫面都要問）
const panelCovers = () => { let any = false; for (let i = 0; i < DLGS.length; i++) if (DLGS[i].open) { any = true; break; } if (!any) return false; try { return !!document.querySelector('dialog:modal'); } catch (e) { return true; } };
// 12-12 使用者：四個真人玩「開局會卡、後面順」→ 本機重現不了：比賽開始後 15 秒記下慢的畫格（每格更新／畫圖各花多久、長工作、伺服器資料間隔），
//   卡得明顯（最慢一格 ≥ 250 ms 或 ≥ 5 格超過 100 ms）才送一筆到錯誤紀錄（遊戲異常／開局卡頓，同一頁只送一次；切到背景就不算）
const START_PERF = { was: false, done: false, on: false, t0: 0, last: 0, frames: 0, n50: 0, n100: 0, worst: 0, slow: [], pu: 0, pr: 0, obs: null, lt: [], rx: 0, gap: 0, off: null, offN: 0, jobs: [], pg: 0, tx: 0 };
// 12-15 開局卡頓還在（手機約 1／3 是更新、畫圖都很小卻停 0.3～2 秒）→ 記下開局 15 秒內在畫格外跑、花超過 30 毫秒的工作（做人物、合成聲音、收資料、預先準備），
//   和每個慢格新編譯幾個畫法、多幾張貼圖，才知道卡在哪一個
function vbPerfJob(name, ms) {
  const S = START_PERF; if (!S.on || !(ms >= 30)) return;
  S.jobs.push([Math.round(performance.now() - ms - S.t0), String(name).slice(0, 16), Math.round(ms)]); S.jobs.sort((x, y) => y[2] - x[2]); S.jobs.length = Math.min(S.jobs.length, 6);
}
globalThis.vbPerfJob = vbPerfJob;
const perfGpu = () => { try { return [renderer.info.programs?.length || 0, renderer.info.memory?.textures || 0]; } catch (e) { return [0, 0]; } };
const perfProg = (n) => { try { return renderer.info.programs.slice(-n).map((p) => { const k = String(p.cacheKey).replace(/onBeforeCompile\([^)]*\)\s*\{\s*\}/g, ''); return k.split(',', 1)[0].slice(0, 9) + '~' + k.slice(-34).replace(/\s+/g, ' '); }).join(' ; '); } catch (e) { return ''; } };   /* 12-29 只多 1～3 種時記下是哪一種（正式站一半的開場停頓都是只多 1 種，不知道是誰） */
// 12-29 iPhone 沒有「長工作」紀錄，停住時分不出是程式卡住還是在等顯示晶片 → 開局 15 秒每 25 毫秒跳一下：停的那段最久多久沒跳（慢格第 9 格）；跟那格一樣長＝程式卡住，很短＝在等晶片
// 12-31 iPhone 開局停頓六成是「更新、畫圖都小、程式卡住、沒有任何工作紀錄」→ 多記兩格：第 10 格＝那張畫面我們的程式總共花多久（含名牌、介面），
//   第 11 格＝程式做完到下一件工作輪得到要多久（瀏覽器排版、把畫面送給顯示晶片）；兩格都小＝卡在畫面以外的背景工作（看 jobs）
function perfPost() {
  const S = START_PERF; if (!S.on) return;
  if (!S.mc) { S.mc = new MessageChannel(); S.mc.port1.onmessage = () => { if (S.pt) S.po = Math.max(S.po, performance.now() - S.pt); S.pt = 0; }; }
  S.pt = performance.now(); S.mc.port2.postMessage(0);
}
function perfBeat() { const S = START_PERF, t = performance.now(); S.bk = Math.max(S.bk, t - S.beat); S.beat = t; }
function startPerfTick(now) {
  const S = START_PERF, live = !!(VM.on && walk.on && !RP.on);
  if (live && !S.was && !S.done) {
    Object.assign(S, { on: true, done: true, t0: now, last: now, frames: 0, n50: 0, n100: 0, worst: 0, slow: [], lt: [], po: 0, pt: 0, rx: VM.wire?.rxAt || 0, gap: 0, off: VM.wire?.offset ?? null, offN: 0, jobs: [], beat: now, bk: 0, bp: 0 }); [S.pg, S.tx] = perfGpu(); clearInterval(S.iv); S.iv = setInterval(perfBeat, 25);
    try { if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) { S.obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) S.lt.push([Math.round(e.startTime - S.t0), Math.round(e.duration)]); }); S.obs.observe({ type: 'longtask' }); } } catch (e) { S.obs = null; }
  }
  S.was = live;
  if (!S.on) return;
  if (document.visibilityState === 'hidden') { startPerfEnd(false); return; }   /* 切到背景：畫格本來就停，不算 */
  const dt = now - S.last; S.last = now; S.frames++;
  if (dt > 5000) { startPerfEnd(false); return; }   /* 12-15：停了好幾分鐘（直拿、鎖畫面但沒切背景）＝不是卡，不算 */
  const [pg, tx] = perfGpu(), dpg = pg - S.pg, dtx = tx - S.tx; S.pg = pg; S.tx = tx;
  perfBeat(); const bk = Math.round(S.bp <= dt * 1.2 ? Math.max(S.bk, S.bp) : S.bk); S.bp = S.bk; S.bk = 0;   /* 連前一格一起看：卡住時瀏覽器會先補跑一格時間舊的，那格就把紀錄用掉了 */
  const po = Math.round(Math.max(S.po, S.pt ? performance.now() - S.pt : 0)); S.po = S.pt = 0;
  if (dt > 50) S.n50++;
  if (dt > 100) { S.n100++; S.slow.push([Math.round(now - S.t0), Math.round(dt), String(VM.phase || '').slice(0, 6), Math.round(S.pu), Math.round(S.pr), dpg, dtx, dpg > 0 && dpg < 4 ? perfProg(dpg) : '', bk, Math.round(PERF_WK), po]); S.slow.sort((x, y) => y[1] - x[1]); S.slow.length = Math.min(S.slow.length, 6); }
  S.worst = Math.max(S.worst, dt);
  const w = VM.wire; if (w) { if (w.rxAt && w.rxAt !== S.rx) { if (S.rx) S.gap = Math.max(S.gap, w.rxAt - S.rx); S.rx = w.rxAt; } if (w.offset != null && S.off != null && Math.abs(w.offset - S.off) > 100) S.offN++; if (w.offset != null) S.off = w.offset; }
  if (now - S.t0 >= 15000 || !live) startPerfEnd(live);
}
function startPerfEnd(send) {
  const S = START_PERF; S.on = false; clearInterval(S.iv); try { S.mc?.port1.close(); } catch (e) { /* ignore */ } S.mc = null; try { S.obs?.disconnect(); } catch (e) { /* ignore */ } S.obs = null;
  if (!send || !(S.worst >= 250 || S.n100 >= 5)) return;
  const lt = S.lt.slice().sort((x, y) => y[1] - x[1]), real = [...(VM.team?.[0] || []), ...(VM.team?.[1] || [])].filter((id) => !VM.ai?.has(id)).length;
  globalThis.errReport?.note('game', '開局卡頓', {
    worst: Math.round(S.worst), n50: S.n50, n100: S.n100, fps: Math.round(S.frames / Math.max(1, (S.last - S.t0) / 1000)),
    slow: S.slow,   /* [開局第幾 ms, 這格幾 ms, 比賽階段, 上一格更新 ms, 上一格畫圖 ms, 這段新編譯幾個畫法, 多幾張貼圖, 是哪幾種, 程式最久多久沒動, 那張我們的程式總共幾 ms, 做完到輪得到下一件幾 ms]：更新、畫圖都小＝卡在別的地方（收資料、建角色、瀏覽器整理記憶體） */
    jobs: S.jobs.length ? S.jobs : null,   /* [開局第幾 ms 開始, 哪種工作, 花幾 ms] */
    lt: lt.length ? { n: lt.length, sum: lt.reduce((a, x) => a + x[1], 0), top: lt.slice(0, 5) } : null,
    real, ai: VM.ai?.size || 0, srv: VM.hostId === 'srv' ? 1 : 0, host: VM.host ? 1 : 0, gap: Math.round(S.gap), offN: S.offN,
    phone: PHONE_VIEW ? 1 : 0, q: typeof quality === 'string' ? quality : '', lite: typeof gameLite === 'number' ? gameLite : -1, pr: +renderer.getPixelRatio().toFixed(2)
  }, true);   // true＝不急，跟打完那包或離開時一起送
}
// 12-16 使用者「看整個遊戲怎麼更即時更順暢」：以前只有開局 15 秒的紀錄，比賽中途卡不卡、伺服器資料斷斷續續、載入幾秒都看不到 →
//   整場記下來，打完送一筆（遊戲異常／比賽順暢度）。明顯不順（平均 < 40 格、卡 ≥ 0.25 秒兩次、資料停 ≥ 0.6 秒三次、載入 > 25 秒）一定送，順的只抽 1／10（省流量）
let PERF_WK = 0;   // 12-17：上一格遊戲自己花幾 ms（更新＋畫圖指令；不含等顯示卡、瀏覽器）
const MATCH_PERF = { on: false, wk: 0, wn: 0, dl: 0, dn: 0, dms: 0, d20: 0, m33: 0, t0: 0, last: 0, ms: 0, frames: 0, n100: 0, n250: 0, worst: 0, b: [0, 0, 0, 0, 0], rx: 0, gapN: 0, gapMax: 0, load: 0, calmN: 0, latT: 0, stop: [0, 0, 0, 0], ps: [0, 0], psOn: false, skip: false };
/* 12-21 使用者「不影響手感的可以做」（手機不燙）：電腦量不到手機溫度，安卓（Chrome）讀得到電量 → 每場開打記一次電量、結束再記一次，
   沒在充電的場次把「這場掉幾 %、打了幾分鐘」放進比賽順暢度紀錄（info.bat），之後比較每次改動有沒有比較省電。iPhone 讀不到電量就不記。只讀、不影響遊戲 */
// 12-29 iPhone 當掉多半是這一頁打了很久以後 → 手機自己存的「還開著」記號多四樣：gn 這一頁第幾場、gs 這場打了幾秒、gl 這一頁最多降過幾級、gm 顯示卡裡的 [幾何, 貼圖] 幾個。
//   只有當掉後重開才跟著那一筆一起送，平常不送
if (globalThis.errReport) globalThis.errReport.more = () => { const M = MATCH_PERF, m = renderer.info.memory; M.low = Math.max(M.low || 0, gameLite); return { gn: M.nth || undefined, gs: M.on ? Math.round(M.ms / 1000) : undefined, gl: M.low, gm: [m.geometries, m.textures] }; };
function batStart(M) {
  M.bat0 = null; M.batO = null;
  try { navigator.getBattery?.().then((b) => { if (!M.on) return; M.batO = b; M.bat0 = { l: b.level, ch: b.charging }; }).catch(() => {}); } catch (e) { /* 讀不到就不記 */ }
}
function batEnd(M, min) {
  try { const b = M.batO, s = M.bat0; if (!b || !s || s.ch || b.charging || !(min > 0)) return null; return { d: +((s.l - b.level) * 100).toFixed(1), m: min }; } catch (e) { return null; }
}
function matchPerfTick(now) {
  const M = MATCH_PERF, over = !VM.on || VM.phase === 'over', live = !over && !!(walk.on && !RP.on) && document.visibilityState !== 'hidden';
  if (!M.on) { if (live) Object.assign(M, { on: true, t0: now, last: now, ms: 0, frames: 0, n100: 0, n250: 0, worst: 0, b: [0, 0, 0, 0, 0], rx: VM.wire?.rxAt || 0, gapN: 0, gapMax: 0, load: Math.round(now), frz: 0, frzMax: 0, wk: 0, wn: 0, dl: 0, dn: 0, dms: 0, d20: 0, m33: 0, calmN: 0, latT: 0, stop: [0, 0, 0, 0], ps: [0, 0], psOn: false, skip: true, nth: (M.nth || 0) + 1 }); globalThis.NETLAG?.reset(); batStart(M); globalThis.vbTouchStat?.(); return; }
  if (over) { matchPerfEnd(); return; }
  const dt = now - M.last; M.last = now;
  if (live && dt > 1000 && dt < 15000) { M.frz++; M.frzMax = Math.max(M.frzMax, dt); }   /* 12-23 手機當掉：比賽中整個停住 1～15 秒以前直接跳過、完全沒記（切背景會先結束這段紀錄，不會算進來）*/
  if (!live || dt > 1000) { M.rx = VM.wire?.rxAt || 0; M.skip = true; return; }   /* 看精華、切背景、鎖畫面：不算；skip＝回來後第一張畫面跟離開前隔很久，也不算停住（12-25 以前會算進去） */
  M.frames++; M.ms += dt; M.worst = Math.max(M.worst, dt);
  if (now - M.latT > 2000) { M.latT = now; try { if (VM.hostId && NET.lat.has(VM.hostId)) globalThis.NETLAG?.add(globalThis.NETLAG.lat, NET.lat.get(VM.hostId)); } catch (e) { /* ignore */ } }   /* 每 2 秒記一次到伺服器的單程延遲 */
  if (PHONE_VIEW && phoneCalm()) M.calmN++;   /* 12-22 使用者「6v6 真人稍微有點卡」：手機整場一直 30 格（m33 90%+、遊戲自己只花 8 ms）是手機自己鎖（省電模式）還是「等球」判斷卡住 → 記這場有幾 % 的格被算成等球 */
  if (!(M.frames & 63)) M.who = { real: [...(VM.team?.[0] || []), ...(VM.team?.[1] || [])].filter((id) => !VM.ai?.has(id)).length, ai: VM.ai?.size || 0, six: VM.six ? 1 : 0, n: (VM.team?.[0]?.length || 0) + (VM.team?.[1]?.length || 0) };   /* 12-17 打完時隊伍已清空（以前記成 12 真人 0 電腦）→ 比賽中先記 */
  M.b[dt <= 20 ? 0 : dt <= 40 ? 1 : dt <= 70 ? 2 : dt <= 150 ? 3 : 4]++;
  if (dt > 100) M.n100++; if (dt > 250) M.n250++; if (dt > 31 && dt < 36) M.m33++;
  const w = VM.wire; if (w && !VM.host && w.rxAt && w.rxAt !== M.rx) { if (M.rx && !M.skip) { const g = w.rxAt - M.rx; M.gapMax = Math.max(M.gapMax, g); if (g > 600) M.gapN++; if (g >= 2000) { const i = g >= 5000 ? 2 : 0; M.stop[i]++; M.stop[i + 1] += g; } } M.rx = w.rxAt; M.skip = false; }
  if (VM.netPaused) { if (!M.psOn) M.ps[0]++; M.ps[1] += dt; } M.psOn = !!VM.netPaused;   /* 整房一起暫停（全部真人同時沒回應）：暫停時伺服器照樣每 0.4 秒送畫面，上面的「資料停住」看不出來 */
}
// 12-25 使用者「今天伺服器真的很不穩定一直發生斷線」：以前資料停住 2～5 秒，要停三次或剛好抽到那場才看得到；整房暫停完全沒記 → 有發生就送一筆，只有次數和秒數
//   d2＝停 2～5 秒 [幾次, 共幾秒]、d5＝停 5 秒以上、ps＝整房暫停、left＝停著等不到、最後離開時已經停了幾秒
function matchStopNote(why) {
  const M = MATCH_PERF, s = (x) => Math.round(x / 100) / 10, left = !VM.host && !M.skip && M.rx && M.last - M.rx >= 2000 ? s(M.last - M.rx) : 0, [a, am, b, bm] = M.stop;
  if (!a && !b && !M.ps[0] && !left) return;
  globalThis.errReport?.note('net', '比賽中停住', { ...(a ? { d2: [a, s(am)] } : {}), ...(b ? { d5: [b, s(bm)] } : {}), ...(M.ps[0] ? { ps: [M.ps[0], s(M.ps[1])] } : {}), ...(left ? { left } : {}), min: +(M.ms / 60000).toFixed(1), six: M.who?.six ?? -1, end: why });
}
let GPU_NAME = null;
function gpuName() {   /* 12-22 電腦版 6v6 掉到 20～30 格：分辨是跑在內顯還是獨顯 → 記 WebGL 顯示卡名稱（短字串，不含個人資料） */
  if (GPU_NAME != null) return GPU_NAME;
  GPU_NAME = '';
  try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); if (x) GPU_NAME = String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL) || '').replace(/ANGLE \(|\)$/g, '').replace(/\s*Direct3D.*$/, '').slice(0, 60); } catch (e) { /* 讀不到就不記 */ }
  return GPU_NAME;
}
function netLagInfo() {
  try {
    const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
    const L = globalThis.NETLAG; if (!L || !L.gap.length && !L.ack.length && !L.lat.length) return {};
    return { nl: { lat: [q(L.lat, 0.5), q(L.lat, 1)], ack: [q(L.ack, 0.5), q(L.ack, 1), L.ack.length, L.abandon], gap: [q(L.gap, 0.5), q(L.gap, 0.9), q(L.gap, 0.99), L.gap.length] } };   /* 延遲單程 ms [中位, 最大]；擊球確認 ms [中位, 最大, 次數, 放棄]；伺服器畫格間隔 ms [p50, p90, p99, 格數] */
  } catch (e) { return {}; }
}
function matchPerfEnd(why = 'over') {
  const M = MATCH_PERF; M.on = false; matchStopNote(why);
  if (M.ms < 30000) return;   /* 不到 30 秒（馬上離開、練習一下）不算 */
  const tb = globalThis.vbTouchStat?.() || null, tbBad = !!tb && (tb.cancel || 0) + (tb.jcancel || 0) + (tb.gone || 0) + (tb.stale || 0) >= 3;   /* 手機按鍵斷觸的場次一定送；12-23 lost 不再算（cd7fb36 起手指追蹤被收走不會中斷動作），改算 gone＝放開沒收到 */
  const fps = M.frames / (M.ms / 1000), bad = fps < 40 || M.n250 >= 2 || M.gapN >= 3 || M.load > 25000 || M.frz > 0 || tbBad;
  /* 12-17 使用者「你不能直接幫我測試嗎」：測試站的手機每場都送（不抽樣、不用按測效能），直接送到正式站的回報接口（測試站自己的沒存）；多記地圖、人數 */
  const testSite = /\.pages\.dev$/.test(location.hostname);
  const h8 = (new Date().getUTCHours() + 8) % 24, k = !bad ? 10 : h8 >= 17 || h8 < 1 ? 3 : 1;   /* 12-28 流量：這種紀錄資料庫一小時只留 30 筆，傍晚到半夜一小時送上百次、多的白寫 → 那段時間不順的也只抽 1／3；k＝這一筆代表幾場，算比例時要乘 */
  if (!testSite && Math.random() * k >= 1) return;
  const who = M.who || {}; M.who = null;
  const bat = batEnd(M, +(M.ms / 60000).toFixed(1));
  const info = {
    bad: bad ? 1 : 0, k, min: +(M.ms / 60000).toFixed(1), fps: Math.round(fps), n100: M.n100, n250: M.n250, worst: Math.round(M.worst), ...(M.frz ? { frz: [M.frz, Math.round(M.frzMax)] } : {}),   /* frz＝停 1 秒以上 [幾次, 最久 ms] */
    dr: M.dms > 0 ? Math.round(1000 * M.dn / M.dms) : null, d20: Math.round(100 * M.d20 / Math.max(1, M.dn)),   /* 真的畫的張數；兩張隔超過 20 ms 的占幾 % */
    b: M.b,   /* 每格花幾 ms 的格數：≤20、≤40、≤70、≤150、更久 */
    wk: M.wn ? +(M.wk / M.wn).toFixed(1) : null, m33: Math.round(100 * M.m33 / Math.max(1, M.frames)), undo: perf.undo || 0, low: Math.max(M.low || 0, gameLite) || undefined,   /* low：這一頁最多降過幾級，跟閃退紀錄的 gl 同一種算法才能比（12-31：拿 lite＝結束時第幾級去比，差點誤判成降級害的） */   /* 12-17：遊戲自己每格幾 ms；剛好 33 ms 的格占幾 %（高＋wk 小＝手機自己鎖 30）；降畫質沒用退回幾次 */
    gapN: M.gapN, gapMax: Math.round(M.gapMax), load: Math.round(M.load / 100) / 10,   /* 伺服器資料停超過 0.6 秒幾次、最久；開頁到開打幾秒 */
    real: who.real ?? -1, ai: who.ai ?? -1, six: who.six ?? -1, end: why, srv: VM.hostId === 'srv' ? 1 : 0, host: VM.host ? 1 : 0, rk: netRanked() ? 1 : 0,
    phone: PHONE_VIEW ? 1 : 0, q: typeof quality === 'string' ? quality : '', lite: typeof gameLite === 'number' ? gameLite : -1, pr: +renderer.getPixelRatio().toFixed(2),
    map: typeof MAPX !== 'undefined' ? MAPX.kind || 'gym' : '', n: who.n ?? -1, ...netLagInfo(), ...(gpuName() ? { gpu: gpuName() } : {}), ...(PHONE_VIEW ? { calm: Math.round(100 * M.calmN / Math.max(1, M.frames)) } : {}), ...(tb ? { tb } : {}), ...(bat ? { bat } : {})
  };
  if (testSite) { try { fetch('https://playone.fyi/api/log', { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ver: 'test-perf', dev: BIG_TOUCH ? 'pad' : PHONE_VIEW ? 'phone' : 'pc', env: 'test', items: [{ kind: 'game', msg: '比賽順暢度', stack: '', page: 'gym', n: 1, ctx: info }] }) }).catch(() => {}); } catch (e) { /* ignore */ } }
  else globalThis.errReport?.note('game', '比賽順暢度', info);
}
/* 12-17 使用者測完兩場都沒收到：只有「比賽打完」才送，中途離開、關頁面、切到別的 App（手機常見）都沒送 → 這些時候也送（end 記 leave／hide）；
   切回來繼續打會重新開始算一段 */
addEventListener('pagehide', () => { try { if (MATCH_PERF.on) matchPerfEnd('leave'); } catch (e) { /* ignore */ } });
document.addEventListener('visibilitychange', () => { try { if (document.hidden && MATCH_PERF.on) matchPerfEnd('hide'); } catch (e) { /* ignore */ } });
function tick(now) {
  if (window.__pageFreed) return;   /* 12-28 離開球館、記憶體還掉了（18-z-leave-free）：已經排好的最後一張不要再畫，會冒假的錯誤 */
  requestAnimationFrame(tick); now = now || performance.now();
  try { startPerfTick(now); } catch (e) { START_PERF.on = false; }   /* 紀錄本身出錯不能影響遊戲 */
  try { matchPerfTick(now); } catch (e) { MATCH_PERF.on = false; }
  try { walkPauseHeal(now); } catch (e) { /* ignore */ }   /* 12-17 暫停卡住自動放開（05-walk.js） */
  /* 12-17 使用者「怎麼讓手機更不燙」選「不在比賽時少畫幾張」：手機在看精華、選位、比賽結束、開著選單、還沒開打在球館走動時每秒 30 張（顯示卡工作少一半）；
     比賽、練習中照舊 60（使用者：固定 30「體感會變很難玩」） */
  if (PHONE_VIEW) { if (now < PHONE_PACE.next - 2) return; PHONE_PACE.next = Math.max(Math.min(PHONE_PACE.next, now) + (phoneCalm() ? 1000 / 30 : 1000 / 60), now); }   /* 12-28 Math.min＝早到一點點（2 ms 內）就算準時：以前螢幕只要比 60 快一點（60.2 Hz）會越積越早，每幾秒固定漏畫一張 */
  const w0 = performance.now(); fpsTick(now); frameT = now; drawFrame(false); PERF_WK = performance.now() - w0; if (START_PERF.on) perfPost();
  if (MATCH_PERF.on) { const M = MATCH_PERF, g = now - M.dl; M.dl = now; M.wk += PERF_WK; M.wn++; if (g < 1000 && walk.on && !RP.on && !phoneCalm()) { M.dn++; M.dms += g; if (g > 20) M.d20++; } }   /* 12-28 真的畫了幾張（fps 數的是螢幕更新次數，120 Hz 的手機會記成 75～120） */
  if (PROBE.k) PROBE.step(now);
}
/* 12-17 使用者「讓手機在不燙、不影響畫面、不影響手感的情況下達到 fps 穩定 50～60」：
   電腦上量不出手機顯示卡的瓶頸（降解析度 1.6→1.2 只快 2 ms，不像是卡在畫素）→ 測試站手機加「測效能」鍵：打球中按一下，約 30 秒輪流
   A 正常／B 不畫人物／C 不畫場地／D 解析度一半／E 完全不畫 3D／F 藏所有按鍵介面／A 再一次，每段 4 秒量平均每格、遊戲自己花的 ms，
   結果顯示在畫面上，也送一筆錯誤紀錄（遊戲異常／效能分段）→ 看哪一塊最貴就只砍那一塊。只在測試站出現，正式站沒有這個鍵 */
const PROBE = { k: '', i: 0, t0: 0, last: 0, n: 0, ms: 0, wk: 0, slow: 0, res: [], hid: [], pr: 0, css: null, seq: ['A', 'B', 'C', 'D', 'E', 'F', 'A'],
  NAME: { A: '正常', B: '不畫人物', C: '不畫場地', D: '解析度一半', E: '不畫3D', F: '藏介面' },
  start(now) { if (this.k) return; this.res = []; this.i = 0; this.begin(now); },
  begin(now) {
    const k = this.k = this.seq[this.i]; Object.assign(this, { t0: now, last: now, n: 0, ms: 0, wk: 0, slow: 0 });
    if (k === 'D') { this.pr = renderer.getPixelRatio(); renderer.setPixelRatio(this.pr / 2); }
    if (k === 'F') { this.css = document.createElement('style'); this.css.textContent = 'body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}'; document.head.appendChild(this.css); }
  },
  finish(now) {
    const k = this.k; this.res.push([k, +(this.ms / Math.max(1, this.n)).toFixed(1), +(this.wk / Math.max(1, this.n)).toFixed(1), Math.round(100 * this.slow / Math.max(1, this.n))]);
    if (k === 'D') renderer.setPixelRatio(this.pr);
    if (k === 'F' && this.css) { this.css.remove(); this.css = null; }
    if (++this.i < this.seq.length) { this.begin(now); return; }
    this.k = '';
    const txt = this.res.map(([k, f, w, s]) => `${this.NAME[k]} ${Math.round(1000 / f)} 格（每格 ${f} ms、遊戲 ${w}、卡 ${s}%）`).join('\n');
    toast('效能分段：\n' + txt, 20000); try { $('toast').style.whiteSpace = 'pre-line'; } catch (e) { /* ignore */ }
    const info = { r: this.res, lod: typeof realLodMode === 'function' ? realLodMode() : -1, n: VM.on ? (VM.team?.[0]?.length || 0) + (VM.team?.[1]?.length || 0) : 0, map: typeof MAPX !== 'undefined' ? MAPX.kind || '' : '', q: typeof quality === 'string' ? quality : '', lite: gameLite, pr: +renderer.getPixelRatio().toFixed(2), w: innerWidth, h: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent.replace(/^.*?\(/, '').slice(0, 90) };
    /* 12-17 測試站自己的 /api/log 沒有資料庫金鑰（測試站的回報從來沒存進去）→ 測試站直接送到正式站的回報接口（接口本來就收 pages.dev 來的、env 記成 test） */
    if (/\.pages\.dev$/.test(location.hostname)) { try { fetch('https://playone.fyi/api/log', { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ver: 'test-probe', dev: BIG_TOUCH ? 'pad' : 'phone', env: 'test', items: [{ kind: 'game', msg: '效能分段', stack: '', page: 'gym', n: 1, ctx: info }] }) }).catch(() => {}); } catch (e) { /* ignore */ } }
    else try { globalThis.errReport?.note('game', '效能分段', info); } catch (e) { /* ignore */ }
  },
  step(now) {
    const dt = now - this.last; this.last = now;
    if (now - this.t0 > 600 && dt < 500 && !RP.on && !phoneCalm()) { this.n++; this.ms += dt; this.wk += PERF_WK; if (dt > 20) this.slow++; }   /* 每段前 0.6 秒不算（切換後穩定一下）；得分重播、選單這些不是在打球的不算 */
    if (this.ms >= 4000 || now - this.t0 > 15000) this.finish(now);
  },
  pre() {
    const k = this.k; if (k !== 'B' && k !== 'C') return; this.hid.length = 0;
    const isAv = (o) => o.children.some((c) => c.name === 'Humanrig');
    if (k === 'B') scene.traverseVisible((o) => { if (isAv(o)) this.hid.push(o); });
    else for (const o of scene.children) { let av = false; o.traverse((c) => { if (!av && (c.name === 'Humanrig' || (typeof balls !== 'undefined' && balls.some((b) => b.m === c)))) av = true; }); if (o.visible && !av && !o.isCamera && !o.isLight) this.hid.push(o); }
    for (const o of this.hid) o.visible = false;
  },
  post() { for (const o of this.hid) o.visible = true; this.hid.length = 0; },
};
(function probeBtnInit() {
  let test = false; try { test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname); } catch (e) { /* ignore */ }
  if (!test || !(PHONE_VIEW || BIG_TOUCH) || typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; el.textContent = '測效能';
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 112px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif';
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (PROBE.k) return; toast('測效能中，約 30 秒，畫面會閃，先別動', 3000); PROBE.start(performance.now()); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    testDock(el);   /* 12-18 收進「測試」那一顆（02-render-setup.js testDock） */
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 12-23 訪客試玩最後一步（js/trial-steps.js）：登入後第一次自己上場打真的比賽。自訂房間、只跟電腦打也算；練習（含新手教學）、體驗場、旁觀不算
let realTold = false;
function realStep() {
  if (realTold || !VM.on || TRIAL || VS_AI || vmIsPractice() || vmTeamOf(vmMe()) < 0) return;
  realTold = true; trialStep('real');   // 一頁叫一次就好；沒體驗過的人由 trial-steps.js 擋掉
}
function drawFrame(force) {
  if (CREATOR_SHOT) return; // 拍照模式由 prepareCreatorShot 單次繪製，不進遊戲更新。
  const now = performance.now(), rawDt = (now - lastT) / 1000, dt = Math.min(0.05, rawDt); lastT = now;   /* rawDt：沒限制的每格時間，給 watchPerf 判斷卡不卡 */
  if (mode === 'plan' || !state) return;
  const held = TRIAL || ONE_RALLY ? teachTick(dt) : (stuckLobby(), SRVT) ? srvtTick() : BLKT ? blktTick(dt) : spkTick(dt);   /* 體驗場、新手教學的攻擊段暫停：這一格只畫圖，什麼都不更新（13-z-trial-teach.js、13-z-spike-teach.js） */
  if (RP.on) try { updateReplay(RP.hl && !RP.hl.rec ? Math.min(0.1, rawDt) : dt); } catch (e) { console.error('[重播] 播到一半出錯', e); hlAbort(); globalThis.errReport?.note('game', '重播播到一半出錯，已收掉', { e: String(e && e.stack || e).slice(0, 300) }); }   /* 12-28 馬上收掉回現場（以前每格都錯、畫面和按鍵卡住，要等重播時間到）；只記一筆，不跳紅框（會蓋住按鍵） */   /* 12-26 比賽中的精華照真的時間播：一秒不到 20 張的裝置以前播得比較慢，下一球要發了還沒播完就被切掉 */
  else if (walk.on) { if (held) { /* 停著 */ } else { if (window.__rkOn) rkUpdate(dt); else { updateWalk(dt); netGateMe(); } watchPerf(rawDt); } } else { if (moveEditCam(dt)) renderUntil = Math.max(renderUntil, now + 200); controls.update(); }
  frameNo++;
  ambTick();   /* 觀眾、DJ、練習 lo-fi（11-z-ambience.js） */
  const e = camera.matrixWorld.elements, pr = camera.projectionMatrix.elements;
  const key = e[12].toFixed(3) + e[13].toFixed(3) + e[14].toFixed(3) + e[8].toFixed(4) + e[9].toFixed(4) + e[10].toFixed(4) + pr[8].toFixed(4) + pr[9].toFixed(4) + pr[0].toFixed(4);
  const camMoved = key !== lastCamKey; lastCamKey = key;
  const spinning = !reduceMotion && spinners.some((s) => s.parent && s.parent.parent);
  if (!force && !walk.on && !camMoved && now > renderUntil && !(spinning && frameNo % 2 === 0)) return;
  const cp = camera.position;
  const { H } = state.building;
  walls.forEach((wl, i) => { if (window.__rkOn) { const [nx, nz] = wl.userData.normal, [wx, wz] = wl.userData.center; wl.visible = (cp.x - wx) * nx + (cp.z - wz) * nz < 0.2; } else wl.visible = walk.on || (typeof wallVisible === 'function' ? wallVisible(wl, i, cp) : true); });
  if (roof) roof.visible = (walk.on && !RP.on && !CLS.on) || cp.y < H + 0.5;
  for (const r of zoneRoofs) r.visible = walk.on && !RP.on;
  buildingGroup.matrixWorldAutoUpdate = buildingGroup.visible; zonesGroup.matrixWorldAutoUpdate = zonesGroup.visible;   /* 12-17「盡量減少運算」：體育館、沙灘把練球室整棟藏起來（約 700 個零件），藏著的不用每格重算位置；變回看得到就照常算 */
  if (ceilingGroup && RP.on) ceilingGroup.visible = cp.y < H + 0.5;
  if (!reduceMotion) for (const s of spinners) if (!walk.off.has(s.userData.spinOf)) s.rotation.y += 0.01;
  if (walk.on && !held) { roomKeepSpectatorOut(); staTick(dt); stowSync(); if (!RP.on) renderCamView(now); netTick(dt, now); rkSpecStep(dt); try { vmUpdate(dt); } catch (e) { if (!(now - (drawFrame.vmErrAt || -1e9) < 10000)) { drawFrame.vmErrAt = now; setTimeout(() => { throw e; }); } } }   /* 12-16 使用者「積分賽開場後沒辦法移動」：比賽更新出錯以前整格後面都跳過（畫面停住像動不了）→ 照樣往下畫，錯誤 10 秒回報一次 */
  if (walk.on && !held) { realStep(); updateBalls(dt); }
  if (walk.on && !held) { const t = vmWireNow(); recTick(t); hlTick(t); selfRec(t); }   /* 12-21 使用者「回放球落地之後都會瘋狂彈」：以前在更新球之前錄，伺服器的球路剛收到、球還在伺服器的高度（沙灘沒陷進沙、體育館落地低彈沒壓低），下一格才擺回畫面上的位置 → 錄到的球在兩個高度之間跳。改成球更新完（跟畫面一樣的位置）才錄 */
  vbTrailStep(dt);   /* 球的軌跡光帶 */
  moveFxStep(dt);   /* 每個動作自己的特效（07-z-move-fx.js） */
  if (walk.on && !held) { vmWireTick(); vm2Home(); }   /* 2 對 2 每球開始回到自己的位置 */
  if (!held && !window.__rkOn) netGateStep(dt);   /* 12-25 人不能穿過網子：最後一關（07-z-net-gate.js） */
  fpWarmTick();   /* 12-29 第一人稱自己的身體先準備好（11-z-fp-warm.js） */
  const tp = walk.on && !CLS.on && tpBegin(dt);
  if (CLS.on) { if (TP.av) TP.av.g.visible = TP.ball.visible = false; hands.visible = false; clsFrame(dt); }   /* 12-23 排球小教室：自己的鏡頭（13-z-classroom.js） */
  if (walk.on) { fpHitStep(dt); vbChgPlace(); xhairPlace(); if (hands.visible) { fpArmLook(); fpRealArms(); } }   /* 第一人稱的手照自己的角色（只在畫面端做，伺服器不需要） */
  batchSync();   /* 場館零件合併（03-z） */
  hideOccluders(window.__rkOn && RK.P[RK.my] && RK.P[RK.my].av ? RK.P[RK.my].av.g.position : tp && TP.av ? TP.av.g.position : null);
  const perfA = START_PERF.on ? performance.now() : 0; if (perfA) START_PERF.pu = perfA - now;   /* 開局卡頓紀錄：這一格更新花多久 */
  const fpsOn = !!FPS.el && !FPS.el.hidden, fA = fpsOn ? performance.now() : 0;   /* 12-17 使用者「還是一樣卡、一樣燙」：顯示 FPS 時多量這一格更新／畫圖／名牌各花幾 ms、下幾次畫圖指令，手機上直接看是哪一塊慢 */
  if (fpsOn) { FPS.dn++; FPS.u += fA - now; renderer.info.autoReset = false; renderer.info.reset(); } else if (!renderer.info.autoReset) renderer.info.autoReset = true;
  const late = !force && !RP.on && gpuLate(now);   /* 顯示晶片還在畫 0.1 秒前的：這格先不畫（11-z-gpu-queue.js） */
  const cover = entryCovered(); const paint = !late && !GLC.isContextLost() && !hlCovered() && (force || RP.on || now - PHONE_PACE.paint >= 120 || (cover ? TMAP.want.length > 0 : !PHONE_VIEW || !panelCovers()));   /* 精華重播（錄影）時照常畫；12-10 WebGL 被收回時不畫（畫了 three.js 會讀不到編譯結果而丟錯），還回來再畫 */   /* 精華重播（錄影）時照常畫 */
  if (paint) {
    PHONE_PACE.paint = now;
    /* 12-17 使用者「手機人物會一直閃、衣服微微亮一下暗一下」：手機一開始就陰影隔一張才重算 → 人在動時影子每一張都跳一下（實測移動 5 cm，沒重算那張差 391 個像素、亮暗整個反過來）
       → 改成跟降畫質階梯一樣：比賽中真的卡、降到第 2 階才隔一張（手機、電腦都是） */
    if (PHONE_VIEW) { /* 12-17 手機不算陰影（02-render-setup） */ } else if (gameFast && gameLite >= 2) { renderer.shadowMap.autoUpdate = false; if (PHONE_PACE.shadow++ % 2 === 0) renderer.shadowMap.needsUpdate = true; } else renderer.shadowMap.autoUpdate = true;   /* 電腦比賽中自動降畫質第 2 階也隔一張（02-render-setup watchPerf） */
    vmWireRender(true); netPocketDraw(true);
    lensUpdate();
    if (PROBE.k !== 'E') { if (TMAP.want.length) tmapSnap(); PROBE.pre(); renderScene(); PROBE.post(); }
    gpuMark(now);
    netPocketDraw(false); vmWireRender(false);
    hlShot();   /* 12-26 精華轉場：拿剛畫好的這一張來剪（09-y-hl-wipe.js） */
  }
  if (perfA) START_PERF.pr = performance.now() - perfA;   /* 這一格畫圖花多久 */
  const fB = fpsOn ? performance.now() : 0; if (fpsOn) { FPS.r += fB - fA; if (paint) { FPS.calls += renderer.info.render.calls; FPS.pn++; } }
  chatBubbleStep();
  /* 12-17「盡量減少運算」：名牌的 labelRenderer 會把整個場景（約 3000 個零件）的位置再算一遍，剛畫完 3D 時已經算過了 → 這格有畫就不重算，只補剛移過的聊天泡泡 */
  if (paint) { const au = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false; try { for (const b of chatBubbles.values()) b.label.updateMatrixWorld(); labelRenderer.render(scene, camera); } finally { scene.matrixWorldAutoUpdate = au; } }
  else if (!late && !cover && !hlCovered()) labelRenderer.render(scene, camera);
  lensLabels();
  if (fpsOn) FPS.l += performance.now() - fB;
  if (walk.on) vbDomFx();
  edgeStep(now);   /* 四周變暗、球在畫面外的光（07-z-edge-cue.js） */
  if (tp) tpEnd();
}


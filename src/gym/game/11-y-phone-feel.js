// ---- 手機手感試玩版（2026-12-26 使用者：「沒有人機合一」「操作不靈活 視角不好看」→「要，先做試玩版」）：只有測試站、手機、第三人稱、比賽中；畫面上「手感 新／舊」隨時換
//   三件事拆開：畫面和搖桿＝朝網子固定（PF.yaw，只有自己拖才轉）；身體和瞄準＝walk.yaw／walk.pitch（判定、別人看到的、伺服器收到的都照舊用這個）；跑起來有一點起步和煞車
//   五顆鍵、判定公式、送出的資料都不改；關掉（舊）＝每個掛點都走原本那一行
//   掛點都寫 typeof pfCam === 'function' && pfCam()：檢查程式常只抽一個函式出來跑，沒有這個檔也要照舊
var PF = { test: false, ask: false, tt: 0, want: false, on: false, live: false, fp: false, yaw: 0, net: 0, off: 0, offT: 0, cam: null, D: 0, p: 0, ay: 0, v: [0, 0], raw: null, ran: false, air: null, jp: null, tilt: 0, gy: 0, ap: 0, hv: null, sk: 0, sv: 0, sp: 0, kk: 0, fk: 0, fv: 0, hb: 0, st: null, nj: null, sj: false, px: 0, pz: 0, dt: 0, bl: null, cmd: null, last: null, wall: null, ice: false, to: null, tw: 0, by: null, bp: 0, p0: 0, fov: 0, hs: 0 };
const PF_C = { fov: 60, fovW: 75, back: 4.2, near: 1.4, high: 1.8, max: 6.6, side: 0.5, y0: 1.35, yk: 0.3, down: -0.1, up: 0.42, lead: 0.2, aim: 0.6, wide: 1, kick: 1.0, acc: 24, brk: 28, plant: 60, set: 0.42, hit: -0.16, dump: 0.35, spray: -0.45, sBack: 2.4, sHigh: 5.2, sFov: 51.5, sLow: 0.13, bHand: 2.3, bFov: 64.7, bBack: 1.55, sSide: 0.7, sPre: 0.42, sPreT: 0.4, sOut: 5, sKick: 0.12, setG: 1.25, focus: 0.75, fDown: 0.17 };   // 12-28 使用者「手機扣球的視角跟視野可以再調整更好」（三種裡選乙）：sPreT＝球快到打點時就先慢慢升高，不再等起跳那 0.3 秒才一口氣升；sLow 0.07→0.13＝再低頭一點，打到時全身、球、對面空的地方都在畫面裡；sOut 7→5＝放回來慢一點。高度、推近多少不變
// bFov 50→52.3、sFov 44→46.1：12-27 使用者「攔網跟打攻擊視角聚焦縮小個5%」（人和手小 5%）；同一天再說「攔網跟扣球如果現在是51.5%的話改成 45%」→ 58.2、51.5（扣球推近 45%；攔網是對著手、量法不同，跟著小一樣多）；12-29 使用者「攔網縮放再拉遠一點點 一點點就好」：bFov 58.2→61.5（手小 6.5%），同一天再說「再遠一點點」→ 64.7（再小 6.5%）；bBack 1.1→1.25：「攔網也要不要拉那麼近啦」「視野再大一點點就好」；12-29 第三次「攔網再遠一點」：前兩次只放寬 bFov，球還高的時候視野本來就開到 75 度、看不出來 → 這次鏡頭真的往後退，bBack 1.25→1.55（手離鏡頭約 1.6→1.9 公尺，小 16%；對面的人只小 7%）；spray＝噴漆往下看多少（腳前約 3.4 公尺的地上；牆比較近就噴牆）
// 只有這個測試網址（連帶編號的部署網址都不算）的手機才有；本機要自己加 ?feel=1／0，平常的檢查照舊量舊手感。回傳 null＝沒有這個功能、true／false＝一開始是新／舊
function pfGate(host, search, phone, saved) {
  const q = /[?&]feel=([01])(?:&|$)/.exec(search || ''), lo = host === 'localhost' || host === '127.0.0.1';
  return phone && ((typeof VBSettings !== 'undefined' && VBSettings.feelLive) || host === 'private-test.volleycourt-static.pages.dev' || (lo && q)) ? (q ? q[1] === '1' : saved !== '0') : null;
}
// 12-27 使用者「手機在各項練習模式下沒有套用新的第三人稱」：以前只認比賽（VM），練習沒有 VM → 場地、哪一邊、球、現在是什麼階段都改從這裡拿
//   練習＝自由練習、專項挑戰、小教室（TUT_COACH）和自己練球（站在排球場上；走出球場照舊的鏡頭）；教練示範時人站在旁邊看，也照舊
function pfPrac() {
  if (VM.on || window.__rkOn) return null;
  if (TUT_COACH.id) return TUT_COACH.court && !TUT_COACH.demoS ? { c: TUT_COACH.court, sg: TUT_COACH.sg } : null;
  if (typeof practiceRoom === 'undefined' || !practiceRoom || TUT_COACH.drill || NET.on || skill.mode) return null;
  const ct = vbCourt(); if (!ct) { PF.psg = null; return null; }
  if (!PF.psg || PF.psg.c !== ct.c || (Math.abs(ct.lx) > 1 && Math.sign(ct.lx) !== PF.psg.sg)) PF.psg = { c: ct.c, sg: Math.sign(ct.lx) || 1 };   // 繞到對面才換邊，站在網子旁邊不來回跳
  return PF.psg;
}
// 手機練習以前一律先給第一人稱（只有比賽先給第三人稱）→ 練習也先給第三人稱（12-29 起電腦、舊手感也一樣，照設定「預設第三人稱」）；看教練示範時照舊第一人稱，自己才不會擋住
function pfPracT() { return !VM.on && !NET.on && !TUT_COACH.demoS && (!!TUT_COACH.id || (typeof practiceRoom !== 'undefined' && practiceRoom)); }
const pfPep = () => !VM.on && !!(VB.npc && vbPep());   // 陪練對碰：對象不一定在網子那邊，照畫面的方向
const pfSolo = () => !VM.on && !TUT_COACH.id;   // 自己練球：沒有教練、沒有隊伍
function pfCt() { return VM.on ? { c: VM.c, sg: vmSide(vmTeamOf(vmMe())) } : pfPrac() || PF.ct; }
const pfNet = () => { PF.ct = pfCt(); return okNetYaw(PF.ct); };   // 面向網子是哪個方向
function pfBall() {   // 現在這一球
  if (VM.on) return VM.ball;
  const ok = (b) => !!b && !b.floorHit && b.rest < 0.3 && balls.includes(b), now = performance.now(), S = VB.setSpot, T = VB.target;
  for (const b of [T && T.b, S && now < S.until ? S.b : null, TUT_COACH.ball]) if (ok(b)) return (PF.pb = b);
  if (ok(PF.pb) && Math.hypot(PF.pb.m.position.x - walk.x, PF.pb.m.position.z - walk.z) < 14) return PF.pb;
  let r = null, d = 12; if (pfSolo()) for (const b of balls) { if (!ok(b) || b.v.lengthSq() < 0.25) continue; const q = Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z); if (q < d) { r = b; d = q; } }
  return (PF.pb = r);
}
function pfPh() {   // 比賽的階段；練習：拿著球＝發球、有球在飛或正在跳＝來回、等下一球＝面向網子等（自己練球、走位課：往哪跑臉就朝哪）
  if (VM.on) return VM.phase; if (walk.hold || walk.jserve || walk.serve) return 'serve';
  return pfBall() || walk.air || walk.jumpPrep || walk.chargeArm ? 'rally' : TUT_COACH.id && TUT_COACH.id !== 'move' ? 'serve' : 'dead';
}
function pfMatch() { return !walk.sit && !LOBBY_MODE && !roomSpectator() && (VM.on ? !!VM.c && !window.VBTutorial?.active && !TUT_COACH.id && !TUT_COACH.drill && vmTeamOf(vmMe()) >= 0 : !!pfPrac()); }
function pfThird() { const k = roomViewLock(); return k ? k === 'third' : TP.manual != null ? TP.manual : !!VBSettings.values.third; }   // 選的是不是第三人稱（跟 tpActive 一樣，但重播、暫停時不變，按鈕的字才不會跳）
function pfCam() { return !!PF && PF.on && walk.on && pfMatch() && tpActive(); }
function pfShow() { return PF.test && PF.ask && walk.on && !window.__rkOn && pfMatch() && roomViewLock() !== 'first'; }   // 按鈕：第一人稱也看得到（手機開賽是第一人稱，不然找不到）；房主規定第一人稱就收起來
const pfLabel = () => (PF.want && pfThird() ? '手感 新' : '手感 舊');   // 第一人稱沒有新手感，所以寫舊
function pfTap() { if (pfThird()) { PF.want = !PF.want; return false; } TOUCH.view = Date.now(); TP.manual = true; PF.want = true; return true; }   // 第一人稱按＝換第三人稱＋新手感（跟「視角」鍵同一個做法）
function pfDir(p) { const c = Math.cos(p); return new THREE.Vector3(-Math.sin(PF.yaw) * c, Math.sin(p), -Math.cos(PF.yaw) * c); }   // 畫面朝哪裡（噴漆、丟道具的拖曳用這個，不用身體的方向）
function pfFace() { walk.yaw = PF.yaw; camera.rotation.y = PF.yaw; }   // 揮拳那一下身體轉向畫面：看哪裡打哪裡（camera＝眼睛，挑臉、肩膀、肚子要用；下一格照常重算）
function pfKeep() { return !!(walk.hold || walk.serve || walk.jserve || walk.setAim || walk.setQ || SETM.m || walk.turn || walk.emote || walk.dive || walk.down > 0); }   // 方向是玩家自己在管（或不能轉）：不幫忙轉
function pfBusy() { return !!(walk.air || walk.jumpPrep || walk.setAim || walk.setQ || walk.recv || walk.swing || walk.charge || walk.chargeArm || walk.dive || walk.down > 0 || walk.jserve || walk.tossChg || SETM.m); }
function pfSnap() { PF.bl = VIEW_SNAP.f >= 0 ? { t: 0, p: VIEW_SNAP.pos.clone(), q: new THREE.Quaternion().setFromRotationMatrix(VIEW_SNAP.inv.clone().invert()) } : null; }
function pfCut() {   // 換邊、被排位置（一格超過 1.5 公尺）、剛進來：一次切過去，不掃過去。畫的時候也問一次：位置常在這一格後半才被改
  const n = pfNet(); if (PF.live && pfSolo() && Math.abs(okAng(n - PF.net)) > 1) { PF.off = okAng(PF.yaw - n); PF.net = n; }   // 自己繞到對面：畫面不轉，只是換邊
  if (PF.live && Math.abs(okAng(n - PF.net)) <= 1 && Math.hypot(walk.x - PF.px, walk.z - PF.pz) <= 1.5) return false;
  PF.off = !PF.live && PF.fp ? okAng(walk.yaw - n) : 0;   // 從第一人稱換過來：先看原本看的那邊
  Object.assign(PF, { live: true, fp: false, net: n, yaw: n + PF.off, offT: 0, ay: 0, cam: null, bl: null, v: [0, 0], ran: false, cmd: null, last: null, wall: null, ice: false, to: null, by: null, tilt: 0, gy: 0, ap: 0, hv: null, sk: 0, sv: 0, sp: 0, kk: 0, fk: 0, fv: 0, hb: 0, fov: 0, hs: 0, st: null, nj: null, sj: false, px: walk.x, pz: walk.z }); return true;
}
// 12-26 使用者「可以給它們試用然後 再跳出去 看他們要不要」：還沒選過的人第一場自動用新版；打滿一分鐘記下來，回大廳就問（js/feel-ask.js）。選過以後右上角的鈕收起來，改在設定裡換
function pfTry(dt) {
  if (!PF.ask || !VM.on || !pfMatch() || !pfThird() || walk.paused || RP.on) return;
  if (PF.tt < 60 && (PF.tt += dt) >= 60) try { localStorage.setItem('vb.feelTried', '1'); } catch (er) { /* ignore */ }
}
function pfStep(dt) {   // updateWalk 一開始、搖桿之前
  pfTry(dt);
  if (PF.want !== PF.on && !pfBusy()) {   // 換新舊：做動作中先等，做完才換
    const was = pfCam(); PF.on = PF.want; const is = pfCam();
    if (is && !was && !PF.fp) { PF.live = false; PF.fp = true; pfCut(); PF.v = [...(walk.vel || [0, 0])]; pfSnap(); }
    else if (was && !is) { if (!walk.hold) { walk.yaw = PF.yaw; walk.pitch = 0.05; } walk.lookT = performance.now(); PF.live = false; pfSnap(); }   // 拿著球：瞄好的方向留著
  }
  if (!pfCam()) {
    if (walk.paused && PF.on && PF.live && !VM.on && pfMatch()) { PF.v = [0, 0]; PF.raw = PF.cmd = null; return; }   // 練習中開設定：關掉後還是看同一邊
    const out = PF.on && walk.on && typeof practiceRoom !== 'undefined' && practiceRoom && !NET.on && pfSolo() && !pfMatch() && !RP.on && tpActive(), fp = out || (PF.on && walk.on && pfMatch() && !RP.on && !pfThird());
    if (out && PF.live && !pfBusy()) { walk.lookT = performance.now(); pfSnap(); }   // 自己練球走出球場：接回原本的鏡頭，看同一邊、慢慢過去
    if (fp && PF.live && !pfBusy() && !walk.hold) { walk.yaw = PF.yaw; walk.pitch = 0.05; }   // 按「視角」換回第一人稱：看同一邊，不會突然轉頭
    PF.fp = fp; PF.live = false; PF.cam = null; PF.raw = PF.cmd = PF.last = PF.wall = PF.to = null; PF.air = PF.jp = null; return;
  }
  const dx = walk.x - PF.px, dz = walk.z - PF.pz, cmd = PF.cmd; PF.last = cmd; PF.cmd = PF.wall = null; PF.ice = false;
  if (pfCut()) { /* 已經擺好 */ }
  else if (!PF.ran) { if (walk.air) PF.v = [walk.air.vx, walk.air.vz]; else if (walk.dive || walk.down > 0 || walk.jserve || SETM.m) PF.v = [0, 0]; }   // 落地接著空中的速度，不會往前衝
  else if (PF.dt > 0 && cmd) {   // 上一格想走的和真的走到的差多少＝被網子、牆、人擋住的那個方向：只拿掉那個方向，沿著網子滑照常；回頭不黏
    const lx = cmd[0] - dx / PF.dt, lz = cmd[1] - dz / PF.dt, l = Math.hypot(lx, lz), a = l > 0.2 ? Math.min(l, (PF.v[0] * lx + PF.v[1] * lz) / l) : 0;
    if (!cmd[0] && !cmd[1]) PF.v = [0, 0]; else if (a > 0) { PF.wall = [lx / l, lz / l]; PF.v = [PF.v[0] - lx / l * a, PF.v[1] - lz / l * a]; }
  }
  if (!pfAiming()) PF.tilt *= Math.exp(-0.4 * dt);
  if (PF.gy && pfPh() === 'serve' && !walk.hold && !walk.jserve) { const g = Math.abs(PF.gy) < 0.002 ? PF.gy : PF.gy * (1 - Math.exp(-4 * dt)); PF.off -= g; PF.gy -= g; }   // 轉手機轉歪的：每一分發球前慢慢擺正，不會越打越歪；手指拖的不動
  PF.net = pfNet(); PF.px = walk.x; PF.pz = walk.z; PF.dt = dt; PF.ran = false; PF.raw = null;
  if (pfBlk()) { const e = Math.exp(-16 * dt); PF.off *= e; PF.tilt *= e; PF.gy = 0; }   // 12-27 使用者「視角會偏掉要對好 不然會很難看有沒有攔好」：按下攔網就把畫面轉正、對著網子，落地後也留在正的
  if (walk.hold && !VM.on) { const d = okAng(walk.yaw - PF.net - PF.off); PF.off = okAng(PF.off + (d - clamp(d, -1, 1)) * (1 - Math.exp(-10 * dt))); }   // 自己練球轉到背後再撿球：拿著球轉身，畫面要跟過去
  PF.yaw = PF.net + PF.off;   // 不會自己轉回網子（使用者不要視角自己轉）：拖到哪就停在哪，換邊、被排位置才擺正
  if (walk.air && walk.air !== PF.air) walk.air.camK = 0;   // 空中自動低頭是給舊鏡頭用的，會偷改落點
  const jp = walk.jumpPrep, aim = !!(jp || walk.chargeArm || pfLow()) && !walk.air && pfPh() === 'rally' && !pfKeep(), to = pfTo();
  if (aim) {   // 按下「扣」「跳」：身體轉到畫面前方，離地前剛好轉完（張數多少都一樣）；一開始就算好要轉多少（by、bp＝上一格最後的方向），之後自己轉手機瞄的全部加上去
    if (PF.to == null) { PF.tw = okAng(to - (PF.by ?? walk.yaw)); PF.p0 = PF.by == null ? walk.pitch : PF.bp; } else PF.tw += okAng(to - PF.to);
    const d = PF.tw * (jp ? Math.min(1, dt / Math.max(1e-6, 0.1 - jp.t)) : 1 - Math.exp(-25 * dt)); walk.yaw += d; PF.tw -= d; PF.to = to;
  } else PF.to = null;
  if (jp && jp !== PF.jp && !walk.setAim && !walk.setQ) walk.pitch = (vbIsSetter() && vmSecond() ? PF_C.dump : PF_C.hit) + pfTl() + (aim ? walk.pitch - PF.p0 : 0);
  PF.air = walk.air || null; PF.jp = walk.jumpPrep || null;
}
// 12-26 使用者「新版把陀螺儀拿掉後就不太靈活了」「陀螺儀拿掉之後我就不能打定的角度了」：轉手機整段接回來。
//   平常＝看旁邊、抬頭低頭（跟手指拖曳加在一起）；要扣球（按下扣、跳，到打出去）、舉球、拿球＝直接瞄。起跳前轉好的方向和高低會帶進扣球
//   y、p＝轉多少（弧度，往左、往上為正）；big＝真的在轉，不是手在抖
const pfTl = () => (typeof spkGyro === 'function' && !spkGyro() ? 0 : PF.tilt);   // 扣球選「滑動」：之前轉手機抬頭低頭多少，不帶進扣球的遠近
function pfBlk() { return !!((walk.air && walk.air.block) || (walk.jumpPrep && walk.jumpPrep.kind === 'block')); }
const pfTo = () => PF.net + (pfPep() ? PF.off : clamp(PF.off, -PF_C.wide, PF_C.wide)), pfAimYaw = () => (pfCam() && !pfKeep() ? pfTo() : null);   // 按下「扣」身體要轉到哪
const pfLow = () => !!(walk.swing && walk.swing.low && !walk.swing.done);   // 1-2 站著打矮球（17-touch.js touchLowBall）：放開到碰到球，方向照瞄的，身體不轉走；點得很快也要轉完
function pfAiming() { const a = walk.air || walk.jumpPrep; return !!(walk.hold || walk.chargeArm || pfLow() || (walk.setAim && !walk.setAim.shot) || (a && !a.block && a.kind !== 'block')); }
function pfGyro(y, p, big) {
  if (pfAiming()) { const k = walk.setAim ? PF_C.setG : 1; if (typeof setHoldGyro === 'function' && setHoldGyro(y * k)) return; walk.yaw += y * k; walk.pitch = clamp(walk.pitch + p * k, -1.2, 1.1); if (big) walk.lookT = performance.now(); return; }
  const o = PF.off, t = PF.offT; pfLook(-y); if (!big) PF.offT = t; PF.gy += okAng(PF.off - o); PF.tilt = clamp(PF.tilt + p, -0.4, 0.4);
}
function pfMine() { const s = VB.setSpot; return !!(s && performance.now() < s.until && !s.b.mine && balls.includes(s.b) && Math.hypot(s.x - walk.x, s.z - walk.z) < 6 && Math.sign(toLocalOf(pfCt().c, s.x, s.z)[0]) === pfCt().sg); }   // 這一球舉給我打
const pfVel = () => (pfCam() ? [...(PF.hv || PF.v)] : null);   // 現在真的跑多快：自動跑從這裡接（11-y-z-run-help.js）
function pfLook(d) { const m = pfSolo() || (!VM.on && TUT_COACH.id === 'move') ? 9 : Math.max(1.2, Math.abs(PF.off)); PF.off = m === 9 ? okAng(PF.off - d) : clamp(PF.off - d, -m, m);   /* 自己練球、走位課：可以轉一整圈 */ PF.offT = performance.now(); }   // 右半邊拖＝看旁邊；剛換過來時可能背對網子，不能一拖就跳回 1.2
function pfSetStart() { if (typeof setRawStart === 'function' && setRawStart()) return; if (!pfCam() || !PF.live) return; const n = PF.net + (pfPep() ? PF.off : 0), m = vmThird() ? 0.7 : 1.4; walk.yaw = typeof setRawOn === 'function' && setRawOn() && !vmThird() ? PF.yaw /* 沒有輔助、接發球上手：從畫面正前方開始 */ : n + clamp(okAng(walk.yaw - n), -m, m); walk.pitch = PF_C.set; }   // 按下「舉」：從一般高球開始
function pfBody(dt) { pfTurn(dt); PF.by = walk.yaw; PF.bp = walk.pitch; }
function pfTurn(dt) {   // 身體面向哪裡（代替 vbCamAssist；只轉身，不移動、不動畫面）
  if (pfKeep() || BONK.on.has(vmMe())) return;   // 揮拳那一下：面向打的人，不轉走
  if ((walk.air && !walk.air.block) || pfLow() || ((walk.jumpPrep || walk.chargeArm) && (GYRO.on || pfPh() === 'rally'))) return;   // 要扣球：pfStep 已經在轉；正在轉手機瞄準：不搶
  const now = performance.now(), n = PF.net + (pfPep() && !walk.air ? PF.off : 0), ease = (to, r) => { const m = 7 * dt; walk.yaw += clamp(okAng(to - walk.yaw) * (1 - Math.exp(-r * dt)), -m, m); };
  if (walk.air) return ease(n, 12);   // 攔網：正對網子
  walk.pitch += (PF_C.hit + pfTl() - walk.pitch) * (1 - Math.exp(-6 * dt));
  if (pfPh() !== 'rally') {   // 死球：往哪跑臉就朝哪；拖畫面＝看那邊；等發球＝面向網子
    if (pfPh() === 'serve') return ease(n, 4);
    if (PF.raw && Math.hypot(PF.raw[0], PF.raw[1]) > 0.8) return ease(Math.atan2(-PF.raw[0], -PF.raw[1]), 8);
    if (PF.offT && now - PF.offT < 400) ease(PF.yaw, 8);
    return;
  }
  if (pfMine() && !walk.recv) return ease(n + clamp(PF.off, -PF_C.wide, PF_C.wide), 8);   // 要攻擊：面向畫面前方
  if (walk.swing || walk.charge || now < (walk.contactUntil || 0)) return;
  const R = typeof setRawFace === 'function' ? setRawFace() : null; if (R && R.d < SET_RAW.near) return ease(R.yaw, 12);   // 沒有輔助的舉球：跑到了身體先面向左邊（4 號位），畫面不動
  const T = VB.target, b = T ? T.b : pfBall() && balls.includes(pfBall()) && pfBall().rest < 0.2 ? pfBall() : null; if (!b) return ease(n, 4);
  const p = b.m.position, m = vmThird() ? 0.7 : 1.3; if (Math.hypot(p.x - walk.x, p.z - walk.z) < 1.5) return;
  if (T) return ease(n + clamp(okAng(okRecvYaw(b, n) - n), -m, m), 6);   // 來球：面向球飛來的方向
  let d = okAng(okYawTo(p.x, p.z) - n); if (Math.abs(d) > 2.6) d = Math.sign(okAng(walk.yaw - n) || 1) * m;   // 球在正後方：留在原本那一側，不左右翻
  const e = okAng(n + clamp(d, -m, m) - walk.yaw); if (Math.abs(e) > 0.35) ease(walk.yaw + e - Math.sign(e) * 0.35, 4);
}
function pfRun(vx, vz, dt, as) {   // 起步、煞車、轉向；第一格就動
  if (!pfCam()) return null;
  if (as && as.only) { PF.ran = true; PF.raw = [0, 0]; PF.v = [0, 0]; PF.hv = [as[0], as[1]]; walk.vel = [0, 0]; return [0, 0]; }   // 正在幫你跑：速度全部由 vbRcvRun、vbSetRun 給；看這一格有沒有真的在帶，不看記號（舉球那段提早跳出時記號會留著）
  if (PF.hv) { PF.v = PF.hv; PF.hv = null; }   // 幫完：接著剛才的速度
  PF.ran = true; PF.raw = [vx, vz]; const C = PF_C, N = PF.wall, w = N ? Math.max(0, vx * N[0] + vz * N[1]) : 0, p = Math.min(w, C.kick);
  if (w > 0) { vx -= N[0] * w; vz -= N[1] * w; }   // 頂著網子：沿著網子的速度照常加，往網子那邊只輕輕頂著（才知道還擋不擋）
  const s = Math.hypot(vx, vz); let [a, b] = PF.v;
  if (s > 0.01) { const lo = Math.min(s, C.kick); if (Math.hypot(a, b) < lo) { a = vx / s * lo; b = vz / s * lo; } }
  const dx = vx - a, dz = vz - b, d = Math.hypot(dx, dz), l = (s < 0.01 && (walk.recv || walk.setAim) ? C.plant : s < 0.01 || a * dx + b * dz < 0 ? C.brk : C.acc) * dt;
  PF.v = d <= l ? [vx, vz] : [a + dx / d * l, b + dz / d * l]; if (w > 0) PF.v = [PF.v[0] + N[0] * p, PF.v[1] + N[1] * p]; return [...PF.v];
}
function pfRaw(vx, vz) { return PF.raw && !PF.ice && (vx || vz) ? [vx - PF.v[0] + PF.raw[0], vz - PF.v[1] + PF.raw[1]] : [vx, vz]; }   // 把起步、煞車那一段換回搖桿原本的速度（鞋子聲、冰面用）
function pfIce(vx, vz, dt) {   // 道具模式的冰：照原本的滑法，不再加一層起步煞車；滑進去接著真的速度，滑出來也是
  if (!PF.raw) return funWalkVel(vx, vz, dt); const pv = walk.pv, [x, z] = pfRaw(vx, vz); if (PF.last) walk.pv = PF.last;
  const r = funWalkVel(x, z, dt); walk.pv = pv; if (r) { PF.v = [...r]; PF.ice = true; } return r;
}
// 12-26 使用者「視角沒有帶下去就沒有扣下去的爽感」「就是沒有把視角拉高由上往下看」：扣球鏡頭
//   舉給我的球＝先升高一點（sPre）；起跳＝拉到人的上方、由上往下看，畫面正中間就是會打到的地方（轉手機、手指拖，畫面跟著掃過去）；
//   打到＝往地板再壓一下、跟著球往下，看到球落地才慢慢放回來。跳舉、攔網、發球、二次吊球不拉。只動畫面，判定、瞄準照舊
//   回傳 [拉多高 0～1, 朝哪, 落點離我幾公尺, 打到之後往下壓多少 0～1, 打到那一下的力道]
/* 6 對 6：這顆是不是舉給別的隊友（剛舉球的人不算）。1/2 先看「指定給誰」：電腦用同一條規則決定誰去扣（自己當裁判就直接看它的），連線時舉出來那一刻自己算一次。
   指定給電腦隊友＝他一定會去，不是我的；指定給真人隊友＝他比我遠 2 公尺以上才換我；指定給我＝隊友真的靠到 1.5 公尺內才算他要打（來保護的人站 1.9 公尺外） */
function pfPick(S, t, by) {
  if (VM.host) return VM.poss[t]?.attacker; if (S.pick !== undefined) return S.pick;
  for (const a of VM.ai.values()) { const p = vmPosNow(a.id); a.x = p.x; a.z = p.z; }
  const [x, z] = vmL(S.x, S.z), far = (id) => Math.abs(vmPos(id).z - z), B = VM.ai.has(by) && Math.abs(x) > 3.3 && VM.team[t].filter((id) => id && id !== by && vmPos(id) && !vm6Front(id)).sort((a, b) => far(a) - far(b));
  return S.pick = B && B[0] || vm6AttackerFor(t, S.b, by);   // 電腦舉到離網 3.3 公尺外＝給後排的人（前排的人比較近，照距離會認錯）
}
function pfOther(S) {
  const d = Math.hypot(S.x - walk.x, S.z - walk.z), t = vmTeamOf(vmMe()), by = (vmTouchNow() || {}).last, k = t >= 0 && pfPick(S, t, by);
  return (VM.team[t] || []).some((id) => { if (!id || id === vmMe() || id === by) return false; const p = vmPosNow(id); if (!p) return false; const [x, z] = vmW(p.x, p.z); return Math.hypot(S.x - x, S.z - z) < (id === k ? VM.ai.has(id) ? 99 : d + 2 : k === vmMe() ? Math.min(1.5, d - 0.3) : d - 0.3); });
}
function pfFall(b, y) { const d = b.v.y * b.v.y + 19.6 * (b.m.position.y - y); return d < 0 ? 0 : (b.v.y + Math.sqrt(d)) / 9.8 / (VB.ts || 1); }   // 球再幾秒掉到打點那麼高
function pfSpike(dt) {
  const a = walk.air, j = walk.jumpPrep, s = walk.swing, b = pfBall() && balls.includes(pfBall()) && pfBall().rest < 0.3 ? pfBall() : null, me = pfCt().sg, [lx] = toLocalOf(pfCt().c, walk.x, walk.z);
  const fx = -Math.sin(walk.yaw + (j && PF.to != null ? PF.tw : 0)), fz = -Math.cos(walk.yaw + (j && PF.to != null ? PF.tw : 0)), now = performance.now();   // 前搖還在轉身：看轉完會朝哪，畫面不會先甩去旁邊
  const bl = b ? toLocalOf(pfCt().c, b.m.position.x, b.m.position.z)[0] * me : -9, mine = bl > -0.3, bn = b && !mine ? (toLocalOf(pfCt().c, b.m.position.x + b.v.x, b.m.position.z + b.v.z)[0] * me - bl) * (VB.ts || 1) : 0;
  const near = mine || (bn > 0 && bl + bn * 0.45 > 0 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) < 3);   // 對面飄過來、馬上要過網的球也能直接扣
  const free = pfPh() === 'rally' && near && !walk.setAim && !walk.setQ && !walk.hold && !walk.jserve && !walk.serve && !walk.recv;
  const go = !!walk.charge || !!(s && !s.done), dump = !!(s && s.dump) || (!s && !(walk.charge && walk.charge.t > 0.16) && vbIsSetter() && vmSecond());   // 舉球員第二球：按住超過 0.16 秒才是要扣，輕點＝吊球
  if (j) PF.sj = !!j.set; else if (!a) PF.sj = false;   // 按「舉」自動跳起來的
  if (!a) PF.nj = null; else if (walk.setAim || walk.setQ || a.swung || (s && s.done)) PF.nj = a;   // 這一跳已經舉過、揮過：除非又蓄力，不再拉
  const atk = free && !dump && (!PF.sj || go) && ((!!a && !a.block && (a !== PF.nj || go)) || (!!j && j.kind !== 'block'));
  const dl = Math.abs(toLocalOf(pfCt().c, walk.x + fx, walk.z + fz)[0] - lx), dep = 6.6 - 4.6 * clamp((-walk.pitch - 0.05) / 0.55, 0, 1);   // 跟扣球落點同一套算法（11-z-spike-aim.js）
  let h = PF.st; if (h) { h.t += dt; if (h.t > h.keep || (mine && h.t > 0.15 && b.v.x * fx + b.v.z * fz < 0) || (!a && h.t > 0.1 && Math.hypot(walk.joy.x, walk.joy.y) > 0.3)) h = PF.st = null; }   // 看完了、球被攔回來、落地後推搖桿要跑：馬上放回來
  if (atk && !(s && s.done)) PF.sa = [Math.atan2(-fx, -fz), clamp((Math.abs(lx) + dep) / Math.max(0.05, dl), 4, 15)];
  if (s && s.done && s !== PF.sw) { PF.sw = s; if (a && !a.block && !s.dump && PF.sa && PF.sk > 0.1 && balls.some((q) => q.mine && now - q.mineT < 120)) h = PF.st = { t: 0, keep: s.tip ? 0.4 : 0.55, k: s.tip ? 0.25 : 1 }; }   // 真的打出去才算（揮空不壓）
  const S = VB.setSpot, pre = free && !a && !j && pfMine() && S.b.lk === 'set' && !S.jumped && (!VM.six || (Math.hypot(S.x - walk.x, S.z - walk.z) < 3.5 && !pfOther(S))), T = h || (atk && !(s && s.done)) ? 1 : pre ? PF_C.sPre + (dump ? 0 : PF_C.sPreT * clamp((1.3 - pfFall(b, 3)) / 0.6, 0, 1)) : 0, off = !T && ((j && (j.kind === 'block' || j.set)) || (a && a.block) || walk.setAim || walk.setQ) /* 改成攔、舉：馬上放掉 */, w = T === 1 || off ? 12 : pre && PF.sk < T ? 5 : PF.sp > 0.02 && Math.hypot(walk.joy.x, walk.joy.y) < 0.3 ? PF_C.sOut /* 扣完看球：慢慢放回來；推搖桿要跑就快一點 */ : 7, x = PF.sk - T, q = ((off ? PF.sv = Math.min(0, PF.sv) : PF.sv) + w * x) * dt, e = Math.exp(-w * dt);
  PF.sv = (PF.sv - w * q) * e; PF.sk = clamp(T + (x + q) * e, 0, 1); if (!T && PF.sk < 1e-4) { PF.sk = PF.sv = PF.sp = PF.kk = 0; PF.sa = null; } PF.sp += ((h ? 1 : 0) - PF.sp) * (1 - Math.exp(-(h ? 9 : 5) * dt));   // 有起步有減速，張數多少都一樣快
  return [PF.sk, T === 1 && PF.sa ? PF.sa[0] : null, PF.sa ? PF.sa[1] : clamp((Math.abs(lx) + dep) / Math.max(0.05, dl), 4, 15), PF.sp, PF.kk = h ? h.k * (h.t < 0.05 ? h.t / 0.05 : Math.exp(-(h.t - 0.05) * 7)) : PF.kk * Math.exp(-12 * dt)];
}
// 12-26 使用者「第三人稱及新架構下 是不是可以按了之後慢慢往前聚焦視角到細部 然後再放回來長鏡頭」：按住「接」「舉」「攔」＝鏡頭慢慢推近，球越近推越多；碰到球後停 0.25 秒看清楚，再放回原本的遠近。
//   球還很高先不推（不然看不到球）；撲救、扣球（自己有鏡頭）、發球、死球不推。只動畫面。回傳推近多少 0～1
function pfFocus(dt, sk) {
  const R = walk.recv, j = walk.jumpPrep, a = walk.air, js = walk.jserve && !walk.jserve.hit && walk.jserve.ball ? walk.jserve : null, b = pfBall() && balls.includes(pfBall()) && pfBall().rest < 0.3 ? pfBall() : null, age = b && b.mine ? performance.now() - b.mineT : 1e9;
  const on = js ? (js.v0.y < 9.8 * (js.t - JS_REL) ? 0.98 : 0) /* 往上拋的時候先看球，開始往下掉才推 */ : pfPh() !== 'rally' || !b || walk.jserve || walk.dive || walk.down > 0 || walk.hold || sk > 0.05 ? 0 : R && R.hold ? 1 : walk.setAim || walk.setQ ? 0.18 : (a && a.block) || (j && j.kind === 'block') ? 0.97 : 0;   // 12-26 使用者「我覺得可以再放大欸 看不清楚細部」：接 44%→62%、舉 31%→51%、攔 31%→47%；晚上「可以聚焦更近一點」「快一點點」「不要有太誇張的感受」：接 68%、舉 56%、攔 51%，推近快一成多（一樣有起步有減速）；12-27「攔網 攻擊 跳發 都不夠大 舉球」「再大一點點再快一點」：接 75%、舉和攔 73%、跳發拋出去之後也推、扣球鏡頭近三成；再一次「舉球55%就好」「攔網要往手那邊放大…67% 快一點」「跳發60%」「扣球要跟跳發差不多」；12-27 下午「新版的舉球不要放大太多」：舉 55%→14%（0.84 時 20 球只有 2 球看得到隊友，0.18 有 17 球）
  const p = js ? js.ball.position : b ? b.m.position : null, low = p ? clamp(((js ? 7 : 5.4) - p.y) / 1.8, 0, 1) : 0, near = p ? clamp((11 - Math.hypot(p.x - walk.x, p.z - walk.z)) / 7, 0, 1) : 0;
  const blk = on && !js && ((a && a.block) || (j && j.kind === 'block')); if (on) PF.hb += ((blk ? 1 : 0) - PF.hb) * (1 - Math.exp(-20 * dt)); else if (PF.fk < 0.02) PF.hb = 0;   // 攔網推近時對著手
  const T = b && b.mine && age >= 250 ? 0 : age < 250 && !sk && (pfPh() === 'rally' || walk.jserve) ? PF.fk : on * (blk ? clamp((7 - p.y) / 1.8, 0, 1) : (0.4 + 0.6 * near) * low);   // 自己碰過的球飛走了：還按著也放回來
  const w = T > PF.fk ? (blk ? 8.2 : js ? 8.3 : 6.2) : 6, x = PF.fk - T, q = (PF.fv + w * x) * dt, e = Math.exp(-w * dt); PF.fv = (PF.fv - w * q) * e; PF.fk = clamp(T + (x + q) * e, 0, 1);
  if (!T && PF.fk < 1e-4) PF.fk = PF.fv = 0; return PF.fk;
}
// 12-28 使用者「球看不清楚 人很小」：平常視野 75 → 60 度，人和球大三成多；按接、舉、扣、攔、跳發時照樣放寬回 75（那幾個最後多大他都定過，不變；舉要看得到兩邊的隊友）；球很高裝不下也放寬。平板比較方（兩邊看到的少）、螢幕也大：維持 75
function pfFovBase() { return PF_C.fovW + (PF_C.fov - PF_C.fovW) * clamp((camera.aspect - 1.5) / 0.4, 0, 1); }
function pfFov() { return PF.fov || pfFovBase(); }
function pfWide(dt, fk, sk, js, need) {   // 這一格的視野（度）
  const b0 = pfFovBase(), set = !!(walk.setAim || walk.setQ); if (set) PF.hs = 1; else if (fk < 0.02) PF.hs = 0;
  const T = Math.max(b0 + (PF_C.fovW - b0) * (js || set || (PF.hs && fk > 0.09) ? 1 : Math.max(sk, fk)), Math.min(PF_C.fovW, need));
  return (PF.fov = PF.fov ? PF.fov + (T - PF.fov) * (1 - Math.exp(-(T > PF.fov ? 10 : 3) * dt)) : T);
}
function pfPlace(dt, inX, inZ) {   // 只在 tpBegin 裡用；tpEnd 會還原眼睛鏡頭
  pfCut(); const C = PF_C, E = (r) => 1 - Math.exp(-dt * r), js = walk.jserve && !walk.jserve.hit ? walk.jserve : null;
  const aim = walk.hold || js || (walk.air && !walk.air.block && (walk.charge || walk.swing || walk.chargeArm)); const [sk, sy, sd, sp, kick] = pfSpike(dt), fk = pfFocus(dt, sk), zoom = 1 - C.focus * fk, dn = C.down - C.fDown * fk; let half = pfFov() * Math.PI / 360, need = 0; { const w = sy != null ? clamp(okAng(sy - PF.yaw), -1, 1) * 0.95 : aim ? clamp(okAng(walk.yaw - PF.yaw), -1, 1) * C.aim : 0, m = (sy != null ? 4 : aim ? 2 : 0.6 + 3 * sk) * dt; PF.ay += clamp((w - PF.ay) * E(sy != null || aim ? 12 : 5), -m, m); }   // 自己瞄的時候畫面跟著轉（12-26 以前只跟四分之一，轉了手機看不出來）
  { const w = aim && !walk.hold && !walk.jserve /* 發球打出去那一下不是在瞄扣球：以前畫面會往上抬 3 度多再掉回來 */ ? clamp((walk.pitch - C.hit) * 0.4, -0.2, 0.12) : 0; PF.ap += (w - PF.ap) * E(aim ? 12 : 5); }
  const y = PF.yaw + PF.ay, fx = -Math.sin(y), fz = -Math.cos(y), vb = !js && pfPh() === 'rally' && pfBall() && balls.includes(pfBall()) && pfBall().rest < 0.3 ? pfBall() : null, q = js && js.ball ? js.ball.position : vb ? vb.m.position : null, lx = Math.abs(toLocalOf(pfCt().c, walk.x, walk.z)[0]);
  let D = C.back + C.near * clamp((4 - lx) / 2.5, 0, 1), p = dn;
  const place = (d, r = C.side) => { const x = inX(walk.x - fx * d - fz * r), z = inZ(walk.z - fz * d + fx * r); return { x, z, d: Math.max(1, Math.hypot(x - walk.x, z - walk.z)) }; };
  if (q) {
    const f = (q.x - walk.x) * fx + (q.z - walk.z) * fz, v = vb ? vb.v : null, f2 = v ? f + (v.x * fx + v.z * fz) * C.lead : f, y2 = v ? q.y + v.y * C.lead - 4.9 * C.lead * C.lead : q.y;
    if (f < -0.5 && f2 > f + 0.1) need = C.fovW;   /* 隊友從後面傳過來：先放寬，球從頭上過來才看得到，也看得到要舉給誰 */
    if (Math.abs(f) < 12) D = clamp(Math.max(D + (Math.abs(f) < 6 ? C.high * clamp((Math.max(q.y, y2) - 4) / 3, 0, 1) : 0), 1.4 - Math.min(f, f2)), D, C.max);
    const d = place((PF.cam ? PF.D : D) * zoom).d, cy = C.y0 + C.yk * d;
    if (d + f > 0.3) { { const u = Math.atan2(q.y - cy, Math.max(0.6, d + f)), t = v ? pfFall(vb, 0.1) * (VB.ts || 1) : 0, g = v ? f + (v.x * fx + v.z * fz) * t : 0, r = v ? Math.abs((q.x + v.x * t - walk.x) * fz - (q.z + v.z * t - walk.z) * fx) : 0, low = Math.min(Math.atan2(0.2 - cy, d), v && g < 0 && d + g > 1.2 && r < 4 ? Math.atan2(-cy, d + g) : 0); need = Math.max(need * Math.PI / 360, (u - low) / 1.79, (u - C.up) / 0.84, (dn - low) / 0.95, d + g > 1.5 ? Math.atan((r + C.side) / (d + g) / camera.aspect / 0.9) : 0) * 360 / Math.PI; }   /* 裝得下球、自己的腳、掉在腳後面和旁邊的落點 */ const lo = Math.atan2(q.y - cy, Math.max(0.6, d + f)) - half * 0.84, hi = Math.atan2(0.5 - cy, d) + half * 0.95; p = clamp(lo, dn, Math.min(C.up, Math.max(dn, hi))); } else { p = PF.p; need = C.fovW; }   /* 球在鏡頭後面、正要從頭上過來：先放寬等它 */
  }
  const up = walk.air ? walk.air.y * 0.5 : 0;
  if (!PF.cam) { PF.cam = { x: walk.x, z: walk.z, y: up }; PF.D = D; PF.p = p; }
  const c = PF.cam; { PF.dv = PF.dv ?? 0; PF.dv += ((walk.dive ? 1 : 0) - PF.dv) * E(walk.dive ? 40 : 3); /* 撲救：鏡頭晚一點跟上，才看得出人衝出去（12-29「還要再更即時」），落地後慢慢跟回來 */ const k = E(10 + 40 * PF.hb - 6 * PF.dv); c.x += (walk.x - c.x) * k; c.z += (walk.z - c.z) * k; } /* 攔網很近：飄到旁邊鏡頭要緊跟，手才在正中間 */ c.y += (up - c.y) * E(12);
  PF.D += clamp((D - PF.D) * E(D > PF.D ? 4 : 1.6), -2 * dt, 3.2 * dt); PF.p += clamp((p - PF.p) * E(6 + 10 * fk), -(0.9 + 2 * fk) * dt, (0.9 + 2 * fk) * dt);   /* 推近時球很快就跑出畫面：頭跟快一點 */
  const w = place(PF.D * zoom), x = inX(w.x + c.x - walk.x), z = inZ(w.z + c.z - walk.z), sh = VB.sy || 0;
  let X = x, Y = C.y0 + C.yk * w.d + c.y, Z = z, pp = PF.p + PF.tilt * 0.6 + PF.ap;
  let fov = pfWide(dt, fk, sk, js, need); camera.fov = fov; camera.updateProjectionMatrix(); const zoomTo = (k, see, g) => (PF[k] = PF[k] == null ? g : !see ? PF[k] : PF[k] + (g - PF[k]) * E(g > PF[k] ? 26 : 9));   // 拉近幾度慢慢變：球落地、球從身邊飛過時畫面不能一格跳過去；看不到球了就停在剛才那樣
  const hm = PF.hb * Math.min(1, fk * 1.2); if (hm <= 0.001) PF.bz = null; if (!sk) PF.sz = null; if (hm > 0.001) {   // 12-27 使用者「攔網要往手那邊放大不是整個人」「整個聚焦到手上那附近」：鏡頭升到手的高度、手在畫面中間；球更高就先看球
    const hy = C.bHand + (walk.air ? walk.air.y : 0), t = place(C.bBack, 0); X += (t.x - X) * hm; Z += (t.z - Z) * hm; Y += (hy + 0.12 - Y) * hm; const d = (walk.x - X) * fx + (walk.z - Z) * fz; let h2 = Math.atan2(hy - Y, Math.max(0.6, d));   // 「整個聚焦到手上那附近」：畫面只留雙手、球和網子上緣
    const bl = q ? Math.atan2(q.y - Y, Math.max(0.6, (q.x - X) * fx + (q.z - Z) * fz)) : h2;   // 12-27 使用者「攔網再放大手快一點」：再靠鏡頭拉近放大手；球很高就先不拉那麼近
    fov += (zoomTo('bz', q, clamp(Math.abs(bl - h2) * 57.3 / 0.7, C.bFov, C.fovW)) - fov) * hm; camera.fov = fov; camera.updateProjectionMatrix(); h2 = Math.max(h2, Math.min(C.up, bl - camera.fov * Math.PI / 360 * 0.84)); pp += (h2 - pp) * hm;
  }
  if (sk) {   // 扣球：跟原本的鏡頭照 sk 混在一起。12-27 使用者「扣球視角又沒有由上往下看了」：鏡頭留在高處，靠鏡頭拉近（視野變窄 sFov）讓人變大
    const t = place(C.sBack - 0.3 * sp, C.sSide), top = Math.min(C.sHigh - 0.3 * sp, state.building.H - 0.3), dd = (walk.x - t.x) * fx + (walk.z - t.z) * fz;
    X += (t.x - X) * sk; Y += (top - Y) * sk; Z += (t.z - Z) * sk; const el = (x, y, z) => Math.atan2(y - Y, Math.max(0.6, (x - X) * fx + (z - Z) * fz)), me = el(walk.x, 1.3 + (walk.air ? walk.air.y : 0), walk.z), bl = q ? el(q.x, q.y, q.z) : me;
    fov += (zoomTo('sz', q, clamp((bl - me) * 57.3 / 0.8, C.sFov, C.fovW)) - fov) * sk; camera.fov = fov; camera.updateProjectionMatrix(); const h = camera.fov * Math.PI / 360 * 0.82;   // 球還很高：先拉寬，球和自己都看得到
    let s2 = -Math.atan2(top - 0.1, Math.max(3, dd + sd)) - C.sKick * kick - C.sLow; s2 = Math.max(Math.min(s2, me + h), bl - h);
    pp += (s2 - pp) * sk;
  }
  camera.position.set(X, clamp(Y + sh, mapCamLow(X, Z), state.building.H - 0.3), Z);
  const cp = Math.cos(pp); camera.lookAt(X + fx * cp * 10, camera.position.y + Math.sin(pp) * 10, Z + fz * cp * 10);
}
function pfBlend(dt) { const b = PF.bl; if (!b) return; b.t += dt; const k = Math.min(1, b.t / 0.35), e = k * k * (3 - 2 * k); if (k >= 1) { PF.bl = null; return; } camera.position.lerpVectors(b.p, camera.position.clone(), e); camera.quaternion.copy(b.q.clone().slerp(camera.quaternion, e)); }

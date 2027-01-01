// 手機發球的模擬（verify-phone-serve.cjs 用）：遊戲裡真的拋球、助跑、起跳、打；走路照 05-walk.js 的順序
const vm = require('node:vm'), { engine, source, constSource } = require('./tutorial-engine.cjs');
const LINE = 9.1;
// o：back 離底線幾公尺、lz 左右、face 朝哪（'mid'｜'L'｜'R'＝對面兩個角落｜弧度＝偏多少）、chg 拋多久（0～1）、fps、press 離地後幾秒按「扣」、hold 按幾秒、joy 搖桿 [x, y, 跑不跑]、turn 助跑時每秒轉多少、team
function phoneServe(o) {
  const f = engine(), c = f.c, W = c.walk, hits = [], says = [], sg = o.team === 1 ? -1 : 1, court = c.state.items[0], dt = 1 / (o.fps || 60);
  Object.assign(c, { coarse: () => true, okOn: () => false, emoServeGo: () => true, vmSrvNo() {}, vmTeamOf: () => o.team || 0, vmSide: (t) => (t ? -1 : 1), vbTossHud() {}, tpActive: () => false, vbChgHud() {}, myLeft: () => !!o.left, toast: (t) => says.push(t), vmTossMissed() {}, vmPoint() {}, vmRoundNow: () => 1 });
  c.CHG.full = 0.42; c.serveLaunch = (b, p, kind, q, aim, chg, how) => { hits.push({ kind, q, aim, y: p.y, chg, early: how.early, d: p.distanceTo(c.vbHand(true)) }); };
  for (const n of ['TOSS', 'TOSS_SPIN']) vm.runInContext(constSource(n), c);
  for (const n of ['vbServeSide', 'vbServeZone', 'tossServe', 'vbTossAuto', 'vbChargeStart', 'vbChargeRelease', 'vbChargeStep', 'vbPrimaryDown', 'srvLow', 'srvWait', 'srvLag', 'srvHot', 'fpbSpring', 'srvTurnCam', 'srvCamAfter', 'updateJumpServe', 'jumpServeHit']) vm.runInContext(source(n), c);
  try { vm.runInContext(constSource('TOSS_RUN'), c); for (const n of ['vbTossRun', 'vbTossRoom', 'vbTossVal', 'vbTossBack']) vm.runInContext(source(n), c); } catch (_) { c.oldServe = true; /* 舊版沒有（拿舊的打包檔來比的時候） */ }
  if (o.srt) { c.RP = { on: false }; for (const n of ['SRT', 'srtReach', 'srtRad', 'srtPx']) vm.runInContext(constSource(n), c); for (const n of ['vbServeAim', 'srtRange', 'srtNow', 'srtAdd', 'srtGyro', 'srtPull', 'srtLimit', 'srtAim', 'srtStep', 'srtLock', ...(o.look === false ? [] : ['srtLow', 'srtLook'])]) vm.runInContext(source(n), c); c.VB.aimDepth = o.depth ?? 6; c.srtRad2 = vm.runInContext('srtRad', c); }   // 拋出後轉線（verify-serve-turn.cjs）
  c.VM = { on: o.match !== false, c: court, phase: 'serve', host: false }; W.joy = { x: 0, y: 0 };
  const lx0 = LINE + o.back; [W.x, W.z] = c.toWorldOf(court, sg * lx0, o.lz || 0);
  const to = o.face === 'L' ? [-9 * sg, -4.5] : o.face === 'R' ? [-9 * sg, 4.5] : [-9 * sg, o.lz || 0], T = c.toWorldOf(court, ...to); W.yaw = Math.atan2(W.x - T[0], W.z - T[1]) + (typeof o.face === 'number' ? o.face : 0);
  const ball = c.newBallMesh(); ball.position.set(W.x, 1.4, W.z); W.hold = ball; ball.getWorldPosition = (p) => p.set(W.x, 1.4, W.z); c.camera.position.set(W.x, c.EYE, W.z);
  let backV = 0, aimOff = 0; if (o.back2) {   // 先照遊戲那樣按住蓄力：站太靠底線會自己往後退（05-walk.js 每格問 vbTossBack）
    if (o.stick) W.joy.x = 1; const a0 = [W.x, W.z]; W.tossChg = { t0: c.performance.now() };
    for (let q = 0; c.vbTossVal() < o.chg; q++) { const b = c.vbTossBack(); if (b) { const v = Math.hypot(...b) * 2.6; backV = Math.max(backV, v); W.x += b[0] * 2.6 * dt; W.z += b[1] * 2.6 * dt; } c.vbServeZone(); f.setTime(c.performance.now() + dt * 1000); }
    aimOff = Math.abs((W.x - a0[0]) * Math.cos(W.yaw) - (W.z - a0[1]) * Math.sin(W.yaw));   /* 離原本瞄的那條線多遠（面向那條線照 vbServeAim 就是瞄的方向） */ W.tossChg = null; W.joy.x = 0; ball.position.set(W.x, 1.4, W.z); ball.getWorldPosition = (p) => p.set(W.x, 1.4, W.z); c.camera.position.set(W.x, c.EYE, W.z);
  }
  const from = c.toLocalOf(court, W.x, W.z)[0] * sg - LINE, run = [];
  c.tossServe(o.chg); const s = W.jserve, v0 = [s.v0.x, s.v0.y, s.v0.z]; let held = false, done = false, airT = 0, take = null, maxV = 0, land = null, py = null, step = 0;
  for (let i = 0; i < (o.tick ? 60 : 6) / dt && W.jserve && !s.swung; i++) {
    if (o.tick && o.tick(c, s, dt, hits)) continue;   // 教學停住（verify-serve-teach.cjs）
    f.setTime(c.performance.now() + dt * 1000); const x0 = W.x, z0 = W.z;
    if (o.srt) o.srt(c, s, c.performance.now(), hits.length > 0); c.updateJumpServe(dt); if (o.seen) o.seen(c, s);
    let vx = 0, vz = 0; if (o.joy && (c.oldServe || s.hit)) {   /* 新的：拋球後搖桿不另外加（05-walk.js） */ W.joy.x = o.joy[0]; W.joy.y = o.joy[1]; const y = W.yaw, sp = o.joy[2] ? 4.9 : 2.6; vx = (-Math.sin(y) * -W.joy.y + Math.cos(y) * W.joy.x) * sp; vz = (-Math.cos(y) * -W.joy.y - Math.sin(y) * W.joy.x) * sp; }
    if (W.air) { vx = W.air.vx + vx * 0.12; vz = W.air.vz + vz * 0.12; } else W.vel = [vx, vz];
    W.x += vx * dt; W.z += vz * dt; c.vbServeZone(); c.camera.position.set(W.x, c.EYE + c.vbAirStep(dt), W.z);
    if (o.turn && !s.hit) W.yaw += o.turn * dt;
    if (W.air) { airT += dt; if (!take) take = [c.toLocalOf(court, x0, z0)[0] * sg, Math.hypot(W.air.vx, W.air.vz)]; if (!done && !held && airT >= (o.press ?? 0.05)) { held = true; c.vbPrimaryDown(false); } if (held && !done && airT >= (o.press ?? 0.05) + (o.hold ?? 0.32)) { done = true; if (W.charge) c.vbChargeRelease(); } }
    else if (!s.hit) { const v = Math.hypot(W.x - x0, W.z - z0) / dt; maxV = Math.max(maxV, v); run.push([s.t, v]); }
    c.vbSwingStep(dt);
    if (s.hit && land == null) land = c.toLocalOf(court, W.x, W.z)[0] * sg;
  }
  return { ok: hits.length > 0 && hits[0].kind !== 'std', hit: hits[0] || null, take, maxV, at: land, says, dist: s && Math.hypot(s.v0.x, s.v0.z), v0, auto: s.auto, run, from, backV, aimOff };
}
module.exports = { phoneServe };

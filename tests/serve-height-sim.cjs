// 發球「打出去那一格球有多高」的模擬（verify-serve-height.cjs 用）：遊戲裡真的拋球、球掉、按下去、打；人自己走到球下面、自己跳（電腦的操作），或手機自動
const vm = require('node:vm'), { engine, source, constSource } = require('./tutorial-engine.cjs');
const has = (f) => { try { return f(); } catch (_) { return null; } };
// o：chg 拋多久、jump 跳不跳、auto 手機自動跑跳、at(hot, ideal)＝拋出後第幾秒按（hot＝球發亮那一刻、ideal＝球掉到手的高度）、jumpOff 起跳早晚幾秒、hold 空中蓄多久、fps
function serveTry(o) {
  const f = engine(), c = f.c, W = c.walk, hits = [], says = [], dt = 1 / (o.fps || 60), court = c.state.items[0];
  Object.assign(c, { coarse: () => !!o.auto, okOn: () => false, emoServeGo: () => true, vmSrvNo() {}, vmTeamOf: () => 0, vmSide: () => 1, vbTossHud() {}, tpActive: () => false, vbChgHud() {}, myLeft: () => false, toast: (t) => says.push(t), vmTossMissed() {}, vmPoint() {}, vmRoundNow: () => 1, staPay() {} });
  c.CHG.full = 0.42; c.ballHot = 'hot'; c.ballMat = 'mat';
  for (const n of ['TOSS', 'TOSS_SPIN']) vm.runInContext(constSource(n), c);
  for (const n of ['vbServeSide', 'vbServeZone', 'tossServe', 'vbTossAuto', 'vbTossVal', 'vbTossBack', 'vbTossRoom', 'vbTossRun', 'vbChargeStart', 'vbChargeRelease', 'vbChargeStep', 'vbPrimaryDown', 'srvGndHigh', 'fpbSpring', 'srvTurnCam', 'srvCamAfter', 'updateJumpServe', 'jumpServeHit']) vm.runInContext(source(n), c);
  vm.runInContext(constSource('TOSS_RUN'), c); has(() => vm.runInContext(constSource('SRV_H'), c)); for (const n of ['srvLow', 'srvWait', 'srvLag', 'srvHot']) has(() => vm.runInContext(source(n), c));
  c.serveLaunch = (b, p, kind, q, aim, chg, how) => { const y = W.air ? W.air.y : 0, H = c.vbHand(true); hits.push({ kind, q, y: p.y - y, d: p.distanceTo(H), dy: p.y - H.y, early: how.early, air: y, t: W.jserve.t }); };
  c.VM = { on: true, c: court, phase: 'serve', host: false }; W.joy = { x: 0, y: 0 };
  [W.x, W.z] = c.toWorldOf(court, 9.1 + (o.back ?? 2.4), 0); const T = c.toWorldOf(court, -9, 0); W.yaw = Math.atan2(W.x - T[0], W.z - T[1]);
  const ball = c.newBallMesh(); ball.position.set(W.x, 1.4, W.z); ball.getWorldPosition = (p) => p.set(W.x, 1.4, W.z); W.hold = ball; c.camera.position.set(W.x, c.EYE, W.z);
  c.tossServe(o.chg); const s = W.jserve, V = s.v0, VY = s.spin ? 4.5 : 3.6, up = o.jump ? VY / c.JUMP_G : 0, H = c.EYE + 0.75 + (o.jump ? VY * VY / (2 * c.JUMP_G) : 0), D = V.y * V.y - 19.6 * (H - s.from.y), fall = D > 0 ? (V.y + Math.sqrt(D)) / 9.8 : V.y / 9.8, ideal = c.JS_REL + fall, tUp = ideal - up + (o.jumpOff || 0);
  const x0 = W.x, z0 = W.z, tx = s.from.x + V.x * fall - s.fwd.x * 0.35, tz = s.from.z + V.z * fall - s.fwd.z * 0.35; let hot = null, up0 = null, press = null, airT = 0, held = false, done = false;
  const Y = []; for (let i = 0; i < 8 / dt && W.jserve && !hits.length; i++) {
    f.setTime(c.performance.now() + dt * 1000); c.updateJumpServe(dt); if (hits.length || !W.jserve) break; if (o.see) o.see(c, s);
    if (hot == null && ball.material === 'hot' && s.t > c.JS_REL + V.y / 9.8) hot = s.t; if (up0 == null && ball.material === 'hot' && s.t < c.JS_REL + V.y / 9.8) up0 = s.t; Y.push(ball.position.y);
    if (o.auto) { if (W.air) { W.x += W.air.vx * dt; W.z += W.air.vz * dt; } } else { const u = Math.max(0, Math.min(1, (s.t - 0.5) / Math.max(0.1, (o.jump ? ideal : ideal - 0.1) - 0.5))); W.x = x0 + (tx - x0) * u; W.z = z0 + (tz - z0) * u; if (o.jump && !W.air && !s.jumped && s.t >= tUp) W.air = { y: 0, vy: VY, vx: 0, vz: 0, block: false, serve: true, t: 0, arms: true }; }
    c.camera.position.set(W.x, c.EYE + c.vbAirStep(dt), W.z);
    if (s.swung) continue;
    if (o.auto || o.jump && o.hold != null) { if (W.air) { airT += dt; if (!held && airT >= (o.press ?? 0.05)) { held = true; c.vbPrimaryDown(false); } if (held && !done && airT >= (o.press ?? 0.05) + o.hold) { done = true; if (W.charge) c.vbChargeRelease(); } } }
    else { if (press == null) press = o.at(hot, ideal); if (press != null && !done && s.t >= press) { done = true; c.jumpServeHit('jump', 0.8); } }
    c.vbSwingStep(dt);
  }
  return { up0, ok: hits.length > 0, hit: hits[0] || null, says, hot, ideal, press, Y };
}
module.exports = { serveTry };

// 助跑扣球教學（src/gym/game/13-z-spike-teach.js）的檢查用玩家：真的按著往前、跳、放開（走路照 05-walk.js 的速度和加速，遊戲沒有代跑）
const vm = require('node:vm'), { source, constSource } = require('./tutorial-engine.cjs');
const RUN = 2.6, DASH = 4.9;
function spikeBot(f, dt = 1 / 60) {
  const c = f.c, W = c.walk, setDt = (v) => { dt = v; };
  c.VB_REACH.atk = +/atk: ([\d.]+)/.exec(constSource('VB_REACH'))[1];   // 12-28 扣球碰得到的距離用遊戲裡的（引擎預設 1 公尺太寬，漏球都看不出來）
  c.CHG.full = 0.42; c.vbChgHud = () => {}; c.VBSettings.values.keys ||= {}; c.VBSettings.keyName ||= (k) => String(k || ''); c.esc ||= (s) => s; c.vbManualSetCancel ||= () => {};
  for (const n of ['vbMarkSet', 'vbChargeStart', 'vbChargeRelease', 'vbChargeStep', 'vbPrimaryDown']) vm.runInContext(source(n), c);
  W.joy ||= { x: 0, y: 0 }; let ball = null, t = 0, arm = false;
  const press = () => { arm = true; c.vbPrimaryDown(); }, let_ = () => { arm = false; const ground = W.chargeArmGround && W.chargeArm && !W.air; W.chargeArm = null; W.chargeArmGround = false; if (!ground) c.vbChargeRelease(); };
  const ui = () => vm.runInContext('SPK && SPK.ui || ""', c), spk = () => vm.runInContext('SPK', c);
  // plan：null＝照畫面做；{run,jump,hold,dash}＝舉出後幾秒跑、幾秒跳、按住幾秒（jump:null＝不跳）
  const step = (plan) => {
    const S = spk(), b = S && S.b; if (b !== ball) { ball = b; t = 0; W.keys.delete('w'); W.keys.delete('shift'); if (arm) let_(); }
    const u = ui(); if (!b) return;
    if (u.endsWith('!')) { if (u === 'run!') { if (!arm) press(); W.keys.add('w'); } else if (u === 'jump!') c.vbJump('attack', true); else if (u === 'rel!') let_(); return; }
    t += dt; const p = plan && S.stage ? plan : S.stage ? { run: 0.66, jump: 1.46, hold: 0.32 } : null;
    if (p) {
      if (t >= p.run && !W.air && !W.keys.has('w') && !S.jump) { if (!arm) press(); W.keys.add('w'); if (p.dash) W.keys.add('shift'); }
      if (p.jump != null && t >= p.jump && !W.air && !W.jumpPrep && !S.jump) { if (!arm) press(); c.vbJump('attack', true); }
      if (W.charge && W.charge.t >= p.hold) let_();
    }
    if (!W.air) {   // 走路：平常 2.6、衝刺 4.9（公尺／秒），約 0.1 秒加速到
      const v = W.keys.has('w') ? (W.keys.has('shift') ? DASH : RUN) : 0, fx = -Math.sin(W.yaw) * v, fz = -Math.cos(W.yaw) * v, k = Math.min(1, dt * 12), o = W.vel || [0, 0];
      W.vel = [o[0] + (fx - o[0]) * k, o[1] + (fz - o[1]) * k]; const m = c.spkMv(); if (m) W.vel = [...m]; W.x += W.vel[0] * dt; W.z += W.vel[1] * dt;
    } else { const v = W.keys.has('w') ? RUN * 0.12 : 0; W.x += (W.air.vx - Math.sin(W.yaw) * v) * dt; W.z += (W.air.vz - Math.cos(W.yaw) * v) * dt; }   // 空中照遊戲往前飄（05-walk.js）
    c.vbChargeStep(dt);
  };
  return { step, ui, spk, setDt };
}
module.exports = { spikeBot };

// 攔網教學（src/gym/game/13-z-block-teach.js）的檢查用玩家：走到黃圈、他跳了才按攔網、手往球移（走路 2.6 公尺／秒，遊戲沒有代跑）
const vm = require('node:vm'), { source } = require('./tutorial-engine.cjs');
function blockBot(f, dt = 1 / 60) {
  const c = f.c, W = c.walk; W.joy ||= { x: 0, y: 0 }; c.VBSettings.values.keys ||= {}; c.VBSettings.keyName ||= (k) => String(k || ''); c.esc ||= (s) => s; c.vbManualSetCancel ||= () => {}; c.VB_BLOCK_WORD ||= {};
  if (typeof c.vbBlockHands !== 'function') vm.runInContext(source('vbBlockHands'), c);
  const seen = []; let t = 0, u0 = '';
  // plan：null＝照畫面做；{stay 不走, jump 他跳了幾秒後按（null＝不按）, aim:false 手不移, early 球還有幾秒到就先跳}
  const step = (plan) => {
    const S = c.BLKT; W.keys.clear(); if (!S) return; const u = S.ui || '', p = (S.stage && plan) || {}; if (u !== u0) { u0 = u; if (u) seen.push(u); }
    const y = W.yaw, dx = S.at[0] - W.x, dz = S.at[1] - W.z, d = Math.hypot(dx, dz), fw = -dx * Math.sin(y) - dz * Math.cos(y), r = dx * Math.cos(y) - dz * Math.sin(y);
    if (!p.stay && d > 0.12) for (const [k, on] of [['w', fw > 0.1], ['s', fw < -0.1], ['d', r > 0.1], ['a', r < -0.1]]) if (on) W.keys.add(k);
    const move = () => { if (p.aim !== false) W.blkAim = Math.max(-0.5, Math.min(0.5, (W.blkAim || 0) + S.dir * 0.05)); };
    if (p.stay) [W.x, W.z] = c.toWorldOf(S.c, S.sg * 4.5, 0);   // 站在後面不動
    if (S.clock.held) { if (u === 'jump!') c.vbJump('block'); if (u === 'move!') move(); return; }
    if (!W.air) { const m = !S.stage ? c.blktMv(dt) : !p.stay && d > 0.12 ? [dx / d * 2.6, dz / d * 2.6] : null; if (m) { W.x += m[0] * dt; W.z += m[1] * dt; } }
    if (S.stage) { t = S.up ? t + dt : 0; if (!S.jumped && (p.early ? c.blktLeft() < p.early : S.up && p.jump !== null && t >= (p.jump ?? 0.2))) c.vbJump('block'); if (S.jumped && W.air) move(); }
    c.vbBlockHands(dt);
  };
  return { step, seen };
}
module.exports = { blockBot };

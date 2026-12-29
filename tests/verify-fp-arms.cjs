'use strict';
// 2026-12-01：第一人稱的手、撞擊回饋、攔網高度、坐姿貼合
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.resolve(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const html = read('gym.html'), arms = read('js/fp-arms.js'), real = read('js/avatar-real.js'), ai = read('engine/ai.js'), core = read('server/match/game-core.mjs'), court = read('js/lobby-court.js');

// 第一人稱的手在自己的檔案，遊戲有接上
assert(/import \{ makeRealArms, poseRealArms, disposeRealArms(, addHandDetail)? \} from '\.\/js\/fp-arms\.js'/.test(html), '遊戲要用 js/fp-arms.js');
assert(!/export function (makeRealArms|poseRealArms)/.test(real) && /export const ARM_KIT/.test(real), '舊的第一人稱手已移除');
assert(!/applyMatrix4\(o\.bindMatrixInverse\)/.test(arms + real), '關節位置不能用 bindMatrixInverse（會跟著模型位置變）');
for (const k of ['fpset', 'fpblock', 'fpspike', 'fpopen']) assert(real.includes(`  ${k}: {`) && arms.includes(`'${k}'`), '手形 ' + k);

// 扣球依序甩出：先手肘往前（手還在後面）→ 手碰球 → 手腕下壓（手指朝前再朝下）→ 收到身體左側
const SWING = new Function(arms.match(/const SWING = (\{[\s\S]*?\n\});/)[0] + ' return SWING;')(), r = SWING.r, at = (t) => r.find(k => k[0] === t);
assert(at(-0.03)[2][2] < at(-0.13)[2][2] - 0.2 && at(-0.03)[1][2] > at(0)[1][2] + 0.2, '碰球前：手肘先帶、手還在後面');
assert(at(0)[3][1] > 0.8 && Math.abs(at(0.05)[3][1]) < 0.2 && at(0.11)[3][1] < -0.5, '碰球時手指朝上，接著朝前、再往下壓');
assert(at(0.34)[1][0] < -0.1 && at(0.34)[1][1] < -0.4, '最後收到身體左下側');
for (const A of Object.values(SWING)) for (let i = 1; i < A.length; i++) assert(A[i][0] > A[i - 1][0], '時間要遞增');

// 舉球預備：兩手分開（使用者影片）、手靠近眼睛
const set = html.match(/  set: pair\(\{ e: (\[[^\]]+\]), w: (\[[^\]]+\])/), push = html.match(/  setPush: pair\(\{ e: (\[[^\]]+\]), w: (\[[^\]]+\])/), sw = JSON.parse(set[2]), pw = JSON.parse(push[2]);
assert(Math.abs(sw[0]) >= 0.2 && sw[2] > -0.25, '舉球預備兩手要分開、靠近眼睛');
assert(Math.abs(pw[0]) < Math.abs(sw[0]) && Math.abs(pw[0]) > 0.15, '推出去時往內收一點');

// 接球握法（並拳式）：男女各 38 根骨頭；左右手互為鏡像（兩手都握拳、沒有一手包住另一手）
const bump = JSON.parse(read('assets/models/bump_pose.json'));
for (const s of ['m', 'f']) { assert.equal(Object.keys(bump[s]).length, 38); for (const q of Object.values(bump[s])) assert(Math.abs(Math.hypot(...q) - 1) < 1e-3, '旋轉要是單位長度'); }
for (const s of ['m', 'f']) for (const f of ['index', 'middle', 'ring', 'pinky']) for (const i of [2, 3]) {   // 第二、三節只繞彎曲的軸轉：左右彎的角度要一樣，而且彎很多（握拳）
  const ang = (sd) => 2 * Math.acos(Math.min(1, Math.abs(bump[s][`${f}_0${i}_${sd}`][3]))), l = ang('l'), r = ang('r');
  assert(Math.abs(l - r) < 0.06, `${s} ${f}${i} 左右要對稱：${l.toFixed(2)} / ${r.toFixed(2)}`); if (i === 2) assert(l > 1.2, '要握拳');
}
assert(/sx \* apart, 0, 0\)\.applyQuaternion\(half\)\)\.add\(kick\.p\)/.test(arms) && /const turn = 2 \* Math\.acos/.test(arms), '前臂貼近：正中間最近、往旁邊擺稍微分開、被撞到時不張開');
// 手形（2026-12-01 使用者：手形怪怪的）：拇指往上斜、每根手指各自張開；手背有指甲和指節
const HN = new Function(real.match(/const HANDS = (\{[\s\S]*?\n\});/)[0] + ' return HANDS;')();
for (const k of ['fpset', 'fpblock', 'fpspike', 'fpopen']) { const h = HN[k]; assert(h.fs.length === 4 && h.fc.length === 4 && h.fs[0] > 0 && h.fs[3] < h.fs[2] && h.tspread <= 0.15, k + '：拇指不能水平外翻'); }
assert(/parts\.detail/.test(arms) && /DETAIL\.get\(o\.geometry\)/.test(arms) && /R\.parts\.detail\.material\.dispose\(\)/.test(arms), '指甲、指節：男女各算一次，換角色時清掉');

// 撞擊回饋：只在畫面端，伺服器核心完全沒有；自己的扣球、接球、攔網都有
assert(/fpHit\(b, kind, d\)/.test(html) && /fpHitStep\(dt\)/.test(html) && /kick: flip \? [^:]+: FP_FK\.copy\(FP_HIT\.p\)[^}]+\} : FP_HIT,/.test(html), '撞擊回饋有接上');
assert(!/FP_HIT|fpHit/.test(core), '伺服器核心不能有畫面特效');
assert(/camera\.rotation\.set\(walk\.pitch \+ FP_HIT\.pitch/.test(html) && !/walk\.(pitch|yaw) \+?= [^;]*FP_HIT/.test(html), '鏡頭頓一下不能改到瞄準');
{
  const src = html.match(/function fpMyTouch\(kind, d\) \{[\s\S]*?\n\}/)[0];
  const run = (walk, pose, kind, d) => new Function('walk', 'pose', 'VM', 'roomSpectator', src + '; return fpMyTouch;')({ on: true, ...walk }, pose, { on: false }, () => false)(kind, d);
  assert(run({ air: { block: true } }, 'block', 'block', 0.8) && !run({ air: { block: true } }, 'block', 'block', 3) && !run({ air: {} }, 'cock', 'block', 0.8), '攔網只算自己碰到的');
  assert(run({ swing: {} }, 'swing', 'spike', 0.9) && !run({}, 'hold', 'spike', 0.9), '扣球只算自己揮到的');
  assert(run({ recv: {} }, 'bump', 'bump', 0.9) && !run({}, 'hold', 'bump', 0.9), '接球只算自己接到的');
}
{ // 彈簧：被撞開之後 0.6 秒內停下來，而且不會越晃越大
  const step = (dt, F) => { for (let t = dt; t > 1e-5; t -= 1 / 240) { const h = Math.min(t, 1 / 240); F.v += F.p * -430 * h; F.v *= Math.exp(-17 * h); F.p += F.v * h; } };
  assert(/-430 \* h\)\.multiplyScalar\(Math\.exp\(-17 \* h\)\)/.test(html), '彈簧數值要跟檢查一樣');
  const F = { p: 0, v: 3 }; let max = 0; for (let i = 0; i < 36; i++) { step(1 / 60, F); max = Math.max(max, Math.abs(F.p)); }
  assert(max > 0.05 && max < 0.15 && Math.abs(F.p) < 0.004, `回彈幅度 ${max.toFixed(3)} m、0.6 秒後 ${F.p.toFixed(4)} m`);
}

// 攔網：網子上緣以上碰到手臂就算（跟 AI 攔網一樣）；AI 擊球點跟專項練習（3.25 m）差不多
assert(/p\.y < Math\.min\(cy \+ 0\.2, netH - 0\.05\)/.test(html), '玩家攔網的下限');
const ATK = new Function('return ' + ai.match(/const ATK = (\{[^}]+\})/)[1])(), jump = ATK.vy ** 2 / (2 * 8.4);
assert(jump > 0.8 && jump < 0.92 && ATK.hitY <= 3.25, 'AI 起跳高度約等於專項練習的箱子（0.85 m）');

// 坐姿：骨盆往後倒、髖關節有中間骨頭、衣服貼合
assert(/clothFit\(T\);[^\n]*swayNormals\(T, o\);[^\n]*\s*hipPrep\(T\); (?:await tplRest\(\); )?shoulderPrep\(T\);(?: await tplRest\(\);)?\s*await settleRest\(T, [\s\S]{0,700}?\s+await buildCuts\(T, tplRest\);/.test(real) && /thighhalf_/.test(real) && /seatPelvis/.test(court), '坐姿貼合');
// 12-18 肩膀接縫（使用者「手的關節點會像紙片一樣 肩膀跟上手臂的接縫處」）：上臂中間骨頭、每個人物都接上自己轉一半
assert(/upperarmhalf_/.test(real) && /halfShoulderLink\(R\.B\)/.test(real) && /slerp\(ua\.quaternion, 0\.5\)/.test(real), '肩膀接縫有中間骨頭');
console.log('PASS 第一人稱的手、撞擊回饋、攔網高度、坐姿');

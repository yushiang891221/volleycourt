'use strict';
// 12-25 遠處的人隔格算、中間補一格（07-net.js rsPut／rsMid／rsTrue）：原樣抽出來跑，確認手腳每格都在動、擺回來跟算好的一樣
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
(async () => {
  const T = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), s = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
  const a = s.indexOf('function rsPut('), b = s.indexOf('function realSync()'); assert(a > 0 && b > a); const { rsMid, rsNext, rsTrue } = new Function(s.slice(a, b) + '\nreturn { rsMid, rsNext, rsTrue };')();
  const o = new T.Group(), bone = new T.Bone(), R = { root: o, skel: { bones: [bone] } }, ax = new T.Vector3(0, 0, 1), ang = () => 2 * Math.atan2(bone.quaternion.z, bone.quaternion.w), out = [], x = [];
  let last = null;
  for (let f = 0; f < 40; f++) {   // 每格轉 0.05、走 0.1；偶數格算、單數格不算
    rsTrue(R);
    if (last) { assert(bone.quaternion.equals(last.q) && o.position.equals(last.p), '擺回來要跟算好的一樣'); }
    if (f % 2 === 0) { bone.quaternion.setFromAxisAngle(ax, f * 0.05); if (f % 4 === 0) { const q = bone.quaternion; q.set(-q.x, -q.y, -q.z, -q.w); } o.position.set(f * 0.1, 0, 0); last = { q: bone.quaternion.clone(), p: o.position.clone() }; rsMid(R, 1000 + f * 25); }
    out.push(ang()); x.push(o.position.x);
  }
  for (let f = 4; f < 40; f++) { let d = out[f] - out[f - 1]; d = Math.atan2(Math.sin(d), Math.cos(d)); assert(Math.abs(d - 0.05) < 1e-6, `第 ${f} 格轉 ${d}`); assert(Math.abs(x[f] - x[f - 1] - 0.1) < 1e-9, `第 ${f} 格移動不平均`); }
  R.hp.t = 0; bone.quaternion.identity(); const q = bone.quaternion.clone(); rsMid(R, 9000); assert(bone.quaternion.equals(q), '剛開始隔格的第一次不補（沒有上一次）');
  rsMid(R, 9500); assert(!R.hp.mid, '隔太久不補');
  // 12-29 手機：站著沒事的人三張算一次，中間分三步平均走到
  { const p = [], y = []; R.hp = null; for (let f = 0; f < 40; f++) { if (f % 3 === 0) { rsTrue(R); if (last && f) assert(Math.abs(o.position.x - (f - 3) * 0.1) < 1e-12, '重算之前要先回到算好的姿勢'); bone.quaternion.setFromAxisAngle(ax, f * 0.05); o.position.set(f * 0.1, 0, 0); rsMid(R, 1000 + f * 17, 3); } else rsNext(R); p.push(ang()); y.push(o.position.x); }
    for (let f = 7; f < 40; f++) { assert(Math.abs(p[f] - p[f - 1] - 0.05) < 1e-4, `三張一次：第 ${f} 張轉 ${p[f] - p[f - 1]}`); assert(Math.abs(y[f] - y[f - 1] - 0.1) < 1e-9, `三張一次：第 ${f} 張移動不平均`); }
    rsNext(R); rsNext(R); const q2 = bone.quaternion.clone(); rsNext(R); assert(bone.quaternion.equals(q2), '走到位就停，不會走過頭'); }
  assert(/mid = av !== TP\.av/.test(s), '自己不能補中間');
  console.log('PASS 遠處的人隔格算：手腳每格都平均在動，下一格跟算好的完全一樣');
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });

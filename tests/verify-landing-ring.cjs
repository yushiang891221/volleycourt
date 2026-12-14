// 使用者 12-14「地上落點圈會有錯誤」：跳發（上旋）、飄球的落點圈要跟球真正落地的地方一樣；會撞網的球不畫
//   拿真正的球物理（engine/ball.js）飛到落地，跟 vbPredict 的答案比
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (n) => { const i = src.indexOf('function ' + n + '('); assert(i >= 0, n); return src.slice(i, src.indexOf('\n}', i) + 2); };
const { vbPredict, vbNetStop } = new Function(`const VB = { ts: 0.7 }, BALL_R = 0.105, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, toLocalOf = (c, x, z) => [x, z];
  ${fn('vbPredict')} ${fn('vbFloatStep')} ${fn('vbPredictFx')} ${fn('vbNetStop')} return { vbPredict, vbNetStop };`)();
(async () => {
  const { ballSubstep } = await import(pathToFileURL(path.join(__dirname, '../engine/ball.js')).href);
  const W = { R: 0.105, H: 200, segs: [], nets: [{ rot: 0 }], toLocal: (c, x, z) => [x, z], netTop: 2.43, netRoll: () => 0.5, now: () => 0, midpoint: true };
  const fly = (b0) => { const b = { v: { ...b0.v }, acc: b0.acc, float: b0.float && { ...b0.float } }, p = { ...b0.p }; let t = 0; while (!b.floorHit && t < 5) { ballSubstep(b, p, 1 / 600, W); t += 1 / 600; } return { hit: b.floorHit, net: !!b.netEv, t }; };
  const cases = { 一般: {}, 跳發上旋: { acc: { x: 0, y: -8, z: 0 }, v: { x: 22, y: 3.2, z: -1.5 } }, 飄球: { float: { t: 0.1, w: 6, ph: 2, a: 12 }, v: { x: 15, y: 3.6, z: 1 } }, 輕飄: { float: { t: 0, w: 4.6, ph: 5, a: 4.5 }, v: { x: 12.5, y: 4.6, z: 0 } } };
  for (const [name, c] of Object.entries(cases)) {
    const p = { x: -9, y: 3.2, z: 0.5 }, b = { v: { x: 13, y: 4.5, z: -1 }, ...c }, r = fly({ p, ...b }), q = vbPredict(p, b.v, 0.105, b);
    assert(!r.net, name + ' 這個例子不該撞網'); const err = Math.hypot(q.x - r.hit[0], q.z - r.hit[1]), old = vbPredict(p, b.v, 0.105), oldErr = Math.hypot(old.x - r.hit[0], old.z - r.hit[1]);
    assert(err < 0.12, `${name} 圈差 ${err.toFixed(2)} m`); assert(Math.abs(q.t * 0.7 - r.t) < 0.02, name + ' 時間'); assert(!vbNetStop({}, p, b, q), name + ' 過得了網');
    // 連線的人：球路是用 VBMatchSync.sample 推的，推到一半再預測，落點也要一樣
    const age = 0.2, S = require('../js/match-sync.js').sample({ p: [p.x, p.y, p.z], v: [b.v.x, b.v.y, b.v.z], a: b.acc && [b.acc.x, b.acc.y, b.acc.z], f: b.float && [b.float.t, b.float.w, b.float.ph, b.float.a] }, age), V = (q2) => ({ x: q2[0], y: q2[1], z: q2[2] });
    const q3 = vbPredict(V(S.p), V(S.v), 0.105, { acc: b.acc, float: b.float && { ...b.float, t: b.float.t + age } }); assert(Math.hypot(q3.x - r.hit[0], q3.z - r.hit[1]) < 0.15, name + ' 連線時的圈');
    if (c.acc) assert(oldErr > 1, '舊算法本來就差很多，這個例子才有意義');
  }
  const p = { x: -9, y: 3, z: 0 }, b = { v: { x: 16, y: 0.2, z: 0 } }; assert(fly({ p, ...b }).net, '這球真的會撞網'); assert(vbNetStop({}, p, b, vbPredict(p, b.v, 0.105, b)), '會撞網的球不畫圈');
  // 很多種飄球：圈說會過網＝真的會過、說會撞＝真的撞（剛好在網帶邊邊 3 公分內的不算）
  let n = 0, bad = 0, hits = 0; for (let i = 0; i < 400; i++) { const R = (k) => { const x = Math.sin(i * 12.9 + k * 78.2) * 43758.5; return x - Math.floor(x); }, q = { x: -9, y: 2.6 + R(1), z: 0 }, f = { v: { x: 12 + 5 * R(2), y: 2 + 3 * R(3), z: 2 * R(4) - 1 }, float: { t: 0, w: 4.5 + 3 * R(5), ph: 6.3 * R(6), a: 4.5 + 7.5 * R(7) } }, pr = vbPredict(q, f.v, 0.105, f), r = fly({ p: q, ...f }); n++; hits += r.net; if (vbNetStop({}, q, f, pr) !== r.net) bad++; else if (!r.net) assert(Math.hypot(pr.x - r.hit[0], pr.z - r.hit[1]) < 0.15); }
  assert(hits > 20 && bad <= 8, `撞網判斷錯 ${bad}／${n}（真的撞網 ${hits}）`);
  console.log('PASS 落點圈：一般、跳發上旋、飄球都跟真正落地一樣，會撞網的不畫');
})().catch((e) => { console.error(e); process.exit(1); });

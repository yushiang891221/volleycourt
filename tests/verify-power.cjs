'use strict';
// 12-29 樣板一球第二段：接、舉、扣的身體出力先後（js/avatar-power.js）。用一副簡單骨架算：腿先、身體跟上、碰球那一刻回到原位（手才貼得到球）；第一人稱、慢動作停住、開關關著都不動
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { pathToFileURL } = require('node:url'), assert = require('node:assert');
const root = path.resolve(__dirname, '..'), three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href;
(async () => {
  const real = fs.readFileSync(path.join(root, 'js/avatar-real.js'), 'utf8');
  assert.match(real, /if \(globalThis\.VBSettings\?\.sample\) import\('\.\/avatar-power\.js'\)/, '開關開著才下載'); assert.doesNotMatch(real, /^import .*avatar-power/m);
  const at = (s) => { const i = real.indexOf(s); assert(i > 0, s); return i; };
  assert(at('if (powerStep) powerStep(') < at('  spikeOnBall(av, R, dt, ds, gs, jy);') && at('if (powerStep) powerStep(') < at('  recvCenter(av, R); recvReach('), '要在伸手之前，手才會補回球上');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'power-'));
  try {
    fs.writeFileSync(path.join(dir, 'p.mjs'), fs.readFileSync(path.join(root, 'js/avatar-power.js'), 'utf8').replace("from 'three'", `from '${three}'`));
    const T = await import(three), { powerStep, POWER } = await import(pathToFileURL(path.join(dir, 'p.mjs')).href), V = (x, y, z) => new T.Vector3(x, y, z), wpos = (b) => b.getWorldPosition(V());
    const setWorldQ = (b, q) => { b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true); };
    const ik = (a, b, c, t, pole) => { const S = wpos(a), l1 = S.distanceTo(wpos(b)), l2 = wpos(b).distanceTo(wpos(c)), d = t.clone().sub(S), L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(d.length(), (l1 + l2) * 0.9999)); d.normalize(); const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), p = pole.clone().sub(S); p.addScaledVector(d, -p.dot(d)).normalize(); const k = S.clone().addScaledVector(d, ca * l1).addScaledVector(p, Math.sqrt(1 - ca * ca) * l1), g = S.clone().addScaledVector(d, L);
      for (const [x, y, w] of [[a, b, k], [b, c, g]]) { const q = new T.Quaternion().setFromUnitVectors(wpos(y).sub(wpos(x)).normalize(), w.clone().sub(wpos(x)).normalize()); setWorldQ(x, q.multiply(x.getWorldQuaternion(new T.Quaternion()))); } };
    const K = { wpos, setWorldQ, ikLeg: (B, s, t, p) => ik(B['thigh_' + s], B['calf_' + s], B['foot_' + s], t, p) };
    const make = (tilt, bend) => { const g = new T.Group(), rt = new T.Group(), B = {}; g.add(rt); const add = (n, par, x, y, z) => { const o = new T.Object3D(); o.name = n; par.add(o); par.updateWorldMatrix(true, false); o.position.copy(par.worldToLocal(V(x, y, z))); B[n] = o; return o; };
      const pe = add('pelvis', rt, 0, 1, 0), s1 = add('spine_01', pe, 0, 1.1, 0), s2 = add('spine_02', s1, 0, 1.22, 0), s3 = add('spine_03', s2, 0, 1.34, 0); add('neck_01', s3, 0, 1.52, 0);
      for (const [s, k] of [['l', 1], ['r', -1]]) { const th = add('thigh_' + s, pe, 0.1 * k, 0.97, 0), ca = add('calf_' + s, th, 0.1 * k, 0.53, 0.06); add('foot_' + s, ca, 0.1 * k, 0.1, 0); add('upperarm_' + s, add('clavicle_' + s, s3, 0.05 * k, 1.45, 0), 0.18 * k, 1.45, 0); if (bend) ca.rotation.x = bend; }
      if (tilt) s1.rotation.x = tilt; g.updateMatrixWorld(true); return { g, B, R: { root: rt, B } }; };
    const O = T.Object3D.prototype, O0 = [O.getWorldPosition, O.getWorldQuaternion];
    // 每格先擺回原本的姿勢再加（遊戲也是這樣）
    const play = (tk, slot, o = {}) => { const M = make(o.tilt, o.bend), all = [M.R.root, ...Object.values(M.B)], base = all.map((b) => [b.position.clone(), b.quaternion.clone()]), hz = o.hz || 60, out = [];
      const s0 = wpos(M.B.upperarm_r), f0 = [wpos(M.B.foot_l), wpos(M.B.foot_r)];
      for (let i = 0; i <= hz * 1.4; i++) { all.forEach((b, j) => { b.position.copy(base[j][0]); b.quaternion.copy(base[j][1]); }); M.g.updateMatrixWorld(true);
        const t = 0.5 - i / hz, hit = t <= 1e-6, av = { g: M.g, left: !!o.left, _tk: t > (o.back ? -0.65 : -0.25) ? tk : null, _fpv: o.fp, _spd: o.spd, _setBk: !!o.back, _spk: { push: -1 }, _rcv: {}, _snd: { push: -1 } };
        if (slot === '_spk') av._spk = hit ? { push: Math.min(-t, 0.6), on: false } : { push: -1, on: t < 0.2, t }; else if (t < 0.38 && t > (o.back ? -0.6 : -0.09)) av[slot] = { on: !hit || slot === '_rcv', t: Math.max(0, t), push: hit && slot === '_snd' ? Math.max(0, -t) : -1 };
        O.getWorldPosition = function (t) { this.updateWorldMatrix(false, false); return t.setFromMatrixPosition(this.matrixWorld); }; O.getWorldQuaternion = function (t) { this.updateWorldMatrix(false, false); this.matrixWorld.decompose(V(), t, V()); return t; };   // 遊戲擺姿勢時讀位置不會更新上層骨頭（js/avatar-real.js rfGWP），照樣試
        try { powerStep(av, M.R, 1 / hz, 1, o.jy ?? (slot === '_spk' ? 0.6 : 0), K); } finally { [O.getWorldPosition, O.getWorldQuaternion] = O0; } M.g.updateMatrixWorld(true);
        const p = wpos(M.B.pelvis), n = wpos(M.B.neck_01).sub(p), yaw = (a, b) => { const d = wpos(M.B[a]).sub(wpos(M.B[b])); return Math.atan2(-d.z, d.x); };
        out.push({ t, hip: p.y, lean: Math.atan2(n.z, n.y), pv: yaw('thigh_l', 'thigh_r'), sh: yaw('upperarm_l', 'upperarm_r'), knee: M.B.calf_r.rotation.x, arm: wpos(M.B.upperarm_r).distanceTo(s0), foot: Math.max(wpos(M.B.foot_l).distanceTo(f0[0]), wpos(M.B.foot_r).distanceTo(f0[1])), hand: M.R.pwH || 0 }); }
      return out; };
    const near = (L, t) => L.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), least = (L, k) => L.reduce((a, b) => b[k] < a[k] ? b : a), most = (L, k) => L.reduce((a, b) => b[k] > a[k] ? b : a);
    for (const hz of [30, 60, 120]) {
      const S = play('set', '_snd', { hz }), lo = least(S, 'hip'), c = near(S, 0); assert(lo.hip < 0.9 && lo.t > 0.1 && lo.t < 0.25, `舉球先蹲 ${lo.hip} ${lo.t}`); assert(Math.abs(c.hip - 1) < 0.005 && c.hand < 0.005, '舉球碰球那一刻站回來、手到位'); assert(S.every((x) => x.foot < 0.006), '舉球蹲的時候腳踩在原地');
      assert(near(S, 0.1).hand > 0.05 && near(S, 0.1).hip > lo.hip, '腿先往上、手還沒到');
      {   // 背舉（12-29）：送球前胸口往後拉開（手還是對著球，伸手那一步會讓髖往前頂出去），送出去再多仰一點跟著球，之後站直；蹲、腿先出力跟正舉一樣
        const K1 = play('set', '_snd', { hz, back: true }), kc = near(K1, 0); assert(near(K1, 0.3).lean > -0.01, '球還遠的時候跟以前一樣'); assert(kc.lean < -0.065 && Math.abs(kc.hip - c.hip) < 0.02, `背舉碰球時胸口拉開 ${kc.lean}`); assert(most(K1, 'hip').hip < 1.005 && Math.abs(least(K1, 'hip').hip - lo.hip) < 0.01, '蹲一樣多'); assert(near(K1, -0.15).lean < kc.lean - 0.02, '送出去再多仰一點'); assert(Math.abs(near(K1, -0.55).lean) < 0.02, '半秒後站直');
        for (let i = 1; i < K1.length; i++) assert(Math.abs(K1[i].lean - K1[i - 1].lean) * hz < 2.5, `不會一格彈過去 ${K1[i].t}`); assert(play('set', '_snd', { hz, back: true, fp: true }).every((x) => Math.abs(x.lean) < 1e-9), '第一人稱背舉不動');
      }
      const H = play('spike', '_spk', { hz }), w = near(H, 0.22); assert(w.lean < -0.12 && w.knee > 0.4, `扣球先往後拉開 ${w.lean} ${w.knee}`); assert(Math.abs(near(H, 0).lean) < 0.08, '扣球碰球時身體回正'); assert(near(H, -0.1).lean > 0.05, '打完往前彎'); assert(most(H, 'arm').arm < 0.001, '揮臂的肩膀留在原位，手才到得了球');
      const R = play('bump', '_rcv', { hz }); assert(most(R, 'lean').lean > 0.05 && most(R, 'lean').t > 0.05, `接球前上身往前壓 ${most(R, 'lean').lean} ${most(R, 'lean').t}`); assert(Math.abs(near(R, 0).lean) < 0.03, '接球那一刻回到原位'); assert(least(R, 'lean').t < 0, '碰到後才往上帶');
      for (const L of [S, H, R]) { const z = L[L.length - 1]; assert(Math.abs(z.hip - 1) < 0.003 && Math.abs(z.lean) < 0.003 && Math.abs(z.sh) < 0.003, '做完完全回到原本的樣子'); }
    }
    const H = play('spike', '_spk', { hz: 120 }), half = (k) => { const a = near(H, 0.2)[k], z = near(H, -0.05)[k]; return H.find((x) => x.t < 0.2 && (x[k] - a) / (z - a) > 0.5).t; }; assert(half('pv') > half('sh') + 0.02, `髖比肩膀先轉 ${half('pv')} ${half('sh')}`);
    const Lh = play('spike', '_spk', { left: true }); assert(Math.sign(near(Lh, 0.22).sh) === -Math.sign(near(H, 0.22).sh), '左撇子左右相反');
    assert(near(play('spike', '_spk', { tilt: -0.6, bend: 1.8 }), 0.22).lean > -0.62, '本來就往後仰的（電腦球員）不再加');
    for (const [a, b] of [['set', '_snd'], ['spike', '_spk'], ['bump', '_rcv']]) { for (const x of play(a, b, { fp: true })) assert(Math.abs(x.hip - 1) < 1e-9 && Math.abs(x.lean) < 1e-9, '第一人稱不動'); for (const x of play(a, b, { spd: 0 })) assert(Object.values(x).every(Number.isFinite), '重播停住那一格不能壞'); }
    // 攔網（12-29）：腿先蹬直才離地 → 碰球前收腹往前壓 → 打完放鬆；沒有球來也不會僵住。身體照遊戲的跳法往上（腳跟著整個人離地，這裡的整副骨架一起往上移）
    const blk = (o = {}) => { const M = make(0, 0.2), all = [M.R.root, ...Object.values(M.B)], base = all.map((b) => [b.position.clone(), b.quaternion.clone()]), hz = o.hz || 60, out = [];
      for (let i = 0; i <= hz * 1.5; i++) { all.forEach((b, j) => { b.position.copy(base[j][0]); b.quaternion.copy(base[j][1]); }); const t = i / hz, jy = Math.max(0, 4.3 * t - 4.5 * t * t), T0 = o.ball ? 0.3 - t : 9, A = { st: jy > 0 ? 1 : 0, on: T0 > 0 && T0 < 0.3, t: Math.max(0, T0), push: T0 <= 0 && T0 > -0.5 ? -T0 : -1 };
        M.R.root.position.y += jy * 1.15; M.g.updateMatrixWorld(true); const h0 = 1 + jy * 1.15, hand0 = wpos(M.B.upperarm_r);
        powerStep({ g: M.g, _tk: A.st ? 'block' : null, _fpv: o.fp, _spd: o.spd, _blk: A, _spk: { push: -1 }, _rcv: {}, _snd: { push: -1 } }, M.R, 1 / hz, 1, jy, K); M.g.updateMatrixWorld(true);
        const p = wpos(M.B.pelvis), n = wpos(M.B.neck_01).sub(p), k = wpos(M.B.calf_r), kn = k.clone().sub(wpos(M.B.thigh_r)).angleTo(wpos(M.B.foot_r).sub(k)); out.push({ t, jy, dip: h0 - p.y, foot: wpos(M.B.foot_r).y, lean: Math.atan2(n.z, n.y), kn, hd: wpos(M.B.upperarm_r).distanceTo(hand0) }); }
      return out; };
    for (const hz of [30, 60, 120]) {
      const E = blk({ hz }), H = blk({ hz, ball: true }), at2 = (L, t) => L.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a), E0 = blk({ hz, fp: true });
      assert(most(E, 'dip').dip > 0.08 && most(E, 'dip').t < 0.12, `攔網起跳先蹲 ${most(E, 'dip').dip} ${most(E, 'dip').t}`); assert(at2(E, 0.034).foot < 0.14, `腿蹬直之前腳還在地上 ${at2(E, 0.034).foot}`); assert(Math.abs(at2(E, 0.21).dip) < 0.02, '蹬完身體照原本的高度，不會跳比較低');
      assert(E.filter((x) => x.foot > 0.45 && x.t < 0.14).every((x) => x.kn < 0.55), `腳離地時腿是伸直的 ${E.filter((x) => x.foot > 0.45 && x.t < 0.14).map((x) => x.kn.toFixed(2))}`);
      assert(at2(H, 0.3).lean > 0.08, `碰球那一刻收腹往前壓 ${at2(H, 0.3).lean}`); assert(at2(H, 0.12).lean < 0.06, '球還沒來不先壓'); assert(most(E, 'lean').lean > 0.05, '沒有球來，最高點也往前壓一下'); assert(most(H, 'lean').lean < 0.25, '不會彎過頭');
      for (const L of [E, H]) { for (let i = 1; i < L.length; i++) assert(Math.abs(L[i].lean - L[i - 1].lean) * hz < 3.2, `身體不會一格跳過去 ${L[i].t} ${(L[i].lean - L[i - 1].lean) * hz}`); const z = L[L.length - 1]; assert(Math.abs(z.dip) < 0.003 && Math.abs(z.lean) < 0.003, '落地後完全回到原本的樣子'); }
      for (const x of E0) assert(Math.abs(x.dip) < 1e-9 && Math.abs(x.lean) < 1e-9, '第一人稱攔網不動');
    }
    for (const x of blk({ ball: true, spd: 0 })) assert(Object.values(x).every(Number.isFinite), '重播停住不能壞');
    // 站著發球（12-29）：球掉下來時重心往後腳、胸口拉開 → 打的時候髖先往前送、人不飄起來 → 打完跟著往前，最後回到原位。只看畫面上那顆球，誰發的都一樣
    const srv = (o = {}) => { const M = make(0, 0.2), g0 = wpos(M.B.foot_l).y; for (const x of ['l', 'r']) { const b = new T.Object3D(); M.B['foot_' + x].add(b); b.position.set(0, -0.06, 0.13); M.B['ball_' + x] = b; } M.g.updateMatrixWorld(true);
      const all = [M.R.root, ...Object.values(M.B)], base = all.map((b) => [b.position.clone(), b.quaternion.clone()]), hz = o.hz || 60, out = [], P = V(0, 1.6, 0.4), R0 = 0.28, v0 = 4.6, y0 = 1.85, H = 2.35, TH = R0 + (v0 + Math.sqrt(v0 * v0 + 19.6 * (y0 - H))) / 9.8;
      for (let i = 0; i <= hz * 2.4; i++) { all.forEach((b, j) => { b.position.copy(base[j][0]); b.quaternion.copy(base[j][1]); }); const t = i / hz, e = t - R0, hit = !o.miss && t >= TH; if (e < 0) P.set(0, 1.2 + 0.65 * t / R0, 0.4); else if (hit && o.stop && t < TH + 0.13) P.set(0, H, 0.4); else if (hit) P.set(0, H + 1.5 * (t - TH), 0.4 + 14 * (t - TH)); else P.set(0, Math.max(0.1, y0 + v0 * e - 4.9 * e * e), 0.4);
        const near = Math.abs(t - TH) < 0.12; M.R.root.position.y += near && !o.miss ? 0.15 * (1 - Math.abs(t - TH) / 0.12) : 0; M.g.updateMatrixWorld(true);
        const av = { g: M.g, _tk: null, _fpv: o.fp, _spd: o.spd, _toB: t < R0 + 0.12 ? { p: P, w: t < R0 ? 1 : 1 - (t - R0) / 0.12 } : null, _srvBall: t > TH - 0.13 && t < TH + 0.2 && !o.miss ? { position: P, userData: { lock: null } } : null, _spk: { push: -1 }, _rcv: {}, _snd: { push: -1 } };
        powerStep(av, M.R, 1 / hz, 1, 0, K); M.g.updateMatrixWorld(true); powerStep.feet(av, M.R, 1, 0, K); M.g.updateMatrixWorld(true);
        const p = wpos(M.B.pelvis), n = wpos(M.B.neck_01).sub(p); out.push({ t: t - TH, hip: p.z, y: p.y, lean: Math.atan2(n.z, n.y), toe: Math.min(wpos(M.B.ball_l).y, wpos(M.B.ball_r).y), slide: Math.max(...['l', 'r'].map((x) => Math.abs(wpos(M.B['foot_' + x]).z))) }); }
      return out; };
    for (const hz of [30, 60, 120]) {
      const Q = srv({ hz }), lo = least(Q, 'hip'), z0 = Q.filter((x) => x.t < -0.66), c = near(Q, 0); assert(lo.hip < -0.05 && lo.t < -0.1 && lo.t > -0.45, `發球先往後坐 ${lo.hip} ${lo.t}`); assert(z0.every((x) => Math.abs(x.hip) < 0.01), '球剛離手身體不亂動'); assert(near(Q, -0.22).lean < -0.05, '胸口拉開'); assert(c.hip > 0.05, `打的時候髖已經送到前面 ${c.hip}`); assert(near(Q, 0.17).lean > 0.05, '打完上身跟著往前');
      assert(most(Q, 'toe').toe < 0.125, `站著發球腳尖不會飄起來（以前 18 公分） ${most(Q, 'toe').toe}`); assert(least(Q, 'toe').toe > 0.02, `腳不陷進地板 ${least(Q, 'toe').toe}`);
      for (let i = 1; i < Q.length; i++) assert(Math.abs(Q[i].hip - Q[i - 1].hip) * hz < 2.5, `髖不會一格跳過去 ${Q[i].t}`);
      { const Z = srv({ hz, stop: true }).filter((x) => x.t > 0.01 && x.t < 0.12); assert(Z.every((x) => x.hip > 0.05), `球停在手上時髖留在前面，不會又往後拉 ${Z.map((x) => x.hip.toFixed(2))}`); }
      const M = srv({ hz, miss: true }); for (const L of [Q, M]) { const z = L[L.length - 1]; assert(Math.abs(z.hip) < 0.003 && Math.abs(z.lean) < 0.003, '發完、沒打到都會回到原本的樣子'); }
    }
    { const A = { g: new T.Group(), _spk: { push: -1 }, _rcv: {}, _snd: { push: -1 } }, M = make(0, 0.2), P = V(0, 2.4, 0.4), tk = { p: P, w: 1 }; A._toB = tk; powerStep(A, M.R, 1 / 60, 1, 0, K); A._toB = null; for (let i = 0; i < 40; i++) powerStep(A, M.R, 1 / 60, 1, 0, K); A._srvBall = { position: P, userData: { lock: { av: A, t0: performance.now() } } }; powerStep(A, M.R, 1 / 60, 1, 0, K); assert(M.R.pw.sv && M.R.pw.sv.h >= 0, '球停在手上（擊球停格）那一刻就知道打到了'); }
    for (const x of srv({ spd: 0 })) assert(Object.values(x).every(Number.isFinite), '停住不能壞');
    // 往前撲落地（12-29）：貼地多沉一下、腳尖小彈、站起來放慢；撲出去、碰球和整段長度都不變，頭不往地板點，側滾、滑倒、第一人稱不動
    { const mo = fs.readFileSync(path.join(root, 'js/avatar-mocap.js'), 'utf8'), src = mo.match(/const LAND_W = .*\n.*landWarp = .*\n/); assert(src, '找不到 landWarp'); assert.match(mo, /side \|\| av\._fpv \? av\._ft \|\| 0 : landWarp\(/, '側滾和第一人稱不放慢');
      const G = { VBSettings: { sample: true } }, warp = new Function('globalThis', src[0].replace('export ', '') + 'return landWarp;')(G);
      for (let t = 0, q = 0; t < 1.6; t += 1 / 120) { const w = warp(t); if (t <= 0.58) assert.strictEqual(w, t, '碰球以前跟現在一樣'); assert(w >= q - 1e-9 && w <= t + 0.011, `動作不倒退、不超前 ${t} ${w}`); assert(w - q < 0.015, '不會跳一格'); q = w; }
      assert(warp(0.72) < 0.66, '貼地多沉一下'); assert(warp(1.2) >= 1.12, '還是 1.2 秒站起來'); G.VBSettings.sample = false; assert.strictEqual(warp(0.9), 0.9, '開關關著一樣');
      const land = (o = {}) => { const M = make(0, 0.2), all = [M.R.root, ...Object.values(M.B)], base = all.map((b) => [b.position.clone(), b.quaternion.clone()]), out = []; M.R.actFwd = !o.side; M.R.actLat = V(1, 0, 0); const h0 = M.B.neck_01.getWorldQuaternion(new T.Quaternion()), c0 = M.B.calf_l.quaternion.clone(), s0 = M.B.spine_03.getWorldQuaternion(new T.Quaternion());
        for (let t = 0; t < 1.2; t += 1 / 60) { all.forEach((b, j) => { b.position.copy(base[j][0]); b.quaternion.copy(base[j][1]); }); M.g.updateMatrixWorld(true); powerStep({ g: M.g, _fpv: o.fp, _ff: o.slip ? 'slip' : true, _fa: 1, _ft: t, _spd: o.spd, _spk: { push: -1 }, _rcv: {}, _snd: { push: -1 } }, M.R, 1 / 60, 1, 0, K); M.g.updateMatrixWorld(true); out.push({ t, head: h0.angleTo(M.B.neck_01.getWorldQuaternion(new T.Quaternion())), back: s0.angleTo(M.B.spine_03.getWorldQuaternion(new T.Quaternion())), knee: c0.angleTo(M.B.calf_l.quaternion) }); } return out; };
      const Q = land(); assert(most(Q, 'back').back > 0.08 && most(Q, 'back').t > 0.5 && most(Q, 'back').t < 0.74, '胸口貼地時上背拱一下'); assert(most(Q, 'head').head < 0.03, `頭保持平 ${most(Q, 'head').head}`); const k = most(Q, 'knee'); assert(k.knee > 0.25 && k.knee < 0.35 && k.t > 0.7 && k.t < 0.85, '腳尖碰地後小彈'); assert(Q.filter((x) => x.t < 0.48 || x.t > 1.05).every((x) => x.back < 1e-6 && x.knee < 1e-6), '前後都回到原位');
      for (const o of [{ side: true }, { slip: true }, { fp: true }]) assert(land(o).every((x) => x.back < 1e-6 && x.knee < 1e-6), '側滾、滑倒、第一人稱不動'); }
    // 揮完收手（12-30）：手從頭上揮到對側腰，手肘、前臂都要在肚子和大腿前面；打到球那一刻不動、不會一格跳過去、左撇子左右相反；第一人稱、炫技、接著做別的動作不動
    { assert(at('if (powerStep) powerStep.clear(') > at('if (CONTACT_ON() && av._tk === \'spike\') spikeOnBall('), '全部擺好之後才避開身體'); const K2 = { ...K, ikArm: (B, s, t, p) => ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], t, p) };
      const swing = (o = {}) => { const M = make(0.35, 0.3), sd = o.left ? 'l' : 'r', sg = o.left ? 1 : -1, U = M.B['upperarm_' + sd], lo = new T.Object3D(), ha = new T.Object3D(); U.add(lo); lo.position.set(0, 0.27, 0); lo.add(ha); ha.position.set(0, 0.24, 0); M.B['lowerarm_' + sd] = lo; M.B['hand_' + sd] = ha; for (const x of ['l', 'r']) M.B['thigh_' + x].rotation.x = -0.5; M.g.updateMatrixWorld(true);
        const hz = o.hz || 60, out = [], S = wpos(U), key = [[-0.1, 0, 0.5, 0.05], [0.05, 0, 0.5, 0.15], [0.12, 0.1, 0.1, 0.45], [0.2, 0.25, -0.42, 0.02], [0.45, 0.25, -0.42, 0.02], [0.7, -0.06, -0.48, 0.1]];
        for (let i = 0; i <= hz * 1.6; i++) { const t = i / hz - 0.1; let j = 0; while (j < key.length - 2 && t > key[j + 1][0]) j++; const a = key[j], b = key[j + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), e = u * u * (3 - 2 * u), m = (n) => a[n] + (b[n] - a[n]) * e;
          U.quaternion.identity(); lo.quaternion.identity(); M.g.updateMatrixWorld(true); K2.ikArm(M.B, sd, S.clone().add(V(-sg * m(1), m(2), m(3))), S.clone().add(V(-sg * 0.1, -0.3, -0.05))); M.g.updateMatrixWorld(true); const E0 = wpos(lo), W0 = wpos(ha);
          const hit = t >= 0; powerStep.clear({ g: M.g, left: !!o.left, _tk: hit ? (o.next && t > 0.15 ? o.next : null) : 'spike', _emo: o.emo, _fpv: o.fp, _spd: o.spd, _spk: { push: hit && t < 0.5 && !o.miss ? t : -1 } }, M.R, 1 / hz, 1, K2); M.g.updateMatrixWorld(true);
          const E = wpos(lo), W = wpos(ha), ch = M.B.spine_01, q = (p) => ch.worldToLocal(p.clone()), f = [E, E.clone().lerp(W, 0.35), E.clone().lerp(W, 0.7)].map(q); out.push({ t, E, W, E0, W0, mv: E.distanceTo(E0) + W.distanceTo(W0), sg, in: Math.max(...f.map((p) => (p.y > -0.05 && p.y < 0.36 && Math.abs(p.x) < 0.13 ? 0.15 - p.z : -1))), in0: Math.max(...[E0, E0.clone().lerp(W0, 0.35), E0.clone().lerp(W0, 0.7)].map(q).map((p) => (p.y > -0.05 && p.y < 0.36 && Math.abs(p.x) < 0.13 ? 0.15 - p.z : -1))), len: Math.abs(S.distanceTo(E) - 0.27) + Math.abs(E.distanceTo(W) - 0.24) }); }
        return out; };
      for (const hz of [30, 60, 120]) for (const left of [false, true]) { const Q = swing({ hz, left }), a = near(Q, 0.3); assert(a.in0 > 0.08, `原本真的陷進肚子 ${a.in0}`); for (const x of Q) { assert(x.in < 0.015, `手臂陷進肚子 ${x.t} ${x.in}`); assert(x.len < 1e-3, '手臂長度不變'); if (x.t < 0.05) assert(x.mv < 1e-6, '碰球那一刻手不動'); } assert((a.E.x - 0) * a.sg > 0.1, `手肘留在外側 ${a.E.x}`); assert(near(Q, 1.45).mv < 0.01, '做完放開');
        for (let i = 1; i < Q.length; i++) for (const n of ['E', 'W']) { const v = Q[i][n].distanceTo(Q[i - 1][n]) * hz, v0 = Q[i][n + '0'].distanceTo(Q[i - 1][n + '0']) * hz; if (process.env.SHOW && v > v0 + 1.5) console.log(hz, left, Q[i].t.toFixed(3), n, v0.toFixed(1), v.toFixed(1)); assert(v < v0 + 6, `不會一格跳過去 ${Q[i].t} ${v0} ${v}`); } }
      assert(near(swing({ miss: true }), 0.3).in < 0.015, '揮空也一樣'); for (const o of [{ fp: true }, { emo: 1 }]) assert(swing(o).every((x) => x.mv < 1e-6), '第一人稱、炫技不動'); assert(near(swing({ next: 'bump' }), 0.6).mv < 0.01, '接著去接球就放開'); assert(swing({ spd: 0 }).every((x) => Number.isFinite(x.E.x + x.W.x)), '停住不能壞'); }
    assert.strictEqual(POWER.on, true); console.log('接、舉、扣、攔、發：腿先出力、身體跟上、手最後到；碰球那一刻回到原位 通過');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });

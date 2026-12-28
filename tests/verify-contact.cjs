'use strict';
// 12-29 樣板一球：碰到那一格手貼著球（js/avatar-contact.js）。用一副簡單骨架算：開關關著一根骨頭都不動；開著，接、舉、站著打都貼到球；碰完收回原位、腳不離地
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { pathToFileURL } = require('node:url'), assert = require('node:assert');
const root = path.resolve(__dirname, '..'), three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contact-'));
  try {
    fs.writeFileSync(path.join(dir, 'c.mjs'), fs.readFileSync(path.join(root, 'js/avatar-contact.js'), 'utf8').replace("from 'three'", `from '${three}'`));
    const T = await import(three), { contactClose } = await import(pathToFileURL(path.join(dir, 'c.mjs')).href), V = (x, y, z) => new T.Vector3(x, y, z), wpos = (b) => b.getWorldPosition(new T.Vector3());
    const setWorldQ = (b, q) => { b.quaternion.copy(b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true); };
    const aim = (b, c, d) => { const q = new T.Quaternion().setFromUnitVectors(wpos(c).sub(wpos(b)).normalize(), d.clone().normalize()); setWorldQ(b, q.multiply(b.getWorldQuaternion(new T.Quaternion()))); };
    const ik = (a, b, c, t, pole) => { const S = wpos(a), l1 = S.distanceTo(wpos(b)), l2 = wpos(b).distanceTo(wpos(c)), d = t.clone().sub(S), L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(d.length(), (l1 + l2) * 0.999)); d.normalize(); const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), p = pole.clone().sub(S); p.addScaledVector(d, -p.dot(d)).normalize(); aim(a, b, d.clone().multiplyScalar(ca).addScaledVector(p, Math.sqrt(1 - ca * ca))); aim(b, c, S.addScaledVector(d, L).sub(wpos(b))); };
    const make = (pose) => {
      const g = new T.Group(), rt = new T.Group(), B = {}; g.add(rt); const add = (n, par, x, y, z) => { const o = new T.Object3D(); o.name = n; par.add(o); const w = V(x, y, z); par.updateWorldMatrix(true, false); o.position.copy(par.worldToLocal(w)); B[n] = o; return o; };
      for (const [s, k] of [['l', 1], ['r', -1]]) {
        const th = add('thigh_' + s, rt, 0.1 * k, 0.95, 0), ca = add('calf_' + s, th, 0.1 * k, 0.5, 0.06); add('foot_' + s, ca, 0.1 * k, 0.09, 0);
        const P = pose === 'bump' ? [[0.17 * k, 1.4, 0], [0.09 * k, 1.12, 0.24], [0.04 * k, 0.94, 0.45], [0.03 * k, 0.88, 0.52], [0.03 * k, 0.85, 0.56]] : pose === 'set' ? [[0.17 * k, 1.45, 0], [0.32 * k, 1.62, 0.2], [0.17 * k, 1.8, 0.27], [0.17 * k, 1.89, 0.27], [0.17 * k, 1.97, 0.27]] : [[0.17 * k, 1.45, 0], [0.19 * k, 1.73, 0.04], [0.2 * k, 1.98, 0.07], [0.2 * k, 2.06, 0.08], [0.2 * k, 2.14, 0.09]];
        const up = add('upperarm_' + s, rt, ...P[0]), lo = add('lowerarm_' + s, up, ...P[1]), ha = add('hand_' + s, lo, ...P[2]), m = add('middle_01_' + s, ha, ...P[3]); add('middle_03_' + s, m, ...P[4]);
      }
      g.updateMatrixWorld(true); return { g, rt, B, R: { root: rt, B } };
    };
    const K = { wpos, setWorldQ, ikArm: (B, s, t, p) => ik(B['upperarm_' + s], B['lowerarm_' + s], B['hand_' + s], t, p), ikLeg: (B, s, t, p) => ik(B['thigh_' + s], B['calf_' + s], B['foot_' + s], t, p) };
    const seg = (P, a, b) => { const d = b.clone().sub(a), t = Math.max(0, Math.min(1, P.clone().sub(a).dot(d) / d.lengthSq())); return a.clone().addScaledVector(d, t).distanceTo(P); };
    const snap = (M) => { const o = {}; for (const n in M.B) o[n] = wpos(M.B[n]); return o; };
    // 每格先擺回原本的姿勢再補（遊戲也是這樣），回傳碰球那一格的樣子
    const play = (pose, slot, p, on, hz = 60, lead = 0.4, spd = 1) => {   // lead＝碰球前幾秒才知道球點；spd＝慢動作
      globalThis.VBSettings = { sample: on }; const M = make(pose), base = [M.rt, ...Object.values(M.B)].map((o) => [o, o.position.clone(), o.quaternion.clone()]), first = snap(M); let hit = null, last = null, jump = 0;
      for (let i = 0; i <= hz * 1.2 / spd; i++) {
        for (const [o, a, q] of base) { o.position.copy(a); o.quaternion.copy(q); } M.g.updateMatrixWorld(true);
        const t = 0.4 - i * spd / hz, av = { g: M.g, _spd: spd, body: { position: V(0, 0, 0) }, _bballR: 0.118, _tk: pose === 'hit' ? 'spike' : pose, _rcv: {}, _snd: {}, _spk: { push: -1 } };
        if (t > -0.5 / hz && t < lead) av[slot] = { on: true, p, t: Math.max(0, t), push: -1 };
        contactClose(av, M.R, 1 / hz, 1, 0, K); const s = snap(M); if (last) for (const n in s) jump = Math.max(jump, s[n].distanceTo(last[n]) * hz); last = s; if (t > -0.5 / hz) hit = s;
      }
      return { first, hit, last, jump };
    };
    const far = (a, b) => Math.max(...Object.keys(a).map((n) => a[n].distanceTo(b[n])));
    const CASE = { 接球: ['bump', '_rcv', V(0.05, 1.22, 0.55), (h) => seg(V(0.05, 1.22, 0.55), h.lowerarm_l.clone().add(h.lowerarm_r).multiplyScalar(0.5), h.hand_l.clone().add(h.hand_r).multiplyScalar(0.5)) - 0.118 - 0.035],
      舉球: ['set', '_snd', V(0, 1.93, 0.27), (h) => Math.max(...['l', 'r'].map((s) => Math.min(seg(V(0, 1.93, 0.27), h['hand_' + s], h['middle_01_' + s]), seg(V(0, 1.93, 0.27), h['middle_01_' + s], h['middle_03_' + s])))) - 0.118 - 0.012],
      站著打: ['hit', '_spk', V(0.2, 2.25, 0.45), (h) => h.upperarm_r.distanceTo(V(0.2, 2.25, 0.45)) - 0.118 - (0.283 + 0.253) * 0.98 - 0.085] };
    for (const [n, [pose, slot, p, gap]] of Object.entries(CASE)) {
      const off = play(pose, slot, p, false); assert(far(off.first, off.hit) === 0 && far(off.first, off.last) === 0, n + '：開關關著不能動到人');
      const b = gap(off.first); assert(b > 0.03, n + '：這個情況本來就貼著，量不出差別 ' + b.toFixed(3));
      for (const hz of [30, 60, 144]) { const r = play(pose, slot, p, true, hz), e = gap(r.hit); assert(e < 0.03, `${n} ${hz} 張：碰球那一格還差 ${(e * 100).toFixed(1)} 公分`); assert(far(r.first, r.last) < 0.005, `${n} ${hz} 張：碰完沒有收回原位`);
        assert(r.jump < 12, `${n} ${hz} 張：身體一下子跳過去（每秒 ${r.jump.toFixed(1)} 公尺）`); for (const s of ['l', 'r']) assert(r.hit['foot_' + s].y > 0.085, `${n}：腳踩進地板`); if (hz === 60) console.log(`${n}：差 ${(b * 100).toFixed(1)} → ${(e * 100).toFixed(1)} 公分`); }
    }
    // 12-29 重播常在碰球前最後一格才知道球點：以前一格衝 15 公分
    for (const [n, [pose, slot, p]] of Object.entries(CASE)) for (const [lead, spd, max] of [[0.02, 1, 4.1], [0.12, 1, 4.6], [0.02, 0.35, 2.5], [9, 0.35, 4.5]]) { const r = play(pose, slot, p, true, 60, lead, spd); assert(r.jump < (n === '舉球' ? 2 : 1) * max, `${n} 前 ${lead} 秒才知道、速度 ${spd}：每秒 ${r.jump.toFixed(1)} 公尺`); assert(far(r.first, r.last) < 0.005, n + '：沒有收回原位'); }
    console.log('PASS 碰到那一格手貼著球，開關關著完全不動');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });

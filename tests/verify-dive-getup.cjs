// 側撲翻滾到起身：手臂不穿過大腿小腿、壓在下面的手不會插進地板把整個人頂高（2027-01-02）
//   不開瀏覽器：拿真人模型的骨架長度，照 act.json 的 sideL／sideR 一格一格擺出來量。改 act.json 的側撲片段就跑這支
//   node tests/verify-dive-getup.cjs
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f));
const A = JSON.parse(rd('assets/anim/act.json')), nb = A.bones.length, c01 = (x) => Math.max(0, Math.min(1, x)), smooth = (x) => ((x = c01(x)), x * x * (3 - 2 * x));
const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const rv = ([x, y, z, w], v) => { const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
function rig(s) {   // 模型檔裡每根骨頭的位置（A 字站姿）
  const b = rd(`assets/models/real_${s}.min.glb`), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12))), P = {};
  const go = (i, p, q, k) => { const n = j.nodes[i], w = rv(q, (n.translation || [0, 0, 0]).map((v) => v * k)).map((v, m) => v + p[m]), r = qm(q, n.rotation || [0, 0, 0, 1]); P[n.name] = w; for (const c of n.children || []) go(c, w, r, k * (n.scale || [1])[0]); };
  for (const i of j.scenes[j.scene || 0].nodes) go(i, [0, 0, 0], [0, 0, 0, 1], 1); return P;
}
const PAR = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' }; for (const x of 'lr') Object.assign(PAR, { ['clavicle_' + x]: 'spine_03', ['upperarm_' + x]: 'clavicle_' + x, ['lowerarm_' + x]: 'upperarm_' + x, ['hand_' + x]: 'lowerarm_' + x, ['middle_03_' + x]: 'hand_' + x, ['thigh_' + x]: 'pelvis', ['calf_' + x]: 'thigh_' + x, ['foot_' + x]: 'calf_' + x, ['ball_' + x]: 'foot_' + x });
function samp(c, f) { const g = Math.max(0, Math.min(c.n - 1, f)), i = Math.floor(g), k = Math.min(c.n - 1, i + 1), a = g - i, o = {}; A.bones.forEach((n, b) => { const q0 = c.q.slice((i * nb + b) * 4, (i * nb + b) * 4 + 4), q1 = c.q.slice((k * nb + b) * 4, (k * nb + b) * 4 + 4), s = q0.reduce((t, v, m) => t + v * q1[m], 0) < 0 ? -1 : 1; o[n] = q0.map((v, m) => v * (1 - a) + q1[m] * a * s); }); return o; }
function pose(S, t) {   // 跟 js/avatar-mocap.js actFill 一樣
  const G = S.segs; let i = 0; while (i < G.length - 1 && t >= G[i + 1][0]) i++; const [t0, t1, k, a, b, , bl] = G[i], c = A.clips[k], o = samp(c, (a + (b - a) * c01((t - t0) / (t1 - t0))) * c.fps);
  if (i > 0 && t - t0 < bl) { const P = G[i - 1], cp = A.clips[P[2]], u = smooth((t - t0) / bl), p = samp(cp, (P[4] + (G[i][8] ? (P[4] - P[3]) / (P[1] - P[0]) * (t - t0) : 0)) * cp.fps); for (const n in o) { const s = p[n].reduce((x, v, m) => x + v * o[n][m], 0) < 0 ? -1 : 1; o[n] = p[n].map((v, m) => v * (1 - u) + o[n][m] * u * s); } }
  for (const n in o) { const l = Math.hypot(...o[n]); o[n] = o[n].map((v) => v / l); } return o;
}
function place(R, k, o) { const P = { pelvis: [0, 0, 0] }; for (const n in PAR) { const p = PAR[n]; let d = R[n].map((v, i) => (v - R[p][i]) * k); if (/^(upperarm|lowerarm|hand|thigh|calf)_/.test(p)) d = [0, -Math.hypot(...d), 0]; const v = rv(o[p], d); P[n] = P[p].map((x, i) => x + v[i]); } return P; }
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function seg(p, q, x, y) { const u = sub(q, p), v = sub(y, x), r = sub(p, x), a = dot(u, u), e = dot(v, v), f = dot(v, r), c = dot(u, r), b = dot(u, v), n = a * e - b * b; let s = n > 1e-9 ? c01((b * f - c * e) / n) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = c01(-c / a); } else if (t > 1) { t = 1; s = c01((b - c) / a); } return [Math.hypot(...[0, 1, 2].map((i) => p[i] + u[i] * s - x[i] - v[i] * t)), t]; }
const BODY = [['clavicle_l', 0.08], ['clavicle_r', 0.08], ['thigh_l', 0.09], ['thigh_r', 0.09], ['spine_01', 0.12], ['pelvis', 0.12], ['spine_02', 0.12], ['spine_03', 0.13], ['head', 0.12], ['neck_01', 0.08], ['calf_l', 0.06], ['calf_r', 0.06], ['foot_l', 0.07], ['foot_r', 0.07], ['ball_l', 0.02], ['ball_r', 0.02]], ARM = [['hand_', 0.03], ['lowerarm_', 0.04], ['upperarm_', 0.06], ['middle_03_', 0.02]];
let bad = 0; const ok = (c, m) => { console.log((c ? '  通過 ' : '✗ 沒過 ') + m); if (!c) bad++; };
for (const s of ['m', 'f']) {
  const R = rig(s), k = (s === 'm' ? 0.432 : 0.43) / Math.hypot(...sub(R.foot_l, R.calf_l));   // 換成公尺（小腿約 43 公分）
  for (const q of ['sideL', 'sideR']) {
    const S = A.seq[q], K = S.rl; let leg = 0, lt = 0, dn = 0, dt = 0;
    for (let t = 0.44; t < 1.66; t += 1 / 60) {
      const P = place(R, k, pose(S, t)), u = c01((t - K[0][0]) / (K[1][0] - K[0][0])), rl = K[0][1] + (K[1][1] - K[0][1]) * (0.6 * (1 - (1 - u) ** 2) + 0.4 * smooth(u)), y = (n) => P[n][0] * Math.sin(rl) + P[n][1] * Math.cos(rl);
      for (const a of 'lr') for (const l of 'lr') for (const [g, h, r0, r1] of [['thigh_', 'calf_', 0.085, 0.055], ['calf_', 'foot_', 0.05, 0.05]]) for (const [m, n, r] of [['lowerarm_', 'hand_', 0.036], ['hand_', 'middle_03_', 0.035]]) { const [d, w] = seg(P[m + a], P[n + a], P[g + l], P[h + l]), v = (r0 + (r1 - r0) * w + r - d) * 100; if (v > leg) { leg = v; lt = t; } }
      const lo = Math.min(...BODY.map(([n, r]) => y(n) - r)); for (const x of 'lr') for (const [n, r] of ARM) { const v = (lo - y(n + x) + r) * 100; if (v > dn) { dn = v; dt = t; } }
    }
    ok(leg < 2.5, `${s === 'm' ? '男' : '女'} ${q}：手臂插進腿最深 ${leg.toFixed(1)} 公分（${lt.toFixed(2)} 秒；要小於 2.5，以前約 9）`);
    ok(dn < 15, `${s === 'm' ? '男' : '女'} ${q}：手比身體低最多 ${dn.toFixed(1)} 公分（${dt.toFixed(2)} 秒；要小於 15，以前 30～37，會把整個人頂高）`);
  }
}
ok(/const n2 = gp\.y \+ 0\.022 - lowW\(\)/.test(String(rd('js/avatar-mocap.js'))), '撲出去淡入那一段，防穿地跟貼地用同一把尺（以前一格掉 10～17 公分）');
ok(/Math\.min\(1, f0 \* \(R\.faK \|\| 1\)\)/.test(String(rd('js/avatar-mocap.js'))), '撲到一半被打斷：從當下的比例淡出，不會一格少三成');
// 27-01-02 往身後撲、撲完再撲（把 diveMeet 整段拿出來跑）
(async () => {
  const THREE = await import(require('node:url').pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href), moc = String(rd('js/avatar-mocap.js')), cut = (a) => { const i = moc.indexOf(a); let d = 0, j = moc.indexOf('{', moc.indexOf(')', i)); const k = j; do { if (moc[j] === '{') d++; else if (moc[j] === '}') d--; j++; } while (d); return moc.slice(i, j); };
  const meet = new Function('THREE', 'DIVE_MEET', 'smooth', cut('function diveDodge') + '\n' + cut('function diveMeet') + '\nreturn diveMeet;')(THREE, new Function('return ' + moc.match(/DIVE_MEET = (\{[^}]*\})/)[1])(), (x) => smooth(c01(x)));
  // 人一直往前（+z）撲、球從肩膀後面橫著飛過去；回傳身體多拉了多遠、最近離球多遠、一格最多動多少
  const run = (bx0, bz, vx, hitT, keep = 0.05) => {   // keep：碰到球之後 _dbT 留多久（真的比賽：沒鎖到 0.45 秒、碰球鎖住約 0.9 秒）
    const V = (x, y, z) => new THREE.Vector3(x, y, z), R = {}, av = { _dvv: [0, 2], _dvm: 0.6 }, dir = V(0, 0, 1), dt = 1 / 60; let z = 0, near = 9, step = 0, far = 0, ps = null;
    for (let t = -0.3; t < 0.5 + (keep > 0.1 ? keep + 0.6 : 0); t += dt) {
      z += 2 * dt; const b = V(bx0 + vx * t, 0.5, bz), want = V(0, 0.45, z), tau = -t;
      av._db = V(bx0 + vx * hitT, 0.5, bz); av._dbv = V(vx, -3, 0); av._dbT = t < keep ? tau : null; av._dbN = t > -0.03 && t < keep && b.distanceTo(want) < 4.5 ? b.clone() : null;
      const M = meet(av, R, dt, want, dir, 1, 0); M.rel.set(0, 0.05, 0.35); (M.hd || (M.hd = V(0, 0, 0))).set(0, 0.05, 0.6); M.has = true;
      if (ps) step = Math.max(step, M.s.distanceTo(ps)); ps = M.s.clone(); far = Math.max(far, M.s.length()); near = Math.min(near, ...[0, 0.35, 0.6].map((k) => Math.hypot(b.x - want.x, b.z - want.z - k)));
    } return { near, step: step * 100, far, end: ps.length() };
  };
  const miss = run(0, 0, 7, 0), behind = run(0, 0.35, 7, 0);
  ok(miss.near > 0.45 && miss.far < 0.3, `往身後撲、球差太遠碰不到：身體不再往回拉進球路（離球最近 ${(miss.near * 100).toFixed(0)} 公分、多拉 ${(miss.far * 100).toFixed(0)} 公分）`);
  ok(Math.max(miss.step, behind.step) < 9.5, `碰球前後身體一格最多動 ${Math.max(miss.step, behind.step).toFixed(1)} 公分（以前 13～15）`);
  for (const keep of [0.45, 0.9]) { let st = 0, fr = 0, en = 0; for (const x of [-0.25, -0.1, 0, 0.1, 0.25]) for (const z of [-0.2, 0, 0.2, 0.35]) for (const v of [-9, 4, 7, 12]) { const q = run(x, z, v, 0, keep); st = Math.max(st, q.step); fr = Math.max(fr, q.far); en = Math.max(en, q.end); } ok(st < 9.5 && en < 0.08, `碰到肩膀後面的球、碰球紀錄留 ${keep} 秒：讓開最多 ${(fr * 100).toFixed(0)} 公分，慢慢回來一格最多 ${st.toFixed(1)} 公分（以前 15），0.6 秒後剩 ${(en * 100).toFixed(0)} 公分`); }
  ok(/1 - Math\.exp\(-14 \* R\.fsT\)/.test(moc) && /\(av\._fr \|\| 0\) < \(R\.frL \|\| 0\) - 0\.3 \? 0/.test(moc), '撲完馬上再撲：從 0 重新淡入，第一格不會整個套上去');
  ok(/R\.hyO/.test(moc) && /R\.fsT \/ 0\.15/.test(moc), '蹲著接到一半改撲：從上一格的高度接著走');
  ok(/M\.hk \+ \(want\.x - W0\.x\) \* fw0\.x/.test(moc), '起身時轉身：滑行速度只算走了多遠');
  ok(/R\.bbK = Math\.max\(0\.001, R\.bbK - 15 \* dt\)/.test(moc), '碰完球的手不會從地板底下掃回前面');
  console.log(bad ? `✗ ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();

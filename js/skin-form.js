// 12-29 樣板一球「手腳像塑膠」：手臂、腿看得出手肘、膝蓋、前臂、小腿的形狀，皮膚有淡淡的深淺，還是動畫風
//   不加貼圖、不多下載：載入時每個性別算一次，存在模型的點上（sf＝深淺 -1 暗～1 亮、偏紅 0～1），手機多一個小欄位、少少幾行算式
//   深淺＝①模型本身的凹凸（跟附近平均比，凹的暗、凸的亮） ②照骨頭位置補的幾處：膝蓋、膝窩、小腿肚、手肘、手肘內側、前臂、指節
//   形狀＝把法線的起伏放大一點，打光時看得出肌肉；點的位置不動，不會穿模、影子和判定都不變
import * as THREE from 'three';
export const FORM_ON = () => !!globalThis.VBSettings?.sample;
const V = (x, y, z) => new THREE.Vector3(x, y, z), G = (x, r) => Math.exp(-(x * x) / (r * r)), S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 同一個位置的點併成一個（貼圖接縫兩邊），誰跟誰相鄰
function net(g, use) {   // use＝哪些點要算（頭、身體不用，省時間）
  const P = g.attributes.position, n = P.count, id = new Int32Array(n), m = new Map(), under = g.userData.under;
  let u = 0; for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 2e4) * 73856093 ^ Math.round(P.getY(i) * 2e4) * 19349663 ^ Math.round(P.getZ(i) * 2e4) * 83492791; let j = m.get(k); if (j === undefined) m.set(k, j = u++); id[i] = j; }
  const E = [], add = (ix) => { for (let t = 0; t < ix.length; t += 3) for (let c = 0; c < 3; c++) { const a = id[ix[t + c]], b = id[ix[t + (c + 1) % 3]]; if (a < b && on[a] && on[b]) E.push(a, b); } };
  const on = new Uint8Array(u); for (let i = 0; i < n; i++) if (use[i]) on[id[i]] = 1;
  add(g.index.array); if (under) add(under.idx);
  return { id, u, E: Int32Array.from(E) };
}
// 跟鄰居平均 times 次（k 個數字一組）
function blur(N, a, k, times) {
  const { u, E } = N, d = new Float32Array(u); for (let e = 0; e < E.length; e++) d[E[e]]++;
  let A = a.slice(), B = new Float32Array(a.length);
  for (let t = 0; t < times; t++) { B.fill(0); for (let e = 0; e < E.length; e += 2) { const p = E[e] * k, q = E[e + 1] * k; for (let c = 0; c < k; c++) { B[p + c] += A[q + c]; B[q + c] += A[p + c]; } }
    for (let i = 0; i < u; i++) { const w = d[i] || 1; for (let c = 0; c < k; c++) B[i * k + c] = d[i] ? A[i * k + c] * 0.4 + B[i * k + c] / w * 0.6 : A[i * k + c]; } [A, B] = [B, A]; }
  return A;
}
export async function skinForm(T, breath) {   // breath＝中間讓畫面喘口氣（慢手機一次算完會停一下）
  const o = T.parts.Human, g = o.geometry, k = T.k, P = g.attributes.position, NR = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, n = P.count, man = T.s === 'm' ? 1 : 0.72;
  const names = o.skeleton.bones.map((b) => b.name), inv = o.bindMatrix.clone().invert(), J = (q) => V(0, 0, 0).setFromMatrixPosition(o.skeleton.boneInverses[names.indexOf(q)].clone().invert()).applyMatrix4(inv);
  const kind = names.map((b) => (/^(thigh|calf)/.test(b) ? 1 : /^(upperarm|lowerarm)/.test(b) ? 2 : /^(hand|index|middle|ring|pinky|thumb)/.test(b) ? 3 : 0)), use = new Uint8Array(n); for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) if (kind[SI.getComponent(i, c)] && SW.getComponent(i, c) > 0.05) use[i] = 1;
  const N = net(g, use), pos = new Float32Array(N.u * 3), nor = new Float32Array(N.u * 3), leg = new Float32Array(N.u), arm = new Float32Array(N.u), hand = new Float32Array(N.u), sd = new Int8Array(N.u);
  await breath(); const left = names.map((b) => (/_l$/.test(b) ? 1 : /_r$/.test(b) ? 2 : 0));
  for (let i = 0; i < n; i++) { if (!use[i]) continue; const q = N.id[i]; let L = 0, A = 0, H = 0, w1 = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c), b = SI.getComponent(i, c); if (kind[b] === 1) L += w; else if (kind[b] === 2) A += w; else if (kind[b] === 3) H += w; if (kind[b] && w > w1) { w1 = w; sd[q] = left[b]; } }
    leg[q] = L; arm[q] = A; hand[q] = H; pos[q * 3] = P.getX(i) * k; pos[q * 3 + 1] = P.getY(i) * k; pos[q * 3 + 2] = P.getZ(i) * k; nor[q * 3] = NR.getX(i); nor[q * 3 + 1] = NR.getY(i); nor[q * 3 + 2] = NR.getZ(i); }
  await breath();
  // ① 凹凸：這一點比附近平均高（凸）還是低（凹），再扣掉「整根都一樣彎」的部分
  const ps = blur(N, pos, 3, 10), d = new Float32Array(N.u); for (let i = 0; i < N.u; i++) d[i] = (pos[i * 3] - ps[i * 3]) * nor[i * 3] + (pos[i * 3 + 1] - ps[i * 3 + 1]) * nor[i * 3 + 1] + (pos[i * 3 + 2] - ps[i * 3 + 2]) * nor[i * 3 + 2];
  await breath(); const dm = blur(N, d, 1, 26), ns = blur(N, nor, 3, 14); await breath(); const val = new Float32Array(N.u), red = new Float32Array(N.u);
  // ② 照骨頭補：每一邊各一組座標
  const side = [null, '_l', '_r'].map((s) => { if (!s) return null; const q = { H: J('thigh' + s), K: J('calf' + s), A: J('foot' + s), S: J('upperarm' + s), E: J('lowerarm' + s), W: J('hand' + s), M: J('middle_01' + s), I: J('index_01' + s), Y: J('pinky_01' + s) }; for (const x in q) q[x].multiplyScalar(k);
    q.out = Math.sign(q.K.x) || 1; q.ax = q.W.clone().sub(q.E); q.la = q.ax.length(); q.ax.divideScalar(q.la); q.up = q.E.clone().sub(q.S).normalize();
    const f = q.M.clone().sub(q.W).normalize(), c = q.I.clone().sub(q.Y).normalize(); q.back = V(0, 0, 0).crossVectors(f, c).normalize(); if (q.back.dot(V(q.out, 0.6, 0)) < 0) q.back.negate();
    q.kn = ['index', 'middle', 'ring', 'pinky'].flatMap((a) => ['_01', '_02'].map((b) => J(a + b + s).multiplyScalar(k))); return q; });
  const p = V(0, 0, 0), nn = V(0, 0, 0), r = V(0, 0, 0);
  for (let i = 0; i < N.u; i++) {
    let v = Math.max(-1, Math.min(1, (d[i] - dm[i]) * 420)) * 0.55 * (leg[i] + arm[i] * 0.6 + hand[i] * 0.4), h = 0; const q = side[sd[i]]; if (!q) { continue; }
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nn.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
    if (leg[i] > 0.4) {
      const F = S(0.1, 0.8, nn.z), B = S(0.1, 0.8, -nn.z), lk = q.K.y - q.A.y, t = (q.K.y - p.y) / lk, x = p.x - (q.K.x + (q.A.x - q.K.x) * Math.max(0, t)), xo = x * q.out, y = p.y - q.K.y;
      const kd = Math.hypot(x, y * 0.85); v += F * (0.55 * G(kd, 0.03) - 0.62 * G(kd - 0.047, 0.013) * S(-0.045, 0.02, -y + Math.abs(x) * 0.6)); h += F * 0.75 * G(kd, 0.045);   // 膝蓋骨：中間亮、下緣一圈暗
      v -= B * (0.7 * G(y + 0.004, 0.012) * G(x, 0.05) + 0.35 * G(y, 0.04) * G(x, 0.03));   // 膝窩
      const c1 = t - 0.52 + xo * 1.6; v -= man * B * (0.85 * G(c1, 0.085) + 0.9 * G(xo, 0.016) * S(0.08, 0.2, t) * (1 - S(0.42, 0.55, t))); v += man * B * 0.55 * G(t - 0.27, 0.14) * G(Math.abs(x) - 0.026, 0.02);   // 小腿肚：兩塊，下緣收進去
      v += F * 0.5 * G(xo + 0.008, 0.013) * S(0.12, 0.25, t) * (1 - S(0.8, 0.95, t)); v -= man * F * 0.6 * G(xo - 0.02, 0.014) * S(0.1, 0.22, t) * (1 - S(0.55, 0.8, t));   // 小腿前面的骨頭和旁邊的凹
      v -= man * 0.32 * G(p.z - q.K.z + 0.012, 0.012) * S(0.02, 0.07, y) * (1 - S(0.12, 0.24, y)) * S(0.4, 0.9, Math.abs(nn.x));   // 大腿側邊
    }
    if (arm[i] > 0.4 || hand[i] > 0.2) {
      r.copy(p).sub(q.E); const t = r.dot(q.ax) / q.la, bk = nn.dot(q.back), inn = -bk;
      const e = r.length(), B = S(0.05, 0.75, bk), I = S(0.05, 0.75, inn); r.addScaledVector(q.ax, -t * q.la); const w = r.x * 0 + r.dot(V(0, 0, 0).crossVectors(q.ax, q.back));
      if (hand[i] < 0.5) {
        v += B * (0.35 * G(e, 0.028) - 0.2 * G(Math.abs(e - 0.045), 0.014) * S(-0.2, 0.3, -t)); h += B * 0.4 * G(e, 0.05);   // 手肘外側
        v -= I * (0.32 * G(t * q.la + 0.004, 0.01) * G(w, 0.04) + 0.14 * G(t, 0.12));   // 手肘內側的摺
        v -= man * I * 0.75 * G(w - 0.012 + t * 0.03, 0.013) * S(0.08, 0.2, t) * (1 - S(0.45, 0.75, t)); v += man * I * 0.4 * G(t - 0.25, 0.14) * G(Math.abs(w - 0.012) - 0.02, 0.014);   // 前臂兩束肌肉中間的凹
        v -= man * B * 0.65 * G(w + 0.006, 0.013) * S(0.1, 0.22, t) * (1 - S(0.5, 0.8, t)); v -= I * 0.25 * G(Math.abs(w) - 0.007, 0.005) * S(0.72, 0.85, t);   // 前臂背面、手腕的筋
      }
      if (hand[i] > 0.2) { let m = 9; for (const a of q.kn) m = Math.min(m, a.distanceTo(p)); h += 0.55 * B * G(m, 0.014) + 0.25 * I * hand[i]; v += 0.2 * B * G(m, 0.008); }   // 指節、手掌偏紅
    }
    val[i] = Math.max(-1, Math.min(1, v)); red[i] = Math.min(1, h);
  }
  await breath(); const vs = blur(N, val, 1, 1), rs = blur(N, red, 1, 2), F = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) { const q = N.id[i], lim = Math.min(1, leg[q] + arm[q] + hand[q] * 0.35), a = 1.9 * lim * man;
    F[i * 2] = Math.round((vs[q] * 0.5 + 0.5) * 254); F[i * 2 + 1] = Math.round(rs[q] * 255);
    if (a > 0.05) { nn.set(nor[q * 3] + a * (nor[q * 3] - ns[q * 3]), nor[q * 3 + 1] + a * (nor[q * 3 + 1] - ns[q * 3 + 1]), nor[q * 3 + 2] + a * (nor[q * 3 + 2] - ns[q * 3 + 2])).normalize(); NR.setXYZ(i, nn.x, nn.y, nn.z); } }
  g.setAttribute('sf', new THREE.BufferAttribute(F, 2, true));
}
// 皮膚材質接上深淺（暗的地方偏暖、不變灰；深色皮膚也一樣乘上去）
export function formGlsl(sh) {
  sh.vertexShader = 'attribute vec2 sf;\nvarying vec2 vSf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSf = vec2(sf.x > 0.0 ? sf.x * 2.008 - 1.0 : 0.0, sf.y);');
  sh.fragmentShader = 'varying vec2 vSf;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.41, 0.38), max(-vSf.x, 0.0)) * (1.0 + 0.10 * max(vSf.x, 0.0)) * mix(vec3(1.0), vec3(1.02, 0.80, 0.77), vSf.y);');
}

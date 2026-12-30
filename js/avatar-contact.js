// 12-29 樣板一球「碰到那一格手貼著球」：踏步、伸手（js/avatar-real.js recvReach／setReach／spikeOnBall）做完之後，量手離球還差多少，剩下的由身體靠過去補滿
//   以前接球的球懸在手腕前面 6～8 公分、舉球兩手夾著空氣（各差 8 公分）、球偏到另一邊時扣球手不夠長、站著打完全沒有靠過去（差 30～110 公分）
//   接球＝前臂中段貼球、舉球＝兩手掌心貼球、扣球＝打擊手掌貼球；站在地上時腳跟著踏過去、墊腳、搆不到就小跳一下，空中整個人順著靠過去
//   只動畫面：判定、球路、連線資料都不看這裡。開關 VBSettings.sample，關著時什麼都不做
import * as THREE from 'three';
export const CONTACT_ON = () => !!globalThis.VBSettings?.sample;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, cl = (v, a, b) => Math.max(a, Math.min(b, v));
const LEAD = { bump: 0.2, set: 0.16, spike: 0.2, pre: 0.32 };   // 碰球前幾秒開始靠過去
const FAST = 9, SLOW = 4, BACK = 0.32;   // 最快每秒幾公尺；SLOW＝快碰到球（0.15 秒內）才知道球點，就慢慢補，不要一格衝 15 公分（重播常這樣）；碰完幾秒收回來
const near = (P, L, a = 0, b = 1) => { let N = null, bd = 1e9; for (let i = 1; i < L.length; i++) { const d = L[i].clone().sub(L[i - 1]), t = cl(P.clone().sub(L[i - 1]).dot(d) / Math.max(1e-8, d.lengthSq()), a, b), q = L[i - 1].clone().addScaledVector(d, t), x = q.distanceTo(P); if (x < bd) { bd = x; N = q; } } return N; };
// 現在在做哪一種、球會在哪裡碰到、再幾秒（0＝正在碰）
function what(av) {
  if (av._db || (av._fa || 0) > 0.05 || av._srvBall) return null;
  const r = av._rcv, s = av._snd, k = av._spk;
  if (k && k.on) return { k: 'spike', p: k.q || k.p, t: k.t, bk: Math.min(1, k.t / (k.T0 || 0.16)) };
  if (k && k.push >= 0 && k.push < 0.1 && av._tk === 'spike') return { k: 'spike', p: k.p, t: 0, hit: true };
  if (r && r.on && (av._tk === 'bump' || !av._tk)) return { k: 'bump', p: r.p, t: r.t, fp: r.fp };
  if (s && s.on) return { k: 'set', p: s.p, t: s.t, fp: s.fp };
  if (k && k.pre) return { k: 'pre', p: k.pp, t: k.pt, bk: 1 };
  return null;
}
export function contactClose(av, R, dt, ds, jy, K) {
  const S = R.cc || (R.cc = { o: V(), h: { l: V(), r: V() }, d: V(), live: false, ft: 'l' }), B = R.B, A = CONTACT_ON() && B.hand_l && B.foot_l ? what(av) : null; if (!A && !S.live) return;
  const sp = av._spd ?? 1, W = K.wpos, fp = av._fpv || (A && A.fp), Rb = av._bballR || 0.118, goal = V(), D = Math.max(dt, 0.004), k = A ? ease(1 - A.t / LEAD[A.k]) : 0, air = jy > 0.05;
  if (A && !S.live) S.late = A.k !== 'pre' && A.t < 0.15; const top = (S.late ? SLOW : FAST) * D * Math.min(1, sp);   // 慢動作時跟著慢
  // 還差多少（世界座標）
  if (A && A.k === 'bump') {
    const E = W(B.lowerarm_l).add(W(B.lowerarm_r)).multiplyScalar(0.5), H = W(B.hand_l).add(W(B.hand_r)).multiplyScalar(0.5), d = A.p.clone().sub(near(A.p, [E, H], 0.4, 0.86)), l = d.length();
    if (l > 0.01) goal.copy(d).multiplyScalar(Math.max(-0.04, l - Rb - 0.035) / l);
  } else if (A && (A.k === 'spike' || A.k === 'pre')) {
    const sd = av.left ? 'l' : 'r', S0 = W(B['upperarm_' + sd]), F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), arm = (S0.distanceTo(W(B['lowerarm_' + sd])) + W(B['lowerarm_' + sd]).distanceTo(W(B['hand_' + sd]))) * 0.98 + 0.085 * ds, S1 = A.bk && air ? S0.clone().addScaledVector(F, 0.3 * ds * A.bk).addScaledVector(UP, 0.24 * ds * A.bk) : S0 /* 還在拉弓：肩膀在後面、比較低，揮出去時會往前上方送（bk 1→0，12-30 揮的時候慢慢放掉，身體不會第一格就往上跳 17 公分） */, d = A.p.clone().sub(S1), l = d.length(), e = l - arm - Rb;
    if (e > 0) goal.copy(d).multiplyScalar(e / l);
  }
  // 站著：人只能踏過去、墊腳、小跳；第一人稱鏡頭跟著頭，少動
  const hl = Math.hypot(goal.x, goal.z), hM = (A && A.k === 'bump' ? 0.3 : air ? 0.4 : 0.6) * (fp ? 0.35 : 1), uM = (A && A.k === 'bump' ? 0.12 : 0.42) * (fp ? 0.6 : 1); if (hl > hM) { goal.x *= hM / hl; goal.z *= hM / hl; } goal.y = cl(goal.y, -0.15, uM);
  if (A) { const u = goal.multiplyScalar(k).sub(S.o), m = top; if (u.length() > m) u.setLength(m); S.o.add(u); if (!S.live) { const L = V(1, 0, 0).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())); S.ft = goal.dot(L) >= 0 ? 'l' : 'r'; } S.live = true; S.pk = Math.max(S.pk || 0, Math.hypot(S.o.x, S.o.z)); }
  else S.o.multiplyScalar(Math.exp(-dt * sp / (BACK * 0.4)));
  if (S.o.lengthSq() > 1e-6) {
    const h = V(S.o.x, 0, S.o.z), n = h.length(), ft = air ? null : ['l', 'r'].map((x) => [W(B['foot_' + x]), B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()), W(B['calf_' + x])]);
    R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(V()).add(S.o))); R.root.updateMatrixWorld(true);
    if (ft) { const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(F.z, 0, -F.x), tip = cl(S.o.y, 0, 0.1 * ds), hop = Math.max(0, S.o.y - tip), lift = A && S.pk > 0.02 ? 0 : Math.sin(Math.PI * cl(n / Math.max(0.05, S.pk || 0), 0, 1)) * Math.min(1, (S.pk || 0) / 0.15) * 0.05 * ds;
      ['l', 'r'].forEach((x, i) => { const st = x === S.ft, f = ft[i], T = f[0].addScaledVector(h, st ? 1 : cl((n - 0.15) / 0.3, 0, 0.75)); T.y += hop + tip + (st ? lift : 0);
        if (tip > 0.005) f[1].premultiply(new THREE.Quaternion().setFromAxisAngle(L, Math.asin(Math.min(0.7, tip / (0.15 * ds)))));
        K.ikLeg(B, x, T, f[2].addScaledVector(h, st ? 1 : 0.6).addScaledVector(F, 0.3)); K.setWorldQ(B['foot_' + x], f[1]); }); R.root.updateMatrixWorld(true); }
  } else { S.o.set(0, 0, 0); if (!A) S.pk = 0; }
  // 舉球：兩手往球靠到掌心貼住（手的方向不變）；球走了 0.15 秒內放開
  let hands = 0; for (const x of ['l', 'r']) {
    const O = S.h[x], ha = B['hand_' + x], up = B['upperarm_' + x], lo = B['lowerarm_' + x];
    if (A && A.k === 'set' && !(av._one && av._one.w > 0.5)) { const H = W(ha), L = [H, W(B['middle_01_' + x] || ha), W(B['middle_03_' + x] || ha)], d = A.p.clone().sub(near(A.p, L)), l = d.length(), g = d.multiplyScalar(l > 0.01 ? cl(l - Rb - 0.012, -0.03, 0.16) * k / l : 0).sub(O), m = top; if (g.length() > m) g.setLength(m); O.add(g); }
    else O.multiplyScalar(Math.exp(-dt * sp * 14));
    if (O.lengthSq() < 1e-6) { O.set(0, 0, 0); continue; } hands++;
    const q = ha.getWorldQuaternion(new THREE.Quaternion()); K.ikArm(B, x, W(ha).add(O), W(lo)); K.setWorldQ(ha, q); up.updateMatrixWorld(true);
  }
  if (!A && !hands && S.o.lengthSq() < 1e-6) S.live = false;
}

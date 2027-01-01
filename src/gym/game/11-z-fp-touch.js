// ---------------------------------------------------------------- 樣板一球：第一人稱看得到手碰球（12-29）
// 只改自己第一人稱的畫面；判定、球路、別人看到的、重播都不變。只有樣板開關開著才有（js/settings.js sample，正式站關）
//   扣球：打到球那一下球會停 0.08 秒（vbHitStop），可是揮下去時自己的頭往前衝 60 公分，鏡頭從停住的球中間穿過去，看起來球穿過臉
//     → 停的那一下，球跟著自己的視線走（停在眼前 FPT_FAR），手跟著球，停完一起衝出去
//   舉球：跑到球的正下方時兩手在眼睛後面 4～8 公分，看不到自己的手 → 準備舉球時鏡頭往後退一點，讓手在眼前 FPT_SET（最多退 20 公分，跟攔網一樣，不會看到自己的胸口）
const FPT_FAR = 0.42, FPT_SET = 0.14, FPT_BACK = 0.2;
const FPT = { on: typeof VBSettings !== 'undefined' && !!VBSettings.sample, h: null, w: 0, f: 0, u: 0, s: 0, eye: new THREE.Vector3(), yaw: 0, m: null, raw: new THREE.Vector3(), D: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), T: new THREE.Vector3(), N: new THREE.Vector3(), X: new THREE.Vector3(), L: new THREE.Vector3(), fx: null, el: 0, et: 0 };
// 舉球：鏡頭要在眼睛後面幾公尺（fpbAfter 用；E＝眼睛）
function fptSetBack(B, E, fx, fz) {
  if (!FPT.on || !B.hand_l || !B.hand_r || !(walk.setAim || walk.setQ || performance.now() - (FPBODY.setT || -1e9) < 300)) return 0;
  const H = FPT.a.setFromMatrixPosition(B.hand_l.matrixWorld).add(FPT.b.setFromMatrixPosition(B.hand_r.matrixWorld)).multiplyScalar(0.5);
  return H.y < E.y ? 0 : clamp(FPT_SET - ((H.x - E.x) * fx + (H.z - E.z) * fz), 0, FPT_BACK);
}
// 每格人擺好、鏡頭放到眼睛之後（fpbAfter）
function fptAfter(av, B) {
  FPT.m = null; if (!FPT.on) return;
  const now = performance.now(), C = camera.position, h = HSTOP.saved && !(walk.air && walk.air.block) ? HSTOP.list.find((q) => !q.soft && q.b.mine && now - q.b.mineT < 400) : null, sv = h && HSTOP.saved.find((q) => q[0] === h.b.m);
  const sd = av.left ? 'l' : 'r';
  if (sv) {
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), P = h.b.m.position;
    if (FPT.h !== h) {   // 剛碰到：記住碰到前那一格球在眼前哪裡；球本來就在頭後面、頭頂的（看不到）不動
      const o = FPT.a.copy(h.p).sub(FPT.eye), x = -Math.sin(FPT.yaw), z = -Math.cos(FPT.yaw); FPT.h = h; FPT.L.set(0, 0, 0); FPT.fx = MFX.list.filter((q) => q.t < 0.04 && !q.fol && Math.hypot(q.x - h.p.x, q.y - h.p.y, q.z - h.p.z) < 0.7); const f = o.x * x + o.z * z;
      FPT.w = clamp((f - 0.1) / 0.15, 0, 1); FPT.f = Math.max(FPT_FAR, Math.min(f, 0.6)); FPT.u = o.y; FPT.s = -o.x * z + o.z * x;
    }
    const e = hsBack(h, now), k = FPT.w * (1 - e);
    if (k > 0.001) {
      const D = FPT.D.set(C.x + fx * FPT.f - fz * FPT.s, C.y + FPT.u, C.z + fz * FPT.f + fx * FPT.s).sub(h.p).multiplyScalar(k); FPT.m = h.b.m; FPT.raw.copy(P);
      P.add(D); h.b.m.updateMatrixWorld(); fptHand(B, sd, D);
      // 碰球的光、星星跟著球（這一格的位置已經送去畫了，兩邊一起改）
      const x0 = D.x - FPT.L.x, y0 = D.y - FPT.L.y, z0 = D.z - FPT.L.z; FPT.L.copy(D); for (const q of FPT.fx) { q.x += x0; q.y += y0; q.z += z0; if (q.i >= 0) MFX.a.setXYZ(q.i, q.x, q.y, q.z); }
      for (const x of FP_HIT.fx) if (x.t < 0.2 && x.g.position.distanceTo(h.p) < 0.1) { if (!x.fp) x.fp = x.g.position.clone(); } for (const x of FP_HIT.fx) if (x.fp) x.g.position.copy(P);
    }
  } else { FPT.h = null; FPT.fx = null; }
  fptElbow(B, sd, C, walk.air && !walk.air.block && av.real.skW > 0.05);
  FPT.eye.copy(C); FPT.yaw = walk.yaw;
}
// 揮出去的手臂離眼睛太近（畫面角落會看到手臂被切開）：手和肩膀不動，手肘往離開眼睛的那一側轉
function fptElbow(B, sd, C, on) {
  const now = typeof vmWireNow === 'function' ? vmWireNow() : performance.now(), dt = clamp((now - (FPT.et || now)) / 1000, 0, 0.1); FPT.et = now;
  const up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd]; if (!up || !lo || !ha || (!on && FPT.el < 0.01)) { FPT.el = 0; return; }
  const S = FPT.a.setFromMatrixPosition(up.matrixWorld), E = FPT.b.setFromMatrixPosition(lo.matrixWorld), H = FPT.c.setFromMatrixPosition(ha.matrixWorld);
  const gap = (A, V) => { const d = FPT.X.copy(V).sub(A), t = clamp(FPT.N.copy(C).sub(A).dot(d) / Math.max(1e-6, d.lengthSq()), 0, 1); return FPT.N.copy(A).addScaledVector(d, t).distanceTo(C); };
  FPT.near = Math.min(gap(S, E), gap(E, H)); FPT.el += ((on ? clamp((0.24 - FPT.near) / 0.08, 0, 1) : 0) - FPT.el) * (1 - Math.exp(-dt * 40)); if (FPT.el < 0.01) return;
  const T = H.clone().sub(S).normalize(), N = E.clone().sub(S); N.addScaledVector(T, -N.dot(T)); const Q = S.clone().sub(C); Q.addScaledVector(T, -Q.dot(T)); if (N.lengthSq() < 1e-5 || Q.lengthSq() < 1e-5) return;
  N.normalize(); Q.normalize(); let a = Math.atan2(FPT.X.crossVectors(N, Q).dot(T), N.dot(Q)); const hq = ha.getWorldQuaternion(new THREE.Quaternion()), p = up.parent.getWorldQuaternion(new THREE.Quaternion()), q = new THREE.Quaternion().setFromAxisAngle(T, a * FPT.el);
  up.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); up.updateMatrixWorld(true);   // 繞著「肩膀到手」那條線轉：手的位置不變
  ha.quaternion.copy(lo.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hq)); ha.updateMatrixWorld(true);
}
// 打擊的手跟著球挪 D：肩膀不動，手肘照原本那一側彎，手掌的方向不變；伸直了還不夠就到哪裡算哪裡
function fptHand(B, sd, D) {
  const up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd]; if (!up || !lo || !ha) return;
  const S = FPT.a.setFromMatrixPosition(up.matrixWorld), E = FPT.b.setFromMatrixPosition(lo.matrixWorld), H = FPT.c.setFromMatrixPosition(ha.matrixWorld), l1 = S.distanceTo(E), l2 = E.distanceTo(H), hq = ha.getWorldQuaternion(new THREE.Quaternion());
  const T = FPT.T.copy(H).add(D).sub(S), d = clamp(T.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.985); if (T.lengthSq() < 1e-6) return; T.normalize();
  const N = FPT.N.copy(E).sub(S); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.set(0, -1, 0).addScaledVector(T, T.y); N.normalize();
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), E2 = FPT.X.copy(T).multiplyScalar(l1 * c).addScaledVector(N, l1 * Math.sqrt(1 - c * c)).add(S), H2 = T.multiplyScalar(d).add(S);
  const turn = (b, from, to) => { const p = b.parent.getWorldQuaternion(new THREE.Quaternion()), q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize()); b.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); b.updateMatrixWorld(true); };
  turn(up, E.clone().sub(S), E2.clone().sub(S)); E.setFromMatrixPosition(lo.matrixWorld); H.setFromMatrixPosition(ha.matrixWorld);
  turn(lo, H.clone().sub(E), H2.clone().sub(E)); ha.quaternion.copy(lo.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hq)); ha.updateMatrixWorld(true);
}

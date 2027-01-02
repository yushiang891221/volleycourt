// 12-29 樣板一球第二段：接、舉、扣的身體出力先後＝腿先、身體跟上、手最後到
//   以前：舉球從頭到尾腿是直的；扣球在空中身體像一根棍子，碰球那一格軀幹突然前彎 14 度；接球上身角度整段不變
//   做法：在伸手（spikeOnBall／recvReach／setReach）之前先擺腿和軀幹，碰球那一刻全部回到原位 → 手照舊伸到球上、貼球照舊（js/avatar-contact.js）
//   只動畫面：判定、跳多高、球路、連線資料都不看這裡。樣板開關（js/settings.js sample）關著時這個檔不會下載；第一人稱看自己不動（鏡頭跟著頭）
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), c01 = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = c01(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
export const POWER = {
  on: true,   // 量前後用
  hit: { lead: 0.16, arch: -0.26, max: -0.36, open: 0.2, hip: 0.1, hipGo: 0.16, thigh: 0.22, knee: 0.8, kmax: 1.15, fold: 0.12 },   // 扣球：往後拉開（連原本的最多到 max）、肩膀和髖打開幾弧度；揮的時候髖先轉過去；大腿往後、膝蓋彎（最多到 kmax）；打完前彎
  set: { dip: 0.13, low: 0.17, hand: 0.1, handGo: 0.12 },   // 舉球：蹲多少公尺、碰球前幾秒最低；手低多少、最後幾秒才往上
  back: { arch: -0.15, more: -0.06, lead: 0.24 },   // 12-29 背舉：送球前 lead 秒胸口往後拉開（手還是對著球，髖就往前頂出去），送出去再多仰 more 跟著球往後，然後慢慢站直
  bump: { lean: 0.14, max: 0.6, back: -0.08 },                      // 接球：碰球前上身往前壓，碰到後跟著腿抬起來
  //   12-29 攔網（使用者說樣板「整體感覺品質提升了」→ 用到其他動作）：以前從離地到落地身體、腿一整秒完全不動，腿還在離地下一格突然打直
  //   蹬地（髖先低 dip、腳留在地上，push 秒內蹬直）→ 上升時小腿放鬆往後（trail、knee）→ 碰球前 lead 秒收腹往網子對面壓（press；腿往前 kick）→ 放開、腿伸直等落地
  block: { dip: 0.15, push: 0.17, trail: 0.14, knee: 0.42, press: 0.17, kick: -0.3, lead: 0.15, hold: 0.1, back: -0.05 },
  //   12-29 發球：站著發＝等球掉下來時重心往後腳（back、dip、胸口往後 arch、肩膀打開 open），打的時候髖先往前送（go）、手最後到，打完上身跟著往前（fold）；跳發在空中跟扣球同一套（hit）
  serve: { back: -0.09, go: 0.11, dip: 0.06, arch: -0.15, open: 0.2, fold: 0.16, lead: 0.16, stand: 2.35, air: 2.2 },   // stand、air：手打到球的高度（公尺），用來算球再幾秒掉到手邊
  dive: { arch: -0.1, toe: 0.69, knee: 0.3 },   // 12-29 往前撲落地：上背拱多少、腳尖第幾秒碰地、小腿彈起來多少
};
const KEY = ['a', 'y', 'pv', 'th', 'kn'];   // 前彎、肩轉、髖轉、大腿往後、膝蓋彎
const SP = [0.25, 0.4, 0.35], QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QP = new THREE.Quaternion();
const fresh = (b, top) => { if (b !== top && b.parent) fresh(b.parent, top); b.updateWorldMatrix(false, false); };   // 擺姿勢時讀位置不會更新上層骨頭（avatar-real.js rfGWP）：從骨盆一節一節算下來
function turn(b, ax, an, yaw = 0, k = 1) {   // 繞世界的軸轉一根骨頭；不更新底下的骨頭（最後一次更新）
  if (!b) return; QA.setFromAxisAngle(ax, an); if (yaw) QA.premultiply(QB.setFromAxisAngle(UP, yaw * k));
  b.parent.getWorldQuaternion(QP); b.quaternion.premultiply(QB.copy(QP).invert().multiply(QA).multiply(QP)); b.updateWorldMatrix(false, false);
}
// 發球：從拋球那隻手托著球開始，一直看著那顆球 → 再幾秒掉到手邊（tt）、打到後幾秒（h，還沒打到＝-1）。自己、別人、電腦都用畫面上的球算，不用另外送資料
function serveTrack(av, S, D, jy, ds) {
  const T = av._toB; let s = S.sv; if (T && T.p && (!s || s.p !== T.p || s.h >= 0)) s = S.sv = { p: T.p, q: T.p.clone(), hp: T.p.clone(), vy: 0, vh: 0, t: 0, h: -1, hold: 0, tt: 9, held: true, b: false }; if (!s) return null;
  if (jy > 0.05) s.air = true; if (!(D > 0)) return s; s.t += D; if (s.h >= 0) { s.h += D; if (s.h > 0.75) S.sv = null; return s; }
  const g = av.g.getWorldPosition(V()).y, vh = Math.hypot(s.p.x - s.q.x, s.p.z - s.q.z) / D; s.vy = (s.p.y - s.q.y) / D; s.hp.copy(s.q); s.q.copy(s.p); if (T && T.w >= 1) s.full = true; s.held = !!T && !(s.full && T.w < 1); s.rel = s.held ? 0 : (s.rel || 0) + D;
  const lk = av._srvBall && av._srvBall.userData && av._srvBall.userData.lock;   // 打到那一刻球會在手上停約 0.1 秒（擊球停格），看球速會太晚
  if (lk && lk.av === av && performance.now() - lk.t0 < 150 || s.b && (!av._srvBall || av._srvBall.position !== s.p) && s.tt < 0.2 || vh > 6 && !s.held && s.t > 0.5) { s.h = D; s.tt = 0; return s; }   // 打到了：球換成真的球、或突然往前飛
  s.b = !!av._srvBall; const H = g + (jy > 0.05 ? jy * 1.15 + POWER.serve.air * ds : POWER.serve.stand * ds), d = s.vy * s.vy + 19.6 * (s.p.y - H), t0 = s.tt; s.tt = s.held || s.rel < 0.05 /* 剛離手那兩三格速度還不準 */ ? 9 : d > 0 ? Math.max(0, (s.vy + Math.sqrt(d)) / 9.8) : s.vy > 0 ? 9 : 0;
  if (s.b && t0 < 0.08) s.tt = Math.min(s.tt, t0);   // 自己發球：打到時球會在手上停約 0.13 秒才飛走，這段時間不要又往後拉弓
  if (s.t > 4 || !s.held && s.vy < 0 && s.p.y < g + 1.3 * ds) S.sv = null;   // 沒打到，球掉下去了
  return S.sv;
}
// 往前撲落地：胸口壓到地板上背往後拱一下、腳尖碰地小小彈一下（兩腳差一點點），不是一碰地就定住
function diveLand(av, R) {
  const B = R.B, fa = Math.min(1, av._fa || 0), t = av._ft || 0, L = R.actLat, hump = (x) => (x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0); if (!R.actFwd || !L || av._ff === 'slip' || t < 0.48 || t > 1.05) return;
  const a = POWER.dive.arch * hump((t - 0.5) / 0.24) * fa; if (Math.abs(a) > 0.002) { ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => turn(B[n], L, a * SP[i])); turn(B.neck_01, L, -a * 0.8); }
  ['l', 'r'].forEach((x, i) => { const u = t - POWER.dive.toe - 0.03 * i, k = (POWER.dive.knee * hump(u / 0.17) + 0.3 * POWER.dive.knee * hump((u - 0.17) / 0.12)) * fa; if (k > 0.002) turn(B['calf_' + x], L, k); });
  R.root.updateMatrixWorld(true);
}
export function powerStep(av, R, dt, ds, jy, K) {
  const S = R.pw || (R.pw = { a: 0, y: 0, pv: 0, th: 0, kn: 0, dip: 0, fx: 0, bw: 0, sv: null, c: 0, b: null, t0: 9, live: false, q: 9, on: null }), B = R.B, r = av._rcv, s = av._snd, D = dt * (av._spd ?? 1), sv = av._toB || S.sv ? serveTrack(av, S, D, jy, ds) : null; R.pwH = 0;
  const k = sv && jy > 0.05 ? { on: sv.h < 0 && sv.tt < 0.2, t: sv.tt, push: sv.h } : av._spk, tk = sv && jy > 0.05 && (sv.h >= 0 || sv.tt < 0.6) ? 'spike' : av._tk, T = { a: 0, y: 0, pv: 0, th: 0, kn: 0 }; let rate = 12, dip = 0, fx = 0, hand = 0, act = null;
  if (POWER.on && !av._fpv && (av._fa || 0) > 0.05) diveLand(av, R);
  if (!POWER.on || av._fpv || av._db || av._emo || (av._fa || 0) > 0.05 || (av._srvBall && !sv) || !B.spine_01 || !B.foot_l || (r && r.fp && tk === 'bump') || (s && s.fp && tk === 'set')) { if (S.live) { for (const n of KEY) S[n] = 0; S.c = S.dip = S.fx = 0; S.b = null; S.live = false; } S.sv = null; S.on = null; S.q = 9; return; }
  if (!tk && !(r && r.on) && !(k && k.push >= 0 && k.push < 0.45) && !sv && !S.live) { S.on = null; S.q = 9; S.b = null; return; }   // 沒在碰球：不用算
  const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(F.z, 0, -F.x), at = (n) => V().setFromMatrixPosition(B[n].matrixWorld);
  const tr = K.wpos(B.neck_01 || B.spine_03).sub(at('pelvis')), b0 = Math.atan2(tr.dot(F), tr.y);   // 軀幹原本前傾幾弧度：電腦球員起跳本來就往後仰、膝蓋本來就彎，夠了就不再加
  const air = c01((jy - 0.05) / 0.3), sg = av.left ? 1 : -1;
  if (k && k.push >= 0 && k.push < 0.45 && (tk === 'spike' || S.q < 0.45)) {   // 打到了：順著前彎，腿往前收，慢慢還原
    const P = POWER.hit, q = k.push, f = 1 - ease((q - 0.1) / 0.3); act = 'spike'; rate = 26; S.q = q; S.on = null;
    T.a = P.fold * ease(q / 0.08) * f; T.y = -sg * 0.12 * f; T.pv = -sg * P.hipGo * f; T.th = -0.24 * f * air; T.kn = 0.22 * f * air;
  } else if (sv && jy <= 0.05 && !sv.held && !sv.air && (sv.h >= 0 || sv.tt < 0.7)) {   // 站著發
    const P = POWER.serve, v = R.step && R.step.v ? Math.hypot(R.step.v.x, R.step.v.z) : 0, w = 1 - c01((v - 0.4) / 0.8), L = sv.h >= 0 ? 0 : ease((0.65 - sv.tt) / 0.32) * ease((sv.tt - 0.03) / 0.15), G = sv.h >= 0 ? 1 - ease((sv.h - 0.18) / 0.4) : ease((P.lead + 0.06 - sv.tt) / P.lead), f = sv.h >= 0 ? ease(sv.h / 0.1) * (1 - ease((sv.h - 0.18) / 0.4)) : 0;
    act = 'serve'; S.on = null; rate = sv.tt < 0.2 ? 30 : 12; T.a = (P.arch * L + P.fold * f) * w; T.y = sg * (P.open * L - 0.14 * f) * w; fx = (P.back * L + P.go * G) * ds * w; dip = (P.dip * L + 0.03 * f) * ds * w;
  } else if (tk === 'spike') {
    const P = POWER.hit, w = Math.max(air, 0.35); act = 'spike'; let u = 0; S.q = 0;
    if (k && k.on) { if (S.on !== 'spike') { S.on = 'spike'; S.t0 = Math.max(0.06, Math.min(P.lead, k.t)); } u = c01(1 - k.t / S.t0); rate = 40; } else S.on = null;
    const x = av.left ? 'l' : 'r', kn = at('calf_' + x), k0 = kn.clone().sub(at('thigh_' + x)).angleTo(at('foot_' + x).sub(kn)), n = c01((b0 - P.max) / -P.arch), nk = c01((P.kmax - k0) / P.knee);
    const h = ease(u / 0.55), b = ease((u - 0.25) / 0.75);   // 髖先轉、腿先甩，胸口晚一點，手（spikeOnBall）最後
    T.pv = sg * mix(P.hip, -P.hipGo, h) * w; T.th = mix(P.thigh * n, -0.2 * nk, h) * air; T.kn = mix(P.knee, 0.25, h) * nk * air; T.a = mix(P.arch * n, 0, b) * w; T.y = sg * mix(P.open * n, -0.1, b) * w;
  } else if (r && r.on && (tk === 'bump' || !tk)) {
    act = 'bump'; rate = 40; if (r.t > 0) { S.q = 0; T.a = Math.max(0, Math.min(POWER.bump.lean, POWER.bump.max - b0)) * ease((0.34 - r.t) / 0.16) * Math.sin(Math.PI / 2 * c01(r.t / 0.13)); } else { S.q += D; T.a = POWER.bump.back * Math.sin(Math.PI * c01(S.q / 0.3)); }
  } else if (tk === 'bump' && S.q < 0.3) { act = 'bump'; rate = 40; S.q += D; T.a = POWER.bump.back * Math.sin(Math.PI * c01(S.q / 0.3)); }
  else if (tk === 'set' && s && s.on && jy < 0.05) {
    const P = POWER.set, v = R.step && R.step.v ? Math.hypot(R.step.v.x, R.step.v.z) : 0; act = 'set'; if (S.on !== 'set') { S.on = 'set'; S.t0 = s.t; }
    const w = (1 - c01(av._lowK || 0)) * (1 - 0.7 * c01((v - 0.8) / 0.8)) * c01((S.t0 - 0.08) / 0.2) * (1 - (av._one ? av._one.w : 0)), g = ease((S.t0 - s.t) / Math.max(0.05, S.t0 - P.low));
    dip = P.dip * ds * w * g * Math.sin(Math.PI / 2 * c01(s.t / P.low)); hand = P.hand * ds * w * g * Math.sin(Math.PI / 2 * c01(s.t / P.handGo)); S.bw = av._setBk ? w : 0; if (S.bw) { rate = 20; T.a = POWER.back.arch * w * ease(1 - (s.t - 0.03) / POWER.back.lead); }
  } else if (tk === 'set' && S.bw > 0 && av._setBk && s && s.push >= 0 && s.push < 0.5 && jy < 0.05) {   // 背舉送出去：上身跟著球往後，再慢慢回來
    act = 'set'; S.on = null; rate = 20; dip = Math.max(0, S.dip - 2.5 * D); T.a = (POWER.back.arch + POWER.back.more * ease(s.push / 0.12)) * S.bw * (1 - ease((s.push - 0.16) / 0.32));
  } else if (tk === 'block' && av._blk && av._blk.st === 1) {   // 手不去追球（12-11、12-24 使用者說過不要）：只是整個人收腹，兩隻手跟著往前壓過網
    const P = POWER.block, A = av._blk; act = 'block'; rate = 16; if (S.on !== 'block') { S.on = 'block'; S.bt = 0; S.by = jy; S.dn = false; } S.bt += D; if (jy < S.by - 1e-4) S.dn = true; if (D > 0) S.by = jy;
    const hi = ease((jy - 0.45) / 0.3), ball = A.on ? ease(1 - (A.t - 0.05) / P.lead) : A.push >= 0 ? 1 - ease((A.push - P.hold) / 0.22) : 0, idle = !A.on && A.push < 0 ? ease((jy - 0.8) / 0.18) * 0.75 : 0;   // 沒有球來：到最高點也往前壓一下
    const p = Math.max(ball, idle) * hi, rise = Math.sin(Math.PI * c01((S.bt - 0.1) / 0.45)) * (1 - p), dn = S.dn ? ease((0.75 - jy) / 0.5) : 0;
    if (A.on || A.push >= 0) rate = 40; T.a = P.press * p + (A.push >= P.hold ? P.back * Math.sin(Math.PI * c01((A.push - P.hold) / 0.4)) : 0); T.th = P.trail * rise + P.kick * p - 0.1 * dn; T.kn = P.knee * rise + 0.06 * p + 0.12 * dn;
    dip = Math.min(jy /* 不比離地的高度多：髖不會先往下掉 */, S.dip + 3.7 * ds * D /* 27-01-02 每秒最多蹲 3.7 公尺：以前起跳第一格就蹲 9～12 公分，整個人先掉下去再上來；現在跟離地的速度差不多，髖平平地往上走 */, P.dip * ds * (1 - c01((av._crV || 0) / 1.3)) /* 起跳前已經蹲了就不用再補 */ * Math.sin(Math.PI * c01((S.bt + 0.02) / (P.push + 0.02))) * (A.on ? c01((A.t - 0.04) / 0.1) : A.push >= 0 ? 0 : 1));
  } else { S.on = null; S.q = 9; }
  if (!act && !S.live) return;
  // 換姿勢那一格軀幹會突然彎過去：多出來的先扣住，分幾格補完
  if (act === 'spike' || S.c) { const b = b0; if (S.b != null && act === 'spike') { const j = b - S.b, m = 2.2 * Math.max(D, 0.004); S.c -= j - Math.max(-m, Math.min(m, j)); S.c = Math.max(-0.5, Math.min(0.5, S.c)); } S.b = b; S.c *= Math.exp(-13 * D); if (Math.abs(S.c) < 0.002) S.c = 0; } else S.b = null;
  const e = 1 - Math.exp(-(act ? rate : 14) * D); let on = Math.abs(S.c); for (const n of KEY) { S[n] += (T[n] - S[n]) * e; if (!act && Math.abs(S[n]) < 0.002) S[n] = 0; on += Math.abs(S[n]); }
  S.dip = act === 'set' || act === 'block' || act === 'serve' ? dip : s && s.push >= 0 ? Math.max(0, S.dip - 2.5 * D) /* 已經碰到球：馬上站回來 */ : S.dip * Math.exp(-14 * D); if (S.dip < 0.001) S.dip = 0; S.fx = act === 'serve' ? fx : S.fx * Math.exp(-10 * D); if (Math.abs(S.fx) < 0.002) S.fx = 0; R.pwH = hand; S.live = !!act || on > 0 || S.dip > 0 || S.fx !== 0;
  const a = S.a + S.c;
  if (S.dip || S.fx) {   // 蹲：髖往下，腳踩在原地（攔網起跳：腳離地的那一點先放回地上，腿伸直了才真的離地）
    const lift = act === 'block' ? Math.min(Math.max(0, Math.min(...['l', 'r'].map((x) => K.wpos(B['ball_' + x] || B['foot_' + x]).y)) - av.g.getWorldPosition(V()).y - 0.03 * ds) /* 腳尖最多放回地面，不陷下去 */, jy * 1.15 * ds, Math.max(S.dip, 0.3 * ds * c01(1.6 - S.bt / 0.07))) : 0;
    const ft = ['l', 'r'].map((x) => [K.wpos(B['foot_' + x]), B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()), K.wpos(B['calf_' + x])]);
    R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(V()).addScaledVector(UP, -S.dip).addScaledVector(F, S.fx - (act === 'serve' ? 0 : 0.25 * S.dip)))); R.root.updateMatrixWorld(true);
    ['l', 'r'].forEach((x, i) => { if (lift) ft[i][0].y -= lift; K.ikLeg(B, x, ft[i][0], ft[i][2].addScaledVector(F, 0.35)); K.setWorldQ(B['foot_' + x], ft[i][1]); });
  }
  const sh = act !== 'set' && jy > 0.05 && !(act === 'block' && S.dip) ? B['upperarm_' + (av.left ? 'l' : 'r')] : null, s0 = sh && K.wpos(sh), pv = jy > 0.05 ? S.pv : 0, lean = a + (S.dip && act !== 'serve' ? 0.5 * S.dip : 0);
  if (Math.abs(pv) > 0.002) turn(B.pelvis, UP, pv);   // 站在地上不轉髖，腳才不會滑
  if (Math.abs(lean) > 0.002 || Math.abs(S.y - pv) > 0.002) { ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => turn(B[n], L, lean * SP[i], S.y - pv, SP[i])); turn(B.neck_01, L, -lean * 0.75, -S.y); }   // 頭留在原來的方向看球
  if (jy > 0.05 && (S.th || S.kn)) for (const x of ['l', 'r']) { const f = ((x === 'l') === !!av.left ? 1 : 0.75) * (1 - (av._ldw || 0)) /* 27-01-01 快落地了腿先伸下去，不要一碰地才一格拿掉 */; turn(B['thigh_' + x], L, S.th * f); turn(B['calf_' + x], L, S.kn * f); }
  if (sh) { fresh(sh, B.pelvis); R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(V()).add(s0.sub(at(sh.name))))); }   // 空中：揮臂的肩膀留在原位，換成髖往前送（拉弓的樣子），手到得了的地方不變
  R.root.updateMatrixWorld(true);
}
// 站著發球：伸手打高的球時整個人會被往上帶 13～19 公分、兩腳懸空 0.3 秒 → 腳留在地上，差的用墊腳尖和腿伸直補（js/avatar-real.js 在伸完手之後呼叫）
powerStep.feet = (av, R, ds, jy, K) => {
  const S = R.pw, B = R.B; if (!S || !S.sv || S.sv.air || jy > 0.05 || av._fpv || !B.ball_l) return;
  const g = av.g.getWorldPosition(V()).y, e = Math.min(K.wpos(B.ball_l).y, K.wpos(B.ball_r).y) - g - 0.045 * ds; if (e < 0.008) return;
  const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(F.z, 0, -F.x), tip = Math.min(e, 0.1 * ds), q = new THREE.Quaternion().setFromAxisAngle(L, Math.asin(Math.min(0.7, tip / (0.15 * ds))));
  for (const x of ['l', 'r']) { const f = K.wpos(B['foot_' + x]), c = K.wpos(B['calf_' + x]), fq = B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()).premultiply(q); f.y += tip - e; K.ikLeg(B, x, f, c.addScaledVector(F, 0.3)); K.setWorldQ(B['foot_' + x], fq); }
  R.root.updateMatrixWorld(true);
};
// 12-30 造型回報：扣球、站著發球揮完之後，打球那隻手直接從肚子裡面收過去（手肘陷進身體 18 公分，只剩手掌露在外面）
//   → 手肘留在身體外側前方，前臂從肚子、大腿前面掃過去。身體＝骨盆到脖子一根扁的柱子（含衣服），大腿＝兩根圓柱；陷進去多少就往前（大腿往前上方）推多少，沒碰到完全不動
//   打到球那一刻手在頭上，不會碰到這裡；第一人稱、炫技、撲救、接著做別的動作都不動（js/avatar-real.js 在全部擺好之後呼叫）
const CLR = { rx: 0.145, rz: 0.16, leg: 0.115, keep: 0.6 };   // 身體半寬、胸前厚度、大腿粗細（公尺，含衣服）；揮完再管幾秒
powerStep.clear = (av, R, dt, ds, K) => {
  const C = R.cl || (R.cl = { t: 9, w: 0 }), s = av._spk, sv = R.pw && R.pw.sv, D = dt * (av._spd ?? 1), tk = av._tk;
  if (tk === 'spike' || s && s.push >= 0 && s.push < 0.5 || sv && sv.h >= 0 && sv.h < 0.5) C.t = 0; else if (C.t < 9) C.t += D;
  const on = POWER.on && C.t < CLR.keep && (!tk || tk === 'spike') && !av._fpv && !av._db && !av._emo && !av._toB && !((av._fa || 0) > 0.05); if (!on && C.w < 0.01) { C.w = 0; return; }
  C.w += ((on ? 1 : 0) - C.w) * (1 - Math.exp(-(on ? 40 : 12) * D));
  const B = R.B, sd = av.left ? 'l' : 'r', up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd]; if (!ha || !B.neck_01 || !B.calf_l) return;
  for (const b of [ha, B.neck_01, B.calf_l, B.calf_r, B['upperarm_' + (av.left ? 'r' : 'l')]]) fresh(b, R.root);
  const at = (n) => V().setFromMatrixPosition(B[n].matrixWorld), P0 = at('pelvis'), ax = at('neck_01').sub(P0), H = ax.length(), side = at('upperarm_l').sub(at('upperarm_r')).add(at('thigh_l').sub(at('thigh_r'))); ax.divideScalar(H);
  const L = side.addScaledVector(ax, -side.dot(ax)).normalize(), F = V().crossVectors(L, ax), out = L.clone().multiplyScalar(av.left ? 1 : -1);
  const legs = ['l', 'r'].map((x) => { const a = at('thigh_' + x), d = at('calf_' + x).sub(a), l = d.length(); d.divideScalar(l); const n = F.clone().addScaledVector(ax, 0.8); n.addScaledVector(d, -n.dot(d)).normalize(); return { a, d, l, n, m: V().crossVectors(d, n) }; });
  const cap = (t, l, r) => { const e = t < 0 ? -t : t > l ? t - l : 0; return e < r ? Math.sqrt(1 - e * e / (r * r)) : 0; };   // 柱子兩頭是圓的，不會走到頭突然放開
  const o = V(), push = (p, r, v) => {   // 一個點陷進去多少 → 加到 v
    o.copy(p).sub(P0); const y = o.dot(ax), x = Math.abs(o.dot(L)), z = o.dot(F), k = y > 0.75 * H ? ease((1.1 * H - y) / (0.35 * H)) /* 越靠近脖子越不管：手剛從頭上下來時不會突然被推開 */ : cap(y, H, 0.12 * ds), a = (CLR.rx * ds + r) * k, b = (CLR.rz * ds + r) * k; let m = 0;
    if (x < a) { const d = (b * Math.cbrt(1 - (x / a) ** 3) - z) * c01((z + 0.16 * ds) / (0.08 * ds)); if (d > 0) { v.addScaledVector(F, d); m = d; } }
    for (const G of legs) { o.copy(p).sub(G.a); const R1 = (CLR.leg * ds + r) * cap(o.dot(G.d), G.l, 0.1 * ds), q = o.dot(G.m); if (Math.abs(q) >= R1) continue; const h = o.dot(G.n), d = (Math.sqrt(R1 * R1 - q * q) - h) * c01((h + R1) / (0.5 * R1)); if (d > m) { v.addScaledVector(G.n, d - m); m = d; } }
    return m; };
  const S = K.wpos(up), E = K.wpos(lo), W = K.wpos(ha), a = S.distanceTo(E), b = E.distanceTo(W), E1 = E.clone(), W1 = W.clone(), v = V(), q = V(); let hit = false;
  for (let i = 0; i < 4; i++) {
    v.set(0, 0, 0); let d = push(E1, 0.045 * ds, v); q.copy(S).lerp(E1, 0.65); d = Math.max(d, push(q, 0.035 * ds, v) /* 上臂 */); if (d > 1e-4) { hit = true; if (v.length() > d) v.setLength(d); E1.add(v).addScaledVector(out, 0.6 * d).sub(S).setLength(a).add(S); W1.sub(E1).setLength(b).add(E1); }
    let g = 0; const gv = V(); for (const [u, r] of [[0.3, 0.04], [0.6, 0.035], [1, 0.03], [1.5, 0.025]]) { v.set(0, 0, 0); q.copy(E1).lerp(W1, u); const e = push(q, r * ds, v) / Math.max(0.5, u); if (e > g) { g = e; gv.copy(v).setLength(e); } }
    if (g > 1e-4) { hit = true; W1.add(gv).sub(E1).setLength(b).add(E1); }
    if (d <= 1e-4 && g <= 1e-4) break;
  }
  if (!hit) return;
  const q0 = up.quaternion.clone(), q1 = lo.quaternion.clone(); K.ikArm(B, sd, W1, E1);
  if (C.w < 0.999) { up.quaternion.slerpQuaternions(q0, up.quaternion.clone(), C.w); lo.quaternion.slerpQuaternions(q1, lo.quaternion.clone(), C.w); } up.updateMatrixWorld(true);
};

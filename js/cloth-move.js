// 衣服會動（12-26 使用者「跳起來衣服那些都沒有晃動」「身體怎麼做衣服就會完全照著…沒有自然的感覺」）：每個人六個小彈簧加一個轉身的，算完只傳幾個數字給顯示卡，布的點在顯示卡上移
//   上衣兩節（下擺比腰慢半拍）、兩隻袖口、兩條褲管。重力照真的方向拉：站著＝不動；彎腰＝肚子那邊的布垂下來離開身體；往下掉＝往上飄、鼓開；落地＝往下頓再彈回；轉身＝下擺慢半拍才跟著轉
//   布只往外、往旁邊，不往身體裡推（12-02 蹲下褲子穿出衣服）；大腿抬起來會把下擺頂開（顯示卡上算）。手機太慢降到第 2 階：只留上衣一節
import * as THREE from 'three';
import { onShade } from './look-shade.js';
let FULL = true; onShade((on) => { FULL = on; });
const st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// k 多緊、c 自己停下來多快、d 空氣阻力、gain 畫出來幾成；up 往身體那頭最多幾公尺、dn 往外那頭、side 往旁邊；puff 往上捲時鼓開多少
const TOP = { k: 78, c: 4.6, d: 2.6, gain: 0.6, up: 0.042, dn: 0.022, side: 0.06, puff: 0.3 }, HEM = { k: 150, c: 6, d: 1.6 }, TURN = { k: 85, c: 5, max: 0.42 };
const SLV = { k: 120, c: 6, d: 2, gain: 0.55, up: 0.035, dn: 0.012, side: 0.05, puff: 0.3 }, LEG = { k: 95, c: 5.2, d: 2.4, gain: 0.55, up: 0.045, dn: 0.012, side: 0.045, puff: 0.35 };
const LIMB = [['upperarm_l', 'lowerarm_l', 0.6, SLV], ['upperarm_r', 'lowerarm_r', 0.6, SLV], ['thigh_l', 'calf_l', 0.45, LEG], ['thigh_r', 'calf_r', 0.45, LEG]];
const vec = () => ({ value: new THREE.Vector3() });
export const MOVE_U = ['uSway', 'uSwayB', 'uLimA', 'uLimB', 'uPuff', 'uTurn', 'uTh', 'uFlex'];
export const moveUniforms = () => ({ uSway: vec(), uSwayB: vec(), uLimA: vec(), uLimB: vec(), uPuff: vec(), uTurn: vec(), uFlex: { value: new THREE.Vector2() }, uTh: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) } });
// sway.x：正的＝上衣（0 腰上～1 下擺），負的＝袖口、褲管（左右看 x）；sway.yz＝布離左、右大腿中線至少要多遠（0＝不管）；swn＝那一點的布朝外的方向，長度＝布可以往身體貼回去多少（寬鬆多出來的那一份）
export const MOVE_HEAD = `attribute vec3 sway;
attribute vec3 swn;
uniform vec2 uFlex;   /* 左、右大腿抬起來幾成：褲子跟著翻上來，下擺要多讓一點 */
uniform vec3 uSway, uSwayB, uLimA, uLimB, uPuff, uTurn, uTh[4];
float legOut(vec3 p, vec3 n, vec3 a, vec3 b, float r, float fx) {   /* 大腿頂到布：沿著布朝外的方向要推多遠 */
  vec3 u = b - a; float L = max(length(u), 1e-5); u /= L; vec3 q = p - a; float s = dot(q, u); float deep = smoothstep(0.88, 1.0, fx); fx *= 1.0 - (1.0 - deep) * smoothstep(0.5, 0.9, abs(dot(n, normalize(uTh[2] - uTh[0]))));   /* 側邊：蹲到最深才讓，半蹲讓了會往外翹一片 */
  r *= smoothstep(-0.06 - 0.12 * fx, 0.22 - 0.12 * fx, s / L) * (1.0 + (0.16 + 0.34 * deep) * fx);
  vec3 pp = q - u * s, np = n - u * dot(n, u); float A = max(dot(np, np), 0.3), B = dot(pp, np), D = B * B - A * (dot(pp, pp) - r * r); if (r <= 0.0 || D <= 0.0) return 0.0;
  return clamp((sqrt(D) - B) / A, 0.0, r) * smoothstep(0.0, 0.3, D / (A * r * r)); }
`;
export const MOVE_GLSL = `#include <skinning_vertex>
 if (sway.x != 0.0) { float swR = length(swn); vec3 swN = (skinMatrix * vec4(swn, 0.0)).xyz; swN /= max(length(swN), 1e-6); float swL = step(0.0, position.x), swA = abs(sway.x);
   vec3 swD = sway.x > 0.0 ? mix(uSway, uSwayB, swA) + cross(uTurn, swN) * swA : mix(uLimB, uLimA, swL); float swP = sway.x > 0.0 ? uPuff.x : mix(uPuff.z, uPuff.y, swL);
   swD *= swA; transformed += swD - swN * min(0.0, dot(swD, swN) + swR) + swN * swP * swA * (0.6 + 0.4 * sin(atan(swn.x, swn.z) * 3.0 + swD.x * 30.0));
   if (sway.y + sway.z > 0.0) transformed += swN * max(legOut(transformed, swN, uTh[0], uTh[1], sway.y, uFlex.x), legOut(transformed, swN, uTh[2], uTh[3], sway.z, uFlex.y)); }`;
// 四肢的布：離邊緣越近動越多，方向＝從骨頭往外。joints＝[起點, 終點]（零件自己的座標），side 1＝x 正的那邊；amt(i)＝這點動幾成；room＝邊緣可以往骨頭貼回去多少
export function limbSway(g, joints, amt, room) {
  const p = g.attributes.position, n = p.count, S = g.attributes.sway || new THREE.BufferAttribute(new Float32Array(n * 3), 3), N = g.attributes.swn || new THREE.BufferAttribute(new Float32Array(n * 3), 3), q = new THREE.Vector3();
  const L = joints.map(([a, b]) => ({ a, d: b.clone().sub(a).normalize(), x: Math.sign(a.x) }));
  for (let i = 0; i < n; i++) { const w = amt(i); if (w <= 0.001) continue; const x = p.getX(i), J = L.find((j) => j.x === (Math.sign(x) || 1)) || L[0];
    q.set(x, p.getY(i), p.getZ(i)).sub(J.a); q.addScaledVector(J.d, -q.dot(J.d)).normalize().multiplyScalar(Math.max(1e-4, room * w)); S.setX(i, -w); N.setXYZ(i, q.x, q.y, q.z); }
  g.setAttribute('sway', S); g.setAttribute('swn', N);
}
// 上衣下半段：站著的時候離大腿中線多遠（最多 rMax），之後動起來不能比這更近。legs＝[左[髖, 膝], 右[髖, 膝]]（零件自己的座標）
export function legRoom(g, legs, rMax) {
  const p = g.attributes.position, S = g.attributes.sway, q = new THREE.Vector3();
  legs.forEach(([a, b], c) => { const u = b.clone().sub(a).normalize(); for (let i = 0; i < p.count; i++) { if (S.getX(i) <= 0.02) continue; q.set(p.getX(i), p.getY(i), p.getZ(i)).sub(a); q.addScaledVector(u, -q.dot(u)); const r = Math.min(rMax, q.length() * 0.96); if (c) S.setZ(i, r); else S.setY(i, r); } });
}
export const hemAmt = st;
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Matrix3(), M4 = new THREE.Matrix4();
const cap = (x, m) => m * Math.tanh(x / m);
const node = () => ({ s: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3() });
// 一個彈簧走 dt 秒：a＝掛著的地方（從上一張的位置平順走過來）
function spring(S, a, dt, P) {
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, vx = (a.x - S.a.x) / dt, vy = (a.y - S.a.y) / dt, vz = (a.z - S.a.z) / dt, s = S.s, v = S.v;
  for (let i = 1; i <= n; i++) { const f = i / n, ax = S.a.x + (a.x - S.a.x) * f, ay = S.a.y + (a.y - S.a.y) * f, az = S.a.z + (a.z - S.a.z) * f;
    v.x += (P.k * (ax - s.x) - P.c * (v.x - vx) - P.d * v.x) * h; v.y += (P.k * (ay - s.y) - P.c * (v.y - vy) - P.d * v.y - 9.8) * h; v.z += (P.k * (az - s.z) - P.c * (v.z - vz) - P.d * v.z) * h;
    s.addScaledVector(v, h); }
  S.a.copy(a);
}
// 布一秒最多移 1.8 公尺（手臂甩最快、身體從後彎變前彎那一下，布才不會一張就從這頭跳到那頭）
const ease = (S, v, dt) => { const o = S.o || (S.o = v.clone()), m = dt > 0 ? 1.8 * dt : 9, d = o.distanceTo(v); if (d > m) o.lerp(v, m / d); else o.copy(v); return v.copy(o); };
const reset = (S, a, sag) => { S.a.copy(a); S.s.copy(a); S.s.y -= sag; S.v.set(0, 0, 0); };
// 彈簧偏了多少 → 布要移多少（世界座標，寫進 out）：扣掉「順著身體垂下來」那份，往上、往下、往旁邊各有上限。回傳往上捲多少
function offset(out, S, a, down, sag, P) {
  out.copy(S.s).sub(a).addScaledVector(down, -sag).multiplyScalar(P.gain); const u = -out.dot(down); out.addScaledVector(down, u); const r = out.length();
  if (r > 1e-6) out.multiplyScalar(cap(r, P.side) / r); const up = u > 0 ? cap(u, P.up) : cap(u, P.dn); out.addScaledVector(down, -up); return Math.max(0, up);
}
// 每張畫面叫一次。floor＝腳下地板的高度。dt 0＝擺著不動的人（捏臉、卡片照片）：照姿勢垂好就停
export function clothMove(R, dt, floor) {
  if (dt <= 0 && R.cloth && R.cloth.run) return; const Bn = R.B, U = R.jU, o = R.parts.jersey, W = (n, v) => v.setFromMatrixPosition(Bn[n].matrixWorld), fresh = !R.cloth || dt <= 0;
  const C = R.cloth || (R.cloth = { t: node(), h: node(), L: LIMB.map(node), off: false, run: false, y: 0, ys: 0, yv: 0 }), sag = 9.8 / TOP.k, sagH = 9.8 / HEM.k; if (dt > 0) C.run = true;
  Bn.pelvis.getWorldPosition(A); W('spine_03', B); D.copy(A).sub(B).normalize(); const again = fresh || dt > 0.2 || C.t.a.distanceToSquared(A) > 1;
  o.updateWorldMatrix(false, false); M.setFromMatrix4(M4.copy(o.matrixWorld).invert()); const k = Math.cbrt(Math.abs(M.determinant()));   // 世界 → 模型座標
  const room = Math.max(0, A.y - floor - 0.17), flat = Math.min(1, room / 0.3), ground = (v) => { if (v.y < -room * 0.5) v.y = -room * 0.5; return v; };   // 趴在地上：布不能鑽進地板
  const th = U.uTh.value; W('thigh_l', th[0]); W('calf_l', th[1]); W('thigh_r', th[2]); W('calf_r', th[3]);
  { B.copy(th[2]).sub(th[0]).cross(D).normalize(); const up = st(0.25, 0.6, -D.y), f = (i) => { Q.copy(th[i + 1]).sub(th[i]); return up * st(0.4, 1.6, Math.atan2(Q.dot(B), Q.dot(D))); }; U.uFlex.value.set(f(0), f(2)); }   // B＝身體前面。看大腿跟身體的夾角（深蹲會超過 90 度）；趴著不算
  // 轉身：下擺慢半拍才跟著轉，轉完再晃一下；轉得快會甩開一點。趴下、翻身時不算（方向沒有意義）
  let spin = 0; { const x = th[0].x - th[2].x, z = th[0].z - th[2].z, y = Math.atan2(x, z), up = st(0.45, 0.8, -D.y); let e = y - C.y; e -= Math.round(e / (Math.PI * 2)) * Math.PI * 2; C.y = y;
    if (again || up <= 0) { C.ys = 0; C.yv = 0; } else { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, w = e / dt; for (let i = 0; i < n; i++) { C.yv += (-TURN.k * C.ys - TURN.c * C.yv) * h; C.ys += (C.yv - w) * h; } spin = Math.min(1, Math.abs(w + C.yv) / 9) * up; }
    U.uTurn.value.copy(D).multiplyScalar(-cap(C.ys, TURN.max) * up * 0.16).applyMatrix3(M); }
  for (const v of th) v.applyMatrix4(M4);
  if (again) { reset(C.t, A, sag); reset(C.h, C.t.s, sagH); } else { spring(C.t, A, dt, TOP); if (FULL) spring(C.h, C.t.s, dt, HEM); else reset(C.h, C.t.s, sagH); }
  let lift = 0; for (let i = 0; i < 2; i++) { W(LIMB[i][0], B); W(LIMB[i][1], Q); lift += Math.max(0, Q.sub(B).normalize().y); }   // 舉手：下擺被拉上去一點
  offset(Q, C.t, A, D, sag, TOP); Q.y += 0.012 * lift; U.uSway.value.copy(ease(C.t, ground(Q), dt)).applyMatrix3(M);
  // 下擺那一節＝兩節加起來
  B.copy(C.h.s); C.h.s.addScaledVector(D, -sagH); const up = offset(Q, C.h, A, D, sag, TOP); C.h.s.copy(B); Q.y += 0.012 * lift; U.uSwayB.value.copy(ease(C.h, ground(Q), dt)).applyMatrix3(M); U.uPuff.value.x = (up * TOP.puff + spin * 0.02) * flat * k;
  const G = R.sU; if (!FULL) { if (!C.off) { C.off = true; for (const q of [U, G]) if (q) { q.uLimA.value.set(0, 0, 0); q.uLimB.value.set(0, 0, 0); q.uPuff.value.y = q.uPuff.value.z = 0; } } return; }
  const stale = again || C.off; C.off = false;
  for (let i = 0; i < 4; i++) { const [n0, n1, f, P] = LIMB[i], S = C.L[i], T = i < 2 ? U : G; if (!T) continue; W(n0, A); W(n1, B); D.copy(B).sub(A).normalize(); A.lerp(B, f); const sg = 9.8 / P.k;
    if (stale || S.a.distanceToSquared(A) > 1) reset(S, A, sg); else spring(S, A, dt, P);
    const u = offset(Q, S, A, D, sg, P), first = (i & 1) === 0; if (Q.y < 0) Q.y *= Math.min(1, Math.max(0, (A.y - floor - 0.1) / 0.25)); (first ? T.uLimA : T.uLimB).value.copy(ease(S, Q, dt)).applyMatrix3(M); T.uPuff.value[first ? 'y' : 'z'] = u * P.puff * k; }
}

// 12-29 樣板一球「臉像戴面具」：會眨眼、眼睛看球。只動離鏡頭最近的 3 個人，動作小；頭的轉向是動作部門的，這裡只動眼珠和眼皮
//   閉眼不用表情檔：眼眶那一圈（buildFace 混搭、改形狀之後的）上緣拉到下緣，臉皮、睫毛照同一個位移走，每種臉型＋眼型都能閉
//   位移存在臉的模型上（bk，同一組臉共用），每個人一個數字控制閉多少；遠處併成一筆的臉不動
import * as THREE from 'three';
export const EYE_ON = () => !!globalThis.VBSettings?.sample;
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, MAX = 0.04;
// 眼眶上下緣在 x 這裡多高（rim＝{ pts }：0～N 上緣從眼頭到眼尾，後面 N-1 個是下緣中間的）
function lidAt(rim, N) {
  const P = rim.pts, up = P.slice(0, N + 1), lo = [P[0], ...P.slice(N + 1), P[N]];
  const at = (L, x) => { x = Math.abs(x); let k = 1; while (k < L.length - 1 && Math.abs(L[k].x) < x) k++; const a = L[k - 1], b = L[k], t = Math.min(1, Math.max(0, (x - Math.abs(a.x)) / Math.max(1e-6, Math.abs(b.x) - Math.abs(a.x)))); return [a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t]; };
  return (x) => [at(up, x), at(lo, x)];
}
export function lidMorph(pieces, rims, N) {
  const L = { 1: lidAt(rims[1], N), '-1': lidAt(rims[-1], N) }, x0 = {}, x1 = {}; for (const s of [1, -1]) { x0[s] = Math.abs(rims[s].pts[0].x); x1[s] = Math.abs(rims[s].pts[N].x); }
  for (const { f, geo } of pieces) {
    const skin = /Face_00_SKIN/.test(f.mn) || f.kind === 'skin', line = /Eyeline|Eyelash/.test(f.mn); if (!skin && !line) continue;
    const p = geo.attributes.position, A = new Int16Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), s = x >= 0 ? 1 : -1, c = rims[s].pts[0]; if (p.getZ(i) > c.z + 0.05) continue;
      const [[yu, zu], [yl, zl]] = L[s](x), o = yu - yl, ax = Math.abs(x); if (o < 1e-4) continue;
      const yc = yl + o * 0.1, side = Math.sin(Math.PI * Math.min(1, Math.max(0, (ax - x0[s]) / (x1[s] - x0[s])))), reach = Math.max(0.012, o * 0.9);
      let dy = 0, dz = 0; if (y > (yu + yl) / 2) { const w = line ? 1 : 1 - S(0, reach, y - yu); dy = (yc - yu) * w; dz = ((zl - zu) * 0.9 - 0.0022 * side) * w; } else { const w = 1 - S(0, 0.008, yl - y); dy = (yc - yl) * w; dz = -0.0008 * side * w; }
      A[i * 3 + 1] = Math.round(dy / MAX * 32767); A[i * 3 + 2] = Math.round(dz / MAX * 32767);
    }
    geo.setAttribute('bk', new THREE.BufferAttribute(A, 3, true));
  }
}
// 臉的材質接上：臉皮、睫毛＝閉眼；眼珠、反光＝跟著看
export function eyeMat(R, m, kind, geo) {
  const E = R.eye || (R.eye = { bk: { value: 0 }, gz: { value: new THREE.Vector2() }, t: 0, next: 0 }), ball = kind === 'iris' || kind === 'hl', lid = !!geo.attributes.bk; if (!ball && !lid) return;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); if (ball) sh.uniforms.uGz = E.gz; else sh.uniforms.uBk = E.bk;
    sh.vertexShader = (ball ? 'uniform vec2 uGz;\n' : 'uniform float uBk;\nattribute vec3 bk;\n') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ' + (ball ? 'transformed += vec3(uGz, -0.12 * length(uGz));' : `transformed += bk * (uBk * ${MAX.toFixed(3)});`)); };
  m.customProgramCacheKey = () => key + (ball ? '+gz' : '+bk');
}
// 每張畫面：cand＝[{ R, d }]（看得到的人、離鏡頭多遠）
let seed = 20261229, last = 0, LIVE = new Set(); const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), V3 = new THREE.Vector3(), M4 = new THREE.Matrix4();   // 自己的亂數：不動到比賽用的
export const EYE = { near: 9, n: 3, x: 0.0052, up: 0.0030, down: 0.0026 };
const rest = (E) => { E.bk.value = 0; E.gz.value.set(0, 0); E.next = 0; };
export function eyeTick(cand, ball, now = performance.now()) {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  const c = cand.filter((q) => q.d < EYE.near && q.R.eye && q.R.headF && q.R.headF.visible).sort((a, b) => a.d - b.d).slice(0, EYE.n), live = new Set(c.map((q) => q.R));
  for (const R of LIVE) if (!live.has(R) && R.eye) rest(R.eye); LIVE = live;
  for (const { R } of c) {
    const E = R.eye; let tx = 0, ty = 0, near = 9;
    if (ball) { V3.copy(ball).applyMatrix4(M4.copy(R.headF.matrixWorld).invert()); const b = R.headF.userData.box; if (b) V3.sub({ x: 0, y: b.min.y + (b.max.y - b.min.y) * 0.42, z: b.min.z }); near = V3.length();   // 頭的座標：臉朝 -Z
      const ya = Math.atan2(V3.x, -V3.z), pi = Math.atan2(V3.y, Math.hypot(V3.x, V3.z)), w = 1 - S(1.5, 2.3, Math.abs(ya)); tx = Math.max(-1, Math.min(1, ya / 0.7)) * EYE.x * w; ty = Math.max(-1, Math.min(1, pi / 0.6)) * (pi > 0 ? EYE.up : EYE.down) * w; }
    const k = 1 - Math.exp(-dt * 16), g = E.gz.value; g.x += (tx - g.x) * k; g.y += (ty - g.y) * k;
    if (!E.next) E.next = now + 600 + rnd() * 3500;
    let bl = 0; const t = now - E.next; if (t > 0) { if (t < 75) { if (near < 1.3 && t < 30) { E.next = now + 350; } else bl = S(0, 75, t); } else if (t < 110) bl = 1; else if (t < 230) bl = 1 - S(110, 230, t); else E.next = now + (rnd() < 0.12 ? 160 : 2200 + rnd() * 3800); }   // 球快到手上不眨
    E.bk.value = Math.max(bl, 0.16 * Math.max(0, -g.y / EYE.down));
  }
}

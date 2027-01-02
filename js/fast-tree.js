// 12-24 使用者「手機遊玩 FPS 平均穩定在 50～55、不會發燙、畫面不變差」：一個人物約 57 根骨頭＋頭髮、衣服、公仔骨架，
//   擺姿勢的過程一張畫面會叫好幾次「整個人的位置重算」，three.js 每次都從頭全部再乘一遍（量過：12 個人一張約 9 千次，九成跟上一次一模一樣）。
//   這裡把一個人物的零件排成一條清單、記住上次的值：自己沒動、上一節也沒動的就跳過；上一節只有平移的只重算位置。
//   算式跟 three.js 完全相同 → 結果逐位元一樣（tests/verify-fast-tree.cjs 拿內建的比）。
//   12-25 再省：擺姿勢擺到一半只需要主要骨頭的位置，手指、頭髮、衣服、帽子要畫的時候再算一次就好（treeLite／liteTop）；沒算到的記在 D，下一次整個算時一定補上。
//   27-01-02 再省約兩成五：零件種類多，瀏覽器每次翻零件本人的欄位很慢 → 改看自己記的清單（掛在誰底下看上一節的清單；換掉整個矩陣、換算法、要不要自動算，一張整個算的那次才看）；自己的矩陣直接寫數字，算式跟內建一樣。
//   別的程式中途直接改過某根骨頭（自己算過矩陣、改完又改回來）也看得出來：連同上次的結果一起比，不一樣就重算。
import { Euler, Object3D, SkinnedMesh } from 'three';
const UM = Object3D.prototype.updateMatrix, UW = Object3D.prototype.updateMatrixWorld, SW = SkinnedMesh.prototype.updateMatrixWorld, S = 26;

function build(top) {
  const N = [], P = [], K = [], kind = [], M = [], late = [], A = [];   // A＝每個零件的位置、方向、矩陣先記好，不用每次從零件身上找（12-28 再省約兩成）
  const add = (o, p, main) => {
    const i = N.length, k = i === 0 ? (o.isSkinnedMesh ? 1 : 0) : o.updateMatrixWorld === UW ? 0 : o.updateMatrixWorld === SW ? 1 : 2;   // 2＝自己有另一套算法的（別的清單、鏡頭…）：照它自己的
    main = main && k !== 2 && !o._treeLate && (i === 0 || !((o.isMesh || o.isSprite) && !o.children.length));   // main＝擺姿勢途中就要算的（上一節不是，底下就都不是）
    N.push(o); P.push(p); kind.push(k); A.push({ p: o.position, q: o.quaternion, s: o.scale, c: o.children, w: o.matrixWorld, e: o.matrixWorld.elements }); K.push(k === 2 ? -1 : o.children.length); if (main) M.push(i); late.push(!main);
    if (k !== 2) for (const c of o.children) add(c, i, main);
  };
  add(top, -1, true);
  N.forEach((o, i) => { const a = A[i]; a.o = o; a.k = kind[i]; a.n = K[i]; a.u = P[i]; a.l = late[i]; a.x = o.matrix; a.m = o.matrix.elements; a.up = i ? A[P[i]].e : null; a.pc = i ? A[P[i]].c : null; a.ix = i ? a.pc.indexOf(o) : 0; a.au = o.matrixAutoUpdate; a.um = o.updateMatrix === UM; });
  return { N, P, K, A, kind, M, late, D: new Uint8Array(N.length), all: new Uint8Array(N.length), C: new Float64Array(N.length * S).fill(NaN), lv: new Uint8Array(N.length) };
}
function bareOf(T) {
  const { N, P, kind } = T, has = new Uint8Array(N.length), out = [];
  for (let i = N.length - 1; i >= 0; i--) { const o = N[i]; if (kind[i] === 2 || !(o.isBone || o.type === 'Group' || o.type === 'Object3D') || o.isLight) has[i] = 1; if (has[i] && i) has[P[i]] = 1; }   // 不認得的都當成要畫（藏著的網格也算，隨時可能打開）
  for (let i = 1; i < N.length; i++) if (!has[i] && has[P[i]]) out.push(N[i]);
  return out;
}
// 跟內建一樣的矩陣相乘；人物零件的最後一列固定是 0,0,0,1，那些乘法不用做（12-28：64 次乘法 → 36 次，結果逐位元一樣）
function mulTo(w, p, m) {
  const a = p[0], b = p[1], c = p[2], d = p[4], e = p[5], f = p[6], g = p[8], h = p[9], k = p[10]; let x = m[0], y = m[1], z = m[2];
  w[0] = a * x + d * y + g * z; w[1] = b * x + e * y + h * z; w[2] = c * x + f * y + k * z; x = m[4]; y = m[5]; z = m[6];
  w[4] = a * x + d * y + g * z; w[5] = b * x + e * y + h * z; w[6] = c * x + f * y + k * z; x = m[8]; y = m[9]; z = m[10];
  w[8] = a * x + d * y + g * z; w[9] = b * x + e * y + h * z; w[10] = c * x + f * y + k * z; x = m[12]; y = m[13]; z = m[14];
  w[12] = a * x + d * y + g * z + p[12]; w[13] = b * x + e * y + h * z + p[13]; w[14] = c * x + f * y + k * z + p[14]; w[3] = w[7] = w[11] = 0; w[15] = 1;
}
// 跟內建一樣的矩陣相乘，只算位置那一欄（旋轉、縮放沒變時）
function moveOnly(w, p, m) {
  const x = m[12], y = m[13], z = m[14];
  w[12] = p[0] * x + p[4] * y + p[8] * z + p[12]; w[13] = p[1] * x + p[5] * y + p[9] * z + p[13]; w[14] = p[2] * x + p[6] * y + p[10] * z + p[14];
}
function run(T, lite) {   // lite＝只算主要的（M）；回傳 false＝有人加了或拿掉零件，清單要重做
  const { N, A, M, D, all, C, lv } = T;
  for (let j = 0, n = lite ? M.length : N.length; j < n; j++) {
    const i = lite ? M[j] : j, a = A[i], o = a.o, kd = a.k, pi = a.u; if (i && a.pc[a.ix] !== o) return false;   // 有沒有被拿掉、換地方掛：看上一節的清單（每一節的數量下面也會看）
    if (kd === 2) { if (o.updateMatrixWorld === UW || o.updateMatrixWorld === SW) return false; o.updateMatrixWorld(true); continue; }
    if (a.c.length !== a.n) return false;
    if (!lite) { if (o.matrixWorld !== a.w || o.matrix !== a.x || (i && o.updateMatrixWorld !== (kd ? SW : UW))) return false; a.au = o.matrixAutoUpdate; a.um = o.updateMatrix === UM; }   // 換掉整個矩陣、換算法：很少見，一張看一次就好
    const c = i * S, w = a.e, m = a.m, auto = a.au; let go = i ? (a.l ? all : lv)[pi] : 2, fresh = false, move = false, own = auto === false;   // go：0 不用算、1 只算位置、2 全部；fresh＝自己的矩陣這次已經重做
    if (auto === false) go = 2;
    else if (!a.um) { o.updateMatrix(); go = 2; fresh = own = true; }
    else {
      const p = a.p, q = a.q, s = a.s, x = q._x, y = q._y, z = q._z, r = q._w, px = p.x, py = p.y, pz = p.z;
      if (x !== C[c + 3] || y !== C[c + 4] || z !== C[c + 5] || r !== C[c + 6] || s.x !== C[c + 7] || s.y !== C[c + 8] || s.z !== C[c + 9]) {
        const sx = s.x, sy = s.y, sz = s.z; C[c] = px; C[c + 1] = py; C[c + 2] = pz; C[c + 3] = x; C[c + 4] = y; C[c + 5] = z; C[c + 6] = r; C[c + 7] = sx; C[c + 8] = sy; C[c + 9] = sz; go = 2; fresh = true;
        const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = r * x2, wy = r * y2, wz = r * z2;   // 跟內建 compose 一樣的算式
        m[0] = (1 - (yy + zz)) * sx; m[1] = (xy + wz) * sx; m[2] = (xz - wy) * sx; m[3] = 0; m[4] = (xy - wz) * sy; m[5] = (1 - (xx + zz)) * sy; m[6] = (yz + wx) * sy; m[7] = 0;
        m[8] = (xz + wy) * sz; m[9] = (yz - wx) * sz; m[10] = (1 - (xx + yy)) * sz; m[11] = 0; m[12] = px; m[13] = py; m[14] = pz; m[15] = 1;
      } else if (px !== C[c] || py !== C[c + 1] || pz !== C[c + 2]) { C[c] = px; C[c + 1] = py; C[c + 2] = pz; if (go < 1) go = 1; move = true; }
    }
    if (auto && !fresh) {   // 中途被別人改過（連自己的矩陣一起重來）
      if (w[0] !== C[c + 10] || w[1] !== C[c + 11] || w[2] !== C[c + 12] || w[4] !== C[c + 13] || w[5] !== C[c + 14] || w[6] !== C[c + 15] || w[12] !== C[c + 16] || w[13] !== C[c + 17] || w[14] !== C[c + 18]) { o.updateMatrix(); go = 2; own = true; }
      else if (move) { o.updateMatrix(); own = true; }
    }
    let l = 0;
    if (go) {
      const up = i ? a.up : o.parent && o.parent.matrixWorld.elements;
      if (go === 1) moveOnly(w, up, m); else if (up) mulTo(w, up, m); else o.matrixWorld.copy(o.matrix);
      if (own) o.matrixWorldNeedsUpdate = false;   // 只有叫過內建 updateMatrix 的才會被它設成 true
      if (w[0] !== C[c + 10] || w[1] !== C[c + 11] || w[2] !== C[c + 12] || w[4] !== C[c + 13] || w[5] !== C[c + 14] || w[6] !== C[c + 15]) { C[c + 10] = w[0]; C[c + 11] = w[1]; C[c + 12] = w[2]; C[c + 13] = w[4]; C[c + 14] = w[5]; C[c + 15] = w[6]; l = 2; }
      if (w[12] !== C[c + 16] || w[13] !== C[c + 17] || w[14] !== C[c + 18]) { C[c + 16] = w[12]; C[c + 17] = w[13]; C[c + 18] = w[14]; if (!l) l = 1; }
    }
    lv[i] = l; if (lite) { if (l > D[i]) D[i] = l; } else { all[i] = l > D[i] ? l : D[i]; D[i] = 0; }   // 只算主要的時候動過多少先記在 D，整個算的時候底下沒算到的零件照它補算
    if (kd === 1) {   // 有骨架的網格：跟內建一樣，另外要一份反矩陣
      const b = o.bindMatrixInverse.elements, d = c + 19;
      if (l || o.bindMode !== 'attached' || b[0] !== C[d] || b[1] !== C[d + 1] || b[2] !== C[d + 2] || b[5] !== C[d + 3] || b[12] !== C[d + 4] || b[13] !== C[d + 5] || b[14] !== C[d + 6]) {
        if (o.bindMode === 'attached') o.bindMatrixInverse.copy(o.matrixWorld).invert(); else if (o.bindMode === 'detached') o.bindMatrixInverse.copy(o.bindMatrix).invert();
        C[d] = b[0]; C[d + 1] = b[1]; C[d + 2] = b[2]; C[d + 3] = b[5]; C[d + 4] = b[12]; C[d + 5] = b[13]; C[d + 6] = b[14];
      }
    }
  }
  return true;
}
// 這個零件（跟底下全部）之後的 updateMatrixWorld 改用上面的算法
export function fastTree(top) {
  let T = null;
  const go = (lite) => { for (let k = 0; k < 4; k++) { if (!T) T = build(top); if (run(T, lite)) return; T = null; } UW.call(top, true); };
  top.updateMatrixWorld = function () { go(top === LITE); };
  // 這個人底下整串都沒有東西要畫的零件（多半是骨頭），只列每一串最上面那個：畫圖那一下先藏起來，three.js 就不用一根一根走過去（12-25）。零件有增減清單會重列
  top.treeBare = function () { if (!T) go(false); return T.bare ||= bareOf(T); };
  top.treeLite = function () { go(true); };   // 只算主要的骨頭（不含手指、最末端的衣服頭髮網格、自己有清單的真人骨架）
  return top;
}
let LITE = null;
export function liteTop(top) { LITE = top; }   // 擺這個人的姿勢期間，它的 updateMatrixWorld 都只算主要的；擺完設回 null，畫之前 three.js 會整個算一次
// 骨頭每次轉動，three.js 都會馬上換算一份角度（rotation，要算反三角函數），一張畫面上千次，平常沒有人看。
//   改成有人來讀的時候才換算：讀到的一定是最新的、直接改角度也照樣有用 → 之後人物動作不管用 quaternion 還是 rotation 寫都對
//   12-28 換的是角度那個物件本身，骨頭上的 rotation 還是普通欄位：以前把 rotation 改成「讀的時候才算」的欄位，瀏覽器會把整根骨頭改用慢的方式存，
//   之後讀它的位置、方向、上一節全部變慢（場上 1368 根都是）。tests/verify-fast-tree.cjs 會檢查骨頭還是快的
class LazyEuler extends Euler {
  get _x() { if (this._late) this._now(); return this._a; } set _x(v) { if (this._late) this._now(); this._a = v; }
  get _y() { if (this._late) this._now(); return this._b; } set _y(v) { if (this._late) this._now(); this._b = v; }
  get _z() { if (this._late) this._now(); return this._c; } set _z(v) { if (this._late) this._now(); this._c = v; }
  _now() { this._late = false; this.setFromQuaternion(this._q, undefined, false); }
  clone() { return new Euler(this._x, this._y, this._z, this._order); }
}
export function lazyRotation(o) {
  const q = o.quaternion, e = new LazyEuler(0, 0, 0, o.rotation.order); e._q = q; e._late = true;
  e._onChange(() => { e._late = false; q.setFromEuler(e, false); }); q._onChange(() => { e._late = true; });
  Object.defineProperty(o, 'rotation', { configurable: true, enumerable: true, value: e });
  return o;
}

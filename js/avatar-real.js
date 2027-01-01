// 新角色（寫實身體＋VRoid 日系 Q 版頭）：給遊戲用的版本。測試頁 avatar-real.html 是開發用（捏臉、動作預覽），這裡只放遊戲需要的部分。
// 做法：遊戲原本的公仔骨架（avDrive／avTouch／撲救貼地…）照舊在算，只是看不見；新角色每一格「跟著」那副骨架擺姿勢（driveReal）：
//   每根骨頭轉到跟公仔對應關節一樣的方向（校正過兩邊的站姿差），髖的位置照比例放大，貼地另外算；碰球時手用 IK 對準公仔手的位置（手碰到球）。
// 面向 +z；公仔 arms[0]／legs[0] 是右手右腳。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { REAL_HEADS, REAL_FACES, REAL_HAIRS, REAL_EYES, REAL_BROWS, headRef, realRenderLook } from './real-look.js';
import { VROID_MORPHS } from './vroid-morphs.js';
import { loadGlb } from './glb-fetch.js';
import { fastTree, lazyRotation, liteTop } from './fast-tree.js';
import { loadMocap, mocapStep, loadAct, actStep, headLook } from './avatar-mocap.js';
let readyStep = null, powerStep = null;   // 12-29 樣板一球：開關開著才下載（js/avatar-ready.js）
import { buildTail } from './hair-tail.js';
import { paintShoe, paintShoeSoon, shoeDone } from './shoe-look.js';
import { hairSwayInit, hairSwayStep, hairWarm } from './hair-sway.js';
import { faceMark } from './face-mark.js';
import { hairDye } from './hair-dye.js';
import { makeToyAvatar, kitOf, KITS, OPTIONS as TOY_OPTIONS, TOY_KNEE_TO_REAL } from './avatar-toy.js';
import { CUT_TOP, jerseyColors, drawJerseyTorso, ensureJerseyFonts, jerseyFontsReady } from './jersey.js';
import { drapeJersey, flatV, WAIST } from './jersey-drape.js';
import { moveUniforms, MOVE_U, MOVE_HEAD, MOVE_GLSL, limbSway, legRoom, hemAmt, clothMove } from './cloth-move.js';
import { neckIn, foldSoft, drawKitShorts, shortsCloth, shortsNo, gearUniforms, GEAR_HEAD, GEAR_COLOR, GEAR_NORMAL, looseTop, looseHem, settleRest, coverHips, looseShorts, clothAttrs, clothUniforms, setKitUniforms, drawKit, CLOTH_HEAD, CLOTH_COLOR, CLOTH_NORMAL } from './jersey-cloth.js';
import { mergeUnder, addLong, buildCuts, TRIM_W, remapSkin } from './jersey-cuts.js';
import { farMerge, mergedMat, faceMerge, faceMat } from './far-merge.js';
import { HIDE, hideCloth, headHide, farAttrs, farSlim } from './far-hide.js';
import { EYE_ON, lidMorph, eyeMat, eyeTick } from './eye-life.js';
import { FORM_ON, skinForm, formGlsl } from './skin-form.js';
import { CONTACT_ON, contactClose } from './avatar-contact.js';
import { MORE, chestOnHand, towelOff } from './avatar-emotes.js';
import { RAMP, SHADE_HEAD, shadeGlsl, shadeUniforms, kindOf, olMat, olShader, olSee, OL_CULL } from './look-shade.js';
import './skin-sphere.js';   // 12-26 人物第一次畫不再把每個點都算一遍
import { drawLimitedTee, teeBase, ensureTee, teeReady } from './jersey-limited.js';

const asset = (p) => new URL('../' + p, import.meta.url).href;
const TARGET_H = { m: 1.88, f: 1.74 };   // 使用者 2026-12-01：男女身高可以不一樣；打點、攔網判定一樣
const REACH_STD = 2.33;   // 判定的手（站著 2.37 m）對應的模型舉手高度＝男生；手比較短的模型跳起來時多升一點，手才碰得到球
const Q_HEAD = 1.1;   // 頭稍大（跟測試頁預設一樣）
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { REAL_HEADS };

// ---------- 上色 ----------
const TOON_RAMP = RAMP;   // 亮暗的坡度（look-shade.js，人和球共用）
const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: TOON_RAMP, ...o });
const OUTLINE = new Map();
function outlineMat(w, skinned, back) {
  const key = w + '|' + skinned + '|' + back; if (OUTLINE.has(key)) return OUTLINE.get(key);
  const m = olMat(new THREE.MeshBasicMaterial({ color: 0x2A1E1C, side: THREE.BackSide }));
  m.onBeforeCompile = sh => olShader(sh, w, skinned ? 'objectNormal' : 'normal', back);   // 粗細用參數傳（12-12 開局卡頓）：以前每種粗細各編譯一個著色程式
  m.customProgramCacheKey = () => 'ol' + skinned;
  OUTLINE.set(key, m); return m;
}
function makeOutline(o, w, mat) {
  const m = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, mat || outlineMat(w, true)) : new THREE.Mesh(o.geometry, mat || outlineMat(w, false, o.userData.hair ? 0.03 : undefined));
  if (o.isSkinnedMesh) m.bind(o.skeleton, o.bindMatrix);
  m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
  m.frustumCulled = false; m.renderOrder = -1; m.onBeforeRender = olSee; o.parent.add(m); m.userData.of = o; OL_ALL.add(m); OL_OF.set(o, m);   // -1＝半透明的東西（網子、光圈）之前先畫
  return m;
}
// 12-16 效能（使用者「更即時更順暢」）：描邊是把整個身體、頭髮、球衣再畫一次（每個人的畫圖量變兩倍）。
//   實測 2560×1440：3.3 公尺的人描邊佔 3774 個像素，5.7 公尺以外 0 個像素 → 照畫面高度和視角算，描邊比一個像素還細的人就不畫
//   （門檻用 260 ＝實測「看不到」那一點以下，留餘裕）；本來就藏起來的（例如沒穿鞋）照舊藏
const OL_ALL = new Set(), OL_OF = new WeakMap(), OL_P = new THREE.Vector3(); let olN = 0;
// 12-17 使用者「手機更不燙、像電腦一樣順暢」：人物的零件都關了自動略過（動作會把身體帶離原本的範圍，three.js 算的範圍不準），
//   所以畫面外（鏡頭後面、兩側）的人每張照樣整個算骨架、畫一遍 → 畫之前整個人（腳下往上 1 m 為中心、半徑 3 m，撲救、跳扣都包得住）不在畫面裡就這一張不畫，畫完馬上放回。
//   只在沒有即時陰影時用（手機、平板）：電腦畫面外的人影子還會照進畫面
const RC_ALL = new Map(), RC_HID = [], RC_S = new THREE.Sphere(), RC_F = new THREE.Frustum(), RC_M = new THREE.Matrix4(), RC_ARG = []; let rcN = 0;
// 12-17 使用者「不影響遊玩、玩家沒感覺的拿掉或降低」：每個人臉上的眼白、眼珠、眼睛反光、睫毛線各自一次畫圖指令（12 人 × 5 個）→
//   遠到這些小東西（約 2 公分）在手機畫面上不到 1 個像素時，這一張先不畫（本來就看不到），畫完馬上放回；臉皮、眉毛、頭髮照畫
const FACE_TINY = new Set(['white', 'iris', 'hl', 'line']), RC_FACE = new WeakMap();
function faceBits(r) {
  let c = RC_FACE.get(r); if (c && rcN - c.n < 300) return c.list;
  const list = []; r.traverse((o) => { if (o.isMesh && FACE_TINY.has(o.userData.kind)) list.push(o); });
  RC_FACE.set(r, { n: rcN, list }); return list;
}
export function realCull(cam, h = 0, lodOk = false, ball = null, zoom = 0) {   // zoom＞0＝精華（12-28）：最靠近鏡頭的和球旁邊的人用完整版，其他照比賽中的簡化；數字＝把距離換算成比賽中的視角，鏡頭拉近時小於 1
  RC_HID.length = 0; if (!cam) return; const EYE_C = EYE_ON() ? [] : null; RC_ARG[0] = cam; RC_ARG[1] = h; RC_ARG[2] = lodOk; RC_ARG[3] = ball; RC_ARG[4] = zoom;
  const fd = h > 0 ? 0.02 * h / (2 * Math.tan((cam.fov || 60) * Math.PI / 360)) : Infinity;   // 超過這個距離，2 公分不到 1 個像素
  const cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14];
  if (++rcN % 600 === 0) for (const [r, at] of RC_ALL) { let t = r; while (t.parent) t = t.parent; if (!t.isScene && (at < 0 || rcN - at > 3000)) RC_ALL.delete(r); }
  cam.updateMatrixWorld(); RC_M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); RC_F.setFromProjectionMatrix(RC_M);
  for (const [r, at] of RC_ALL) {
    if (!r.visible || !r.parent) continue;
    if (r.parent.userData.warm) continue;   /* 12-19 開局卡頓：預先準備的人藏在地板下「真的畫幾格」（模型才會送進顯示卡），不能當畫面外的人省掉 */
    if (at >= 0) RC_ALL.set(r, -1);   // 上場過（之後被拿掉就可以清掉）
    const e = r.matrixWorld.elements; RC_S.center.set(e[12], e[13] + 1, e[14]); RC_S.radius = 3;
    if (!RC_F.intersectsSphere(RC_S)) { r.visible = false; RC_HID.push(r); continue; }
    const d = Math.hypot(e[12] - cx, e[13] + 1.6 - cy, e[14] - cz);
    for (const t of [r, r.parent]) if (t.treeBare) for (const o of t.treeBare()) if (o.visible) { o.visible = false; RC_HID.push(o); }   // 12-25 省計算：沒東西要畫的骨頭（一個人約 80 根）畫圖時不用走，畫完一起放回
    if (EYE_C) { const R = LOD_R.get(r); if (R) EYE_C.push({ R, d }); }
    if (d > fd) for (const m of faceBits(r)) if (m.visible) { m.visible = false; RC_HID.push(m); }
    if (LOD.mode && LOD.lib && lodOk) lodApply(r, zoom ? d * zoom : d, !!ball && Math.hypot(e[12] - ball.x, e[14] - ball.z) < 2.5, zoom > 0);
  }
  if (EYE_C) eyeTick(EYE_C, ball);
  if (LOD.mode && lodOk) lodStep();
}
export function realUncull() { for (const r of RC_HID) r.visible = true; RC_HID.length = 0; for (let i = 0; i < MG.swap.length; i += 3) { MG.swap[i].geometry = MG.swap[i + 1]; MG.swap[i].material = MG.swap[i + 2]; } MG.swap.length = 0; for (let i = LOD.swap.length - 2; i >= 0; i -= 2) LOD.swap[i].geometry = LOD.swap[i + 1]; LOD.swap.length = 0; }
// 12-17 使用者「做三段」（簡化 關／遠處／全部）：手機上人物的身體、球衣、褲子、鞋、頭髮點數太多（一個人約 3 萬點、12 個人），顯示卡吃不消 →
//   用 meshoptimizer 把三角形合併成比較少的一份（只換三角形清單，點的順序、骨架、貼圖、布料都共用原本的，動作完全一樣）。
//   遠處（11 m 以外）用「少」那份（約剩 3 成），選「全部」時近處的人和自己也用「微」那份（約剩 6 成5）；
//   只在畫 3D 那一下換上去、畫完馬上換回完整版（重播、分享圖、大廳、捏臉都還是完整版）。只在手機／平板（realCull 那條路），電腦不動。
//   12-24 使用者選「先上測試站」：第四段「更少」＝5.5 m 外就用「少」、11.5 m 外用「更少」（約剩 1 成2）；球旁邊 2.5 m 內的人照「全部」那樣畫，碰球那一下不會換模型
//   減面工具（約 33 KB）第一次開「遠處／全部」才下載；每格最多算一份，算好之前照用完整版
const LOD = { mode: 0, lib: null, loading: false, swap: [], cache: new WeakMap(), queue: [], lv: new WeakMap() };
export function setRealLod(mode) {
  LOD.mode = mode | 0; if (!LOD.mode || LOD.lib || LOD.loading) return;
  LOD.loading = true;
  import('./vendor/meshoptimizer-0.22/meshopt_simplifier.module.js').then(async (m) => { if (!m.MeshoptSimplifier.supported) return; await m.MeshoptSimplifier.ready; LOD.lib = m.MeshoptSimplifier; })
    .catch((e) => console.warn('[簡化]', e)).finally(() => { LOD.loading = false; });
}
export function realLodMode() { return LOD.mode; }
function lodParts(r) {
  let c = LOD.cache.get(r); if (c && rcN - c.n < 300) return c.list;
  const list = []; r.traverse((o) => { const g = o.geometry; if (o.isMesh && !o.userData.of && !o.userData.kind && g && g.index && !g.groups.length && g.attributes.position && g.attributes.position.count > 1000 && g.index.count > 3000) list.push(o); });
  LOD.cache.set(r, { n: rcN, list }); return list;
}
// 同一份模型（同一個三角形清單）只算一次：{ ix 原本的清單, ver, g: [, 微, 少] }
const LOD_GEO = new WeakMap();
function lodGeo(geo, lv, o = null) {
  const c = LOD_GEO.get(geo);
  if (c && c.ix === geo.index && c.ver === geo.index.version && (lv < 3 || c.g.length > 3)) return (HIDE.on || !c.o ? c.g : c.o)[lv] || null;
  if (!LOD.queue.some((q) => q.geo === geo)) LOD.queue.push({ geo, o, lv: 1 }); return null;
}
function lodPos(attr) {
  if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute && attr.itemSize === 3 && !attr.normalized) return attr.array;
  const a = new Float32Array(attr.count * 3); for (let i = 0; i < attr.count; i++) { a[i * 3] = attr.getX(i); a[i * 3 + 1] = attr.getY(i); a[i * 3 + 2] = attr.getZ(i); } return a;
}
const lodSame = (geo, out) => {
  const ng = new THREE.BufferGeometry();
  for (const k in geo.attributes) ng.setAttribute(k, geo.attributes[k]);   // 共用原本的點：布料、頭髮甩動改到的位置也會跟著
  for (const k in geo.morphAttributes) ng.morphAttributes[k] = geo.morphAttributes[k]; ng.morphTargetsRelative = geo.morphTargetsRelative;
  ng.setIndex(new THREE.BufferAttribute(out, 1)); ng.boundingSphere = geo.boundingSphere; ng.boundingBox = geo.boundingBox; ng.userData = geo.userData; return ng;
};
// 一次只做一級（一級就要好幾毫秒，慢手機一張畫面做完三級會停一下）；還沒做的那級是 undefined，做不了的是 null
function lodBuild({ geo, o, lv }) {
  const S = LOD.lib, ix = geo.index, src = new Uint32Array(ix.count), m3 = LOD.mode === 3;
  for (let i = 0; i < ix.count; i++) src[i] = ix.getX(i);
  const plain = (keep, err) => { const [out] = S.simplify(src, lodPos(geo.attributes.position), 3, Math.floor(src.length * keep / 3) * 3, err, ['LockBorder', 'Sparse']); return out.length < src.length * 0.9 ? lodSame(geo, out) : null; };   // 省不到 1 成就不用（照用原本的）
  let c = LOD_GEO.get(geo);
  if (lv === 1) {
    if (c) for (const x of new Set([...c.g, ...(c.o || [])])) x?.dispose();
    c = { ix, ver: ix.version, g: [null, plain(0.65, 0.004), undefined, ...(m3 ? [undefined] : [])], o: null }; LOD_GEO.set(geo, c);
    if (!HIDE.on || HIDE.test) { const q = [null, c.g[1], plain(0.3, 0.02)]; if (m3) q.push(plain(0.12, 0.05) || q[2]); if (HIDE.test) c.o = q; else { c.g = q; return; } }   // 舊的做法（量測時比較用）
    LOD.queue.push({ geo, o, lv: 2 }); return;
  }
  if (c.ix !== ix || c.ver !== ix.version) return;
  c.f ||= farAttrs(S, geo, o, src); const [out] = farSlim(S, c.f, lv === 2 ? hideCloth(geo, src) : c.f.ix, lv === 2 ? HIDE.e2 : HIDE.e3); c.f.ix = out;
  c.g[lv] = out.length < src.length * 0.9 ? lodSame(geo, out) : null;
  if (lv === 2 && c.g.length > 3) LOD.queue.push({ geo, o, lv: 3 }); else delete c.f;
}
function lodStep() {
  if (!LOD.lib || !LOD.queue.length) return;
  const t0 = performance.now();
  while (LOD.queue.length && performance.now() - t0 < 6) { const q = LOD.queue.shift(), geo = q.geo, t1 = performance.now(); try { if (geo.index) lodBuild(q); } catch (e) { LOD_GEO.set(geo, { ix: geo.index, ver: geo.index?.version, g: [null, null, null, null] }); console.warn('[簡化]', e); } if (HIDE.test) (HIDE.log ||= []).push([q.o?.name || (q.o?.userData.hair ? '髮' : '?'), q.lv, +(performance.now() - t1).toFixed(1)]); }
}
// realCull 裡、確定這個人在畫面內以後呼叫：d＝離鏡頭幾公尺
const LOD_R = new WeakMap(), MG = { on: true, face: true, swap: [], n: 0, nb: 7 }; MG.again = (on, lod = RC_ARG[2]) => { MG.on = on; realUncull(); realCull(RC_ARG[0], RC_ARG[1], lod, RC_ARG[3], RC_ARG[4]); }; setRealLod.merge = MG; MG.hide = HIDE;   // again＝檢查用：同一瞬間照開／關重來一次   // n＝總共併著畫了幾人次（量測用）
function lodReady(geo, lv, o) { const g = lodGeo(geo, lv, o); if (g) return g; const c = LOD_GEO.get(geo); return c && c.ix === geo.index && c.ver === geo.index.version && (lv < 3 || c.g.length > 3) && c.g[lv] !== undefined ? geo : null; }   // 簡化不了的照原本的；還沒算好＝null
const FAR_H = new WeakMap(), faceSlim = (o) => { const src = new Uint32Array(o.geometry.index.array), S = LOD.lib; return farSlim(S, farAttrs(S, o.geometry, o, src), src, 0.0025)[0]; };
function farHair(R) {   // 這個人的頭髮、臉皮網格（每 300 張重新認一次）
  let c = FAR_H.get(R); if (c && rcN - c.n < 300 && c.hair.every((o) => o.visible)) return c; const hair = [];
  for (const g of new Set([R.headF, R.headH])) if (g && g.visible) for (const o of g.children) if (o.isMesh && o.visible && o.userData.hair && !o.userData.of && o.geometry.index) hair.push(o);
  FAR_H.set(R, c = { n: rcN, hair, skin: R.headF.children.find((o) => o.isMesh && o.visible && o.userData.kind === 'skin' && !o.userData.of && o.geometry.index) || null }); return c;
}
function lodApply(r, d, nearBall, big = false) {   // big＝精華：最靠近鏡頭的、球旁邊的人用完整版，其他跟比賽中一樣
  const prev = LOD.lv.get(r) || 0, m3 = LOD.mode === 3, F0 = m3 && HIDE.on ? HIDE.far : 11.5, far = d > (prev === (m3 ? 3 : 2) ? F0 - 1 : F0);   // 10.5～11.5 m 之間維持原本那份，不會在邊界來回換
  const mid = m3 && d > (prev >= 2 ? 5 : 5.5);
  if (m3 && !big && nearBall && d > (prev >= 2 ? MG.nb - 0.5 : MG.nb + 0.5)) nearBall = false;   // 12-30 降溫：離鏡頭 7 公尺以上（6.5～7.5 維持原本那份，助跑時不來回換），球旁邊的人也跟同距離的其他人一樣畫；球飛過來不會換模型（以前球在哪、哪邊兩三個人就換成精細的）
  let lv = m3 && !nearBall ? (far ? 3 : mid ? 2 : 1) : far ? 2 : LOD.mode >= 2 ? 1 : 0; if (big && (nearBall || d < 2.5)) lv = 0; LOD.lv.set(r, lv); if (!lv) return;
  const P = lodParts(r), R = LOD_R.get(r), H = R && R.parts.Human, M = lv >= 2 && MG.on && H && farMerge(H, (o) => P.includes(o) ? lodReady(o.geometry, lv, o) : o.geometry, () => { const h = { material: mergedMat(TOON_RAMP), isMesh: true, isSkinnedMesh: true }; patchLit({ traverse: (f) => f(h) }, R.sandy); return h.material; }, rcN);   // 12-25 遠處的人身體、褲、鞋、護具併成一筆（far-merge.js）
  const FH = (lv >= 2 || HIDE.idle && m3) && HIDE.on && R && R.headH ? farHair(R) : null, hAt = (q, pre) => headHide(r, FH.hair, FH.skin, (o) => P.includes(o) ? lodReady(o.geometry, q, o) : o.geometry, rcN, pre), hm = lv >= 2 && FH ? hAt(lv) : null;   // 12-30 藏在別的髮片底下的頭髮、被頭髮蓋住的頭皮不畫（far-hide.js）
  if (FH && m3 && HIDE.idle && !FH.pre) FH.pre = [2, 3].every((q) => hAt(q, true));   // 有空時中、遠兩種距離都先算好，來回球中人跑遠跑近就不用算
  if (hm) for (const [m, g] of hm) if (g !== m.geometry) { LOD.swap.push(m, m.geometry); m.geometry = g; const o = OL_OF.get(m); if (o && o.visible) { LOD.swap.push(o, o.geometry); o.geometry = g; } }
  for (const m of P) if ((!M || !M.list.includes(m)) && !(hm && hm.has(m))) { const g = lodGeo(m.geometry, lv, m) || lodGeo(m.geometry, 1, m); if (g) { LOD.swap.push(m, m.geometry); m.geometry = g; const o = OL_OF.get(m); if (o && o.visible) { LOD.swap.push(o, o.geometry); o.geometry = g; } } }   // 黑邊跟著換：形狀不一樣會從身體裡冒出一點一點
  if (M) { for (const m of M.list) if (m !== H) { m.visible = false; RC_HID.push(m); } MG.swap.push(H, H.geometry, H.material); H.geometry = M.geo; H.material = M.mat; MG.n++; }
  const F = lv >= 2 && MG.on && MG.face && R && R.headF && R.headF.visible && faceMerge(R.headF, () => { const h = { material: faceMat(TOON_RAMP), isMesh: true }; patchLit({ traverse: (f) => f(h) }); return h.material; }, rcN, HIDE.on ? faceSlim : null);   // 12-28 遠處的臉 8 小片也併成一筆
  if (F) { const h = F.list[0]; for (const m of F.list) if (m !== h) { m.visible = false; RC_HID.push(m); } MG.swap.push(h, h.geometry, h.material); h.geometry = F.geo; h.material = F.mat; }
}

export function olCull(cam, h) {
  if (!cam || !(h > 0)) return;
  if (++olN % 600 === 0) for (const m of OL_ALL) { let r = m; while (r.parent) r = r.parent; if (!r.isScene) { m.visible = !!m.userData.of?.visible; OL_ALL.delete(m); } }   // 已經拿掉的人（還原成看得到，之後再放回場上也正常）（離開、換外觀）不再追蹤
  const lim = h / (OL_CULL * 2 * Math.tan((cam.fov || 60) * Math.PI / 360));   // 超過這個距離就看不到描邊
  const cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14];
  for (const m of OL_ALL) {
    const par = m.parent; if (!par) { OL_ALL.delete(m); continue; }
    const e = par.matrixWorld.elements; OL_P.set(e[12] - cx, e[13] - cy, e[14] - cz);
    m.visible = !!m.userData.of?.visible && (e[13] < -20 || OL_P.length() < lim);   // 12-29 地板下 50 公尺＝開賽前先畫一次：描邊也要真的畫到（以前太遠被省掉，開打後第一次看到描邊停 0.2～0.3 秒）
  }
}
// ---------- 分段做（12-12 使用者：剛開局都很卡、要打幾球才不卡） ----------
// 開賽一次出現十幾個人，每個人的臉、頭髮、貼圖都要算一次，擠在一起畫面就停。遊戲裡改成排隊：一格最多做 PACE.ms 毫秒，剩下的下一格再做。
//   大廳、縮圖不設（Infinity）＝照舊一次做完。prep＝人物要顯示之前先交給遊戲編譯、送貼圖（02-render-setup realPrep）
const PACE = { ms: Infinity, prep: null, q: [], on: false };
export function setRealPace(ms, prep) { PACE.ms = ms; if (prep) PACE.prep = prep; }
export function realBreath(one = false) {   // one＝送貼圖：處理器很快、顯示卡很慢（十幾張擠在一起會停 0.2 秒），一格只送一張
  if (PACE.ms === Infinity) return Promise.resolve();
  return new Promise((r) => { r.one = one; PACE.q.push(r); if (!PACE.on) { PACE.on = true; pacePump(); } });
}
async function pacePump() {
  while (PACE.q.length) {
    await new Promise((r) => { const t = setTimeout(r, 80); requestAnimationFrame(() => { clearTimeout(t); r(); }); });   // 分頁在背景時沒有畫面更新，用計時器照樣做完
    const t0 = performance.now();
    for (let one = false; PACE.q.length && !one && performance.now() - t0 < PACE.ms;) { const r = PACE.q.shift(); one = r.one; r(); await null; await null; }
  }
  PACE.on = false;
}
// 貼圖變灰階細節（顏色交給材質），同一張貼圖只做一次
const GRAY = new Map();
function grayDetail(tex) {
  if (!tex || !tex.image) return null; if (GRAY.has(tex)) return GRAY.get(tex);
  const img = tex.image, w = img.width, h = img.height, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);   // 要讀回來算：畫布放一般記憶體，不用等顯示卡
  const d = g.getImageData(0, 0, w, h), p = d.data; let sum = 0, n = 0;
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 128) continue; sum += 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; n++; }
  const mean = sum / Math.max(n, 1);
  for (let i = 0; i < p.length; i += 4) { const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, 235 * l / mean)); }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  GRAY.set(tex, t); return t;
}
// 2026-12-10 錯誤紀錄：手機、平板常被瀏覽器收回 WebGL（顯示記憶體不足）→ 手機上每個人的球衣／球褲畫布減半（6v6 十二個人約省 30 MB，手機上字還是清楚）
const SMALL_GPU = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function canvasTex(w, h) {
  if (SMALL_GPU) { w >>= 1; h >>= 1; }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  return { c, g: c.getContext('2d'), t };
}
// 球隊球衣的設計（花紋、正面字、背面名字、號碼、字型）：跟設計器用同一套 drawJerseyTorso。
//   它的正面中心在 x＝W/2，新角色的正面在 u＝0.75 → 往右移 1/4 圈，超出去的接回左邊。字型還沒下載好就先畫，好了再重畫一次
function drawDesign(J, L) {
  const { g, c } = J, W = c.width, H = c.height, o = document.createElement('canvas'); o.width = W; o.height = H;
  drawJerseyTorso(o.getContext('2d'), W, H, L.design, L.no, { frontNumSize: 0.115, backNumSize: 0.17, backNumT: 0.585 });   // 新角色的球衣比較寬短，號碼縮小一點，才不會碰到上面的字、名字
  g.drawImage(o, W / 4, 0); g.drawImage(o, W / 4 - W, 0);
  J.t.needsUpdate = true;
}
// 畫球衣貼圖；回傳 Promise：字型都好了、最後一次畫完（拍縮圖要等它）
function paintJersey(R, L) {
  drawJersey(R.jer, L);
  if (L.tee != null) {   // 12-07 限量黑 T：不畫側邊線、袖子跟身體同色、領口深灰
    const b = teeBase(L.tee); R.jU.uSide.value = -1; R.jU.uSlv.value.set(b.sleeve || b.body); R.jU.uTrim.value.set(b.trim); setKitUniforms(R.jU, L);
    if (b.sleeve) { R.jU.uKit.value.y = 1; R.jU.uCuffC.value.set(b.trim); }   // 盃賽獎品：連肩袖，袖口跟領口同色
    if (teeReady(L.tee)) return Promise.resolve();
    return ensureTee(L.tee).then(() => { if (R.dead) return; drawJersey(R.jer, L); if (typeof window !== 'undefined' && window.wakeRender) window.wakeRender(300); });
  }
  R.jU.uSide.value = L.design ? -1 : 0.07;   // 有設計的球衣不畫固定的側邊線，免得蓋住花紋
  R.jU.uSlv.value.set(L.sleeve || L.jersey); setKitUniforms(R.jU, L);
  if (!L.design || jerseyFontsReady(L.design)) return Promise.resolve();
  return ensureJerseyFonts(L.design).then(() => { if (R.dead) return; drawJersey(R.jer, L); if (typeof window !== 'undefined' && window.wakeRender) window.wakeRender(300); });
}
function drawJersey(J, L) {
  if (L.tee != null) {   // 限量黑 T：正面中心在畫布 x＝W/2 → 跟 drawDesign 一樣往右移 1/4 圈
    const { g, c } = J, W = c.width, H = c.height, o = document.createElement('canvas'); o.width = W; o.height = H;
    drawLimitedTee(o.getContext('2d'), W, H, L.tee, L.no);
    g.drawImage(o, W / 4, 0); g.drawImage(o, W / 4 - W, 0); J.t.needsUpdate = true; return;
  }
  if (L.design) return drawDesign(J, L);
  const { g, c } = J, W = c.width, H = c.height;
  if (L.kit) { drawKit(g, W, H, L); J.t.needsUpdate = true; return; }
  g.fillStyle = L.jersey; g.fillRect(0, 0, W, H);
  g.fillStyle = L.num; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${H * 0.35}px "Arial Black",Impact,sans-serif`; g.fillText(String(L.no), W * 0.75, H * 0.38);
  g.font = `900 ${H * 0.4}px "Arial Black",Impact,sans-serif`; g.fillText(String(L.no), W * 0.25, H * 0.42);
  J.t.needsUpdate = true;
}
function drawShorts(S, L) {
  const { g, c } = S, W = c.width, H = c.height;
  if (L.kit) { drawKitShorts(g, W, H, L); S.t.needsUpdate = true; return; }
  g.fillStyle = L.shorts; g.fillRect(0, 0, W, H);
  g.fillStyle = L.trim; g.fillRect(0, 0, W, H * 0.06);
  for (const u of [0.5, 1.0, 0.0]) g.fillRect(u * W - W * 0.015, 0, W * 0.03, H);
  shortsCloth(g, W, H); if (numOn(L)) shortsNo(g, W, H, L.no, jerseyColors(L.design).ink);
  S.t.needsUpdate = true;
}
const SHORTS_NUM = false;   // 自己設計的球褲要不要照設計畫號碼（shortsNum，預設是開的，打開後很多人褲子會多號碼）：等使用者決定，要就改成 true
const numOn = (L) => SHORTS_NUM && !L.kit && !!L.design && L.design.shortsNum !== false;
// 縮小後輕微銳化（跟 tools/make-phone-textures.py 同樣力道）
function sharpen(x, W, H, k = 0.125) {
  const d = x.getImageData(0, 0, W, H), p = d.data, o = p.slice(), row = W * 4;
  for (let y = 1; y < H - 1; y++) for (let i = y * row + 4, e = y * row + row - 4; i < e; i++) { if ((i & 3) === 3) continue; p[i] = o[i] + k * (4 * o[i] - o[i - 4] - o[i + 4] - o[i - row] - o[i + row]); }
  x.putImageData(d, 0, 0);
}
// 球褲只看兩個顏色，同色的人共用一張（6 對 6 省掉十來張重複圖）
//   12-26 橘隊、白隊的球褲有號碼：同隊同號共用；電腦的號碼每場不一樣，留最近用過的 24 張，再多就先從顯示卡放掉（還有人穿會自己再送）
const SHORTS_TEX = new Map();
function shortsTex(L) {
  const key = L.shorts + '|' + L.trim + (L.kit ? '|' + L.kit + '|' + L.no : numOn(L) ? '|' + jerseyColors(L.design).ink + '|' + L.no : ''); let S = SHORTS_TEX.get(key);
  if (S) SHORTS_TEX.delete(key); else drawShorts(S = SMALL_GPU ? canvasTex(1024, 512) : canvasTex(512, 256), L);   // 手機不減半（車線、號碼、皺摺才看得清楚；同色的大家共用一張）
  SHORTS_TEX.set(key, S); if (SHORTS_TEX.size > 24) { const [k, o] = SHORTS_TEX.entries().next().value; o.t.dispose(); SHORTS_TEX.delete(k); }
  return S;
}
// 鞋子貼圖右下角是鞋子附的短襪 → 換成襪子顏色（sRGB 值寫進貼圖）；不穿襪子＝膚色（隱形襪）。同一種顏色共用一張
const SHOE_TEX = new Map();
// soon＝比賽中做人物：花紋要算一百萬個點（慢手機 0.5 秒），先穿基本款出來，背景分小段畫好再換上（12-29）
const shoeRest = () => (PACE.ms === Infinity ? tplRest() : realBreath());
function shoeTex(src, base, col, flat, style = 0, geo = null, soon = false) {
  const key = col + flat + '|' + style; if (SHOE_TEX.has(key)) return SHOE_TEX.get(key);
  if (soon && style && geo && !shoeDone(geo, style)) {
    const t = shoeCanvas(src, base, col, flat, 0, null); SHOE_TEX.set(key, t);
    paintShoeSoon(src, geo, style, shoeRest).then(() => { t.image = shoeCanvas(src, base, col, flat, style, geo).image; t.needsUpdate = true; globalThis.wakeRender?.(300); }).catch((e) => console.warn('[real] 球鞋花紋', e));
    return t;
  }
  const t = shoeCanvas(src, base, col, flat, style, geo); SHOE_TEX.set(key, t); return t;
}
// 拍照、大廳要用：先把這個人的球鞋花紋分段畫好，等一下做人物就不會停
export async function readyShoe(look, kitArg) {
  try { const L = realLookOf(look, kitArg), T = TPL[L.sx], style = (L.eq && L.eq.shoe) | 0, src = T?.parts.shoes.material.map?.image; if (style && src?.width && !BARE && !WINTER && !SHOE_TEX.has((L.sock ? L.sockC : L.skin) + !L.sock + '|' + style) && !shoeDone(T.parts.shoes.geometry, style)) { await paintShoeSoon(src, T.parts.shoes.geometry, style, shoeRest); await shoeRest(); } } catch (e) { /* 照以前做人物時再畫 */ }
}
function shoeCanvas(src, base, col, flat, style, geo) {
  const c = document.createElement('canvas'), half = SMALL_GPU ? 2 : 1; c.width = src.width / half; c.height = src.height / half; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height);
  if (style && geo) { const p = paintShoe(src, geo, style); if (p) x.drawImage(p, 0, 0, c.width, c.height); }   // 球鞋款式（js/shoe-look.js）
  const X0 = Math.floor(c.width * 0.76), Y0 = Math.floor(c.height * 0.845), d = x.getImageData(X0, Y0, c.width - X0, c.height - Y0), A = d.data;
  let mean = 0; for (let i = 0; i < A.length; i += 4) mean += A[i] + A[i + 1] + A[i + 2]; mean /= A.length / 4 * 3;
  const cc = new THREE.Color(col).getRGB({}, THREE.SRGBColorSpace);
  for (let i = 0; i < A.length; i += 4) { const k = flat ? 1 : (A[i] + A[i + 1] + A[i + 2]) / 3 / mean; A[i] = Math.min(255, cc.r * 255 * k); A[i + 1] = Math.min(255, cc.g * 255 * k); A[i + 2] = Math.min(255, cc.b * 255 * k); }
  x.putImageData(d, X0, Y0);
  if (SMALL_GPU) sharpen(x, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.flipY = base.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = base.wrapS; t.wrapT = base.wrapT;
  return t;
}

// 赤腳（沙灘地圖，2026-12-11 使用者：「不會穿鞋跟襪子吧」「先把腳修好」）：身體模型的腳被鞋子蓋住、匯出時刪掉了
//   → art/mpfb/build_real.py feet 另外匯出那雙腳（real_<性別>_feet.glb，有腳趾、邊界跟小腿共用同一圈點），只有沙灘才載入、接回身體、藏掉鞋子；
//   腳底比鞋底高 → 赤腳的人用另一份「腳骨頭離腳底多高」（bareT.footR），貼地才不會浮起來。載不到才用下面 footGeo（鞋子捏成腳的樣子）
let BARE = false, BARE_LOAD = null;
// 雪地冬裝（12-21 使用者看雪地截圖：「人的服裝不對 要設計新的」「鞋子應該要是雪靴 然後帶個聖誕帽」；
//   第二版：「不用特別做長褲」「長袖也不用特別做因為本來就有長袖了」「雪靴跟聖誕帽作的品質有點差」）
//   雪地上只換：雪靴（深色橡膠底＋皮革鞋身＋往上微微張開的靴筒＋蓬鬆毛毛靴口）、聖誕帽（一整片圓錐從帽緣尖上去再往後垂、蓬鬆白毛帽緣、毛球）；
//   球衣、褲子、袖型照自己的設定；被靴子蓋住的護踝不顯示、自己的帽子／頭帶／耳機換成聖誕帽；回到別的場地就換回原本的
let WINTER = false;
const BOOT_C = '#7A5236', BOOT_SOLE = '#2B2622', BOOT_FUR = '#F1EADF', SANTA_C = 0xC41E2B, SANTA_FUR = 0xF7F4EF;
export function setRealWinter(on) { WINTER = !!on; }

export function setRealBarefoot(on) {   // 角色模型在遊戲一開始就載好了，知道是沙灘才補抓腳
  BARE = !!on;
  if (BARE && !BARE_LOAD) BARE_LOAD = Promise.resolve(loading).then(() => Promise.all(['m', 'f'].map(async (s) => {
    const T = TPL[s]; if (!T || T.bareGeo) return;
    try { const fg = await loadGlb(asset(`assets/models/real_${s}_feet.glb?v=1`)); let fm = null; fg.scene.traverse(o => { if (o.isSkinnedMesh && !fm) fm = o; }); if (fm) addFeet(T, fm); }
    catch (e) { console.warn('[real] 赤腳模型載入失敗，用鞋子捏的腳', e); }
  })));
  return BARE_LOAD;
}
// 赤腳模型接到身體上（模板做一次，之後每個人物跟著複製）；跟小腿接起來那一圈的法線照身體的，光影才接得順
function addFeet(T, mesh) {
  const H = T.parts.Human; remapSkin(mesh.geometry, mesh.skeleton, H.skeleton);
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, HP = H.geometry.attributes.position, HN = H.geometry.attributes.normal;
  const key = (A, i) => `${Math.round(A.getX(i) * 2e4)},${Math.round(A.getY(i) * 2e4)},${Math.round(A.getZ(i) * 2e4)}`, m = new Map();
  for (let i = 0; i < HP.count; i++) m.set(key(HP, i), i);
  let seam = 0; for (let i = 0; i < P.count; i++) { const j = m.get(key(P, i)); if (j != null) { N.setXYZ(i, HN.getX(j), HN.getY(j), HN.getZ(j)); seam++; } }
  T.bareGeo = g; T.feetSeam = seam;
  // 腳底比鞋底高 d → 赤腳的人用另一份「腳骨頭離腳底多高」
  const o = new THREE.SkinnedMesh(g, H.material); o.position.copy(H.position); o.quaternion.copy(H.quaternion); o.scale.copy(H.scale); H.parent.add(o); o.bind(H.skeleton, H.bindMatrix); o.updateMatrixWorld(true);
  const d = new THREE.Box3().setFromObject(o).min.y - new THREE.Box3().setFromObject(T.parts.shoes).min.y; H.parent.remove(o);
  T.bareT = Object.create(T); T.bareT.footR = {}; for (const n in T.footR) T.bareT.footR[n] = T.footR[n] - d; T.bareD = d;
}
// 這個人換成赤腳：接上腳、藏鞋子（和鞋子的描邊）
function wearFeet(R) {
  const T = R.T.bareGeo ? R.T : null; if (!T || R.parts.feet) return false;
  const H = R.parts.Human, o = new THREE.SkinnedMesh(T.bareGeo, H.material); o.name = 'feet'; o.bindMode = H.bindMode;
  o.position.copy(H.position); o.quaternion.copy(H.quaternion); o.scale.copy(H.scale); H.parent.add(o); o.bind(R.skel, H.bindMatrix);
  o.castShadow = o.receiveShadow = true; o.frustumCulled = false; R.parts.feet = o;
  for (const c of H.parent.children) if (c === R.parts.shoes || c.userData.of === R.parts.shoes) c.visible = false;
  makeOutline(o, 0.0022); R.T0 = R.T; R.T = T.bareT; for (const m of R.socks || []) m.visible = false; return true;
}
// 已經在場上的人換赤腳／穿回鞋子（12-12 自訂房間房主換場地）：赤腳＝接上腳、藏鞋和襪；穿回＝拿掉腳、鞋和襪顯示回來
export function realSetBare(av, on) {
  const R = av && av.real; if (!R || R.dead) return;
  if (on) { if (!R.parts.feet && !wearFeet(R)) BARE_LOAD?.then(() => { if (!R.dead && BARE) wearFeet(R); }); return; }
  const f = R.parts.feet; if (!f) return;
  const par = f.parent; for (const c of [...par.children]) if (c === f || c.userData.of === f) par.remove(c);
  R.parts.feet = null; if (R.T0) { R.T = R.T0; R.T0 = null; }
  for (const c of par.children) if (c === R.parts.shoes || c.userData.of === R.parts.shoes) c.visible = true;
  for (const m of R.socks || []) m.visible = true;
}
// 雪靴靴口（12-22）：照小腿在靴筒上緣那一圈的形狀，做一圈橫切面是圓的毛邊（像甜甜圈套在靴口），表面用雜訊做出毛的凹凸；整圈跟著小腿骨頭動
function bootCuff(pos, n, bn, si, sw, top, span, side, legW) {
  const P = [], IX = [], SI = [], SW = [], GY = [], NA = 64, NB = 14, rt = span * 0.048, band = span * 0.03;
  for (const sd of ['l', 'r']) {
    const bone = bn.indexOf('calf_' + sd); let cx = 0, cz = 0, k = 0;
    // 量腿多粗要包含毛圈整個高度（往上小腿肚越來越粗：只量靴口那一圈的話，毛圈上半部會被腿穿出來）
    const ids = []; for (let i = 0; i < n; i++) { const dy = pos[i * 3 + 1] - top; if (side(i) === sd && legW(i) > 0.5 && dy > -band && dy < rt * 1.25 + band) { ids.push(i); cx += pos[i * 3]; cz += pos[i * 3 + 2]; k++; } }
    if (!k || bone < 0) continue; cx /= k; cz /= k;
    const NR = 24, rr = new Float64Array(NR), vi = new Int32Array(NR).fill(-1);   // 每個方向腿有多粗（取最外面），前後各平均一下；vi＝那個方向最外面的那一點
    for (const i of ids) { const a = Math.atan2(pos[i * 3 + 2] - cz, pos[i * 3] - cx), b = ((Math.round(a / (Math.PI * 2) * NR) % NR) + NR) % NR, d = Math.hypot(pos[i * 3] - cx, pos[i * 3 + 2] - cz); if (d > rr[b]) { rr[b] = d; vi[b] = i; } }
    for (let b = 0; b < NR; b++) if (!rr[b]) { const p = vi[(b + 1) % NR] >= 0 ? (b + 1) % NR : (b + NR - 1) % NR; rr[b] = Math.max(rr[(b + 1) % NR], rr[(b + NR - 1) % NR]); vi[b] = vi[p]; }
    const rs = [...rr].map((v, b) => (rr[(b + NR - 1) % NR] + 2 * v + rr[(b + 1) % NR]) / 4), R = (a) => { const f = ((a / (Math.PI * 2) * NR) % NR + NR) % NR, b = Math.floor(f), u = f - b; return rs[b] * (1 - u) + rs[(b + 1) % NR] * u; };
    const o = P.length / 3;
    for (let i = 0; i < NA; i++) {
      const a = i / NA * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rb = R(a) + span * 0.07 + rt * 0.5;   // 圓心在靴筒外面一點：內側壓進靴筒、外側鼓出來
      // 12-22 使用者「靴子有一邊破圖」：每一段照貼著的那塊皮膚一樣綁骨頭（皮膚會被小腿扭轉骨頭帶著轉，整圈只綁小腿的話會錯開）
      const vb = vi[((Math.round(a / (Math.PI * 2) * NR) % NR) + NR) % NR], sk = vb >= 0 ? [0, 1, 2, 3].map((k) => [si.getComponent(vb, k), sw.getComponent(vb, k)]) : [[bone, 1], [0, 0], [0, 0], [0, 0]];
      for (let j = 0; j < NB; j++) {
        const b = j / NB * Math.PI * 2, f = 1 + 0.16 * Math.sin(a * 23 + b * 3 + (sd === 'l' ? 1 : 4)) * Math.sin(a * 11 - b * 5) + 0.07 * Math.sin(a * 41 + b * 7);   // 毛的凹凸
        const r = rb + Math.cos(b) * rt * f, y = top + span * 0.01 + Math.sin(b) * rt * 1.1 * f;
        P.push(cx + ca * r, y, cz + sa * r); for (const [b0] of sk) SI.push(b0); for (const [, w0] of sk) SW.push(w0); GY.push(top);
      }
    }
    for (let i = 0; i < NA; i++) for (let j = 0; j < NB; j++) { const a = o + i * NB + j, b = o + ((i + 1) % NA) * NB + j, c = o + ((i + 1) % NA) * NB + (j + 1) % NB, d = o + i * NB + (j + 1) % NB; IX.push(a, d, b, b, d, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setAttribute('gy', new THREE.Float32BufferAttribute(GY, 1));
  g.setIndex(IX); g.computeVertexNormals(); return { geo: g, lo: -1e3, hi: 1e3 };
}
// 雪靴鞋身：照排球鞋外形，整雙往外鼓 5 公釐（鞋底不動）＝圓頭、厚實；下半截（離地 5.5 公分以下）深色橡膠、上面皮革色（用頂點顏色，不多一張貼圖）
//   12-22 使用者「鞋子沒做好」：以前只有最低 2.6 公分是橡膠，整段被雪蓋住 → 看起來是一雙咖啡色尖頭便鞋。改成雪靴常見的「橡膠鞋頭＋皮革靴筒」
function bootGeo(T) {
  if (T.bootGeo) return T.bootGeo;
  const g = shoeGeoV(T).clone(), p = g.attributes.position, nr = g.attributes.normal; let y0 = Infinity; for (let i = 0; i < p.count; i++) y0 = Math.min(y0, p.getY(i));
  const key = (i) => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4), sum = new Map(), at = [];
  for (let i = 0; i < p.count; i++) { const k = key(i); let s = sum.get(k); if (!s) sum.set(k, s = [0, 0, 0]); s[0] += nr.getX(i); s[1] += nr.getY(i); s[2] += nr.getZ(i); at.push(s); }
  for (let i = 0; i < p.count; i++) {
    const s = at[i], L = Math.hypot(s[0], s[1], s[2]) || 1, u = Math.min(1, Math.max(0, (p.getY(i) - y0 - 0.004) / 0.016)), d = 0.005 * u * u * (3 - 2 * u) / L;
    p.setXYZ(i, p.getX(i) + s[0] * d, p.getY(i) + s[1] * d, p.getZ(i) + s[2] * d);
  }
  const a = new THREE.Color(BOOT_SOLE), b = new THREE.Color(BOOT_C), c = new THREE.Color(), C = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (p.getY(i) - y0 - 0.053) / 0.005)); c.copy(a).lerp(b, k); C.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return (T.bootGeo = g);
}
// 已經在場上的人換場地（自訂房間房主換到雪地／換走）：聖誕帽要重新收頭髮，整個人照同一套外觀重做一次（只有換場地那一下）
export function realSetWinter(av, on) {
  const R = av && av.real; if (!R || R.dead || R.winter === !!on || !!on !== WINTER) return;
  const N = makeReal(R.look); if (!N) return;
  av.g.remove(R.root); disposeReal(R); N.ds = R.ds; N.av = av; av.real = N; av.g.add(N.root);
}
function footGeo(T) {
  if (T.footGeo) return T.footGeo;
  const g = T.parts.shoes.geometry.clone(), p = g.attributes.position, sm = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  let y0 = Infinity; const S = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];   // 每隻腳：腳的中線 x、腳踝那一圈的中心 x／z
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = S[x > 0 ? 1 : 0]; y0 = Math.min(y0, y); k[0] += x; k[1]++; if (y > 0.15) { k[2] += x; k[3] += p.getZ(i); k[4]++; } }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = S[x > 0 ? 1 : 0], c = k[0] / k[1], f = 1 - sm(0.1, 0.17, y), toe = sm(0.06, 0.22, z);
    let nx = c + (x - c) * (1 - 0.24 * f), ny = y0 + (y - y0) * (1 - f * (0.26 + 0.28 * toe)), nz = z - f * 0.02 * sm(0.0, 0.25, z);
    const up = sm(0.12, 0.2, y), ax = k[2] / k[4], az = k[3] / k[4];   // 腳踝以上（原本襪子、鞋口）往內縮進小腿裡，看不到鞋口那一圈
    nx = ax + (nx - ax) * (1 - 0.3 * up); nz = az + (nz - az) * (1 - 0.3 * up);
    p.setXYZ(i, nx, ny, nz);
  }
  return (T.footGeo = g);   // 法線用原本鞋子的（形狀只改一點點；重算會整個翻面變黑）
}

// 排球鞋外形（2026-12-15 使用者給實拍排球鞋照片：「鞋子形狀也改成像照片那樣」）：原本的鞋子像扁扁的休閒鞋 →
//   中底往外鼓（鞋底比鞋面寬、鞋跟更寬更往後凸）、鞋口加高加厚（有襯墊的鞋口）；鞋底高度不變（身高、踩地都不用重算）。
//   只動位置、法線用原本的（重算會翻面變黑）；貼圖照原本鞋子的位置畫（shoe-look.js），所以上色不受影響
export const SHOE_SHAPE = { flare: 0.2, heelOut: 0.055, collarUp: 0.06, collarPad: 0.07 };
function shoeGeoV(T) {
  if (T.shoeGeoV) return T.shoeGeoV;
  const g = T.parts.shoes.geometry.clone(), p = g.attributes.position, uv = g.attributes.uv, K = SHOE_SHAPE;
  const sm = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); }, sock = (i) => uv.getX(i) > 0.76 && uv.getY(i) > 0.845;
  let z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) { if (sock(i)) continue; z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
  const NB = 16, CX = [new Float64Array(NB * 2), new Float64Array(NB * 2)], bin = (z) => Math.min(NB - 1, Math.max(0, Math.floor((z - z0) / (z1 - z0) * NB)));
  for (let i = 0; i < p.count; i++) { if (sock(i)) continue; const f = p.getX(i) > 0 ? 1 : 0, b = bin(p.getZ(i)); CX[f][b * 2] += p.getX(i); CX[f][b * 2 + 1]++; }
  const cx = (f, z) => { let b = bin(z); while (b > 0 && !CX[f][b * 2 + 1]) b--; return CX[f][b * 2] / (CX[f][b * 2 + 1] || 1); };
  const L = z1 - z0, Hs = y1 - y0;
  for (let i = 0; i < p.count; i++) {
    if (sock(i)) continue;
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = x > 0 ? 1 : 0, c = cx(f, z), u = (z - z0) / L, r = (y - y0) / Hs;
    // 中底：鞋底到中底上緣往外鼓，中間最鼓；鞋跟那段更寬、往後凸
    const mid = 0.34 - 0.14 * sm(0.4, 0.95, u), fl = sm(0.0, 0.08, r) * sm(mid + 0.05, mid - 0.06, r) + 0.6 * sm(0.08, 0.0, r) * sm(mid + 0.05, mid - 0.06, r);
    const heel = sm(0.35, 0.05, u);
    x = c + (x - c) * (1 + K.flare * fl * (0.8 + 0.4 * heel));
    z -= L * K.heelOut * fl * sm(0.18, 0.0, u);
    // 鞋口：後半圈加高、加厚
    const col = sm(0.72, 0.95, r) * sm(0.62, 0.42, u);
    y += Hs * K.collarUp * col; x = c + (x - c) * (1 + K.collarPad * col); z -= L * 0.02 * col * sm(0.25, 0.04, u);
    p.setXYZ(i, x, y, z);
  }
  p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  return (T.shoeGeoV = g);
}

// ---------- 模板（每個性別載入一次，量好、改好幾何，之後每個人物複製） ----------
const TPL = {};
const wpos = (b, out = new THREE.Vector3()) => b.getWorldPosition(out);
function boneMap(skel) { const m = {}; for (const b of skel.bones) m[b.name] = b; return m; }
function aimBone(B, name, child, dir) {
  const b = B[name], c = B[child]; b.updateMatrixWorld(true);
  const cur = wpos(c).sub(wpos(b)).normalize(), rot = new THREE.Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
  const bw = b.getWorldQuaternion(new THREE.Quaternion()), pw = b.parent.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.copy(pw.invert().multiply(rot.multiply(bw))); b.updateMatrixWorld(true);
}
function rotWorld(b, axis, ang) {
  const bw = b.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(bw.invert()).normalize(), ang)); b.updateMatrixWorld(true);
}
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const HANDS = {
  natural: { curl: [0.28, 0.32, 0.22], spread: 0.02, thumb: [0.15, 0.2], tspread: 0.1 },
  bump: { curl: [0.38, 0.35, 0.22], spread: -0.12, thumb: [0.0, 0.0], tspread: -0.45 },
  set: { curl: [0.32, 0.3, 0.2], spread: 0.16, thumb: [0.1, 0.25], tspread: 0.45 },
  open: { curl: [0.12, 0.14, 0.1], spread: 0.26, thumb: [0.0, 0.05], tspread: 0.5 },   // 背舉推出去後：十指張開
  spike: { curl: [0.06, 0.06, 0.04], spread: 0.08, thumb: [0.0, 0.05], tspread: 0.25 },
  block: { curl: [0.02, 0.02, 0.0], spread: 0.26, thumb: [0.0, 0.0], tspread: 0.55 },
  // 第一人稱用（離鏡頭近，要更像真的手）：舉球張開微彎成碗狀、攔網張開撐住、放鬆
  fpset: { fs: [0.07, 0.01, -0.05, -0.12], fc: [[-0.1, 0.2, 0.14], [-0.1, 0.2, 0.14], [-0.08, 0.22, 0.15], [-0.04, 0.24, 0.16]], thumb: [0.0, 0.06], tspread: -0.2 },
  // 攔網（2026-12-01 使用者：手形怪怪的——拇指水平外翻、手指張太開、小指外翻）：拇指往上斜、手指微張、打直
  fpblock: { fs: [0.2, 0.03, -0.14, -0.32], fc: [[-0.34, 0.02, 0.02], [-0.36, 0.01, 0.01], [-0.35, 0.02, 0.02], [-0.34, 0.03, 0.03]], thumb: [0.0, 0.02], tspread: -0.4 },
  fpspike: { fs: [0.1, 0.01, -0.07, -0.15], fc: [[-0.32, 0.0, 0.0], [-0.34, 0.0, 0.0], [-0.33, 0.01, 0.01], [-0.31, 0.02, 0.02]], thumb: [0.0, 0.02], tspread: -0.05 },
  fpopen: { fs: [0.07, 0.01, -0.05, -0.12], fc: [[-0.16, 0.08, 0.06], [-0.2, 0.1, 0.07], [-0.17, 0.12, 0.08], [-0.12, 0.14, 0.1]], thumb: [0.0, 0.08], tspread: 0.0 },
  relax: { curl: [0.34, 0.42, 0.28], spread: 0.02, thumb: [0.15, 0.2], tspread: 0.1 },
  hi5: { flat: [0.1, 0.02, -0.06, -0.15] },   // 擊掌（12-14 使用者「手指不能彎不然會穿模」）：五根手指都打直、跟手掌同一個平面；數字＝每根往旁邊張開多少
  fist: { curl: [1.45, 1.65, 1.0], spread: -0.04, thumb: [0.55, 0.7], tspread: -0.5 },   // 握緊的拳頭（12-23 揮拳）
  grip: { curl: [1.25, 1.35, 0.8], spread: -0.04, thumb: [0.3, 0.3], tspread: 0 },   // 握拳握住東西（道具模式的平底鍋柄）
};
const FB_LIST = {}, FINGER_BONES = s => FB_LIST[s] || (FB_LIST[s] = Object.freeze([...FINGERS.flatMap(f => [1, 2, 3].map(i => `${f}_0${i}_${s}`)), ...[1, 2, 3].map(i => `thumb_0${i}_${s}`)]));   // 12-25 省計算：名單只做一次（以前每人每張重做兩次、30 個字串）
function poseHand(B, s, P) {
  const h = wpos(B['hand_' + s]), fd = wpos(B['middle_01_' + s]).sub(h).normalize(), across = wpos(B['index_01_' + s]).sub(wpos(B['pinky_01_' + s])).normalize();
  const n = new THREE.Vector3().crossVectors(fd, across).normalize(); if (n.dot(wpos(B['thumb_02_' + s]).sub(h)) < 0) n.negate();
  const k = Math.sign(new THREE.Vector3().crossVectors(n, fd).dot(across)) || 1, spreadOf = { index: 1, middle: 0, ring: -0.6, pinky: -1.2 };
  if (P.flat) {   // 每一節都對準手掌平面上的方向（不靠彎曲角度：模型原本的手指就有點彎，角度設 0 也不是直的）
    const aim = (names, dir) => names.forEach((m, i) => { const b = B[m + '_' + s], c = B[names[Math.min(i + 1, 2)] + '_' + s]; b.updateMatrixWorld(true);
      const q = b.getWorldQuaternion(new THREE.Quaternion()), cur = c.position.clone().normalize().applyQuaternion(q); setWorldQ(b, new THREE.Quaternion().setFromUnitVectors(cur, dir).multiply(q)); });   // 最後一節沒有下一個關節，用自己那一節的長軸
    FINGERS.forEach((f, i) => aim([1, 2, 3].map(j => `${f}_0${j}`), fd.clone().multiplyScalar(Math.cos(P.flat[i])).addScaledVector(across, Math.sin(P.flat[i])).normalize()));
    aim([1, 2, 3].map(j => `thumb_0${j}`), fd.clone().multiplyScalar(0.72).addScaledVector(across, 0.69).addScaledVector(n, -0.05).normalize()); return;
  }
  for (const f of FINGERS) {
    const fi = FINGERS.indexOf(f), b1 = B[`${f}_01_${s}`]; rotWorld(b1, n, k * (P.fs ? P.fs[fi] : P.spread * spreadOf[f]));   /* fs／fc＝每根手指自己的張開、彎曲（第一人稱離得近，每根都一樣會像假手） */
    const axis = new THREE.Vector3().crossVectors(wpos(B[`${f}_02_${s}`]).sub(wpos(b1)).normalize(), n).normalize();
    for (let i = 1; i <= 3; i++) rotWorld(B[`${f}_0${i}_${s}`], axis, P.fc ? P.fc[fi][i - 1] : P.curl[i - 1] * (f === 'pinky' ? 1.15 : 1));
  }
  rotWorld(B[`thumb_01_${s}`], n, k * P.tspread);
  for (let i = 2; i <= 3; i++) { const b = B[`thumb_0${i}_${s}`], p = wpos(b), dir = i < 3 ? wpos(B['thumb_03_' + s]).sub(p).normalize() : fd.clone(); rotWorld(b, new THREE.Vector3().crossVectors(dir, n).normalize(), P.thumb[i - 2]); }
}
// 公仔關節 → 新角色骨頭（世界方向照公仔轉，再乘站姿校正）
const MAP = [['legs', 0, 'thigh_r'], ['knees', 0, 'calf_r'], ['feet', 0, 'foot_r'], ['legs', 1, 'thigh_l'], ['knees', 1, 'calf_l'], ['feet', 1, 'foot_l'],
  ['arms', 0, 'upperarm_r'], ['elbows', 0, 'lowerarm_r'], ['hands', 0, 'hand_r'], ['arms', 1, 'upperarm_l'], ['elbows', 1, 'lowerarm_l'], ['hands', 1, 'hand_l']];
// 撲救中接球（12-09 使用者「魚躍出去到落地中間少了接球的動作」「側坐也沒有接球」）：撲救時遊戲不給碰球種類（公仔靠撲救姿勢伸手），
//   動捕的手是超人飛、手撐地 → 在動捕的上身上套定案墊球手型（並拳）。
//   12-09 使用者「平台要對準真正的球」「側坐接球平台要面對球，用之前接球手改變角度的方式」：
//   A＝平台伸過去的方向（有球就對準 av._db＝07-net.js avDiveBall 預測要碰球的點；沒有就照動作預設方向 D）；
//   平台的面朝球飛來的方向（往上偏一點）＝跟接球手轉角度一樣：上身轉、球那側的肩膀壓低（spine_01～03 分攤，最多約 63 度），再把手臂繞兩肩連線轉到 A；頭看球。w＝比重、fy＝地板高度
const UPV = new THREE.Vector3(0, 1, 0);
function diveBump(R, root, w, D, av, fy, bf = 1, F0 = null, sgn = 0) {
  const bp = BUMP_POSE[R.T.s], B = R.B; if (!bp || w < 0.01) { R.dbPk = false; return; }
  if (w > 0.98) R.dbPk = true;   // 已經整個換成平台過 → 之後的淡出才走「手肘從外側收回來」
  const names = [...Object.keys(bp), 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], q0 = names.map(n => B[n].quaternion.clone());
  const mid = () => { const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r); return [SL.clone().sub(SR).normalize(), SL.add(SR).multiplyScalar(0.5)]; };
  const plat = (S) => wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5).sub(S);
  const C0 = plat(mid()[1]).normalize();   // 動捕本來的手往哪裡伸
  for (const n in bp) B[n].quaternion.copy(bp[n]);
  root.updateMatrixWorld(true);
  // 12-16 使用者「撲救手穿過身體」「手要在身體前面」：對準球（球很貼身：在頭上、身體旁邊 30 cm）會把平台轉進胸口、大腿裡
  //   → 對準球的程度從全對準試起（1、0.6、0.3、0），挑第一個手肘／前臂／手不插進身體、大腿、地板的；都不行就直接用動作本來的平台（手在身體前面）
  const SP = ['spine_01', 'spine_02', 'spine_03'], sp0 = SP.map(n => B[n].quaternion.clone()), bw0 = av._db ? Math.min(1, av._dbw || 0) * bf : 0, dbA0 = R.dbA ? R.dbA.clone() : null, dbT0 = R.dbT;
  let bw = 0, A = null;
  const solve = (bs, snap) => {
    for (const n in bp) B[n].quaternion.copy(bp[n]); SP.forEach((n, j) => B[n].quaternion.copy(sp0[j])); R.dbA = dbA0 ? dbA0.clone() : null; R.dbT = dbT0; root.updateMatrixWorld(true);
    const [ax, S] = mid();
    bw = bw0 * bs; A = D.clone().normalize();
    // 魚躍飛得高又遠（12-09）：人飛過碰球點之後，球在胸口後下方 → 不再對準（不然手臂直直往下、往後指），平台回到往前伸
    if (bw > 0.01 && !sgn && F0) { const tb = av._db.clone().sub(S), fw = F0.clone().setY(0); if (tb.lengthSq() > 1e-4 && fw.lengthSq() > 1e-4) { const k = Math.max(0, Math.min(1, (tb.normalize().dot(fw.normalize()) + 0.1) / 0.5)); bw *= k * k * (3 - 2 * k); } }
    // 側撲（12-16 使用者：弓箭步那隻腳＝往那邊出發、球在那一側 → 手一定往那側伸、在身體前面）：動作本來的平台 D 就是「往弓箭步那側＋偏前＋往下」，
    //   球不在這個方向 60 度內（在頭上、身後、另一側）就不追球，手留在那側前面
    if (bw > 0.01 && sgn) { const tb = av._db.clone().sub(S).setY(0), dh = D.clone().setY(0); if (tb.lengthSq() > 1e-4 && dh.lengthSq() > 1e-4) { const k = Math.max(0, Math.min(1, (tb.normalize().dot(dh.normalize()) - 0.2) / 0.4)); bw *= k * k * (3 - 2 * k); } else bw = 0; }
    if (bw > 0.01) { const tb = av._db.clone().sub(S); if (tb.lengthSq() > 1e-4) A.lerp(tb.normalize(), bw).normalize(); }
    if (A.y > 0.2) { const h = Math.hypot(A.x, A.z); if (h > 1e-4) { const k = Math.sqrt(1 - 0.04) / h; A.set(A.x * k, 0.2, A.z * k); } }   // 墊球平台不會舉到肩膀以上（球比肩膀高就平伸過去）
    { const L = plat(S).length();   // 不穿地：手伸到的地方不低於地板上 6 cm
      if (fy != null && L > 0.05 && S.y + A.y * L < fy + 0.06) { const yy = Math.max(-1, Math.min(1, (fy + 0.06 - S.y) / L)), h = Math.hypot(A.x, A.z), k = h > 1e-4 ? Math.sqrt(Math.max(0, 1 - yy * yy)) / h : 0; A.set(A.x * k, yy, A.z * k).normalize(); } }
    // 平台方向每格只追一部分（剛開始從動捕手的方向接過來、跟著球都平順）
    { const now = performance.now(); if (!R.dbA || now - (R.dbT || 0) > 150) R.dbA = C0.clone(); R.dbT = now; if (snap) R.dbA.copy(A); else R.dbA.lerp(A, 0.35).normalize(); A.copy(R.dbA); }
    // 兩肩連線要跟 A 垂直；有球：平台的面（＝A × 兩肩連線）朝球飛來的方向 → 兩肩連線＝N × A
    let ax2 = ax.clone().addScaledVector(A, -ax.dot(A));
    //   球飛來的方向：有球照球（av._dbv），沒有就當作從正前方來（F0）→ 往側邊撲時平台伸到那側、面向前方 ＝ 那側肩膀高、另一側低（12-09 使用者：往右側坐接球是右肩高左肩低）
    let inc = null, iw = 0;
    if (bw > 0.01 && av._dbv && av._dbv.lengthSq() > 1) { inc = av._dbv.clone().normalize().negate(); iw = bw; }
    if (F0) { inc = inc ? inc.lerp(F0, 1 - iw).normalize() : F0.clone().normalize(); iw = 1; }
    if (inc) {
      const N = inc.addScaledVector(UPV, 0.6); N.addScaledVector(A, -N.dot(A));
      if (N.lengthSq() > 1e-3) { const a2 = N.normalize().cross(A).normalize(); if (a2.dot(ax) > 0.1) ax2.lerp(a2.multiplyScalar(ax2.length()), iw); }
    }
    if (ax2.lengthSq() > 1e-6) ax2.normalize();
    // 側坐（sgn：往右撲＝-1、往左＝1）：接球那一刻撲的那側肩膀要高、另一側低（12-09 使用者），兩肩連線至少斜約 30 度 → 繞伸手方向 A 轉（手臂方向不變、平台面跟著轉）
    if (sgn && ax2.lengthSq() > 0.5) { const t = Math.asin(Math.max(-1, Math.min(1, ax2.y))) * sgn; if (t < 0.5) { const q1 = new THREE.Quaternion().setFromAxisAngle(A, 0.5 - t), c1 = ax2.clone().applyQuaternion(q1), c2 = ax2.clone().applyQuaternion(q1.invert()); ax2.copy(c1.y * sgn > c2.y * sgn ? c1 : c2).normalize(); } }
    if (ax2.lengthSq() > 1e-6) {
      ax2.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(ax, ax2), sw = Math.sqrt(Math.max(0, 1 - q.w * q.w));
      let ang = 2 * Math.atan2(sw, Math.abs(q.w)); if (ang > 1e-3 && sw > 1e-6) { const axis = new THREE.Vector3(q.x, q.y, q.z).multiplyScalar((q.w < 0 ? -1 : 1) / sw); ang = Math.min(ang, 1.1);
        for (const [n, k] of [['spine_01', 0.25], ['spine_02', 0.35], ['spine_03', 0.4]]) rotWorld(B[n], axis, ang * k); root.updateMatrixWorld(true); }
    }
    // 手臂繞兩肩連線轉到 A（兩手相對位置不變）
    { const [ax3, S3] = mid(), C = plat(S3), T = A.clone(); C.addScaledVector(ax3, -C.dot(ax3)); T.addScaledVector(ax3, -T.dot(ax3));
      if (C.lengthSq() > 1e-6 && T.lengthSq() > 1e-6) { C.normalize(); T.normalize(); let a = Math.acos(Math.max(-1, Math.min(1, C.dot(T)))); if (new THREE.Vector3().crossVectors(C, T).dot(ax3) < 0) a = -a;
        a = Math.max(-2.6, Math.min(2.6, a)); rotWorld(B.upperarm_l, ax3, a); rotWorld(B.upperarm_r, ax3, a); root.updateMatrixWorld(true); } }
  };
  const ds = R.ds || 1, tries = bw0 > 0.01 && DIVE_CLEAR.on ? [1, 0.6, 0.3, 0] : [1];
  let ok = false; for (const t of tries) { solve(t, false); if (!DIVE_CLEAR.on || armPen(B, ds, fy) < 0.01 * ds) { ok = true; break; } }
  if (!ok) solve(0, true);   // 連動作本來的平台都穿（上一格還對著球、平台方向慢慢追過來）：這格直接換成本來的平台
  headLook(R, bw > 0.01 ? av._db.clone().sub(wpos(B.head)) : A, 1, 0.9);   // 頭看球
  const qb = names.map(n => B[n].quaternion.clone());
  names.forEach((n, j) => B[n].quaternion.slerpQuaternions(q0[j], qb[j], Math.min(1, w)));
  root.updateMatrixWorld(true);
  // 平台換回動捕手時兩個姿勢的上臂差很多（魚躍趴地：手往前伸 → 手收到胸口旁要撐起來，差快 180 度）：直接混會在中間一格整隻手甩到另一邊
  //   → 上臂改走「往外側繞過去」的路線（像趴著把手肘從前面沿地板收回來），兩個姿勢差不多時照原本混
  if (w < 0.999 && R.dbPk) { const [axS] = mid(), u = 1 - Math.min(1, w);
    for (const x of ['l', 'r']) {
      const ua = B['upperarm_' + x], j = names.indexOf('upperarm_' + x); if (j < 0 || !ua.parent) continue;
      const bax = B['lowerarm_' + x].position.clone().normalize(), Dm = bax.clone().applyQuaternion(q0[j]), Db = bax.clone().applyQuaternion(qb[j]), ang = Dm.angleTo(Db), k = Math.min(1, Math.max(0, (ang - 1.6) / 0.8));
      if (k < 0.01) continue;
      const pq = ua.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), Sd = axS.clone().multiplyScalar(x === 'l' ? 1 : -1).applyQuaternion(pq).normalize();
      const a1 = Db.angleTo(Sd), a2 = Sd.angleTo(Dm), sAt = u * (a1 + a2);
      const sl = (P0, P1, t) => P0.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(P0, P1), Math.max(0, Math.min(1, t))));
      const Dp = sAt < a1 ? sl(Db, Sd, a1 > 1e-4 ? sAt / a1 : 1) : sl(Sd, Dm, a2 > 1e-4 ? (sAt - a1) / a2 : 1), Dc = bax.clone().applyQuaternion(ua.quaternion), Dd = Dc.clone().lerp(Dp, k).normalize();
      ua.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(Dc, Dd));
    }
    root.updateMatrixWorld(true); }
  // 手不穿地板：平台和動捕手型中間換的時候手臂會掃到地板下 → 那隻手臂繞肩膀往上抬到剛好貼地
  if (fy != null) for (const x of ['l', 'r']) {
    const sh = wpos(B['upperarm_' + x]), hd = wpos(B['hand_' + x]), el = wpos(B['lowerarm_' + x]), lo = hd.y - 0.03 < el.y - 0.04 ? hd : el, p = fy + 0.01 - (lo.y - (lo === hd ? 0.03 : 0.04));
    if (p > 0.005) {   // 繞兩肩連線轉（手剛好在肩膀正下方時也不會亂翻）；先試一邊，手反而變低就換另一邊
      const ax = wpos(B.upperarm_l).sub(wpos(B.upperarm_r)).normalize(), a = Math.asin(Math.min(1, p / Math.max(0.05, lo.distanceTo(sh)))) * 1.05, ua = B['upperarm_' + x], q0 = ua.quaternion.clone();
      rotWorld(ua, ax, a); root.updateMatrixWorld(true);
      if (wpos(lo === hd ? B['hand_' + x] : B['lowerarm_' + x]).y < lo.y) { ua.quaternion.copy(q0); rotWorld(ua, ax, -a); root.updateMatrixWorld(true); }
    }
  }
}
// 12-16 撲救手臂穿模量測：手肘、前臂中段、手插進身體（髖到脖子，半徑 13 cm）、大腿（8.5 cm）、地板多深（加總，公尺）
const SG_A = new THREE.Vector3(), SG_B = new THREE.Vector3();
const segDist = (p, a, b) => { const ab = SG_A.copy(b).sub(a), l2 = ab.lengthSq(), t = l2 > 1e-8 ? Math.max(0, Math.min(1, SG_B.copy(p).sub(a).dot(ab) / l2)) : 0; return p.distanceTo(SG_B.copy(a).addScaledVector(ab, t)); };
function armPen(B, ds, fy) {
  const pel = wpos(B.thigh_l).add(wpos(B.thigh_r)).multiplyScalar(0.5), nk = wpos(B.neck_01), th = ['l', 'r'].map(x => [wpos(B['thigh_' + x]), wpos(B['calf_' + x])]);
  let s = 0;
  for (const x of ['l', 'r']) {
    const e = wpos(B['lowerarm_' + x]), h = wpos(B['hand_' + x]);
    for (const p of [e, e.clone().lerp(h, 0.5), h]) {
      s += Math.max(0, 0.13 * ds - segDist(p, pel, nk));
      for (const [a, b] of th) s += Math.max(0, 0.085 * ds - segDist(p, a, b));
      if (fy != null) s += Math.max(0, fy + 0.02 - p.y);
    }
  }
  return s;
}
export const DIVE_CLEAR = { on: true };   // 量測、比較用：false＝撲救照舊全對準球（會穿模）
// 全身最低點的高度（世界座標）：身體各部位照粗細、頭、鞋底
function lowest(R, ds, noArms = false) {   // noArms：手臂等一下會被換掉（撲救墊球平台），不算
  const B = R.B, T = R.T; let low = Infinity;
  for (const [n, r] of FLOOR) if (!noArms || !ARM_FLOOR.has(n)) low = Math.min(low, wpos(B[n], V2).y - r * ds);
  // 日系頭比原本的頭大：頭的中心在頭骨頭往頭頂方向約 11 cm、半徑約 14 cm（側滾翻倒過來時頭頂才不會穿進地板）
  { const hp = wpos(B.head, V1), up = V2.copy(hp).sub(wpos(B.neck_01, new THREE.Vector3())).normalize(); low = Math.min(low, hp.y + up.y * 0.11 * ds - 0.14 * ds); }
  for (const n of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) low = Math.min(low, wpos(B[n], V2).y - T.footR[n] * ds);
  return low;
}
const ARM_FLOOR = new Set(['hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'upperarm_l', 'upperarm_r']);
const FLOOR = [['clavicle_l', 0.08], ['clavicle_r', 0.08], ['thigh_l', 0.09], ['thigh_r', 0.09], ['spine_01', 0.12], ['pelvis', 0.12], ['spine_02', 0.12], ['spine_03', 0.13], ['head', 0.12], ['neck_01', 0.08], ['hand_l', 0.03], ['hand_r', 0.03], ['lowerarm_l', 0.04], ['lowerarm_r', 0.04], ['upperarm_l', 0.06], ['upperarm_r', 0.06], ['calf_l', 0.06], ['calf_r', 0.06]];

// 女生胸部往上移（2026-12-13 使用者：「位置要再高一點點，現在太下面了」）：身體和球衣的胸前一起往上，往肩膀、肚子慢慢收掉；背後、手臂不動
const BUST = { up: 0.034, y: [1.33, 1.47, 1.56, 1.71], z: [0.01, 0.085], x: [0.16, 0.21], less: 0.26, from: 0.13 };   // 模型單位（1＝0.825 公尺）
function bustUp(g) {
  const p = g.attributes.position, n = g.attributes.normal, st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, Y = BUST.y;
  const f = (x, y, z) => BUST.up * st(Y[0], Y[1], y) * (1 - st(Y[2], Y[3], y)) * st(BUST.z[0], BUST.z[1], z) * (1 - st(BUST.x[0], BUST.x[1], Math.abs(x))), e = 1e-3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = f(x, y, z); if (!d) continue;
    const ny = n.getY(i) / (1 + (f(x, y + e, z) - f(x, y - e, z)) / (2 * e)), nx = n.getX(i) - ny * (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), nz = n.getZ(i) - ny * (f(x, y, z + e) - f(x, y, z - e)) / (2 * e), L = Math.hypot(nx, ny, nz) || 1;
    p.setY(i, y + d); n.setXYZ(i, nx / L, ny / L, nz / L);
  }
  // 12-14 使用者「有一點太大，調小一點點」：超出胸口 from 的厚度收掉 less 成（最凸的地方約 1.5 公分），高度不變
  const u = BUST.up, gz = (x, y, z) => { const d = z - BUST.from; return d <= 0 ? 0 : -BUST.less * d * d / (d + 0.02) * st(Y[0] + u, Y[0] + u + 0.1, y) * (1 - st(Y[2] + u, Y[3], y)) * (1 - st(BUST.x[0], BUST.x[1], Math.abs(x))); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = gz(x, y, z); if (!d) continue;
    const nz = n.getZ(i) / (1 + (gz(x, y, z + e) - gz(x, y, z - e)) / (2 * e)), nx = n.getX(i) - nz * (gz(x + e, y, z) - gz(x - e, y, z)) / (2 * e), ny = n.getY(i) - nz * (gz(x, y + e, z) - gz(x, y - e, z)) / (2 * e), L = Math.hypot(nx, ny, nz) || 1;
    p.setZ(i, z + d); n.setXYZ(i, nx / L, ny / L, nz / L);
  }
  p.needsUpdate = n.needsUpdate = true;
}
// 12-29 建底稿時中間讓畫面動一下（大廳拍半身照：慢手機以前一次停 2 秒多，那時按什麼都沒反應）。連續做超過 12 毫秒才讓，算出來的東西一樣；分頁在背景時不讓（那時計時器一秒才動一次，載入會變很久）
let tplT = 0;
const tplRest = () => (performance.now() - tplT < 12 || document.hidden ? null : new Promise((r) => setTimeout(() => { tplT = performance.now(); r(); }, 0)));
async function loadTpl(s) {
  const [gl, cg] = await Promise.all([loadGlb(asset(`assets/models/real_${s}.min.glb?v=15`)), loadGlb(asset(`assets/models/real_${s}_cuts.glb?v=1`))   /* 12-07 省流量：走 glb-fetch 先抓 .gz（430→約 230 KB） */.catch(e => { console.warn('[real] 袖型模型載入失敗，先都穿短袖', e); return null; })]);
  await tplRest(); const root = gl.scene, parts = {}; let skel = null;
  root.traverse(o => { if (o.isMesh) { parts[o.name] = o; if (o.skeleton) skel = o.skeleton; } });
  for (const [n, o] of Object.entries(parts)) if (!['Human', 'jersey', 'shorts', 'shoes'].includes(n)) { o.parent.remove(o); o.geometry.dispose(); delete parts[n]; }   // 寫實頭髮、眼睛、眉毛、臉片：遊戲用 VRoid 頭，不需要
  { const bm = parts.Human.material; if (bm && bm.map) { try { bm.map.image?.close?.(); } catch (e) { /* ignore */ } bm.map.dispose(); bm.map = null; } }   /* 12-10 身體原本的 2048 皮膚貼圖用不到（身體材質換成膚色，見 makeReal）→ 放掉，每個性別省 16 MB */
  const extra = {}; if (cg) cg.scene.traverse(o => { if (o.isSkinnedMesh) extra[o.name] = o; });
  if (s === 'f') for (const o of [parts.Human, parts.jersey, extra.under, extra.jerseyLong]) if (o) bustUp(o.geometry);
  parts.jersey.userData.waist = s === 'f';   // 女生的球衣收腰（js/jersey-drape.js 的 WAIST）
  await tplRest(); if (extra.under && extra.jerseyLong) mergeUnder(parts.Human, extra.under);
  await tplRest();
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(parts.Human).union(new THREE.Box3().setFromObject(parts.shoes)), k = TARGET_H[s] / (box.max.y - box.min.y);   // 身高要連鞋子一起量：身體模型沒有腳（藏在鞋子裡刪掉了），以前只量身體，整個人高了約 22 公分（2026-11-30 使用者：網子、設施跟身材比例不合）
  root.scale.setScalar(k); root.position.y = -box.min.y * k; root.updateMatrixWorld(true);
  root.position.y -= new THREE.Box3().setFromObject(parts.shoes).min.y; root.updateMatrixWorld(true);
  const B = boneMap(skel); for (const b of skel.bones) b.userData.rest = b.quaternion.clone();
  // 頭稍大（頭、脖子、手跟測試頁一樣）
  const nk = 1 + (Q_HEAD - 1) * 0.3; B.neck_01.scale.setScalar(nk); B.head.scale.setScalar(Q_HEAD / nk); B.hand_l.scale.setScalar(nk); B.hand_r.scale.setScalar(nk); root.updateMatrixWorld(true);
  const T = { s, root, parts, skel, B, k, heads: {} };
  const H = parts.Human, Hg = H.geometry, pos = Hg.attributes.position, si = Hg.attributes.skinIndex, sw = Hg.attributes.skinWeight, hb = skel.bones.indexOf(B.head);
  skel.update();
  // 原本的頭：先量大小（VRoid 頭照這個放），再把頂點縮到脖子裡藏起來
  { const idx = [], v = new THREE.Vector3(), hbox = new THREE.Box3(); let y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0;
    for (let i = 0; i < si.count; i++) { let w = 0; for (let j = 0; j < 4; j++) if (si.getComponent(i, j) === hb) w += sw.getComponent(i, j); if (w > 0.5) idx.push(i); }
    for (const i of idx) { H.getVertexPosition(i, v); hbox.expandByPoint(v.applyMatrix4(H.matrixWorld)); const y = pos.getY(i), z = pos.getZ(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += pos.getX(i); }
    T.headBox = hbox; cx /= idx.length;
    const c = V(cx, y0 + (y1 - y0) * 0.12, z0 + (z1 - z0) * 0.4); for (const i of idx) pos.setXYZ(i, c.x, c.y, c.z); pos.needsUpdate = true;
    // 12-28 省計算：三個點都縮進去的三角形（約 1.1 萬個、身體的一半）看不到，以前每個人每張都還是送去畫，手機簡化也被它們卡住 → 拿掉。脖子開口那一圈留著
    const gone = new Uint8Array(pos.count); for (const i of idx) gone[i] = 1;
    const ia = Hg.index.array, keep = []; for (let i = 0; i < ia.length; i += 3) if (!(gone[ia[i]] && gone[ia[i + 1]] && gone[ia[i + 2]])) keep.push(ia[i], ia[i + 1], ia[i + 2]);
    Hg.setIndex(new THREE.BufferAttribute(new ia.constructor(keep), 1)); }
  await tplRest(); if (extra.under && extra.jerseyLong) addLong(T, extra.jerseyLong);
  await tplRest(); await jerseyPrep(T, parts.jersey); if (parts.jerseyLong) { await tplRest(); await jerseyPrep(T, parts.jerseyLong); }
  await tplRest(); if (FORM_ON()) await skinForm(T, tplRest);
  await tplRest(); await gearPrep(T); await tplRest();
  // 手勢：每種手型的手指骨頭局部旋轉（跟手臂姿勢無關，每格直接套）
  T.hands = {};
  for (const [kname, P] of Object.entries(HANDS)) { T.hands[kname] = {}; for (const sd of ['l', 'r']) { for (const b of skel.bones) b.quaternion.copy(b.userData.rest); root.updateMatrixWorld(true); poseHand(B, sd, P); T.hands[kname][sd] = FINGER_BONES(sd).map(n => B[n].quaternion.clone()); } }
  // 站姿校正：新角色擺成「公仔零姿勢」（手腳直直往下、身體正），記下每根骨頭相對 root 的方向
  for (const b of skel.bones) b.quaternion.copy(b.userData.rest); root.updateMatrixWorld(true);
  const rq = root.getWorldQuaternion(new THREE.Quaternion()), rqi = rq.clone().invert(), down = V(0, -1, 0).applyQuaternion(rq);
  const footW = {}; for (const sd of ['l', 'r']) footW[sd] = B['foot_' + sd].getWorldQuaternion(new THREE.Quaternion());
  for (const sd of ['l', 'r']) {
    aimBone(B, 'thigh_' + sd, 'calf_' + sd, down); aimBone(B, 'calf_' + sd, 'foot_' + sd, down);
    const f = B['foot_' + sd]; f.quaternion.copy(f.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(footW[sd])); f.updateMatrixWorld(true);
    aimBone(B, 'upperarm_' + sd, 'lowerarm_' + sd, down); aimBone(B, 'lowerarm_' + sd, 'hand_' + sd, down); aimBone(B, 'hand_' + sd, 'middle_01_' + sd, down);
  }
  root.updateMatrixWorld(true);
  T.handRest = {};
  for (const sd of ['l', 'r']) {   // 站姿時手指方向、掌心方向（換算到手骨頭自己的座標），orientHand 用
    const h = wpos(B['hand_' + sd]), fd = wpos(B['middle_01_' + sd]).sub(h).normalize(), across = wpos(B['index_01_' + sd]).sub(wpos(B['pinky_01_' + sd])).normalize();
    const n = new THREE.Vector3().crossVectors(fd, across).normalize(); if (n.dot(wpos(B['thumb_02_' + sd]).sub(h)) < 0) n.negate();
    const qi = B['hand_' + sd].getWorldQuaternion(new THREE.Quaternion()).invert(), fl = fd.clone().applyQuaternion(qi).normalize(), nl = n.clone().applyQuaternion(qi); nl.addScaledVector(fl, -nl.dot(fl)).normalize();
    T.handRest[sd] = { fl, nl };
  }
  T.C = {}; for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r', 'ball_l', 'ball_r', ...MAP.map(m => m[2])]) T.C[n] = rqi.clone().multiply(B[n].getWorldQuaternion(new THREE.Quaternion()));
  const hipC = wpos(B.thigh_l).add(wpos(B.thigh_r)).multiplyScalar(0.5);
  // 站直舉手時指尖多高（肩膀＋手臂＋手掌）。比 REACH_STD 低多少＝跳起來時畫面上要多升多少（driveReal）
  { const len = (...n) => n.slice(1).reduce((t, k, i) => t + wpos(B[n[i]]).distanceTo(wpos(B[k])), 0);
    T.reach = wpos(B.upperarm_r).y + len('upperarm_r', 'lowerarm_r', 'hand_r', 'middle_01_r', 'middle_02_r', 'middle_03_r') + 0.025; T.airUp = Math.max(0, REACH_STD - T.reach); }
  T.hip0 = hipC.y;   // 站直時髖（兩個大腿根中間）離地高度
  T.legLen = wpos(B.thigh_l).distanceTo(wpos(B.calf_l)) + wpos(B.calf_l).distanceTo(wpos(B.foot_l));   // 大腿根到腳踝（動捕步幅換算用）
  T.footR = {}; for (const n of ['foot_l', 'foot_r', 'ball_l', 'ball_r']) T.footR[n] = wpos(B[n]).y;   // 腳的骨頭離鞋底多高（貼地用）
  for (const b of skel.bones) b.quaternion.copy(b.userData.rest); root.updateMatrixWorld(true);
  await tplRest(); looseShorts(T, parts.shorts); neckIn(T, parts.Human); await tplRest();
  clothFit(T); for (const o of [parts.jersey, parts.jerseyLong]) if (o) { await tplRest(); swayNormals(T, o); } await tplRest(); limbPrep(T);
  hipPrep(T); await tplRest(); shoulderPrep(T); await tplRest();
  await settleRest(T, () => { for (const sd of ['l', 'r']) { aimBone(B, 'upperarm_' + sd, 'lowerarm_' + sd, down); aimBone(B, 'lowerarm_' + sd, 'hand_' + sd, down); } root.updateMatrixWorld(true); }, tplRest);   // 12-27 手放下時肩膀、腋下的布
  for (const b of skel.bones) if (b.userData.rest) b.quaternion.copy(b.userData.rest); root.updateMatrixWorld(true);
  await tplRest(); await buildCuts(T, tplRest);
  return T;
}
// 衣服貼合（2026-12-01 使用者：坐下時屁股破圖）：被短褲蓋住的皮膚、被球衣蓋住的短褲往裡縮，彎身或坐下時才不會刺穿；
//   布料不會陷進屁股中間那道凹縫 → 同一高度的後面中間補平到左右最凸的地方
function clothFit(T) {
  const { Human, shorts, jersey, jerseyLong } = T.parts, shirts = jerseyLong ? [jersey, jerseyLong] : [jersey], S = Human.matrixWorld.getMaxScaleOnAxis(), low = (o, f) => { const p = o.geometry.attributes.position; let m = Infinity; for (let i = 0; i < p.count; i++) if (!f || f(p.getX(i))) m = Math.min(m, p.getY(i)); return m; };
  const high = (o) => { const p = o.geometry.attributes.position; let m = -Infinity; for (let i = 0; i < p.count; i++) m = Math.max(m, p.getY(i)); return m; };
  const shrink = (o, from, to, deep, ramp, front = 0) => {   // front：肚子那邊再多收多少（深蹲時褲頭才不會從衣服刺出來）
    const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, nm = o.skeleton.bones.map(b => /^(pelvis|thigh|calf|spine)/.test(b.name)), h = p.count >> 1, dot = (i) => n.getX(i) * n.getX(i + h) + n.getY(i) * n.getY(i + h) + n.getZ(i) * n.getZ(i + h);
    let two = 0, all = 0; if (p.count % 2 === 0) for (let i = 0; i < h; i += 7) { all++; if (dot(i) < -0.8) two++; } const twin = all && two > all * 0.7; const mv = [];   // 裡外兩層的：裡層的方向朝內，要跟外層往同一邊收（不然裡層會被推到外面，褲頭多一圈暗的鋸齒）
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); if (y < from || y > to) continue;
      let w = 0; for (let k = 0; k < 4; k++) if (nm[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w < 0.6) continue;
      const d = (twin && i >= h ? -1 : 1) * (deep + front * Math.min(1, Math.max(0, p.getZ(i) * S / 0.05))) * Math.min(1, (y - from) * S / ramp) / S; mv.push(i, -n.getX(i) * d, -n.getY(i) * d, -n.getZ(i) * d);
    }
    // 同一個位置拆成好幾點的、裡外兩層的：都照外層的平均移一樣多，不然屁股中間會裂出細縫、露出裡層
    const at = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(p.getComponent(twin ? i % h : i, c) * 1e4)).join(), ks = [];
    for (let m = 0; m < mv.length; m += 4) { const i = mv[m], q = key(i); ks.push(q); if (twin && i >= h) continue; const v = at.get(q) || [0, 0, 0, 0]; for (let c = 0; c < 3; c++) v[c] += mv[m + 1 + c]; v[3]++; at.set(q, v); }
    for (let m = 0; m < mv.length; m += 4) { const i = mv[m], v = at.get(ks[m / 4]); for (let c = 0; c < 3; c++) p.setComponent(i, c, p.getComponent(i, c) + (v ? v[c] / v[3] : mv[m + 1 + c])); }
    p.needsUpdate = true;
  };
  const hem = Math.max(low(shorts, x => x > 0), low(shorts, x => x < 0));
  shrink(Human, hem + 0.02 / S, high(shorts) - 0.01 / S, 0.013, 0.03);
  const was = shorts.geometry.attributes.position.array.slice();
  coverHips(shirts, shorts.geometry, S);
  shrink(shorts, low(jersey) - 0.012 / S, Infinity, 0.02, 0.05, 0.016);   /* 12-26 使用者「骨盆的位置怎麼被切掉了」：別從下擺下面就開始收，骨盆兩側會像被削掉；改成球衣蓋過骨盆（coverHips） */
  shorts.geometry.userData.shrunk = was.map((v, i) => v - shorts.geometry.attributes.position.array[i]);   // 短版球衣露出褲頭時要還原（js/jersey-cuts.js）
  for (const [o, amount] of shirts.map(q => [q, 1])) {
    const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, top = low(jersey) + 0.16 / S, bot = o === shorts ? low(jersey) - 0.07 / S : -Infinity, W = 0.12 / S, bin = (y) => Math.round(y * S / 0.012), back = new Map();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), x = Math.abs(p.getX(i)); if (z > 0 || x > W || y > top || y < bot) continue; for (const b of [bin(y) - 1, bin(y), bin(y) + 1]) { const q = back.get(b); if (!q || z < q.z) back.set(b, { z, x, ny: n.getY(i), nz: n.getZ(i) }); } }
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), f = y * S / 0.012, b0 = Math.floor(f), q0 = back.get(b0), q1 = back.get(b0 + 1), u = f - b0, q = q0 && q1 ? { z: q0.z + (q1.z - q0.z) * u, x: Math.max(q0.x, q1.x), ny: q0.ny + (q1.ny - q0.ny) * u, nz: q0.nz + (q1.nz - q0.nz) * u } : q0 || q1; /* 上下兩格平滑接起來，不會一階一階 */ if (!q || p.getZ(i) > q.z * 0.35 || x >= q.x || y > top || y < bot) continue;
      const k = amount * Math.min(1, (top - y) * S / 0.06) * (bot > -1e9 ? Math.min(1, (y - bot) * S / 0.03) : 1), z = p.getZ(i);
      // 12-13（使用者：號碼下面、屁股上面有一塊深黑色破圖）：布有裡外兩層，以前一起補到同一個平面，裡層的深色外框線就穿出來 → 裡層留在外層裡面 7 公釐；明暗照同一高度最凸的地方
      const inner = o !== shorts && n.getZ(i) > 0.15, to = q.z + (inner ? 0.007 / S : 0); if (!inner && z <= q.z) continue;
      p.setZ(i, z + (to - z) * k); const sg = inner ? -1 : 1, kn = o === shorts ? 0 : k, nx = n.getX(i) * (1 - 0.8 * k), ny = n.getY(i) + (q.ny * sg - n.getY(i)) * kn, nz = n.getZ(i) + (q.nz * sg - n.getZ(i)) * kn, L = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / L, ny / L, nz / L);
    }
    p.needsUpdate = n.needsUpdate = true;
  }
}
// 髖關節（2026-12-01 使用者：坐下時屁股的模型跑掉）：大腿抬超過 90 度時，骨盆和大腿之間的皮膚、短褲會被擠扁，胯下中間被左右腿往兩邊拉成尖角
//   → 多一根只轉大腿一半的骨頭（thighhalf），原本「骨盆＋大腿」混在一起的點改成 骨盆→一半→大腿 漸變；越靠近胯下正中間越只跟骨盆；球衣下擺只跟到一半，不會被左右腿拉開
function hipPrep(T) {
  const B = T.B, meshes = Object.values(T.parts).filter(o => o.isSkinnedMesh), skels = [...new Set(meshes.map(o => o.skeleton))];
  for (const sd of ['l', 'r']) {
    const th = B['thigh_' + sd], h = new THREE.Bone(); h.name = 'thighhalf_' + sd;
    h.position.copy(th.position); h.quaternion.copy(th.userData.rest); h.scale.copy(th.scale); h.userData.rest = th.userData.rest.clone(); th.parent.add(h); B[h.name] = h;
    for (const sk of skels) { const i = sk.bones.indexOf(th); sk.boneInverses.push(sk.boneInverses[i].clone()); sk.bones.push(h); }
  }
  T.root.updateMatrixWorld(true);
  let gap = Infinity; { const p = T.parts.shorts.geometry.attributes.position, jy = T.parts.shorts.worldToLocal(wpos(B.thigh_l)).y; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) * T.k < 0.008) gap = Math.min(gap, (p.getY(i) - jy) * T.k); gap = -gap; }   // 胯下在髖關節下面幾公尺
  const drop = T.parts.shorts.geometry.userData.drop || 0;   // 褲襠放低了幾公尺：只有褲子照新的高度，皮膚和球衣照原本的（不然蹲下時大腿根會頂穿球衣）
  for (const sk of skels) { sk.boneMatrices = new Float32Array(sk.bones.length * 16); if (sk.boneTexture) { sk.boneTexture.dispose(); sk.boneTexture = null; } sk.update(); }
  for (const o of meshes) {
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, at = Object.fromEntries(o.skeleton.bones.map((b, i) => [b.name, i])), P = at.pelvis, pos = g.attributes.position, mid = 0.05 / T.k, shirt = /^jersey/.test(o.name), joint = new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[at.thigh_l].clone().invert()).applyMatrix4(o.bindMatrix.clone().invert()), leftPos = joint.x >= 0;
    for (let i = 0; i < si.count; i++) {
      const w = new Map(); for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v > 0) { const b = si.getComponent(i, k); w.set(b, (w.get(b) || 0) + v); } }
      let l = w.get(at.thigh_l) || 0, r = w.get(at.thigh_r) || 0, p = w.get(P) || 0; if (!l && !r) continue; const t0 = l + r, p0 = p;
      const both = Math.min(l, r); l -= both; r -= both;
      const x = Math.min(1, Math.abs(pos.getX(i)) / mid), y = Math.max(0, Math.min(1, ((pos.getY(i) - joint.y) * T.k + gap - (o === T.parts.shorts ? 0 : drop) + 0.03) / 0.04)), keep = 1 - (1 - x * x * (3 - 2 * x)) * (shirt ? 1 : y * y * (3 - 2 * y));   /* 只有胯下以上（胯下往下 3 公分開始漸變）；大腿內側照舊跟著腿 */ const cut = (l + r) * (1 - keep) + both * 2; p += cut * 0.1; l *= keep; r *= keep;
      let t = l || r; const sd = l ? 'l' : 'r', sum = p + t, s = sum ? t / sum : 0;
      w.delete(at.thigh_l); w.delete(at.thigh_r); w.delete(P);
      if (shirt) {   /* 球衣橫跨屁股中間：越靠近正中間，左右兩邊各跟一半 */
        const xa = Math.min(1, Math.abs(pos.getX(i)) * T.k / 0.11), own = 0.5 + 0.5 * xa * xa * (3 - 2 * xa), mine = pos.getX(i) >= 0 === leftPos ? 'l' : 'r';
        w.set(P, p0); w.set(at['thighhalf_' + mine], t0 * own); w.set(at['thighhalf_' + (mine === 'l' ? 'r' : 'l')], t0 * (1 - own));
      } else {
      if (cut > 0) for (const q of ['l', 'r']) w.set(at['thighhalf_' + q], cut * 0.45);   /* 胯下正中間：左右各跟一半（只跟骨盆的話，腿抬起來時中間會掉下來變成一個尖角） */
      const add = (b, v) => w.set(b, (w.get(b) || 0) + v);
      if (p > 0 && t > 0) { add(at['thighhalf_' + sd], sum * (s < 0.5 ? 2 * s : 2 - 2 * s)); if (s < 0.5) add(P, sum * (1 - 2 * s)); else add(at['thigh_' + sd], sum * (2 * s - 1)); }
      else if (t > 0) add(at['thigh_' + sd], t); else add(P, p);
      }
      const top = [...w].filter(e => e[1] > 1e-5).sort((a, b) => b[1] - a[1]).slice(0, 4), n = top.reduce((a, e) => a + e[1], 0);
      for (let k = 0; k < 4; k++) { si.setComponent(i, k, top[k] ? top[k][0] : 0); sw.setComponent(i, k, top[k] ? top[k][1] / n : 0); }
    }
    si.needsUpdate = sw.needsUpdate = true;
  }
}
// 肩膀（12-18 使用者「肩膀跟後手臂的關節接觸感覺很薄」「手臂抬起來的時候都很明顯」「手的關節點會像紙片一樣 肩膀跟上手臂的接縫處」）：
//   接縫那一圈的皮膚、球衣一半跟身體（鎖骨、胸口）、一半跟上臂；手舉高時兩邊方向差到 90～170 度，中間那一圈被拉扁成一片紙、球衣被拖到上臂上
//   → 跟髖關節同一招：多一根只轉上臂一半的骨頭（upperarmhalf），「身體＋上臂」混在一起的點改成 身體→一半→上臂 漸變；只綁上臂或只綁身體的點不變
function shoulderPrep(T) {
  const B = T.B, meshes = Object.values(T.parts).filter(o => o.isSkinnedMesh), skels = [...new Set(meshes.map(o => o.skeleton))];
  for (const sd of ['l', 'r']) {
    const ua = B['upperarm_' + sd], h = new THREE.Bone(); h.name = 'upperarmhalf_' + sd;
    h.position.copy(ua.position); h.quaternion.copy(ua.userData.rest); h.scale.copy(ua.scale); h.userData.rest = ua.userData.rest.clone(); ua.parent.add(h); B[h.name] = h;
    for (const sk of skels) { const i = sk.bones.indexOf(ua); sk.boneInverses.push(sk.boneInverses[i].clone()); sk.bones.push(h); }
  }
  halfShoulderLink(B); T.root.updateMatrixWorld(true);
  for (const sk of skels) { sk.boneMatrices = new Float32Array(sk.bones.length * 16); if (sk.boneTexture) { sk.boneTexture.dispose(); sk.boneTexture = null; } sk.update(); }
  for (const o of meshes) {
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name), at = Object.fromEntries(names.map((n, i) => [n, i]));
    const body = names.map(n => /^(clavicle|spine|neck)/.test(n));   // 身體那一側（鎖骨、胸口、脖子）
    for (let i = 0; i < si.count; i++) {
      const w = new Map(); for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v > 0) { const b = si.getComponent(i, k); w.set(b, (w.get(b) || 0) + v); } }
      for (const sd of ['l', 'r']) {
        const U = at['upperarm_' + sd], H = at['upperarmhalf_' + sd], u = w.get(U) || 0; if (!u) continue;
        let p = 0; for (const [b, v] of w) if (body[b]) p += v; if (!p) continue;
        const sum = p + u, s2 = u / sum;
        w.set(H, (w.get(H) || 0) + sum * (s2 < 0.5 ? 2 * s2 : 2 - 2 * s2));
        if (s2 < 0.5) { for (const [b, v] of [...w]) if (body[b]) w.set(b, v * (1 - 2 * s2)); w.delete(U); }
        else { for (const [b] of [...w]) if (body[b]) w.delete(b); w.set(U, sum * (2 * s2 - 1)); }
      }
      const top = [...w].filter(e => e[1] > 1e-5).sort((a, b) => b[1] - a[1]).slice(0, 4), n = top.reduce((a, e) => a + e[1], 0);
      for (let k = 0; k < 4; k++) { si.setComponent(i, k, top[k] ? top[k][0] : 0); sw.setComponent(i, k, top[k] ? top[k][1] / n : 0); }
    }
    si.needsUpdate = sw.needsUpdate = true;
  }
}
// 肩膀中間那根：每次算位置（畫之前、或任何 updateMatrixWorld）都自己轉到上臂的一半 → 擺好動作之後才再轉上臂的地方（第一人稱推開手臂、道具、大廳）也會跟上，不用每處都補
//   複製人物時骨頭的這個設定不會跟著複製，每個人物要再接一次（makeReal）
function halfShoulderLink(B) {
  for (const sd of ['l', 'r']) {
    const h = B['upperarmhalf_' + sd], ua = B['upperarm_' + sd]; if (!h || !ua) continue;
    h.updateMatrix = function () { this.quaternion.copy(ua.userData.rest).slerp(ua.quaternion, 0.5); THREE.Object3D.prototype.updateMatrix.call(this); };
  }
}
// 每格大腿擺好之後：中間那根轉一半
export function halfHips(B) {
  for (const sd of ['l', 'r']) { const h = B['thighhalf_' + sd], th = B['thigh_' + sd]; if (h) { h.quaternion.copy(th.userData.rest).slerp(th.quaternion, 0.5); h.updateMatrixWorld(true); } }
}
// 球衣：放鬆（沿法線外推，下擺多）、側邊線用的座標、晃動權重
async function jerseyPrep(T, o) {
  const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
  const bn = o.skeleton.bones.map(b => b.name), perM = 1 / o.matrixWorld.getMaxScaleOnAxis();
  let y0 = 1e9, y1 = -1e9; const ref = T.parts.jersey.geometry.attributes.position; /* 上下範圍都照短袖那件量（長袖的袖口可能比下擺低） */ for (let i = 0; i < ref.count; i++) { const y = ref.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const Hh = y1 - y0, sway = new Float32Array(n), tt = new Float32Array(n), arm = new Float32Array(n); let cz = 0, cn = 0;
  for (let i = 0; i < n; i++) {
    let a = 0; for (let k = 0; k < 4; k++) if (/upperarm|lowerarm|hand/.test(bn[si.getComponent(i, k)] || '')) a += sw.getComponent(i, k);
    arm[i] = a; tt[i] = 1 - a; if (a < 0.2) { cz += pos.getZ(i); cn++; }
    const low = 1 - Math.max(0, Math.min(1, (pos.getY(i) - y0) / (Hh * 0.6))), push = (0.006 + 0.012 * low) * (1 - a) * perM;
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * push, pos.getY(i), pos.getZ(i) + nor.getZ(i) * push);
    sway[i] = low ** 1.25 * (1 - a);
  }
  cz /= Math.max(1, cn);
  // 布不貼身（12-13）；胸口上緣以下才拉平
  const sh0 = wpos(T.B.upperarm_l).applyMatrix4(o.matrixWorld.clone().invert()), my = sh0.y; looseTop(T, g, arm, sh0); await tplRest();
  const room = await drapeJersey(g, arm, { cz, y0, yT: y1 - 0.05 * perM, yA: my - 0.1 * perM, k: 1 / perM, waist: T.parts.jersey.userData.waist ? WAIST : null }, tplRest);
  // 貼圖一圈在模型上多寬：畫布寬是高的兩倍 → 兩倍高（字的寬高比例才會跟設計的一樣）
  const vh = flatV(g, arm, y1 - 0.1 * perM, y1 - 0.03 * perM); if (o === T.parts.jersey) T.jerseyW = 2 * vh; looseHem(T, g, arm, y0, cz);   /* 貼圖位置定好才加長，號碼才不會跟著放大 */
  const tp = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { tp[i * 3] = pos.getX(i); tp[i * 3 + 1] = pos.getY(i); tp[i * 3 + 2] = pos.getZ(i) - cz; }
  pos.needsUpdate = true; g.computeBoundingSphere(); await tplRest();
  clothAttrs(T, g, wpos(T.B.upperarm_l).applyMatrix4(o.matrixWorld.clone().invert()), cz);
  { const S = new Float32Array(n * 3); for (let i = 0; i < n; i++) S[i * 3] = sway[i]; g.setAttribute('sway', new THREE.BufferAttribute(S, 3)); g.userData.room = room.map((v) => v * 0.8 * perM); } g.setAttribute('tp', new THREE.BufferAttribute(tp, 3)); g.setAttribute('tt', new THREE.BufferAttribute(tt, 1));
}
// 球衣材質：側邊線（照繞身體的角度畫）＋衣服會動（js/cloth-move.js）
// 2026-12-02（使用者：蹲下來褲子還會穿出衣服）：下擺整片一起位移，身體後面的布會被推進身體裡最多 2.2 公分 → 拿掉往身體裡推的部分，只往外飄或貼著身體滑
// swn＝每個點的布朝外的方向：取周圍 3 公分的平均（內外兩層、屁股中間左右兩邊方向一致，布才會一起動、不會裂開）
function swayNormals(T, o) {
  const g = o.geometry, p = g.attributes.position, nor = g.attributes.normal, tp = g.attributes.tp, sway = g.attributes.sway, n = p.count, out = new Float32Array(n * 3), Rr = 0.03 / T.k, ids = [];
  const raw = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = nor.getX(i) * tp.getX(i) + nor.getZ(i) * tp.getZ(i) < 0 ? -1 : 1; raw[i * 3] = nor.getX(i) * k; raw[i * 3 + 1] = nor.getY(i) * k; raw[i * 3 + 2] = nor.getZ(i) * k;
    if (sway.getX(i) > 1e-4) ids.push(i); else out.set(raw.subarray(i * 3, i * 3 + 3), i * 3);
  }
  // 12-27 褲頭以下：布和身體中間還有褲子，最多貼回去 2 公釐（以前照身體算，下擺動得多時褲子會從後面穿出來）；褲頭以上 6 公分內慢慢放回原本的餘量
  const q = T.parts.shorts.geometry.attributes.position; let yW = -1e9; for (let i = 0; i < q.count; i++) yW = Math.max(yW, q.getY(i));
  const slack = (i) => { const r = g.userData.room[i], f = hemAmt(0, 0.06, (p.getY(i) - yW) * T.k), m = Math.min(r, 0.002 / T.k); return m + (r - m) * f; };
  // 12-29 只跟附近的點比：照 3 公分一格分好，只看隔壁的格子（以前每個點跟全部點比，慢手機一件衣服 0.1 秒）。照原本的先後加，結果一個位元都不差
  const X = Float64Array.from(ids, (i) => p.getX(i)), Y = Float64Array.from(ids, (i) => p.getY(i)), Z = Float64Array.from(ids, (i) => p.getZ(i)), box = new Map(), cel = (v) => Math.floor(v / Rr), key = (a, b, c) => (a * 4096 + b) * 4096 + c;
  ids.forEach((_, m) => { const q = key(cel(X[m]), cel(Y[m]), cel(Z[m])), L = box.get(q); L ? L.push(m) : box.set(q, [m]); });
  const near = []; let nq = null;
  for (let m = 0; m < ids.length; m++) {
    const i = ids[m], a = cel(X[m]), b = cel(Y[m]), c = cel(Z[m]), q = key(a, b, c); let x = 0, y = 0, z = 0;   /* y 最後不用：布只往水平推，下擺一圈才會一樣高 */
    if (q !== nq) { nq = q; near.length = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) { const L = box.get(key(a + u, b + v, c + w)); if (L) for (const e of L) near.push(e); } near.sort((e, f) => e - f); }
    for (const e of near) { const j = ids[e]; const dx = X[e] - X[m], dy = Y[e] - Y[m], dz = Z[e] - Z[m], w = 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / Rr; if (w <= 0) continue; x += raw[j * 3] * w; y += raw[j * 3 + 1] * w; z += raw[j * 3 + 2] * w; }
    y = 0; const L = (Math.hypot(x, z) || 1) / Math.max(1e-4, slack(i)); out[i * 3] = x / L; out[i * 3 + 1] = y / L; out[i * 3 + 2] = z / L;
  }
  delete g.userData.room;
  g.setAttribute('swn', new THREE.BufferAttribute(out, 3));
}
const moveVert = (sh, U) => { for (const k of MOVE_U) sh.uniforms[k] = U[k]; sh.vertexShader = MOVE_HEAD + sh.vertexShader.replace('#include <skinning_vertex>', MOVE_GLSL); };
// 從下擺看進去：衣服底下的肚子沒有做皮膚（被衣服蓋住，刪掉了），會一路看到脖子外面 → 肚子的高度用裡層那一圈拉一片蓋住（暗的）
function hemPlug(o, k) {
  const g = o.geometry, tp = g.attributes.tp, cl = g.attributes.cl, tt = g.attributes.tt, N = 28, ring = []; for (let a = 0; a < N; a++) { const q = a / N * Math.PI * 2, dx = Math.sin(q), dz = Math.cos(q); let b = -1, m = 1e9; for (let i = tp.count >> 1; i < tp.count; i++) { if (tt.getX(i) < 0.95) continue; const h = Math.abs(cl.getZ(i) - 0.2); if (h > 0.03) continue; const x = tp.getX(i), z = tp.getZ(i), r = Math.hypot(x, z), e = h * 2 + (1 - (x * dx + z * dz) / r) * 4; if (e < m) { m = e; b = i; } } if (b >= 0 && ring[ring.length - 1] !== b && ring[0] !== b) ring.push(b); }
  if (ring.length < 6) return; const n = tp.count, w = new Map(); for (const i of ring) for (let c = 0; c < 4; c++) { const v = g.attributes.skinWeight.getComponent(i, c), b = g.attributes.skinIndex.getComponent(i, c); if (v > 0) w.set(b, (w.get(b) || 0) + v); } const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0); while (top.length < 4) top.push([0, 0]);
  for (const [name, A] of Object.entries(g.attributes)) { const s = A.itemSize, out = new (name === 'skinIndex' ? Uint16Array : Float32Array)((n + 1) * s); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) out[i * s + c] = A.getComponent(i, c);
    for (let c = 0; c < s; c++) out[n * s + c] = name === 'skinIndex' ? top[c][0] : name === 'skinWeight' ? top[c][1] / sum : name === 'normal' ? (c === 1 ? -1 : 0) : name === 'sway' ? 0 : name === 'cl' ? (c === 3 ? 1 : 0.2) : ring.reduce((a, i) => a + A.getComponent(i, c), 0) / ring.length; g.setAttribute(name, new THREE.BufferAttribute(out, s)); }
  const ix = [...g.index.array], P = g.attributes.position, up = (a, b) => { const ax = P.getX(a) - P.getX(n), az = P.getZ(a) - P.getZ(n), bx = P.getX(b) - P.getX(n), bz = P.getZ(b) - P.getZ(n); return az * bx - ax * bz; }; ring.forEach((a, j) => { const b = ring[(j + 1) % ring.length]; if (up(a, b) > 0) ix.push(n, b, a); else ix.push(n, a, b); }); g.setIndex(ix);
}
// 袖口、褲管：離邊緣多近動多少（模板做一次，四種袖型都帶著走）
function limbPrep(T) {
  const at = (o, n) => wpos(T.B[n]).applyMatrix4(o.matrixWorld.clone().invert()), J = (o, a, b) => ['l', 'r'].map((s) => [at(o, a + s), at(o, b + s)]);
  for (const o of [T.parts.jersey, T.parts.jerseyLong]) if (o) { const g = o.geometry, cl = g.attributes.cl, tt = g.attributes.tt, m = o === T.parts.jersey ? 1 : 0.4; limbSway(g, J(o, 'upperarm_', 'lowerarm_'), (i) => m * hemAmt(0.5, 0.95, 1 - tt.getX(i)) * (1 - hemAmt(0, 0.13, cl.getY(i))), 0.014 * m / T.k); legRoom(g, J(o, 'thigh_', 'calf_'), 0.16 / T.k); hemPlug(o, T.k); }
  { const o = T.parts.shorts, g = o.geometry, p = g.attributes.position; let y0 = 1e9; for (let i = 0; i < p.count; i++) y0 = Math.min(y0, p.getY(i)); limbSway(g, J(o, 'thigh_', 'calf_'), (i) => (1 - hemAmt(0, 0.15, (p.getY(i) - y0) * T.k)) * hemAmt(0, 0.03, Math.abs(p.getX(i)) * T.k), 0.02 / T.k); }
}
// 球褲：褲管會動；顏色、貼圖照原本的
function shortsMats(R) {
  const U = R.sU = moveUniforms(), m = toon({ map: R.sho.t, side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { moveVert(sh, U); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.32, 0.31, 0.36);'); }; m.customProgramCacheKey = () => 'realShorts';
  const ol = olMat(new THREE.MeshBasicMaterial({ color: 0x2A1E1C, side: THREE.BackSide })); ol.onBeforeCompile = (sh) => { moveVert(sh, U); olShader(sh, 0.0022, 'objectNormal'); }; ol.customProgramCacheKey = () => 'realShortsOl';
  return { m, ol };
}
function jerseyMats(R) {
  const U = R.jU = { uTrim: { value: new THREE.Color() }, uSide: { value: 0.07 }, ...moveUniforms(), uSlv: { value: new THREE.Color() }, uFlat: { value: R.T.jerseyW || 1 }, ...clothUniforms(R.T) };
  const patch = (sh, frag) => {
    moveVert(sh, U);
    if (!frag) return;
    Object.assign(sh.uniforms, { uTrim: U.uTrim, uSide: U.uSide, uSlv: U.uSlv, uFlat: U.uFlat }); for (const k of ['uFold', 'uPit', 'uCk', 'uKit', 'uCuffC', 'uSeam']) sh.uniforms[k] = U[k];
    sh.vertexShader = 'attribute vec3 tp;\nattribute vec4 cl;\nattribute float tt;\nattribute float edge;\nvarying vec4 vCl;\nvarying vec3 vTp;\nvarying float vTt;\nvarying float vEdge;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTp = tp; vTt = tt; vEdge = edge; vCl = cl;');
    sh.fragmentShader = 'uniform vec3 uTrim, uSlv;\nuniform float uSide, uFlat;\nvarying vec3 vTp;\nvarying float vTt;\nvarying float vEdge;\n' + CLOTH_HEAD + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + CLOTH_NORMAL).replace('#include <map_fragment>', `
      #ifdef USE_MAP
        /* 模型的貼圖是照繞身體的角度貼的，背比較平，字會被擠窄 → 正面、背面照真正的寬度平平貼上去，越靠近側邊越接回角度，前後才接得起來（12-13 基本球衣也一樣，以前只有球隊設計）；袖子照原本 */
        float aF = atan(abs(vTp.x), abs(vTp.z)) / 1.570796, off = mix(abs(vTp.x) / uFlat, 0.25 * aF, smoothstep(0.6, 1.0, aF)) * sign(vTp.x);
        vec2 dUv = vec2(vTp.z >= 0.0 ? 0.75 + off : 0.25 - off, vMapUv.y), gx = dFdx(dUv), gy = dFdy(dUv);
        gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);   /* 左右接起來的地方會跳一整圈，扣掉才不會出現一條線 */
        diffuseColor *= textureGrad(map, dUv, gx, gy);
      #endif
      float sideD = abs(abs(atan(vTp.x, vTp.z)) - 1.5708);
      float side = (1.0 - smoothstep(uSide - 0.012, uSide + 0.012, sideD)) * smoothstep(0.6, 0.85, vTt) * (1.0 - smoothstep(uPit.y - 0.03, uPit.y, vTp.y));   /* 側邊線只到腋下，不畫到肩膀上 */
      side = max(side, 1.0 - smoothstep(${(TRIM_W - 0.001).toFixed(4)}, ${(TRIM_W + 0.001).toFixed(4)}, vEdge));   /* 無袖的袖洞滾邊 */
      diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, side);
${CLOTH_COLOR}`);
  };
  const m = toon({ map: R.jer.t }); m.onBeforeCompile = (sh, r) => { foldSoft(r); patch(sh, true); }; m.customProgramCacheKey = () => 'realJersey';   // 布有裡外兩層：只畫朝外的那一面（裡層只有從下擺、袖口看進去才看得到），動起來兩層擠在一起也不會穿出來
  const ol = olMat(new THREE.MeshBasicMaterial({ color: 0x2A1E1C, side: THREE.BackSide }));
  ol.onBeforeCompile = sh => { patch(sh, false); olShader(sh, 0.0022, 'objectNormal'); sh.vertexShader = 'attribute vec4 cl;\nvarying float vIn;\n' + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n vIn = cl.w;'); sh.fragmentShader = 'varying float vIn;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vIn > 0.5) discard;'); };   /* 裡層不用黑邊（會從領口透出來） */
  ol.customProgramCacheKey = () => 'realJerseyOl';
  return { m, ol };
}
// 護膝、襪子：從腿的網格取那一圈往外推（幾何每個性別做一次）
async function gearPrep(T) {
  const H = T.parts.Human, g = H.geometry, pos = g.attributes.position.array, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bn = H.skeleton.bones.map(b => b.name), n = si.count;
  const wOf = (i, name) => { let w = 0; for (let k = 0; k < 4; k++) if (bn[si.getComponent(i, k)] === name) w += sw.getComponent(i, k); return w; };
  const leg = {};
  for (const sd of ['l', 'r']) { let ky = 0, kc = 0, ay = 1e9; for (let i = 0; i < n; i++) { const th = wOf(i, 'thigh_' + sd), ca = wOf(i, 'calf_' + sd), fo = wOf(i, 'foot_' + sd); if (th > 0.3 && ca > 0.3) { ky += pos[i * 3 + 1]; kc++; } if (ca + fo > 0.6) ay = Math.min(ay, pos[i * 3 + 1]); } leg[sd] = { knee: ky / kc, ankle: ay }; }
  const side = i => (pos[i * 3] > 0 ? 'l' : 'r'), legW = i => { const sd = side(i); return wOf(i, 'thigh_' + sd) + wOf(i, 'calf_' + sd) + wOf(i, 'foot_' + sd); };
  // 往外推的方向：同一個位置的頂點（模型接縫處會拆成好幾個、法線不同）用同一個平均方向，不然推出去會裂開，護膝邊緣出現缺角、階梯（12-11 使用者：護膝有一點破圖）
  const SN = new Float32Array(n * 3), key = i => Math.round(pos[i * 3] * 2e4) + ',' + Math.round(pos[i * 3 + 1] * 2e4) + ',' + Math.round(pos[i * 3 + 2] * 2e4), grp = new Map();
  for (let i = 0; i < n; i++) { const k = key(i); let a = grp.get(k); if (!a) grp.set(k, a = [0, 0, 0, []]); for (let c = 0; c < 3; c++) a[c] += nor.array[i * 3 + c]; a[3].push(i); }
  for (const [x, y, z, ids] of grp.values()) { const L = Math.hypot(x, y, z) || 1; for (const i of ids) SN.set([x / L, y / L, z / L], i * 3); }
  // 每一點在腿的哪一面（從腿中間看出去，前面＝0）：畫織紋、軟墊要用（12-26），護膝襪子共用一份
  const GD = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  for (const sd of ['l', 'r']) { const { knee, ankle } = leg[sd], sp = knee - ankle, mid = (y) => { const a = [9e9, -9e9, 9e9, -9e9]; for (let i = 0; i < n; i++) { if (side(i) !== sd || legW(i) <= 0.5 || Math.abs(pos[i * 3 + 1] - y) > sp * 0.06) continue; const x = pos[i * 3], z = pos[i * 3 + 2]; a[0] = Math.min(a[0], x); a[1] = Math.max(a[1], x); a[2] = Math.min(a[2], z); a[3] = Math.max(a[3], z); } return [(a[0] + a[1]) / 2, (a[2] + a[3]) / 2]; };
    const y0 = ankle + sp * 0.25, A0 = mid(y0), B0 = mid(knee); for (let i = 0; i < n; i++) { if (side(i) !== sd || legW(i) <= 0.2) continue; const t = (pos[i * 3 + 1] - y0) / (knee - y0); GD.setXY(i, pos[i * 3] - A0[0] - (B0[0] - A0[0]) * t, pos[i * 3 + 2] - A0[1] - (B0[1] - A0[1]) * t); } }   // 中心線：小腿下面到膝蓋拉一條直線
  await tplRest(); const shell = (lo, hi, off) => {
    const ng = new THREE.BufferGeometry(), P = new Float32Array(n * 3), GY = new Float32Array(n);
    for (let i = 0; i < n; i++) { GY[i] = pos[i * 3 + 1]; const o = typeof off === 'function' ? off(i) : off; for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[i * 3 + k] + SN[i * 3 + k] * o; }   // off 可以給函式：每一點推出去不一樣多（雪靴靴筒往上張開、毛毛靴口凹凸）
    ng.setAttribute('position', new THREE.BufferAttribute(P, 3)); ng.setAttribute('gy', new THREE.BufferAttribute(GY, 1)); ng.setAttribute('gd', GD); ng.setAttribute('normal', nor); ng.setAttribute('skinIndex', si); ng.setAttribute('skinWeight', sw);
    const mg = Math.max((hi - lo) * 0.25, 0.08), ok = i => legW(i) > 0.5 && pos[i * 3 + 1] > lo - mg && pos[i * 3 + 1] < hi + mg, idx = g.index.array, out = [];
    for (let t = 0; t < idx.length; t += 3) if (ok(idx[t]) && ok(idx[t + 1]) && ok(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
    ng.setIndex(out); return { geo: ng, lo, hi };   // 上面 mg 至少 8 cm：跨在上下邊緣的三角形也收進來（腿的面一片約 4 cm），邊緣交給 clipToon 照 gy 切成直線（12-11 原本 3.5 cm 會整片丟掉 → 護膝邊緣鋸齒、缺角）
  };
  const span = leg.l.knee - leg.l.ankle, K = (leg.l.knee + leg.r.knee) / 2, A = (leg.l.ankle + leg.r.ankle) / 2;
  T.knee = shell(K - span * 0.17, K + span * 0.13, span * 0.03);
  T.socks = [0.2, 0.45, 0.78].map(h => shell(A - span * 0.3, A + span * h, span * 0.022));
  T.ankle = shell(A - span * 0.06, A + span * 0.17, span * 0.04);
  await tplRest(); { // 12-21 雪靴：靴筒從鞋子裡一路到小腿 4 成高、越上面越張開；靴口一圈毛，每一點推出去的距離用位置算雜訊 → 毛毛凹凸
    const top = A + span * 0.4, fz = (i) => { const x = pos[i * 3] * 420, y = pos[i * 3 + 1] * 520, z = pos[i * 3 + 2] * 460, h = Math.sin(x * 1.7 + z * 2.3) * Math.sin(y * 1.9 + x) * Math.sin(z * 2.9 - y * 1.3); return h; };
    // 12-22 使用者「鞋子沒做好」：靴口以前是腿的網格往外推的一圈直筒（上下邊切平像紙、腿的網格太粗做不出圓的、毛的雜訊太深 → 靴筒從裡面戳出來一塊咖啡色）
    //   → 靴口改成另外做的一圈圓滾滾毛邊（bootCuff），壓在靴筒上緣外面
    const cl = (x) => Math.max(0, Math.min(1, x));
    T.boot = shell(A - span * 0.3, top, (i) => span * (0.05 + 0.016 * cl((pos[i * 3 + 1] - A) / (top - A)) ** 1.5));
    T.bootFur = bootCuff(pos, n, bn, si, sw, top, span, side, legW);
  }   // 12-15 護踝：套在襪子外面
  // 12-15 手臂配件（袖套、護肘、手指膠帶）：手臂在模型原本的姿勢是彎的，改用「從手肘量起、沿著手臂的距離」切（往肩膀是負的、往手腕是正的）
  const cen = (f) => { const c = V(0, 0, 0); let k = 0; for (let i = 0; i < n; i++) if (f(i)) { c.x += pos[i * 3]; c.y += pos[i * 3 + 1]; c.z += pos[i * 3 + 2]; k++; } return k ? c.multiplyScalar(1 / k) : null; };
  const shellG = (G, okW, lo, hi, off, gd) => {
    const ng = new THREE.BufferGeometry(), P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = pos[i * 3 + k] + SN[i * 3 + k] * off;
    ng.setAttribute('position', new THREE.BufferAttribute(P, 3)); ng.setAttribute('gy', new THREE.BufferAttribute(G, 1)); ng.setAttribute('gd', gd); ng.setAttribute('normal', nor); ng.setAttribute('skinIndex', si); ng.setAttribute('skinWeight', sw);
    const mg = (hi - lo) * 0.25 + off * 2, ok = i => okW(i) && G[i] > lo - mg && G[i] < hi + mg, idx = g.index.array, out = [];
    for (let t = 0; t < idx.length; t += 3) if (ok(idx[t]) && ok(idx[t + 1]) && ok(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
    ng.setIndex(out); return { geo: ng, lo, hi };
  };
  T.arm = {};
  for (const sd of ['l', 'r']) { await tplRest();
    const U = 'upperarm_' + sd, Lw = 'lowerarm_' + sd, Hd = 'hand_' + sd;
    const E = cen(i => wOf(i, U) > 0.3 && wOf(i, Lw) > 0.3), Wr = cen(i => wOf(i, Lw) > 0.3 && wOf(i, Hd) > 0.3), Sh = cen(i => wOf(i, 'clavicle_' + sd) > 0.15 && wOf(i, U) > 0.15);
    if (!E || !Wr || !Sh) continue;
    const dU = E.clone().sub(Sh).normalize(), dL = Wr.clone().sub(E).normalize(), F = Wr.distanceTo(E), G = new Float32Array(n), AW = new Float32Array(n), q = V(0, 0, 0), gd = new THREE.BufferAttribute(new Float32Array(n * 2), 2), Z = V(0, 0, 1), eL = Z.clone().addScaledVector(dL, -dL.z).normalize(), eU = Z.clone().addScaledVector(dU, -dU.z).normalize(), sL = eL.clone().cross(dL), sU = eU.clone().cross(dU);
    for (let i = 0; i < n; i++) {
      const wu = wOf(i, U), wl = wOf(i, Lw) + wOf(i, Hd), w = wu + wl; AW[i] = w; if (w < 0.01) continue;
      q.set(pos[i * 3] - E.x, pos[i * 3 + 1] - E.y, pos[i * 3 + 2] - E.z); G[i] = (wu * q.dot(dU) + wl * q.dot(dL)) / w; gd.setXY(i, (wu * q.dot(sU) + wl * q.dot(sL)) / w, (wu * q.dot(eU) + wl * q.dot(eL)) / w);
    }
    const fing = i => wOf(i, 'middle_01_' + sd) + wOf(i, 'middle_02_' + sd) + wOf(i, 'ring_01_' + sd) + wOf(i, 'ring_02_' + sd) > 0.6;
    T.arm[sd] = {
      sleeve: shellG(G, i => AW[i] > 0.6, -0.72 * F, 0.97 * F, F * 0.012, gd),
      elbow: shellG(G, i => AW[i] > 0.6, -0.16 * F, 0.19 * F, F * 0.04, gd),
      tape: shellG(new Float32Array(n), fing, -1, 1, F * 0.008, gd),
    };
  }
}
function clipToon(lo, hi, color, kind = 3, k = 1) {
  const m = toon({ color }), U = gearUniforms(kind, k); m.onBeforeCompile = (sh, r) => { foldSoft(r);
    Object.assign(sh.uniforms, U); sh.uniforms.uLo = { value: lo }; sh.uniforms.uHi = { value: hi };
    sh.vertexShader = 'attribute float gy;\nattribute vec2 gd;\nvarying float vGy;\nvarying vec2 vGd;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGy = gy; vGd = gd;');
    sh.fragmentShader = 'varying float vGy;\nuniform float uLo, uHi;\n' + GEAR_HEAD + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vGy < uLo || vGy > uHi) discard;').replace('#include <map_fragment>', '#include <map_fragment>' + GEAR_COLOR).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + GEAR_NORMAL);
  }; m.userData.clip = { lo, hi }; m.customProgramCacheKey = () => 'gear'; return m;   // 上下邊界本來就是參數，護膝、襪子共用一個著色程式
}

// ---------- VRoid 頭 ----------
const VROID = {};
// 12-20 手機顯示記憶體：每個頭的模型檔各自包一份眼白、反光、睫毛線、眉毛圖，內容常常一模一樣 → 照圖檔內容認，一樣的共用同一張
//   （灰階版 GRAY 是照貼圖記的，跟著只做一次）。貼圖設定不同的不併
const SAME_MAP = new Map();
async function shareMaps(g) {
  const P = g.parser, mats = new Set(); g.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.map) mats.add(m); });
  for (const m of mats) {
    const t = m.map, i = P.associations.get(t)?.textures, src = i == null ? null : P.json.images?.[P.json.textures[i].source ?? Object.values(P.json.textures[i].extensions || {}).find((e) => e.source != null)?.source];   /* webp 圖的編號寫在擴充欄位 */
    if (!src || src.bufferView == null) continue;
    const b = new Uint8Array(await P.getDependency('bufferView', src.bufferView)); let h = 0x811c9dc5;
    for (let k = 0; k < b.length; k++) h = Math.imul(h ^ b[k], 0x01000193);
    const key = [b.length, h >>> 0, t.flipY, t.colorSpace, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.channel, t.offset.x, t.offset.y, t.repeat.x, t.repeat.y, t.rotation].join('|');
    const first = SAME_MAP.get(key); if (first) m.map = first; else SAME_MAP.set(key, t);
  }
}
function loadVroid(url) {
  if (VROID[url]) return VROID[url];
  return (VROID[url] = (async () => {
    // 12-20 手機讀貼圖小一半的版本（tools/make-phone-textures.py），省顯示記憶體；讀不到照舊讀原檔
    const g = await (SMALL_GPU ? loadGlb(asset(url.replace(/\.glb(?=$|\?)/, '.phone.glb'))).catch(() => loadGlb(asset(url))) : loadGlb(asset(url))); await realBreath(); const s = g.scene; s.updateMatrixWorld(true);
    try { await shareMaps(g); } catch (e) { console.warn('[共用貼圖]', e); }   /* 認不出來就照舊各用各的 */
    const face = [], groups = new Map(), caps = [], skinBox = new THREE.Box3();
    // 12-28 手機省記憶體：每顆頭 50 多種表情形狀只有組臉時的眉毛（BRW_）會讀，其他的（連同全部的法線）載完就丟；以前一直留著，6 對 6 約 22 MB，而且每組一張臉都先整份複製一次
    const BRW = Object.entries(VROID_MORPHS[url.replace(/^.*\/|\.glb$/g, '')] || {}).filter(([k]) => k.startsWith('BRW_')).map(([, i]) => i);
    s.traverse(o => {
      if (!o.isMesh) return; const mn = o.material.name || '', ms = o.geometry.morphAttributes.position; o.geometry.morphAttributes = {};
      if (/^Facebaked/.test(o.name)) {
        face.push({ mo: ms && /FaceBrow/.test(mn) ? Object.fromEntries(BRW.filter(i => ms[i]).map(i => [i, ms[i]])) : null, geo: o.geometry, mat: o.material, mn, kind: /SKIN/.test(mn) ? 'skin' : /FaceBrow/.test(mn) ? 'brow' : /EyeWhite/.test(mn) ? 'white' : /EyeIris/.test(mn) ? 'iris' : /Highlight/.test(mn) ? 'hl' : 'line' });
        if (/Face_00_SKIN/.test(mn) && o.geometry.index) { const p = o.geometry.attributes.position, ix = o.geometry.index.array, v = new THREE.Vector3(); for (let k = 0; k < ix.length; k++) skinBox.expandByPoint(v.fromBufferAttribute(p, ix[k])); }
      } else if (/HAIR/i.test(mn) && o.geometry.index) {
        if (/HairBack/.test(mn)) { caps.push(o); return; }   // 頭皮那層（髮型的底）：混搭時算「後面」
        const key = o.geometry.attributes.position; let gp = groups.get(key); if (!gp) groups.set(key, gp = { src: o, parts: [] }); gp.parts.push({ mn, idx: [...o.geometry.index.array] });
      }
    });
    const mkGeo = (src, idx) => { const hg = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) if (src.geometry.attributes[k]) hg.setAttribute(k, src.geometry.attributes[k]); hg.setIndex(idx); return hg; };
    const hair = [];
    for (const { src, parts } of groups.values()) for (const p of parts) hair.push({ geo: mkGeo(src, p.idx), mat: src.material, mname: p.mn, idx: p.idx });
    for (const o of caps) hair.push({ geo: o.geometry, mat: o.material, mname: o.material.name || '', cap: true });
    return { face, hair, skinBox };
  })());
}
// 頭髮拆成「前面瀏海」和「後面」：一撮一撮（相連的三角形，位置相同的點當同一點）照重心分；VRoid 頭朝 -Z
function splitHair(D) {
  if (D.split) return D.split;
  const sb = D.skinBox, cz = (sb.min.z + sb.max.z) / 2, dz = sb.max.z - sb.min.z, eyeY = sb.min.y + (sb.max.y - sb.min.y) * 0.42;
  const front = [], back = [];
  for (const h of D.hair) {
    if (h.cap) { back.push(h); continue; }
    const pos = h.geo.attributes.position, idx = h.idx, n = pos.count, par = new Int32Array(n); for (let k = 0; k < n; k++) par[k] = k;
    const find = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const weld = new Map(); for (let k = 0; k < n; k++) { const key = Math.round(pos.getX(k) * 2e4) + ',' + Math.round(pos.getY(k) * 2e4) + ',' + Math.round(pos.getZ(k) * 2e4); const w = weld.get(key); if (w == null) weld.set(key, k); else uni(k, w); }
    for (let t = 0; t < idx.length; t += 3) { uni(idx[t], idx[t + 1]); uni(idx[t], idx[t + 2]); }
    const acc = new Map(); for (let t = 0; t < idx.length; t++) { const k = idx[t], r = find(k); let A = acc.get(r); if (!A) acc.set(r, A = { z: 0, y: 0, c: 0 }); A.z += pos.getZ(k); A.y += pos.getY(k); A.c++; }
    const isFront = (r) => { const A = acc.get(r), z = A.z / A.c, y = A.y / A.c; return z < cz - dz * HAIR_SPLIT.z && y > eyeY - dz * HAIR_SPLIT.y; };
    const fi = [], bi = []; for (let t = 0; t < idx.length; t += 3) (isFront(find(idx[t])) ? fi : bi).push(idx[t], idx[t + 1], idx[t + 2]);
    const mk = (ix) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) if (h.geo.attributes[k]) g.setAttribute(k, h.geo.attributes[k]); g.setIndex(ix); return { ...h, geo: g, idx: ix }; };
    if (fi.length) front.push(mk(fi)); if (bi.length) back.push(mk(bi));
  }
  return (D.split = { front, back });
}
export const HAIR_SPLIT = { z: 0.18, y: 0.1 };   // 瀏海判斷：重心比臉中心前面多少（臉深度的比例）、比眼睛高
// 頭放在哪裡（相對頭骨頭）：跟原本的頭一樣大、一樣中心；VRM 0.x 朝 -Z，轉過來。混搭時前、後髮各用自己那顆頭的位置
function headMatrix(T, key, Vd) {
  if (T.heads[key]) return T.heads[key];
  const mb = T.headBox, sb = Vd.skinBox, s = (mb.max.y - mb.min.y) / (sb.max.y - sb.min.y);
  const cm = mb.getCenter(new THREE.Vector3()), cv = sb.getCenter(new THREE.Vector3());
  const rq = T.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI));
  const D = new THREE.Matrix4().compose(cm, rq, V(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-cv.x, -cv.y, -cv.z));
  T.B.head.updateMatrixWorld(true);
  return (T.heads[key] = T.B.head.matrixWorld.clone().invert().multiply(D));
}
// ---------- 臉：臉型（臉那顆頭的皮膚＋嘴，改下巴/臉頰/眼距）＋眼型（任一顆頭的眼睛）＋眉型（任一顆頭的眉毛） ----------
// 2026-11-30 重寫（使用者：眼睛、眉毛穿模在臉裡）。每顆頭的眼眶、眼皮形狀都不一樣，只把眼睛搬過去一定會陷進臉皮 →
//   1. 眼睛整組（眼白、瞳孔、眼線、睫毛）照眼眶的中心搬過去，臉皮的眼眶、周圍的臉面也變成眼睛那顆頭的形狀，再往外平滑接回原本的臉
//   2. 眼睛大小／上揚／眼距／高低、下巴／臉頰寬窄：臉皮和眼睛一起變形（同一個變形套在全部零件上），不會錯開
//   3. 眉毛最後貼在變形好的臉面上：離臉面的距離＝在它自己那顆頭上的距離
const FACE_GEO = new Map();
export let FACE_OUTLINE = 0.0012; export const setFaceOutline = (w) => (FACE_OUTLINE = w);
const isEyePart = (f) => f.kind === 'white' || f.kind === 'iris' || f.kind === 'hl' || /Eyeline|Eyelash/.test(f.mn);
const isHiddenPart = (f) => /EyeExtra/.test(f.mn);   // 特效（愛心眼、眼淚…）平常是收起來的，不畫
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function sideCenters(parts, pick) {
  const c = { 1: V(0, 0, 0), '-1': V(0, 0, 0) }, n = { 1: 0, '-1': 0 }, v = new THREE.Vector3();
  for (const f of parts) if (pick(f)) { const a = f.geo.attributes.position; for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k); const sd = v.x >= 0 ? 1 : -1; c[sd].add(v); n[sd]++; } }
  for (const sd of [1, -1]) c[sd].multiplyScalar(1 / Math.max(1, n[sd])); return c;
}
// 臉面：從頭中間的直軸往外看（角度、高度），最外面那層臉皮離軸多遠；沒有臉皮（眼洞）回傳 null
function faceSurface(pos, index, cz) {
  const n = pos.length / 3, A = new Float32Array(n), Y = new Float32Array(n), Rr = new Float32Array(n), tris = [];
  for (let k = 0; k < n; k++) { const x = pos[k * 3], z = pos[k * 3 + 2] - cz; A[k] = Math.atan2(x, -z); Y[k] = pos[k * 3 + 1]; Rr[k] = Math.hypot(x, z); }
  for (let t = 0; t < index.length; t += 3) { const a = index[t], b = index[t + 1], c = index[t + 2]; if (Math.max(Math.abs(A[a]), Math.abs(A[b]), Math.abs(A[c])) < 1.7) tris.push(a, b, c); }   // 只要正面（臉朝 -Z）
  return (x, y, z) => {
    const an = Math.atan2(x, cz - z); let best = null;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2];
      if ((Y[a] < y && Y[b] < y && Y[c] < y) || (Y[a] > y && Y[b] > y && Y[c] > y)) continue;
      const d = (A[b] - A[a]) * (Y[c] - Y[a]) - (A[c] - A[a]) * (Y[b] - Y[a]); if (Math.abs(d) < 1e-12) continue;
      const u = ((an - A[a]) * (Y[c] - Y[a]) - (A[c] - A[a]) * (y - Y[a])) / d, v = ((A[b] - A[a]) * (y - Y[a]) - (an - A[a]) * (Y[b] - Y[a])) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const r = Rr[a] + u * (Rr[b] - Rr[a]) + v * (Rr[c] - Rr[a]); if (best == null || r > best) best = r;
    }
    return best;
  };
}
const skinOf = (D) => D.face.find(f => /Face_00_SKIN/.test(f.mn)) || D.face.find(f => f.kind === 'skin');
// 眼眶那一圈（臉皮在眼睛位置的洞），從眼頭到眼尾：上半圈、下半圈各取 RIM_N 段（照長度平均分），每顆頭都能一一對應
const RIM_N = 24;
function eyeRims(D) {
  if (D.rims) return D.rims;
  const geo = skinOf(D).geo, p = geo.attributes.position, ix = geo.index.array, id = [], rep = [], M = new Map();
  for (let k = 0; k < p.count; k++) { const key = Math.round(p.getX(k) * 1e5) + ',' + Math.round(p.getY(k) * 1e5) + ',' + Math.round(p.getZ(k) * 1e5); let w = M.get(key); if (w == null) { w = rep.length; M.set(key, w); rep.push(k); } id.push(w); }
  const edges = new Set(), next = new Map(); for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) edges.add(id[ix[t + e]] + '_' + id[ix[t + (e + 1) % 3]]);
  for (const key of edges) { const [a, b] = key.split('_'); if (!edges.has(b + '_' + a)) next.set(+a, +b); }
  const white = sideCenters(D.face, f => f.kind === 'white'), out = {}, seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue; const loop = []; let k = start;
    while (k != null && !seen.has(k)) { seen.add(k); loop.push(new THREE.Vector3().fromBufferAttribute(p, rep[k])); k = next.get(k); }
    if (loop.length < 8) continue;
    const c = loop.reduce((s, v) => s.add(v), V(0, 0, 0)).multiplyScalar(1 / loop.length), sd = c.x >= 0 ? 1 : -1;
    const d = Math.hypot(c.x - white[sd].x, c.y - white[sd].y); if (Math.abs(c.x) > 0.015 && d < 0.02 && (!out[sd] || d < out[sd].d)) out[sd] = { loop, d };
  }
  for (const sd of [1, -1]) {
    const L = out[sd].loop, n = L.length; let i0 = 0, i1 = 0;
    for (let k = 0; k < n; k++) { if (Math.abs(L[k].x) < Math.abs(L[i0].x)) i0 = k; if (Math.abs(L[k].x) > Math.abs(L[i1].x)) i1 = k; }
    const arc = (a, b) => { const r = [L[a]]; for (let k = a; k !== b;) { k = (k + 1) % n; r.push(L[k]); } return r; };
    const res = (arr) => { const len = [0]; for (let k = 1; k < arr.length; k++) len.push(len[k - 1] + arr[k].distanceTo(arr[k - 1])); const o = []; let j = 1; for (let k = 0; k <= RIM_N; k++) { const t = len[len.length - 1] * k / RIM_N; while (j < arr.length - 1 && len[j] < t) j++; o.push(arr[j - 1].clone().lerp(arr[j], (t - len[j - 1]) / Math.max(1e-9, len[j] - len[j - 1]))); } return o; };
    let A = res(arc(i0, i1)), B = res(arc(i1, i0).reverse()); const my = (a) => a.reduce((t, v) => t + v.y, 0);
    if (my(A) < my(B)) [A, B] = [B, A];
    const pts = [...A, ...B.slice(1, -1)];
    out[sd] = { pts, n, c: A[0].clone().add(A[RIM_N]).multiplyScalar(0.5) };   // 中心＝眼頭和眼尾的中間
  }
  return (D.rims = out);
}
const FIT_R = 0.034;   // 眼眶外多遠以內臉面跟著眼睛那顆頭（之後平滑接回）
// 回傳 [{ f, geo, D }]：要畫的臉部零件（幾何已變形好），同一組合只算一次
function buildFace(Df, De, Db, key, P) {
  if (FACE_GEO.has(key)) return FACE_GEO.get(key);
  const fp = P.face || {}, ep = P.eye || {}, bp = P.brow || {}, out = [];
  const sb = Df.skinBox, cz = (sb.min.z + sb.max.z) / 2, rimF = eyeRims(Df), eyeY = (rimF[1].c.y + rimF[-1].c.y) / 2, chinY = sb.min.y, mouthY = eyeY - (eyeY - chinY) * 0.62;
  const scaleOf = (D) => (sb.max.y - sb.min.y) / (D.skinBox.max.y - D.skinBox.min.y);
  const jaw = fp.jaw || 0, chin = fp.chin || 0, cheek = fp.cheek || 0, eg = fp.eg || 0, ey = fp.ey || 0;
  const es = ep.es || 1, ew = (ep.ew || 1) * es, eh = (ep.eh || 1) * es, et = ep.et || 0;
  // 眼睛那顆頭 → 臉那顆頭的座標：大小照頭高，左右各自把眼眶中心對齊
  const sE = scaleOf(De), rimE0 = eyeRims(De), eyeMap = (v, sd) => v.sub(rimE0[sd].c).multiplyScalar(sE).add(rimF[sd].c);
  const same = De === Df, rimE = same ? rimF : { 1: { pts: rimE0[1].pts.map(v => eyeMap(v.clone(), 1)) }, '-1': { pts: rimE0[-1].pts.map(v => eyeMap(v.clone(), -1)) } };
  // 1. 臉皮的眼眶變成眼睛那顆頭的眼眶
  const skF = skinOf(Df), p0 = skF.geo.attributes.position, skinP = new Float32Array(p0.count * 3), v = new THREE.Vector3(), d = new THREE.Vector3();
  for (let k = 0; k < p0.count; k++) { skinP[k * 3] = p0.getX(k); skinP[k * 3 + 1] = p0.getY(k); skinP[k * 3 + 2] = p0.getZ(k); }
  if (!same) {
    const surfF = faceSurface(skinP.slice(), skF.geo.index.array, cz), surfE = {};
    const pe = skinOf(De).geo.attributes.position, ie = skinOf(De).geo.index.array;
    for (const sd of [1, -1]) { const a = new Float32Array(pe.count * 3); for (let k = 0; k < pe.count; k++) { eyeMap(v.fromBufferAttribute(pe, k), sd); a[k * 3] = v.x; a[k * 3 + 1] = v.y; a[k * 3 + 2] = v.z; } surfE[sd] = faceSurface(a, ie, cz); }
    for (let k = 0; k < p0.count; k++) {
      v.fromBufferAttribute(p0, k); const sd = v.x >= 0 ? 1 : -1; if (v.z > cz) continue;
      const F = rimF[sd].pts, Ep = rimE[sd].pts; let near = 1e9, W = 0; d.set(0, 0, 0);
      for (let j = 0; j < F.length; j++) { const q = F[j].distanceToSquared(v), w = 1 / (q * q + 1e-14); near = Math.min(near, q); W += w; d.x += (Ep[j].x - F[j].x) * w; d.y += (Ep[j].y - F[j].y) * w; d.z += (Ep[j].z - F[j].z) * w; }
      near = Math.sqrt(near); if (near > FIT_R) continue;
      const mid = sstep(0, 0.014, Math.abs(v.x)), w = (1 - sstep(0.004, FIT_R, near)) * mid, fit = (1 - sstep(0.014, FIT_R, near)) * mid;
      const r0 = surfF(v.x, v.y, v.z), in0 = r0 == null ? 0 : r0 - Math.hypot(v.x, v.z - cz);   // 原本比臉面凹進去多少（眼眶往裡折的地方）
      v.addScaledVector(d, w / W);
      const r1 = near > 0.0012 && r0 != null ? surfE[sd](v.x, v.y, v.z) : null;
      if (r1 != null) { const r = Math.hypot(v.x, v.z - cz), q = 1 + (r1 - in0 - r) * fit / r; v.x *= q; v.z = cz + (v.z - cz) * q; }
      skinP[k * 3] = v.x; skinP[k * 3 + 1] = v.y; skinP[k * 3 + 2] = v.z;
    }
  }
  // 2. 眼睛形狀＋眼距高低（臉皮跟著一起動，越遠越少），最後是下巴、臉頰；ball＝瞳孔只跟大小，不跟著壓扁（被眼皮遮住）
  const warp = (q, ball) => {
    const sd = q.x >= 0 ? 1 : -1, c = rimF[sd].c, dx = q.x - c.x, dy = q.y - c.y;
    if (q.z < cz) {
      const w = (1 - sstep(0.036, 0.075, Math.hypot(dx, dy * 1.25))) * sstep(0, 0.014, Math.abs(q.x));
      const kx = ball ? es : ew, ky = ball ? es : eh, tx = ball ? 0 : et;
      q.x += w * (dx * (kx - 1) + sd * eg); q.y += w * (dy * (ky - 1) + tx * sd * dx + ey);
    }
    const t = Math.max(0, Math.min(1, (eyeY - 0.01 - q.y) / (eyeY - 0.01 - chinY)));
    const cm = Math.max(0, Math.min(1, (eyeY + 0.01 - q.y) / 0.03)) * Math.max(0, Math.min(1, (q.y - mouthY + 0.02) / 0.03));
    q.x *= 1 + jaw * t * t + cheek * cm;
    if (q.y < mouthY) q.y = mouthY - (mouthY - q.y) * (1 + chin);
    return q;
  };
  const put = (f, D, read, ball) => {
    const g = f.geo.clone(), n = f.geo.attributes.position.count, pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { read(v, k); warp(v, ball); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.morphAttributes = {}; g.computeBoundingSphere(); out.push({ f, geo: g, D }); return pos;
  };
  let skinFinal = null;
  for (const f of Df.face) {
    if (isEyePart(f) || f.kind === 'brow' || isHiddenPart(f)) continue;
    const a = f.geo.attributes.position, pos = put(f, Df, f === skF ? (q, k) => q.fromArray(skinP, k * 3) : (q, k) => q.fromBufferAttribute(a, k));
    if (f === skF) skinFinal = pos;
  }
  for (const f of De.face) if (isEyePart(f)) { const a = f.geo.attributes.position; put(f, De, same ? (q, k) => q.fromBufferAttribute(a, k) : (q, k) => eyeMap(q.fromBufferAttribute(a, k), q.x >= 0 ? 1 : -1), f.kind === 'iris' || f.kind === 'hl'); }
  // 3. 眉毛：位置對準臉那顆頭的眉毛，改形狀（表情形狀先加進去），再貼回臉面
  const bh = bp.bh || 1, bl = bp.bl || 1, bt = bp.bt || 0, by = bp.by || 0, sB = scaleOf(Db), mo = P.morph || [];
  const browF = sideCenters(Df.face, f => f.kind === 'brow'), browB = sideCenters(Db.face, f => f.kind === 'brow');
  const czB = (Db.skinBox.min.z + Db.skinBox.max.z) / 2, skB = skinOf(Db).geo, surfB = faceSurface(skB.attributes.position.array, skB.index.array, czB), surf = faceSurface(skinFinal, skF.geo.index.array, cz);
  for (const f of Db.face) {
    if (f.kind !== 'brow') continue;
    const g = f.geo.clone(), a = f.geo.attributes.position, ms = f.mo, pos = new Float32Array(a.count * 3);   // mo＝這顆頭眉毛的表情形狀（loadVroid 留的）
    for (let k = 0; k < a.count; k++) {
      v.fromBufferAttribute(a, k); const sd = v.x >= 0 ? 1 : -1, rb = surfB(v.x, v.y, v.z), up = (rb == null ? 0.001 : Math.hypot(v.x, v.z - czB) - rb) * sB;
      if (ms) for (const [i, w] of mo) if (ms[i]) { d.fromBufferAttribute(ms[i], k); v.addScaledVector(d, w); }
      d.copy(v).sub(browB[sd]).multiplyScalar(sB); d.x *= bl; d.y *= bh; d.y += bt * sd * d.x;
      v.copy(browF[sd]).add(d); v.x += sd * eg * 0.6; v.y += by + ey * 0.6;
      const r1 = surf(v.x, v.y, v.z); if (r1 != null) { const q = (r1 + Math.max(0.0007, Math.min(0.003, up))) / Math.hypot(v.x, v.z - cz); v.x *= q; v.z = cz + (v.z - cz) * q; }
      pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.morphAttributes = {}; g.computeBoundingSphere(); out.push({ f, geo: g, D: Db });
  }
  if (EYE_ON()) { const R2 = {}; for (const sd of [1, -1]) R2[sd] = { pts: rimE[sd].pts.map((q) => warp(q.clone(), false)) }; lidMorph(out, R2, RIM_N); }
  FACE_GEO.set(key, out); return out;
}
const VMAT = (m) => { const t = toon({ map: m.map || null, color: 0xffffff, transparent: !!m.transparent, alphaTest: m.alphaTest || 0, depthWrite: !m.transparent, side: m.side, forceSinglePass: true }); /* forceSinglePass：半透明＋雙面的薄片（眉毛、睫毛）一次畫完；預設分正反面畫兩次，每格每片都要重查兩次著色程式 */ if (t.map) t.map.colorSpace = THREE.SRGBColorSpace; return t; };
// L.vhead 臉型（REAL_FACES）、L.vhair 髮型（REAL_HAIRS）、L.veye 眼型（REAL_EYES）、L.vbrow 眉型（REAL_BROWS）
const faceOf = (s, i) => REAL_FACES[s][i] || REAL_FACES[s].find(Boolean);
const hairOf = (s, i) => { let h = REAL_HAIRS[s][i]; if (h && h.to != null) h = REAL_HAIRS[s][h.to]; return h && (h.a || h.f) ? h : REAL_HAIRS[s][0]; };   // 拿掉的髮型（to）直接換成替代那款，不會變光頭
function headSet(s, L) {
  const F = faceOf(s, L.vhead), Hf = REAL_HEADS[s][F.head], E = REAL_EYES[L.veye | 0] || REAL_EYES[0], Bw = REAL_BROWS[L.vbrow | 0] || REAL_BROWS[0], H = hairOf(s, L.vhair);
  return { F, Hf, E, Bw, H, He: E.src ? headRef(E.src) : Hf, Hb: Bw.src ? headRef(Bw.src) : Hf, hairHeads: (H.a ? [H.a] : [H.f, H.b]).map(headRef) };
}
const headUrls = (s, L) => { const S = headSet(s, L); return [S.Hf, S.He, S.Hb, ...S.hairHeads].map(h => h.url); };
// 做頭要用的重東西（臉的變形、頭髮分前後、灰階貼圖）：一樣一樣排隊做好、記起來，之後組裝就很快。gone()＝這個人已經不要了
async function headParts(T, L, gone = () => false) {
  const S = headSet(T.s, L), { F, Hf, E, Bw, H } = S, heads = S.hairHeads;
  const D = await Promise.all([Hf, S.He, S.Hb, ...heads].map(h => loadVroid(h.url))), [Df, De, Db, ...Dhs] = D;
  if (gone()) return null;
  const mo = Bw.mo || {}, MI = VROID_MORPHS[S.Hb.url.replace(/^.*\/|\.glb$/g, '')] || {}, morph = Object.keys(mo).filter(k => MI[k] != null).map(k => [MI[k], mo[k]]);
  for (const d of new Set([Df, De])) { await realBreath(); eyeRims(d); }
  await realBreath();
  const pieces = buildFace(Df, De, Db, [Hf.url, S.He.url, S.Hb.url, JSON.stringify([F.p, E.p, Bw.p, morph])].join('|'), { face: F.p, eye: E.p, brow: Bw.p, morph });
  if (!H.a) for (const d of Dhs.slice(0, 2)) { if (!d.split) await realBreath(); splitHair(d); }
  const maps = new Set(pieces.filter(p => p.f.kind === 'brow' || p.f.kind === 'iris').map(p => p.f.mat.map));
  for (const h of H.a ? Dhs[0].hair : [...splitHair(Dhs[0]).front, ...splitHair(Dhs[1]).back]) maps.add(h.mat.map);
  if (Hf.ears) for (const h of Df.hair) if (h.mname.includes(Hf.ears)) maps.add(h.mat.map);
  const tex = []; for (const m of maps) if (m && m.image) { if (!GRAY.has(m)) await realBreath(); if (gone()) return null; tex.push(grayDetail(m)); }
  for (const { f } of pieces) if (f.mat.map && f.kind !== 'brow' && f.kind !== 'iris') tex.push(f.mat.map);
  if (H.tail) { await realBreath(); buildTail(H.tail, Dhs[Dhs.length - 1]); }
  return { D, pieces, tex };
}
// 開賽前先把某個外觀的重東西做好（不做人物）；回傳要送進顯示卡的貼圖
export async function warmRealLook(look, kitArg) {
  const L = realLookOf(look, kitArg), T = TPL[L.sx]; if (!T) return [];
  return (await headParts(T, L))?.tex || [];
}
// 頭、頭髮用得到的每一種畫法各一小塊（有些髮型才用到的，暖機時選到的人不一定有）：給遊戲先編譯用
export function warmMats() {
  const c = document.createElement('canvas'); c.width = c.height = 4; c.getContext('2d').fillRect(0, 0, 4, 4);
  const map = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(0.1, 0.1), g = new THREE.Group(); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace;
  for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const o of [{}, { alphaTest: 0.5 }, { transparent: true, depthWrite: false, forceSinglePass: true }, { map: null }]) g.add(new THREE.Mesh(geo, toon({ map, side, ...o })));
  { const q = geo.clone(); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(1), 3)); g.add(new THREE.Mesh(q, toon({ side: THREE.DoubleSide, vertexColors: true }))); }   // 帽子（縫線用點的顏色）
  g.add(...hairWarm(map, toon));   // 會甩的頭髮（12-13）
  for (const m of [...g.children]) { m.castShadow = !m.material.transparent && m.material.side !== THREE.BackSide; m.frustumCulled = false; }
  { const b = new THREE.Bone(), q = new THREE.PlaneGeometry(0.1, 0.1), F = (n, k, v = 0, T = Float32Array) => q.setAttribute(n, new THREE.BufferAttribute(new T(4 * k).fill(v), k)); F('skinIndex', 4, 0, Uint16Array) /* 27-01-01 每一欄的格式要跟 far-merge.js 真的那份一模一樣：iPhone 換一種格式就要重新準備，等於白備 */; F('skinWeight', 4, 0.25); F('aP', 1); F('aC', 2, 1);   // 遠處併成一筆的畫法也先準備好，第一次用到才不會停一下
    const h = new THREE.Group(), m = new THREE.SkinnedMesh(q, mergedMat(TOON_RAMP)); m.add(b); m.bind(new THREE.Skeleton([b])); m.receiveShadow = true; m.frustumCulled = false; m.material.dispose = () => {};   /* 樣本用完會被丟掉：畫法要留著，不然第一次用到又要重新準備 */ h.add(m); patchLit(h, { value: 0 }); g.add(h);
    const fm = new THREE.Mesh(q, faceMat(TOON_RAMP)); fm.frustumCulled = false; fm.receiveShadow = false; fm.material.dispose = () => {}; g.add(fm); }
  patchLit(g); return g;
}
async function attachHead(R, L) {
  const T = R.T, S = headSet(T.s, L), { F, Hf, H } = S, heads = S.hairHeads;
  const HP = await headParts(T, L, () => R.dead); if (!HP) return;
  const [Df, , , ...Dhs] = HP.D, pieces = HP.pieces;
  await realBreath(); if (R.dead) return;
  const groups = new Map(), grp = (url, D) => { if (!groups.has(url)) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(headMatrix(T, url, D)); g.userData.box = D.skinBox; R.B.head.add(g); groups.set(url, g); } return groups.get(url); };
  const gf = grp(Hf.url, Df);
  const skinW = new THREE.Color(L.skin), base = new THREE.Color('#F7E2CE');
  for (const { f, geo } of pieces) {
    const m = new THREE.Mesh(geo, VMAT(f.mat));
    if (EYE_ON()) eyeMat(R, m.material, f.kind, geo);
    const mouth = /FaceMouth/.test(f.mn);   // 嘴巴裡面（牙齒、舌頭）：12-29 以前跟睫毛一起往前推，側面看牙齒會透過臉皮變成白點。嘴巴不會張開 → 不往前推、塗成唇線的深色；不能整片拿掉，它塞著嘴唇的縫（拿掉遠看會看穿）
    if (mouth) m.material.color.setRGB(skinW.r * 0.36, skinW.g * 0.2, skinW.b * 0.18);
    if (f.kind === 'brow' || (f.kind === 'line' && !mouth)) { m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -2; }   // 貼著臉皮的薄片：遠遠看也不會跟臉皮閃爍
    m.renderOrder = 10 + ({ skin: 0, white: 1, iris: 2, brow: 3, line: 3, hl: 4 })[f.kind]; m.frustumCulled = false; m.userData.kind = f.kind;
    if (f.kind === 'skin') { m.material.color.setRGB(skinW.r / base.r, skinW.g / base.g, skinW.b / base.b); if (FACE_OUTLINE) { gf.add(m); makeOutline(m, FACE_OUTLINE); continue; } }   /* 臉的外框線：下巴形狀看得出來 */
    if (/Eyeline|Eyelash/.test(f.mn) && f.mat.color.r < 0.8) m.material.color.set(/^M/.test(f.mn) ? '#8A756F' : '#4A3431');   /* 睫毛、眼線的貼圖是灰階，顏色在材質上（以前漏了，變成灰白色）；男生的眼睛淡一點，不像畫眼線；本來就是彩色貼圖的不動 */
    if (f.kind === 'brow') { m.material.map = grayDetail(f.mat.map); m.material.color.set(L.browC || L.hairC).multiplyScalar(0.9); }
    if (f.kind === 'iris') { m.material.map = grayDetail(f.mat.map); m.material.color.set(L.eyeC).multiplyScalar(1.6); }
    gf.add(m);
  }
  const hairMat = (mat, cap) => { const t = VMAT(mat); t.map = grayDetail(mat.map); t.color.set(L.hairC); if (cap) t.depthWrite = true; return t; };   // 頭皮那層要擋住後面（12-15：短髮從背後看得到眼線透出來）
  const addList = (list, g, skipEars) => { for (const h of list) { if (skipEars && h.mname.includes(skipEars)) continue; const m = new THREE.Mesh(h.geo, hairMat(h.mat, h.cap)); m.frustumCulled = false; m.castShadow = true; m.userData.hair = 1; if (h.cap) m.userData.cap = 1; g.add(m); makeOutline(m, 0.0016).userData.hair = 1; } };
  let gh, tailS = null;
  if (H.a) { gh = grp(heads[0].url, Dhs[0]); addList(Dhs[0].hair, gh, heads[0].ears); }   // 整頂（貓耳那片不算頭髮）
  else { addList(splitHair(Dhs[0]).front, grp(heads[0].url, Dhs[0]), heads[0].ears); gh = grp(heads[1].url, Dhs[1]); addList(splitHair(Dhs[1]).back, gh, heads[1].ears); }
  if (H.tail) {   // 程式做的髮型（馬尾、男生短髮），照短平頭那顆頭的頭皮做的
    const D = Dhs[Dhs.length - 1], Tl = buildTail(H.tail, D), hm = () => { const t = toon({ map: Tl.map, side: THREE.DoubleSide }); t.color.set(L.hairC); return t; };
    if (Tl.pivot) tailS = { g: gh, kind: Tl.sway || H.tail, pivot: Tl.pivot, dir: Tl.dir };   // 麻花辮照低馬尾甩
    for (const geo of [Tl.sweep, Tl.tail]) {
      if (!geo) continue; const m = new THREE.Mesh(geo, hm()); m.frustumCulled = false; m.castShadow = true; m.userData.hair = 1; gh.add(m); const ol = makeOutline(m, 0.0007); ol.userData.hair = 1; ol.userData.olw = 0.0007; m.userData.tail = ol.userData.tail = geo === Tl.tail; }
    if (Tl.tie) { const tie = new THREE.Mesh(Tl.tie, toon({ color: '#1E1C22' })); tie.frustumCulled = false; tie.userData.hair = tie.userData.tie = 1; gh.add(tie); }
  }
  if (Hf.ears) { const n0 = gf.children.length; addList(Df.hair.filter(h => h.mname.includes(Hf.ears)), gf, null); for (const o of gf.children.slice(n0)) o.userData.still = 1; }   // 貓耳跟著臉（不會像頭髮一樣甩）
  R.headF = gf; R.headH = gh;
  if (L.eq && L.eq.band && !L.eq.hat && !WINTER) { await realBreath(); if (R.dead) return; addBand(gf, [...groups.values()], Df, L.eq.band); }   // 12-15 頭帶（戴帽子就不戴）
  if (L.eq && L.eq.deco && !L.eq.hat && !WINTER) { await realBreath(); if (R.dead) return; addDeco(gf, [...groups.values()], Df, L.eq.deco); }   // 12-25 頭飾
  if (L.eq && L.eq.glasses) { await realBreath(); if (R.dead) return; }   // 鏡腳要量臉側和鬢角，跟前面的分開做
  const hat = headAcc(L, Df, gf, [...groups.values()]);
  if (hat) for (const g of groups.values()) { await realBreath(); hairUnderHat(g, gf, hat, Hf.url); }
  if (hat && hat.cap && H.tail) { const mv = tailUnderCap(gh, gf, hat, H.tail === 'bun'); if (mv && tailS) tailS.pivot = tailS.pivot.clone().add(mv); }
  await realBreath(); if (R.dead) return;
  hairSwayInit(R, [...groups.values()].map(g => ({ g, box: g.userData.box })), tailS, gf.userData.santa);   // 甩動（12-13）：戴帽子改完形狀之後才算；聖誕帽尾巴也一起甩（12-22）
  if (L.dye) { await realBreath(); if (R.dead) return; hairDye([...groups.values()], L.dye, L.dyeC); }   // 頭髮第二個顏色（12-24，js/hair-dye.js）
  if (L.mark) faceMark(gf, L.mark);   // 臉上小特徵（12-23，js/face-mark.js）
  for (const g of groups.values()) patchLit(g);
  if (typeof window !== 'undefined' && window.wakeRender) window.wakeRender(300);   // 遊戲只在有變化時重畫：頭比較晚載完，叫它畫一次
}

// ---------- 配件 ----------
// 12-15 運動頭帶：繞額頭一圈、後面高一點（斜的）；每個角度的半徑照那一圈實際的頭髮、臉皮量（不同髮型都剛好貼住，刺蝟頭會被壓在裡面一點）
const BAND_C = [0xF4F4F0, 0x24262C, 0xD3263A, 0x2650B8], BAND_G = new Map();
// 商店賣的花樣（12-25 使用者挑的）：畫一張小圖貼上去，同一款全部人共用一份
const SHOP_M = new Map(), shopMat = (k, w, h, draw, make) => {
  if (!SHOP_M.has(k)) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; SHOP_M.set(k, make(t)); }
  return SHOP_M.get(k);
};
function bandMat(n) {
  if (n < 5) return accM(BAND_C[n - 1], { side: THREE.DoubleSide });
  if (n === 7) return shopMat('band7', 2048, 96, (g, w, h) => {   // 火焰：三層火舌，左右接得起來
    g.fillStyle = '#17181D'; g.fillRect(0, 0, w, h); const N = 26, R = (i) => { const v = Math.sin(i * 12.9 + 4.1) * 43758.5; return v - Math.floor(v); };
    for (const [c, k] of [['#D92B12', 1], ['#FF7A1C', 0.74], ['#FFD04A', 0.46]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-60, h); for (let i = -1; i <= N; i++) { const q = (i + N) % N, x0 = i * w / N, s = w / N, t = h - h * (0.55 + 0.42 * R(q)) * k; g.quadraticCurveTo(x0 + s * 0.12, h * (1 - 0.3 * k), x0 + s * (0.55 + 0.25 * R(q + 40)), t); g.quadraticCurveTo(x0 + s * 0.62, h * (1 - 0.22 * k), x0 + s, h * (1 - 0.16 * k)); } g.lineTo(w + 60, h); g.closePath(); g.fill(); }
  }, (map) => toon({ color: 0xffffff, map, side: THREE.DoubleSide }));
  if (n === 8) return shopMat('band8', 2048, 96, (g, w, h) => {   // 櫻花：一大一小交錯
    const flower = (x, y, s, a, c, m) => { g.save(); g.translate(x, y); g.rotate(a); for (let k = 0; k < 5; k++) { g.rotate(Math.PI * 0.4); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-s * 0.62, -s * 0.35, -s * 0.42, -s, -s * 0.1, -s); g.lineTo(0, -s * 0.84); g.lineTo(s * 0.1, -s); g.bezierCurveTo(s * 0.42, -s, s * 0.62, -s * 0.35, 0, 0); g.fill(); } g.fillStyle = m; g.beginPath(); g.arc(0, 0, s * 0.2, 0, 7); g.fill(); g.restore(); };
    g.fillStyle = '#FBE3EA'; g.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { const x = (i + 0.5) * w / 18; flower(x, h * (i % 2 ? 0.4 : 0.6), h * 0.36, i * 1.3, '#EE6F98', '#FFF1B8'); flower(i === 17 ? w - w / 72 : x + w / 36, h * (i % 2 ? 0.76 : 0.24), h * 0.17, i, '#FFFFFF', '#EE6F98'); }
  }, (map) => toon({ color: 0xffffff, map, side: THREE.DoubleSide }));
  return shopMat('band6', 2048, 80, (g, w, h) => {
    g.fillStyle = '#17181D'; g.fillRect(0, 0, w, h); g.fillStyle = '#FFD02E';
    for (let i = 0; i <= 12; i++) { const x = i * w / 12; g.beginPath(); for (const [dx, y] of [[20, 3], [-26, h * 0.56], [-2, h * 0.56], [-20, h - 3], [28, h * 0.42], [3, h * 0.42]]) g.lineTo(x + dx, y); g.closePath(); g.fill(); }   // 第 0 道和第 12 道各半邊，接起來正好在額頭正中間
  }, (map) => toon({ color: 0xffffff, map, side: THREE.DoubleSide }));
}
const LENS_C = { 4: ['#8FF3FF', '#2C8BF0', '#3B2BB8'], 5: ['#FFD3E6', '#FF6FA8', '#B13BC4'], 6: ['#4DFF9A', '#2FD0B8', '#C43CFF'], 7: ['#FFD04A', '#FF4A2E', '#A3123A'], 11: ['#FFE27A', '#FF8A1E', '#D4145A'] };   // 藍、粉、極光、紅
const mirrorLens = (n) => shopMat('lens' + n, 128, 128, (g, w, h) => {   // 鏡面：三個顏色斜著漸層，斜斜一道反光
  const l = g.createLinearGradient(0, 0, w, h); LENS_C[n].forEach((c, i) => l.addColorStop([0, 0.45, 1][i], c)); g.fillStyle = l; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); for (const [x, y] of [[30, 0], [52, 0], [12, 128], [-10, 128]]) g.lineTo(x, y); g.closePath(); g.fill();
}, (map) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide }));
function addBand(gf, groups, Df, n) {
  const key = [...groups.map(g => g.children.filter(o => o.isMesh && (o.userData.hair || o.userData.kind === 'skin') && !o.userData.of).map(o => o.geometry.uuid).join(',')), gf.matrix.elements.join(',')].join('|');
  let geo = BAND_G.get(key);
  if (!geo) {
    const sb = Df.skinBox, Hs = sb.max.y - sb.min.y, iris = Df.face.find(f => f.kind === 'iris'); let ey = sb.min.y + Hs * 0.42;
    if (iris) { const p = iris.geo.attributes.position; let s = 0; for (let k = 0; k < p.count; k++) s += p.getY(k); ey = s / p.count; }
    const yF = ey + Hs * 0.19, tilt = Hs * 0.12, hw = Hs * 0.062, NA = 72, TOP = Array.from({ length: NA }, () => []), BIN = Array.from({ length: NA }, () => []), CAP = new Float32Array(NA), inv = gf.matrix.clone().invert(), v = V(0, 0, 0), pts = [];
    for (const g of groups) { const M = inv.clone().multiply(g.matrix); for (const o of g.children) { if (!o.isMesh || o.userData.of || o.userData.tail || !(o.userData.hair || o.userData.kind === 'skin')) continue; const p = o.geometry.attributes.position, ix = o.geometry.index; const use = new Uint8Array(p.count); if (ix) for (const k of ix.array) use[k] = 1; else use.fill(1); for (let k = 0; k < p.count; k++) if (use[k]) { v.fromBufferAttribute(p, k).applyMatrix4(M); pts.push(v.x, v.y, v.z, o.userData.cap || o.userData.kind === 'skin' ? 1 : 0); } } }
    let z0 = 1e9, z1 = -1e9; for (let k = 0; k < pts.length; k += 4) if (Math.abs(pts[k + 1] - yF - tilt * 0.5) < tilt) { z0 = Math.min(z0, pts[k + 2]); z1 = Math.max(z1, pts[k + 2]); }
    const cz = (z0 + z1) / 2, yAt = (a) => yF + tilt * (1 - Math.cos(a)) / 2;   // a＝0 前面（-Z）、π 後面
    for (let k = 0; k < pts.length; k += 4) {
      const x = pts[k], z = pts[k + 2] - cz, a = Math.atan2(x, -z), y = pts[k + 1], dy = y - yAt(a), bi = ((Math.round(a / (Math.PI * 2) * NA) % NA) + NA) % NA, rr = Math.hypot(x, z); if (dy > hw * 0.5 && dy < hw * 2) TOP[bi].push(rr); if (Math.abs(dy) > hw * 1.4) continue;
      BIN[bi].push(rr); if (pts[k + 3] && rr > CAP[bi]) CAP[bi] = rr;
    }
    const R0 = BIN.map(b => { if (!b.length) return 0; b.sort((p, q) => p - q); return b[Math.floor(b.length * 0.95)]; }).map((r, i) => (CAP[i] ? Math.min(r, CAP[i] + Hs * 0.09) : r));   // 頭皮（或臉皮）外面最多 9%：臉旁邊垂下來的髮絲不會把頭帶撐開   // 每個角度取九成五的頭髮在裡面那個半徑：翹出來的少數幾撮不算（會蓋在頭帶外面）
    for (let it = 0; it < 2; it++) for (let i = 0; i < NA; i++) if (!R0[i]) R0[i] = R0[(i + 1) % NA] || R0[(i + NA - 1) % NA];
    const RS = [...R0].map((r, i) => Math.max(r, R0[(i + 1) % NA] * 0.98, R0[(i + NA - 1) % NA] * 0.98));
    const RR = RS.map((r, i) => (RS[(i + NA - 1) % NA] + 2 * r + RS[(i + 1) % NA]) / 4 + Hs * 0.006);
    // 12-24 使用者看照片：後面翹出來像一圈硬環 → 上緣照上面那段頭髮收進去（頭髮往上本來就變窄），貼著頭
    const U0 = TOP.map((b, i) => { if (!b.length) return RR[i]; b.sort((p, q) => p - q); return Math.max(RR[i] - hw * 0.9, Math.min(RR[i], b[Math.floor(b.length * 0.9)] + Hs * 0.006)); }), RU = U0.map((r, i) => (U0[(i + NA - 1) % NA] + 2 * r + U0[(i + 1) % NA]) / 4);
    const P = [], N = [], UV = [], IX = [], rows = [[-1, 0], [-0.55, 0.7], [0, 1], [0.55, 0.7], [1, 0]];
    for (let i = 0; i <= NA; i++) {
      const a = i / NA * Math.PI * 2, r = RR[i % NA], s = Math.sin(a), c = -Math.cos(a), y0 = yAt(a);
      for (const [t, b] of rows) { const rr = r + (RU[i % NA] - r) * Math.max(0, t) + b * Hs * 0.012; P.push(s * rr, y0 + t * hw, cz + c * rr); N.push(s, t * 0.6, c); UV.push(i / NA, (t + 1) / 2); }
    }
    const NR = rows.length; for (let i = 0; i < NA; i++) for (let j = 0; j < NR - 1; j++) { const a = i * NR + j, b = a + NR; IX.push(a, a + 1, b, b, a + 1, b + 1); }
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); geo.setIndex(IX); geo.computeVertexNormals();
    BAND_G.set(key, geo);
  }
  const m = new THREE.Mesh(geo, bandMat(n)); m.castShadow = true; m.frustumCulled = false; m.userData.still = 1; gf.add(m); makeOutline(m, 0.0012);
}
// ---------- 頭飾（12-25 商店：1 蝴蝶結、2 星星髮夾、3 小皇冠） ----------
// 每款合成一個形狀、顏色寫在頂點上：一個人只多畫一次（加描邊兩次），全部人共用。座標：z 往外（皇冠是 y 往上）
const DECO_G = new Map(), DECO_AT = new Map(); let DECO_M = null;
// 第 3 批頭飾的形狀。loft：一圈一圈橢圓沿著路線疊起來（t 0→1），P＝中心、A 和 B＝橢圓兩個半徑；朝 -Z 是正面
function loft(P, A, B, N = 14, K = 14) {
  const p = [], ix = [];
  for (let i = 0; i <= N; i++) { const t = i / N, c = P(t), a = A(t), b = B(t); for (let k = 0; k < K; k++) { const q = k / K * Math.PI * 2, x = Math.cos(q), y = Math.sin(q); p.push(c[0] + a[0] * x + b[0] * y, c[1] + a[1] * x + b[1] * y, c[2] + a[2] * x + b[2] * y); if (i < N) { const u = i * K + k, v = i * K + (k + 1) % K; ix.push(u, v, u + K, v, v + K, u + K); } } }
  for (const [i, f] of [[0, 1], [N, 0]]) { const o = p.length / 3, c = P(i / N); p.push(...c); for (let k = 0; k < K; k++) { const u = i * K + k, v = i * K + (k + 1) % K; ix.push(...(f ? [o, v, u] : [o, u, v])); } }
  const V3 = (i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); let vol = 0; for (let i = 0; i < ix.length; i += 3) vol += V3(ix[i]).dot(V3(ix[i + 1]).cross(V3(ix[i + 2]))); if (vol < 0) for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; }   // 裡外翻了就轉回來
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
function decoMore(n, side, put, M) {
  const sx = side === 1 ? -1 : 1, egg = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b), T = (x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(...s));
  if (n === 4) {   // 惡魔角：往外彎再往上勾，尖端深色
    const at = (t) => [sx * 0.03 * Math.sin(t * 2.5), -0.012 + 0.092 * t, -0.012 * t], r = (t) => 0.0185 * (1 - t) ** 0.75 + 0.0006, cut = 0.68;
    const seg = (a, b) => loft((t) => at(a + (b - a) * t), (t) => { const q = a + (b - a) * t, dx = sx * 0.075 * Math.cos(q * 2.5), l = Math.hypot(dx, 0.092); return [0.092 / l * r(q), -dx / l * r(q), 0]; }, (t) => [0, 0, r(a + (b - a) * t)]);
    put(seg(0, cut), '#C8102E'); put(seg(cut, 1), '#2A0A12');
  } else if (n === 5) {   // 天使光環：飄在頭上，往後斜一點
    put(new THREE.TorusGeometry(0.078, 0.01, 10, 44), '#FFC61A', T(0, 0, 0, Math.PI / 2 - 0.16, 0, 0));
  } else if (n === 6) {   // 兔耳：一邊站著、一邊往前折下來
    const fold = side === 2, L = 0.165, at = (t) => { if (!fold || t < 0.5) return [sx * 0.012 * t, L * t - 0.012, 0]; const q = (t - 0.5) * 2, R = 0.022, a = Math.min(1, q / 0.55) * 2.6, e = Math.max(0, q - 0.55) * 0.1; return [sx * 0.012 * t, L * 0.5 - 0.012 + R * Math.sin(a) + e * Math.cos(2.6), -R * (1 - Math.cos(a)) - e * Math.sin(2.6)]; };
    const w = (t) => 0.0265 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t)) ** 0.62 + 0.0004, nor = (t) => { const a = at(Math.max(0, t - 0.01)), b = at(Math.min(1, t + 0.01)), y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(y, z) || 1; return [0, z / l, -y / l]; };   // nor＝耳朵正面朝哪
    put(loft(at, (t) => [w(t), 0, 0], (t) => nor(t).map((q) => q * (0.0075 * w(t) / 0.0265 + 0.0004)), 26, 16), '#F8F4F1');
    put(loft((t) => { const q = 0.1 + 0.78 * t, a = at(q), m = nor(q); return a.map((v, i) => v + m[i] * 0.0058); }, (t) => [w(0.1 + 0.78 * t) * 0.6 * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.5, 0, 0], (t) => nor(0.1 + 0.78 * t).map((q) => q * 0.0032), 22, 14), '#F58FB0');
  } else if (n === 7) {   // 扶桑花
    const k = 0.06; for (const a of [0.9, 2.7]) { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(k * 0.42, k * 0.4, k * 0.36, k * 1.1, 0, k * 1.45); s.bezierCurveTo(-k * 0.36, k * 1.1, -k * 0.42, k * 0.4, 0, 0); put(new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1, curveSegments: 8 }), '#1F8A4C', T(0, 0, -0.004, 0.1, 0, a)); }
    for (let i = 0; i < 5; i++) { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(-k * 0.32, k * 0.22, -k * 0.74, k * 0.6, -k * 0.48, k * 0.9); s.quadraticCurveTo(-k * 0.33, k * 0.87, -k * 0.25, k * 1.02); s.quadraticCurveTo(-k * 0.08, k * 0.94, k * 0.06, k * 1.05); s.quadraticCurveTo(k * 0.2, k * 0.93, k * 0.4, k * 0.95); s.bezierCurveTo(k * 0.7, k * 0.6, k * 0.32, k * 0.22, 0, 0); const m = T(0, 0, 0.002, 0, 0, i * Math.PI * 0.4).multiply(T(0, 0, 0, 0.34, 0.14, 0)); put(new THREE.ExtrudeGeometry(s, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 8 }), '#F0205C', m); }
    put(egg(k * 0.2), '#8E0A30', T(0, 0, 0.004, 0, 0, 0, [1, 1, 0.6])); put(loft((t) => [0.012 * t * t, 0.012 * t * t, 0.036 * t], () => [0.0022, 0, 0], () => [0, 0.0022, 0], 6, 8), '#FFD23E'); for (const [x, y, z] of [[0.012, 0.012, 0.037], [0.007, 0.012, 0.031], [0.012, 0.006, 0.031], [0.005, 0.0, 0.026], [0.0, 0.006, 0.026]]) put(egg(0.0034, 8, 6), '#FFD23E', T(x, y, z));
  } else if (n === 8) {   // 黃色小鴨：坐在頭頂
    const Y = '#FFC400', put0 = put, K9 = new THREE.Matrix4().makeScale(1.4, 1.4, 1.4); put = (g, c, m) => put0(g, c, m ? K9.clone().multiply(m) : K9); put(egg(0.034), Y, T(0, 0.024, 0.004, 0, 0, 0, [0.95, 0.76, 1.2])); put(egg(0.0235), Y, T(0, 0.058, -0.017)); put(loft((t) => [0, 0.03 + 0.022 * t, 0.036 + 0.02 * t], (t) => [0.015 * (1 - t) + 0.001, 0, 0], (t) => [0, 0.009 * (1 - t) + 0.001, 0], 8, 12), Y);
    for (const s of [-1, 1]) { put(egg(0.017), Y, T(s * 0.029, 0.028, 0.009, 0.25, 0, 0, [0.36, 0.7, 1.15])); put(egg(0.0036, 10, 8), '#17181D', T(s * 0.0105, 0.064, -0.0375)); }
    put(egg(0.0105), '#F2690D', T(0, 0.054, -0.041, -0.12, 0, 0, [1.05, 0.36, 1.15]));
  }
}
function decoGeo(n, side = 0) {
  const dk = n + '.' + side; if (DECO_G.has(dk)) return DECO_G.get(dk);
  const P = [], C = [], I = [], col = new THREE.Color(), v = new THREE.Vector3();
  const put = (g, c, m) => {   // 同一點併起來：法線才順、描邊不會裂開
    const p = g.attributes.position, ix = g.index, at = new Map(), id = []; col.set(c);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m); const k = [v.x, v.y, v.z].map((x) => Math.round(x * 2e4)).join(); if (!at.has(k)) { at.set(k, P.length / 3); P.push(v.x, v.y, v.z); C.push(col.r, col.g, col.b); } id.push(at.get(k)); }
    for (let i = 0, e = ix ? ix.count : p.count; i < e; i += 3) { const [a, b, d] = [0, 1, 2].map((j) => id[ix ? ix.getX(i + j) : i + j]); if (a !== b && b !== d && a !== d) I.push(a, b, d); }
    g.dispose();
  };
  const M = (x, y, z, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), V(sx, sy, sz));
  const flat = (sh, d, b) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -d / 2); return g; }, ball = (r) => new THREE.SphereGeometry(r, 10, 7);
  if (n === 1) {
    const k = 0.042;
    for (const s of [-1, 1]) {
      const a = new THREE.Shape(); a.moveTo(0, 0); a.bezierCurveTo(s * k * 0.5, k * 0.75, s * k * 1.35, k, s * k * 1.4, k * 0.35); a.bezierCurveTo(s * k * 1.45, -k * 0.2, s * k * 1.3, -k * 0.75, s * k * 0.95, -k * 0.62); a.bezierCurveTo(s * k * 0.6, -k * 0.5, s * k * 0.3, -k * 0.3, 0, 0); put(flat(a, 0.008, 0.005), '#B0102C', M(0, 0, 0, -s * 0.25));
      const t = new THREE.Shape(); t.moveTo(0, 0); t.lineTo(s * k * 0.95, -k * 1.45); t.lineTo(s * k * 0.55, -k * 1.4); t.lineTo(s * k * 0.35, -k * 1.65); t.closePath(); put(flat(t, 0.004, 0.003), '#7A0A20', M(0, 0, -0.006));
    }
    put(ball(0.0115), '#B0102C', M(0, 0, 0.006, 0, 0, 1, 1.15, 0.9));
  } else if (n === 2) {
    for (const [x, y, r, c, a] of [[0, 0, 0.026, '#EE9A00', 0.15], [0.034, -0.026, 0.016, '#FFFFFF', -0.2], [-0.03, 0.026, 0.013, '#1A8FE0', 0.3]]) {
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const b = Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.5 : r; if (i) s.lineTo(Math.cos(b) * q, Math.sin(b) * q); else s.moveTo(q * Math.cos(b), q * Math.sin(b)); } s.closePath(); put(flat(s, 0.004, 0.003), c, M(x, y, 0.004, 0, a));
    }
  } else if (n > 3) decoMore(n, side, put, M);
  else {
    const R = 0.046, N = 6, H = 0.024, T = 0.03, seg = N * 8, p = [], ix = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, y = H + T * Math.abs(((i / 8) % 1) - 0.5) * 2; for (const [r, yy] of [[R, 0], [R * 1.12, y], [R * 1.05, y], [R * 0.93, 0]]) p.push(Math.cos(a) * r, yy, Math.sin(a) * r); if (i < seg) for (let k = 0; k < 4; k++) { const b = i * 4, q = (k + 1) % 4; ix.push(b + k, b + q, b + 4 + k, b + q, b + 4 + q, b + 4 + k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); put(g, '#DB8600');
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, e = a + Math.PI / N; put(ball(0.0062), '#FFF1B8', M(Math.cos(a) * R * 1.09, H + T + 0.004, Math.sin(a) * R * 1.09)); put(ball(0.0058), i % 2 ? '#1A8FE0' : '#B0102C', M(Math.cos(e) * R * 1.05, 0.013, Math.sin(e) * R * 1.05)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); DECO_G.set(dk, g); return g;
}
// 放哪裡：看頭飾那塊範圍底下的頭髮有多高，貼在上面；範圍裡有東西凸出來（側馬尾、貓耳）就換另一邊或往下一點。每種髮型量一次就記住。頭朝 -Z，所以左右前後跟畫面相反
const BOW_D = [[-0.72, 0.5, -0.42], [0.72, 0.5, -0.42], [-0.76, 0.4, -0.46], [0.76, 0.4, -0.46]], ring = (r, n) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]);
const DECO_POS = {
  1: { d: BOW_D, in: ring(0.022, 4), at: [[-0.05, 0], [0.05, 0], [-0.045, 0.028], [0.045, 0.028], [-0.045, -0.02], [0.045, -0.02], [-0.025, 0.02], [0.025, 0.02], [-0.03, -0.055], [0.03, -0.055], [0, 0.02], [0, -0.03]], out: 0.001, spin: -0.12 },
  2: { d: [[-0.62, 0.42, -0.62], [0.62, 0.42, -0.62]], in: ring(0.02, 4), at: [[0.034, -0.026], [0.045, -0.026], [0.034, -0.038], [-0.03, 0.026], [-0.04, 0.026], [-0.03, 0.036], [0, 0.022]], out: 0.004, spin: -0.1 },
  3: { d: [[-0.22, 1, -0.1]], in: ring(0.04, 4), at: ring(0.05, 12), out: -0.004, up: 1 },
  // 第 3 批（12-28）：4 惡魔角、5 天使光環、6 兔耳、7 扶桑花、8 黃色小鴨；pair＝左右各放一個
  4: { pair: 1, d: [[-0.5, 0.82, -0.34]], in: ring(0.012, 4), at: [], out: -0.004, up: 1 },
  5: { d: [[0, 1, 0]], in: ring(0.03, 4), at: ring(0.055, 12), out: 0.045, top: 0.012, up: 1 },
  6: { pair: 1, d: [[-0.36, 0.95, -0.12]], in: ring(0.014, 4), at: [], out: -0.006, up: 1 },
  7: { d: [[-0.8, 0.3, -0.5], [0.8, 0.3, -0.5]], in: ring(0.024, 4), at: ring(0.045, 10), out: 0.002, spin: 0.2 },
  8: { d: [[0, 1, -0.05]], in: ring(0.025, 4), at: ring(0.045, 8), out: -0.006, up: 1 },
};
function addDeco(gf, groups, Df, n) {
  const S = DECO_POS[n]; if (!S) return;
  if (S.pair) { addDeco1(gf, groups, Df, n, { ...S }, 1); addDeco1(gf, groups, Df, n, { ...S, d: S.d.map(([x, y, z]) => [-x, y, z]) }, 2); } else addDeco1(gf, groups, Df, n, S, 0);
}
function addDeco1(gf, groups, Df, n, S, side) {
  const use = (o) => o.isMesh && !o.userData.of && !o.userData.tail && (o.userData.hair || o.userData.kind === 'skin'), key = n + '.' + side + '|' + groups.map((g) => g.children.filter(use).map((o) => o.geometry.uuid).join()).join() + gf.matrix.elements.join();
  let at = DECO_AT.get(key);
  if (!at) {
    const iris = Df.face.find((f) => f.kind === 'iris'), sb = Df.skinBox, c = V(0, sb.min.y + (sb.max.y - sb.min.y) * 0.5, 0); if (iris) { const p = iris.geo.attributes.position; let y = 0, z = 0; for (let k = 0; k < p.count; k++) { y += p.getY(k); z += p.getZ(k); } c.set(0, y / p.count + 0.035, z / p.count + 0.085); }
    const inv = gf.matrix.clone().invert(), v = V(0, 0, 0), M = [];   // 頭髮、頭皮的點先搬到臉的座標（以頭中間為 0）
    for (const g of groups) { const Mx = inv.clone().multiply(g.matrix); for (const o of g.children) { if (!use(o)) continue; const p = o.geometry.attributes.position, P = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(Mx).sub(c); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; } M.push([P, o.geometry.index?.array || Uint32Array.from({ length: p.count }, (_, i) => i)]); } }
    const pts = [[0, 0], ...S.in, ...S.at], nIn = 1 + S.in.length; let best = null;
    for (const dir of S.d) {
      const d = V(...dir).normalize(), u = V(0, 1, 0).cross(d).normalize(), w = d.clone().cross(u), H = new Float32Array(pts.length).fill(-1);   // H＝每一點底下的頭髮多高（從頭中間算）
      for (const [P, ix] of M) {
        const m = P.length / 3, A = new Float32Array(m), B = new Float32Array(m), T = new Float32Array(m); for (let i = 0; i < m; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; A[i] = x * u.x + y * u.y + z * u.z; B[i] = x * w.x + y * w.y + z * w.z; T[i] = x * d.x + y * d.y + z * d.z; }
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i], b = ix[i + 1], e = ix[i + 2]; if (T[a] < 0 && T[b] < 0 && T[e] < 0) continue; const x0 = Math.min(A[a], A[b], A[e]), x1 = Math.max(A[a], A[b], A[e]), y0 = Math.min(B[a], B[b], B[e]), y1 = Math.max(B[a], B[b], B[e]); if (x0 > 0.06 || x1 < -0.06 || y0 > 0.06 || y1 < -0.06) continue;
          const D = (B[b] - B[e]) * (A[a] - A[e]) + (A[e] - A[b]) * (B[a] - B[e]); if (Math.abs(D) < 1e-12) continue;
          for (let q = 0; q < pts.length; q++) { const [x, y] = pts[q]; if (x < x0 || x > x1 || y < y0 || y > y1) continue; const l = ((B[b] - B[e]) * (x - A[e]) + (A[e] - A[b]) * (y - B[e])) / D, k = ((B[e] - B[a]) * (x - A[e]) + (A[a] - A[e]) * (y - B[e])) / D; if (l < 0 || k < 0 || l + k > 1) continue; H[q] = Math.max(H[q], l * T[a] + k * T[b] + (1 - l - k) * T[e]); }
        }
      }
      const In = [...H.subarray(0, nIn)].filter((h) => h > 0).sort((a, b) => b - a), h0 = In.length ? In[Math.min(1, In.length - 1)] : 0.11, bump = Math.max(0, ...[...H].map((h) => h - h0));   // 中間第二高的＝貼著的高度；bump＝範圍裡最凸的比它高多少
      if (!best || bump < best.bump - 0.004) best = { bump, d, u, w, h: h0 + Math.min(bump, 0.022), flip: dir[0] > 0 };
      if (bump < 0.012) break;
    }
    if (S.top) { const { d, u, w } = best; let t = 0; for (const [P] of M) for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], a = x * u.x + y * u.y + z * u.z, b = x * w.x + y * w.y + z * w.z; if (a * a + b * b < 0.0049) t = Math.max(t, x * d.x + y * d.y + z * d.z); } best.h = Math.max(best.h, Math.min(t, best.h + 0.05) + S.top - S.out); }   // 光環：底下最高的那撮頭髮再往上（刺蝟頭的尖刺很細，只看幾個點會漏掉）
    const { d, u, w, h, flip } = best, m = new THREE.Matrix4();
    if (S.up) m.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); else m.makeBasis(u, w, d).multiply(new THREE.Matrix4().makeRotationZ(flip ? -S.spin : S.spin));
    DECO_AT.set(key, at = m.setPosition(c.addScaledVector(d, h + S.out)));
  }
  const m = new THREE.Mesh(decoGeo(n, side), DECO_M ||= toon({ color: 0xffffff, vertexColors: true })); at.decompose(m.position, m.quaternion, m.scale); m.castShadow = true; m.frustumCulled = false; m.userData.still = 1; m.userData.deco = n; gf.add(m); makeOutline(m, 0.0013);
}
const ACC_M = new Map(), accM = (c, o = {}) => { const k = c + JSON.stringify(o); if (!ACC_M.has(k)) ACC_M.set(k, toon({ color: c, ...o })); return ACC_M.get(k); };
function hangOn(bone, obj, wp, wq) { bone.updateMatrixWorld(true); const m = new THREE.Matrix4().compose(wp, wq || new THREE.Quaternion(), V(1, 1, 1)); m.premultiply(bone.matrixWorld.clone().invert()); m.decompose(obj.position, obj.quaternion, obj.scale); bone.add(obj); }
// 項鍊、護腕的形狀在模板上量一次（站姿）；每個人物複製一份掛到自己的骨頭
function accPrep(T) {
  if (T.acc) return T.acc;
  const { root, B, parts } = T; root.updateMatrixWorld(true); const A = T.acc = {};
  const rq = root.getWorldQuaternion(new THREE.Quaternion()), sc = T.s === 'f' ? 0.93 : 1, X = V(1, 0, 0).applyQuaternion(rq), Z = V(0, 0, 1).applyQuaternion(rq);
  { const neck = wpos(B.neck_01), v = new THREE.Vector3(), surf = [];
    for (const o of [parts.jersey, parts.Human]) { o.skeleton.update(); const n = o.geometry.attributes.position.count; for (let k = 0; k < n; k++) { o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld); if (v.y < neck.y - 0.012 && v.y > neck.y - 0.25 && Math.hypot(v.x - neck.x, v.z - neck.z) < 0.16) surf.push(v.clone()); } }
    const top = (x, z) => { let b = -1e9; for (const p of surf) if (Math.abs(p.x - x) < 0.011 && Math.abs(p.z - z) < 0.011) b = Math.max(b, p.y); return b; };
    const N = 40, rest = [];
    for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, f = (1 + Math.cos(a)) / 2, r = (0.078 + 0.045 * f * f) * sc, q = neck.clone().addScaledVector(X, Math.sin(a) * r).addScaledVector(Z, Math.cos(a) * r); let y = top(q.x, q.z); if (y < -1e8) y = neck.y - 0.02 - 0.06 * f; q.y = y + 0.005; rest.push(q); }
    const floor = rest.map(q => q.y);
    for (let it = 0; it < 60; it++) { const ys = rest.map(q => q.y); for (let k = 0; k < N; k++) rest[k].y = Math.max(floor[k], (ys[(k + N - 1) % N] + ys[(k + 1) % N]) / 2 - 0.0012); }
    const back = rest[N / 2].clone(), inv = new THREE.Matrix4().compose(back, rq, V(1, 1, 1)).invert(), local = rest.map(q => q.clone().applyMatrix4(inv));
    B.spine_03.updateMatrixWorld(true); const m = new THREE.Matrix4().compose(back, rq, V(1, 1, 1)).premultiply(B.spine_03.matrixWorld.clone().invert());
    A.neckM = m; A.chainGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(local, true), 120, 0.0028, 6, true); A.tagPos = local[0].clone().add(V(0, -0.015, 0.004)); }
  A.wrist = {};
  { const H = parts.Human, si = H.geometry.attributes.skinIndex, sw = H.geometry.attributes.skinWeight, bn = H.skeleton.bones.map(b => b.name), v = new THREE.Vector3();
    for (const s of ['l', 'r']) {
      const e = wpos(B['lowerarm_' + s]), w = wpos(B['hand_' + s]), d = w.clone().sub(e), len = d.length(); d.normalize(); let rad = 0;
      for (let k = 0; k < si.count; k++) { let ok = 0; for (let j = 0; j < 4; j++) if (bn[si.getComponent(k, j)] === 'lowerarm_' + s && sw.getComponent(k, j) > 0.4) ok = 1; if (!ok) continue; H.getVertexPosition(k, v).applyMatrix4(H.matrixWorld); const t = v.clone().sub(e).dot(d) / len; if (t < 0.72 || t > 0.95) continue; rad = Math.max(rad, v.clone().sub(e).addScaledVector(d, -t * len).length()); }
      rad = (rad || 0.032) + 0.003;
      const m = new THREE.Matrix4().compose(e.clone().addScaledVector(d, len * 0.82), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(1, 1, 1)); B['lowerarm_' + s].updateMatrixWorld(true); m.premultiply(B['lowerarm_' + s].matrixWorld.clone().invert());
      A.wrist[s] = { m, geo: new THREE.CylinderGeometry(rad, rad * 1.04, len * 0.2, 24, 1, true) };
    }
  }
  return A;
}
function bodyAcc(R, eq) {
  const A = accPrep(R.T);
  if (eq.neck) {
    const mat = accM(eq.neck === 2 ? 0xE8B94A : 0xD9DDE3), g = new THREE.Group(), piv = new THREE.Group(); g.add(piv);
    A.neckM.decompose(g.position, g.quaternion, g.scale); R.B.spine_03.add(g);
    const chain = new THREE.Mesh(A.chainGeo, mat), tag = new THREE.Mesh(TAG_GEO, mat); tag.position.copy(A.tagPos); tag.rotation.x = Math.PI / 2 - 0.25;
    for (const m of [chain, tag]) { m.castShadow = true; m.frustumCulled = false; piv.add(m); }
    R.neck = { piv, a: 0, v: 0, py: null, vy: 0 };
  }
  if (eq.wrist) for (const s of ['l', 'r']) { const W = A.wrist[s], m = new THREE.Mesh(W.geo, accM(eq.wrist === 2 ? 0x22252B : 0xF4F4F0, { side: THREE.DoubleSide })); W.m.decompose(m.position, m.quaternion, m.scale); m.castShadow = true; m.frustumCulled = false; R.B['lowerarm_' + s].add(m); }
}
const TAG_GEO = new THREE.CylinderGeometry(0.012, 0.012, 0.0035, 20);
// 27-01-02 鏡腳戳到耳朵外面、戳進臉裡：以前是一根直的棍子，寬度只看一個地方 → 照這張臉在那個高度的側面一路貼過去，到耳朵根部就沒進去，不疊在耳朵上
//   高度在 y0～y1 之間的三角形先挑出來，回傳「這一側、高度 y、前後位置 z 的地方，最外面離中間多遠」（那裡沒有東西＝0）。list：[[形狀, 換到臉的座標（沒有＝本來就是）]]
function sideOf(list, y0, y1) {
  const T = [], v = new THREE.Vector3();
  for (const [geo, M] of list) {
    const P = geo.attributes.position, I = geo.index ? geo.index.array : null, X = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (M) v.applyMatrix4(M); v.toArray(X, i * 3); }
    for (let i = 0, n = I ? I.length : P.count; i < n; i += 3) { const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3, ya = X[a + 1], yb = X[b + 1], yc = X[c + 1]; if (Math.min(ya, yb, yc) > y1 || Math.max(ya, yb, yc) < y0) continue; T.push([X[a], ya, X[a + 2], X[b], yb, X[b + 2], X[c], yc, X[c + 2]]); }
  }
  return (s, y, z) => { let m = 0; for (const [xa, ya, za, xb, yb, zb, xc, yc, zc] of T) {
    if ((za > z && zb > z && zc > z) || (za < z && zb < z && zc < z)) continue;
    const d = (yb - ya) * (zc - za) - (yc - ya) * (zb - za); if (Math.abs(d) < 1e-14) continue;
    const u = ((y - ya) * (zc - za) - (yc - ya) * (z - za)) / d, w = ((yb - ya) * (z - za) - (y - ya) * (zb - za)) / d; if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
    m = Math.max(m, s * (xa + u * (xb - xa) + w * (xc - xa))); } return m; };
}
// 眼鏡的零件收集起來，同一種材質最後合成一塊畫（鏡框＋鏡腳一塊、鏡片一塊）。skin、hair：臉皮、頭髮的 sideOf；ef 耳朵前緣、eb 後緣、et 鏡腳最高只能架在耳朵的這個高度
function glassKit(skin, hair, th, ef, eb, et) {
  const L = new Map(), add = (q, mat, x, y, zz, ro = 0) => { q.translate(x, y, zz); if (!L.has(mat)) L.set(mat, { ro, list: [] }); L.get(mat).list.push(q); };
  const arm = (s, ox, oz, y, mat) => {
    const a0 = s * ox, hx = th * 0.7, N = 14, P = [[oz, a0]], yE = Math.min(y, et), yAt = (z) => y + (yE - y) * Math.min(1, (z - oz) / (ef - oz)); let zs = ef;
    const W = (z) => { let m = 0; for (const k of [-0.8, 0, 0.8]) m = Math.max(m, skin(s, yAt(z) + k * th, z)); return m; };
    for (let z = ef - 0.018; z < eb; z += 0.001) { const w = W(z); if (w && W(z + 0.002) - w > 0.0011) { zs = z; break; } }   // 臉側開始往外翹的地方＝耳朵前緣
    for (let i = 1; i <= N; i++) { const z = oz + (zs - oz) * i / N, w = W(z), h = hair(s, yAt(z), z); P.push([z, w ? (h > w && h < w + 0.006 ? h + hx * 0.4 : w) + hx * 1.25 : 0]); }   // 貼著頭皮的短鬢角：架在上面；蓬的頭髮：從底下過
    // 只留最外面撐著的那幾點：鏡腳是硬的，從鏡框直直連到臉最寬的地方、再到耳朵
    const H = []; for (const p of P) { if (!p[1]) continue; while (H.length > 1) { const a = H[H.length - 2], b = H[H.length - 1]; if ((b[1] - a[1]) * (p[0] - a[0]) <= (p[1] - a[1]) * (b[0] - a[0])) H.pop(); else break; } H.push(p); }
    const w0 = W(zs) || H[H.length - 1][1] - hx; let ze = zs; while (ze < zs + 0.008 && W(ze) && W(ze) < w0 + hx * 1.5) ze += 0.0005;   // 沒進耳朵根部，不疊在耳朵上面
    H.push([ze + 0.0005, w0 + hx * 0.3]);
    const pos = [], ix = [], hy = th * 0.8;
    H.forEach(([z, x], i) => { const q = i === H.length - 1 ? 0.6 : 1; for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pos.push(s * (x + dx * hx * q), yAt(z) + dy * hy * q, z); if (i) for (let k = 0; k < 4; k++) { const a = i * 4 - 4 + k, b = i * 4 - 4 + (k + 1) % 4; if (s > 0) ix.push(a, a + 4, b, b, a + 4, b + 4); else ix.push(a, b, a + 4, b, b + 4, a + 4); } });
    const e = H.length * 4 - 4; if (s > 0) ix.push(e, e + 3, e + 1, e + 1, e + 3, e + 2); else ix.push(e, e + 1, e + 3, e + 1, e + 2, e + 3);
    let q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); q.setIndex(ix); q = q.toNonIndexed(); q.computeVertexNormals(); add(q, mat, 0, 0, 0);
  };
  const done = (g) => { for (const [mat, { ro, list }] of L) {
    const geo = new THREE.BufferGeometry(), n = list.reduce((a, q) => a + q.attributes.position.count, 0), I = [];
    for (const [name, w] of [['position', 3], ['normal', 3], ['uv', 2]]) { const A = new Float32Array(n * w); let o = 0; for (const q of list) { A.set(q.attributes[name].array, o); o += q.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(A, w)); }
    let o = 0; for (const q of list) { const c = q.attributes.position.count; if (q.index) for (const k of q.index.array) I.push(k + o); else for (let k = 0; k < c; k++) I.push(k + o); o += c; }
    geo.setIndex(I); const m = new THREE.Mesh(geo, mat); m.renderOrder = ro; m.frustumCulled = false; g.add(m); } };
  return { add, arm, done };
}
// 第 3 批眼鏡（12-28）：8 愛心、9 星星、10 像素、11 夕陽風鏡（一整片）
function glassesMore(kind, { add, arm }, { Le, Re, eyeD, ey, r, th, z, hw }) {
  const tint = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
  if (kind < 10) {
    const k = r * (kind === 8 ? 1.3 : 1.55), shape = (q, S = new THREE.Shape()) => {
      if (kind === 8) { S.moveTo(0, -0.92 * q); S.bezierCurveTo(-0.55 * q, -0.45 * q, -1.02 * q, -0.1 * q, -0.98 * q, 0.34 * q); S.bezierCurveTo(-0.94 * q, 0.82 * q, -0.24 * q, 0.9 * q, 0, 0.42 * q); S.bezierCurveTo(0.24 * q, 0.9 * q, 0.94 * q, 0.82 * q, 0.98 * q, 0.34 * q); S.bezierCurveTo(1.02 * q, -0.1 * q, 0.55 * q, -0.45 * q, 0, -0.92 * q); }
      else for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? q * 0.6 : q; if (i) S.lineTo(Math.cos(a) * R, Math.sin(a) * R); else S.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
      return S; };
    const F = shape(k); F.holes.push(shape(k * (kind === 8 ? 0.78 : 0.74), new THREE.Path())); const fm = accM(kind === 8 ? 0xE0153F : 0xFFBE0A), fg = new THREE.ExtrudeGeometry(F, { depth: th * 1.2, bevelEnabled: true, bevelThickness: th * 0.35, bevelSize: th * 0.35, bevelSegments: 2, curveSegments: 14 }), lg = new THREE.ShapeGeometry(shape(k * 0.82), 14), lm = kind === 8 ? tint(0xFF4F7E, 0.78) : tint(0x2B1D3A, 0.86);
    for (const c of [Le, Re]) { const s = Math.sign(c.x), x = c.x + s * r * 0.06; add(fg.clone(), fm, x, c.y, z - th); add(lg.clone(), lm, x, c.y, z, 20); arm(s, x + s * k * 0.93, z, c.y + k * 0.3, fm); }
    add(new THREE.BoxGeometry(eyeD - k * (kind === 8 ? 1.55 : 1.3), th * 1.5, th * 1.5), fm, (Le.x + Re.x) / 2, ey + k * 0.3, z);
  } else if (kind === 10) {   // 像素：一格一格的黑墨鏡，每片兩格反光
    const p = eyeD * 0.135, bk = accM(0x15161B), wt = new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), y0 = ey + p * 1.6, box = (x0, x1, row, m, d = 0.7, dz = 0) => add(new THREE.BoxGeometry((x1 - x0) * p, p, p * d), m, (x0 + x1) / 2 * p, y0 - row * p, z - p * 0.2 - dz);
    box(-7.4, 7.4, 0, bk); for (const s of [-1, 1]) { const f = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)]; box(...f(1, 7), 1, bk); box(...f(1, 7), 2, bk); box(...f(2, 6), 3, bk); const o = s < 0 ? -7 : 1; for (const [x, row] of [[1, 2], [2, 1], [3, 2], [4, 1]]) box(o + x, o + x + 1, row, wt, 0.1, p * 0.36); arm(s, s * p * 7.2, z, y0, bk); }
  } else {   // 夕陽風鏡：一整片弧面鏡，白色上框、鼻樑缺口
    const R = hw * 1.22, H = eyeD * 0.74, half = Math.min(1.15, Math.asin(Math.min(0.96, hw * 1.03 / R))), N = 40, P = [], U = [], I = [], cz = z - eyeD * 0.06 + R;
    for (let i = 0; i <= N; i++) { const q = i / N * 2 - 1, a = q * half, x = Math.sin(a) * R, zz = cz - Math.cos(a) * R, top = ey + H * (0.5 - 0.1 * q * q), nose = Math.exp(-((q / 0.17) ** 2)), bot = ey - H * (0.5 - 0.26 * Math.abs(q) ** 3 - 0.36 * nose); P.push(x, top, zz, x, bot, zz); U.push(1 - i / N, 1, 1 - i / N, 0); if (i < N) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); lg.setIndex(I); lg.computeVertexNormals(); add(lg, mirrorLens(11), 0, 0, 0, 20);
    const pt = []; for (let i = 0; i <= N; i += 2) pt.push(V(P[i * 6], P[i * 6 + 1], P[i * 6 + 2])); const fm = accM(0xF6F6F2); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pt), 40, th * 0.95, 8), fm, 0, 0, 0); for (const s of [-1, 1]) arm(s, s * Math.sin(half) * R, cz - Math.cos(half) * R, ey + H * 0.38, fm);
  }
}
// 眼鏡、帽子都照臉那顆頭的大小（VRoid 自己的座標：朝 -Z）
function headAcc(L, Df, gf, groups) {
  const eq = L.eq || {}, v = new THREE.Vector3();
  const iris = Df.face.find(f => f.kind === 'iris'), skin = Df.face.find(f => f.kind === 'skin'); if (!iris || !skin) return;
  const p = iris.geo.attributes.position, Le = V(0, 0, 0), Re = V(0, 0, 0); let nl = 0, nr = 0;
  for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); if (v.x > 0) { Le.add(v); nl++; } else { Re.add(v); nr++; } }
  Le.multiplyScalar(1 / nl); Re.multiplyScalar(1 / nr);
  const eyeD = Le.distanceTo(Re), ey = (Le.y + Re.y) / 2;
  if (eq.glasses) {
    let hw = 0; { const a = skin.geo.attributes.position; for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k); if (Math.abs(v.y - ey) < 0.015 && v.z < Le.z + 0.12) hw = Math.max(hw, Math.abs(v.x)); } if (!hw) hw = Math.abs(Le.x) * 1.7; }
    const kind = eq.glasses, g = new THREE.Group(), r = eyeD * 0.34, th = r * (kind === 2 ? 0.07 : 0.1), z = Math.min(Le.z, Re.z) - eyeD * 0.3;
    const frameM = accM(kind === 2 ? 0xB98A2E : kind === 7 ? 0xF4F4F0 : 0x1C1C20), lensM = LENS_C[kind] ? mirrorLens(kind) : new THREE.MeshBasicMaterial({ color: kind === 3 ? 0x182030 : 0xDDEEFF, transparent: true, opacity: kind === 3 ? 0.82 : 0.12, depthWrite: false, side: THREE.DoubleSide });
    const sx = kind > 2 ? 1.15 : 1.05, sy = kind > 2 ? 0.72 : 0.8;
    // 鏡腳從鏡框貼著臉側走到耳朵根部（glassKit）
    const Hs = Df.skinBox.max.y - Df.skinBox.min.y, ear = phoneEar(Df, ey, Hs), ef = ear ? ear.z - ear.d / 2 : z + hw * 1.2, eb = ear ? ear.z + ear.d / 2 : ef;
    const et = ear ? ear.y + ear.h * 0.28 : ey, y0 = Math.min(ey, et) - r, y1 = ey + eyeD * 0.6, Mi = gf.matrix.clone().invert(), hs = [];
    for (const q of groups) for (const o of q.children) if (o.userData.hair && !o.userData.of && !o.userData.tail && !o.userData.still) hs.push([o.geometry, q === gf ? null : Mi.clone().multiply(q.matrix)]);
    const kit = glassKit(sideOf([[(gf.children.find(o => o.userData.kind === 'skin') || { geometry: skin.geo }).geometry]], y0, y1), sideOf(hs, y0, y1), th, ef, eb, et);
    if (kind > 7) glassesMore(kind, kit, { Le, Re, eyeD, ey, r, th, z, hw }); else {
      for (const c of [Le, Re]) { const s = Math.sign(c.x); kit.add(new THREE.TorusGeometry(r, th, 8, 32).scale(sx, sy, 1), frameM, c.x, c.y, z); kit.add(new THREE.CircleGeometry(r, 32).scale(sx, sy, 1), lensM, c.x, c.y, z, 20); kit.arm(s, c.x + s * r * sx, z, c.y + r * 0.2, frameM); }
      kit.add(new THREE.TorusGeometry(Math.max(r * 0.2, eyeD / 2 - r * sx), th * 0.8, 6, 16, Math.PI), frameM, (Le.x + Re.x) / 2, ey + r * 0.1, z);
    }
    kit.done(g); gf.add(g);
  }
  if (eq.phones && !WINTER) addPhones(gf, Df, eyeD, ey, eq.phones - 1, !!eq.hat);   // 戴帽子的話頭帶跨在帽子外面；雪地戴聖誕帽就不戴耳機（12-22 使用者「耳機穿模了」：聖誕帽又大又尖，頭帶、耳罩都插進帽子裡；裝備本來就是耳機、帽子只能戴一樣）
  if (WINTER) return addSanta(gf, Df);   // 雪地：聖誕帽（取代自己的帽子）
  if (eq.hat) return addHat(gf, Df, eq.hat === 1 ? 0x1C1C20 : 0xF2F2F0);   // 帽子的形狀給 hairUnderHat 用
}
// ---------- 耳罩式耳機（七天任務第 1 天禮物，可換 5 色；自己畫的造型，不印任何牌子） ----------
// 大小照頭型（跟帽子同一套 hatShape）：頭帶繞過頭頂、耳罩貼在耳朵外面。座標＝臉那顆頭（朝 -Z）
export const PHONE_COLORS = [
  { name: '霧白', body: 0xDCD9D2, pad: 0xC9C5BD, metal: 0xB8B3AA },
  { name: '午夜藍', body: 0x2E3D5C, pad: 0x26324B, metal: 0x46587A },
  { name: '曜石黑', body: 0x262629, pad: 0x1C1C1F, metal: 0x4A4A50 },
  { name: '煙燻粉', body: 0xD8C2C4, pad: 0xC6AEB1, metal: 0xB9A2A5 },
  { name: '鼠尾草綠', body: 0x8D9783, pad: 0x7B8572, metal: 0x9FA894 },
  { name: '薰衣草紫', body: 0xC3B4DA, pad: 0xAE9DC8, metal: 0xB2A6C6 },
];
const PHONE_M = new Map(), phoneM = (c, o = {}) => { const k = c + JSON.stringify(o); if (!PHONE_M.has(k)) PHONE_M.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, ...o })); return PHONE_M.get(k); };
// 繞 Y 軸轉一圈的形狀（pts＝[半徑, 高度]），轉成朝 +X（sd＝1）或 -X 的耳罩零件；垂直方向拉長成橢圓
function phoneLathe(pts, sd, mat, ell) {
  const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40); geo.rotateZ(-sd * Math.PI / 2); geo.scale(1, ell, 1);
  const m = new THREE.Mesh(geo, mat); return m;
}
function phoneEar(D, ey, H) {
  if (D.ear !== undefined) return D.ear;
  const p = skinOf(D).geo.attributes.position; let mx = 0;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < ey - H * 0.25 || y > ey + H * 0.1) continue; mx = Math.max(mx, Math.abs(p.getX(i))); }
  // 整個耳朵：比頭的側面還往外的那些點（外面 15%）取上下前後的範圍，中心＝耳朵正中間
  let n = 0, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.count; i++) { const yy = p.getY(i); if (yy < ey - H * 0.25 || yy > ey + H * 0.1 || Math.abs(p.getX(i)) < mx * 0.85) continue; const zz = p.getZ(i); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); z0 = Math.min(z0, zz); z1 = Math.max(z1, zz); n++; }
  return (D.ear = n ? { x: mx, y: (y0 + y1) / 2, z: (z0 + z1) / 2, h: y1 - y0, d: z1 - z0 } : null);
}
function addPhones(g, D, eyeD, ey, ci, withHat) {
  const C = PHONE_COLORS[ci] || PHONE_COLORS[0], { c, s, H } = hatShape(D), grp = new THREE.Group();
  const body = phoneM(C.body), dark = phoneM(C.pad, { roughness: 0.85 }), metal = phoneM(C.metal, { roughness: 0.3, metalness: 0.55 }), cloth = phoneM(0x1A1A1C, { roughness: 1 });
  // 耳朵：臉皮在眼睛上下那段高度裡，最往兩側凸出去的那些點（耳朵外緣）→ 耳罩中心對準它、整個蓋住
  const ear = phoneEar(D, ey, H);
  // 量到的是耳朵最外圈（耳輪）；耳朵前半部接臉的地方比它前面、耳垂比它低 → 耳罩中心往前、往下挪，半徑要大到前後上下都包住
  const cupR = H * 0.17, ell = 1.3, cupD = H * 0.075, padD = H * 0.05, cupY = ear ? ear.y - H * 0.035 : ey - H * 0.08, cupZ = ear ? ear.z - H * 0.045 : c.z + s.z * 0.08;
  const cupX = Math.max(ear ? ear.x + H * 0.01 : 0, s.x * 0.9) + padD;   // 耳墊靠頭那面壓在耳朵外面
  const yb = cupY + cupR * ell, bandR = H * 0.024, bandZ = 2.4;
  // 頭帶中心線：兩端在耳罩正上方，往上繞過頭頂；每一點都推到帽子外面（hatR≥ 帽子表面＋頭帶厚度），戴帽子時就跨在帽子上
  const minR = (withHat ? 1.0 : 1.02) + (bandR * 1.3) / Math.min(s.x, s.y);
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48 * Math.PI, top = c.y + s.y * 1.0, p = V(Math.cos(t) * (cupX + cupD * 0.35), yb + H * 0.05 + (top - yb) * Math.sin(t) ** 0.65, cupZ);
    const q = V((p.x - c.x) / s.x, (p.y - c.y) / s.y, (p.z - c.z) / s.z);
    for (let k = 0; k < 30 && hatR(q.x, q.y, q.z) < minR; k++) { q.x *= 1.01; q.y = q.y > 0 ? q.y * 1.01 : q.y; }
    pts.push(V(c.x + q.x * s.x, c.y + q.y * s.y, p.z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const flat = (geo, k) => { geo.translate(0, 0, -cupZ); geo.scale(1, 1, k); geo.translate(0, 0, cupZ); return geo; };   // 前後壓扁成寬帶
  grp.add(new THREE.Mesh(flat(new THREE.TubeGeometry(curve, 80, bandR, 12), bandZ), body));
  const inner = new THREE.CatmullRomCurve3(pts.slice(9, 40).map(p => { const d = V(p.x - c.x, p.y - c.y, 0).normalize(); return V(p.x - d.x * bandR * 0.9, p.y - d.y * bandR * 0.9, p.z); }));
  grp.add(new THREE.Mesh(flat(new THREE.TubeGeometry(inner, 50, bandR * 0.75, 10), bandZ * 1.05), dark));   // 頭頂內側軟墊
  for (const sd of [-1, 1]) {
    const cup = new THREE.Group(); cup.position.set(sd * cupX, cupY, cupZ); grp.add(cup);
    // 外殼：側面微微往外收、外緣圓角、外蓋微凸
    cup.add(phoneLathe([[0.001, cupD * 1.06], [cupR * 0.55, cupD * 1.03], [cupR * 0.82, cupD * 0.97], [cupR * 0.93, cupD * 0.88], [cupR * 0.985, cupD * 0.74], [cupR, cupD * 0.55], [cupR, 0.001], [cupR * 0.6, 0]], sd, body, ell));
    // 外蓋跟側面之間的一圈接縫
    cup.add(phoneLathe([[cupR * 0.9, cupD * 0.86], [cupR * 0.955, cupD * 0.79], [cupR * 0.995, cupD * 0.72]], sd, metal, ell));
    // 耳墊：厚厚一圈皮質，靠頭那面微微鼓起、中間凹進去
    cup.add(phoneLathe([[cupR * 0.97, 0.002], [cupR * 1.0, -padD * 0.35], [cupR * 0.96, -padD * 0.8], [cupR * 0.85, -padD], [cupR * 0.62, -padD * 0.98], [cupR * 0.5, -padD * 0.75], [cupR * 0.47, -padD * 0.2], [cupR * 0.47, 0.002]], sd, dark, ell));
    cup.add(phoneLathe([[0.001, -padD * 0.25], [cupR * 0.48, -padD * 0.25]], sd, cloth, ell));   // 耳墊中間的布
    // 頭帶接到耳罩：金屬滑桿＋上面一顆轉軸
    const stemH = H * 0.07, stem = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.007, H * 0.007, stemH, 10), metal); stem.position.set(sd * cupD * 0.35, cupR * ell + stemH * 0.5 - H * 0.01, 0); cup.add(stem);
    const hinge = new THREE.Mesh(new THREE.CapsuleGeometry(H * 0.016, H * 0.03, 4, 10), body); hinge.rotation.x = Math.PI / 2; hinge.position.set(sd * cupD * 0.35, cupR * ell + H * 0.004, 0); cup.add(hinge);
  }
  grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  g.add(grp);
}
// ---------- 帽子 ----------
// 2026-12-01 重做（使用者：帽子穿模）：大小照頭型（不照頭髮，雙馬尾才不會變成大草帽、平頭才不會露出頭皮），帽冠下面有一圈帽緣、帽簷直接接在帽緣上（以前中間有縫），
// 頭髮從帽緣下面就開始往裡收。座標＝臉那顆頭（朝 -Z）；帽子座標：除以 s 之後 y＝0 是帽緣、半徑 1 是帽子表面
const HAT_P = 2.2, HAT_LIP = 0.13;   // 帽冠形狀（2＝橢圓球，越大越飽滿）、帽緣往下多長（帽冠高度的比例）
const hatR = (x, y, z) => (y > 0 ? ((x * x + z * z) ** (HAT_P / 2) + y ** HAT_P) ** (1 / HAT_P) : Math.hypot(x, z));
function hatShape(D) {
  if (D.hat) return D.hat;
  const sb = D.skinBox, H = sb.max.y - sb.min.y, rims = eyeRims(D), eyeY = (rims[1].c.y + rims[-1].c.y) / 2, skin = skinOf(D).geo, p = skin.attributes.position;
  const base = eyeY + (sb.max.y - eyeY) * 0.5, ids = new Set(skin.index.array); let fz = 1e9;
  for (const k of ids) if (p.getY(k) > base - H * 0.03) fz = Math.min(fz, p.getZ(k));
  const s = V(H * 0.455, sb.max.y - base + H * 0.075, H * 0.5), c = V(0, base, fz + H * 0.465);
  let m = 0; for (const k of ids) { const y = p.getY(k); if (y > base - H * 0.03) m = Math.max(m, hatR((p.getX(k) - c.x) / s.x, (y - c.y) / s.y, (p.getZ(k) - c.z) / s.z)); }
  if (m > 0.89) s.multiplyScalar(m / 0.89);   // 頭皮一定包得住，還留位置給頭髮
  return (D.hat = { c, s, H });
}
// 27-01-02 重做（看起來像安全帽：一顆光滑的蛋、帽緣全平）→ 布做的棒球帽：六片布各自微微鼓起、縫線、後面半圓開口＋扣帶、後緣往下包住後腦、帽簷兩邊往下彎、外圈描線
//   縫線用點的顏色畫（不用貼圖）；整頂（帽冠＋帽簷＋扣帶）一次畫完。黑色的縫線比布亮、白色的比布暗
//   後緣往下：帽子座標裡越後面的點往下拉（CAP_SH），越靠帽頂拉越少；capDn 帽子 → 拉過的、capUp 反過來（收頭髮時用）
const CAP_SH = 0.34, CAP_ARCH = [0.52, 0.36];   // 開口：半寬（弧度）、多高
const capSh = (z) => CAP_SH * sstep(-0.45, 1, z), capDn = (y, z) => y - capSh(z) * (1 - Math.min(1, Math.max(0, y))), capUp = (y, z) => { const k = capSh(z); return y >= 1 ? y : y <= -k ? y + k : (y + k) / (1 + k); };
const CAP_U = new Map();
function capUnit(dark) {
  if (CAP_U.has(dark)) return CAP_U.get(dark);
  const pos = [], col = [], ix = [], line = dark ? 2.6 : 0.66, soft = dark ? 1.5 : 0.86;
  const build = (nu, nv, f) => { const o = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [x, y, z, c] = f(i, j); pos.push(x, capDn(y, z), z); col.push(c, c, c); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } };
  const SEAM = [0, 0.035, 0.18, 0.34, 0.5, 0.66, 0.82, 0.965];
  build(48, 16, (q, j) => {
    const a = (Math.floor(q / 8) + SEAM[q % 8]) / 6 * Math.PI * 2, seam = q % 8 === 0, back = Math.abs(a - Math.PI), puff = Math.sin(SEAM[q % 8] * Math.PI);
    if (j > 13) { const [r, y] = [[0.085, 0.985], [0.075, 1.04], [0, 1.055]][j - 14]; return [Math.sin(a) * r, y, -Math.cos(a) * r, j === 14 ? soft : 1]; }
    const open = back < CAP_ARCH[0] ? CAP_ARCH[1] * Math.sqrt(1 - (back / CAP_ARCH[0]) ** 2) + 0.001 : 0, y0 = open - HAT_LIP * (open ? Math.max(0, 1 - open * 6) : 1);   // 這一條從哪裡開始：帽緣，或開口的邊
    const edge = y0 + [0, 0.06, HAT_LIP][Math.min(j, 2)], t0 = Math.asin(Math.min(1, Math.max(0, y0 + HAT_LIP)) ** (HAT_P / 2)), t = t0 + (Math.PI / 2 - t0) * (j - 2) / 11.6, y = j < 3 ? edge : Math.sin(t) ** (2 / HAT_P), r0 = y <= 0 ? 1 : Math.max(0, 1 - y ** HAT_P) ** (1 / HAT_P);
    const up = Math.sin(Math.PI * Math.min(1, Math.max(0, y))), c = Math.cos(a);
    // 前面兩片比較挺、每片中間鼓一點、縫線凹一點；側面和後面有兩三道很淺的軟凹凸（布的感覺）
    let k = 1 + 0.035 * Math.max(0, c) * up + 0.014 * puff * up - (seam && j > 2 ? 0.012 : 0) + 0.012 * Math.max(0, Math.sin(3 * a + 1.2 + 3.5 * y)) * (1 - Math.max(0, c)) * (1 - Math.max(0, y)); if (j === 1) k -= 0.006;
    return [Math.sin(a) * r0 * k, y, -Math.cos(a) * r0 * k, j === 2 ? line : j < 2 ? 1 : seam ? line : 1];
  });
  // 帽簷：從帽緣往前伸，中間平、兩邊往下彎；上面兩道車線、下面暗一點
  build(24, 14, (i, j) => {
    const v = j / 14, a = (i / 12 - 1) * 1.2, e = 0.6 * Math.max(0, Math.cos(a / 1.2 * Math.PI / 2)) ** 0.72, d = (v < 0.45 ? v / 0.45 : v < 0.55 ? 1 : (1 - v) / 0.45) * e, dn = v < 0.5 ? 0 : 0.026;
    return [Math.sin(a) * (0.985 + d * 0.42), -HAT_LIP * 0.35 - dn - d * 0.13 - 0.8 * d * Math.sin(a) ** 2, -Math.cos(a) * 0.985 - d, v >= 0.5 ? 0.72 : j === 2 || j === 4 || j === 6 ? soft : 1];
  });
  // 開口下面的扣帶
  build(8, 2, (i, j) => { const a = Math.PI + (i / 4 - 1) * (CAP_ARCH[0] + 0.05), r = 0.992 + (j === 1 ? 0.012 : 0); return [Math.sin(a) * r, -HAT_LIP + j * 0.07, -Math.cos(a) * r, j === 1 ? 1 : soft]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); CAP_U.set(dark, g); return g;
}
function addHat(g, D, color) {
  const h = hatShape(D), dark = color < 0x808080, C = D.cap ||= {}, geo = C[dark] ||= (() => { const q = capUnit(dark).clone().scale(h.s.x, h.s.y, h.s.z).translate(h.c.x, h.c.y, h.c.z); q.computeVertexNormals(); return q; })();
  const m = new THREE.Mesh(geo, accM(color, { side: THREE.DoubleSide, vertexColors: true })); m.castShadow = true; m.frustumCulled = false; m.userData.hat = 'crown'; g.add(m); makeOutline(m, 0.0014);
  return { ...h, cap: 1 };
}
// 聖誕帽（第二版）：一整片圓錐從帽緣尖上去、過了頭頂往後垂（第一版是帽冠＋一根管子，看起來像鴨舌帽接管子）；
//   下半段一定包住一般帽冠的形狀（hairUnderHat 照帽冠收頭髮，頭髮不會穿出來）；帽緣一圈蓬鬆白毛、尖端毛球都用雜訊做凹凸；
//   形狀用「帽子座標」做好一次，每個人照頭型縮放後各自一份（描邊才粗細一致）
let SANTA = null;
function santaGeos() {
  if (SANTA) return SANTA;
  const N = 28, M = 34, pos = [], ix = [];
  const P = (t) => new THREE.Vector3(0.16 * t ** 3, 0.12 + 3.1 * t - 2.35 * t * t, 1.3 * t ** 2.6), rad0 = (t) => 1.04 * (1 - t) ** 0.95 + 0.045, crownR = (y) => (y <= 0 ? 1 : y >= 1 ? 0 : (1 - y ** HAT_P) ** (1 / HAT_P)), rad = (t) => { const q = P(t), cr = t < 0.5 ? crownR(q.y) : 0; return Math.max(rad0(t), cr > 0 ? cr * 1.08 + q.z : 0); };   // 只看往上那一段（垂下來的尖端高度又回到 1 以下，不能也撐大）   // 下半段至少比一般帽冠大一圈（頭髮收到帽冠裡面，不會從聖誕帽前面穿出來）
  const Tn = new THREE.Vector3(), Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), ref = new THREE.Vector3(1, 0, 0);
  for (let j = 0; j <= M; j++) {
    // 12-22 帽子後面露出一塊頭髮：每一圈原本都垂直帽子中線，中線往後彎的地方那幾圈變成直立的，切過後腦時比頭還小（最多凹進去 0.3）。
    //   改成往上那段的圈保持水平（半徑本來就照水平切面算），到帽頂附近（0.45～0.72）才慢慢轉成垂直中線 → 整個帽冠都包得住
    const t = j / M, w = sstep(0.45, 0.72, t); Tn.copy(P(Math.min(1, t + 0.01))).sub(P(Math.max(0, t - 0.01))).normalize().multiplyScalar(w); Tn.y += 1 - w; Tn.normalize(); Nn.crossVectors(ref, Tn).normalize(); Bn.crossVectors(Tn, Nn);
    const c = P(t), r = rad(t) * (1 + 0.025 * Math.sin(t * 19));   // 布的皺摺：半徑沿著帽子微微起伏
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, w = r * (1 + 0.02 * Math.sin(a * 5 + t * 7)); pos.push(c.x + (Nn.x * Math.cos(a) + Bn.x * Math.sin(a)) * w, c.y + (Nn.y * Math.cos(a) + Bn.y * Math.sin(a)) * w, c.z + (Nn.z * Math.cos(a) + Bn.z * Math.sin(a)) * w); }
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }   // 面朝外（描邊只畫背面，面反了描邊會整片蓋住帽子）
  const cone = new THREE.BufferGeometry(); cone.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cone.setIndex(ix); cone.computeVertexNormals();
  // 12-22 使用者「帽子尾巴不會甩」：垂下來那段交給頭髮甩動（hair-sway.js），每一圈甩多少：帽頂以下不動、越往尖端越多
  const hw = new Float32Array((M + 1) * (N + 1)); for (let j = 0; j <= M; j++) hw.fill(Math.min(1, Math.max(0, (j / M - 0.4) / 0.6)) ** 1.4, j * (N + 1), (j + 1) * (N + 1));
  cone.setAttribute('hw', new THREE.BufferAttribute(hw, 1));
  const fluff = (g, amt, f) => { const q = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const h = Math.sin(v.x * f * 1.7 + v.z * f) * Math.sin(v.y * f * 2.1 + v.x * f * 0.7) * Math.sin(v.z * f * 1.3 - v.y * f); q.setXYZ(i, v.x + nn.getX(i) * amt * h, v.y + nn.getY(i) * amt * h, v.z + nn.getZ(i) * amt * h); } g.computeVertexNormals(); return g; };
  const band = fluff(new THREE.TorusGeometry(1.05, 0.2, 14, 64).rotateX(Math.PI / 2).translate(0, 0.02, 0), 0.07, 9);
  const end = P(1), ball = fluff(new THREE.IcosahedronGeometry(0.26, 3).translate(end.x, end.y - 0.06, end.z + 0.04), 0.06, 14);
  ball.setAttribute('hw', new THREE.BufferAttribute(new Float32Array(ball.attributes.position.count).fill(1), 1));
  const piv = P(0.45), dir = end.clone().sub(P(0.62)); dir.x = 0;   // 甩動的綁點（帽頂那一彎）、垂下來的方向（左右對稱）
  return (SANTA = { cone, band, ball, piv, dir });
}
function addSanta(g, D) {
  const S = santaGeos(), hat = hatShape(D), m4 = new THREE.Matrix4().compose(hat.c, new THREE.Quaternion(), hat.s), sw = [];
  for (const [geo, col, ow] of [[S.cone, SANTA_C, 0.0014], [S.band, SANTA_FUR, 0.0012], [S.ball, SANTA_FUR, 0.0012]]) {
    const moves = geo !== S.band, m = new THREE.Mesh(geo.clone().applyMatrix4(m4), moves ? toon({ color: col }) : accM(col));   // 會甩的各自一份材質（甩多少是每個人自己的）
    m.geometry.computeVertexNormals(); m.castShadow = true; m.frustumCulled = false; m.userData.still = 1; m.userData.hat = 'crown'; g.add(m); makeOutline(m, ow).userData.olw = ow;
    if (moves) sw.push(m);
  }
  g.userData.santa = { g, kind: 'santa', pivot: S.piv.clone().multiply(hat.s).add(hat.c), dir: S.dir.clone().multiply(hat.s), meshes: sw };
  return hat;
}
// ⚠ 這裡的座標是一般陣列（[...]），不可以丟進 three.js 的 fromArray／toArray：V8 看過這種陣列後，會把全頁的矩陣（elements）都換成慢的格式，
//   場上只要有一個人戴帽子，每格就多 7～8 毫秒（12-12 查開局卡頓時量到：12 → 20 毫秒）。自己一格一格讀寫
// 太長的邊從中間切開（相鄰的面共用同一個切點，不會裂），收頭髮時面才會跟著帽子彎；M＝頭髮 → 帽子座標
function splitLong(src, toHat, max) {
  const A = { position: [...src.attributes.position.array], normal: [...src.attributes.normal.array], uv: [...src.attributes.uv.array] }; let ix = [...src.index.array];
  const v = new THREE.Vector3(), N = [], at = (k) => N[k] || (N[k] = (toHat(v.set(A.position[k * 3], A.position[k * 3 + 1], A.position[k * 3 + 2])), [v.x, v.y, v.z]));
  for (let pass = 0; pass < 3; pass++) {
    const mid = new Map(), out = []; let any = false;
    const cut = (a, b) => {
      const key = a < b ? a + '_' + b : b + '_' + a; if (mid.has(key)) return mid.get(key);
      const p = at(a), q = at(b), need = Math.max(p[1], q[1]) > -1.2 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > max; let r = -1;
      if (need) { r = A.position.length / 3; for (const [n, w] of [['position', 3], ['normal', 3], ['uv', 2]]) for (let k = 0; k < w; k++) A[n].push((A[n][a * w + k] + A[n][b * w + k]) / 2); any = true; }
      mid.set(key, r); return r;
    };
    for (let t = 0; t < ix.length; t += 3) {
      let [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], [x, y, z] = [cut(a, b), cut(b, c), cut(c, a)];
      for (let k = 0; k < 2 && !((x >= 0 && (y >= 0 || z < 0)) || (x < 0 && y < 0 && z < 0)); k++) { [a, b, c] = [b, c, a]; [x, y, z] = [y, z, x]; }   // 轉成：切 1 邊＝x、切 2 邊＝x y
      if (x < 0) out.push(a, b, c); else if (y < 0) out.push(a, x, c, x, b, c); else if (z < 0) out.push(a, x, c, x, y, c, x, b, y); else out.push(a, x, z, x, b, y, z, y, c, x, y, z);
    }
    ix = out; if (!any) break;
  }
  return { A, ix };
}
// 戴帽子：帽子範圍裡的頭髮往裡收到帽子裡面，帽緣以下慢慢放出來（程式做的馬尾不動，從帽子後面露出來）。同一種髮型＋頭型只算一次
const HAT_HAIR = new WeakMap();
function hairUnderHat(g, gf, hat, key) {
  const M = gf.matrix.clone().invert().multiply(g.matrix), Mi = M.clone().invert(), v = new THREE.Vector3(), cap = !!hat.cap, toHat = (q) => { q.applyMatrix4(M).sub(hat.c).divide(hat.s); if (cap) q.y = capUp(q.y, q.z); return q; }; if (cap) key += '|cap';
  for (const o of g.children) {
    if (!o.userData.hair || o.userData.tail || (cap && o.userData.tie)) continue;
    const src = o.geometry; let m = HAT_HAIR.get(src); if (!m) HAT_HAIR.set(src, m = new Map());
    if (!m.has(key)) {
      const { A, ix } = splitLong(src, toHat, 0.12), P = A.position;
      for (let k = 0; k < P.length; k += 3) {
        toHat(v.set(P[k], P[k + 1], P[k + 2]));
        const r = hatR(v.x, v.y, v.z), w = sstep(-0.55 - 0.9 * Math.max(0, r - 1), -0.2, v.y);   /* 越外面的（綁的馬尾）放出來得越慢，從帽緣下面自然垂下來 */
        if (w > 0 && r > 0.9) {
          const in0 = 0.9 + 0.06 * (1 - Math.exp(-(r - 0.9) / 0.06)), q = 1 + (in0 / r - 1) * w;   // 壓在 0.9～0.96 之間：在臉皮（0.89 以內）外面、帽子裡面，裡外層的順序不變
          v.x *= q; v.z *= q; if (v.y > 0) v.y *= q;
        }
        if (cap) {   // 後面開口那一塊：頭髮往外墊到貼著帽子（寸頭很薄），不然會從開口看到另一邊的天空
          const r2 = hatR(v.x, v.y, v.z), w2 = sstep(0.35, 0.7, v.z) * sstep(-0.5, -0.15, v.y) * (1 - sstep(0.5, 0.75, v.y)); if (w2 > 0 && r2 > 0.7 && r2 < 0.97) { const q = 1 + ((0.94 + 0.03 * (r2 - 0.7) / 0.27) / r2 - 1) * w2; v.x *= q; v.z *= q; }
        }
        if (cap) v.y = capDn(v.y, v.z);
        v.multiply(hat.s).add(hat.c).applyMatrix4(Mi); P[k] = v.x; P[k + 1] = v.y; P[k + 2] = v.z;
      }
      const ng = new THREE.BufferGeometry(); for (const [n, w] of [['position', 3], ['normal', 3], ['uv', 2]]) ng.setAttribute(n, new THREE.Float32BufferAttribute(A[n], w));
      ng.setIndex(ix); m.set(key, ng);
    }
    o.geometry = m.get(key);
  }
}

// 高馬尾、丸子頭綁在帽子蓋住的地方（以前半顆丸子浮在帽子外面）：馬尾從後面的開口穿出來、丸子移到扣帶下面。回傳綁點移了多少
function tailUnderCap(g, gf, hat, bun) {
  const tie = g.children.find((o) => o.userData.tie && !o.userData.of), tail = g.children.find((o) => o.userData.tail && !o.userData.of); if (!tie || !tail) return null;
  const M = gf.matrix.clone().invert().multiply(g.matrix), mid = (q) => { q.computeBoundingBox(); return q.boundingBox.getCenter(new THREE.Vector3()); }, a0 = mid(tie.geometry), h = a0.clone().applyMatrix4(M).sub(hat.c).divide(hat.s); if (capUp(h.y, h.z) < -0.3) return null;
  const y = bun ? -0.46 : 0.1, z = bun ? 0.8 : 0.95, to = V(h.x, capDn(y, z), z).multiply(hat.s).add(hat.c).applyMatrix4(M.clone().invert()), Q = new THREE.Quaternion();
  if (bun) Q.setFromUnitVectors(mid(tail.geometry).sub(a0).normalize(), V(0, -0.25, 1).normalize());
  const T = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Q)).multiply(new THREE.Matrix4().makeTranslation(-a0.x, -a0.y, -a0.z)), key = T.elements.map((x) => x.toFixed(5)).join();
  for (const o of g.children) { if (!o.userData.tail && !o.userData.tie) continue; const src = o.geometry; let m = HAT_HAIR.get(src); if (!m) HAT_HAIR.set(src, m = new Map()); if (!m.has(key)) m.set(key, src.clone().applyMatrix4(T)); o.geometry = m.get(key); }
  return to.sub(a0);
}

// 顏色跟測試頁一致：遊戲的燈比測試頁暗、色調處理（AgX）偏灰 → 角色材質自己補亮度、飽和度（只影響新角色，球館不變）
export const REAL_LIGHT = { uBoost: { value: 1.9 }, uSat: { value: 1.25 } };
export function setRealLight(boost, sat) { if (boost != null) REAL_LIGHT.uBoost.value = boost; if (sat != null) REAL_LIGHT.uSat.value = sat; }
// 角色的陰影用自己的材質（有骨架、沒骨架各一個）：three.js 預設全場共用一個，畫影子時在兩種模型之間換來換去，每換一次就重新查一次著色程式，
//   而且會用哪一種程式要看畫的順序，開賽那一格才冒出新的要編譯（12-12 開局卡頓）。有鏤空的頭髮（alphaTest）照預設
const DEPTH = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
// 12-14 使用者「同一球內打一打身上沙子會越來越多」：沙灘時身上沾的沙（sandy＝0～1，遊戲那邊照撲救、跑跳加；換發球拍掉）
//   照沒擺姿勢時的位置算斑點，沙才會黏在身上跟著動；正面多、背面少，越沾越多是斑點變大、變密
// 12-25 使用者「稻田的身體跟雪地的身體沒有染上身體效果欸」：沾什麼看場地（全場共用一份參數，不多畫東西）：0 沙（一粒一粒）、1 稻田的泥（一塊一塊濕濕的、小腿以下裹一層）、2 雪（一團一團白的）
const DIRT = { uDirtK: { value: 0 }, uDirtA: { value: new THREE.Color() }, uDirtB: { value: new THREE.Color() } };
const DIRT_LOOK = { beach: [0, [0.50, 0.37, 0.22], [0.74, 0.60, 0.40]], paddy: [1, [0.028, 0.018, 0.010], [0.066, 0.044, 0.026]], snow: [2, [0.80, 0.87, 0.96], [1, 1, 1]] };
export function setRealDirt(kind) { const [k, a, b] = DIRT_LOOK[kind] || DIRT_LOOK.beach; DIRT.uDirtK.value = k; DIRT.uDirtA.value.setRGB(...a); DIRT.uDirtB.value.setRGB(...b); }
setRealDirt('beach');
const SAND_GLSL = `uniform float uSandy, uDirtK; uniform vec3 uDirtA, uDirtB; varying vec3 vSdP, vSdN;
float sdH(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float sdV(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sdH(i), sdH(i + vec3(1,0,0)), f.x), mix(sdH(i + vec3(0,1,0)), sdH(i + vec3(1,1,0)), f.x), f.y), mix(mix(sdH(i + vec3(0,0,1)), sdH(i + vec3(1,0,1)), f.x), mix(sdH(i + vec3(0,1,1)), sdH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
function patchLit(root, sandy) {
  root.traverse(o => {
    if (!o.isMesh) return;
    if (o.castShadow && !o.customDepthMaterial && !Array.isArray(o.material) && !(o.material.alphaTest > 0)) o.customDepthMaterial = DEPTH[o.isSkinnedMesh ? 1 : 0];
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || m.userData.lit || !(m.isMeshToonMaterial || m.isMeshBasicMaterial) || m.side === THREE.BackSide) continue;
      m.userData.lit = 1; const lk = kindOf(o), tn = m.isMeshToonMaterial && m.gradientMap === RAMP;   /* 第一人稱的手有自己的受光，不加 */
      const prev = m.onBeforeCompile, key = m.customProgramCacheKey(), sd = !!sandy && o.isSkinnedMesh && !m.isMeshBasicMaterial, fm = lk === 'skin' && tn && o.isSkinnedMesh && !m.map && FORM_ON();
      m.onBeforeCompile = (sh, r) => {
        if (prev) prev.call(m, sh, r);
        Object.assign(sh.uniforms, REAL_LIGHT); if (tn) shadeUniforms(sh, lk); if (fm) formGlsl(sh);
        if (sd) {
          sh.uniforms.uSandy = sandy; Object.assign(sh.uniforms, DIRT);
          sh.vertexShader = 'varying vec3 vSdP, vSdN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSdP = position; vSdN = normal;');
          sh.fragmentShader = SAND_GLSL + sh.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
          if (uSandy > 0.01) {
            float sB = sdV(vSdP * 9.0) * 0.5 + sdV(vSdP * 27.0) * 0.32 + sdV(vSdP * 80.0) * 0.18, sG = sdH(floor(vSdP * 260.0)), sF = 0.5 + 0.5 * smoothstep(-0.5, 0.6, normalize(vSdN).z);
            float sT = 0.82 - 0.5 * uSandy * sF, sC = smoothstep(sT, sT + 0.12, sB) * step(0.45 - 0.4 * uSandy, sG), sM = sdH(floor(vSdP * 260.0) + 7.0);
            if (uDirtK > 0.5) { sC = smoothstep(sT, sT + 0.05, sB); sM = sB; }
            if (uDirtK > 0.5 && uDirtK < 1.5) { float sL = 0.40 + 0.2 * uSandy + (sB - 0.5) * 0.3; sC = max(sC, 1.0 - smoothstep(sL - 0.03, sL + 0.02, vSdP.y)); }
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(uDirtA, uDirtB, sM), sC * 0.9);
          }`);
        }
        sh.fragmentShader = `uniform float uBoost, uSat;
${tn ? SHADE_HEAD : ''}` + sh.fragmentShader.replace('#include <opaque_fragment>',
          `${tn ? shadeGlsl(m.userData.mf ? 'face' : !!m.userData.mg) : ''}outgoingLight *= ${m.isMeshBasicMaterial ? '1.0' : 'uBoost'};
          outgoingLight = max(mix(vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), outgoingLight, uSat), 0.0);
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => key + '+lit' + (sd ? 's' : '') + (tn ? 'k' : '') + (fm ? 'f' : ''); m.needsUpdate = true;
    }
  });
}
// ---------- 對外 ----------
let loading = null;
const BUMP_POSE = {};   // 定案墊球手型：每根骨頭的局部旋轉（男、女各一份）
async function loadBumpPose() {
  try { const j = await (await fetch(asset('assets/models/bump_pose.json?v=4'))).json(); for (const s of ['m', 'f']) { if (!j[s]) continue; BUMP_POSE[s] = {}; for (const [n, a] of Object.entries(j[s])) BUMP_POSE[s][n] = new THREE.Quaternion().fromArray(a); } }
  catch (e) { console.warn('[real] 墊球手型載入失敗', e); }
}
let bumpLoad = null, solo = false; const tplLoad = {};
const loadOne = (s) => tplLoad[s] ||= loadTpl(s).then(t => { TPL[s] = t; }, e => { console.warn('[real] 模型載入失敗', s, e); });
export function preloadReal(sex = null) {   // sex 0 男／1 女：只抓那一個（造型間，12-24；少抓約 1.2 MB）；不給＝兩個都要，比賽一律兩個
  if (globalThis.VBSettings?.sample) import('./avatar-ready.js').then(m => { readyStep = m.readyStep; m.loadReady(); }).catch(() => {});
  if (globalThis.VBSettings?.sample) import('./avatar-power.js').then(m => { powerStep = m.powerStep; }).catch(() => {});   // 接、舉、扣：腿先出力、身體跟上、手最後到
  loadMocap(); loadAct();   // 動捕移動、撲救資料（不擋載入；失敗就維持程式腳步、公仔撲救）
  bumpLoad ||= loadBumpPose();
  if (sex != null) { const s = sex ? 'f' : 'm'; solo = true; return Promise.all([bumpLoad, loadOne(s)]).then(() => !!TPL[s]); }
  if (!loading) loading = Promise.all([bumpLoad, loadOne('m'), loadOne('f')]).then(() => !!(TPL.m && TPL.f));
  return loading;
}
export const realReady = () => !!(TPL.m && TPL.f);
// 外觀：sx 'm'/'f'、skin、hairC、eyeC、vhead（臉）、vhair（髮型）、jersey/trim/num/shorts、no、knee/kneeC、sock/sockC、eq
// 換成這種袖型的球衣、露出來的皮膚、褲頭（0 無袖、1 短袖、2 長袖、3 短版）
function wearCut(T, parts, top) {
  const C = T.cuts[top] || T.cuts[1];
  for (const [n, g] of [['jersey', C.jersey], ['Human', C.human], ['shorts', C.shorts]]) if (parts[n]) parts[n].geometry = g;
}
// 12-24 使用者「手機 FPS 穩定 50～55、不會發燙」：複製人物時身體、球衣、球褲、鞋子各拿到一份一模一樣的骨架 → 每張畫面同樣的 57 根骨頭算四次、送顯示卡四次。
//   骨頭和綁定姿勢完全相同的共用一份（有一點不同就照舊各用各的），動作、外觀一個像素都不變
export function shareSkeletons(root) {
  const L = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return; const s = o.skeleton;
    const same = L.find((k) => k === s || k.bones.length === s.bones.length && k.bones.every((b, i) => b === s.bones[i]) && k.boneInverses.every((m, i) => m === s.boneInverses[i] || m.equals(s.boneInverses[i])));
    if (!same) L.push(s); else if (same !== s) o.bind(same, o.bindMatrix);
  });
  return L.length;
}
const LATE_BONE = /^(index|ring|pinky|thumb)_|^middle_0[23]_/;   // 12-25 省計算：手指擺姿勢途中不用一直重算位置（要畫才算；中途有人讀，rfGWP 會先把那根手指算好）。中指第一節留著：特效、手上的球直接讀
export function makeReal(L, prep = false) {   // prep＝遊戲裡的人物：顯示前先把材質、貼圖準備好（setRealPace 給的 prep）
  const T = TPL[L.sx]; if (!T) return null;
  const root = cloneSkeleton(T.root), parts = {}; shareSkeletons(root); let skel = null;
  root.traverse(o => { if (o.isMesh) { parts[o.name] = o; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; if (o.skeleton) skel = o.skeleton; } });
  const R = { T, root, parts, skel, B: boneMap(skel), look: L, winter: WINTER }; RC_ALL.set(root, rcN); LOD_R.set(root, R); halfShoulderLink(R.B);
  fastTree(root); for (const b of skel.bones) { lazyRotation(b); if (LATE_BONE.test(b.name)) b._treeLate = true; }   // 12-24 省計算：位置只重算有變的骨頭；角度（rotation）有人讀才換算。加零件、換零件會自己跟上（js/fast-tree.js）
  for (const b of skel.bones) b.userData.rest = T.B[b.name].userData.rest.clone();   // 複製時 userData 走 JSON，四元數會壞掉 → 從模板重拿
  const top = L.top;
  wearCut(T, parts, L.top);
  // 材質
  parts.Human.material = toon({ color: L.skin });
  R.jer = canvasTex(1024, 512);
  const J = jerseyMats(R); parts.jersey.material = J.m; R.jU.uTrim.value.set(L.trim);
  R.sho = shortsTex(L);
  const SM = shortsMats(R); parts.shorts.material = SM.m;
  const sh = T.parts.shoes.material, src = sh.map && sh.map.image;
  if (BARE && !T.bareGeo) { parts.shoes.geometry = footGeo(T); parts.shoes.material = toon({ color: L.skin }); }   // 腳還沒載好：先用鞋子捏的腳，載好再換
  else if (WINTER) { parts.shoes.geometry = bootGeo(T); parts.shoes.material = toon({ vertexColors: true }); }   // 雪靴：鞋身皮革色＋深色橡膠鞋底，靴筒、毛毛靴口在下面套上去
  else { parts.shoes.geometry = shoeGeoV(T); parts.shoes.material = toon({ map: src && src.width ? shoeTex(src, sh.map, L.sock ? L.sockC : L.skin, !L.sock, (L.eq && L.eq.shoe) | 0, T.parts.shoes.geometry, prep) : sh.map }); }   // 鞋子換成排球鞋外形（shoeGeoV）
  R.fonts = paintJersey(R, L);
  for (const n of ['Human', 'shoes']) makeOutline(parts[n], 0.0022); makeOutline(parts.shorts, 0.0022, SM.ol);
  if (BARE) { if (!wearFeet(R)) BARE_LOAD?.then(() => { if (!R.dead && BARE) wearFeet(R); }); }
  makeOutline(parts.jersey, 0.0022, J.ol);
  // 護膝、襪子
  const H = parts.Human, gear = [];
  if (L.knee) gear.push([T.knee, L.kneeC, 0, 0]);
  if (L.sock) gear.push([T.socks[L.sock - 1], L.sockC, 1, 1]);   // 雪地：長襪從靴口上面露出來
  if (WINTER) gear.push([T.boot, BOOT_C], [T.bootFur, BOOT_FUR]);   // 襪子一律做好，赤腳時藏起來（12-12 自訂房間可以中途換場地：沙灘↔室內）
  { const eq = L.eq || {}, BW = ['#F4F4F0', '#24262C'], dom = L.hand === 1 ? 'l' : 'r';   // 12-15 袖套、護肘、手指膠帶、護踝（長袖蓋住袖套、護肘）
    if (eq.ankle && !WINTER) gear.push([T.ankle, BW[2 - eq.ankle], 0, 2]);
    for (const sd of ['l', 'r']) { const A2 = T.arm[sd]; if (!A2) continue;
      if (eq.sleeve && top !== 2 && (eq.sleeve >= 3 || sd === dom)) gear.push([A2.sleeve, BW[(eq.sleeve - 1) % 2], 0, 2]);
      if (eq.elbow && top !== 2) gear.push([A2.elbow, BW[2 - eq.elbow], 0, 2]);
      if (eq.tape) gear.push([A2.tape, eq.tape === 1 ? '#F6F6F2' : '#E7C3A0']); } }
  for (const [G, c, sock, kind] of gear) { const m = new THREE.SkinnedMesh(G.geo, clipToon(G.lo, G.hi, c, kind, T.k)); m.bind(skel, H.bindMatrix); m.castShadow = true; m.frustumCulled = false; H.parent.add(m); if (sock) { (R.socks = R.socks || []).push(m); m.visible = !BARE; } }
  bodyAcc(R, top === 2 ? { ...L.eq, wrist: 0 } : L.eq || {});   // 長袖蓋住護腕
  // 頭（VRoid，每款約 2 MB）比身體晚載好：載好之前整個人先不顯示，不會看到沒有頭的身體（2026-11-25 使用者：每次進新地圖頭先不見）
  root.visible = false;
  R.ready = attachHead(R, L).catch(e => console.warn('[real] 頭載入失敗', e)).then(() => (prep && PACE.prep && !R.dead ? PACE.prep(root) : null)).catch(e => console.warn('[real] 先準備畫面失敗', e)).then(() => { if (!R.dead) root.visible = true; if (typeof window !== 'undefined' && window.wakeRender) window.wakeRender(300); });
  patchLit(root, (R.sandy = { value: 0 }));
  R.handKind = null; R.cloth = null;
  if (typeof location !== 'undefined' && /[?&]debug/.test(location.search)) (window.__realList = window.__realList || []).push(R);   /* 除錯用（網址有 debug 才記） */
  return R;
}
export function disposeReal(R) { if (R) R.dead = true; }
// 12-24 縮圖、預覽用完的人：從「畫面外不畫」「描邊」兩份名單拿掉（那兩份只有比賽中會整理，大廳會越積越多）
export function dropPlayer(av) { if (!av) return; disposeReal(av.real); if (av.real) RC_ALL.delete(av.real.root); av.g.traverse((o) => { OL_ALL.delete(o); }); }

// ---------- 每格：跟著公仔骨架擺姿勢 ----------
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3N = new THREE.Vector3();
function setWorldQ(b, q) { b.quaternion.copy(b.parent.getWorldQuaternion(Q2).invert().multiply(q)); b.updateMatrixWorld(true); }
function ikArm(B, s, target, pole) {
  const up = B['upperarm_' + s], lo = B['lowerarm_' + s], ha = B['hand_' + s];
  const S = wpos(up), E = wpos(lo), Wr = wpos(ha), a = S.distanceTo(E), b = E.distanceTo(Wr);
  const d = target.clone().sub(S), Ld = Math.min(d.length(), (a + b) * 0.995); d.normalize();
  const cosA = Math.max(-1, Math.min(1, (a * a + Ld * Ld - b * b) / (2 * a * Ld))), sinA = Math.sqrt(1 - cosA * cosA);
  const pp = pole.clone().sub(S); pp.addScaledVector(d, -pp.dot(d)); if (pp.lengthSq() < 1e-8) pp.set(0, -1, 0); pp.normalize();
  const elbow = S.clone().addScaledVector(d, cosA * a).addScaledVector(pp, sinA * a);
  aimBone(B, 'upperarm_' + s, 'lowerarm_' + s, elbow.sub(S));
  aimBone(B, 'lowerarm_' + s, 'hand_' + s, S.clone().addScaledVector(d, Ld).sub(wpos(lo)));
}
// 手臂不穿進身體（照預覽頁 avatar-real.html 的 armClear）：上身當成橢圓柱（spine_01 → neck_01），
//   手肘、上臂中段、前臂中段、手腕在裡面就把那一節往前轉，直到貼著外面。公仔身體很細，手往內收也不會碰到；寫實身材要擋
const ARM_CLEAR = { rx: 0.2, rz: 0.15 };   // 橢圓半徑（公尺，已含手臂粗細）：左右、前後
function armClear(B, root, s, spQ, ds) {
  const L = V(1, 0, 0).applyQuaternion(spQ), Fw = V(0, 0, 1).applyQuaternion(spQ), rx = ARM_CLEAR.rx * ds, rz = ARM_CLEAR.rz * ds;
  const A = wpos(B.spine_01, new THREE.Vector3()), ax = wpos(B.neck_01, new THREE.Vector3()).sub(A), len = ax.length(); ax.normalize();
  const inside = p => { const o = p.clone().sub(A), t = Math.max(0, Math.min(len, o.dot(ax))); o.addScaledVector(ax, -t); return Math.hypot(o.dot(L) / rx, o.dot(Fw) / rz) < 1; };
  const P = n => wpos(B[n + '_' + s], new THREE.Vector3());
  const fix = (bone, to, pts) => {
    for (let k = 0; k < 40; k++) {
      root.updateMatrixWorld(true);
      if (!pts().some(inside)) return;
      const axis = new THREE.Vector3().crossVectors(P(to).sub(P(bone)).normalize(), Fw);
      if (axis.lengthSq() < 1e-6) return;
      rotWorld(B[bone + '_' + s], axis.normalize(), 0.05);   // 這一節往前轉一點
    }
  };
  fix('upperarm', 'lowerarm', () => [P('lowerarm'), P('upperarm').lerp(P('lowerarm'), 0.6)]);
  fix('lowerarm', 'hand', () => [P('hand'), P('lowerarm').lerp(P('hand'), 0.5)]);
  root.updateMatrixWorld(true);
}
// ---------- 腳步（2026-12-08 使用者：腳在地上滑、往旁邊／往後還是往前跑的腳步、原地轉身腳不動） ----------
//   公仔骨架只給姿勢（站多開、蹲多低＝每隻腳的「站位」），腳踩在哪裡由這裡決定：
//   踩地的腳釘在地板上不動；另一腳照「移動的方向」跨出去（往前＝跑步、往旁邊＝側併步不交叉、往後＝後退步）；
//   站著轉身、被推、停下來，腳離站位太遠或轉太多就踏一步回去（剛踏完一步，另一腳差不多也會跟著收）。
//   腿用兩節 IK（跟手臂 ikArm 一樣）、膝蓋朝前；踩著的腳維持踩下去時的方向；步子太大搆不到就把髖沉一點。只動畫面，判定不變。
//   av._step＝avDrive 每格設（在地上、沒撲救、沒坐、不是炫技、姿勢不是自己帶腳步的，才踏步）；量測時看 av.real.step
const STEP_FT = ['r', 'l'];   // 跟公仔一樣：0＝右腳（legs[0]）、1＝左腳（legs[1]）
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function ikLeg(B, s, target, pole) {
  const th = B['thigh_' + s], ca = B['calf_' + s], fo = B['foot_' + s];
  const S = wpos(th), E = wpos(ca), A = wpos(fo), a = S.distanceTo(E), b = E.distanceTo(A);
  // 12-08：試過「腿快打直時慢慢收住」（soft IK），但腿只差 0.3% 膝蓋就彎 9 度、站著也半蹲 → 看起來軟腳，拿掉；突然彎改由身體高度平滑、擺腿曲線處理
  const d = target.clone().sub(S), Ld = Math.max(Math.abs(a - b) + 0.01, Math.min(d.length(), (a + b) * 0.999)); d.normalize();
  const cosA = Math.max(-1, Math.min(1, (a * a + Ld * Ld - b * b) / (2 * a * Ld))), sinA = Math.sqrt(1 - cosA * cosA);
  const pp = pole.clone().sub(S); pp.addScaledVector(d, -pp.dot(d)); if (pp.lengthSq() < 1e-8) return; pp.normalize();
  const knee = S.clone().addScaledVector(d, cosA * a).addScaledVector(pp, sinA * a);
  aimBone(B, 'thigh_' + s, 'calf_' + s, knee.sub(S));
  aimBone(B, 'calf_' + s, 'foot_' + s, S.clone().addScaledVector(d, Ld).sub(wpos(ca)));
}
const RECV_OPEN = 0.34;   // 平台斜到底時骨盆和腳轉開多少（弧度，約 19 度＝兩腳前後差十幾公分）；正＝往人物左邊開（右腳在前）
function footStep(av, R, dt, gs) {
  const B = R.B, ds = R.ds || 1, root = R.root;
  const st = R.step || (R.step = { ph: 0, v: new THREE.Vector3(), W: 0, mov: false, last: null, drop: 0, fwd: 1, idleT: 9, f: [{}, {}] });
  const gp = wpos(av.g), Fb = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0);
  if (Fb.lengthSq() < 1e-6) Fb.set(0, 0, 1); Fb.normalize();
  const yawB = Math.atan2(Fb.x, Fb.z);   // 身體面向
  // 移動速度：畫面上的位置差（自己、別人、電腦、重播都一樣）；一格移超過 0.8 m＝瞬移（換位置、重新開球）→ 重新站好
  let tele = false;
  if (st.last && dt > 0) { const dx = gp.x - st.last.x, dz = gp.z - st.last.z; if (dx * dx + dz * dz > 0.64) tele = true; else { const k = Math.min(1, dt * 10); st.v.x += (dx / dt - st.v.x) * k; st.v.z += (dz / dt - st.v.z) * k; } }
  st.last = (st.last || new THREE.Vector3()).copy(gp);
  if (tele) { st.v.set(0, 0, 0); st.mov = false; for (const f of st.f) { f.p = null; f.sw = null; f.tv = null; } }
  const want = av._step && !(R.moc && R.moc.w > 0.5) ? 1 : 0; st.W += (want - st.W) * Math.min(1, dt * (want ? 8 : 14));   // 動捕在跑（avatar-mocap.js）就不踏程式腳步
  if (st.W < 0.01) { st.W = 0; st.mov = false; st.drop = 0; st.bob = 0; for (const f of st.f) { f.p = null; f.sw = null; f.tv = null; } return; }
  if (dt <= 0) return;
  // 腳步的方向（F、yaw、side＝右手邊）：平常＝身體面向；斜著走、斜著跑（不管快慢）髖跟腳轉向走的方向（最多 50 度），骨盆跟著轉（driveReal），上身照樣面向前方
  //   斜前方＝腿往前走、斜後方＝腿往後退；越接近正側面轉越少，正側面＝不轉、用微蹲側滑步
  //   （12-08 使用者：斜走、橫走很怪、只有腳在轉；原本只有衝刺才開髖、而且骨盆不轉 → 一般速度斜走兩腳往旁邊張開像跨著走，衝刺時只有腳轉）
  let aT = 0; const v0 = Math.hypot(st.v.x, st.v.z), MXT = 0.87;
  if (v0 > 0.5) { const b = wrapA(Math.atan2(st.v.x, st.v.z) - yawB), ab = Math.abs(b), sb = Math.sign(b), H2 = Math.PI / 2;
    aT = ab <= MXT ? b : ab >= Math.PI - MXT ? sb * (ab - Math.PI) : ab <= H2 ? sb * MXT * (H2 - ab) / (H2 - MXT) : -sb * MXT * (ab - H2) / (H2 - MXT);
    aT *= Math.min(1, (v0 - 0.5) / 0.7); }
  // 12-23 使用者「平台斜的時候前後腳，微微的前後」「身體朝接向的方向打開」：站著接球、平台斜（av._stg −1～1，07-net.js avRecvPose）→ 骨盆和兩腳一起微微轉開，球要去的那側打開、那邊的反側腳自然在前
  const stg = (av._stg || 0) * Math.max(0, Math.min(1, 1 - (v0 - 0.3) / 0.6)); aT += RECV_OPEN * stg;
  st.gy = (st.gy || 0) + (aT - (st.gy || 0)) * Math.min(1, dt * (st.mov && (st.mt || 0) < 0.4 ? 25 : 12));   // 起步第一步就轉好（12-08：照平常速度要 7 格，這段時間第一步擺很慢、另一腳被拖到身體後面 57 cm）
  const yaw = yawB + st.gy, F = V(Math.sin(yaw), 0, Math.cos(yaw)), side = V(-F.z, 0, F.x);
  const H = STEP_FT.map((s) => wpos(B['foot_' + s])), hips = STEP_FT.map((s) => wpos(B['thigh_' + s]));   // H＝姿勢本來的腳（站位）
  const gyR = st.gy - (R.twP || 0);   // 骨盆已經轉了 R.twP（driveReal），站位只要再補剩下的（不然轉兩次、兩腳被擠到中線）
  if (Math.abs(gyR) > 1e-3) { const m = H[0].clone().add(H[1]).multiplyScalar(0.5); for (const h of H) h.sub(m).applyAxisAngle(V(0, 1, 0), gyR).add(m);   // 開髖：站位跟著轉
    const mh = hips[0].clone().add(hips[1]).multiplyScalar(0.5); for (const j of [0, 1]) H[j].addScaledVector(F, (hips[j].x - mh.x) * F.x + (hips[j].z - mh.z) * F.z - ((H[j].x - m.x) * F.x + (H[j].z - m.z) * F.z)); }   // 兩邊髖在跑的方向上前後差多少 → 站位也跟著前後錯開（12-08：不然前面那側的腳往後搆不到、腳尖被拖）
  const Lg = hips[0].distanceTo(wpos(B.calf_r)) + wpos(B.calf_r).distanceTo(H[0]), La = hips[0].distanceTo(wpos(B.calf_r)), Lb = Lg - La;
  const mid = H[0].clone().add(H[1]).multiplyScalar(0.5), sg = H.map((h) => (h.clone().sub(mid).dot(side) >= 0 ? 1 : -1));
  if (sg[0] === sg[1]) { sg[0] = 1; sg[1] = -1; }
  const v = Math.hypot(st.v.x, st.v.z), dirF = v > 0.05 ? (st.v.x * F.x + st.v.z * F.z) / v : 1, lat = 1 - Math.abs(dirF), latS = Math.sqrt(Math.max(0, 1 - dirF * dirF));   // dirF：1＝往前、−1＝往後；lat：1＝正側面（步頻用）；latS＝側向分量（斜 45 度＝0.71，站開、範圍用）
  st.fwd += (dirF - st.fwd) * Math.min(1, dt * 8); av._mvF = st.fwd;
  // 側併步兩腳站開一點、重心壓低（真人也是）：不然一腳踩著被身體帶過去，另一腳沒地方踩、會交叉
  st.wide = (st.wide || 0) + (ds * (0.1 + 0.07 * Math.max(0, Math.min(1, (latS - 0.6) / 0.3))) * latS * Math.min(1, v / 1.5) - (st.wide || 0)) * Math.min(1, dt * 6);   // 正側面多站開 7 cm：收腳時兩腳還隔約 25 cm（原本收到幾乎併攏、張開又劈很開）
  if (st.wide > 1e-3) for (const j of [0, 1]) H[j].addScaledVector(side, sg[j] * st.wide);
  // 步伐節奏：步頻（每秒幾步）照速度、側併步和後退步比較碎；一腳踩地的時間不超過腳搆得到的範圍（跑越快髖可以沉越多：6～13 cm）
  const hipY = (hips[0].y + hips[1].y - H[0].y - H[1].y) / 2;
  const reach = Math.sqrt(Math.max(0.01 * ds * ds, (0.97 * Lg) ** 2 - (hipY - ds * (0.06 + 0.07 * Math.min(1, v / 4.9))) ** 2));
  // 往前移動分兩種（12-08 使用者：一般速度要像「大步快走」，原本做成小碎步慢跑 → 軟腳）：
  //   走（一般速度 2.6 m/s）：兩腳有同時著地的時間、踩地的腿打直、前腳腳跟先著地、後腳腳跟照需要抬起來蹬；
  //   跑（3～3.8 m/s 以上，衝刺）：有騰空、膝蓋微彎緩衝、腳跟往後上收
  const fwdK = Math.max(0, Math.min(1, (dirF - 0.3) / 0.5)), mv0 = st.mov ? 1 : 0;
  const runK = mv0 * Math.max(0, Math.min(1, (v - 3.0) / 0.8)) * fwdK, runV = Math.max(0, Math.min(1, (v - 1.3) / 3.6));
  const walkK = mv0 * Math.max(0, Math.min(1, (v - 0.8) / 1.0)) * fwdK * (1 - runK);
  const tvLen = wpos(B.ball_r).distanceTo(wpos(B.foot_r)), Lr = 0.995 * Lg, capK = 0.95 - 0.23 * runK * Math.min(1, st.mt || 0);   // 腳踝到腳尖、腿伸直的長度；後腳腳跟最多抬多高（sin：走 0.95、跑 0.72，起步第 1 秒還是 0.95；12-08 跑步抬太高離地時膝蓋會跳、太低起步加速時後腳會被拖）
  const reachF = Math.sqrt(Math.max(0.01 * ds * ds, Lr * Lr - (hipY - ds * (0.02 + 0.06 * walkK + 0.05 * runK)) ** 2));   // 前腳搆得到多遠（走路雙腳著地時髖沉 8 cm、跑 7 cm）
  const reachB = Math.sqrt(Math.max(0.01 * ds * ds, Lr * Lr - (hipY - ds * (0.02 + 0.06 * walkK + 0.05 * runK) - tvLen * 0.72) ** 2));   // 後腳（腳跟抬起來；步子照抬 46 度規劃，實際可以抬到 capK 留餘裕）
  let Tc = 2 / ((1.8 + 0.36 * v) * (1 + 0.6 * lat + 0.25 * Math.max(0, -dirF))), duty = v <= 1.6 ? 0.6 : Math.max(0.34, 0.6 - (v - 1.6) * 0.2);
  if (lat > 0.5) duty = Math.max(duty, 0.5);   // 側併步：一直有一腳在地上
  duty += (0.56 - duty) * walkK; duty += (Math.max(0.3, 0.45 - (v - 3) * 0.07) - duty) * runK;
  // 往旁邊：腳本來就在髖外側（又站開），能前後移的範圍比較小 → 步子碎一點；正側面（latB）改成「跨一步、另一腳緊跟著收」的側併步：
  //   步子固定約 44 cm、一腳踩地的時間至少 45%（原本跑快時只剩 28%，腳在空中拖很長一段＝看起來拖著腳）
  const latB = Math.max(0, Math.min(1, (latS - 0.6) / 0.3));
  //   正側面每腳踩 30 cm、越快騰空越久（踩地比例 1.2 m/s 以下 50%＝一直有一腳在地上、3.6 m/s 以上 25%）
  //   （12-08：原本每腳踩 44 cm，後腳收到身體中間會碰到前腳、被「不交叉」推到外側 53 cm 才離地 → 腿被拉直、像黏在地上；
  //     兩腳站位中心相距 2w、每腳踩 t：收腳時兩腳相距 2w − t、張開時 2w + t）
  const dmL = 0.5 - 0.25 * Math.max(0, Math.min(1, (v - 1.2) / 2.4));
  let Ts = duty * Tc, travel = 1.8 * Math.max(0.12 * ds, reach - latS * (st.wide + 0.08 * ds)); travel += (0.3 * ds - travel) * latB;
  travel += (reachF + reachB - travel) * fwdK;   // 往前：前腳搆得到的＋後腳抬腳跟搆得到的
  if (v * Ts > travel) { Ts = travel / v; const dm = 0.28 + (dmL - 0.28) * latB + 0.24 * walkK; if (Ts / Tc < dm) Tc = Ts / dm; }   /* 走路步子不夠大就踏快一點，不變成跑 */
  const stepMx = ds * (0.75 + 0.4 * runK);   // 往前一步最長：走 75 cm、跑 1.15 m，超過就踏快一點（12-08 使用者：不要跨太大步、腳軟軟的；原本走 93 cm、跑 1.32 m，步子大落地時身體要沉很低、踩下去膝蓋就被壓彎）
  if (st.mov && fwdK > 0 && v * Tc > 2 * stepMx) { const q = 1 + ((2 * stepMx) / (v * Tc) - 1) * fwdK; Tc *= q; Ts *= q; }
  duty = Ts / Tc; st.Tc = Tc; st.Ts = Ts; st.reach = reach;   // 量測用
  const was = st.mov; st.mov = st.mov ? v > 0.22 : v > 0.4;
  if (av._hop > 0 && !st.mov) for (const f of st.f) { f.p = null; f.sw = null; f.tv = null; }   // 12-24 防守墊步：兩腳一起離地、一起張開落地（07-z-life.js）
  for (const [j, f] of st.f.entries()) if (!f.p) { f.p = H[j].clone(); f.yaw = yaw; }
  // 跑步（往前、速度大）：腳先往後上收（腳跟踢高）、再往前送，跑越快抬越高（12-08 使用者：大步快走腳貼地滑、像沒骨頭）
  const lift = (f, T, h) => { f.tgt = null; f.sw = { a: f.p.clone(), a0: f.ank ? f.ank.clone() : null, t: 0, T, h: h + runK * ds * 0.22 * runV ** 1.2 + walkK * ds * 0.04, run: Math.max(runK, 0.6 * walkK), wk: walkK, y0: Math.max(-1.1, Math.min(1.1, wrapA(f.yaw - yawB))) }; };
  const drift = (j) => Math.hypot(st.f[j].p.x - H[j].x, st.f[j].p.z - H[j].z);
  // 兩腳的相位差：平常 0.5（左右輪流）；側併步時往移動那側的腳先落地、另一腳 0.3 拍後就跟著落地（不交叉，步子可以大一點）
  const vs = st.v.x * side.x + st.v.z * side.z, ldJ = sg[0] * vs >= 0 ? 0 : 1; st.off = st.off || [0, 0.5];
  for (const j of [0, 1]) st.off[j] += (0.5 * j + (j === ldJ ? -0.1 : 0.1) * latB * Math.max(0, Math.min(1, (v - 1.2) / 1.4)) - st.off[j]) * Math.min(1, dt * 6);   // 慢慢橫移＝左右平均輪流（不騰空），快（2.6 m/s 以上）才變成前腳跨、後腳緊跟
  const phJ = (j) => (((st.ph + st.off[j]) % 1) + 1) % 1;
  if (st.mov && !was) {   // 開始移動：離前進方向最後面的那一腳先跨
    let lead = 0, best = -Infinity;
    for (const [j, f] of st.f.entries()) { const b = -((f.p.x - gp.x) * st.v.x + (f.p.z - gp.z) * st.v.z); if (b > best) { best = b; lead = j; } }
    st.ph = (((duty - st.off[lead] - 1e-3) % 1) + 1) % 1; for (const [j, f] of st.f.entries()) f.wasSw = j !== lead;
  }
  const liftH = ds * (0.05 + 0.04 * Math.min(1, v / 2.5));   // 側併步也要抬起來（原本側面壓低 → 看起來拖著腳）
  if (st.mov) {
    st.ph = (st.ph + dt / Tc) % 1; st.mt = (st.mt || 0) + dt;
    for (const [j, f] of st.f.entries()) { const inSw = phJ(j) >= duty; if (inSw && !f.wasSw && !f.sw) lift(f, st.mt < 0.05 ? Math.min(Tc - Ts, 0.26) : Tc - Ts, liftH); f.wasSw = inSw; }   // 起步第一步快一點（12-08：照慢速節奏要 0.4 秒，身體早就衝出去、後腳被拖）
    if (fwdK > 0.3 && Math.abs(aT - st.gy) < 0.15) for (const f of st.f) if (f.sw && st.mt < 1.5) { const T2 = Math.max(0.12, Tc - Ts); if (f.sw.T > T2 + 1e-3) { const u = Math.min(1, f.sw.t / f.sw.T), Tn = f.sw.T + (T2 - f.sw.T) * Math.min(1, dt * 10); f.sw.T = Tn; f.sw.t = u * Tn; f.sw.rs = true; } }   // 往前起步加速：空中那腳跟著越來越快的節奏提早落地（進度不變；側併步不用，會打亂兩腳的先後）
  } else { st.mt = 0; if (!st.f.some((f) => f.sw)) {   // 站著：腳離站位太遠（約 15 cm）或轉超過約 35 度就踏一步；剛踏完一步 0.6 秒內門檻減半（另一腳跟著收）
    st.idleT += dt; let j0 = -1, worst = st.idleT < 0.6 ? 0.45 : 1;
    for (const [j, f] of st.f.entries()) { const s = Math.max(drift(j) / ((av._stgOn ? 0.045 : 0.15) * ds), Math.abs(wrapA(yaw - f.yaw)) / (av._stgOn ? 0.2 : 0.6)); if (s > worst) { worst = s; j0 = j; } }
    if (j0 >= 0) lift(st.f[j0], av._stgOn ? 0.16 : 0.24, (av._stgOn ? 0.025 : 0.05) * ds);
  } }
  for (const [j, f] of st.f.entries()) if (!f.sw && !st.f[1 - j].sw && drift(j) > travel * 0.5 + 0.3 * ds) { lift(f, Math.min(0.3, 0.18 + (0.2 * drift(j)) / ds), liftH); st.nf = (st.nf || 0) + 1; }   // 卡住（被撞開、速度突然變大）：馬上跨一步（nf＝次數，量測用）
  // 移動中踩著的腳已經搆不到（上一格腿伸到底還差 1 cm 以上＝腳被拖著，突然起跑、加速）：另一腳踩著就馬上跨（節奏從這腳重新算）；另一腳在空中就讓它快點落地（進度 u 不變、最少再 0.07 秒）
  //   （12-08：電腦從站著突然衝，一腳還在原地小步、另一腳等節奏輪到才離地 → 被拖在身體後面 1 m 多、腿一直打直）
  if (st.mov && v > 0.3 && (fwdK > 0.3 || dirF < -0.6)) for (const [j, f] of st.f.entries()) {   // （側併步套了會打亂兩腳先後 → 只管往前、往後；12-08 往後衝起步：先踩的腳等另一腳落地才離開，被拖到身體後面 77 cm、腿拉長 60%）
    if (f.sw || !(f.ovr > (st.mt < 0.8 && Math.abs(aT - st.gy) < 0.15 && runK < 0.5 ? 0.01 : 0.05) * ds)) continue;   /* 往前走起步 0.8 秒內差 1 cm 就跨；其他 5 cm（跑步蹬地最後一兩格本來就差 2 cm 內；開髖起步時站位在轉，太早跨反而亂） */ const o = st.f[1 - j];
    if (!o.sw) { lift(f, Math.max(0.16, Math.min(0.3, Tc - Ts)), liftH); st.ph = duty <= 0.5 ? (((1 - st.off[1 - j]) % 1) + 1) % 1 : (((duty - st.off[j]) % 1) + 1) % 1; for (const [k, g] of st.f.entries()) g.wasSw = g.sw ? phJ(k) >= duty : false; st.nf2 = (st.nf2 || 0) + 1; }   /* 節奏：跑步＝另一腳剛踩地、走路＝這腳剛離地 */
    else { const u = Math.min(1, o.sw.t / o.sw.T); if (u < 1 && (1 - u) * o.sw.T > 0.07) { const T2 = Math.max(0.12, 0.07 / (1 - u)); if (T2 < o.sw.T) { o.sw.T = T2; o.sw.t = u * T2; o.sw.rs = true; st.nf3 = (st.nf3 || 0) + 1; } } }
  }
  // 跑步：踩著的腳在身體後面、腿快伸直（膝蓋剩約 16 度）、另一腳在空中＝就蹬離地（節奏從這腳剛離地重新算）
  //   （12-08 逐格看：原本蹬到膝蓋全直、腳跟抬到底才離地，後腳拖在後面 2～3 格才開始彎、身體還往下沉 3 cm；真人跑步離地時膝蓋還彎 15～20 度）
  if (st.mov && runK > 0.6 && v > 0.3) for (const [j, f] of st.f.entries()) {
    if (f.sw || !st.f[1 - j].sw || !((st.f[1 - j].sw.u || 0) > 0.4) || !(f.ext > 0.985) || (f.age || 0) < 0.5 * Ts || ((hips[j].x - f.p.x) * st.v.x + (hips[j].z - f.p.z) * st.v.z) <= 0) continue;   /* 踩地至少過一半（12-08：步子縮短後落點離髖近，剛踩 2 格就被當成蹬完 → 兩腳變成一起騰空、一起落地）；另一腳要已經擺過 40%（正常跑步這時約 77%；12-08 斜衝起步：另一腳剛離地就蹬 → 兩腳一直同步） */
    lift(f, Tc - Ts, liftH); st.ph = (((duty - st.off[j]) % 1) + 1) % 1; for (const [k, g] of st.f.entries()) g.wasSw = g.sw ? phJ(k) >= duty : false; st.nf4 = (st.nf4 || 0) + 1;
  }
  // 腳現在在哪：踩著的在踩下去的地方；抬起來的照擺線從起點走到落點（落點＝站位＋這段時間會移動的距離，不跨過另一腳），中間抬高
  const gap = 0.1 * ds, cxA = side.clone();
  if (v > 0.05 && latB < 1) { let nx = -st.v.z / v, nz = st.v.x / v; if (nx * side.x + nz * side.z < 0) { nx = -nx; nz = -nz; } cxA.set(side.x * latB + nx * (1 - latB), 0, side.z * latB + nz * (1 - latB)).normalize(); }
  for (const [j, f] of st.f.entries()) {
    const s = f.sw;
    if (!s) { f.cur = f.p.clone().setY(H[j].y); f.age = (f.age || 0) + dt; continue; }
    s.t += dt; const u = Math.min(1, s.t / s.T), rem = Math.max(0, s.T - s.t), ahead = rem + (st.mov ? Ts / 2 : 0);
    const T0 = H[j].clone(), cB = st.mov ? (fwdK * (reachB - reachF)) / 2 : 0; T0.x += st.v.x * ahead; T0.z += st.v.z * ahead;
    if (cB > 0 && v > 0.05) { T0.x -= (st.v.x / v) * cB; T0.z -= (st.v.z / v) * cB; }   // 走路：前腳落在比較近的地方，後腳抬腳跟往後搆（真人也是後面比前面長）
    // 不跨過另一腳：另一腳踩著＝跟它踩的地方比；另一腳在空中、會比這腳先落地＝跟它要落下的地方比；比這腳晚落地＝由它來讓
    //   （12-08：原本一律用另一腳離地前的位置 → 側併步後腳被卡在外側、前腳一落地又瞬間跳回來；改成一律用落點 → 另一腳一抬起來這腳就跳）
    const o = st.f[1 - j], op = !o.sw ? o.p : o.tgt && o.sw.T - o.sw.t < rem ? o.tgt : null;
    //   比的方向：正側併步＝身體左右；往前、斜走＝跟移動方向垂直（12-08：斜走時兩腳本來就沿斜線前後錯開，用身體左右比會把左腳落點往後推 25 cm → 踩太久、腿被拉直、身體沉 15 cm）
    if (op) { const cx = cxA.x, cz = cxA.z, pr = ((T0.x - op.x) * cx + (T0.z - op.z) * cz) * sg[j]; if (pr < gap) { T0.x += cx * sg[j] * (gap - pr); T0.z += cz * sg[j] * (gap - pr); } }
    // 落點每秒最多移 5 m（電腦球員突然轉向、另一腳剛落地，落點不會一格跳很遠）
    if (!s.tg) s.tg = T0; else { const dx = T0.x - s.tg.x, dz = T0.z - s.tg.z, dl = Math.hypot(dx, dz), mx = 5 * ds * dt; if (dl > mx) { s.tg.x += (dx * mx) / dl; s.tg.z += (dz * mx) / dl; } else s.tg.copy(T0); }
    const T = s.tg; f.tgt = T;
    // 腳在世界座標往前走多少（k：0＝離地點、1＝落點）。走路＝擺線（離地、落地速度 0、中間最快）；
    //   跑步＝兩段相加：①跟著身體走（離地後 3%＝約一格內加速到身體的速度、80% 後減速到 0）＝腳跟留在身體後面往上收；②剩下的距離 20%～100% 往前送（smoothstep）
    //   → 離地、落地速度都是 0，快落地前相對身體往回收一點再踩
    //   （12-08 逐格看：原本①一離地就是身體的速度、落地時還以 4～5 m/s 往前衝一踩就停 → 拖著、滑著；改成純 smoothstep 又太慢，蹬完腿被拉直再彎；蹬地本來就是一下子離地）
    let k = u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);
    if (s.run > 0) {
      const ra = 0.03, A1 = 0.9 - ra / 2, W = Math.hypot(T.x - s.a.x, T.z - s.a.z), Dn = W > 1e-4 ? Math.min(0.9 / A1, (v * s.T) / W) : 0;
      let A; if (u <= ra) { const x = u / ra; A = ra * (x * x * x - (x * x * x * x) / 2); } else if (u <= 0.8) A = ra / 2 + (u - ra); else { const y = (u - 0.8) / 0.2; A = ra / 2 + 0.8 - ra + 0.2 * (y - y * y * y + (y * y * y * y) / 2); }
      const x2 = Math.max(0, Math.min(1, (u - 0.2) / 0.8)), kr = Dn * A + (1 - Dn * A1) * x2 * x2 * (3 - 2 * x2);
      k += (kr - k) * s.run;
    }
    // 高度：走路＝sin；跑步＝後面抬起來（38% 最高）→ 經過身體下方還保持高（膝蓋往前上提）→ 55% 後才往下踩，最後慢慢落地
    //   （原本 40% 最高、經過身體下方已經往下掉，最後 4 格貼地往前送）
    const rn = s.run || 0, r1 = Math.min(1, u / 0.38), r2 = Math.max(0, Math.min(1, (u - 0.55) / 0.45)), hR = r1 * r1 * (3 - 2 * r1) * (1 - r2 * r2 * (3 - 2 * r2));
    f.cur = s.a.clone().lerp(T, k); f.cur.y = H[j].y + s.h * ((1 - rn) * Math.sin(Math.PI * u) + rn * hR); s.u = u;
    if (s.a0) { const e = Math.min(1, u / 0.5), r0 = 1 - e * e * (3 - 2 * e); f.cur.x += (s.a0.x - s.a.x) * r0; f.cur.z += (s.a0.z - s.a.z) * r0; f.cur.y += Math.max(0, s.a0.y - H[j].y) * r0; }   // 剛離地：從蹬地時腳踝的位置（腳跟抬著）接著往上收，不先掉下來（12-08：原本膝蓋彎→打直→又彎）
    if (u >= 1) { f.p.copy(T).setY(H[j].y); f.hs = s.wk || 0; f.age = 0; f.sw = null; f.yaw = yaw; st.idleT = 0;
      if (s.rs && st.mov) { const o = st.f[1 - j]; st.ph = o.sw ? (((1 - st.off[j]) % 1) + 1) % 1 : (((Math.max(duty, 0.5) - st.off[1 - j]) % 1) + 1) % 1; for (const [k, g] of st.f.entries()) g.wasSw = g.sw || g === f ? phJ(k) >= duty : false; }   // 提早落地：節奏重新算（另一腳踩著＝它馬上離地；在空中＝這腳剛踩地），不然另一腳要等很久才輪到離地 → 又被拖
    }
  }
  // 髖的高度：跑步、側併步重心放低（膝蓋一直微彎）、跑步踩地中段再沉一點；步子大腳搆不到再多沉（最多 15 cm）
  //   上下都平滑變化（原本搆不到就「馬上沉」→ 膝蓋瞬間彎）；短時間還差一點由 ikLeg 的 soft IK 收住
  let need = 0;
  for (const [j, f] of st.f.entries()) {
    // 在空中的腳：快落地（後 40%）才算，照它落在地上會差多少、慢慢加權（身體提早往下沉，落地時不會突然彎膝）
    const w0 = 0.6 - 0.15 * runK, wq = f.sw ? Math.max(0, Math.min(1, ((f.sw.u || 0) - w0) / (1 - w0))) : 1; if (wq <= 0) continue;   // 跑步提早一點（擺動比較快，平滑跟不上）
    const fr = (f.cur.x - hips[j].x) * st.v.x + (f.cur.z - hips[j].z) * st.v.z >= 0;   // 腳在髖前面（快落地、剛踩下去）
    //   跑步時前面那隻腳要搆到但膝蓋還彎約 20 度（12-08 逐格看：原本身體只沉到「腿打直剛好搆到」→ 腿打直踩下去、下一格膝蓋才一口氣彎 18 度）
    const hz = Math.hypot(f.cur.x - hips[j].x, f.cur.z - hips[j].z), L = (0.998 - (fr && st.mov ? 0.016 * runK * runV : 0)) * Lg; let nd = (hips[j].y - H[j].y - Math.sqrt(Math.max(0, L * L - hz * hz))) * wq * wq * (3 - 2 * wq);
    if (!f.sw && v > 0.05 && (hips[j].x - f.cur.x) * st.v.x + (hips[j].z - f.cur.z) * st.v.z > 0) nd -= tvLen * 0.72 * fwdK;   // 在髖後面的腳：抬腳跟就搆得到
    need = Math.max(need, nd);
  }
  const latK = st.mov ? latS * Math.min(1, v / 1.2) : 0, crK = st.mov ? latB * Math.max(0, Math.min(1, (v - 1) / 2)) : 0;   // crK：橫移越快蹲越低（1 m/s 開始、3 m/s 最低）
  st.lean = (st.lean || 0) + (0.17 * crK - (st.lean || 0)) * Math.min(1, dt * 6);   // 微蹲時上身往前傾約 10 度（driveReal 用）
  let base = ds * (0.01 * runK * runV + 0.04 * latK + 0.05 * crK);   /* 橫移微蹲多 5 cm（12-08 使用者：橫移很快要微蹲、不要像蹲下那麼低；原本只沉 4 cm，腳張開到兩邊時腿打直、收腳時膝蓋又彎 60 度） */   /* 12-08：原本腿最多只伸到 95%＝膝蓋一直彎 36 度以上（站著也是）→ 看起來軟腳；改成腿可以打直，只在跑步踩地中段沉一點（跑步原本沉 3 cm、踩地膝蓋彎到 47 度，使用者說軟 → 1 cm） */
  const dWant = Math.max(base, Math.min(need, 0.15 * ds));
  st.drop += (dWant - st.drop) * Math.min(1, dt * (dWant > st.drop ? 20 : 12 + 30 * walkK));   // 走路踩下去後身體很快撐回來（12-08 使用者：腳軟；原本落地後 8 格膝蓋被壓彎到 27 度，改成最多約 12 度）
  // 跑步上下起伏（±1.5 cm；原本 2.5 cm 加上下沉，踩地膝蓋太彎），另外加在下沉量上面：落地時在中間高度往下、踩地前 40% 最低、蹬離後最高、空中往下掉
  //   （12-08 逐格看：原本只在踩地中段多沉一點，但「腳搆得到」的下沉量一直比較大、又被平滑削掉 → 髖高度完全不動，像滑行；
  //     最低點放踩地正中間的話，最高點會落在快落地 → 腿打直落地、接著膝蓋一格彎 15 度）
  const bobT = st.mov && runK > 0 ? ds * 0.015 * runK * runV * Math.cos(4 * Math.PI * (phJ(0) - duty * 0.4)) : 0;
  st.bob = (st.bob || 0) + (bobT - (st.bob || 0)) * Math.min(1, dt * 45);
  const dd = st.drop + st.bob;
  if (Math.abs(dd) > 1e-4) { root.position.y -= (dd * st.W) / gs; root.updateMatrixWorld(true); }
  // 兩節 IK 把腳放上去；腳掌方向照原本的，踩著的腳維持踩下去時的方向（最多 ±35 度，再多就會踏一步）
  //   往前跑：踩著的腳到了髖後面就踮腳跟（以腳尖為支點、腳踝跟著抬高），離地後腳尖慢慢放平
  const up = V(0, 1, 0), vd = v > 0.05 ? V(st.v.x / v, 0, st.v.z / v) : F, toeK = Math.max(0, Math.min(1, dirF * 2)) * Math.min(1, v / 2) * (st.mov ? 1 : 0);
  for (const [j, f] of st.f.entries()) {
    const s = STEP_FT[j], fo = B['foot_' + s], hq = fo.getWorldQuaternion(new THREE.Quaternion());
    // 膝蓋對著腳尖：腳跨到髖外側越多，膝蓋和腳尖一起往外轉（最多約 29 度）
    //   （12-08 使用者：側併步跨開時內八。原本膝蓋方向參考「站直時的小腿」→ 腳往外跨，參考點相對在內側，膝蓋被拉向中間）
    const Sj = wpos(B['thigh_' + s]), a0 = H[j].clone().lerp(f.cur, st.W), outO = ((a0.x - Sj.x) * side.x + (a0.z - Sj.z) * side.z) * sg[j];
    const phi = 0.12 + 0.38 * Math.max(0, Math.min(1, outO / (0.25 * ds)));
    //   腳尖外展：正側面橫移照站位算（固定約 15 度），不照腳當下的位置（12-08 使用者：橫走只有腳在轉；擺腳從外側收到內側時腳尖跟著轉 23 度）
    const outT = outO + (((H[j].x - Sj.x) * side.x + (H[j].z - Sj.z) * side.z) * sg[j] - outO) * latB, phiT = 0.12 + 0.38 * Math.max(0, Math.min(1, outT / (0.25 * ds)));
    const yo = (f.sw ? f.sw.y0 * (1 - (f.sw.u || 0)) + st.gy * (f.sw.u || 0) : Math.max(-1.1, Math.min(1.1, wrapA(f.yaw - yawB)))) - sg[j] * 0.7 * (phiT - 0.12);   /* 腳掌方向（相對身體）：擺動時轉到腳步方向；跨開時腳尖外展 */
    const yq = new THREE.Quaternion().setFromAxisAngle(up, yo * st.W), tvP = wpos(B['ball_' + s]).sub(wpos(fo)).applyQuaternion(yq);   // 腳踝到腳尖（腳掌平放時）
    if (!f.sw && !f.tv) f.tv = tvP.clone();   // 踩下去那一刻記住腳掌方向，踩著的時候整個腳掌鎖在地上
    const tv = f.sw ? tvP : f.tv;
    let th = 0;
    if (!f.sw) {
      const b = (Sj.x - f.cur.x) * vd.x + (Sj.z - f.cur.z) * vd.z, hz = Math.hypot(f.cur.x - Sj.x, f.cur.z - Sj.z), L = 0.998 * Lg;
      const df = Sj.y - f.cur.y - Math.sqrt(Math.max(0, L * L - hz * hz));   // 腳掌平放的話腿還差多少才搆到
      const thG = b > 0 && df > 0 ? Math.asin(Math.min(capK, df / tvLen)) * (0.5 + 0.5 * fwdK) : 0;   /* 最多：走 72 度、跑 46 度 */   // 後腳搆不到就以腳尖為支點抬腳跟（走路蹬地）
      th = Math.max(thG, 0.6 * toeK * runK * Math.max(0, Math.min(1, (b - 0.1 * ds) / (0.25 * ds))));
      if (th < 1e-3 && f.hs > 0 && f.age < 0.12) { const x = f.age / 0.12; th = -0.3 * f.hs * (1 - x * x * (3 - 2 * x)); }   // 走路剛落地：腳尖翹起、腳跟先著地，再放平
      f.th = Math.max(0, th);
    }
    else {   // 擺動：慢走腳尖慢慢放平；跑步腳跟踢高時腳掌跟著小腿往下垂，快落地才勾回來
      const u = f.sw.u || 0, x = Math.max(0, Math.min(1, (u - 0.35) / 0.5)), rn = (f.sw.run || 0) * 0.85 * Math.min(1, u / 0.2) * (1 - x * x * (3 - 2 * x));   /* 從離地時的角度慢慢轉過去，不跳 */
      const e = Math.min(1, u / 0.5); th = Math.max((f.th || 0) * (1 - e * e * (3 - 2 * e)) + 0.12 * toeK * Math.sin(Math.PI * u), rn); f.tv = null;
      const hx = Math.max(0, Math.min(1, (u - 0.6) / 0.4)); th -= 0.3 * (f.sw.wk || 0) * hx * hx * (3 - 2 * hx);   // 走路：快落地時腳尖翹起來（腳跟先著地）
    }
    th *= st.W;
    const ax = V(tv.z, 0, -tv.x); if (ax.lengthSq() < 1e-8) ax.copy(side); ax.normalize();   // 腳掌的橫軸（往這個軸正轉＝腳尖往下）
    const tv2 = tv.clone().applyAxisAngle(ax, th);
    const ank = H[j].clone().lerp(f.cur, st.W);
    if (th > 1e-4) {   // （th<0＝腳尖翹起：以腳跟為支點，腳踝不動）踩著的腳以腳尖為支點：腳踝抬起來；剛離地的腳接著這個位置慢慢回到擺線上（不跳），腳尖朝下時腳踝夠高、腳尖不擦地
      const po = tv.clone().sub(tv2);
      if (!f.sw) ank.add(po);
      else { if (!f.sw.a0) { const x = Math.min(1, (f.sw.u || 0) / 0.3); ank.addScaledVector(po, 1 - x * x * (3 - 2 * x)); } ank.y = Math.max(ank.y, H[j].y + Math.hypot(tv.x, tv.z) * Math.sin(th)); }
    }
    if (f.sw && st.W > 0.99 && (ank.x - Sj.x) * vd.x + (ank.z - Sj.z) * vd.z < 0) {   // 擺動腳在髖後面：離地後膝蓋慢慢彎上來（腿最多伸到 98%），搆不到就把腳往上收
      //   （12-08：電腦衝刺時腳剛離地目標還搆不到 → 腿一直打直，搆得到那格膝蓋一下彎 30 度；跑步時更快彎，不然蹬完髖往上 → 腿又被拉直）
      const u = f.sw.u || 0, e1 = Math.min(1, u / (0.25 - 0.18 * runK)), e2 = Math.max(0, Math.min(1, (u - 0.55) / 0.3));
      const lim = Lg * (0.999 - 0.019 * e1 * e1 * (3 - 2 * e1) * (1 - e2 * e2 * (3 - 2 * e2))), hz = Math.hypot(ank.x - Sj.x, ank.z - Sj.z);
      if (hz < lim) ank.y = Math.max(ank.y, Sj.y - Math.sqrt(lim * lim - hz * hz));
    } else if (f.sw && st.W > 0.99 && st.mov) {   // 擺動腳往前伸：伸太遠就把腳抬高一點
      //   跑步：膝蓋留約 20 度到落地（腿最多伸到 98.3%）；走路：後半段膝蓋伸直的速度最多約每秒 500 度（一格 8 度），快落地時照剩下的時間放快
      //   （12-08 逐格看：跑步腳往前伸時腿打直 2 格、踩下去下一格膝蓋才彎 15 度；走路落地前 3 格膝蓋 53→41→24→5 一下甩直）
      //   （只限制「伸直的速度」、不規定最少彎幾度：電腦側跨、轉身時腳一離地就在前面，規定最少彎 50 度會一格彎 20 度以上）
      const u = f.sw.u || 0, e = Math.max(0, Math.min(1, (u - 0.45) / 0.25)), rT = Math.max(0, f.sw.T - f.sw.t) + dt;
      let lW = 0.999;
      if (u > 0.5 && f.dk != null && runK < 1) { const cW = Math.cos(Math.max(0, f.dk - Math.max(500, (1.1 * f.dk) / rT) * dt) / 57.3);   /* 照剩下的時間平均伸直、落地那格剛好伸到底（原本最後 10% 才放開，步子變快後只剩 1～2 格 → 一格伸直 17 度） */ lW = Math.min(0.999, Math.sqrt(La * La + Lb * Lb + 2 * La * Lb * cW) / Lg); }
      const lim = Lg * Math.min(0.999 - 0.016 * runK * runV * e * e * (3 - 2 * e), lW + (0.999 - lW) * runK), hz = Math.hypot(ank.x - Sj.x, ank.z - Sj.z);
      if (hz < lim) ank.y = Math.max(ank.y, Sj.y - Math.sqrt(lim * lim - hz * hz));
    }
    // 膝蓋方向：髖和腳踝中點往「前方＋往外 phi」推出去；剛開始／結束踏步（W 小）時從原本姿勢的膝蓋方向慢慢轉過來
    const pole = wpos(B['calf_' + s]).addScaledVector(F, 0.3 * ds).lerp(Sj.clone().add(ank).multiplyScalar(0.5).addScaledVector(F, Math.cos(phi) * 0.5 * ds).addScaledVector(side, sg[j] * Math.sin(phi) * 0.5 * ds), st.W);
    ikLeg(B, s, ank, pole);
    if (st.W > 0.99) { const dA = ank.clone().sub(Sj), lA = dA.length(), mA = 0.999 * Lg; f.ank = lA > mA ? Sj.clone().addScaledVector(dA, mA / lA) : ank; f.ovr = f.sw ? 0 : Math.max(0, lA - mA); f.ext = f.sw ? 0 : lA / mA;
      const dK = Math.min(lA, mA); f.dk = f.sw ? Math.acos(Math.max(-1, Math.min(1, (dK * dK - La * La - Lb * Lb) / (2 * La * Lb)))) * 57.3 : null; } else { f.ank = null; f.ovr = 0; f.ext = 0; f.dk = null; }   // 腳踝實際在哪（搆不到＝腿伸直的位置），下次離地從這裡開始
    setWorldQ(fo, yq.multiply(hq));
    if (!f.sw || Math.abs(th) > 1e-4) aimBone(B, 'foot_' + s, 'ball_' + s, tv2);
  }
}
const TOUCH_HAND = { bump: 'bump', set: 'set', spike: 'spike', block: 'block' };
// 12-30 使用者看攔網分享圖「這個也太高了吧」，看比較圖選「丙」；後來說「只改照片，比賽裡維持原本的高度」
//   → 只有分享圖專用的人（09-z-share.js 做的，av._shotLow）攔網跳判定的六成高，手掌剛好在一般的球上；球比較高就跟著往上，最多回到比賽的高度。
//   比賽中、重播、精華的人都沒有這個數字，一律照原本的高度。
const BLK_JUMP = 0.6, BLK_PALM = 2.2;
function blkLow(av, R, dt, jy) {
  if (!av._shotLow) return 0;
  const on = av._tk === 'block', S = R.bj || (R.bj = { w: 0, up: 0, fly: false }), A = av._blk;
  if (jy < 0.03) { S.fly = on; S.w = on ? 1 : 0; S.up = 0; } else { if (on) S.fly = true; S.w += ((S.fly ? 1 : 0) - S.w) * (1 - Math.exp(-dt * 14)); }
  const see = on && A && (A.on || (A.push >= 0 && A.push < 0.25)), want = see ? Math.max(0, Math.min(jy * (1 - BLK_JUMP), A.p.y - BLK_PALM - jy * BLK_JUMP)) : 0; S.up += Math.max(-9, Math.min(2.4 * dt, (want - S.up) * (1 - Math.exp(-dt * (see ? 16 : 5)))));   // 一秒最多往上 2.4 公尺：球突然出現也不會往上衝
  return Math.min(S.w * Math.max(0, jy * (1 - BLK_JUMP) - S.up), Math.max(0, jy + BLK_PALM - av._shotLow));   // _shotLow＝手掌最低要留在多高（網子再上去一點）：本來就跳不高的不再降，不然手低於網子、那張會被丟掉
}
const BLK_LIFT = 0.04, BLK_HAND = 0.05, BLK_GAP = 0.31;   // 12-11 使用者「兩隻手再開一點，但不會被從中打穿」：28 → 31 cm（33 實測開口跟球一樣大）
// 12-11 使用者「攔網反而太高，低一點點」：空中抬高 8 → 4 cm、手往上 10 → 5 cm
// BLK_GAP＝攔網兩手腕距離（公尺）：手指張開，兩手最近處要比排球 21 cm 小（實測見提交說明）
// 12-17 效能（使用者「電腦可以到多少fps」，效能線轉交）：driveReal 每格每人約 2200 次矩陣乘法，其中一半是「讀世界位置／方向」——
//   three.js 的 getWorldPosition／getWorldQuaternion 每讀一次都把那根骨頭往上整串祖先重算（約 10 層），但這裡每次改骨頭之後都已經
//   updateMatrixWorld 過，算出來跟存著的 matrixWorld 一模一樣 → driveReal 執行期間改成直接讀存著的（結果逐位元相同，只是不重算）。
//   ?realslow＝照舊（比對用）；?realchk＝每次讀都另外從頭算真值比對，記下有沒有讀到舊的（window.__realRF.chk）
const RF_Q = (globalThis.location && globalThis.location.search) || '';
export const RF = { on: !/[?&]realslow\b/.test(RF_Q), chk: /[?&]realchk\b/.test(RF_Q) ? { n: 0, bad: 0, max: 0, at: {} } : null };
if (RF.chk || /[?&]realslow\b/.test(RF_Q)) globalThis.__realRF = RF;
const O3P = THREE.Object3D.prototype, GWP0 = O3P.getWorldPosition, GWQ0 = O3P.getWorldQuaternion, RF_V = new THREE.Vector3(), RF_S = new THREE.Vector3();
function rfPure(o) {   // 偵錯：不靠存著的矩陣、從最上層一路乘下來的真值
  const m = o.matrixAutoUpdate ? new THREE.Matrix4().compose(o.position, o.quaternion, o.scale) : o.matrix.clone();
  return o.parent ? rfPure(o.parent).multiply(m) : m;
}
function rfChk(o) {
  const C = RF.chk, a = rfPure(o).elements, b = o.matrixWorld.elements; let d = 0; for (let i = 0; i < 16; i++) d = Math.max(d, Math.abs(a[i] - b[i]));
  C.n++; if (d > 1e-5) { C.bad++; C.max = Math.max(C.max, d); const s = new Error().stack.split('\n').slice(3, 7).map(x => x.trim().replace(/\(http[^)]*\/js\//, '(').replace(/^at /, '')).join(' < ') + ' [' + o.name + ']'; C.at[s] = Math.max(C.at[s] || 0, d); }
}
//   自己那一節照舊重算（骨頭剛轉回原位還沒 update 就讀，例如攔網聳肩轉回來），只是不往上重算祖先
function rfUp(o) { if (o._treeLate) rfUp(o.parent); o.updateWorldMatrix(false, false); }   // 手指：從手掌一節一節算下來
function rfGWP(t) { if (this._treeLate) rfUp(this.parent); this.updateWorldMatrix(false, false); if (RF.chk) rfChk(this); return t.setFromMatrixPosition(this.matrixWorld); }
function rfGWQ(t) { if (this._treeLate) rfUp(this.parent); this.updateWorldMatrix(false, false); if (RF.chk) rfChk(this); this.matrixWorld.decompose(RF_V, t, RF_S); return t; }
export function driveReal(av, dt) {
  if (!RF.on) return driveReal0(av, dt);
  O3P.getWorldPosition = rfGWP; O3P.getWorldQuaternion = rfGWQ;
  liteTop(av.real && av.real.root);
  try { driveReal0(av, dt); } finally { liteTop(null); O3P.getWorldPosition = GWP0; O3P.getWorldQuaternion = GWQ0; }
}
function driveReal0(av, dt) {
  const R = av.real; if (!R || R.dead) return;
  const T = R.T, B = R.B, root = R.root, g = av.g, gs = g.scale.x || 1;
  // root：掛在 av.g 底下，抵掉 av.g 的放大
  const ds = R.ds || 1;   // 顯示縮放（大廳、建角色畫面把人縮成跟原本公仔差不多高，鏡頭不用改）
  root.scale.setScalar(T.k * ds / gs);
  // 12-17 效能：真人骨架（root）等一下整個重設、重擺，這裡只更新 av.g 自己和公仔骨架；第 1 步每根骨頭只算自己那一節（S1），
  //   擺完第 2 步 root 一定整個重新 update → 最後每根骨頭的矩陣跟以前逐位元相同。RF.on＝false（?realslow）照舊
  const S1 = RF.on && root.parent === g ? new Set([root]) : null;   // root 不是直接掛在 av.g 底下（不會發生）就照舊
  if (S1) { if (g.treeLite) g.treeLite(); else { g.updateWorldMatrix(false, false); for (const c of g.children) if (c !== root) c.updateMatrixWorld(true); } root.updateMatrix(); root.matrixWorld.multiplyMatrices(g.matrixWorld, root.matrix); }
  else g.updateMatrixWorld(true);
  const gq = g.getWorldQuaternion(new THREE.Quaternion()), gp = g.getWorldPosition(new THREE.Vector3()), up = V(0, 1, 0);
  // 1. 骨頭方向：公仔關節的世界方向 × 校正
  for (const b of R.skel.bones) b.quaternion.copy(b.userData.rest);
  if (!S1) root.updateMatrixWorld(true);
  const s1Up = (o) => { if (S1.has(o)) return; s1Up(o.parent); o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); S1.add(o); };   // 上一節到 root 之間還沒算的先算（例如鎖骨：上身轉了、它自己沒擺）
  const setWQ = S1 ? (b, q) => { s1Up(b.parent); b.quaternion.copy(b.parent.getWorldQuaternion(Q2).invert().multiply(q)); b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix); S1.add(b); } : setWorldQ;
  const rootQ = av.root.getWorldQuaternion(new THREE.Quaternion()), spQ = av.spine.getWorldQuaternion(new THREE.Quaternion()), hdQ = av.head.getWorldQuaternion(new THREE.Quaternion());
  // 骨盆＝公仔 root、上身三節從 root 漸漸轉到公仔 spine、脖子在 spine 和頭中間
  // 腳步開髖（footStep 上一格的 st.gy）：骨盆跟著腿轉、腰漸漸轉回來，胸口以上照樣面向前；橫移微蹲時上身往前傾一點（st.lean）
  //   （12-08 使用者：斜走、橫走只有腳在轉，看起來很不協調）
  const SP = R.step, spW = SP && SP.W > 0.01 ? SP.W : 0, twA = spW * (SP ? SP.gy || 0 : 0), lnA = spW * (SP ? SP.lean || 0 : 0);
  const twQ = (k, l) => { const q = new THREE.Quaternion(); if (Math.abs(twA) > 1e-4) q.setFromAxisAngle(up, twA * k); if (lnA > 1e-4) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0).applyQuaternion(gq), lnA * l)); return q; };
  const mix = (a, b, f, n, k = 0, l = 0) => setWQ(B[n], twQ(k, l).multiply(a.clone().slerp(b, f)).multiply(T.C[n]));
  R.twP = 0.8 * twA; mix(rootQ, spQ, 0.12, 'pelvis', 0.8, 0); mix(rootQ, spQ, 0.42, 'spine_01', 0.5, 0.35); mix(rootQ, spQ, 0.72, 'spine_02', 0.2, 0.7); mix(rootQ, spQ, 1, 'spine_03', 0, 1);   /* 骨盆也跟著上身轉一點點（2026-11-25 使用者：側身時髖不可能完全正對前面） */
  mix(spQ, hdQ, 0.5, 'neck_01'); mix(spQ, hdQ, 1, 'head');
  for (const [k, i, n] of MAP) setWQ(B[n], av[k][i].getWorldQuaternion(new THREE.Quaternion()).multiply(T.C[n]));
  if (av._emo) { root.updateMatrixWorld(true); for (const sd of ['l', 'r']) armClear(B, root, sd, spQ, ds); }   /* 炫技：手不穿進身體（2026-12-06 使用者：閃身步、搖頭晃腦手穿身體） */
  // 2. 髖的位置：公仔髖（扣掉跳躍）離 av.g 原點的位移照比例放大，再加真的跳躍高度
  const rigHip = av.legs[0].getWorldPosition(new THREE.Vector3()).add(av.legs[1].getWorldPosition(V1)).multiplyScalar(0.5);
  if (R.rigHip0 == null) R.rigHip0 = (av.hipH || 0.62) * gs;
  const jy = Math.max(0, av.body.position.y), jumpRig = jy * gs * (av.chibi ? (av._jk || 1) : 1);
  const s = T.hip0 * ds / R.rigHip0, rel = rigHip.sub(gp); rel.y -= jumpRig; rel.multiplyScalar(s);
  rel.y += jy - blkLow(av, R, dt, jy) + T.airUp * ds * sstep(0, 0.7, jy);   /* 2026-12-01 實測女生扣球手離球 14 cm（舉手比男生低 23 cm，判定一樣高）：照跳躍高度慢慢多升、落地前降回來，只動畫面；男生 airUp＝0 */
  const want = gp.clone().add(rel);
  const cur = wpos(B.thigh_l).add(wpos(B.thigh_r)).multiplyScalar(0.5);
  root.position.add(g.worldToLocal(want.clone()).sub(g.worldToLocal(cur.clone()))); root.updateMatrixWorld(true);
  // 3. 碰球時手對準公仔的手（公仔的手已經對到球上）
  const tk = av._tk, w = R.ikW = (R.ikW || 0) + ((tk && tk !== 'bump' ? (av._reachW ?? 1) : 0) - (R.ikW || 0)) * Math.min(1, dt * 14);   /* 只在公仔真的伸手對準球時才對準（_reachW，球越近越大） */   /* 墊球改用定案手型（下面 4b），不用 IK 拉手 */
  // 5. 貼地：在地上時最低的部位貼地面（腳用鞋底），空中維持起跳前的高度差
  const groundStep = () => {
    root.updateMatrixWorld(true);
    const gy = gp.y + (R.T0 ? 0.022 : 0.012), low = lowest(R, ds);
    const need = gy - low;   // 要往上（正）或往下（負）移多少，最低點才剛好貼地
    if (jy < 0.03) R.offY = R.offY == null || need > R.offY ? need : R.offY + (need - R.offY) * Math.min(1, dt * 20);   /* 穿進地板：馬上推上來；往下貼回地面才慢慢來 */
    else R.offY = Math.max(R.offY ?? 0, need);   // 空中：維持起跳前的差，但不穿進地板
    root.position.y += R.offY / gs; root.updateMatrixWorld(true);
    if (av.realSeat != null) {   // 坐著：髖（兩個大腿根中間）放在座位高度，不照地板貼
      const hy = (wpos(B.thigh_l).y + wpos(B.thigh_r).y) / 2, want = gp.y + av.realSeat * ds;
      root.position.y += (want - hy) / gs; root.updateMatrixWorld(true); R.offY = null;
    }
  };
  // 舉球要先把人放到地面上、再算手：以前算完手才把人往下放（實測 37 cm），手就跟著掉到胸口（2026-12-01 使用者：手要一直舉在額頭上）
  if (tk === 'set') groundStep();
  // 3a. 舉球：兩手直接包住真正的球。公仔比較矮、手比較低，照公仔的手會把手拉到臉旁邊、碰完球像舉雙手投降（2026-12-01 實拍發現）
  //   球離肩膀超過手臂長度就照姿勢等球，進到手臂範圍才慢慢貼上去
  const setB = tk === 'set' && av._reachB ? av._reachB : null;
  // 12-10 使用者「四個動作都要用正確部位接觸」「電腦也修好」：電腦舉球、接球、攔網常在球離肩膀 0.8～1.1 m 時碰（手臂約 0.55 m），手離球 9～130 cm
  //   → 球在手臂外時身體往球那邊挪（水平最多 0.5 m、往上最多 0.15 m／空中 0.3 m，像跨一步、墊腳），手才碰得到球；碰完慢慢回來。只動畫面，判定、球路不變
  //   舉球對準真正的球（setB），其他動作對準 07-net.js realStepBall 預測的碰球點（av._stepB）；扣球由 spikeOnBall 自己補
  { const sh = V(0, 0, 0), tgt = tk === 'set' && SND_ON.v && jy < 0.05 ? null /* 站著舉球改用 setReach 踏步 */ : setB && w > 0.02 ? setB : tk === 'block' || (tk === 'bump' && av._rcv && RCV_ON.v && !av._db) ? null : av._stepB,   /* 攔網不跨（12-11 使用者：像刻意去找球） */ tw = setB && w > 0.02 ? Math.min(1, w * 1.5) : (av._stepW || 0);
    if (tgt && tw > 0.01) {
      const mid = wpos(B.upperarm_l).add(wpos(B.upperarm_r)).multiplyScalar(0.5), arm = wpos(B.upperarm_l).distanceTo(wpos(B.lowerarm_l)) + wpos(B.lowerarm_l).distanceTo(wpos(B.hand_l));
      if (setB && av._one && av._one.w > 0) mid.lerp(wpos(B['upperarm_' + av._one.sd]), av._one.w);   // 單手舉球：從那隻手的肩膀算，身體不用往網子跨那麼多
      const D = tgt.clone().sub(mid), dl = D.length() - arm - 0.02 * ds, air = Math.max(0, av.body ? av.body.position.y : 0) > 0.05;
      if (dl > 0) { sh.copy(D).setLength(dl); sh.y = Math.max(0, Math.min(air ? 0.3 : 0.15 * (1 - Math.min(1, 1.6 * (av._lowK || 0))), sh.y));   /* 12-25 蹲著舉球不往上抬：以前抬 15 公分，彎著腿浮在空中，看起來沒蹲（使用者「第三人稱看是沒有蹲下舉球的」） */ const hl = Math.hypot(sh.x, sh.z); if (hl > 0.5) { sh.x *= 0.5 / hl; sh.z *= 0.5 / hl; } sh.multiplyScalar(tw); }
    }
    const sv = R.stV || (R.stV = V(0, 0, 0)); sv.lerp(sh, Math.min(1, dt * (sh.lengthSq() > sv.lengthSq() ? 25 : 6)));
    if (sv.lengthSq() > 4e-6) { const pw = R.root.getWorldPosition(new THREE.Vector3()).add(sv); R.root.position.copy(R.root.parent.worldToLocal(pw)); R.root.updateMatrixWorld(true); } }
  if (setB) {
    if (w > 0.02) {
      const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), side = SL.clone().sub(SR).setY(0).normalize(), mid = SL.clone().add(SR).multiplyScalar(0.5);
      const arm = wpos(B.upperarm_l).distanceTo(wpos(B.lowerarm_l)) + wpos(B.lowerarm_l).distanceTo(wpos(B.hand_l)), near = Math.max(0, Math.min(1, 1 - (setB.distanceTo(mid) - arm - 0.12) / 0.3)), ws = w * near * near * (3 - 2 * near);
      const brow = av._fpbLow ? Math.min(wpos(B.head).y + 0.14 * ds, setB.y - 0.13 * ds) : wpos(B.head).y + 0.14 * ds, keep = Math.max(0, Math.min(1, (w - 0.15) / 0.25));   // 額頭高度：球來的時候手腕不會比它低（12-17 第一人稱看自己的身體 av._fpbLow：低球手腕跟著球往下，手才碰得到球）
      for (const sd of ['r', 'l']) {
        const sx = sd === 'l' ? 1 : -1, up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd], S = sx > 0 ? SL : SR, pole = S.clone().addScaledVector(side, sx * 0.5).add(V(0, 0.1, 0));   // 手肘往外
        const tgt = setB.clone().addScaledVector(side, sx * 0.165).add(V(0, -0.13, 0)); tgt.y = Math.max(tgt.y, brow);   // 手腕在球的兩側下方
        const q0 = [up.quaternion.clone(), lo.quaternion.clone()], hq = ha.getWorldQuaternion(new THREE.Quaternion());
        ikArm(B, sd, tgt, pole);
        const q1 = [up.quaternion.clone(), lo.quaternion.clone()];
        up.quaternion.slerpQuaternions(q0[0], q1[0], ws); lo.quaternion.slerpQuaternions(q0[1], q1[1], ws);
        up.updateMatrixWorld(true);
        const wr = wpos(ha);   // 還在靠過去的途中（公仔的手比較低）也不能低於額頭
        if (keep > 0 && wr.y < brow) { const p0 = [up.quaternion.clone(), lo.quaternion.clone()]; ikArm(B, sd, wr.setY(brow), pole); const p1 = [up.quaternion.clone(), lo.quaternion.clone()]; up.quaternion.slerpQuaternions(p0[0], p1[0], keep); lo.quaternion.slerpQuaternions(p0[1], p1[1], keep); up.updateMatrixWorld(true); }
        setWorldQ(ha, hq);
      }
    }
  } else if (w > 0.02 && tk !== 'block') for (const [i, sd] of [[0, 'r'], [1, 'l']]) {   /* 攔網不照公仔伸向球的手（下面 3b 自己擺） */
    const q0 = [B['upperarm_' + sd].quaternion.clone(), B['lowerarm_' + sd].quaternion.clone()], hq = B['hand_' + sd].getWorldQuaternion(new THREE.Quaternion());
    ikArm(B, sd, av.hands[i].getWorldPosition(new THREE.Vector3()), av.elbows[i].getWorldPosition(new THREE.Vector3()));
    B['upperarm_' + sd].quaternion.slerpQuaternions(q0[0], B['upperarm_' + sd].quaternion.clone(), w); B['lowerarm_' + sd].quaternion.slerpQuaternions(q0[1], B['lowerarm_' + sd].quaternion.clone(), w);
    B['upperarm_' + sd].updateMatrixWorld(true); setWorldQ(B['hand_' + sd], hq);
  }
  // 3b. 攔網的手（12-10 使用者「電腦也要用正確部位碰球」→ 球靠近時兩手伸向球；12-11 使用者「攔網高一點、兩手稍微開一點，但攻擊球不能從兩手中間穿過去」）
  //   以前：照姿勢舉的時候兩手腕距 38～62 cm（球 21 cm 穿得過去）、伸向球時只剩 20 cm（指尖幾乎碰在一起）
  //   → 整個攔網過程：聳肩＋兩手往上 10 cm，兩手腕固定距 BLK_GAP（掌心內緣約 18 cm，比球小）；球靠近時整組手移到球朝自己那一面（07-net.js realStepBall 預測的碰球點）
  //   只動畫面，攔網判定不變
  { const bw = R.bkW = (R.bkW || 0) + ((tk === 'block' ? 1 : 0) - (R.bkW || 0)) * Math.min(1, dt * 12);
    if (bw <= 0.01) R.bkO = null;
    if (bw > 0.01) {
      const lift = bw * BLK_LIFT * ds * sstep(0.1, 0.6, jy);   // 手臂本來就快打直了，只抬手高不了多少 → 空中整個人再往上一點（BLK_LIFT），落地前降回來
      if (lift > 1e-4) { root.position.y += lift / gs; root.updateMatrixWorld(true); }
      for (const sd of ['l', 'r']) {   // 聳肩：鎖骨往上轉，肩膀抬高約 4 cm
        const cl = B['clavicle_' + sd]; if (!cl) continue; const y0 = wpos(B['upperarm_' + sd]).y, fw = V(0, 0, 1).applyQuaternion(spQ).setY(0).normalize(), q0 = cl.quaternion.clone();
        rotWorld(cl, fw, 0.22 * bw); cl.updateMatrixWorld(true); if (wpos(B['upperarm_' + sd]).y < y0) { cl.quaternion.copy(q0); rotWorld(cl, fw, -0.22 * bw); cl.updateMatrixWorld(true); }
      }
      const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), side = SL.clone().sub(SR).setY(0).normalize();
      const C = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5).add(V(0, BLK_HAND * ds, 0)), K = av._blk, bo = R.bkO || (R.bkO = [0, 0, 0, 0]), to = [0, 0, 0, 0], fwd = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
      // 12-11 使用者「攔網動作感覺會刻意去找那顆球」：手先擺好封網，球再 0.2 秒到才往球那邊挪：整組手左右最多 15 公分、往前壓；球更偏＝靠近球的那隻手再伸一點（最多 16 公分）
      // 12-26 手不往下拉：以前球低就把手拉低 8 公分，打直的手肘彎成 50 度
      if (tk === 'block' && K && K.st === 1 && (K.on || (K.push >= 0 && K.push < 0.09))) {
        let k = K.on ? Math.max(0, Math.min(1, 1 - (K.t - 0.02) / 0.18)) : 1; k = k * k * (3 - 2 * k);
        const D = K.p.clone().sub(C), lat = D.dot(side), ox = Math.max(-0.15, Math.min(0.15, lat)), reach = BLK_GAP / 2 * ds;
        to[0] = ox * k; to[1] = Math.max(0, Math.min(0.08, D.y - 0.06 * ds)) * k; to[2] = Math.max(-0.05, Math.min(0.18, D.dot(fwd) - (av._bballR || 0.118) - 0.04 * ds)) * k;
        to[3] = Math.sign(lat) * Math.max(0, Math.min(0.16, Math.abs(lat) - 0.15 - reach)) * k;
      }
      // 12-24 使用者「手會一直抖」：順順地移過去、順順地回來
      { const f = 1 - Math.exp(-dt * 20); for (let i = 0; i < 4; i++) bo[i] += (to[i] - bo[i]) * f; C.addScaledVector(side, bo[0]).addScaledVector(fwd, bo[2]); C.y += bo[1]; }
      for (const sd of ['r', 'l']) {
        const sx = sd === 'l' ? 1 : -1, up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd], S = sx > 0 ? SL : SR;
        const tgt = C.clone().addScaledVector(side, sx * BLK_GAP / 2 * ds + (bo[3] * sx > 0 ? bo[3] : 0)), pole = S.clone().addScaledVector(side, sx * 0.4).add(V(0, -0.3, 0));
        const q0 = [up.quaternion.clone(), lo.quaternion.clone()], hq = ha.getWorldQuaternion(new THREE.Quaternion());
        ikArm(B, sd, tgt, pole); const q1 = [up.quaternion.clone(), lo.quaternion.clone()];
        up.quaternion.slerpQuaternions(q0[0], q1[0], bw); lo.quaternion.slerpQuaternions(q0[1], q1[1], bw); up.updateMatrixWorld(true); setWorldQ(ha, hq);
      }
    }
  }
  // 4. 手指
  const hk = TOUCH_HAND[tk] || 'natural';
  for (const sd of ['l', 'r']) { const qs = T.hands[hk][sd]; FINGER_BONES(sd).forEach((n, j) => B[n].quaternion.copy(qs[j])); if (tk === 'set') B['hand_' + sd].updateMatrixWorld(true); }   /* 舉球：貼地（groundStep）已經在前面做過，後面不會再整個更新 → 手指這裡就要更新（12-17 讀世界座標不再往上重算，netPush 會讀指尖） */
  // 4a. 舉球：球推出去（手臂快伸直）時手腕往外翻，跟預覽頁 avatar-real.html 的舉球最後一格一樣（手指朝外上、掌心朝前外）
  { const sw = R.setW = (R.setW || 0) + ((tk === 'set' ? 1 : 0) - (R.setW || 0)) * Math.min(1, dt * 12);
    if (sw > 0.01) for (const [i, sd] of [[0, 'r'], [1, 'l']]) {
      const u = wpos(B['lowerarm_' + sd]).sub(wpos(B['upperarm_' + sd])).normalize(), l = wpos(B['hand_' + sd]).sub(wpos(B['lowerarm_' + sd])).normalize();
      const str = Math.max(0, Math.min(1, (u.dot(l) - 0.8) / 0.17)), k = sw * Math.max(str, Math.max(0, Math.min(1, (0.75 - u.dot(l)) / 0.25))) * Math.max(0, Math.min(1, (l.y - 0.25) / 0.3));   // 手臂快伸直、往上推；手肘還彎著＝等球、碰球（2026-12-01）
      if (k < 0.01) continue;
      const sx = sd === 'l' ? 1 : -1, sq = av.spine.getWorldQuaternion(new THREE.Quaternion());
      const f = (str > 0 ? V(sx * 0.4, 0.85, 0.2) : V(sx * 0.35, 0.85, -0.3)).applyQuaternion(sq).normalize(), n = (str > 0 ? V(sx * 0.55, 0.05, 0.85) : V(-sx * 0.65, 0.5, 0.35)).applyQuaternion(sq);   /* 等球、碰球：手腕往後折、掌心朝中間上面的球，十指往外上方張開包住球 */
      const Rr = T.handRest[sd], ft = f, nt = n.addScaledVector(ft, -n.dot(ft)).normalize();
      const mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(ft, nt, new THREE.Vector3().crossVectors(ft, nt));
      const want = new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), cur = B['hand_' + sd].getWorldQuaternion(new THREE.Quaternion());
      setWorldQ(B['hand_' + sd], cur.slerp(want, k));
    }
  }
  // 4a1. 靠網的球：單手舉（12-24）
  if (av._one && av._one.w > 0.01) oneSetHand(av, R, dt, ds, setB, w);
  // 4a2. 攔網、扣球的手掌朝前（2026-11-25 使用者：攔網兩手掌朝內對著彼此、揮臂手掌朝左；要朝網子／朝球）
  //   照身體面對的方向（不跟著上身轉）；手臂舉越高越照這個方向，手放下來就照姿勢本身
  { const face = tk === 'block' ? { l: 1, r: 1 } : tk === 'spike' ? (av.left ? { l: 1 } : { r: 1 }) : av._palm ? { l: 1, r: 1 } /* 擊掌：舉手等的時候掌心就朝前 */ : null, fw = R.faceW = (R.faceW || 0) + ((face ? 1 : 0) - (R.faceW || 0)) * Math.min(1, dt * 14);
    if (fw > 0.01 && (face || R.faceLast)) { if (face) R.faceLast = face; const F0 = R.faceLast;
      const gq2 = av.g.getWorldQuaternion(new THREE.Quaternion());
      for (const sd of ['l', 'r']) { if (!F0[sd]) continue;
        const l = wpos(B['hand_' + sd]).sub(wpos(B['lowerarm_' + sd])).normalize(), k = fw * Math.max(0, Math.min(1, (l.y - 0.25) / 0.35));
        if (k < 0.01) continue;
        const f = l.clone(), n = V(0, 0.1, 1).applyQuaternion(gq2);   /* 手指順著前臂（2026-11-25 使用者：手腕往後折到平，人體折不到）：只沿前臂轉，讓掌心盡量朝前 */
        const Rr = T.handRest[sd], nt = n.addScaledVector(f, -n.dot(f)).normalize();
        const mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, nt, new THREE.Vector3().crossVectors(f, nt));
        const want = new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), cur = B['hand_' + sd].getWorldQuaternion(new THREE.Quaternion());
        setWorldQ(B['hand_' + sd], cur.slerp(want, k));
      }
      if (!face && fw < 0.02) R.faceLast = null;
    }
  }
  // 4a2b. 扣球的輔助手（沒扣球那隻）：手掌朝下、手背朝上，手指順著手臂指向前方（12-17 使用者「打攻擊的輔助手擺法錯誤是手掌向下手背向上然後指向前方」；以前掌心朝側邊像手刀）
  //   手臂往前抬起來才套（手垂下來、收到腰就照姿勢本身）；左撇子換另一隻
  { const aw = R.auxW = (R.auxW || 0) + ((tk === 'spike' ? 1 : 0) - (R.auxW || 0)) * Math.min(1, dt * 14);
    if (aw > 0.01) { const sd = av.left ? 'r' : 'l', hb = B['hand_' + sd];
      const f = wpos(hb).sub(wpos(B['lowerarm_' + sd])).normalize(), k = aw * Math.max(0, Math.min(1, (f.y + 0.2) / 0.4));
      const nt = V(0, -1, 0).addScaledVector(f, f.y);   // 往下的方向扣掉手臂那個分量＝跟手臂垂直、盡量朝下
      if (k > 0.01 && nt.lengthSq() > 0.04) { nt.normalize();
        const Rr = T.handRest[sd], mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, nt, new THREE.Vector3().crossVectors(f, nt));
        const want = new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose()));
        setWorldQ(hb, hb.getWorldQuaternion(new THREE.Quaternion()).slerp(want, k));
      }
    }
  }
  // 4a3. 手腕不能折太多（2026-11-25 使用者：揮臂時指球的左手手腕往後折到跟前臂垂直，人體折不到）
  //   手指方向和前臂方向的夾角最多約 35°，超過就把手往前臂方向轉回來（墊球另外套定案手型，不在這裡管）
  if (tk !== 'bump') for (const sd of ['l', 'r']) {
    const hb = B['hand_' + sd], l = wpos(hb).sub(wpos(B['lowerarm_' + sd])).normalize(), hq = hb.getWorldQuaternion(new THREE.Quaternion());
    const fd = T.handRest[sd].fl.clone().applyQuaternion(hq).normalize(), ang = Math.acos(Math.max(-1, Math.min(1, fd.dot(l)))), MAX = tk === 'set' ? 0.95 : 0.6;   /* 舉球的手腕本來就要往後折比較多 */
    if (ang <= MAX) continue;
    const fix = new THREE.Quaternion().setFromUnitVectors(fd, l).multiply(hq);
    setWorldQ(hb, hq.slerp(fix, (ang - MAX) / ang));
  }
  // 4b. 墊球：套使用者確認的定案手型（2026-12-01 使用者改成「並拳式」：兩手各握拳、左右對稱併在一起，兩根大拇指在最上面往前伸直併排；肩膀往前收、手肘往內夾，前臂從手腕到手肘貼在一起（男生手肘相隔約 11 公分、女生約 10 公分，再近兩隻手臂會互相穿過去）；存在 assets/models/bump_pose.json。以前是雙手掌心朝上並排、手指交疊、大拇指抬起、手腕靠攏）
  //   手型相對上身固定；整個平台繞兩肩連線轉到公仔手的方向（球的高度），兩隻手的相對位置完全不變
  { const bp = BUMP_POSE[T.s], bon = tk === 'bump' && bp; R.bumpL = Math.max(0, Math.min(1, (R.bumpL || 0) + (bon ? dt / 0.24 : -dt / 0.35))); const bw = R.bumpW = R.bumpL * R.bumpL * (3 - 2 * R.bumpL);   /* 12-10 使用者「修接球」：以前每秒追 12 倍（第一格就最快、手併過去像甩的）→ 0.24 秒併好、0.35 秒放開，頭尾慢中間快 */
    if (bw > 0.01 && bp) {
      const names = Object.keys(bp), q0 = names.map(n => B[n].quaternion.clone());
      names.forEach((n, j) => B[n].quaternion.copy(bp[n]));
      root.updateMatrixWorld(true);
      const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), axis = SL.clone().sub(SR).normalize(), S = SL.clone().add(SR).multiplyScalar(0.5);
      const C = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5).sub(S);
      const rS = av.arms[0].getWorldPosition(new THREE.Vector3()).add(av.arms[1].getWorldPosition(V1)).multiplyScalar(0.5);
      const D = av.hands[0].getWorldPosition(new THREE.Vector3()).add(av.hands[1].getWorldPosition(V1)).multiplyScalar(0.5).sub(rS);
      C.addScaledVector(axis, -C.dot(axis)); D.addScaledVector(axis, -D.dot(axis));
      if (C.lengthSq() > 1e-6 && D.lengthSq() > 1e-6) {
        C.normalize(); D.normalize(); let ang = Math.acos(Math.max(-1, Math.min(1, C.dot(D)))); if (new THREE.Vector3().crossVectors(C, D).dot(axis) < 0) ang = -ang;
        ang = Math.max(-0.9, Math.min(0.9, ang));
        rotWorld(B.upperarm_l, axis, ang); rotWorld(B.upperarm_r, axis, ang);
      }
      const qb = names.map(n => B[n].quaternion.clone());
      names.forEach((n, j) => B[n].quaternion.slerpQuaternions(q0[j], qb[j], bw));
      root.updateMatrixWorld(true);
    }
  }
  // 5. 貼地（舉球在 3a 之前就做過了）
  if (tk !== 'set') groundStep();
  if (OBST) netPush(R, g, ds);
  footStep(av, R, dt, gs);   // 腳步：踩地的腳釘住、照移動方向跨步（貼地、網子推開之後才放腳）
  mocapStep(av, R, dt);   // 一般姿勢移動時改用真人動捕（2026-12-09）
  if (readyStep) readyStep(av, R, dt);   // 12-29 樣板一球：等球的預備姿勢、落地沉一下（開關關著沒有 av._rd）
  if (av._hop > 0) { root.position.y += av._hop * ds / gs; root.updateMatrixWorld(true); }   // 12-24 防守墊步離地幾公分，只動畫面
  actStep(av, R, dt, (na) => { root.updateMatrixWorld(true); return lowest(R, ds, na); }, (w, D, fy, bf, F0, sgn) => diveBump(R, root, w, D, av, fy, bf, F0, sgn));   // 撲救改用真人動捕（12-09）
  tossOnBall(av, R, dt, ds);
  hi5OnHand(av, R, ds); gesOnHand(av, R, ds);
  bonkOnHand(av, R, ds);   // 12-23 揮隊友一拳（07-z-bonk.js；12-16 原本是巴頭）
  if (powerStep) powerStep(av, R, dt, ds, jy, CC_K);   // 12-29 樣板一球：腿和軀幹先出力（js/avatar-power.js），手在下面照舊伸到球上
  offArmTuck(av, R, dt, ds);
  spikeOnBall(av, R, dt, ds, gs, jy);   // 貼地、網子推開之後才伸手（之前伸好手，貼地把人往下移，手就離開球）
  recvCenter(av, R); recvReach(av, R, dt, ds); setReach(av, R, dt, ds, jy); bumpOnBall(av, R, dt);
  contactClose(av, R, dt, ds, jy, CC_K);   // 12-29 樣板一球：剩下的距離身體靠過去補滿（js/avatar-contact.js；開關關著時不做事）
  if (CONTACT_ON() && av._tk === 'spike') spikeOnBall(av, R, 0, ds, gs, jy, true);   // 身體靠過去之後，手再對準一次
  if (powerStep) powerStep.feet(av, R, ds, jy, CC_K);   // 12-29 站著發球：腳留在地上
  if (powerStep) powerStep.clear(av, R, dt, ds, CC_K);   // 12-30 扣球、發球揮完：打球的手從肚子前面收過去，不穿過身體
  jointCap(av, R, dt);   // 27-01-01 安全網：關節一格轉太多就分幾格轉完
  bonkedHead(av, R);   // 被打到：頭甩過去、身體歪一下
  if (OBST) netPush(R, g, ds);   // 12-15：伸手、撲救、墊球把人帶回網子的話再推一次（推的是整個人，手還在網子上緣以上的不算）
  halfHips(B);
  // 6. 衣服下擺、項鍊的慣性
  clothMove(R, dt, g.getWorldPosition(V1).y); neckStep(R, dt); hairSwayStep(R, dt);
}
// 27-01-01 使用者「人物動作、身體、腳、手，在各種操作下常常會有不規則或是扭曲的情況」：換姿勢、被打斷、連線晚到時，偶爾有關節一格轉 50～180 度
//   → 每個關節每秒最多轉 2200 度（60 張時一格約 37 度，真人揮臂最快約每秒 2000 度），超過的接下來兩三格補完；平常的動作都在裡面，完全不變
//   碰球前後 0.06 秒打球、舉球、接球的手臂不限（手要貼著球）；第一人稱看自己、隔太久沒算、瞬間換位置都重新開始記
const CAP = { rate: 38.4, arm: ['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'], all: ['hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], on: true };
export const JOINT_CAP = CAP;
function jointCap(av, R, dt) {
  const B = R.B, N = CAP.names || (CAP.names = [...CAP.arm, ...CAP.all]), g = av.g.position, C = R.cap || (R.cap = { q: N.map(() => new THREE.Quaternion()), x: 1e9, z: 0, ok: false });
  const far = Math.abs(g.x - C.x) + Math.abs(g.z - C.z) > 1.2; C.x = g.x; C.z = g.z;
  if (!CAP.on || av._fpv || far || dt > 0.099 || !C.ok) { C.ok = CAP.on && !av._fpv; N.forEach((n, i) => { if (B[n]) C.q[i].copy(B[n].quaternion); }); return; }
  if (dt <= 0) return;
  const near = (A) => A && (A.on ? A.t < 0.06 : A.push >= 0 && A.push < 0.06), hit = near(av._spk) || near(av._snd) || near(av._blk) || (R.bbK || 0) > 0.05 || !!(av._db && av._dbw > 0.05) || !!av._srvBall, m = CAP.rate * Math.min(dt, av._capT ?? dt), cm = Math.cos(Math.min(m, 3.1) / 2); let ch = false;
  for (let i = 0; i < N.length; i++) { const b = B[N[i]]; if (!b) continue; const q = C.q[i]; if (!(hit && i < CAP.arm.length)) { const c = Math.abs(q.dot(b.quaternion)); if (c < cm) { b.quaternion.copy(q.slerp(b.quaternion, m / (2 * Math.acos(c)))); ch = true; } } q.copy(b.quaternion); }
  if (ch) R.root.updateMatrixWorld(true);
}
// 12-10 使用者「接球要確實打在前臂平台上、不穿模」（撲救也是）：墊球／撲救手型擺好之後，身邊有球（av._bball＝07-net.js realSync 找的、畫面上的球心；av._bballR＝畫面上的球半徑）
//   就把兩隻手（整個平台）繞兩肩連線轉，讓球的表皮剛好貼在前臂上面（球心在前臂中心線上方「球半徑＋前臂半徑」）。球越近越貼（0.95 m 外不管）。只動畫面
const BUMP_ARM_R = 0.035;
// 12-10 使用者「扣球手有沒有真的碰到球」：揮臂動作照時間播，碰球那一格手常常還在頭後面（實測手離球 25～80 cm）。
//   扣球時球進到揮臂那邊肩膀 1.3 m 內：手腕直接伸到球的表皮（掌心貼球）；手臂伸直還差的高度，人在空中往上補（最多 0.35 m）。只動畫面，判定、球路不變
// 12-23 使用者「扣球的時候球會穿過輔助瞄準手…要參考實際真正的排球攻擊動作」：真人拉弓時輔助手指著球，揮臂一開始它就先往下收到肋骨前面（帶上身轉過去），碰球時已經不在球的路上。
//   第一版收太早（球離肩膀 1.25 m 就收，慢球等於早 0.2 秒以上）、手又跑到身體中間（使用者試玩：「太早收了」「輔助手還伸到另一隻手的腰前面」「應該是握拳然後往自己的手肘方向往後收」）
//   現在跟著揮臂走：手肘開始帶、或球再 0.15 秒到手邊才放（OFF_TUCK：開始收、收好），握拳、手肘往自己身後拉，拳頭停在自己那側肋骨旁；打完收手還留著，落地才放開。只動畫面
// 12-24 使用者「球已經很靠網了想要舉的話基本上一定是用單手舉，用靠近網子的那一隻手，正舉跟背舉都可以」（哪隻手、什麼時候＝07-net.js realOneSet）
//   等球：那隻手舉在自己肩膀上方、手肘朝前（不往旁邊張，旁邊就是網子）→ 指尖從球的後下方托住（背舉＝前下方）→ 手臂往舉的方向推直；
//   另一隻手放下來、彎著擺在肚子前面保持平衡。只動畫面
const ONE_TILT = 0.8, ONE_BALL = 0.155;   // 手掌往後仰幾弧度；球心離手掌幾公尺（球半徑＋手厚；0.137 實測手指骨頭陷進球面 1 公分）
function turnHand(R, sd, f, n0, k) {   // 把手轉到「手指朝 f、掌心朝 n0」（k＝轉多少）
  const Rr = R.T.handRest[sd], n = n0.clone().addScaledVector(f, -n0.dot(f)).normalize(), ha = R.B['hand_' + sd];
  const mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
  setWorldQ(ha, ha.getWorldQuaternion(new THREE.Quaternion()).slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), k));
}
function oneSetHand(av, R, dt, ds, ball, w) {
  const O = av._one, B = R.B, sd = O.sd, od = sd === 'l' ? 'r' : 'l', sx = sd === 'l' ? 1 : -1, k = O.w * O.w * (3 - 2 * O.w); if (!R.T.handRest) return;
  const UP = V(0, 1, 0), F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), out = wpos(B['upperarm_' + sd]).sub(wpos(B['upperarm_' + od])).setY(0).normalize();
  if (O.w < 0.2 || R.o1b == null) { R.o1b = O.back ? -1 : 1; R.o1p = O.push ? 1 : 0; }
  R.o1b += ((O.back ? -1 : 1) - R.o1b) * Math.min(1, dt * 12); R.o1p += ((O.push ? 1 : 0) - R.o1p) * Math.min(1, dt * 20);
  const bend = (s, tgt, pole, u) => { const up = B['upperarm_' + s], lo = B['lowerarm_' + s], q = [up.quaternion.clone(), lo.quaternion.clone()]; ikArm(B, s, tgt, pole); up.quaternion.slerpQuaternions(q[0], up.quaternion.clone(), u); lo.quaternion.slerpQuaternions(q[1], lo.quaternion.clone(), u); up.updateMatrixWorld(true); };
  const S = wpos(B['upperarm_' + sd]), arm = S.distanceTo(wpos(B['lowerarm_' + sd])) + wpos(B['lowerarm_' + sd]).distanceTo(wpos(B['hand_' + sd]));
  const D = F.clone().multiplyScalar(R.o1b), c = Math.cos(ONE_TILT), s = Math.sin(ONE_TILT), f = UP.clone().multiplyScalar(c).addScaledVector(D, -s), n = UP.clone().multiplyScalar(s).addScaledVector(D, c);
  const T = S.clone().addScaledVector(UP, arm * 0.8).addScaledVector(F, 0.16 * ds).lerp(S.clone().addScaledVector(UP, arm * 0.96).addScaledVector(D, arm * 0.24), R.o1p);   // 等球 → 推直
  if (ball && w > 0.02) { const near = Math.max(0, Math.min(1, 1 - (ball.distanceTo(S) - arm - 0.15) / 0.3)); T.lerp(ball.clone().addScaledVector(f, -0.085 * ds).addScaledVector(n, -ONE_BALL), w * near * near * (3 - 2 * near)); }
  bend(sd, T, S.clone().addScaledVector(F, 0.5).addScaledVector(out, 0.08), k);
  turnHand(R, sd, f, n, k);
  // 另一隻手：手肘彎著收在身體旁邊、手在肚子前面
  const So = wpos(B['upperarm_' + od]), { cu } = chestAxes(B, sd);
  bend(od, So.clone().addScaledVector(cu, -0.3 * ds).addScaledVector(F, 0.24 * ds).addScaledVector(out, -0.06 * ds), So.clone().addScaledVector(F, -0.5).addScaledVector(out, -0.35).addScaledVector(cu, -0.4), k);
  turnHand(R, od, wpos(B['hand_' + od]).sub(wpos(B['lowerarm_' + od])).normalize(), out.clone().addScaledVector(UP, -0.5), k);
  const qs = R.T.hands.natural[od]; FINGER_BONES(od).forEach((m, j) => B[m].quaternion.slerp(qs[j], k)); B['hand_' + od].updateMatrixWorld(true); B['hand_' + sd].updateMatrixWorld(true);
}
const OFF_TUCK = [0.15, 0.09];   // 12-25 使用者「攻擊輔助手早一點點拿下來，一點點就好」：各早 0.03 秒（以前 0.12、0.06）
function offArmTuck(av, R, dt, ds) {
  const bb = av._sball, B = R.B, sd = av.left ? 'l' : 'r', od = av.left ? 'r' : 'l'; if (!B.hand_l || !R.T.handRest) return;
  const on = av._tk === 'spike' && !(av._toB && av._toB.w);
  if (!on) { R.otP = null; R.otH = (R.otH || 0) - dt; if (R.otH <= 0 || av._tk || av._toB) R.otW = 0; }   // 打完多留 0.15 秒再放開；接著做別的動作就馬上放
  else {   // p 球相對於打球那邊的肩膀；照兩格的差算球還要多久最靠近（t）、那時離多遠（m）
    let x = (Math.abs(av.elbows[av.left ? 0 : 1].rotation.x) - 0.5) / 0.5;   // 揮臂姿勢的輔助手肘彎起來＝已經在揮（揮空也一樣收）
    if (bb) { const p = bb.clone().sub(wpos(B['upperarm_' + sd]));
      if (R.otP && dt > 0.001) { const v = p.clone().sub(R.otP).multiplyScalar(1 / dt), t = -p.dot(v) / Math.max(0.01, v.lengthSq()), m = p.clone().addScaledVector(v, t).length(); if (t > 0 && m < 1) x = Math.max(x, (OFF_TUCK[0] - t) / (OFF_TUCK[0] - OFF_TUCK[1])); }
      R.otP = p; } else R.otP = null;
    x = Math.max(0, Math.min(1, x)); R.otW = Math.max(R.otW || 0, x * x * (3 - 2 * x)); R.otH = 0.15; }   // 收了就不再舉回去
  const k = R.otK = (R.otK || 0) + ((R.otW || 0) - (R.otK || 0)) * Math.min(1, dt * ((R.otW || 0) > (R.otK || 0) ? 32 : 7)); if (k < 0.01) return;
  const { cu, ci, cf } = chestAxes(B, sd), S = wpos(B['upperarm_' + od]), up = B['upperarm_' + od], lo = B['lowerarm_' + od], ha = B['hand_' + od], q0 = [up.quaternion.clone(), lo.quaternion.clone()];
  ikArm(B, od, S.clone().addScaledVector(cf, 0.09 * ds).addScaledVector(ci, -0.04 * ds).addScaledVector(cu, -0.24 * ds), S.clone().addScaledVector(cf, -0.6).addScaledVector(cu, -0.3).addScaledVector(ci, -0.18));
  up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), k); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), k); up.updateMatrixWorld(true);
  const f = wpos(ha).sub(wpos(lo)).normalize(), n = ci.clone().addScaledVector(cu, -0.25); n.addScaledVector(f, -n.dot(f)).normalize();   // 拳頭跟前臂一直線、掌心朝身體
  const Rr = R.T.handRest[od], mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
  setWorldQ(ha, ha.getWorldQuaternion(new THREE.Quaternion()).slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), k)); fistOn(R, od, Math.min(1, k * 1.5));
}
const SPK = { go: 0.05, thru: 0.2 };   // 打到球後手再往出球方向送 0.05 秒、20 公分，才往下揮
const CC_K = { wpos, ikLeg: (...a) => ikLeg(...a), ikArm: (...a) => ikArm(...a), setWorldQ: (...a) => setWorldQ(...a) };
function spikeOnBall(av, R, dt, ds, gs, jy, again = false) {   // again＝同一格再對一次手（身體剛補過位置），不再推身體
  const bb = av._sball, B = R.B, sd = av.left ? 'l' : 'r', UP = B['upperarm_' + sd], LO = B['lowerarm_' + sd], HA = B['hand_' + sd], S = wpos(UP);   // sd＝慣用手
  const srv = !!av._srvBall;   // 12-10 發球（拋球中、打出去那一下）：手先舉到拋起來的球那邊，站著也可以墊腳往上 0.15 m
  //   12-26 使用者「人物動作不好看 不自然」：以前打到球之後手還一直指著飛走的球、人被拖著往前 30～43 公分，停在最高處 0.2 秒才揮下來
  //   → 再幾秒打到球先算好（av._spk，07-net.js realHitAim）：人提早一點點靠過去、手在碰球點剛好打直；打到後手順著出球方向甩過去就往下揮，人不再追球
  const A = av._spk, sp = av._spd ?? 1, hit1 = !!A && !srv && A.push >= 0 && A.push < 0.6, pre = !!A && !srv && A.on && !hit1;
  //   12-29 樣板一球：球還停在手上（擊球停格）時手先貼著，球走了才往下揮；放開按鍵就打到的，手也快一點到
  const stk = CONTACT_ON() && hit1 && !!bb && A.push < 0.1 && bb.distanceTo(A.p) < 0.14; if (!hit1) R.skHold = 0; else if (stk) R.skHold = A.push; const pu = hit1 ? A.push - (R.skHold || 0) : 0;
  const sv = srv && CONTACT_ON() && powerStep && R.pw && R.pw.sv && R.pw.sv.h >= 0 ? R.pw.sv : null;   // 12-29 發球也一樣：打到後手順著送出去就往下揮，不要指著飛走的球 0.2 秒
  const sh2 = !!sv && !!bb && sv.h < 0.12 && bb.distanceTo(sv.hp) < 0.14; if (sh2) sv.hold = sv.h; const su = sv ? sv.h - sv.hold : 0;   // 球還停在手上（擊球停格）：手先貼著，球走了才揮下來
  let k = 0; if (sv) k = su < SPK.go ? 1 : 0; else if (bb && srv) k = av._srvK ?? 1; else if (hit1) k = pu < SPK.go ? 1 : 0; else if (pre) k = Math.max(0, Math.min(1, (0.1 - A.t * 0.16 / (A.T0 || 0.16)) / 0.06)); else if (bb && av._tk === 'spike' && !(A && CONTACT_ON())) k = Math.max(0, Math.min(1, (1.3 - bb.distanceTo(S)) / 0.35));   // 12-30 還沒揮的時候手留在後面拉著：以前球進到 1.3 公尺手就先往前追球，放開又退回去再揮（一頓一頓）
  R.skW = (R.skW || 0) + (k - (R.skW || 0)) * Math.min(1, dt * (hit1 || sv ? sp * (stk || sh2 ? 45 : 18) : k > (R.skW || 0) ? 30 : 8));
  const sh = new THREE.Vector3();   // 手臂伸直還差的部分：人在空中往球那邊補（往上最多 0.45 m、水平最多 0.35 m）
  const aim = pre ? A.q || A.p : sv ? sv.hp.clone().addScaledVector(V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), SPK.thru * ds * Math.min(1, su / SPK.go)) : bb, near = pre ? Math.max(0, Math.min(1, 1 - A.t / 0.28)) : Math.min(1, R.skW * 1.5);
  if (!again && aim && !hit1 && near > 0.01 && (jy > 0.05 || srv)) {
    const Lr = (S.distanceTo(wpos(LO)) + wpos(LO).distanceTo(wpos(HA))) * 0.99, Rv = (av._bballR || 0.105) + 0.07 * ds;
    const D = aim.clone().sub(S); if (pre && CONTACT_ON() && jy > 0.05) { const b = Math.min(1, A.t / (A.T0 || 0.16)) * ds; D.addScaledVector(V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), -0.3 * b).y -= 0.24 * b; }   // 肩膀還在後面：揮出去自己會往前上方送，不用身體補（js/avatar-contact.js 也一樣）
    const dl = D.length() - Rv - Lr;
    if (dl > 0) { sh.copy(D).setLength(dl); const ground = jy <= 0.05, uM = ground ? 0.15 : 0.45, hM = ground ? 0.15 : 0.35; sh.y = Math.max(0, Math.min(uM, sh.y)); const hl = Math.hypot(sh.x, sh.z); if (hl > hM) { sh.x *= hM / hl; sh.z *= hM / hl; } sh.multiplyScalar(near * near * (3 - 2 * near)); }
  }
  if (!again) { const sv = R.skV || (R.skV = new THREE.Vector3()), v0 = CONTACT_ON() ? sv.clone() : null; sv.lerp(sh, Math.min(1, dt * (sh.lengthSq() > sv.lengthSq() ? 30 : 6 * sp))); if (v0) { const st = sv.clone().sub(v0), m = 4 * Math.max(dt * sp, 0.004); if (st.length() > m) sv.copy(v0).add(st.setLength(m)); }   /* 12-29 樣板一球：身體靠過去每秒最多 4 公尺，不會第一格就跳 12 公分 */ R.skUp = sv.length();
  if (R.skUp > 0.002) { const pw = R.root.getWorldPosition(new THREE.Vector3()).add(sv); R.root.position.copy(R.root.parent.worldToLocal(pw)); R.root.updateMatrixWorld(true); } }
  if (!aim && !hit1 || R.skW < 0.01) return;
  //   掌心貼在球的後上方、朝球要飛的方向（身體前方往下），手指順著手臂；以前用揮臂姿勢原本的手腕方向，碰到球的是彎著的手背（12-10 實拍）
  const S2 = wpos(UP), Rb = av._bballR || 0.105, fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  const hit = fwd.clone().add(new THREE.Vector3(0, srv ? -0.1 : -0.45, 0)).normalize(), Pc = (hit1 ? (stk ? bb : A.p).clone().addScaledVector(A.out, SPK.thru * ds * Math.min(1, pu / SPK.go)) : aim.clone()).addScaledVector(hit, -(Rb + 0.015 * ds));
  const f = Pc.clone().sub(S2).normalize(), Wt = Pc.clone().addScaledVector(f, -0.085 * ds);
  const up0 = UP, lo0 = LO, hq = HA.getWorldQuaternion(new THREE.Quaternion()), q0 = [up0.quaternion.clone(), lo0.quaternion.clone()];
  ikArm(B, sd, Wt, wpos(LO).add(new THREE.Vector3(0, -0.15, 0)));
  up0.quaternion.slerpQuaternions(q0[0], up0.quaternion.clone(), R.skW); lo0.quaternion.slerpQuaternions(q0[1], lo0.quaternion.clone(), R.skW);
  up0.updateMatrixWorld(true);
  const Rr = R.T.handRest && R.T.handRest[sd]; if (!Rr) { setWorldQ(HA, hq); return; }
  const fa = wpos(HA).sub(wpos(LO)).normalize().lerp(f, 0.5).normalize(), nt = hit.clone().addScaledVector(fa, -hit.dot(fa)).normalize();
  const mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(fa, nt, new THREE.Vector3().crossVectors(fa, nt));
  const want = new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose()));
  setWorldQ(HA, hq.slerp(want, R.skW));
}
// 2026-12-14 使用者「拋球的手沒有細節」：球離手前手掌貼在球下面跟著球走（單手＝左手掌心朝上；雙手＝兩手從左右下方捧著），離手後放開。av._toB＝07-net.js avTossHand。只動畫面
function tossOnBall(av, R, dt, ds) {
  const T0 = av._toB, B = R.B; if (!T0 || !T0.w || !B.hand_l) return;
  const bb = T0.p, Rb = av._bballR || 0.105, gq = av.g.getWorldQuaternion(new THREE.Quaternion()), fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(gq).setY(0).normalize(), left = new THREE.Vector3(1, 0, 0).applyQuaternion(gq).setY(0).normalize();
  for (const sd of T0.two ? ['l', 'r'] : av.left ? ['r'] : ['l']) {   // 左撇子用右手拋
    const sx = sd === 'l' ? 1 : -1, n = T0.two ? new THREE.Vector3(0, 0.78, 0).addScaledVector(left, -sx * 0.6).addScaledVector(fwd, 0.18).normalize() : new THREE.Vector3(0, 1, 0).addScaledVector(fwd, 0.1).normalize();   // 掌心朝哪邊（往球心）
    const f = fwd.clone().addScaledVector(left, -sx * 0.12); f.y += 0.15; f.addScaledVector(n, -f.dot(n)).normalize();
    const Wt = bb.clone().addScaledVector(n, -(Rb + 0.02 * ds)).addScaledVector(f, -0.085 * ds), up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd];
    const hq = ha.getWorldQuaternion(new THREE.Quaternion()), q0 = [up.quaternion.clone(), lo.quaternion.clone()], S = wpos(up);
    ikArm(B, sd, Wt, S.clone().add(new THREE.Vector3(0, -0.5, 0)).addScaledVector(left, sx * 0.22).addScaledVector(fwd, -0.1));
    up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), T0.w); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), T0.w); up.updateMatrixWorld(true);
    const Rr = R.T.handRest && R.T.handRest[sd]; if (!Rr) { setWorldQ(ha, hq); continue; }
    const mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
    setWorldQ(ha, hq.slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), T0.w));
  }
}
// 2026-12-14 使用者「擊掌要手掌對手掌」：兩手各自貼到跟對方約好的那一點（av._hi5＝07-net.js emoHi5Hands：p＝兩個人的手掌碰在一起的點、n＝掌心朝哪邊），手指朝上。只動畫面
// 12-25 使用者「擊掌的時候兩隻手掌不會交叉，一定是往前伸，不會向後伸到背後做擊掌」：照身體面向的方向（F，水平）看，手掌至少在兩肩中間（C）前面 HI5_FWD、左手不過中線到右邊（右手一樣）、掌心不朝後。
//   以前手只顧著找約好的那一點，人還沒轉過來時那一點在背後或另一邊 → 手就反折、交叉。面對面、圍圈站好時約好的點本來就在前面，不受影響
const HI5_FWD = 0.2, HI5_SIDE = 0.03;
function hi5Front(h, sd, F, C, ds) {
  const O = V(F.z, 0, -F.x).multiplyScalar(sd === 'l' ? 1 : -1), t = { p: h.p.clone(), n: h.n.clone().normalize() }, e = t.p.clone().sub(C), fw = e.dot(F), sw = e.dot(O), nf = t.n.dot(F);
  if (fw < HI5_FWD * ds || sw < HI5_SIDE * ds) t.p.addScaledVector(F, Math.max(fw, HI5_FWD * ds) - fw).addScaledVector(O, Math.max(HI5_SIDE * ds, Math.min(sw, fw < 0 ? 0.3 * ds : sw)) - sw);
  if (nf < 0.25) t.n.addScaledVector(F, 0.25 - nf + (nf < 0 ? 0.75 : 0)).normalize();
  return t;
}
function hi5OnHand(av, R, ds) {
  const H = av._hi5, B = R.B; if (!H || !(H.w > 0.01) || !B.hand_l || !R.T.handRest) return;
  const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), C = wpos(B.upperarm_l).add(wpos(B.upperarm_r)).multiplyScalar(0.5);
  for (const sd of ['l', 'r']) {
    if (!H[sd]) continue; const t = hi5Front(H[sd], sd, F, C, ds);
    const n0 = t.n, f = V(0, 1, 0).addScaledVector(n0, 0.12 - n0.y).normalize(), th = V(0, 0, 0).crossVectors(n0, f).multiplyScalar(sd === 'l' ? 1 : -1), n = n0.clone().addScaledVector(th, 0.11).addScaledVector(f, -n0.dot(f)).normalize();   // 手掌根部比手指厚 → 手指往對方斜約 7 度、小指那側再往前 6 度，整隻手才會平平貼住、不穿過去
    const up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd], S = wpos(up), hq = ha.getWorldQuaternion(new THREE.Quaternion()), q0 = [up.quaternion.clone(), lo.quaternion.clone()];
    const W = t.p.clone().addScaledVector(n0, -(0.028 * ds + (H.back || 0))).addScaledVector(f, -0.085 * ds);   // 手腕：掌心那一面剛好在約好的點上
    // 12-14 使用者「手掌一定在最外面、手肘不會超過前臂，手肘至少 90 度」：手肘在下面、靠身體那側；離肩膀太近就把手往外推，手肘不會折到 100 度以下
    const a = S.distanceTo(wpos(lo)), b = wpos(lo).distanceTo(wpos(ha)), dm = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(1.75)), d = W.clone().sub(S), h = Math.hypot(d.x, d.z);
    if (d.length() < dm) { const hh = Math.sqrt(Math.max(0, dm * dm - d.y * d.y)), o = h > 0.05 ? V(d.x / h, 0, d.z / h) : n.clone().setY(0).normalize(); W.x = S.x + o.x * hh; W.z = S.z + o.z * hh; }
    ikArm(B, sd, W, S.clone().addScaledVector(n, -0.12).add(V(0, -0.5, 0)));
    up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), H.w); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), H.w); up.updateMatrixWorld(true);
    const Rr = R.T.handRest[sd], mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
    setWorldQ(ha, hq.slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), H.w));
    const fq = R.T.hands.hi5[sd]; FINGER_BONES(sd).forEach((m, j) => B[m].quaternion.slerp(fq[j], H.w)); ha.updateMatrixWorld(true);   // 手指打直
  }
}
// 12-26 使用者「拍手 比讚的動作都不對」：av._ges＝07-net.js gesStep。方向都照胸口現在朝哪邊；手放在從背後也看得到的地方（不要整隻被身體擋住）。只動畫面
//   比讚：慣用手握拳、大拇指朝上，往前上方推出去、停住；拍手：兩手在胸口前，張到比身體寬再合起來，掌心真的碰到
export const TAUNT = { low: 0.27, side: 0.22, wide: 0.23, lift: 0.13, knee: 0.17, toe: 0.3, turn: 0.26 };   // 嘲諷：蹲低、身體左右移、兩腳各往外跨、收腳時抬高（公尺）
export const CALL = { go: 0.72, hang: 1.0 };   // 掛電話：第幾秒手從耳朵伸出去、第幾秒往下掛（全部 1.7 秒，07-net.js emoDo）
export const GES = { beat: 0.26, first: 0.2 };   // 拍手：第一下在第幾秒、每幾秒一下
export const clapGap = (t) => { const c = Math.abs(Math.sin(Math.PI * (t - GES.first) / GES.beat)); return t < GES.first - GES.beat / 2 ? 1 : Math.max(0, (c - 0.28) / 0.72); };   // 0＝合起來（停約 0.05 秒，看得到碰在一起）、1＝張開
function gesOnHand(av, R, ds) {
  const G = av._ges, B = R.B; if (av._towel && !(G && G.k === 'towel')) towelOff(av); if (!B.hand_l || !R.T.handRest) return;
  if (av._cb && av._cb.w > 0.01) chestOnHand(av, R, ds, (w) => gesKit(av, R, ds, w, {}));   // 12-30 兩個人撞胸（07-z-chest.js）
  if (!G || !(G.w > 0.01)) return;
  const w = G.w * G.w * (3 - 2 * G.w), K = gesKit(av, R, ds, w, G), { arm, fing } = K;
  if (MORE[G.k]) { MORE[G.k](K); return; }   // 12-30 新的八個（js/avatar-emotes.js）
  gesOld(av, R, ds, G, w, arm, fing);
}
// 擺手勢用的工具：arm 手腕放哪、手肘朝哪、手指朝哪、掌心朝哪；fing 手型；axes 胸口的方向
function gesKit(av, R, ds, w, G) {
  const B = R.B, HD = R.T.hands;
  const arm = (x, W, pole, f, n, k = 1) => { const w = K.w * k; if (w < 0.004) return;
    const up = B['upperarm_' + x], lo = B['lowerarm_' + x], ha = B['hand_' + x], hq = ha.getWorldQuaternion(new THREE.Quaternion()), q0 = [up.quaternion.clone(), lo.quaternion.clone()];
    ikArm(B, x, W, pole); up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), w); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), w); up.updateMatrixWorld(true);
    f = f.clone().normalize(); n = n.clone().addScaledVector(f, -n.dot(f)).normalize();
    const Rr = R.T.handRest[x], mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, n, new THREE.Vector3().crossVectors(f, n));
    setWorldQ(ha, hq.slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), w)); };
  const fing = (x, name, only) => FINGER_BONES(x).forEach((m, j) => { if (!only || only.test(m)) B[m].quaternion.slerp(HD[name][x][j], K.w); });
  const x = av.left ? 'l' : 'r', K = { av, R, B, G, t: G.t || 0, w, ds, fp: !!av._fpv, x, y: x === 'l' ? 'r' : 'l', arm, fing, axes: (sd) => chestAxes(B, sd), wpos, rotWorld, plantMove }; return K;
}
function gesOld(av, R, ds, G, w, arm, fing) {
  const B = R.B;
  if (G.k === 'thumb') {
    const x = av.left ? 'l' : 'r', { cu, ci, cf } = chestAxes(B, x), S = wpos(B['upperarm_' + x]), t = G.t, s = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    const go = s((t - 0.08) / 0.16) + 0.12 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.2) / 0.2)));   // 先收在肩膀旁，再推出去、超過一點點回來
    const W = S.clone().addScaledVector(ci, (0.16 + 0.03 * go) * ds).addScaledVector(cf, (0.14 + 0.2 * go) * ds).addScaledVector(cu, (0.0 + 0.12 * go) * ds);
    arm(x, W, S.clone().addScaledVector(ci, 0.3).addScaledVector(cu, -0.5), cf.clone().addScaledVector(cu, 0.12).addScaledVector(ci, -0.1), ci.clone().negate());
    fing(x, 'fist', /^(index|middle|ring|pinky)/); fing(x, 'hi5', /^thumb/); B['hand_' + x].updateMatrixWorld(true);
    { const b = B['thumb_01_' + x], q = b.quaternion.clone(); aimBone(B, 'thumb_01_' + x, 'thumb_02_' + x, cu.clone().addScaledVector(cf, -0.08)); b.quaternion.slerpQuaternions(q, b.quaternion.clone(), w); b.updateMatrixWorld(true); }
    return;
  }
  if (G.k === 'taunt') {   // 嘲諷（12-27 使用者）：一手遮住鼻子嘴巴、另一手在胸前左右搧（好臭），身體左右搖、腳左右踩；正在走的時候只動上半身
    const x = av.left ? 'l' : 'r', y = av.left ? 'r' : 'l', t = G.t, fp = av._fpv, sw = Math.sin(2 * Math.PI * t) * w * (fp ? 0 : 1), go = fp ? 0 : w * (1 - (G.mv || 0)), st = sw * (1 - (G.mv || 0)), F = chestAxes(B, 'l');
    // 12-27 使用者「蹲不夠低、左右跨步的律動不夠大」：一秒左右各跨一步。身體壓到左邊時右腳離地收進來，再往右跨出去踩穩，換身體壓過去；踩著的那隻腳不動
    const L = F.ci.clone().setY(0).normalize(), foot = (sg) => { const u = Math.max(0, -sg * st), v = Math.max(0, (u - 0.2) / 0.8), k = v * v * (3 - 2 * v);   /* 先離地才往旁邊移 */ return L.clone().multiplyScalar(sg * TAUNT.wide * (go - k) * ds).add(V(0, (TAUNT.lift * u * (2 - u) + 0.07 * Math.sin(Math.PI * Math.min(1, go))) * ds, 0)); };   // sg＝1 左腳、-1 右腳
    plantMove(R, L.clone().multiplyScalar(TAUNT.side * st * ds).add(V(0, -(fp ? 0.07 * w : TAUNT.low * w * (1 - 0.6 * (G.mv || 0)) + 0.03 * Math.abs(st)) * ds, 0)), null, null, 0, TAUNT.turn * st, null, { l: foot(1), r: foot(-1), kl: L.clone().multiplyScalar(TAUNT.knee * go * ds), kr: L.clone().multiplyScalar(-TAUNT.knee * go * ds), toe: TAUNT.toe * go });
    for (const n of ['spine_01', 'spine_02', 'spine_03']) rotWorld(B[n], F.cf, (n === 'spine_01' ? -0.04 : -0.1) * sw);
    if (!av._fpv) { const fx = V(0, 0, 0).crossVectors(F.cu, F.cf).normalize(); for (const [n, a] of [['spine_02', 0.17], ['spine_03', 0.26], ['neck_01', 0.02], ['head', -0.3]]) rotWorld(B[n], fx, a * w); }   // 微微蹲、一點點駝背，頭抬著看前面
    rotWorld(B.neck_01, F.cf, 0.1 * sw); for (const n of ['spine_02', 'spine_03', 'neck_01']) rotWorld(B[n], V(0, 1, 0), (n === 'neck_01' ? -0.12 : 0.06) * st); R.root.updateMatrixWorld(true);   // 身體微微轉向踩下去的那隻腳（使用者 12-27），臉少轉一點
    const { cu, ci, cf } = chestAxes(B, x), H = wpos(B.head), S = wpos(B['upperarm_' + x]), So = wpos(B['upperarm_' + y]), C = S.clone().add(So).multiplyScalar(0.5), q = Math.sin(2 * Math.PI * t * 2.8), q1 = Math.sin(2 * Math.PI * t * 2.8 - 0.7);   // 手掌比手腕晚一點點（搧的感覺）
    arm(x, C.clone().addScaledVector(ci, (0.07 + 0.09 * q) * ds).addScaledVector(cf, 0.31 * ds).addScaledVector(cu, (av._fpv ? 0.02 : -0.12) * ds), S.clone().addScaledVector(ci, 0.35).addScaledVector(cu, -0.6), cu.clone().multiplyScalar(0.8).addScaledVector(cf, 0.35).addScaledVector(ci, 0.55 * q1), ci.clone().negate());
    fing(x, 'spike'); B['hand_' + x].updateMatrixWorld(true);
    const f = ci.clone().multiplyScalar(0.92).addScaledVector(cu, 0.34).normalize(), M = H.clone().addScaledVector(cf.clone().setY(0).normalize(), 0.135 * ds).add(V(0, (av._fpv ? -0.12 : -0.068) * ds, 0));   // M＝鼻子嘴巴前面
    arm(y, M.addScaledVector(f, -0.09 * ds), So.clone().addScaledVector(ci, -0.35).addScaledVector(cu, -0.6).addScaledVector(cf, 0.1), f, cf.clone().setY(0).negate()); fing(y, 'hi5'); B['hand_' + y].updateMatrixWorld(true); return;
  }
  if (G.k === 'wall') {   // 掛電話（12-27 使用者照片）：一手插腰，另一手比 6 放在耳朵旁邊，再伸出去、手腕往下折把電話掛掉
    const x = av.left ? 'l' : 'r', y = av.left ? 'r' : 'l', { cu, ci, cf } = chestAxes(B, x), t = G.t, s = (a, b) => { const v = Math.max(0, Math.min(1, (t - a) / (b - a))); return v * v * (3 - 2 * v); };
    const up = s(0, 0.22), out = s(CALL.go, CALL.go + 0.26), hang = s(CALL.hang, CALL.hang + 0.13), dip = hang - 0.35 * Math.sin(Math.PI * s(CALL.hang + 0.1, CALL.hang + 0.32));
    rotWorld(B.head, cf, (av._fpv ? 0 : 0.16) * (x === 'r' ? 1 : -1) * up * (1 - out) * w);   // 頭往電話那邊靠一點
    const S = wpos(B['upperarm_' + x]), H = wpos(B.head), at = (a, b, c, o) => o.clone().addScaledVector(ci, a * ds).addScaledVector(cf, b * ds).addScaledVector(cu, c * ds);
    const ear = at(av._fpv ? 0.2 : 0.165, 0.11, av._fpv ? -0.24 : -0.12, H), far = at(0.08, 0.5, av._fpv ? 0.1 : 0.03, S), W = at(av._fpv ? 0.25 : 0.12, 0.16, av._fpv ? -0.42 : -0.14, S).lerp(ear, up).lerp(far, out).addScaledVector(cu, -0.08 * dip * ds);
    const a = 1.05 - 0.97 * out - 1.3 * hang, ro = 1.05 * hang, pf = cf.clone().multiplyScalar(Math.cos(ro)).addScaledVector(ci, -Math.sin(ro)), dir = (q) => pf.clone().multiplyScalar(Math.cos(q)).addScaledVector(cu, Math.sin(q));   // a＝手往上抬幾度（弧度）；往下掛的時候整個 6 轉向前面（12-27 使用者「要手臂朝前，不是看側面」）
    arm(x, W, at(0.12 + 0.38 * (1 - out), 0.05 * (1 - out), -0.6, S), dir(a), ci.clone().multiplyScalar(-Math.cos(ro)).addScaledVector(cf, -Math.sin(ro)));
    fing(x, 'fist', /^(index|middle|ring)/); fing(x, 'hi5', /^(thumb|pinky)/); B['hand_' + x].updateMatrixWorld(true);
    for (const [n, q] of [['thumb', 1.1 - 0.25 * out], ['pinky', -0.9 + 0.3 * out]]) { const b = B[n + '_01_' + x], q0 = b.quaternion.clone(); aimBone(B, n + '_01_' + x, n + '_02_' + x, dir(a + q)); b.quaternion.slerpQuaternions(q0, b.quaternion.clone(), w); b.updateMatrixWorld(true); }
    const co = ci.clone().negate(), P = wpos(B.pelvis), So = wpos(B['upperarm_' + y]);   // 插腰：手掌貼在腰側、手肘往外
    arm(y, P.clone().addScaledVector(co, 0.2 * ds).addScaledVector(cu, 0.1 * ds).addScaledVector(cf, -0.02 * ds), So.clone().addScaledVector(co, 0.6).addScaledVector(cf, -0.2).addScaledVector(cu, -0.1), cf.clone().multiplyScalar(0.75).addScaledVector(cu, -0.55).addScaledVector(co, -0.15), co.clone().negate());
    fing(y, 'natural'); B['hand_' + y].updateMatrixWorld(true); return;
  }
  const { cu, ci: L, cf } = chestAxes(B, 'l'), C = wpos(B.upperarm_l).add(wpos(B.upperarm_r)).multiplyScalar(0.5), g = clapGap(G.t), f = cu.clone().multiplyScalar(0.85).addScaledVector(cf, 0.55).normalize();
  const P = C.clone().addScaledVector(cf, 0.3 * ds).addScaledVector(cu, (av._fpv ? 0.13 : 0.05) * ds);   // 兩手碰在一起的地方（第一人稱高一點才看得到）
  for (const [x, o] of [['l', 1], ['r', -1]]) {
    const S = wpos(B['upperarm_' + x]), n = L.clone().multiplyScalar(-o).addScaledVector(cf, 0.35 * g).normalize();
    arm(x, P.clone().addScaledVector(L, o * (0.026 + 0.254 * g) * ds).addScaledVector(cf, -0.05 * g * ds).addScaledVector(f, -0.085 * ds), S.addScaledVector(L, o * 0.45).addScaledVector(cu, -0.4), f.clone().addScaledVector(L, -o * 0.12 * (1 - g)), n);   /* 手掌根部比手指厚：合起來時手指往中間斜約 7 度才貼得住 */ fing(x, 'hi5'); B['hand_' + x].updateMatrixWorld(true);
  }
}
// 12-23 使用者「把巴頭改成揮他一拳，被打到的動畫做得生動一點」（07-z-bonk.js）。都只動畫面
//   整個人往 mv 挪（腳釘在原地，step＝哪隻腳跟著跨出去、抬多高）；yaw＝骨盆轉多少（腳還釘著）；piv＝{ x 哪隻腳, a 用腳掌前端當軸轉多少, h 腳跟抬多高（弧度）}
function plantMove(R, mv, step, off, up, yaw = 0, piv = null, two = null) {   // two＝{ l, r, kl, kr, toe } 兩隻腳各自要移多少、膝蓋往哪邊開、腳尖朝外轉多少（嘲諷左右跨步）
  const B = R.B, ft = ['l', 'r'].map(x => [wpos(B['foot_' + x]), B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()), wpos(B['calf_' + x])]), bl = piv && B['ball_' + piv.x] ? wpos(B['ball_' + piv.x]) : null;
  if (yaw) { rotWorld(B.pelvis, V(0, 1, 0), yaw); R.root.updateMatrixWorld(true); }
  R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(new THREE.Vector3()).add(mv))); R.root.updateMatrixWorld(true);
  const F = V(0, 0, 1).applyQuaternion(R.root.parent.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
  if (bl) { const k = ft[piv.x === 'l' ? 0 : 1], q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), piv.a), d = k[0].clone().sub(bl).applyQuaternion(q), h = V(0, 0, 0).crossVectors(V(0, 1, 0), d.clone().setY(0)).normalize();   // 後腳：腳掌前端踩著轉、腳跟抬起來
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(h, -piv.h)); k[0].copy(bl).add(d.applyAxisAngle(h, -piv.h)); k[1].premultiply(q); }
  ['l', 'r'].forEach((x, i) => { const T = ft[i][0]; if (x === step) { T.add(off); T.y += up; } const kn = ft[i][2].add(mv).addScaledVector(F, 0.3); if (two) { T.add(two[x]); kn.add(two['k' + x]); ft[i][1].premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (i ? -1 : 1) * two.toe)); } ikLeg(B, x, T, kn); setWorldQ(B['foot_' + x], ft[i][1]); });
}
const fistOn = (R, sd, w) => { const B = R.B, ds = R.ds || 1, fq = R.T.hands.fist[sd]; FINGER_BONES(sd).forEach((m, j) => B[m].quaternion.slerp(fq[j], w)); B['hand_' + sd].updateMatrixWorld(true);
  // 大拇指橫扣在食指、中指的中節外面（只用角度彎會垂在拳頭下面，看起來像手軟掉）
  const P = (n) => wpos(B[n + '_' + sd]), pd = P('index_02').sub(P('index_01')).normalize(), on = (f) => P(f + '_02').add(P(f + '_03')).multiplyScalar(0.5).addScaledVector(pd, 0.008 * ds);
  const aim = (a, b, to) => { const q = B[a + '_' + sd].quaternion.clone(); aimBone(B, a + '_' + sd, b + '_' + sd, to.sub(P(a)).normalize()); const q1 = B[a + '_' + sd].quaternion.clone(); B[a + '_' + sd].quaternion.slerpQuaternions(q, q1, w); B[a + '_' + sd].updateMatrixWorld(true); };
  aim('thumb_01', 'thumb_02', on('index').addScaledVector(pd, 0.004 * ds)); aim('thumb_02', 'thumb_03', on('middle'));
  { const b = B['thumb_03_' + sd], c = P('thumb_03').sub(P('thumb_02')).normalize(), d = on('ring').addScaledVector(pd, -0.006 * ds).sub(P('thumb_03')).normalize(), ax = V(0, 0, 0).crossVectors(c, d); if (ax.lengthSq() > 1e-6) rotWorld(b, ax.normalize(), c.angleTo(d) * w); } };   // 指尖貼著無名指，不翹出來
//   揮拳的人：av._bonk＝{ w 手臂照拳頭路線的程度, hip 骨盆轉、tw 上身再多轉（正＝那邊肩膀往前送、負＝往後拉）, dn 蹲低 0～1, lg 往前壓上去 0～1, c 拳頭還收在肩膀旁的程度 0～1, lo 打肚子時蹲低 0～1, p 拳面在哪, fd 拳頭朝哪, f 對方在哪個方向, side 哪隻手 }；另一隻手舉在下巴前
//   胸口現在的方向：cu 往上、ci 往 sd 那側肩膀、cf 朝前
function chestAxes(B, sd) { const cu = wpos(B.neck_01).sub(wpos(B.spine_01)).normalize(), ci = wpos(B['upperarm_' + sd]).sub(wpos(B['upperarm_' + (sd === 'l' ? 'r' : 'l')])); ci.addScaledVector(cu, -ci.dot(cu)).normalize(); return { cu, ci, cf: V(0, 0, 0).crossVectors(ci, cu).multiplyScalar(sd === 'l' ? 1 : -1) }; }
function bonkOnHand(av, R, ds) {
  const K = av._bonk, B = R.B; if (!K || !(K.w > 0.01) || !B.hand_l || !R.T.handRest) return;
  const sd = K.side, od = sd === 'l' ? 'r' : 'l', UP = V(0, 1, 0), out = V(0, 0, 0).crossVectors(UP, K.f).multiplyScalar(sd === 'l' ? 1 : -1), sg = sd === 'l' ? -1 : 1;   // out＝出拳那側；sg：繞 UP 轉正的＝那邊肩膀往前
  // 12-23 使用者「揮拳只有轉手臂，沒有轉身體」：力量從腳出來——後腳踮起來轉、骨盆帶著上身整個轉進去、重心從後腳換到前腳，手只是跟著身體出去
  const hip = K.hip || 0, dn = K.dn || 0, lo = K.lo || 0;
  plantMove(R, K.f.clone().multiplyScalar(ds * (0.15 * K.lg - 0.06 * dn)).add(V(0, -ds * (0.05 * dn + 0.03 * K.lg + 0.13 * lo), 0)), od, K.f.clone().multiplyScalar(0.2 * ds * K.lg), 0.05 * ds * Math.sin(Math.PI * Math.min(1, K.lg)), sg * hip, { x: sd, a: sg * Math.max(0, hip) * 0.9, h: 0.55 * Math.max(0, Math.min(1, hip / 0.6)) });
  const ax = V(0, 0, 0).crossVectors(UP, K.f).normalize();
  for (const n of ['spine_01', 'spine_02', 'spine_03']) { rotWorld(B[n], UP, sg * K.tw / 3); rotWorld(B[n], ax, (0.2 * Math.max(0, K.tw) + 0.22 * lo) / 3); }
  rotWorld(B.neck_01, UP, -sg * (K.tw + hip) * 0.42); rotWorld(B.head, UP, -sg * (K.tw + hip) * 0.42);   // 眼睛一直看著對方
  const arm = (x, W, pole, f, n, w) => {
    const up = B['upperarm_' + x], lo = B['lowerarm_' + x], ha = B['hand_' + x], hq = ha.getWorldQuaternion(new THREE.Quaternion()), q0 = [up.quaternion.clone(), lo.quaternion.clone()];
    ikArm(B, x, W, pole); up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), w); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), w); up.updateMatrixWorld(true);
    f = f.clone().multiplyScalar(0.3).add(wpos(ha).sub(wpos(lo)).normalize()).normalize();   // 拳頭跟前臂幾乎同一直線（手腕不折）
    const nn = n.clone().addScaledVector(f, -n.dot(f)).normalize(), Rr = R.T.handRest[x], mL = new THREE.Matrix4().makeBasis(Rr.fl, Rr.nl, new THREE.Vector3().crossVectors(Rr.fl, Rr.nl)), mT = new THREE.Matrix4().makeBasis(f, nn, new THREE.Vector3().crossVectors(f, nn));
    setWorldQ(ha, hq.slerp(new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), w)); fistOn(R, x, w); };
  const S = wpos(B['upperarm_' + sd]), So = wpos(B['upperarm_' + od]);
  const ck = S.clone().addScaledVector(out, 0.13 * ds).addScaledVector(K.f, 0.12 * ds).add(V(0, 0.07 * ds, 0));   // 預備：手肘彎著，拳頭收在（已經往後轉的）肩膀旁邊，不是把手往後伸直
  arm(sd, K.p.clone().addScaledVector(K.fd, -0.1 * ds).lerp(ck, K.c || 0), S.clone().addScaledVector(out, 0.5).addScaledVector(K.f, -0.15).add(V(0, -0.08, 0)), K.fd, V(0, -1, 0), K.w);   // 勾拳：手肘抬到旁邊、掌心朝下
  // 另一隻手：守在下巴前面。位置照「胸口現在朝哪邊」算，不是照出拳方向（12-23 使用者「另一隻輔助手會穿模」：打到時身體轉了七十幾度，照出拳方向擺＝整條前臂插在胸口裡）
  const { cu, ci, cf } = chestAxes(B, sd);
  arm(od, So.clone().addScaledVector(cf, 0.27 * ds).addScaledVector(ci, 0.07 * ds).addScaledVector(cu, 0.03 * ds), So.clone().addScaledVector(ci, -0.3).addScaledVector(cu, -0.5).addScaledVector(cf, 0.12), cu.clone().addScaledVector(cf, 0.25).addScaledVector(ci, 0.2).normalize(), ci, K.w);
}
//   被打的人：av._bonkd＝{ h 頭甩過去, b 上身歪過去, a 手甩開, s 往旁邊踉蹌, st 腳抬起來, d 被打往哪個方向, part 打到哪：f 臉、l／r 肩膀、b 肚子 }，都是 0～1、約半秒回到 0；照常能走、能接球
function bonkedHead(av, R) {
  const K = av._bonkd, B = R.B, ds = R.ds || 1; if (!K || !B.head || !B.upperarm_l || !(Math.max(K.h, K.b, K.a, K.s) > 0.004)) return;
  const UP = V(0, 1, 0), F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(0, 0, 0).crossVectors(UP, F), d = K.d, cr = V(0, 0, 0).crossVectors(F, d).y, sg = cr < 0 ? -1 : 1;
  const ax = V(0, 0, 0).crossVectors(UP, d).normalize();   // 繞這個軸轉＝往 d 倒
  const near = d.dot(L) >= 0 ? 'l' : 'r', spn = ['spine_01', 'spine_02', 'spine_03'];
  if (K.part === 'b') {   // 肚子：屁股往後頂、上身往前彎、頭往下點、兩手抱住肚子
    plantMove(R, d.clone().multiplyScalar(0.27 * ds * K.b).add(V(0, -0.08 * ds * K.b, 0)), near, d.clone().multiplyScalar(0.3 * ds * K.s), 0.06 * ds * K.st);
    for (const n of spn) rotWorld(B[n], L, 0.8 * K.b / 3); rotWorld(B.neck_01, L, 0.25 * K.h); rotWorld(B.head, L, 0.3 * K.h - 0.35 * K.b); R.root.updateMatrixWorld(true);
    const by = wpos(B.spine_01).addScaledVector(F, 0.17 * ds).add(V(0, 0.03 * ds, 0));
    for (const x of ['l', 'r']) { const o = x === 'l' ? 1 : -1, up = B['upperarm_' + x], lo = B['lowerarm_' + x], q0 = up.quaternion.clone(), q1 = lo.quaternion.clone(), S = wpos(up); ikArm(B, x, by.clone().addScaledVector(L, o * 0.06 * ds).add(V(0, o * 0.03 * ds, 0)), S.addScaledVector(L, o * 0.45).add(V(0, -0.35, 0))); up.quaternion.slerpQuaternions(q0, up.quaternion.clone(), K.a); lo.quaternion.slerpQuaternions(q1, lo.quaternion.clone(), K.a); }
    R.root.updateMatrixWorld(true); return;
  }
  if (K.part === 'l' || K.part === 'r') {   // 肩膀：那邊肩膀被打到往後轉、手跟著甩開，頭晚一點才跟上
    const c = V(0, 0, 0).crossVectors(wpos(B['upperarm_' + K.part]).sub(wpos(B.spine_03)), d).y, g = c < 0 ? -1 : 1, o = K.part === 'l' ? 1 : -1;
    plantMove(R, d.clone().multiplyScalar(0.1 * ds * K.s).add(V(0, -0.025 * ds * K.s, 0)), K.part, d.clone().multiplyScalar(0.2 * ds * K.s), 0.06 * ds * K.st, g * 0.25 * K.b);
    for (const n of spn) { rotWorld(B[n], UP, g * 0.95 * K.h / 3); rotWorld(B[n], ax, 0.24 * K.b / 3); } rotWorld(B.neck_01, UP, -g * 0.4 * K.h); rotWorld(B.head, UP, -g * 0.3 * K.h);
    rotWorld(B['upperarm_' + K.part], F, o * 0.9 * K.a); rotWorld(B['upperarm_' + K.part], L, 0.6 * K.a); rotWorld(B['upperarm_' + (o > 0 ? 'r' : 'l')], F, -o * 0.25 * K.a); R.root.updateMatrixWorld(true); return;
  }
  if (K.s > 0.004) plantMove(R, d.clone().multiplyScalar(0.15 * ds * K.s).add(V(0, -0.035 * ds * K.s, 0)), d.dot(L) >= 0 ? 'l' : 'r', d.clone().multiplyScalar(0.24 * ds * K.s), 0.07 * ds * K.st);
  for (const n of ['spine_01', 'spine_02', 'spine_03']) { rotWorld(B[n], ax, 0.42 * K.b / 3); rotWorld(B[n], UP, sg * 0.6 * K.b / 3); }
  for (const [n, k] of [['neck_01', 0.4], ['head', 0.6]]) { rotWorld(B[n], UP, sg * 0.95 * K.h * k); rotWorld(B[n], ax, 0.6 * K.h * k); }
  for (const x of ['l', 'r']) { const o = x === 'l' ? 1 : -1; rotWorld(B['upperarm_' + x], F, o * 0.75 * K.a); rotWorld(B['lowerarm_' + x], F, o * 0.3 * K.a); }   // 兩手往外甩開
  R.root.updateMatrixWorld(true);
}
// 接球斜平台、身體微微打開時（av._stg）：手臂平台要留在身體正前方（使用者「手就不要左右伸了」）→ 上背轉回來，兩手中間對準身體中線；骨盆和腳照樣開著
function recvCenter(av, R) {
  const B = R.B, k = Math.min(1, Math.abs(av._stg || 0) * 4) * (R.bumpW || 0); if (k < 0.01 || !B.hand_l || !B.spine_02) return;
  const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(0, 0, 0).crossVectors(V(0, 1, 0), F), g = wpos(av.g);
  let sum = 0; for (let i = 0; i < 2; i++) { const o = wpos(B.spine_02), h = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5), lat = h.clone().sub(g).dot(L), dep = Math.max(0.2, h.sub(o).dot(F));
    const a = Math.max(-0.4 - sum, Math.min(0.4 - sum, -Math.atan2(lat, dep) * (i ? 1 : k))); if (i && k < 1) break; sum += a; rotWorld(B.spine_02, V(0, 1, 0), a); R.root.updateMatrixWorld(true); }
  if (B.neck_01) rotWorld(B.neck_01, V(0, 1, 0), -sum * 0.7); R.root.updateMatrixWorld(true);
}
// 12-26 接球：人去就球。av._rcv＝{ p 會碰到球的那一點, t 再幾秒碰到, on, fp 第一人稱 }（07-net.js realRecvAim）
//   碰球前約 0.3 秒：近的那隻腳踏出去、身體沉下去、上身轉向球，讓球剛好落在前臂中段；碰到之後腿把身體往上送一下，再收腳站回來
//   前臂上下的角度交給 bumpOnBall（只轉手臂，剩一點點）。第一人稱身體少動（鏡頭跟著頭，會晃），多用轉肩。只動畫面
const RCV = { lead: 0.32, back: 0.42, side: 0.45, fore: 0.42, rear: 0.4, down: 0.34, up: 0.09, yaw: 0.5, turn: 1.7, mid: 0.62 };
export const RCV_ON = { v: true };
// 12-26 使用者「為什麼我看不出有四種動作重作」：從背後看手被身體擋住，只剩身體高低和腳看得出來 → 等球先站寬、蹲低，球快到時腿往上站去迎球（碰球點不變），碰完後腳往前跟一小步再回來
//   第一人稱不動（鏡頭、手跟以前一樣）；正在跑、來不及準備、球很高、已經蹲著的，照比例少做。只動畫面
const RCX = { lead: 0.43, dip: 0.21, low: 0.05, wide: 0.86, up: 0.08, fwd: 0.1, step: 0.24, floor: 0.5 };
const u01 = (u) => Math.max(0, Math.min(1, u)), hump = (u) => Math.sin(Math.PI * u01(u));
function recvExtra(S, A, on, base, ds, dt, spd) {   // base＝骨盆現在離地多高。算好的放 S.o：dy 骨盆升降、fw 身體往前、w／z／l＝左右腳各往外、往前、抬高
  const O = S.o || (S.o = { dy: 0, fw: 0, w: [0, 0], z: [0, 0], l: [0, 0] }), a = S.ft === 'l' ? 0 : 1, b = 1 - a, G = { dy: 0, fw: 0, w: [0, 0], z: [0, 0], l: [0, 0] }, e = S.ex || 0;
  if (on && A.t <= 0.005 && !S.hc) { S.hc = true; S.th = 0; S.dc = O.dy; } else if (S.hc) S.th += dt * spd;
  if (on && !S.hc) {
    const t = A.t, p = u01((S.tw - t) / Math.max(0.05, S.tw - 0.07)), d = ease01((S.tw - t) / Math.max(0.05, S.tw - 0.18));
    G.dy = Math.min(0, Math.max(-ds * e * d * (RCX.low + RCX.dip * (1 - ease01((0.16 - t) / 0.16))), RCX.floor * ds - base));
    G.w[a] = e * ease01(p / 0.5); G.l[a] = e * hump(p / 0.5); G.w[b] = e * ease01((p - 0.28) / 0.52); G.l[b] = e * hump((p - 0.28) / 0.52);
  } else if (S.hc && S.th < 0.66) {
    const q = S.th; G.dy = (S.dc || 0) * (1 - ease01(q / 0.12)) + ds * e * RCX.up * ease01(q / 0.14) * (1 - ease01((q - 0.17) / 0.3));
    G.fw = ds * e * RCX.fwd * ease01(q / 0.2) * (1 - ease01((q - 0.26) / 0.36));
    G.w[b] = e * (1 - ease01((q - 0.03) / 0.18)); G.z[b] = ds * e * RCX.step * ease01((q - 0.03) / 0.18) * (1 - ease01((q - 0.44) / 0.2)); G.l[b] = e * (hump((q - 0.03) / 0.18) + hump((q - 0.44) / 0.2));
    G.w[a] = e * (1 - ease01((q - 0.22) / 0.22)); G.l[a] = e * hump((q - 0.22) / 0.22);
  }
  const lim = (x, y, m) => x + Math.max(-m, Math.min(m, y - x)), D = Math.max(dt, 0.008); O.dy = lim(O.dy, G.dy, 2.6 * D); O.fw = lim(O.fw, G.fw, 1.5 * D);   // 中途換一顆球、突然收掉：不會一格跳過去
  for (const i of [0, 1]) { O.w[i] = lim(O.w[i], G.w[i], 9 * D); O.z[i] = lim(O.z[i], G.z[i], 3.5 * D); O.l[i] = lim(O.l[i], G.l[i], 14 * D); }
  O.live = Math.abs(O.dy) > 0.002 || O.fw > 0.002 || O.w[0] > 0.01 || O.w[1] > 0.01 || O.z[a] > 0.005 || O.z[b] > 0.005 || (e > 0 && S.hc && S.th < 0.66); return O;
}
const ease01 = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const rcvTurn = (a) => Math.sign(a) * Math.max(0, Math.abs(a) - RCV.yaw);   // 超過上身能轉的部分＝整個人（連腳）一起轉
// 27-01-01 接球、舉球到一半改撲救：以前身體為了就球挪過去的那一段（最多 45 公分）一格歸零，人先縮回原地才撲出去
//   → 記住最後挪了多少，0.12 秒內慢慢放掉；球快碰到手了就放快一點，不影響撲救對準球
function reachKeep(S, M, a) { (S.lm || (S.lm = V(0, 0, 0))).copy(M); S.la = a; S.lt = 0; S.lk = 1; }
function reachFade(av, R, S, dt) {
  if (!S.lk) return; S.lt += dt; const k = Math.min(S.lk, 1 - ease01(S.lt / 0.12), av._dbT != null ? Math.max(0, av._dbT / 0.06) : 1); S.lk = k > 0.01 ? k : 0; if (!S.lk) return;
  if (S.la) { const UP = V(0, 1, 0), B = R.B; rotWorld(B.pelvis, UP, S.la * 0.45 * k); R.root.updateMatrixWorld(true); for (const n of ['spine_01', 'spine_02', 'spine_03']) rotWorld(B[n], UP, S.la * 0.55 / 3 * k); }
  R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(new THREE.Vector3()).addScaledVector(S.lm, k))); R.root.updateMatrixWorld(true);
}
function recvReach(av, R, dt, ds) {
  const A = av._rcv, B = R.B, S = R.rcv || (R.rcv = { k: 0, on: false, u0: 0, t0: RCV.lead, x: V(0, 0, 0), a: 0, ft: 'l', rel: 1, x0: V(0, 0, 0), a0: 0, ex: 0, tw: RCX.lead, th: 9, hc: false });
  if (!RCV_ON.v || !B.hand_l || !B.spine_01 || av._fa > 0.05) { S.x.set(0, 0, 0); S.a = 0; S.on = false; S.rel = 1; S.by = null; S.cy = 0; S.hc = false; S.ex = 0; S.o = null; if (av._fa > 0.05 && B.spine_01 && !av._fpv) reachFade(av, R, S, dt); else S.lk = 0; return; }
  const g = V(0, 0, 0).setFromMatrixPosition(av.g.matrixWorld), F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(F.z, 0, -F.x), UP = V(0, 1, 0);
  let up = 0, foot = 0, hf = null, X;   // foot 腳抬起來的高度；hf＝碰完那隻腳先踩著，晚一點才收回來
  //   姿勢切換時骨盆會一格被墊高 8～17 公分（貼地那步穿進地板馬上推上來）→ 每秒最多升降 2.2 公尺，超過的分幾格補完；腳照樣踩在原地
  const act = (R.bumpW || 0) > 0.05 && av.body.position.y < 0.05, py = wpos(B.pelvis).y - g.y;
  if (act && S.by != null) { const dj = py - S.by, q = 2.2 * Math.max(dt, 0.008); S.cy = Math.max(-0.2, Math.min(0.2, (S.cy || 0) - (dj - Math.max(-q, Math.min(q, dj))))); }
  S.by = act ? py : null; S.cy = (S.cy || 0) * Math.exp(-9 * dt); if (Math.abs(S.cy) < 0.002) S.cy = 0;
  if (A && A.on && (av._tk === 'bump' || !av._tk)) {
    const pel = wpos(B.pelvis), S0 = wpos(B.upperarm_l).add(wpos(B.upperarm_r)).multiplyScalar(0.5), P = A.p; pel.y += S.cy; S0.y += S.cy;
    const s = (wpos(B.upperarm_l).distanceTo(wpos(B.lowerarm_l)) + RCV.mid * wpos(B.lowerarm_l).distanceTo(wpos(B.hand_l))) * 0.97, r = (av._bballR || 0.118) + BUMP_ARM_R, rho = Math.hypot(s, r);
    const d = P.clone().sub(pel), lat = Math.atan2(d.dot(L), A.fp ? Math.max(0.25, d.dot(F)) : d.dot(F));
    let a = Math.max(-RCV.yaw, Math.min(RCV.yaw, lat * (A.fp ? 1 : 0.6)));   // 轉身：先把胸口帶向球
    if (!A.fp && Math.abs(lat) > 0.85) { const sg = Math.abs(lat) > 1.9 && S.on && S.sg ? S.sg : Math.sign(lat); S.sg = sg; a = sg * Math.min(RCV.turn, RCV.yaw + (sg === Math.sign(lat) ? Math.abs(lat) - 0.85 : Math.PI)); }   // 球落到側後方（從頭上飛過去、擦手變向）：整個人轉過去接
    const F1 = F.clone().applyAxisAngle(UP, a), Sh = S0.clone().sub(pel).applyAxisAngle(UP, a).add(pel), q = P.clone().sub(Sh);
    const y = Math.max(-RCV.down * ds * (A.fp ? 0.6 : 1), Math.min(RCV.up * ds, q.y - rho * Math.max(-0.76, Math.min(-0.2, q.y / rho))));   // 肩膀要沉（升）多少
    const D = q.addScaledVector(F1, -Math.sqrt(Math.max(0.03, rho * rho - (q.y - y) ** 2)));   // 球落在前臂中段時肩膀要在哪（高度補不完就用遠近補）
    const lim = A.fp ? 0.3 : 1, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), e = rcvTurn(a), Fe = F.clone().applyAxisAngle(UP, e), Le = L.clone().applyAxisAngle(UP, e);
    const W = Le.clone().multiplyScalar(cl(D.dot(Le), -RCV.side * lim, RCV.side * lim)).addScaledVector(Fe, cl(D.dot(Fe), -RCV.rear * lim, RCV.fore * lim)), x = W.dot(L), z = W.dot(F), h = Math.hypot(x, z);
    if (!S.on) { S.on = true; S.t0 = Math.max(0.06, Math.min(RCV.lead, A.t)); S.x0.copy(S.x); S.a0 = S.a; S.hit = S.hc = false; S.tw = Math.max(0.06, Math.min(RCX.lead, A.t));
      S.ex = A.fp ? 0 : u01((A.t - 0.12) / 0.16) * u01((1.4 - (P.y - g.y) / ds) / 0.2) * (1 - 0.5 * u01(h / 0.45));   // 來不及準備、球在胸口以上、要跨一大步的少做
      S.ft = Math.abs(x) > 0.08 ? (x > 0 ? 'l' : 'r') : (wpos(B.foot_l).sub(wpos(B.foot_r)).dot(F) * (z >= 0 ? 1 : -1) >= 0 ? 'l' : 'r'); }   // 往哪邊就用哪隻腳跨；正前方用已經在前面的那隻
    const u = Math.max(0, Math.min(1, 1 - A.t / S.t0)), k = ease01(u) * Math.min(1, S.t0 / 0.12 + 0.2);   // 按得很晚：來不及走那麼遠，少動一點，不要一格衝過去
    const goal = V(x, y, z); S.x.copy(S.x0).lerp(goal, k); S.a = S.a0 + (a - S.a0) * k; S.rel = 0;
    foot = Math.sin(Math.PI * Math.min(1, u / 0.85)) * Math.min(1, h / 0.15) * 0.07 * ds; up = -0.04 * ds * Math.sin(Math.PI * u);   // 碰球前先沉一下
    S.rx = S.x.clone(); S.ra = S.a; S.ld = ease01(u / 0.85); X = recvExtra(S, A, true, pel.y - g.y + S.x.y, ds, dt, av._spd ?? 1);
  } else {
    S.on = false; X = recvExtra(S, A, false, 1, ds, dt, av._spd ?? 1); if (!X.live && (S.rel >= 1 || !S.rx) && Math.abs(S.ap || 0) < 0.02 && !S.cy) { S.x.set(0, 0, 0); S.a = S.ap = 0; S.lk = 0; return; }
    if (!S.rx) { S.rx = V(0, 0, 0); S.ra = 0; }
    S.rel = Math.min(1, S.rel + dt * (av._spd ?? 1) / RCV.back); const k = 1 - ease01(S.rel); S.x.copy(S.rx).multiplyScalar(k); S.a = S.ra * k; S.ld = 1;
    foot = Math.sin(Math.PI * S.rel) * Math.min(1, Math.hypot(S.rx.x, S.rx.z) / 0.15) * 0.05 * ds; if (S.hc && S.ex > 0.3) { const v = (S.rel - 0.25) / 0.6; hf = S.rx.clone().multiplyScalar(1 - ease01(v)); foot *= hump(v) / Math.max(0.05, Math.sin(Math.PI * S.rel)); } up = 0.045 * (1 - S.ex) * ds * Math.sin(Math.PI * Math.min(1, S.rel / 0.6));   // 碰到後腿往上送
  }
  { const m = 9 * Math.max(dt, 0.008), p = S.ap || 0; S.a = S.ap = p + Math.max(-m, Math.min(m, S.a - p)); }   // 轉身有上限（每秒約 1.4 圈）：猜的位置變來變去時不會一格甩過去
  const v = R.step && R.step.v ? Math.hypot(R.step.v.x, R.step.v.z) : 0, mv = Math.max(0, Math.min(1, (v - 0.8) / 0.8));   // 正在跑：兩腳本來就在跨，跟著身體一起過去
  const H = L.clone().multiplyScalar(S.x.x).addScaledVector(F, S.x.z), hl = H.length(), M = H.clone().addScaledVector(F, X.fw * (1 - mv)); M.y = S.cy + S.x.y + up * (A && A.fp ? 0.4 : 1) - 0.05 * hl * (1 - mv) + X.dy * (1 - mv);
  if (M.lengthSq() < 1e-6 && Math.abs(S.a) < 1e-3 && !X.live) { S.lk = 0; return; }
  reachKeep(S, M, S.a);
  const ft = ['l', 'r'].map((x) => [wpos(B['foot_' + x]), B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()), wpos(B['calf_' + x])]);
  const e = rcvTurn(S.a), a1 = S.a - e; if (e) { const c = wpos(B.pelvis); for (const f of ft) { f[0].sub(c).applyAxisAngle(UP, e).add(c); f[2].sub(c).applyAxisAngle(UP, e).add(c); f[1].premultiply(new THREE.Quaternion().setFromAxisAngle(UP, e)); } }
  rotWorld(B.pelvis, UP, a1 * 0.45 + e); R.root.updateMatrixWorld(true);
  R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(new THREE.Vector3()).add(M))); R.root.updateMatrixWorld(true);
  for (const n of ['spine_01', 'spine_02', 'spine_03']) rotWorld(B[n], UP, a1 * 0.55 / 3);
  if (B.neck_01) rotWorld(B.neck_01, UP, -a1 * (A && A.fp ? 1 : 0.35));
  const Fe = F.clone().applyAxisAngle(UP, e), Le = L.clone().applyAxisAngle(UP, e), H2 = hf && mv < 1 ? L.clone().multiplyScalar(hf.x).addScaledVector(F, hf.z).lerp(H, mv) : H;
  const wd = Math.max(0, RCX.wide * ds - ft[0][0].clone().sub(ft[1][0]).dot(Le) - 1.15 * Math.abs(H2.dot(Le))) * 0.5 * (1 - mv);   // 兩腳還差多少才夠寬（一邊一半）；已經往旁邊跨出去的不再加
  ['l', 'r'].forEach((x, i) => { const T = ft[i][0], q = ft[i][1], st = x === S.ft, sx = i ? -1 : 1, o = sx * wd * X.w[i], z = X.z[i] * (1 - mv); T.addScaledVector(st ? H2 : H, st ? 1.15 - 0.15 * mv : mv).addScaledVector(Le, o).addScaledVector(Fe, z);
    if (st) q.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, a1 * 0.8)); if (o) q.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, o * 1.2));   // 站寬時腳尖跟著往外開一點
    T.y += Math.max(st ? foot : 0, X.l[i] * Math.min(1, (wd + X.z[i]) / 0.08) * 0.05 * ds * (1 - mv));
    ikLeg(B, x, T, ft[i][2].addScaledVector(st ? H2 : H, st ? 1 : 0.5).addScaledVector(Le, o * 1.3).addScaledVector(Fe, 0.3 + z)); setWorldQ(B['foot_' + x], q); });
  R.root.updateMatrixWorld(true);
}
// 12-26 舉球：人去就球、腿和手一起推。av._snd＝07-net.js realSetAim
//   等球：近的那隻腳踏過去，球在額頭前上方，膝蓋沉下去；兩手在碰球點下方等，不去追球
//   碰到：0.12 秒內手往球飛的方向送、腿伸直，然後把手交還給姿勢（手留在上面）、腳收回來。只動畫面
const SND = { lead: 0.38, side: 0.4, fore: 0.42, rear: 0.34, down: 0.15, up: 0.1, front: 0.2, back: 0.08, reach: 0.74, ext: 0.24, push: 0.12, back2: 0.42 };
export const SND_ON = { v: true };
function setReach(av, R, dt, ds, jy) {
  const A = av._snd, B = R.B, S = R.snd || (R.snd = { on: false, t0: SND.lead, x: V(0, 0, 0), x0: V(0, 0, 0), px: V(0, 0, 0), w: 0, ft: 'l', W: { l: null, r: null } });
  if (!SND_ON.v || !A || !B.hand_l || !R.T.handRest || av._db || (!A.on && A.push < 0 && S.w < 0.01 && S.x.lengthSq() < 1e-5)) { S.on = false; S.w = 0; S.x.set(0, 0, 0); S.W.l = S.W.r = null; if (av._db && !av._fpv) reachFade(av, R, S, dt); else S.lk = 0; S.gw = jy > 0.05 ? 0 : 1; return; }
  const F = V(0, 0, 1).applyQuaternion(av.g.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(), L = V(F.z, 0, -F.x), UP = V(0, 1, 0), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), air = jy > 0.05, lim = A.fp ? 0.3 : 1, P = A.p;
  const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), mid = SL.add(SR).multiplyScalar(0.5), arm = wpos(B.upperarm_l).distanceTo(wpos(B.lowerarm_l)) + wpos(B.lowerarm_l).distanceTo(wpos(B.hand_l)), back = !!av._setBk;
  let foot = 0, wT = 0, push = 0, hop = 0;
  if (A.on) {
    const d = P.clone().sub(mid), x = cl(d.dot(L), -SND.side * lim, SND.side * lim), z = cl(d.dot(F) - (back ? SND.back : SND.front) * ds, -SND.rear * lim, SND.fore * lim), h = Math.hypot(x, z);
    const y = cl(d.y - 0.13 - SND.reach * arm, -SND.down * ds * (1 - Math.min(1, av._lowK || 0)) * (A.fp ? 0.4 : 1), SND.up * ds);
    if (!S.on) { S.on = true; S.t0 = cl(A.t, 0.06, SND.lead); S.x0.copy(S.x); S.ft = Math.abs(x) > 0.08 ? (x > 0 ? 'l' : 'r') : (wpos(B.foot_l).sub(wpos(B.foot_r)).dot(F) * (z >= 0 ? 1 : -1) >= 0 ? 'l' : 'r'); }
    const u = cl(1 - A.t / S.t0, 0, 1), k = ease01(u) * Math.min(1, S.t0 / 0.12 + 0.2); S.x.copy(S.x0).lerp(V(x, y, z), k); S.px.copy(S.x);
    foot = Math.sin(Math.PI * Math.min(1, u / 0.85)) * Math.min(1, h / 0.15) * 0.07 * ds; wT = ease01(u * 1.6);
    S.hop = A.fp || air ? 0 : cl(d.y - 0.13 - 0.88 * arm - SND.up * ds, 0, 0.2 * ds) * Math.sin(Math.PI / 2 * cl(1 - A.t / 0.2, 0, 1)); S.hopP = S.hop; hop = S.hop;   // 墊腳尖、手伸直還差一截（矮個子舉高球）：小跳一下，碰球時在最高點
  } else if (A.push >= 0) {
    const q = A.push, b = 1 - ease01((q - 0.14) / SND.back2); S.on = false; push = ease01(q / SND.push);
    S.x.set(S.px.x * b, (S.px.y + (SND.up * ds * (A.fp ? 0.4 : 1) - S.px.y) * ease01(q / 0.15)) * (1 - ease01((q - 0.2) / 0.3)), S.px.z * b);
    foot = Math.sin(Math.PI * cl((q - 0.14) / SND.back2, 0, 1)) * Math.min(1, Math.hypot(S.px.x, S.px.z) / 0.15) * 0.04 * ds; wT = 1 - ease01((q - 0.15) / 0.22); hop = (S.hopP || 0) * Math.max(0, 1 - (q / 0.2) ** 2);
  } else { S.on = false; S.x.multiplyScalar(Math.max(0, 1 - dt * 8)); }
  S.w += cl(wT - S.w, -dt * 9, dt * 9);
  // 身體和腳
  const v = R.step && R.step.v ? Math.hypot(R.step.v.x, R.step.v.z) : 0, mv = cl((v - 0.8) / 0.8, 0, 1), H = L.clone().multiplyScalar(S.x.x).addScaledVector(F, S.x.z);
  //   27-01-01 跳舉落地：以前空中不挪、腳一碰地剩下的量一格全加上去，人往旁邊瞬移 → 離地、落地都用 0.12 秒慢慢換
  S.gw = cl((S.gw ?? (air ? 0 : 1)) + (air ? -8 : 8) * dt, 0, 1); S.lk = 0;
  if (S.gw > 0 && (S.x.lengthSq() > 1e-6 || hop > 0)) {
    H.multiplyScalar(S.gw); const M = H.clone(); M.y = S.x.y * S.gw + hop - 0.05 * H.length() * (1 - mv); reachKeep(S, M, 0);
    if (air) { R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(new THREE.Vector3()).add(M))); R.root.updateMatrixWorld(true); } else {
    const ft = ['l', 'r'].map((x) => [wpos(B['foot_' + x]), B['foot_' + x].getWorldQuaternion(new THREE.Quaternion()), wpos(B['calf_' + x])]);
    R.root.position.copy(R.root.parent.worldToLocal(R.root.getWorldPosition(new THREE.Vector3()).add(M))); R.root.updateMatrixWorld(true);
    ['l', 'r'].forEach((x, i) => { const T = ft[i][0], st = x === S.ft; T.addScaledVector(H, st ? 1.1 - 0.1 * mv : mv); const tip = Math.max(0, Math.min(SND.up * ds, M.y)); T.y += Math.max(st ? foot : 0, hop) + tip; if (tip > 0.005) ft[i][1].premultiply(new THREE.Quaternion().setFromAxisAngle(L, Math.asin(Math.min(0.7, tip / (0.15 * ds)))));   // 墊腳尖：腳跟抬起來、腳尖留在地上
     
      ikLeg(B, x, T, ft[i][2].addScaledVector(H, st ? 1 : 0.5).addScaledVector(F, 0.35)); setWorldQ(B['foot_' + x], ft[i][1]); });
    R.root.updateMatrixWorld(true); }
  }
  // 手
  const w = S.w * (1 - (av._one ? av._one.w : 0)); if (w < 0.01) { S.W.l = S.W.r = null; return; }
  const hd = wpos(B.head), brow = Math.min(hd.y + 0.14 * ds, P.y - 0.13);
  for (const sd of ['r', 'l']) { const sx = sd === 'l' ? 1 : -1, up = B['upperarm_' + sd], lo = B['lowerarm_' + sd], ha = B['hand_' + sd], s0 = wpos(up);
    const T = P.clone().addScaledVector(L, sx * 0.165).add(V(0, -0.13 + 0.04 * (A.on ? Math.min(1, A.t / 0.2) : 0), 0)); T.y = Math.max(T.y - (R.pwH || 0), brow); T.addScaledVector(A.out, SND.ext * ds * push);
    const c = wpos(ha), p = S.W[sd] || c, st = T.clone().sub(p), m = 8 * Math.max(dt, 0.008); if (st.length() > m) st.setLength(m); T.copy(p).add(st); S.W[sd] = T.clone();   // 手最快每秒 8 公尺，不會一格跳過去
    const q0 = [up.quaternion.clone(), lo.quaternion.clone()]; ikArm(B, sd, T, s0.clone().addScaledVector(L, sx * 0.5).addScaledVector(F, 0.2).addScaledVector(UP, 0.05));
    up.quaternion.slerpQuaternions(q0[0], up.quaternion.clone(), w); lo.quaternion.slerpQuaternions(q0[1], lo.quaternion.clone(), w); up.updateMatrixWorld(true);
    const X = (a, b, c1) => L.clone().multiplyScalar(a).addScaledVector(UP, b).addScaledVector(F, c1);   // 等球：掌心朝中間上面的球、手腕往後折；推出去：手指往上、掌心朝前
    turnHand(R, sd, X(sx * 0.35, 0.85, -0.3).lerp(X(sx * 0.3, 0.9, back ? -0.25 : 0.2), push).normalize(), X(-sx * 0.65, 0.5, 0.35).lerp(X(sx * 0.2, 0.3, back ? 0.3 : 0.85), push).normalize(), w);
    B['hand_' + sd].updateMatrixWorld(true); }
}
function bumpOnBall(av, R, dt) {
  const bb = av._bball, bw = Math.max(R.bumpW || 0, av._db ? Math.min(1, av._dbw || 0) : 0), B = R.B;   // 撲救（diveBump 把手指向球心）也一起修：av._dbw＝撲救平台對球的程度
  //   球碰完往上飛就不再追：手停在碰到那一刻的角度、0.3 秒放開（不然手一直跟著球，看起來像球沿著手臂滾上去）
  //   停住＝手臂在世界裡的方向停在碰球那一格（不是照基本姿勢加同樣角度：碰完基本姿勢會變，以前手會一下子掉下去）
  const hold = () => { R.bbHold = (R.bbHold || 0) + dt * (av._spd ?? 1); const k2 = (R.bbK || 0) * Math.max(0, 1 - R.bbHold / 0.3); if (k2 < 0.01 || !B.upperarm_l || !R.bbDir) { R.bbK = 0; return; }
    const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), ax = SL.clone().sub(SR).normalize(), S0 = SL.add(SR).multiplyScalar(0.5);
    const D = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5).sub(S0), W = R.bbDir.clone(); D.addScaledVector(ax, -D.dot(ax)); W.addScaledVector(ax, -W.dot(ax)); if (D.lengthSq() < 1e-6 || W.lengthSq() < 1e-6) return;
    const phi = Math.atan2(new THREE.Vector3().crossVectors(D, W).dot(ax), D.dot(W)); rotWorld(B.upperarm_l, ax, phi * k2); rotWorld(B.upperarm_r, ax, phi * k2); R.root.updateMatrixWorld(true); };
  //   27-01-01 球從頭上、肩膀旁飛過去（沒碰到）：以前手臂一格掉回原位、球遠了又彈上來 → 跟碰完球一樣停住、0.3 秒放下；R.bbA 記著現在的角度，球再回來從這裡接著轉
  const armAng = (b1, axis) => { const u0 = V(0, 1, 0).addScaledVector(axis, -axis.y).normalize(); return Math.atan2(V(0, 0, 0).crossVectors(u0, b1).dot(axis), u0.dot(b1)); };
  const drop = (axis) => { if (!R.bbK) { R.bbA = null; return; } hold(); if (!R.bbK) { R.bbA = null; return; } const d = wpos(B.hand_l).add(wpos(B.hand_r)).sub(wpos(B.upperarm_l)).sub(wpos(B.upperarm_r)); d.addScaledVector(axis, -d.dot(axis)); R.bbA = d.lengthSq() > 1e-6 ? armAng(d.normalize(), axis) : null; };
  if (!bb || bw < 0.05) { R.bbPrevR = null; R.bbA = null; if (R.bbK) hold(); return; }
  const SL = wpos(B.upperarm_l), SR = wpos(B.upperarm_r), axis = SL.clone().sub(SR).normalize(), S = SL.add(SR).multiplyScalar(0.5);
  const E = wpos(B.lowerarm_l).add(wpos(B.lowerarm_r)).multiplyScalar(0.5), H = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5);
  const b1 = H.clone().sub(S); b1.addScaledVector(axis, -b1.dot(axis)); if (b1.lengthSq() < 1e-6) return; b1.normalize(); const b2 = new THREE.Vector3().crossVectors(axis, b1);
  const to2 = (v) => { const d = v.clone().sub(S); return [d.dot(b1), d.dot(b2)]; }, E2 = to2(E), H2 = to2(H), P2 = to2(bb);
  const r = Math.hypot(P2[0], P2[1]); if (r < 0.05) return;
  const up1 = !av._db && av._rcv && av._rcv.on && P2[0] < 0 && bb.clone().sub(S).dot(V(0, 0, 0).crossVectors(axis, V(0, 1, 0))) > 0.08;   // 手還垂著、球在身體前面偏高（超過手臂上方 90 度）：照樣抬上去接（以前直接放棄，手就一直垂著）
  if (P2[0] < 0 && !up1) { drop(axis); return; }
  R.bbUp = R.bbPrevR != null && bb.y > R.bbPrevR + 0.002 ? (R.bbUp || 0) + 1 : 0; R.bbPrevR = bb.y; const leaving = R.bbUp >= 2;   // 碰到那一格還貼著，往上飛第二格才放   // 墊出去的球是往上飛（來球都是往下掉）
  if (leaving) { if (R.bbK) hold(); return; }
  const k = bw * Math.max(0, Math.min(1, (0.95 - r) / 0.15)); if (k < 0.01) { drop(axis); return; }
  let ux = H2[0] - E2[0], uy = H2[1] - E2[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
  let nx = -uy, ny = ux; if (b1.y * nx + b2.y * ny < 0) { nx = -nx; ny = -ny; }   // 前臂「上面」那一側（朝天花板）
  const d0 = nx * E2[0] + ny * E2[1], c = (d0 + (av._bballR || 0.118) + BUMP_ARM_R) / r; if (Math.abs(c) > 1) { drop(axis); return; }
  const al = Math.atan2(P2[1], P2[0]), be = Math.atan2(ny, nx), ac = Math.acos(c), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const ua = Math.atan2(uy, ux), along = (t) => r * Math.cos(al - ua - t);   // 轉完之後球在手臂方向上的位置（正的＝在手那一側）
  const t1 = wrap(al - be - ac), t2 = wrap(al - be + ac), ok1 = along(t1) > 0, ok2 = along(t2) > 0;
  const th = ok1 && ok2 ? (Math.abs(t1) < Math.abs(t2) ? t1 : t2) : ok1 ? t1 : ok2 ? t2 : null; if (th == null) { drop(axis); return; }   // 只要球在前臂外側那一解（另一解是手臂往身體倒、球貼在手臂前面）
  const am = up1 ? 2.3 : 1.5; let ang = Math.max(-am, Math.min(am, th)) * k;
  if (!av._db) {   // 12-26 手臂不會一格甩過去（最快每秒約 9 公尺）：球突然變向（擦手、攔回來）、碰完球底下的骨架手臂一下子放掉時都會
    const base = armAng(b1, axis), m = 18 * Math.max(dt, 0.008), p = R.bbA == null ? base : R.bbA;
    ang = wrap(Math.max(-m, Math.min(m, wrap(base + ang - p))) + p - base); R.bbA = base + ang; }
  if (Math.abs(ang) < 1e-4) { R.bbK = k; R.bbHold = 0; R.bbDir = H.sub(S); return; }
  const ql = B.upperarm_l.quaternion.clone(), qr = B.upperarm_r.quaternion.clone(), turn = (a) => { B.upperarm_l.quaternion.copy(ql); B.upperarm_r.quaternion.copy(qr); rotWorld(B.upperarm_l, axis, a); rotWorld(B.upperarm_r, axis, a); R.root.updateMatrixWorld(true); };
  turn(ang);
  //   12-16 撲救：球太貼身時讓球貼到前臂上面會把手臂轉進胸口／大腿裡 → 轉到剛好不穿就停（手留在身體前面）
  if (av._db && DIVE_CLEAR.on) { const ds = R.ds || 1, fy = wpos(av.g).y + 0.022; if (armPen(B, ds, fy) > 0.01 * ds) { let lo = 0, hi = 1; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; turn(ang * m); if (armPen(B, ds, fy) > 0.01 * ds) hi = m; else lo = m; } turn(ang * lo); } }
  R.bbK = k; R.bbHold = 0; R.bbDir = wpos(B.hand_l).add(wpos(B.hand_r)).multiplyScalar(0.5).sub(S);
}
// 網子：遊戲擋人只看站的那一點離網多遠（照以前的小公仔設的）；新角色比較高大、跑步前傾手往前擺會伸進網子 →
//   網子上緣以下，身上任何部位離網面不到 6 cm 就把整個人往自己那側挪（只動畫面，判定不變）。setRealObstacles(() => [[x1, z1, x2, z2, 上緣高], …])
let OBST = null;
export function setRealObstacles(fn) { OBST = fn; }
const NET_PTS = [['head', 0.14], ['neck_01', 0.08], ['spine_03', 0.14], ['spine_01', 0.13], ['pelvis', 0.13], ['middle_03_l', 0.02], ['middle_03_r', 0.02], ['hand_l', 0.04], ['hand_r', 0.04], ['lowerarm_l', 0.045], ['lowerarm_r', 0.045], ['upperarm_l', 0.06], ['upperarm_r', 0.06], ['calf_l', 0.07], ['calf_r', 0.07], ['foot_l', 0.06], ['foot_r', 0.06], ['ball_l', 0.05], ['ball_r', 0.05]];
//   12-15 使用者「舉太貼、舉到對面，電腦會穿過網子」：以前照骨盆在網子哪邊決定往哪推——身體往球跨把骨盆帶過網，就被當成對面的人、整個推到對面去。
//   改成照站的那一點（av.g，遊戲判定的位置，不會過網）決定哪邊是自己那側；站的那一點剛好貼在網面上才看上次記住的那側、再不行才看骨盆。
//   driveReal 最後（扣球伸手、撲救、墊球都擺好之後）再推一次：以前推完網子才伸手，又被帶過網
// 27-01-02 攔網、扣球落下時手剛低於網子上緣，整個人一格被推開 5～8 公分（電腦對打一分鐘約 5 次）→ 手在上緣下面 15 公分以內慢慢推，再低就照舊推滿
const NET_RAMP = 0.15;
function netPush(R, g, ds) {
  let segs; try { segs = OBST(); } catch (_) { return; } if (!segs || !segs.length) return;
  const B = R.B, pel = wpos(B.pelvis), gp = g.getWorldPosition(V3N), side = R.netSide || (R.netSide = []);
  for (const [i, [x1, z1, x2, z2, top]] of segs.entries()) {
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    const along = ((pel.x - x1) * dx + (pel.z - z1) * dz) / L; if (along < -0.6 || along > L + 0.6) continue;
    const sp = (pel.x - x1) * nx + (pel.z - z1) * nz; if (Math.abs(sp) > 1.8) continue;
    const spG = (gp.x - x1) * nx + (gp.z - z1) * nz; if (Math.abs(spG) > 0.05) side[i] = Math.sign(spG);
    const sg = side[i] || Math.sign(sp) || 1; let need = 0;
    for (const [n, r] of NET_PTS) { const b = B[n]; if (!b) continue; const p = wpos(b, V2); if (p.y - r * ds > top) continue; const sd = ((p.x - x1) * nx + (p.z - z1) * nz) * sg; need = Math.max(need, (0.06 + r * ds - sd) * Math.min(1, (top - p.y + r * ds) / NET_RAMP)); }
    if (need <= 0) continue;
    const a = g.worldToLocal(pel.clone()), b2 = g.worldToLocal(pel.clone().add(V1.set(nx * sg * need, 0, nz * sg * need)));
    R.root.position.add(b2.sub(a)); R.root.updateMatrixWorld(true);
  }
}
function neckStep(R, dt) {
  const S = R.neck; if (!S || dt <= 0) return;
  const y = wpos(R.B.spine_03).y;
  if (dt > 0.2 || S.py == null) { S.py = y; S.vy = 0; S.a = 0; S.v = 0; return; }
  const vy = (y - S.py) / dt, acc = (vy - S.vy) / dt; S.py = y; S.vy = vy;
  const drive = -Math.max(-30, Math.min(30, acc)) * 0.6;
  for (let t = dt; t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); S.v += (-12 * S.a - 3 * S.v + (Math.abs(acc) > 2 ? drive : 0)) * h; S.a += S.v * h; if (S.a < 0) { S.a = 0; S.v = S.v < 0 ? -S.v * 0.3 : S.v; } if (S.a > 0.9) { S.a = 0.9; S.v = 0; } }
  S.piv.rotation.x = -S.a;
}

// 第一人稱的手在 js/fp-arms.js，要用到這裡的零件
export const ARM_KIT = { wearCut, paintJersey, TPL, BUMP_POSE, boneMap, wpos, setWorldQ, rotWorld, FINGER_BONES, toon, canvasTex, jerseyMats, drawJersey, makeOutline, bodyAcc, patchLit };

// ---------- 給大廳、建角色畫面、遊戲用：做一個人物（看不見的公仔骨架＋新角色跟著它） ----------
// look＝decodeLook() 的結果（有 look.real＝新代碼；舊 t2 代碼照髮型、眼睛款式對應過去）；kitArg＝隊服（'orange'、球隊球衣物件…）
const kitName = (k) => (k === KITS.orange ? 'orange' : k === KITS.blue ? 'blue' : null);   // 橘隊、白隊的預設球衣
export function realLookOf(look, kitArg) {
  const k = kitOf(kitArg) || {};
  const top = k.tee != null ? 1 : k.design ? CUT_TOP[k.design.cut] : look && look.top != null ? look.top : 1;   // 球隊球衣自己帶袖型、限量 T 恤是短袖；其他（基本球衣、比賽隊服）照自己選的袖型
  const tee = k.tee != null ? k.tee : null;
  if (look && look.real) return { ...realRenderLook({ ...look.real, top, num: look.num ?? look.real.num, knee: look.knee != null ? TOY_KNEE_TO_REAL[look.knee] : look.real.knee, eq: look.eq }, k), design: k.design || null, sleeve: k.sleeve, tee, kit: kitName(k) };
  const L = look || {}, f = L.sex === 1, h = L.hair | 0;
  return { sx: f ? 'f' : 'm', skin: TOY_OPTIONS.skin[L.skin] || '#F7D2B4', hairC: TOY_OPTIONS.hairColor[L.hairColor] || '#2A2321', eyeC: '#6B4A30',
    vhead: f ? [0, 1, 2, 3, 4, 5, 7][(L.eyes | 0) % 7] : 0, vhair: f ? ({ 4: 2, 5: 4, 6: 3, 7: 0 })[h] ?? [1, 5, 6, 7][h % 4] : [0, 2, 1, 0][h % 4], no: L.num ?? 10, top, design: k.design || null, sleeve: k.sleeve, tee, kit: kitName(k),
    jersey: k.body || '#F4F4F4', trim: k.trim || '#1F3F8F', num: k.num || '#1F3F8F', shorts: k.shorts || '#1F2A44',
    knee: L.knee !== 2, kneeC: L.knee === 1 ? '#F2F2EE' : '#26262B', sock: 1, sockC: '#F4F4F4', eq: L.eq || {} };
}
// 先把某個外觀要用的頭下載好（自己的頭在載入畫面就準備好，進場不用等）
export function preloadHeadsFor(look, kitArg) {
  const L = realLookOf(look, kitArg);
  return Promise.all(headUrls(L.sx, L).map(loadVroid)).catch(() => {});
}
const hideToy = (av) => av.g.traverse(o => { if (o.isMesh) o.visible = false; });   // 公仔本身藏起來（骨架照常算）
// 排隊做（開賽一次十幾個人）：先藏公仔，輪到時才做新角色；做好之前 av.real 是空的。alive()＝還在場上才做。回傳 Promise（做好了）
export function attachRealSoon(av, look, kitArg, ds, alive, done) {
  if (!realReady()) return Promise.resolve(null);
  hideToy(av);
  return realBreath().then(() => { if (!alive()) return null; const R = attachReal(av, look, kitArg, ds, true, true); if (R && done) done(av); return R; });
}
export function attachReal(av, look, kitArg, ds = 1, prep = false, hidden = false) {
  if (!realReady() && !(solo && TPL[realLookOf(look, kitArg).sx])) return null;
  const t0 = performance.now(), R = makeReal(realLookOf(look, kitArg), prep); globalThis.vbPerfJob?.('人物', performance.now() - t0); if (!R) return null;   /* 12-15 開局卡頓紀錄 */
  if (!hidden) hideToy(av);
  R.ds = ds; av.real = R; R.av = av; av.g.add(R.root); fastTree(av.g);
  return R;
}
// 大廳、建角色畫面的人比例：縮成跟原本公仔差不多高（約 1.35 公尺），原本的鏡頭、名牌位置都不用改
export const PREVIEW_DS = 0.81;   /* 身高修正後人矮了約 11%：0.72 → 0.81，預覽畫面上的大小不變 */
export function makePlayer(look, kitArg, ds = PREVIEW_DS) { const av = makeToyAvatar(look, kitArg); attachReal(av, look, kitArg, ds); return av; }
export function syncReal(av, dt = 0) { if (av && av.real) driveReal(av, dt); }
export const realFontsOf = (av) => (av && av.real && av.real.fonts) || Promise.resolve();   // 球隊球衣的字型畫好了（拍縮圖前要等）
export const realReadyOf = (av) => (av && av.real && av.real.ready) || Promise.resolve();

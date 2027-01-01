// 造型間的小圖：拿角色真的穿戴那一樣拍一張。拍過的存在這台裝置（14 天、上新版就重拍），看得到的才拍，一次拍一張畫面不卡。
//   只把「跟這張小圖有關的」放進鑰匙（例如髮型只看性別、膚色、髮色），換別的部位不會害整頁重拍。
import * as THREE from 'three';
import { preloadAvatars, encodeEquip, lookFromReal, PREVIEW_POSES, applyStaticPose } from './avatar-toy.js';
import { makePlayer, readyShoe, syncReal, realReadyOf, realFontsOf, preloadReal, dropPlayer } from './avatar-real.js';
import { REAL_DEFAULTS, normReal, encodeReal, dyeYaw } from './real-look.js';
import { safeRenderer, idleRenderer, trackUses, warmDraw, drawn, lane } from './gl-safe.js';

// 鏡頭：[相機離目標多遠（右、上、前）, 看的點離目標多遠]；at＝對準哪裡：eye 兩眼中間、hand 右手、finger 右手中指、elbow 右手肘、沒寫＝離地高度（女生自動矮一點）
const CAM = {
  hair: { at: 'eye', p: [0.4, 0.08, 0.72], t: [0.01, 0, -0.05] }, face: { at: 'eye', p: [0.04, 0.02, 0.62], t: [0, 0, 0] }, eyes: { at: 'eye', p: [0, -0.012, 0.27], t: [0, -0.012, 0] }, near: { at: 'eye', p: [0.05, 0, 0.4], t: [0, -0.012, 0] },
  top: { at: 'eye', p: [0.36, 0.1, 0.72], t: [0, 0.045, -0.02] }, deco: { at: 'eye', p: [0.42, 0.24, 0.84], t: [0.03, 0.09, -0.04] }, neck: { at: 'eye', p: [0.12, -0.08, 0.6], t: [0, -0.18, 0] },
  torso: { p: [0.25, 1.0, 1.35], t: [0, 0.96, 0] }, torsoBack: { p: [-0.25, 1.05, -1.7], t: [0, 0.98, 0] },
  sleeve: { at: 'elbow', p: [-0.75, 0.1, 0.85], t: [0, 0.02, 0] }, elbow: { at: 'elbow', p: [-0.4, 0.05, 0.5], t: [0, 0, 0] }, wrist: { at: 'hand', p: [-0.3, 0.06, 0.38], t: [0, 0.02, 0] }, tape: { at: 'finger', p: [-0.27, 0.04, 0.22], t: [0, -0.02, 0] },
  knee: { p: [0.3, 0.45, 1.0], t: [0, 0.37, 0] }, sock: { p: [0.4, 0.28, 0.95], t: [0, 0.18, 0] }, ankle: { p: [0.35, 0.2, 0.8], t: [0, 0.12, 0] }, shoe: { p: [0.5, 0.28, 0.66], t: [0.01, 0.055, 0.04] },
};
const VER = 'v15|' + (typeof window === 'undefined' ? '' : window.PLAYONE_VER || '');   // 上新版就重拍（人物模型可能改了）
const BG = '#2C3753', CACHE = new Map();
// 要拍什麼 → { at, look（完整外觀）, eq, kit, bald }；L＝現在的樣子，其他用預設的
export function spec(at, L, more = {}, eq = {}, kit = 'orange', bald = false) {
  const base = normReal({ ...REAL_DEFAULTS[L.sex], sex: L.sex, skin: L.skin, knee: 0, sock: 1, top: 1, num: L.num, ...more });
  return { at, look: base, eq, kit, bald };
}
// 染髮：轉到看得出染在哪的角度拍
export const specDye = (L, more) => ({ ...spec('hair', L, more), yaw: dyeYaw(L.sex, more.hair, more.dye) });
export const specFull = (L, eq, kit) => ({ at: 'set', look: L, eq, kit, bald: false });
const keyOf = (s) => VER + JSON.stringify([s.at, encodeReal(s.look), encodeEquip(s.eq) || '', s.kit, s.bald ? 1 : 0, s.bg || '', s.yaw ?? '']);
export const shotUrl = (s) => (s && CACHE.get(keyOf(s))) || '';

let db = null, diskP = null;
const DB = () => db ||= new Promise((res) => { try { const r = indexedDB.open('po-shots', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); } });
export const diskLoad = () => diskP ||= DB().then((d) => d && new Promise((res) => {
  try {
    const tx = d.transaction('s', 'readwrite'), rq = tx.objectStore('s').openCursor(), now = Date.now();
    rq.onsuccess = () => { const c = rq.result; if (!c) return; const v = c.value; if (!v || now - v.t > 14 * 864e5 || !String(c.key).startsWith(VER)) c.delete(); else if (!CACHE.has(c.key)) CACHE.set(c.key, v.u); c.continue(); };
    tx.oncomplete = tx.onerror = tx.onabort = () => res();
  } catch { res(); }
})).catch(() => {});
const diskSave = (key, u) => DB().then((d) => { try { d?.transaction('s', 'readwrite').objectStore('s').put({ u, t: Date.now() }, key); } catch { /* 存不下就下次再拍 */ } });

export function lights(scene) {   // 跟建角色畫面一樣的柔和燈
  scene.add(new THREE.HemisphereLight('#FFF6EA', '#A98458', 1.5));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.3); sun.position.set(2.5, 6, 4); scene.add(sun);
  const fill = new THREE.DirectionalLight('#FFE6CC', 0.8); fill.position.set(-3, 2, 3); scene.add(fill);
}
export function eyeAt(av) {   // 兩眼中間（男女、臉型高矮不同都對得準）
  const c = new THREE.Vector3(), v = new THREE.Vector3(); let n = 0; av.g.updateMatrixWorld(true);
  av.g.traverse((o) => { if (o.userData.kind === 'iris') { o.geometry.computeBoundingBox(); c.add(o.geometry.boundingBox.getCenter(v).applyMatrix4(o.matrixWorld)); n++; } });
  return n ? c.multiplyScalar(1 / n) : c.set(0, 1.33, 0.08);
}
function aim(av, at) {
  if (at === 'eye') { const c = eyeAt(av); c.z = Math.min(c.z, 0.08); return c; }
  av.g.updateMatrixWorld(true); const b = av.real?.B?.[{ hand: 'hand_r', finger: 'middle_01_r' }[at] || 'lowerarm_r']; return b ? b.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-0.27, 0.8, 0);
}
// 用到才開 3D、畫完 8 秒就收掉（js/gl-safe.js）
const R = idleRenderer(() => { const r = safeRenderer(THREE, { antialias: true, preserveDrawingBuffer: true }); r.setSize(200, 200); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; r._note = trackUses(THREE, r); return r; });
export const shoot = (s) => { const u = shotUrl(s); return u ? Promise.resolve(u) : R.use((getR) => draw(s, getR)); };
async function draw(s, getR) {
  const key = keyOf(s); if (CACHE.has(key)) return CACHE.get(key);
  await Promise.all([preloadAvatars(s.look.sex), preloadReal(s.look.sex)]).catch(() => {});
  const look = lookFromReal(s.look, s.eq); await readyShoe(look, s.kit);
  const r = getR(), scene = new THREE.Scene(); scene.background = new THREE.Color(s.bg || BG); lights(scene);
  const av = makePlayer(look, s.kit); applyStaticPose(av, PREVIEW_POSES.idle, s.look.hand); scene.add(av.g); syncReal(av); await realReadyOf(av); await realFontsOf(av); syncReal(av);
  if (s.bald) av.g.traverse((o) => { if (o.userData.hair) o.visible = false; });
  const c = CAM[s.at] || CAM.torso, o = c.at ? aim(av, c.at) : new THREE.Vector3(), k = c.at || !s.look.sex ? 1 : 0.94;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.02, 20); cam.position.set(o.x + c.p[0], o.y + c.p[1] * k, o.z + c.p[2]); cam.lookAt(o.x + c.t[0], o.y + c.t[1] * k, o.z + c.t[2]);
  if (s.yaw != null) { const z = o.z - 0.05; cam.position.set(o.x + Math.sin(s.yaw) * 0.82, o.y + 0.08, z + Math.cos(s.yaw) * 0.82); cam.lookAt(o.x, o.y, z); }
  // 12-29 先在背景準備好再畫、等顯示卡畫好再讀圖：以前一張停 0.3～0.4 秒、第一張停 2 秒多。大家共用一張畫布，中間會讓畫面動，所以一張一張輪
  const url = await lane(async () => { await warmDraw(r, scene, cam); r.render(scene, cam); await drawn(r); const u = r.domElement.toDataURL('image/webp', 0.86); return u.startsWith('data:image/webp') ? u : r.domElement.toDataURL('image/jpeg', 0.88); });
  r._note(av.g); dropPlayer(av);
  CACHE.set(key, url); diskSave(key, url); return url;
}

// 一排卡片：捲到看得到才拍。換分頁時 stop()，還沒拍的就不拍了
export function lazyShots(root, find) {
  let q = [], busy = false, dead = false;
  const run = async () => {
    if (busy) return; busy = true;
    while (q.length && !dead) {
      const el = q.shift(), s = el.isConnected && find(el); if (!s) continue;
      try { const u = await shoot(s), im = el.querySelector('img'); if (im && !dead) { im.src = u; im.hidden = false; } } catch (e) { console.warn('[造型間] 小圖拍不出來', e); }
      await new Promise((r) => setTimeout(r, 0));
    }
    busy = false;
  };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); q.push(e.target); } else q = q.filter((x) => x !== e.target); run(); }, { root, rootMargin: '40px' });
  for (const el of root.querySelectorAll('[data-shot]')) io.observe(el);
  return () => { dead = true; q = []; io.disconnect(); };
}

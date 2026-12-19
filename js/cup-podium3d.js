// 12-20 使用者「想要真的放他們的角色的頒獎台 然後後面就算比賽時間已過了再點進這個比賽也還是能看到這個畫面」
//   3D 頒獎台：三層台子（亞軍左、冠軍中間最高、季軍右；準決賽輸的兩隊各一座矮台），每隊的人用自己的角色站上去
//   （真人＝帳號外觀 appearance；假人＝照名字固定一張電腦臉），穿那隊的顏色；冠軍兩手舉高。
//   只拍一張圖（不一直畫）：用到才開畫布、畫完 8 秒釋放（js/gl-safe.js idleRenderer），同一場畫過的圖記起來，再點進來直接顯示。
//   大廳（js/cup.js 結束的盃賽）和比賽頁（決賽打完，js/cup-podium.js showPodium）共用。
import * as THREE from 'three';
import { decodeLook } from './avatar-toy.js';
import { makePlayer, syncReal, realReadyOf, realFontsOf, preloadReal, disposeReal } from './avatar-real.js';
import { aiLook } from './appearance.js';
import { AVP } from './emote-keys.js';
import { safeRenderer, idleRenderer } from './gl-safe.js';
import { tc, L } from './cup-podium.js';

const R = idleRenderer(() => { const r = safeRenderer(THREE, { antialias: true, preserveDrawingBuffer: true, alpha: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; return r; });
const CACHE = new Map();   // key → 圖（dataURL）
const MAX = { 1: 6, 2: 6, 3: 3 };   // 每座台子最多站幾個人（手機顯示記憶體：最多 18 個角色）
// 台子：[中心 x, 高, 寬]（公尺）；季軍兩隊時右邊放兩座窄台
const STEP = { 1: [0, 0.9, 2.5], 2: [-2.75, 0.6, 2.3], 3: [2.75, 0.38, 2.3] };
const STEP_COLOR = { 1: ['#F4C04A', '#B7860F'], 2: ['#D9DEE6', '#8C97A8'], 3: ['#D99A62', '#8E5428'] };
const PLACE = { 1: '冠軍', 2: '亞軍', 3: '季軍' };

// 站著不動的姿勢（跟大廳 js/lobby-court.js emoteDrive 同一套關節）：冠軍兩手舉高成 V，其他人自然站
const CHEER = { ...AVP.idle, sh: [[-2.85, 0.42], [-2.85, 0.42]], el: [0.12, 0.12] };
function pose(av, P) {
  if (!av?.rig) return;
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1;
    av.arms[i].rotation.set(P.sh[i][0], 0, sx * P.sh[i][1]); av.elbows[i].rotation.x = -P.el[i];
    av.legs[i].rotation.set(-P.hip[i], 0, 0); av.knees[i].rotation.x = P.kn[i];
    if (av.feet) av.feet[i].rotation.set(-(P.kn[i] - P.hip[i]) * 0.9, 0, 0);
  }
  av.root.rotation.set(0, 0, 0); av.spine.rotation.set(P.sp || 0, 0, 0); av.head.rotation.set(-0.08, 0, 0);
  const ext = (i) => (av.L1 || 0.44) * Math.cos(P.hip[i]) + (av.L2 || 0.46) * Math.cos(P.hip[i] - P.kn[i]);
  av.root.position.set(0, -Math.max(0, (av.hipH || 0.9) - Math.max(ext(0), ext(1))), 0);
}

// 台子正面：名次＋隊伍代號（畫在貼圖上）
function faceTex(p, t) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const [hi, lo] = STEP_COLOR[p], gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  g.fillStyle = tc(t); g.fillRect(0, 0, 512, 22);
  g.textAlign = 'center'; g.fillStyle = p === 3 ? '#FFF4DF' : '#101723';
  g.font = '900 120px system-ui, "Noto Sans TC", sans-serif'; g.fillText(String(p), 256, 150);
  g.font = '900 54px system-ui, "Noto Sans TC", sans-serif'; g.fillText(`${PLACE[p]}・${L(t)} 隊`, 256, 222);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
function stepMesh(p, t, x, h, w) {
  const side = new THREE.MeshStandardMaterial({ color: STEP_COLOR[p][1], roughness: 0.6 }), top = new THREE.MeshStandardMaterial({ color: STEP_COLOR[p][0], roughness: 0.5 });
  const front = new THREE.MeshStandardMaterial({ map: faceTex(p, t), roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.3), [side, side, top, side, front, side]);   // +x −x +y −y +z（正面） −z
  m.position.set(x, h / 2, 0); return m;
}

// pod：[{ p, t }]；members：隊伍代號 → [{ name, look?, fake? }]（真人在前）
export function shotKey(pod, members) { return JSON.stringify(pod.map((x) => [x.p, x.t, (members.get(x.t) || []).slice(0, MAX[x.p]).map((m) => [m.name, m.look || ''])])); }
export function podiumShot(pod, members, W = 1200, H = 620) {
  const key = shotKey(pod, members) + W;
  if (CACHE.has(key)) return Promise.resolve(CACHE.get(key));
  const job = R.use((getR) => draw(pod, members, W, H, getR)).then((url) => { CACHE.set(key, url); return url; }, (e) => { CACHE.delete(key); throw e; });
  CACHE.set(key, job); return job;
}
async function draw(pod, members, W, H, getR) {
  await preloadReal();
  const r = getR(); r.setSize(W, H, false); r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#FFF6EA', '#5A4A38', 1.4));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.4); sun.position.set(2, 7, 6); scene.add(sun);
  const fill = new THREE.DirectionalLight('#BFD4FF', 0.7); fill.position.set(-4, 3, 4); scene.add(fill);
  const thirds = pod.filter((x) => x.p === 3), avs = [];
  for (const x of pod) {
    let [cx, h, w] = STEP[x.p];
    if (x.p === 3 && thirds.length > 1) { const k = thirds.indexOf(x); w = 1.5; cx = 2.15 + k * 1.6; }
    scene.add(stepMesh(x.p, x.t, cx, h, w));
    if ((members.get(x.t) || []).length > 3) { const riser = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, 0.55), new THREE.MeshStandardMaterial({ color: STEP_COLOR[x.p][1], roughness: 0.6 })); riser.position.set(cx, h + 0.13, -0.38); scene.add(riser); }   // 後排站高一階，頭從前排中間露出來
    const ms = (members.get(x.t) || []).slice(0, x.p === 3 && thirds.length > 1 ? 3 : MAX[x.p]);
    const kit = { name: 'cup' + x.t, body: tc(x.t), trim: '#101723', num: '#FFF4DF' };
    const front = Math.min(3, ms.length), back = ms.length - front;
    ms.forEach((m, i) => {
      const row = i < front ? 0 : 1, n = row ? back : front, k = row ? i - front : i, gap = Math.min(0.62, (w - 0.3) / Math.max(1, n));
      const av = makePlayer(decodeLook(m.look || aiLook('cup:' + m.name)), kit);
      av.g.position.set(cx + (k - (n - 1) / 2) * gap + (row ? gap * 0.18 : 0), h + (row ? 0.26 : 0), row ? -0.38 : 0.28);
      av.g.rotation.y = -cx * 0.04;
      pose(av, x.p === 1 ? CHEER : AVP.idle);
      scene.add(av.g); avs.push(av);
    });
  }
  for (const av of avs) syncReal(av);
  await Promise.all(avs.map((av) => realReadyOf(av))); await Promise.all(avs.map((av) => realFontsOf(av).catch(() => {})));
  for (const av of avs) { syncReal(av); syncReal(av); }
  const minX = pod.some((x) => x.p === 2) ? STEP[2][0] - STEP[2][2] / 2 : -1.3, maxX = thirds.length > 1 ? 2.15 + 1.6 + 0.75 : thirds.length ? STEP[3][0] + STEP[3][2] / 2 : 1.3, mid = (minX + maxX) / 2;
  const t12 = Math.tan(THREE.MathUtils.degToRad(12)), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 60);
  const dist = Math.max((maxX - minX + 0.3) / 2 / (t12 * W / H), 1.8 / t12) + 1.2;   // 左右放得下、上下放得下冠軍舉高的手（台高 0.9＋後排 0.26＋舉手約 2.2 公尺）
  cam.position.set(mid, 2.2, dist); cam.lookAt(mid, 1.6, 0);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  for (const av of avs) disposeReal(av.real);
  scene.traverse((o) => { if (o.isMesh && o.geometry?.type === 'BoxGeometry') { o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); }); } });
  return url;
}

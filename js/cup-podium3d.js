// 12-20 使用者「想要真的放他們的角色的頒獎台 然後後面就算比賽時間已過了再點進這個比賽也還是能看到這個畫面」
//   12-20 使用者「新的頒獎台介面還沒美化過 頒獎台也不好看」→ 第二版：圓角金屬台子（金／銀／銅，有反光）、深色圓形舞台、
//   上方打光＋背光（人有輪廓）、真的影子、冠軍頭上一道光、主辦選的寫實獎盃放在冠軍台前面、空中停著彩帶。
//   三層台子：亞軍左、冠軍中間最高、季軍右（準決賽輸的兩隊各一座矮台），每隊報到的人用自己的角色站上去
//   （真人＝帳號外觀 appearance；假人＝照名字固定一張電腦臉），穿那隊的顏色；冠軍兩手舉高。
//   只拍一張圖（不一直畫）：用到才開畫布、畫完 8 秒釋放（js/gl-safe.js idleRenderer），同一場畫過的圖記起來，再點進來直接顯示。
//   大廳（js/cup.js 結束的盃賽）和比賽頁（決賽打完，js/cup-podium.js showPodium）共用。
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decodeLook } from './avatar-toy.js';
import { makePlayer, syncReal, realReadyOf, realFontsOf, preloadReal, disposeReal } from './avatar-real.js';
import { aiLook } from './appearance.js';
import { AVP } from './emote-keys.js';
import { safeRenderer, idleRenderer } from './gl-safe.js';
import { tc, L } from './cup-podium.js';

const R = idleRenderer(() => {
  const r = safeRenderer(THREE, { antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.1;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; return r;
});
const CACHE = new Map();   // key → 圖（dataURL）
const MAX = { 1: 6, 2: 6, 3: 3 };   // 每座台子最多站幾個人（手機顯示記憶體：最多 18 個角色）
// 台子：[中心 x, 高, 寬]（公尺）；季軍兩隊時右邊放兩座窄台
const STEP = { 1: [0, 0.9, 2.5], 2: [-2.75, 0.6, 2.3], 3: [2.75, 0.38, 2.3] };
const METAL = { 1: ['#E9B53C', 0.75, 0.28], 2: ['#C9D0DA', 0.75, 0.3], 3: ['#C47A44', 0.7, 0.34] };   // 顏色、金屬感、粗糙
const PLACE = { 1: '冠軍', 2: '亞軍', 3: '季軍' };
const TROPHY = { cup: 'assets/img/cup/trophy-cup.webp', ball: 'assets/img/cup/trophy-ball.webp' };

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

const canvasTex = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const FONT = 'system-ui, "Noto Sans TC", "Microsoft JhengHei", sans-serif';
// 台子正面的牌子：大數字＋「冠軍・D 隊」，上緣一條隊伍顏色
function plateTex(p, t, tn) {   // t＜0：還沒頒到（一隊一隊頒）→ 只寫名次、不寫隊名；tn：隊名（12-22 球隊賽）
  return canvasTex(512, 300, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(10,16,30,.82)'; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 26); g.fill();
    g.fillStyle = t < 0 ? '#5B6780' : tc(t); g.beginPath(); g.roundRect(8, 8, w - 16, 20, [26, 26, 0, 0]); g.fill();
    g.textAlign = 'center'; g.fillStyle = METAL[p][0];
    g.font = `900 150px ${FONT}`; g.fillText(String(p), w / 2, 180);
    g.fillStyle = '#FFF4DF'; g.font = `900 52px ${FONT}`; const nm = typeof tn === 'string' && tn.trim() ? tn.trim().slice(0, 12) : `${L(t)} 隊`; if (nm.length > 7) g.font = `900 ${Math.max(30, Math.round(52 * 7 / nm.length))}px ${FONT}`;   /* 長隊名字縮小 */
    const place = globalThis.VBI18n?.t(PLACE[p]) || PLACE[p]; g.fillText(t < 0 ? place : `${place}・${nm}`, w / 2, 258, w - 40);
  });
}
// 圓角方塊（台子）：用擠出的圓角長方形，邊緣有倒角會反光
function stepMesh(p, x, h, w) {
  const d = 1.3, r = 0.08, sh = new THREE.Shape(), x0 = -w / 2 + r, z0 = -d / 2 + r, x1 = w / 2 - r, z1 = d / 2 - r;
  sh.moveTo(x0, z0 - r); sh.lineTo(x1, z0 - r); sh.quadraticCurveTo(x1 + r, z0 - r, x1 + r, z0); sh.lineTo(x1 + r, z1); sh.quadraticCurveTo(x1 + r, z1 + r, x1, z1 + r);
  sh.lineTo(x0, z1 + r); sh.quadraticCurveTo(x0 - r, z1 + r, x0 - r, z1); sh.lineTo(x0 - r, z0); sh.quadraticCurveTo(x0 - r, z0 - r, x0, z0 - r);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: h - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: 6 });
  geo.rotateX(Math.PI / 2); geo.translate(0, h - 0.03, 0);   // 擠出方向朝下，頂面在 h
  const [col, metal, rough] = METAL[p];
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, metalness: metal, roughness: rough }));
  m.position.x = x; m.castShadow = true; m.receiveShadow = true; return m;
}

// pod：[{ p, t }]；members：隊伍代號 → [{ name, look?, fake? }]（真人在前）；opts：{ trophy: 'cup'|'ball', show: [已經頒到的名次]（沒給＝全部） }
//   12-21 使用者「頒獎我覺得要一隊一隊頒」：show 沒輪到的台子是空的、牌子只寫名次；鏡頭、台子位置每一張都一樣，換圖時人像是走上台
export function shotKey(pod, members, opts = {}) { return JSON.stringify([opts.trophy || 'cup', opts.show ? opts.show.join('') : '', pod.map((x) => [x.p, x.t, (members.get(x.t) || []).slice(0, MAX[x.p]).map((m) => [m.name, m.look || ''])])]); }
export function podiumShot(pod, members, W = 1200, H = 620, opts = {}) {
  const key = shotKey(pod, members, opts) + W + 'x' + H;
  if (CACHE.has(key)) return Promise.resolve(CACHE.get(key));
  const job = R.use((getR) => draw(pod, members, W, H, opts, getR)).then((url) => { CACHE.set(key, url); return url; }, (e) => { CACHE.delete(key); throw e; });
  CACHE.set(key, job); return job;
}
async function draw(pod, members, W, H, opts, getR) {
  await preloadReal();
  const r = getR(); r.setSize(W, H, false); r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;   // 金屬台子才有反光
  const disp = [env, pm];
  // 燈：上前方主燈（打影子）、兩側背光（人和台子有亮邊）、冠軍頭上一盞聚光
  scene.add(new THREE.HemisphereLight('#FFF3E0', '#30260F', 0.9));
  const key = new THREE.DirectionalLight('#FFF1DC', 2.6); key.position.set(1.5, 8, 7); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -2, near: 1, far: 20 }); key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.radius = 4;
  scene.add(key);
  for (const sx of [-1, 1]) { const rim = new THREE.DirectionalLight('#9DC2FF', 1.4); rim.position.set(sx * 6, 4, -6); scene.add(rim); }
  const spot = new THREE.SpotLight('#FFE3A3', 14, 12, 0.42, 0.6, 1.4); spot.position.set(0, 7, 1.5); spot.target.position.set(0, 1, 0); scene.add(spot, spot.target);
  // 舞台：深色橢圓台＋金色邊，接影子；大小跟著台子排開的寬度（12-20 使用者截圖：兩隊時圓台比畫面大，被切成方角）
  const thirds0 = pod.filter((x) => x.p === 3), minX = pod.some((x) => x.p === 2) ? STEP[2][0] - STEP[2][2] / 2 : -1.3, maxX = thirds0.length > 1 ? 2.15 + 1.6 + 0.75 : thirds0.length ? STEP[3][0] + STEP[3][2] / 2 : 1.3, mid = (minX + maxX) / 2;
  const rs = (maxX - minX) / 2 + 0.6, zs = 1.55 / rs;   // 前緣在台子前面約 0.9 公尺
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(rs, rs + 0.1, 0.12, 72), new THREE.MeshStandardMaterial({ color: '#03050A', metalness: 0, roughness: 0.95, envMapIntensity: 0.15 }));
  stage.scale.z = zs; stage.position.set(mid, -0.06, 0); stage.receiveShadow = true; scene.add(stage);
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(rs + 0.08, 0.03, 8, 120), new THREE.MeshStandardMaterial({ color: '#FFB81C', emissive: '#FFB81C', emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.3 }));
  rimRing.rotation.x = Math.PI / 2; rimRing.scale.y = zs; rimRing.position.set(mid, 0.005, 0); scene.add(rimRing);
  // 冠軍頭上的光柱（半透明、疊加）
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.5, 5.2, 40, 1, true), new THREE.MeshBasicMaterial({ color: '#FFD98A', transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, 3.5, 0); scene.add(beam);

  const thirds = pod.filter((x) => x.p === 3), avs = [], RISE = 0.42, shown = (p) => !opts.show || opts.show.includes(p);
  for (const x of pod) {
    let [cx, h, w] = STEP[x.p];
    if (x.p === 3 && thirds.length > 1) { const k = thirds.indexOf(x); w = 1.5; cx = 2.15 + k * 1.6; }
    scene.add(stepMesh(x.p, cx, h, w));
    const ph = Math.min(h * 0.8, Math.min(1.5, w * 0.62) * 300 / 512), pw = ph * 512 / 300;   // 牌子放得進台子正面
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: plateTex(x.p, shown(x.p) ? x.t : -1, x.tn), transparent: true, toneMapped: false }));
    plate.position.set(cx, h * 0.5, 0.71); scene.add(plate);   // 台子正面在 0.65＋倒角 0.03，牌子要在前面一點
    const all = shown(x.p) ? members.get(x.t) || [] : [], ms = all.slice(0, x.p === 3 && thirds.length > 1 ? 3 : MAX[x.p]);
    if (ms.length > 3) { const riser = stepMesh(x.p, cx, RISE, w - 0.2); riser.scale.z = 0.42; riser.position.set(cx, h, -0.36); scene.add(riser); }   // 後排站高一階（像拍團體照）
    const kit = { name: 'cup' + x.t, body: tc(x.t), trim: '#101723', num: '#FFF4DF' };
    const front = Math.min(3, ms.length), back = ms.length - front;
    ms.forEach((m, i) => {
      const row = i < front ? 0 : 1, n = row ? back : front, k = row ? i - front : i, gap = Math.min(0.62, (w - 0.3) / Math.max(1, n));
      const av = makePlayer(decodeLook(m.look || aiLook('cup:' + m.name)), kit);
      // 12-20 使用者「有些人的臉都被擋到」：後排站在前排兩人中間的縫（前排往左、後排往右各錯開 1/4 間距），再站高一點
      const fg = front > 1 && back ? gap * 0.25 : 0;
      av.g.position.set(cx + (k - (n - 1) / 2) * gap + (row ? fg : -fg), h + (row ? RISE : 0), row ? -0.36 : 0.22);
      av.g.rotation.y = -cx * 0.05;
      pose(av, x.p === 1 ? CHEER : AVP.idle);
      scene.add(av.g); avs.push(av);
    });
  }
  // 獎盃：主辦選的寫實獎盃（照片去背），立在冠軍台前緣
  try {
    const tex = await new THREE.TextureLoader().loadAsync(TROPHY[opts.trophy === 'ball' ? 'ball' : 'cup']); tex.colorSpace = THREE.SRGBColorSpace; disp.push(tex);
    const th = 1.15, tw = th * (tex.image.width / tex.image.height || 0.7);
    const tro = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, toneMapped: false }));
    tro.position.set(0, STEP[1][1] + th / 2 - 0.02, 0.55); scene.add(tro);
  } catch (e) { /* 沒有獎盃圖就不放 */ }
  // 空中停著的彩帶（固定亂數：同一場每次都一樣）
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.12), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 160);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color();
  const CC = ['#FFB81C', '#FFF4DF', '#D8583A', '#22A99A', '#4F9FDB', '#F2545B'];
  for (let i = 0; i < 160; i++) {
    P.set((rnd() - 0.5) * 11, 0.6 + rnd() * 3.6, -1.2 + rnd() * 3.2); Q.setFromEuler(E.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3));
    conf.setMatrixAt(i, M.compose(P, Q, S)); conf.setColorAt(i, C.set(CC[i % CC.length]));
  }
  if (shown(1)) scene.add(conf); else { conf.geometry.dispose(); conf.material.dispose(); }   // 彩帶等冠軍上台才有

  for (const av of avs) syncReal(av);
  await Promise.all(avs.map((av) => realReadyOf(av))); await Promise.all(avs.map((av) => realFontsOf(av).catch(() => {})));
  for (const av of avs) { syncReal(av); syncReal(av); av.g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  // 鏡頭：左右剛好放得下、上下放得下冠軍舉高的手，從稍微低一點的地方往上看（台子比較有氣勢）
  const t12 = Math.tan(THREE.MathUtils.degToRad(12)), cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 60);
  const dist = Math.max((maxX - minX + 0.5) / 2 / (t12 * W / H), 1.9 / t12) + 1.2;
  cam.position.set(mid, 1.7, dist); cam.lookAt(mid, 1.7, 0);
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  for (const av of avs) disposeReal(av.real);
  scene.traverse((o) => { if (o.isMesh && !avs.some((av) => av.g === o || av.g.getObjectById(o.id))) { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); }); } });
  for (const d of disp) d.dispose();
  return url;
}

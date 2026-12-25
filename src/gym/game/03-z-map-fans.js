// ---------------------------------------------------------------- 沙灘的觀眾（2026-12-15 使用者：「在觀賽台上的，還有一點點站在靠海那側沙灘上的人，這邊一點點就好不然會擋到海的風景」）
// 12-22 沙灘、雪地看台整個拆掉（使用者「室外的拿掉」）；以前：使用者「不要，我只想要跟體育館的一樣，觀眾是不會動的」→ 同一張觀眾貼圖（arenaCrowdTex），一排一片、不會動；只有椅子換成沙灘看台的顏色
// 靠海那側 5 個立體的人也不會動，併進沙灘擺設那一件裡；都在 |x| 9 公尺以外：從球場中間、從看台往海看都不會擋到
// 12-22 使用者「把場邊觀眾都做成逼真版的 不要只是紙板而已（然後不要影響效能 不增加負擔）」：
//   看台上換成立體、坐著的人（跟靠海那幾個人同一套做法），不會動（使用者以前說觀眾不要動）
//   省效能的做法：只做 8 種姿勢（男女 × 手放腿上／拍手／一手舉高／兩手舉高），同一種姿勢的人一次畫（InstancedMesh）＝整個看台 8 個畫圖指令；
//   每個人自己的膚色、頭髮、上衣、褲子顏色由顯示卡換（aPart 記這個點是哪一塊），身高、轉向也每個人不一樣；
//   每個人約 400 面：看不到的地方不做（脖子、屁股、眼睛；後排的小腿和鞋子被前一排椅背擋住，只有第一排另外畫一件）
//   以前那張 2048 的觀眾貼圖不用了（省記憶體）；手機的人面數更少（零件段數 5）
const FAN_PARTS = { '#FE0001': 1, '#FE0002': 2, '#FE0003': 3, '#FE0004': 4, '#FE0005': 5 };
function fanCrowdMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 iSkin; attribute vec3 iHair; attribute vec3 iTop; attribute vec3 iLow; attribute vec3 iHat;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n  vColor.rgb = aPart < 0.5 ? vColor.rgb : aPart < 1.5 ? iSkin : aPart < 2.5 ? iHair : aPart < 3.5 ? iTop : aPart < 4.5 ? iLow : iHat;');
  };
  m.customProgramCacheKey = () => 'fanCrowd'; return m;
}
function fanCrowd(spots, seg = MAP_LITE ? 3 : 4, pants = false, winter = false) {   // spots：座位 [x, 地板 y, z, 面向, 第一排]（現在只有大型體育館前 2 排用；12-22 沙灘、雪地看台拆掉了）
  const NV = 8, arms = [0, 0, 0, 0, 0, 5, 3, 4], wt = [0.15, 0.15, 0.14, 0.14, 0.12, 0.15, 0.1, 0.05], r = rnd32(131), seats = Array.from({ length: NV }, () => []), pick = (a) => a[Math.floor(r() * a.length)];
  // 12-22 寫實：衣服顏色收斂一點（深藍、炭灰、酒紅、墨綠、米白、駝色為主，少數亮色），帽子每個人自己的顏色
  const TOP = winter ? ['#2B3550', '#1F2430', '#3B3F46', '#6B2430', '#2E4A3A', '#D9D2C4', '#8A6A4A', '#4A5468', '#B23A3A', '#1E5A8C', '#E8E3D8', '#5E4636', '#C9A24A', '#7A8088'] : ['#C9532F', '#2C9C90', '#DEDBD3', '#B4B9C2', '#2B3550', '#15181F', '#D9AC45', '#6C7688', '#8A3C3C', '#3D5684', '#F7F3EA', '#EE6A4A', '#1FA597', '#E88FA2'];
  const HAT = ['#2B3550', '#8C2F3A', '#D9D2C4', '#3B3F46', '#2E5E4E', '#B5162B', '#C9A24A', '#1F2430', '#6E7E8E', '#E8E3D8'];
  const LOW = winter || pants ? SNOW_LOW : ['#1D2433', '#2A2E38', '#4A5268', '#2B3B5E', '#E9DFC8', '#4C7FA8'];
  for (const [x, y, z, ry, front] of spots) {
    if (r() > 0.86) continue;   // 有些位子空著
    let v = 0; for (let q = r(); v < NV - 1 && (q -= wt[v]) > 0;) v++;   // 七成手放腿上、一成五拍手、一成舉一手、半成舉兩手
    seats[v].push({ m: mapM4(x + (r() - 0.5) * 0.05, y, z, ry + (r() - 0.5) * 0.2, 0, 0, 0.93 + r() * 0.12), c: [pick(FAN_SKIN), pick(FAN_HAIR), pick(TOP), pick(LOW), pick(HAT)], front });
  }
  const mat = fanCrowdMat(), out = [];
  seats.forEach((list, v) => {
    if (!list.length) return;
    const parts = []; fanPerson(parts, new THREE.Matrix4(), { r: rnd32(140 + v * 7), s: 1, sit: true, seg, crowd: true, pants, fem: v % 2 === 1, arm: arms[v], winter, skin: '#FE0001', hair: '#FE0002', top: '#FE0003', low: '#FE0004', hat: '#FE0005', parts: FAN_PARTS });
    const geo = mergeGeometries(parts, false), n = list.length, cols = [0, 1, 2, 3, 4].map(() => new Float32Array(n * 3)), c = new THREE.Color();
    const im = new THREE.InstancedMesh(geo, mat, n);
    list.forEach((p, i) => { im.setMatrixAt(i, p.m); p.c.forEach((h, k) => { c.set(h); cols[k].set([c.r, c.g, c.b], i * 3); }); });
    ['iSkin', 'iHair', 'iTop', 'iLow', 'iHat'].forEach((a, k) => geo.setAttribute(a, new THREE.InstancedBufferAttribute(cols[k], 3)));
    im.castShadow = !MAP_LITE; im.receiveShadow = true; im.raycast = () => {}; im.userData.fans = true; im.computeBoundingSphere(); out.push(im);
  });
  { const front = seats.flat().filter((p) => p.front); if (front.length) {   // 第一排的小腿＋鞋子（大家姿勢一樣，一件畫完）
    const parts = []; fanPerson(parts, new THREE.Matrix4(), { r: rnd32(139), s: 1, sit: true, seg, crowd: true, pants, only: 'shin', winter, skin: '#FE0001', hair: '#FE0002', top: '#FE0003', low: '#FE0004', hat: '#FE0005', parts: FAN_PARTS });
    const geo = mergeGeometries(parts, false), n = front.length, cols = [0, 1, 2, 3, 4].map(() => new Float32Array(n * 3)), c = new THREE.Color(), im = new THREE.InstancedMesh(geo, mat, n);
    front.forEach((p, i) => { im.setMatrixAt(i, p.m); p.c.forEach((h, k) => { c.set(h); cols[k].set([c.r, c.g, c.b], i * 3); }); });
    ['iSkin', 'iHair', 'iTop', 'iLow', 'iHat'].forEach((a, k) => geo.setAttribute(a, new THREE.InstancedBufferAttribute(cols[k], 3)));
    im.castShadow = !MAP_LITE; im.receiveShadow = true; im.raycast = () => {}; im.userData.fans = true; im.computeBoundingSphere(); out.push(im);
  } }
  return out;
}
// 12-26 省效能、樣子不變：不會動的觀眾照原本的位置、顏色直接擺好，合成繞場 12 段（一段一筆畫）→ 沒看到的那幾段不用畫；同一個點只存一次
//   以前 10 筆畫、不管看哪裡 20 萬個三角形整圈都畫
function fanBake(ims, sect = 12) {
  const B = Array.from({ length: sect }, () => ({ p: [], n: [], c: [], i: [] })), m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  for (const im of ims) {
    const A = im.geometry.attributes, key = new Map(), use = [], idx = [], who = [null, A.iSkin, A.iHair, A.iTop, A.iLow, A.iHat];
    for (let k = 0; k < A.position.count; k++) {
      const s = [A.position.getX(k), A.position.getY(k), A.position.getZ(k), A.normal.getX(k), A.normal.getY(k), A.normal.getZ(k)].map((q) => Math.round(q * 1e4)).join() + ',' + (A.aPart ? A.aPart.getX(k) : 0) + ',' + A.color.getX(k) + ',' + A.color.getZ(k);
      let q = key.get(s); if (q === undefined) { key.set(s, q = use.length); use.push(k); } idx.push(q);
    }
    for (let q = 0; q < im.count; q++) {
      im.getMatrixAt(q, m); const b = B[Math.floor((Math.atan2(m.elements[14], m.elements[12]) / Math.PI / 2 + 1) * sect) % sect], at = b.p.length / 3;
      for (const k of use) {
        v.fromBufferAttribute(A.position, k).applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(A.normal, k).transformDirection(m); b.n.push(Math.round(v.x * 127), Math.round(v.y * 127), Math.round(v.z * 127), 0);
        const w = who[A.aPart ? A.aPart.getX(k) : 0]; w ? c.fromBufferAttribute(w, q) : c.fromBufferAttribute(A.color, k); b.c.push(Math.round(c.r * 65535), Math.round(c.g * 65535), Math.round(c.b * 65535), 65535);
      }
      for (const k of idx) b.i.push(at + k);
    }
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 });
  return B.filter((b) => b.i.length).map((b) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.n), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(b.c), 4, true)); g.setIndex(b.i); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, mat); o.raycast = () => {}; o.userData.fans = true; return o;
  });
}
const FAN_SKIN = ['#F0C7A2', '#E3B088', '#CF9A70', '#B37B52', '#8A5A3B'], FAN_HAIR = ['#1B1512', '#2A1D16', '#4A3020', '#7A5230', '#C79A55'];
const SNOW_TOP = ['#C21F2B', '#1E7A46', '#F4F1EC', '#27406F', '#E6B33A', '#3E86C8', '#8C2F3A', '#2E5E4E', '#D9D2C4', '#5A3E2B'], SNOW_LOW = ['#1F2430', '#2B3B5E', '#3B3F46', '#4A3A2E', '#1E2A24'];   // 雪地觀眾：羽絨外套、毛衣；深色長褲
const FAN_TOP = ['#F7F3EA', '#F7F3EA', '#F2B632', '#EE6A4A', '#1FA597', '#3E86C8', '#27406F', '#E88FA2', '#8CC9B4', '#F3D9A6'], FAN_LOW = ['#2B3B5E', '#E9DFC8', '#4C7FA8', '#C9653F', '#3B3F46', '#F4F1EA'];
// 一個人：list＝收零件的地方；m＝放哪裡（原點＝腳底的地面，面向 -z）；o.squat 蹲著、o.s 身高倍數、o.r 亂數
function fanPerson(list, m, o) {
  const r = o.r, pick = (a) => a[Math.floor(r() * a.length)], seg = o.seg || (MAP_LITE ? 5 : 7), up = new THREE.Vector3(0, 1, 0);
  const W = o.winter || o.santa, SANTA = '#C21F2B';   // 雪地（03-z-map-snow.js）：長褲長袖、靴子、手套、毛帽、圍巾；o.santa＝聖誕老公公（紅衣、白鬍子、紅帽子、黑皮帶）
  const skin = o.santa ? '#F0C7A2' : o.skin || pick(FAN_SKIN), hair = o.santa ? '#F4F1EC' : o.hair || pick(FAN_HAIR), top = o.santa ? SANTA : o.top || pick(W ? SNOW_TOP : FAN_TOP), low = o.santa ? SANTA : o.low || pick(W ? SNOW_LOW : FAN_LOW), fem = o.santa ? false : o.fem ?? r() < 0.48, hat = r();
  const leg = W || o.pants ? low : skin, arm = W ? top : skin, boot = o.santa ? '#1C1614' : W ? pick(['#3A2A22', '#1F2430', '#6B4A32', '#E9E4DA']) : null;
  const M = m.clone().multiply(new THREE.Matrix4().makeScale(o.s, o.s, o.s)), hip = o.sit ? 0.47 : o.squat ? 0.34 : 0.9;
  const add = (g, col) => { const q = mapCol(g, col, M); if (o.parts) q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(o.parts[col] || 0), 1)); list.push(q); };   // o.parts：看台觀眾（一種姿勢很多人）哪些顏色之後每個人自己換
  const limb = (a, b, rad) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), g = new THREE.CapsuleGeometry(rad, len, 1, seg); return g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const ball = (x, y, z, a, b, c, w = seg + 2, h = seg) => new THREE.SphereGeometry(1, w, h).scale(a, b, c).translate(x, y, z);
  // 腿：短褲蓋到大腿一半，下面光腳丫或拖鞋
  for (const s of [-1, 1]) {
    const w = 0.02 * r(), h = [s * 0.085, hip - 0.02, 0], k = o.sit ? [s * (0.1 + w), 0.5, -0.42] : o.squat ? [s * 0.17, 0.4, -0.34] : [s * (0.1 + w), 0.47, -0.03 * (s > 0 ? 1 : 0)], f = o.sit ? [s * (0.12 + w), 0.07, -0.47 - (s > 0 ? 0.06 : 0)] : o.squat ? [s * 0.14, 0.07, -0.12] : [s * (0.11 + w * 2), 0.07, 0.02];
    // 看台觀眾（o.crowd）：小腿和鞋子只有第一排看得到（後面幾排被前一排的椅背擋住）→ 另外一件 o.only 'shin' 只給第一排
    if (o.only !== 'shin') add(limb(h, k, W ? 0.07 : 0.062), leg);
    if (!o.crowd || o.only === 'shin') add(limb(k, f, W ? 0.056 : 0.047), leg), add(ball(f[0], f[1] - 0.035, f[2] - 0.05, W ? 0.062 : 0.05, W ? 0.06 : 0.035, W ? 0.125 : 0.115, seg, 4), boot || (r() < 0.6 ? '#F4EFE6' : skin));
    if (W && !o.crowd) add(limb([f[0], f[1] - 0.02, f[2]], [f[0], f[1] + 0.13, f[2]], 0.062), boot);   // 靴筒
    const t = fem && !o.squat ? 0.42 : 0.6; if (!(o.crowd && (W || o.pants || o.only === 'shin'))) add(limb(h, [h[0] + (k[0] - h[0]) * t, h[1] + (k[1] - h[1]) * t, h[2] + (k[2] - h[2]) * t], 0.084), low);
  }
  if (o.only === 'shin') return;
  const lean = o.squat ? -0.2 : 0, cy = hip + 0.43, cz = lean, sh = fem ? 0.165 : 0.195;
  // 身體：上寬下窄，前後扁；肩膀圓圓的
  { const g = new THREE.CylinderGeometry(sh * 0.86, o.santa ? 0.2 : W ? (fem ? 0.14 : 0.16) : fem ? 0.125 : 0.145, 0.42, seg + 2, 1, true); g.scale(1, 1, o.santa ? 0.9 : W ? 0.72 : 0.64); g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, lean / 0.42, 0, 0)); g.translate(0, hip + 0.21, lean / 2); add(g, top); }
  add(ball(0, cy - 0.015, cz, sh, 0.085, 0.105), top); if (!o.crowd) add(ball(0, hip + 0.01, 0, 0.15, 0.09, 0.115), low), add(limb([0, cy + 0.03, cz], [0, cy + 0.13, cz - 0.015], 0.045), skin);   // 看台觀眾：屁股、脖子看不到
  if (o.santa) { add(ball(0, hip + 0.16, cz - 0.04, 0.215, 0.06, 0.19), '#1C1614'); add(new THREE.BoxGeometry(0.09, 0.07, 0.02).translate(0, hip + 0.16, cz - 0.235), '#E6B33A'); add(ball(0, hip + 0.42, cz - 0.17, 0.05, 0.2, 0.03), '#F4F1EC'); }   // 黑皮帶＋金扣、前襟白毛
  else if (W) add(new THREE.TorusGeometry(0.09, 0.04, o.crowd ? 3 : 5, o.crowd ? 8 : seg + 5).rotateX(Math.PI / 2).translate(0, cy + 0.08, cz - 0.01), pick(['#C21F2B', '#1E7A46', '#F4F1EC', '#E6B33A', '#27406F']));   // 圍巾
  // 頭：臉、頭髮（女生多一束長髮）、草帽或鴨舌帽、眼睛
  const hy = cy + 0.245, hz = cz - 0.025;
  add(ball(0, hy, hz, 0.102, 0.126, 0.112), skin);
  { const g = new THREE.SphereGeometry(1, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.116, 0.137, 0.126); g.rotateX(0.5); g.translate(0, hy + 0.012, hz + 0.014); add(g, hair); }
  if (fem) add(ball(0, hy - 0.11, hz + 0.085, 0.085, 0.17, 0.045), hair);
  if (!o.crowd) for (const s of [-1, 1]) add(new THREE.PlaneGeometry(0.02, 0.032).rotateY(Math.PI).translate(s * 0.038, hy - 0.002, hz - 0.112), '#241C1A');
  if (o.santa) {   // 白鬍子、白眉、紅帽子（白毛邊＋往後垂的尖、白毛球）
    add(ball(0, hy - 0.085, hz - 0.06, 0.1, 0.12, 0.07), '#F4F1EC'); add(ball(0, hy - 0.025, hz - 0.1, 0.06, 0.02, 0.025), '#F4F1EC');
    add(new THREE.TorusGeometry(0.112, 0.03, 5, seg + 5).rotateX(Math.PI / 2).translate(0, hy + 0.07, hz), '#F4F1EC');
    const c = new THREE.ConeGeometry(0.11, 0.3, seg + 2); c.translate(0, 0.15, 0); c.rotateX(0.9); add(c.translate(0, hy + 0.08, hz + 0.02), SANTA); add(ball(0, hy + 0.08 + 0.3 * Math.cos(0.9), hz + 0.02 + 0.3 * Math.sin(0.9), 0.04, 0.04, 0.04), '#F4F1EC');
  } else if (W) { if (hat < 0.75) { const c = o.hat || pick(['#C21F2B', '#1E7A46', '#F4F1EC', '#27406F', '#E6B33A']); add(new THREE.SphereGeometry(1, seg + 2, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.122, 0.13, 0.13).translate(0, hy + 0.02, hz + 0.008), c); add(ball(0, hy + 0.16, hz + 0.01, 0.04, 0.04, 0.04), '#F4F1EC'); } }   // 毛帽＋毛球
  else if (hat < 0.2 && !o.pants) { add(new THREE.CylinderGeometry(0.21, 0.22, 0.012, seg + 5).translate(0, hy + 0.07, hz), '#E3C58B'); add(new THREE.CylinderGeometry(0.095, 0.122, 0.1, seg + 3).translate(0, hy + 0.12, hz), '#E3C58B'); }
  else if (hat < 0.4) { const c = pick(['#EE6A4A', '#1FA597', '#F7F3EA', '#27406F']); const g = new THREE.SphereGeometry(1, seg + 2, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.121, 0.115, 0.131); add(g.translate(0, hy + 0.03, hz + 0.008), c); add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, seg + 3).scale(0.95, 1, 0.8).translate(0, hy + 0.045, hz - 0.14), c); }
  // 手：垂著；o.arm 2＝右手遮太陽看球；蹲著的人手伸向前面的沙堡
  for (const s of [-1, 1]) {
    const S = [s * (sh + 0.012), cy - 0.02, cz], q = (a) => [a[0] * s, hip + a[1], cz + a[2]], [E, H] = (o.arm === 4 ? [[0.3, 0.62, -0.05], [0.3, 0.97, -0.1]] : o.arm === 5 ? [[0.25, 0.22, -0.2], [0.045, 0.35, -0.34]] : o.squat || o.sit && !(o.arm === 3 && s > 0) ? [[0.22, 0.2, -0.14], [0.1, 0.06, -0.34]] : o.arm === 2 && s > 0 ? [[0.24, 0.34, -0.2], [0.1, 0.62, -0.28]] : o.arm === 3 && s > 0 ? [[0.36, 0.62, -0.05], [0.42, 0.95, -0.08]] : [[W ? 0.27 : 0.24, 0.18, 0.03], [W ? 0.24 : 0.21, -0.06, -0.06]]).map(q);   // o.arm 3＝右手舉高揮手
    add(limb(S, E, W ? 0.055 : 0.04), arm); add(limb(E, H, W ? 0.048 : 0.034), arm); if (!(o.crowd && W)) add(limb(S, S.map((v, i) => v + (E[i] - v) * 0.55), 0.056), top);
    if (W) add(ball(...H, 0.05, 0.055, 0.05, o.crowd ? 4 : seg + 2, o.crowd ? 3 : seg), o.santa ? '#1C1614' : pick(['#C21F2B', '#1E7A46', '#3A2A22', '#F4F1EC']));   // 手套
  }
}

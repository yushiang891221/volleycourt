// ---------------------------------------------------------------- 沙灘的觀眾（2026-12-15 使用者：「在觀賽台上的，還有一點點站在靠海那側沙灘上的人，這邊一點點就好不然會擋到海的風景」）
// 看台：使用者「不要，我只想要跟體育館的一樣，觀眾是不會動的」→ 同一張觀眾貼圖（arenaCrowdTex），一排一片、不會動；只有椅子換成沙灘看台的顏色
// 靠海那側 5 個立體的人也不會動，併進沙灘擺設那一件裡；都在 |x| 9 公尺以外：從球場中間、從看台往海看都不會擋到
const FAN_SEAT = [['#E0512F', '#F0653F', '#B83E22'], ['#F1EDE3', '#FFFFFF', '#CFC9BC'], ['#149A8C', '#1DB5A5', '#0E776C'], ['#E6B02F', '#F7C644', '#BC8C1C']];
const FAN_W = ARENA_TILE / 19, FAN_N = 39, fanSeat = (row, s) => FAN_SEAT[(row % 2) * 2 + s % 2], fanShift = (s) => (s * 7 + 3) % 19;   // 每排從貼圖不同的座位開始，前後排才不會同一個人
// 第 s 階的椅子（立體椅墊＋椅背，藏在貼圖後面；從旁邊看才不是空的）
function fanSeats(P, s, y, z) {
  for (let i = 0; i < FAN_N; i++) { const c = fanSeat(s % 4, (fanShift(s) + i) % 19), x = (FAN_N / 2 - i - 0.5) * FAN_W; mapBox(P, 0.42, 0.08, 0.34, c[2], x, y + 0.39, z + 0.19); mapBox(P, 0.42, 0.42, 0.04, c[0], x, y + 0.66, z + 0.36); }
}
function mapBuildFans(hd, seat = fanSeat) {
  const p = [], n = [], u = [], idx = [], x1 = FAN_N * FAN_W / 2;
  for (let s = 0; s < 6; s++) {
    const y = s * 0.45 + 0.46, z = hd + 1.2 + s * 0.85, u0 = fanShift(s) / 19, u1 = u0 + FAN_N / 19, v0 = 1 - (s % 4 + 1) / 4 + 0.002, v1 = 1 - (s % 4) / 4 - 0.002, k = s * 4;
    p.push(x1, y, z, -x1, y, z, -x1, y + ARENA_ROWH, z, x1, y + ARENA_ROWH, z); u.push(u0, v0, u1, v0, u1, v1, u0, v1); for (let i = 0; i < 4; i++) n.push(0, 0.8, -0.6);   // 法線朝上一點：太陽在後面也不會整片黑
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: arenaCrowdTex(seat), alphaTest: 0.5, roughness: 0.9, envMapIntensity: 0.6 })); m.castShadow = !MAP_LITE; m.raycast = () => {}; m.userData.fans = true;
  return [m];
}
const FAN_SKIN = ['#F0C7A2', '#E3B088', '#CF9A70', '#B37B52', '#8A5A3B'], FAN_HAIR = ['#1B1512', '#2A1D16', '#4A3020', '#7A5230', '#C79A55'];
const SNOW_TOP = ['#C21F2B', '#1E7A46', '#F4F1EC', '#27406F', '#E6B33A', '#3E86C8', '#8C2F3A', '#2E5E4E', '#D9D2C4', '#5A3E2B'], SNOW_LOW = ['#1F2430', '#2B3B5E', '#3B3F46', '#4A3A2E', '#1E2A24'];   // 雪地觀眾：羽絨外套、毛衣；深色長褲
const FAN_TOP = ['#F7F3EA', '#F7F3EA', '#F2B632', '#EE6A4A', '#1FA597', '#3E86C8', '#27406F', '#E88FA2', '#8CC9B4', '#F3D9A6'], FAN_LOW = ['#2B3B5E', '#E9DFC8', '#4C7FA8', '#C9653F', '#3B3F46', '#F4F1EA'];
// 一個人：list＝收零件的地方；m＝放哪裡（原點＝腳底的地面，面向 -z）；o.squat 蹲著、o.s 身高倍數、o.r 亂數
function fanPerson(list, m, o) {
  const r = o.r, pick = (a) => a[Math.floor(r() * a.length)], seg = MAP_LITE ? 5 : 7, up = new THREE.Vector3(0, 1, 0);
  const W = o.winter || o.santa, SANTA = '#C21F2B';   // 雪地（03-z-map-snow.js）：長褲長袖、靴子、手套、毛帽、圍巾；o.santa＝聖誕老公公（紅衣、白鬍子、紅帽子、黑皮帶）
  const skin = o.santa ? '#F0C7A2' : pick(FAN_SKIN), hair = o.santa ? '#F4F1EC' : pick(FAN_HAIR), top = o.santa ? SANTA : o.top || pick(W ? SNOW_TOP : FAN_TOP), low = o.santa ? SANTA : pick(W ? SNOW_LOW : FAN_LOW), fem = o.santa ? false : o.fem ?? r() < 0.48, hat = r();
  const leg = W ? low : skin, arm = W ? top : skin, boot = o.santa ? '#1C1614' : W ? pick(['#3A2A22', '#1F2430', '#6B4A32', '#E9E4DA']) : null;
  const M = m.clone().multiply(new THREE.Matrix4().makeScale(o.s, o.s, o.s)), hip = o.squat ? 0.34 : 0.9;
  const add = (g, col) => list.push(mapCol(g, col, M));
  const limb = (a, b, rad) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), g = new THREE.CapsuleGeometry(rad, len, 1, seg); return g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const ball = (x, y, z, a, b, c, w = seg + 2, h = seg) => new THREE.SphereGeometry(1, w, h).scale(a, b, c).translate(x, y, z);
  // 腿：短褲蓋到大腿一半，下面光腳丫或拖鞋
  for (const s of [-1, 1]) {
    const w = 0.02 * r(), h = [s * 0.085, hip - 0.02, 0], k = o.squat ? [s * 0.17, 0.4, -0.34] : [s * (0.1 + w), 0.47, -0.03 * (s > 0 ? 1 : 0)], f = o.squat ? [s * 0.14, 0.07, -0.12] : [s * (0.11 + w * 2), 0.07, 0.02];
    add(limb(h, k, W ? 0.07 : 0.062), leg); add(limb(k, f, W ? 0.056 : 0.047), leg); add(ball(f[0], f[1] - 0.035, f[2] - 0.05, W ? 0.062 : 0.05, W ? 0.06 : 0.035, W ? 0.125 : 0.115, seg, 4), boot || (r() < 0.6 ? '#F4EFE6' : skin));
    if (W) add(limb([f[0], f[1] - 0.02, f[2]], [f[0], f[1] + 0.13, f[2]], 0.062), boot);   // 靴筒
    const t = fem && !o.squat ? 0.42 : 0.6; add(limb(h, [h[0] + (k[0] - h[0]) * t, h[1] + (k[1] - h[1]) * t, h[2] + (k[2] - h[2]) * t], 0.084), low);
  }
  const lean = o.squat ? -0.2 : 0, cy = hip + 0.43, cz = lean, sh = fem ? 0.165 : 0.195;
  // 身體：上寬下窄，前後扁；肩膀圓圓的
  { const g = new THREE.CylinderGeometry(sh * 0.86, o.santa ? 0.2 : W ? (fem ? 0.14 : 0.16) : fem ? 0.125 : 0.145, 0.42, seg + 2, 1, true); g.scale(1, 1, o.santa ? 0.9 : W ? 0.72 : 0.64); g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, lean / 0.42, 0, 0)); g.translate(0, hip + 0.21, lean / 2); add(g, top); }
  add(ball(0, cy - 0.015, cz, sh, 0.085, 0.105), top); add(ball(0, hip + 0.01, 0, 0.15, 0.09, 0.115), low);
  add(limb([0, cy + 0.03, cz], [0, cy + 0.13, cz - 0.015], 0.045), skin);
  if (o.santa) { add(ball(0, hip + 0.16, cz - 0.04, 0.215, 0.06, 0.19), '#1C1614'); add(new THREE.BoxGeometry(0.09, 0.07, 0.02).translate(0, hip + 0.16, cz - 0.235), '#E6B33A'); add(ball(0, hip + 0.42, cz - 0.17, 0.05, 0.2, 0.03), '#F4F1EC'); }   // 黑皮帶＋金扣、前襟白毛
  else if (W) add(new THREE.TorusGeometry(0.09, 0.04, 5, seg + 5).rotateX(Math.PI / 2).translate(0, cy + 0.08, cz - 0.01), pick(['#C21F2B', '#1E7A46', '#F4F1EC', '#E6B33A', '#27406F']));   // 圍巾
  // 頭：臉、頭髮（女生多一束長髮）、草帽或鴨舌帽、眼睛
  const hy = cy + 0.245, hz = cz - 0.025;
  add(ball(0, hy, hz, 0.102, 0.126, 0.112), skin);
  { const g = new THREE.SphereGeometry(1, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(0.116, 0.137, 0.126); g.rotateX(0.5); g.translate(0, hy + 0.012, hz + 0.014); add(g, hair); }
  if (fem) add(ball(0, hy - 0.11, hz + 0.085, 0.085, 0.17, 0.045), hair);
  for (const s of [-1, 1]) add(new THREE.PlaneGeometry(0.02, 0.032).rotateY(Math.PI).translate(s * 0.038, hy - 0.002, hz - 0.112), '#241C1A');
  if (o.santa) {   // 白鬍子、白眉、紅帽子（白毛邊＋往後垂的尖、白毛球）
    add(ball(0, hy - 0.085, hz - 0.06, 0.1, 0.12, 0.07), '#F4F1EC'); add(ball(0, hy - 0.025, hz - 0.1, 0.06, 0.02, 0.025), '#F4F1EC');
    add(new THREE.TorusGeometry(0.112, 0.03, 5, seg + 5).rotateX(Math.PI / 2).translate(0, hy + 0.07, hz), '#F4F1EC');
    const c = new THREE.ConeGeometry(0.11, 0.3, seg + 2); c.translate(0, 0.15, 0); c.rotateX(0.9); add(c.translate(0, hy + 0.08, hz + 0.02), SANTA); add(ball(0, hy + 0.08 + 0.3 * Math.cos(0.9), hz + 0.02 + 0.3 * Math.sin(0.9), 0.04, 0.04, 0.04), '#F4F1EC');
  } else if (W) { if (hat < 0.75) { const c = pick(['#C21F2B', '#1E7A46', '#F4F1EC', '#27406F', '#E6B33A']); add(new THREE.SphereGeometry(1, seg + 2, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.122, 0.13, 0.13).translate(0, hy + 0.02, hz + 0.008), c); add(ball(0, hy + 0.16, hz + 0.01, 0.04, 0.04, 0.04), '#F4F1EC'); } }   // 毛帽＋毛球
  else if (hat < 0.2) { add(new THREE.CylinderGeometry(0.21, 0.22, 0.012, seg + 5).translate(0, hy + 0.07, hz), '#E3C58B'); add(new THREE.CylinderGeometry(0.095, 0.122, 0.1, seg + 3).translate(0, hy + 0.12, hz), '#E3C58B'); }
  else if (hat < 0.4) { const c = pick(['#EE6A4A', '#1FA597', '#F7F3EA', '#27406F']); const g = new THREE.SphereGeometry(1, seg + 2, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.121, 0.115, 0.131); add(g.translate(0, hy + 0.03, hz + 0.008), c); add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, seg + 3).scale(0.95, 1, 0.8).translate(0, hy + 0.045, hz - 0.14), c); }
  // 手：垂著；o.arm 2＝右手遮太陽看球；蹲著的人手伸向前面的沙堡
  for (const s of [-1, 1]) {
    const S = [s * (sh + 0.012), cy - 0.02, cz], q = (a) => [a[0] * s, hip + a[1], cz + a[2]], [E, H] = (o.squat ? [[0.22, 0.2, -0.14], [0.1, 0.06, -0.34]] : o.arm === 2 && s > 0 ? [[0.24, 0.34, -0.2], [0.1, 0.62, -0.28]] : o.arm === 3 && s > 0 ? [[0.36, 0.62, -0.05], [0.42, 0.95, -0.08]] : [[W ? 0.27 : 0.24, 0.18, 0.03], [W ? 0.24 : 0.21, -0.06, -0.06]]).map(q);   // o.arm 3＝右手舉高揮手
    add(limb(S, E, W ? 0.055 : 0.04), arm); add(limb(E, H, W ? 0.048 : 0.034), arm); add(limb(S, S.map((v, i) => v + (E[i] - v) * 0.55), 0.056), top);
    if (W) add(ball(...H, 0.05, 0.055, 0.05), o.santa ? '#1C1614' : pick(['#C21F2B', '#1E7A46', '#3A2A22', '#F4F1EC']));   // 手套
  }
}
function fanStand(P) {
  const r = rnd32(215);
  for (const [x, z, o] of [[12.1, -12.9, { s: 1.04, fem: false, arm: 2 }], [12.75, -13.1, { s: 0.96, fem: true, top: '#F7F3EA' }], [-9.2, -12.9, { s: 1.0, fem: true, top: '#F2B632' }], [-11.5, -12.5, { s: 0.66, squat: true, top: '#3E86C8' }], [-14.5, -13.0, { s: 1.03, fem: false }]])
    fanPerson(P, mapM4(x, mapGroundY(x, z) - 0.02, z, o.squat ? Math.atan2(-1, -0.45) : Math.atan2(x * 0.75, z - 1)), { r, ...o });   // 看向場上；小朋友看著沙堡
}

// ---- 道具模式（2026-12-07 使用者）：自訂房間房主選「道具」。每人每局隨機拿 1 個、碰球 5 次再補 1 個（最多拿著 2 個），AI 也會用
//   電腦：R 拿出來（護盾、平底鍋按 R 直接用）、看哪裡丟哪裡、左鍵丟出去、再按 R 收回；手機：點道具鈕拿出來、再點一下丟
//   丟的東西一律從網子上面過去、落在對面場地（2026-12-07 使用者）：拋物線過網時比網子高 IT_CLEAR
//   水球：落地炸開，SPLASH_R 內的人畫面糊一大片水 WET_MS；香蕉：落地留 BANANA_MS，踩到滑倒；護盾：擋掉下一個打到自己的道具；平底鍋：PAN_MS 內攔網變寬
//   每台電腦只判斷「自己」有沒有被打到（AI 由房主判斷），打到了再廣播給大家看特效；訊息 fun-item 伺服器只轉送，不用改伺服器
const IT_KINDS = ['water', 'shield', 'banana', 'pan'], IT_AI_KINDS = ['water', 'shield', 'banana'];
const IT_ICON = { water: '💧', shield: '🛡️', banana: '🍌', pan: '🍳' };
const IT_PAN_K = 1.7;   // 平底鍋放大倍數（12-07 使用者：不夠大）
const IT_MAX = 2, IT_TOUCH = 5, IT_CLEAR = 0.7, BANANA_MS = 20000, PAN_MS = 8000, WET_MS = 3500, SHIELD_MS = 10000, SPLASH_R = 1.6;   /* 12-07 使用者：水球落地炸開，小範圍內的人都噴到 */   /* 12-07 使用者：隊友一直被泡泡包著 → 護盾只撐 10 秒 */
const IT = { have: [], touch: 0, setKey: null, hold: null, shield: 0, pan: 0, wetT: 0, seq: 0, f: -1, t: 0, sig: '', el: null,
  last: new Map(), ai: new Map(), fly: new Map(), bananas: new Map(), shields: new Map(), pans: new Map(), vis: new Map(), fx: [] };
const IT_V = new THREE.Vector3(), IT_V2 = new THREE.Vector3(), IT_V3 = new THREE.Vector3(), IT_V4 = new THREE.Vector3();
const itR2 = (n) => Math.round(n * 100) / 100, itV3 = (v) => [itR2(v.x), itR2(v.y), itR2(v.z)], itOkV = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
function funPanK() { return FUN.mode === 'items' && IT.pan > performance.now() ? 2.2 : 1; }   // 11-volley-control vbBlockTest 的攔網寬度倍數
const itOn = () => FUN.mode === 'items' && VM.on && !!VM.c;
const itMyTeam = () => (VM.on && VM.c ? vmTeamOf(vmMe()) : -1);
const itAiOwner = () => !NET.on || (ROOM ? !!ROOM.isHost : !!VM.host);   // 誰替 AI 拿道具、丟道具、判斷 AI 有沒有被打到
function itSend(d) { d.by = d.by || vmMe(); if (NET.on && NET.tx) NET.tx.publish('fun-item', d); itRecv(d, vmMe()); }
// 某人頭的位置（世界座標）
function itHead(id, out) {
  if (id === vmMe()) return out.set(walk.x, 1.6 + (walk.air ? walk.air.y || 0 : 0), walk.z);
  const a = VM.ai.get(id), p = NET.peers.get(id), g = (a && a.av && a.av.g) || (p && p.av && p.av.g);
  return g ? out.set(g.position.x, g.position.y + 1.6, g.position.z) : null;
}
const itFP = () => Math.hypot(camera.position.x - walk.x, camera.position.z - walk.z) < 0.6;   // 第一人稱（鏡頭在自己頭上）
// ---- 模型
const IT_MAT = {
  water: new THREE.MeshStandardMaterial({ color: '#1666C8', emissive: '#061C3C', roughness: 0.2, transparent: true, opacity: 0.93 }),   /* 12-07 使用者：顏色不夠深 */
  banana: new THREE.MeshStandardMaterial({ color: '#C99A1E', roughness: 0.85, envMapIntensity: 0.4 }), tip: new THREE.MeshStandardMaterial({ color: '#4A2F14', roughness: 0.9 }),   /* 12-07 使用者：太亮不像香蕉 → 偏暗的熟香蕉黃、不反光 */
  pan: new THREE.MeshStandardMaterial({ color: '#26262B', roughness: 0.4, metalness: 0.6 }), handle: new THREE.MeshStandardMaterial({ color: '#7A4A22', roughness: 0.7 }),
  shield: new THREE.MeshBasicMaterial({ color: '#8FF0FF', wireframe: true, transparent: true, opacity: 0.5, depthWrite: false }),   /* 細網格的能量罩（整顆實心的看起來像被水包住） */
  drop: new THREE.MeshBasicMaterial({ color: '#CFEAFF', transparent: true, opacity: 0.9 }),
  aim: new THREE.MeshBasicMaterial({ color: '#FFE14D', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
};
const IT_GEO = { bubble: new THREE.IcosahedronGeometry(0.85, 1), drop: new THREE.SphereGeometry(0.05, 6, 4), ring: new THREE.RingGeometry(0.26, 0.5, 32), splash: new THREE.RingGeometry(SPLASH_R - 0.22, SPLASH_R, 48), disc: new THREE.CircleGeometry(SPLASH_R - 0.22, 48), puddle: new THREE.RingGeometry(0.8, 1, 48) };   /* 遠看貼地很扁：圈要粗 */
function itMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'water') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), IT_MAT.water); b.scale.set(1, 1.12, 1);
    const k = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 8), IT_MAT.water); k.position.y = 0.13; g.add(b, k);
  } else if (kind === 'banana') {
    const A = Math.PI * 0.85, b = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.034, 8, 18, A), IT_MAT.banana); g.add(b);
    for (const a of [0, A]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), IT_MAT.tip); t.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0); g.add(t); }
    g.children.forEach((c) => (c.position.y -= 0.06)); g.scale.setScalar(2.6);   /* 12-07 使用者：還是太小 → 2.6 倍 */
  } else if (kind === 'pan') {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.06, 28), IT_MAT.pan), h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.06), IT_MAT.handle);
    h.position.x = 0.56; g.add(d, h); g.scale.setScalar(IT_PAN_K);   /* 12-07 使用者：不夠大 */
  }
  return g;
}
// ---- 拋物線：起點、終點（世界座標）→ 過網那一點一定比網子高 IT_CLEAR
function itArc(S, T) {
  const [sx] = vmL(S.x, S.z), [tx] = vmL(T.x, T.z), un = Math.abs(sx) / Math.max(0.01, Math.abs(sx) + Math.abs(tx)), q = 4 * un * (1 - un);
  const need = NETS[state.net].h + IT_CLEAR, base = S.y + (T.y - S.y) * un, h = Math.max(0.9, (need - base) / Math.max(0.2, q));
  return { h, dur: 0.6 + Math.hypot(T.x - S.x, T.z - S.z) * 0.045 + h * 0.06 };
}
function itPos(f, u, out) { out.lerpVectors(f.S, f.T, u); out.y = f.S.y + (f.T.y - f.S.y) * u + f.h * 4 * u * (1 - u); return out; }
const itStart = () => new THREE.Vector3(walk.x, 1.95 + (walk.air ? walk.air.y || 0 : 0), walk.z);
// ---- 拿在手上（12-07 使用者：水球怎麼在頭頂、不是拿在手上丟；平底鍋也要拿在手上）
const IT_HA = new THREE.Vector3(), IT_HB = new THREE.Vector3(), IT_M4 = new THREE.Matrix4(), IT_X = new THREE.Vector3(), IT_Y = new THREE.Vector3(), IT_Z = new THREE.Vector3();
function itAv(id) {   // 這個人畫在場上的角色（自己＝第三人稱的人形，第一人稱時沒有）
  if (id === vmMe()) return typeof TP !== 'undefined' && TP.av && TP.av.g.visible ? TP.av : null;
  const a = VM.ai.get(id), p = NET.peers.get(id); return (a && a.av) || (p && p.av) || null;
}
function itHandR(av, out) {   // 右手掌中間（世界座標）：新角色用手骨頭、公仔用手的群組；要在角色擺好姿勢之後算（itTick 在畫面前才跑）
  const B = av.real && av.real.B;
  if (B && B.hand_r && B.middle_01_r) { B.hand_r.getWorldPosition(IT_HA); B.middle_01_r.getWorldPosition(IT_HB); return out.addVectors(IT_HA, IT_HB).multiplyScalar(0.5); }
  if (!av.hands || !av.hands[0]) return null; av.g.updateMatrixWorld(true); return av.hands[0].localToWorld(out.set(0, -0.06, 0));
}
function itFpHand(out, palm = 0) {   // 第一人稱：畫面上右手的手掌（06-interact 的 armR，鏡頭座標）；palm＝往掌心外推多少（東西放在手心上，不穿進手裡）
  if (typeof armR !== 'undefined' && armR.cur && armR.cur.w) { hands.updateMatrixWorld(true); return hands.localToWorld(out.copy(armR.cur.w).addScaledVector(armR.cur.f, 0.05).addScaledVector(armR.cur.n, palm)); }
  return camera.localToWorld(out.set(0.26, -0.24, -0.62));
}
function itFpGrip(out) {   // 第一人稱：兩手中間
  if (typeof armR !== 'undefined' && armR.cur && armL.cur) { hands.updateMatrixWorld(true); return hands.localToWorld(out.copy(armL.cur.w).add(armR.cur.w).multiplyScalar(0.5)); }
  return camera.localToWorld(out.set(0, -0.25, -0.5));
}
// 平底鍋（12-07 使用者）：R＝從背後快速掏出來、兩手拿著；B＝站著把鍋子舉高攔網（不跳），滑鼠左右調位置
const PAN_DRAW_MS = 320, PAN_BLK_MS = 1000, IT_V5 = new THREE.Vector3(), IT_V6 = new THREE.Vector3(), IT_Q = new THREE.Quaternion();
function itPanVis(m, id, self, fp, now, h, rot) {
  const t0 = self ? IT.panT0 || 0 : (IT.pans.get(id) || 0) - PAN_MS, u = clamp((now - t0) / PAN_DRAW_MS, 0, 1), e = 1 - (1 - u) * (1 - u);   // 掏出來：先快後慢
  m.visible = true;
  if (self && fp) {
    camera.updateMatrixWorld(); itFpGrip(IT_V2);
    if (walk.air && walk.air.block) { IT_X.set(0, -1, 0.6); IT_Y.set(0, 0, -1); }   // 攔網：鍋子舉在兩手上方、鍋面朝前（只露出下半個鍋，不擋球）
    else { IT_X.set(0, -0.3, 1); IT_Y.set(0, 1, 0.5); }   // 拿著：鍋子平平的拿在兩手前面（看得到鍋裡、不擋畫面）
    IT_X.normalize().transformDirection(camera.matrixWorld); IT_Y.transformDirection(camera.matrixWorld); itPanAxes(m, IT_V2, 1.1);
    if (u < 1) { camera.localToWorld(IT_V5.set(0.7, 0.55, 0.15)); m.position.lerpVectors(IT_V5, m.position, e); m.rotateZ((1 - e) * 2.2); }   // 從右肩後面甩到前面
    return;
  }
  const av = itAv(id);
  if (!av) { m.scale.setScalar(IT_PAN_K); m.position.set(h.x, h.y + 0.8, h.z); m.rotation.set(0, rot, -Math.PI / 2); return; }
  av.g.getWorldDirection(IT_V4); IT_V4.y = 0; IT_V4.normalize();
  const grip = avHeldBall(av, IT_V2); if (!grip) { m.visible = false; return; }
  const blk = self ? !!(walk.air && walk.air.block) : itPeerBlock(id), R0 = IT_V6.set(-IT_V4.z, 0, IT_V4.x);
  if (blk) { IT_X.set(0, -1, 0).addScaledVector(IT_V4, -0.35).normalize(); IT_Y.copy(IT_V4); }   // 攔網：兩手舉高，鍋柄往下朝自己、鍋面朝前＝鍋子在頭上
  else { IT_X.copy(IT_V4).negate().addScaledVector(R0, -0.12).setY(0.6).normalize(); IT_Y.set(0, 1, 0).addScaledVector(IT_V4, 0.6); }   // 平常：兩手握著鍋柄，鍋子在身體前下方、鍋面朝前上（第三人稱不擋視線）
  itPanAxes(m, grip, IT_PAN_K);
  if (u < 1) {   // 掏出來：鍋子一開始背在背上（鍋柄從右肩後面翹出來），沿著右肩上方甩到前面
    IT_Q.copy(m.quaternion); IT_V5.copy(m.position);
    const R = IT_V3.set(-IT_V4.z, 0, IT_V4.x);   // 右邊
    IT_X.set(0, 1, 0).addScaledVector(R, -0.35).normalize(); IT_Y.copy(IT_V4).negate();   // 背上：鍋柄朝上偏右肩、鍋面朝後
    const g = av.g.position; itPanAxes(m, IT_V2, IT_PAN_K); m.position.set(g.x, g.y + 1.25, g.z).addScaledVector(IT_V4, -0.32).addScaledVector(R, 0.12);   // 鍋子中心在背後
    m.position.lerp(IT_V5, e).y += Math.sin(Math.PI * e) * 0.45; m.quaternion.slerp(IT_Q, e);
  }
}
function itPeerBlock(id) {   // 別人／AI 是不是正在攔網（看姿勢）
  const a = VM.ai.get(id), p = NET.peers.get(id); return (a && a.pose === 9) || (p && p.pose === 9) || false;   // 9＝攔網姿勢（07-net avPoseOf）
}
function itPanBlock() {   // 拿著平底鍋按 B：不跳，站著把鍋子舉高 PAN_BLK_MS（借攔網的狀態：雙手舉高、滑鼠左右移、攔網判定都照舊）
  if (walk.air || walk.sit || walk.serve || walk.paused || walk.spike || walk.jumpPrep || walk.dive || walk.down > 0 || walk.emote?.keyframes) return;
  walk.blkShift = 0; walk.blkAim = 0;
  walk.air = { block: true, pan: true, g: 1e-9, y: 0.001, vy: 0, vx: 0, vz: 0, t: 0, x0: walk.x, z0: walk.z, camK: 0, camT: 1, camOff: 0 };   // 高度 1 mm、幾乎沒重力（g 不能給 0：vbAirStep 會當成沒設、用正常重力）：時間到再讓它落地（落地那段會收手）
  pose = 'block'; hands.visible = true; IT.pblk = performance.now() + PAN_BLK_MS;
}
{ const prev = vbJump; vbJump = function (kind) { if (kind === 'block' && FUN.mode === 'items' && IT.pan > performance.now() && itOn()) { itPanBlock(); return; } return prev.apply(this, arguments); }; }   /* 電腦 B 鍵、手機攔網鈕都走 vbJump */
{ const prev = vbBlockTest; vbBlockTest = function (b, h) {   // 站著舉鍋：攔網高度照「鍋子頂端」算（手再往上約 0.9 m）
  if (!(walk.air && walk.air.pan)) return prev.call(this, b, h);
  const y0 = camera.position.y; camera.position.y += 0.9; try { return prev.call(this, b, h); } finally { camera.position.y = y0; }
}; }
function itPanAxes(m, grip, k) {   // IT_X＝鍋柄方向（鍋→手）、IT_Y＝鍋面朝向；手握在鍋柄尾端
  IT_Y.addScaledVector(IT_X, -IT_Y.dot(IT_X)).normalize(); IT_Z.crossVectors(IT_X, IT_Y);
  m.quaternion.setFromRotationMatrix(IT_M4.makeBasis(IT_X, IT_Y, IT_Z)); m.scale.setScalar(k); m.position.copy(grip).addScaledVector(IT_X, -0.73 * k);
}
// 自己丟東西的動作（第三人稱、別台電腦看自己的公仔不會變）：拿著＝右手拉到耳朵後面、左手指前面；丟出去＝右手往前上甩、慢慢收回
const IT_POSE = {
  aim: { sh: [[-2.5, 0.55], [-1.3, 0.2]], el: [1.85, 0.15], hip: [0.02, 0.1], kn: [0.12, 0.2], sp: -0.06, tw: -0.45, arm: 0 },
  rel: { sh: [[-2.6, 0.05], [-0.45, 0.3]], el: [0.15, 0.6], hip: [0.25, 0.05], kn: [0.3, 0.15], sp: 0.22, tw: 0.3, arm: 0 },
};
{ const prev = myAvPose; myAvPose = function () {
  const r = prev.apply(this, arguments);
  if (FUN.mode !== 'items' || walk.sit || walk.dive || walk.down > 0 || walk.air || walk.swing || walk.hold || walk.emote || walk.recv || walk.serve || walk.jserve || walk.spike || walk.setQ || walk.setAim || skill.mode) return r;   // 打球的動作優先
  const t = (performance.now() - (IT.thrT || 0)) / 1000;
  if (IT.hold) return [IT_POSE.aim, 0.3];
  if (t < 0.12) return [IT_POSE.rel, 0.6];
  if (t < 0.45) return [avMix(IT_POSE.rel, AVP.idle, (t - 0.12) / 0.33), 0.4];
  if (IT.pan > performance.now() && itOn()) {
    const u = (performance.now() - (IT.panT0 || 0)) / PAN_DRAW_MS, H = AVP.hold;
    if (u < 1) { const D = IT_POSE.draw || (IT_POSE.draw = { ...H, sh: [[-3.0, 0.35], H.sh[1]], el: [2.3, H.el[1]], tw: -0.25 }); return [avMix(D, H, u * u), 0.75]; }
    return [H, 0.35];
  }
  return r;
}; }
// ---- 瞄準：視線打到地板的點，限制在對面場地裡（水球的落點圈＝炸開的範圍 SPLASH_R）
//   射線從畫面上的準心（#wk-cross）打出去：第三人稱鏡頭不一定對準畫面中間（12-07 試玩：落點跑到底線，跟準心不合）
const IT_RC = new THREE.Raycaster(), IT_NDC = new THREE.Vector2();
function itAimTarget(kind) {
  const team = itMyTeam(), s = vmSide(team), cv = renderer.domElement.getBoundingClientRect(), xe = document.getElementById('wk-cross'), xr = xe && xe.offsetParent ? xe.getBoundingClientRect() : null;
  if (xr && cv.width) IT_NDC.set(((xr.left + xr.width / 2 - cv.left) / cv.width) * 2 - 1, -(((xr.top + xr.height / 2 - cv.top) / cv.height) * 2 - 1)); else IT_NDC.set(0, 0);
  IT_RC.setFromCamera(IT_NDC, camera); const o = IT_RC.ray.origin, dir = IT_RC.ray.direction;
  const p = dir.y < -0.02 ? o.clone().addScaledVector(dir, -o.y / dir.y) : o.clone().addScaledVector(IT_V4.copy(dir).setY(0).normalize(), 12);
  let [lx, lz] = vmL(p.x, p.z); lx = s * clamp(lx * s, -9.3, -0.8); lz = clamp(lz, -4.3, 4.3);
  const [wx, wz] = vmW(lx, lz); return { T: new THREE.Vector3(wx, kind === 'water' ? 0.12 : 0.04, wz) };
}
let itAimObj = null;
function itAimMeshes() {
  if (itAimObj) return itAimObj;
  const ring = new THREE.Mesh(IT_GEO.ring, IT_MAT.aim); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3;
  const disc = new THREE.Mesh(IT_GEO.disc, new THREE.MeshBasicMaterial({ color: '#9FE3FF', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); ring.add(disc); ring.userData.disc = disc;   // 水球：炸開範圍淡淡塗滿
  itAimObj = { ring, hand: {} }; return itAimObj;   /* 12-07 使用者：軌跡線很醜 → 拿掉，只留落點圈 */
}
function itStow() {
  IT.hold = null; IT.aimT = null; IT.handP = null; if (!itAimObj) return;
  for (const o of [itAimObj.ring, ...Object.values(itAimObj.hand)]) if (o.parent) o.parent.remove(o);
}
function itAimTick() {
  const b = VM.ball && VM.ball.m;
  if (!itOn() || itMyTeam() < 0 || walk.hold || RP.on || (b && b.position.y < 5 && Math.hypot(b.position.x - walk.x, b.position.z - walk.z) < 3.5)) { itStow(); return; }   // 球靠近：先收起來打球（左鍵要還給攻擊）
  const M = itAimMeshes(), A = itAimTarget(IT.hold); IT.aimT = A.T;
  const hand = M.hand[IT.hold] || (M.hand[IT.hold] = itMesh(IT.hold)); if (IT.hold === 'banana') hand.scale.setScalar(1.1);   // 手上的香蕉小一點（地上的放大是為了看得到）
  if (!hand.parent) scene.add(hand); if (!M.ring.parent) scene.add(M.ring);
  const av = itFP() ? null : itAv(vmMe()), hp = itFP() ? itFpHand(IT_V2, 0.11) : av && itHandR(av, IT_V2);
  if (hp && av) { av.g.getWorldDirection(IT_V4); hp.addScaledVector(IT_V4, 0.1).y += 0.05; }   // 12-07 使用者：穿模到手裡 → 放在手心前面（拉到耳後時掌心朝前）
  hand.position.copy(hp || itStart()); IT.handP = (IT.handP || new THREE.Vector3()).copy(hand.position);   // 丟出去從手上出發
  M.ring.geometry = IT.hold === 'water' ? IT_GEO.splash : IT_GEO.ring; M.ring.userData.disc.visible = IT.hold === 'water'; M.ring.position.set(A.T.x, 0.07, A.T.z);
}
// ---- 用道具（R 鍵、手機道具鈕）
function itUse() {
  if (IT.hold) { itStow(); return; }   // 再按一次收回來
  if (!itOn() || itMyTeam() < 0 || !IT.have.length || walk.hold || RP.on) return;   /* 重播中不能拿 */
  const kind = IT.have[0];
  if (kind === 'shield') { IT.have.shift(); IT.shield = performance.now() + SHIELD_MS; itSend({ k: 'shield', on: 1 }); return; }
  if (kind === 'pan') { IT.have.shift(); IT.pan = performance.now() + PAN_MS; IT.panT0 = performance.now(); itSend({ k: 'pan' }); return; }
  IT.hold = kind;
}
function itThrow() {
  const kind = IT.hold; if (!kind) return;
  const T = IT.aimT || itAimTarget(kind).T, S = IT.handP ? IT.handP.clone() : itStart(), { h, dur } = itArc(S, T);
  const i = IT.have.indexOf(kind); if (i >= 0) IT.have.splice(i, 1);
  itStow(); IT.thrT = performance.now();
  itSend({ k: 'throw', id: vmMe() + ':' + ++IT.seq, it: kind, s: itV3(S), t: itV3(T), h: itR2(h), dur: itR2(dur) });
}
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyR' || FUN.mode !== 'items' || !walk.on || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
  if ((typeof VBSettings !== 'undefined' && VBSettings.isOpen) || RP.on) return;   /* 重播中 R 照舊當「任意鍵跳過」 */
  e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) itUse();
}, true);
renderer.domElement.addEventListener('pointerdown', (e) => { if (!IT.hold || e.button !== 0) return; e.preventDefault(); e.stopImmediatePropagation(); itThrow(); }, true);   // 拿著道具時左鍵＝丟（不是攻擊）
// ---- 收到道具訊息（自己送的也走這裡）
function itRecv(d, from) {
  if (!d || typeof d.k !== 'string' || FUN.mode !== 'items') return;
  if (from !== vmMe() && !VM.ai.has(d.by)) d.by = from;   // 真人只能代表自己
  if (IT.dbg) IT.dbg.push(d.k + ' ' + d.by + (d.it ? ' ' + d.it : ''));   /* 只有 debug 網址才記 */
  const now = performance.now();
  if (d.k === 'throw') {
    if (!['water', 'banana'].includes(d.it) || typeof d.id !== 'string' || IT.fly.has(d.id) || !itOkV(d.s) || !itOkV(d.t)) return;
    const f = { id: d.id, it: d.it, by: d.by, team: vmTeamOf(d.by), S: new THREE.Vector3(...d.s), T: new THREE.Vector3(...d.t), h: clamp(+d.h || 1, 0.5, 8), dur: clamp(+d.dur || 1, 0.3, 3), t0: now, m: itMesh(d.it) };
    itPos(f, 0, f.m.position); scene.add(f.m); IT.fly.set(d.id, f);
  } else if (d.k === 'shield') { if (d.on) IT.shields.set(d.by, now + SHIELD_MS); else IT.shields.delete(d.by); }
  else if (d.k === 'pan') IT.pans.set(d.by, now + PAN_MS);
  else if (d.k === 'wet' || d.k === 'pop' || d.k === 'slip') {
    const b = IT.bananas.get(d.bid); if (b) itBananaGone(b);
    const h = itHead(d.by, new THREE.Vector3());
    if (d.k === 'pop') { IT.shields.delete(d.by); if (h) itBurst(h.setY(h.y - 0.5), '#7FE8FF', 22); }
    else if (d.k === 'wet' && h) itBurst(h, '#CFEAFF', 10);
  }
}
{ const prev = netOnMessage; netOnMessage = function (t, d, from) { if (t === 'fun-item') { if (from !== NET.me) itRecv(d, from); return; } return prev.call(this, t, d, from); }; }   /* 連線時才 subscribe，所以包一層就好，不用改 07-net */
// ---- 發道具：每局一開始每人 1 個、碰球 5 次補 1 個
function itGive() { if (IT.have.length < IT_MAX) IT.have.push(IT_KINDS[Math.floor(Math.random() * IT_KINDS.length)]); }
function itAi(id) { let s = IT.ai.get(id); if (!s) IT.ai.set(id, (s = { have: [], touch: 0, shield: 0, next: performance.now() + 3000 + Math.random() * 6000 })); return s; }
function itAiGive(id) { const s = itAi(id); if (s.have.length < IT_MAX) s.have.push(IT_AI_KINDS[Math.floor(Math.random() * IT_AI_KINDS.length)]); }
function itNewSet() {
  if (itMyTeam() >= 0) itGive();
  if (itAiOwner()) for (const id of VM.ai.keys()) itAiGive(id);
}
function itTouch(b, id, kind) {
  if (!itOn() || !b || b.langzi || kind === 'kick' || kind === 'throw') return;
  const now = performance.now(); if (now - (IT.last.get(id) || 0) < 300) return; IT.last.set(id, now);   // 同一下只算一次
  if (id === vmMe()) { if (++IT.touch >= IT_TOUCH) { IT.touch = 0; itGive(); } }
  else if (VM.ai.has(id) && itAiOwner()) { const s = itAi(id); if (++s.touch >= IT_TOUCH) { s.touch = 0; itAiGive(id); } }
}
{ const prev = vmOnTouch; vmOnTouch = function (b, id, kind) { try { itTouch(b, id, kind); } catch (_) { /* 道具出錯不能影響比賽 */ } return prev.call(this, b, id, kind); }; }
// ---- 打到人
function itHitMe(fid, bid) {
  if (IT.shield > performance.now()) { IT.shield = 0; itSend({ k: 'pop', fid, bid }); return false; }
  itSend({ k: fid ? 'wet' : 'slip', fid, bid }); return true;
}
function itHitAi(id, fid, bid) {
  const s = itAi(id); if (s.shield > performance.now()) { s.shield = 0; itSend({ k: 'pop', by: id, fid, bid }); return; }
  itSend({ k: fid ? 'wet' : 'slip', by: id, fid, bid });
  const a = VM.ai.get(id); if (!a || !VM.host) return;
  a.kt = Math.max(a.kt || 0, fid ? 0.6 : 1.5);
  if (!fid) {   // 踩到香蕉：照走過去的方向滑出去摔倒（往前＝魚躍倒、往旁邊＝側倒；12-07 使用者：不會往前走卻往後滑）
    const v = Math.hypot(a.vx || 0, a.vz || 0); a.pose = 10; a.swingT = 1.5; if (v <= 0.3) return;
    a.vx *= 2.6 / v; a.vz *= 2.6 / v;
    const [x0, z0] = vmW(a.x, a.z), [x1, z1] = vmW(a.x + a.vx, a.z + a.vz), dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz) || 1;
    a.av.g.getWorldDirection(IT_V4); const fwd = (dx * IT_V4.x + dz * IT_V4.z) / d, right = (dx * -IT_V4.z + dz * IT_V4.x) / d;
    if (fwd < Math.cos(0.7)) a.pose = right > 0 ? 11 : 12;
  }   // 踩到香蕉：借撲救倒地的姿勢摔一跤、往前滑   // 本機在算 AI 才能讓它停住（伺服器裁判時 AI 不受影響）
}
function itWaterLand(f) {   // 水球落地炸開：SPLASH_R 內（水平距離）的人全部中（每台判斷自己，AI 由房主判斷）
  const p = f.T, me = vmMe(), mt = vmTeamOf(me), near = (id) => { const h = itHead(id, IT_V3); return h && Math.hypot(p.x - h.x, p.z - h.z) < SPLASH_R; };
  if (mt >= 0 && mt !== f.team && near(me)) { if (itHitMe(f.id, null)) itWet(); }
  if (itAiOwner()) for (const id of VM.team[1 - f.team] || []) if (VM.ai.has(id) && near(id)) itHitAi(id, f.id, null);
}
function itBananaCheck(b) {
  const me = vmMe(), mt = vmTeamOf(me);
  if (mt >= 0 && mt !== b.team && !walk.air && !walk.dive && !(walk.down > 0) && Math.hypot(walk.x - b.x, walk.z - b.z) < 0.42) { if (itHitMe(null, b.id)) itSlipMe(); return; }
  if (itAiOwner()) for (const id of VM.team[1 - b.team] || []) {
    const a = VM.ai.get(id); if (!a || !a.av || (a.y || 0) > 0.05) continue;
    const p = a.av.g.position; if (Math.hypot(p.x - b.x, p.z - b.z) < 0.42) { itHitAi(id, null, b.id); return; }
  }
}
function itSlipMe() {   // 踩到香蕉：照「走過去的方向」滑出去摔倒（借撲救倒地的動作），倒地多躺一下
  //   12-07 使用者：往前走踩到卻往後滑 → 以前沒設 diveDir，用的是上一次撲救的方向；現在照走路速度的方向（站著不動才照臉朝的方向）
  const v = walk.vel || [0, 0], sp = Math.hypot(v[0], v[1]), dx = sp > 0.3 ? v[0] / sp : -Math.sin(walk.yaw), dz = sp > 0.3 ? v[1] / sp : -Math.cos(walk.yaw);
  walk.dive = { t: 0, vx: dx * 3.2, vz: dz * 3.2 };
  walk.diveDir = Math.atan2(dx * -Math.cos(walk.yaw) + dz * Math.sin(walk.yaw), dx * -Math.sin(walk.yaw) + dz * -Math.cos(walk.yaw));   // 身體座標（跟 vbDive 一樣）
  walk.diveFish = Math.abs(walk.diveDir) <= 0.7; if (!walk.diveFish) walk.diveDir = (Math.sin(walk.diveDir) < 0 ? -1 : 1) * Math.PI / 2;
  setTimeout(() => { walk.down = Math.max(walk.down || 0, 1.1); }, 470);
}
function itWet() {   // 12-07 使用者：一大片水糊在鏡頭上、視線超模糊（不要一顆一顆、不要立體）：整片背景模糊＋不規則邊緣，最後 1 秒慢慢退
  let el = document.getElementById('fun-wet');
  if (!el) { el = document.createElement('div'); el.id = 'fun-wet'; document.body.append(el); }
  const P = () => [20 + Math.random() * 60, 20 + Math.random() * 60], [x, y] = P(), [x2, y2] = P(), [x3, y3] = P();
  const mask = `radial-gradient(ellipse 80% 75% at ${x}% ${y}%,#000 45%,transparent 78%),radial-gradient(ellipse 60% 55% at ${x2}% ${y2}%,#000 40%,transparent 75%),radial-gradient(ellipse 55% 65% at ${x3}% ${y3}%,#000 35%,transparent 72%)`;
  el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:30;opacity:1;transition:none;backdrop-filter:blur(18px) saturate(1.2) brightness(1.05);-webkit-backdrop-filter:blur(18px) saturate(1.2) brightness(1.05);background:radial-gradient(ellipse 70% 60% at ${x}% ${y}%,rgba(230,244,255,.2),rgba(200,226,250,.1) 60%,rgba(200,226,250,0) 80%);-webkit-mask-image:${mask};mask-image:${mask}`;
  IT.wetT = performance.now() + WET_MS - 1100;
}
// ---- 飛行中的道具、地上的香蕉、特效
function itFlyEnd(f, landed) {
  if (f.m.parent) f.m.parent.remove(f.m); IT.fly.delete(f.id);
  if (!landed) return;
  if (f.it === 'banana') {
    const m = itMesh('banana'); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); m.position.set(f.T.x, 0.04, f.T.z); scene.add(m);
    IT.bananas.set(f.id, { id: f.id, m, x: f.T.x, z: f.T.z, team: f.team, until: performance.now() + BANANA_MS });
  } else { itBurst(f.T.clone().setY(0.15), '#CFEAFF', 34); itPuddle(f.T); if (itOn()) itWaterLand(f); }
}
// 水球落地：地上一圈水往外擴散到 SPLASH_R 再淡掉（別人看得出炸在哪、多大）
function itPuddle(p) {
  const m = new THREE.Mesh(IT_GEO.puddle, new THREE.MeshBasicMaterial({ color: '#9FE3FF', transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.05, p.z); m.scale.setScalar(0.2); scene.add(m); IT.fx.push({ m, puddle: true, life: 0.7, t: 0 });
}
function itBananaGone(b) { if (b.m.parent) b.m.parent.remove(b.m); IT.bananas.delete(b.id); }
function itBurst(p, color, n) {
  const mat = IT_MAT.drop.clone(); mat.color.set(color);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(IT_GEO.drop, mat); m.position.copy(p); scene.add(m);
    const a = Math.random() * 6.28, sp = 1.2 + Math.random() * 2.2;
    IT.fx.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, 1 + Math.random() * 2.5, Math.sin(a) * sp), life: 0.55 + Math.random() * 0.3 });
  }
}
function itFxTick(dt) {
  for (let i = IT.fx.length - 1; i >= 0; i--) {
    const q = IT.fx[i]; q.life -= dt;
    if (q.puddle) { q.t += dt; q.m.scale.setScalar(0.2 + (SPLASH_R - 0.2) * Math.min(1, q.t / 0.35)); q.m.material.opacity = 0.7 * Math.max(0, q.life / 0.7); if (q.life <= 0) { scene.remove(q.m); q.m.material.dispose(); IT.fx.splice(i, 1); } continue; }
    q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt);
    if (q.life <= 0 || q.m.position.y < 0) { scene.remove(q.m); IT.fx.splice(i, 1); }
  }
}
// 護盾泡泡、平底鍋：大家都看得到（自己第一人稱時：護盾＝畫面邊緣一圈青光，平底鍋起跳攔網時舉在頭上）
function itVisuals(now) {
  const want = new Set();
  for (const [id, t] of IT.shields) { if (t < now) IT.shields.delete(id); else want.add(id + '|s'); }
  for (const [id, t] of IT.pans) { if (t < now) IT.pans.delete(id); else want.add(id + '|p'); }
  for (const [k, m] of IT.vis) if (!want.has(k)) { scene.remove(m); IT.vis.delete(k); }
  const fp = itFP(), rp = typeof RP !== 'undefined' && RP.on, rot = VM.c ? (VM.c.rot * Math.PI) / 180 : 0;
  for (const k of want) {
    const i = k.lastIndexOf('|'), id = k.slice(0, i), t = k.slice(i + 1);
    let m = IT.vis.get(k); if (!m) { m = t === 's' ? new THREE.Mesh(IT_GEO.bubble, IT_MAT.shield) : itMesh('pan'); scene.add(m); IT.vis.set(k, m); }
    const h = itHead(id, IT_V3), self = id === vmMe(); if (!h) { m.visible = false; continue; }
    if (rp) { m.visible = false; continue; }   // 重播時不畫（位置是現在的，不是重播裡的）
    if (t === 's') { const left = IT.shields.get(id) - now; m.visible = !(self && fp) && (left > 2000 || Math.floor(now / 160) % 2 === 0); m.position.set(h.x, h.y - 0.6, h.z); m.rotation.y = now / 1400; continue; }   /* 最後 2 秒閃 */
    itPanVis(m, id, self, fp, now, h, rot);
  }
  let sh = document.getElementById('fun-shield');
  const on = IT.shield > now && fp && itOn() && !rp && (IT.shield - now > 2000 || Math.floor(now / 160) % 2 === 0);
  if (on && !sh) { sh = document.createElement('div'); sh.id = 'fun-shield'; sh.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:29;box-shadow:inset 0 0 60px 14px rgba(127,232,255,.45);border-radius:18px'; document.body.append(sh); }
  if (sh) sh.hidden = !on;
}
// ---- 畫面上的道具欄：大的＝下一個要用的（電腦右下角標 R）、小的＝第二個；旁邊 5 個點＝碰球進度
{ const st = document.createElement('style'); st.textContent = '#fun-items{position:absolute;left:12px;top:300px;display:flex;align-items:center;gap:6px;z-index:10;pointer-events:none;user-select:none;-webkit-user-select:none}#fun-items.phone{pointer-events:auto}#fun-items .fi-slot{position:relative;width:48px;height:48px;border-radius:12px;background:rgba(10,18,30,.62);box-shadow:0 0 0 2px rgba(255,255,255,.85);display:grid;place-items:center;font-size:28px;line-height:1}#fun-items .fi-slot.sm{width:34px;height:34px;font-size:19px}#fun-items .fi-slot.empty{opacity:.4}#fun-items .fi-slot.on{box-shadow:0 0 0 3px #FFE14D,0 0 16px #FFE14D}#fun-items .fi-slot b{position:absolute;right:-6px;bottom:-6px;font:700 11px/1 system-ui,sans-serif;background:#fff;color:#111;border-radius:4px;padding:2px 4px}#fun-items .fi-dots{display:flex;flex-direction:column;gap:3px}#fun-items .fi-dots i{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.3)}#fun-items .fi-dots i.on{background:#FFE14D}#fun-items .fi-act{font-size:22px;filter:drop-shadow(0 0 6px #7FE8FF)}'; document.head.append(st); }
function itHud(now) {
  const show = itOn() && itMyTeam() >= 0 && walk.on && !RP.on;
  if (!IT.el) {
    if (!show) return; const ui = $('walk-ui'); if (!ui) return;
    const el = (IT.el = document.createElement('div')); el.id = 'fun-items'; if (PHONE_VIEW) el.classList.add('phone'); ui.append(el);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (IT.hold) itThrow(); else itUse(); });
  }
  const el = IT.el; if (el.hidden !== !show) el.hidden = !show; if (!show) return;
  const pan = IT.pan > now, shield = IT.shield > now, sig = [IT.have.join(), IT.touch, IT.hold || '', shield, pan].join('|');
  if (sig !== IT.sig) {
    IT.sig = sig; const [a, b] = IT.have;
    el.innerHTML = `<div class="fi-slot${a ? '' : ' empty'}${IT.hold ? ' on' : ''}">${a ? IT_ICON[a] : ''}${a && !PHONE_VIEW ? '<b>R</b>' : ''}</div>${b ? `<div class="fi-slot sm">${IT_ICON[b]}</div>` : ''}<div class="fi-dots">${Array.from({ length: IT_TOUCH }, (_, i) => `<i${i < IT.touch ? ' class="on"' : ''}></i>`).join('')}</div>${shield ? '<span class="fi-act">🛡️</span>' : ''}${pan ? '<span class="fi-act">🍳</span>' : ''}`;
  }
  if (frameNo % 30 === 0 || !el.style.top) {   // 放在隊友小地圖下面
    const map = document.getElementById('team-map'), r = map && !map.hidden ? map.getBoundingClientRect() : null, ur = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0, left: 0 };
    el.style.top = (r && r.height ? Math.round(r.bottom - ur.top + 10) : 120) + 'px'; if (r && r.width) el.style.left = Math.round(r.left - ur.left) + 'px';
  }
}
// ---- AI：手上有道具、球不在旁邊時，隔幾秒用一個（水球瞄對面某人的頭、香蕉丟到對面某人附近，都會有誤差）
function itAiTick(now) {
  if (!itOn() || !itAiOwner()) return;
  const b = VM.ball && VM.ball.m;
  for (const [id, s] of IT.ai) {
    if (!s.have.length || now < s.next) continue;
    const a = VM.ai.get(id), team = vmTeamOf(id); if (!a || !a.av || team < 0) continue;
    s.next = now + 4000 + Math.random() * 6000;
    const p = a.av.g.position; if (b && b.position.y < 5 && Math.hypot(b.position.x - p.x, b.position.z - p.z) < 3.5) continue;   // 球在旁邊先打球
    const kind = s.have.shift();
    if (kind === 'shield') { s.shield = now + SHIELD_MS; itSend({ k: 'shield', on: 1, by: id }); continue; }
    const opp = VM.team[1 - team] || []; if (!opp.length) continue;
    const h = itHead(opp[Math.floor(Math.random() * opp.length)], new THREE.Vector3()); if (!h) continue;
    const S = itHandR(a.av, new THREE.Vector3()) || new THREE.Vector3(p.x, p.y + 1.95, p.z), T = h.setY(kind === 'water' ? 0.12 : 0.04), err = kind === 'water' ? 1.3 : 1.2;
    T.x += (Math.random() - 0.5) * 2 * err; T.z += (Math.random() - 0.5) * 2 * err;
    const so = vmSide(1 - team); let [lx, lz] = vmL(T.x, T.z); lx = so * clamp(lx * so, 0.8, 9.3); lz = clamp(lz, -4.3, 4.3); [T.x, T.z] = vmW(lx, lz);
    const { h: hh, dur } = itArc(S, T);
    itSend({ k: 'throw', by: id, id: id + ':' + ++IT.seq, it: kind, s: itV3(S), t: itV3(T), h: itR2(hh), dur: itR2(dur) });
  }
}
// ---- 每格
function itTick() {
  if (IT.f === frameNo) return; IT.f = frameNo;
  if (FUN.mode !== 'items') return;
  const now = performance.now(), dt = Math.min(0.05, IT.t ? (now - IT.t) / 1000 : 0); IT.t = now;
  if (itOn()) { const key = VM.sets ? VM.sets.join('-') : '0'; if (key !== IT.setKey) { IT.setKey = key; itNewSet(); } }
  for (const f of [...IT.fly.values()]) {
    const u = (now - f.t0) / (f.dur * 1000); itPos(f, Math.min(1, u), f.m.position); f.m.rotation.x += dt * 9; f.m.rotation.z += dt * 5;
    if (u >= 1 && IT.fly.has(f.id)) itFlyEnd(f, true);
  }
  for (const b of [...IT.bananas.values()]) { if (now > b.until) itBananaGone(b); else if (itOn() && IT.bananas.has(b.id)) itBananaCheck(b); }
  if (IT.hold) itAimTick();
  if (IT.pblk && now > IT.pblk) { IT.pblk = 0; const a = walk.air; if (a && a.pan) { a.g = JUMP_G; a.vy = -1; } }   // 舉鍋結束：交給落地那段收手
  if (itFP()) { const hold = (IT.pan > now || IT.hold) && itOn() && !walk.air && !walk.hold && pose === 'hold' && !skill.mode; if (hold) { hands.visible = true; IT.panHands = 1; } else if (IT.panHands && !(IT.pan > now) && !IT.hold) {   /* 第一人稱拿道具（平底鍋、水球、香蕉）要看得到手 */ IT.panHands = 0; if (pose === 'hold' && !walk.hold) hands.visible = false; } }
  itAiTick(now); itVisuals(now); itHud(now); itFxTick(dt);
  if (IT.wetT && now > IT.wetT) { IT.wetT = 0; const el = document.getElementById('fun-wet'); if (el) { el.style.transition = 'opacity 1.1s'; el.style.opacity = '0'; } }
}
function funItems(on) {   // 07-z-fun-mode 的 funModeChanged 呼叫：開始、結束都整個清乾淨
  itStow();
  for (const f of IT.fly.values()) if (f.m.parent) f.m.parent.remove(f.m);
  for (const b of IT.bananas.values()) if (b.m.parent) b.m.parent.remove(b.m);
  for (const m of IT.vis.values()) scene.remove(m);
  for (const q of IT.fx) scene.remove(q.m);
  for (const k of ['fly', 'bananas', 'shields', 'pans', 'vis', 'ai', 'last']) IT[k].clear();
  Object.assign(IT, { have: [], touch: 0, setKey: null, shield: 0, pan: 0, wetT: 0, fx: [], sig: '' });
  const w = document.getElementById('fun-wet'); if (w) w.style.opacity = '0';
  const sh = document.getElementById('fun-shield'); if (sh) sh.hidden = true;
  if (IT.el) IT.el.hidden = true;
}
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); itTick(); }; }
if (new URLSearchParams(location.search).has('debug')) IT.dbg = [], window.__funIT = { IT, itUse, itThrow, itAimTarget, itPanBlock, jump: (k) => vbJump(k), get RP() { return RP; } };   /* 本機測試用 */

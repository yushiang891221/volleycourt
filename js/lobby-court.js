// 大廳等待畫面：自己和隊友站在同一座球場上（2026-11-30 使用者：要像多人連線時真的站在球場上，不是縮小貼上去）
// 背景是從遊戲拍的照片；這裡用「拍照那台鏡頭」畫所有人（同一個 3D 空間、實際公尺），遠近大小由透視決定，腳踩在照片的地板上，影子也畫在地板上。
// 站位和名牌位置在 js/lobby-spots.js；動作用遊戲那一份（js/emote-keys.js）。
import * as THREE from 'three';
import { decodeLook } from './avatar-toy.js';
import { GES, makePlayer, syncReal, realReadyOf, preloadReal, halfHips } from './avatar-real.js';
import { myLookCode, lobbyKit, wornFromNet } from './appearance.js';
import { AVP, EMO_KEYS, GES_SEC, avMix, emoKeyDuration, emoKeySample, emoPose } from './emote-keys.js';
import { SHOT, SIT_TYPES, coverView } from './lobby-spots.js';
import { loadBallTextures, makeBallMaterial } from './ball-look.js';

// 跟遊戲 avDrive 站著不動時一樣的套法（src/gym/game/07-net.js）：肩、手肘、髖、膝、外展、腳踝、上身前彎／側倒／扭轉、頭，最後不陷進地板
const GROUND_V = new THREE.Vector3();
// 炫技喊招式名稱（跟遊戲同一份音檔）；照設定的音量、靜音，動作結束時剛好停
const EMO_VOICE = new Set(['shanshen', 'langzi', 'gouxiong', 'yaotou']);
function lobbyEmoVoice(key, delayMs, dur) {
  const S = globalThis.VBSettings?.values || {}; if (!EMO_VOICE.has(key) || S.mute) return;
  const pct = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100, vol = 0.9 * pct(S.volume);
  if (vol <= 0) return;
  const a = new Audio(`assets/sfx/emote-${key}.mp3?v=4`), gv = globalThis.VBVol?.wrap(a), setv = (x) => { if (gv) gv.v = x; else a.volume = x; }; setv(vol);   /* 12-17：iPhone 調不動 .volume → 走 VBVol（js/bgm.js） */
  setTimeout(() => {
    a.play().catch(() => {});
    const t0 = performance.now(), fade = () => { const k = (performance.now() - t0) / 1000 - (dur - 0.3); if (k >= 0.3 || a.ended) { a.pause(); return; } if (k > 0 && !(a.duration <= dur)) setv(vol * (1 - k / 0.3)); requestAnimationFrame(fade); };   /* 12-07：動作結束時聲音剛好停（最後 0.3 秒淡出）；12-24 喊聲本來就比動作短的不淡出，最後一個字才聽得到 */
    requestAnimationFrame(fade);
  }, Math.max(0, delayMs));
}
// 12-27 拍手：手碰在一起那幾下出聲，跟比賽裡擊掌同一段錄音、一樣大聲
let clapBuf = null;
async function lobbyClap(delayMs, dur) {
  const S = globalThis.VBSettings?.values || {}, pct = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100, vol = S.mute ? 0 : 0.9 * pct(S.volume) * pct(S.sfx), c = vol > 0 ? globalThis.VBVol?.ctx?.() : null; if (!c) return;
  const t0 = performance.now() + Math.max(0, delayMs);
  try {
    clapBuf ||= fetch('assets/sfx/vb-five.wav').then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)); const buf = await clapBuf;
    const cp = c.createDynamicsCompressor(), pre = c.createGain(), sh = c.createWaveShaper(), out = c.createGain(), cv = new Float32Array(2049);   // 跟比賽的聲音出口一樣（src/gym/game/11-volley-control.js sfxBus）：壓住最尖的地方，不會爆音
    cp.threshold.value = -14; cp.ratio.value = 4; cp.attack.value = 0.002; cp.release.value = 0.15; pre.gain.value = 0.25; out.gain.value = vol;
    for (let i = 0; i < cv.length; i++) { const v = (i / 1024 - 1) * 4, a = Math.abs(v); cv[i] = a <= 0.667 ? v : Math.sign(v) * (0.667 + 0.4 * Math.tanh((a - 0.667) / 0.4)); } sh.curve = cv; cp.connect(pre).connect(sh).connect(out).connect(c.destination);
    for (let t = GES.first; t < dur; t += GES.beat) { const w = t - (performance.now() - t0) / 1000; if (w < 0) continue; const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = 0.96 + Math.random() * 0.08; g.gain.value = 5.7; s.connect(g).connect(cp); s.start(c.currentTime + w); }
  } catch (e) { clapBuf = null; /* 沒有聲音就算了 */ }
}
function emoteDrive(av, P) {
  if (!av?.rig) return;
  av._palm = !!P.palm; av._emo = P.emo || null;   /* 炫技中（新角色手不穿身體） */
  const ext = [0, 0], hab = P.hab || [0, 0], shy = P.shy || [0, 0], ankle = P.ankle || [0, 0], head = P.head || [0, 0];
  for (let i = 0; i < 2; i++) {
    const sx = i === 0 ? -1 : 1, a = av.arms[i], h = av.legs[i], kn = av.knees[i];
    if (a.userData.y0 == null) a.userData.y0 = a.position.y; a.position.y = a.userData.y0 + shy[i];
    a.rotation.set(P.sh[i][0], 0, sx * P.sh[i][1]); av.elbows[i].rotation.x = -P.el[i];
    h.rotation.set(-P.hip[i], 0, sx * hab[i]); kn.rotation.x = P.kn[i];
    ext[i] = ((av.L1 || 0.44) * Math.cos(P.hip[i]) + (av.L2 || 0.46) * Math.cos(P.hip[i] - P.kn[i])) * Math.cos(hab[i]);
    if (av.feet) av.feet[i].rotation.set(-(h.rotation.x + kn.rotation.x) * 0.9 + ankle[i], 0, -h.rotation.z);
  }
  av.root.rotation.set(0, 0, 0);
  av.spine.rotation.set(P.sp, P.tw || 0, P.lean || 0);
  av.head.rotation.set(-P.sp * 0.6 + head[0], head[1], 0);
  av.root.position.set(0, -Math.max(0, (av.hipH || 0.9) - Math.max(ext[0], ext[1])), 0);
  // 不陷進地板：鞋底四角、膝蓋、手最低的點低於地板就整個人抬上來（遊戲的 avGroundPts 精簡版）
  av.g.updateMatrixWorld(true);
  const gy = av.g.getWorldPosition(GROUND_V).y; let minY = Infinity;
  const pts = av._lobbyGp || (av._lobbyGp = [...(av.feet || []).flatMap(f => [-0.052, 0.052].flatMap(x => [-0.08, 0.17].map(z => [f, x, -0.062, z]))), ...av.knees.flatMap(k => [[k, 0, 0, 0.075], [k, 0, 0, -0.05]]), ...av.hands.map(h => [h, 0, -0.08, 0])]);
  for (const [o, x, y, z] of pts) { GROUND_V.set(x, y, z); o.localToWorld(GROUND_V); if (GROUND_V.y < minY) minY = GROUND_V.y; }
  if (P.lie) {   /* 12-30 躺平：整個人往後倒，髖照關鍵格、最低的地方貼地（遊戲在 avDrive） */
    const h = av.hipH || 0.9, p = P.lie.pitch; av.root.rotation.x = p; av.root.position.set(0, P.lie.y - h * Math.cos(p), P.lie.d - h * Math.sin(p)); av.g.updateMatrixWorld(true); minY = Infinity;
    for (const [o, x, y, z] of [...pts, [av.spine, 0, 0.3, -0.12], [av.root, 0, h, -0.12]]) { GROUND_V.set(x, y, z); o.localToWorld(GROUND_V); if (GROUND_V.y < minY) minY = GROUND_V.y; }
    av.root.position.y += (gy - minY) / (av.g.scale.y || 1); av.root.updateMatrixWorld(true); return;
  }
  if (minY < gy) { av.root.position.y += (gy - minY) / (av.g.scale.y || 1); av.root.updateMatrixWorld(true); }
}

// ---- 等待姿勢：直接指定上臂／前臂、大腿／小腿朝哪邊（方向是人物自己的座標：+x 左手邊、+y 上、+z 前）
const AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), AM = new THREE.Matrix4();
function setLimb(joint, hinge, up, lo, arm) {
  const u = new THREE.Vector3(...up).normalize(), l = new THREE.Vector3(...lo).normalize(), c = THREE.MathUtils.clamp(u.dot(l), -1, 1);
  AY.copy(u).negate(); AZ.copy(l).addScaledVector(u, -c); if (AZ.lengthSq() < 1e-6) AZ.set(0, 0, 1); AZ.normalize(); if (!arm) AZ.negate();   // 手肘往前彎、膝蓋往後彎
  AX.crossVectors(AY, AZ); joint.quaternion.setFromRotationMatrix(AM.makeBasis(AX, AY, AZ)); hinge.rotation.set((arm ? -1 : 1) * Math.acos(c), 0, 0);
}
const SEAT_Y = 0.1;   // 坐在地上：髖離地高度
// 坐在地上骨盆會往後倒、腰彎一點把上身帶回來（2026-12-01：骨盆一直直立，大腿要抬超過 90 度，屁股就被擠扁）
const SEAT_TILT = { cross: 0.5, hug: 0.75, wide: 0.35 };
export function seatPelvis(av, type, w) {
  const B = av.real?.B, a = (SEAT_TILT[type] || 0) * w; if (!B || a < 0.01) return;
  const axis = vec(1, 0, 0).applyQuaternion(quatOf(av.g)), turn = (b, ang) => { const q = new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(quatOf(b)); b.quaternion.copy(quatOf(b.parent).invert().multiply(q)); b.updateMatrixWorld(true); };
  const legs = ['thigh_l', 'thigh_r'].map(n => B[n]), keepQ = legs.map(quatOf), hip = worldOf(legs[0]).add(worldOf(legs[1])), chest = worldOf(B.spine_03);
  turn(B.pelvis, -a);
  turn(B.spine_01, a * 0.55); turn(B.spine_02, a * 0.45);   // 上身的方向不變
  legs.forEach((b, i) => { b.quaternion.copy(quatOf(b.parent).invert().multiply(keepQ[i])); b.updateMatrixWorld(true); });   // 腿的方向不變
  halfHips(B);
  // 髖留在原來的位置；胸口因為腰彎而往後退的距離，手也跟著退（手是接在上身的）→ 整個上身的位移很小，撐地、抱膝的手在下一格會照新的肩膀重新對準
  const d = hip.sub(worldOf(legs[0]).add(worldOf(legs[1]))).multiplyScalar(0.5), R = av.real.root;
  R.position.add(R.parent.worldToLocal(worldOf(R).add(d)).sub(R.position)); R.updateMatrixWorld(true);
  return worldOf(B.spine_03).sub(chest);
}
const vec = (x, y, z) => new THREE.Vector3(x, y, z), worldOf = (b) => b.getWorldPosition(new THREE.Vector3()), quatOf = (o) => o.getWorldQuaternion(new THREE.Quaternion());
// 讓手腕到指定的位置（世界座標），手肘往 pole 那邊彎：照這個人實際的肩膀位置和手臂長度算，高矮都對得準。手指、掌心的方向記在 _hand，畫之前再套
function armTo(av, i, target, pole, fingers, palm) {
  const B = av.real?.B; if (!B) return;
  const sd = i ? 'l' : 'r', S = worldOf(B['upperarm_' + sd]), E = worldOf(B['lowerarm_' + sd]), L1 = S.distanceTo(E), L2 = E.distanceTo(worldOf(B['hand_' + sd]));
  const d = target.clone().sub(S), len = THREE.MathUtils.clamp(d.length(), Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.995); d.normalize();
  const c = THREE.MathUtils.clamp((L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), -1, 1), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const up = d.clone().multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c)), lo = d.clone().multiplyScalar(len).addScaledVector(up, -L1), qi = quatOf(av.arms[i].parent).invert();
  setLimb(av.arms[i], av.elbows[i], up.applyQuaternion(qi).toArray(), lo.applyQuaternion(qi).toArray(), true);
  if (fingers) av._hand[sd] = { f: fingers.normalize(), n: palm };
}
// 手掌轉到指定方向（f 手指、n 掌心，世界座標），w＝套用多少
function aimHands(av, w) {
  const R = av.real; if (!R || w < 0.01) return;
  for (const sd of ['l', 'r']) {
    const h = av._hand?.[sd]; if (!h) continue;
    const rest = R.T.handRest[sd], n = h.n.clone().addScaledVector(h.f, -h.n.dot(h.f)).normalize(), b = R.B['hand_' + sd];
    const mL = new THREE.Matrix4().makeBasis(rest.fl, rest.nl, new THREE.Vector3().crossVectors(rest.fl, rest.nl)), mT = new THREE.Matrix4().makeBasis(h.f, n, new THREE.Vector3().crossVectors(h.f, n));
    const want = new THREE.Quaternion().setFromRotationMatrix(mT.multiply(mL.transpose())), q = quatOf(b).slerp(want, w);
    b.quaternion.copy(quatOf(b.parent).invert().multiply(q)); b.updateMatrixWorld(true);
  }
}
// 在站姿上面加上這個人的姿勢。mate＝搭肩的另一個人、side＝對方在我的左手邊（1）還是右手邊（-1）、m＝左右鏡像（腳往畫面外側伸，不擋到別人）
function stancePose(av, type, mate, side, m) {
  av._hand = {};
  const R = m > 0 ? 0 : 1, L = 1 - R;   // 鏡像時左右手腳對調
  const leg = (i, up, lo) => setLimb(av.legs[i], av.knees[i], [up[0] * m, up[1], up[2]], [lo[0] * m, lo[1], lo[2]], false);
  const foot = (i, x) => { if (av.feet) av.feet[i].rotation.set(x, 0, 0); };
  const G = () => { av.g.updateMatrixWorld(true); const q = quatOf(av.g), o = worldOf(av.g); return { p: (x, y, z) => vec(x * m, y, z).applyQuaternion(q).add(o), d: (x, y, z) => vec(x * m, y, z).applyQuaternion(q) }; };
  if (type === 'cross') {   // 盤腿坐：膝蓋往外、小腿收回來交叉，手放在膝蓋上
    leg(R, [-0.74, -0.04, 0.67], [0.97, -0.06, -0.06]); leg(L, [0.74, -0.04, 0.67], [-0.97, -0.06, 0.24]); foot(0, 0.75); foot(1, 0.75);
    av.spine.rotation.x += 0.1; const B = av.real?.B;
    if (B) for (const i of [0, 1]) { const s = i ? 1 : -1, d = (x, y, z) => vec(x, y, z).applyQuaternion(quatOf(av.g)); armTo(av, i, worldOf(B['calf_' + (i ? 'l' : 'r')]).add(d(-s * 0.1, 0.1, -0.06)), d(s, -0.1, -0.5), d(s * 0.55, -0.4, 0.75), d(0, -1, -0.2)); }
  } else if (type === 'hug') {   // 抱膝坐：膝蓋立起來、腳掌踩地，兩手交叉放在膝蓋上
    leg(R, [-0.06, 0.67, 0.74], [0.02, -0.83, 0.55]); leg(L, [0.06, 0.67, 0.74], [-0.02, -0.83, 0.55]);
    av.spine.rotation.x += 0.42; av.head.rotation.x -= 0.18; const g = G();
    if (av.feet) for (const i of [0, 1]) av.feet[i].quaternion.copy(quatOf(av.knees[i]).invert().multiply(quatOf(av.g)));
    const B = av.real?.B; if (B) {   // 手腕放在對側膝蓋上面一點，一高一低錯開
      const K = { r: worldOf(B.calf_r), l: worldOf(B.calf_l) }, sd = (i) => (i ? 'l' : 'r');
      armTo(av, R, K[sd(L)].add(g.d(-0.05, 0.135, 0.02)), g.d(-0.9, -0.1, 0.3), g.d(1, -0.05, -0.12), g.d(0, -1, 0.1));
      armTo(av, L, K[sd(R)].add(g.d(0.05, 0.07, 0.03)), g.d(0.9, -0.1, 0.3), g.d(-1, -0.05, -0.12), g.d(0, -1, 0.1));
    }
  } else if (type === 'wide') {   // 張腿坐：一腿往前、一腿往旁邊伸直（腳尖朝上），上身往前，兩手撐在中間的地板
    leg(R, [-0.28, 0.03, 0.96], [-0.28, -0.1, 0.96]); leg(L, [0.86, 0.03, 0.5], [0.86, -0.1, 0.5]); foot(0, -0.1); foot(1, -0.1);
    av.spine.rotation.x += 0.36; av.head.rotation.x -= 0.2; const g = G();
    armTo(av, R, g.p(0.02, 0.065, 0.36), g.d(-0.8, 0.1, -0.4), g.d(0.2, -0.05, 1), g.d(0, -1, 0));
    armTo(av, L, g.p(0.16, 0.065, 0.36), g.d(0.8, 0.1, -0.4), g.d(0.1, -0.05, 1), g.d(0, -1, 0));
  } else if (type === 'ball') {   // 雙手在肚子前面抱著球
    setLimb(av.arms[0], av.elbows[0], [-0.2, -0.93, 0.3], [0.2, -0.12, 0.97], true); setLimb(av.arms[1], av.elbows[1], [0.2, -0.93, 0.3], [-0.2, -0.12, 0.97], true);
  } else if (type === 'arm' && mate) {
    // 搭肩：高的人手從對方脖子後面繞過去、手掌蓋在對方另一邊的肩膀；另一個人的手繞到對方背後。兩隻手臂一高一低，不會穿過去
    const B = av.real?.B, M = mate.real?.B, i = side > 0 ? 1 : 0, sd = side > 0 ? 'l' : 'r'; av.spine.rotation.z -= side * 0.03; av.head.rotation.y += side * 0.12;
    if (!B || !M) return;
    av.g.updateMatrixWorld(true); const q = quatOf(av.g), d = (x, y, z) => vec(x * side, y, z).applyQuaternion(q);   // 這裡的 +x＝往對方那邊
    const dh = av.real.T.hip0 - mate.real.T.hip0, over = Math.abs(dh) > 0.01 ? dh > 0 : side > 0;
    if (over) armTo(av, i, worldOf(M['upperarm_' + sd]).add(d(-0.12, 0.12, -0.05)), d(0, 0.5, -1), d(0.75, -0.5, 0.45), d(-0.35, -0.8, -0.2));
    else armTo(av, i, worldOf(M.spine_02).add(d(0.02, -0.06, -0.19)), d(-0.1, -0.5, -1), d(1, -0.05, 0.12), d(0, 0, 1));
  }
}

// 站著等的時候：輕輕呼吸、重心慢慢左右換、偶爾轉頭；每個人的節奏錯開
function idlePose(i, t) {
  const breath = Math.sin(t * 1.7 + i * 1.9), sway = Math.sin(t * 0.55 + i * 2.3), look = Math.sin(t * 0.31 + i * 1.3);
  return { ...AVP.idle, sh: AVP.idle.sh.map(([a, b]) => [a + 0.02 * sway, b + 0.012 * breath]), sp: AVP.idle.sp + 0.012 * breath, lean: 0.018 * sway, tw: 0.03 * look, head: [0.015 * breath, 0.14 * look * Math.abs(look)] };
}

// 腳下貼著地板的軟影子（球館的燈在天花板，影子最深的地方就在腳下）
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(20,10,6,.62)'); r.addColorStop(0.45, 'rgba(20,10,6,.3)'); r.addColorStop(1, 'rgba(20,10,6,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

export function afterReal(av, type, w) { seatPelvis(av, type, w); }
export { emoteDrive, stancePose, aimHands, idlePose, SEAT_Y };   // 給檢查用
// 排球（跟遊戲同一組貼圖、同一種材質）
const BALL_VIS_R = 0.118;
function ballMesh() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_VIS_R, 40, 26), makeBallMaterial(loadBallTextures())); m.castShadow = true; return m;
}

// ---- 2026-12-11 大廳背景改 3D（使用者：畫面鋪滿、背景模糊、鏡頭慢慢繞人；之後還有沙灘、田裡的場地 → 背景跟著場地換）
//   遠的：場地的環繞照片（從遊戲裡拍的，拍照點＝大廳鏡頭 SHOT），貼在「地面投影」的天球上：照片裡的地板攤平在 y＝0，人的腳、影子都踩得準
//   整個背景繞著人慢慢左右轉，看起來像鏡頭在繞
//   12-11 使用者「還是很糊」：環繞照片 360 度只有 4096 px → 畫面上 80 度只剩約 900 px（特寫放大更少）
//     → 電腦版另外拍一張「正前方」高解析照片 plate-<場地>.jpg（5120×2880、水平 100 度，從同一點往 +x 拍），看得到的地方都用它；環繞照片只補邊邊
//   換場地＝換照片：assets/img/lobby/pano-<場地>-m.jpg（環繞 2048×1024）＋plate-<場地>.jpg（電腦）
//   2026-12-12 使用者「讓玩家每次回大廳隨機抽一張地圖在背景顯示」：每次載入大廳（打完回來也是重新載入）抽一張；網址 ?venue=beach／gym 可指定（測試用）
//   2026-12-12 玩家反映「想要可以切換沙灘跟球館的大廳背景」：大廳換場地鍵（js/lobby-ranked.js）選了就記在這台裝置（po.lobby.venue），沒選過的照舊隨機
//   2026-12-15 使用者「大廳背景球館是錯的，沒有木地板跟體育館的背景」：比賽換成大型體育館、練習換成木地板練球室之後照片沒重拍 → arena（體育館）、wood（練球室）、beach（沙灘）
//     ⚠ 遊戲裡的場地改了樣子，這裡的照片要跟著重拍
const PHOTO_VER = { beach: 4, arena: 2, wood: 2 };   // 12-22 使用者「大廳的背景除了雪地都要重拍」：體育館、練球室照現在的網子重拍；沙灘「沙灘好了，可以重拍了」（兩端都是海、島和拱門在海那側）
//   同檔名換照片要加 1（玩家裝置會存舊的）；沙灘 12-15 重拍：球車改成只有練習模式才有、裁判台拿掉、看台觀眾跟體育館一樣
export const LOBBY_VENUES = ['arena', 'wood', 'beach', 'snow'];   // 12-22 使用者「大廳頁面統一 用抽的隨機 每次進出不一樣」：加聖誕雪地（照片 12-22 拍）
const VENUE_Q = new URLSearchParams(location.search).get('venue');
try { localStorage.removeItem('po.lobby.venue'); } catch {}   // 12-22 使用者「拿掉，一律抽」：換場地鍵拿掉，以前選過的也不再固定
export const LOBBY_VENUE = [VENUE_Q].find((v) => LOBBY_VENUES.includes(v)) || LOBBY_VENUES[Math.floor(Math.random() * LOBBY_VENUES.length)];
globalThis.PO_LOBBY_VENUE = LOBBY_VENUE;   // 大廳音樂看這個（js/bgm.js：雪地放聖誕歌）
// 燈光跟場地走：練球室＝球館（src/gym/game/02-render-setup.js），沙灘＝地圖的下午太陽（03-z-map-scene.js mapLight／MAP_SUN）
const VENUE_LIGHTS = {
  arena: { hemi: [0xdce6ff, 0x6e5a50, 0.85], sun: [0xfff8ec, 2.45], sunAt: [2.2, 14, 3.2], fill: 1.35, gain: 1, con: 1 },   // con＝1：照片對比不再拉（會把暗暗的觀眾席壓成全黑）；燈光＝03-z-map-arena.js arenaLight
  wood: { hemi: [0xfffaf0, 0xb9ad9a, 1], sun: [0xfff4e2, 1], sunAt: [4.8, 12, 6.4], fill: 0.85 },
  snow: { hemi: [0x8fb0e6, 0xb9c9e2, 1.05], sun: [0xcfddff, 1.55], sunAt: new THREE.Vector3(-26, 40, -34).normalize().multiplyScalar(16).toArray(), fill: 1.0 },   // 同 03-z-map-snow.js snowLight
  beach: { hemi: [0xcaddf2, 0xf0d4ac, 1], sun: [0xffd9ae, 2.4], sunAt: new THREE.Vector3(-0.62, 0.3, -0.62).normalize().multiplyScalar(16).toArray(), fill: 0.45 },
};
// 2026-12-12 使用者「會轉動的背景後面柱子會歪掉」：以前繞人（-7.5）轉＝鏡頭換位置看照片，照片下半當地板攤平，柱子下半截被拉歪；
//   試過照深度立起來，照片只有一層、柱子後面沒拍到，邊邊一定拉出殘影 → 改成繞拍照點原地轉（只是轉頭，照片怎麼轉都不變形）
const PIVOT = new THREE.Vector3(SHOT.x, 0, 0);
const PLATE_TAN = new THREE.Vector2(Math.tan(50 * Math.PI / 180), Math.tan(50 * Math.PI / 180) * 2880 / 5120);   // 正前方照片的水平／垂直半角 tan（拍照設定，改照片要一起改）
function groundSky(height, radius) {   // three.js GroundedSkybox 同一套算法：下半球照拍照高度攤平成地板
  const geo = new THREE.SphereGeometry(radius, 128, 64); geo.scale(1, 1, -1);
  const pos = geo.attributes.position, v = new THREE.Vector3(), y1 = -height * 1.5;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < 0) { v.multiplyScalar(v.y < y1 ? -height / v.y : 1 - (v.y * v.y) / (3 * y1 * y1)); v.toArray(pos.array, i * 3); } }
  const mat = new THREE.ShaderMaterial({
    uniforms: { mapS: { value: null }, mapP: { value: null }, hasP: { value: 0 }, tanP: { value: PLATE_TAN }, gain: { value: 1.16 }, con: { value: 1.1 }, ready: { value: 0 } },
    depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D mapS; uniform sampler2D mapP; uniform float hasP; uniform vec2 tanP; uniform float gain; uniform float con; uniform float ready; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
        vec2 p = clamp(vec2(d.z, d.y) / max(d.x, 0.05) / tanP, -1.0, 1.0);   // 正前方照片：相機往 +x 看，右邊＝+z
        float e = hasP * step(0.05, d.x) * (1.0 - smoothstep(0.9, 1.0, abs(p.x))) * (1.0 - smoothstep(0.9, 1.0, abs(p.y)));
        vec4 c = mix(texture2D(mapS, uv), texture2D(mapP, p * 0.5 + 0.5), e); c.rgb *= gain;
        float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb = mix(vec3(l), c.rgb, 1.1); c.rgb = pow(clamp((c.rgb - 0.45) * con + 0.45, 0.0, 1.0), vec3(0.85));   // 照片對比拉回來一點（拍照時的調色偏平）；12-11 使用者「光線有點太暗」→ 整體提亮、暗部多提一點
        gl_FragColor = vec4(mix(vec3(0.043, 0.106, 0.227), c.rgb, ready), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = -10; m.frustumCulled = false; return m;
}
function glowTexture() {   // 人背後的光：暖色、中間亮、往外淡掉
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');   // 正方形畫圓、平面拉長成橢圓：邊緣一定是 0，不會看到方框
  const r = g.createRadialGradient(128, 128, 2, 128, 128, 128); r.addColorStop(0, 'rgba(255,220,160,.85)'); r.addColorStop(0.3, 'rgba(255,184,28,.4)'); r.addColorStop(0.7, 'rgba(255,120,40,.08)'); r.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function lobbyCourt(old) {
  const canvas = document.createElement('canvas'); canvas.className = old.className; canvas.setAttribute('aria-label', old.getAttribute('aria-label') || ''); old.replaceWith(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  canvas.addEventListener('webglcontextlost', () => { if (!dead) globalThis.errReport?.note('gl', document.hidden ? '大廳 WebGL 被瀏覽器收回（切到背景）' : '大廳 WebGL 被瀏覽器收回（顯示記憶體不足）'); });   /* 12-23 手機當掉：大廳被收回以前沒有紀錄（自己關掉的不算） */
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.22;   // 12-11 使用者「光線有點太暗」：人也亮一點（1.05→1.22）
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(SHOT.fov, SHOT.aspect, 0.1, 60);
  camera.position.set(SHOT.x, SHOT.y, 0); camera.lookAt(SHOT.tx, SHOT.ty, 0);
  // 燈光跟球館一樣（src/gym/game/02-render-setup.js 的 hemi／sun／fill），人的明暗才跟照片一致
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(0xfff0e0); scene.add(hemi);   /* 12-26 補光從鏡頭這邊來：人換成新受光（look-shade.js）後暗面比較深，主燈又多半在人背後 → 補光調亮、調暖，衣服正面和臉才不會灰灰的（VENUE_LIGHTS 的 fill 比球館大） */
  const venueLight = (v) => { const L = VENUE_LIGHTS[v]; hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2]; sun.color.setHex(L.sun[0]); sun.intensity = L.sun[1]; sun.position.set(-6.5 + L.sunAt[0], L.sunAt[1], L.sunAt[2]); fill.intensity = L.fill; };
  venueLight(LOBBY_VENUE); sun.target.position.set(-6.5, 0, 0); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  fill.position.set(-40, 30, -30); scene.add(sun, sun.target, fill);
  // 2026-12-10 大廳特寫：人背後（球網那邊）打一道暖色亮邊，把人從背景切出來
  const rim = new THREE.DirectionalLight(0xffcf94, 1.6); rim.position.set(-2.5, 4.5, 2.2); rim.target.position.set(-7.4, 1.1, 0); scene.add(rim, rim.target);
  // 3D 背景（照片載好前是深藍，載好淡入）
  const env = new THREE.Group(); env.position.copy(PIVOT); scene.add(env);
  const sky = groundSky(SHOT.y, 30); sky.position.set(SHOT.x - PIVOT.x, SHOT.y, -PIVOT.z); env.add(sky);
  const skyU = sky.material.uniforms, mobileTex = matchMedia('(pointer: coarse)').matches;
  let skyT0 = 0, venue = LOBBY_VENUE, venueGen = 0;
  const loadVenue = (v) => { const my = ++venueGen, TL = new THREE.TextureLoader(), tex = (url) => new Promise((ok) => TL.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => ok(null)));
    // 12-11 使用者手機截圖「背景好糊」：手機只有環繞照片（整圈 2048 px）、特寫一放大就糊 → 手機也用正前方照片，縮成 2560×1440（約 15 MB 顯示記憶體，電腦版 5120）
    const plateUrl = mobileTex ? (renderer.capabilities.maxTextureSize >= 2560 ? `assets/img/lobby/plate-${v}-m.jpg?v=${PHOTO_VER[v] || 1}` : null) : renderer.capabilities.maxTextureSize >= 5120 ? `assets/img/lobby/plate-${v}.jpg?v=${PHOTO_VER[v] || 1}` : null;
    return Promise.all([tex(`assets/img/lobby/pano-${v}-m.jpg?v=${PHOTO_VER[v] || 1}`), plateUrl ? tex(plateUrl) : null]).then(([s, p]) => {
      if (dead || my !== venueGen || !s) { s?.dispose(); p?.dispose(); return false; }   // 連按換場地：只用最後一次
      const first = !skyU.mapS.value; skyU.mapS.value?.dispose(); skyU.mapP.value?.dispose();
      skyU.mapS.value = s; skyU.mapP.value = p; skyU.hasP.value = p ? 1 : 0; skyU.gain.value = VENUE_LIGHTS[v].gain ?? 1.16; skyU.con.value = VENUE_LIGHTS[v].con ?? 1.1; venueLight(v); venue = v;
      skyT0 = performance.now() - (first ? 0 : 250);   // 換場地：暗一下再亮（第一次從深藍淡入）
      canvas.closest('#home-page')?.classList.add('pano-on'); changed(); return true;
    }); };
  loadVenue(LOBBY_VENUE);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.14 }));
  glow.renderOrder = -5; scene.add(glow);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.34 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(-6, 0.002, 0); floor.receiveShadow = true; scene.add(floor);
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.visible = false; scene.add(m); return m; };
  const blobGeo = new THREE.PlaneGeometry(1.05, 0.85), blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false });
  const ringMat = (opacity) => new THREE.MeshBasicMaterial({ color: '#E5B869', transparent: true, opacity, depthWrite: false, toneMapped: false });
  const selfRing = flat(new THREE.RingGeometry(0.46, 0.53, 72), ringMat(0.85), 0.006);   // 自己腳下的香檳金圈
  const spotGeo = new THREE.RingGeometry(0.34, 0.38, 48), spotMat = ringMat(0.5);          // 空位：地上畫一個小圈
  const blobs = [], rings = [];

  const ballSrc = ballMesh();
  let party = [], keys = [], stances = [], spots = [], gen = 0, raf = 0, last = 0, settle = 0, dead = false, dirty = true, drag = null;
  const changed = () => { dirty = true; settle = performance.now() + 1200; };   // 換人、換站位、換姿勢：接下來 1.2 秒一定要畫完（開著視窗、減少動態效果時平常不畫，會停在擺到一半的樣子）
  const yaws = [], acts = [];   // 每個人另外轉的角度、正在做的炫技 { key, dir, t0, dur }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const api = { onSelfYaw: null };

  const joints = (a) => a._joints || (a._joints = [a.spine, a.head, ...a.arms, ...a.elbows, ...a.legs, ...a.knees, ...(a.feet || [])]);
  function pose(i, now, dt) {
    const a = party[i], s = spots[i]; if (!a || !s) return;
    const st = stances[i] || { type: 'stand' }, mate = st.mate != null ? party[st.mate] : null, ms = st.mate != null ? spots[st.mate] : null;
    if (acts[i] && now - acts[i].t0 >= acts[i].dur * 1000) acts[i] = null;
    const act = acts[i], busy = act || (st.mate != null && acts[st.mate]);   // 搭肩的其中一個在炫技：另一個先把手放下來，做完再搭回去
    const turned = st.mate != null && (Math.abs(yaws[i] || 0) > 0.15 || Math.abs(yaws[st.mate] || 0) > 0.15);   // 有人轉身：先放手，轉回正面再搭
    const type = busy || turned || (st.type === 'arm' && !mate) ? 'stand' : st.type;
    // 位置：換站位（例如走過去搭肩）時平滑移過去
    const move = a._at ? 1 - Math.exp(-dt * 7) : 1, at = a._at || (a._at = { x: s.x, z: s.z, yaw: null });
    at.x += (s.x - at.x) * move; at.z += (s.z - at.z) * move;
    const fz = ms ? (s.z + ms.z) / 2 : s.z, yaw = Math.atan2(SHOT.x - s.x, -fz * 0.8) + (yaws[i] || 0);   // 面向鏡頭；搭肩的兩個人朝同一個方向
    at.yaw = at.yaw == null || st.mate == null || turned ? yaw : at.yaw + (yaw - at.yaw) * move;
    a.g.position.set(at.x, 0, at.z); a.g.rotation.set(0, at.yaw, 0);
    // 這一格要擺的姿勢
    let ges = null;   // 比讚、拍手、掛電話、嘲諷的手（avatar-real.js gesOnHand）
    const t = act ? (now - act.t0) / 1000 : -1, rest = still.matches ? AVP.idle : idlePose(i, now / 1000);
    if (t >= 0 && EMO_KEYS[act.key]) { const P = emoKeySample(act.key, t, act.dir).pose; emoteDrive(a, P); if (P.ges) ges = { k: P.ges, t, w: 1, mv: 0 }; }   // 有關鍵影格的（浪子、狗熊、搖頭晃腦、閃身）照影格播；只播姿勢，人留在站位上
    else if (t >= 0) { const w = Math.max(0, Math.min(1, t / 0.15, (act.dur - t) / 0.25)); emoteDrive(a, avMix(rest, emoPose(act.key, t), w)); if (GES_SEC[act.key]) ges = { k: act.key, t, w, mv: 0 }; }
    else emoteDrive(a, rest); a._ges = ges;
    if (type !== 'stand') stancePose(a, type, mate, ms ? Math.sign((ms.z - s.z) * -Math.sin(at.yaw)) || 1 : 0, (type === 'wide') === (s.z > 0) ? 1 : -1);
    a._handW = (a._handW || 0) + ((type !== 'stand' && type !== 'ball' ? 1 : 0) - (a._handW || 0)) * (1 - Math.exp(-dt * 9));
    // 換動作（坐下、站起來、炫技完回到原本的姿勢）平滑接過去；接好之後完全照目標，炫技才不會糊掉
    const mode = `${type}:${act && t >= 0 ? act.t0 : ''}`; if (a._mode !== mode) { a._modeT = a._mode == null ? -1e9 : now; a._mode = mode; }
    const f = now - a._modeT > 550 ? 1 : 1 - Math.exp(-dt * 10), J = joints(a), prev = a._prev || (a._prev = J.map(j => j.quaternion.clone()));
    J.forEach((j, n) => { prev[n].slerp(j.quaternion, f); j.quaternion.copy(prev[n]); });
    // 坐下的高度（髖離地多高）也平滑
    a._seat = (a._seat || 0) + ((SIT_TYPES.includes(type) ? 1 : 0) - (a._seat || 0)) * (a._modeT < 0 ? 1 : 1 - Math.exp(-dt * 8));
    const hip = a.real?.T?.hip0; a.realSeat = hip && a._seat > 0.01 ? hip + (SEAT_Y - hip) * a._seat : null;
    a._type = type; if (SIT_TYPES.includes(type)) a._seatType = type;
  }
  // 拿球：球放在兩隻手中間；炫技時先收起來，做完再拿出來
  function holdBall(a) {
    const B = a.real?.B, on = a._type === 'ball' && B && now_() - a._modeT > 350;
    if (!a._ball) { if (!on) return; a._ball = ballSrc.clone(); a._ball.rotation.set(0.4, a.g.id, 0.2); scene.add(a._ball); }
    a._ball.visible = !!on; if (!on) return;
    B.middle_01_l.getWorldPosition(HL); B.middle_01_r.getWorldPosition(HR); a._ball.position.copy(HL).add(HR).multiplyScalar(0.5);
  }
  const HL = new THREE.Vector3(), HR = new THREE.Vector3(), now_ = () => performance.now();
  // 12-10 錯誤紀錄：手機在大廳也會被收回 WebGL（顯示記憶體不足）→ 手機最多 1.5 倍（3 倍螢幕的 iPhone 以前畫 2 倍，畫面多 78%）
  const PR_MAX = matchMedia('(pointer: coarse)').matches ? 1.5 : 2, GLC = renderer.getContext();
  function size() {
    const W = canvas.clientWidth, H = canvas.clientHeight, pr = Math.min(PR_MAX, (devicePixelRatio || 1) * Math.max(1, canvas.getBoundingClientRect().width / (W || 1)));   // 大視窗時大廳整頁放大（CSS zoom）：解析度跟著加，人才不會糊
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    // 12-11 電腦版 16:9 安全區：畫布比舞台大（往四周伸到整個螢幕），舞台那塊照原本算，多出來的地方是同一個鏡頭看得更廣
    const P = canvas.parentElement, W0 = P?.clientWidth || W, H0 = P?.clientHeight || H, mx = Math.max(0, -canvas.offsetLeft), my = Math.max(0, -canvas.offsetTop);
    const v = coverView(W0, H0); renderer.setSize(W, H, false);
    camera.setViewOffset(v.pw, v.ph, v.x - mx, v.y - my, W, H);   // 跟背景照片 cover 的裁切完全一樣
  }
  function draw(now, dt) {
    dirty = false; size();
    for (let i = 0; i < Math.max(spots.length, blobs.length); i++) {
      const b = blobs[i] || (blobs[i] = flat(blobGeo, blobMat, 0.004)), r = rings[i] || (rings[i] = flat(spotGeo, spotMat, 0.005)), s = spots[i];
      b.visible = !!(s && party[i]); b.scale.setScalar(SIT_TYPES.includes(stances[i]?.type) ? 1.35 : 1); r.visible = !!(s && !party[i] && i > 0 && party.length);
      if (s) { const at = party[i]?._at || s; b.position.set(at.x, 0.004, at.z); r.position.set(s.x, 0.005, s.z); }
    }
    selfRing.visible = !!(spots[0] && party[0]); if (spots[0]) selfRing.position.set(spots[0].x, 0.006, spots[0].z);
    // 背景：照片淡入、慢慢左右擺（約 26 秒一趟、±9 度，繞拍照點轉＝鏡頭原地轉頭，照片不會變形）；減少動態效果時不擺
    if (skyU.mapS.value) skyU.ready.value = Math.min(1, (now - skyT0) / 600);
    env.rotation.y = still.matches ? 0 : 0.16 * Math.sin((now / 1000) * (Math.PI * 2 / 26));
    // 人背後的光：照在場上的人中間，寬度跟著人數
    const on = spots.filter((s, i) => s && party[i]); glow.visible = on.length > 0;
    if (on.length) { const xs = on.map(s => s.x), zs = on.map(s => s.z), w = Math.max(2.6, Math.max(...zs) - Math.min(...zs) + 2.2);
      glow.position.set(Math.max(...xs) + 1.6, 1.45, (Math.max(...zs) + Math.min(...zs)) / 2); glow.scale.set(w, 3.6, 1); glow.lookAt(camera.position.x, 1.45, camera.position.z); }
    party.forEach((a, i) => { a.g.visible = !!spots[i]; if (a._ball) a._ball.visible = false; if (spots[i]) { if (!a._mode) for (let n = 0; n < 4; n++) { pose(i, now, dt); syncReal(a, dt); seatPelvis(a, a._seatType, a._seat || 0); }   /* 手的位置照身體上一次的位置算：第一次出現先算幾次，不會閃一下沒擺好的樣子 */ pose(i, now, dt); syncReal(a, dt); seatPelvis(a, a._seatType, a._seat || 0); aimHands(a, a._handW || 0); holdBall(a); } });
    renderer.render(scene, camera);
  }
  // 每秒最多 30 張；看不到（別的分頁、別的頁面、開著視窗）就不畫
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (document.hidden || !canvas.clientWidth || !canvas.clientHeight || GLC.isContextLost()) { dirty = true; last = now; return; }   /* 被收回時不畫（畫了 three.js 讀不到編譯結果會丟錯），還回來再畫 */
    const moving = acts.some(Boolean) || (!still.matches && !document.querySelector('dialog[open]'));
    if (!dirty && ((!moving && now > settle && skyU.ready.value >= 1) || now - last < 32)) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; draw(now, dt);
  }
  raf = requestAnimationFrame(loop);

  canvas.style.cursor = 'grab'; canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw: yaws[0] || 0 }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; yaws[0] = drag.yaw + (e.clientX - drag.x) * 0.012; api.onSelfYaw?.(yaws[0], false); dirty = true; });
  const up = () => { if (drag) { api.onSelfYaw?.(yaws[0] || 0, true); changed(); } drag = null; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('dblclick', () => { yaws[0] = 0; api.onSelfYaw?.(0, true); changed(); });   // 點兩下轉回正面

  return Object.assign(api, {
    setSpots(list, poses = []) { spots = list; stances = poses; changed(); },
    setYaw(i, v) { if (!Number.isFinite(v)) return; yaws[i] = v; changed(); },
    playEmote(i, key, dir = 1) { if (!party[i]) return; settle = performance.now() + 5000; acts[i] = { key, dir, t0: performance.now() + (party[i]._seat > 0.5 ? 450 : 0),   /* 坐著的人先站起來再炫技 */ dur: EMO_KEYS[key] ? emoKeyDuration(key) : GES_SEC[key] ? GES_SEC[key] : key === 'hi5' ? 2.5 : 1.1 }; dirty = true; lobbyEmoVoice(key, acts[i].t0 - performance.now(), acts[i].dur); if (key === 'clap') lobbyClap(acts[i].t0 - performance.now(), acts[i].dur); },
    setParty(members) {   // 新角色模型、頭都載好才換上（換之前先留著上一組，不會閃）
      const seq = ++gen;
      preloadReal().catch(() => {}).then(() => {
        if (dead || seq !== gen) return;
        // 同一個人、外觀和球衣都沒變就沿用（有人加入時其他人不會重新載入、動作也不會斷）
        const pool = new Map(keys.map((k, i) => [k, party[i]])), want = members.map((m, i) => {
          const look = m.look || myLookCode(), kit = i === 0 ? lobbyKit() : wornFromNet(m.tj) || 'orange';   // 12-11 使用者：隊友也要看到你穿的球衣（以前隊友一律畫橘色）
          return { look, kit, key: `${m.id || i}|${look}|${JSON.stringify(kit)}` };
        });
        const next = want.map(w => pool.get(w.key) || makePlayer(decodeLook(w.look), w.kit, 1));   // 1＝實際身高
        return Promise.all(next.map(realReadyOf)).then(() => {
          if (dead || seq !== gen) return;
          party.forEach((a, i) => { if (next.includes(a)) return; scene.remove(a.g); if (a._ball) scene.remove(a._ball); });   // 模型資源可能共用：只移除節點，不 dispose
          const moved = next.map(a => party.indexOf(a)), oldYaw = [...yaws], oldAct = [...acts];
          next.forEach((a, i) => { yaws[i] = moved[i] < 0 ? 0 : oldYaw[moved[i]]; acts[i] = moved[i] < 0 ? null : oldAct[moved[i]]; scene.add(a.g); });   // 有人離開、順序變了：方向和炫技跟著本人
          yaws.length = acts.length = next.length; party = next; keys = want.map(w => w.key); changed();
        });
      }).catch((e) => console.warn('[大廳] 角色載入失敗', e));
    },
    redraw() { dirty = true; },
    getVenue() { return venue; },   /* 不能寫成 get：Object.assign 只會抄當下的值 */
    setVenue(v) { return LOBBY_VENUES.includes(v) ? loadVenue(v) : Promise.resolve(false); },
    dispose() {
      dead = true; cancelAnimationFrame(raf);
      for (const g of [floor.geometry, blobGeo, selfRing.geometry, spotGeo, sky.geometry, glow.geometry]) g.dispose();
      skyU.mapS.value?.dispose(); skyU.mapP.value?.dispose(); sky.material.dispose(); glow.material.map.dispose(); glow.material.dispose();
      for (const m of [floor.material, blobMat, selfRing.material, spotMat]) m.dispose();
      ballSrc.geometry.dispose(); ballSrc.material.map.dispose(); ballSrc.material.normalMap.dispose(); ballSrc.material.roughnessMap.dispose(); ballSrc.material.dispose(); blobMat.map.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  });
}

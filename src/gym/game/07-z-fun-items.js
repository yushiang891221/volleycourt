// ---- 道具模式（2026-12-07 使用者）：自訂房間房主選「道具」。每一球每人隨機拿 1 個（AI 也有）；死球（有人得分）就整個重來：手上、場上、飛行中的道具全部清掉再重抽
//   道具模式球速一律「很慢」＝最慢那檔（IT_TS；12-08 使用者：不然節奏太快沒機會用道具），房主設定的球速鎖住；AI 不會一開球就丟，等對面要接球的時候才丟（itAiTick）
//   電腦：R 拿出來（護盾、平底鍋按 R 直接用）、看哪裡丟哪裡、左鍵丟出去、再按 R 收回；手機：點道具鈕拿出來、再點一下丟
//   丟的東西一律從網子上面過去、落在對面場地（2026-12-07 使用者）：拋物線過網時比網子高 IT_CLEAR
//   水球：落地炸開，SPLASH_R 內的人畫面糊一大片水 WET_MS；香蕉：落地留 BANANA_MS，踩到滑倒；護盾：擋掉下一個打到自己的道具；平底鍋：PAN_MS 內攔網變寬
//   每台電腦只判斷「自己」有沒有被打到（AI 由房主判斷），打到了再廣播給大家看特效；訊息 fun-item 伺服器只轉送，不用改伺服器
const IT_KINDS = ['water', 'shield', 'banana', 'pan'], IT_AI_KINDS = ['water', 'shield', 'banana'];
const IT_ICON = { water: '💧', shield: '🛡️', banana: '🍌', pan: '🍳' };
const IT_PAN_K = 1.7, IT_GRIP_R = 0.015;   // 平底鍋放大倍數（12-07 使用者：不夠大）
const IT_MAX = 1, IT_TS = 0.55, IT_CLEAR = 0.7, BANANA_MS = 20000, PAN_MS = 8000, WET_MS = 6000, SLIP_MS = 2800, SHIELD_MS = 10000, SPLASH_R = 1.6;   /* 12-07 使用者：水球落地炸開，小範圍內的人都噴到 */   /* 12-07 使用者：隊友一直被泡泡包著 → 護盾只撐 10 秒 */
const IT = { slip: new Map(), aiLast: new Map(), have: [], touch: 0, setKey: null, hold: null, shield: 0, pan: 0, wetT: 0, seq: 0, f: -1, t: 0, sig: '', el: null,
  last: new Map(), ai: new Map(), fly: new Map(), bananas: new Map(), shields: new Map(), pans: new Map(), vis: new Map(), fx: [] };
const IT_V = new THREE.Vector3(), IT_V2 = new THREE.Vector3(), IT_V3 = new THREE.Vector3(), IT_V4 = new THREE.Vector3();
const itR2 = (n) => Math.round(n * 100) / 100, itV3 = (v) => [itR2(v.x), itR2(v.y), itR2(v.z)], itOkV = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
function funPanK() { return FUN.mode === 'items' && IT.pan > performance.now() ? 3.2 : 1; }   // 11-volley-control vbBlockTest 的攔網寬度倍數（12-10 使用者：遮的面積不夠大 → 2.2 改 3.2，約 2.9 m 寬；離網 2 m 內都擋得到）
const itOn = () => FUN.mode === 'items' && VM.on && !!VM.c;
const itMyTeam = () => (VM.on && VM.c ? vmTeamOf(vmMe()) : -1);
const itAiOwner = () => !NET.on || (ROOM ? !!ROOM.isHost : !!VM.host);   // 誰替 AI 拿道具、丟道具、判斷 AI 有沒有被打到
// 現在球是哪一隊碰的：自己算比賽＝VM.touch；伺服器裁判、加入者＝同步來的 VM.tc（2026-12-08 使用者：電腦都不會丟道具 → 以前只看 VM.touch，伺服器裁判時永遠是開局的值；磁鐵也因此不能用）
function itTouch() {
  if (VM.host) return VM.touch;
  const tc = VM.phase === 'rally' ? VM.tc : null, ev = VM.wire && VM.wire.latest && VM.wire.latest.event;
  return tc ? { team: tc[0], n: tc[1], last: ev ? ev.actor : null, blk: tc[1] === 0 } : { team: -1, n: 0, last: null, serve: true };
}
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
  banana: new THREE.MeshStandardMaterial({ color: '#D4A21F', roughness: 0.8, envMapIntensity: 0.4 }), tip: new THREE.MeshStandardMaterial({ color: '#4A2F14', roughness: 0.9 }),   /* 12-07 使用者：太亮不像香蕉 → 偏暗的熟香蕉黃、不反光 */
  pan: new THREE.MeshStandardMaterial({ color: '#26262B', roughness: 0.4, metalness: 0.6 }), handle: new THREE.MeshStandardMaterial({ color: '#7A4A22', roughness: 0.7 }),
  shield: new THREE.MeshBasicMaterial({ color: '#8FF0FF', wireframe: true, transparent: true, opacity: 0.5, depthWrite: false }),   /* 細網格的能量罩（整顆實心的看起來像被水包住） */
  drop: new THREE.MeshBasicMaterial({ color: '#CFEAFF', transparent: true, opacity: 0.9 }),
  aim: new THREE.MeshBasicMaterial({ color: '#FFE14D', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
};
const IT_GEO = { bubble: new THREE.IcosahedronGeometry(0.85, 1), drop: new THREE.SphereGeometry(0.05, 6, 4), ring: new THREE.RingGeometry(0.26, 0.5, 32), splash: new THREE.RingGeometry(SPLASH_R - 0.22, SPLASH_R, 48), disc: new THREE.CircleGeometry(SPLASH_R - 0.22, 48), puddle: new THREE.RingGeometry(0.8, 1, 48) };   /* 遠看貼地很扁：圈要粗 */
// 12-07 使用者：水球要像卡通水球、香蕉要像賽車遊戲那種香蕉皮、平底鍋要有凹下去的鍋子（自己畫，不照抄別的遊戲）
Object.assign(IT_MAT, {
  shine: new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85 }),
  knot: new THREE.MeshStandardMaterial({ color: '#0F4FA8', roughness: 0.3 }),
  peelIn: new THREE.MeshStandardMaterial({ color: '#DCCB8E', roughness: 0.95, envMapIntensity: 0.3 }),
  panIn: new THREE.MeshStandardMaterial({ color: '#3A3D45', roughness: 0.55, metalness: 0.35, side: THREE.BackSide }),   // 鍋子裡面（不沾鍋的深灰）
  panOut: new THREE.MeshStandardMaterial({ color: '#1E1F24', roughness: 0.35, metalness: 0.7, side: THREE.FrontSide }),   // 鍋子外面、鍋底
  rivet: new THREE.MeshStandardMaterial({ color: '#B9BCC4', roughness: 0.3, metalness: 0.9 }),
});
// 平底鍋的鍋身：從鍋底中心往外、往上彎到鍋緣（LatheGeometry 繞 y 軸轉一圈）；鍋口朝 +y、鍋柄朝 +x
const IT_PAN_GEO = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.25, 0.006], [0.285, 0.022], [0.31, 0.05], [0.325, 0.082], [0.33, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
function itMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'water') {   // 圓滾滾的水球：深藍半透明、上面打結、左上一塊亮亮的反光
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), IT_MAT.water); b.scale.set(1, 0.96, 1);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.03, 10), IT_MAT.knot); neck.position.y = 0.112;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), IT_MAT.knot); knot.position.y = 0.132; knot.scale.set(1.2, 0.8, 1.2);
    g.add(b, neck, knot);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), IT_MAT.knot); e.position.set(s * 0.02, 0.15, 0); e.rotation.z = -s * 0.9; g.add(e); }   // 打結的兩片小耳朵
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), IT_MAT.shine); h1.position.set(-0.05, 0.05, 0.075); h1.scale.set(1, 0.6, 0.35); h1.rotation.z = 0.6;
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), IT_MAT.shine); h2.position.set(-0.075, 0.012, 0.075);
    g.add(h1, h2);
  } else if (kind === 'banana') {   // 香蕉皮：中間一截香蕉頭，四片皮往外攤開、尖端翹起來
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.04, 0.07, 12), IT_MAT.banana); c.position.y = 0.04;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.035, 8), IT_MAT.tip); top.position.y = 0.09; top.rotation.z = 0.25;
    const pulp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), IT_MAT.peelIn); pulp.position.y = 0.075; pulp.scale.set(1, 0.5, 1);
    g.add(c, top, pulp);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(), a = i * Math.PI / 2 + (i % 2 ? 0.25 : -0.1); f.rotation.y = a;
      const out = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), IT_MAT.banana); out.scale.set(0.12, 0.02, 0.046); out.position.set(0.11, 0.018, 0);
      const inn = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6), IT_MAT.peelIn); inn.scale.set(0.075, 0.01, 0.024); inn.position.set(0.085, 0.031, 0);   // 裡面米白只露中間一條，外圈黃色看得出是香蕉皮
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), IT_MAT.tip); tip.position.set(0.228, 0.03, 0);
      f.add(out, inn, tip); out.rotation.z = inn.rotation.z = 0.12; f.children.forEach((m) => (m.position.y += (m.position.x - 0.06) * 0.25 * (i % 2 ? 1.2 : 0.8)));   // 越外面越翹
      g.add(f); (g.userData.flaps = g.userData.flaps || []).push(f);
    }
    itPeelDroop(g, 1.05);   // 拿在手上、飛在空中：四片皮往下垂（攤平會像小飛機）；落地才攤開
    g.scale.setScalar(2.0);   // 12-07 使用者：再小一點點
  } else if (kind === 'pan') {   // 平底鍋：有深度的鍋身＋鍋緣＋木頭鍋柄（兩顆鉚釘）；鍋口朝 +y、鍋柄朝 +x
    const outS = new THREE.Mesh(IT_PAN_GEO, IT_MAT.panOut), inS = new THREE.Mesh(IT_PAN_GEO, IT_MAT.panIn);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.011, 8, 40), IT_MAT.panOut); rim.rotation.x = Math.PI / 2; rim.position.y = 0.1;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.036), IT_MAT.panOut); arm.position.set(0.37, 0.085, 0); arm.rotation.z = 0.18;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.36, 12), IT_MAT.handle); h.rotation.z = Math.PI / 2; h.position.set(0.58, 0.1, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), IT_MAT.handle); cap.position.set(0.76, 0.1, 0);
    g.add(outS, inS, rim, arm, h, cap); g.userData.grip = [h, cap];   // 鍋柄：放大鍋子時粗細不跟著變（itPanAxes），拳頭才握得住
    for (const x of [0.43, 0.47]) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), IT_MAT.rivet); r.position.set(x, 0.124, 0); g.add(r); }
    g.children.forEach((c) => (c.position.y -= 0.1));   // 鍋柄高度＝原點（拿鍋柄時鍋子不會偏）
    g.scale.setScalar(IT_PAN_K);
  }
  return g;
}
// ---- 道具音效（12-07 使用者：用道具沒有聲音）：自己合成，跟排球音效走同一條音量（設定裡的「音效」）
//   itSynth 只管把聲音排進某個 AudioContext（錄影時也拿來離線算聲音），itSfx 照位置決定大小聲、左右聲道
const IT_NOISE = new WeakMap();
function itNoiseBuf(ac) { let b = IT_NOISE.get(ac); if (!b) { b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; IT_NOISE.set(ac, b); } return b; }
function itEnv(ac, out, t, dur, g, a = 0.008) { const v = ac.createGain(); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); v.connect(out); return v; }
function itTone(ac, out, t, type, f0, f1, dur, g) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(itEnv(ac, out, t, dur, g)); o.start(t); o.stop(t + dur + 0.03); }
function itNoise(ac, out, t, dur, g, type, f0, f1, q = 1) {
  const n = ac.createBufferSource(), fl = ac.createBiquadFilter(); n.buffer = itNoiseBuf(ac); n.loop = true; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); n.connect(fl).connect(itEnv(ac, out, t, dur, g, 0.006)); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.03);
}
function itSynth(ac, out, t, kind) {
  const ring = (fs, gs, ds) => fs.forEach((f, i) => itTone(ac, out, t, 'sine', f, f * 0.995, ds[i], gs[i]));
  if (kind === 'pull') { itNoise(ac, out, t, 0.12, 0.25, 'bandpass', 800, 2600, 1.5); itTone(ac, out, t, 'sine', 480, 900, 0.09, 0.14); }   // 拿出來：短短的「咻」往上
  else if (kind === 'throw') itNoise(ac, out, t, 0.32, 0.38, 'bandpass', 2200, 450, 0.9);   // 丟出去：風聲往下
  else if (kind === 'splash' || kind === 'splat') {   // 水球破：「啵」＋嘩啦水聲＋幾滴水珠；splat＝砸在自己臉上，更近更大聲
    const k = kind === 'splat' ? 1.4 : 1; itTone(ac, out, t, 'sine', 760, 130, 0.09, 0.5 * k); itNoise(ac, out, t, 0.55, 0.5 * k, 'lowpass', 3600, 500, 0.7);
    for (let i = 0; i < 6; i++) { const f = 1100 + Math.random() * 1500; itTone(ac, out, t + 0.05 + Math.random() * 0.3, 'sine', f, f * 1.6, 0.045, 0.07 * k); }
  } else if (kind === 'net') { itNoise(ac, out, t, 0.22, 0.35, 'bandpass', 2600, 900, 0.8); itTone(ac, out, t, 'sine', 120, 70, 0.14, 0.25);   // 撞網：網子「唰」＋悶悶一下
  } else if (kind === 'peel') { itNoise(ac, out, t, 0.12, 0.3, 'lowpass', 1600, 350); itTone(ac, out, t, 'sine', 230, 140, 0.08, 0.2); }   // 香蕉皮落地：軟軟的「啪」
  else if (kind === 'slip') {   // 踩到香蕉：卡通滑哨往上「咻～」，接著摔在地上「咚」
    itTone(ac, out, t, 'sine', 330, 1500, 0.36, 0.22); itTone(ac, out, t, 'triangle', 330, 1500, 0.36, 0.08);
    itTone(ac, out, t + 0.42, 'sine', 120, 50, 0.22, 0.6); itNoise(ac, out, t + 0.42, 0.16, 0.35, 'lowpass', 500, 150);
  } else if (kind === 'shield') { itTone(ac, out, t, 'triangle', 520, 1040, 0.38, 0.16); itTone(ac, out, t + 0.04, 'sine', 780, 1560, 0.36, 0.1); itNoise(ac, out, t, 0.4, 0.05, 'highpass', 5000); }   // 護盾：亮亮的往上「嗡～」
  else if (kind === 'pop') { itNoise(ac, out, t, 0.25, 0.4, 'highpass', 2800); itTone(ac, out, t, 'square', 1800, 380, 0.15, 0.07); }   // 護盾破
  else if (kind === 'pan') { itNoise(ac, out, t, 0.16, 0.25, 'bandpass', 600, 2400, 1.2); ring([1250, 1990, 2870, 3700].map((f) => f), [0.07, 0.05, 0.035, 0.02], [0.6, 0.5, 0.4, 0.3]); }   // 掏出平底鍋：「咻」＋金屬「鏘～」
  else if (kind === 'bonk') {   // 平底鍋擋到球：響亮的金屬「哐～」＋悶的一下
    ring([380, 1020, 1710, 2480, 3300], [0.36, 0.25, 0.18, 0.12, 0.08], [0.9, 0.65, 0.5, 0.38, 0.26]);
    itTone(ac, out, t, 'sine', 150, 70, 0.13, 0.55); itNoise(ac, out, t, 0.035, 0.45, 'highpass', 1500);
  }
}
const IT_SND_V = new THREE.Vector3();
function itSfx(kind, pos) {
  if (IT.snd) IT.snd.push([kind, performance.now(), pos ? Math.max(0.15, Math.min(1, 1.2 - pos.distanceTo(camera.position) / 20)) : 1]);   /* 錄影用（debug 網址才有）：記下什麼時候響了什麼 */
  if (typeof SFX === 'undefined' || !SFX.on) return;
  try {
    if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SFX.ctx; sfxWake(ac);
    const bus = sfxBus(ac), v = ac.createGain(); let vol = 1, pan = 0;
    if (pos) {
      const d = pos.distanceTo(camera.position); vol = clamp(1.2 - d / 20, 0.15, 1);
      camera.updateMatrixWorld(); IT_SND_V.setFromMatrixColumn(camera.matrixWorld, 0); pan = clamp(IT_SND_V.dot(IT_V.subVectors(pos, camera.position)) / Math.max(1, d), -0.8, 0.8);
    }
    v.gain.value = vol; const sp = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (sp) { sp.pan.value = pan; v.connect(sp).connect(bus.master); } else v.connect(bus.master);
    const wet = ac.createGain(); wet.gain.value = 0.25; v.connect(wet).connect(bus.conv);
    itSynth(ac, v, ac.currentTime + 0.005, kind);
  } catch (e) { /* 不支援就安靜 */ }
}
// ---- 拋物線：起點、終點（世界座標）→ 過網那一點一定比網子高 IT_CLEAR
function itArc(S, T) {
  const [sx] = vmL(S.x, S.z), [tx] = vmL(T.x, T.z), un = Math.abs(sx) / Math.max(0.01, Math.abs(sx) + Math.abs(tx)), q = 4 * un * (1 - un);
  const need = NETS[state.net].h + IT_CLEAR, base = S.y + (T.y - S.y) * un, h = Math.max(0.9, (need - base) / Math.max(0.2, q));
  return { h, dur: 0.6 + Math.hypot(T.x - S.x, T.z - S.z) * 0.045 + h * 0.06 };
}
function itPos(f, u, out) { out.lerpVectors(f.S, f.T, u); out.y = f.S.y + (f.T.y - f.S.y) * u + f.h * 4 * u * (1 - u); return out; }
// 丟出去的路線穿過網子（比網子低、在兩根標誌桿之間）→ 撞網，不能穿過去：掉回丟的人自己這邊（12-07 使用者）
//   每台用同一組 S／T／h 算，結果一樣；落點改成 f.T，水球就在那裡炸、香蕉皮就留在那裡
const IT_NET_BACK = 0.9, IT_NET_HALF = 4.6, IT_R = 0.1;
function itNetPlan(f) {
  const [sx] = vmL(f.S.x, f.S.z), [tx] = vmL(f.T.x, f.T.z); if (sx * tx >= 0) return;
  const u = sx / (sx - tx), P = itPos(f, u, new THREE.Vector3()), [, lz] = vmL(P.x, P.z);
  if (P.y - IT_R > NETS[state.net].h || Math.abs(lz) > IT_NET_HALF) return;
  const back = new THREE.Vector3(f.S.x - f.T.x, 0, f.S.z - f.T.z).normalize(); P.addScaledVector(back, IT_R + 0.04);
  const gy = f.it === 'water' ? 0.12 : 0.04, tl = Math.sqrt(Math.max(0, P.y - gy) / 4.9);
  f.net = { u, P, back, tl }; f.T = P.clone().addScaledVector(back, IT_NET_BACK * tl).setY(gy);
}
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
function itFist(B, sd, out) {   // 新角色握拳時「拳心」（世界座標）：中指三節＋掌心四點的中間，鍋柄從這裡穿過去
  const h = B && B['hand_' + sd], a = B && B['middle_01_' + sd], b = B && B['middle_02_' + sd], c = B && B['middle_03_' + sd]; if (!h || !a || !b || !c) return null;
  h.updateMatrixWorld(true); h.getWorldPosition(IT_HA); a.getWorldPosition(IT_HB);
  out.copy(IT_HA).lerp(IT_HB, 0.55).add(IT_HB).add(b.getWorldPosition(IT_HA)).add(c.getWorldPosition(IT_HA)); return out.multiplyScalar(0.25);
}
// ---- 第三人稱握鍋柄（12-07 使用者：手握的地方穿模、手型怪）：先決定鍋柄在哪、朝哪，再用 IK 把兩隻手臂拉過去，
//   手掌轉成「食指側朝鍋子、手指包住鍋柄」，拳心剛好套在鍋柄上（右手在後、左手在前，隔 IT_GRIP_GAP）
const IT_GRIP_GAP = 0.115, IK_Q = new THREE.Quaternion(), IK_Q2 = new THREE.Quaternion(), IK_M = new THREE.Matrix4(), IK_M2 = new THREE.Matrix4();
const IK_A = new THREE.Vector3(), IK_B = new THREE.Vector3(), IK_C = new THREE.Vector3(), IK_D = new THREE.Vector3(), IK_E = new THREE.Vector3(), IK_F = new THREE.Vector3(), IK_W = new THREE.Vector3(), IK_N = new THREE.Vector3();
function itBoneTurn(b, from, to) {   // 骨頭在世界座標裡轉一下，讓 from 方向變成 to 方向
  IK_Q.setFromUnitVectors(from.normalize(), to.normalize()).multiply(b.getWorldQuaternion(IK_Q2));
  b.quaternion.copy(b.parent.getWorldQuaternion(IK_Q2).invert().multiply(IK_Q)); b.updateMatrixWorld(true);
}
function itArmTo(B, sd, T, pole) {   // 兩節手臂 IK：手腕（hand 骨頭原點）到 T，手肘往 pole 那邊彎
  const u = B['upperarm_' + sd], l = B['lowerarm_' + sd], h = B['hand_' + sd]; u.updateMatrixWorld(true);
  const S = u.getWorldPosition(IK_A), E = l.getWorldPosition(IK_B), H = h.getWorldPosition(IK_C), L1 = S.distanceTo(E), L2 = E.distanceTo(H);
  const d = IK_D.subVectors(T, S); let len = d.length(); d.normalize(); len = clamp(len, Math.abs(L1 - L2) + 0.01, (L1 + L2) * 0.999);
  const a = (L1 * L1 + len * len - L2 * L2) / (2 * len), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const pv = IK_E.subVectors(pole, S); pv.addScaledVector(d, -pv.dot(d)); if (pv.lengthSq() < 1e-8) pv.set(0, -1, 0).addScaledVector(d, d.y); pv.normalize();
  const E2 = IK_F.copy(S).addScaledVector(d, a).addScaledVector(pv, hh);
  itBoneTurn(u, IK_W.subVectors(E, S), IK_N.subVectors(E2, S));
  l.getWorldPosition(IK_B); h.getWorldPosition(IK_C); itBoneTurn(l, IK_W.subVectors(IK_C, IK_B), IK_N.subVectors(T, IK_B));
}
function itHandFrame(B, sd, f, w) {   // 手現在的方向：f＝手腕→中指根、w＝食指根→小指根（跟 f 垂直）
  const H = B['hand_' + sd].getWorldPosition(IK_A); f.subVectors(B['middle_01_' + sd].getWorldPosition(IK_B), H).normalize();
  w.subVectors(B['pinky_01_' + sd].getWorldPosition(IK_B), B['index_01_' + sd].getWorldPosition(IK_C)); w.addScaledVector(f, -w.dot(f)).normalize();
}
function itThumbWrap(B, sd) {   // 大拇指包住鍋柄：拇指根轉到指尖對準食指、中指第二節中間（照參數彎會翹起來像比讚）
  const t1 = B && B['thumb_01_' + sd], t3 = B && B['thumb_03_' + sd], i2 = B && B['index_02_' + sd], m2 = B && B['middle_02_' + sd]; if (!t1 || !t3 || !i2 || !m2) return;
  t1.updateMatrixWorld(true); const P = t1.getWorldPosition(IK_A);
  itBoneTurn(t1, IK_B.subVectors(t3.getWorldPosition(IK_C), P), IK_D.copy(i2.getWorldPosition(IK_C)).lerp(m2.getWorldPosition(IK_E), 0.5).sub(P));
}
const IT_GRIP_HF = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const IT_GH = { W: new THREE.Vector3(), F: new THREE.Vector3(), W2: new THREE.Vector3(), pole: new THREE.Vector3(), T: new THREE.Vector3(), E: new THREE.Vector3() };
function itGripOrient(B, sd, Ft, Wt) {   // 手背方向＝前臂方向（手腕打直），只轉手讓食指根→小指根盡量順著鍋柄；回傳手腕→拳心（世界）
  const h = B['hand_' + sd], [f, w, o] = IT_GRIP_HF; h.updateMatrixWorld(true);
  itHandFrame(B, sd, f, w); itFist(B, sd, o); o.sub(h.getWorldPosition(IK_A));
  const W2 = IT_GH.W2.copy(Wt).addScaledVector(Ft, -Wt.dot(Ft)).normalize();
  IK_M.makeBasis(f, w, IK_C.crossVectors(f, w)); IK_M2.makeBasis(Ft, W2, IK_D.crossVectors(Ft, W2)); IK_M2.multiply(IK_M.transpose());
  const R = IK_Q.setFromRotationMatrix(IK_M2), Qw = IK_Q2.copy(R).multiply(h.getWorldQuaternion(new THREE.Quaternion()));
  o.applyQuaternion(R); h.quaternion.copy(h.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(Qw)); h.updateMatrixWorld(true);
  return o;
}
function itGripHand(B, sd, C, A) {   // 一隻手握在鍋柄上：拳心到 C、食指側朝鍋子（A＝鍋柄往鍋子的方向）
  //   12-07 使用者：手腕多彎一截很怪，手肘到手腕要直的、拳頭抓鍋柄 → 先 IK 再照「真的前臂方向」轉手，來回三次收斂；手腕不彎，只讓鍋柄跟拳頭有一點點斜
  const Wt = IT_GH.W.copy(A).negate(), Ft = IT_GH.F, lo = B['lowerarm_' + sd], h = B['hand_' + sd];
  const pole = IT_GH.pole.copy(B['upperarm_' + sd].getWorldPosition(IK_A)).add(IK_B.set(0, -0.25, 0)).addScaledVector(IT_V6, sd === 'r' ? 0.5 : -0.5);   // 手肘往兩側張開：前臂才會橫著跟鍋柄交叉
  Ft.subVectors(C, lo.getWorldPosition(IK_A)).normalize();
  for (let k = 0; k < 3; k++) {
    const o = itGripOrient(B, sd, Ft, Wt); itArmTo(B, sd, IT_GH.T.copy(C).sub(o), pole);
    Ft.subVectors(h.getWorldPosition(IT_GH.E), lo.getWorldPosition(IK_A)).normalize();
  }
  itGripOrient(B, sd, Ft, Wt); itThumbWrap(B, sd);
}
function itGripIK(av, blk, rear, A) {   // 自己第三人稱拿平底鍋：算鍋柄位置（rear＝右手拳心、A＝往鍋子的方向），兩手 IK 握上去
  const B = av.real && av.real.B; if (!B || !B.upperarm_r || !B.upperarm_l || !B.middle_02_r) return false;
  const F = IT_V4, Rt = IT_V6, S = B.upperarm_r.getWorldPosition(IT_HA).add(B.upperarm_l.getWorldPosition(IT_HB)).multiplyScalar(0.5);
  //   12-07 使用者：整個還是扭曲 → 鍋柄不能跟前臂同方向：拳頭放在身體中線前面，手肘往兩側張開，前臂橫著跟鍋柄交叉
  if (blk) { rear.copy(S).addScaledVector(F, 0.3).add(IK_A.set(0, 0.1, 0)).addScaledVector(Rt, (walk.blkShift || 0) * 0.6); A.set(0, 0.95, 0).addScaledVector(F, 0.15).normalize(); }   // 攔網：兩個拳頭在臉前面、鍋柄直立，鍋子在頭頂上；滑鼠左右整組移
  else { rear.copy(S).addScaledVector(F, 0.3).add(IK_A.set(0, -0.32, 0)); A.copy(F).multiplyScalar(0.8).add(IK_A.set(0, 0.6, 0)).normalize(); }   // 拿著：拳頭在肚子前面，鍋柄往前上斜
  itGripHand(B, 'r', rear, A); itGripHand(B, 'l', IK_D.copy(rear).addScaledVector(A, IT_GRIP_GAP).clone(), A);
  return true;
}
// ---- 水球兩手捧著（12-07 使用者：要雙手拿）：第三人稱像界外球那樣兩手把水球舉到頭上，兩隻手掌貼在水球兩側
const IT_CR_R = 0.13;   // 手掌心離水球中心多遠（水球半徑 0.11＋手掌厚度）
function itCradleHand(B, sd, P, Ft, Wt, pole) {   // 手掌心到 P、手指朝 Ft、食指根→小指根朝 Wt
  const h = B['hand_' + sd], [f, w, o] = IT_GRIP_HF; h.updateMatrixWorld(true);
  itHandFrame(B, sd, f, w); o.copy(B['middle_01_' + sd].getWorldPosition(IK_A)).sub(h.getWorldPosition(IK_B)).multiplyScalar(0.6);   // o＝手腕→掌心
  Wt.addScaledVector(Ft, -Wt.dot(Ft)).normalize();
  IK_M.makeBasis(f, w, IK_C.crossVectors(f, w)); IK_M2.makeBasis(Ft, Wt, IK_D.crossVectors(Ft, Wt)); IK_M2.multiply(IK_M.transpose());
  const R = IK_Q.setFromRotationMatrix(IK_M2).clone(), Qw = R.clone().multiply(h.getWorldQuaternion(IK_Q2));
  o.applyQuaternion(R); itArmTo(B, sd, IK_E.copy(P).sub(o).clone(), pole);
  h.quaternion.copy(h.parent.getWorldQuaternion(IK_Q2).invert().multiply(Qw)); h.updateMatrixWorld(true);
}
function itCradle(av, out) {   // 自己第三人稱拿水球：兩手 IK 捧住，回傳水球中心
  const B = av.real && av.real.B, H = av.real && av.real.T && av.real.T.hands && av.real.T.hands.set; if (!B || !B.upperarm_r || !B.upperarm_l || !H) return null;
  for (const sd of ['l', 'r']) { const q = H[sd]; [...['index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${sd}`)), ...[1, 2, 3].map((i) => `thumb_0${i}_${sd}`)].forEach((n, j) => { if (B[n] && q[j]) B[n].quaternion.copy(q[j]); }); }   // 手指微彎貼著水球
  av.g.getWorldDirection(IT_V4); IT_V4.y = 0; IT_V4.normalize(); const F = IT_V4, Rt = IT_V6.set(-F.z, 0, F.x);
  const S = B.upperarm_r.getWorldPosition(IT_HA).add(B.upperarm_l.getWorldPosition(IT_HB)).multiplyScalar(0.5);
  out.copy(S).add(IK_A.set(0, 0.5, 0)).addScaledVector(F, 0.03);   // 舉在頭頂上（低一點會陷進頭髮）
  for (const [sd, k] of [['r', 1], ['l', -1]]) {
    const P = IT_V5.copy(out).addScaledVector(Rt, k * IT_CR_R).clone(), Ft = new THREE.Vector3(0, 1, 0).addScaledVector(F, 0.25).addScaledVector(Rt, -k * 0.35).normalize();
    const pole = B['upperarm_' + sd].getWorldPosition(new THREE.Vector3()).addScaledVector(Rt, k * 0.4).addScaledVector(F, 0.3);   // 手肘往外前
    itCradleHand(B, sd, P, Ft, IT_X.copy(F).multiplyScalar(IT_CR_W), pole);
  }
  return out;
}
const IT_CR_W = 1;   // 食指根→小指根的方向：+1＝朝前（掌心朝水球）；看起來掌心朝外就改 -1
function itPinch(av, out) {   // 第三人稱右手握拳捏住香蕉皮蒂頭，回傳拳心
  const R = av.real, B = R && R.B, H = R && R.T && R.T.hands && R.T.hands.grip; if (!B || !H) return itHandR(av, out);
  [...['index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_r`)), ...[1, 2, 3].map((i) => `thumb_0${i}_r`)].forEach((n, j) => { if (B[n] && H.r[j]) B[n].quaternion.copy(H.r[j]); });
  B.hand_r.updateMatrixWorld(true); itThumbWrap(B, 'r'); return itFist(B, 'r', out) || itHandR(av, out);
}
function itFpFist(sd, out) { const B = typeof FP_REAL !== 'undefined' && FP_REAL.R && FP_REAL.R.B; itThumbWrap(B, sd); return itFist(B, sd, out); }   // 第一人稱新角色的拳頭
function itGripFingers(av) {   // 第三人稱：自己的新角色兩手握拳（driveReal 擺完手指之後蓋掉；itTick 在畫面前才跑）
  const R = av.real, H = R && R.T && R.T.hands && R.T.hands.grip; if (!H) return false;
  for (const sd of ['l', 'r']) { const q = H[sd], nm = [...['index', 'middle', 'ring', 'pinky'].flatMap((f) => [1, 2, 3].map((i) => `${f}_0${i}_${sd}`)), ...[1, 2, 3].map((i) => `thumb_0${i}_${sd}`)]; nm.forEach((n, j) => { if (R.B[n] && q[j]) R.B[n].quaternion.copy(q[j]); }); }
  return true;
}
function itFpFists(rear, front) {   // 握鍋柄：右手在後（鍋柄尾端）、左手在前；新角色載不到就用簡單手臂的姿勢表算
  if (pose !== 'panHold' && pose !== 'panBlock') return false;
  if (itFpFist('r', rear) && itFpFist('l', front)) return true;
  if (!armR.cur || !armL.cur) return false; hands.updateMatrixWorld(true);
  for (const [a, o] of [[armR, rear], [armL, front]]) hands.localToWorld(o.copy(a.cur.w).addScaledVector(a.cur.f, 0.07).addScaledVector(a.cur.n, 0.02));
  return true;
}
// 第一人稱握鍋柄的手（06-interact 的姿勢表，鏡頭座標：x 右、y 上、z 往後）：兩手握拳（js/fp-arms.js 手型 grip），右手在後、左手在前，鍋柄從兩個拳頭中間穿過去
//   拿著：鍋柄朝前上、兩手在畫面下面；攔網：鍋柄朝上、兩手舉到眼睛前面，鍋子在頭上
//   12-07 使用者：手被折了 → 前臂從兩側橫過來跟鍋柄交叉（手肘張開），f 照前臂方向、掌心朝自己，手腕才是直的
POSE.panHold = { R: { e: [0.415, -0.5, -0.36], w: [0.09, -0.42, -0.42], f: [-0.955, 0.235, -0.176], n: [0.124, 0.787, 0.379], c: 1 }, L: { e: [-0.416, -0.44, -0.47], w: [-0.091, -0.36, -0.535], f: [0.955, 0.235, -0.19], n: [-0.118, 0.87, 0.485], c: 1 }, ball: [0, -0.25, -0.5] };   /* 12-08：兩個拳頭左右對齊在畫面正中（以前差 15 cm，鍋子會斜） */
POSE.panBlock = { R: { e: [0.397, -0.14, -0.28], w: [0.097, -0.09, -0.35], f: [-0.96, 0.16, -0.22], n: [-0.16, 0.31, 0.91], c: 1 }, L: { e: [-0.398, -0.02, -0.32], w: [-0.098, 0.03, -0.39], f: [0.96, 0.16, -0.22], n: [0.16, 0.31, 0.91], c: 1 }, ball: [0, 0.2, -0.5] };   // 鍋柄往前上斜，鍋子在畫面上半部看得到
function itFpBoth(out) {   // 第一人稱兩手捧著的東西（POSE.hold 兩手托球的位置）
  if (typeof hands === 'undefined' || !POSE.hold || !POSE.hold.ball) return itFpHand(out, 0.11);
  hands.updateMatrixWorld(true); return hands.localToWorld(out.fromArray(POSE.hold.ball));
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
    camera.updateMatrixWorld(); const blk = !!(walk.air && walk.air.block);
    //   12-07 使用者：手只是張開擺在鍋柄旁邊、根本沒拿 → 兩手握拳（姿勢 panHold／panBlock），鍋柄穿過兩個拳頭：後面的拳頭＝右手，鍋柄往左手的方向伸出去
    //   12-08 使用者：第一人稱鍋子斜斜的 → 鍋柄方向照兩個拳頭連線但拿掉左右分量（畫面上直直的），從兩個拳頭中間穿過；拳頭左右對齊靠 POSE.panHold／panBlock
    if (itFpFists(IT_V2, IT_V3)) { const half = IT_V2.distanceTo(IT_V3) / 2; IT_V5.addVectors(IT_V2, IT_V3).multiplyScalar(0.5); camera.worldToLocal(IT_X.copy(IT_V2)).sub(camera.worldToLocal(IT_V6.copy(IT_V3))).setX(0).normalize().transformDirection(camera.matrixWorld); IT_V2.copy(IT_V5).addScaledVector(IT_X, half); }
    else { itFpGrip(IT_V2); IT_X.set(0, blk ? -1 : -0.3, blk ? -0.15 : 1).normalize().transformDirection(camera.matrixWorld); }
    if (blk) IT_Y.set(0, 0, 1); else IT_Y.set(0, 1, 0.5);   // 攔網：鍋底朝網子（12-07 使用者：用鍋底攔）；拿著：鍋口朝上偏前（看得到鍋裡）
    IT_Y.transformDirection(camera.matrixWorld); IT_V2.addScaledVector(IT_X, 0.05); itPanAxes(m, IT_V2, 1.1);
    if (u < 1) { camera.localToWorld(IT_V5.set(0.7, 0.55, 0.15)); m.position.lerpVectors(IT_V5, m.position, e); m.rotateZ((1 - e) * 2.2); }   // 從右肩後面甩到前面
    itPanNetFix(m, id, IT_V2);   // 掏出來甩的那一下也不能穿網（12-08）
    return;
  }
  const av = itAv(id);
  if (!av) { m.scale.setScalar(IT_PAN_K); m.position.set(h.x, h.y + 0.8, h.z); m.rotation.set(0, rot, -Math.PI / 2); itPanNetFix(m, id, IT_V2.set(h.x, h.y + 0.8, h.z)); return; }
  av.g.getWorldDirection(IT_V4); IT_V4.y = 0; IT_V4.normalize();
  const blk = self ? !!(walk.air && walk.air.block) : itPeerBlock(id), R0 = IT_V6.set(-IT_V4.z, 0, IT_V4.x);
  //   自己（第三人稱）：兩手握拳（IT_POSE.panHold／panBlock 兩手一前一後疊著），鍋柄穿過兩個拳頭；別人、AI 照舊放在兩手中間
  const fist = self && u >= 1 && itGripFingers(av) && itGripIK(av, blk, IT_V2, IT_V3);
  if (fist) IT_X.copy(IT_V3).negate();
  else if (!avHeldBall(av, IT_V2)) { m.visible = false; return; }
  else if (blk) IT_X.set(0, -1, 0).addScaledVector(IT_V4, -0.35).normalize();   // 攔網：兩手舉高，鍋柄往下朝自己＝鍋子在頭上
  else IT_X.copy(IT_V4).negate().addScaledVector(R0, -0.12).setY(0.6).normalize();   // 平常：鍋子在身體前下方（第三人稱不擋視線）
  if (blk) IT_Y.copy(IT_V4).negate(); else IT_Y.set(0, 1, 0).addScaledVector(IT_V4, 0.6);   // 攔網：鍋底朝網子；拿著：鍋口朝上
  if (fist) IT_V2.addScaledVector(IT_X, 0.06);   // 鍋柄尾端留一點在右手後面
  itPanAxes(m, IT_V2, IT_PAN_K);
  if (u < 1) {   // 掏出來：鍋子一開始背在背上（鍋柄從右肩後面翹出來），沿著右肩上方甩到前面
    IT_Q.copy(m.quaternion); IT_V5.copy(m.position);
    const R = IT_V3.set(-IT_V4.z, 0, IT_V4.x);   // 右邊
    IT_X.set(0, 1, 0).addScaledVector(R, -0.35).normalize(); IT_Y.copy(IT_V4);   // 背上：鍋柄朝上偏右肩、鍋底朝後（鍋口貼著背）
    const g = av.g.position; itPanAxes(m, IT_V2, IT_PAN_K); m.position.set(g.x, g.y + 1.25, g.z).addScaledVector(IT_V4, -0.32).addScaledVector(R, 0.12);   // 鍋子中心在背後
    m.position.lerp(IT_V5, e).y += Math.sin(Math.PI * e) * 0.45; m.quaternion.slerp(IT_Q, e);
  }
  itPanNetFix(m, id, IT_V2);   // 掏出來甩的那一下也不能穿網（12-08 使用者：隊友在前排拿著鍋子穿過網子）
}
// 平底鍋不能穿過網子（12-07 使用者：攔網時鍋子穿過網子 → 要往上）：鍋子有一點跑到網子另一邊、又比網子上緣低
//   → 以握的地方為軸把鍋子往上翹（每次 6 度，最多 84 度），直到整支都在自己這邊或越過網子上緣
const IT_PN_GAP = 0.1;   // 鍋子離網子至少多遠（12-10 使用者：自己拿、隊友拿都看到穿網 → 0.03 加大，網子晃動、鍋緣厚度都蓋得住）
const IT_PN = { pts: null, V: new THREE.Vector3(), A: new THREE.Vector3(), Q: new THREE.Quaternion(), G: new THREE.Vector3(), C: new THREE.Vector3() };
function itPanNetPts(m) {   // 鍋子的取樣點（鍋子自己的座標，只算一次）
  if (IT_PN.pts) return IT_PN.pts; const P = []; m.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(m.matrixWorld).invert();
  m.traverse((o) => { const g = o.isMesh && o.geometry && o.geometry.attributes.position; if (!g) return; const st = Math.max(1, Math.floor(g.count / 200));   /* 12-10 使用者：還是穿網 → 取樣點加密（以前每塊 40 點，鍋緣會漏掉） */ for (let i = 0; i < g.count; i += st) P.push(new THREE.Vector3().fromBufferAttribute(g, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv)); });
  return (IT_PN.pts = P);
}
function itPanNetBad(m, sd, top) {   // 有沒有一部分在網子另一邊又低於網子上緣
  m.updateMatrixWorld(true); for (const q of itPanNetPts(m)) { const w = IT_PN.V.copy(q).applyMatrix4(m.matrixWorld), [lx] = vmL(w.x, w.z); if (lx * sd < IT_PN_GAP && w.y < top) return true; } return false;
}
function itPanNetFix(m, id, grip) {
  if (!VM.c) return; const team = vmTeamOf(id); if (team < 0) return;
  const sd = vmSide(team), top = (NETS[state.net] ? NETS[state.net].h : 2.43) + 0.1;   // 12-10：網子上緣的白帶也算，離網至少 IT_PN_GAP
  if (!itPanNetBad(m, sd, top)) return;
  const [ax, az] = vmW(0, -1), [bx, bz] = vmW(0, 1); IT_PN.A.set(bx - ax, 0, bz - az).normalize();   // 跟網子平行的軸
  IT_PN.G.copy(grip); IT_PN.C.copy(m.position).sub(IT_PN.G); const c0 = IT_PN.C.clone();
  const sign = IT_PN.V.copy(IT_PN.A).cross(c0).y > 0 ? 1 : -1;   // 往哪邊轉鍋子中心會往上
  const q0 = m.quaternion.clone();
  for (let i = 1; i <= 14; i++) {
    IT_PN.Q.setFromAxisAngle(IT_PN.A, sign * i * 0.105); m.quaternion.copy(q0).premultiply(IT_PN.Q); m.position.copy(IT_PN.G).add(IT_PN.C.copy(c0).applyQuaternion(IT_PN.Q));
    if (!itPanNetBad(m, sd, top)) return;
  }
  //   2026-12-08 使用者：隊友在前排拿著鍋子還是穿過網子 → 翻到底還不行，整支往自己這邊推（推到最過網的那一點回到網子這邊）
  let pen = 0; m.updateMatrixWorld(true); for (const q of itPanNetPts(m)) { const w = IT_PN.V.copy(q).applyMatrix4(m.matrixWorld), [lx] = vmL(w.x, w.z); if (w.y < top) pen = Math.max(pen, IT_PN_GAP - lx * sd); }
  if (pen > 0) { const [ox, oz] = vmW(0, 0), [px, pz] = vmW(sd, 0); m.position.x += (px - ox) * (pen + 0.02); m.position.z += (pz - oz) * (pen + 0.02); }
}
function itPeerBlock(id) {   // 別人／AI 是不是正在攔網（看姿勢）
  const a = VM.ai.get(id), p = NET.peers.get(id); return (a && a.pose === 9) || (p && p.pose === 9) || false;   // 9＝攔網姿勢（07-net avPoseOf）
}
function itPanBlock() {   // 拿著平底鍋按 B：不跳，站著把鍋子舉高 PAN_BLK_MS（借攔網的狀態：雙手舉高、滑鼠左右移、攔網判定都照舊）
  if (walk.air || walk.sit || walk.serve || walk.paused || walk.spike || walk.jumpPrep || walk.dive || walk.down > 0 || walk.emote?.keyframes) return;
  walk.blkShift = 0; walk.blkAim = 0;
  walk.air = { block: true, pan: true, g: 1e-9, y: 0.001, vy: 0, vx: 0, vz: 0, t: 0, x0: walk.x, z0: walk.z, camK: 0, camT: 1, camOff: 0 };   // 高度 1 mm、幾乎沒重力（g 不能給 0：vbAirStep 會當成沒設、用正常重力）：時間到再讓它落地（落地那段會收手）
  pose = itFP() ? 'panBlock' : 'block'; if (itFP()) hands.visible = true; IT.pblk = performance.now() + PAN_BLK_MS; IT.pblkT0 = IT.panT0;
}
{ const prev = vbJump; vbJump = function (kind) { if (kind === 'block' && FUN.mode === 'items' && IT.pan > performance.now() && itOn()) { itPanBlock(); return; } return prev.apply(this, arguments); }; }   /* 電腦 B 鍵、手機攔網鈕都走 vbJump */
{ const prev = vbBlockTest; vbBlockTest = function (b, h) {   // 站著舉鍋：攔網高度照「鍋子頂端」算（手再往上約 0.9 m）
  const t0 = b.blkT, pan = !!(walk.air && walk.air.pan), y0 = camera.position.y; if (pan) camera.position.y += 1.0;
  try { return prev.call(this, b, h); } finally {
    camera.position.y = y0;
    if (b.blkT !== t0 && IT.pan > performance.now() && FUN.mode === 'items') { itSfx('bonk', b.m ? b.m.position : null); IT.panHit = IT.panT0; if (IT.pblk) IT.pblk = Math.min(IT.pblk, performance.now() + 350); }   // 平底鍋擋到球：「哐」；擋到了這支鍋子才算用掉（舉著的話 0.35 秒後放下收掉）
  }
}; }
function itPanAxes(m, grip, k) {   // IT_X＝鍋柄方向（鍋→手）、IT_Y＝鍋面朝向；手握在鍋柄尾端
  IT_Y.addScaledVector(IT_X, -IT_Y.dot(IT_X)).normalize(); IT_Z.crossVectors(IT_X, IT_Y);
  m.quaternion.setFromRotationMatrix(IT_M4.makeBasis(IT_X, IT_Y, IT_Z)); m.scale.setScalar(k); m.position.copy(grip).addScaledVector(IT_X, -0.73 * k);
  const hg = m.userData.grip; if (hg) { const s = IT_GRIP_R / (0.027 * k); hg[0].scale.set(s, 1, s); hg[1].scale.setScalar(s); }   // 鍋柄粗細固定 IT_GRIP_R（真實鍋柄約 3 公分粗）
}
// 自己丟東西的動作（第三人稱、別台電腦看自己的公仔不會變）：拿著＝右手拉到耳朵後面、左手指前面；丟出去＝右手往前上甩、慢慢收回
const IT_POSE = {
  aim: { sh: [[-2.5, 0.55], [-1.3, 0.2]], el: [1.85, 0.15], hip: [0.02, 0.1], kn: [0.12, 0.2], sp: -0.06, tw: -0.45, arm: 0 },
  aim2: { sh: [[-2.9, 0.35], [-2.9, 0.35]], el: [1.4, 1.4], hip: [0.02, 0.02], kn: [0.12, 0.12], sp: -0.12, tw: 0, arm: 0 },   // 水球：兩手舉過頭（手的位置再由 itCradle 用 IK 對準）
  rel2: { sh: [[-1.9, 0.12], [-1.9, 0.12]], el: [0.15, 0.15], hip: [0.2, 0.2], kn: [0.25, 0.25], sp: 0.25, tw: 0, arm: 0 },   // 水球丟出去：兩手一起往前甩
  rel: { sh: [[-2.6, 0.05], [-0.45, 0.3]], el: [0.15, 0.6], hip: [0.25, 0.05], kn: [0.3, 0.15], sp: 0.22, tw: 0.3, arm: 0 },
  // 平底鍋（12-07 使用者：要真的兩手拿）：兩手併在身體前面一前一後握鍋柄（右手在下／後）；攔網＝兩手併攏舉過頭
  panHold: { sh: [[-0.15, -0.5], [-1.1, -0.45]], el: [1.7, 0.2], hip: [0.03, 0.03], kn: [0.08, 0.08], sp: 0.04, tw: -0.1, arm: 0 },
  panBlock: { sh: [[-1.8, -0.45], [-2.72, -0.3]], el: [1.4, 0], hip: [0.03, 0.03], kn: [0.1, 0.1], sp: -0.04, tw: 0, arm: 0 },
};
function itPanBlockPose(s) { const P = IT_POSE.panBlock; if (!s) return P; const k = s * 1.1; return { ...P, sh: [[P.sh[0][0], P.sh[0][1] + k], [P.sh[1][0], P.sh[1][1] - k]], tw: -k * 0.3 }; }   // 滑鼠左右：兩手一起往那邊（跟 avBlockPose 一樣）
{ const prev = myAvPose; myAvPose = function () {
  const r = prev.apply(this, arguments);
  if (walk.air && walk.air.pan) return [itPanBlockPose(walk.blkShift || 0), 0.55];   // 站著舉鍋
  if (FUN.mode !== 'items' || walk.sit || walk.dive || walk.down > 0 || walk.air || walk.swing || walk.hold || walk.emote || walk.recv || walk.serve || walk.jserve || walk.spike || walk.setQ || walk.setAim || skill.mode) return r;   // 打球的動作優先
  const t = (performance.now() - (IT.thrT || 0)) / 1000;
  if (IT.hold) return [IT.hold === 'water' ? IT_POSE.aim2 : IT_POSE.aim, 0.3];
  const rel = IT.thrK === 'water' ? IT_POSE.rel2 : IT_POSE.rel;
  if (t < 0.12) return [rel, 0.6];
  if (t < 0.45) return [avMix(rel, AVP.idle, (t - 0.12) / 0.33), 0.4];
  if (IT.pan > performance.now() && itOn()) {
    const u = (performance.now() - (IT.panT0 || 0)) / PAN_DRAW_MS, H = IT_POSE.panHold;
    if (u < 1) { const D = IT_POSE.draw || (IT_POSE.draw = { ...H, sh: [[-3.0, 0.35], H.sh[1]], el: [2.3, H.el[1]], tw: -0.25 }); return [avMix(D, H, u * u), 0.75]; }
    return [H, 0.35];
  }
  return r;
}; }
// ---- 瞄準：視線打到地板的點，限制在對面場地裡（水球的落點圈＝炸開的範圍 SPLASH_R）
//   射線從畫面上的準心（#wk-cross）打出去：第三人稱鏡頭不一定對準畫面中間（12-07 試玩：落點跑到底線，跟準心不合）
const IT_RC = new THREE.Raycaster(), IT_NDC = new THREE.Vector2();
function itAimTarget(kind) {   // 12-07 使用者：沒辦法調整丟哪裡 → 以前用準心照到地上的點，抬頭低頭一點點就跳好幾公尺、再抬就停在原地
  //   現在：滑鼠上下＝遠近（低頭丟網前 0.8 m、抬頭丟到底線 9.3 m，中間平順變化），左右＝方向（從自己往看的方向延伸到那個深度）
  const team = itMyTeam(), s = vmSide(team), k = clamp((walk.pitch + 0.5) / 0.8, 0, 1), depth = 0.8 + 8.5 * k;
  const [px, pz] = vmL(walk.x, walk.z), [fx0, fz0] = vbFwd(), [ax, az] = vmL(walk.x + fx0, walk.z + fz0), fx = ax - px, fz = az - pz;
  const lx = -s * depth, gx = (lx - px) * fx > 0.05 ? fx : -s * 0.05, lz = clamp(pz + fz * (lx - px) / gx, -4.3, 4.3);
  const [wx, wz] = vmW(lx, lz); return { T: new THREE.Vector3(wx, kind === 'water' ? 0.12 : 0.04, wz) };
}
let itAimObj = null;
function itAimMeshes() {
  if (itAimObj) return itAimObj;
  const ring = new THREE.Mesh(IT_GEO.ring, IT_MAT.aim); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3;
  const disc = new THREE.Mesh(IT_GEO.disc, new THREE.MeshBasicMaterial({ color: '#9FE3FF', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); ring.add(disc); ring.userData.disc = disc;   // 水球：炸開範圍淡淡塗滿
  itAimObj = { ring, hand: {} }; return itAimObj;   /* 12-07 使用者：軌跡線很醜 → 拿掉，只留落點圈 */
}
function itPeelDroop(m, k) { for (const f of m.userData.flaps || []) f.rotation.z = -k; }   // 香蕉皮四片往下垂多少（弧度）
function itStow() {
  IT.hold = null; IT.aimT = null; IT.handP = null; if (!itAimObj) return;
  for (const o of [itAimObj.ring, ...Object.values(itAimObj.hand)]) if (o.parent) o.parent.remove(o);
}
function itAimTick() {
  const b = VM.ball && VM.ball.m;
  if (!itOn() || itMyTeam() < 0 || walk.hold || RP.on) { itStow(); return; }   /* 12-07 使用者：丟一丟瞄準被取消 → 球靠近不再自動收起來（要打球再按一次 R 收） */
  const M = itAimMeshes(), A = itAimTarget(IT.hold); IT.aimT = A.T;
  const hand = M.hand[IT.hold] || (M.hand[IT.hold] = itMesh(IT.hold)), gk = clamp((performance.now() - (IT.holdT || 0) - 150) / 150, 0, 1);   // 剛拿出來手還在身體後面、離第三人稱鏡頭很近會看起來超大（12-07 使用者）→ 前 0.15 秒先藏起來，再 0.15 秒長到原尺寸
  hand.scale.setScalar((IT.hold === 'banana' ? 0.7 : 1) * (0.3 + 0.7 * gk)); hand.visible = gk > 0;   // 手上的香蕉小一點（地上的放大是為了看得到）
  if (!hand.parent) scene.add(hand); if (!M.ring.parent) scene.add(M.ring);
  const av = itFP() ? null : itAv(vmMe()), two = IT.hold === 'water';   // 水球兩手捧著（12-07 使用者：要雙手拿）
  let hp = itFP() ? (two ? itFpBoth(IT_V2) : itFpHand(IT_V2, 0.11)) : av && (two ? itCradle(av, IT_V2) : IT.hold === 'banana' ? itPinch(av, IT_V2) : itHandR(av, IT_V2));
  if (two && av && !hp) hp = itHandR(av, IT_V2);
  if (hp && av && !(two && av.real)) { av.g.getWorldDirection(IT_V4); if (IT.hold === 'banana') hp.addScaledVector(IT_V4, 0.03).y -= 0.07; else hp.addScaledVector(IT_V4, 0.1).y += 0.05; }   // 香蕉皮：蒂頭捏在拳頭裡、皮往下垂（12-07 使用者：拿在手上穿模）
  if (hp && !av && itFP() && IT.hold === 'banana') hp.y -= 0.05;   // 12-07 使用者：穿模到手裡 → 放在手心前面（拉到耳後時掌心朝前）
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
  if (IT.pan > performance.now()) return;   // 兩手正拿著平底鍋：水球、香蕉等鍋子用完再拿
  IT.hold = kind; IT.holdT = performance.now(); itSfx('pull', null);
}
function itThrow() {
  const kind = IT.hold; if (!kind) return;
  const T = IT.aimT || itAimTarget(kind).T, S = IT.handP ? IT.handP.clone() : itStart(), { h, dur } = itArc(S, T);
  const i = IT.have.indexOf(kind); if (i >= 0) IT.have.splice(i, 1);
  itStow(); IT.thrT = performance.now(); IT.thrK = kind;
  itSend({ k: 'throw', id: vmMe() + ':' + ++IT.seq, it: kind, s: itV3(S), t: itV3(T), h: itR2(h), dur: itR2(dur) });
}
// 12-12 玩家回報：道具鍵 R 不能換 → 照設定裡「道具」那顆鍵（預設 R）
const itKeyIs = (e) => (typeof VBSettings !== 'undefined' && VBSettings.key ? VBSettings.key(e) === 'item' : e.code === 'KeyR');
const itKeyName = () => (typeof VBSettings !== 'undefined' && VBSettings.values?.keys?.item ? VBSettings.keyName(VBSettings.values.keys.item) : 'R');
addEventListener('keydown', (e) => {
  if (!itKeyIs(e) || FUN.mode !== 'items' || !walk.on || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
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
    itNetPlan(f); itPos(f, 0, f.m.position); scene.add(f.m); IT.fly.set(d.id, f); itSfx('throw', f.S);
  } else if (d.k === 'shield') { if (d.on) { IT.shields.set(d.by, now + SHIELD_MS); itSfx('shield', itHead(d.by, new THREE.Vector3())); } else IT.shields.delete(d.by); }
  else if (d.k === 'pan' && d.off) {   // 平底鍋用完：鍋子「噗」一下不見
    const m = IT.vis.get(d.by + '|p'); if (m && m.visible) itBurst(m.position.clone(), '#C9CCD3', 12);
    IT.pans.delete(d.by); if (d.by === vmMe()) IT.pan = 0;
  } else if (d.k === 'pan') { IT.pans.set(d.by, now + PAN_MS); itSfx('pan', itHead(d.by, new THREE.Vector3())); }
  else if (d.k === 'wet' || d.k === 'pop' || d.k === 'slip') {
    { const b = d.bid && IT.bananas.get(d.bid); if (b) itBananaGone(b); }   /* 12-07 使用者：香蕉被踩到（滑倒或打破護盾）才消失，沒人踩就留到死球 */
    const h = itHead(d.by, new THREE.Vector3());
    if (d.k === 'pop') { const tm = vmTeamOf(d.by); for (const id of [...IT.shields.keys()]) if (id === d.by || vmTeamOf(id) === tm) IT.shields.delete(id); if (tm >= 0 && tm === itMyTeam()) IT.shield = 0; for (const [id, st] of IT.ai) if (vmTeamOf(id) === tm) st.shield = 0; if (h) itBurst(h.setY(h.y - 0.5), '#7FE8FF', 22); itSfx('pop', h); }
    else if (d.k === 'wet' && h) { if (!(d.by === vmMe() && itFP())) itBurst(h, '#CFEAFF', 10); if (d.by === vmMe()) itSfx('splat', null); }   // 第一人稱自己被噴：水花碎片會整塊擋在鏡頭前，只留畫面上的水
    else if (d.k === 'slip') { itSfx('slip', d.by === vmMe() ? null : h); if (VM.ai.has(d.by)) itAiSlipStart(d.by); }   // 電腦踩到：每台都畫它摔倒（伺服器裁判時電腦位置是伺服器給的）
  }
}
{ const prev = netOnMessage; netOnMessage = function (t, d, from) { if (t === 'fun-item') { if (from !== NET.me) itRecv(d, from); return; } return prev.call(this, t, d, from); }; }   /* 連線時才 subscribe，所以包一層就好，不用改 07-net */
// ---- 發道具：每局一開始每人 1 個、碰球 5 次補 1 個
function itGive() { if (IT.have.length < IT_MAX) IT.have.push(IT_KINDS[Math.floor(Math.random() * IT_KINDS.length)]); }
function itAi(id) { let s = IT.ai.get(id); if (!s) IT.ai.set(id, (s = { have: [], touch: 0, shield: 0, next: performance.now() + 3000 + Math.random() * 6000 })); return s; }
function itAiGive(id) { const s = itAi(id); if (s.have.length < IT_MAX) s.have.push(IT_AI_KINDS[Math.floor(Math.random() * IT_AI_KINDS.length)]); }
function itNewRally() {   // 死球、開新的一球：場上、手上、飛行中的道具全部清掉，每人重抽 1 個（12-07 使用者：每球都可以拿一次道具、reset 就是場上的道具也要清空）
  itStow();
  for (const f of IT.fly.values()) if (f.m.parent) f.m.parent.remove(f.m);
  for (const b of IT.bananas.values()) if (b.m.parent) b.m.parent.remove(b.m);
  for (const k of ['fly', 'bananas', 'shields', 'pans']) IT[k].clear();
  Object.assign(IT, { have: [], shield: 0, pan: 0 });
  if (IT.pblk) { IT.pblk = 0; const a = walk.air; if (a && a.pan) { a.g = JUMP_G; a.vy = -1; } }   /* 舉鍋中死球：馬上放下來落地（不然人卡在舉鍋、發球拿不到球） */
  for (const st of IT.ai.values()) { st.have = []; st.shield = 0; }
  if (itMyTeam() >= 0) itGive();
  if (itAiOwner()) for (const id of VM.ai.keys()) itAiGive(id);
}
// ---- 護盾保護全隊（12-08 使用者：開了就保護全隊）：同隊有人的護盾還在 → 這隊誰被打到都擋掉一次，擋掉後整隊的護盾一起破
function itTeamShield(team, now = performance.now()) { if (team < 0) return null; for (const [id, t] of IT.shields) if (t > now && vmTeamOf(id) === team) return id; return null; }
// ---- 打到人
function itHitMe(fid, bid) {
  if (itTeamShield(itMyTeam())) { itSend({ k: 'pop', fid, bid }); return false; }
  itSend({ k: fid ? 'wet' : 'slip', fid, bid }); return true;
}
function itHitAi(id, fid, bid) {
  if (itTeamShield(vmTeamOf(id))) { itSend({ k: 'pop', by: id, fid, bid }); return; }
  if (!fid) itAiSlipStart(id);   // 先算好往哪邊倒，連同姿勢一起送（伺服器照這個姿勢）
  itSend({ k: fid ? 'wet' : 'slip', by: id, fid, bid, pose: fid ? undefined : (IT.slip.get(id) || {}).pose });   // 伺服器裁判時伺服器收到 slip 也會讓電腦躺下（server/match/host.mjs）
  const a = VM.ai.get(id); if (!a || !VM.host) return;
  if (fid) a.kt = Math.max(a.kt || 0, 0.6); else { a.down = SLIP_MS / 1000; a.downPose = (IT.slip.get(id) || {}).pose || 10; }   // 滑倒：整段倒地時間不能動、不能碰球（engine/ai.js a.down）
  if (!fid) {   // 踩到香蕉：照走過去的方向滑出去摔倒（往前＝魚躍倒、往旁邊＝側倒；12-07 使用者：不會往前走卻往後滑）
    const v = Math.hypot(a.vx || 0, a.vz || 0); if (v <= 0.3) return;
    a.vx *= 2.6 / v; a.vz *= 2.6 / v;
  }   // 踩到香蕉：借撲救倒地的姿勢摔一跤、往前滑   // 本機在算 AI 才能讓它停住（伺服器裁判時 AI 不受影響）
}
// 電腦踩到香蕉（12-07 使用者：對方踩到都不會滑倒）：伺服器當裁判時電腦的位置、動作是伺服器給的，本機改不了它 →
//   每台自己畫：照它走的方向滑出去 1.3 m、借撲救倒地姿勢（10 魚躍／11、12 側倒）躺 SLIP_MS，起來後 0.35 秒滑回伺服器的位置
function itAiSlipStart(id) {
  const a = VM.ai.get(id); if (!a || !a.av) return;
  const g = a.av.g, L = IT.aiLast.get(id); let dx = L ? g.position.x - L.x : 0, dz = L ? g.position.z - L.z : 0, d = Math.hypot(dx, dz);
  g.getWorldDirection(IT_V4); if (d < 1e-3) { dx = IT_V4.x; dz = IT_V4.z; d = Math.hypot(dx, dz) || 1; }
  dx /= d; dz /= d; const fwd = dx * IT_V4.x + dz * IT_V4.z, right = dx * -IT_V4.z + dz * IT_V4.x;
  IT.slip.set(id, { t0: performance.now(), x: g.position.x, z: g.position.z, dx, dz, pose: fwd >= Math.cos(0.7) ? 10 : right > 0 ? 11 : 12, ry: g.rotation.y });
}
function itAiSlipAt(st, now, out) { const u = Math.min(1, (now - st.t0) / 550), e = 1 - (1 - u) * (1 - u); out[0] = st.x + st.dx * 1.3 * e; out[1] = st.z + st.dz * 1.3 * e; return out; }
{ const prev = vmAiPlayback; vmAiPlayback = function (a, dt, now, ox, oz) {   // 加入者（伺服器裁判）：倒地時照本機畫的位置和姿勢
  const r = prev.apply(this, arguments), st = IT.slip.get(a.id); if (!st) return r;
  const t = now - st.t0;
  if (t < SLIP_MS) { a.pose = st.pose; a.poseT = st.pose === 24 ? t / 1000 : Math.min(t / 1000, 1.25); return itAiSlipAt(st, now, [0, 0]); }
  const k = Math.min(1, (t - SLIP_MS) / 350), q = itAiSlipAt(st, now, [0, 0]); if (k >= 1) IT.slip.delete(a.id);
  return [q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k];
}; }
{ const prev = vmRenderAi; vmRenderAi = function (dt) {   // 主機：電腦真的停住（a.kt），畫面上倒地照撲救姿勢、躺滿 SLIP_MS
  const now = performance.now(), keep = [];
  if (FUN.mode === 'items') for (const a of VM.ai.values()) {
    if (a.av) IT.aiLast.set(a.id, { x: a.av.g.position.x, z: a.av.g.position.z });
    const st = IT.slip.get(a.id); if (!st || !VM.host) continue;
    const t = now - st.t0; if (t >= SLIP_MS) { IT.slip.delete(a.id); continue; }
    keep.push([a, a.pose, a.swingT]); a.pose = st.pose; a.swingT = st.pose === 24 ? 1.25 - t / 1000 : Math.max(0.001, 1.25 - t / 1000);
  }
  try { return prev.apply(this, arguments); } finally { for (const [a, p, s2] of keep) { a.pose = p; a.swingT = s2; } }
}; }
function itWaterLand(f) {   // 水球落地炸開：SPLASH_R 內（水平距離）的人全部中（每台判斷自己，AI 由房主判斷）
  const p = f.T, me = vmMe(), mt = vmTeamOf(me), near = (id) => { const h = itHead(id, IT_V3); return h && Math.hypot(p.x - h.x, p.z - h.z) < SPLASH_R; };
  if (mt >= 0 && mt !== f.team && near(me)) { if (itHitMe(f.id, null)) itWet(); }
  if (itAiOwner()) for (const id of VM.team[1 - f.team] || []) if (VM.ai.has(id) && near(id)) itHitAi(id, f.id, null);
}
function itBananaCheck(b) {   // 香蕉留在地上到死球：同一個人滑倒後要先離開香蕉、過 SLIP_MS＋1 秒才會再踩到
  const me = vmMe(), mt = vmTeamOf(me), now = performance.now(), ok = (id) => !(b.cd.get(id) > now);
  if (mt >= 0 && mt !== b.team && ok(me) && !walk.air && !walk.dive && !(walk.down > 0) && Math.hypot(walk.x - b.x, walk.z - b.z) < 0.42) { b.cd.set(me, now + SLIP_MS + 1000); if (itHitMe(null, b.id)) itSlipMe(); return; }
  if (itAiOwner()) for (const id of VM.team[1 - b.team] || []) {
    const a = VM.ai.get(id); if (!a || !a.av || (a.y || 0) > 0.05 || !ok(id) || IT.slip.has(id)) continue;
    const p = a.av.g.position; if (Math.hypot(p.x - b.x, p.z - b.z) < 0.42) { b.cd.set(id, now + SLIP_MS + 1000); itHitAi(id, null, b.id); return; }
  }
}
function itSlipMe() {   // 踩到香蕉：照「走過去的方向」滑出去摔倒（借撲救倒地的動作），倒地多躺一下
  //   12-07 使用者：往前走踩到卻往後滑 → 以前沒設 diveDir，用的是上一次撲救的方向；現在照走路速度的方向（站著不動才照臉朝的方向）
  const v = walk.vel || [0, 0], sp = Math.hypot(v[0], v[1]), dx = sp > 0.3 ? v[0] / sp : -Math.sin(walk.yaw), dz = sp > 0.3 ? v[1] / sp : -Math.cos(walk.yaw);
  walk.dive = { t: 0, vx: dx * 3.2, vz: dz * 3.2 }; walk.bodyYaw = walk.yaw;   // 倒地時身體方向鎖住（跟撲救一樣）
  walk.diveDir = Math.atan2(dx * -Math.cos(walk.yaw) + dz * Math.sin(walk.yaw), dx * -Math.sin(walk.yaw) + dz * -Math.cos(walk.yaw));   // 身體座標（跟 vbDive 一樣）
  walk.diveFish = Math.abs(walk.diveDir) <= 0.7; if (!walk.diveFish) walk.diveDir = (Math.sin(walk.diveDir) < 0 ? -1 : 1) * Math.PI / 2;
  setTimeout(() => { walk.down = Math.max(walk.down || 0, 2.3); }, 470);   // 12-07 使用者：要比撲救跌倒還久（撲救 1.1 秒）
}
function itWet() {   // 12-07 使用者：一大片水糊在鏡頭上、視線超模糊（不要一顆一顆、不要立體）：整片背景模糊＋不規則邊緣，最後 1 秒慢慢退
  let el = document.getElementById('fun-wet');
  if (!el) { el = document.createElement('div'); el.id = 'fun-wet'; document.body.append(el); }
  const P = () => [20 + Math.random() * 60, 20 + Math.random() * 60], [x, y] = P(), [x2, y2] = P(), [x3, y3] = P();
  const mask = `radial-gradient(ellipse 80% 75% at ${x}% ${y}%,#000 45%,transparent 78%),radial-gradient(ellipse 60% 55% at ${x2}% ${y2}%,#000 40%,transparent 75%),radial-gradient(ellipse 55% 65% at ${x3}% ${y3}%,#000 35%,transparent 72%)`;
  el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:30;opacity:1;transition:none;backdrop-filter:blur(18px) saturate(1.2) brightness(1.05);-webkit-backdrop-filter:blur(18px) saturate(1.2) brightness(1.05);background:radial-gradient(ellipse 70% 60% at ${x}% ${y}%,rgba(230,244,255,.2),rgba(200,226,250,.1) 60%,rgba(200,226,250,0) 80%);-webkit-mask-image:${mask};mask-image:${mask}`;
  IT.wetT = performance.now() + WET_MS - 1100; IT.wetEnd = performance.now() + WET_MS;
  itDrops();
}
// 12-07 使用者：被噴到的畫面再加一些小水滴（稍微寫實一點）：鏡頭上零星幾顆小水珠，有幾顆慢慢往下流，跟著水糊一起退
function itDrops() {
  let box = document.getElementById('fun-drops');
  if (!box) { box = document.createElement('div'); box.id = 'fun-drops'; box.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:31;overflow:hidden'; document.body.append(box); }
  box.textContent = ''; IT.drops = [];
  const n = 16 + Math.floor(Math.random() * 8), t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div'), r = 3 + Math.random() * Math.random() * 17, x = 4 + Math.random() * 92, y = 4 + Math.random() * 80;
    d.className = 'fun-drop';
    d.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:${(r * 2).toFixed(1)}px;height:${(r * 2.3).toFixed(1)}px;margin:${-r}px 0 0 ${-r}px;border-radius:50% 50% 48% 48%/45% 45% 55% 55%;`
      + 'background:radial-gradient(circle at 36% 26%,rgba(255,255,255,.95) 0 7%,rgba(255,255,255,0) 17%),radial-gradient(ellipse 62% 34% at 50% 80%,rgba(255,255,255,.42),rgba(255,255,255,0) 72%),radial-gradient(circle at 50% 46%,rgba(215,235,255,.06) 52%,rgba(70,100,140,.32) 100%);'   /* 上面一點反光、下緣一圈亮（水珠把光折下來）、邊緣暗 */
      + 'box-shadow:0 1px 2px rgba(0,0,0,.18);backdrop-filter:blur(1.5px) brightness(1.15);-webkit-backdrop-filter:blur(1.5px) brightness(1.15)';
    box.append(d); IT.drops.push({ d, r, vy: r > 6 && Math.random() < 0.7 ? 10 + r * 4 : 0, delay: 200 + Math.random() * 900, t0 });   // 大顆的才會往下流（px／秒²），流的時候拉長一點
  }
}
function itDropsTick(now) {
  if (!IT.drops || !IT.drops.length) return;
  const end = (IT.wetEnd || 0), a = clamp((end - now) / 1100, 0, 1);
  for (const o of IT.drops) { const t = Math.max(0, now - o.t0 - o.delay) / 1000; o.d.style.transform = `translateY(${(o.vy * t * t * 0.6).toFixed(1)}px) scaleY(${(1 + Math.min(0.35, o.vy * t * 0.004)).toFixed(3)})`; o.d.style.opacity = a.toFixed(3); }
  if (a <= 0) { for (const o of IT.drops) o.d.remove(); IT.drops = []; }
}
// ---- 飛行中的道具、地上的香蕉、特效
function itFlyEnd(f, landed) {
  if (f.m.parent) f.m.parent.remove(f.m); IT.fly.delete(f.id);
  if (!landed) return;
  if (f.it === 'banana') {
    itSfx('peel', f.T);
    const m = itMesh('banana'); itPeelDroop(m, 0); m.rotation.set(0, Math.random() * 6.28, 0); m.position.set(f.T.x, 0.005, f.T.z); scene.add(m);
    IT.bananas.set(f.id, { id: f.id, m, x: f.T.x, z: f.T.z, team: f.team, cd: new Map() });
  } else { itSfx('splash', f.T); itBurst(f.T.clone().setY(0.15), '#CFEAFF', 34); itPuddle(f.T); if (itOn()) itWaterLand(f); }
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
  const shEnd = new Map();   // 護盾保護全隊：泡泡罩在開護盾那隊每個人身上
  for (const [id, t] of IT.shields) { if (t < now) { IT.shields.delete(id); continue; } const tm = vmTeamOf(id); for (const m of tm >= 0 ? VM.team[tm] || [] : [id]) { if (!m) continue; if (!(shEnd.get(m) > t)) shEnd.set(m, t); want.add(m + '|s'); } }
  for (const [id, t] of IT.pans) { if (t < now) IT.pans.delete(id); else want.add(id + '|p'); }
  for (const [k, m] of IT.vis) if (!want.has(k)) { scene.remove(m); IT.vis.delete(k); }
  const fp = itFP(), rp = typeof RP !== 'undefined' && RP.on, rot = VM.c ? (VM.c.rot * Math.PI) / 180 : 0;
  for (const k of want) {
    const i = k.lastIndexOf('|'), id = k.slice(0, i), t = k.slice(i + 1);
    let m = IT.vis.get(k); if (!m) { m = t === 's' ? new THREE.Mesh(IT_GEO.bubble, IT_MAT.shield) : itMesh('pan'); scene.add(m); IT.vis.set(k, m); }
    const h = itHead(id, IT_V3), self = id === vmMe(); if (!h) { m.visible = false; continue; }
    if (rp) { m.visible = false; continue; }   // 重播時不畫（位置是現在的，不是重播裡的）
    if (t === 's') { const left = (shEnd.get(id) || 0) - now; m.visible = !(self && fp) && (left > 2000 || Math.floor(now / 160) % 2 === 0); m.position.set(h.x, h.y - 0.75, h.z); m.rotation.y = now / 1400; continue; }   /* 最後 2 秒閃 */
    itPanVis(m, id, self, fp, now, h, rot);
  }
  let sh = document.getElementById('fun-shield');
  const tsh = itTeamShield(itMyTeam(), now), tEnd = tsh ? IT.shields.get(tsh) : 0;   // 隊友開的護盾也會罩到自己
  const on = !!tsh && fp && itOn() && !rp && (tEnd - now > 2000 || Math.floor(now / 160) % 2 === 0);
  if (on && !sh) { sh = document.createElement('div'); sh.id = 'fun-shield'; sh.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:29;box-shadow:inset 0 0 0 3px rgba(190,250,255,.7),inset 0 0 90px 34px rgba(110,228,255,.62);background:radial-gradient(ellipse 75% 70% at 50% 50%,rgba(127,232,255,0) 60%,rgba(127,232,255,.16) 100%)';   /* 12-08 使用者：第一人稱看不到青光 → 加粗加亮 */ document.body.append(sh); }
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
  const pan = IT.pan > now, shield = !!itTeamShield(itMyTeam(), now), sig = [IT.have.join(), IT.touch, IT.hold || '', shield, pan].join('|');
  if (sig !== IT.sig) {
    IT.sig = sig; const [a, b] = IT.have;
    el.innerHTML = `<div class="fi-slot${a ? '' : ' empty'}${IT.hold ? ' on' : ''}">${a ? IT_ICON[a] : ''}${a && !PHONE_VIEW ? `<b>${esc(itKeyName())}</b>` : ''}</div>${b ? `<div class="fi-slot sm">${IT_ICON[b]}</div>` : ''}${shield ? `<span class="fi-act">${IT_ICON.shield}</span>` : ''}${pan ? `<span class="fi-act">${IT_ICON.pan}</span>` : ''}`;
  }
  if (frameNo % 30 === 0 || !el.style.top) {   // 放在隊友小地圖下面
    const map = document.getElementById('team-map'), r = map && !map.hidden ? map.getBoundingClientRect() : null, ur = el.offsetParent ? el.offsetParent.getBoundingClientRect() : { top: 0, left: 0 };
    el.style.top = (r && r.height ? Math.round(r.bottom - ur.top + 10) : 120) + 'px'; if (r && r.width) el.style.left = Math.round(r.left - ur.left) + 'px';
  }
}
// ---- AI（12-07 使用者：不要開局就馬上丟，挑會影響戰局的時機）：球正飛往對面、再 0.7～2.6 秒落下 → 對面有人要接
//   水球砸在要接球的人身上（落點往球那邊偏一點）、香蕉丟在他跑去接球的路上；水球要在他接到之前落地才丟；護盾等對面的道具快落到自己附近才開
//   同一隊一次只一個人丟、每次機會 45% 才丟，不會每球都整排一起丟
function itAiTick(now) {
  if (!itOn() || !itAiOwner() || now < (IT.aiNext || 0)) return; IT.aiNext = now + 200;
  const bl = VM.ball, bm = bl && bl.m, P = VM.phase === 'rally' && bm && bl.v ? vbPredict(bm.position, bl.v, 1.0) : null;
  const tt = IT.aiTeamT || (IT.aiTeamT = [0, 0]);
  for (const [id, s] of IT.ai) {
    if (!s.have.length) continue;
    const a = VM.ai.get(id), team = vmTeamOf(id); if (!a || !a.av || team < 0) continue;
    const kind = s.have[0], sd = vmSide(team), p = a.av.g.position;
    if (kind === 'shield') {
      if (itTeamShield(team, now)) continue;   // 隊上已經有護盾了，留著下一次
      for (const f of IT.fly.values()) if (f.team !== team && (VM.team[team] || []).some((m) => { const h = m && itHead(m, IT_V3); return h && Math.hypot(f.T.x - h.x, f.T.z - h.z) < SPLASH_R + 0.6; })) { s.have.shift(); s.shield = now + SHIELD_MS; itSend({ k: 'shield', on: 1, by: id }); break; }
      continue;
    }
    if (!P || P.t < 0.7 || P.t > 2.6 || tt[team] > now || itTouch().serve) continue;   // 發球那一下不丟（看起來像開局就丟）；12-10 使用者：電腦丟道具太少 → 對面自己在傳球（球落在對面）也丟，不再只有自己這隊打過去才丟
    const [blx] = vmL(P.x, P.z); if (blx * sd > -0.5) continue;   // 球要落在對面
    if (bm.position.y < 4 && Math.hypot(bm.position.x - p.x, bm.position.z - p.z) < 2.5) continue;   // 自己正要打球
    if (Math.random() > 0.6) continue;
    let tgt = null, td = 1e9;
    for (const oid of VM.team[1 - team] || []) { const h = itHead(oid, new THREE.Vector3()); if (!h) continue; const d = Math.hypot(h.x - P.x, h.z - P.z); if (d < td) { td = d; tgt = h; } }
    if (!tgt) continue;
    const T = tgt.lerp(IT_V.set(P.x, tgt.y, P.z), kind === 'water' ? 0.3 : 0.55).setY(kind === 'water' ? 0.12 : 0.04), err = 0.45;
    T.x += (Math.random() - 0.5) * 2 * err; T.z += (Math.random() - 0.5) * 2 * err;
    const so = vmSide(1 - team); let [lx, lz] = vmL(T.x, T.z); lx = so * clamp(lx * so, 0.8, 9.3); lz = clamp(lz, -4.3, 4.3); [T.x, T.z] = vmW(lx, lz);
    const S = itHandR(a.av, new THREE.Vector3()) || new THREE.Vector3(p.x, p.y + 1.95, p.z), { h: hh, dur } = itArc(S, T);
    if (kind === 'water' && dur > P.t + 0.4) continue;   // 來不及在他接球前砸到
    s.have.shift(); tt[team] = now + 900;
    itSend({ k: 'throw', by: id, id: id + ':' + ++IT.seq, it: kind, s: itV3(S), t: itV3(T), h: itR2(hh), dur: itR2(dur) });
  }
}
// ---- 精華影片／重播也要有道具（12-07 使用者：精華影片上沒有看到道具效果）
//   錄每一格時順便記：飛行中的道具、地上的香蕉、水花圈、護盾泡泡和平底鍋（照當下畫面上的位置方向）；電腦滑倒中的動作改成倒地
//   重播時照記下來的畫一份（現場的道具先藏起來），重播結束收掉
const itQ = (v) => +v.toFixed(3);
{ const prev = recFrame; recFrame = function () {
  const F = prev.apply(this, arguments);
  if (FUN.mode !== 'items' || !F) return F;
  const it = { f: [], b: [], w: [], v: [] };
  for (const f of IT.fly.values()) it.f.push([f.it, itQ(f.m.position.x), itQ(f.m.position.y), itQ(f.m.position.z), itQ(f.m.rotation.x), itQ(f.m.rotation.z)]);
  for (const b of IT.bananas.values()) it.b.push([itQ(b.x), itQ(b.z), itQ(b.m.rotation.y)]);
  for (const q of IT.fx) if (q.puddle) it.w.push([itQ(q.m.position.x), itQ(q.m.position.z), itQ(q.m.scale.x), itQ(q.m.material.opacity)]);
  for (const [k, m] of IT.vis) if (m.visible) { const t = k.slice(k.lastIndexOf('|') + 1); it.v.push([t, itQ(m.position.x), itQ(m.position.y), itQ(m.position.z), itQ(m.quaternion.x), itQ(m.quaternion.y), itQ(m.quaternion.z), itQ(m.quaternion.w), itQ(m.scale.x)]); }
  if (IT.slip.size) for (const r of F.p) { const st = IT.slip.get(r[0]); if (st && performance.now() - st.t0 < SLIP_MS) r[5] = st.pose; }   // 電腦滑倒：重播也倒地
  if (it.f.length || it.b.length || it.w.length || it.v.length) F.it = it;
  return F;
}; }
const IT_RP = { g: null, pool: new Map(), live: true };
function itRpMesh(key, make) { let m = IT_RP.pool.get(key); if (!m) { m = make(); IT_RP.g.add(m); IT_RP.pool.set(key, m); } m.visible = true; return m; }
function itRpLive(show) {   // 重播時藏現場的道具
  if (IT_RP.live === show) return; IT_RP.live = show;
  for (const f of IT.fly.values()) f.m.visible = show; for (const b of IT.bananas.values()) b.m.visible = show; for (const q of IT.fx) q.m.visible = show;
}
{ const prev = updateReplay; updateReplay = function () {
  const r = prev.apply(this, arguments);
  try {
    if (!RP.on || !RP.A) { if (IT_RP.g) IT_RP.g.visible = false; itRpLive(true); return r; }
    if (!IT_RP.g) { IT_RP.g = new THREE.Group(); IT_RP.g.renderOrder = 2; } if (!IT_RP.g.parent) scene.add(IT_RP.g); IT_RP.g.visible = true; itRpLive(false);
    for (const m of IT_RP.pool.values()) m.visible = false;
    const [f0] = rpFrameAt(RP.t), it = f0 && f0.it; if (!it) return r;
    it.f.forEach((q, i) => { const m = itRpMesh('f' + i + q[0], () => itMesh(q[0])); m.position.set(q[1], q[2], q[3]); m.rotation.set(q[4], 0, q[5]); });
    it.b.forEach((q, i) => { const m = itRpMesh('b' + i, () => { const o = itMesh('banana'); itPeelDroop(o, 0); return o; }); m.position.set(q[0], 0.005, q[1]); m.rotation.set(0, q[2], 0); });
    it.w.forEach((q, i) => { const m = itRpMesh('w' + i, () => { const o = new THREE.Mesh(IT_GEO.puddle, new THREE.MeshBasicMaterial({ color: '#9FE3FF', transparent: true, depthWrite: false, side: THREE.DoubleSide })); o.rotation.x = -Math.PI / 2; return o; }); m.position.set(q[0], 0.05, q[1]); m.scale.setScalar(q[2]); m.material.opacity = q[3]; });
    it.v.forEach((q, i) => { const m = itRpMesh('v' + i + q[0], () => q[0] === 's' ? new THREE.Mesh(IT_GEO.bubble, IT_MAT.shield) : itMesh('pan')); m.position.set(q[1], q[2], q[3]); m.quaternion.set(q[4], q[5], q[6], q[7]); m.scale.setScalar(q[8]); });
  } catch (e) { /* 道具畫不出來不影響重播 */ }
  return r;
}; }
// ---- 房主設定的球速：道具模式鎖在「慢」
{ const prev = renderRoomRules; renderRoomRules = function () { const r = prev.apply(this, arguments); try { if (ROOM && ROOM.snapshot && ROOM.snapshot.fun === 'items') { const el = $('room-speed'); el.value = String(IT_TS); el.disabled = true; } } catch (_) { /* 介面出錯不影響比賽 */ } return r; }; }
// ---- 每格
function itTick() {
  if (IT.f === frameNo) return; IT.f = frameNo;
  if (FUN.mode !== 'items') return;
  const now = performance.now(), dt = Math.min(0.05, IT.t ? (now - IT.t) / 1000 : 0); IT.t = now;
  if (!RP.on && IT_RP.g && IT_RP.g.visible) { IT_RP.g.visible = false; itRpLive(true); }   /* 12-08 手機回報「鍋子用完卡在網子上」：重播收掉後 updateReplay 不會再跑，重播用的道具（最後一格的鍋子）一直留著、現場道具也一直藏著 → 這裡收 */
  if (VB.ts !== IT_TS) VB.ts = IT_TS;   // 道具模式球速一律最慢（每台都這樣設，預測、AI 才對得上）
  if (itOn()) { const key = [VM.setNo, VM.sets && VM.sets.join('-'), VM.sc && VM.sc.join('-')].join('|'); if (key !== IT.setKey) { IT.setKey = key; itNewRally(); } }   // 比分一變＝死球
  for (const f of [...IT.fly.values()]) {
    const u = (now - f.t0) / (f.dur * 1000); f.m.rotation.x += dt * 9; f.m.rotation.z += dt * 5;
    if (f.net) {   // 撞網：網子前停住，往自己這邊彈一點掉下去
      const t = (now - f.t0) / 1000 - f.net.u * f.dur; if (t < 0) { itPos(f, u, f.m.position); continue; }
      if (!f.net.hit) { f.net.hit = 1; itSfx('net', f.net.P); }
      const k = Math.min(t, f.net.tl); f.m.position.copy(f.net.P).addScaledVector(f.net.back, IT_NET_BACK * k).setY(f.net.P.y - 4.9 * k * k);
      if (t >= f.net.tl && IT.fly.has(f.id)) itFlyEnd(f, true);
      continue;
    }
    itPos(f, Math.min(1, u), f.m.position);
    if (u >= 1 && IT.fly.has(f.id)) itFlyEnd(f, true);
  }
  for (const b of [...IT.bananas.values()]) if (itOn()) itBananaCheck(b);   /* 12-07 使用者：香蕉要到死球才消失（itNewRally 清） */
  if (IT.hold) itAimTick();
  if (IT.pblk && now > IT.pblk) { IT.pblk = 0; const a = walk.air; if (a && a.pan) { a.g = JUMP_G; a.vy = -1; } if (IT.pan > now && IT.pblkT0 === IT.panT0 && IT.panHit === IT.panT0) itSend({ k: 'pan', off: 1 }); }   /* 12-10 使用者：沒被打到就消失 → 沒擋到球就繼續拿著，到時間前可以一直按 B 舉 */   /* 只收掉舉鍋那時手上那一支（中途換新鍋不會被吃掉） */   // 舉鍋結束：交給落地那段收手；平底鍋用一次就沒了（12-07 使用者：道具觸發一次就會消失）
  if (itFP()) {   /* 第一人稱拿道具要看得到手：平底鍋＝兩手握拳握柄（panHold）、水球香蕉＝拿在右手（hold） */
    const free = itOn() && !walk.air && !walk.hold && !skill.mode, mine = pose === 'hold' || pose === 'panHold';
    if (free && mine && IT.pan > now && !IT.hold) { pose = 'panHold'; hands.visible = true; IT.panHands = 1; }
    else if (free && mine && IT.hold) { pose = 'hold'; hands.visible = true; IT.panHands = 1; }
    else { if (pose === 'panHold') pose = 'hold'; if (IT.panHands && !(IT.pan > now) && !IT.hold) { IT.panHands = 0; if (pose === 'hold' && !walk.hold) hands.visible = false; } }
  } else if (pose === 'panHold') pose = 'hold';
  itAiTick(now); itVisuals(now); itHud(now); itFxTick(dt);
  itDropsTick(now);
  if (IT.wetT && now > IT.wetT) { IT.wetT = 0; const el = document.getElementById('fun-wet'); if (el) { el.style.transition = 'opacity 1.1s'; el.style.opacity = '0'; } }
}
function funItems(on) {   // 07-z-fun-mode 的 funModeChanged 呼叫：開始、結束都整個清乾淨
  itStow();
  for (const f of IT.fly.values()) if (f.m.parent) f.m.parent.remove(f.m);
  for (const b of IT.bananas.values()) if (b.m.parent) b.m.parent.remove(b.m);
  for (const m of IT.vis.values()) scene.remove(m);
  for (const q of IT.fx) scene.remove(q.m);
  for (const k of ['fly', 'bananas', 'shields', 'pans', 'vis', 'ai', 'last', 'slip']) IT[k].clear();
  Object.assign(IT, { have: [], touch: 0, setKey: null, shield: 0, pan: 0, wetT: 0, fx: [], sig: '' });
  const w = document.getElementById('fun-wet'); if (w) w.style.opacity = '0'; if (IT.drops) { for (const o of IT.drops) o.d.remove(); IT.drops = []; }
  const sh = document.getElementById('fun-shield'); if (sh) sh.hidden = true;
  if (IT.el) IT.el.hidden = true;
}
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); itTick(); }; }
if (new URLSearchParams(location.search).has('debug')) IT.dbg = [], window.__funIT = { IT, itUse, itThrow, itAimTarget, itPanBlock, IT_POSE, itSynth, itRecv, jump: (k) => vbJump(k), get RP() { return RP; } };   /* 本機測試用 */

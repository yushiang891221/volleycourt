// ---------------------------------------------------------------- 動作特效第二版（新）：長在手和球上、打得好才爆開
// 2026-12-14 使用者：第一版「暫時還可以，有什麼更好的改法嗎」→ 圈圈像貼在旁邊、每一下都一樣大，玩久會麻木。
//   ① 手揮得快就留下一道弧光（扣球、發球；平常很淡，扣得準又重才亮）② 球被打扁再拉長衝出去 ③ 接球、舉球、攔網是碰到球的手在亮，光跟著手走
//   ④ 大小照打得多好（S 0～1）：普通的一下只有淡淡一點，完美才有爆閃、金線、環，鏡頭震動也跟著分輕重
//   測試站左邊按鈕「特效 新／舊／關」切換（存在這台裝置，網址 ?fx=0／1／2 也可以）；正式站先照第一版（MFX.lv 1）。起跳、落地、撲救的灰兩版一樣
const MFX2 = { tr: new Map(), mesh: null, pos: null, col: null, N: 8, M: 14, SUB: 4, balls: [], a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), o: new THREE.Vector3(), cl: new THREE.Color(), cw: new THREE.Color('#FFFFFF'), fpV: new THREE.Vector3(), el: null };
(function mfxInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('fx') ?? localStorage.getItem('vbMoveFx'); if (/^[012]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  const set = (n) => { MFX.lv = n; MFX.on = n > 0 && !reduceMotion; };
  set(1); if (!test) return; set(v ?? 2);
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; MFX2.el = el;
    el.style.cssText = 'position:fixed;left:8px;top:calc(42% + 38px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '特效 ' + ['關', '舊', '新'][MFX.lv]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); set((MFX.lv + 2) % 3); try { localStorage.setItem('vbMoveFx', String(MFX.lv)); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); document.body.appendChild(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 碰到球的是誰的哪隻手：回傳 { B 骨頭, key, s 哪一側 }
function mfxHand(p, fp) {
  if (fp) { const R = FP_REAL.R; return R && R.B.hand_r ? { B: R.B, key: 'fp', s: mfxNear(R.B, p)[1] } : null; }
  let best = null, bd = 1.3;
  for (const av of REAL_AVS) { const B = av.real && av.real.B; if (!B || !B.hand_l || !av.g.visible || !av.g.parent) continue; const [d, s] = mfxNear(B, p); if (d < bd) { bd = d; best = { B, key: av, s }; } }
  return best;
}
function mfxNear(B, p) { const d = (s) => MFX2.o.setFromMatrixPosition(B['hand' + s].matrixWorld).distanceTo(p), l = d('_l'), r = d('_r'); return l < r ? [l, '_l'] : [r, '_r']; }
function moveFxHit2(kind, q, p, v, b) {
  const M = MFX, sand = MAPX.kind === 'beach', mine = mfxMine(p.x, p.z), fp = mine && !tpActive(), al = mine ? 1 : 0.7, sp = v.length(), good = clamp((q - 0.35) / 0.6, 0, 1), top = q >= 0.88, Z = fp ? 0.55 : mine ? 1.35 : 1;
  const H = mfxHand(p, fp), D = M.v.copy(v).normalize(), A = M.w.crossVectors(D, Math.abs(D.y) > 0.9 ? M.u.set(1, 0, 0) : M.up).normalize(), C = M.u.crossVectors(D, A), [dx, dy, dz, ax, ay, az, cx, cy, cz] = [...D, ...A, ...C];
  const gold = sand ? '#FF8A00' : '#FFB300', star = (s, life, col) => mfxAdd(4, p.x, p.y, p.z, { s0: s * 0.55 * Z, s1: s * Z, life, col, al });
  const glow = (s, side, to, f, col, a, life) => { if (H && H.B['hand' + side]) mfxAdd(3, p.x, p.y, p.z, { fol: H.B['hand' + side], to: H.B[to + side], f, s0: s * 0.7 * Z, s1: s * Z, life, col, al: a * al }); };
  const burst = (n, L, u, col, r0, f = 0) => {   // 順著球衝出去的線
    for (let i = 0; i < n; i++) { const a = (i + fxRandom() * 0.8) / n * Math.PI * 2, r = r0 * (0.6 + 0.8 * fxRandom()) * Z, c = Math.cos(a) * r, s = Math.sin(a) * r, ox = ax * c + cx * s, oy = ay * c + cy * s, oz = az * c + cz * s, l = L * (0.6 + 0.7 * fxRandom()) * Z, w = u * (0.6 + 0.5 * fxRandom());
      mfxAdd(2, p.x + ox + dx * f, p.y + oy + dy * f, p.z + oz + dz * f, { dx, dy, dz, vx: dx * w + ox * 3, vy: dy * w + oy * 3, vz: dz * w + oz * 3, s0: l * 0.5, s1: l, w: 0.02 * Z, life: 0.16 + 0.1 * fxRandom(), col, al: 0.95 * al, drag: 4 }); }
  };
  M.shk = 1; if (b) b.smash = null;
  if (kind === 'spike' || kind === 'serve' || kind === 'hit') {
    const pw = clamp((sp - 9) / 12, 0, 1), S = good * (0.35 + 0.65 * pw) * (kind === 'spike' ? 1 : 0.75), hot = top && pw > 0.45;
    if (H) { const T = mfxTrack(H.key); T.hot = Math.max(T.hot, 0.3 + 0.7 * S); T.gold = hot; }
    burst(Math.round(2 + 12 * S * S), 0.3 + 0.35 * S, sp * 0.5, hot ? gold : '#FFFFFF', 0.2, fp ? 0.5 : 0.1);
    if (S > 0.4) star(fp ? 0.2 + 0.22 * S : 0.3 + 0.35 * S, 0.08 + 0.05 * S, hot ? gold : '#FFF3D0');
    if (hot && !fp) mfxAdd(1, p.x, p.y, p.z, { dx, dy, dz, s0: 0.12 * Z, s1: 0.7 * Z, life: 0.24, col: '#FFFFFF', al: 0.9 * al, w: 0.06 });
    if (b && b.m) { MFX2.balls = MFX2.balls.filter((x) => x.b !== b); MFX2.balls.push({ b, t: 0, k: 0.12 + 0.42 * S }); }
    M.shk = 0.35 + 1.25 * S; if (b && b.m) smashHit(b, S, hot, mine);
  } else if (kind === 'bump' || kind === 'dig') {
    const col = top ? gold : q >= 0.5 ? (sand ? '#2FE0B0' : '#8CF5D6') : '#FFFFFF';
    for (const s of ['_l', '_r']) glow(0.16 + 0.12 * good, s, 'lowerarm', 0.45, col, 0.3 + 0.6 * good, 0.2 + 0.12 * good);
    if (good > 0.5) burst(Math.round(3 + 5 * good), 0.16, 3.2, col, 0.2);
    if (top) { star(0.36, 0.14, gold); mfxAdd(1, p.x, p.y - BALL_R * 0.7, p.z, { face: 0.5, s0: 0.14 * Z, s1: 0.62 * Z, life: 0.28, col, al: 0.9 * al, w: 0.07 }); }
    M.shk = 0.5 + 0.6 * good;
  } else if (kind === 'set' || kind === 'tip') {
    const col = top ? gold : sand ? '#FFE3A0' : '#CDE8FF', k = kind === 'set' ? 1 : 0.7;
    for (const s of kind === 'set' ? ['_l', '_r'] : [H ? H.s : '_r']) glow((0.1 + 0.07 * good) * k, s, 'middle_01', 1.5, col, 0.3 + 0.6 * good, 0.22);
    if (kind === 'set' && top) { star(0.24, 0.13, gold); burst(5, 0.13, sp * 0.6, gold, 0.15); }
  } else if (kind === 'block') {
    const c0 = vbNetCourts()[0], r = ((c0 ? c0.rot : 0) * Math.PI) / 180, nx = Math.sin(r), nz = Math.cos(r), S = good, stuff = q >= 0.95, col = stuff ? gold : sand ? '#39B9FF' : '#BFE9FF', n = Math.round(3 + 11 * S * S);
    for (const s of ['_l', '_r']) glow(0.18 + 0.14 * S, s, 'middle_01', 1, col, 0.4 + 0.5 * S, 0.2 + 0.1 * S);
    for (let i = 0; i < n; i++) { const a = -0.25 + (Math.PI + 0.5) * (i + fxRandom() * 0.6) / n, c = Math.cos(a), s = Math.sin(a), u = 2.5 + 4.5 * S * fxRandom(), L = 0.1 + 0.2 * S * fxRandom(); mfxAdd(2, p.x + nx * c * 0.2, p.y + s * 0.2, p.z + nz * c * 0.2, { dx: nx * c, dy: s, dz: nz * c, vx: nx * c * u, vy: s * u, vz: nz * c * u, s0: L * Z, s1: L * 0.5 * Z, w: 0.022 * Z, life: 0.18 + 0.1 * fxRandom(), col, al: 0.95 * al, drag: 6 }); }
    if (stuff) star(0.62, 0.16, gold);
    M.shk = 0.5 + 0.7 * S;
  } else return false;
  return true;
}
// ---- 手的弧光：記手指尖和前臂中段最近 0.16 秒走過的路，照「相對身體」的速度決定要不要畫（跑步擺手不會有）
function mfxTrack(key) { let T = MFX2.tr.get(key); if (!T) MFX2.tr.set(key, (T = { hot: 0, gold: false, seen: 0, L: { _l: [], _r: [] }, o: new THREE.Vector3(), has: false })); return T; }
function mfxTrailAv(key, B, dt, fp) {
  if (MFX.lv !== 2 || !MFX.on || !B || !B.hand_l || !B.hand_r || !B.middle_01_l || !B.lowerarm_l || dt <= 0) return;
  const X = MFX2, T = mfxTrack(key), now = performance.now(), org = fp ? null : X.o.setFromMatrixPosition(B.pelvis.matrixWorld); T.seen = now; T.hot *= Math.exp(-dt * 7); 
  const moved = org && T.has && org.distanceTo(T.o) > 1.5;
  for (const s of ['_l', '_r']) {
    const L = T.L[s], h = X.a.setFromMatrixPosition(B['hand' + s].matrixWorld), m = X.b.setFromMatrixPosition(B['middle_01' + s].matrixWorld), e = X.c.setFromMatrixPosition(B['lowerarm' + s].matrixWorld);
    m.sub(h).multiplyScalar(1.9).add(h); e.sub(h).multiplyScalar(0.3).add(h); if (fp) { m.applyMatrix4(camera.matrixWorldInverse); e.applyMatrix4(camera.matrixWorldInverse); }
    const P = { x: m.x, y: m.y, z: m.z, ex: e.x, ey: e.y, ez: e.z, rx: org ? m.x - org.x : m.x, ry: org ? m.y - org.y : m.y, rz: org ? m.z - org.z : m.z, t: now, k: 0 }, Q = L[L.length - 1];
    if (Q) { const u = Math.hypot(P.rx - Q.rx, P.ry - Q.ry, P.rz - Q.rz) / dt; P.k = fp ? clamp((u - 3) / 6, 0, 1) : clamp((u - 4.5) / 5, 0, 1) * (org && P.y > org.y + 0.45 ? 1 : 0); if (moved || u > 60) L.length = 0; }
    L.push(P); while (L.length > X.M || (L.length > 4 && now - L[0].t > 210)) L.shift();
  }
  if (org) { T.o.copy(org); T.has = true; }
}
function mfxTrailMesh() {
  const X = MFX2, V = X.N * (X.M * X.SUB) * 2, g = new THREE.BufferGeometry(); X.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage); X.col = new THREE.BufferAttribute(new Float32Array(V * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', X.pos); g.setAttribute('aC', X.col); g.setIndex(new THREE.BufferAttribute(new Uint16Array(V * 3), 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 1.7 } }, vertexShader: 'attribute vec4 aC; varying vec4 vC; void main(){ vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float uK; varying vec4 vC; void main(){ float a = pow(vC.a, 1.25); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * uK * a, a * 0.25); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const m = new THREE.Mesh(g, mat); g.setDrawRange(0, 0); m.frustumCulled = false; m.renderOrder = 18; m.raycast = () => {}; m.userData.noInk = m.userData.noPick = true; scene.add(m); return (X.mesh = m);
}
// 每格畫之前（realSync 擺好所有人的姿勢之後）：把弧光攤成面
function moveFxTrails(dt) {
  const X = MFX2; for (const q of MFX.list) if (q.fol && q.t > 0 && MFX.a) { X.a.setFromMatrixPosition(q.fol.matrixWorld); if (q.to) X.a.lerp(X.b.setFromMatrixPosition(q.to.matrixWorld), q.f); MFX.a.setXYZ(q.i, X.a.x, X.a.y, X.a.z); }   /* 手上的光：姿勢擺好後再對一次，才會貼著手 */
  if (!walk.on || LOBBY_MODE) { if (X.mesh) X.mesh.visible = false; return; } if (!X.mesh) mfxTrailMesh();
  if (MFX.lv === 2 && MFX.on && !RP.on && hands.visible && !tpActive() && FP_REAL.R) { FP_REAL.R.root.updateWorldMatrix(true, true); mfxTrailAv('fp', FP_REAL.R.B, dt, true); }
  const now = performance.now(), P = X.pos.array, C = X.col.array, I = X.mesh.geometry.index.array; let v = 0, n = 0, used = 0;
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (const [key, T] of X.tr) {
    if (now - T.seen > 1500) { X.tr.delete(key); continue; } if (MFX.lv !== 2 || now - T.seen > 60) continue;
    for (const s of ['_l', '_r']) {
      const L = T.L[s]; if (L.length < 3 || used >= X.N || s !== ((key === 'fp' ? myLeft() : key.left) ? '_l' : '_r') /* 只畫慣用手（左撇子左手） */ || !L.some((q) => q.k > 0.05)) continue; used++;
      const hit = T.hot, base = 0.14, A = (base + 0.86 * hit) * (key === 'fp' ? 0.7 : 1), col = X.cl.set(T.gold && hit > 0.05 ? (MAPX.kind === 'beach' ? '#FF8A00' : '#FFB300') : '#7CCBFF'), v0 = v, cnt = (L.length - 1) * X.SUB;
      for (let i = 0; i <= cnt && v < X.pos.count - 1; i++) {
        const j = Math.min(L.length - 2, Math.floor(i / X.SUB)), t = i / X.SUB - j, a = L[Math.max(0, j - 1)], b = L[j], c = L[j + 1], d = L[Math.min(L.length - 1, j + 2)], f = i / cnt, k = (b.k + (c.k - b.k) * t) * f * A, w = 0.35 + 0.65 * f;   // 尾巴細、靠手的地方寬
        const tx = cr(a.x, b.x, c.x, d.x, t), ty = cr(a.y, b.y, c.y, d.y, t), tz = cr(a.z, b.z, c.z, d.z, t), ex = cr(a.ex, b.ex, c.ex, d.ex, t), ey = cr(a.ey, b.ey, c.ey, d.ey, t), ez = cr(a.ez, b.ez, c.ez, d.ez, t);
        X.a.set(tx, ty, tz); X.b.set(tx + (ex - tx) * w, ty + (ey - ty) * w, tz + (ez - tz) * w); if (key === 'fp') { X.a.applyMatrix4(camera.matrixWorld); X.b.applyMatrix4(camera.matrixWorld); }
        P.set([X.a.x, X.a.y, X.a.z, X.b.x, X.b.y, X.b.z], v * 3); C.set([(col.r * 2 + 1) / 3, (col.g * 2 + 1) / 3, (col.b * 2 + 1) / 3, k, col.r, col.g, col.b, 0], v * 4); v += 2;
      }
      for (let i = v0; i + 3 < v; i += 2) { I[n++] = i; I[n++] = i + 1; I[n++] = i + 2; I[n++] = i + 1; I[n++] = i + 3; I[n++] = i + 2; }
    }
  }
  if (!n && MFX.warm < 12) { P.set([0, -50, 0, 0.01, -50, 0, 0, -50, 0.01], 0); C.fill(0.5, 0, 12); I[0] = 0; I[1] = 1; I[2] = 2; n = 3; }   /* 進場先畫幾格讓顯示卡準備好 */
  X.mesh.visible = n > 0; X.mesh.geometry.setDrawRange(0, n); if (n) { X.mesh.material.uniforms.uK.value = MAPX.kind === 'beach' ? 2.8 : 2.2; X.pos.needsUpdate = X.col.needsUpdate = X.mesh.geometry.index.needsUpdate = true; }
}
// 球：被打的那一刻沿著飛的方向壓扁，再拉長衝出去，0.3 秒內回圓（userData.vst＝[方向 x,y,z, 倍數]，06-interact.js 畫的時候用；只有畫面）
function moveFxBalls(dt) {
  smashStep(dt);
  MFX2.balls = MFX2.balls.filter((x) => {
    x.t += dt; const m = x.b.m, l = x.b.v.length(); if (x.t > 0.3 || !m.parent || l < 4 || x.b.floorHit || m.position.y < 0.3) { m.userData.vst = null; return false; }
    const s = x.t < 0.035 ? 1 - x.k * 0.6 : 1 + x.k * (1 - (x.t - 0.035) / 0.265); m.userData.vst = [x.b.v.x / l, x.b.v.y / l, x.b.v.z / l, s]; return true;
  });
}
// ---------------------------------------------------------------- 扣球再爽一點（12-14 使用者「扣球扣下去還不夠爽」）
// 查到的弱點：球砸地的震動只算離鏡頭 7 公尺內，扣過去通常落在 8 公尺外＝砸地完全沒感覺；打到那一下鏡頭也幾乎不動；球飛出去跟一般的球差不多
//   ① 打到：鏡頭往前一頂、瞬間拉近再彈開，重扣畫面邊緣衝出放射線、球多停一下再射出去 ② 球飛：沿路甩出速度線、衝破兩圈氣環
//   ③ 砸地：不管多遠都震一下、地板炸開光和灰、圈圈往外衝、落地聲不會變小聲。全部照打得多重（S 0～1）；輕輕帶過去的球沒有
// 只有「特效 新」有；自己的最大，別人的只有球和地板。只有畫面，球速、判定、連線都沒動
const SMASH = { cam: null, t: 1, k: 0, p: new THREE.Vector3(), d: new THREE.Vector3(), fov: 0, el: null, on: false };
function smashHit(b, S, hot, mine) {
  if (S < 0.2) { b.smash = null; return; }
  const p = b.m.position; b.smash = { S, hot, mine, n: 0, go: 0, x: p.x, y: p.y, z: p.z, t: 0 };
  if (!mine) return;
  SMASH.t = 0; SMASH.k = S; SMASH.d.copy(b.v).setY(b.v.y * 0.3).normalize(); if (S > 0.45 && !reduceMotion) smashLines(0.35 + 0.5 * S, hot);
}
// 每格：球飛的時候沿路留線、過 1.2 和 4 公尺各衝破一圈
function smashStep(dt) {
  SMASH.t += dt;
  for (const b of balls) {
    const s = b.smash; if (!s) continue; s.t += dt; const p = b.m.position, v = b.v, l = v.length(), g = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
    if (s.t > 2.5 || !b.m.parent || (s.t > 0.1 && l < 5 && p.y > 0.6)) { b.smash = null; continue; } if (g < 0.02 || l < 5) continue;   /* 連線時落地要等裁判，球先停在地上：記號留著，裁判說落地了才炸 */
    s.go += g; const dx = v.x / l, dy = v.y / l, dz = v.z / l, col = s.hot ? (MAPX.kind === 'beach' ? '#FF8A00' : '#FFC23A') : '#FFFFFF';
    if (p.y > 0.35) for (let i = 0, n = Math.min(4, Math.max(1, Math.round(g / 0.22))); i < n; i++) {
      const f = fxRandom(), a = fxRandom() * Math.PI * 2, r = 0.1 + 0.16 * fxRandom(), q = Math.cos(a) * r, w = Math.sin(a) * r, L = (0.5 + 0.8 * fxRandom()) * (0.5 + 0.5 * s.S);
      mfxAdd(2, s.x + (p.x - s.x) * f + dz * q, s.y + (p.y - s.y) * f + w, s.z + (p.z - s.z) * f - dx * q, { dx, dy, dz, vx: v.x * 0.25, vy: v.y * 0.25, vz: v.z * 0.25, s0: L, s1: L * 0.4, w: 0.018 + 0.012 * s.S, life: 0.16 + 0.12 * fxRandom(), col, al: 0.85 * s.S + 0.1 });
    }
    if (s.S > 0.45) for (const [k, at] of [[1, 1.2], [2, 4]]) if (s.n < k && s.go >= at) { s.n = k; mfxAdd(1, p.x, p.y, p.z, { dx, dy, dz, vx: -dx, vy: -dy, vz: -dz, s0: 0.16, s1: (k === 1 ? 0.75 : 0.55) * (0.6 + 0.5 * s.S), life: 0.3, col: '#FFFFFF', al: 0.75, w: 0.05 }); }
    s.x = p.x; s.y = p.y; s.z = p.z;
  }
}
// 砸地：vbFloorImpact 叫（自己、連線、伺服器判的落地都走那裡）
function smashFloor(b, p) {
  const s = b.smash; b.smash = null; if (!s || MFX.lv !== 2 || !MFX.on) return;
  const S = s.S, sand = MAPX.kind === 'beach', dark = FUN.mode === 'dark', col = s.hot ? (sand ? '#FF8A00' : '#FFB300') : sand ? '#FFE9BE' : '#FFFFFF', v = b.fallD || [0, 0], h = Math.hypot(v[0], v[1]) || 1, ux = v[0] / h, uz = v[1] / h;
  const D = clamp(camera.position.distanceTo(p) / 4.5, 1, 2.2), R = 0.6 + 0.6 * S;   /* 扣過去多半落在 8 公尺外、隔著網子和人：越遠畫越大，光和灰往上噴高才看得到 */
  if (!dark) {
    mfxAdd(4, p.x, 0.35 * D, p.z, { s0: 0.6 * R * D, s1: 1.5 * R * D, life: 0.14 + 0.05 * S, col, al: 1 }); mfxAdd(3, p.x, 0.3 * D, p.z, { s0: 0.6 * D, s1: 1.4 * R * D, life: 0.26, col, al: 0.9 * S });
    for (const [k, dl] of [[1, 0], [0.62, 0.07]]) mfxAdd(1, p.x, 0.035, p.z, { s0: 0.25, s1: 1.9 * R * k * Math.sqrt(D), life: 0.38 + 0.14 * S, col: k === 1 ? '#FFFFFF' : col, al: 0.95, w: 0.1, delay: dl });
  }
  const n = Math.round(10 + 18 * S);
  for (let i = 0; i < n; i++) { const a = (i + fxRandom() * 0.8) / n * Math.PI * 2, c = Math.cos(a), w = Math.sin(a), u = (3.5 + 5 * fxRandom()) * R * D, up = 0.5 + 2.2 * fxRandom() * fxRandom() * D, l = Math.hypot(1, up), L = (0.3 + 0.45 * fxRandom()) * R * D; mfxAdd(2, p.x + c * 0.2, 0.08, p.z + w * 0.2, { dx: c / l, dy: up / l, dz: w / l, vx: c / l * u + ux, vy: up / l * u, vz: w / l * u + uz, s0: L, s1: L * 0.3, w: 0.03 * D, life: 0.24 + 0.16 * fxRandom(), col, al: 0.95, drag: 5 }); }
  if (!sand && !dark) for (let i = 0, m = Math.round(7 + 9 * S); i < m; i++) { const a = (i + fxRandom()) / m * Math.PI * 2, c = Math.cos(a), w = Math.sin(a), u = (1.4 + 1.8 * fxRandom()) * R * Math.sqrt(D); mfxAdd(0, p.x + c * 0.2, 0.15, p.z + w * 0.2, { vx: c * u + ux * 0.8, vy: (0.7 + 1.5 * fxRandom()) * D * R, vz: w * u + uz * 0.8, s0: 0.14 * D, s1: (0.3 + 0.28 * S) * D, life: 0.5 + 0.25 * fxRandom(), col: '#EDE6DA', al: 0.5, drag: 3 }); }
  if (s.mine) { vbShake(0.2 + 0.14 * S, 0.03 + 0.06 * S); SMASH.t = 0; SMASH.k = -0.45 * S; if (navigator.vibrate && coarse()) try { navigator.vibrate(Math.round(20 + 30 * S)); } catch (e) { /* ignore */ } }
  else if (camera.position.distanceTo(p) < 12) vbShake(0.16, 0.035 * S);
}
// 畫之前把鏡頭往前頂、拉近，畫完還原（瞄準、走路看到的鏡頭都不變）。k 正＝打到、負＝砸地（只拉近一下，不往前頂）
function smashCam(on) {
  const M = SMASH; if (!on) { if (M.on) { M.on = false; camera.position.sub(M.p); camera.fov = M.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); } return; }
  if (reduceMotion || M.t > 0.45 || !walk.on || RP.on || !M.k) return;
  const k = Math.abs(M.k), e = Math.exp(-M.t * 11), z = e * Math.cos(M.t * 15) * k;
  M.on = true; M.fov = camera.fov; M.p.set(0, 0, 0); if (M.k > 0) M.p.copy(M.d).multiplyScalar((tpActive() ? 0.34 : 0.07) * e * k);
  camera.position.add(M.p); camera.fov = M.fov - (tpActive() ? 11 : 8) * z; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}
// 重扣：畫面邊緣一圈往中間衝的線（中間看球的地方不擋），0.2 秒就沒了
function smashLines(o, hot) {
  let el = SMASH.el;
  if (!el) {
    el = SMASH.el = document.createElement('canvas'); el.width = 640; el.height = 360; el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:39;opacity:0;mix-blend-mode:screen'; document.body.appendChild(el);
  }
  const c = el.getContext('2d'); c.clearRect(0, 0, 640, 360);
  for (let i = 0; i < 54; i++) { const a = (i + fxRandom()) / 54 * Math.PI * 2, r = 0.66 + 0.3 * fxRandom(), w = 0.006 + 0.014 * fxRandom(), P = (t, q) => [320 + Math.cos(t) * 330 * q, 180 + Math.sin(t) * 190 * q]; c.fillStyle = hot && i % 3 === 0 ? '#FFD36A' : '#FFFFFF'; c.globalAlpha = 0.35 + 0.5 * fxRandom(); c.beginPath(); c.moveTo(...P(a, r)); c.lineTo(...P(a - w, 1.5)); c.lineTo(...P(a + w, 1.5)); c.fill(); }
  el.style.transition = 'none'; el.style.opacity = String(o); el.style.transform = 'scale(1)'; void el.offsetWidth; el.style.transition = 'opacity .2s ease-in, transform .2s ease-out'; el.style.opacity = '0'; el.style.transform = 'scale(1.18)';
}

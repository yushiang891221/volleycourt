// ---------------------------------------------------------------- 每個動作自己的特效
// 2026-12-14 使用者：「要做每個動作做了有點特效嗎？讓真正做那個動作才會比較有感」→ 以前扣、舉、接、攔碰到球都是一樣的白色小光點，跳起來、落地在體育館沒有任何特效。
//   扣球＝順著球飛的方向噴速度線＋衝擊環；接球＝手臂上一圈往外擴的環（接得差就斷斷續續、很淡）；舉球＝指尖一小圈光＋往上飄的短光；
//   攔網＝沿著網子往左右上方散開；起跳＝腳邊一圈灰＋身體旁往上衝的線；落地＝腳邊揚灰（跳越高越大）；撲救＝身體滑過的地方拖出一道灰。
//   每個 0.15～0.5 秒就不見；自己的最清楚、別人的淡一點。全部共用一個 InstancedMesh，每格只多畫 1 次。只有畫面，判定不變。
const MFX = { lv: 1, shk: 1, N: 340, warm: 0, list: [], mesh: null, a: null, b: null, c: null, d: null, on: !reduceMotion, v: new THREE.Vector3(), w: new THREE.Vector3(), u: new THREE.Vector3(), col: new THREE.Color(), air: false, y: 0, dive: null, up: new THREE.Vector3(0, 1, 0) };
function mfxMesh() {
  const geo = new THREE.InstancedBufferGeometry(), M = MFX; geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(M.N * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
  M.a = at('aP'); M.b = at('aD'); M.c = at('aC'); M.d = at('aS');   // 位置＋種類、方向＋雜湊、顏色＋透明、大小／寬／參數
  const mat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec4 aP, aD, aC, aS; varying vec2 vU; varying vec4 vC, vS; varying float vK, vH;
      void main(){ vU = position.xy; vC = aC; vS = aS; vK = aP.w; vH = aD.w; vec3 p = aP.xyz, d = aD.xyz;
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        if (vK < 0.5) p += (r * vU.x + u * vU.y) * aS.x;                                   /* 灰：正對鏡頭 */
        else if (vK < 1.5) { d = normalize(mix(d, normalize(cameraPosition - p), aS.w)); vec3 t = normalize(abs(d.y) > 0.9 ? cross(d, vec3(1., 0., 0.)) : cross(d, vec3(0., 1., 0.))); p += (t * vU.x + cross(d, t) * vU.y) * aS.x; }   /* 環：d＝環的正面；aS.w＝轉過來面對鏡頭多少（從背後看才不會剛好是側面） */
        else if (vK > 2.5) p += (r * vU.x + u * vU.y) * aS.x + normalize(cameraPosition - p) * 0.12;   /* 3 光、4 爆閃：正對鏡頭、往鏡頭靠一點才不會埋在手裡 */
        else { vec3 s = cross(d, cameraPosition - p); p += d * vU.y * aS.x + normalize(s + vec3(1e-5)) * vU.x * aS.y; }   /* 線：沿著 d */
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    uniforms: { uK: { value: 1.7 } },
    fragmentShader: `uniform float uK; varying vec2 vU; varying vec4 vC, vS; varying float vK, vH;
      void main(){ float a; vec3 c = vC.rgb;
        if (vK < 0.5) { float g = atan(vU.y, vU.x), r = length(vU) * (1.0 + 0.10 * sin(g * 3.0 + vH * 6.3) + 0.06 * sin(g * 5.0 - vH * 9.0)); a = 1.0 - smoothstep(0.45, 0.98, r); c *= 0.9 + 0.12 * vU.y; }
        else if (vK < 1.5) { float r = length(vU), w = vS.y; a = smoothstep(1.0 - w * 2.0, 1.0 - w, r) * (1.0 - smoothstep(1.0 - w * 0.35, 1.0, r)); if (vS.z > 0.0) { float g = fract(atan(vU.y, vU.x) / 6.2832 * 5.0 + vH); a *= smoothstep(vS.z, vS.z + 0.35, abs(g - 0.5) * 2.0); } }
        else if (vK > 3.5) { float g = atan(vU.y, vU.x), r = length(vU), e = mix(0.14, 1.0, pow(abs(cos(g * 4.0 + vH * 6.3)), 22.0) * (0.65 + 0.35 * sin(g * 3.0 + vH * 20.0))); a = 1.0 - smoothstep(e * 0.7, e, r); c = mix(vec3(1.0), c, smoothstep(0.05, 0.45, r)); }
        else if (vK > 2.5) { float r = length(vU); a = pow(max(0.0, 1.0 - r), 1.6); c = mix(vec3(1.0), c, smoothstep(0.0, 0.4, r)); }
        else { float y = vU.y * 0.5 + 0.5, w = y * (1.0 - smoothstep(0.62, 1.0, y)); a = (1.0 - smoothstep(w * 0.55, w + 0.02, abs(vU.x))) * smoothstep(0.0, 0.5, y); c = mix(c, vec3(1.0), 0.3 * (1.0 - abs(vU.x) / max(w, 0.05))); }
        if (vK > 0.5) c *= vK > 3.5 ? uK * 1.7 : uK;   /* 畫面最後會壓亮度，線和環要亮一點才不會灰灰的 */ a *= vC.a; if (a < 0.01) discard; gl_FragColor = vec4(c * a, vK > 2.5 ? a * 0.2 : a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   /* 顏色先乘好透明度：灰、環、線照蓋上去，3 光和 4 爆閃用加亮的（不會變成灰煙） */
  });
  const m = new THREE.Mesh(geo, mat); geo.instanceCount = 0; m.frustumCulled = false; m.renderOrder = 19; m.raycast = () => {}; m.userData.noInk = m.userData.noPick = true; scene.add(m); return (M.mesh = m);
}
// 一顆：k 種類（0 灰、1 環、2 線）、p 位置、d 方向、v 速度、s0→s1 大小、w 寬、life 秒、col、al 濃度、drag 減速
function mfxAdd(k, x, y, z, o) { if (MFX.list.length < MFX.N) MFX.list.push({ k, x, y, z, dx: 0, dy: 1, dz: 0, vx: 0, vy: 0, vz: 0, w: 0.1, gap: 0, face: 0, drag: 0, al: 1, t: 0, h: fxRandom(), delay: 0, ...o }); }
const mfxMine = (x, z) => walk.on && !roomSpectator() && Math.hypot(x - walk.x, z - walk.z) < 1.2;
// 碰到球：kind、q＝打得多好、p＝球的位置、v＝球出去的速度
function moveFxHit(kind, q, p, v, b) {
  if (!MFX.on || !walk.on || LOBBY_MODE) return false;
  if (MFX.lv === 2) return moveFxHit2(kind, q, p, v, b);   /* 第二版（07-z-move-fx2.js） */
  MFX.shk = 1;
  const sand = MAPX.kind === 'beach', mine = mfxMine(p.x, p.z), al = mine ? 1 : 0.6, fp = mine && !tpActive(), sp = v.length(), good = clamp((q - 0.3) / 0.6, 0, 1), D = MFX.v.copy(v).normalize(), A = MFX.w.crossVectors(D, Math.abs(D.y) > 0.9 ? MFX.u.set(1, 0, 0) : MFX.up).normalize(), B = MFX.u.crossVectors(D, A), ax = A.x, ay = A.y, az = A.z, bx = B.x, by = B.y, bz = B.z, dx = D.x, dy = D.y, dz = D.z;
  const Z = fp ? 0.58 : mine ? 1.45 : 1;   /* 第三人稱看自己：鏡頭在背後 3 公尺多，畫大一點才看得到；第一人稱就在眼前，縮小才不擋球 */
  const ring = (s0, s1, life, col, a, w, o = {}) => mfxAdd(1, p.x, p.y, p.z, { dx, dy, dz, s0: s0 * Z, s1: s1 * Z, life, col, al: a * al, w, ...o });
  if (kind === 'spike' || kind === 'serve' || kind === 'hit') {
    const k = clamp((sp - 8) / 16, 0.2, 1) * (kind === 'spike' ? 1 : 0.7), col = q >= 0.88 ? (sand ? '#FF7A00' : '#FFB300') : sand ? '#FFC233' : '#FFE9A8', n = Math.round(7 + 9 * k * (0.5 + 0.5 * good));
    for (let i = 0; i < n; i++) {   // 速度線：圍著球、跟著球衝出去
      const a = (i + fxRandom() * 0.7) / n * Math.PI * 2, r = (0.16 + 0.2 * fxRandom()) * Z, c = Math.cos(a) * r, s = Math.sin(a) * r, L = (0.28 + 0.45 * fxRandom()) * (0.6 + 0.7 * k), f = fp ? 0.5 : 0.1, u = sp * (0.35 + 0.3 * fxRandom());
      mfxAdd(2, p.x + ax * c + bx * s + dx * f, p.y + ay * c + by * s + dy * f, p.z + az * c + bz * s + dz * f, { dx, dy, dz, vx: dx * u + (ax * c + bx * s) * 2, vy: dy * u + (ay * c + by * s) * 2, vz: dz * u + (az * c + bz * s) * 2, s0: L * 0.5 * Z, s1: L * Z, w: (0.022 + 0.014 * k) * Z, life: 0.22 + 0.1 * fxRandom(), col, al: 0.95 * al, drag: 4 });
    }
    if (!fp) { ring(0.14, 0.4 + 0.34 * k, 0.24, '#FFFFFF', 0.85, 0.1); if (q >= 0.88 && kind === 'spike') ring(0.1, 0.6 + 0.4 * k, 0.32, col, 0.9, 0.08, { delay: 0.05 }); }
  } else if (kind === 'bump' || kind === 'dig') {
    const col = q >= 0.88 ? (sand ? '#FFB000' : '#FFD75A') : q >= 0.5 ? (sand ? '#2FE0B0' : '#9CF7DC') : '#FFFFFF', gap = q >= 0.5 ? 0 : 0.35 + 0.3 * (1 - good), y = p.y - BALL_R * 0.7;
    const R = (s0, s1, life, a, w, delay = 0) => mfxAdd(1, p.x, y, p.z, { dx: 0, dy: 1, dz: 0, face: 0.5, s0: s0 * Z, s1: s1 * Z, life, col, al: a * al * (0.5 + 0.5 * good), w, gap, delay });
    R(0.15, 0.66, 0.32, 1, 0.16); if (q >= 0.5) R(0.1, 0.92, 0.42, 0.75, 0.08, 0.06);
    const n = 5 + Math.round(5 * good); for (let i = 0; i < n; i++) { const a = (i + fxRandom()) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); mfxAdd(2, p.x + c * 0.2, y, p.z + s * 0.2, { dx: c * 0.75, dy: 0.66, dz: s * 0.75, vx: c * 3 * Z, vy: 2.3 * Z, vz: s * 3 * Z, s0: 0.06 * Z, s1: 0.14 * Z, w: 0.018 * Z, life: 0.28, col, al: 0.85 * al, drag: 4 }); }
  } else if (kind === 'set' || kind === 'tip') {
    const col = q >= 0.88 ? '#FFD75A' : '#FFFFFF', a = kind === 'set' ? 0.85 : 0.55; ring(0.13, 0.4, 0.28, col, a * (0.5 + 0.5 * good), 0.15, { face: 1 });
    if (kind === 'set') for (let i = 0, n = 3 + Math.round(4 * good); i < n; i++) { const g = fxRandom() * Math.PI * 2, r = (0.14 + 0.12 * fxRandom()) * Z; mfxAdd(2, p.x + Math.cos(g) * r, p.y - 0.05, p.z + Math.sin(g) * r, { dx, dy, dz, vx: v.x * 0.35, vy: v.y * 0.35, vz: v.z * 0.35, s0: 0.06 * Z, s1: 0.15 * Z, w: 0.015 * Z, life: 0.3, col, al: 0.8 * al, drag: 3 }); }
  } else if (kind === 'block') {
    const c0 = vbNetCourts()[0], r = ((c0 ? c0.rot : 0) * Math.PI) / 180, nx = Math.sin(r), nz = Math.cos(r), col = q >= 0.95 ? '#FFC21A' : '#BFE9FF', n = 8 + Math.round(8 * good);
    for (let i = 0; i < n; i++) {   // 像撞到牆：沿著網子左右、上方散開
      const a = -0.25 + (Math.PI + 0.5) * (i + fxRandom() * 0.6) / n, c = Math.cos(a), s = Math.sin(a), u = 3.5 + 3 * fxRandom(), L = 0.14 + 0.16 * fxRandom();
      mfxAdd(2, p.x + nx * c * 0.2, p.y + s * 0.2, p.z + nz * c * 0.2, { dx: nx * c, dy: s, dz: nz * c, vx: nx * c * u, vy: s * u, vz: nz * c * u, s0: L * Z, s1: L * 0.5 * Z, w: 0.024 * Z, life: 0.22 + 0.08 * fxRandom(), col, al: 0.95 * al, drag: 6 });
    }
  } else return false;
  return true;
}
// 腳邊揚灰（k 0～1 大小）；沙灘改噴沙
function mfxDust(x, z, k, al, dx = 0, dz = 0) {
  if (MAPX.kind === 'beach') { mapSandBurst(x, 0.04, z, Math.round((MAP_LITE ? 8 : 22) + 34 * k), 0.8 + 0.9 * k, 1.1 + 1.1 * k, dx, dz, 0.8, 0.05); return; }
  if (FUN.mode === 'dark') return;
  const n = 7 + Math.round(6 * k); for (let i = 0; i < n; i++) { const a = (i + fxRandom() * 0.8) / n * Math.PI * 2, u = (1.5 + 2 * k) * (0.7 + 0.6 * fxRandom()), c = Math.cos(a), s = Math.sin(a), r = 0.07 + 0.07 * k; mfxAdd(0, x + c * 0.16, 0.05 + r * 0.5, z + s * 0.16, { vx: c * u + dx, vy: 0.35 + 0.5 * k * fxRandom(), vz: s * u + dz, s0: r * 0.6, s1: r * (1.5 + 0.7 * fxRandom()), life: 0.32 + 0.2 * k, col: '#F6EEE6', al: 0.62 * al, drag: 6 }); }
}
function mfxTakeoff(x, z, k, mine) {
  const al = mine ? 1 : 0.55; mfxDust(x, z, 0.35 * k, al); const n = 6;
  for (let i = 0; i < n; i++) { const a = (i + fxRandom() * 0.6) / n * Math.PI * 2, r = 0.34 + 0.1 * fxRandom(), L = 0.2 + 0.22 * fxRandom(); mfxAdd(2, x + Math.cos(a) * r, 0.25 + 0.3 * fxRandom(), z + Math.sin(a) * r, { vy: 3.2 + 1.5 * k, s0: L * 0.5, s1: L, w: 0.02, life: 0.26 + 0.08 * fxRandom(), col: '#FFFFFF', al: 0.85 * al * (0.5 + 0.5 * k), drag: 2 }); }
}
function mfxLand(x, z, k, mine) {
  const al = mine ? 1 : 0.6; mfxDust(x, z, k, al);
  if (MAPX.kind !== 'beach' && FUN.mode !== 'dark') mfxAdd(1, x, 0.03, z, { s0: 0.2, s1: 0.55 + 0.55 * k, life: 0.3, col: '#FFFFFF', al: 0.55 * al, w: 0.09 });
  if (mine) vbShake(0.12, 0.012 + 0.018 * k);
}
// 撲出去在地上滑：每滑 16 公分留一小團灰、幾道貼地的線（S＝這個人上一次留灰的位置）
function mfxSlide(S, x, z, mine) {
  const d = Math.hypot(x - S.x, z - S.z); if (d > 1.5) { S.x = x; S.z = z; return; } if (d < 0.16) return;
  const ux = (x - S.x) / d, uz = (z - S.z) / d, al = mine ? 1 : 0.6; S.x = x; S.z = z; if (FUN.mode === 'dark') return;
  if (MAPX.kind === 'beach') { mapSandBurst(x, 0.04, z, MAP_LITE ? 6 : 16, 0.6, 1, ux, uz, 1.4, 0.045); return; }   /* 貼到沙上那一大片由 mapSandDive 噴，這裡是滑過去帶起來的 */
  for (let i = 0; i < 2; i++) { const o = (fxRandom() - 0.5) * 0.5, r = 0.1 + 0.07 * fxRandom(); mfxAdd(0, x - uz * o, 0.07, z + ux * o, { vx: ux * 0.8 - uz * o * 2.5, vy: 0.4, vz: uz * 0.8 + ux * o * 2.5, s0: r * 0.6, s1: r * 1.7, life: 0.5, col: '#F6EEE6', al: 0.6 * al, drag: 4 }); }
  const o = (fxRandom() - 0.5) * 0.7; mfxAdd(2, x - uz * o, 0.06, z + ux * o, { dx: ux, dy: 0, dz: uz, vx: ux * 1.5, vz: uz * 1.5, s0: 0.14, s1: 0.3, w: 0.014, life: 0.26, col: '#FFFFFF', al: 0.7 * al, drag: 3 });
}
// 場上別人（和重播的人）：照骨頭看腳離地、身體貼地（realSync 擺好姿勢後叫）；自己的在 moveFxStep 照起跳、落地那一刻
function moveFxAv(av, dt) {
  if (!MFX.on || LOBBY_MODE || !walk.on || av === TP.av || dt <= 0) return;
  const B = av.real && av.real.B; if (!B || !B.ball_l || !B.foot_l || !B.ball_r || !B.foot_r || !B.pelvis) return;
  const Y = (n) => B[n].matrixWorld.elements[13], h = Math.min(Y('ball_l') - 0.046, Y('foot_l') - 0.1, Y('ball_r') - 0.046, Y('foot_r') - 0.1), E = B.pelvis.matrixWorld.elements, x = E[12], z = E[14], S = av._mfx || (av._mfx = { h, x, z, air: false, top: 0, slide: null });
  const jump = Math.hypot(x - S.x, z - S.z) > 1.5; S.x = x; S.z = z; if (jump) { S.h = h; S.air = h > 0.12; S.top = 0; S.slide = null; return; }
  if (!S.air && h > 0.12) { S.air = true; S.top = h; if ((h - S.h) / dt > 1 && E[13] > 0.8) mfxTakeoff(x, z, 0.8, false); }
  else if (S.air) { S.top = Math.max(S.top, h); if (h < 0.05) { if (S.top > 0.22 && E[13] > 0.5) mfxLand(x, z, clamp(S.top / 0.8, 0.2, 1), false); S.air = false; } }
  S.h = h; if (E[13] < 0.42) { if (S.slide) mfxSlide(S.slide, x, z, false); else { S.slide = { x, z }; if (MAPX.kind !== 'beach') mfxDust(x, z, 0.6, 0.6); } } else S.slide = null;
}
function moveFxStep(dt) {
  const M = MFX; if (!M.mesh) { if (!M.list.length && !walk.on) return; mfxMesh(); }
  moveFxBalls(dt);
  if (M.on && walk.on && !LOBBY_MODE && !RP.on) {
    const a = walk.air; if (a && !a.pan) { if (!M.air) { M.air = true; M.y = 0; mfxTakeoff(walk.x, walk.z, clamp((a.vy || 3) / 4.5, 0.5, 1), true); } M.y = Math.max(M.y, a.y); }
    else if (M.air) { M.air = false; if (walk.landT && performance.now() - walk.landT < 120 && M.y > 0.15) mfxLand(walk.x, walk.z, clamp(M.y / 0.8, 0.2, 1), true); }
    /* 撲救：身體貼到地板才揚灰（看得到自己時照骨盆高度；第一人稱撲出去 0.4 秒後） */
    const B = tpActive() && TP.av && TP.av.real && TP.av.real.B, on = (walk.dive || walk.down > 0) && walk.diveFish !== 'slip', low = on && (B && B.pelvis ? B.pelvis.matrixWorld.elements[13] < 0.42 : !walk.dive || walk.dive.t > 0.4);
    const bx = B && B.pelvis ? B.pelvis.matrixWorld.elements[12] : walk.x, bz = B && B.pelvis ? B.pelvis.matrixWorld.elements[14] : walk.z;
    if (low) { if (M.dive) mfxSlide(M.dive, bx, bz, true); else { M.dive = { x: bx, z: bz }; if (MAPX.kind !== 'beach') mfxDust(bx, bz, 0.7, 1, walk.dive ? walk.dive.vx * 0.5 : 0, walk.dive ? walk.dive.vz * 0.5 : 0); } } else M.dive = null;
  }
  if (!M.list.length && M.warm < 12) { M.warm++; mfxAdd(1, 0, -50, 0, { s0: 0.01, s1: 0.01, life: 0.01 + dt }); }   /* 進場先在地板下 50 公尺畫幾格：顯示卡先準備好，第一次出現才不會頓一下 */
  if (!M.list.length) { M.mesh.visible = false; return; }
  let n = 0; M.list = M.list.filter((q) => {
    if (q.delay > 0) { q.delay -= dt; return true; } q.t += dt; const u = q.t / q.life; if (u >= 1) return false;
    if (q.fol) { M.v.setFromMatrixPosition(q.fol.matrixWorld); if (q.to) M.v.lerp(M.w.setFromMatrixPosition(q.to.matrixWorld), q.f); q.x = M.v.x; q.y = M.v.y; q.z = M.v.z; }   /* 跟著手走 */
    const f = Math.exp(-q.drag * dt), e = 1 - (1 - u) * (1 - u), s = q.s0 + (q.s1 - q.s0) * e, c = M.col.set(q.col); q.vx *= f; q.vy *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    const l = Math.hypot(q.dx, q.dy, q.dz) || 1; q.i = n; M.a.setXYZW(n, q.x, q.y, q.z, q.k); M.b.setXYZW(n, q.dx / l, q.dy / l, q.dz / l, q.h); M.c.setXYZW(n, c.r, c.g, c.b, q.al * (q.k === 0 ? (1 - u) * Math.min(1, u * 8) : 1 - u * u)); M.d.setXYZW(n, s, q.k === 1 ? q.w * (1 - 0.5 * u) : q.w, q.gap, q.face); n++; return true;
  });
  M.mesh.material.uniforms.uK.value = MAPX.kind === 'beach' ? 2.6 : 1.7;   /* 沙灘很亮：線和環要更亮才看得到 */
  M.mesh.geometry.instanceCount = n; M.mesh.visible = n > 0; M.a.needsUpdate = M.b.needsUpdate = M.c.needsUpdate = M.d.needsUpdate = true;
}

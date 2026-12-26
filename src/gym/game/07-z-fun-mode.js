// ---- 娛樂模式（2026-12-07 使用者）：自訂房間房主選一個，比賽開始才生效、回到等待就恢復；積分賽一律一般
//   dark 關燈：全場暗到只剩人影，球變成螢光黃綠色會發光，球旁邊一顆點光源照亮附近的人和地板
//   cloth 黑布：照實際「黑布排球」，黑布從離地 CLOTH_LOW 一路蓋到網子上緣（下面留空，要彎腰蹲低才看得到對面的腳）；對面的名條被黑布擋住時也藏起來
//   之後的道具也接在這裡（funModeChanged 從 07-net 的 roomViewChanged 呼叫，練習模式的本機房間也會走到）
const FUN = { mode: 'none', save: null, light: null, at: new THREE.Vector3(0, 2, 0) };
function funModeChanged(rules) {
  const f = rules && rules.flow, mode = f && f.phase === 'playing' && !netRanked() ? rules.fun || 'none' : 'none';
  if (mode === FUN.mode) return;
  if (FUN.mode === 'dark') funDark(false);
  if (FUN.mode === 'cloth') funCloth(false);
  if (FUN.mode === 'items') funItems(false);
  FUN.mode = mode; VM.funCloth = mode === 'cloth'; VM.funSmoke = null;   // 電腦隔著布、煙反應慢一點（engine/ai.js vmVeil，這台在跑電腦時才有用）
  if (mode === 'dark') funDark(true);
  if (mode === 'items') funItems(true);
  if (window.wakeRender) window.wakeRender(500);
}
// 做法：後製加一道「整個畫面乘 DARK.k」（人物、牆、窗戶很多是不吃燈光的材質，只關燈壓不暗；
//   three.js 0.160 的 AgX 色調也不吃 toneMappingExposure，所以不能用曝光）。在泛光之後、色調處理之前乘，球的發光暈開也一起算進去
//   球的自發光、球旁的點光源再按比例調高 → 只有球和球附近是亮的；名條、介面是網頁元素不受影響
const DARK = { k: 0.017, glow: 44, light: 88, line: 10 };   /* 12-07 使用者：再暗一點點（0.025→0.017，球、光、線按比例補回） */   /* AgX 會把暗部拉亮，k 要很小才像關燈 */
const funDimPass = { enabled: false, uniforms: { k: { value: 1 } } };   // 12-24 併進最後一段一起乘（js/post-final.js），不用多一趟
function funDark(on) {
  if (on) {
    FUN.save = { bg: scene.background, ball: { e: ballMat.emissive.getHex(), map: ballMat.emissiveMap, i: ballMat.emissiveIntensity }, hot: { e: ballHot.emissive.getHex(), map: ballHot.emissiveMap, i: ballHot.emissiveIntensity } };
    HALL_SH.dark = true; hallShadeSet(); funDimPass.uniforms.k.value = DARK.k; funDimPass.enabled = true; scene.background = new THREE.Color('#000000');
    ballMat.emissive.set('#C8FF2E'); ballMat.emissiveMap = BALL_TEX.map; ballMat.emissiveIntensity = DARK.glow; ballMat.needsUpdate = true;
    /* 可以打的時候球換成 ballHot（發亮提示）：也要一起變螢光，不然一進到手邊就變暗、離開又亮＝一直閃（2026-12-07 使用者：球在空中打的過程一直閃）；提示版再亮一點、偏白 */
    ballHot.emissive.set('#E6FF8A'); ballHot.emissiveMap = BALL_TEX.map; ballHot.emissiveIntensity = DARK.glow * 1.35; ballHot.needsUpdate = true;
    if (!FUN.light) FUN.light = new THREE.PointLight('#D6FF70', DARK.light, 9, 1.6);
    scene.add(FUN.light);
    if (!NETGLOW.light) NETGLOW.light = new THREE.PointLight('#5CEBFF', 0, 7, 1.6);   /* 撞網閃光：模式一開就掛著（亮度 0），撞網才亮；中途加燈會讓全部材質重編、卡一下 */
    scene.add(NETGLOW.light);
    arenaDark(true);   /* 體育館：先換回會吃燈光的地板，發光線、球照在地上的光才看得到 */
    funFloorBlack(true);
    funCourtLines(true);
  } else {
    const s = FUN.save; if (!s) return;
    HALL_SH.dark = false; hallShadeSet(); funDimPass.enabled = false; scene.background = s.bg;
    ballMat.emissive.setHex(s.ball.e); ballMat.emissiveMap = s.ball.map; ballMat.emissiveIntensity = s.ball.i; ballMat.needsUpdate = true;
    ballHot.emissive.setHex(s.hot.e); ballHot.emissiveMap = s.hot.map; ballHot.emissiveIntensity = s.hot.i; ballHot.needsUpdate = true;
    if (FUN.light) scene.remove(FUN.light);
    if (NETGLOW.light) scene.remove(NETGLOW.light);
    funCourtLines(false); funFloorBlack(false); arenaDark(false); funHideCols(false); funRippleClear(); funNetGlowClear(); funStepsClear(); funFishClear(); funSetPathEnd(true); funShieldClear(); if (SB.mesh) SB.mesh.visible = false;
    FUN.save = null;
  }
}
// 排球場地板的線微微發光（2026-12-07 使用者）：線是畫在地板貼圖上的 → 另外畫一張「只有線」的貼圖當地板的自發光，關燈時才掛上
//   線的位置跟 03-venue-build 的 courtTexture 一樣（18×9 外框、中線、兩條 3 m 攻擊線、線寬 5 cm）
const FUN_LINES = new Map(), FUN_LINE_TEX = new Map();
function funLineTex(fw, fd) {
  const key = fw + 'x' + fd; if (FUN_LINE_TEX.has(key)) return FUN_LINE_TEX.get(key);
  const PXL = 48, cv = document.createElement('canvas'); cv.width = Math.round(fw * PXL); cv.height = Math.round(fd * PXL);
  const c = cv.getContext('2d'), P = (m) => m * PXL, lw = 0.05 * PXL, x0 = (fw - 18) / 2, y0 = (fd - 9) / 2;
  c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.strokeStyle = '#fff'; c.lineWidth = lw;
  c.strokeRect(P(x0) + lw / 2, P(y0) + lw / 2, P(18) - lw, P(9) - lw);
  for (const x of [fw / 2, fw / 2 - 3, fw / 2 + 3]) { c.beginPath(); c.moveTo(P(x), P(y0)); c.lineTo(P(x), P(y0 + 9)); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); FUN_LINE_TEX.set(key, t); return t;
}
function funCourtLines(on) {
  if (!on) { for (const [m, v] of FUN_LINES) { m.emissive.setHex(v.e); m.emissiveMap = v.map; m.emissiveIntensity = v.i; m.needsUpdate = true; } FUN_LINES.clear(); return; }
  itemsGroup.traverse((o) => {
    const m = o.material; if (!o.userData.courtFloor || !m || !m.emissive || FUN_LINES.has(m)) return;
    let g = o.parent; while (g && g.userData.itemId == null) g = g.parent;
    const it = g && state.items.find((x) => x.id === g.userData.itemId), def = it && CAT[it.type];
    if (!def || def.court !== 'vb' || !o.geometry.parameters) return;
    FUN_LINES.set(m, { e: m.emissive.getHex(), map: m.emissiveMap, i: m.emissiveIntensity });
    m.emissive.set('#CFF4FF'); m.emissiveMap = funLineTex(o.geometry.parameters.width, o.geometry.parameters.height); m.emissiveIntensity = DARK.line; m.needsUpdate = true;
  });
}
// 球落地（vmMark）：地板線界內變綠、出界變紅，亮 LAND_MS 再回白色（2026-12-07 使用者）
const LAND_MS = 2000; let funLandT = 0;
function funLandLines(inside) {
  if (FUN.mode !== 'dark' || !FUN_LINES.size) return;
  for (const m of FUN_LINES.keys()) { m.emissive.set(inside ? '#3DFF6E' : '#FF3B3B'); m.emissiveIntensity = DARK.line * 1.8; }
  const t = ++funLandT;
  setTimeout(() => { if (t !== funLandT) return; for (const m of FUN_LINES.keys()) { m.emissive.set('#CFF4FF'); m.emissiveIntensity = DARK.line; } }, LAND_MS);
}
// 球落地的地板波紋（2026-12-07 使用者：「關燈模式扣球落地後會地板有一個波形往外擴散」）：球碰地那一刻（vbFloorImpact）從落點冒出三圈螢光往外擴散再淡掉；
//   顏色跟球一樣螢光黃綠，越用力（扣球）圈越大、越久。亮度要先乘很大，後製整個畫面還會乘 DARK.k
const RIPPLE = { set: new Set(), last: [], geo: new THREE.PlaneGeometry(2, 2), col: new THREE.Color('#C8FF2E'), gain: 34 };
const RIPPLE_FS = 'uniform float e; uniform vec3 col; varying vec2 vUv;' +
  'void main(){ float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard; float f = 1.0 - pow(1.0 - e, 2.4), w = 0.014 + 0.022 * e, s = 0.0;' +
  ' for (int i = 0; i < 3; i++) { float ri = f - float(i) * (0.06 + 0.12 * e); if (ri > 0.0) s += exp(-pow((r - ri) / w, 2.0)) * (1.0 - 0.3 * float(i)); }' +
  ' float flash = exp(-r * r / 0.003) * pow(max(0.0, 1.0 - e * 5.0), 2.0) * 1.2;' +
  ' gl_FragColor = vec4(col * (s + flash) * pow(1.0 - e, 1.5) * smoothstep(1.0, 0.85, r), 1.0); }';
function funRipple(p, k) {
  if (FUN.mode !== 'dark') return;
  const now = performance.now(); if (RIPPLE.last.some((r) => now - r.t < 800 && Math.hypot(r.x - p.x, r.z - p.z) < 0.8)) return;   /* 同一個落點 0.8 秒內只放一次（2026-12-07 使用者：球不在了還持續閃＝連線時同一個落地被重送很多次） */
  RIPPLE.last = RIPPLE.last.filter((r) => now - r.t < 800); RIPPLE.last.push({ t: now, x: p.x, z: p.z });
  const R = 1.6 + 2.6 * k, life = 900 + 700 * k;
  const mat = new THREE.ShaderMaterial({
    uniforms: { e: { value: 0 }, col: { value: RIPPLE.col.clone().multiplyScalar(RIPPLE.gain * (0.55 + 0.45 * k)) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: RIPPLE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...FLOOR_PO,
  });
  const m = new THREE.Mesh(RIPPLE.geo, mat); m.rotation.x = -Math.PI / 2; m.scale.set(R, R, 1); m.position.set(p.x, 0.016, p.z); m.renderOrder = 2;
  scene.add(m); RIPPLE.set.add(m); if (window.wakeRender) window.wakeRender(life + 100);
  const t0 = performance.now();
  (function anim() {
    const e = (performance.now() - t0) / life;
    if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); RIPPLE.set.delete(m); return; }
    mat.uniforms.e.value = e; requestAnimationFrame(anim);
  })();
}
function funRippleClear() { for (const m of RIPPLE.set) if (m.parent) m.parent.remove(m); }
// 攔網攔回去的禁止通行符號（2026-12-07 使用者：「攔網回去的話可以在地板顯示一個禁止通行⛔️的符號」「就想像地板是一個電子看板」「是攔網把球攔回去的地方」）：
//   關燈模式，攔網把球攔回扣球那邊的那一刻（vbImpact）→ 攔網那一點下方、攔網這邊的地板像 LED 看板亮出點陣的禁止符號（槓跟網子平行）：
//   從中間往外一圈圈點亮、閃兩下、停一下再暗掉
let NOENTRY_TEX = null;
function funNoEntryTex() {
  if (NOENTRY_TEX) return NOENTRY_TEX;
  const N = 26, C = 10, src = document.createElement('canvas'); src.width = src.height = N; const s = src.getContext('2d');
  s.fillStyle = '#FF2B2B'; s.beginPath(); s.arc(N / 2, N / 2, N / 2 - 0.6, 0, Math.PI * 2); s.fill();
  s.fillStyle = '#FFFFFF'; s.fillRect(4, 10.5, N - 8, 5);
  const px = s.getImageData(0, 0, N, N).data, c = document.createElement('canvas'); c.width = c.height = N * C; const x = c.getContext('2d');
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4; if (px[k + 3] < 90) continue;
    x.fillStyle = `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.38, 0, Math.PI * 2); x.fill();
  }
  NOENTRY_TEX = new THREE.CanvasTexture(c); NOENTRY_TEX.colorSpace = THREE.SRGBColorSpace; return NOENTRY_TEX;
}
function funNoEntry(p, dx, dz) {
  if (FUN.mode !== 'dark') return;
  const life = 2000, D = 2.2, n = Math.hypot(dx, dz) || 1, back = 1.25;   // 往攔網這邊退 1.25 m：整個圖案在攔網的人腳下這半場，不壓到網子另一邊
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: funNoEntryTex() }, a: { value: 0 }, rev: { value: 0 }, g: { value: RIPPLE.gain * 0.42 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float a, rev, g; varying vec2 vUv; void main(){ if (length(vUv - 0.5) * 2.0 > rev) discard; vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * t.a * a * g, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...FLOOR_PO,
  });
  const m = new THREE.Mesh(RIPPLE.geo, mat); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0); m.scale.set(D / 2, D / 2, 1);
  m.position.set(p.x + dx / n * back, 0.018, p.z + dz / n * back); m.renderOrder = 3; scene.add(m); RIPPLE.set.add(m); if (window.wakeRender) window.wakeRender(life + 100);
  const t0 = performance.now();
  (function anim() {
    const t = performance.now() - t0, e = t / life;
    if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); RIPPLE.set.delete(m); return; }
    const blink = t > 220 && t < 560 && Math.floor((t - 220) / 85) % 2 === 0 ? 0.25 : 1;   // 亮完閃兩下
    mat.uniforms.rev.value = Math.min(1.01, t / 200); mat.uniforms.a.value = blink * (e > 0.72 ? 1 - (e - 0.72) / 0.28 : 1); requestAnimationFrame(anim);
  })();
}
// 地板倒數發球秒數（2026-12-07 使用者：「地板可以有倒數發球的秒數」）：關燈模式，裁判吹哨後到發球員拋球前，
//   兩個半場中間各亮一個 LED 點陣大數字（各自從自己的底線看是正的），每跳一秒閃一下，剩 3 秒變紅
const SCD = { tex: {}, m: [], n: -1, t: 0 };
function funCdTex(n) {
  if (SCD.tex[n]) return SCD.tex[n];
  const W = 16, H = 22, C = 10, src = document.createElement('canvas'); src.width = W; src.height = H; const s = src.getContext('2d');
  s.fillStyle = '#fff'; s.font = 'bold 24px Arial, sans-serif'; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillText(String(n), W / 2, H / 2 + 1);
  const px = s.getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = W * C; c.height = H * C; const x = c.getContext('2d');
  x.fillStyle = '#fff';
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (px[(j * W + i) * 4 + 3] < 110) continue; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.38, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (SCD.tex[n] = t);
}
function funServeCd() {
  const now = performance.now();
  const tossing = !!(walk.serve || walk.jserve || balls.some((b) => b.m.position.y > 2.2) || (NET.peers && [...NET.peers.values()].some((q) => q && q.tossing)));
  const n = FUN.mode === 'dark' && VM.on && VM.c && VM.phase === 'serve' && !VM.netPaused && now >= VM.whT && isFinite(VM.srvDl) && !tossing ? Math.ceil((VM.srvDl - now) / 1000) : 0;
  if (n <= 0 || n > 8) { for (const m of SCD.m) m.visible = false; SCD.n = -1; return; }
  if (!SCD.m.length) for (let i = 0; i < 2; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, col: { value: new THREE.Color() }, a: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 col; uniform float a; varying vec2 vUv; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(col * t.r * t.a * a, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...FLOOR_PO,
    });
    const m = new THREE.Mesh(RIPPLE.geo, mat); m.rotation.order = 'YXZ'; m.renderOrder = 3; m.scale.set(2.3 * 16 / 22, 2.3, 1); scene.add(m); SCD.m.push(m);   // 數字約 4.6 m 高：半場 9 m 見方，從底線、遠處看都認得出來
  }
  if (n !== SCD.n) { SCD.n = n; SCD.t = now; for (const m of SCD.m) m.material.uniforms.map.value = funCdTex(n); if (window.wakeRender) window.wakeRender(1200); }
  const r = (VM.c.rot * Math.PI) / 180, hot = n <= 3, k = 1 + 1.2 * Math.exp(-(now - SCD.t) / 120);   // 跳秒那一下比較亮
  SCD.m.forEach((m, i) => {
    const sd = i ? 1 : -1, [wx, wz] = toWorldOf(VM.c, sd * 4.5, 0), ux = -sd * Math.cos(r), uz = sd * Math.sin(r);   // 數字的「上」朝網子
    m.position.set(wx, 0.017, wz); m.rotation.set(-Math.PI / 2, Math.atan2(-ux, -uz), 0); m.visible = true;
    m.material.uniforms.col.value.set(hot ? '#FF3B30' : '#C8FF2E').multiplyScalar(RIPPLE.gain * 0.36 * k);
  });
}
// 球打到網子，網子亮起來（2026-12-08 使用者：「關燈模式想要做的酷一點，如果球打在網子上網子會亮起來」）：
//   在網面上疊一層「只畫網線」的發光層（跟網子共用同一份形狀，網子被打到鼓起來、晃的時候一起晃）：
//   打到的那一點先白光爆亮，接著一圈電光沿著網線往兩邊衝到標誌桿外，整張網閃一下再暗掉；白帶也亮、網子旁邊的人被照亮一下
//   從 sfx('net'/'tape') 呼叫 → 自己打的、連線別人打的、伺服器裁判、重播都會亮
const NETGLOW = { set: new Set(), last: { t: 0, x: 0, z: 0 }, light: null, col: new THREE.Color('#38E8FF'), hot: new THREE.Color('#F2FFFF'), gain: 70 };
const NETGLOW_VS = 'varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const NETGLOW_FS = 'uniform sampler2D map; uniform mat3 uvT; uniform vec2 hit; uniform float t, amp; uniform vec3 col, hot; varying vec2 vUv; varying vec2 vP;' +
  ' void main(){ float a = texture2D(map, (uvT * vec3(vUv, 1.0)).xy).a; if (a < 0.01) discard; float d = distance(vP, hit), r = t * 12.0;' +
  ' float ring = exp(-pow((d - r) / (0.3 + 0.6 * t), 2.0)) * exp(-t * 1.5) * 1.3;' +   // 電光沿網線往外衝
  ' float ring2 = exp(-pow((d - r * 0.6) / 0.28, 2.0)) * exp(-t * 2.6) * 0.7;' +      // 後面跟一圈小的
  ' float core = exp(-d * d / 0.3) * exp(-t * 4.0) * 2.6;' +                           // 打到的那一點爆亮
  ' float wash = 0.12 * exp(-t * 2.2) * (0.8 + 0.2 * sin(t * 95.0));' +                // 整張網閃一下（帶一點電流閃爍）
  ' float s = (ring + ring2 + core + wash) * amp; vec3 c = mix(col, hot, clamp(core * 0.5 + ring * 0.25, 0.0, 1.0));' +
  ' gl_FragColor = vec4(c * s * a, 1.0); }';
function funNetFind(p) {   // 離打到的點最近的那張網（打到的點換成網面座標：x＝沿網子、y＝高、z＝離網面）
  let best = null; const lp = new THREE.Vector3();
  for (const g of itemsGroup.children) for (const o of g.children) {
    if (!o.userData.netMesh) continue;
    o.updateWorldMatrix(true, false); lp.copy(p); o.worldToLocal(lp);
    const D = o.userData.netMesh, dz = Math.abs(lp.z);
    if (dz < 1.2 && Math.abs(lp.x) < D.span / 2 + 0.6 && (!best || dz < best.dz)) best = { o, g, dz, x: lp.x, y: lp.y };
  }
  return best;
}
function funNetGlow(p, q, tape) {
  if (FUN.mode !== 'dark' || !p) return;
  const now = performance.now(), L = NETGLOW.last;
  if (now - L.t < 150 && Math.hypot(p.x - L.x, p.z - L.z) < 1) return;   /* 同一下撞網（本機＋連線回報）只亮一次 */
  L.t = now; L.x = p.x; L.z = p.z;
  const f = funNetFind(p); if (!f) return;
  const m = f.o, tex = m.material.map; if (!tex) return;
  tex.updateMatrix();
  let ov = m.userData.funGlow;
  if (!ov) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uvT: { value: new THREE.Matrix3() }, hit: { value: new THREE.Vector2() }, t: { value: 0 }, amp: { value: 0 }, col: { value: new THREE.Color() }, hot: { value: new THREE.Color() } },
      vertexShader: NETGLOW_VS, fragmentShader: NETGLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    ov = new THREE.Mesh(m.geometry, mat); ov.renderOrder = 4; m.add(ov);   // 共用網子的形狀：網子晃，發光層跟著晃
    const tp = m.userData.netMesh.bands || f.g.children.find((q2) => q2.userData.netTape);
    if (tp) { const tm = new THREE.Mesh(tp.geometry, new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); tm.raycast = () => {}; tm.renderOrder = 4; tm.material.polygonOffset = true; tm.material.polygonOffsetFactor = tm.material.polygonOffsetUnits = -2; /* 12-26 白帶現在上下一整組，放大會歪掉，改成貼在上面 */ tp.add(tm); ov.userData.tape = tm; }
    m.userData.funGlow = ov; NETGLOW.set.add(ov);
  }
  ov.visible = true; if (ov.userData.tape) ov.userData.tape.visible = true;
  const U = ov.material.uniforms, k = clamp(q || 0.6, 0.3, 1.3);
  U.map.value = tex; U.uvT.value.copy(tex.matrix); U.hit.value.set(f.x, f.y); U.amp.value = NETGLOW.gain * (0.6 + 0.5 * k);
  U.col.value.copy(NETGLOW.col); U.hot.value.copy(NETGLOW.hot);
  if (NETGLOW.light) NETGLOW.light.position.set(p.x, p.y, p.z);
  const life = 1400, t0 = now, id = (ov.userData.id = (ov.userData.id || 0) + 1);
  if (window.wakeRender) window.wakeRender(life + 100);
  (function anim() {
    if (ov.userData.id !== id) return;   // 又撞了一次：交給新的那次
    const t = (performance.now() - t0) / 1000;
    if (t * 1000 >= life || FUN.mode !== 'dark') {
      ov.visible = false; if (ov.userData.tape) ov.userData.tape.visible = false; if (NETGLOW.light) NETGLOW.light.intensity = 0; return;
    }
    U.t.value = t;
    if (ov.userData.tape) ov.userData.tape.material.color.copy(NETGLOW.col).lerp(NETGLOW.hot, 0.5).multiplyScalar(NETGLOW.gain * 0.45 * k * (tape ? 1.6 : 0.8) * Math.exp(-t * 2.4));
    if (NETGLOW.light) NETGLOW.light.intensity = DARK.light * 0.9 * k * Math.exp(-t * 4.5);
    requestAnimationFrame(anim);
  })();
}
function funNetGlowClear() {
  for (const ov of NETGLOW.set) { ov.userData.id = (ov.userData.id || 0) + 1; ov.visible = false; if (ov.userData.tape) ov.userData.tape.visible = false; }
  if (NETGLOW.light) NETGLOW.light.intensity = 0;
}
// 牆上的大電子記分板（2026-12-08 使用者：「因為關燈不是都很暗嗎，旁邊牆壁上想要變成有一個大大的電子記分板」）：
//   關燈模式比賽中，比賽球場旁邊（邊線那側）的牆上掛一面 LED 點陣看板，面向球場：兩隊名字、大比分、局數、發球方的小球；
//   得分那一隊的數字閃三下。看板左右＝從球場看過去的左右（左邊是球場左半場那隊）
const SB = { mesh: null, cv: null, tex: null, key: '', c: null, place: '', sc: null, flash: [-1e9, -1e9], drawT: 0, W: 14, H: 5.6, gain: 46 };
let SB_DOTS = null;
function funBoardDots(cx, P) {   // LED 點的遮罩：亮的點照內容顏色、沒亮的點很暗的灰
  if (!SB_DOTS) {
    const on = document.createElement('canvas'), off = document.createElement('canvas'); on.width = on.height = off.width = off.height = P;
    const a = on.getContext('2d'); a.fillStyle = '#fff'; a.beginPath(); a.arc(P / 2, P / 2, P * 0.4, 0, Math.PI * 2); a.fill();
    const b = off.getContext('2d'); b.fillStyle = '#1C1C1C'; b.beginPath(); b.arc(P / 2, P / 2, P * 0.4, 0, Math.PI * 2); b.fill();
    SB_DOTS = { on: cx.createPattern(on, 'repeat'), off: cx.createPattern(off, 'repeat') };
  }
  return SB_DOTS;
}
function funBoardDraw(d, now) {
  if (!SB.cv) { SB.cv = document.createElement('canvas'); SB.cv.width = 1280; SB.cv.height = 512; SB.tex = new THREE.CanvasTexture(SB.cv); SB.tex.colorSpace = THREE.SRGBColorSpace; SB.tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
  const W = 1280, H = 512, c = SB.cv.getContext('2d'), FONT = (w, px) => `${w} ${px}px "Arial Black", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
  c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle';
  const COL = ['#FF5A36', '#1EE0B8'];
  d.cols.forEach((t, i) => {   // i＝0 左、1 右
    const cx = i ? 1020 : 260, blink = now - SB.flash[t] < 1500 && Math.floor((now - SB.flash[t]) / 250) % 2 === 1;
    c.fillStyle = '#FFFFFF'; c.font = FONT(900, 76); let name = uiT(d.names[t]); while (c.measureText(name).width > 430 && name.length > 1) name = name.slice(0, -1);
    c.fillText(name, cx, 64);
    if (d.srv === t) { c.fillStyle = '#C8FF2E'; c.beginPath(); c.arc(cx - Math.min(430, c.measureText(name).width) / 2 - 46, 64, 24, 0, Math.PI * 2); c.fill(); }   // 發球方：名字旁一顆螢光球
    if (!blink) { const txt = String(d.sc[t]); c.font = FONT(900, 330); const fw = c.measureText(txt).width; if (fw > 400) c.font = FONT(900, Math.floor(330 * 400 / fw)); c.fillStyle = COL[t]; c.fillText(txt, cx, 320); }   // 兩位數縮小一點，不擠到中間
  });
  c.fillStyle = '#FFD23F'; c.font = FONT(900, 64); c.fillText(uiT(d.multi ? `第 ${d.setNo} 局` : `先到 ${d.to} 分`), W / 2, 180, 330);
  if (d.multi && d.sets) { c.font = FONT(900, 130); c.fillStyle = '#FFFFFF'; c.fillText(String(d.sets[d.cols[0]]), W / 2 - 72, 320); c.fillText(String(d.sets[d.cols[1]]), W / 2 + 72, 320); c.fillRect(W / 2 - 18, 312, 36, 16); c.font = FONT(900, 52); c.fillStyle = '#9FB4C8'; c.fillText('局數', W / 2, 440); }
  else { c.fillStyle = '#FFFFFF'; c.font = FONT(900, 160); c.fillText(':', W / 2, 300); }
  const D = funBoardDots(c, 8);
  c.globalCompositeOperation = 'destination-in'; c.fillStyle = D.on; c.fillRect(0, 0, W, H);      // 內容只留在 LED 點上
  c.globalCompositeOperation = 'destination-over'; c.fillStyle = D.off; c.fillRect(0, 0, W, H);   // 沒亮的點
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  SB.tex.needsUpdate = true;
}
function funBoardPlace() {   // 掛在球場邊線那側、比較近的那面牆上；牆太遠就掛在邊線外 12 m 的空中
  const C = VM.c, r = (C.rot * Math.PI) / 180, b = state.building, poly = b.poly;
  const xs = poly ? poly.map((q) => q[0]) : [-b.L / 2, b.L / 2], zs = poly ? poly.map((q) => q[1]) : [-b.W / 2, b.W / 2];
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Z0 = Math.min(...zs), Z1 = Math.max(...zs);
  let best = null;
  for (const s of [-1, 1]) {
    const dx = s * Math.sin(r), dz = s * Math.cos(r);   // 球場局部 ±z（邊線外）在世界的方向
    const tx = Math.abs(dx) > 1e-6 ? ((dx > 0 ? X1 : X0) - C.x) / dx : Infinity, tz = Math.abs(dz) > 1e-6 ? ((dz > 0 ? Z1 : Z0) - C.z) / dz : Infinity, t = Math.min(tx, tz);
    if (t > 4.5 && (!best || t < best.t)) best = { t, dx, dz, s };
  }
  if (!best) return false;
  if (MAPX.kind === 'arena') best.t = Math.abs(best.dz) > 0.5 ? ARENA_Z : ARENA_X;   /* 大型體育館：立在場邊擋板上面 */
  const t = MAPX.kind === 'arena' ? best.t - 0.12 : Math.min(best.t, 4.5 + 12) - 0.12, y = Math.max(SB.H / 2 + 2.2, Math.min((b.H || 8) - SB.H / 2 - 0.6, 5.2));
  SB.mesh.position.set(C.x + best.dx * t, y, C.z + best.dz * t);
  SB.mesh.rotation.set(0, Math.atan2(-best.dx, -best.dz), 0);   // 正面朝球場
  SB.side = best.s;   // 看板的左邊＝從球場看過去的左邊：面向 +s 那面牆時，左手邊是局部 s 號的 x
  return true;
}
// 關燈時把整個場館沿牆的鋼構柱藏起來（2026-12-08 使用者：「柱子擋到電子計分板了」「把整個場館的柱子拿掉」）：
//   整組柱子（cols）設不顯示；第三人稱擋鏡頭的隱藏（hideOccluders）只動柱子裡的零件，平面圖的結構開關可能中途又打開 → 每格檢查；關燈結束照原本還原
const COLS_SAVE = new Map();
function funHideCols(on) {
  if (!on) { for (const [c, v] of COLS_SAVE) c.visible = v; COLS_SAVE.clear(); return; }
  for (const c of cols) { if (!COLS_SAVE.has(c)) COLS_SAVE.set(c, c.visible); if (c.visible) c.visible = false; }
}
function funBoard() {
  if (FUN.mode === 'dark') funHideCols(true);
  if (FUN.mode !== 'dark' || !VM.on || !VM.c) { if (SB.mesh) SB.mesh.visible = false; return; }
  if (SB.f === frameNo) return; SB.f = frameNo;   /* 一格會畫好幾次（後製），只算一次 */
  if (!SB.mesh) {
    funBoardDraw({ cols: [0, 1], names: ['', ''], sc: [0, 0], srv: -1, multi: false, to: 7 }, 0);
    SB.mesh = new THREE.Mesh(new THREE.PlaneGeometry(SB.W, SB.H), new THREE.MeshBasicMaterial({ map: SB.tex, color: new THREE.Color(SB.gain, SB.gain, SB.gain) }));
    SB.mesh.renderOrder = 1; scene.add(SB.mesh);
  }
  const b = state.building, pk = [VM.c.id, VM.c.x, VM.c.z, VM.c.rot, b.L, b.W, b.H].join('|');
  if (SB.place !== pk) { SB.place = pk; SB.ok = funBoardPlace(); }
  SB.mesh.visible = !!SB.ok; if (!SB.ok) return;
  const now = performance.now(), sc = VM.sc || [0, 0];
  if (SB.sc && SB.sc[2] === VM.setNo) for (const t of [0, 1]) if (sc[t] > SB.sc[t]) { SB.flash[t] = now; if (window.wakeRender) window.wakeRender(1600); }
  SB.sc = [sc[0], sc[1], VM.setNo];
  let srv = -1; try { const id = VM.host ? (VM.phase === 'serve' || VM.phase === 'rally' ? vmServer() : null) : VM.srvId; srv = id ? vmTeamOf(id) : -1; } catch (e) { /* 還沒分隊 */ }
  const leftT = vmSide(0) === SB.side ? 0 : 1, multi = typeof vmMulti === 'function' && vmMulti();
  const d = { cols: [leftT, 1 - leftT], names: [vmTeamLabel(0), vmTeamLabel(1)], sc: [sc[0], sc[1]], srv, multi, setNo: VM.setNo, sets: VM.sets, to: VM.to || 7 };
  const flashing = now - Math.max(...SB.flash) < 1600, key = JSON.stringify(d) + (flashing ? Math.floor(now / 250) : '');
  if (key !== SB.key) { SB.key = key; funBoardDraw(d, now); }
}
// 地板整個變成黑色的電子看板（2026-12-08 使用者：「地板就整個改成黑色的電子看板，不要說燈照到還看得到原本地板的顏色」）：
//   關燈時把球場那片運動地板（PU 地，含外圍綠色）改成純黑、拿掉花紋貼圖，球的燈照到也只剩一點反光；
//   地板上亮的只有球場線、波紋、禁止通行、倒數、腳印這些「看板內容」。關燈結束照原本的還原（材質可能共用，所以記材質不記網格）
//   （12-08 曾試過整個館全黑，使用者選回只黑運動地板）
//   球的燈照到人和網子還看得到
const FUN_FLOORS = new Map();
function funFloorBlack(on) {
  if (!on) {
    for (const [m, v] of FUN_FLOORS) { m.color.setHex(v.c); m.map = v.map; if (v.e != null) { m.emissive.setHex(v.e); m.emissiveMap = v.em; } m.needsUpdate = true; }
    FUN_FLOORS.clear(); return;
  }
  const bb = new THREE.Box3(), sz = new THREE.Vector3();
  const flat = (o) => { bb.setFromObject(o); bb.getSize(sz); return sz.y < 0.03 && bb.max.y < 0.08 && sz.x * sz.z > 4; };   // 平貼地面、4 m² 以上＝地板
  const black = (m, glow) => {
    if (!m || !m.color || m.isShaderMaterial || FUN_FLOORS.has(m)) return;
    const keepE = glow && m.emissive;
    FUN_FLOORS.set(m, { c: m.color.getHex(), map: m.map, e: keepE ? m.emissive.getHex() : null, em: keepE ? m.emissiveMap : null });
    m.color.set('#000000'); m.map = null; if (keepE) { m.emissive.set('#000000'); m.emissiveMap = null; } m.needsUpdate = true;
  };
  const mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]);
  /* 2026-12-08 使用者選：只有運動地板（球場那片 PU 地，含外圍綠色）全黑；牆、木頭地板、窗戶照原本關燈，很暗但隱約看得到 */
  itemsGroup.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.userData.courtFloor && flat(o)) for (const m of mats(o)) black(m, false); });   // 自發光留給球場線
}
// 腳印（2026-12-08 使用者：「人走過去的腳印會印在地板上」「會消比較快，然後就很淡、很不亮的白色」）：
//   關燈模式，場上每個人（自己、電腦、連線的人）在地上走一步就在腳下亮一個淡白色的點陣腳印，左右腳交替，約 1.2 秒淡掉；跳起來在空中不印
//   全部腳印共用一個 InstancedMesh（最多 STEPS.N 個，輪流用），每格只更新顏色（加法混色：顏色變黑＝看不見）
//   2026-12-11 使用者：「腳印沒有對到實際的腳步」→ 有骨頭的人物照真的腳：每隻腳抬起來再踩下去的那一刻，在那隻腳底下印（方向＝腳踝→前腳掌，右腳鏡像）；
//   沒有骨頭（第一人稱看不到自己的身體）才照舊每走 0.62 m 左右交替印
const STEPS = { N: 240, mesh: null, born: null, i: 0, track: new Map(), life: 1200, stride: 0.62, gain: 5.5, col: new THREE.Color('#E8F1FF'), m4: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(0.13, 0.3, 1), c: new THREE.Color(), a: new THREE.Vector3(), b: new THREE.Vector3() };
function funStepTex() {   // 鞋底：前掌橢圓＋腳跟，做成 LED 點陣
  const W = 9, H = 21, C = 8, s = document.createElement('canvas'); s.width = W; s.height = H; const a = s.getContext('2d');
  a.fillStyle = '#fff'; a.beginPath(); a.ellipse(4.6, 6.2, 3.9, 5.6, 0.12, 0, Math.PI * 2); a.fill(); a.beginPath(); a.ellipse(4.3, 16.6, 3.0, 3.8, 0, 0, Math.PI * 2); a.fill();
  const px = a.getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = W * C; c.height = H * C; const x = c.getContext('2d'); x.fillStyle = '#fff';
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (px[(j * W + i) * 4 + 3] < 100) continue; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.36, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function funStepMesh() {
  if (STEPS.mesh) return STEPS.mesh;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);   // 平放：長邊（腳尖方向）＝局部 -z
  const mat = new THREE.MeshBasicMaterial({ map: funStepTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...FLOOR_PO });   // 雙面：右腳用負的寬度鏡像
  const m = new THREE.InstancedMesh(geo, mat, STEPS.N); m.frustumCulled = false; m.renderOrder = 2;
  STEPS.born = new Float64Array(STEPS.N).fill(-1e9);
  for (let i = 0; i < STEPS.N; i++) { m.setMatrixAt(i, STEPS.m4.makeScale(0, 0, 0)); m.setColorAt(i, STEPS.c.setRGB(0, 0, 0)); }
  scene.add(m); return (STEPS.mesh = m);
}
function funStepAt(x, z, yaw, foot, exact) {   // exact：(x, z) 就是腳底中心（照骨頭算的），不再往兩邊錯開；foot 1＝右腳（鏡像）
  const m = funStepMesh(), i = STEPS.i++ % STEPS.N, ox = exact ? 0 : Math.cos(yaw) * 0.12 * foot, oz = exact ? 0 : -Math.sin(yaw) * 0.12 * foot;   // 左右腳往兩邊錯開
  STEPS.q.setFromAxisAngle(STEPS.v.set(0, 1, 0), yaw);
  m.setMatrixAt(i, STEPS.m4.compose(STEPS.v.set(x + ox, 0.019, z + oz), STEPS.q, STEPS.s.set(exact && foot > 0 ? -0.11 : exact ? 0.11 : 0.13, 1, exact ? 0.27 : 0.3)));
  m.instanceMatrix.needsUpdate = true; STEPS.born[i] = performance.now();
}
// 照骨頭找真正踩下去的腳：腳（腳踝、前腳掌取低的那個）抬離最低點 4.5 cm 以上算抬腳；再降回 2 cm 內＝踩下去 → 印在腳踝到前腳掌之間偏前（腳底中心）
//   最低點會慢慢往上忘（每秒 3 cm），跳起來落地、蹲低也跟得上；離上一個腳印不到 18 cm（原地踏、轉身）不重印；倒地（撲救）不印
function funFootTrack(av, now, at = funStepAt, track = STEPS.track) {   // at／track：沙灘地圖的腳印也用這套找腳（03-z-map-scene.js）
  const B = av.real && av.real.B; if (!B || !B.foot_l || !B.foot_r || !B.ball_l || !B.ball_r) return false;
  let t = track.get(av); if (!t || !t.f) track.set(av, (t = { seen: now, f: [{}, {}] }));
  t.seen = now;
  for (let k = 0; k < 2; k++) {
    const s = k ? '_r' : '_l', f = t.f[k], C = B['ball' + s].getWorldPosition(STEPS.b), A = B['ball' + s].parent === B['foot' + s] ? STEPS.a.setFromMatrixPosition(B['foot' + s].matrixWorld) : B['foot' + s].getWorldPosition(STEPS.a),   /* 12-26 前腳掌接在腳踝下面：算前腳掌時腳踝已經一起算好，不用整條腿再算一次 */
       y = Math.min(A.y, C.y), dt = f.t ? Math.min(0.1, (now - f.t) / 1000) : 0;
    if (f.x == null || Math.hypot(A.x - f.x, A.z - f.z) > 1) { Object.assign(f, { x: A.x, z: A.z, t: now, lo: y, up: false, px: A.x, pz: A.z }); continue; }   // 第一次、瞬移：只記位置
    f.x = A.x; f.z = A.z; f.t = now; f.lo = Math.min(y, f.lo + 0.03 * dt);
    if (av.fall) { f.up = false; f.px = A.x; f.pz = A.z; continue; }
    if (!f.up) { if (y > f.lo + 0.045) f.up = true; continue; }
    if (y > f.lo + 0.02) continue;
    f.up = false;
    if (Math.hypot(A.x - f.px, A.z - f.pz) < 0.18) continue;
    f.px = A.x; f.pz = A.z;
    const dx = C.x - A.x, dz = C.z - A.z; if (Math.hypot(dx, dz) < 0.03) continue;   // 腳尖朝正下方（踮腳、倒著）就不印
    at(A.x + dx * 0.55, A.z + dz * 0.55, Math.atan2(-dx, -dz), k ? 1 : -1, true);
  }
  return true;
}
// 魚躍的魚（2026-12-11 使用者：「魚躍的時候地上出現魚的圖形」）：
//   關燈模式，有人往前魚躍（側撲、踩香蕉不算）身體貼到地板那一刻，身體底下亮一條 LED 點陣的魚（頭朝撲出去的方向、約 2.3 m，比人大一圈才看得到），從尾巴往頭掃亮再慢慢淡掉（1.8 秒）
const FISH = { set: new Set(), tex: null, geo: null, col: new THREE.Color('#8FEAFF'), gain: 14, life: 1800, track: new Map(), c: new THREE.Vector3(), h: new THREE.Vector3() };
const FISH_FS = 'uniform sampler2D map; uniform float e; uniform vec3 col; varying vec2 vUv;' +
  'void main(){ float a = texture2D(map, vUv).a; float f = e / 0.2;' +
  ' float rev = smoothstep(vUv.y - 0.08, vUv.y, f * 1.08), edge = exp(-pow((vUv.y - f) / 0.05, 2.0)) * step(e, 0.24);' +
  ' gl_FragColor = vec4(col * a * (rev * pow(1.0 - e, 1.6) + edge * 1.4), 1.0); }';
function funFishTex() {   // 直的魚：頭在上（貼圖上方＝撲出去的方向）、尾巴在下，LED 點陣
  const W = 17, H = 38, C = 8, s = document.createElement('canvas'); s.width = W; s.height = H; const a = s.getContext('2d');
  a.fillStyle = '#fff';
  a.beginPath(); a.ellipse(8.5, 14.5, 6.6, 13, 0, 0, Math.PI * 2); a.fill();   // 身體
  a.beginPath(); a.moveTo(8.5, 25); a.lineTo(1.5, 37); a.lineTo(8.5, 33); a.lineTo(15.5, 37); a.closePath(); a.fill();   // 尾巴（中間凹）
  a.beginPath(); a.moveTo(2.4, 17); a.lineTo(0.2, 22); a.lineTo(3.6, 20.5); a.closePath(); a.fill(); a.beginPath(); a.moveTo(14.6, 17); a.lineTo(16.8, 22); a.lineTo(13.4, 20.5); a.closePath(); a.fill();   // 兩邊的鰭
  a.globalCompositeOperation = 'destination-out';
  a.beginPath(); a.arc(5.6, 6.4, 1.3, 0, Math.PI * 2); a.fill(); a.beginPath(); a.arc(11.4, 6.4, 1.3, 0, Math.PI * 2); a.fill();   // 眼睛（挖空）
  a.lineWidth = 0.9; a.beginPath(); a.arc(8.5, 6.5, 5.4, 0.35 * Math.PI, 0.65 * Math.PI); a.stroke();   // 鰓
  const px = a.getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = W * C; c.height = H * C; const x = c.getContext('2d'); x.fillStyle = '#fff';
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (px[(j * W + i) * 4 + 3] < 110) continue; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.36, 0, Math.PI * 2); x.fill(); }
  return new THREE.CanvasTexture(c);
}
function funFish(c, hx, hz) {   // c＝魚的中心（地板），(hx, hz)＝頭朝的方向
  if (FUN.mode !== 'dark') return;
  const L = Math.hypot(hx, hz); if (L < 1e-3) return;
  if (!FISH.tex) { FISH.tex = funFishTex(); FISH.geo = new THREE.PlaneGeometry(1, 1); FISH.geo.rotateX(-Math.PI / 2); }   // 平放：貼圖上方＝局部 -z
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: FISH.tex }, e: { value: 0 }, col: { value: FISH.col.clone().multiplyScalar(FISH.gain) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FISH_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...FLOOR_PO,
  });
  const m = new THREE.Mesh(FISH.geo, mat); m.rotation.y = Math.atan2(-hx / L, -hz / L); m.scale.set(1.05, 1, 2.35); m.position.set(c.x, 0.021, c.z); m.renderOrder = 2;
  scene.add(m); FISH.set.add(m); if (window.wakeRender) window.wakeRender(FISH.life + 100);
  const t0 = performance.now();
  (function anim() {
    const e = (performance.now() - t0) / FISH.life;
    if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); FISH.set.delete(m); return; }
    mat.uniforms.e.value = e; requestAnimationFrame(anim);
  })();
}
function funFishClear() { for (const m of FISH.set) if (m.parent) m.parent.remove(m); FISH.track.clear(); }
// 碰球特效分派（11 vbFxTrack 每一下碰球都會叫：自己碰的、伺服器傳來別人／電腦碰的）
function funTouchFx(b, kind, prev, cur, y) {
  if (FUN.mode !== 'dark') return;
  if (kind === 'set') funSetPath(b); else funSetPathEnd();
  if ((kind === 'bump' || kind === 'overhead') && prev && SHIELD.atk.has(prev.k)) funShield(cur, prev);
  if (kind === 'spike') funHammer(b, cur.x, cur.z);
}
// 舉球路線（2026-12-11 使用者：「舉球的路線也會點陣圖可以嗎，在地板上」→「舉球路線改流星」）：
//   舉球那一下，照球的速度＋重力算出整條球路，投影到地板上做成一條平放的光帶：
//   一顆流星（白黃亮頭＋金色尾巴）0.55 秒從舉球的人沿著球路衝到底，衝過的地方留一條淡金色的線＝球會飛過的路線；
//   之後球正下方一團亮光、後面拖一條金色尾巴跟著球跑（地板上的流星），更後面變暗；球往下掉到 2.6 m（扣球打點）那裡一閃一閃；打點之後到落地那段更淡
//   下一個人碰球、球落地或 4 秒後 0.4 秒淡掉
const SETP = { mesh: null, cur: null, w: 0.5 };
const SETP_VS = 'attribute float s; varying float vS; varying float vV; void main(){ vS = s; vV = uv.y * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SETP_FS = 'uniform float head, ball, atk, fade, L, t; uniform vec3 gold, hot; varying float vS; varying float vV;' +
  'void main(){ float d = (head - vS) * L; if (d < -0.3) discard; float ah = step(0.0, d);' +   // d＝離流星頭幾公尺（頭前面 30 cm 只畫頭的光暈，圓頭不切平）
  ' float hg = exp(-d * d / 0.03) * step(head, 0.999), tail = exp(-max(d, 0.0) / 1.6) * ah * (1.0 - step(0.999, head)), bd = (vS - ball) * L, bg = exp(-bd * bd / 0.05), ad = (vS - atk) * L, ag = atk > 0.0 ? exp(-ad * ad / 0.04) * (0.7 + 0.3 * sin(t * 14.0)) : 0.0;' +
  ' float bt = vS < ball ? exp(-(ball - vS) * L / 1.1) : 0.0, line = vS < ball ? 0.08 + 0.9 * bt : (atk > 0.0 && vS > atk ? 0.18 : 0.38);' +   // 球下方拖一條尾巴（像流星跟著球跑）、更後面的暗；還沒飛到的亮、打點之後淡
  ' float sg = 0.07 + 0.22 * hg + 0.16 * max(bg, ag) + 0.04 * bt, core = exp(-vV * vV * 0.0625 / (sg * sg));' +   // 橫切面：中心亮、往兩邊柔掉；流星頭、球下方、打點比較寬
  ' float I = core * ((line + bg * 1.6 + ag * 1.8) * ah + tail * 1.3 + hg * 3.5) * fade;' +
  ' gl_FragColor = vec4(mix(gold, hot, clamp(hg + 0.4 * bg, 0.0, 1.0)) * I, 1.0); }';
function funSetPath(b) { SETP.cur = { b, wait: 2, pts: null, t0: 0, k: 0, end: 0 }; }   // 等兩格：球的速度換成舉出去的速度（連線時伺服器的球路晚一點才套上）
function funSetPathEnd(now) {
  const S = SETP.cur; if (!S) return;
  if (now === true || !S.pts) { SETP.cur = null; if (SETP.mesh) SETP.mesh.visible = false; return; }   // 關掉模式／還沒畫出來：直接收
  if (!S.end) S.end = performance.now();
}
function funSetPathBuild(pts, atk) {   // 平放的光帶：每一點左右各一個頂點，s＝走到全長的幾成
  const n = pts.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), s = new Float32Array(n * 2), idx = [], cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const L = cum[n - 1] || 1;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)]; let tx = c.x - a.x, tz = c.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz * SETP.w / 2, nz = tx * SETP.w / 2;
    pos.set([pts[i].x + nx, 0.02, pts[i].z + nz, pts[i].x - nx, 0.02, pts[i].z - nz], i * 6); uv.set([0, 0, 0, 1], i * 4); s.set([cum[i] / L, cum[i] / L], i * 2);
    if (i < n - 1) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); g.setIndex(idx);
  let m = SETP.mesh;
  if (!m) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { head: { value: 0 }, ball: { value: 0 }, atk: { value: -1 }, fade: { value: 1 }, L: { value: 1 }, t: { value: 0 }, gold: { value: new THREE.Color('#FFB627').multiplyScalar(16) }, hot: { value: new THREE.Color('#FFF6D8').multiplyScalar(24) } },
      vertexShader: SETP_VS, fragmentShader: SETP_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...FLOOR_PO,
    });
    m = SETP.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
  } else { m.geometry.dispose(); m.geometry = g; }
  const U = m.material.uniforms; U.L.value = L; U.atk.value = atk >= 0 ? cum[atk] / L : -1; m.visible = true;
  return cum.map((c) => c / L);
}
function funSetPathTick(now) {
  const S = SETP.cur; if (!S) return;
  const b = S.b;
  if (!S.pts) {
    if (--S.wait > 0) return;
    const p = b.m.position, v = b.v, pts = []; let lx = p.x, lz = p.z, run = 0, peak = false, atk = -1;
    if (v.y < 0.5) { SETP.cur = null; return; }   // 不是往上舉的（被打斷、資料怪）就不畫
    for (let t = 0; t < 4 && pts.length < 200; t += 1 / 120) {
      const x = p.x + v.x * t, z = p.z + v.z * t, y = p.y + v.y * t - 4.9 * t * t; if (y < BALL_R) break;
      if (v.y - 9.8 * t < 0) peak = true;
      run += Math.hypot(x - lx, z - lz); lx = x; lz = z;
      if (atk < 0 && peak && y <= 2.6) { atk = pts.length; pts.push({ x, z }); run = 0; continue; }
      if (!pts.length || run >= 0.08) { pts.push({ x, z }); run = 0; }
    }
    if (pts.length < 4 || Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].z - pts[0].z) < 0.4) { SETP.cur = null; return; }   // 幾乎垂直往上的舉球：地板上沒有路線可畫
    Object.assign(S, { pts, ss: funSetPathBuild(pts, atk), t0: now }); if (window.wakeRender) window.wakeRender(4500);
  }
  const m = SETP.mesh, U = m.material.uniforms, P = S.pts, bp = b.m.position;
  if (!S.end && (now - S.t0 > 4000 || !balls.includes(b) || bp.y < 0.3)) S.end = now;
  for (let i = S.k, best = Infinity; i < P.length; i++) { const d = Math.hypot(P[i].x - bp.x, P[i].z - bp.z); if (d < best) { best = d; S.k = i; } else if (d > best + 0.6) break; }   // 球正下方走到第幾點（只往前找）
  const fade = S.end ? 1 - (now - S.end) / 400 : 1;
  if (fade <= 0) { SETP.cur = null; m.visible = false; return; }
  const u = Math.min(1, (now - S.t0) / 550);
  U.head.value = u >= 1 ? 1 : 1 - (1 - u) * (1 - u); U.ball.value = S.ss[S.k]; U.fade.value = fade; U.t.value = now / 1000;
}
// 地板圖示（2026-12-11 使用者：「我說的要顯示都是在地板上」）：防守護盾、攻擊槌子都像 LED 看板亮在地板上（跟魚一樣的點陣）
//   防守（「防守可以出現一個護盾」）：接起攻擊球（前一下是扣、打、吊、攔網，這一下是接球／上手接）→ 接球的人前面地板亮藍色盾牌，盾牌上緣朝攻過來的那邊
//   攻擊（「顯示一個紅色的槌子好了」）：扣球那一下 → 扣球的人腳下亮紅色槌子，槌頭朝球扣出去的方向（握把往後、槌頭只超出打點 30 cm，網前扣也不會畫到對面）；一出現比較大、0.1 秒砸到原本大小再閃一下
//   都是一下子最亮、慢慢淡掉（護盾 1.1 秒、槌子 1.2 秒）；加法混色、亮度乘大才不被關燈壓暗
const SHIELD = { set: new Set(), atk: new Set(['spike', 'hit', 'tip', 'block']), tex: {}, geo: null, pend: [] };
const ICON_FS = 'uniform sampler2D map; uniform float e; uniform vec3 col; varying vec2 vUv;' +
  'void main(){ float a = texture2D(map, vUv).a, flash = max(0.0, 1.0 - e * 6.0);' +
  ' gl_FragColor = vec4(col * a * (pow(1.0 - e, 1.5) + flash * 1.3), 1.0); }';
function funLedTex(W, H, draw) {   // 小畫布畫形狀 → 每一格放一顆 LED 點
  const C = 8, s = document.createElement('canvas'); s.width = W; s.height = H; const a = s.getContext('2d'); a.fillStyle = '#fff'; a.strokeStyle = '#fff'; draw(a);
  const px = a.getImageData(0, 0, W, H).data, c = document.createElement('canvas'); c.width = W * C; c.height = H * C; const x = c.getContext('2d'); x.fillStyle = '#fff';
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (px[(j * W + i) * 4 + 3] < 110) continue; x.beginPath(); x.arc(i * C + C / 2, j * C + C / 2, C * 0.36, 0, Math.PI * 2); x.fill(); }
  return new THREE.CanvasTexture(c);
}
function funIconTex(k) {
  if (SHIELD.tex[k]) return SHIELD.tex[k];
  const shield = (a, i) => { a.beginPath(); a.moveTo(1 + i, 1 + i); a.lineTo(21 - i, 1 + i); a.lineTo(21 - i, 11); a.quadraticCurveTo(21 - i, 20 - i * 0.4, 11, 25.5 - i * 1.1); a.quadraticCurveTo(1 + i, 20 - i * 0.4, 1 + i, 11); a.closePath(); a.fill(); };
  return (SHIELD.tex[k] = k === 'shield' ? funLedTex(22, 27, (a) => {   // 盾牌：外框＋中間實心，十字分成四格（頭在上＝朝攻過來的那邊）
    shield(a, 0); a.globalCompositeOperation = 'destination-out'; shield(a, 2.2); a.globalCompositeOperation = 'source-over'; shield(a, 3.6);
    a.globalCompositeOperation = 'destination-out'; a.fillRect(10, 3, 2, 22); a.fillRect(3, 10, 16, 2);
  }) : funLedTex(22, 34, (a) => {   // 槌子：上面槌頭、下面握把（頭在上＝扣出去的方向）
    a.fillRect(1, 2, 20, 8); a.fillRect(2, 1, 18, 10); a.fillRect(9, 10, 4, 23); a.fillRect(7.5, 28, 7, 5);
    a.globalCompositeOperation = 'destination-out'; a.fillRect(4, 4, 14, 1.2);   // 槌頭上一條反光縫
  }));
}
function funFloorIcon(k, x, z, hx, hz, w, l, col, gain, life, slam) {
  const L = Math.hypot(hx, hz); if (L < 1e-3) return;
  if (!SHIELD.geo) { SHIELD.geo = new THREE.PlaneGeometry(1, 1); SHIELD.geo.rotateX(-Math.PI / 2); }   // 平放：貼圖上方＝局部 -z
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: funIconTex(k) }, e: { value: 0 }, col: { value: new THREE.Color(col).multiplyScalar(gain) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: ICON_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...FLOOR_PO,
  });
  const m = new THREE.Mesh(SHIELD.geo, mat); m.rotation.y = Math.atan2(-hx / L, -hz / L); m.position.set(x, 0.022, z); m.scale.set(w, 1, l); m.renderOrder = 2;
  scene.add(m); SHIELD.set.add(m); if (window.wakeRender) window.wakeRender(life + 100);
  const t0 = performance.now();
  (function anim() {
    const e = (performance.now() - t0) / life;
    if (e >= 1 || !m.parent) { if (m.parent) m.parent.remove(m); mat.dispose(); SHIELD.set.delete(m); return; }
    const s = slam ? 1 + 0.45 * Math.max(0, 1 - (e * life) / 100) : 0.8 + 0.2 * Math.min(1, (e * life) / 120);   // 槌子：大→砸下去；盾牌：小→撐開
    mat.uniforms.e.value = e; m.scale.set(w * s, 1, l * s); requestAnimationFrame(anim);
  })();
}
function funShield(cur, prev) {
  let dx = prev.x - cur.x, dz = prev.z - cur.z; const L = Math.hypot(dx, dz); if (L < 0.3) return; dx /= L; dz /= L;   // (dx, dz)＝朝攻過來的那邊
  funFloorIcon('shield', cur.x + dx * 0.7, cur.z + dz * 0.7, dx, dz, 1.5, 1.8, '#4FB4FF', 16, 1100, false);
}
function funHammer(b, x, z) { SHIELD.pend.push({ b, x, z, wait: 2 }); }   // 等兩格：球的速度換成扣出去的速度，才知道槌頭朝哪
function funIconTick() {
  SHIELD.pend = SHIELD.pend.filter((q) => {
    if (--q.wait > 0) return true;
    let hx = q.b.v.x, hz = q.b.v.z; const L = Math.hypot(hx, hz); if (L < 1) return false; hx /= L; hz /= L;
    funFloorIcon('hammer', q.x - hx * 0.6, q.z - hz * 0.6, hx, hz, 1.2, 1.85, '#FF3B30', 18, 1200, true); return false;
  });
}
function funShieldClear() { for (const m of SHIELD.set) if (m.parent) m.parent.remove(m); SHIELD.pend.length = 0; }
// 有骨頭的人物：往前魚躍（av.fall.d≈0；自己＝walk.diveFish true）時，髖降到 42 cm 以下＝身體貼地 → 魚在髖到頭之間、頭朝頭的方向；一次撲救只亮一條
function funFishTrack(key, av, fish, now) {
  let t = FISH.track.get(key); if (!t) FISH.track.set(key, (t = { done: false }));
  t.seen = now; if (!fish) { t.done = false; return; }
  if (t.done) return;
  const B = av && av.real && av.real.B;
  if (B && B.pelvis && B.head) {
    const P = B.pelvis.getWorldPosition(FISH.c), H = B.head.getWorldPosition(FISH.h); if (P.y > 0.42) return;
    t.done = true; const hx = H.x - P.x, hz = H.z - P.z; funFish(P.clone().addScaledVector(FISH.h.set(hx, 0, hz), 0.35), hx, hz); return;
  }
  return 'nobones';
}
function funStepTrack(key, x, z, ground, now, at = funStepAt, track = STEPS.track) {
  let t = track.get(key);
  if (!t) { track.set(key, (t = { x, z, foot: 1, seen: now })); return; }
  t.seen = now; const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz);
  if (d > 3) { t.x = x; t.z = z; return; }   // 瞬移（換位、重設）不印
  if (!ground) { t.x = x; t.z = z; return; }
  if (d < STEPS.stride) return;
  at(x, z, Math.atan2(-dx, -dz), t.foot); t.foot = -t.foot; t.x = x; t.z = z;
}
function funSteps() {
  if (FUN.mode !== 'dark') return;
  if (STEPS.f === frameNo) return; STEPS.f = frameNo;
  funSetPathTick(performance.now()); funIconTick();
  const now = performance.now(), W = new THREE.Vector3();
  let me = walk.x != null;
  for (const av of LIVE_AVS) {
    if (now - av._drv > 200 || !av.g || !av.g.parent || !av.g.visible || REAL_ON && av.realSoon && !av.real?.root.visible /* 人還沒準備好、還看不到：腳印也不印（12-27） */) continue;
    av.g.getWorldPosition(W);
    const isMe = me && Math.hypot(W.x - walk.x, W.z - walk.z) < 0.3; if (isMe) me = false;   // 自己的人物也在清單裡：不要重複印
    if (!funFootTrack(av, now)) funStepTrack(av, W.x, W.z, W.y < 0.12 && !av.fall, now);
    const F = av.fall, fd = F ? Math.atan2(Math.sin(F.d || 0), Math.cos(F.d || 0)) : 9;
    funFishTrack(av, av, isMe ? !!walk.dive && walk.diveFish === true : !!F && F.fish !== 'slip' && Math.abs(fd) < 0.8, now);
  }
  if (me && VM.on) {
    funStepTrack('me', walk.x, walk.z, !walk.air && !walk.dive, now);
    /* 第一人稱看不到自己的身體：撲出去 0.35 秒（身體落地）就在前面 0.6 m 亮魚 */
    const d = walk.dive, fish = !!d && walk.diveFish === true;
    if (funFishTrack('me', null, fish && d.t > 0.35, now) === 'nobones') { FISH.track.get('me').done = true; const L = Math.hypot(d.vx, d.vz) || 1; funFish(FISH.c.set(walk.x + d.vx / L * 0.6, 0, walk.z + d.vz / L * 0.6), d.vx, d.vz); }
  }
  for (const [k, t] of STEPS.track) if (now - t.seen > 2000) STEPS.track.delete(k);
  for (const [k, t] of FISH.track) if (now - t.seen > 2000) FISH.track.delete(k);
  if (!STEPS.mesh) return;
  let any = false;
  for (let i = 0; i < STEPS.N; i++) {
    const e = (now - STEPS.born[i]) / STEPS.life;
    if (e >= 1) { if (STEPS.born[i] > 0) { STEPS.mesh.setColorAt(i, STEPS.c.setRGB(0, 0, 0)); STEPS.born[i] = -1e9; any = true; } continue; }
    STEPS.mesh.setColorAt(i, STEPS.c.copy(STEPS.col).multiplyScalar(STEPS.gain * (1 - e) * (1 - e))); any = true;   // 一印下去最亮，很快淡掉
  }
  if (any) STEPS.mesh.instanceColor.needsUpdate = true;
}
function funStepsClear() {
  STEPS.track.clear(); if (!STEPS.mesh) return;
  for (let i = 0; i < STEPS.N; i++) { STEPS.born[i] = -1e9; STEPS.mesh.setColorAt(i, STEPS.c.setRGB(0, 0, 0)); }
  STEPS.mesh.instanceColor.needsUpdate = true;
}
// 點光源跟著比賽球（沒有比賽球就跟手上的球、最後一顆丟出去的球；都沒有就停在原地）
function funDarkFollow() {
  if (FUN.mode !== 'dark' || !FUN.light) return;
  const m = (VM.ball && VM.ball.m) || walk.hold || (balls.length ? balls[balls.length - 1].m : null);
  if (m) { if (m.userData.drawAt && m.userData.drawF >= frameNo - 1) FUN.at.copy(m.userData.drawAt); else m.getWorldPosition(FUN.at); }
  FUN.light.position.copy(FUN.at);
}
// ---- 黑布：一塊布從網子上緣翻過去、兩面垂下來（比網子往下長）；比賽開始時球場可能還沒定，所以每格檢查
//   2026-12-08 使用者：「做成真正的黑布」→ 不再是兩片平板：上緣包住白帶、往下越來越多直的皺褶、下襬不整齊，
//   平常微微飄，球打到網子時跟著網子鼓起來晃（讀 NETFX，跟網子同一套晃法）；布料用絨布反光（sheen）＋細織紋貼圖
const CLOTH_W = 9;   /* 2026-12-07 使用者：黑布左右只蓋到兩根標誌桿（邊線正上方 ±4.5 m） */
const CLOTH_LOW = 0.8;   // 黑布下緣離地（2026-12-07 使用者給的照片：大約膝蓋到大腿高）
const CLOTH_GAP = 0.04;   // 布離網子平面的距離（兩面各一層，網子夾在中間）
const CLOTH_SEG = [150, 18];   // 沿網子、上下的分格（皺褶要夠細才圓）
function funClothWeave() {   // 斜紋布：灰階貼圖乘在布色上，近看有織紋、遠看 mipmap 平均掉
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) {
    const on = ((x / 4 + y / 4) % 4) < 2;   /* 2 上 2 下的斜紋 */
    c.fillStyle = on ? '#f2f2f2' : '#9a9a9a'; c.fillRect(x, y, 4, 3);
    c.fillStyle = '#7c7c7c'; c.fillRect(x, y + 3, 4, 1);
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
const CLOTH_TEX = funClothWeave();
function funClothMat(rx, ry) {
  const map = CLOTH_TEX.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
  return new THREE.MeshPhysicalMaterial({ color: '#15151A', map, roughness: 0.88, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color('#4E4E5C'), side: THREE.DoubleSide });
}
const CLOTH = { mesh: null, net: null, tags: new Set(), sheets: [], h: 0, top: 0 };
{ const st = document.createElement('style'); st.textContent = '.fun-behind{display:none!important}'; document.head.append(st); }   /* CSS2DRenderer 每格會改 style.display，用 !important 蓋過 */
function funClothDrop() {
  const m = CLOTH.mesh; if (m && m.parent) m.parent.remove(m);
  if (m) m.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  CLOTH.mesh = null; CLOTH.sheets = [];
}
function funCloth(on) {
  if (on) return;   // 掛上去在 funClothTick（要等比賽球場）
  funClothDrop(); CLOTH.net = null;
  for (const el of CLOTH.tags) el.classList.remove('fun-behind'); CLOTH.tags.clear();
}
function funClothBuild(net) {
  const top = NETS[state.net].h + 0.02, h = top - CLOTH_LOW, m = new THREE.Group(), R = CLOTH_W / 0.06, Ry = h / 0.06;
  CLOTH.h = h; CLOTH.top = top;
  for (const s of [-1, 1]) {   /* 兩面各一層；頂點的 z＝往外推出去多少（網子平面是 0），兩層都轉 90 度跟網子一樣 */
    const geo = new THREE.PlaneGeometry(CLOTH_W, h, CLOTH_SEG[0], CLOTH_SEG[1]), p = new THREE.Mesh(geo, funClothMat(R, Ry));
    p.rotation.y = Math.PI / 2; m.add(p);
    CLOTH.sheets.push({ p, s, base: geo.attributes.position.array.slice(), ph: s > 0 ? 0 : 2.3 });
  }
  // 上緣翻過白帶的那一圈（半圓筒，接住兩面）
  const r = CLOTH_GAP, rg = new THREE.CylinderGeometry(r, r, CLOTH_W, 12, CLOTH_SEG[0], true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateY(-Math.PI / 2), roll = new THREE.Mesh(rg, funClothMat(2, R));   /* 12-26 切成一段一段：網子上緣被帶動時跟著走 */
  roll.rotation.y = Math.PI / 2; roll.position.y = h / 2; m.add(roll); CLOTH.roll = { p: roll, base: rg.attributes.position.array.slice(), moved: false };
  m.position.set(0, CLOTH_LOW + h / 2, 0); net.parent.add(m); CLOTH.mesh = m;
  funClothShape(0);
}
// 每格改布的形狀：直的皺褶（越往下越深、有點斜）、下襬高低不齊、兩邊角往外翻；T＝秒（慢慢飄）；網子被打到時照網子的晃法鼓起來
function funClothShape(T) {
  const net = CLOTH.net, f = net && NETFX.find((q) => q.m === net), D = net && net.userData.netMesh, h = CLOTH.h;
  const netMid = D ? (NETS[state.net].h - D.depth / 2) - (CLOTH_LOW + h / 2) : 0;   // 網子中心在布的座標裡的高度
  if (f) funClothTable(f, CLOTH.sheets[0].base, netMid);   // 兩層布同一張格子：網子的形狀只查一次
  for (const S of CLOTH.sheets) {
    const pos = S.p.geometry.attributes.position, b = S.base, ph = S.ph;
    for (let j = 0; j < pos.count; j++) {
      const x = b[j * 3], y = b[j * 3 + 1], t = (h / 2 - y) / h;   // t：0＝上緣、1＝下襬
      const sway = Math.sin(T * 0.6 + x * 0.3 + ph) * 0.35;
      const fold = 0.5 + 0.5 * (0.55 * Math.sin(x * 11.4 + t * 0.9 + ph + sway) + 0.3 * Math.sin(x * 27.3 + ph * 1.7 - t * 1.4) + 0.15 * Math.sin(x * 4.8 + ph * 0.6));
      const edge = Math.max(0, (Math.abs(x) - CLOTH_W / 2 + 0.35) / 0.35);
      let out = CLOTH_GAP + (0.052 * Math.pow(t, 1.15) + 0.004) * fold * Math.min(1, t * 12) + 0.05 * edge * edge * t;
      out += 0.004 * t * Math.sin(T * 1.3 + x * 0.9 + ph);   // 冷氣吹的小飄動
      let dy = 0;
      if (t > 0.75) dy = ((t - 0.75) / 0.25) ** 2 * (0.018 * Math.sin(x * 3.7 + ph * 2) + 0.01 * Math.sin(x * 9.1 + ph) + 0.012 * fold);   // 下襬不整齊、皺褶的地方被拉上去一點
      let z = S.s * out;
      if (f) {   /* 跟網子一樣：打到的地方往球的方向鼓 */
        const yn = y - netMid, k = CLOTH_K[j], low = Math.max(0, -yn - D.depth / 2);   /* 12-26 跟網子用同一份算好的形狀（03-venue-net-sway.js），網子才不會從布裡穿出來；網子下面那截照網子下緣、越往下晃越少 */
        z = S.s * (out + CLOTH_GAP * (k - 1)) + CLOTH_Z[j] * Math.exp(-low * 0.9); dy -= CLOTH_Y[j];   /* 上緣也整段跟著（12-26 重扣時白帶從布裡戳出來） */
      }
      pos.setXYZ(j, x, y - dy, z);
    }
    pos.needsUpdate = true; S.p.geometry.computeVertexNormals();
  }
  const L = CLOTH.roll; if (!L || (!f && !L.moved)) return; L.moved = !!f;
  const q = L.p.geometry.attributes.position, w = CLOTH_SEG[0] + 1;   // 捲過白帶那圈：用最上面那一排
  for (let j = 0; j < q.count; j++) { const x = L.base[j * 3], c = clamp(Math.round((x / CLOTH_W + 0.5) * (w - 1)), 0, w - 1); q.setXYZ(j, x, L.base[j * 3 + 1] + (f ? CLOTH_Y[c] : 0), L.base[j * 3 + 2] * (f ? CLOTH_K[c] : 1) + (f ? CLOTH_Z[c] : 0)); }
  q.needsUpdate = true; L.p.geometry.computeVertexNormals();
}
// 每一格布對到的網子位置（離網面 Z、上下 Y）和陡的程度 K：網子歪得越陡，布要離它越遠才包得住
const CLOTH_N = (CLOTH_SEG[0] + 1) * (CLOTH_SEG[1] + 1), CLOTH_Z = new Float32Array(CLOTH_N), CLOTH_Y = new Float32Array(CLOTH_N), CLOTH_K = new Float32Array(CLOTH_N);
function funClothTable(f, b, mid) {
  const w = CLOTH_SEG[0] + 1, n = CLOTH_N, dx = CLOTH_W / CLOTH_SEG[0], dy = CLOTH.h / CLOTH_SEG[1];
  for (let j = 0; j < n; j++) { const o = netFxAt(f, b[j * 3], b[j * 3 + 1] - mid); CLOTH_Z[j] = o[0]; CLOTH_Y[j] = o[1]; }
  for (let j = 0; j < n; j++) { const c = j % w, z = CLOTH_Z[j], u = Math.max(Math.abs((j >= w ? CLOTH_Z[j - w] : z) - z), Math.abs((j + w < n ? CLOTH_Z[j + w] : z) - z)) / dy, v = Math.max(Math.abs((c ? CLOTH_Z[j - 1] : z) - z), Math.abs((c < w - 1 ? CLOTH_Z[j + 1] : z) - z)) / dx; CLOTH_K[j] = Math.min(5, Math.sqrt(1 + u * u + v * v)); }
}
function funClothNet() {
  const g = VM.c && itemObjs.get(VM.c.id); if (!g) return null; let net = null;
  g.traverse((o) => { if (!net && o.userData.netMesh && o.userData.netMesh.span >= 9) net = o; });   /* 排球網 10.6 m（複合球場的羽球網、匹克球網比較短） */
  return net;
}
const CLOTH_V = { c: new THREE.Vector3(), t: new THREE.Vector3() };
function funClothTick() {
  if (FUN.mode !== 'cloth' || CLOTH.f === frameNo) return; CLOTH.f = frameNo;   /* 一格會畫好幾次（後製），只算一次 */
  const net = funClothNet();
  if (net !== CLOTH.net) {
    funClothDrop(); CLOTH.net = net;
    /* 掛在網子的上一層（網柱那組），跟網子同一個平面；2026-12-07 使用者：只蓋到兩根標誌桿 → 網子留著（標誌桿外側還看得到網），兩面都看不到 PLAY ONE */
    if (net) funClothBuild(net);
  }
  if (!net) return;
  funClothShape(performance.now() / 1000);
  // 名條：網子另一邊（跟鏡頭不同邊）的名條一律藏起來
  const C = CLOTH_V.c.copy(camera.position);
  const [cx, cz] = toLocalOf(VM.c, C.x, C.z);
  for (const av of LIVE_AVS) {
    if (!av.g || !av.g.parent) continue;
    for (const o of av.g.children) {
      if (!o.isCSS2DObject) continue;
      const T = o.getWorldPosition(CLOTH_V.t), [tx, tz] = toLocalOf(VM.c, T.x, T.z);
      let hide = false;
      if (cx * tx < 0) hide = true;   /* 2026-12-07 使用者：黑布模式對面的名條一律收掉（以前是視線穿過黑布才藏） */
      o.element.classList.toggle('fun-behind', hide); if (hide) CLOTH.tags.add(o.element);
    }
  }
}
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); funDarkFollow(); funClothTick(); funServeCd(); funBoard(); funSteps(); }; }
// 12-25 「球被擋住也淡淡畫出來」（11-volley-control.js vbXray，12-17）會透過黑布、煙牆看到對面的球 → 這兩樣就是要擋球，隔著它們的不畫；被自己這邊的人擋住照樣畫
function funVeil(p) {   // 鏡頭和這個位置中間隔著黑布或還沒散的煙牆
  if (!VM.c) return false;
  const [cx] = toLocalOf(VM.c, camera.position.x, camera.position.z), [px] = toLocalOf(VM.c, p.x, p.z);
  if (FUN.mode === 'cloth') return cx * px < 0;
  const s = FUN.mode === 'items' && IT2.smoke; return !!s && !s.broke && (cx - s.lx) * (px - s.lx) < 0;
}
function funVeilStep() {
  const on = FUN.mode === 'cloth' || (FUN.mode === 'items' && !!IT2.smoke && !IT2.smoke.broke);
  if (on) for (const b of balls) { const g = b.m && b.m.userData.xrayBall; if (g && g.visible && funVeil(b.m.position)) g.visible = false; }
  for (const T of TRAIL.list) {   // 光帶可能一半在對面：有布或煙的時候整條都不透
    for (const o of [T.glow, T.core]) { const g = o && o.userData.xray; if (g) g.visible = !on; }
    const h = T.halo && T.halo.userData.xray; if (h) h.visible = !(on && funVeil(T.b.m.position));
  }
}
{ const prev = vbTrailStep; vbTrailStep = function (dt) { prev(dt); funVeilStep(); for (const T of TRAIL.list) funTrailGlow(T, T.col); }; }
{ const prev = rpTrail; rpTrail = function (A, id) { const r = prev.apply(this, arguments), tr = RP.trails.get(id); if (tr) funTrailGlow(tr, tr.T.col); return r; }; }
// 12-25 使用者選「都亮」：關燈時球的光帶、光圈，電腦跟手機一樣亮。手機的光帶不經過變暗，電腦是整個畫面最後一起乘 DARK.k → 電腦先乘回去；電腦的色調會把亮色壓淡，多乘 TRAIL_LIT 量起來才跟手機差不多亮
const TRAIL_LIT = 1.6;
function funTrailGlow(T, col) {
  const g = FUN.mode === 'dark' && !vbDirect() ? TRAIL_LIT / DARK.k : 1; if (g === 1 && !T.lit) return; T.lit = g !== 1;
  for (const o of [T.glow, T.core]) for (const m of [o && o.material, o && o.userData.xray && o.userData.xray.material]) if (m) { if (m.uniforms) m.uniforms.C.value.copy(col).multiplyScalar(g); else m.color.setScalar(g); }
  if (T.halo) for (const o of [T.halo, T.halo.userData.xray]) if (o) o.material.color.copy(col).multiplyScalar(g);
}

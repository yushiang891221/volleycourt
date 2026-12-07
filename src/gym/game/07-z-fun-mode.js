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
  FUN.mode = mode;
  if (mode === 'dark') funDark(true);
  if (mode === 'items') funItems(true);
  if (window.wakeRender) window.wakeRender(500);
}
// 做法：後製加一道「整個畫面乘 DARK.k」（人物、牆、窗戶很多是不吃燈光的材質，只關燈壓不暗；
//   three.js 0.160 的 AgX 色調也不吃 toneMappingExposure，所以不能用曝光）。在泛光之後、色調處理之前乘，球的發光暈開也一起算進去
//   球的自發光、球旁的點光源再按比例調高 → 只有球和球附近是亮的；名條、介面是網頁元素不受影響
const DARK = { k: 0.017, glow: 44, light: 88, line: 10 };   /* 12-07 使用者：再暗一點點（0.025→0.017，球、光、線按比例補回） */   /* AgX 會把暗部拉亮，k 要很小才像關燈 */
const funDimPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, k: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float k; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(c.rgb * k, c.a); }',
});
funDimPass.enabled = false;
composer.insertPass(funDimPass, composer.passes.indexOf(outputPass));
function funDark(on) {
  if (on) {
    FUN.save = { bg: scene.background, ball: { e: ballMat.emissive.getHex(), map: ballMat.emissiveMap, i: ballMat.emissiveIntensity } };
    funDimPass.uniforms.k.value = DARK.k; funDimPass.enabled = true; scene.background = new THREE.Color('#000000');
    ballMat.emissive.set('#C8FF2E'); ballMat.emissiveMap = BALL_TEX.map; ballMat.emissiveIntensity = DARK.glow; ballMat.needsUpdate = true;
    if (!FUN.light) FUN.light = new THREE.PointLight('#D6FF70', DARK.light, 9, 1.6);
    scene.add(FUN.light);
    funCourtLines(true);
  } else {
    const s = FUN.save; if (!s) return;
    funDimPass.enabled = false; scene.background = s.bg;
    ballMat.emissive.setHex(s.ball.e); ballMat.emissiveMap = s.ball.map; ballMat.emissiveIntensity = s.ball.i; ballMat.needsUpdate = true;
    if (FUN.light) scene.remove(FUN.light);
    funCourtLines(false);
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
// 點光源跟著比賽球（沒有比賽球就跟手上的球、最後一顆丟出去的球；都沒有就停在原地）
function funDarkFollow() {
  if (FUN.mode !== 'dark' || !FUN.light) return;
  const m = (VM.ball && VM.ball.m) || walk.hold || (balls.length ? balls[balls.length - 1].m : null);
  if (m) { if (m.userData.drawAt && m.userData.drawF >= frameNo - 1) FUN.at.copy(m.userData.drawAt); else m.getWorldPosition(FUN.at); }
  FUN.light.position.copy(FUN.at);
}
// ---- 黑布：一片平的布掛在網子那個平面（比網子往下長），寬度跟網子一樣；比賽開始時球場可能還沒定，所以每格檢查
const CLOTH_W = 9;   /* 2026-12-07 使用者：黑布左右只蓋到兩根標誌桿（邊線正上方 ±4.5 m） */
const CLOTH_LOW = 0.8;   // 黑布下緣離地（2026-12-07 使用者給的照片：大約膝蓋到大腿高）
const CLOTH = { mesh: null, net: null, tags: new Set(), mat: new THREE.MeshStandardMaterial({ color: '#0B0B0D', roughness: 0.95, side: THREE.DoubleSide }) };
{ const st = document.createElement('style'); st.textContent = '.fun-behind{display:none!important}'; document.head.append(st); }   /* CSS2DRenderer 每格會改 style.display，用 !important 蓋過 */
function funCloth(on) {
  if (on) return;   // 掛上去在 funClothTick（要等比賽球場）
  if (CLOTH.mesh && CLOTH.mesh.parent) { CLOTH.mesh.parent.remove(CLOTH.mesh); CLOTH.mesh.geometry.dispose(); }
  CLOTH.mesh = null; CLOTH.net = null;
  for (const el of CLOTH.tags) el.classList.remove('fun-behind'); CLOTH.tags.clear();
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
    if (CLOTH.mesh && CLOTH.mesh.parent) { CLOTH.mesh.parent.remove(CLOTH.mesh); CLOTH.mesh.geometry.dispose(); }
    CLOTH.net = net; CLOTH.mesh = null;
    if (net) {   /* 掛在網子的上一層（網柱那組），跟網子同一個平面；兩面都蓋住，網子本身（含白帶和 PLAY ONE 字）藏起來（2026-12-07 使用者） */
      /* 2026-12-07 使用者：只蓋到兩根標誌桿 → 網子留著（標誌桿外側還看得到網），黑布兩片貼在網子前後各 4 cm，兩面都看不到 PLAY ONE */
      const top = NETS[state.net].h + 0.02, h = top - CLOTH_LOW, m = new THREE.Group(), geo = new THREE.PlaneGeometry(CLOTH_W, h);
      for (const dx of [-0.04, 0.04]) { const p = new THREE.Mesh(geo, CLOTH.mat); p.rotation.y = Math.PI / 2; p.position.set(dx, 0, 0); m.add(p); }
      m.position.set(0, CLOTH_LOW + h / 2, 0); net.parent.add(m); CLOTH.mesh = m; m.geometry = geo;
    }
  }
  if (!net) return;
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
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); funDarkFollow(); funClothTick(); }; }

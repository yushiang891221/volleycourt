// ---------------------------------------------------------------- three.js setup
const host = $('canvas-host');
// 2026-12-07 手機發燙：畫面都經過後製（composer）畫在暗處再貼上來，螢幕這層的反鋸齒（antialias）沒有作用、只多耗電 → 關掉；鋸齒由最後的 SMAA 處理
/* 12-17 使用者「手機降到不會燙，但畫面順暢清晰，真的不要畫太多東西」→ 手機（不含平板）直接畫到螢幕、不走後製：
   後製每張要多寫一張半精度暫存畫面＋轉色＋SMAA 三次，共約 4 次全畫面；手機顯示卡的多重取樣反鋸齒（antialias）幾乎不花力氣，邊一樣平順、不會糊 */
const PHONE_DIRECT = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
const renderer = new THREE.WebGLRenderer({ antialias: PHONE_DIRECT });
cheapSkin(THREE.ShaderChunk);   // 12-29 骨架少算一半以上的乘法，結果一樣（要在任何材質編譯之前）
cheapTone(THREE.ShaderChunk);   // 12-30 手機每一點的色調換成短的算式（使用者「不想變不清楚又想要不會燙」）
{   // 12-17 手機光影減少第 1 項（說明在下面 PHONE_LIGHT）；12-24 電腦也用
  const a = 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', c = THREE.ShaderChunk.lights_fragment_maps;
  if (c.includes(a)) THREE.ShaderChunk.lights_fragment_maps = c.replace(a, 'radiance += material.roughness > 0.6 ? iblIrradiance * RECIPROCAL_PI : getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );');
}
/* 12-17 錯誤紀錄「null is not an object (evaluating 'gl.getShaderInfoLog(…).trim')」：畫面被收回（顯示記憶體不足）後 three.js 檢查著色器拿到 null 就丟錯 →
   畫面還在才檢查（平常照樣印著色器錯誤），被收回時跳過（02-render-setup 會等它還回來或重新載入） */
{ const gl0 = renderer.getContext(); Object.defineProperty(renderer.debug, 'checkShaderErrors', { get: () => !gl0.isContextLost(), set: () => {}, configurable: true }); }
// 12-11 錯誤紀錄：「WebGL 被收回（顯示記憶體不足）」96119e1 之後幾乎都是 iPad（1180 寬）——平板也算手機（pointer coarse），螢幕大、畫的點數約手機 2.6 倍 →
//   大螢幕觸控（平板）解析度最多 1 倍、不開角落陰影（GTAO 要三張全畫面暫存圖），手機、電腦不變
const BIG_TOUCH = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) >= 700;
// 12-16 使用者「iPhone 載入失敗也一起修」：這個分頁被收回過 WebGL（顯示記憶體不足）→ 重新載入後一開始就用低一點的解析度，不要再一樣被收回
//   12-28 使用者「畫面好糊」：記的改成被收回的時間，過 15 分鐘就恢復（以前同一個分頁永遠糊著）；手機最低留 1.25 倍（以前 1 倍）
const GL_LOW = (() => { try { const t = +sessionStorage.getItem('vb.glLow') || 0; return t > 1 && Date.now() - t < 900000; } catch (e) { return false; } })();
const GL_LOW_PR = PHONE_DIRECT ? 1.25 : 1;
// 12-28 剛閃退過（js/err-report.js）的手機，15 分鐘內最多 1.4 倍（＝以前的清晰度），少吃一點顯示記憶體
const PR_CAP = (() => { try { const t = +sessionStorage.getItem('vb.crashAt') || 0; return t && Date.now() - t < 900000 ? 1.4 : 9; } catch (e) { return 9; } })();
renderer.setPixelRatio(GL_LOW ? Math.min(window.devicePixelRatio || 1, GL_LOW_PR) : Math.min(window.devicePixelRatio || 1, BIG_TOUCH ? 1 : 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.05;
THREE.Cache.enabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'label-layer';
host.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const PAPER = new THREE.Color('#F4EFE6');
scene.background = PAPER.clone();
// 室內環境反射：地板、金屬、玻璃有反光，不必下載天空圖
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
// 2026-12-05 玩家回報：有人進房後整個場地變暗、只看得到名條看不到人物。手機顯示卡記憶體不夠時瀏覽器會收回 WebGL（context lost）：
//   還回來後上面那張環境光貼圖是空的 → 全場變暗（本機用 WEBGL_lose_context 重現過）；一直沒還回來 → 只剩 HTML 名條。
//   還回來：重算環境光、這次改 1 倍解析度（少吃記憶體、不容易再被收）；畫面開著 4 秒還沒還回來：重新載入（房間網址都在，會回同一間）
{
  let lost = false, lostAt = 0, shownAt = 0;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) shownAt = Date.now(); });
  const glNote = (how) => globalThis.errReport?.note('gl', '畫面被收回以後：' + how, { ms: Date.now() - lostAt });   /* 12-29 以前不知道收回後有沒有自己回來 */
  window.__glTrouble = () => lost || Date.now() - lostAt < 10000;   /* 12-16：收回中、剛收回／剛還回來 10 秒內畫圖丟的錯（three.js 讀不到程式）不算進場失敗（shell.html） */
  renderer.domElement.addEventListener('webglcontextlost', () => {
    if (window.__pageFreed) return;   /* 離開球館時自己還的（18-z-leave-free.js） */
    lost = true; lostAt = Date.now(); let seen = 0;
    if (!document.hidden) { try { sessionStorage.setItem('vb.glLow', String(Date.now())); } catch (e) { /* ignore */ } }
    /* 12-10 錯誤紀錄：一半以上是切到背景時被收回（手機正常行為、回來會自己還）→ 分開記，才看得出真的記憶體不足有幾次 */
    globalThis.errReport?.note('gl', document.hidden ? '畫面 WebGL 被瀏覽器收回（切到背景）' : '畫面 WebGL 被瀏覽器收回（顯示記憶體不足）', { bg: shownAt ? Math.round((Date.now() - shownAt) / 1000) : undefined });   /* bg＝切回來幾秒後才發現（很小＝其實是在背景被收的，手機正常行為）；沒有＝這一頁沒切走過 */
    // 流量：一直被收回的手機不能變成每幾秒重新載入一次（每次都重抓模型）→ 3 分鐘內最多自動重新載入一次
    const reload = () => { let t = 0; try { t = +sessionStorage.getItem('vb.glReloadAt') || 0; sessionStorage.setItem('vb.glReloadAt', String(Date.now())); } catch (e) { /* ignore */ } if (Date.now() - t > 180000) { glNote('重新載入'); location.reload(); } else { toast('畫面載入失敗：手機記憶體不足，請關掉其他 App 後重新整理'); if (!$('game-loading')?.hidden) window.entryFail?.('手機記憶體不足，畫面載入失敗：請關掉其他 App 後重新整理');  glNote('請玩家自己重開'); } };
    const check = () => { if (!lost) return; if (!document.hidden) seen++; if (seen >= 4) { reload(); return; } setTimeout(check, 1000); };
    setTimeout(check, 1000);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    glNote('自己回來'); lost = false; lostAt = Date.now();
    /* 12-31 收回來以後畫法全部不見，但 WARM.done 還記得「備過了」→ 在房間等人時切出去再回來，球、遠處的人、臉都開打後才編（iPhone 停 0.3 秒 × 好幾次）。還沒開打就重新備一次 */
    if (!VM.on && WARM.done) { WARM.done = false; for (const av of [WARM.me?.av, TP.av]) if (av?.real) av.real.fpWarm = 0; setTimeout(() => { if (VM.on) return; try { vbWarmFx(); } catch (e) { console.warn('[預先準備]', e); } }, 200); }
    const old = scene.environment, pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture; pm.dispose(); old?.dispose?.();
    if (MAPX.save) { MAPX.env = null; mapLight(true); }   /* 比賽地圖：天空的環境光也要重算 */
    gameLowRes = true; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, GL_LOW_PR)); if (typeof resize === 'function') resize();
    if (window.wakeRender) window.wakeRender(1500);
  });
}
// 2026-12-10 錯誤紀錄：手機進場 131 秒「checkMaterialsReady 讀不到 isReady」→ 進場失敗。three.js 的 compileAsync 每 10 毫秒檢查材質編譯好了沒，
//   檢查前那個材質被換掉／丟掉、或 WebGL 被收回又還回來，就讀不到它的程式而丟錯；錯丟在計時器裡，等它的地方永遠等不到，載入畫面上的錯誤又會直接判進場失敗。
//   改成自己的版本：被收回就不編譯直接過、找不到程式的材質當作好了、最多等 8 秒
{
  const props = renderer.properties, glc = renderer.getContext();
  renderer.compileAsync = function (sc, cam, target = null) {
    if (glc.isContextLost()) return Promise.resolve(sc);
    let mats; try { mats = this.compile(sc, cam, target); } catch (e) { console.warn('[畫面] 預先編譯失敗', e); return Promise.resolve(sc); }
    const t0 = performance.now(), par = this.extensions.get('KHR_parallel_shader_compile') !== null;
    return new Promise((resolve) => {
      const check = () => {
        const jt = performance.now();
        try {
          if (glc.isContextLost()) { resolve(sc); return; }
          mats.forEach((m) => { const p = props.get(m).currentProgram; if (!p || p.isReady()) mats.delete(m); });
          globalThis.vbPerfJob?.('問編好沒', performance.now() - jt);
        } catch (e) { resolve(sc); return; }
        if (!mats.size || performance.now() - t0 > 8000) { resolve(sc); return; }
        setTimeout(check, 10);
      };
      if (par) check(); else setTimeout(check, 10);
    });
  };
}
const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);
// 2026-12-12 使用者：「剛開局都很卡、要打個幾球才開始不卡」（錯誤紀錄：手機開局最慢一格中位數 0.69 秒）——要顯示的東西先在背景準備好再顯示：
//   編譯材質（照遊戲真正的畫法：畫到後製的暫存畫面）、貼圖一張一張分開送進顯示卡，每格最多做 5 毫秒。人物（makeAvatar soon）、重播替身都走這裡
async function realPrep(root) {
  if (renderer.getContext().isContextLost()) return;
  const rt = renderer.getRenderTarget(); renderer.setRenderTarget(vbWarmRT());
  let p = null; try { p = renderer.compileAsync(root, camera, scene); } finally { renderer.setRenderTarget(rt); }
  await p;
  const seen = new Set(); root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t && t.isTexture && t.image) seen.add(t); } });
  await sendTextures(seen);
}
async function sendTextures(list) {
  for (const t of list) {
    if (TEX_SENT.get(t) === t.version) continue;
    await realBreath(true); if (renderer.getContext().isContextLost()) return;
    const jt = performance.now(); try { renderer.initTexture(t); TEX_SENT.set(t, t.version); globalThis.vbPerfJob?.('送貼圖', performance.now() - jt); } catch (e) { /* 不支援就等畫的時候再送 */ }
  }
}
const TEX_SENT = new WeakMap();
setRealPace(5, realPrep);
// 地板上的圈圈（落點、教學目標、進度圈、影子）：深度往前推。第一人稱視線貼著地板，球場色塊本身也往前推過，
//   圈圈只高幾公分的話 6 公尺外就開始被吃掉、10 公尺外整個不見（2026-12-05 手機回報、電腦第一人稱實測同樣）
const FLOOR_PO = { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 };
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !reduceMotion;
controls.dampingFactor = 0.12;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.minDistance = 2;
controls.maxDistance = 420;

// 暖白天光＋從天窗方向來的柔和主光（有陰影），室內讀成米白
const hemi = new THREE.HemisphereLight(0xfffaf0, 0xb9ad9a, 1.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e2, 1.0);
sun.position.set(24, 60, 32);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 4;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xe8eefc, 0.15);
fill.position.set(-40, 30, -30);
scene.add(fill);
function fitShadow(span) {
  const c = sun.shadow.camera, h = span / 2 + 4;
  c.left = -h; c.right = h; c.top = h; c.bottom = -h; c.near = 1; c.far = 160; c.updateProjectionMatrix();
}

// 地面：一大張紙，建物站在圖紙上
const groundMat = new THREE.MeshStandardMaterial({ color: 0xece5d9, roughness: 1, envMapIntensity: 0.2 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.03;
ground.receiveShadow = true; ground.userData.last = 9;   /* 12-29 練球室的地板疊了好幾層，被蓋住的最後畫（說明在下面 setOpaqueSort） */
scene.add(ground);

// ---------------------------------------------------------------- post-processing：角落陰影（GTAO）→ 泛光 → AgX 色調 → SMAA
// 高畫質：電腦預設；低畫質：手機預設（不算 GTAO、像素比 1）。導覽時太卡會自動降成低畫質
let quality = VBSettings.values.quality;
const composer = new EffectComposer(renderer);
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.6, thickness: 1.4, scale: 1.15, samples: 12, distanceFallOff: 1 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 3, rings: 2, samples: 12 });   // 半解析度的 3 點＝原本的 6 點，柔和的範圍一樣大
gtao.blendIntensity = 0.9;
{ // 墨線本來就不進 AO；玻璃這種不寫深度的透明面也拿掉，不然玻璃後面會多出一圈暗邊
  const ov = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = function () { ov(); this.scene.traverse((o) => { if (o.isSprite || o.isMesh && o.material && o.material.transparent && !o.material.depthWrite) o.visible = false; }); };   /* 12-25 使用者「會看到球上面有一片」「跟著球移動」：球的光圈是平面貼圖（Sprite），這裡漏了它 → 被當成一塊斜的板子，算出一片暗影切過球（實測：關光圈或關角落陰影，那一片就不見） */
}
{ // 12-29 電腦更順、更不熱：角落陰影用一半的長寬算、再放大疊回去。內建顯示晶片 1920×1080 一張 37 → 20 毫秒（體育館）、62 → 37（練球室）；
  //   陰影本來就是糊的，並排看不出來，轉頭時的閃動也一樣。只有電腦高畫質、不在比賽時（等人、閒逛）會開
  const full = gtao.setSize.bind(gtao), half = (n) => Math.max(1, Math.round(n / 2));
  gtao.setSize = (w, h) => full(half(w), half(h));
}
composer.addPass(new RenderPass(scene, camera));
composer.addPass(gtao);
/* 2026-12-07 使用者：泛光（亮處暈開）整個拿掉——手機每張畫面多畫約 10 次、看不太出差別，畫面也比較清楚 */
// 第一人稱廣角鏡頭（像運動攝影機）：先用更大的視角畫，再把畫面往中間收——中間的大小跟原本一樣、邊緣看得更多又不會被拉長
//   四個角維持在原位（不會出現黑邊）；LENS.k＝收的程度，0＝關（每一格在 14-loop 依視角算）
const LENS = { k: 0, base: 95 };   // base＝中間要看起來像幾度的一般鏡頭
const lensPass = { enabled: false, k: 0, aspect: 1 };   // 12-24 併進最後一段一起算（js/post-final.js），這裡只記開沒開
// 一般鏡頭算出來的螢幕座標（-1～1）→ 廣角鏡頭畫出來的位置（名牌、球的提示圈、蓄力條用）
function lensNdc(v) {
  const k = LENS.k; if (k <= 0) return v;
  const a = camera.aspect, R = Math.sqrt(a * a + 1), rs = Math.hypot(v.x * a, v.y) / R; if (rs < 1e-6) return v;
  let r = rs; for (let i = 0; i < 6; i++) r -= (r + k * r * r * r - rs * (1 + k)) / (1 + 3 * k * r * r);   // 解 r(1+k r²)=rs(1+k)
  v.x *= r / rs; v.y *= r / rs; return v;
}
function lensUpdate() {
  const fp = walk.on && !CLS.on && !window.__rkOn && (RP.on ? RP.view === 'cam' : !(typeof tpActive === 'function' && tpActive())) && VBSettings.values.lens !== false && !PHONE_DIRECT;   /* 12-17 手機不走後製：不做廣角收邊（不然第一人稱、第三人稱切換時材質要整批重新準備，會頓） */
  const base = LENS.base + (fp && typeof FP_NW !== 'undefined' ? FP_NW.v : 0);   /* 12-17 網前、攔網：中間也跟著放寬（11-z-fp-body.js fpNetWide） */
  const half = (camera.fov * Math.PI) / 360, k = fp && camera.fov > base ? Math.tan(half) / Math.tan((base * Math.PI) / 360) - 1 : 0;
  LENS.k = k; lensPass.enabled = k > 0.005; lensPass.k = k; lensPass.aspect = camera.aspect;
}
// 最後一段：廣角、關燈變暗、色調、邊緣平滑（12-24 合成一個，電腦內建顯示晶片省一半以上，js/post-final.js）
const smaa = new FinalPass(() => ({ k: lensPass.enabled ? lensPass.k : 0, aspect: lensPass.aspect, dim: funDimPass.enabled ? funDimPass.uniforms.k.value : 1 }));
composer.addPass(smaa);
// 畫面程式（shader）編譯好就留著：three.js 在最後一個用到它的材質丟掉時會一起刪掉，擊球光帶、粒子、重播的球每次出現都要重新編譯，打球中會頓 40～50 毫秒（2026-11-30）
//   種類固定、數量不多，多記一次使用次數就不會被刪
const PINNED = new WeakSet(); let pinnedLast = null;
function pinPrograms() {
  const L = renderer.info.programs; if (!L || !L.length || L[L.length - 1] === pinnedLast) return;
  for (const p of L) if (!PINNED.has(p)) { PINNED.add(p); p.usedTimes++; }
  pinnedLast = L[L.length - 1];
}
// 12-13 開局卡頓：編譯好的程式第一次用時，還要等它收尾、查參數（每個約 30 毫秒），全擠在開賽那一格 → 沒在來回的時候先做掉，每格最多約 4 毫秒
const USED_ONCE = new WeakSet(); let usedLast = null;
function finishPrograms() {
  const L = renderer.info.programs; if (!L || !L.length || L[L.length - 1] === usedLast || RP.on || (VM.on && VM.phase === 'rally')) return;
  const t0 = performance.now();
  for (const p of L) {
    if (USED_ONCE.has(p)) continue;
    if (p.isReady && !p.isReady()) return;   // 還在編譯：下一格再看
    try { p.getUniforms(); p.getAttributes(); } catch (e) { /* 編譯失敗的照舊等用到時再報 */ }
    USED_ONCE.add(p); if (performance.now() - t0 > 4) return;
  }
  usedLast = L[L.length - 1];
}
/* 12-07：精華重播（含轉場拍的那一格）不畫第一人稱的手和拿在手上的球（重播中下一球已擺好發球位置） */
// 現場的人手上、拋起來的球（別人的、電腦的、自己第三人稱的）。重播時人都藏起來了，這些球也不能畫：
//   12-14 使用者「球怎麼會卡在這裡」＝重播時下一球的發球員已經拿到球，他的狀態一到又把那顆球打開，畫面上多一顆停在半空中的球
function liveHandBalls() {
  const L = []; for (const p2 of NET.peers.values()) if (p2.ball) L.push(p2.ball);
  for (const a of VM.ai.values()) if (a._toss) L.push(a._toss);
  if (TP.ball) L.push(TP.ball); return L.filter((m) => m.visible);
}
// 12-17 手機直接畫到螢幕（PHONE_DIRECT）：第一人稱廣角鏡頭、角落陰影要後製時才走 composer；關燈模式的變暗＝色調前乘上一個數，用曝光值做一樣的事
function vbDirect() { return PHONE_DIRECT && !gtao.enabled && !lensPass.enabled; }
function vbWarmRT() { return vbDirect() ? null : composer.readBuffer; }   // 預先準備材質要照真正的畫法（畫到螢幕和畫到暫存畫面是兩種畫法）
function vbDraw() {
  if (!vbDirect()) {
    /* 12-25 角落陰影比賽中是關的，打完回到房間又打開 → 這時做的精華影片才看得到球上那一片（原因在上面 overrideVisibility）；背景牆邊的陰影也會蓋到半透明的光尾上 → 回放一律不算，跟比賽中一樣 */
    const h0 = phoneLightOn(), ao = gtao.enabled; if (RP.on || typeof MAPX !== 'undefined' && MAPX.kind === 'paddy') gtao.enabled = false;   /* 12-25 水田：稻子、觀眾、水面都是特別的畫法，角落陰影會把它們算錯（球場中間一片黑板、一整面黑草、人被蓋黑），也省掉一整段 */
    try { composer.render(); } finally { gtao.enabled = ao; phoneLightOff(h0); } vbDrawHud(); return;
  }
  const ex = renderer.toneMappingExposure, dim = typeof funDimPass !== 'undefined' && funDimPass.enabled ? funDimPass.uniforms.k.value : 1;
  renderer.toneMappingExposure = ex * dim; renderer.setRenderTarget(null);
  const h0 = phoneLightOn();
  try { renderer.render(scene, camera); } finally { renderer.toneMappingExposure = ex; phoneLightOff(h0); }
  vbDrawHud();
}
// 下載精華影片時左上角的字：最後直接疊在畫面上（09-replay.js hlHud）
function vbDrawHud() {
  if (!RP.on || !RP.hudS) return;
  const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null);
  try { renderer.render(RP.hudS, RP.hudC); } finally { renderer.autoClear = ac; }
}
// 手機拿掉補光：畫的那一下天空光加亮補光的量，畫完放回（地圖程式照樣設自己的天空光、補光亮度）
function phoneLightOn() { if (!PHONE_LIGHT) return -1; const h0 = hemi.intensity; fill.visible = false; hemi.intensity = h0 + fill.intensity; return h0; }
function phoneLightOff(h0) { if (h0 >= 0) hemi.intensity = h0; }
// 12-17 使用者「第一人稱（電腦）看時機圈都沒對好」：第一人稱接球前傾、鏡頭跟著頭（最多 70 cm）、重扣震動都只在畫的那一下移鏡頭，畫完移回來
//   → 畫完之後才算的時機圈（11-volley-control vbScreen）要用畫的那一下的鏡頭，不然跟畫面上的球差好幾顆球
const VIEW_SNAP = { inv: new THREE.Matrix4(), pm: new THREE.Matrix4(), pos: new THREE.Vector3(), fov: 60, f: -1 };
// 12-30 藏頭髮（js/far-hide.js）什麼時候算：載入畫面蓋著時多算一點，死球、等發球時一次 2 毫秒，球拋出去到落地都不算；練習、精華照舊一次最多 1.2 毫秒
function farHidePace() {
  const H = setRealLod.merge.hide, L = document.getElementById('game-loading'), load = !!L && !L.hidden && !L.classList.contains('done'), busy = VM.on && !RP.on && emoTossed(), idle = load || VM.on && !RP.on && !busy;
  H.idle = idle; H.ms = load ? 8 : busy ? 0 : idle ? 2 : 1.2;
}
function renderScene() {
  if (renderer.getContext().isContextLost()) return;   /* 12-10 被收回時不畫（重播錄影、拍照也走這裡） */
  const rp = RP.on, hv = hands.visible, held = walk.hold && walk.hold.parent === camera ? walk.hold : null, bv = held && held.visible;
  const lb = rp ? liveHandBalls() : null; if (rp) { hands.visible = false; if (held) held.visible = false; for (const m of lb) m.visible = false; }
  try { if (!rp && typeof hsSwap === 'function') hsSwap(true); realSync(); try { olCull(camera, renderer.domElement.height); /* 12-24 電腦也省；哪天又打開影子就不省（畫面外的人影子可能在畫面裡） */ if (!renderer.shadowMap.enabled) farHidePace(), realCull(camera, renderer.domElement.height, PHONE_VIEW && (rp ? !!RP.hl && RP.recorder?.state !== 'recording' : walk.on) && !(typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE), rp ? [...RP.ballsM.values()].find((m) => m.visible)?.position : VM.ball?.m?.position, rp ? Math.tan(camera.fov * Math.PI / 360) / 0.767 : 0);   /* 第三個：可以換簡化人物（比賽、練習、精華；錄影片、分享圖、大廳不換）；第四個：球在哪（球旁邊的人不簡化太多）；第五個：精華的鏡頭會拉近，照畫面上看起來多大決定（0.767＝比賽中視角 75 度） */ } catch (e) { /* 描邊、畫面外的人省略出錯不能影響畫面 */ } if (!rp && typeof smashCam === 'function') smashCam(true); if (!rp && typeof bonkCam === 'function') bonkCam(true); vbDraw(); pinPrograms(); finishPrograms(); } finally { if (typeof VIEW_SNAP !== 'undefined') { VIEW_SNAP.inv.copy(camera.matrixWorldInverse); VIEW_SNAP.pm.copy(camera.projectionMatrix); VIEW_SNAP.pos.copy(camera.position); VIEW_SNAP.fov = camera.fov; VIEW_SNAP.f = frameNo; }   /* 這一格畫面是用哪個鏡頭畫的（下面會把前傾、跟頭、重扣震動還原）：畫面上的時機圈照這個算 */ realUncull(); if (typeof bonkCam === 'function') bonkCam(false); if (typeof smashCam === 'function') smashCam(false); if (typeof hsSwap === 'function') hsSwap(false); if (rp) { hands.visible = hv; if (held) held.visible = bv; for (const m of lb) m.visible = true; } if (walk.blApp) { camera.position.sub(walk.blApp); walk.blApp = null; camera.updateMatrixWorld(true); } }   /* 第一人稱接球／舉球前傾只畫這一格（05-walk.js） */
}
// 2026-12-05 使用者：畫面糊糊的 → 手機省電也用 1.25 倍（以前 1 倍，手機 3 倍螢幕只畫三分之一）；比賽中照畫質，不再強制 1 倍（卡的時候 watchPerf 才降）
var PHONE_VIEW = matchMedia('(pointer: coarse)').matches;
/* 12-17 使用者「手機人物會一直閃、衣服微微亮一下暗一下」「手機不要算光影陰影可能會好很多」→ 手機、平板不算即時陰影（太陽不投影）：
   沒有陰影圖就不會閃，也省一次整個場景的重畫。腳底暗影（07-z-foot-shadow，手機在沙灘也畫）和球的影子（ballShadowSync）照樣有，人不會飄 */
/* 12-22 使用者「所有關於光影的部分都可以拿掉以提升效能」（量過：沙灘 6v6 關影子 43→51 格、畫圖指令少約一半）→ 電腦版也不算即時陰影（跟手機一樣）；
   想救回來把 SHADOWS_ON 改 true。腳底暗影、球的影子照樣畫（07-z-foot-shadow、ballShadowSync），人不會飄 */
const SHADOWS_ON = false;
if (PHONE_VIEW || !SHADOWS_ON) { sun.castShadow = false; renderer.shadowMap.enabled = false; }
/* 12-17 使用者「讓手機不燙、fps 穩定 50～60」選「光影減少」，「每個地圖都要有這個結果」→ 手機、平板（所有地圖、大廳、練習都一樣）：
   1. 粗糙的表面（粗糙度 0.6 以上：沙、觀眾、草叢、道具；0.4 試過，體育館看台反光會變、不用）的環境反光本來要再查一次環境圖，粗糙的表面反光就是糊成一片的環境色
      → 直接用已經查好的環境漫射光（少一次查圖＋一堆計算）；光滑的（球、亮面地板、看台、標竿）照舊。本機比對：沙灘最多差 3／255、體育館 1、練球室 7（看不出來）
   2. 補光（另一側的淡淡藍白光，沙灘 0.3、體育館 0.45、練球室 0.15）每個像素都要算一次光的公式 → 拿掉，天空光加亮同樣的量（天空光幾乎不花力氣）。
      本機比對三張地圖：有變的像素最多差 11／255，差超過 6 的：沙灘 0.07～0.16%、練球室 0.11%、體育館 0.54% */
/* 12-24 使用者「電腦跟手機都要做到」：電腦慢的幾乎都是內建顯示晶片 → 電腦也用這兩項（差別小到看不出來，12-22 使用者說過光影可以為了效能拿掉） */
const PHONE_LIGHT = true;
if (PHONE_LIGHT) fill.visible = false;   // 第 1 項在檔案最上面（要在任何材質編譯之前）
/* 12-28 使用者說手機第三人稱「畫面好糊 球看不清楚」：省電從 1.4 倍拉高到 1.75、高畫質 1.75 → 2（以前為了降溫調低，之後省下的陰影、光、人物計算還給清晰度）。
   紀錄：八成的 iPhone 整場都停在起點那一階、59～60 張，選高畫質的 1.75 倍也一樣順。變慢先收掉人和球的新受光、人形影子，遠處的人隔一格算（第 1 階，清晰度只少一點點），再慢才降清晰度，最低 1.2（以前 1）；比賽外跟比賽中同一個倍數，開打不用重配一次畫布 */
const PHONE_PR = { low: [1.75, 1.6, 1.4, 1.2], high: [2, 1.8, 1.5, 1.2] };
const prFor = (q) => Math.min(window.devicePixelRatio || 1, BIG_TOUCH ? 1 : PHONE_VIEW ? Math.min(PR_CAP, PHONE_PR[q === 'high' ? 'high' : 'low'][0]) : q === 'high' ? 1.5 : 1);   // 12-14 使用者：手機遠鏡頭看起來好糊 → 高 2 倍、省電 1.6 倍（以前 1.5／1.25）
/* 12-24 使用者「手機 FPS 穩定 50～55、不會發燙」：three.js 照材質編號排畫的順序，十二個人的皮膚、球衣、球褲、鞋子輪流換畫法，每換一次光線、鏡頭都要重送 →
   把人物排在最前面、同一種畫法的排在一起畫（電腦、手機都是）：被人擋住的地板、背景就不用算顏色（電腦內建顯示晶片每張再省約 1 毫秒）。不透明的東西誰先畫結果都一樣，
   三張地圖逐點比過 0 差別（場地維持原本的順序，地上的線、色塊疊法不變） */
{
  const props = renderer.properties, who = (r) => (r.object.isSkinnedMesh || r.material.isMeshToonMaterial ? 1 : 0), prog = (r) => { const m = r.material, f = renderer.info.render.frame; if (m._sortF !== f) { m._sortF = f; m._sortP = props.get(m).currentProgram?.id ?? 0; } return m._sortP; };   // 一張只查一次（排序會問上千次）
  // 12-28 手機降溫：體育館的地板、觀眾、看台（userData.last＝1、2、3、4）最後才畫，被人、球場地板擋住的地方就不用算顏色（內建顯示晶片每張省約一成，畫面不變）。不用 renderOrder：分享圖把 renderOrder > 0 當特效
  // 12-29 練球室也一樣：木地板 5 → 館的水泥地 8 → 館外的大地 9。以前從最底下畫上來，三層整片都算、只看得到最上面那層 → 手機每張省 1.7～3.4 毫秒（內建顯示晶片）。牆、屋頂不排：只多省 0.1 毫秒，牆角還會有幾十個點變色
  const last = (r) => r.object.userData.last || 0;
  // 12-30 手機降溫：同一批人裡先畫頭髮、衣服，再畫臉和手，身體最後 → 被頭髮、衣服蓋住的皮膚不用算顏色（體育館、沙灘每張各省約 2%，畫面不變）
  const RK = { jersey: 1, shorts: 1, shoes: 1 }, layer = (r) => { const o = r.object; return o.userData.sortK ??= o.userData.hair ? 0 : RK[o.userData.kind] ?? (o.name === 'Human' ? 3 : 2); };
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || who(b) - who(a) || last(a) - last(b) || (who(a) ? layer(a) - layer(b) || prog(a) - prog(b) : 0) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
}
let gameLowRes = GL_LOW;   // 12-16：這一頁被收回過、或 15 分鐘內被收回過：用 GL_LOW_PR 倍
function applyQuality(save) {
  /* 12-17 使用者「有人在比賽中改畫質直接當掉」：以前比賽中改畫質也照比賽外的做法 → 手機解析度一下跳到最高（降過畫質的從 1 倍跳 2 倍＝4 倍像素），
     熱的手機顯示記憶體不夠被收回（畫面不見）；電腦會打開比賽中本來關掉的角落陰影（三張全畫面暫存圖＋比賽中才編譯）。
     → 比賽中改畫質只照比賽的階梯（applyGameLite：手機上限 1.75、降過的階也保留），角落陰影比賽中一律關 */
  if (gameFast) {
    gtao.enabled = false;
    for (const id of ['t-quality', 'w-quality']) { const b = document.getElementById(id); if (b) { b.textContent = quality === 'high' ? '畫質：高' : '畫質：省電'; b.setAttribute('aria-pressed', String(quality === 'high')); } }
    if (save) VBSettings.update({ quality });
    applyGameLite();
    return;
  }
  gtao.enabled = quality === 'high' && !BIG_TOUCH && !PHONE_DIRECT;   /* 12-17 手機也不開角落陰影（要三張全畫面暫存圖，練習走動時最燙） */
  renderer.setPixelRatio(gameLowRes ? Math.min(GL_LOW_PR, prFor(quality)) : prFor(quality));
  const ss = quality === 'high' && !PHONE_VIEW ? 2048 : 1024;   /* 12-10 手機、平板常被收回 WebGL（顯示記憶體不足）：陰影圖最多 1024（2048 要多 12 MB 以上） */
  sun.shadow.mapSize.set(ss, ss);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.needsUpdate = true;   /* 手機陰影隔一張才重算（14-loop）：換了大小馬上重畫一次 */
  for (const id of ['t-quality', 'w-quality']) { const b = document.getElementById(id); if (b) { b.textContent = quality === 'high' ? '畫質：高' : '畫質：省電'; b.setAttribute('aria-pressed', String(quality === 'high')); } }
  if (save) VBSettings.update({ quality });
  if (typeof resize === 'function' && host.clientWidth) resize();
}
const perf = { n: 0, sum: 0 };
let gameFast = false;
function syncGameFast() {
  const want = walk.on && typeof staGame === 'function' && staGame() && !RP.on;
  if (want === gameFast) return;
  gameFast = want;
  perf.n = 0; perf.sum = 0;
  perf.hitch = 0; perf.try = null; perf.want = null; perf.other = null; perf.skipUntil = want ? performance.now() + 3000 : 0;   /* 剛進比賽前 3 秒在載角色、編譯材質，不算（12-16 改用秒數：以前 180 格，手機每秒 6 格要等 30 秒） */
  if (want) { gtao.enabled = false; if (!gameLite) hallSlow(false);   /* 上一場變慢過、後來順了：新的一場換回好看的 */ applyGameLite(); }
  else applyQuality(false);
}
// 2026-12-09 使用者：3 真人 6v6 整個畫面一頓一頓 → 比賽中卡就一階一階降（這次登入的比賽都有效，比賽外照設定）：
//   1＝1 倍解析度、2＝陰影隔一張才重算（14-loop）＋陰影圖 1024、3＝0.8 倍解析度
//   以前 dt 被限在 0.05 秒、平均要超過 0.045 才降，幾乎不會觸發；現在用沒限制的每格時間，平均 24 ms 以上（約 42 FPS 以下）或 90 格裡有 6 格超過 50 ms 就降
let gameLite = 0;
/* 12-17 使用者「降熱度又提升 FPS」選「變慢就先降清晰度、涼了調回」：手機最低一階 1.2 → 1.0 倍，每階差大一點（以前 1.3／1.25／1.2 差太少，降了也快不到 5%、常被退回）；
   變慢的門檻從每秒約 42 格改成約 53 格（一開始變慢就降，手機比較不會燙到自己降速），連續約 4.5 秒都滿 60 格就升回一階（涼下來會變清楚） */
const LITE_MAX = () => 3;
function applyGameLite() {
  gameLite = Math.max(0, Math.min(LITE_MAX(), gameLite | 0));   /* 保險：只有 0～3 階（超過會查不到解析度 → NaN、畫面全黑） */
  /* 12-17 使用者「怎麼讓手機更不燙」選「手機畫面清晰度稍微降一點」：比賽中手機第 0 階 省電 1.6 → 1.4、高 2 → 1.75（點的像素少約 1/4，小螢幕幾乎看不出來），一路降到最低一樣 1.2 */
  if (gameLite >= 1) hallSlow(true);   /* 12-26 變慢（12-28 起第 1 階就做，清晰度留到後面才降）：人、球改用省的畫法（07-z-foot-shadow.js）。變順升回清楚也不換回來，免得打到一半樣子跳來跳去；降了沒用才一起退回 */
  const pr = PHONE_VIEW && !BIG_TOUCH && !gameLowRes ? Math.min(prFor(quality), PHONE_PR[quality === 'high' ? 'high' : 'low'][gameLite]) : gameLite >= 3 ? (PHONE_DIRECT ? 1 : 0.8) :   /* 12-14 手機卡的時候慢慢降，最低 1.2 倍（以前一卡就 1 倍、再卡 0.8 倍，整個糊掉） */ gameLowRes || gameLite >= 1 ? Math.min(gameLowRes ? GL_LOW_PR : 1, prFor(quality)) : prFor(quality);
  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);   /* 一樣就不設：設一次整張畫布就重新配置一次 */
  const sz = gameLite >= 2 || PHONE_VIEW ? 1024 : quality === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } renderer.shadowMap.needsUpdate = true; }
  resize();
}
// 12-18 使用者「測試的那些按鈕是不是可以收起來」：測試站左邊那排切換鍵（停頓、特效、簡化、手）收進一顆「測試」，點了才展開；比賽、練習打的時候整顆藏起來
function testDock(el) {
  let d = document.getElementById('po-testdock');
  if (!d) {
    d = document.createElement('div'); d.id = 'po-testdock';
    d.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:42%;z-index:60;display:flex;flex-flow:column wrap;align-items:flex-start;align-content:flex-start;max-height:calc(58vh - 12px);gap:6px';   // 太多排不下就排第二欄（12-30 使用者手機上最下面幾顆在畫面外）
    const t = document.createElement('button'); t.type = 'button';
    t.style.cssText = 'padding:5px 9px;border-radius:8px;border:1px dashed #ffffff88;background:#1B2638cc;color:#DDE3EC;font:700 13px system-ui,sans-serif;cursor:pointer';
    let open = false;   // 12-18 使用者「在打的時候也收起來，不然會一直按到」：每次都從收起來開始，比賽、練習一開打整顆藏起來，打完（或還沒開打）才出現
    d.draw = () => { t.textContent = open ? '測試 ▴' : '測試 ▾'; for (const b of d.children) if (b !== t) b.hidden = !open; };
    t.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); open = !open; d.draw(); });
    setInterval(() => { const play = typeof VM !== 'undefined' && VM.on && VM.phase !== 'over'; if (play && open) { open = false; d.draw(); } d.style.display = play ? 'none' : 'flex'; }, 400);
    t.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    d.append(t); document.body.appendChild(d);
  }
  const m = /calc\(42% \+ (\d+)px\)/.exec(el.style.top); el.dataset.ord = m ? m[1] : '0';   // 照原本由上到下的順序排
  el.style.position = 'static'; el.style.top = ''; el.style.left = '';
  const after = [...d.children].find((b) => b.dataset.ord != null && +b.dataset.ord > +el.dataset.ord); d.insertBefore(el, after || null); d.draw();
}
// 12-17 使用者「做三段」：人物簡化（js/avatar-real.js setRealLod）只在測試站有切換鍵「簡化 關／遠處／全部」（存在這台裝置，網址 ?lod=0／1／2 也可以），
//   放在「特效」鍵下面。只影響手機／平板畫面（電腦不下載減面工具）
//   12-17 使用者用「全部」打 AI 局：「fps 有穩定在 37~45 左右、偶爾可以到 55」「這版檢查了沒問題的話可以先上」→ 正式站手機、平板預設「全部」；測試站預設也改「全部」
(function lodToggleInit() {
  let test = false, v = 3;   // 12-24 使用者選「先上測試站」：預設第四段「更少」；12-25 他說可以 → 正式站也是
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('lod') ?? localStorage.getItem('vbLod4'); if (/^[0-3]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!(PHONE_VIEW || BIG_TOUCH)) return;
  if (!test) { setRealLod(3); return; }   // 12-25 使用者說可以上正式站
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  setRealLod(v);
  const make = () => {
    const el = document.createElement('button'); el.type = 'button';
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 76px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '簡化 ' + ['關', '遠處', '全部', '更少'][realLodMode()]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setRealLod((realLodMode() + 1) % 4); try { localStorage.setItem('vbLod4', String(realLodMode())); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); testDock(el);   /* 12-18 收進「測試」那一顆（02-render-setup.js testDock） */
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 2026-12-10 使用者：「畫質不要自動調低，這是有人反應的」、「但是手機版沒辦法，一定要調低不然會發燙」→ 電腦版不再因為卡自動降（照玩家設定），手機版照舊會降
function watchPerf(dt) {
  syncGameFast();
  if (!PHONE_VIEW) return;
  if (document.hidden || dt <= 0) return;
  dt = Math.min(dt, 0.25);   /* 切分頁回來、斷點這種超長的一格不要整個算進去 */
  if (gameFast) {
    if (perf.want && !liteBusy()) { const w = perf.want; perf.want = null; perf.n = 0; perf.sum = 0; perf.hitch = 0; perf.other = null; w.go(); return; }   /* 死球了：換 */
    if (typeof phoneCalm === 'function' && phoneCalm()) return;   /* 暫停、結算、選單本來就每秒 30 張，不算進「變慢」 */
    if (dt > 0.05 && VM.on && VM.phase !== 'rally') return;   /* 12-23 死球、等發球改回 60 張後要算進流暢度；但遊戲會趁這時載重播角色（rpPoolWarm），偶爾頓一格不是手機變慢，不能因此降畫質 */
    /* 最低那一階也要繼續看：沒用就退回、順了就升回（12-17 以前到最低就不看了） */
    if (performance.now() < (perf.skipUntil || 0)) return;
    /* 27-01-01 來回和死球、等發球分開數：等發球比較輕，混著比會「等發球很順→升回清楚→來回又卡」一球順一球卡輪流。
       升回清楚只看來回順不順；降了有沒有用，要跟決定降的時候同一種時段比 */
    const rally = !VM.on || VM.phase === 'rally';
    if (rally !== perf.rally) { const k = perf.other || {}; perf.other = { n: perf.n, sum: perf.sum, hitch: perf.hitch }; perf.n = k.n || 0; perf.sum = k.sum || 0; perf.hitch = k.hitch || 0; perf.rally = rally; }
    if (perf.up && !rally || perf.try && perf.try.rally !== rally) return;
    perf.n++; perf.sum += dt; if (dt > 0.05) perf.hitch = (perf.hitch || 0) + 1;
    /* 12-16 錯誤紀錄：4 GB 手機開局每秒 4～13 格，以前要數滿 90 格（約 15 秒）才判斷一次，前 45 秒都沒降 → 90 格或滿 2 秒（至少 12 格）就判斷 */
    if (perf.n >= 90 || perf.sum >= 2 && perf.n >= 12) {
      const avg = perf.sum / perf.n, hitch = perf.hitch || 0; perf.n = 0; perf.sum = 0; perf.hitch = 0;
      /* 12-17 使用者「流暢又不要太模糊」：正式站卡到最低畫質的 iPhone 剛好都是每秒 30 張＝多半是手機自己鎖 30（低電量模式、太燙），降解析度沒用、只會變糊 →
           降了一階之後，下一段還是一樣慢（快不到 1 成）就退回原本的畫質，而且先不再降；之後明顯更慢（多 25%）才再試 */
      const now = performance.now(), SLOW = 0.019, FAST = 0.0175, smooth = avg < FAST && hitch < 3, w = perf.want;
      if (w) { if (w.kind === 'down' && smooth || w.kind === 'up' && !smooth) perf.want = null; else liteDo(w.kind, avg, w.go); return; }   /* 已經決定要換、在等死球：不再決定別的 */
      if (perf.up) {   // 剛升回清楚一階：下一段又變慢 → 退回，而且等久一點才再試升（20 秒起、每次加倍、最多 2 分鐘）
        const U = perf.up; perf.up = null;
        if (avg > SLOW || hitch >= 6) { perf.upWait = Math.min(120000, (perf.upWait || 10000) * 2); perf.good = 0; liteDo('undo', avg, () => { const t = performance.now(); gameLite = U.from; perf.upAt = t + perf.upWait; applyGameLite(); perf.skipUntil = t + 1000; }); return; }
        perf.upWait = 0;
      }
      if (perf.try) {
        const T = perf.try; perf.try = null;
        if (T.why === 'avg' && avg > T.avg * 0.95) {   /* 12-17 快不到 5% 才退回（以前 10%：每階只少一點像素，常常被退回、降不下去） */ perf.stuck = T.avg; liteDo('undo', avg, () => { gameLite = T.from; if (gameLite < 1) hallSlow(false); perf.undo = (perf.undo || 0) + 1; applyGameLite(); perf.skipUntil = performance.now() + 1000; }); return; }
      }
      if (gameLite > 0 && smooth) {   // 很順：來回中連續 3 段（約 4.5 秒）都順就升回一階
        if (!rally) return;
        perf.good = (perf.good || 0) + 1;
        if (perf.good >= 3 && now >= (perf.upAt || 0)) { perf.good = 0; perf.stuck = 0; liteDo('up', avg, () => { perf.up = { from: gameLite }; gameLite--; applyGameLite(); perf.skipUntil = performance.now() + 1000; }); }
        return;
      }
      perf.good = 0;
      if (gameLite >= LITE_MAX()) return;   /* 12-17 修正：最低一階看完（沒退回）就停在這裡；以前少了這行會降到第 4 階 → 解析度變 NaN、整個畫面全黑（測試站 5144d9b3 錄影） */
      if (perf.stuck && avg <= perf.stuck * 1.25 && hitch < 6) return;
      if (avg > SLOW || hitch >= 6) {
        liteDo('down', avg, () => {
        perf.try = { from: gameLite, avg, rally, why: avg > SLOW ? 'avg' : 'hitch' };
        perf.stuck = 0; gameLite++; if (gameLite === 1 && renderer.getPixelRatio() <= 1) gameLite = 2;   /* 本來就 1 倍：直接到陰影那一階 */
        if (avg > 0.066 && gameLite < LITE_MAX()) gameLite++;   /* 12-16 每秒不到 15 格：一次降兩階 */
        gameLite = Math.min(gameLite, LITE_MAX());
        applyGameLite(); perf.skipUntil = performance.now() + 1000;   /* 換完解析度、陰影圖的那 1 秒不算（以前 60 格） */
        if (!perf.told) { perf.told = true; toast('畫面有點卡，比賽中先降低畫質', 2400); }
        });
      }
    }
    return;
  }
  dt = Math.min(dt, 0.05);   /* 比賽外照舊（會存進設定、整個改省電，保守一點） */
  if (quality !== 'high') return;
  perf.n++; perf.sum += dt;
  if (perf.n >= 90) { const avg = perf.sum / perf.n; perf.n = 0; perf.sum = 0; if (avg > 0.045) { quality = 'low'; applyQuality(false); VBSettings.update({ quality }); toast('畫面有點卡，已自動切到省電畫質（可在設定切回來）'); } }
}

/* 27-01-01 打到一半換清晰度會頓一下（整張畫布重新配置）：升、降、退回都先記著（perf.want），等死球才真的換。沒有比賽、練習照舊馬上換。
     真的很卡（平均一格超過 36 毫秒；手機自己鎖 30 張是 33.3，不算）要降的才馬上換，不然要卡到這球打完。等的時候變順了就不用降、變慢了就不升 */
function liteBusy() { return VM.on && (VM.phase === 'rally' || (VM.phase === 'serve' && performance.now() >= (VM.whT || 0))); }   // 吹哨以後隨時會發球，也算打球中
function liteDo(kind, avg, go) { if (!liteBusy() || (kind === 'down' && avg > 0.036)) { perf.want = null; perf.other = null; go(); } else perf.want = { kind, go }; }

const buildingGroup = new THREE.Group();
const zonesGroup = new THREE.Group();
const itemsGroup = new THREE.Group();
scene.add(buildingGroup, zonesGroup, itemsGroup);
// 12-25 省計算：比賽地圖（體育館、沙灘…）把練球室的牆、天花板整組藏起來，畫每張畫面時還是約 700 個零件從頭重算位置 → 藏著時隔 30 張才算一次；
//   看得到就照舊每張算，直接叫 buildingGroup.updateMatrixWorld() 也照樣算
let sceneDraw = false;   // 正在為了畫圖重算整個場景的位置
{
  const su = scene.updateMatrixWorld; scene.updateMatrixWorld = function (f) { sceneDraw = true; try { su.call(this, f); } finally { sceneDraw = false; } };
  for (const g of [buildingGroup, zonesGroup]) { let n = 0; const gu = g.updateMatrixWorld; g.updateMatrixWorld = function (f) { if (this.visible || !sceneDraw || n++ % 30 === 0) gu.call(this, f); }; }
  // 27-01-01 道具也一樣：比賽地圖上約 290 個零件是藏著的。這一組自己看得到、裡面一件一件藏，所以一件一件看；其餘照 three.js 原本的步驟
  let k = 0; const iu = itemsGroup.updateMatrixWorld; itemsGroup.updateMatrixWorld = function (f) {
    if (!sceneDraw || k++ % 30 === 0) return iu.call(this, f);
    if (this.matrixAutoUpdate) this.updateMatrix(); if (this.matrixWorldNeedsUpdate || f) { this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); this.matrixWorldNeedsUpdate = false; f = true; }
    for (const c of this.children) if (c.visible && (c.matrixWorldAutoUpdate || f)) c.updateMatrixWorld(f);
  };
}
let walls = [], cols = [];
let roof = null;
let ceilingGroup = null;     // 屋架與天花，只在室內看得到
let colliders = [];          // 導覽用的牆線段 [x1,z1,x2,z2]
const itemObjs = new Map(); // id -> Group
const spinners = [];

function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#cccccc'; }
function applyTheme() { /* 圖紙風格只有亮色一種 */ }

// ---------------------------------------------------------------- materials: 寫實材質＋墨線輪廓
const matCache = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.3, ...(extra || {}) }));
  return matCache.get(key);
}
// 墨線：在裁切空間把線往鏡頭拉一點點，避免和所在的面搶深度（不用 polygonOffset 推面，斜面會露出虛線）
const inkMat = new THREE.LineBasicMaterial({ color: 0x23211e, transparent: true, opacity: 0.62 });
inkMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.z -= 0.0006 * gl_Position.w;'); };
const inkSoft = inkMat.clone(); inkSoft.opacity = 0.3; inkSoft.onBeforeCompile = inkMat.onBeforeCompile;
const edgeCache = new WeakMap();
function inkify(root, soft) {
  const add = [];
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noInk || o.userData.inked) return;
    const m = o.material; if (!m || (m.transparent && m.opacity < 0.5) || m.isMeshBasicMaterial) return;
    o.castShadow = !o.userData.noShadow; o.receiveShadow = true;
    if (!m.userData.envSet) { m.envMapIntensity = m.userData.env ?? 0.3; m.userData.envSet = true; }
    let eg = edgeCache.get(o.geometry);
    if (!eg) { eg = new THREE.EdgesGeometry(o.geometry, 32); edgeCache.set(o.geometry, eg); }
    const ls = new THREE.LineSegments(eg, soft || o.userData.softInk ? inkSoft : inkMat);
    ls.userData.ink = true; ls.raycast = () => {};
    add.push([o, ls]); o.userData.inked = true;
  });
  for (const [o, ls] of add) o.add(ls);
}
function canvasTex(w, h, draw, rep) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (rep) t.repeat.set(rep, rep);
  return t;
}
function rnd32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Poly Haven（CC0）真實貼圖，放在 img/tex/。UV 一律是公尺，所以 repeat = 1 / 貼圖代表的邊長，區域多大紋理密度都一樣
const texLoader = new THREE.TextureLoader();
const phCache = new Map();
function phTex(id, kind, rx, ry = rx) {
  const key = `${id}|${kind}|${rx}|${ry}`;
  if (phCache.has(key)) return phCache.get(key);
  const t = texLoader.load(`assets/img/tex/${id}_${kind}.jpg`, () => window.wakeRender && window.wakeRender(600));
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
  phCache.set(key, t); return t;
}
function phMat(id, sizeM, o = {}) {
  const r = 1 / sizeM, ns = o.ns ?? 0.8;
  const m = new THREE.MeshStandardMaterial({ map: o.noDiff ? null : phTex(id, 'diff', r), normalMap: phTex(id, 'nor', r), normalScale: new THREE.Vector2(ns, ns), roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, color: o.color ?? '#ffffff' });
  m.envMapIntensity = o.env ?? 0.3; m.userData.env = m.envMapIntensity;
  return m;
}
const FLOOR_MATS = {
  terrazzo: phMat('terrazzo_tiles', 2.0, { rough: 0.35, env: 0.25 }),
  wood: phMat('laminate_floor_02', 1.7, { rough: 0.5, env: 0.18 }),
  tile: phMat('long_white_tiles', 1.27, { rough: 0.3, env: 0.3 }),
  epoxy: phMat('smooth_concrete_floor', 2, { rough: 0.4, color: '#CFCBC3' }),
  mat: phMat('rubber_tiles', 2, { rough: 0.9, env: 0.2 }),
  concrete: phMat('smooth_concrete_floor', 2, { rough: 0.6 }),
  hall: phMat('smooth_concrete_floor', 2, { rough: 0.55, color: '#E6E3DD', env: 0.2 }),
  deck: phMat('oak_wood_planks', 0.6, { rough: 0.7, color: '#B07A4A', env: 0.15 }),
  vinyl: phMat('laminate_floor_02', 1.7, { rough: 0.5, color: '#C9CDD0', env: 0.15 }),
  pvc: phMat('smooth_concrete_floor', 2, { rough: 0.45, color: '#D3D7DC', env: 0.2, ns: 0.3 }),
  tiles: phMat('rubber_tiles', 0.61, { rough: 0.6, color: '#3F6FB4', env: 0.15, noDiff: true }),  // 拼裝地墊是彩色塑膠，只借貼圖的凹凸
  hardwood: phMat('laminate_floor_02', 1.7, { rough: 0.35, color: '#F3D9B0', env: 0.25 }),
};
const woodMat = phMat('oak_wood_planks', 1.2, { rough: 0.5, ns: 0.5 });
const leatherCache = new Map();
// 皮革：不指定顏色就是原本的焦糖色皮革；指定顏色（深藍防護套、座墊）只用皮革的法線，顏色用指定的，避免棕色×深藍變成黑色
function leatherMat(color) {
  const k = color || 'natural';
  if (!leatherCache.has(k)) {
    const m = color ? new THREE.MeshStandardMaterial({ color, roughness: 0.6, normalMap: phTex('fabric_leather_02', 'nor', 2), normalScale: new THREE.Vector2(0.5, 0.5) }) : phMat('fabric_leather_02', 0.5, { rough: 0.5, ns: 0.6, env: 0.25 });
    m.envMapIntensity = m.userData.env = color ? 0.25 : 0.25; leatherCache.set(k, m);
  }
  return leatherCache.get(k);
}
const glassMat = new THREE.MeshStandardMaterial({ color: '#D7E6EA', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
const frostMat = new THREE.MeshStandardMaterial({ color: '#E4E9EA', roughness: 0.55, metalness: 0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
const frameMat = new THREE.MeshStandardMaterial({ color: '#22304A', roughness: 0.5, metalness: 0.35 });
const prefabMat = new THREE.MeshStandardMaterial({ color: '#E8E4DA', roughness: 0.6 });
const prefabTrim = new THREE.MeshStandardMaterial({ color: '#8E9399', roughness: 0.5, metalness: 0.3 });
// 牆：Poly Haven 的灰泥顏色圖偏灰、有污漬，只拿它的法線做粉刷面的細微起伏，顏色用乾淨的米白漆
// 波浪鋼板：每 25 cm 一道起伏的法線貼圖（程式畫的），顏色淺灰白
const ribNormal = (() => {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const c = cv.getContext('2d');
  for (let x = 0; x < 64; x++) { const sl = Math.cos((x / 64) * Math.PI * 2) * 0.85; const r = Math.round((sl * 0.5 + 0.5) * 255); c.fillStyle = `rgb(${r},128,${Math.round(Math.sqrt(Math.max(0, 1 - sl * sl)) * 127 + 128)})`; c.fillRect(x, 0, 1, 4); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 0.25, 1); return t;
})();
// 鐵皮浪板：梯形浪（每 20 cm 一道）＋淡淡的板片接縫與髒污，貼圖以公尺計
function sheetTextures(horizontal) {
  const S = 256, cv = document.createElement('canvas'), nv = document.createElement('canvas'); cv.width = nv.width = S; cv.height = nv.height = S;
  const c = cv.getContext('2d'), n = nv.getContext('2d'), img = c.createImageData(S, S), nim = n.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const t = ((horizontal ? y : x) / S) * 5 % 1;          // 一公尺五道浪
    // 梯形：平頂 35%、斜邊 15%、平底 35%、斜邊 15%
    let slope = 0, h = 0;
    if (t < 0.35) h = 1; else if (t < 0.5) { slope = -1; h = 1 - (t - 0.35) / 0.15; } else if (t < 0.85) h = 0; else { slope = 1; h = (t - 0.85) / 0.15; }
    const i = (y * S + x) * 4, streak = 6 * Math.sin(((horizontal ? x : y) / S) * 6.283 * 3 + y * 0.01);
    const v = 196 + h * 26 + streak + (slope ? -18 : 0);
    img.data[i] = v; img.data[i + 1] = v + 3; img.data[i + 2] = v + 7; img.data[i + 3] = 255;
    const sx = horizontal ? 0 : slope * 0.75, sy = horizontal ? slope * 0.75 : 0, sz = Math.sqrt(Math.max(0, 1 - sx * sx - sy * sy));
    nim.data[i] = (sx * 0.5 + 0.5) * 255; nim.data[i + 1] = (-sy * 0.5 + 0.5) * 255; nim.data[i + 2] = sz * 127 + 128; nim.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0); n.putImageData(nim, 0, 0);
  const map = new THREE.CanvasTexture(cv), nor = new THREE.CanvasTexture(nv);
  for (const t of [map, nor]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, nor };
}
const SHEET_H = sheetTextures(true), SHEET_V = sheetTextures(false);
const sheetWallMat = new THREE.MeshStandardMaterial({ color: '#E3E6E9', map: SHEET_H.map, normalMap: SHEET_H.nor, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.42, metalness: 0.45 });
sheetWallMat.envMapIntensity = sheetWallMat.userData.env = 0.4;
const roofSheetMat = new THREE.MeshStandardMaterial({ color: '#DADDE0', map: SHEET_V.map, normalMap: SHEET_V.nor, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide });
roofSheetMat.envMapIntensity = roofSheetMat.userData.env = 0.3;
const isMetal = () => state.building.wall !== 'plaster';
const metalWallMat = new THREE.MeshStandardMaterial({ color: '#DADDDF', roughness: 0.45, metalness: 0.35, normalMap: ribNormal, normalScale: new THREE.Vector2(0.9, 0.9) });
metalWallMat.envMapIntensity = metalWallMat.userData.env = 0.35;
const plasterMat = new THREE.MeshStandardMaterial({ color: '#EFEBE4', roughness: 0.92, normalMap: phTex('white_plaster_02', 'nor', 1), normalScale: new THREE.Vector2(0.35, 0.35) });
plasterMat.userData.env = plasterMat.envMapIntensity = 0.2;
const padMat = leatherMat('#24345A');
const darkSteel = new THREE.MeshStandardMaterial({ color: '#24272C', roughness: 0.45, metalness: 0.6 });
const chrome = new THREE.MeshStandardMaterial({ color: '#C9CCD0', roughness: 0.25, metalness: 0.9 });
const steelMat = new THREE.MeshStandardMaterial({ color: '#3B3F45', roughness: 0.55, metalness: 0.4 });
const deckMat = new THREE.MeshStandardMaterial({ color: '#D9DADB', roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
const ledMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: '#FFF8EA', emissiveIntensity: 2.2, roughness: 0.3 });
const winMat = new THREE.MeshStandardMaterial({ color: '#E9F0F2', emissive: '#EEF3F4', emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1 });

// BoxGeometry 每一面的 UV 換成公尺（面的順序 +x、-x、+y、-y、+z、-z），貼圖不會因為改大小被拉長
function worldUV(geo) {
  const p = geo.parameters, uv = geo.attributes.uv;
  const dims = [[p.depth, p.height], [p.depth, p.height], [p.width, p.depth], [p.width, p.depth], [p.width, p.height], [p.width, p.height]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
  return geo;
}
function box(g, w, h, d, color, x = 0, y = 0, z = 0, extra) {
  const m = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d)), color && color.isMaterial ? color : mat(color, extra));
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}
function cyl(g, rTop, rBot, h, color, x = 0, y = 0, z = 0, extra, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), color && color.isMaterial ? color : mat(color, extra));
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

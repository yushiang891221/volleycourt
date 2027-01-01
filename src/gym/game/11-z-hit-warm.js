// ---------------------------------------------------------------- 第一次碰球要用的東西先跑過一遍
// 12-29 使用者「然後我發現扣球跟發球會頓一下欸」：開打後第一次發球停 0.16～0.2 秒（電腦模擬手機、慢 4 倍），是黃字、光帶、特效、聲音、算球路的程式都第一次跑，擠在同一張畫面。
//   vbWarmFx 做完後，在背景一小件一小件先跑（一件之間隔 60 毫秒，對打中、重播中先等著），載入畫面不等它。
//   都在地板下 50 公尺、500 公尺外做，音量 0；不碰分數、體力、場上的球，也不送連線資料
const HITWARM = { on: false };
// 27-01-01 第一次得分才出現的東西（落地的旗子和白圈、場上的黃字）和第一顆球的影子，載入時沒畫過 → iPhone 每場第一次畫到要重新準備。
//   同一種畫法的小分身先在地板下 50 公尺畫幾格；換比賽地圖（有霧）畫法不同，所以每次 vbWarmFx 都做，不看 HITWARM.on
function vbScoreWarm() {
  const geo = new THREE.PlaneGeometry(0.1, 0.1), B = (o) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), c = document.createElement('canvas'); c.width = c.height = 4;
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;   // 跟旗子一樣
  const L = [B({ color: '#000000', opacity: 0.35, ...FLOOR_PO }), B({ side: THREE.DoubleSide, ...FLOOR_PO }), B({ map, side: THREE.DoubleSide }), vbPopSprite('', 0.1), new THREE.Mesh(geo, mat('#D9DEE6', { metalness: 0.6, roughness: 0.35 })) /* 旗桿 */], g = new THREE.Group();
  for (const m of L) { m.raycast = () => {}; g.add(m); } WARM.keep.push(...L);
  // 場上先空著、開打才有內容的整批物件（稻田的倒影、水花）：各畫一個很小的分身，模型和材質是本尊的，不丟
  const at = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).setPosition(0, -50, 0), I = []; scene.traverse((o) => { if (o.isInstancedMesh && o.count === 0) I.push(o); });
  const J = I.map((o) => { const m = new THREE.InstancedMesh(o.geometry, o.material, 1); m.setMatrixAt(0, at); m.frustumCulled = false; m.renderOrder = o.renderOrder; m.receiveShadow = o.receiveShadow; m.raycast = () => {}; scene.add(m); return m; });
  if (J.length) setTimeout(() => { for (const m of J) { scene.remove(m); m.dispose(); } }, 3000);
  return realPrep(g).then(() => vbWarmDraw(L)).catch((e) => console.warn('[預先準備] 得分', e));
}
function vbHitWarm() {
  try { vbScoreWarm(); } catch (e) { console.warn('[預先準備] 得分', e); }
  if (HITWARM.on) return; HITWARM.on = true;
  const at = new THREE.Vector3(500, -50, 500), v = new THREE.Vector3(14, 3, 0), m = new THREE.Object3D(), b = { m, v, rest: 0, fake: true }; m.position.copy(at);
  let snd = 0;
  const jobs = [
    () => vbPopWarm(),
    () => { const p = new THREE.Vector3(-9, 3.2, 0); for (let i = 0; i < 3; i++) { const C = vbChargeOf(0.8), J = jumpServePower({ toss: 0.8, y: 3.2, q: 0.9, C }); jumpServeVel(p, 6, 0, J, null, 0); serveVel(p, 6, 0, 13, 9.8, null, 0); vbShotVel(p, 6, 0, 22); } },
    () => { vbTrailStart(b, 0.9, 'serve'); vbTrailStart(b, 0.9, 'spike'); },
    () => { moveFxHit('serve', 0.95, at, v, b); moveFxHit('spike', 0.95, at, v, b); b.smash = null; },
    () => { vbScreenFlash(0); if (MFX.on && MFX.lv === 2 && !reduceMotion) smashLines(0, false, 0); },   // 亮度 0：只是先做好那兩層
    () => {   // 錄音還沒載好就晚點再來（最多等 20 秒）；音量 0，聽不到
      if (!SFX.on || !SFX.ctx) return false; if (!SFX.rec) return ++snd < 40;
      const s = SMASH.snd; SMASH.snd = 0; try { for (const k of ['serve', 'spike']) sfxPlay(SFX.ctx, k, 0.8, 0, 0); } finally { SMASH.snd = s; } return false;
    },
  ];
  const next = () => {
    if (!jobs.length) return;
    if (!walk.on || RP.on || (VM.on && VM.phase === 'rally')) { setTimeout(next, 300); return; }
    const jt = performance.now(); let again = false; try { again = jobs[0]() === true; } catch (e) { console.warn('[預先準備] 第一次碰球', e); }
    globalThis.vbPerfJob?.('碰球先備' + jobs.length, performance.now() - jt); if (!again) jobs.shift(); setTimeout(next, again ? 500 : 60);
  };
  setTimeout(next, 60);
}

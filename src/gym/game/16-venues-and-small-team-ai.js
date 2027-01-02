// WEB-003B: small teams share the existing indoor scoring and ball/AI actions.
// The six-player and beach paths never enter these adapters.
function vmSmallCount() { const n = VM.six && VM.team?.[0]?.length; return n === 1 || n === 3 || n === 4 || n === 5 ? n : 0; }
// 按當輪位置決定舉球，不按距離或真人／AI 身分搶走第二球。
function vmPositionSetters(team) {
  const rot = VM.rot[team], n = vmSmallCount();
  if (!n) return [rot[2],rot[1],rot[3],rot[5],rot[0],rot[4]].filter(Boolean);
  const zones = CourtFormations.get(n);
  return rot.map((id,k)=>({id,k,z:zones[k]})).sort((a,b)=>Number(b.z.front)-Number(a.z.front) || a.z.L-b.z.L || a.k-b.k).map(q=>q.id);
}
function vm6SyncRotationRoles() {
  if (!VM.six || VM.tactics !== 'rotation' || VM.team?.[0]?.length !== 6) return;
  const roles=['MB','OPP','S','OH','MB','OH'];
  for (const rot of VM.rot) rot.forEach((id,k)=>{
    VM.role[id]=roles[k];const a=VM.ai.get(id);
    if(a){a.name=VM.names[id]=`AI・${k+1}號位`;if(a.tag?.element)setTagText(a.tag.element,a.name);}
  });
  mrecRoles();
}
function vmSmallLabel(id) { const k = vm6Idx(id); return k < 0 ? '觀眾' : `${k+1} 號位 · ${CourtFormations.get(vmSmallCount())[k].name}`; }
function vmSmallOverlap() {
  const t = 1-VM.srvTeam, sd = vmSide(t);
  const positions = VM.rot[t].map(id=>{const q=vmPos(id);return q?{d:q.x*sd,L:q.z/sd}:null;});
  const fault = CourtFormations.overlap(vmSmallCount(),positions);
  return fault ? {team:t,why:`位置錯誤（${fault.axis==='d'?'前後':'左右'}越位：${fault.low+1} 與 ${fault.high+1} 號位）`} : null;
}
function vmSmallPossession(...a) { return aiEngine().vmSmallPossession(...a); }   /* B3：AI 在 engine/ai.js */
// 保留舉球員跑位線和攻擊手整段助跑線；掩護者的目標與實際移動都要避開。
function vmBlockLane(...a) { return aiEngine().vmBlockLane(...a); }   /* B3：AI 在 engine/ai.js */
function vmSmallBlockers(...a) { return aiEngine().vmSmallBlockers(...a); }   /* B3：AI 在 engine/ai.js */
function vmAttackLane(...a) { return aiEngine().vmAttackLane(...a); }   /* B3：AI 在 engine/ai.js */
function vmLaneProject(...a) { return aiEngine().vmLaneProject(...a); }   /* B3：AI 在 engine/ai.js */
function vmLaneClearPoint(...a) { return aiEngine().vmLaneClearPoint(...a); }   /* B3：AI 在 engine/ai.js */
function vmLanePathHits(...a) { return aiEngine().vmLanePathHits(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiYieldRoute(...a) { return aiEngine().vmAiYieldRoute(...a); }   /* B3：AI 在 engine/ai.js */
function vmAiSetAttack(...a) { return aiEngine().vmAiSetAttack(...a); }   /* B3：AI 在 engine/ai.js */
function vmSmallChooseSet(...a) { return aiEngine().vmSmallChooseSet(...a); }   /* B3：AI 在 engine/ai.js */
function vmSoloBrain(...a) { return aiEngine().vmSoloBrain(...a); }   /* B3：AI 在 engine/ai.js */

const SITE_ID = 'bs-shenjing';
window.__siteId = SITE_ID;
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
if (SITE_ID && location.search) {
  const requestedMode = new URLSearchParams(location.search).get('mode');
  VM_OPT.mode = requestedMode === '6v6' ? '6' : '2';
  const rankedEntry = new URLSearchParams(location.search).get('ranked') === '1';
  entryProgress(0, rankedEntry ? '載入配對名單' : '載入遊戲程式');
  generateFromSite(SITE_ID).then(async () => {
    if (CREATOR_SHOT) { await prepareCreatorShot(); return; }
    let placement = Promise.resolve();
    if (rankedEntry) placement = new Promise((resolve, reject) => {
      if (window.__rankedPlacementReady) { resolve(); return; }
      const done = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => { removeEventListener('vb-ranked-placement-ready', done); const e = new Error('配對球員沒有完成進場，請回大廳重新配對'); try { e.diag = window.rankedDiag?.(); } catch (_) { /* 診斷壞了照樣失敗 */ } reject(e); }, 75000);   /* 12-15 錯誤紀錄：失敗都在 48～52 秒＝負責開場的人自己載入＋最多等慢的隊友 30 秒，加起來會超過以前的 45 秒（比賽快開了，早到的人先被判失敗）→ 放寬到 75 秒 */
      addEventListener('vb-ranked-placement-ready', done, { once: true });
    });
    entryProgress(75, '準備 3D 球館'); setMode('walk');
    await new Promise(requestAnimationFrame); drawFrame(true);
    if (rankedEntry) {
      entryProgress(90, '等待隊伍進場'); await placement;
      await new Promise(requestAnimationFrame); drawFrame(true);
      window.entryRankedReady?.();
    } else {
      const guestIn = GUEST_SEAT ? await guestRoomJoin() : false;   // 12-24 訪客之間配對：等另一位訪客進場、伺服器開賽；進不去就跟電腦打
      if (!guestIn && (TRIAL || VS_AI)) await vbWarmGate(soloSeats(), 12000, (k) => entryProgress(80 + Math.round(15 * k), '等待隊伍進場')).catch((e) => console.warn('[預先準備] 進場', e));   // 12-27 人都看得到了才收載入畫面
      entryProgress(100, '準備完成'); await new Promise(requestAnimationFrame);
      await window.entryRankedReady?.();
      if (guestIn) guestRoomBegin(); else if (TRIAL) trialStart(); else if (VS_AI) vsAiStart(); else if (CAST_DEMO) castDemo();   /* 12-25 自動導播示範：電腦對電腦、自己看（07-z-cup-z-cast.js） */
    }
  }).catch((e) => { console.error(e); entryFail(e?.message, e?.diag); });
}

// 開發用空館照片。沿用遊戲的場館來源、材質與最高畫質後製。
async function prepareCreatorShot() {
  const court = state.items.find(it => CAT[it.type].court === 'vb');
  if (!court) throw new Error('球館沒有排球場，無法拍攝角色背景');
  controls.enabled = false;
  showLabels = false; applyLabelVisibility();
  scene.traverse(o => { if (o.isCSS2DObject || o.userData.isTag) o.visible = false; });
  VIS.structure = true; applyStructure();
  walls.forEach(wall => { wall.visible = true; });
  if (roof) roof.visible = true;
  for (const roof of zoneRoofs) roof.visible = true;
  const [x, z] = toWorldOf(court, -6, 6.7);
  const [tx, tz] = toWorldOf(court, -1, 0);
  camera.position.set(x, 1.1, z);
  // 與 creator 全身鏡頭相同的俯角，站位在鏡頭前方 4.2 公尺。
  camera.lookAt(tx, 1.1 - Math.hypot(tx - x, tz - z) * 0.25 / 4.2, tz);
  camera.fov = 32; camera.near = 0.05;
  quality = 'high'; applyQuality(false);
  renderer.setPixelRatio(1); resize();
  const style = document.createElement('style');
  style.textContent = 'body{visibility:hidden!important}#canvas-host{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}#canvas-host canvas{visibility:visible!important}';
  document.head.appendChild(style);
  await new Promise(requestAnimationFrame);
  resize();
  await renderer.compileAsync(scene, camera);
  renderScene();
  window.__creatorShot = { ready: true, court: court.id, position: camera.position.toArray(), target: [tx, tz] };
}


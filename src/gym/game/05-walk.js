// ---------------------------------------------------------------- free walk: WASD / arrows + drag to look, joystick on phones, click the floor to walk there
const walk = { on: false, x: 0, z: 0, yaw: 0, pitch: -0.04, keys: new Set(), target: null, joy: { x: 0, y: 0 }, zoneKey: '', lastZ: 0, saved: null, look: null, off: new Set(), sit: null, hold: null, focus: null, lastF: 0, score: [0, 0], sets: [0, 0], drinks: 0, dark: false, open: new Set(), bags: new Map(), spike: null, paused: false, clickT: 0 };
const EYE = 1.62, RADIUS = 0.32;
const targetMark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 32), new THREE.MeshBasicMaterial({ color: 0xc4552a, transparent: true, opacity: 0.9, depthWrite: false, ...FLOOR_PO }));
targetMark.rotation.x = -Math.PI / 2; targetMark.visible = false; scene.add(targetMark);
// 手機進導覽：整個畫面給 3D（瀏覽器支援的話也進系統全螢幕），右上角只留「⋯」和「✕」
const isPhone = () => matchMedia('(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 520px)').matches;
function phoneFull(on, force) {
  const de = document.documentElement;
  if (on && !isPhone() && !force) return;
  de.classList.toggle('phone-walk', on); if ($('w-full')) { $('w-full').textContent = on ? '離開全螢幕' : '全螢幕'; setPressed($('w-full'), on); } $('stage').scrollLeft = 0; $('stage').scrollTop = 0;

  try {
    if (on && de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(() => {}); }).catch(() => {});
    if (!on) { if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  } catch (e) { /* 不支援（例如 iPhone Safari）就只用版面全螢幕 */ }
  window.wakeRender && window.wakeRender(600);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock(); });
function openPersonalSettings() { VBSettings.open(); }
$('w-settings').addEventListener('click', openPersonalSettings);
$('w-host').addEventListener('click', () => { if (isRoomHost()) { unlockMouse(); $('room-panel').hidden = !$('room-panel').hidden; walk.keys.clear(); } });
$('room-close').addEventListener('click', () => { $('room-panel').hidden = true; });
/* 12-16 統一球速 70%：拿掉房主選球速 */
/* 12-17 使用者「打一打去把 FPS 顯示關掉，方向鍵就不見了」「之前也有人回報方向鍵不見」：
   以前設定、得分精華、精華播放器各自「記下開之前暫不暫停、關掉時還原」，兩個交錯就互蓋：
   精華播放中打開設定（記成暫停）→ 精華播完放開 → 關設定又還原成「暫停」→ 之後一直暫停，左邊搖桿按不出來、人不能動。
   → 改成每次放開時重新看「現在還有沒有要暫停的理由」（設定開著、看重播／精華、彈出視窗），不再還原舊值；
     另外主迴圈每格檢查：暫停中卻沒有任何理由超過 1.5 秒就自動放開（以後新加的暫停要加進 walkPauseWant） */
function walkPauseWant() {
  return !!((typeof VBSettings !== 'undefined' && VBSettings.isOpen) || (typeof RP !== 'undefined' && (RP.on || RP.hl)) || ($('pmodal') && !$('pmodal').hidden) || (typeof RH !== 'undefined' && RH.on) || (typeof CLS !== 'undefined' && CLS.on));   /* 12-23 排球小教室（13-z-classroom.js）； 12-18 結算圍圈擊掌（07-z-result-hi5.js） */
}
function walkPauseHeal(now) {
  if (!walk.paused || walkPauseWant()) { walkPauseHeal.t = 0; return; }
  if (!walkPauseHeal.t) { walkPauseHeal.t = now; return; }
  if (now - walkPauseHeal.t < 1500) return;
  walkPauseHeal.t = 0; walk.paused = false; updateLockHint();
  try { globalThis.errReport?.note('game', '暫停卡住自動放開', { on: walk.on ? 1 : 0 }); } catch (e) { /* ignore */ }
}
addEventListener('vb-settings-open', () => { walk.paused = true; walk.keys.clear(); walk.target = null; vbManualSetCancel(); setMenuClose(false); emoMenuClose(false); unlockMouse(); });
addEventListener('vb-settings-close', () => { walk.paused = walkPauseWant(); updateLockHint(); });
addEventListener('vb-settings-change', () => { applyPersonalSettings(); });
function applyNameTags() {
  document.body.classList.toggle('hide-nametags', !VBSettings.values.nameTags);
}
applyNameTags();
function applyPersonalSettings() {
  applyNameTags();
  const p = VBSettings.values;
  if (quality !== p.quality) { quality = p.quality; perf.n = 0; perf.sum = 0; applyQuality(false); }
  VB.assistM = PHONE_VIEW || p.assistPc ? 5 : 0; SFX.on = !p.mute;   /* 12-24 使用者「接球輔助就統一一個不要讓玩家選」「都五公尺」「電腦預設關」：手機一律 5 公尺、電腦設定裡一個開關（assistPc，預設關）。VB.assist（碰球範圍放寬、助跑修正、舉球帶位）一律開著，不再跟著這個關 */
  if (SFX.bus) SFX.bus.out.gain.value = sfxOutGain();
  if (walk.on) { camera.fov = walkFov(); camera.updateProjectionMatrix(); }
  if (applyPersonalSettings.third !== p.third) { TP.manual = null; applyPersonalSettings.third = p.third; }
  if (NET.on && p.nickname && NET.name !== p.nickname) { NET.name = p.nickname; NET.forceSt = true; renderMpList(); }
  $('walk-ui').classList.toggle('settings-no-cues', !p.cues);
  const keys = JSON.stringify(p.keys); if (applyPersonalSettings.keys !== keys) { walk.keys.clear(); applyPersonalSettings.keys = keys; }
  for (const el of document.querySelectorAll('kbd[data-key]')) el.textContent = VBSettings.keyName(p.keys[el.dataset.key]);
  for (const el of document.querySelectorAll('#walk-ui [data-atk]')) el.hidden = !p.keys.atk;   // 自己設的攻擊鍵：有設才寫在「左鍵」前面
  window.wakeRender && window.wakeRender(800);
}
function startWalk() {
  walk.on = true; window.__walk = true;
  select(null); selZoneId = null;
  walk.saved = { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov, near: camera.near, structure: VIS.structure, labels: showLabels };
  controls.enabled = false;
  camera.fov = walkFov(); camera.near = 0.05; camera.updateProjectionMatrix();
  VIS.structure = true; applyStructure();
  showLabels = false; applyLabelVisibility(); for (const o of buildingGroup.children) if (o.isCSS2DObject) o.visible = false;
  zonesGroup.traverse((o) => { if (o.userData.isTag) o.visible = false; });
  const ent = entryInfo();
  walk.x = ent.x - ent.nx * 1.6; walk.z = ent.z - ent.nz * 1.6;
  { const q = new URLSearchParams(location.search);   // 12-30 房間：大家不要都站在門口同一點（疊在一起，鏡頭在別人身體裡，畫面一大片褐色）；房主站中間，其他人沿著牆左右排開，都面向球場、不擋別人
    if (q.get('room') && q.get('host') !== '1') { const k = (1 + Math.floor(Math.random() * 5)) * (Math.random() < 0.5 ? -1 : 1) * 0.9; [walk.x, walk.z] = collide(walk.x - ent.nz * k, walk.z + ent.nx * k); } }
  walk.yaw = Math.atan2(ent.nx, ent.nz); walk.pitch = -0.04; walk.target = null; walk.zoneKey = '';
  walk.keys.clear(); walk.joy = { x: 0, y: 0 }; walk.joyRun = false; walk.autoRun = false; $('joy').classList.remove('run', 'lock'); $('joy-run').textContent = '左半邊按住＝移動';
  $('walk-ui').hidden = false;
  phoneFull(true);
  updateLockHint();
  if (!walk.actWired) {
    walk.actWired = true; $('wk-act').addEventListener('click', () => doInteract());
    $('pclose').addEventListener('click', closeModals);
    $('cv-x').addEventListener('click', closeCamView); $('cv-snap').addEventListener('click', snapCamView);
    $('cv-rec').addEventListener('click', recToggle); $('cv-play').addEventListener('click', openReplay);
    $('rp-play').addEventListener('click', () => { if (RP.t >= RP.A.dur) RP.t = 0; rpSetPlay(!RP.playing); });
    $('rp-time').addEventListener('input', (e) => { RP.t = Number(e.target.value); RP.followJump = true; rpSetPlay(false); });
    for (const b of document.querySelectorAll('[data-rps]')) b.addEventListener('click', () => { RP.speed = Number(b.dataset.rps); for (const q of document.querySelectorAll('[data-rps]')) setPressed(q, q === b); });
    for (const b of document.querySelectorAll('[data-rpv]')) b.addEventListener('click', () => rpView(b.dataset.rpv));
    $('rp-dl').addEventListener('click', rpDownload); $('rp-x').addEventListener('click', closeReplay);
    $('wk-use').addEventListener('click', (e) => { const b = e.target.closest('[data-use],[data-rkopen],[data-npc],[data-vsai]'), c = state.items.find((i) => i.id === $('wk-use').dataset.id); if (!b) return; if (b.dataset.rkopen) { rkOpenMenu(null); return; } if (!c) return; if (b.dataset.vsai != null) { window.__leavingOk = true; VBExit(vsAiUrl()); } else if (b.dataset.npc) { vbNpcToggle(b.dataset.npc === 'off' ? null : b.dataset.npc); renderUseBar(c); } else if (b.dataset.rkopen) rkOpenMenu(c); else setCourtUse(c, b.dataset.use); });
    $('wk-use').addEventListener('pointerdown', (e) => e.stopPropagation());
    $('cv-big').addEventListener('click', () => { const b = $('camview').classList.toggle('big'); $('cv-big').textContent = b ? '縮小' : '放大'; });
  }
  $('joy').hidden = $('vpad').hidden = !matchMedia('(pointer: coarse)').matches;
  const help = $('walk-help'); help.classList.remove('fade'); clearTimeout(walk.helpT); walk.helpT = setTimeout(() => help.classList.add('fade'), 7000);
  $('zcard').classList.add('out');
  updateWalk(0); updateZoneCard(true); drawScore();
  for (const it of state.items) if (['aircon', 'standac', 'packac'].includes(it.type)) addWind(it);
  // 邀請連結帶著房間代碼：進導覽就自動加入
  { const rq = new URLSearchParams(location.search).get('room'); if (rq && !NET.on) netJoin(rq); else renderRoomRules(); }
  applyPersonalSettings();
  tutAutoOpen();
  toast('從主入口進場。走進任何一區，角落會出現那一區的說明');
}
function stopWalk() {
  globalThis.VBTutorial?.stop();
  if (window.__rkOn) rkStop(true);
  vmStop();
  vbStop();
  walk.on = false; window.__walk = false; targetMark.visible = false; unlockMouse(); updateLockHint();
  walk.sit = null; walk.focus = null; walk.off.clear(); setDark(false); closeModals(); closeCamView(); netLeave(true); $('mp').hidden = true;
  if (walk.hold) { camera.remove(walk.hold); walk.hold = null; }
  walk.spike = null; walk.serve = null; reachState = null; closeReplay(); if (REC.on) recToggle(); skill.mode = null; hands.visible = false; $('wk-combo').hidden = true;
  for (const id of [...winds.keys()]) removeWind(id);
  ballsGroup.clear(); balls.length = 0; cans.length = 0; walk.bags.clear(); tweens.length = 0; walk.filling = false;
  for (const d of [...zoneDoors, ...mainDoors]) { d.open = false; } updateDoors(5);
  if (walk.open.size) { walk.open.clear(); renderItems(); }
  $('wk-act').hidden = true;
  $('walk-ui').hidden = true;
  phoneFull(false);
  const s = walk.saved;
  if (s) { camera.position.copy(s.pos); controls.target.copy(s.target); camera.fov = s.fov; camera.near = s.near; camera.updateProjectionMatrix(); VIS.structure = s.structure; showLabels = s.labels; }
  camera.rotation.set(0, 0, 0); camera.up.set(0, 1, 0);
  controls.enabled = true; controls.update();
  applyStructure(); applyLabelVisibility(); for (const o of buildingGroup.children) if (o.isCSS2DObject) o.visible = showLabels;
  zonesGroup.traverse((o) => { if (o.userData.isTag) o.visible = showLabels; });
}
// 不能穿過的東西：排球網、羽球／匹克球網、隔網（線段）；ballOnly＝只給球用（球網不算，球要能從網子上面過）
// 打球時（排球比賽／陪練、羽球／匹克球對戰），跟那面球場重疊、架著別種網子的球場：網子和器材先收起來（線留著），結束就放回去
const STOW = new Set();
function stowActive() {
  if (window.__rkOn && RK.c) return { it: RK.c.it, k: RK.k };
  if (VM.on && VM.c) return { it: VM.c, k: 'vb' };
  if (VB.npc && VB.npc.c) return { it: VB.npc.c, k: 'vb' };
  return null;
}
function rectsOverlap(a, b) {
  const pts = (it) => { const { w, d } = sizeOf(it); return [[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => toWorldOf(it, u, v)); };
  const inside = (it, [x, z]) => { const { w, d } = sizeOf(it), [lx, lz] = toLocalOf(it, x, z); return Math.abs(lx) < w / 2 - 0.05 && Math.abs(lz) < d / 2 - 0.05; };
  return pts(b).some((q) => inside(a, q)) || pts(a).some((q) => inside(b, q));
}
function stowSync() {
  if ((STOW.tick = (STOW.tick || 0) + 1) % 10 !== 0) return;
  const act = stowActive(), want = new Set();
  if (act && act.it) for (const it of state.items) {
    const def = CAT[it.type]; if (!def || !def.court || it.id === act.it.id) continue;
    const use = it.mode === 'lines' ? def.court : it.use || def.court; if (use === act.k || use === 'none') continue;
    if (rectsOverlap(act.it, it)) want.add(it.id);
  }
  const fresh = [...want].filter((id) => !STOW.has(id));
  let flip = false;
  for (const g of itemsGroup.children) {
    const id = g.userData.itemId; if (!id || (!want.has(id) && !STOW.has(id))) continue;
    for (const ch of g.children) { if (ch.userData.courtFloor || ch.userData.isTag) continue; if (want.has(id)) { if (ch.visible) { ch.visible = false; ch.userData.stowed = true; flip = true; } } else if (ch.userData.stowed) { ch.visible = true; delete ch.userData.stowed; flip = true; } }
  }
  if (flip && BATCH.on) batchOff();   /* 12-17 排球場柱子也會併進場館零件：收起來／放回去後拆開，下一格照新的樣子再併 */
  STOW.clear(); for (const id of want) STOW.add(id);
  if (fresh.length) toast(`打${SPORT[act.k]}時，重疊的${[...new Set(fresh.map((id) => { const it = state.items.find((i) => i.id === id); const d2 = CAT[it.type]; return SPORT[it.mode === 'lines' ? d2.court : it.use || d2.court]; }))].join('、')}網子先收起來，結束會放回去`, 2600);
}
function solidSegs(ballOnly) {
  const out = [];
  for (const it of state.items) {
    const def = CAT[it.type]; if (!def || STOW.has(it.id)) continue;
    if (it.type === 'netwall') { const { w } = sizeOf(it); out.push([...toWorldOf(it, -w / 2, 0), ...toWorldOf(it, w / 2, 0)]); continue; }
    if (ballOnly || !def.court) continue;
    const use = it.mode === 'lines' ? def.court : it.use || def.court;
    if (use === 'vb') out.push([...toWorldOf(it, 0, -5.5), ...toWorldOf(it, 0, 5.5)]);
    else if (use === 'bd' || use === 'pb') {
      const hw = use === 'bd' ? 3.05 : 3.35;
      for (const L of use === def.court ? [{ x: 0, z: 0, r: false }] : extraLayout(use, def.w, def.d)) out.push(L.r ? [...toWorldOf(it, L.x - hw, L.z), ...toWorldOf(it, L.x + hw, L.z)] : [...toWorldOf(it, L.x, L.z - hw), ...toWorldOf(it, L.x, L.z + hw)]);
    }
  }
  return out;
}
// 家具、設備（有高度、放在地上的）：走進外框就推出去
function solidBoxes() { return state.items.filter((it) => { const def = CAT[it.type]; return def && !def.court && !def.wall && !def.ceiling && it.type !== 'netwall' && (it.h || def.h || 0) >= 0.35 && !walk.off.has(it.id) && !mapHidden(it.type); }); }   /* 沙灘：藏起來的室內擺設不擋人 */
function collide(x, z, ignoreCart = null) {
  const segs = (BALL_OPEN.on ? [] : blockers()).concat(solidSegs(false));   /* 沙灘：沒有球館的牆和門 */
  for (let it = 0; it < 3; it++) {
    for (const [x1, z1, x2, z2] of segs) {
      const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - x1) * dx + (z - z1) * dz) / l2, 0, 1), px = x1 + dx * t, pz = z1 + dz * t;
      const ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
      if (d < RADIUS) { const k = (RADIUS - d) / (d || 1e-6); x += (d ? ex : -dz) * k; z += (d ? ez : dx) * k; }
    }
  }
  for (const original of solidBoxes()) {
    if (original.id === ignoreCart) continue;
    const it = practiceCarts.get(original.id)?.item || original;
    const { w, d } = sizeOf(it), [lx, lz] = toLocalOf(it, x, z), hx = w / 2 + RADIUS * 0.8, hz = d / 2 + RADIUS * 0.8;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) { if (hx - Math.abs(lx) < hz - Math.abs(lz)) [x, z] = toWorldOf(it, Math.sign(lx || 1) * hx, lz); else [x, z] = toWorldOf(it, lx, Math.sign(lz || 1) * hz); }
  }
  if (BALL_OPEN.on) return mapWalkClamp(x, z);
  const B = hallBounds();
  return [clamp(x, B.x0 - 8, B.x1 + 8), clamp(z, B.z0 - 8, B.z1 + 8)];
}
// 2026-12-05 使用者：手機人和球太小、像很遠 → 手機平常視角窄 15 度（人和球變大）；
//   高球往自己這邊來、或自己在跳／揮手／舉球／攔網時，0.2 秒內放寬回電腦版角度（舉球攻擊看得到頭上的球），球走了再慢慢縮回
var PHONE_NARROW = 10;   /* 12-18 使用者「再廣角一點點，可以抬頭看空中的球」：手機平常 80→85 度（球靠近時照舊放寬到 95） */
var phoneWide = 0;
function phoneWideWant() {
  if (walk.air || walk.swing || walk.setQ || walk.setAim || walk.blkAim) return 1;
  const cy = camera.position.y;
  for (const b of balls) {
    if (b.rest > 0.3) continue; const p = b.m.position; if (p.y < cy + 0.8) continue;
    const dx = walk.x - p.x, dz = walk.z - p.z, d = Math.hypot(dx, dz); if (d > 9) continue;
    if (d < 3.5 || (b.v && b.v.x * dx + b.v.z * dz > 0)) return 1;
  }
  return 0;
}
// 12-16 使用者「手機視角要保證一直看得到球，照球在畫面的位置和自己的位置改鏡頭」：
//   第一人稱時，算場上的球離畫面中間幾度：快出畫面（留 8 度邊）就把視角放寬到剛好包住，最多放到 150 度；球回到中間再慢慢收回。球在身後（放寬也看不到）看畫面邊緣的弧形光（07-z-edge-cue.js）
var phoneBallX = 0; const PB_V = new THREE.Vector3();
function phoneBallWant() {
  if (!walk.on || RP.on || (typeof tpActive === 'function' && tpActive())) return 0;
  const base = camera.fov - phoneBallX, tv = Math.tan((base * Math.PI) / 360), a = camera.aspect || 1; let need = 0;
  camera.updateMatrixWorld(); const inv = camera.matrixWorldInverse;
  for (const b of balls) {
    if (b.rest > 0.3) continue; const v = PB_V.copy(b.m.position).applyMatrix4(inv); if (v.z > -0.05 || v.length() > 22) continue;
    const half = Math.max(Math.atan(Math.abs(v.y) / -v.z), Math.atan(Math.abs(v.x) / (-v.z * a))) + 12 * Math.PI / 180;   // 這顆球要的半個視角（左右換算成上下）；12-16 使用者「至少要看得到球」→ 邊留 12 度
    if (Math.tan(half) > tv) need = Math.max(need, (half * 360) / Math.PI - base);
  }
  return clamp(need, 0, Math.max(0, (PHONE_DIRECT ? 120 : 150) - base));   /* 12-18：手機沒有廣角收邊，放到 150 度邊緣會拉得很長 → 最多 120 度 */   // 12-16：不再限 35 度，放寬到整個畫面最多 150 度（再寬畫面會扭曲到看不清楚）
}
function phoneViewStep(dt) {
  if (!PHONE_VIEW) return;
  const want = walk.on && !RP.on ? phoneWideWant() : 1;
  phoneWide += (want - phoneWide) * (1 - Math.exp(-(want > phoneWide ? 12 : 2.5) * dt));
  LENS.base = 95 - PHONE_NARROW * (1 - phoneWide);   // 廣角鏡頭：中間看起來的角度跟著縮
  { const w = phoneBallWant(); phoneBallX += (w - phoneBallX) * (1 - Math.exp(-(w > phoneBallX ? 10 : 1.5) * dt)); }   // 放寬要快、收回慢慢來（不會一直忽大忽小）
}
// 12-24 第一人稱扣完球落地，畫面會瞬間往上彈：扣球在空中時鏡頭自動低最多 12 度（walk.air.camOff，打到球後一直留著），落地那一格整個拿掉
//   → 瞄的方向（walk.pitch）照舊馬上回去、判定不變，只有畫面用 0.35 秒慢慢回來；空中揮空後突然換角度也一樣接順
const LAND_EASE = 0.35;
const LAND_EASE_ON = true;   // 12-24 使用者看過測試站說可以：正式站也開
function walkLandEase(dt) {
  const co = (walk.air && walk.air.camOff) || 0, dc = co - (walk.leP || 0), L = walk.le || (walk.le = { a: 0, t: 1, v: 0 }); walk.leP = co;
  L.t = Math.min(1, L.t + dt / LAND_EASE); L.v = L.a * (1 - L.t * L.t * (3 - 2 * L.t));
  if (Math.abs(dc) > 1.5 * Math.max(dt, 1 / 120)) { L.a = L.v - dc; L.t = 0; L.v = L.a; }   // 1.5 弧度／秒：平常跟著跳慢慢低頭最多 0.7，不會碰到
  return L.v;
}
function updateWalk(dt) {
  phoneViewStep(dt);
  const targetFov=walkFov();if(!RP.on && Math.abs(camera.fov-targetFov)>.01){camera.fov+=(targetFov-camera.fov)*(1-Math.exp(-6*dt));camera.updateProjectionMatrix();}
  if (draggedCart) movePracticeCart(dt);
  xhairTick();   // 準心圈的擊球時機
  const keyMoving = emoKeyWalk();
  if (window.VBTutorial?.active && (walk.spike || walk.sit || VM.on || window.__rkOn || NET.on)) window.VBTutorial.stop();
  const k = walk.keys;
  if (CW.on) { cwStep(dt); return; }   // 12-18 盃賽觀眾：坐在觀眾席上（07-z-cup-watch.js）
  if (walk.spike) { updateSpike(dt); applyPose(dt); if (performance.now() - walk.lastF > 90) { walk.lastF = performance.now(); updateFocus(); } return; }
  okStep(dt);   /* 手機簡單操作（11-y-one-key.js）：電腦、舊操作進去馬上出來 */
  if (typeof pfStep === 'function') pfStep(dt);   /* 手感試玩版（11-y-phone-feel.js） */
  if (walk.serve) updateServe(dt);
  if (walk.jserve) updateJumpServe(dt);
  if (reachState) updateReach(dt);
  if (walk.sit) {
    // 坐著：一開始走路（或點地板）就站起來
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((q) => k.has(q)) || Math.hypot(walk.joy.x, walk.joy.y) > 0.2 || walk.target) standUp();
    else {
      camera.position.set(walk.sit.x, walk.sit.eye, walk.sit.z);
      camera.rotation.order = 'YXZ'; camera.rotation.set(walk.pitch, walk.yaw, 0);
      if (performance.now() - walk.lastF > 90) { walk.lastF = performance.now(); updateFocus(); }
      updateSkill(dt); applyPose(dt); placeHeld(); return;
    }
  }
  let f = 0, s = 0;
  if (k.has('w') || k.has('arrowup')) f += 1;
  if (k.has('s') || k.has('arrowdown')) f -= 1;
  if (k.has('d') || k.has('arrowright')) s += 1;
  if (k.has('a') || k.has('arrowleft')) s -= 1;
  f += -walk.joy.y; s += walk.joy.x;
  if (walk.jserve && walk.jserve.auto && !walk.jserve.hit) f = s = 0;   /* 手機拋球後是自動助跑（06-interact.js vbTossRun）：搖桿不再另外加，不然會跑過頭、踩線 */
  const my = typeof pfCam === 'function' && pfCam() ? PF.yaw : okCam() ? OK1.yaw : walk.yaw;   /* 遠鏡頭：搖桿照畫面的方向走，身體自己面向球 */
  const fx = -Math.sin(my), fz = -Math.cos(my), rx = Math.cos(my), rz = -Math.sin(my);
  let vx = (fx * f + rx * s), vz = (fz * f + rz * s);
  { const b = walk.tossChg && typeof vbTossBack === 'function' ? vbTossBack() : null; if (b) { vx = b[0]; vz = b[1]; } }   /* 手機：站太靠底線，蓄力拋球時自己退幾步 */
  const mag = Math.hypot(vx, vz), game = staGame();
  // 比賽／陪練：平常跑 2.6 m/s、Shift 衝刺 4.9 m/s（耗體力）；導覽：走 1.7 m/s、Shift 跑 3.7 m/s
  const wantRun = k.has('shift') || walk.joyRun, sp0 = game ? (staSprint(wantRun && mag > 0.01 && !walk.air, dt) ? 4.9 : 2.6) : wantRun ? 3.74 : 1.7;
  if (mag > 0.01) { walk.target = null; targetMark.visible = false; vx /= Math.max(1, mag); vz /= Math.max(1, mag); vx *= sp0; vz *= sp0; }
  else if (walk.target) {
    const dx = walk.target[0] - walk.x, dz = walk.target[1] - walk.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { walk.target = null; targetMark.visible = false; }
    else {
      const sp = Math.min(1.7, d * 2.2); vx = (dx / d) * sp; vz = (dz / d) * sp;
      // 轉頭朝走的方向，每秒最多 100°
      const want = Math.atan2(-dx, -dz); let dy = want - walk.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      walk.yaw += clamp(dy, -1.75 * dt, 1.75 * dt);
    }
  }
  // 撲救：往球掉下來的地方撲出去（約 0.45 秒），落地後趴著 0.75 秒才能動
  //   12-09 使用者：魚躍落地後「遊戲位置也一起滑」→ 魚躍撲出去後段只減速到 6 成（以前 1.5 成，最後 0.1 秒多往前約 0.2 m），落地後接著滑 0.22 秒慢慢停（約 0.08 m × 每秒速度），速度連續、鏡頭不會頓一下再衝
  //   12-09 使用者：側接「停下來再久一點、不會那麼快就起來、要有後搖」→ 側倒躺（坐）著 1.25 秒（魚躍照舊 0.75）
  const dv = walk.dive;
  if (dv || walk.down > 0) vbAssist(0, dt, true);   /* 12-29 撲出去、倒在地上（約 1.2 秒）也要看得到落點圈 */
  if (dv) { dv.t += dt; const e = clamp(dv.t / 0.45, 0, 1), f2v = e < 0.6 ? 1 : 1 - (e - 0.6) / 0.4 * (walk.diveFish === true ? 0.4 : walk.diveFish === false ? 0.45 : 0.85); vx = dv.vx * f2v; vz = dv.vz * f2v; if ((walk.diveFish === true || walk.diveFish === false) && e > 0.6) { const x0 = (1 - (e - 0.6) / 0.4 * 0.85) * dt; dv.ex = dv.ex || [0, 0]; dv.ex[0] += vx * dt - dv.vx * x0; dv.ex[1] += vz * dt - dv.vz * x0; }   /* ex＝比以前多跑的距離（碰球判定扣掉，接得到的範圍不變） */ walk.target = null; if (e >= 1) { walk.dive = null; walk.down = walk.slipDown || (walk.diveFish === true ? 0.75 : walk.diveFish === false ? 1.2 : 0.75); walk.down0 = walk.down; walk.slideV = walk.diveFish === true && !walk.slipDown ? [dv.vx, dv.vz] : null; { const l = Math.hypot(dv.vx, dv.vz); walk.rollV = walk.diveFish === false && !walk.slipDown && l > 0.1 ? [dv.vx / l, dv.vz / l, l * 0.55] : null; } walk.slipDown = 0; sfx('slide', 0.8); } }   /* slipDown：香蕉滑倒要躺比較久（07-z-fun-items2） */
  else if (walk.down > 0) {
    walk.down -= dt; vx = vz = 0;
    if (walk.rollV) { const u = ((walk.down0 || 1) - walk.down) / 0.6; if (u >= 0 && u < 1) { const k = Math.max(walk.rollV[2] || 0, 2.6) * (1 - u) ** 1.2; vx = walk.rollV[0] * k; vz = walk.rollV[1] * k; } else if (u >= 1) walk.rollV = null; }   // 12-09 側接滾一圈（js/avatar-mocap.js rl）；滾完外側腳跪、內側腳弓箭步再站起來（倒地 1.2 秒）
    //   12-10 使用者「撲過去動能很大、為了接球停下來、又突然快速滾＝沒有連續感」：撲出去後段只減速到 5.5 成（多跑的扣掉，接得到的範圍不變），倒地一開始就接著這個速度往撲的方向滾、0.6 秒慢慢停（約 0.7～1.1 m）
    if (walk.slideV) { const u = ((walk.down0 || 0.75) - walk.down) / 0.22; if (u >= 0 && u < 1) { const k = 0.6 * (1 - u ** 1.5); vx = walk.slideV[0] * k; vz = walk.slideV[1] * k; } else walk.slideV = null; }   // 魚躍落地滑行：接著撲救最後的速度（6 成）慢慢變慢，滑到腳放下來停
  }
  else if (walk.air) { vx = walk.air.vx + vx * 0.12; vz = walk.air.vz + vz * 0.12; walk.target = null; vbAssist(0); /* 攔網碰到的球：還沒落地就看得到落點圈 */ }
  else if (SETM.m && !SETM.m.all) { vx = vz = 0; walk.vel = [0, 0]; vbAssist(0, dt, true); }   // 舉球轉盤開著：腳站住，專心選球路
  else { walk.vel = [vx, vz]; const as0 = vbAssist(mag, dt), as = okOn() ? okMove(mag, dt) : (typeof SPK !== 'undefined' && SPK ? null /* 12-27 教助跑扣球這一顆：舉球的自動靠過去會把人一直往前推（手機還會自己跑），起跳就太靠網 → 只聽玩家的 */ : vbManualSetMove(vx, vz)) || as0, pr = (typeof pfRun === 'function' ? pfRun(vx, vz, dt, as) : null) || (typeof pcRun === 'function' ? pcRun(vx, vz, dt) : null); if (pr) { vx = pr[0]; vz = pr[1]; } if (as) { if (as.only) { vx = vz = 0; walk.vel = [0, 0]; } /* 手機正在幫你跑：搖桿不再加上去（11-y-z-run-help.js） */ vx += as[0]; vz += as[1]; } }
  { const m = TRIAL && TEACH?.mv && !walk.air ? TEACH.mv : BLKT && !TRIAL ? blktMv(dt) : spkMv(); if (m) { [vx, vz] = m; walk.vel = [vx, vz]; } }   /* 體驗場教學：接、舉、攔輪到教的那一下自動站好；助跑扣球不代跑，只管看球時站好和第一顆的配速（13-z-spike-teach.js） */
  if (walk.jserve && walk.jserve.mv && !walk.jserve.hit && !walk.air) walk.vel = walk.jserve.mv;   /* 手機跳發自動助跑：已經在 updateJumpServe 走過了，這裡只給動作看速度 */
  if (RoomChat.isOpen || (typeof RH !== 'undefined' && RH.on)) { vx = vz = 0; walk.vel = [0, 0]; }   /* 12-18 結算時不能走動（手機搖桿也是） */
  if (keyMoving) { vx = vz = 0; walk.vel = [0, 0]; walk.target = null; }
  // 12-07 使用者：往前撲完在地上原地 360 度轉 → 以前人物方向＝鏡頭方向，趴著時移滑鼠、鏡頭自動追球，整個人就跟著在地上轉
  //   撲出去到起身前身體方向鎖住（bodyYaw），鏡頭照樣能轉；人物、送給別人的方向、重播都用 bodyYaw；起身後很快轉回鏡頭方向
  if (walk.dive || walk.down > 0) { if (walk.bodyYaw == null) walk.bodyYaw = walk.yaw; const by = walk.dive && walk.dive.by; if (by != null) { const d = Math.atan2(Math.sin(by - walk.bodyYaw), Math.cos(by - walk.bodyYaw)), m = 11 * dt; walk.bodyYaw += clamp(d, -m, m); } }   /* by＝側倒時身體該朝哪（vbDive） */
  else if (walk.bodyYaw != null) { let d = walk.yaw - walk.bodyYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.bodyYaw = Math.abs(d) < 0.02 ? null : walk.bodyYaw + d * Math.min(1, dt * 12); }
  if (walk.knock) {   // 被撞開（vbBodyPush）：一開始幾乎全是被撞的速度，0.3 秒內慢慢拿回控制
    const kn = walk.knock; kn.t -= dt;
    if (kn.t <= 0 || walk.air || walk.dive || walk.sit) walk.knock = null;
    else {
      const fr = kn.t / 0.3, kl = Math.hypot(kn.vx, kn.vz) || 1, ux = kn.vx / kl, uz = kn.vz / kl, into = vx * ux + vz * uz;
      if (into < 0) { vx -= ux * into * fr; vz -= uz * into * fr; }   // 還往對方衝的那部分先擋掉，才是真的被彈開
      vx = vx * (1 - fr * 0.8) + kn.vx * fr; vz = vz * (1 - fr * 0.8) + kn.vz * fr;
    }
  }
  if (typeof funWalkVel === 'function') { const fv = typeof pfCam === 'function' && pfCam() ? pfIce(vx, vz, dt) : funWalkVel(vx, vz, dt); if (fv) { vx = fv[0]; vz = fv[1]; } }   // 道具模式：站在冰上滑（07-z-fun-items2）
  if (game && !walk.air && !walk.dive) {   // 急停、急轉（速度掉一半、或方向轉超過 60°）：球鞋「唧」
    const [qx, qz] = typeof pfCam === 'function' && pfCam() ? pfRaw(vx, vz) : (typeof pcRaw === 'function' && pcRaw(vx, vz)) || [vx, vz], pv = walk.pv || [0, 0], ps = Math.hypot(pv[0], pv[1]), cs = Math.hypot(qx, qz), cosA = ps > 0.1 && cs > 0.1 ? (pv[0] * qx + pv[1] * qz) / (ps * cs) : 1;
    // 急停、急轉、突然起跑都會「吱」（球場上最常聽到的聲音）
    if (((ps > 1.8 && (cs < ps * 0.6 || cosA < 0.7)) || (ps < 1 && cs > 3)) && performance.now() - (walk.sqT || 0) > 300) { walk.sqT = performance.now(); sfx('squeak', 0.7 + fxRandom() * 0.3, new THREE.Vector3(walk.x, 0.05, walk.z)); }
    walk.pv = [qx, qz];
  }
  walk.low = (walk.low || 0) + (((walk.dive && walk.dive.t > 0.08) || walk.down > 0.2 ? 1.1 : walk.air ? 0 : walk.crouch ? 0.45 : walk.setLow || 0) - (walk.low || 0)) * Math.min(1, dt * (walk.dive ? 12 : walk.setAim || walk.setQ ? 10 : 4));   // setLow＝手機舉低球自動蹲（vbSetLowStep）；舉球時蹲快一點才來得及
  if (typeof pfCam === 'function' && pfCam()) PF.cmd = [vx, vz];
  if (dt > 0 && (vx || vz)) {
    const [nx, nz] = collide(walk.x + vx * dt, walk.z + vz * dt);
    if (walk.target && Math.hypot(nx - walk.x, nz - walk.z) < Math.hypot(vx, vz) * dt * 0.2) { walk.target = null; targetMark.visible = false; }
    walk.x = nx; walk.z = nz;
  }
  if (dt > 0) vbBodyPush(dt, vx, vz);   // 站著不動也要算：別人衝過來一樣會被撞開
  if (!keyMoving) vbServeZone();
  const bob = !keyMoving && (mag > 0.01 || walk.target) ? Math.sin(performance.now() / 160) * 0.015 : 0;
  camera.position.set(walk.x, EYE + bob - (skill.dip || 0) - (walk.low || 0) - (walk.shrink || 0) + jumpY(dt), walk.z);
  if (walk.ekL) { if (!keyMoving) { const k = Math.exp(-9 * dt); walk.ekL *= k; walk.ekF = (walk.ekF || 0) * k; if (walk.ekL < 0.004) walk.ekL = walk.ekF = 0; } if (!tpActive()) { camera.position.y -= walk.ekL; camera.position.x -= Math.sin(walk.yaw) * (walk.ekF || 0); camera.position.z -= Math.cos(walk.yaw) * (walk.ekF || 0); } }   // 12-30 躺平、擦地板（07-net.js emoKeyWalk）
  if (typeof earlyStep === 'function') earlyStep();   /* 早按也算（11-y-early.js）：落地、站起來的這一格就做 */
  if (VB.shake > 0) { VB.shake = Math.max(0, VB.shake - dt); const a = VB.shakeA ? VB.shakeA * 2 * Math.pow(VB.shake / (VB.shakeT || 1), 1.5) : VB.shake * 0.3; camera.position.x += (fxRandom() - 0.5) * a; camera.position.y += (fxRandom() - 0.5) * a; camera.position.z += (fxRandom() - 0.5) * a; }
  // 12-10 使用者「第一人稱魚躍鏡頭要像身體倒下去」：往前撲那一下頭跟著身體往前栽（低頭、頭往撲的方向前伸），趴到地上再抬頭看前面；起身回正（側撲要翻一圈，不做）
  { const dv = walk.dive, fish = walk.diveFish === true && (!!dv || walk.down > 0.2), t = dv ? dv.t : 1;
    const tp = fish ? (t < 0.2 ? -0.5 * Math.min(1, t / 0.12) : -0.1) : 0, tf = fish ? (t < 0.2 ? 0.25 + t : 0.45) : 0, kd = Math.min(1, dt * (fish ? 14 : 5));
    walk.fdP = (walk.fdP || 0) + (tp - (walk.fdP || 0)) * kd; walk.fdF = (walk.fdF || 0) + (tf - (walk.fdF || 0)) * kd;
    if (dv && fish) { const vn = Math.hypot(dv.vx, dv.vz); if (vn > 0.1) { walk.fdX = dv.vx / vn; walk.fdZ = dv.vz / vn; } }
    if (walk.fdF > 0.001 && walk.fdX != null) { camera.position.x += walk.fdX * walk.fdF; camera.position.z += walk.fdZ * walk.fdF; } }
  // 12-10 使用者「第一人稱、第三人稱四個動作都要用正確部位接觸」：接球判定的球常在身體前 0.7～0.9 m，第一人稱的手（跟著鏡頭）只伸到約 0.6 m，
  //   球在拳頭前面就彈走 → 球掉過來時身體（鏡頭）往球那邊前傾、略低（最多 0.35 m），前臂平台才貼得到球（fp-arms.js fpBumpOnBall 再細調；快球進到 1.6 m 只剩 0.1 秒，前傾要快）；碰完慢慢回正。只動畫面
  //   舉球也一樣：球在額頭前 0.4 m 以上（第一人稱兩手包球只搆到約 0.35 m，手指離球 8 cm）→ 往前傾（不降低）
  { const bb = walk.recv && !walk.recv.dive ? fpBumpBall() : null; let tl = 0;
    if (bb && bb.vy <= 0.5) { const dx = bb.p.x - walk.x, dz = bb.p.z - walk.z, hd = Math.hypot(dx, dz); if (hd > 0.01) { tl = clamp(hd - 0.62, 0, 0.35); walk.blX = dx / hd; walk.blZ = dz / hd; walk.blY = 0.5; } }
    else if (pose === 'set' && (walk.setAim || walk.setQ)) { const sb = walk.setQ && walk.setQ.b ? walk.setQ.b : (vbManualSetBall() || {}).b;
      if (sb && sb.v.y <= 0.5 && sb.m.position.distanceTo(camera.position) < 1.4) { const dx = sb.m.position.x - walk.x, dz = sb.m.position.z - walk.z, hd = Math.hypot(dx, dz); if (hd > 0.01) { tl = clamp(hd - 0.35, 0, 0.25); walk.blX = dx / hd; walk.blZ = dz / hd; walk.blY = 0; } } }
    walk.blL = (walk.blL || 0) + (tl - (walk.blL || 0)) * Math.min(1, dt * (tl > (walk.blL || 0) ? 30 : 4)); }   // 鏡頭在判定（vbUpdate）之後才挪，判定照舊用沒前傾的位置
  const le = LAND_EASE_ON ? walkLandEase(dt) : 0;
  camera.rotation.order = 'YXZ'; camera.rotation.set(walk.pitch + FP_HIT.pitch + le + (walk.fdP || 0), walk.yaw, FP_HIT.roll);   /* FP_HIT＝自己碰到球時鏡頭頓一下（瞄準照 walk.pitch，不受影響） */
  if (performance.now() - walk.lastZ > 180) { walk.lastZ = performance.now(); updateZoneCard(); }
  if (performance.now() - walk.lastF > 90) { walk.lastF = performance.now(); updateFocus(); }
  updateSkill(dt); if (!roomSpectator()) vbUpdate(dt); else { vbParts(dt); vbRings(); /* 12-30 觀戰也有落點圈 */ } rhStep(dt); /* 12-18 結算圍圈擊掌（07-z-result-hi5.js） */ /* 觀戰時也要清掉擊球粒子：以前只有自己上場才清，觀戰越久留在場上的粒子越多、越來越卡 */
  if (walk.blL > 0.001 && walk.blX != null && !tpActive()) { walk.blApp = new THREE.Vector3(walk.blX * walk.blL, -walk.blL * (walk.blY || 0), walk.blZ * walk.blL); camera.position.add(walk.blApp); }   // 接球、舉球前傾（只畫面：畫完那一格就移回來，按鍵判定照舊，見 02-render-setup.js renderScene）
  applyPose(dt); placeHeld();
  if (window.VBTutorial?.active) window.VBTutorial.frame(tutSnapshot());
}

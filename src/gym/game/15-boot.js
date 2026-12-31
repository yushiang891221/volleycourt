// ---------------------------------------------------------------- boot
function wireUi() {
  renderTemplates(); initBuildingInputs(); renderPalette(); renderZonePalette();
  for (const id of ['t-quality']) $(id).addEventListener('click', () => { quality = quality === 'high' ? 'low' : 'high'; perf.n = 0; perf.sum = 0; applyQuality(true); window.wakeRender(800); });
  applyQuality(false);
  $('v-bird').addEventListener('click', () => frameView('bird'));
  $('v-top').addEventListener('click', () => frameView('top'));
  $('v-player').addEventListener('click', () => frameView('player'));
  $('v-fly').addEventListener('click', () => setFly(!fly.on));
  $('t-labels').addEventListener('click', () => { showLabels = !showLabels; setPressed($('t-labels'), showLabels); applyLabelVisibility(); for (const o of buildingGroup.children) if (o.isCSS2DObject) o.visible = showLabels; zonesGroup.traverse((o) => { if (o.userData.isTag) o.visible = showLabels; }); window.wakeRender(); });
  $('t-snap').addEventListener('click', () => { snapOn = !snapOn; setPressed($('t-snap'), snapOn); setPressed($('p-snap'), snapOn); });
  $('btn-undo').addEventListener('click', undo); $('btn-undo').disabled = true; $('p-undo').disabled = true;
  $('btn-lock-courts').addEventListener('click', () => setLockAll(true));
  $('btn-unlock-all').addEventListener('click', () => setLockAll(false));
  $('btn-save').addEventListener('click', saveNew);
  $('btn-update').addEventListener('click', saveUpdate);
  $('btn-copy-code').addEventListener('click', copyCode);
  $('btn-paste-toggle').addEventListener('click', () => { const b = $('paste-box'); b.hidden = !b.hidden; if (!b.hidden) $('paste-text').focus(); });
  $('btn-paste-load').addEventListener('click', loadCode);
  $('hist-sel').addEventListener('change', (e) => { if (e.target.value !== '') restoreHist(Number(e.target.value)); e.target.value = ''; });
}
function start(hot) {
  wireUi();
  loadKit();
  let note = '';
  if (!GAME_ONLY && hot && hot.state) state = sanitize(hot.state);
  if (!GAME_ONLY && !state) { try { const s = sessionStorage.getItem(STASH_KEY); if (s) { state = sanitize(JSON.parse(s)); sessionStorage.removeItem(STASH_KEY); } } catch (e) { /* ignore */ } }
  if (!state && window.__siteId) { const m = loadHall(window.__siteId); if (m) { state = sanitize({ ...m.data, id: null }); window.__hallLoaded = true; } else window.__generating = true; }
  const viaLink = !!state;
  if (!state && !window.__siteId && !window.__venueId) { try { const d = localStorage.getItem(DRAFT_KEY); if (d) { state = sanitize(JSON.parse(d)); note = '已載回你上次在這台裝置的配置'; } } catch (e) { /* ignore */ } }
  if (!state) state = fromTemplate(T_PRO);
  if (!state.items.some((i) => i.type === 'camera')) { let n = 1; for (const c of state.items.filter((i) => CAT[i.type].court === 'vb')) state.items.push(cameraFor(c, n++)); }
  if (state.id && !SAVED.some((s) => s.id === state.id)) state.id = null;
  resize(); fullRefresh(); frameView(hot && hot.view ? hot.view : 'bird'); firstOrbit = false;
  renderPlan(); fitPlan(); renderPlan(); planToolState();
  hallShade(MAPX.kind || '');   // 人、球的受光照場地微調（07-z-foot-shadow.js）
  tick();
  const covered = () => { const L = $('game-loading'); return !!L && !L.hidden && !L.classList.contains('done'); };   // 12-31 連回正在打的比賽：載入畫面還蓋著就先備，不用等死球（等到死球＝全部在眼前編）
  const warmBoot = () => { if (!covered() && VM.on && VM.phase !== 'dead' && VM.phase !== 'over' && !(VM.phase === 'serve' && performance.now() < VM.whT - 300)) { setTimeout(warmBoot, 400); return; } try { vbWarmFx(); } catch (e) { console.warn('[預先準備]', e); } };   // 12-16：已經開賽（選位時沒做到）就等死球、吹哨前再做，不要卡在發球、來回中
  setTimeout(warmBoot, netRanked() ? 300 : 2500);   // 第一次拿球、碰球不卡；12-16 積分賽在進場載入畫面（至少 5 秒）就做完，iPhone 不再在第一次死球頓 0.2 秒
  if (note) toast(note);
  renderHist();
  if (!window.__siteId && !window.__venueId && !viaLink) { markClean(); syncFreePlan(); }
  // 即時共同編輯：等雲端版本載完再連（3 秒）
  setTimeout(() => coStart(), 3000);
  window.claude?.hot?.snapshot?.(() => ({ state: { ...designData(), id: state.id }, view }));
  const use = window.claude && window.claude.use;
  if (use) {
    window.claude.use('artifact').then((ns) => { artifactNS = ns || null; renderSaved(); }).catch(() => { artifactNS = null; renderSaved(); });
  }
}


// 除錯用：網址加 ?debug 才會開放（截圖檢查鏡頭）
if (new URLSearchParams(location.search).has('debug')) window.__gym = { THREE, setRawFace, srvtS: () => SRVT && { ph: SRVT.ph, stage: SRVT.stage, held: SRVT.clock.held, go: SRVT.dir() * (SRVT.s.tn?.side || 1), cell: SRVT.s.aim ? srvtCell(SRVT.s.aim) : -1, cell0: SRVT.cell }, rectS: () => RECT && { b: RECT.b, stage: RECT.stage, ph: RECT.ph, at: RECT.at, left: rectLeft(), d: rectDist() }, blkS: () => BLKT && { b: BLKT.b, stage: BLKT.stage, ph: BLKT.ph, at: BLKT.at, d: blktDist(), dir: BLKT.dir, up: BLKT.up, jumped: BLKT.jumped, ui: BLKT.ui, aim: walk.blkAim, shift: walk.blkShift, held: BLKT.clock.held }, settS: () => SETT && { b: SETT.b, stage: SETT.stage, ph: SETT.ph, at: SETT.at, need: SETT.need, left: settLeft(), d: settDist(), tgt: SETT.tgt, py: typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw, held: SETT.clock.held }, spkS: () => SPK && { b: SPK.b, stage: SPK.stage, left: spkLeft() }, LIFE, get TOUCH() { return TOUCH; }, get ok() { return OK1; }, get okMark() { return okMark(); }, okAimAdd: (x, y) => okAimAdd(x, y), get okAiming() { return okAiming(); }, get okCam() { return OK_CAM; }, setMenuOpen: n => setMenuOpen(n), setMenuMove: (x, y) => setMenuMove(x, y), setMenuClose: p => setMenuClose(p), scene, camera, controls, renderer, walk, get state() { return state; }, setMode, frameView, get skill() { return skill; }, get net() { return NET; }, get balls() { return balls; }, hitWorldBall: (b, k) => hitWorldBall(b, k), openCamView: (it) => openCamView(it), get rec() { return REC; }, get co() { return CO; }, get rk() { return RK; }, get vb() { return VB; }, get MREC() { return MREC; }, get vm() { return VM; }, get EMO() { return EMO; }, vmMe: () => vmMe(), get hl() { return HL; }, vmOver: () => vmOver(), hlResultBtn: () => vmResultHlBtn(), vmStart: (c, sg, m, o, seats) => vmStart(c, sg, m, o, seats), vm6Start: (c, sg, asg, seats) => vm6Start(c, sg, asg, seats), mkAi: (...q) => vmMkAi(...q), v6form: (t) => vm6RecvForm(t), staCost: (k, id) => staCost(k, id), v6overlap: () => vm6Overlap(), vmTouch: (b, id, k) => vmOnTouch(b, id, k), rkCourts: () => rkCourts(), rkStart: (c, o) => rkStart(c, o), rkPress: (s) => rkPress(s), sfxPlay: (...a) => sfxPlay(...a), makeAvatar: (c, ch) => makeAvatar(c, ch), vbAttack: (t, c) => vbAttack(t, c), chgOf: (c) => vbChargeOf(c), setMove: (dx, dy) => setMenuMove(dx, dy), chgStart: (k) => vbChargeStart(k), chgRelease: () => vbChargeRelease(), doSet: (b, n, q, hy, v) => vbDoSet(b, n, q, hy, v), get fov() { return camera.fov; }, npc: (m) => vbNpcToggle(m), get npcS() { return VB.npc; }, get tut() { return TUT_COACH; }, pass: () => passToFacing(), recv: () => vbReceive(), set: (n) => vbSet(n), grab: () => grabBall(), freeBall: () => vmFreeBall(), serveAim: () => vbServeAim(), netJoin: (r) => netJoin(r), emo: (k) => emoDo(k), get netq() { return NETQ; }, rng: GAME_RNG, roomReady: () => roomReady(), roomStart: () => roomStart(), roomCourtOf: (id) => roomCourtOf(id), vmOpenMenu: (c) => vmOpenMenu(c), AVP, avDrive: (...a) => avDrive(...a), avMix: (...a) => avMix(...a), step: (dt) => { lastT = performance.now() - dt * 1000; drawFrame(true); }, rebuild: () => planChanged(), fixtures: (z) => zoneFixtures(z), layout: (z) => zoneLayout(z), wake: () => window.wakeRender(2000), frame: () => { controls.update(); drawFrame(true); }, KIT, get touchLog() { return TOUCH_LOG; }, BODY_REACH };
if (window.__gym) Object.assign(window.__gym, { hemi, sun, fill, MAPX, REAL_AVS, RSH, realMerge: setRealLod.merge, get batch() { return BATCH; }, get rp() { return RP; } });   /* 12-22 拍大廳背景照片用（volleygame/大廳背景/shot.cjs 的 __X） */
if (window.__gym) Object.assign(window.__gym, { hallShade, HALL_SH, BODY_SH, lookNew: hallShade });   /* 12-26 偵錯：人、球、腳下影子的新舊畫法對照 */
if (window.__gym) Object.assign(window.__gym, { composer, smaa, lensPass, LENS, gtao, funDimPass, GPUQ, buildingGroup, get phoneView() { return PHONE_VIEW; } });   /* 12-24 偵錯：量顯示晶片每一段花多少 */
if (window.__gym) Object.assign(window.__gym, { warmSeats: (...q) => vbWarmSeats(...q), batchOn, batchOff, BATCH, rpPool: RP_POOL, avDrive, avPoseOf, AVP, newBallMesh, get RP() { return RP; }, TMAP, TMAP_HEADS });   /* 偵錯：量手和球的距離 */
if (window.__gym) Object.assign(window.__gym, { vbDive: () => vbDive(), get VB() { return VB; }, get pose() { return pose; }, get hands() { return hands; }, get TP() { return TP; }, get PCF() { return typeof PCF === 'undefined' ? null : PCF; }, pcfWant: () => pcfWant() });   /* 偵錯：撲救後手有沒有收回、電腦推近鏡頭 */
if (window.__gym) Object.assign(window.__gym, { mapSwitch, funModeChanged, funRipple, funNoEntry, funServeCd, funNetGlow, funBoard, vbFxTrack, get SB() { return SB; }, get STEPS() { return STEPS; }, get FISH() { return FISH; }, funFish, get SETP() { return SETP; }, get SHIELD() { return SHIELD; }, get LIVE_AVS() { return LIVE_AVS; }, get FUN() { return FUN; } });   /* 偵錯：娛樂模式、關燈地板波紋（07-z-fun-mode.js） */
if (window.__gym) window.__gym.EDGE = EDGE;   /* 偵錯：四周變暗、找球的光（07-z-edge-cue.js） */
if (window.__gym) Object.assign(window.__gym, { BONK, bonkStart, TRAIL, vbTrailStep, vbTrailClear });   /* 偵錯：揮拳（07-z-bonk.js），讓別人打自己 */
if (window.__gym) Object.assign(window.__gym, { AMB, vbAudioEvent, ambScoreState, ambWant, ambPlay, ambMusic, sfx, get SFX() { return SFX; } });   /* 偵錯：氣氛音效（11-z-ambience.js） */
if (window.__gym) Object.assign(window.__gym, { get MAPX() { return MAPX; }, get SAND() { return SAND; }, get HF() { return HF; }, mapRoomPick, mapSandHit, mapSandDive, mapSandStep });   /* 偵錯：比賽地圖（03-z-map-scene.js） */
if (window.__gym) Object.assign(window.__gym, { MFX, MFX2, SMASH, vbImpact, vbHitStop, newBallMesh, ballsGroup, mapSandDive, vbAttack, VM2H, BODY_SAND, FP_REAL, vmPoint, VBSettings, moveFxHit, mfxTakeoff, mfxLand, mfxSlide });   /* 偵錯：動作特效（07-z-move-fx.js） */
if (window.__gym) Object.assign(window.__gym, { TUT_COACH, get PF() { return typeof PF === 'undefined' ? null : PF; }, pfCam: () => typeof pfCam === 'function' && pfCam(), get VB() { return VB; }, vbServeAim, vbPredict, vbRecvStep, vbNext, solveShot, toLocalOf, toWorldOf, get STA() { return STA; }, vbManualSetShot, vbManualSetAssist, vbManualSetHand, vbManualSetBall, vbManualSetRoute });   /* 偵錯：新手教學低幀率自動測試（tests/tut-lowfps.js） */

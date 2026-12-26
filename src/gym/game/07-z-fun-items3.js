// ===== 道具模式：打中的感覺（2026-12-08 使用者：1～5 全部都要做 → 第 2 項）=====
//   ① 被瞄準：對手丟過來的水球／香蕉／冰凍彈，落點地上一圈紅色（飛行中才有）；自己站在圈裡 → 畫面四周紅色波紋＋「嗶嗶」，走出圈外就淡掉
//   ② 自己被打到（水球、滑倒、縮小）→ 鏡頭震一下；自己丟的打中別人 → 準星出現命中記號＋「啪」（被護盾擋掉＝藍色記號）
//   ③ 新音效：穿上彈簧鞋、踩上冰滑出去
const IT3 = { warn: new Map(), zap: null, shake: null, camOff: null, warnOn: false, warned: new Set(), el: null, hm: null };
const IT3_WARN_R = () => ({ water: SPLASH_R, ice: ICE_R, banana: 0.9 });
const IT3_RING_MAT = () => new THREE.MeshBasicMaterial({ color: '#FF3B3B', transparent: true, opacity: 0.7, depthWrite: false });
function it3Css() {
  if (document.getElementById('fun-it3-css')) return;
  const st = document.createElement('style'); st.id = 'fun-it3-css';
  /* 被瞄準（12-08 使用者：不要驚嘆號 → 畫面四周紅色波紋，離開落點就淡掉）：常駐一圈淡紅邊＋兩道紅光從邊緣往內擴散 */
  st.textContent = `#fun-warn{position:fixed;inset:0;pointer-events:none;z-index:50;opacity:0;transition:opacity .2s;background:radial-gradient(ellipse at center,transparent 58%,rgba(255,30,30,.22) 100%)}
#fun-warn.on{opacity:1}#fun-warn::before,#fun-warn::after{content:'';position:absolute;inset:0;animation:fun-warn-r .9s ease-out infinite}#fun-warn::after{animation-delay:.45s}
@keyframes fun-warn-r{0%{box-shadow:inset 0 0 26px 4px rgba(255,40,40,.8)}100%{box-shadow:inset 0 0 150px 80px rgba(255,40,40,0)}}
#fun-hitm{position:fixed;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;pointer-events:none;z-index:50;opacity:0}
#fun-hitm.on{animation:fun-hitm .38s ease-out}#fun-hitm svg{width:100%;height:100%}
@keyframes fun-hitm{0%{opacity:1;transform:scale(.6)}35%{opacity:1;transform:scale(1.1)}100%{opacity:0;transform:scale(1.35)}}`;
  document.head.append(st);
}
function it3Dom() {
  if (IT3.el && IT3.el.isConnected) return; it3Css();
  IT3.el = document.createElement('div'); IT3.el.id = 'fun-warn';
  IT3.hm = document.createElement('div'); IT3.hm.id = 'fun-hitm';
  document.body.append(IT3.el, IT3.hm);
}
// 命中記號（準星上的 X）：白＝打中、藍＝被護盾擋掉
function it3Mark(blocked) {
  it3Dom(); const c = blocked ? '#5FD9F7' : '#FFFFFF', L = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#241B2F" stroke-width="8" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
  IT3.hm.innerHTML = `<svg viewBox="0 0 46 46">${L(6, 6, 16, 16)}${L(40, 6, 30, 16)}${L(6, 40, 16, 30)}${L(40, 40, 30, 30)}</svg>`;
  IT3.hm.classList.remove('on'); void IT3.hm.offsetWidth; IT3.hm.classList.add('on'); itSfx(blocked ? 'pop' : 'hit', null);
}
function it3Shake(amp) { IT3.shake = { t0: performance.now(), amp, dur: 320 }; }
function it3Owner(fid) { if (typeof fid !== 'string') return null; const i = fid.lastIndexOf(':'); return i > 0 ? fid.slice(0, i) : null; }
// 落點紅圈：對手丟過來（落在自己這隊）才畫
function it3WarnAdd(f) {
  if (IT3.warn.has(f.id)) return; const R = IT3_WARN_R()[f.it] || 1, g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R, 48), IT3_RING_MAT()), fill = new THREE.Mesh(new THREE.CircleGeometry(R * 0.86, 48), IT3_RING_MAT());
  fill.material.opacity = 0.16; ring.rotation.x = fill.rotation.x = -Math.PI / 2; ring.renderOrder = fill.renderOrder = 3; g.add(fill, ring);
  g.position.set(f.T.x, 0.04, f.T.z); scene.add(g); IT3.warn.set(f.id, { g, R, x: f.T.x, z: f.T.z });
}
function it3WarnGone(id) { const w = IT3.warn.get(id); if (!w) return; scene.remove(w.g); w.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); IT3.warn.delete(id); }
function it3Tick(now) {
  let inside = false;
  for (const [id, w] of IT3.warn) {
    if (!IT.fly.has(id) || !itOn()) { it3WarnGone(id); continue; }
    const k = 0.5 + 0.5 * Math.sin(now / 85); w.g.visible = !RP.on; w.g.children[1].material.opacity = 0.45 + 0.45 * k; w.g.scale.setScalar(1 + 0.05 * k);
    if (!RP.on && Math.hypot(walk.x - w.x, walk.z - w.z) < w.R + 0.4) { inside = true; if (!IT3.warned.has(id)) { IT3.warned.add(id); itSfx('warn', null); } }
  }
  if (IT3.warned.size > 40) IT3.warned.clear();
  if (inside !== IT3.warnOn) { IT3.warnOn = inside; it3Dom(); IT3.el.classList.toggle('on', inside); }
}
{ const prev = itRecv; itRecv = function (d, from) {
  const r = prev.apply(this, arguments);
  try {
    if (d && typeof d.k === 'string' && FUN.mode === 'items' && itOn()) {
      const me = vmMe(), now = performance.now();
      if (d.k === 'throw') { const f = IT.fly.get(d.id); if (f && IT3_WARN_R()[f.it] && itMyTeam() >= 0 && f.team !== itMyTeam()) it3WarnAdd(f); }
      else if (d.k === 'zap') IT3.zap = { by: d.by, tgt: d.tgt, t: now };
      else if (d.k === 'wet' || d.k === 'slip' || d.k === 'small' || d.k === 'pop') {
        if (d.by === me && d.k !== 'pop') it3Shake(d.k === 'slip' ? 0.09 : 0.06);
        const z = IT3.zap && now - IT3.zap.t < 1500 && IT3.zap.tgt === d.by ? IT3.zap.by : null;
        const src = d.k === 'small' ? z : d.k === 'pop' ? (it3Owner(d.fid || d.bid) || z) : it3Owner(d.fid || d.bid);
        if (src === me && d.by !== me) it3Mark(d.k === 'pop');
      }
    }
  } catch (e) { if (IT.dbg) console.error(e); }
  return r;
}; }
// 踩上冰：自己這一格剛開始滑 → 「咻～」
{ const prev = funWalkVel; funWalkVel = function () { const was = !!IT2.iceV, r = prev.apply(this, arguments); if (r && !was) itSfx('slide', null); return r; }; }
{ const prev = itSynth; itSynth = function (ac, out, t, kind) {
  if (kind === 'warn') { itTone(ac, out, t, 'square', 1250, 1250, 0.07, 0.07); itTone(ac, out, t + 0.12, 'square', 1250, 1250, 0.07, 0.07); }   // 被瞄準「嗶嗶」
  else if (kind === 'hit') { itNoise(ac, out, t, 0.09, 0.45, 'lowpass', 2200, 600); itTone(ac, out, t, 'sine', 240, 90, 0.16, 0.3); itTone(ac, out, t + 0.02, 'triangle', 1500, 1900, 0.08, 0.07); }   // 打中「啪」
  else if (kind === 'springOn') { for (let i = 0; i < 3; i++) itTone(ac, out, t + i * 0.07, 'sine', 260 + i * 140, 420 + i * 160, 0.07, 0.16); }   // 穿上彈簧鞋「咚咚咚↑」
  else if (kind === 'slide') { itNoise(ac, out, t, 0.55, 0.22, 'highpass', 4200, 1800); itTone(ac, out, t, 'sine', 1700, 1100, 0.4, 0.05); }   // 冰上滑「咻～」
  else return prev.apply(this, arguments);
}; }
// 死球、關掉道具模式：警告清掉
{ const prev = it2Clear; it2Clear = function () { for (const id of [...IT3.warn.keys()]) it3WarnGone(id); if (IT3.el) IT3.el.classList.remove('on'); IT3.warnOn = false; IT3.shake = null; return prev.apply(this, arguments); }; }
// 每格：警告圈、鏡頭震動（畫之前加偏移、畫完還原，不影響其他程式算鏡頭）
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) {
  if (prev) prev.apply(this, a);
  try {
    if (FUN.mode !== 'items') return; const now = performance.now(); it3Tick(now);
    const s = IT3.shake; if (!s) return; const u = (now - s.t0) / s.dur; if (u >= 1 || RP.on) { IT3.shake = null; return; }
    const k = s.amp * (1 - u) * (1 - u), o = IT3.camOff = new THREE.Vector3((Math.random() - 0.5) * 2 * k, (Math.random() - 0.5) * 2 * k, (Math.random() - 0.5) * k);
    camera.position.add(o); camera.updateMatrixWorld(true);
  } catch (e) { if (IT.dbg) console.error(e); }
}; }
{ const prev = scene.onAfterRender; scene.onAfterRender = function (...a) { if (prev) prev.apply(this, a); if (IT3.camOff) { camera.position.sub(IT3.camOff); camera.updateMatrixWorld(true); IT3.camOff = null; } }; }
// ===== 手機丟道具（2026-12-08 使用者第 3 項）：按住道具鍵＝拿出來、自動對準最近的對手；按著拖＝微調（往上拖丟遠、左右拖換邊）；放開就丟 =====
//   只點一下＝直接丟向最近的對手。只有水球、香蕉、冰凍彈要瞄準；其他道具照舊（點一下用）。電腦版不變
const IT3_THROWN = ['water', 'banana', 'ice'], IT3_DRAG_K = 0.03;   // 拖 1 px＝0.03 m
function it3NearFoe() {
  const team = itMyTeam(); if (team < 0) return null; let best = null, bd = 1e9;
  for (const id of VM.team[1 - team] || []) { const h = itHead(id, new THREE.Vector3()); if (!h) continue; const d = Math.hypot(h.x - walk.x, h.z - walk.z); if (d < bd) { bd = d; best = h; } }
  return best;
}
function it3AimClamp(lx, lz) { const s = vmSide(itMyTeam()); return [-s * clamp(-s * lx, 0.8, 9.3), clamp(lz, -4.3, 4.3)]; }
function it3AimW(kind) { const [wx, wz] = vmW(IT3.aim.lx, IT3.aim.lz); return new THREE.Vector3(wx, kind === 'water' ? 0.12 : 0.04, wz); }
{ const prev = itAimTarget; itAimTarget = function (kind) { if (IT3.aim && IT.hold) return { T: it3AimW(kind) }; return prev.apply(this, arguments); }; }
function it3PhoneDown(e) {
  if (!IT.el || !IT.el.classList.contains('phone')) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const kind = IT.hold || IT.have[0];
  if (!IT3_THROWN.includes(kind)) { if (IT.hold) itThrow(); else itUse(); return; }
  if (!IT.hold) { itUse(); if (!IT.hold) return; }
  IT3.aim = null; const f = it3NearFoe(), T = f || itAimTarget(kind).T, [lx, lz] = it3AimClamp(...vmL(T.x, T.z));
  IT3.aim = { lx, lz }; IT3.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx, lz };
  try { IT.el.setPointerCapture(e.pointerId); } catch (er) { /* 舊瀏覽器沒有也沒關係 */ }
}
function it3PhoneMove(e) {
  const d = IT3.drag; if (!d || e.pointerId !== d.id || !IT.hold) return;
  const dx = (e.clientX - d.x) * IT3_DRAG_K, dy = (e.clientY - d.y) * IT3_DRAG_K, v = typeof pfCam === 'function' && pfCam() ? pfDir(0) : camera.getWorldDirection(new THREE.Vector3()), n = Math.hypot(v.x, v.z) || 1, fx = v.x / n, fz = v.z / n;
  const ox = -fz * dx + fx * -dy, oz = fx * dx + fz * -dy, [a0, b0] = vmL(walk.x, walk.z), [a1, b1] = vmL(walk.x + ox, walk.z + oz);
  const [lx, lz] = it3AimClamp(d.lx + a1 - a0, d.lz + b1 - b0); IT3.aim = { lx, lz };
}
function it3PhoneUp(e) {
  const d = IT3.drag; if (!d || e.pointerId !== d.id) return; IT3.drag = null;
  if (IT.hold && IT3_THROWN.includes(IT.hold) && IT3.aim) { IT.aimT = it3AimW(IT.hold); itThrow(); }
  IT3.aim = null;
}
addEventListener('pointermove', it3PhoneMove); addEventListener('pointerup', it3PhoneUp); addEventListener('pointercancel', it3PhoneUp);
{ const prev = itHud; itHud = function () {   // 道具格一建立就接上（capture：比原本「點一下拿出、再點一下丟」先處理）
  const r = prev.apply(this, arguments); const el = IT.el;
  if (el && !el.dataset.it3) { el.dataset.it3 = '1'; el.addEventListener('pointerdown', it3PhoneDown, true); }
  return r;
}; }
{ const prev = it2Clear; it2Clear = function () { IT3.aim = null; IT3.drag = null; return prev.apply(this, arguments); }; }
// ===== 精華重播畫出新道具（2026-12-08 使用者第 4 項）=====
//   recFrame 多記：i＝冰 [x,z,大小,透明]、k＝煙牆每團 [x,y,z,大小]＋ko 透明、s＝被縮小 [id,倍數]、x＝人身上的特效（衝刺火、彈簧、磁力、暈眩星星）、
//   mb＝磁鐵吸球時「畫面上」球的位置、mm＝手上的磁鐵；重播時照著畫（跟 07-z-fun-items 的 f/b/w/v 同一套 itRpMesh）
{ const prev = recFrame; recFrame = function () {
  const F = prev.apply(this, arguments);
  if (FUN.mode !== 'items' || !F) return F;
  try {
    const it = F.it || { f: [], b: [], w: [], v: [] }; let add = false;
    if (IT2.ice.size) { it.i = [...IT2.ice.values()].map((p) => [itQ(p.x), itQ(p.z), itQ(p.k), itQ(p.mats[0].opacity)]); add = true; }
    const sm = IT2.smoke; if (sm) { it.k = sm.puffs.map((q) => [itQ(q.m.position.x), itQ(q.m.position.y), itQ(q.m.position.z), itQ(q.m.scale.x)]); it.ko = itQ(sm.mats[0].opacity); add = true; }
    const sk = [...IT2.sk].filter(([, k]) => k < 0.995).map(([id, k]) => [id, itQ(k)]); if (sk.length) { it.s = sk; add = true; }
    const x = []; for (const [k, m] of IT2.vis) if (m.visible) x.push([k.slice(-1), itQ(m.position.x), itQ(m.position.y), itQ(m.position.z), itQ(m.rotation.y), itQ(m.scale.x)]);
    if (x.length) { it.x = x; add = true; }
    const mv = IT2.magVis; if (mv && IT2.magShow && mv.t0) { it.mb = [itQ(IT2.magShow.x), itQ(IT2.magShow.y), itQ(IT2.magShow.z)]; add = true; }
    if (mv && mv.m && mv.m.parent) { const m = mv.m; it.mm = [itQ(m.position.x), itQ(m.position.y), itQ(m.position.z), itQ(m.quaternion.x), itQ(m.quaternion.y), itQ(m.quaternion.z), itQ(m.quaternion.w), itQ(m.scale.x)]; add = true; }
    if (add) F.it = it;
  } catch (e) { if (IT.dbg) console.error(e); }
  return F;
}; }
const IT3_RP = { smoke: null };
function it3RpSmokeMats() { return IT3_RP.smoke || (IT3_RP.smoke = [new THREE.MeshToonMaterial({ color: '#EEF1F6', gradientMap: IT_GRAD, transparent: true }), new THREE.MeshToonMaterial({ color: '#CDD3DD', gradientMap: IT_GRAD, transparent: true })]); }
{ const prev = updateReplay; updateReplay = function () {
  const r = prev.apply(this, arguments);
  try {
    if (!RP.on || !RP.A || !IT_RP.g) return r;
    const [f0] = rpFrameAt(RP.t), it = f0 && f0.it; if (!it) return r;
    (it.i || []).forEach((q, i) => { const g = itRpMesh('i' + i, () => { const mat = new THREE.MeshBasicMaterial({ map: itIceTex(), transparent: true, depthWrite: false }), d = new THREE.Mesh(new THREE.CircleGeometry(ICE_R, 48), mat); d.rotation.x = -Math.PI / 2; d.renderOrder = 3; return d; }); g.position.set(q[0], 0.035, q[1]); g.scale.set(q[2], q[2], 1); g.material.opacity = q[3]; });
    if (it.k) { const M = it3RpSmokeMats(); M.forEach((m) => { m.opacity = it.ko ?? 1; }); it.k.forEach((q, i) => { const m = itRpMesh('k' + i, () => new THREE.Mesh(IT2_PUFF, M[i % 2])); m.position.set(q[0], q[1], q[2]); m.scale.setScalar(q[3]); }); }
    (it.x || []).forEach((q, i) => { if (!IT2_MAKE[q[0]]) return; const m = itRpMesh('x' + i + q[0], () => IT2_MAKE[q[0]]()); m.position.set(q[1], q[2], q[3]); m.rotation.y = q[4]; m.scale.setScalar(q[5]); });
    if (it.mm) { const q = it.mm, m = itRpMesh('mm', () => itMesh('magnet')); m.position.set(q[0], q[1], q[2]); m.quaternion.set(q[3], q[4], q[5], q[6]); m.scale.setScalar(q[7]); }
    if (it.mb) { const vis = [...RP.ballsM.values()].filter((q) => q.visible); if (vis.length === 1) vis[0].position.set(it.mb[0], it.mb[1], it.mb[2]); }   // 磁鐵吸球：球畫在磁鐵前面（重播只有一顆球時）
  } catch (e) { /* 道具畫不出來不影響重播 */ }
  return r;
}; }
// 被縮小的人重播也縮小：跟現場一樣畫之前縮、畫完還原（it2Unscale）
{ const prev = it2Scale; it2Scale = function () {
  const r = prev.apply(this, arguments);
  try {
    if (!RP.on || !RP.A || FUN.mode !== 'items') return r;
    const [f0] = rpFrameAt(RP.t), L = f0 && f0.it && f0.it.s; if (!L) return r;
    for (const [id, k] of L) { const av = RP.actors.get(id); if (!av || !av.g) continue; IT2.scaled.push([av.g, av.g.scale.clone()]); av.g.scale.multiplyScalar(k); av.g.updateMatrixWorld(true); }
  } catch (e) { /* 不影響重播 */ }
  return r;
}; }

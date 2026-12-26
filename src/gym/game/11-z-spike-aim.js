// ---- 扣球空中瞄準圈（12-19 玩家匿名建議「攻擊是要瞄準球還是瞄準地板？都是靠感覺在抓球」→ 使用者選「空中瞄準圈」）
//   扣球落點本來就是瞄地板：左右＝面向（準星）方向，遠近＝碰球那一刻低頭多少（vbHitAttack：平視網後 6.6 m、往下看約 35 度＝網後 2 m）。
//   起跳後到碰球前，在對面場上畫「現在打下去會落的地方」（跟 vbHitAttack 同一套算法，不含打不準、用力過猛的誤差）；出界、標誌桿外＝灰色。
//   樣子跟發球瞄準圈同一張圖（vbAimTex）、一樣大，不擴散；只畫在自己畫面，不送給別人。每格由 vbAimRing 呼叫（伺服器核心不會帶到）
// 12-24 使用者「舉球吊球能不能決定要吊哪裡」：以前固定落在三米線附近 → 看哪裡就吊哪裡，跟扣球同一套手感：
//   左右＝面向（看左邊吊左邊；面向標誌桿或背對網子也算，最多到邊線內 0.6 m）；遠近＝低頭多少（平視 6.6 m，越往下看越近，最近 1.2 m）；
//   抬頭看著球＝沒有特別瞄遠近，照舊落在三米線附近。p＝球的位置；回傳對面離網幾公尺、球場左右座標
function vbDumpSpot(ct, p) {
  const sg = Math.sign(ct.lx) || 1, [plx, plz] = toLocalOf(ct.c, p.x, p.z), [wx, wz] = toLocalOf(ct.c, walk.x, walk.z), [ax, az] = toLocalOf(ct.c, walk.x - Math.sin(walk.yaw), walk.z - Math.cos(walk.yaw));
  const up = clamp((walk.pitch - 0.05) / 0.3, 0, 1), x = Math.max(0, (-walk.pitch - 0.05) / 0.55), dep = up > 0 ? 6.6 - 3.6 * up * up * (3 - 2 * up) : Math.max(1.2, 6.6 - 4.6 * x);
  const side = az - wz, k = Math.min(Math.abs(side) / Math.max(0.05, Math.abs(ax - wx)) * (Math.abs(plx) + dep), 8 - 5 * up);
  return { dep, lz: clamp(plz + Math.sign(side) * k, -3.9, 3.9), sg };
}
// 舉球員跳起來、第二球：按了吊球（球還沒到手上，這段還可以改），或還沒按（按住蓄力要扣球就不算）→ 畫吊球會落的地方
function vbDumpAimCalc() {
  if (!walk.air || walk.air.block || walk.setAim || walk.setQ || walk.hold || walk.jserve || walk.serve || walk.charge || RP.on) return null;
  const s = walk.swing; if (s && (s.done || !s.dump)) return null;
  const ct = vbCourt(); if (!ct || Math.abs(ct.lx) >= 4.5 || (!s && (!vbIsSetter() || (VM.on && !vmSecond())))) return null;
  const b = balls.find((o) => o.rest < 0.3 && o.m.position.y > 1.6 && Math.hypot(o.m.position.x - walk.x, o.m.position.z - walk.z) < 3.2); if (!b) return null;
  const D = vbDumpSpot(ct, b.m.position), [tx, tz] = toWorldOf(ct.c, -D.sg * D.dep, D.lz); return { tx, tz, inside: true };
}
function vbSpikeAimCalc() {
  const gd = !walk.air && typeof pfCam === 'function' && pfCam() && VM.phase === 'rally' && !walk.recv && pfMine();   // 手感試玩版：舉給我的球，助跑時就先畫，起跳前就能瞄好
  if ((!walk.air && !gd) || (walk.air && walk.air.block) || walk.setAim || walk.hold || walk.jserve || walk.serve || RP.on) return null;   // 只有起跳攻擊：攔網、舉球、發球不畫
  if (walk.swing && walk.swing.done) return null;   // 打出去了就收掉
  const ct = vbCourt(); if (!ct) return null;
  if (!gd && !balls.some((b) => b.rest < 0.3 && b.m.position.y > 1.6 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) < 3.2)) return null;   // 旁邊有球可以打才畫
  const sg = Math.sign(ct.lx) || 1, H = vbHand(), fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  const down = clamp((-walk.pitch - 0.05) / 0.55, 0, 1), depth = Math.min(6.6, 6.6 - 4.6 * down);
  const [lx] = toLocalOf(ct.c, walk.x, walk.z), [ax] = toLocalOf(ct.c, walk.x + fx, walk.z + fz), dlx = ax - lx;
  if (dlx * -sg <= 0.12) return null;   // 沒有面向對面
  const dist = Math.min(20, (Math.abs(lx) + depth) / Math.abs(dlx)), tx = H.x + fx * dist, tz = H.z + fz * dist;
  const [hlx, hlz] = toLocalOf(ct.c, H.x, H.z), [tlx, tlz] = toLocalOf(ct.c, tx, tz);
  const netZ = hlz + (tlz - hlz) * (hlx / ((hlx - tlx) || 1e-6)), ant = Math.abs(netZ) > 4.5 - BALL_R;   // 從標誌桿外過網＝犯規
  return { tx, tz, inside: Math.sign(tlx) === -sg && Math.abs(tlx) <= 9 && Math.abs(tlz) <= 4.5 && !ant };
}
function vbSpikeAimMake() {
  if (VB.spkAim) return VB.spkAim;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: vbAimTex(true), transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 3;
  const g = new THREE.Group(); g.add(m); g.visible = false; scene.add(g); return (VB.spkAim = g);
}
function vbSpikeAim() {
  const a = vbDumpAimCalc() || (walk.swing && walk.swing.dump ? null : vbSpikeAimCalc());   // 舉球員第二球：還沒蓄力＝畫吊球的落點；按住蓄力＝換成扣球的
  if (!a) { if (VB.spkAim) VB.spkAim.visible = false; return; }
  const g = vbSpikeAimMake(), m = g.children[0];
  if (g.userData.ok !== a.inside) { g.userData.ok = a.inside; m.material.map = vbAimTex(a.inside); m.material.needsUpdate = true; }
  const k = clamp(Math.hypot(camera.position.x - a.tx, camera.position.z - a.tz) / 4.5, 1, 4), s = 1 + (k - 1) * 0.6;   // 遠的時候放大一點（看過去很扁）
  m.rotation.z = performance.now() / 2600; m.scale.setScalar(s);
  g.position.set(a.tx, 0.025, a.tz); vbTiltToCam(g, a.tx, a.tz, 0.5 * s, 0.025); g.visible = true;
}

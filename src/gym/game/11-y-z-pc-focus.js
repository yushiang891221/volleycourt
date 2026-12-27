// ---- 電腦第三人稱的聚焦鏡頭（2026-12-27 使用者「如果電腦版第三人稱也做這種聚焦鏡頭的功能呢」→「做，上測試站」）
//   按住接球、舉球、攔網、跳發的球往下掉、扣球起跳：鏡頭往前推近一點，碰到球停 0.25 秒看清楚，再慢慢放回來
//   電腦用滑鼠瞄準、準心固定在畫面正中間 → 只沿著「鏡頭到準心」那條線往前推＋視野收窄，準心指的那條線完全不變；不轉方向、不搶滑鼠
//   球會被推到畫面外就不推那麼多。只動畫這一格用的鏡頭（tpEnd 會還原，含視野）；判定、瞄準、送出去的資料都不變。手機、平板不用這個（11-y-phone-feel.js）
var PCF = { k: 0, v: 0, at: 0 };
const PCF_ON = !matchMedia('(pointer: coarse)').matches;
const PCF_C = { push: 0.2, lens: 0.24, recv: 0.8, set: 0.18, block: 0.9, spike: 0.85, serve: 0.8 };   // push＝往準心推幾成、lens＝視野收窄幾成（推滿時）；下面五個＝每個動作推滿幾成。舉球只推一點：推多了看不到隊友（手機 12-27 量過）
function pcfWant() {   // 回傳 [想推多少 0～1, 看哪顆球]；-1＝維持現在這樣（剛碰到球）
  if (VM.on ? !VM.c || TUT_COACH.demoS || roomSpectator() || vmTeamOf(vmMe()) < 0 : !pfPrac()) return [0, null];
  const js = walk.jserve && walk.jserve.ball && !walk.jserve.hit ? walk.jserve : null, C = PCF_C;
  if (js) return [js.v0 && js.v0.y < 9.8 * (js.t - JS_REL) ? C.serve : 0, js.ball.position];   // 往上拋的時候先看球，往下掉才推
  const q = pfBall(), b = q && balls.includes(q) && q.rest < 0.3 ? q : null; if (!b) return [0, null];
  if (b.mine) return [performance.now() - b.mineT < 250 ? -1 : 0, null];
  const p = b.m.position, a = walk.air, j = walk.jumpPrep, R = walk.recv, d = Math.hypot(p.x - walk.x, p.z - walk.z);
  if (pfPh() !== 'rally' || walk.jserve || walk.dive || walk.down > 0 || walk.hold) return [0, p];
  if (R) return [R.hold ? C.recv * (0.4 + 0.6 * clamp((11 - d) / 7, 0, 1)) : 0, p];
  if (walk.setAim || walk.setQ) return [C.set, p];
  if ((a && a.block && !a.pan) || (j && j.kind === 'block')) return [C.block, p];
  if ((a && !a.block && !a.serve) || (j && !j.set)) { const c = pfCt(), my = toLocalOf(c.c, p.x, p.z)[0] * c.sg > -0.3; return [d < 5 && my ? C.spike : 0, p]; }   // 起跳扣球：球在自己這邊、離我不遠
  return [0, p];
}
function pcfFit(k, p, L) {   // 球要留在畫面裡：從想推的量往下找，本來就看不到球就不推
  if (!p) return k; const v = p.clone().sub(camera.position).applyQuaternion(camera.quaternion.clone().invert()), T = Math.tan(camera.fov * Math.PI / 360);
  for (; k > 0.01; k -= 0.05) { const z = -v.z - PCF_C.push * k * L, h = T * (1 - PCF_C.lens * k) * z; if (z > 0.6 && Math.abs(v.y) < h * 0.86 && Math.abs(v.x) < h * camera.aspect * 0.9) return k; }
  return 0;
}
function pcFocus(dt, to) {   // tpBegin 擺好鏡頭之後呼叫；to＝鏡頭正中間對著的那一點
  if (!PCF_ON) return; const now = performance.now(); if (now - PCF.at > 400) PCF.k = PCF.v = 0; PCF.at = now;
  const [w, p] = VBSettings.values.focusPc === false ? [0, null] : pcfWant(), L = camera.position.distanceTo(to), T = w < 0 ? PCF.k : pcfFit(w, p, L);
  const r = T > PCF.k ? (walk.air && walk.air.block ? 11 : 8) : 5.5, x = PCF.k - T, q = (PCF.v + r * x) * dt, e = Math.exp(-r * dt); PCF.v = (PCF.v - r * q) * e; PCF.k = clamp(T + (x + q) * e, 0, 1);   // 有起步有減速，張數多少都一樣快
  if (!T && PCF.k < 1e-3) { PCF.k = PCF.v = 0; return; }
  camera.position.lerp(to, PCF_C.push * PCF.k); TP.saved.fov = camera.fov;
  camera.fov = Math.atan(Math.tan(camera.fov * Math.PI / 360) * (1 - PCF_C.lens * PCF.k)) * 360 / Math.PI; camera.updateProjectionMatrix();
}

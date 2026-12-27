// 電腦第三人稱的推近鏡頭（src/gym/game/11-y-z-pc-focus.js，2026-12-27）：準心那條線不能變、球要留在畫面裡、關掉就跟原本一樣、手機不用、畫完要還原
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert'), root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), src = read('src/gym/game/11-y-z-pc-focus.js'), vc = read('src/gym/game/11-volley-control.js'), st = read('js/settings.js');
const pass = (t) => console.log('PASS ' + t);
(async () => {
  const THREE = await import('three');
  const make = (coarse) => {
    const W = { x: 3, z: 0, yaw: Math.PI / 2, pitch: 0.05 }, T = { t: 1e5 }, ball = { m: { position: new THREE.Vector3(0, 2, 0) }, rest: 0, mine: false, mineT: 0 }, vals = { focusPc: true }, TP = {}, E = {
      THREE, walk: W, VM: { on: true, c: { id: 'c' }, phase: 'rally', ball }, TUT_COACH: {}, TP, balls: [ball], VBSettings: { values: vals }, performance: { now: () => T.t }, matchMedia: () => ({ matches: coarse }), camera: new THREE.PerspectiveCamera(85, 16 / 9, 0.05, 100),
      clamp: (v, a, b) => Math.min(b, Math.max(a, v)), roomSpectator: () => false, vmTeamOf: () => 0, vmMe: () => 'me', pfPrac: () => null, pfBall: () => E.VM.ball, pfPh: () => E.VM.phase, pfCt: () => ({ c: 'c', sg: 1 }), toLocalOf: (c, x, z) => [x, z] };
    const F = new Function(...Object.keys(E), src + '\nreturn { PCF, PCF_C, pcFocus, pcfWant };')(...Object.values(E));
    const draw = (dt = 1 / 60) => {   // 跟 tpBegin 一樣擺，回傳擺好前後差多少
      T.t += dt * 1000; const e = new THREE.Vector3(W.x, 1.65, W.z), cp = Math.cos(W.pitch), f = new THREE.Vector3(-Math.sin(W.yaw) * cp, Math.sin(W.pitch), -Math.cos(W.yaw) * cp), pos = e.clone().addScaledVector(f, -3), to = e.clone().addScaledVector(f, 2.5);
      pos.y += 0.85; pos.x += Math.cos(W.yaw) * 0.6; pos.z -= Math.sin(W.yaw) * 0.6; E.camera.fov = 85; E.camera.updateProjectionMatrix(); E.camera.position.copy(pos); E.camera.lookAt(to); const q0 = E.camera.quaternion.clone(); TP.saved = {}; F.pcFocus(dt, to);
      E.camera.updateMatrixWorld(true); const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(E.camera.quaternion), off = (p) => p.clone().sub(E.camera.position).cross(fw).length(), s = ball.m.position.clone().project(E.camera);
      return { k: F.PCF.k, line: Math.max(off(pos), off(to)), turn: q0.angleTo(E.camera.quaternion), move: pos.distanceTo(E.camera.position), fov: E.camera.fov, saved: TP.saved.fov, x: s.x, y: s.y };
    };
    return { W, T, E, F, ball, vals, draw };
  };
  const ACTS = { 接球: { recv: { hold: true } }, 舉球: { setAim: {} }, 攔網: { air: { block: true } }, 扣球: { air: { block: false } } };
  for (const [n, a] of Object.entries(ACTS)) {
    const w = make(false); Object.assign(w.W, a); let r, big = 0, last = 0;
    for (let i = 0; i < 90; i++) { w.ball.m.position.set(0.8, 2.2, 0.3); r = w.draw(); big = Math.max(big, Math.abs(r.k - last)); last = r.k; assert(r.line < 1e-6 && r.turn < 1e-6, n + '：準心那條線跑掉了'); }
    const want = w.F.PCF_C[{ 接球: 'recv', 舉球: 'set', 攔網: 'block', 扣球: 'spike' }[n]]; assert(r.k > want * 0.9 && r.k <= want + 1e-6, `${n}：推到 ${r.k}，要 ${want}`); assert(big < 0.09, `${n}：一格跳 ${big}，太快`); assert.equal(r.saved, 85, n + '：要記住原本的視野');
    w.ball.mine = true; w.ball.mineT = w.T.t; const at = r.k; for (let i = 0; i < 12; i++) r = w.draw(); assert(r.k > at * 0.95, n + '：碰到球要停一下'); for (let i = 0; i < 120; i++) r = w.draw(); assert(r.k === 0 && r.move === 0 && r.fov === 85, n + '：碰完要放回原本的樣子');
  }
  pass('接、舉、攔、扣都會推近、碰完放回；準心那條線不變、方向不轉、沒有跳一下');
  { const w = make(false); w.W.recv = { hold: true }; let n = 0; for (let i = 0; i < 90; i++) { const t = i / 60; w.ball.m.position.set(-6 + 5.6 * t, 2 + 6 * t - 4.9 * t * t * 0.9, 0.5); const r = w.draw(); if (r.k > 0.15) { n++; assert(Math.abs(r.x) < 1 && Math.abs(r.y) < 1, `第 ${i} 格球被推到畫面外（${r.x.toFixed(2)}, ${r.y.toFixed(2)}）`); } } assert(n > 20); }
  { const w = make(false); w.W.recv = { hold: true }; w.ball.m.position.set(3, 8, 0); let r; for (let i = 0; i < 60; i++) r = w.draw(); assert.equal(r.k, 0, '球在很高看不到的地方：不推'); }
  pass('球在畫面裡才推，推近時球不會跑出畫面');
  { const w = make(false); w.vals.focusPc = false; w.W.recv = { hold: true }; for (let i = 0; i < 60; i++) { const r = w.draw(); assert(r.k === 0 && r.move === 0 && r.fov === 85 && r.saved === undefined); } }
  { const w = make(true); w.W.recv = { hold: true }; for (let i = 0; i < 60; i++) { const r = w.draw(); assert(r.move === 0 && r.fov === 85); } }
  { const w = make(false); for (const s of [{}, { hold: {} }, { dive: {}, recv: { hold: true } }, { down: 1 }]) { for (const k of ['hold', 'dive', 'recv', 'down']) delete w.W[k]; Object.assign(w.W, s); for (let i = 0; i < 40; i++) assert.equal(w.draw().k, 0, '平常、拿球、撲救不推：' + JSON.stringify(s)); } w.W.recv = { hold: true }; delete w.W.down; w.E.VM.phase = 'dead'; for (let i = 0; i < 40; i++) assert.equal(w.draw().k, 0, '死球不推'); }
  // 發球（使用者 12-27「就是電腦的發球不用聚焦」）：站著發、飄球、跳發，拿球、蓄力、拋起、打到、碰到球那 0.25 秒全程 0；接著馬上接球、扣球要從 0 慢慢推，不能跳一下
  for (const [n, a] of [['接球', { recv: { hold: true } }], ['扣球', { air: { block: false } }]]) for (const phase of ['serve', 'rally']) for (const kind of ['站著發', '跳發', '舊的發球']) {
    const w = make(false), b = { position: new THREE.Vector3(2.4, 3, 0) }, jump = kind === '跳發', S = kind === '舊的發球' ? 'serve' : 'jserve'; let r; const same = (t) => assert(r.k === 0 && r.move === 0 && r.fov === 85 && r.saved === undefined, `${kind}${t}：鏡頭要跟平常一樣（${phase}）`);
    w.E.VM.phase = phase; w.W.hold = {}; for (let i = 0; i < 40; i++) { if (i === 20) w.W.tossChg = {}; r = w.draw(); same('拿球、蓄力'); } w.W.hold = w.W.tossChg = null;
    w.W[S] = { ball: b, v0: { y: 8 }, t: 0 }; for (let i = 0; i < 110; i++) { w.W[S].t = i / 60; if (jump && i === 70) w.W.air = { block: false, serve: true }; r = w.draw(); same('拋球'); }
    w.W[S].hit = true; w.ball.mine = true; w.ball.mineT = w.T.t; w.ball.m.position.set(1.5, 3, 0); w.E.VM.phase = 'rally'; for (let i = 0; i < 8; i++) { r = w.draw(); same('打出去'); }
    w.W[S] = null; for (let i = 0; i < 20; i++) { r = w.draw(); same('打完'); } w.W.air = null; for (let i = 0; i < 5; i++) { r = w.draw(); same('落地'); }
    w.ball.mine = false; w.ball.m.position.set(0.8, 2.2, 0.3); Object.assign(w.W, a); let last = 0; for (let i = 0; i < 90; i++) { r = w.draw(); assert(Math.abs(r.k - last) < 0.09, `${kind}完馬上${n}：一格跳 ${r.k - last}`); last = r.k; } assert(last > 0.6, `${kind}完${n}照樣要推近`);
  }
  pass('設定關掉、手機平板、平常走動、死球、所有發球全程：跟原本一模一樣');
  assert.match(vc, /if \(S0\.fov\) \{ camera\.fov = S0\.fov; camera\.updateProjectionMatrix\(\); \}/); assert.match(vc, /camera\.lookAt\(to\); if \(typeof pcFocus === 'function'\) pcFocus\(dt, to\);/);
  assert.match(st, /focusPc:true/); assert.match(st, /'focusPc'[^\]]*\]\) if \(typeof raw\[k\]==='boolean'\)/); assert.match(st, /matches\?'':check\('focusPc'/); assert(read('gym.html').includes('function pcFocus('));
  pass('畫完還原視野；設定有開關、存得住、手機不顯示；gym.html 有打包進去');
})().catch((e) => { console.error(e); process.exit(1); });

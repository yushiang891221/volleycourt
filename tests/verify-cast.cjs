// 12-25 觀眾席自動導播（src/gym/game/07-z-cup-z-cast.js）
//   照流程表切：發球在後面看、接起來換場邊主鏡頭就不再切、長來回才切一次網邊、局末點換一台、重播播完近拍得分隊；每一台球都在畫面裡；對手失誤送分近拍得分那隊、有重播時不搶、第一球等很久也不會一直近拍；
//   全場鏡頭在電腦、手機橫拿、平板的畫面比例都裝得下兩邊的人和高球；‹ › 走一圈有自動導播、全場、原本三個位子；
//   滑鼠不動會收按鈕，但主辦的「不等了，直接開打」「判沒來的隊棄賽」和比分不能收；示範不連房間
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const src = rd('07-z-cup-z-cast.js'), cw = rd('07-z-cup-watch.js'), go = rd('07-z-cup-go.js');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href);
  let now = 0; const cls = new Set(), log = [], on = {};
  const pos = {}; for (const t of [0, 1]) for (let k = 0; k < 6; k++) pos[`ai${t}${k}`] = [(t ? 1 : -1) * (k < 3 ? 2.5 : 6.5), (k % 3 - 1) * 3]; pos.ai00 = [-10.4, 3];
  const css = { textContent: '' };
  const env = (query, watch) => ({
    THREE, location: { search: query }, CUP_WATCH: watch, performance: { now: () => now }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), mapSoft: () => false, MAPX: { kind: 'arena' }, BRK: { on: false }, CW: { view: 0, fov: 0 },
    VM: { on: true, host: false, phase: 'idle', srvId: 'ai00', sc: [0, 0], team: [[0, 1, 2, 3, 4, 5].map((k) => 'ai0' + k), [0, 1, 2, 3, 4, 5].map((k) => 'ai1' + k)] },
    camera: new THREE.PerspectiveCamera(48, 16 / 9, 0.05, 600), emoAvOf: (id) => (pos[id] ? { g: { position: { x: pos[id][0], z: pos[id][1] } } } : null), vmServer: () => 'ai00',
    document: { body: { classList: { toggle: (c, v) => { v ? cls.add(c) : cls.delete(c); }, remove: (c) => cls.delete(c), add: (c) => cls.add(c) } }, getElementById: () => null, createElement: () => css, head: { append() {} }, addEventListener() {} },
    addEventListener: (t, f) => { on[t] = f; }, window: {}, E0: { touch: [] },
  });
  const mk = (query = '?watch=1', watch = true) => { const E = env(query, watch); return { E, ...new Function(...Object.keys(E), `let hlRally = () => E0.touch, hlOnPoint = (...a) => { log.push(['hl', a.length]); }, vmWhistle = () => { log.push(['wh']); }; const log = [];\n${src}\nreturn { castStep, castShot, castFit, castMain, castSet, castSrvPos, CAST, CAST_VIEW, CAST_DEMO, castDemoStep, castCams, castPlan, castBig, log, point: (...a) => hlOnPoint(...a), whistle: () => vmWhistle() };`)(...Object.values(E)) }; };
  // ---- 一分一分走：記下每一次切鏡頭
  const M = mk(), V = M.E.VM, move = on.pointermove; let last = ''; const cuts = []; M.castSet(true);
  let cam = ''; const run = (sec) => { for (let i = 0; i < sec * 50; i++) { now += 20; const p0 = M.E.camera.position.clone(); M.castStep(0.02, 0); if (M.CAST.shot !== last) { last = M.CAST.shot; cuts.push([last, V.phase]); } else if (last === 'full' && M.CAST.cam === cam) assert(p0.distanceTo(M.E.camera.position) < 1e-6, '攝影機的位置不動'); cam = M.CAST.cam; } };
  run(1); V.phase = 'serve'; run(10.5); assert.deepEqual(cuts, [['full', 'idle'], ['srv', 'serve'], ['full', 'serve']], '第一球等 10 秒：近拍幾秒就回全場');
  M.whistle(); run(1); V.phase = 'rally'; V.ball = { m: { position: new THREE.Vector3(9, 5, 0) } }; run(12); assert.equal(cuts.length, 3, '發球和來回不切近拍');
  M.point(1, '發球出界', null); V.phase = 'dead'; now += 1; run(0.8); assert.equal(last, 'full', '先看完球落地'); run(2.3); assert.equal(last, 'team', '失誤送分：近拍得分那隊');
  assert(M.E.camera.position.x > 0, '拍的是得分的右隊'); V.phase = 'serve'; run(0.02); assert.equal(last, 'srv', '擺好發球直接切，不先閃一下別台'); run(1);
  { const s = pos.ai00, c = new THREE.Vector3(s[0], 1.3, s[1]).project(M.E.camera); assert(Math.abs(c.x) < 0.2 && Math.abs(c.y) < 0.3, '發球的人在畫面中間'); }
  for (const [x, z] of [[-10.4, 4], [10.4, -4.4], [8, 0], [-12, 1]]) { const c = M.castSrvPos(x, z); assert(Math.abs(c[2]) >= 6.4, '近拍鏡頭在邊線外，隊友不會走到鏡頭前面'); const k = (4.5 - z) / (c[2] - z); assert(k >= 1 || Math.abs(x) < 9 || Math.abs(x + (c[0] - x) * k) > 8.4, '從鏡頭到發球的人中間不穿過場內'); }
  M.whistle(); run(0.02); assert.equal(last, 'full', '一吹哨馬上回全場（電腦最快 0.5 秒就發）'); V.phase = 'rally'; run(3); const n = cuts.length;
  M.point(0, '落地得分', 'ai03', 'spike'); V.phase = 'dead'; run(6); assert.equal(cuts.length, n, '有重播：不搶鏡頭'); V.phase = 'serve'; run(1); assert.equal(last, 'srv');
  V.phase = 'rally'; run(0.02); assert.equal(last, 'full', '哨音漏收、球已經發出去：馬上回全場');
  M.E.BRK.on = true; V.phase = 'serve'; run(2); assert.equal(last, 'full', '局間休息：全場'); M.E.BRK.on = false; V.phase = 'over'; run(1); assert.equal(last, 'full');
  assert.deepEqual(M.log, [['wh'], ['hl', 4], ['wh'], ['hl', 4]], '原本的得分、哨音照樣有做');
  // 「全場」：整場都不切近拍
  { const F = mk(); F.E.VM.phase = 'serve'; for (let i = 0; i < 100; i++) { now += 20; F.castStep(0.02, 1); assert.equal(F.CAST.shot, 'full'); } }
  // ---- 流程表：一球一球走，每次切都有理由
  { const Q = mk(), v = Q.E.VM, T = Q.E.E0; Q.castSet(true); v.to = 25; v.ball = { m: { position: new THREE.Vector3(2, 3, 0) } }; let seq = [], prev = '';
    const go = (sec) => { for (let i = 0; i < sec * 50; i++) { now += 20; Q.castStep(0.02, 0); const c = Q.CAST.shot === 'full' ? Q.CAST.cam : Q.CAST.shot; if (c !== prev) { seq.push(c); prev = c; } } };
    const point = (touches, rp) => { seq = []; v.phase = 'serve'; T.touch = []; go(2.5); Q.whistle(); go(0.6); v.phase = 'rally'; T.touch = [{ k: 'serve', team: 0 }]; go(1); for (const [k, team] of touches) { T.touch.push({ k, team }); go(0.8); } Q.point(0, 'x', rp ? 'ai03' : null, 'spike'); v.phase = 'dead'; go(rp ? 1 : 2.5); if (rp) { now += 6000; go(1.2); } return seq.filter((q, i) => i || q !== 'team').join(' '); };
    const a = [['bump', 1], ['set', 1], ['spike', 1]], b = [['bump', 0], ['set', 0], ['spike', 0]]; point(a, true);
    assert.match(point(a, true), /^srv behind main team$/, '普通一球：近拍發球 → 後面 → 主鏡頭 → 重播完近拍得分隊');
    assert.match(point([], true), /^srv behind team$/, 'ACE：一直在發球的人後面看到落地');
    assert.match(point([...a, ...b, ...a, ...b, ...a], false), /^srv behind main net team$/, '長來回只多切一次網邊');
    v.sc = [24, 20]; assert.match(point(a, false), /^srv front main team$/, '局末點：從接發球那隊後面看'); v.sc = [24, 24]; assert.equal(Q.castBig(), false); v.sc = [25, 24]; assert.equal(Q.castBig(), true); v.sc = [0, 0];
    v.phase = 'serve'; go(0.1); Q.E.BRK.on = true; seq = []; prev = ''; go(26); assert.equal(seq.join(' '), 'high behind corner high', '暫停：8 秒一個'); }
  // 每一台：電腦、手機橫拿、平板，球在場上各處都在畫面裡；鏡頭在擋板裡面、大記分板下面
  for (const asp of [16 / 9, 19.5 / 9, 4 / 3]) for (const s of [1, -1]) for (const e of [1, -1]) { const Q = mk(); Q.E.camera.aspect = asp; Q.castSet(true); Q.E.VM.phase = 'rally'; Q.E.VM.ball = { m: { position: new THREE.Vector3() } }; now += 20; Q.castStep(0.02, 0);
    for (const [n, c] of Object.entries(Q.castCams(s, e))) { assert(Math.abs(c.p[0]) < 21 && Math.abs(c.p[2]) <= 21 && c.p[1] < 10.6, n);
      for (const [x, y, z] of [[-9, 1, 3], [9, 1, -3], [0, 6, 0], [-6, 4, -4], [6, 4, 4], [3, 2.6, 0]]) { Object.assign(Q.CAST, { pin: n, side: s, end: e }); Q.E.VM.ball.m.position.set(x, y, z); for (let i = 0; i < 150; i++) { now += 10; Q.castStep(0.02, 0); } Q.E.camera.updateMatrixWorld(); const q = new THREE.Vector3(x, y, z).project(Q.E.camera); assert(q.z < 1 && Math.abs(q.x) < 0.98 && Math.abs(q.y) < 0.98, `${n} 比例 ${asp.toFixed(2)} 邊 ${s} 端 ${e}：球 ${[x, y, z]} 在畫面外 ${q.x.toFixed(2)},${q.y.toFixed(2)}`); } } }
  // ---- 畫面比例：電腦、手機橫拿、平板、超寬
  for (const asp of [16 / 9, 19.5 / 9, 4 / 3, 21 / 9]) {
    const c = new THREE.PerspectiveCamera(48, asp, 0.05, 600); c.position.set(...M.castMain()); c.lookAt(0, 2.4, 0); c.fov = M.castFit(c.position, new THREE.Vector3(0, 2.4, 0), M.CAST_VIEW, asp, 24); c.updateProjectionMatrix(); c.updateMatrixWorld();
    for (const p of M.CAST_VIEW) { const q = new THREE.Vector3(...p).project(c); assert(Math.abs(q.x) <= 0.95 && Math.abs(q.y) <= 0.95, `比例 ${asp.toFixed(2)}：${p} 在畫面外`); }
    assert(c.fov < 72, '不會廣到變形');
  }
  // ---- 收按鈕：3 秒不動才收，動一下就回來；主辦的按鈕、比分一律留著
  now += 5000; M.castStep(0.02, 0); assert(cls.has('cast-idle')); move(); M.castStep(0.02, 0); assert(!cls.has('cast-idle'), '動一下就回來');
  assert.match(css.textContent, /cast-idle \.w-menu/); assert.doesNotMatch(css.textContent, /#cw-bar/, '五種看法那條不整條藏掉（12-26 使用者找不到）'); assert.doesNotMatch(css.textContent, /cup-go|vm-hud \{|#vm-hud/, '主辦按鈕、計分板不能收');
  assert.match(go, /box\.id = 'cup-go-box'/); assert.match(go, /document\.body\.append\(box\)/, '主辦按鈕直接掛在 body，不會跟著別的東西一起收'); assert.match(cw, /CW\.goT = setInterval\(\(\) => \{[^\n]*cupGoBtn\(!played, true\); \}, 1000\);/);
  // ---- ‹ ›：自動導播 → 全場 → 原本三個位子；進來先坐原本的位子
  { const cut = (n) => { const i = cw.indexOf('function ' + n + '('); return cw.slice(i, cw.indexOf('\n}', i) + 2); }, sat = [], set = [], b = {}, CW = { view: +cw.match(/const CW = \{[^}]*view: (\d)/)[1], ui: { querySelectorAll: () => [0, 1, 2, 3, 4].map((i) => ({ setAttribute: (n, v) => { if (v) b.on = i; } })) } };
    const view = new Function('CW', 'cwSeats', 'cwSit', 'castSet', cut('cwView') + 'return cwView;')(CW, () => [1, 2, 3], (k) => sat.push(k), (v) => set.push(v));
    assert.equal(CW.view, 2, '進來先坐原本的一樓側邊（預設用哪個等使用者決定）'); view(1); assert.equal(b.on, 1); view(0); assert.equal(b.on, 0); view(-1); assert.equal(CW.view, 4); assert.deepEqual([sat, set], [[0, 0, 2], [true, true, false]]); view(5); assert.equal(CW.view, 0); }
  assert.match(cw, /vbParts\(dt\);/, '觀眾席也要清擊球粒子');
  assert.match(cw, /\['自動導播', '全場', \.\.\.cwSeats\(\)\.map/, '五種看法直接排出來'); assert.match(cw, /cwView\(Number\(b\.dataset\.cw\)\)/, '按哪個就換哪個'); assert.match(cw, /cw-idle #cw-bar button\[aria-pressed=false\] \{ display: none; \}/, '沒動時留現在這一種的名字');
  // ---- 示範只在 ?cast=1，不能跟房間、積分賽混在一起；平常的比賽不掛任何東西
  assert.equal(mk('?cast=1&mode=6v6&map=beach', false).CAST_DEMO, true); for (const q of ['?cast=1&room=AB12', '?cast=1&ranked=1', '?practice=1&cast=1', '?mode=2v2', '']) assert.equal(mk(q, false).CAST_DEMO, false, q);
  for (const k of Object.keys(on)) delete on[k]; mk('?ranked=1&room=X', false); assert.deepEqual(Object.keys(on), [], '一般比賽不聽任何東西');
  assert.match(rd('16-venues-and-small-team-ai.js'), /else if \(CAST_DEMO\) castDemo\(\);/);
  console.log('PASS cast：照流程表切、每一台都拍得到球、吹哨回全場、失誤送分近拍、有重播不搶、四種畫面比例都裝得下、主辦按鈕和比分不收、示範不連房間');
})().catch((e) => { console.error('FAIL cast', e); process.exit(1); });

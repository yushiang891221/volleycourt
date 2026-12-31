'use strict';
// 12-30 使用者「我覺得舉球輔助改三段 1全輔助 現在正式的 2半輔助 3關輔助 預設關輔助 玩家可以自己選」；12-30 晚「舉球沒有特別選的就預設半自動」：設定三選一、沒自己選過＝半、舊存檔升上來也是半；「關」這一種（src/gym/game/11-y-z-set-raw.js）
//   球照轉的方向、抬的高低、按的力道飛，畫面上的落點跟真的一樣；不修、不帶人跑；圈畫在要站的地方；選單三種輪流、舊存檔接得上
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), { engine, source, constSource } = require('./tutorial-engine.cjs');
const file = (n) => fs.readFileSync(path.join(__dirname, '..', n), 'utf8'), D = 180 / Math.PI;
{ // 設定
  const st = file('js/settings.js'), open = (hostname, coarse, raw) => { const store = { 'vb.settings': raw }, w = {}; vm.runInNewContext(st, { window: w, location: { hostname, search: '' }, matchMedia: () => ({ matches: coarse }), localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, document: { addEventListener() {}, body: { classList: { toggle() {} } } }, navigator: {}, innerWidth: 852, innerHeight: 393, addEventListener() {}, dispatchEvent() {}, Event: class {}, CustomEvent: class {}, console, setTimeout, clearTimeout }); return Object.assign(w.VBSettings, { store }); };
  const L = 'playone.fyi', hosts = [L, 'private-test.volleycourt-static.pages.dev', 'localhost'], all = (raw, c = true) => { const v = hosts.map((h) => open(h, c, raw).setHelp); assert.equal(new Set(v).size, 1, '每個站都一樣 ' + v); return v[0]; };
  // 從正式站舊的存檔升上來：正式站以前沒有這三段，測試站以前存過 setOld／setRaw；沒自己選過的都是半。12-30 預設關那一天，改別的設定會把 off 一起存進去 → 沒有 setHelpPick 的 off 不算選過
  const OLD = { cameraAssist: true, third: true, setLook: true, feel: null, gyroLook: false, sfx: 40, controlVersion: 5, keys: { sf: 'KeyQ' } }, old = JSON.stringify(OLD);
  for (const raw of ['{}', '', 'null', old, JSON.stringify({ ...OLD, setOld: false, setRaw: false }), JSON.stringify({ ...OLD, setOld: true }), JSON.stringify({ ...OLD, setOld: true, setRaw: true }), '{"setHelp":"亂寫"}', '{"setHelp":0}', '{"setHelp":"off"}', JSON.stringify({ ...OLD, setHelp: 'off' }), '{"setHelp":"off","setHelpPick":false}', '{"setHelp":"off","setHelpPick":"true"}']) assert.equal(all(raw), 1, '沒選過＝半：' + raw);
  for (const [raw, n] of [['{"setHelp":"full"}', 0], ['{"setHelp":"half"}', 1], ['{"setHelp":"off","setHelpPick":true}', 2]]) { assert.equal(all(raw), n, '自己選過的照他選的：' + raw); const s = open(L, true, raw); s.update({ sfx: 30 }); assert.equal(open(L, true, s.store['vb.settings']).setHelp, n, '改別的設定，選過的還在'); }
  { const s = open(L, true, old); assert.equal(s.values.sfx, 40, '別的設定還在'); assert.equal(s.values.gyroLook, false); assert(!('setLook' in s.values), '背舉視角轉移：以前開著的也不見'); s.update({ sfx: 50 }); assert(!/setLook/.test(s.store['vb.settings']), '再存一次就清掉'); assert.equal(open(L, true, s.store['vb.settings']).setHelp, 1, '還是半'); assert.equal(s.values.setHelpPick, false, '改別的設定不會變成有選過'); s.session({ nameTags: false }); assert.equal(s.setHelp, 1); }
  for (const [k, n] of [['full', 0], ['half', 1], ['off', 2]]) { const s = open(L, true, old); s.update({ setHelp: k }); assert.equal(s.setHelp, n, '換了馬上算'); assert.equal(all(s.store['vb.settings']), n, '重開還記得'); assert.equal(all(s.store['vb.settings'], false), 0, '電腦版沒有輔助這回事'); s.update({ ...s.defaults() }); assert.equal(s.setHelp, 1, '還原所有設定＝半'); assert.equal(open(L, true, s.store['vb.settings']).values.setHelpPick, false, '還原＝當成沒選過'); }
  { // 12-30 扣球瞄準二選一：沒選過＝有陀螺儀就用陀螺儀（總開關關掉的人用滑的）；選過的重開還記得，跟總開關互不影響
    const V = (r) => { const s = open(L, true, r); return [s.values.spikeAim, s.spikeAim, s.values.gyroLook]; };
    assert.deepEqual(V('{}'), ['', 'gyro', true]); assert.deepEqual(V('{"gyroLook":false}'), ['', 'drag', false]); assert.deepEqual(V('{"spikeAim":"亂寫"}'), ['', 'gyro', true]);
    for (const k of ['gyro', 'drag']) for (const look of [true, false]) { const s = open(L, true, JSON.stringify({ gyroLook: look })); s.update({ spikeAim: k }); assert.deepEqual(V(s.store['vb.settings']), [k, k, look], '記得住、總開關不動'); s.update({ gyroLook: !look }); assert.equal(s.spikeAim, k); s.update({ ...s.defaults() }); assert.equal(s.values.spikeAim, ''); }
    const s = open(L, true, '{}'); s.gyro.state = 'ask'; assert.equal(s.spikeAim, 'drag', '還沒允許：先用滑的'); s.gyro.state = 'ok'; s.gyro.miss = 'none'; assert.equal(s.spikeAim, 'drag', '抓不到：先用滑的'); }
  assert.match(st, /phoneSet\(\)\?stops\('舉球輔助','data-sethelp','data-helpk',\[\.\.\.SET_HELP\]\.reverse\(\)\).*?stops\('扣球瞄準','data-spkaim','data-spkk',SPK_AIM\)/, '設定只有手機有這一項，三格滑桿；拉的時候頁面不捲動'); assert.match(st, /\bstops=.*?<input type="range" '\+a\+'[^>]*min="0" max="'\+\(list\.length-1\)\+'" step="1" [^>]*touch-action:none/); assert.match(st, /el\.value=2-i;/); assert.match(st, /<b role="button" '\+k\+'=/, '點字也要有按下的反應（js/press.js 認 role）'); assert.match(st, /update\(\{setHelp:SET_HELP\[2-el\.value\]\[0\]\}\)/, '左關、中半、右全'); assert.match(st, /\['full','全',.*\['half','半',.*\['off','關',/); assert.doesNotMatch(st, /背舉視角|setLook|setOld|setPick/);
}
function game(raw, { x = 1.8, z = 0.4, phone = true } = {}) {
  const f = engine(), c = f.c, W = c.walk, out = {}; let now = 5000; f.setTime(now); c.$ = () => Object.assign(out, { hidden: false, style: {}, dataset: {} }); c.PHONE_VIEW = phone; c.LOBBY_MODE = false; c.window.__rkOn = false; c.roomSpectator = () => false; c.gameRandom = () => 0.99; c.VBSettings.setHelp = raw ? 2 : 1;
  for (const n of ['vbChgHud', 'staPay', 'recHit', 'vbGradePop', 'setMenuClose', 'buzz', 'vmSay', 'toast', 'vbFx']) c[n] = () => {}; c.vbSetPop = (b, name) => { out.pop = name; }; c.vbOverheadIsAttack = () => false; c.vmCanBlock = () => false; c.MREC = { local: { sets: {} } }; c.VM_OPT = {}; c.vmRotSet = () => false; c.vbTightUp = () => 0; c.vbOwnSide = () => true; c.vbSetFeed = () => true; c.RCV_RUN = 2.6; c.STA = { v: 1 }; c.staSprint = (w) => w; c.setHoldStep = undefined;
  c.vbSetPhone = () => phone; for (const n of ['vbOverheadClosest', 'vbTruePos']) try { vm.runInContext(source(n), c); } catch (_) { /* 沒有就用不到 */ } c.vbTruePos ||= (b) => b.m.position; vm.runInContext(constSource('SET_RUN_M'), c);
  for (const n of ['On', 'Phase', 'Cancel', 'Snap', 'Shot', 'Hand', 'Need', 'Jumpers', 'Spots', 'Steep', 'Tap', 'Assist', 'Aim', 'Name', 'Route', 'Vel', 'IsRecv', 'Ball', 'Landing', 'Move', 'Quality']) vm.runInContext(source('vbManualSet' + n), c);
  for (const n of ['vbSetRun', 'vbSetTight', 'vbTightCap', 'vbTightLean', 'vbDoManualSet']) vm.runInContext(source(n), c); vm.runInContext(file('src/gym/game/11-y-z-run-help.js'), c); vm.runInContext(file('src/gym/game/11-y-z-set-raw.js'), c);
  const ct = c.state.items[0], put = (a, b) => c.toWorldOf(ct, a, b); [W.x, W.z] = put(x, z); c.camera.position.set(W.x, c.EYE, W.z); W.yaw = 0; c.PF_C = { set: 0.42 }; c.okCam = c.pfCam = () => false; W.pitch = 0.42; W.air = null; const b = { m: new c.THREE.Mesh(), v: new c.THREE.Vector3(0, -3, 0), rest: 0, lk: 'bump' }; c.balls.length = 0; c.balls.push(b);
  Object.assign(c.VM, { on: true, host: true, phase: 'rally', ball: b, six: false, c: ct, t: 0, ai: new Map(), team: [['me', 'aiT'], ['ai1', 'ai2']], touch: { team: 0, n: 1, last: 'aiT' }, sc: [0, 0], poss: [null, null] }); c.vmSecond = c.vbIsSetter = () => true; W.on = true; c.vmThird = () => false; c.vmMe = () => 'me'; c.vmTeamOf = (id) => (id === 'me' || id === 'aiT' ? 0 : 1); c.vmPos = () => null; c.vmW = put; c.vmL = (p, q) => c.toLocalOf(ct, p, q); c.vmOnTouch = () => {}; c.NET.peers = new Map(); c.VB.assist = true; c.vbCourt = () => { const [lx, lz] = c.toLocalOf(ct, W.x, W.z); return { c: ct, lx, lz }; };
  return { f, c, W, b, ct, put, out, set: (t) => f.setTime(now = t) };
}
const land = (p, v, y = 0.105) => { const t = (v.y + Math.sqrt(v.y * v.y + 19.6 * Math.max(0, p.y - y))) / 9.8; return [p.x + v.x * t, p.z + v.z * t]; };
{ // 怎麼轉、怎麼按就怎麼飛；畫面上的落點＝真的落點
  let n = 0, near = 0, moved = 0;
  for (const raw of [true, false]) for (let i = 0; i < 40; i++) { const g = game(raw), { c, W, b } = g; W.yaw = Math.PI / 2 + (i * 0.37) % 2.4 - 1.2; W.pitch = 0.2 + (i % 7) * 0.09; const sec = 0.25 + (i % 5) * 0.12, back = i % 6 === 5, S = c.vbManualSetShot(back, sec), H = c.vbManualSetHand(), F = c.vbManualSetAssist(H, S), show = land(H, c.vbManualSetVel(F.yaw, F.angle ?? S.angle, F.speed));
    b.m.position.copy(H); c.vbDoManualSet(b, { ...S, err: 0 }); const real = land(H, b.v), pure = land(H, c.vbManualSetVel(S.yaw, S.angle, S.speed)), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (raw) { n++; assert(d(show, real) < 0.02, `畫的落點和真的差 ${d(show, real).toFixed(2)} 公尺`); assert(d(real, pure) < 0.02, '沒有修正：' + d(real, pure)); if (F.at) { near++; assert(g.out.pop && g.out.pop !== '舉球', '剛好掉在攻擊點旁邊要跳號位'); } } else if (d(real, pure) > 0.3) moved++; }
  assert(n === 40 && near > 0 && moved > 5, `原本的舊舉球照舊會修（${moved}）、有剛好掉在點上的（${near}）`);
}
{ const g = game(true), { c, W, ct } = g; for (const y of [0, 1, 2, 3, -2]) { W.yaw = y; assert.equal(c.vbManualSetSnap(), 0, '按著不自動轉'); assert.equal(c.vbManualSetSnap(true), 0); } const o = game(false); o.W.yaw = 2; assert.notEqual(o.c.vbManualSetSnap(), 0, '原本的舊舉球照舊轉'); void ct; }
{ // 不帶人跑；圈在要站的地方（球掉到手的高度那一點，不是落地點）
  for (const raw of [true, false]) { const g = game(raw, { x: 5 }), { c, W, b } = g; const [bx, bz] = g.put(7, 1); b.m.position.set(bx, 1, bz); const [vx, vz] = g.put(5, 1); b.v.set(vx - bx, 7.4, vz - bz); const v = c.vbManualSetMove(0, 0); if (!raw) { assert(v && Math.hypot(...v) > 0, '原本的舊舉球照舊帶'); continue; }
    assert.equal(v, null, '不自動跑'); assert.equal(c.VB.srun, null); const L = c.vbManualSetLanding(), s = c.VB.stand; assert(s && s.b === b && Math.hypot(s.x - L.x, s.z - L.z) < 1e-6, '圈在要站的地方'); void W; } }
{ // 點一下給已經跳起來的隊友：留著
  const g = game(true), { c } = g; c.vbManualSetTap = () => ({ yaw: 1, speed: 5, angle: 1, spot: { id: 'aiT', name: '快攻' }, hit: true, tap: true, bands: [] }); assert(c.vbManualSetAssist(c.vbManualSetHand(), { tap: true, yaw: 0, angle: 1, speed: 5 }).tap); assert(c.vbManualSetAssist(c.vbManualSetHand(), { yaw: 0, angle: 1, speed: 5 }).raw); }
{ // 2027-01-01 點一下往右滑：只給在我右邊跳起來的人，沒有就舉到 2 號位；沒往右滑照舊給左邊跳起來的
  for (const raw of [true, false]) { const g = game(raw, { x: 1.8, z: 0 }), { c } = g, H = c.vbManualSetHand(), J = (w) => { const [x, z] = g.put(1.5, w); return [{ id: 'j', name: '快攻', x, y: 2.9, z }]; }, tap = (rt) => c.vbManualSetAssist(H, { tap: true, rt, yaw: c.walk.yaw, angle: 1, speed: 3 }), nm = raw ? '關' : '半', me = c.toLocalOf(g.ct, H.x, H.z)[1];
    c.VM.on = true; c.VM.six = false; let list = []; c.vbManualSetJumpers = () => list; const side = (F) => { const q = land(H, c.vbManualSetVel(F.yaw, F.angle, F.speed), 2.7); return (c.toLocalOf(g.ct, q[0], q[1])[1] - me) * (Math.sign(c.vbCourt().lx) || 1); };
    list = J(1.2); assert.equal(tap(false).spot.id, 'j', nm + '：沒往右滑，照舊給跳起來的人'); assert.notEqual(tap(true).spot.id, 'j', nm + '：往右滑不能給左邊跳起來的人'); assert.equal(tap(true).spot.name, '2 號位'); assert(side(tap(true)) < -2.5, nm + '：要到右邊 ' + side(tap(true)));
    list = J(-1.2); assert.equal(tap(true).spot.id, 'j', nm + '：右邊有人跳起來就給他'); } }
{ const g = game(true, { phone: false }); assert.equal(vm.runInContext('setRawOn()', g.c), false, '電腦版不變'); }
{ // 12-30 使用者「應該說跑上來就會自動面左 然後再開始無輔助自己調」：自己跑到了，人先面向 4 號位；按下去從那裡開始；按著以後不再幫忙轉
  const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const at4 = (g, sd, x, z, tx = 1, tz = 3.3) => { const [ax, az] = g.put(sd * x, sd * z), [bx, bz] = g.put(sd * tx, sd * tz); return Math.atan2(ax - bx, az - bz); };
  const ball = (g, sd, x, z) => { const [bx, bz] = g.put(sd * (x + 2), sd * z), [vx, vz] = g.put(sd * x, sd * z); g.b.m.position.set(bx, 1, bz); const y = g.c.camera.position.y + 0.3, T = (7.4 + Math.sqrt(7.4 * 7.4 - 19.6 * (y - 1))) / 9.8; g.b.v.set((vx - bx) / T, 7.4, (vz - bz) / T); };
  for (const sd of [1, -1]) for (const third of [true, false]) {   // 兩邊場地、兩種鏡頭
    const g = game(true, { x: sd * 2, z: sd * 0.2 }), { c, W } = g; c.pfCam = () => third; c.okCam = () => false; ball(g, sd, 2, 0.2); const F = c.setRawFace(); assert(F && Math.abs(ang(F.yaw - at4(g, sd, 2, 0.2))) < 0.02, '面向 4 號位');
    const net = at4(g, sd, 2, 0.2, -5, 0.2); assert(ang(F.yaw - net) > 0.5, '面對網子時的左邊'); W.yaw = net + 2.5;
    if (third) { assert(c.setRawStart()); assert(Math.abs(ang(W.yaw - F.yaw)) < 1e-9, '還沒轉好就先按：也從左邊開始'); assert.equal(W.pitch, 0.42); assert(W.bodyYaw != null, '人自己順順轉過去'); W.yaw += 0.3; W.setAim = { back: false }; assert.equal(c.setRawTurn(0.016), false); assert(Math.abs(ang(W.yaw - F.yaw - 0.3)) < 1e-9, '按著以後不再轉'); }
    else {
      let last = W.yaw, big = 0; for (let i = 0; i < 60; i++) { assert.equal(c.setRawTurn(1 / 60), true); big = Math.max(big, Math.abs(W.yaw - last)); last = W.yaw; } assert(Math.abs(ang(W.yaw - F.yaw)) < 0.02 && big < 0.45, `第一人稱順順轉過去（一格最多 ${(big * D).toFixed(0)} 度）`);
      W.yaw += 0.4; for (let i = 0; i < 30; i++) c.setRawTurn(1 / 60); assert(Math.abs(ang(W.yaw - F.yaw - 0.4)) < 0.02, '轉好以後自己再轉的不會被拉回去'); c.setRawStart(); W.setAim = { back: false }; c.setRawTurn(1 / 60); assert(Math.abs(ang(W.yaw - F.yaw - 0.4)) < 0.02, '按下去也不拉回去');
      const h = game(true, { x: sd * 5, z: sd * 0.2 }); h.c.pfCam = h.c.okCam = () => false; ball(h, sd, 2, 0.2); h.W.yaw = 1; assert.equal(h.c.setRawTurn(1 / 60), false, '還沒跑到不轉'); assert.equal(h.W.yaw, 1); h.c.setRawStart(); h.W.setAim = { back: false }; for (let i = 0; i < 15; i++) { h.W.yaw += 0.02; h.c.setRawTurn(1 / 60); } assert(Math.abs(ang(h.W.yaw - at4(h, sd, 2, 0.2) - 0.3)) < 0.03, '先按：0.25 秒內轉到左邊，手指拖的照樣算'); } }
  { const g = game(true, { x: 1.4, z: 3 }); ball(g, 1, 1.4, 3); const F = g.c.setRawFace(); assert(Math.abs(ang(F.yaw - at4(g, 1, 1.4, 3, 1, 0))) < 0.02, '本來就在 4 號位旁邊：改面向中間'); }
  { const g = game(false); g.c.okCam = g.c.pfCam = () => false; assert.equal(g.c.setRawFace(), null, '另外兩種不動'); assert.equal(g.c.setRawStart(), false); assert.equal(g.c.setRawTurn(0.016), false); const q = game(true); q.c.vmThird = () => true; q.c.vmSecond = () => false; assert.equal(q.c.setRawFace(), null, '第三下照舊朝對面'); }
}
{ // 2027-01-01 使用者「手機版舉球好難舉右邊的球喔」：「半」「關」按住往右滑，不用到螢幕邊就到 2 號位；滑過頭還是 2 號位；中間停得住；往左照舊
  const tc = file('src/gym/game/17-touch.js').replace(/\r\n/g, '\n'), code = 'var SETK = ({' + tc.slice(tc.indexOf('\n    set: {\n') + 5, tc.indexOf('\n    pass: { down()')).replace(/,\s*$/, '') + '}).set;';
  const go = (raw, x, z, room, dx, o = {}) => {   // 真的按鍵程式：按下去、分 8 段滑
    const g = game(raw, { x, z }), { c, W, b } = g; c.pfCam = () => o.cam !== false; c.okCam = () => false; c.innerWidth = 667; c.TOUCH = {}; c.touchHighBall = () => false; c.VBSettings.values = { ...c.VBSettings.values, sensitivity: o.sens || 1 };
    const [bx, bz] = g.put(x + 3, z + 1), H = [W.x, c.camera.position.y + 0.3, W.z], T = 0.8; b.m.position.set(bx, 1.5, bz); b.v.set((H[0] - bx) / T, (H[1] - 1.5) / T + 4.9 * T, (H[2] - bz) / T);
    const yaw = (n) => { const s = c.vbManualSetSpots(false).find((q) => q.name === n); return Math.atan2(W.x - s.x, W.z - s.z); }, off = (n) => Math.abs(Math.atan2(Math.sin(W.yaw - yaw(n)), Math.cos(W.yaw - yaw(n)))) * D;
    if (o.third) { c.vbManualSetPhase = () => 'over'; } c.vbManualSetPrepare = () => { W.yaw = yaw('4 號位'); W.setAim = { back: !!o.back, shot: false }; }; vm.runInContext(code, c); const p = { id: 1, x: 667 - room, y: 200 }; c.SETK.down(p); const y0 = W.yaw;
    for (const to of [dx, ...(o.then != null ? [o.then] : [])]) { const from = p.mx - p.x; for (let i = 1; i <= 8; i++) { const X = p.x + from + (to - from) * i / 8; c.SETK.move(p, X - p.x, 0, { clientX: X, clientY: 200 }); } } return { off, turn: y0 - W.yaw }; };
  for (const raw of [false, true]) { const nm = raw ? '關' : '半';
    for (const [x, z] of [[1.5, 0], [2, -0.5], [2, 1], [3, 0], [1.2, -1.2]]) {
      for (const [room, at] of [[205, 80], [244, 80], [130, 80], [60, 47]]) for (const dx of [at, room - 4]) { const r = go(raw, x, z, room, dx); assert(r.off('2 號位') < 8, `${nm}：站 ${x}/${z}、離螢幕邊 ${room}，往右滑 ${dx} 像素還差 ${r.off('2 號位').toFixed(0)} 度才到 2 號位`); }
      for (const dx of [-15, -60, -150]) assert(Math.abs(go(raw, x, z, 205, dx).turn - dx * 0.01) < 1e-9, `${nm}：往左要照舊`);
      assert(Math.abs(go(raw, x, z, 60, 8).turn - 0.08) < 1e-6, `${nm}：鍵在最右邊，手指抖一下不能偏掉`); assert(Math.abs(go(raw, x, z, 205, 120, { then: 0 }).turn) < 1e-6, `${nm}：滑回來要回到原點`); assert(Math.abs(go(raw, x, z, 205, 60, { then: -40 }).turn + 0.4) < 1e-6, `${nm}：滑過去再往左＝往左`);
      assert(go(raw, x, z, 205, 80, { sens: 0.4 }).off('2 號位') < 8, `${nm}：靈敏度調低的人也要滑得到`);
    }
    for (const dx of [30, 44, 58]) assert(go(raw, 2, 1, 205, dx).off('3 號位') < 12, `${nm}：中間停得住（${dx}）`);
    for (const [o, w] of [[{ third: true }, '第三下'], [{ back: true }, '已經換背舉'], [{ cam: false }, '第一人稱']]) assert(Math.abs(go(raw, 2, 0, 205, 100, o).turn - (o.cam === false ? 0.5 : 1)) < 1e-6, `${nm}：${w}照舊`);
  }
}
const pf = file('src/gym/game/11-y-phone-feel.js'), v = file('src/gym/game/11-volley-control.js'); assert.match(pf, /function pfSetStart\(\) \{ if \(typeof setRawStart === 'function' && setRawStart\(\)\) return;/, '按下去從左邊開始'); assert.match(pf, /R\.d < SET_RAW\.near\) return ease\(R\.yaw/, '跑到了身體先轉'); assert.match(v, /setRawTurn\(dt\)\) return;/); assert.match(v, /L\.raw \? 0\.95/, '落點畫清楚');
for (const n of ['05-walk.js', '11-volley-control.js']) assert.doesNotMatch(file('src/gym/game/' + n), /backLook|BackLook|tpBackStep|TP\.bk|setLook/, '背舉鏡頭：12-30 使用者「完全不要這個」，兩段都不能再出現');
console.log('PASS 舉球輔助三段：沒選過＝半、舊存檔和跟著存進去的 off 也是半、自己選過的重開還記得、每個站一樣、電腦沒有；關＝畫的落點就是真的落點、不修、不帶跑、跑到了先面向左邊、按著不再轉；背舉鏡頭拿掉了；往右滑到 2 號位、滑過頭不變後排、往左照舊');

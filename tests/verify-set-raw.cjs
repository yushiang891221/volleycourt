'use strict';
// 12-30 使用者「如果舉球用舊版的但是你轉到哪就是舉哪沒有輔助呢?」「不要幫玩家自動到位這樣」：第三種舉球（src/gym/game/11-y-z-set-raw.js，只有測試站的手機）
//   球照轉的方向、抬的高低、按的力道飛，畫面上的落點跟真的一樣；不轉身、不修、不帶人跑；圈畫在要站的地方；選單三種輪流、舊存檔接得上
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), { engine, source, constSource } = require('./tutorial-engine.cjs');
const file = (n) => fs.readFileSync(path.join(__dirname, '..', n), 'utf8'), D = 180 / Math.PI;
{ // 設定
  const st = file('js/settings.js'), open = (hostname, coarse, raw) => { const store = { 'vb.settings': raw }, w = {}; vm.runInNewContext(st, { window: w, location: { hostname, search: '' }, matchMedia: () => ({ matches: coarse }), localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, document: { addEventListener() {}, body: { classList: { toggle() {} } } }, navigator: {}, innerWidth: 852, innerHeight: 393, addEventListener() {}, dispatchEvent() {}, Event: class {}, CustomEvent: class {}, console, setTimeout, clearTimeout }); return w.VBSettings; };
  const T = 'private-test.volleycourt-static.pages.dev', k = (raw, h = T, c = true) => { const s = open(h, c, raw); return [s.setKind, s.setOld, s.setRaw].join(); };
  assert.equal(k('{}'), '0,false,false'); assert.equal(k('{"setOld":true}'), '1,true,false', '以前選舊的：還是舊的'); assert.equal(k('{"setOld":true,"setRaw":true}'), '2,true,true'); assert.equal(k('{"setRaw":true}'), '0,false,false');
  assert.equal(k('{"setOld":true,"setRaw":true}', 'playone.fyi'), '0,false,false', '正式站一律新的'); assert.equal(k('{"setOld":true,"setRaw":true}', T, false), '0,false,false', '電腦不變');
  const s = open(T, true, '{}'), seen = []; for (let i = 0; i < 4; i++) { seen.push(s.setKind); const q = (s.setKind + 1) % 3; s.update({ setOld: q > 0, setRaw: q === 2 }); } assert.equal(seen.join(), '0,1,2,0', '三種輪流'); assert.equal(s.setSay.length, 3);
}
function game(raw, { x = 1.8, z = 0.4, phone = true } = {}) {
  const f = engine(), c = f.c, W = c.walk, out = {}; let now = 5000; f.setTime(now); c.$ = () => Object.assign(out, { hidden: false, style: {}, dataset: {} }); c.PHONE_VIEW = phone; c.LOBBY_MODE = false; c.window.__rkOn = false; c.roomSpectator = () => false; c.gameRandom = () => 0.99; c.VBSettings.setRaw = raw; c.VBSettings.setOld = true;
  for (const n of ['vbChgHud', 'staPay', 'recHit', 'vbGradePop', 'setMenuClose', 'buzz', 'vmSay', 'toast', 'vbFx']) c[n] = () => {}; c.vbSetPop = (b, name) => { out.pop = name; }; c.vbOverheadIsAttack = () => false; c.vmCanBlock = () => false; c.MREC = { local: { sets: {} } }; c.VM_OPT = {}; c.vmRotSet = () => false; c.vbTightUp = () => 0; c.vbOwnSide = () => true; c.vbSetFeed = () => true; c.RCV_RUN = 2.6; c.STA = { v: 1 }; c.staSprint = (w) => w; c.setHoldStep = undefined;
  c.vbSetPhone = () => phone; for (const n of ['vbOverheadClosest', 'vbTruePos']) try { vm.runInContext(source(n), c); } catch (_) { /* 沒有就用不到 */ } c.vbTruePos ||= (b) => b.m.position; vm.runInContext(constSource('SET_RUN_M'), c);
  for (const n of ['On', 'Phase', 'Cancel', 'Snap', 'Shot', 'Hand', 'Need', 'Jumpers', 'Spots', 'Steep', 'Tap', 'Assist', 'Aim', 'Name', 'Route', 'Vel', 'IsRecv', 'Ball', 'Landing', 'Move', 'Quality']) vm.runInContext(source('vbManualSet' + n), c);
  for (const n of ['vbSetRun', 'vbSetTight', 'vbTightCap', 'vbTightLean', 'vbDoManualSet']) vm.runInContext(source(n), c); vm.runInContext(file('src/gym/game/11-y-z-run-help.js'), c); vm.runInContext(file('src/gym/game/11-y-z-set-raw.js'), c);
  const ct = c.state.items[0], put = (a, b) => c.toWorldOf(ct, a, b); [W.x, W.z] = put(x, z); c.camera.position.set(W.x, c.EYE, W.z); W.yaw = 0; W.pitch = 0.42; W.air = null; const b = { m: new c.THREE.Mesh(), v: new c.THREE.Vector3(0, -3, 0), rest: 0, lk: 'bump' }; c.balls.length = 0; c.balls.push(b);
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
{ const g = game(true), { c, W, ct } = g; for (const y of [0, 1, 2, 3, -2]) { W.yaw = y; assert.equal(c.vbManualSetSnap(), 0, '不自動轉身'); assert.equal(c.vbManualSetSnap(true), 0); } const o = game(false); o.W.yaw = 2; assert.notEqual(o.c.vbManualSetSnap(), 0, '原本的舊舉球照舊轉'); void ct; }
{ // 不帶人跑；圈在要站的地方（球掉到手的高度那一點，不是落地點）
  for (const raw of [true, false]) { const g = game(raw, { x: 5 }), { c, W, b } = g; const [bx, bz] = g.put(7, 1); b.m.position.set(bx, 1, bz); const [vx, vz] = g.put(5, 1); b.v.set(vx - bx, 7.4, vz - bz); const v = c.vbManualSetMove(0, 0); if (!raw) { assert(v && Math.hypot(...v) > 0, '原本的舊舉球照舊帶'); continue; }
    assert.equal(v, null, '不自動跑'); assert.equal(c.VB.srun, null); const L = c.vbManualSetLanding(), s = c.VB.stand; assert(s && s.b === b && Math.hypot(s.x - L.x, s.z - L.z) < 1e-6, '圈在要站的地方'); void W; } }
{ // 點一下給已經跳起來的隊友：留著
  const g = game(true), { c } = g; c.vbManualSetTap = () => ({ yaw: 1, speed: 5, angle: 1, spot: { id: 'aiT', name: '快攻' }, hit: true, tap: true, bands: [] }); assert(c.vbManualSetAssist(c.vbManualSetHand(), { tap: true, yaw: 0, angle: 1, speed: 5 }).tap); assert(c.vbManualSetAssist(c.vbManualSetHand(), { yaw: 0, angle: 1, speed: 5 }).raw); }
{ const g = game(true, { phone: false }); assert.equal(vm.runInContext('setRawOn()', g.c), false, '電腦版不變'); }
const pf = file('src/gym/game/11-y-phone-feel.js'), v = file('src/gym/game/11-volley-control.js'); assert.match(pf, /setRawOn\(\) && !vmThird\(\) \? PF\.yaw/, '按下去從畫面正前方開始'); assert.match(v, /L\.raw \? 0\.95/, '落點畫清楚');
console.log('PASS 舊舉球・沒有輔助：畫的落點＝真的落點、不修方向力道、不轉身、不帶跑、圈在要站的地方；三種輪流、舊存檔接得上、正式站和電腦不變');

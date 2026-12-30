// 舉球教學（12-28 使用者「要做」、12-27「至少要知道什麼時候要去舉球 怎麼去」）：照畫面做一定舉得出去；第一顆停三次，第二顆不停；沒做到只說一個詞；慢的機器、點很快都一樣
const assert = require('node:assert/strict'), vm = require('node:vm');
const { engine, source, constSource } = require('./tutorial-engine.cjs');
const RUN = 2.6;
const HOLD = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game/11-y-z-set-hold.js'), 'utf8');
const RAW = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game/11-y-z-set-raw.js'), 'utf8');
const HELP = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game/11-y-z-run-help.js'), 'utf8');   // 手機自動跑時搖桿怎麼算（12-30）
function game(phone, at, stage, neu = false, raw = false) {   // 自己在 at（離網、左右），隊友在後面剛接起來
  const f = engine(), c = f.c, W = c.walk, el = {}; let now = 5000; f.setTime(now);
  c.$ = () => Object.assign(el, { hidden: false, style: {}, dataset: {}, clientWidth: 0 }); c.PHONE_VIEW = phone; c.LOBBY_MODE = false; c.window.__rkOn = false; c.roomSpectator = () => false; c.PF = { yaw: 0 }; c.pfCam = () => phone; c.VBSettings.values.keys = {}; c.VBSettings.keyName = String; c.esc = String;
  for (const n of ['vbChgHud', 'vbManualSetHud', 'staPay', 'recHit', 'vbSetPop', 'vbGradePop', 'setMenuClose', 'buzz']) c[n] = () => {}; c.gameRandom = () => 0.99; c.vbOverheadIsAttack = () => false; c.vmCanBlock = () => false; c.MREC = { local: { sets: {} } }; c.vmSay = () => {}; c.fpBumpBall = () => null; c.VM_OPT = {};
  c.vbSetPhone = () => phone; if (phone) c.pfSetStart = () => { W.pitch = +/set: ([\d.]+), hit/.exec(constSource('PF_C'))[1]; }; for (const n of ['vbOverheadClosest', 'vbTruePos', 'vbTightUp', 'vmIsFirst']) try { vm.runInContext(source(n), c); } catch (_) { /* 沒有就用不到 */ }
  c.vbTruePos ||= (b) => b.m.position; c.vbOwnSide = () => true; c.vbSetFeed = () => true; c.RCV_RUN = RUN; vm.runInContext(constSource('SET_RUN_M'), c); c.STA = { v: 1 }; c.staSprint = (w) => w; vm.runInContext(HELP, c); c.VB_REACH.set = +/set: ([\d.]+)/.exec(constSource('VB_REACH'))[1];
  for (const n of ['On', 'Phase', 'Cancel', 'Prepare', 'Snap', 'Shot', 'Hand', 'Need', 'Jumpers', 'Spots', 'Steep', 'Tap', 'Assist', 'Aim', 'Name', 'Route', 'Vel', 'IsRecv', 'Ball', 'Landing', 'Move', 'Release', 'Miss', 'Step', 'Quality']) vm.runInContext(source('vbManualSet' + n), c);
  for (const n of ['vbSetRun4', 'vbSetRun', 'vbSetQueueBall', 'vbSetTight', 'vbTightCap', 'vbTightLean', 'vbDoManualSet']) vm.runInContext(source(n), c);
  const court = c.state.items[0], sg = 1, put = (x, z) => c.toWorldOf(court, sg * x, z); [W.x, W.z] = put(at[0], at[1]); c.camera.position.set(W.x, c.EYE, W.z);
  const [nx, nz] = put(0, at[1]); W.yaw = c.PF.yaw = Math.atan2(W.x - nx, W.z - nz); W.joy = { x: 0, y: 0 };
  const [mx, mz] = put(6, 2), m = new c.THREE.Mesh(), b = { m, v: new c.THREE.Vector3(), rest: 0, lk: 'bump' }; m.position.set(mx, 0.9, mz); c.balls.push(b);
  Object.assign(c.VM, { on: true, host: true, phase: 'rally', ball: b, six: false, c: court, t: 0, ai: new Map(), team: [['me', 'aiT'], ['ai1', 'ai2']], touch: { team: 0, n: 1, last: 'aiT' }, sc: [0, 0], poss: [null, null] }); c.NET.peers = new Map();
  c.vmSecond = () => true; c.vmTeamOf = (id) => (id === 'me' || id === 'aiT' ? 0 : 1); c.vmPos = () => null; c.vmW = (x, z) => c.toWorldOf(court, x, z); c.vmL = (x, z) => c.toLocalOf(court, x, z); c.vmGrade = () => {};
  if (neu) { c.location = { hostname: 'playone.fyi', search: '' }; c.okAng = (a) => Math.atan2(Math.sin(a), Math.cos(a)); c.PF.net = c.PF.yaw; c.PF.on = true; c.pfMatch = () => true; c.TOUCH = { on: false }; c.vmMe = () => 'me'; c.vmThird = () => false; c.vmSmallCount = () => 2; c.vbExtMine = () => false; c.vbQuickBOk = () => false; c.vmPos = (id) => (id === 'aiT' ? { x: 3, z: 2 } : null); vm.runInContext(HOLD, c); }
  if (raw) { c.VBSettings.setHelp = 2; c.okCam = () => false; c.vmThird = () => false; c.vmMe = () => 'me'; c.vbIsSetter = () => true; c.TUT_COACH = {}; c.okAng = (a) => Math.atan2(Math.sin(a), Math.cos(a)); c.PF_C = { set: +/set: ([\d.]+), hit/.exec(constSource('PF_C'))[1] }; vm.runInContext(RAW, c); c.pfSetStart = () => { if (!vm.runInContext('setRawStart()', c)) W.pitch = c.PF_C.set; }; }
  const words = []; c.spkWord = (w) => words.push(w); vm.runInContext('spkWord = this.spkWord', c); const seen = [], out = []; c.O = { stage, c: court, sg, el: null, ring: () => {}, done: (r) => out.push(r) }; c.B = b;
  vm.runInContext('settBall(B, O.c, O.sg, !O.stage); settStart(B, O)', c);
  const S = () => vm.runInContext('SETT', c), left = () => vm.runInContext('settLeft()', c), press = () => c.vbManualSetPrepare(false), up = () => { c.settInput({ type: 'keyup' }); c.vbManualSetRelease(); };
  // 一格：真的過了 wall 秒（遊戲一格最多算 0.05 秒）；停住時時間不動
  const tick = (wall, input) => {
    const dt = Math.min(0.05, wall); f.setTime(now += wall * 1000); const held = c.settTick(dt), s = S(); if (s && s.ui && s.ui !== seen.at(-1)) seen.push(s.ui); input(s, dt); if (held) return;
    c.VB.dt = dt; let mv = s && !s.stage && s.ph !== 'out' ? c.settGo(left(), dt) : null;
    if (!mv) { const k = W.want || [0, 0]; W.vel = k; const a = c.vbManualSetMove(k[0], k[1]) || [0, 0]; mv = a.only ? a : [k[0] + a[0], k[1] + a[1]]; } W.x += mv[0] * dt; W.z += mv[1] * dt; c.camera.position.set(W.x, c.EYE, W.z); if (neu) c.setHoldStep(dt); c.vbManualSetStep(); c.updateBalls(dt);
    if (W.setAim && !W.setAim.shot) c.vbSetRun4(W.setAim, (d) => { W.setAim.snap = (W.setAim.snap || 0) + d; });
    if (W.setAim && W.setAim.snap) { const d = W.setAim.snap * Math.min(1, dt * 8); W.yaw += d; W.setAim.snap -= d; }
  };
  return { left, f, c, W, b, S, tick, press, up, seen, out, words, put };
}
// 舉出去的球掉到攻擊高度時離 4 號位多遠
const miss = (g) => { const p = g.c.vbPredict(g.b.m.position, g.b.v, 2.95); if (!p) return 9; const [x, z] = g.c.toLocalOf(g.c.VM.c, p.x, p.z); return Math.hypot(Math.abs(x) - 1, z - 3.3); };
const AT = [[4, 0], [6.5, -2.1], [6, 3], [2, 1.5], [1.6, -2], [7.5, 0]], FPS = { '60 張': () => 1 / 60, '20 張': () => 1 / 20, '一張 0.15～0.4 秒': (n) => 0.15 + ((n * 37) % 100) / 400 };
for (const phone of [false, true]) for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) {   // 第一顆：停的順序固定，照做一定舉到 4 號位；沒動就一直停著
  const g = game(phone, at, 0), { W, c } = g, say = `${phone ? '手機' : '電腦'}、站在 ${at}、${fps}　`; let idle = 0, last = '', y = 0, shot = null;
  for (let i = 0; i < 4000 && !shot; i++) g.tick(fr(i), (s) => {
    if (!s) return; if (s.hit) { shot = { q: s.hit.q, off: miss(g) }; return; } const u = s.ui || '';
    if (u !== last) { last = u; idle = u ? 40 : 0; y = g.b.m.position.y; } if (idle > 0) { idle--; assert.equal(g.b.m.position.y, y, '停住時球不能動'); return; }
    if (u === 'go!' && phone || u === 'press!') g.press(); else if (u === 'rel!') g.up();
    if (!phone) { const dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(W.yaw) - dz * Math.cos(W.yaw), r = dx * Math.cos(W.yaw) - dz * Math.sin(W.yaw); for (const [k, on] of [['w', f > 0.1], ['s', f < -0.1], ['d', r > 0.1], ['a', r < -0.1]]) on && (u === 'go!' || s.ph === 'run') ? W.keys.add(k) : W.keys.delete(k); }
  });
  assert.deepEqual(g.seen, phone ? ['go!', 'rel!'] : ['go!', 'press!', 'rel!'], say); assert(shot && shot.q > 0.85 && shot.off < 0.5, say + JSON.stringify(shot));
}
for (const phone of [false, true]) {   // 太早放、手指點一下就放：不算錯，停下來再按一次
  const g = game(phone, [5, -1], 0); let n = 0, shot = null;
  for (let i = 0; i < 4000 && !shot; i++) g.tick(1 / 60, (s) => { if (!s) return; if (s.hit) { shot = { q: s.hit.q, off: miss(g) }; return; } const u = s.ui || ''; if (u === 'go!') { if (phone) g.press(); else g.W.keys.add('w'); } else if (u === 'press!') { g.press(); n = i; } else if (g.W.setAim && s.ph !== 'rel?' && i > n + 5) g.up(); else if (u === 're!') { g.press(); g.up(); } });
  assert(g.seen.includes('re!'), '要請他再按一次 ' + g.seen); assert(shot && shot.q > 0.85 && shot.off < 0.5, JSON.stringify(shot)); assert.deepEqual(g.words, [], '不能說他錯');
}
for (const phone of [false, true]) for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) for (const late of [0.2, 0.4]) {   // 第二顆：不停。看到字 late 秒後才動、跑過去、按住、球到手上放開
  const g = game(phone, at, 1), { W } = g, say = `不停：${phone ? '手機' : '電腦'}、站在 ${at}、${fps}、反應 ${late} 秒　`; let since = 0, u0 = '', shot = null, moved = false, held = false, wall = 0;
  for (let i = 0; i < 4000 && !shot && !g.out.length; i++) { const w = fr(i); wall = Math.min(0.05, w); g.tick(w, (s, dt) => {
    if (!s) return; if (s.hit) { shot = { q: s.hit.q, off: miss(g), n: s.hit.n }; return; } const u = s.ui || ''; assert(!u.endsWith('!'), '第二顆不能停'); if (u !== u0) { u0 = u; since = 0; } since += dt;
    if (!phone) { if (u === 'go' && since >= late) moved = true; const dx = s.at[0] - W.x, dz = s.at[1] - W.z, d = Math.hypot(dx, dz); W.want = moved && d > 0.15 ? [dx / d * RUN, dz / d * RUN] : [0, 0]; }
    if (!held && (phone ? u === 'go' : u === 'press') && since >= late) { held = true; if (!phone) { W.yaw = s.yaw; W.pitch = 0.72; } g.press(); }
    if (held && W.setAim && g.left() < 0.03 + dt / 2) g.up();
  }); }
  assert(shot && shot.q > 0.6 && shot.off < 0.8, say + JSON.stringify([shot, g.out, g.words, g.seen])); if (process.env.SHOW) console.log(say, JSON.stringify(shot));
}
// 12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」：手機教的就是比賽那一套。第一顆停一次，點一下（停住時按下就放開也算）或按久都舉得出去；第二顆按久一點＝高球到 4 號位
for (const stage of [0, 1]) for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) for (const hold of stage ? [0.9] : [0, 0.12, 0.9]) {
  const g = game(true, at, stage, true), { W } = g, say = `手機新按法：第 ${stage + 1} 顆、站在 ${at}、${fps}、按 ${hold} 秒　`; let shot = null, idle = stage ? 0 : 20, down = 0, done = false, wall = 0;
  for (let i = 0; i < 4000 && !shot && !g.out.length; i++) g.tick(wall = fr(i), (s) => {
    if (!s) return; if (s.hit) { let top = g.b.m.position.y; const v = g.b.v; top += Math.max(0, v.y) ** 2 / 19.6; shot = { q: s.hit.q, off: miss(g), top, k: g.c.setHoldDid().k }; return; } const u = s.ui || '';
    if (!done && u === (stage ? 'go' : 'go!')) { if (idle-- > 0) return; g.press(); assert(W.setAim, '按了要有反應 ' + say); done = true; if (!hold) { g.up(); return; } }
    if (done && W.setAim && !W.setAim.shot && (down += wall) >= hold) g.up();
  });
  assert.deepEqual(g.seen, [stage ? 'go' : 'go!'], say); assert(shot && shot.q > 0.7, say + JSON.stringify([shot, g.out, g.words]));
  if (hold < 0.2) assert(shot.top < 3.45, '點一下＝低快 ' + say + shot.top); else assert(shot.off < 0.8 && shot.k >= (wall > 0.05 ? 2 : 3) && shot.top > (shot.k === 3 ? 4.5 : 3.5), '按久＝高球到 4 號位 ' + say + JSON.stringify(shot)); assert.deepEqual(g.words, [], say);
}
// 12-30 舉球輔助「關」（預設）：手機也是自己推搖桿跑到黃圈、按住、放開。只按舉球不會帶他跑；照著做一定舉得到 4 號位
for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) {
  const g = game(true, at, 0, false, true), { W } = g, say = `輔助關：第 1 顆、站在 ${at}、${fps}　`; let idle = 0, last = '', y = 0, shot = null;
  for (let i = 0; i < 4000 && !shot; i++) g.tick(fr(i), (s) => { if (!s) return; if (s.hit) { shot = { q: s.hit.q, off: miss(g) }; return; } const u = s.ui || '';
    if (u !== last) { last = u; idle = u ? 40 : 0; y = g.b.m.position.y; W.joy = { x: 0, y: 0 }; } if (idle > 0) { idle--; assert.equal(g.b.m.position.y, y, '停住時球不能動，也不會自己跑'); return; }
    if (u === 'press!') g.press(); else if (u === 'rel!') g.up();
    const dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(g.c.PF.yaw) - dz * Math.cos(g.c.PF.yaw), r = dx * Math.cos(g.c.PF.yaw) - dz * Math.sin(g.c.PF.yaw), d = Math.hypot(f, r) || 1; W.joy = u === 'go!' || s.ph === 'run' ? { x: r / d, y: -f / d } : { x: 0, y: 0 }; });
  assert.deepEqual(g.seen, ['go!', 'press!', 'rel!'], say); assert(shot && shot.q > 0.85 && shot.off < 0.5, say + JSON.stringify(shot));
  for (const late of [0.2, 0.4]) { const k = game(true, at, 1, false, true), K = k.W; let since = 0, u0 = '', out = null, mv = false, held = false;
    for (let i = 0; i < 4000 && !out && !k.out.length; i++) k.tick(fr(i), (s, dt) => { if (!s) return; if (s.hit) { out = { q: s.hit.q, off: miss(k) }; return; } const u = s.ui || ''; assert(!u.endsWith('!'), '第二顆不能停'); if (u !== u0) { u0 = u; since = 0; } since += dt; if (u === 'go' && since >= late) mv = true; const dx = s.at[0] - K.x, dz = s.at[1] - K.z, d = Math.hypot(dx, dz); K.want = mv && d > 0.15 ? [dx / d * RUN, dz / d * RUN] : [0, 0]; if (!held && u === 'press' && since >= late) { held = true; k.press(); } if (held && K.setAim && k.left() < 0.03 + dt / 2) k.up(); });
    assert(out && out.q > 0.6 && out.off < 0.8, `輔助關：第 2 顆、站在 ${at}、${fps}、反應 ${late} 秒　` + JSON.stringify([out, k.out, k.words, k.seen])); }
}
// 12-30 走進看得到的圈裡就鬆手（還差 0.55～0.35 公尺到中心）：算到了，不能停住再叫他跑到圈裡（以前要到 0.22，真人站在圈邊會一直停著、朝哪推都不放行）
for (const phone of [false, true]) for (const at of AT) for (const stop of [0.55, 0.35]) {
  const g = game(phone, at, 0, false, phone), { W } = g; let shot = null, gone = 0;
  for (let i = 0; i < 4000 && !shot; i++) g.tick(1 / 60, (s) => { if (!s) return; if (s.hit) { shot = { q: s.hit.q, off: miss(g) }; return; } const u = s.ui || ''; if (u === 'press!') g.press(); else if (u === 'rel!') g.up();
    const y = phone ? g.c.PF.yaw : W.yaw, dx = s.at[0] - W.x, dz = s.at[1] - W.z, d = Math.hypot(dx, dz), f = -dx * Math.sin(y) - dz * Math.cos(y), r = dx * Math.cos(y) - dz * Math.sin(y); if (d < stop) gone = 1; W.joy = !gone && (u === 'go!' || s.ph === 'run') ? { x: r / d, y: -f / d } : { x: 0, y: 0 }; });
  assert.deepEqual(g.seen, ['go!', 'press!', 'rel!'], `站進圈裡鬆手：${phone ? '手機' : '電腦'}、${at}、${stop}　` + g.seen); assert(shot && shot.q > 0.85 && shot.off < 0.5, `站進圈裡鬆手：${at}、${stop}　` + JSON.stringify([shot, g.S()?.ph]));
}
{ const g = game(true, [6, 1], 1, false, true), x = g.W.x, z = g.W.z; g.press(); for (let i = 0; i < 30; i++) g.tick(1 / 60, () => {}); assert(Math.hypot(g.W.x - x, g.W.z - z) < 1e-6, '輔助關：按住舉球不會自己跑'); }
for (const [why, plan] of [['太慢去', {}], ['要按舉球', { run: 1 }], ['沒放開', { run: 1, hold: 1 }], ['太早放開', { run: 1, tap: 1 }]]) {   // 沒做到只說一個詞
  const g = game(false, [5.5, 0], 1), { W } = g; for (let i = 0; i < 2000 && !g.out.length; i++) g.tick(1 / 60, (s) => { if (!s) return; if (plan.run) { const dx = s.at[0] - W.x, dz = s.at[1] - W.z, d = Math.hypot(dx, dz); W.want = d > 0.15 ? [dx / d * RUN, dz / d * RUN] : [0, 0]; } const t = g.left(); if ((plan.hold || plan.tap) && t < 0.8 && t > 0.7 && !W.setAim) g.press(); if (plan.tap && t < 0.5 && W.setAim) g.up(); });
  assert.equal(g.out[0]?.ok, false); assert.equal(g.words.join(), why, JSON.stringify(g.out[0]));
}
{ // 隊友打到＝會了；只是舉出去、對面先碰到＝隊友打不到。連線時不會停時間
  const g = game(true, [4, 0], 1); g.S().hit = { q: 1, n: 1 }; g.c.settTouch('aiT', 'spike'); assert(g.out[0].ok && g.out[0].mate); const k = game(true, [4, 0], 1); k.S().hit = { q: 1, n: 1 }; k.c.settTouch('ai1', 'bump'); assert.equal(k.out[0].why, '隊友打不到');
  const n = game(true, [4, 0], 0); n.c.NET.on = true; assert.equal(n.c.settTick(1 / 60), false); assert.equal(n.S(), null);
}
{   // 12-30 效能錯誤回報：剛發完球還站在底線後面（離落點 9.8 公尺），怎麼跑都到不了 → 這球不教、不算試過，隊友直接送過去；之後先帶他走回來。最多等三次
  const g = game(false, [11, 1.5], 1), { c, W } = g, far = (x, z) => { [W.x, W.z] = g.put(x, z); return vm.runInContext('settFar(O.c, O.sg)', c); };
  assert.equal(far(11.4, 0), true); assert.equal(far(9.5, 3), true); for (const [x, z] of [...AT, [5.5, 2.8], [5.5, -2.8], [7.6, 1]]) assert.equal(far(x, z), false, '跑得到的地方照舊教：' + [x, z]);
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game/13-z-trial-teach.js'), 'utf8'), at = src.indexOf('function trialSteer('), body = src.slice(at, src.indexOf('\n}', at) + 2);
  const T = { on: true, done: {}, srv: 2 }, log = []; let away = true;
  const steer = new Function('TEACH', 'BLKT', 'settTouch', 'rectTouch', 'vmMe', 'vmTeamOf', 'vmSide', 'VM', 'settFar', 'teachFly', 'teachSetBall', 'teachSpikeBall', 'BALL_R', body + '; return trialSteer;')(T, null, () => {}, () => {}, () => 'me', () => 0, () => 1, { c: null, touch: { team: 1, n: 1 } }, () => away, (b, x, z) => log.push('送過去 ' + x), () => log.push('教'), () => log.push('扣'), 0.105);
  steer({}, 'aiT', 'bump'); assert.deepEqual(log, ['送過去 -6']); assert.equal(T.setTry, undefined, '不算試過'); assert.equal(T.far, 1);
  away = false; steer({}, 'aiT', 'bump'); assert.equal(log.at(-1), '教', '走回來就教'); away = true; for (let i = 0; i < 3; i++) steer({}, 'aiT', 'bump'); assert.deepEqual(log.slice(2), ['送過去 -6', '送過去 -6', '教'], '一直不過來：第四次照教，不會卡在這一課');
  // 球在對面時先帶他走回來：真的跑 teachRally。12-30 有人先學會扣、還沒學舉時不會走，一直站在底線後面，每一球都白打一輪（GitHub 上教學檢查因此拖到 474 秒）
  const i0 = src.indexOf('function teachRally(dt) {'), fn = src.slice(i0, src.indexOf('\n}', i0) + 2), run = (done, o = {}) => { const go = [], w = { keys: new Set(o.keys || []), joy: { x: 0, y: 0 }, air: null };
    new Function('TEACH', 'VM', 'walk', 'go', "const teachUi = () => {}, teachAce = () => {}, vmMe = () => 'me', vmPos = () => ({ x: " + (o.x ?? 11.5) + ", z: 0 }), vmSide = () => 1, vmL = (x, z) => [x, z], vmW = (x, z) => [x, z], SPK_C = { x0: 4.2 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), balls = [], teachGo = (x) => go.push(x);" + fn + 'teachRally(0.016);')({ done, plan: null, ace: -1, v: [0, 0], ...o.T }, { t: 0, ball: { m: { position: { x: o.ball ?? -4, z: 0 } } } }, w, go); return go[0]; };
  assert.equal(run({ recv: true }), 5, '還沒學舉：走回來'); assert.equal(run({ recv: true, spike: true }), 5, '先學會扣、還沒學舉：也要走回來'); assert.equal(run({ recv: true, set: true }), 4.2, '等著學扣：走到助跑的地方');
  assert.equal(run({ recv: true, set: true, spike: true }), undefined, '都學過：不幫他走'); assert.equal(run({ recv: true, spike: true }, { ball: 4 }), undefined, '球在自己這邊：不走'); assert.equal(run({ recv: true, spike: true }, { keys: ['w'] }), undefined, '自己有推：聽他的'); assert.equal(run({ recv: true, spike: true }, { x: 5.2 }), undefined, '已經在場內：不走');
}
// 12-30 停住一直沒做到：遊戲幫他做（S.auto、S.help，什麼時候幫在 13-z-teach-stuck.js），完全不按也走得完
for (const phone of [false, true]) for (const at of AT) {
  const g = game(phone, at, 0); let ok = false, n = 0; for (let i = 0; i < 6000 && !g.out.length && !ok; i++) g.tick(1 / 60, (s) => { if (!s) return; if (s.hit) { ok = true; return; } if (/\?$/.test(s.ph) && ++n % 30 === 0) { s.auto = s.help = true; } });
  assert(ok || g.out[0]?.ok, `${phone ? '手機' : '電腦'}、站在 ${at}：不按也要走得完 ` + JSON.stringify([g.out, g.seen]));
}
console.log('verify-set-teach：全部通過');

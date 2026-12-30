// 接球教學（12-28 使用者「要做」；交接/新手教學重做_1227.md 第 5 項）：照畫面做一定接得到、傳到網前；第一顆停兩次，第二顆不停；沒做到只說一個詞；慢的機器、點很快都一樣
//   接球用遊戲真的那一套（vbReceive／vbRecvStep／vbDoReceive）；發球的兩下在 verify-guest-trial.cjs 用真的瀏覽器走
const assert = require('node:assert/strict'), vm = require('node:vm');
const { engine, source, constSource } = require('./tutorial-engine.cjs');
const RUN = 2.6;
function game(phone, at, stage, away = -2) {
  const f = engine(), c = f.c, W = c.walk, el = {}; let now = 5000; f.setTime(now);
  c.$ = () => Object.assign(el, { hidden: false, style: {}, dataset: {}, clientWidth: 0 }); c.PHONE_VIEW = phone; c.LOBBY_MODE = false; c.window.__rkOn = false; c.roomSpectator = () => false; c.PF = { yaw: 0 }; c.pfCam = () => false; c.VBSettings.values.keys = {}; c.VBSettings.keyName = String; c.VBSettings.key = (e) => e.key; c.esc = String;
  c.document.body.classList.contains = (k) => phone && k === 'touch-ui'; c.vbSetPhone = () => phone; c.gameRandom = () => 0.99; c.rkGauss = () => 0;
  for (const n of ['staPay', 'recHit', 'vbRecvPop', 'vbFx', 'vbMarkSet', 'vbRecvPraise', 'vmOnTouch', 'vmGrade']) c[n] = () => {}; c.MREC = { local: { p: 0 } }; c.vmThird = () => false; c.vmSecond = () => false; c.vbPep = () => null; c.vbTruePos = (b) => b.m.position; c.vbOwnSide = () => true; c.vmIsFirst = () => true;
  vm.runInContext(constSource('RECV_OFF'), c);
  for (const n of ['vbRecvZone', 'vbRecvOff', 'vbDoReceive']) vm.runInContext(source(n), c);
  const court = c.state.items[0], sg = 1, put = (x, z) => c.toWorldOf(court, sg * x, z); [W.x, W.z] = put(at[0], at[1]);
  const [nx, nz] = put(0, at[1]); W.yaw = c.PF.yaw = Math.atan2(W.x - nx, W.z - nz); W.joy = { x: 0, y: 0 }; W.vel = [0, 0]; W.keys.clear();
  const [mx, mz] = put(-6, 1), b = { m: new c.THREE.Mesh(), v: new c.THREE.Vector3(), rest: 0 }; b.m.position.set(mx, 2.3, mz); c.balls.push(b);
  Object.assign(c.VM, { on: true, host: true, phase: 'rally', ball: b, six: false, c: court, t: 0, ai: new Map(), team: [['me', 'aiT'], ['ai1', 'ai2']], touch: { team: 1, n: 3, last: 'ai1' }, sc: [0, 0], poss: [null, null] }); c.NET.peers = new Map();
  c.vmTeamOf = (id) => (id === 'me' || id === 'aiT' ? 0 : 1); c.vmPos = () => null; c.vmW = (x, z) => c.toWorldOf(court, x, z); c.vmL = (x, z) => c.toLocalOf(court, x, z); c.vbCourt = () => ({ c: court, lx: 5, lz: 0 });
  const words = []; c.spkWord = (w) => words.push(w); vm.runInContext('spkWord = this.spkWord', c); const seen = [], out = []; let passed = 0;
  c.O = { stage, c: court, sg, el: null, ring: () => {}, pass: () => { passed++; }, done: (r) => out.push(r) }; c.B = b;
  vm.runInContext(`rectBall(B, O.c, O.sg, 1.6, ${away}); rectStart(B, O)`, c);
  const S = () => vm.runInContext('RECT', c), left = () => vm.runInContext('rectLeft()', c), press = () => { c.rectInput({ type: 'keydown', key: 'v', code: 'KeyV', target: null, preventDefault() {}, stopImmediatePropagation() {} }); c.vbReceive(); };
  const tick = (wall, input) => {
    const dt = Math.min(0.05, wall); f.setTime(now += wall * 1000); const held = c.rectTick(dt), s = S(); if (s && s.ui && s.ui !== seen.at(-1)) seen.push(s.ui); if (s) input(s, dt); if (held || !s) return;
    const mv = !s.stage ? c.rectGo(left(), dt) : W.want || [0, 0]; W.x += mv[0] * dt; W.z += mv[1] * dt; W.vel = [...mv]; c.vbRecvStep(); c.updateBalls(dt);
  };
  return { f, c, W, b, S, left, press, tick, seen, out, words, put, up: () => c.vbReceiveEnd(), passed: () => passed };
}
const AT = [[4.8, 0], [6.5, -2.6], [5.5, 3], [3.6, 1], [9.1, 1]], FPS = { '60 張': () => 1 / 60, '20 張': () => 1 / 20, '一張 0.15～0.4 秒': (n) => 0.15 + ((n * 37) % 100) / 400 };
const push = (g, s) => { const { W } = g, dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(W.yaw) - dz * Math.cos(W.yaw), r = dx * Math.cos(W.yaw) - dz * Math.sin(W.yaw); for (const [k, on] of [['w', f > 0.1], ['s', f < -0.1], ['d', r > 0.1], ['a', r < -0.1]]) on ? W.keys.add(k) : W.keys.delete(k); };
for (const phone of [false, true]) for (const [n, at] of AT.entries()) for (const [fps, fr] of Object.entries(FPS)) {   // 第一顆：停的順序固定，沒做就一直停著，照做一定接到
  const g = game(phone, at, 0, n % 2 ? 2 : -2), say = `${phone ? '手機' : '電腦'}、站在 ${at}、${fps}　`; let idle = 0, last = '', y = 0;
  for (let i = 0; i < 4000 && !g.out.length; i++) g.tick(fr(i), (s) => {
    const u = s.ui || ''; if (u !== last) { last = u; idle = u ? 30 : 0; y = g.b.m.position.y; } if (idle > 0) { idle--; assert.equal(g.b.m.position.y, y, '停住時球不能動'); return; }
    if (!phone) push(g, s); if (u === 'press!' || u === 'go!' && phone) g.press();
  });
  assert.deepEqual(g.seen, phone ? ['go!'] : ['go!', 'press!'], say); assert(g.out[0]?.ok && g.passed() === 1, say + JSON.stringify([g.out, g.words])); assert.deepEqual(g.words, []);
}
for (const phone of [false, true]) {   // 用點的（按一下就放）：再停、再按，第三下起當成按住，不會卡在這裡，也不說他錯
  const g = game(phone, [5, -1], 0); let n = 0;
  for (let i = 0; i < 4000 && !g.out.length; i++) g.tick(1 / 60, (s) => { if (!phone) push(g, s); if (s.ui === 'press!' || s.ui === 'go!' && phone) { if (++n % 6 === 0) { g.press(); g.up(); } } });
  assert(g.out[0]?.ok, '一直用點的也要過得去 ' + g.seen); assert.deepEqual(g.words, []); assert.equal(g.W.recv, null, '幫他按住的，接完要放開');
}
for (const phone of [false, true]) for (const [n, at] of AT.entries()) for (const [fps, fr] of Object.entries(FPS)) for (const late of [0.15, 0.35]) {   // 第二顆：不停。看到字 late 秒後才動
  const g = game(phone, at, 1, (n + (late > 0.2)) % 2 ? 2 : -2), { W } = g, say = `不停：${phone ? '手機' : '電腦'}、站在 ${at}、${fps}、反應 ${late} 秒　`; let since = 0, u0 = '', go = false, held = false;
  for (let i = 0; i < 4000 && !g.out.length; i++) g.tick(Math.min(0.05, fr(i)), (s, dt) => {
    const u = s.ui || ''; assert(!u.endsWith('!'), '第二顆不能停'); if (u !== u0) { u0 = u; since = 0; } since += dt; if (u === 'go' && since >= late) go = true;
    const dx = s.at[0] - W.x, dz = s.at[1] - W.z, d = Math.hypot(dx, dz), v = at[0] > 8 ? 3.6 : RUN; W.want = go && d > 0.08 ? [dx / d * v, dz / d * v] : [0, 0];
    if (!held && since >= late && (phone ? u === 'go' : u === 'press')) { held = true; g.press(); }
  });
  assert(g.out[0]?.ok && g.passed() === 1, say + JSON.stringify([g.out, g.words, g.seen]));
}
for (const [why, plan] of [['太慢去', {}], ['要按住接球', { run: 1 }], ['沒站到圈裡', { hold: 1 }], ['面向網子接', { run: 1, hold: 1, back: 1 }]]) {   // 沒做到只說一個詞
  const g = game(false, [5.5, 0], 1), { W } = g; if (plan.back) W.yaw += 1.8;
  for (let i = 0; i < 2000 && !g.out.length; i++) g.tick(1 / 60, (s) => { let dx = s.at[0] - W.x, dz = s.at[1] - W.z; if (plan.back) { const y = s.yaw, f = 0.8; dx += Math.sin(W.yaw) * f - Math.sin(y) * f; dz += Math.cos(W.yaw) * f - Math.cos(y) * f; } const d = Math.hypot(dx, dz); W.want = plan.run && d > 0.05 ? [dx / d * RUN, dz / d * RUN] : [0, 0]; if (plan.hold && !W.recv && g.left() < 0.5) g.press(); });
  assert.equal(g.out[0]?.ok, false, why); assert.equal(g.words.join(), why, JSON.stringify(g.out[0]));
}
{ // 別人先碰走：不怪他；連線時不會停時間；衝刺中按接球不會變成撲救
  const g = game(true, [5, 0], 1); g.c.rectTouch('aiT', 'bump'); assert.equal(g.out[0].ok, false); assert.deepEqual(g.words, []);
  const n = game(true, [5, 0], 0); n.c.NET.on = true; assert.equal(n.c.rectTick(1 / 60), false); assert.equal(n.S(), null);
  const k = game(false, [5, 0], 0); k.W.keys.add('shift'); k.press(); assert(k.W.recv?.hold && !k.W.dive);
}
// 12-30 停住一直沒做到：遊戲幫他做（S.auto、S.help，什麼時候幫在 13-z-teach-stuck.js），完全不按也走得完
for (const phone of [false, true]) for (const at of AT) {
  const g = game(phone, at, 0); let ok = false, n = 0; for (let i = 0; i < 6000 && !g.out.length && !ok; i++) g.tick(1 / 60, (s) => { if (!s) return; if (/\?$/.test(s.ph) && ++n % 30 === 0) { s.auto = s.help = true; if (phone || s.ph === 'press?') s.taps = 3; } });
  assert(ok || g.out[0]?.ok, `${phone ? '手機' : '電腦'}、站在 ${at}：不按也要走得完 ` + JSON.stringify([g.out, g.seen]));
}
console.log('verify-recv-teach：全部通過');

// 攔網教學（12-28 使用者「要做」、12-27「什麼時候要籃網 怎麼轉籃網手」）：照畫面做一定攔得到；第一顆停三次，第二顆不停；手不移就碰不到；沒做到只說一個詞
const assert = require('node:assert/strict'), vm = require('node:vm');
const { engine, source, constSource } = require('./tutorial-engine.cjs');
const RUN = 2.6, UP = 0.45;   // UP 對面離地到打到球幾秒
function game(phone, at, stage) {
  const f = engine(), c = f.c, W = c.walk, el = {}; let now = 5000; f.setTime(now);
  c.$ = () => Object.assign(el, { hidden: false, style: {}, dataset: {}, clientWidth: 0 }); c.PHONE_VIEW = phone; c.LOBBY_MODE = false; c.window.__rkOn = false; c.roomSpectator = () => false; c.PF = { yaw: 0 }; c.pfCam = () => phone; c.VBSettings.values.keys = {}; c.VBSettings.keyName = String; c.esc = String;
  c.staPay = () => 1; c.VB_BLOCK_WORD = {}; for (const n of ['recHit', 'vbPop', 'vbGradePop', 'buzz', 'vbHitStop', 'vbImpact', 'vbBlockFx']) c[n] = () => {}; c.gameRandom = () => 0.99; c.vmSay = () => {}; c.VM_OPT = {}; c.vbSetPhone = () => phone; c.vbManualSetCancel = () => {};
  for (const n of ['vbBlockHands', 'vbBlockTest', 'vbBlockOutcome', 'vbBlockApply', 'vbFwd']) if (typeof c[n] !== 'function' || n.startsWith('vbBlock')) vm.runInContext(source(n), c);
  const court = c.state.items[0], sg = 1, put = (x, z) => c.toWorldOf(court, sg * x, z); [W.x, W.z] = put(at[0], at[1]); c.camera.position.set(W.x, c.EYE, W.z);
  const [nx, nz] = put(0, at[1]); W.yaw = c.PF.yaw = Math.atan2(W.x - nx, W.z - nz); W.joy = { x: 0, y: 0 };
  const m = new c.THREE.Mesh(), b = { m, v: new c.THREE.Vector3(), rest: 0, lk: 'set' }, [mx, mz] = put(-1.9, 0); m.position.set(mx, 2.4, mz); c.balls.push(b);
  Object.assign(c.VM, { on: true, host: true, phase: 'rally', ball: b, six: false, c: court, t: 0, ai: new Map(), team: [['me', 'aiT'], ['ai1', 'ai2']], touch: { team: 1, n: 2, last: 'ai1' }, sc: [0, 0], poss: [null, null] }); c.NET.peers = new Map();
  c.vmTeamOf = (id) => (id === 'me' || id === 'aiT' ? 0 : 1); c.vmPos = () => null; c.vmOnTouch = () => {}; c.vmGrade = () => {};
  const words = [], seen = [], out = [], a = { y: 0, vy: 0 }; vm.runInContext('spkWord = this.W0', Object.assign(c, { W0: (w) => words.push(w) }));
  c.O = { stage, c: court, sg, side: 1, el: null, ring: () => {}, att: () => a, done: (r) => out.push(r) }; c.B = b;
  const side = vm.runInContext('blktStart(B, O); blktSide(O.c, O.sg)', c), [tx, tz] = put(-0.85, side * 1.7), T = 1.7, p = m.position; b.v.set((tx - p.x) / T, (3.2 - p.y) / T + 4.9 * T, (tz - p.z) / T); c.Z = side; vm.runInContext('blktSet(Z)', c);
  const S = () => vm.runInContext('BLKT', c), left = () => vm.runInContext('blktLeft()', c); let shot = false, gone = 0;
  const tick = (wall, input) => {
    f.setTime(now += wall * 1000); const v0 = tick.v ?? c.performance.now(), dt = Math.min(0.05, ((tick.v = c.performance.now()) - v0) / 1000), held = c.blktTick(dt), s = S(); if (s && s.ui && s.ui !== seen.at(-1)) seen.push(s.ui); input(s, dt); if (held) return;   // 放開的那一格 dt 是 0，遊戲照樣更新一次
    c.VB.dt = dt; const mv = s && !s.stage && ['run', 'wait'].includes(s.ph) ? c.blktGo(dt) : W.want || [0, 0]; if (!W.air) { W.x += mv[0] * dt; W.z += mv[1] * dt; }
    c.vbAirStep(dt); c.vbBlockHands(dt); c.camera.position.set(W.x, c.EYE + (W.air ? W.air.y : 0), W.z);
    const t = s ? left() : 0; if (s && !shot) { if (t < UP) { gone += dt; a.y = Math.max(0.01, 3.6 * gone - 4.9 * gone * gone); a.vy = 3.6 - 9.8 * gone; } if (t <= dt / 2) { shot = true; b.v.set(0, 0, 0); c.blktShot(b); } }
    c.updateBalls(dt);
  };
  return { f, c, W, b, S, a, tick, left, seen, out, words, put, side };
}
const walk = (g, s, on) => { const { W } = g, dx = s.at[0] - W.x, dz = s.at[1] - W.z, d = Math.hypot(dx, dz); W.want = on && d > 0.12 ? [dx / d * RUN, dz / d * RUN] : [0, 0]; };
const keys = (g, s, on) => { const { W } = g, y = W.yaw, dx = s.at[0] - W.x, dz = s.at[1] - W.z, f = -dx * Math.sin(y) - dz * Math.cos(y), r = dx * Math.cos(y) - dz * Math.sin(y); for (const [k, v] of [['w', f > 0.1], ['s', f < -0.1], ['d', r > 0.1], ['a', r < -0.1]]) on && v ? W.keys.add(k) : W.keys.delete(k); };
const AT = [[4, 0], [5, -2.1], [3.5, 3], [1.7, 1.5], [1.6, -2], [5, 1]], FPS = { '60 張': () => 1 / 60, '20 張': () => 1 / 20, '一張 0.15～0.4 秒': (n) => 0.15 + ((n * 37) % 100) / 400 };
for (const phone of [false, true]) for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) {   // 第一顆：停三次，沒動就一直停著；照做一定攔到
  const g = game(phone, at, 0), { W } = g, say = `${phone ? '手機' : '電腦'}、站在 ${at}、${fps}　`; let idle = 0, last = '', y = 0;
  for (let i = 0; i < 6000 && !g.out.length; i++) g.tick(fr(i), (s) => {
    if (!s) return; const u = s.ui || ''; if (u !== last) { last = u; idle = u.endsWith('!') && s.ph.endsWith('?') ? 30 : 0; y = g.b.m.position.y; } if (idle > 0) { idle--; assert.equal(g.b.m.position.y, y, '停住時球不能動'); return; }
    keys(g, s, u === 'go!' || s.ph === 'run'); if (u === 'jump!' && s.ph === 'jump?') g.c.vbJump('block'); if (u === 'move!' && s.ph === 'move?') W.blkAim = Math.max(-0.5, Math.min(0.5, (W.blkAim || 0) + s.dir * 0.05));
  });
  assert.deepEqual(g.seen, ['go!', 'jump!', 'move!'], say + g.seen); assert(g.out[0]?.ok && g.out[0].hit.kind === 'stuff', say + JSON.stringify(g.out)); const [vx] = g.c.toLocalOf(g.c.VM.c, g.b.m.position.x + g.b.v.x, g.b.m.position.z + g.b.v.z); assert(vx < 0, say + '球要回對面');
  if (process.env.SHOW) console.log(say, JSON.stringify(g.out[0]));
}
for (const phone of [false, true]) for (const at of AT) for (const stop of [0.55, 0.35]) {   // 12-30 走進看得到的圈裡就鬆手：算到了，不能停住再叫他走到圈裡
  const g = game(phone, at, 0), { W } = g; let gone = 0;
  for (let i = 0; i < 6000 && !g.out.length; i++) g.tick(1 / 60, (s) => { if (!s) return; const u = s.ui || ''; if (Math.hypot(s.at[0] - W.x, s.at[1] - W.z) < stop) gone = 1; keys(g, s, !gone && (u === 'go!' || s.ph === 'run'));
    if (u === 'jump!' && s.ph === 'jump?') g.c.vbJump('block'); if (u === 'move!' && s.ph === 'move?') W.blkAim = Math.max(-0.5, Math.min(0.5, (W.blkAim || 0) + s.dir * 0.05)); });
  assert(g.out[0]?.ok, `站進圈裡鬆手：${phone ? '手機' : '電腦'}、${at}、${stop}　` + JSON.stringify([g.out, g.seen, g.S()?.ph]));
}
let n = 0, ok = 0; const bad = [];
for (const phone of [false, true]) for (const at of AT) for (const [fps, fr] of Object.entries(FPS)) for (const late of [0.15, 0.25, 0.35]) {   // 第二顆：不停。看到字 late 秒後才動
  const g = game(phone, at, 1), { W } = g; let since = 0, u0 = '', go = false, jump = false;
  for (let i = 0; i < 6000 && !g.out.length; i++) g.tick(fr(i), (s, dt) => {
    if (!s) return; const u = s.ui || ''; assert(!u.endsWith('!'), '第二顆不能停'); if (u !== u0) { u0 = u; since = 0; } since += dt; if (u === 'go' && since >= late) go = true; walk(g, s, go);
    if (u === 'jump' && since >= late && !jump) { jump = true; g.c.vbJump('block'); } if (u === 'move' && since >= 0.05) W.blkAim = Math.max(-0.5, Math.min(0.5, (W.blkAim || 0) + s.dir * 6 * dt));
  });
  n++; if (g.out[0]?.ok) ok++; else bad.push(`${phone ? '手機' : '電腦'} ${at} ${fps} ${late}：${JSON.stringify(g.out[0])} ${g.words}`);
}
console.log(`不停的球照字做：${ok}／${n} 攔到`); if (process.env.SHOW) console.log(bad.join('\n')); assert(ok / n > 0.9, bad.slice(0, 5).join('\n'));
for (const [why, plan] of [['沒站到他前面', {}], ['要按攔網', { run: 1 }], ['手沒移過去', { run: 1, jump: 0.15 }], ['跳太早', { run: 1, early: 1 }]]) {   // 沒做到只說一個詞
  const g = game(false, [3.5, 1], 1); let t = 0; for (let i = 0; i < 4000 && !g.out.length; i++) g.tick(1 / 60, (s, dt) => { if (!s) return; walk(g, s, plan.run); if (s.up) t += dt; if (plan.jump && t >= plan.jump && !s.jumped || plan.early && g.left() < 1.1 && !s.jumped) g.c.vbJump('block'); });
  assert.equal(g.out[0]?.ok, false, why); assert.equal(g.words.join(), why, JSON.stringify(g.out[0]));
}
{ const g = game(true, [4, 0], 0); g.c.NET.on = true; assert.equal(g.c.blktTick(1 / 60), false); assert.equal(g.S(), null); }   // 連線時不停時間
// ---- 新手教學的攔網課（js/tutorial.js）：教練真的助跑、跳起來扣，左、中、右換著來；第二步 3 顆中 2 顆
const { blockBot } = require('./block-bot.cjs');
for (const phone of [false, true]) for (const side of [-1, 1]) {
  const f = engine(), c = f.c, W = c.walk; c.PHONE_VIEW = phone; [W.x, W.z] = c.toWorldOf(c.state.items[0], side * 2, 0); f.api.start('block'); const bot = blockBot(f), lanes = new Set(); let top = 0, off = 0, last = null;
  f.until(() => f.api.view().phase === 'complete', () => {
    bot.step(null); const h = c.coach.hitters[0]; if (!h) return; const [x, z] = c.toLocalOf(c.coach.court, h.g.position.x, h.g.position.z); top = Math.max(top, h.g.position.y); assert(x * side < -0.5, '教練不能碰網：' + x);
    if (c.coach.hitUntil && c.coach.hitUntil !== last) { last = c.coach.hitUntil; lanes.add(Math.round(z * 10) / 10); off = Math.max(off, Math.abs(z - c.toLocalOf(c.coach.court, c.coach.ball.m.position.x, c.coach.ball.m.position.z)[1])); assert(h.g.position.y > 0.4, '打到球時人要在空中：' + h.g.position.y); }
  }, 6000);
  assert(top > 0.6 && top < 0.75, '教練跳起來 ' + top); assert(lanes.size >= 3, '左、中、右：' + [...lanes]); assert(off < 0.3, '教練要在球那裡扣：' + off); assert.deepEqual(bot.seen.slice(0, 3), ['go!', 'jump!', 'move!']); assert(!bot.seen.slice(3).some((u) => u.endsWith('!')), '第二步不停：' + bot.seen); assert.equal(c.balls.length, 0); assert.equal(c.coach.objects.length, 0);
}
for (const [why, plan] of [['沒站到他前面', { stay: 1 }], ['要按攔網', { jump: null }], ['手沒移過去', { aim: false }], ['跳太早', { early: 1.1 }]]) {   // 做錯：不算、說一個詞；連兩顆沒做到，下一顆再停一次教他
  const f = engine(), c = f.c; f.api.start('block', 1); if (f.api.view().step !== 1) { const b0 = blockBot(f); f.until(() => f.api.view().phase === 'success', () => b0.step(null), 1500); f.advance(); }
  const bot = blockBot(f); f.until(() => bot.seen.includes('go!'), () => bot.step(plan), 3000); assert.equal(f.api.view().reps, 0, why); assert.equal(f.api.view().hint, why); assert.equal(f.api.view().step, 1);
}
// ---- 地上的黃圈（12-28 使用者「為什麼落點跟打的人位置不一樣」）：教學把對面那一舉改到左右兩邊以後，比賽的攻擊點圈（VB.setSpot）要跟著球，扣的人就在那裡
{ const f = engine(), c = f.c, court = c.state.items[0]; vm.runInContext('var TEACH = { el: null }; function teachRing() {}', c); for (const n of ['vbMarkSet', 'vbSetSide', 'vbSentOver', 'teachFly', 'teachBlockBall']) vm.runInContext(source(n), c);
  c.vmW = (x, z) => c.toWorldOf(court, x, z); c.vmL = (x, z) => c.toLocalOf(court, x, z); c.vmSide = (t) => (t ? -1 : 1); c.vmTeamOf = (id) => (id === 'me' ? 0 : -1); c.vmPos = () => null; Object.assign(c.VM, { on: true, c: court, poss: [null, {}], ai: new Map() });
  for (const at of [[4, 2], [4, -2], [1.7, 0.5]]) for (const aim of [0, 1.7, -1.7]) {   // aim：電腦原本要舉去哪裡
    [c.walk.x, c.walk.z] = c.vmW(...at); const b = { m: new c.THREE.Mesh(), v: new c.THREE.Vector3(), lk: 'bump', rest: 0 }, p = b.m.position, fly = (x, z, y, T) => { const [wx, wz] = c.vmW(x, z); b.v.set((wx - p.x) / T, (y - p.y) / T + 4.9 * T, (wz - p.z) / T); };
    p.set(...((q) => [q[0], 1, q[1]])(c.vmW(-5, 1))); c.B = b; c.teachBlockBall(b, 1, { stage: 1 }); p.set(...((q) => [q[0], 2.3, q[1]])(c.vmW(-1.9, 0)));
    b.lk = 'set'; fly(-0.9, aim, 3, 1.1); c.vbMarkSet(b); c.teachBlockBall(b, 2, {}); const s = vm.runInContext('VB.setSpot', c), S = vm.runInContext('BLKT', c), hit = c.vbPredict(p, b.v, 2.9), d = Math.hypot(s.x - hit.x, s.z - hit.z), z = (q) => c.vmL(...q)[1];
    assert(s.b === b && d < 0.05, `站在 ${at}、原本舉到 ${aim}：黃圈離扣球的地方 ${d.toFixed(2)} 公尺`); assert(z([s.x, s.z]) * z(S.at) > 0 && Math.abs(z([s.x, s.z]) - z(S.at)) < 0.4, '你要站的地方在他正前面'); c.blktStop(); } }
{ const g = game(false, [4, 0], 1); let on = 0; vm.runInContext('blktSet(null); BLKT.set = false', g.c); g.S().ring = (v) => { on += !!v; }; for (let i = 0; i < 5; i++) g.c.blktTick(1 / 60); assert.equal(on, 0, '還沒決定從哪邊扣：不畫圈'); assert.notEqual(g.S().ui, 'go', '沒有圈就不能叫他走到黃圈');
  g.c.Z = g.side; vm.runInContext('blktSet(Z)', g.c); g.c.blktTick(1 / 60); assert(on > 0 && g.S().ui === 'go', '決定了才畫圈、叫他去'); }
// 12-30 停住一直沒做到：遊戲幫他做（S.auto、S.help，什麼時候幫在 13-z-teach-stuck.js），完全不按也走得完
for (const phone of [false, true]) for (const at of AT) {
  const g = game(phone, at, 0); let ok = false, n = 0; for (let i = 0; i < 6000 && !g.out.length && !ok; i++) g.tick(1 / 60, (s) => { if (!s) return; if (/\?$/.test(s.ph) && ++n % 30 === 0) { s.auto = s.help = true; } });
  assert(ok || g.out[0]?.ok, `${phone ? '手機' : '電腦'}、站在 ${at}：不按也要走得完 ` + JSON.stringify([g.out, g.seen]));
}
// 12-30 使用者真手機「這個卡住了 一直閃」：來回拖、只拖一小段、先拖錯邊、按著鍵拖，都要往下走，而且不能停、放、停、放
for (const phone of [false, true]) for (const [why, aim] of [['來回拖', (n) => 0.17 + 0.17 * Math.sin(n / 3)], ['拖一點點', (n) => Math.min(0.13, n * 0.01)], ['先拖錯邊', (n) => (n < 20 ? -n * 0.02 : Math.min(-0.2, -0.4 + (n - 20) * 0.01))], ['拖過頭', () => 0.5], ['拖到就彈回去', (n) => (n === 5 ? 0.31 : 0)]]) {
  const g = game(phone, [4, 0], 0), { W, c } = g; let n = 0, flip = 0, was = null, wall = 0; const K = vm.runInContext('teachClock()', c);
  for (let i = 0; i < 6000 && !g.out.length; i++) g.tick(1 / 60, (s) => { if (!s) return; const u = s.ui || ''; keys(g, s, u === 'go!' || s.ph === 'run'); if (s.ph === 'jump?') c.vbJump('block'); if (s.ph === 'move?' || s.ph === 'slide') { W.blkAim = aim(++n) * s.dir; wall++; if (was != null && was !== K.held) flip++; was = K.held; } });
  assert(g.out[0]?.ok && g.out[0].hit.kind === 'stuff', `${phone ? '手機' : '電腦'} ${why}：要攔得到 ` + JSON.stringify(g.out)); assert(flip <= 1, `${why}：停住只能放開一次，不能一直閃 ${flip}`); assert(wall < 90, `${why}：1.5 秒內要往下走 ${wall}`);
}
{ // 手指按著、但是沒往球的方向拖：照樣停著；搖桿推在邊緣（一格有、一格沒有）走路時不能停停放放
  const g = game(true, [4, 0], 0); let n = 0; for (let i = 0; i < 1500 && !g.out.length; i++) g.tick(1 / 60, (s) => { if (!s) return; keys(g, s, s.ph === 'go?' || s.ph === 'run'); if (s.ph === 'jump?') g.c.vbJump('block'); if (s.ph === 'move?') { n++; g.W.blkAim = -0.05 * s.dir * (n % 2); } }); assert(n > 300 && !g.out.length, '沒往球拖不能自己過');
  const e = game(true, [5, -2.1], 0), K = vm.runInContext('teachClock()', e.c); let flip = 0, was = null; for (let i = 0; i < 3000 && !['wait', 'jump?'].includes(e.S()?.ph); i++) e.tick(1 / 60, (s) => { if (!s) return; keys(e, s, i % 3 !== 0); if (s.ph === 'go?' || s.ph === 'run') { if (was != null && was !== K.held) flip++; was = K.held; } }); assert(flip <= 2, '走路時一直停停放放 ' + flip);
}
// 12-30 使用者真手機「還是被鎖住了 要滑畫面才有用 不是滑按鈕」：在鍵上滑一點點（拇指 15 像素）就要算；只收得到觸控事件（iPhone 收走手指追蹤）也要；還沒停住就先按著「攔網」也算
for (const [why, act, pre] of [['按住攔網不放', 'block', 0], ['放開再按攔網', 'block', 1], ['接球', 'bump', 1], ['扣球', 'spike', 1], ['舉球', 'set', 1], ['撲救', 'dive', 1], ['停住前就按著攔網', 'block', 2]]) for (const px of [15, 25, 60]) {
  const g = game(true, [4, 0], 0), { c, W } = g, mk = (a) => { const b = { dataset: { act: a }, querySelectorAll: () => [{ style: {} }] }; return { closest: (q) => (q.includes('data-act') ? b : null) }; }, keyB = mk('block'), keyO = mk(act), ev = (type, t, x) => c.blktTouch({ type, changedTouches: [{ identifier: 7, target: t, clientX: x, clientY: 0 }] }); let st = 0, n = 0;
  for (let i = 0; i < 6000 && !g.out.length; i++) g.tick(1 / 60, (s) => {
    if (!s) return; keys(g, s, s.ph === 'go?' || s.ph === 'run'); if (pre === 2 && s.ph === 'wait' && !st) { st = 1; ev('touchstart', keyB, 600); }
    if (s.ph === 'jump?' && !st) { st = 1; ev('touchstart', keyB, 600); c.vbJump('block'); if (pre) ev('touchend', keyB, 600); }
    if (s.ph === 'move?') { n++; if (n === 10 && pre === 1) ev('touchstart', keyO, 700); if (n > 10 && n <= 15) ev('touchmove', pre === 1 ? keyO : keyB, (pre === 1 ? 700 : 600) + s.dir * px * (n - 10) / 5); assert(n < 200, `${why}、滑 ${px} 像素：鎖住了`); }
  });
  assert(g.out[0]?.ok, `${why}、滑 ${px} 像素：` + JSON.stringify(g.out)); if (pre === 2) assert(!g.words.length);
}
// 12-30 使用者選「快」：比賽按住「攔網」滑，跟教學同一個速度；要是各寫各的數字，手感會不一樣
{ const rd = (n) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/gym/game', n), 'utf8'), k = +/const BLKT_KEY = ([\d.]+)/.exec(rd('13-z-block-teach.js'))[1]; assert(k === 0.012, '攔網移手的速度 ' + k); assert(/walk\.blkAim = clamp\(p\.blk \+ dx \* BLKT_KEY, -0\.5, 0\.5\)/.test(rd('17-touch.js')), '比賽的攔網鍵要用 BLKT_KEY'); }
console.log('verify-block-teach：全部通過');

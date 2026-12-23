// 12-23 使用者「可以做回來，放進自由練習裡面有練習接發、練習發球、不同攻擊球路這些」
//   接發球：對面會一直發、每種球都過網而且落在你這半場；發球：落在幾號位算得對；攻擊球路：選的球種真的舉到那裡
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { engine, constSource, source } = require('./tutorial-engine.cjs'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function free(rot = 37, side = 1) {
  const f = engine(), c = f.c; c.state.items[0].rot = rot;
  vm.runInContext('this.AI_TOSS_T=[0.95,1.05];this.AI_TOSS_REL=0.28;', c); vm.runInContext(source('serveVel'), c);
  c.AVP.spikeHit = c.AVP.ready = {};
  c.window.VBTutorial = { active: true, emit() {} };   // 練習進行中：擊球事件才會傳給教練
  [c.walk.x, c.walk.z] = c.toWorldOf(c.state.items[0], side * 5, 0); return f;
}
const loc = (c, p) => c.toLocalOf(c.coach.court, p[0], p[1]);
// ---- 接發球：四種發球、球場兩邊、轉過的球場
for (const side of [1, -1]) for (const kind of ['std', 'float', 'jfloat', 'jump']) {
  const f = free(37, side), c = f.c, T = c.coach; assert(T.startDrill('srecv', '0-' + kind, 3)); assert.equal(T.sg, side);
  let served = 0, last = null;
  for (let i = 0; i < 60 * 25 && T.drill.n < 3; i++) {
    f.tick(1 / 60, () => T.frame()); const b = T.ball; if (b && b !== last) { last = b; served++; assert(loc(c, [b.m.position.x, b.m.position.z])[0] * side < -8, '從對面底線發過來'); }
  }
  assert.equal(served, 3, kind + '：沒接到也會一直發'); assert.equal(T.drill.n, 3); assert.equal(T.drill.ok, 0);
  const [x, z] = loc(c, last.floorHit); assert(x * side > 1.5 && x * side < 11 && Math.abs(z) < 6.5, kind + `：過網、落在自己這邊（${(x * side).toFixed(1)}, ${z.toFixed(1)}）`);
  T.stop(); assert.equal(c.balls.length, 0); assert.equal(T.objects.length, 0);
}
{ // 接起來才算成功，同一球不重複算
  const f = free(), T = f.c.coach; T.startDrill('srecv', '0-mix', 3);
  for (let i = 0; i < 900 && !T.ball; i++) f.tick(1 / 60, () => T.frame());
  T.event('recv', {}, T.ball); T.event('set', {}, T.ball); assert.equal(T.drill.n, 1); assert.equal(T.drill.ok, 1); T.stop();
}
// ---- 發球落在幾號位：對面自己看，右後是 1、左後是 5、左前是 4、右前是 2
for (const side of [1, -1]) {
  const f = free(0, side), T = f.c.coach; T.startDrill('serve', '0-serve', 3); const at = (d, right) => { const p = f.c.toWorldOf(T.court, -side * d, side * right); return T.landZone(p); };
  assert.deepEqual([at(7, 3), at(2, 3), at(2, 0), at(2, -3), at(7, -3), at(7, 0)], [1, 2, 3, 4, 5, 6]);
  assert.equal(at(9.5, 0), 0); assert.equal(at(5, 5), 0); assert.equal(at(-3, 0), 0, '掉在自己這邊'); assert.equal(T.landZone(null), 0); T.stop();
}
{ // 發完自動再給一顆，指定號位才照號位算
  const f = free(), c = f.c, T = c.coach; T.startDrill('serve', '5-serve', 3); const spot = T.world(-7, 3 * -T.sg); c.vbServeAim = () => ({ tx: spot.x, tz: spot.z, court: T.court, sg: T.sg });
  for (let i = 0; i < 60 * 20 && T.drill.n < 2; i++) f.tick(1 / 60, () => { T.frame(); if (c.walk.hold && !c.walk.serve) c.startServe('std'); });
  assert.equal(T.drill.n, 2, '會一直給球'); assert.equal(T.drill.ok, 2); assert.equal(T.drill.note, '落在 5 號位'); T.stop(); assert.equal(c.walk.hold, null);
}
// ---- 攻擊球路：九種都舉得出來，到最高手點附近時在該在的那一邊
for (const [id, want] of [['1-high', 1], ['1-flat', 1], ['2-quick', 0], ['2-high3', 0], ['3-high', -1], ['3-flat', -1], ['4-high', 0], ['5-high', -1], ['6-high', 1]]) {
  const f = free(0), c = f.c, T = c.coach; let set = null; const real = c.vbSendSet; c.vbSendSet = (b, x, z, y, t, ...rest) => { set = { x, z, y, t }; return real(b, x, z, y, t, ...rest); };
  T.startDrill('atk', id, 3); for (let i = 0; i < 600 && !set; i++) f.tick(1 / 60, () => T.frame());
  assert(set, id + '：有舉出來'); const [lx, lz] = loc(c, [set.x, set.z]), L = lz * T.sg; assert(lx * T.sg > 0, id + '：在自己這邊');
  assert(want === 0 ? Math.abs(L) < 2.2 : Math.sign(L) === want && Math.abs(L) > 1.5, `${id}：左右對（${L.toFixed(1)}）`); T.stop();
}
// ---- 定點舉球：電腦每球都傳到舉球員的位置；舉到選的號位才算，舉歪寫差幾公尺；沒舉到也會繼續給球
for (const side of [1, -1]) for (const [id, L, dep] of [['1-high', 3.3, 1], ['2-high3', 0, 1], ['3-high', -3.3, 1], ['6-line3', 3, 3], ['4-line3', 0, 3], ['5-line3', -3, 3]]) {
  const f = free(37, side), c = f.c, T = c.coach; T.startDrill('fset', id, 3);
  const [ax, az] = loc(c, [T.aim.x, T.aim.z]); assert(Math.abs(ax * side - dep) < 0.01 && Math.abs(az * side - L) < 0.01, `${id}：黃圈在選的號位（${(ax * side).toFixed(1)}, ${(az * side).toFixed(1)}）`);
  const play = (hit) => { const n = T.drill.n; let b = null, set = false;
    for (let i = 0; i < 60 * 14 && T.drill.n === n; i++) { f.tick(1 / 60, () => T.frame()); b = T.settled ? null : T.ball;
      if (b && !set && b.v.y < 0 && b.m.position.y < 2.2) { set = true; const [x, z] = loc(c, [b.m.position.x, b.m.position.z]); assert(Math.hypot(x * side - 1.45, z * side + 1.2) < 0.35, `${id}：傳到同一點（${(x * side).toFixed(2)}, ${(z * side).toFixed(2)}）`); if (hit) hit(b); } }
    assert.equal(T.drill.n, n + 1, id + '：一球只算一次'); };
  const to = (off) => (b) => { const p = b.m.position.clone(), t = 1.2; c.vbLaunch(b, p, new p.constructor((T.aim.x + off - p.x) / t, (T.aim.y - p.y) / t + 4.9 * t, (T.aim.z - p.z) / t), 'set'); T.event('set', {}, b); };
  play(to(0)); assert.equal(T.drill.ok, 1); assert.equal(T.drill.note, '到位');
  play(to(3)); assert.equal(T.drill.ok, 1, '舉歪不算'); assert(/^差 [12]\.\d 公尺$|^差 3\.0 公尺$/.test(T.drill.note), T.drill.note);
  play(null); assert.equal(T.drill.ok, 1, '沒舉到不算'); T.stop(); assert.equal(T.objects.length, 0); assert.equal(c.balls.length, 0);
}
// ---- 選單真的叫得到；發球數字跟比賽的電腦同一組；挑戰照舊沒有快攻以外的改動
const tut = read('js/tutorial.js'), ai = read('engine/ai.js');
for (const k of ['self', 'atk', 'fset', 'srecv', 'serve']) assert(tut.includes(k + ": ['"), '自由練習有 ' + k);
assert(/type === 'float' \? 12\.5 : 13, g = type === 'jump' \? 14\.3 : 9\.8/.test(ai) && /std: \[13, 9\.8, 0\.22\], float: \[12\.5, 9\.8, 0\.45\]/.test(read('src/gym/game/13-match-6v6.js')), '發球球速、下墜跟比賽的電腦一樣');
assert(/type="range" name="gap"/.test(tut) && !/data-int=|<select|type="number"/.test(tut), '間隔用拉桿，沒有打字框、下拉選單');
console.log('PASS 自由練習：接發球四種、發球六個號位、攻擊九種球路、定點舉球六個號位');

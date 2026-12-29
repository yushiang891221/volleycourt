// 12-23 使用者「可以做回來，放進自由練習裡面有練習接發、練習發球、不同攻擊球路這些」
//   接發球：對面會一直發、每種球都過網而且落在你這半場；發球：落在幾號位算得對；固定球路：選的球種真的舉到那裡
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
// ---- 固定球路：九種都舉得出來，到最高手點附近時在該在的那一邊
for (const [id, want] of [['1-high', 1], ['1-flat', 1], ['2-quick', 0], ['2-high3', 0], ['3-high', -1], ['3-flat', -1], ['4-high', 0], ['5-high', -1], ['6-high', 1]]) {
  const f = free(0), c = f.c, T = c.coach; let set = null; const real = c.vbSendSet; c.vbSendSet = (b, x, z, y, t, ...rest) => { set = { x, z, y, t }; return real(b, x, z, y, t, ...rest); };
  T.startDrill('atk', id, 3); for (let i = 0; i < 600 && !set; i++) f.tick(1 / 60, () => T.frame());
  assert(set, id + '：有舉出來'); const [lx, lz] = loc(c, [set.x, set.z]), L = lz * T.sg; assert(lx * T.sg > 0, id + '：在自己這邊');
  assert(want === 0 ? Math.abs(L) < 2.2 : Math.sign(L) === want && Math.abs(L) > 1.5, `${id}：左右對（${L.toFixed(1)}）`); T.stop();
}
// ---- 固定球路（12-29 使用者「應該是要寫固定球路」）：同一種球路每顆的出手點、速度、落點一模一樣，人站哪都一樣
for (const side of [1, -1]) for (const id of ['1-high', '1-flat', '2-quick', '2-high3', '3-high', '4-high', '5-high', '6-high']) {
  const f = free(37, side), c = f.c, T = c.coach, got = [], real = c.vbSendSet; c.vbSendSet = (b, x, z, y, t, ...rest) => { const p = b.m.position.clone(); real(b, x, z, y, t, ...rest); got.push([p.x, p.y, p.z, b.v.x, b.v.y, b.v.z, x, z, y, t].map((v) => v.toFixed(4)).join()); };
  T.startDrill('atk', id, 3); for (let i = 0; i < 60 * 60 && got.length < 3; i++) { if (i % 170 === 0) [c.walk.x, c.walk.z] = c.toWorldOf(c.state.items[0], side * (3 + i % 3), i % 5 - 2); f.tick([1 / 60, 1 / 45, 1 / 90][i % 3], () => T.frame()); }
  assert.equal(got.length, 3); assert.equal(new Set(got).size, 1, `${id}：每顆都一樣`); T.stop();
}
// ---- 12-29 練習裡亮哪顆鍵跟比賽同一刻一樣；發球提示短、拋過兩次不再出現、只在專項和自由練習
{ const cutFn = (src, n) => { const i = src.search(new RegExp('^ *function ' + n + '\\(', 'm')), ind = src.slice(i).match(/^ */)[0], j = src.indexOf('\n' + ind + '}', i); return src.slice(i, j + ind.length + 2); };
  const T17 = read('src/gym/game/17-touch.js').replace(/\r/g, ''), I6 = read('src/gym/game/06-interact.js').replace(/\r/g, '');
  const ph = (mode, lk, o = {}) => new Function('TUT_COACH', 'walk', 'document', cutFn(T17, 'pracPhase') + '\nreturn pracPhase();')({ drill: mode && { mode }, settled: !!o.settled, ball: lk && { lk } }, { hold: o.hold }, { body: { classList: { contains: () => false } } });
  assert.deepEqual([ph('atk', 'set').k, ph('atk', 'set').main], ['third', 'spike'], '球舉給你：亮扣球'); assert.equal(ph('atk', 'bump'), null); assert.equal(ph('atk', 'spike'), null); assert.equal(ph('atk', 'set', { settled: true }), null); assert.equal(ph('atk', 'set', { hold: {} }), null);
  assert.equal(ph('set', 'bump').main, 'set', '傳給你舉：亮舉球'); assert.equal(ph('fset', 'bump').main, 'set'); assert.equal(ph('serve', null), null); assert.equal(ph(null, 'set'), null);
  assert.match(T17, /HOT = \{ ready: 'spike'/); assert.match(T17, /if \(!VM\.on\) return pracPhase\(\);/);
  const E = { store: {}, phase: 'drill', walk: {}, touch: true }, mk = () => new Function('E', `const walk = E.walk, coarse = () => E.touch, localStorage = { getItem: (k) => E.store[k] ?? null, setItem: (k, v) => { E.store[k] = String(v); } }, window = { VBTutorial: { view: () => ({ phase: E.phase }) } }, SRV_TIP = { n: null, was: false };\n${cutFn(I6, 'srvTip')}\nreturn srvTip;`)(E);
  let f = mk(); const toss = () => { E.walk.jserve = {}; f(); f(); E.walk.jserve = null; return f(); }; assert(f().length > 5 && f().length < 16, '提示要短'); E.phase = 'running'; assert.equal(f(), '', '新手教學有自己的說明'); E.phase = 'drill';
  assert(toss()); assert.equal(toss(), '', '拋過兩次就不再出現'); f = mk(); assert.equal(f(), '', '下次進來也不出現'); }
// ---- 跑動舉球（原本叫定點舉球，12-24 使用者改名）：每球拋到不同地方，而且跑得到；想舉哪就舉哪，舉起來就算，只寫舉到幾號位；沒舉到也會繼續給球
for (const side of [1, -1]) {
  const f = free(37, side), c = f.c, T = c.coach; T.startDrill('fset', '0-fset', 3); const at = [], far = [], tight = [];
  const play = (hit) => { const n = T.drill.n; let t0 = null, set = false, from = null, k = 0, up = null;
    for (let i = 0; i < 60 * 14 && T.drill.n === n; i++) { f.tick(1 / 60, () => T.frame()); const b = T.settled ? null : T.ball;
      if (b && t0 === null) { t0 = i; from = loc(c, [c.walk.x, c.walk.z]); }
      if (b && up === null && b.v.y < 0 && b.m.position.y < 2.8) up = loc(c, [b.m.position.x, b.m.position.z])[0] * side;   // 跳起來的手高
      if (b && !set && b.v.y < 0 && b.m.position.y < 2.2) { set = true; const p = [b.m.position.x, b.m.position.z], [x, z] = loc(c, p), r = Math.hypot(x - from[0], z - from[1]), s = (i - t0) / 60;
        const net = x * side < 0.6; tight.push(net); if (net) assert(up > 0.3 && up < 0.6 && x * side > 0.12, `貼網球：跳起來碰球時離網 ${up.toFixed(2)} m、站著的高度還沒碰到網（${(x * side).toFixed(2)} m）`);   // 12-24 使用者「4球大概1球吧」
        assert((net || x * side > 0.8) && x * side < 6.2 && Math.abs(z) < 4, `落在自己這邊場內（${(x * side).toFixed(1)}, ${z.toFixed(1)}）`); assert((s - 0.3) * 2.6 + 0.6 >= r, `平常跑步跑得到：${r.toFixed(1)} m、${s.toFixed(2)} 秒`);
        if (at.length) { const q = at[at.length - 1]; assert(Math.hypot(x - q[0], z - q[1]) > 0.8, '跟上一球不同地方'); } at.push([x, z]); far.push(r); [c.walk.x, c.walk.z] = p; if (hit) hit(b); } }
    assert.equal(T.drill.n, n + 1, '一球只算一次'); };
  const to = (depth, L) => (b) => { const p = b.m.position.clone(), a = T.world(depth, L * side), t = 1.2; c.vbLaunch(b, p, new p.constructor((a.x - p.x) / t, (2.95 - p.y) / t + 4.9 * t, (a.z - p.z) / t), 'set'); T.event('set', {}, b); };
  for (const [depth, L, name] of [[1, 3.3, '4 號位'], [1, 0, '3 號位'], [1, -3.3, '2 號位'], [3, 3, '後排 5 號位'], [3, 0, '後排 6 號位'], [3, -3, '後排 1 號位']]) { play(to(depth, L)); assert.equal(T.drill.note, '舉到 ' + name); }
  assert.equal(T.drill.ok, 6, '舉到哪都算'); play(null); assert.equal(T.drill.ok, 6, '沒舉到不算'); for (let k = 0; k < 12; k++) play(null);
  for (let k = 0; k + 4 <= tight.length; k += 4) assert.equal(tight.slice(k, k + 4).filter(Boolean).length, 1, '每四球剛好一球貼網：' + tight.map(Number).join(''));
  assert(Math.max(...far) > 2 && Math.min(...far) < 2, '近的遠的都有：' + far.map((r) => r.toFixed(1))); T.stop(); assert.equal(T.objects.length, 0); assert.equal(c.balls.length, 0);
}
// ---- 選單真的叫得到；發球數字跟比賽的電腦同一組；挑戰照舊沒有快攻以外的改動
const tut = read('js/tutorial.js'), ai = read('engine/ai.js');
for (const k of ['self', 'atk', 'fset', 'srecv', 'serve']) assert(tut.includes(k + ": ['"), '自由練習有 ' + k);
assert(/type === 'float' \? 12\.5 : 13, g = type === 'jump' \? 14\.3 : 9\.8/.test(ai) && /std: \[13, 9\.8, 0\.22\], float: \[12\.5, 9\.8, 0\.45\]/.test(read('src/gym/game/13-match-6v6.js')), '發球球速、下墜跟比賽的電腦一樣');
assert(/type="range" name="gap"/.test(tut) && !/data-int=|<select|type="number"/.test(tut), '間隔用拉桿，沒有打字框、下拉選單');
console.log('PASS 自由練習：接發球四種、發球六個號位、攻擊九種球路、跑動舉球');

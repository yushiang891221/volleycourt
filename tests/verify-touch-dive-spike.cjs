'use strict';
// 12-26 手機「跳」換成「撲救」：真的跑一段物理（tutorial-engine 的球、起跳、揮臂），不開瀏覽器
//   1. 地上點一下「扣」：改前改後打出去的球一模一樣（總機：很多人這樣打，球速和時機不能變）
//   2. 空中再點一下＝吊球、再按住＝蓄力扣；手指抖一下連點（隔不到 0.1 秒）不算；已經碰到球就不能取消
//   3. 撲的方向：搖桿四個方向都對；跟球的落點差不多就撲到球、差很多照搖桿；沒給方向（電腦）跟以前一樣；速度、體力不變
//   4. 「撲」固定在「接」旁邊（使用者 12-26「接球和撲救放一起」）：五顆不互相蓋到、中間有留空；以前自己動過按鍵的人照他原本的排法
const assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const { engine, source, constSource, Vector } = require('./tutorial-engine.cjs');
const touch = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); };
const NEW = cut(touch, '    spike: {\n', '    dive: {'), GAP = touch.match(/const TAP_GAP = \d+;/)[0], LOW = cut(touch, '  const touchLowBall = ', '\n  };') + '\n  };';
// 12-26 改之前（88715724）按下去、放開做的事
const OLD = `spike: {
  down(p) { p.gyro = gyroLive(); GYRO.on = p.gyro; TOUCH.aim = { view: true }; const ground = !walk.air && !walk.jserve; vbPrimaryDown(false); if (ground && walk.chargeArmGround) vbJump('attack'); },
  up(p, dx, dy, dur) { TOUCH.aim = null; GYRO.on = false;
    if (walk.charge && walk.air && !walk.jserve && dur < 160 && Math.hypot(dx, dy) < 14) { walk.charge = null; vbChgHud(); walk.chargeArm = null; walk.chargeArmGround = false; vbAttack(true); return; }
    const g = walk.chargeArmGround && walk.chargeArm && !walk.air; walk.chargeArm = null; walk.chargeArmGround = false; if (walk.charge) vbChargeRelease(); else if (g) vbAttack(false); } },`;
function play(code, taps, ballY, { set, vy = 0 } = {}) {   // taps：[按下, 放開]（毫秒）；ballY：球一開始多高（決定幾秒後到手邊）；回傳打出去那一刻
  const e = engine(), { c, walk } = e; Object.assign(c, { gyroLive: () => true, gyroWant: () => true, spkGyro: () => true, GYRO: {}, TOUCH: {}, vbTossStart() {}, vbTossRelease: () => false, touchAimOf: () => ({}), vbChgHud() {}, okOn: () => false, ROLE_SUPER: {}, vbManualSetCancel() {}, vbOwnSide: () => true });
  c.CHG = { full: 0.42, sw0: 0.72, sw1: 0.88, over: 1, max: 1.2 };
  for (const n of ['vbPrimaryDown', 'vbChargeStart', 'vbChargeRelease', 'vbChargeStep']) vm.runInContext(source(n), c);
  vm.runInContext(`${GAP.replace('const', 'var')} ${LOW.replace('const', 'var')} var ACT = { ${code} };`, c);
  let t = 0; walk.x = 12 + 2.2; walk.z = -8; c.camera.position.set(walk.x, c.EYE, walk.z);
  const [cx, cz] = [12, -8], r = 37 * Math.PI / 180; walk.x = cx + Math.cos(r) * 2.2; walk.z = cz - Math.sin(r) * 2.2; walk.yaw = Math.atan2(Math.cos(r), -Math.sin(r));   // 站網前 2.2 公尺、面向網子
  c.camera.position.set(walk.x, c.EYE, walk.z); const H = c.vbHand(), b = { m: new c.THREE.Mesh(), v: new Vector(0, vy, 0), rest: 0 }; b.m.position.set(H.x, ballY, H.z); b.m.userData = { ball: b }; c.balls.push(b);
  let hit = null; const hitAtk = c.vbHitAttack; c.vbHitAttack = (q, d, tip, chg) => { const n = c.balls.length; hitAtk(q, d, tip, chg); if (!hit) hit = { t: Math.round(t), tip: !!tip, chg: chg == null ? null : +chg.toFixed(3), v: [q.v.x, q.v.y, q.v.z].map((x) => +x.toFixed(4)), n }; };
  const ev = taps.flatMap(([a, z], i) => [[a, 'd', i, z - a], [z, 'u', i, z - a]]).sort((p, q) => p[0] - q[0]), P = taps.map(() => ({})); let i = 0, jumped = 0;
  for (; t < 1500; t += 1000 / 60) { while (i < ev.length && ev[i][0] <= t) { const [, k, n, dur] = ev[i++]; if (k === 'd') c.ACT.spike.down(P[n]); else c.ACT.spike.up(P[n], 0, 0, dur); } e.tick(1 / 60); if (walk.air) jumped = 1; if (hit) break; }
  return { hit, jumped };
}
const js = JSON.stringify; let n = 0, tips = 0;
for (const dur of [30, 60, 90, 110, 130, 150, 180, 210, 260, 330]) for (const y of [4.2, 4.8, 5.4, 6]) { const a = play(OLD, [[0, dur]], y), b = play(NEW, [[0, dur]], y); assert.equal(js(b), js(a), `點一下 ${dur} 毫秒、球高 ${y}：跟以前不一樣`); assert(b.jumped); if (b.hit) { n++; if (b.hit.tip) tips++; } }
assert(n >= 20, '有打到的太少，等於沒測到 ' + n); console.log(`PASS 點一下「扣」40 種時機：跟改之前一模一樣（${n} 種有打到，其中 ${tips} 種本來就會變吊球）`);
{   // 1-2 矮球（最高 2.2 公尺）：人不離地，點一下＝吊、按住再放＝站著打，球都往網子那邊、往上過去
  const o = { vy: 3.4 }, tip = play(NEW, [[30, 90]], 1.6, o), hit = play(NEW, [[30, 330]], 1.6, o), was = play(OLD, [[30, 90]], 1.6, o);
  assert.equal(was.jumped, 1); for (const [n, r, t] of [['點一下', tip, true], ['按住再放', hit, false]]) { assert(r.hit && !r.jumped, n + '：站著打到'); assert.equal(r.hit.tip, t); assert(r.hit.v[1] > 1, n + '：往上推過網'); }
  console.log('PASS 矮球手機也能站著吊、站著打，不會先跳起來');
}
const y = 4.2, one = play(NEW, [[0, 60]], y); assert(one.hit && !one.hit.tip, '點一下＝扣');
const two = play(NEW, [[0, 60], [300, 370]], y); assert(two.jumped && two.hit && two.hit.tip, '點兩下＝吊球 ' + js(two));
const hold = play(NEW, [[0, 60], [250, 500]], y); assert(hold.hit && !hold.hit.tip && hold.hit.chg > 0.4, '點一下再按住＝蓄力扣 ' + js(hold)); assert(Math.hypot(...hold.hit.v) > Math.hypot(...two.hit.v), '蓄力扣比吊球快');
for (const g of [20, 50, 90]) assert.equal(js(play(NEW, [[0, 60], [60 + g, 60 + g + 40]], y)), js(one), `隔 ${g} 毫秒的抖動：跟點一下一樣`);
{ const a = play(NEW, [[0, 60], [one.hit.t + 40, one.hit.t + 90]], y); assert.equal(js(a), js(one), '已經碰到球：再點不能取消'); }
console.log('PASS 點兩下＝吊球、點一下再按住＝蓄力扣、手指抖動不算、碰到球不能取消');

const dive = (yaw, dir, ball) => { const { c, walk } = engine(); walk.x = 12; walk.z = 2; walk.yaw = yaw; c.staUse = () => true; if (ball) { const b = { m: new c.THREE.Mesh(), v: new Vector(0, -1, 0), rest: 0 }; b.m.position.set(12 + ball[0], 2, 2 + ball[1]); c.balls.push(b); } assert(c.vbDive(dir)); const v = walk.dive; return { a: Math.atan2(v.vx, v.vz) * 180 / Math.PI, s: Math.hypot(v.vx, v.vz) }; };
const off = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180), deg = (d) => Math.atan2(d[0], d[1]) * 180 / Math.PI;
{ const c = vm.createContext({ walk: { joy: { x: 0, y: 0 }, yaw: 0, keys: new Set() }, okCam: () => false, OK1: {}, PF: {} }); vm.runInContext(source('vbDivePush'), c); vm.runInContext(cut(touch, '  const touchDiveDir = ', '  // 五顆鈕').replace('const touchDiveDir', 'var touchDiveDir'), c);
  assert.equal(c.touchDiveDir(), null, '沒推＝沒有方向'); c.walk.joy = { x: 0.05, y: 0.05 }; assert.equal(c.touchDiveDir(), null, '手指抖一下不算推');
  for (const yaw of [0, 0.7, 2.4, -1.9]) for (const [x, yy, want, nm] of [[0, -1, 0, '前'], [0, 1, Math.PI, '後'], [-1, 0, Math.PI / 2, '左'], [1, 0, -Math.PI / 2, '右'], [0, -0.2, 0, '輕推前'], [0.2, 0, -Math.PI / 2, '輕推右']]) {
    c.walk.yaw = yaw; c.walk.joy = { x, y: yy }; const d = [...c.touchDiveDir()], w = [-Math.sin(yaw + want), -Math.cos(yaw + want)]; assert(off(deg(d), deg(w)) < 0.01, `搖桿${nm}方向錯`);
    assert(off(dive(yaw, d).a, deg(w)) < 0.01, `往${nm}撲的方向錯`); } }
for (const [dir, ball, w, m] of [[[1, 0], [3, 0.8], [3, 0.8], '差 15 度：撲到球'], [[1, 0], [1.6, 2.4], [1, 0], '差 56 度：照搖桿'], [[-1, 0], [3, 0], [-1, 0], '反方向：照搖桿'], [null, [2, -1], [2, -1], '沒推：往球']]) assert(off(dive(0, dir, ball).a, deg(w)) < 0.01, m);
assert(off(dive(0.7).a, deg([-Math.sin(0.7), -Math.cos(0.7)])) < 0.01 && dive(0.7).s === 5, '沒推、沒球：往前，速度照舊');
for (const b of [[0.3, 0.2], [2, 0], [4.6, 0]]) for (const d of [null, [1, 0], [0, 1], [-1, 0]]) { const s = dive(0, d, b).s; assert(s >= 3.5 - 1e-9 && s <= 7.5 + 1e-9, '速度上下限'); }
console.log('PASS 撲的方向：搖桿四方向、輕推、往球修、沒推往球或往前，速度上下限不變');

// 12-29 使用者「要」：滑「撲救」鍵也能選方向。真的按鍵程式＋真的撲救：按下去馬上撲，0.2 秒內滑＝途中轉過去；不多扣體力、不會變快、身體不會一格跳過去
{ const walkBy = fs.readFileSync(path.join(__dirname, '../src/gym/game/05-walk.js'), 'utf8').match(/  if \(walk\.dive \|\| walk\.down > 0\) \{ if \(walk\.bodyYaw == null\)[^\r\n]*/)[0], TURN = constSource('DIVE_TURN');
  const mk = ({ yaw = 0, body = 0, joy = [0, 0], ball = null, on = true } = {}) => { const { c, walk, tick } = engine(); let sta = 0; Object.assign(c, { staUse: () => (sta++, true), KNOB_ON: on, pfCam: () => true, okCam: () => false, PF: { yaw }, vbManualSetCancel() {}, vbOverheadCancel() {} }); Object.assign(walk, { x: 12, z: 2, yaw: yaw + body, joy: { x: joy[0], y: joy[1] }, keys: new Set() });
    if (ball) { const b = { m: new c.THREE.Mesh(), v: new Vector(0, -1, 0), rest: 0 }; b.m.position.set(12 + ball[0], 2, 2 + ball[1]); c.balls.push(b); }
    vm.runInContext(TURN.replace('const', 'var') + source('vbDivePush') + source('vbRecvZone'), c); vm.runInContext(cut(touch, '  const touchDiveDir = ', '  // 五顆鈕').replace(/const (touchDiveDir|diveSlide)/g, 'var $1') + `var ACT = { ${cut(touch, '    dive: {', '    bump: {')} };`, c); vm.runInContext(`var stepBy = (dt) => { ${walkBy} }`, c);
    const p = { x: 100, y: 100, cx: 100, cy: 100, ox: 100, oy: 100 }; return { c, walk, p, sta: () => sta, run(s) { for (let t = 0; t < s - 1e-9; t += 1 / 60) { tick(1 / 60); c.stepBy(1 / 60); } }, down() { c.ACT.dive.down(p); }, mv(x, y) { c.ACT.dive.move(p, x, y); }, up(x, y) { c.ACT.dive.up(p, x, y, 90); }, v: () => [walk.dive.vx, walk.dive.vz], look: () => walk.bodyYaw + (walk.diveFish ? walk.diveDir : 0) }; };
  const W = (yaw, a) => [-Math.sin(yaw + a), -Math.cos(yaw + a)], DIR = [['前', 0, -30, 0], ['後', 0, 30, Math.PI], ['左', -30, 0, Math.PI / 2], ['右', 30, 0, -Math.PI / 2], ['右前', 22, -22, -Math.PI / 4], ['左前', -22, -22, Math.PI / 4]]; let n = 0;
  for (const yaw of [0, 2.1]) for (const body of [0, 1.2, -1.6]) for (const joy of [[0, 0], [0, -1], [1, 0], [-1, 0]]) for (const wait of [0, 0.05, 0.1, 0.18]) for (const [nm, x, y, a] of DIR) {
    const g = mk({ yaw, body, joy }); g.down(); assert(g.walk.dive && g.walk.dive.t === 0, '按下去那一刻就撲'); g.run(wait); const t0 = g.walk.dive.t, h0 = g.look(), side = !g.walk.diveFish, X = [g.walk.x, g.walk.z]; g.mv(x, y); n++;
    assert(off(deg(g.v()), deg(W(yaw, a))) < 0.01, `滑${nm}：方向錯`); assert.equal(g.walk.dive.t, t0, '時間接著算，不會撲比較久'); assert.equal(g.sta(), 1, '體力只扣一次'); assert(Math.hypot(...g.v()) <= 7.5 + 1e-9);
    if (nm.includes('前')) assert.equal(g.walk.diveFish, true, `滑${nm}要是魚躍`); if (!side && g.walk.diveFish) assert(off(g.look() * 57.29578, h0 * 57.29578) < 0.01, '身體不能一格跳過去'); let big = 0; for (let i = 0; i < 12 && g.walk.dive; i++) { const q = g.look(); g.run(1 / 60); if (g.walk.dive) big = Math.max(big, off(g.look() * 57.29578, q * 57.29578)); } assert(big < 12, '身體轉太快 ' + big);
    assert((g.walk.x - X[0]) * W(yaw, a)[0] + (g.walk.z - X[1]) * W(yaw, a)[1] > 0.4, `滑${nm}：人真的往那邊去`); g.run(1); assert(!g.walk.dive, '照常落地'); }
  { const g = mk({ joy: [0, -1] }); g.down(); g.mv(9, 6); assert(off(deg(g.v()), 180) < 0.01, '手指抖一下不算滑'); g.mv(25, 0); const v = g.v().join(); g.mv(30, 5); assert.equal(g.v().join(), v, '同一個方向不會一直轉'); g.run(0.25); g.mv(-40, 0); assert.equal(g.v().join(), v, '超過 0.2 秒就不能再改'); }
  { const g = mk({ ball: [2, -0.4] }); g.down(); g.run(0.05); g.mv(30, 0); assert(off(deg(g.v()), deg([12 + 2 - g.walk.x, 2 - 0.4 - g.walk.z])) < 0.01, '滑的那邊有球：直接往球撲'); }
  { const g = mk(); g.down(); g.up(24, 0); assert(off(deg(g.v()), deg([1, 0])) < 0.01, '滑得很快、跟放開同一下：也算'); const o = mk({ on: false, joy: [0, -1] }); o.down(); o.mv(30, 0); assert(off(deg(o.v()), 180) < 0.01, '正式站先照舊'); }
  { const g = mk({ joy: [0, -1] }); g.p.cx = 130; g.down(); assert(off(deg(g.v()), deg([1, 0])) < 0.01, '早按、等著的時候就滑好了'); g.walk.diveFish = 'slip'; const v = g.v().join(); g.mv(-30, 0); assert.equal(g.v().join(), v, '踩到香蕉滑倒不能轉'); }
  console.log(`PASS 滑「撲救」選方向 ${n} 種：按下去馬上撲，0.2 秒內滑就轉過去，不多扣體力、不變快`); }

{ const css = fs.readFileSync(path.join(__dirname, '../src/gym/style.css'), 'utf8'), P = { bump: [0, 0, 1.6] };
  for (const k of ['spike', 'set', 'dive', 'block']) { const m = css.match(new RegExp(`pad-row:not\\(\\.one-key\\) \\.vpad[^{]*tb-${k} \\{ --dx: calc\\(var\\(--pad-u\\) \\* ([-.\\d]+)\\); --dy: calc\\(var\\(--pad-u\\) \\* ([-.\\d]+)\\); --s: calc\\(var\\(--pad-u\\) \\* ([.\\d]+)\\)`)); assert(m, '找不到新排法：' + k); P[k] = m.slice(1).map(Number); }
  const gap = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]) - (P[a][2] + P[b][2]) / 2, K = Object.keys(P);
  for (const a of K) for (const b of K) if (a < b) assert(gap(a, b) * 54 >= 6, `${a}／${b} 太近：最小的手機只剩 ${(gap(a, b) * 54).toFixed(1)}`);
  const g = gap('bump', 'dive'); assert(g >= 0.18 && g <= 0.5, '「撲」要在「接」旁邊、中間留空 ' + g.toFixed(2)); assert(gap('spike', 'dive') * 54 >= 10, '「扣」和「撲」太近，會按錯');
  assert(!/touchNear|padSwap|vbTouchIcon/.test(touch) && !/\.vpad\.dv/.test(css), '按鍵不會自己換位置');
  const st = {}, c = vm.createContext({ JSON, Object, Array, KEY: 'k', TOUCH_DEF: {}, localStorage: { getItem: (k) => st[k] ?? null, setItem: (k, v) => { st[k] = v; } } });
  vm.runInContext(cut(touch, "load = () => { let L", '    // 12-14 使用者').replace('load =', 'var load =').trim().replace(/,$/, ';') + cut(touch, '    const oldPos = ', '    const apply = ').replace(/const (oldPos|mine|save)/g, 'var $1').replace('rowPos =', 'rowPos ='), c);
  const row = (L) => { if (L) st.k = JSON.stringify(L); else delete st.k; return c.rowPos(); };
  assert(row(null), '沒動過：新排法'); assert(row({ _v: 2 }), '存過但沒動：新排法'); assert(!row({ _v: 2, set: [-90, -90, 1] }), '以前移過位置：照他原本的'); assert(!row({ _v: 2, set: [null, null, 1.3] }), '以前調過大小：照他原本的'); assert(!row({ bump: [-100, 0, 1] }), '更早以前擺的：照他原本的');
  row({ _v: 2, set: [-90, -90, 1] }); c.save({ _v: 2, set: [-95, -90, 1] }); assert(!c.rowPos(), '舊排法的人再調：還是舊排法'); row(null); c.save({ set: [-95, -90, 1] }); assert(c.rowPos() && JSON.parse(st.k)._v === 3, '新排法的人自己調：留在新排法'); }
console.log('PASS 排列：「撲」固定在「接」旁邊、互不蓋到、不自己換位置；自己動過的人照他原本的');

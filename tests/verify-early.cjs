'use strict';
// 12-29 早按也算（src/gym/game/11-y-early.js）：不開瀏覽器，拿真的檔案跑
//   剛要落地、站起來前 0.25 秒內按的那一下，能動的那一格做一次；早太多、死球、換人發球、球過去了、會連擊都丟掉；開關關著什麼都不做
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-y-early.js'), 'utf8').replaceAll('\r\n', '\n');
let n = 0; const ok = (m) => { n++; console.log('過：' + m); };
function world(sample = true) {
  const W = { t: 1000, did: [], on: {}, no: false, T: { team: 1, n: 1, last: 'x' } }, P = { bx: 3 };
  const walk = { on: true, keys: new Set(), air: null, dive: null, down: 0, recv: null, x: 0, z: 0 }, VM = { on: true, phase: 'rally', srvSeq: 5, ball: { m: { position: { get x() { return P.bx; }, z: 0 } } } }, RP = { on: false };
  const f = new Function('walk', 'VM', 'RP', 'W', 'JUMP_G', 'hands', 'performance', 'addEventListener', `let pose = 'hold'; const window = {}, VBSettings = { sample: ${sample}, key: (e) => e.k };
    const vmTeamOf = () => 0, vmMe = () => 'me', vmSide = () => 1, vmL = (x) => [x, 0], vmTouchNow = () => W.T, vmNoTouch = () => W.no, roomSpectator = () => false;
    const vbReceive = () => { if (walk.keys.has('shift') && vbDive()) return; if (walk.dive || walk.down > 0) return; W.did.push('接'); walk.recv = { hold: true }; }, vbReceiveEnd = () => { if (walk.recv && walk.recv.hold) { walk.recv = null; W.did.push('收'); } };
    const vbJump = (k) => { if (walk.air || walk.dive || walk.down > 0) return; W.did.push(k === 'block' ? '攔' : '跳'); walk.air = { t: 0, y: 0, vy: 4, block: k === 'block' }; }, vbManualSetPrepare = (back) => { if (walk.air?.block || walk.dive || walk.down > 0) return; walk.setAim = { back }; W.did.push(back ? '背舉' : '舉'); }, vbDive = () => { if (walk.air || walk.dive || walk.down > 0) return false; W.did.push('撲'); walk.dive = { t: 0 }; return true; };
    ${src}\nreturn { EARLY, earlyAdd, earlyUp, earlyStep, earlyLeft, get pose() { return pose; } };`);
  const E = f(walk, VM, RP, W, 9.8, { visible: false }, { now: () => W.t }, (k, h) => (W.on[k] ||= []).push(h));
  const orig = { sf: () => { if (!(walk.air?.block || walk.dive || walk.down > 0)) { walk.setAim = { back: false }; W.did.push('舉'); } }, v: () => { const s = walk.keys.has('shift'); if (s && !walk.air && !walk.dive && !(walk.down > 0)) { walk.dive = { t: 0 }; W.did.push('撲'); return; } if (walk.dive || walk.down > 0) return; walk.recv = { hold: true }; W.did.push('接'); }, b: () => { if (!(walk.air || walk.dive || walk.down > 0)) { walk.air = { t: 0, y: 0, vy: 4, block: true }; W.did.push('攔'); } } };
  const ev = (type, k) => { if (type === 'keydown') orig[k]?.(); if (type === 'keyup' && k === 'v' && walk.recv) { walk.recv = null; W.did.push('收'); } for (const h of W.on[type] || []) h({ k, repeat: false, target: null }); };
  const step = (ms) => { for (let i = 0; i < ms; i += 10) { W.t += 10; if (walk.air) { const a = walk.air; a.t += 0.01; a.vy -= 0.098; a.y += a.vy * 0.01; if (a.y <= 0) walk.air = null; } if (walk.down > 0) walk.down = Math.max(0, walk.down - 0.01); E.earlyStep(); } };
  const fall = (left, block = true) => { walk.air = { t: 0.5, y: 0.4, vy: 0, block }; const g = 9.8; walk.air.vy = 0; walk.air.y = g * left * left / 2; };   // 還要 left 秒落地
  return { W, P, walk, VM, RP, E, ev, step, fall };
}
{ const w = world(); w.fall(0.12); w.ev('keydown', 'b'); assert.deepEqual(w.W.did, []); w.step(300); assert.deepEqual(w.W.did, ['攔']); w.walk.air = null; w.step(600); assert.deepEqual(w.W.did, ['攔'], '只做一次'); ok('攔網落地前 0.12 秒按攔：落地那格跳一次'); }
{ const w = world(); w.walk.down = 0.2; w.ev('keydown', ' '); w.step(400); assert.deepEqual(w.W.did, ['跳']); ok('爬起來前按跳：站起來就跳'); }
{ const w = world(); w.walk.down = 0.4; w.ev('keydown', 'b'); w.step(800); assert.deepEqual(w.W.did, []); ok('早 0.4 秒太早：不記'); }
{ const w = world(); w.walk.down = 0.2; w.ev('keydown', 'b'); w.step(50); w.ev('keydown', ' '); w.step(400); assert.deepEqual(w.W.did, ['跳'], '只算最後一下'); ok('連按兩個：只做最後一下'); }
{ const w = world(); w.ev('keydown', 'b'); w.step(100); assert.deepEqual(w.W.did, ['攔']); assert.equal(w.E.EARLY.q, null, '剛剛自己跳的不算早按'); w.step(900); assert.deepEqual(w.W.did, ['攔']); ok('站著按攔：照舊跳一次，不會再記一次'); }
{ const w = world(); w.fall(0.12); w.ev('keydown', 'v'); w.step(60); w.ev('keyup', 'v'); assert(w.walk.recv, '落地前放開：手先不收'); w.step(100); assert(w.walk.recv && w.E.pose === 'bump'); w.step(300); assert.equal(w.walk.recv, null); assert.equal(w.W.did.filter((x) => x === '接').length, 1, '接只做一次'); ok('落地前點一下接：手留到落地後再收，只接一次'); }
{ const w = world(); w.walk.down = 0.2; w.ev('keydown', 'v'); w.step(60); w.ev('keyup', 'v'); w.step(200); assert.deepEqual(w.W.did, ['接']); w.step(300); assert.deepEqual(w.W.did, ['接', '收']); ok('爬起來前點一下接：站起來接一下就收'); }
{ const w = world(); w.walk.down = 1; w.ev('keydown', 'v'); w.step(1050); assert.deepEqual(w.W.did, ['接']); w.step(500); assert(w.walk.recv); w.ev('keyup', 'v'); assert.equal(w.walk.recv, null); ok('倒地時一直按住 V：站起來就接，放開才收'); }
{ const w = world(); w.walk.down = 1; w.ev('keydown', 'v'); w.step(300); w.ev('keyup', 'v'); w.step(1000); assert.deepEqual(w.W.did, []); ok('早就放開：不接'); }
{ const w = world(); w.walk.down = 0.2; w.walk.keys.add('shift'); w.ev('keydown', 'v'); w.step(400); assert.deepEqual(w.W.did, ['撲']); ok('Shift＋V：站起來撲，不會又接又撲'); }
// 1/2 攔網跳著、倒地時按住「舉」：以前電腦一直沒反應（攔網整整 1 秒），手機攔網也沒有
{ const w = world(); w.fall(0.5); w.ev('keydown', 'sf'); w.step(300); assert.deepEqual(w.W.did, []); w.step(500); assert.deepEqual(w.W.did, ['舉']); w.step(300); assert.deepEqual(w.W.did, ['舉'], '只做一次'); ok('攔網跳著就按住 Q：落地抬手'); }
{ const w = world(); w.walk.down = 1; w.ev('keydown', 'oh'); w.step(1100); assert.deepEqual(w.W.did, ['背舉']); ok('倒地時按住 E：站起來抬手，照樣是背舉'); }
{ const w = world(); w.fall(0.5); w.ev('keydown', 'sf'); w.step(100); w.ev('keyup', 'sf'); w.step(800); assert.deepEqual(w.W.did, []); ok('落地前放開 Q：不抬手'); }
{ const w = world(); w.fall(0.5); w.ev('keydown', 'sf'); w.step(100); w.ev('keydown', 'v'); w.step(800); assert(!w.W.did.includes('舉')); ok('按住 Q 又改按 V：聽最後一下'); }
{ const w = world(); w.fall(0.5); w.walk.recv = { hold: true }; w.ev('keydown', 'sf'); w.step(800); assert.deepEqual(w.W.did, ['舉']); ok('攔網空中按住 V 又改按 Q：落地抬手'); }
{ const w = world(); w.walk.down = 1; w.ev('keydown', 'v'); w.step(200); w.ev('keydown', 'oh'); w.step(1100); assert.deepEqual(w.W.did, ['背舉']); ok('倒地時按住 V 又改按 E：站起來只做背舉'); }
{ // 手機：真的事件跑一遍。「接」「舉」都按著，只接後按的那顆
  const t = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8').replaceAll('\r\n', '\n'), cut = (a, b) => { const i = t.indexOf(a), j = t.indexOf(b, i); assert(i >= 0 && j > i, a); return t.slice(i, j); };
  const run = (st, order, rel) => { const did = [], walk = { on: true, air: null, dive: null, down: 0, ...st }, B = ['bump', 'set'].map((act) => ({ dataset: { act }, L: {}, offsetWidth: 90, classList: { add() {}, remove() {} }, style: {}, querySelector: () => null, querySelectorAll: () => [], contains: () => false, setPointerCapture() {}, getBoundingClientRect: () => ({ width: 74 }), addEventListener(k, f) { this.L[k] = f; } })), RESUME = [], any = () => {};
    const ACT = { bump: { down() { did.push('接'); walk.recv = { hold: true }; walk.setAim = null; }, up() { walk.recv = null; } }, set: { down() { did.push('舉'); walk.setAim = {}; walk.recv = null; }, up() { walk.setAim = null; } }, spike: {} };
    new Function('pad', 'ACT', 'walk', 'RESUME', 'PRESS', 'TOUCH', 'performance', 'clearTimeout', 'setTimeout', 'ok', 'actOf', 'any', `const FOLLOW = [], MOVES = [], SYNC = [], RELEASE = [], RP = {}, SETM = {}, skill = {}, VM = {}, window = {}, jid = null, EARLY = { on: false, q: null }, earlyAct = {};
      const tbAdd = any, tbLate = any, keyPress = any, buzz = any, pressNo = any, pressNow = any, pressStuck = any, pressSkip = any, earlyUp = any, setMenuClose = any, knobNew = any, knobMove = any, knobEnd = () => 0, earlyPad = () => false, pressDid = () => true, fake = (x) => x;
      ${cut('  let lastPR = null;', "    b.addEventListener('contextmenu'")} }`)({ querySelectorAll: () => B }, ACT, walk, RESUME, new Map(), {}, { now: () => 1000 }, any, any, () => true, (k) => ACT[k], any);
    const ev = (i, k) => B[i].L[k]({ pointerId: i + 1, type: k, pointerType: 'touch', clientX: 0, clientY: 0, timeStamp: 1, target: B[i], preventDefault() {}, stopPropagation() {} });
    for (const i of order) ev(i, 'pointerdown'); if (rel != null) ev(rel, 'pointerup'); for (const f of RESUME) f(); walk.air = null; walk.down = 0; for (let n = 0; n < 3; n++) for (const f of RESUME) f(); return [did.join(''), walk.recv ? '接' : walk.setAim ? '舉' : '無']; };
  const A = { air: { block: true } }, D = { down: 1 };
  assert.deepEqual(run(A, [1]), ['舉', '舉']); assert.deepEqual(run(A, [1, 0]), ['接', '接'], '先舉後接：不能被舉搶走'); assert.deepEqual(run(A, [0, 1]), ['接舉', '舉'], '先接後舉'); assert.deepEqual(run(D, [1, 0]), ['接', '接']); assert.deepEqual(run(D, [0, 1]), ['舉', '舉']); assert.deepEqual(run(D, [0]), ['接', '接']); assert.deepEqual(run(A, [1], 1), ['', '無'], '落地前放開不做');
  ok('手機「接」「舉」都按著：攔網落地、站起來都只接後按的那顆'); }
{ const w = world(); w.fall(0.5); w.ev('keydown', 'sf'); w.step(100); w.VM.phase = 'dead'; w.step(800); assert.deepEqual(w.W.did, []); ok('死球：不抬手'); }
{ const w = world(); w.fall(0.5, false); w.ev('keydown', 'sf'); w.step(800); assert(!w.E.EARLY.set); ok('扣球跳的空中按 Q：本來就會跳舉，不另外記'); }
{ const t = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8'); assert(t.includes('(A === ACT.set && walk.air && walk.air.block)) p.wait = true;') && t.includes('walk.down > 0 || (walk.air && walk.air.block)) return; p.wait = false;')); ok('手機攔網跳著按住「舉」：落地接上'); }
const drop = (m, act, fn) => { const w = world(); w.walk.down = 0.2; w.P.bx = act === 'b' ? -3 : 3; if (act === 'v') { w.walk.down = 0.2; } w.ev('keydown', act); if (act === 'v') w.ev('keyup', 'v'); w.step(50); fn(w); w.step(500); assert.deepEqual(w.W.did, [], m); ok(m); };
for (const [k, nm] of [['v', '接'], ['b', '攔'], [' ', '跳']]) {
  drop(`死球：${nm}丟掉`, k, (w) => { w.VM.phase = 'dead'; }); drop(`換人發球：${nm}丟掉`, k, (w) => { w.VM.srvSeq++; }); drop(`重播：${nm}丟掉`, k, (w) => { w.RP.on = true; }); drop(`暫停：${nm}丟掉`, k, (w) => { w.walk.paused = true; });
  drop(`我又碰到球：${nm}丟掉`, k, (w) => { w.W.T = { team: 0, n: 1, last: 'me' }; });
}
drop('隊友先接到：接丟掉', 'v', (w) => { w.W.T = { team: 0, n: 1, last: 'mate' }; });
drop('球回到對面：接丟掉', 'v', (w) => { w.P.bx = -3; }); drop('球回到對面：跳丟掉', ' ', (w) => { w.P.bx = -3; }); drop('球已經過來：攔丟掉', 'b', (w) => { w.P.bx = 3; });
drop('會連擊（準心有叉）：接丟掉', 'v', (w) => { w.W.no = true; }); drop('會連擊：跳丟掉', ' ', (w) => { w.W.no = true; });
{ const w = world(); w.walk.down = 0.2; w.ev('keydown', ' '); w.step(50); w.W.T = { team: 0, n: 2, last: 'mate' }; w.step(300); assert.deepEqual(w.W.did, ['跳']); ok('隊友剛舉球：跳照做'); }
{ const w = world(false); w.fall(0.12); w.ev('keydown', 'b'); w.step(300); w.walk.down = 0.2; assert.equal(w.E.earlyAdd('block', () => {}), false); w.step(400); assert.deepEqual(w.W.did, []); assert.deepEqual(Object.keys(w.W.on), [], '關著不聽鍵盤'); ok('開關關著：完全不記'); }
{ const t = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8'), s = fs.readFileSync(path.join(__dirname, '../src/gym/game/05-walk.js'), 'utf8'); assert.equal(t.split('earlyPad(b, A').length, 2); assert.equal(s.split('earlyStep();').length, 2); assert(s.indexOf('jumpY(dt)') < s.indexOf('earlyStep();')); ok('手機按鍵和每格更新都有接上'); }
console.log(`全部通過 ${n} 項`);

'use strict';
// 12-31 使用者「但是發球可以轉的教學要教一下」：發球課教拋出後左右轉線（src/gym/game/13-z-serve-teach.js）
//   第一次停在最高點，亮的格子真的換過去才接著走；沒換過打不出去；換好打得出去、落點就是換過去的那格；第二次起不停。比賽裡的提示最多三次，轉過就不再說
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { phoneServe } = require('./phone-serve-sim.cjs');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8');
let n = 0, moved = 0, edge = 0; const yes = (v, m) => { n++; assert(v, m); };
// o：phone、stage、act(S, api, 停了幾格)＝這一格做什麼
function run(o) {   // slow＝教學停住時一格真的幾秒；frozen＝轉線壞掉（落點怎樣都不動）
  let wall = 1000, api = null; const seen = [], log = { held: 0, words: [] };
  const r = phoneServe({ face: 'mid', back: 1.5, chg: 0.05, fps: 60, match: false, srt() {}, ...o, tick: (c, s, dt, hits) => {
    if (!api) {
      let held = false; const clock = { real: () => wall, get held() { return held; }, hold() { held = true; }, go() { held = false; }, rate() {} };
      Object.assign(c, { teachClock: () => clock, srvGrid() {}, ballHot: {}, esc: (t) => t, innerWidth: 844, LOOK_SENS: 0.0022, locked: () => true, lockMouse() {}, blktKnob() {}, srtKnow: () => { log.know = true; }, TEACH_KEY: { v: 'recv', atk: 'spike' } }); c.renderer ||= { domElement: {} };
      c.document.documentElement.dataset ||= {}; c.VBSettings = { isOpen: false, values: { keys: {}, sensitivity: 1 }, keyName: (k) => k, key: (e) => e.key };
      c.S1 = s; c.O1 = { stage: o.stage || 0, el: null, say: (k, h) => { if (k) seen.push(k + (h ? '!' : '')); } }; vm.runInContext('srvtStart(S1, O1)', c);
      const E = (type, x) => ({ type, preventDefault() {}, stopImmediatePropagation() {}, ...x }), tg = (act) => ({ closest: (q) => (act && q.startsWith('#vpad') ? { dataset: { act }, querySelectorAll: () => [] } : null) });
      api = { c, s, clock, down: (act, x = 700, id = 5) => c.srvtInput(E('pointerdown', { pointerType: 'touch', pointerId: id, clientX: x, clientY: 300, target: tg(act) })), up: (id = 5) => c.srvtInput(E('pointerup', { pointerType: 'touch', pointerId: id })), slide: (x) => c.SRVT?.fing && c.srvtSlide(x),
        click: () => c.srvtInput(E('pointerdown', { pointerType: 'mouse', button: 0, target: tg('') })), move: (px) => vm.runInContext(`srtRad(${-px * 0.0022})`, c), cell: () => vm.runInContext('SRVT ? srvtCell(SRVT.s.aim) : -1', c), hits };
    }
    if (o.frozen) c.srtStep = () => {}; wall += (o.slow && api.clock.held ? o.slow : dt) * 1000; if (api.clock.held) log.wait = (log.wait || 0) + (o.slow || dt); const h = c.SRVT ? c.srvtTick() : false; if (h) log.held++; o.act?.(c.SRVT, api, log); return h;
  } });
  return { r, seen, log, api };
}
const go = (S) => S.dir() * (S.s.tn?.side || 1);
for (const team of [0, 1]) for (const lz of [-4, 0, 4]) for (const face of ['L', 'mid', 'R']) for (const phone of [true, false]) {   // 站哪、瞄哪都換得到、打得出去
  let c0 = null, c1 = null, x = 700, wait = 0;
  const g = run({ team, lz, face, act: (S, A, log) => {
    if (!S) return; if (S.ph === 'turn') {
      if (c0 == null) { c0 = A.cell(); if (phone) { A.down('spike'); } else A.click(); } if (++wait < 20) { assert.equal(A.cell(), c0, '沒滑不能動'); return; } if (phone) A.slide((x += 3 * go(S))); else A.move(14 * go(S));
    } else if (S.ph === 'fall') { if (c1 == null) c1 = A.cell(); } else if (S.ph === 'hit') { if (phone) A.up(); else A.click(); } } });
  const say = JSON.stringify({ team, lz, face, phone, seen: g.seen });
  yes(g.r.hit, '打得出去 ' + say); yes(c1 != null && (c1 !== c0 || Math.abs(lz) === 4 && g.r.hit.aim.turn > 0.8), `格子要換 ${c0}→${c1} ` + say); if (c1 !== c0) moved++; else edge++; assert.deepEqual(g.seen, ['turn!', phone ? 'rel!' : 'hit!'], say); yes(g.log.know, '會了要記起來');
  yes(Math.abs(g.r.hit.aim.turn) > 0.8 && g.r.hit.aim.inside, '打到換過去的地方、在場內 ' + say); yes(g.r.hit.d < 1.1, '球在手邊');
}
assert(edge <= 8, '只有站在最旁邊、又瞄同一邊角落的才換不到別格：' + edge + '／' + (moved + edge));
{ // 還沒換格子：放開、點、按別的鍵都打不出去，一直停著
  const g = run({ act: (S, A, log) => { if (S?.ph !== 'turn') return; const k = log.held; if (k < 160) { if (k % 20 === 5) A.down('spike'); if (k % 20 === 9) A.up(); if (k % 20 === 12) A.click(); if (k % 20 === 15) A.down('bump'); } else if (k === 160) { assert(!A.hits.length && !S.s.pend, '沒換過不能打出去'); S.auto = true; } } });
  yes(g.log.held > 160 && g.seen[1] === 'hit!', '幫他移過去以後接著走 ' + g.seen);
}
{ // 往比較短的那一側滑到底（格子沒換）：有滑超過 0.8 公尺也算，不會卡住
  let got = 0; for (const lz of [-2, 2]) for (const face of ['L', 'mid', 'R']) { const g = run({ phone: false, lz, face, act: (S, A) => { if (S?.ph === 'turn') { const T = S.s.tn; if (T && T.R && (S.dir() > 0 ? -T.lo : T.hi) > 0.95) got++; if (T && (S.dir() > 0 ? -T.lo : T.hi) > 0.95) A.move(-14 * go(S)); else S.auto = true; } else if (S?.ph === 'hit') A.click(); } }); yes(g.r.hit, '短的那側滑到底也要走得下去 ' + lz + face); } yes(got > 0, '要真的有測到短的那側');
}
{ // 保底（總機 12-31）：完全沒動、落點怎樣都不動、一格一秒半這麼慢，每一停最多 15 秒左右就一定往下走，球也會發出去
  for (const team of [0, 1]) for (const frozen of [false, true]) for (const slow of [0, 0.4, 1.5]) { const g = run({ team, frozen, slow, act() {} }), say = JSON.stringify({ team, frozen, slow, seen: g.seen, wait: g.log.wait }); yes(g.r.hit, '停太久要自己往下走 ' + say); yes(g.log.wait < 2 * (15 + 2 * (slow || 0.1)), '兩停加起來不能太久 ' + say); assert.deepEqual(g.seen, ['turn!', 'hit!'], say); }
}
{ // 換好就放開（球還沒亮）：掉到手邊自己打出去，不再停第二次
  let x = 700; const g = run({ act: (S, A) => { if (S?.ph === 'turn') { if (!S.fing) A.down('spike'); A.slide((x += 4 * go(S))); } else if (S?.ph === 'fall' && S.fing) A.up(); } }); assert.deepEqual(g.seen, ['turn!']); yes(g.r.hit, '早放也打得到');
}
{ // 拖空的地方也能換；放開不會打，要再點「發球」
  let x = 600; const g = run({ act: (S, A) => { if (S?.ph === 'turn') { if (!S.fing) A.down('', 600); A.slide((x += 4 * go(S))); } else if (S?.ph === 'hit') { if (S.fing) { A.up(); assert(!A.hits.length); } else A.down('spike'); } } }); assert.deepEqual(g.seen, ['turn!', 'hit!']); yes(g.r.hit, '再點就打');
}
{ // 第二次起：不停，照比賽按住滑、放開；完全沒按＝球照樣掉下去，不會卡住
  let x = 700; const g = run({ stage: 1, act: (S, A) => { if (!S || S.s.t < 0.6) return; if (!S.fing && !S.s.pend) A.down('spike'); if (S.s.t < 0.9) A.slide((x += 4)); else A.up(); } }); assert.equal(g.log.held, 0); yes(g.r.hit && g.r.hit.aim.turn > 1, '不停也換得到');
  const q = run({ stage: 1, act() {} }); assert.equal(q.log.held, 0); yes(!q.r.hit, '沒按就沒打'); yes(!q.api.c.SRVT || q.seen.includes('hit'), '亮了有說');
}
{ // 比賽裡的提示：每次拋出後都說，滑了就收掉；有三次發球真的滑過就不再說；教學中、不是比賽、還沒拋出去不說
  const T = rd('06-z-serve-turn.js'), box = {}, a = T.indexOf('const srtSeen'), c = { JS_REL: 0.4, localStorage: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = String(v); } }, VM: { on: true }, walk: {}, SRVT: null, TEACH: null, coarse: () => true, document: { body: { classList: { contains: () => true } } } };
  vm.createContext(c); vm.runInContext(T.slice(a, T.indexOf('// 快打到球時視線轉回前方')) + ';this.tip = srtTip', c); const serve = (low, t = 1) => { const s = c.walk.jserve = { t, aim: { court: {} } }, x = c.tip(); s.slid = low; return [+!!x, +!!c.tip(), +!!c.tip()]; };
  for (let i = 0; i < 5; i++) assert.deepEqual(serve(false), [1, 1, 1], '沒滑過：每次都說'); for (let i = 0; i < 3; i++) assert.deepEqual(serve(true), [1, 0, 0], '滑了就收掉'); assert.deepEqual(serve(false), [0, 0, 0], '會了就不再說');
  box['vb.srvturn2'] = '0'; assert.equal(serve(false, 0.2)[0], 0, '球還在手上不說'); c.VM.on = false; assert.equal(serve(false)[0], 0); c.VM.on = true; c.TEACH = { on: true }; assert.equal(serve(false)[0], 0); n += 12;
  assert.match(rd('13-z-serve-teach.js'), /tut: true, zone: \[to - C\.zone\.r \* SRVT_C\.goal, to \+ C\.zone\.r \* SRVT_C\.goal\]/, '大廳課：空中的線上畫出要滑進去的那段');
}
// 接上了：第一場、大廳發球課、停太久的出口、還沒換過打不出去、字三種語言都有
const tr = rd('13-z-trial-teach.js'), J = fs.readFileSync(path.join(__dirname, '../js/tutorial.js'), 'utf8'), D = fs.readFileSync(path.join(__dirname, '../tools/i18n/3-result-tutorial.txt'), 'utf8') + fs.readFileSync(path.join(__dirname, '../tools/i18n/2-match.txt'), 'utf8');
assert.match(tr, /srvtStart\(s, \{ stage: T\.srv \? 1 : 0/); assert.match(tr, /if \(SRVT && srvtTick\(\)\) return true/); assert.match(tr, /clamp\(a\.tlz, -3\.8, 3\.8\)/); assert.match(rd('13-match-6v6.js'), /srvtLobby\(this\)/); assert.match(rd('14-loop.js'), /SRVT\) \? srvtTick\(\)/); assert.match(rd('13-z-teach-stuck.js'), /ph === 'turn'\) \{ S\.auto = true/); assert.match(rd('06-interact.js'), /s\.swung \|\| s\.wait/);
for (const t of ['球在空中　按住「扣球」左右滑，換線', '亮的格子是落點　點一下「發球」拋球', '亮的格子是落點　點一下{}拋球', '點一下「發球」拋球　拋出後按住左右滑', '點一下{}拋球　拋出後左右移滑鼠', '球在空中　按住「發球」左右滑，換線', '球在空中　左右移滑鼠，換線', '球亮了　放開打出去，線就鎖住', '球亮了　再點一下打出去，線就鎖住', '球亮了　再點一下{}　線就鎖住', '球亮了　放開{}打出去', '左右滑可以換線', '左右移滑鼠可以換線']) { n++; assert(D.includes('\n' + t + ' | '), '沒有翻譯：' + t); const bare = t.split('{}')[0]; assert((tr + rd('13-z-serve-teach.js') + rd('06-z-serve-turn.js')).includes(bare), '遊戲裡沒有這句：' + t); }
assert(J.includes('把圓點移進藍色那段'));
console.log(`發球轉線教學檢查通過：${n} 項`);

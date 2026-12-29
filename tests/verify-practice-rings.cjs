'use strict';
// 12-24 使用者「剛發現多個練習模式都沒有落點圈」：練習裡只要球會飛過來要你碰，地上就要有落點圈
//   以前接發球、跑動舉球、接球挑戰、自己墊起來的球都沒有。拿真的教練程式餵球，一格一格看圈有沒有出來、位置對不對
//   以後加新的練習模式沒有登記，這裡會先紅
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { engine, constSource, source } = require('./tutorial-engine.cjs');
const js = fs.readFileSync(path.join(__dirname, '../js/tutorial.js'), 'utf8'), game = fs.readFileSync(path.join(__dirname, '../src/gym/game/13-match-6v6.js'), 'utf8');

function load(rot, side) {
  const f = engine(), c = f.c; c.state.items[0].rot = rot;
  vm.runInContext('this.AI_TOSS_T=[0.95,1.05];this.AI_TOSS_REL=0.28;', c); vm.runInContext(source('serveVel'), c);
  c.AVP.spikeHit = c.AVP.ready = {}; c.window.VBTutorial = { active: true, emit() {} };
  vm.runInContext([constSource('DRILL_RECV'), constSource('DRILL_FEED'), ...['vbDrillFeed', 'vbPredict', 'vbNetStop', 'vbTruePos', 'vbAssist'].map(source)].join('\n').replace('const DRILL_FEED', 'var DRILL_FEED').replace('const DRILL_RECV', 'var DRILL_RECV'), c);
  const make = c.makeAvatar; c.makeAvatar = (...a) => { const av = make(...a); if (!av.hands) { av.hands = [c.newBallMesh(), c.newBallMesh()]; av.hands.forEach((h) => { h.position.set(0, 1.9, 0); av.g.add(h); }); } return av; };   // 假人補兩隻手（接球練習的球先拿在手上）
  [c.walk.x, c.walk.z] = c.toWorldOf(c.state.items[0], side * 5, 0); return f;
}
// 每一球：從飛過來（發球／扣球／傳球出手）到落地，圈要出來，而且圈在的地方就是真的落地的地方
const MODES = { fset: ['0-fset', 'bump'], set: ['1-high', 'bump'], srecv: ['0-mix', ''], defense: ['1-high', 'spike'] };
for (const side of [1, -1]) for (const [mode, [type, kind]] of Object.entries(MODES)) {
  const f = load(37, side), c = f.c, T = c.TUT_COACH || c.coach; assert(T.startDrill(mode, type, 3), mode);
  const seen = new Map(); let recv = 0;
  for (let i = 0; i < 60 * 60 && T.drill.n < 5; i++) {
    f.tick(1 / 60, () => T.frame()); c.vbAssist(0, 1 / 60); const b = T.ball;
    if (['fset', 'set'].includes(mode)) assert(!c.VB.target, mode + '：要舉的只畫圈，不亮接球鍵、不把人帶過去'); else if (c.VB.target) recv++;   // 12-29 要接的跟比賽一樣：亮接球鍵、按住會跑過去
    if (!b || T.settled || b.floorHit) { assert(!c.VB.land && !c.VB.target, mode + '：落地後就收掉'); continue; }
    if ((b.lk || '') !== kind) continue;
    const s = seen.get(b) || { n: 0, on: 0, last: null }; seen.set(b, s); s.n++; if (c.VB.land || c.VB.target) { assert.equal((c.VB.target || c.VB.land).b, b); s.on++; const q = c.vbPredict(b.m.position, b.v, 0.105, b); if (q) s.last = q; }
  }
  assert(seen.size >= 5, `${mode}：有一直給球（${seen.size}）`);
  let ok = 0; for (const [b, s] of seen) { if (s.on / s.n > 0.6) ok++; if (s.last && b.floorHit) assert(Math.hypot(s.last.x - b.floorHit[0], s.last.z - b.floorHit[1]) < 0.5, mode + '：圈跟真正落地的地方一樣'); }
  assert(ok >= seen.size - 1, `${mode}：${seen.size} 球只有 ${ok} 球有落點圈`);   // 剛好擦網的那種可以沒有
  if (['srecv', 'defense'].includes(mode)) assert(recv > 20, mode + '：球到身邊要算「要你接」：' + recv);
  // 碰到以後（自己打出去的）就不畫
  const b = [...seen.keys()].pop(); assert(c.vbDrillFeed({ ...b, mine: true }) === false); T.stop();
}
// 攻擊、發球、攔網不用這個圈（攻擊有黃圈、發球有瞄準圈、攔網不用接）；其他的都要在表裡
const NO_RING = ['atk', 'serve', 'block', 'own'] /* own＝自己發自己接：發的那段算 serve、接的那段算 srecv（13-z-self-rally.js），表裡已經有 */, c = load(0, 1).c, known = new Set([...NO_RING, ...Object.keys(c.DRILL_FEED)]);
const list = (name) => [...new RegExp(`const ${name} = \\{([^\\n]*)\\};`).exec(js)[1].matchAll(/(\w+): \[?'/g)].map((m) => m[1]);
const all = [...list('FREE').filter((k) => k !== 'self'), ...list('drills')];
assert(all.length >= 8, '讀得到練習清單：' + all); for (const k of all) assert(known.has(k), `新的練習「${k}」沒有登記落點圈：會飛過來要碰的加進 DRILL_FEED，不用的加進這支檢查的 NO_RING`);
assert(/ringLand\.visible = !!t && VBSettings\.values\.landing/.test(source('vbRings')), '圈真的照 VB.land 畫');
assert(/VB\.setSpot = \{/.test(source('vbSendSet')), '攻擊練習：舉出來的球有黃圈');
console.log('PASS 練習落點圈：跑動舉球、舉球、接發球、接球都有，碰到或落地就收，新的練習沒登記會紅');

// 12-23 使用者「選發球位置後拋球的時候會把視角壓低，拋出去又抬頭看，壓低那個會影響流暢度」
//   拿到球可以自己轉到看得到落點圈的高度，但自己動過視角、或開始蓄力拋球以後，鏡頭都不能自己往下轉
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const read = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game/' + f), 'utf8');
const src = read('06-interact.js'), at = src.indexOf('function vbServeView('), body = src.slice(at, src.indexOf('\n}', at) + 2);
const run = (o) => {
  let now = 5000; const walk = { hold: {}, pitch: 0.05, lookT: 0, ...o.walk }, VB = {};
  const f = new Function('walk', 'VB', 'camera', 'performance', body + '; return vbServeView;')(walk, VB, { position: { x: 0, y: 1.6, z: 0 } }, { now: () => now });
  for (let i = 0; i < 120; i++) { now += 1000 / 60; if (o.step) o.step(walk, i, now); f({ tx: 17.5, tz: 0 }); }
  return walk.pitch;
};
const want = -Math.atan2(1.6, 17.5) - 0.12;
assert(Math.abs(run({}) - want) < 0.01, '剛拿到球、沒動視角：轉到看得到落點圈');
assert.equal(run({ walk: { tossChg: {} } }), 0.05, '蓄力拋球中不能往下轉');
assert.equal(run({ step: (w, i, now) => { if (i === 1) { w.pitch = 0.2; w.lookT = now; } } }), 0.2, '自己動過視角就不再轉回去');
const prep = read('12-match-2v2.js'), p0 = +/function vmPrepServe[\s\S]*?walk\.pitch = (-?[\d.]+)/.exec(prep)[1];
assert(Math.abs(p0 - want) < 0.03, '站到發球位置時就是看得到落點圈的角度，不用再慢慢轉');
assert(/const up = tf < 0 \|\| s\.v0\.y > 9\.8 \* tf;/.test(src) && /Math\.max\(up && !s\.low \? walk\.pitch : 0\.1, 0\.1,/.test(src), '球在手上、往上飛的時候只抬頭不低頭（左右滑了要看黃條除外）');
console.log('PASS 發球視角：蓄力、拋球時不會自己往下壓，落點圈還是看得到');

// 12-16 使用者：iPhone 陀螺儀方向對、安卓「左右變上下」→ 安卓也照 alpha＝x 軸（短邊）、beta＝y 軸（長邊）讀
//   橫拿（螢幕 90／270 度）：左右轉＝繞手機短邊（alpha）→ 視角左右；上下傾＝繞長邊（beta）→ 視角上下。iPhone、安卓一樣
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/17-touch.js'), 'utf8');
assert.ok(/(?:const|let) rx = r\.alpha, ry = r\.beta;/.test(src), '所有手機都 alpha＝x、beta＝y');
assert.ok(!/GYRO_IOS/.test(src), '不再分 iPhone／安卓');
const yawL = src.match(/const yawR = [^;]+;/)[0], pitL = src.match(/const pitR = [^;]+;/)[0];
const map = new Function('rx', 'ry', 'a', yawL + pitL + 'return [yawR, pitR];');
const turn = (a, r) => map(r.alpha, r.beta, a);
for (const a of [90, 270]) {
  const [y1, p1] = turn(a, { alpha: 30, beta: 0 }), [y2, p2] = turn(a, { alpha: 0, beta: 30 });
  assert.ok(Math.abs(y1) === 30 && p1 === 0, `橫拿 ${a} 度：左右轉只動左右`);
  assert.ok(y2 === 0 && Math.abs(p2) === 30, `橫拿 ${a} 度：上下傾只動上下`);
  const [yb] = turn(a === 90 ? 270 : 90, { alpha: 30, beta: 0 });
  assert.strictEqual(yb, -y1, '反過來拿：左右方向跟著反（畫面一樣往同一邊轉）');
}
const built = fs.readFileSync(path.join(__dirname, '../gym.html'), 'utf8');
assert.ok(built.includes("rx = r.alpha, ry = r.beta;"), 'gym.html 已重新打包');
console.log('PASS 陀螺儀：iPhone、安卓都 alpha＝短邊、beta＝長邊；橫拿左右轉＝左右、上下傾＝上下');

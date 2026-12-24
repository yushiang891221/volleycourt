// 12-24 使用者「為什麼現在變成比賽中就不能加入了」：自訂房間打到一半，列表的按鈕要能按（觀戰），只有滿了才鎖
const fs = require('fs'), path = require('path'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '..', 'js', 'lobby-panels.js'), 'utf8');
const m = s.match(/b = btn\(([^;]*?), \(\) => R\.join\(r\)\); b\.disabled = ([^;]+);/);
assert(m, '找不到房間列表的按鈕');
const run = (play, full) => new Function('play', 'full', `return { a: [${m[1]}], off: ${m[2]} };`)(play, full);
assert.deepStrictEqual([run(false, false).a[1], run(false, false).off], ['加入', false]);
assert.deepStrictEqual([run(true, false).a[1], run(true, false).off], ['觀戰', false]);
assert.deepStrictEqual([run(false, true).a[1], run(false, true).off], ['滿了', true]);
assert.deepStrictEqual([run(true, true).a[1], run(true, true).off], ['滿了', true]);
assert(/if \(r\.no\) s\.append\(mk\('span', 'rl-no', `NO\.\$\{r\.no\}`\)\)/.test(s), '房間列表要有房號（舊大廳有，跟朋友說房號才找得到）');
console.log('通過：打到一半的房間可以進去觀戰，滿了才不能按');

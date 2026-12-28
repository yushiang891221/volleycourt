'use strict';
// 12-28 更新紀錄（assets/data/changelog.json）：格式對、最新的在上面、程式裡不能又放一份。不開瀏覽器
//   為什麼搬出來：正式站 107 筆壓縮後約 11 KB，每次上版都變長，放在 js 裡會一直吃「其他程式」的上限
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let j; try { j = JSON.parse(read('assets/data/changelog.json')); } catch (e) { console.log('FAIL 更新紀錄的格式壞了（多半是最後一條多了逗號，或少了引號）：' + e.message); process.exit(1); }
assert.ok(Array.isArray(j.list) && j.list.length > 100, '更新紀錄不見了');
for (const e of j.list) {
  assert.deepEqual(Object.keys(e), ['d', 't'], `${e.d}：一條只有日期 d 和內容 t`);
  assert.match(e.d, /^\d{1,2}\/\d{1,2}/, `${e.d}：日期要像 12/28（v2.23.0）`);
  assert.ok(Array.isArray(e.t) && e.t.length && e.t.every((x) => typeof x === 'string' && x.trim()), `${e.d}：內容不能空的`);
}
const vers = j.list.map((e) => /v(\d+)\.(\d+)\.(\d+)/.exec(e.d)).filter(Boolean).map((m) => m[1] * 1e6 + m[2] * 1e3 + +m[3]);
assert.ok(vers[0] === Math.max(...vers), '最新的版本要放最上面');
assert.equal(new Set(vers).size, vers.length, '同一個版本寫了兩次');
assert.ok(!fs.existsSync(path.join(root, 'js/changelog.js')), '更新紀錄只放 assets/data/changelog.json，js/changelog.js 不要加回來（12-28 搬走了）');
console.log(`PASS 更新紀錄 ${j.list.length} 條，最新 ${j.list[0].d}`);

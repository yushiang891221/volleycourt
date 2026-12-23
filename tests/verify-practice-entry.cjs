'use strict';
// 12-24 進練習模式就出錯（go 用到看不到的名稱），手機按鍵跟著全壞：網址帶哪一項、不帶、亂帶，都要打得開
const assert = require('node:assert/strict'), { create } = require('../js/tutorial.js');
for (const k of [null, undefined, '', 'free', 'drill', 'class', '亂打', 'toString']) {
  const t = create({ coach: {} }); t.go(k);
  assert.equal(t.view().phase, 'menu', `go(${k}) 要開練習選單`);
}
console.log('PASS 練習模式：每種入口都打得開');

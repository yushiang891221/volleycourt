// 12-29 角落陰影用一半的長寬算（02-render-setup.js）：大小要減半、最小 1，柔和範圍跟著減半
const fs = require('fs'), path = require('path'), assert = require('assert');
const s = fs.readFileSync(path.join(__dirname, '../src/gym/game/02-render-setup.js'), 'utf8').replace(/\r/g, '');
const a = s.indexOf('{ // 12-29 電腦更順、更不熱：角落陰影'), b = s.indexOf('\n}\n', a); assert(a > 0 && b > a, '找不到角落陰影那段');
const got = [], gtao = { setSize(w, h) { got.push([w, h]); } }; new Function('gtao', s.slice(a, b + 2))(gtao);
gtao.setSize(1920, 1080); gtao.setSize(1367, 767); gtao.setSize(1, 1);
assert.deepEqual(got, [[960, 540], [684, 384], [1, 1]]);
assert(/updatePdMaterial\(\{[^}]*radius: 3,/.test(s), '長寬減半，去雜點的範圍也要減半（6 → 3），不然陰影會變糊一倍');
assert(a < s.indexOf('composer.addPass(gtao)'), '要在加進畫面流程之前改');
console.log('PASS 角落陰影半解析度');

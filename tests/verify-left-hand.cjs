'use strict';
// 左撇子（2026-12-14）：慣用手存在外觀代碼裡、右撇子代碼不變、電腦都是右手；有分左右手的動作整個對調
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = vm.createContext({ console });
vm.runInContext(read('js/real-look.js').replace(/^import .*;.*$/gm, '').replace(/export /g, ''), ctx);
const run = (s) => vm.runInContext(s, ctx);

// 代碼：五種襪子顏色 × 左右手，存了再讀不變；右手＝以前的代碼；資料庫收得下的格式
for (let c = 0; c < 5; c++) for (const hand of [0, 1]) {
  const code = run(`encodeReal({ ...REAL_DEFAULT, sockColor: ${c}, hand: ${hand} })`), R = run(`decodeReal('${code}')`);
  assert.equal(R.hand, hand); assert.equal(R.sockColor, c); assert.match(code, /^r2[0-9a-z]{12}[0-9]{2}$/);
  if (!hand) assert.equal(code[10], String(c), '右撇子的代碼跟以前一樣');
}
assert.equal(run("decodeReal('r201001011001110')").hand, 0, '舊代碼＝右手');
for (let i = 1; i < 200; i++) assert.ok(!run(`normReal(randomReal(${i}))`).hand, '電腦球員都是右手');

// 動作：左右對調兩次會變回原本；打點左右相反；看別人也照他自己的慣用手
const net = read('src/gym/game/07-net.js'), vb = read('src/gym/game/11-volley-control.js'), it = read('src/gym/game/06-interact.js');
const mir = new Function('const AVP_MIR = new WeakMap(); ' + net.match(/^function avMirror\(P\).*$/m)[0] + ' return avMirror;')();
const P = { sh: [[1, 2, 3], [4, 5, 6]], el: [[1, 0, 0], [2, 0, 0]], hip: [[1, 1, 1], [2, 2, 2]], kn: [1, 2], hab: [3, 4] };
const strip = (o) => JSON.parse(JSON.stringify(o)), A = strip(mir(P)), B = strip(mir(mir(P)));
assert.notDeepEqual(A.sh, P.sh); for (const k of Object.keys(P)) assert.deepEqual(B[k], P[k], k + ' 對調兩次要還原');
assert.ok(/av\.left = !!\(look\.real && look\.real\.hand\)/.test(net) && /if \(av\.left && \(P\.hd \|\| P\.ges\)\) P = avMirror\(P\)/.test(net), '照角色自己的慣用手對調');
const hx = (left, srv) => new Function('myLeft', vb.match(/^function vbHandX\(.*$/m)[0] + ' return vbHandX;')(() => left)(srv);
assert.equal(hx(true), hx(false), '扣球：左右手判定同一點（公平）'); assert.equal(hx(true, true), -hx(false, true), '發球：左撇子在左邊打');
assert.ok(!/vbHandX?\(\)/.test(it) && /vbHand\(true\)/.test(it), '發球用發球的打點');
console.log('PASS 左撇子：代碼來回、右撇子代碼不變、電腦右手、動作對調');

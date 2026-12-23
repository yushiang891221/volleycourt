// 接球評分（12-23 使用者「照三點改」）：①沒送到舉球區附近最多普通 ②重球蹲低站準腳停也能拿嗆司球 ③撞飛、彈回對面、撞網＝接噴
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, '');
const ctx = { Math, toWorldOf: (c, x, z) => [x, z] }; vm.createContext(ctx);
const at = src.indexOf('const RECV_NEAR'), fnAt = src.indexOf('function vbRecvGrade(');
vm.runInContext(src.slice(at, src.indexOf('\n', at)) + '\n' + src.slice(fnAt, src.indexOf('\n}', fnAt) + 2), ctx);
const ct = { c: {}, lx: 6 }, S = [1.8, -1.2], g = (q, x, z, o) => ctx.vbRecvGrade(q, ct, x, z, o), word = (v) => (v >= 0.88 ? '嗆司球' : v >= 0.6 ? '普通' : '接噴');
assert.equal(word(g(1, ...S)), '嗆司球', '送到舉球區');
assert.equal(word(g(1, 10, 0)), '普通', '接得穩但送去別的地方');
assert.equal(word(g(0.76, ...S, { hv: 0.76 })), '嗆司球', '重球蹲低站準腳停');
assert.equal(word(g(0.76, ...S)), '普通', '重球沒蹲好');
assert.equal(word(g(0.76, ...S, { hv: 0.76, cap: 0.84 })), '普通', '手機幫忙跑位的上限還在');
for (const o of [{ shank: true }, { defl: true }]) assert.equal(word(g(0.76, 7, 4, o)), '接噴', '撞飛／彈回／撞網');
assert.equal(word(g(0.95, 2.3, -1, { hv: 0.95, defl: true })), '普通', '被推歪一點但還到舉球區');
assert.equal(word(g(0.5, ...S)), '接噴', '沒接好');
assert.equal(word(ctx.vbRecvGrade(1, { c: {}, lx: -6 }, -1.8, 1.2)), '嗆司球', '另一邊的場地');
console.log('PASS 接球評分：舉球區附近、蹲低接重球、撞飛寫接噴');

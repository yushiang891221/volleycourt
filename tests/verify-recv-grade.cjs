// 接球評分（12-23 使用者「有沒有接到位跟球過去到舉球員手上的弧度應該才是主要標準，接下對方強扣之類的才是第二判斷」）
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, '');
const line = (s) => src.slice(src.indexOf(s), src.indexOf('\n', src.indexOf(s))), fn = (s) => { const i = src.indexOf(`function ${s}(`); assert(i >= 0, s); return src.slice(i, src.indexOf('\n}', i) + 2); };
const ctx = { Math, BALL_R: 0.105, VB: { ts: 1 }, toLocalOf: (c, x, z) => [x, z] }; vm.createContext(ctx);
vm.runInContext([line('const RECV_GR'), fn('vbPredict'), fn('vbRecvGrade')].join('\n'), ctx);
// 從 (6, 0) 接起來：t 秒後掉到 (x, z) 的 2.3 m 高；sg＝哪一邊的場地
const P = { x: 6, y: 1, z: 0 }, word = (v) => (v >= 0.88 ? '嗆司球' : v >= 0.6 ? '普通' : '接噴');
const grade = (x, z, { t = 1.3, vin = 8, sg = 1, ...o } = {}) => word(ctx.vbRecvGrade({ c: {}, lx: 6 * sg }, { x: P.x * sg, y: P.y, z: 0 }, { x: (x - P.x) / t * sg, y: 1.3 / t + 4.9 * t, z: z / t * sg }, vin, o));
assert.equal(grade(1.8, -1.2), '嗆司球', '到位、弧度好');
assert.equal(grade(1.8, -1.2, { sg: -1 }), '嗆司球', '另一邊的場地');
assert.equal(grade(1.8, -1.2, { vin: 25 }), '嗆司球', '接強扣也一樣看到位');
assert.equal(grade(4.4, -1.2), '普通', '離舉球區 2.6 m：舉球員要跑');
assert.equal(grade(4.4, -1.2, { vin: 25 }), '嗆司球', '同一顆球，來球是強扣就放寬');
assert.equal(grade(1.8, -1.2, { t: 2 }), '普通', '到位但彈太高');
assert.equal(grade(1.8, -1.2, { cap: 0.84 }), '普通', '手機幫忙跑位的上限還在');
assert.equal(grade(7, 3.5), '普通', '還在自己場內');
assert.equal(grade(13, 6), '接噴', '飛出場外追不到');
assert.equal(grade(-1.5, 0), '接噴', '過網');
assert.equal(grade(1.8, -1.2, { bad: true }), '接噴', '彈回對面、撞網');
assert.equal(word(ctx.vbRecvGrade({ c: {}, lx: 6 }, P, { x: -5, y: 3, z: 0 }, 25)), '接噴', '太低，沒人舉得到');
// 12-23「要改手感」：接快球看自己做得對不對（vbRecvOff），不擲骰子
{ const c2 = { Math, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), RECV_ARM: { best: +/best: ([\d.]+)/.exec(line('const RECV_ARM'))[1], from: +/from: ([\d.]+)/.exec(line('const RECV_ARM'))[1] } }; vm.createContext(c2);
  vm.runInContext(line('const RECV_OFF') + '\n' + fn('vbRecvOff') + '\nthis.R = RECV_OFF;', c2);
  const B = c2.RECV_ARM.best, ok = { crouch: true, run: 0, over: 0, armDeg: B, phone: false }, off = (v, o) => { const d = c2.vbRecvOff(v, { ...ok, ...o }); return d ? d.m : 0; };
  assert(!/random/i.test(fn('vbRecvOff')), '不靠運氣');
  for (const v of [7, 15, 25, 33]) assert.equal(off(v), 0, '蹲好、站穩、對正、按準＝一定到位');
  for (const o of [{ crouch: false }, { run: 4 }, { over: 0.15 }, { armDeg: 0 }]) {
    assert.equal(off(11, o), 0, '慢球不變'); assert(off(18, o) > 0 && off(25, o) > off(18, o), '越快越嚴');
    assert(off(25, o) * c2.R.dist > 1.5 && off(25, o) < c2.R.shank, '只錯一件：偏掉但不會噴 ' + JSON.stringify(o) + off(25, o)); }
  assert(off(25, { crouch: false, run: 4 }) >= c2.R.shank, '站著又在跑接 90：噴掉');
  assert(off(25, { over: 0.4 }) >= c2.R.shank, '球離身體太遠：噴掉');
  assert(off(25, { armDeg: 5, phone: true }) <= off(25, { armDeg: 5 }), '手機的時機比較寬'); }
console.log('PASS 接球評分：到位＋弧度為主，來球強放寬；接快球看動作、不靠運氣');

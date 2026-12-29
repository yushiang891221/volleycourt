// 12-23 使用者「不準的話一樣會往面向方向飛然後打高，打得很準就會稍微往場中回一點點然後打高」「不是那種超用力超高的喔」「大概3.5就好」
//   第二下轉身往後追（沒面向 4 號位）：照臉的方向送、最高約 3.5 m；越準越往自己場中間拉，最多 3 成；面向 4 號位、第一下、噴掉的照舊
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const lines = src.slice(i).split('\n'); for (let n = 1; n < lines.length; n++) { const body = lines.slice(0, n).join('\n'); try { new vm.Script(body); return body; } catch {} } throw name; };
const line = (s) => { const i = src.indexOf(s); assert(i >= 0, s); return src.slice(i, src.indexOf('\n', i)); };
// 網子在 x＝0、自己這邊 x＞0、底線 x＝9；人站在 x＝6 往後追（面向 +x）
function hit({ second = true, py = 0.6, dive = false, face = [1, 0], armDeg = null, aim = 0, late = 0, q = 1 } = {}) {
  const ctx = { Math: Object.create(Math, { random: { value: () => 0.5 } }), vbHardDefl: () => null, VM: { on: true, ext: null }, window: {}, walk: { x: 6, z: 0, yaw: 0 },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), rkGauss: () => 0, vbCourt: () => ({ c: {}, lx: 2, lz: 0 }), vbExtMine: () => false, vbPep: () => null, BALL_R: 0.105,
    vmSecond: () => second, toLocalOf: (c, x, z) => [x, z], toWorldOf: (c, x, z) => [x, z], vbSpot: () => ({ lx: 1.8, lz: -1.2, y: 2.6 }) };
  vm.createContext(ctx);
  for (const l of ['const DIVE_PULL', 'const RECV_ARM', 'const SECOND_TOP', 'const SECOND_PULL', 'const RECV_TOP']) vm.runInContext(line(l), ctx);
  for (const n of ['vbSecondAcc', 'vbRecvTop', 'vbReceiveTarget']) vm.runInContext(fn(n), ctx);
  const r = ctx.vbReceiveTarget({ b: { v: { x: -3, y: 0, z: 0 } }, p: { x: 6, y: py, z: 0 }, fx: face[0], fz: face[1], q, note: '', dive, vin: 6, onLine: true, run: 0, armDeg, late, aim });
  const vy = (r.ty - py) / r.T + 4.9 * r.T; r.top = py + vy * vy / 19.6; return r;
}
const BEST = 20;
const bad = hit({ armDeg: 43 }), good = hit({ armDeg: BEST });
assert(bad.tx > 10, '不準：照臉的方向往後（' + bad.tx.toFixed(2) + '）');
assert(good.tx < bad.tx - 1 && good.tx > 6, '很準：往場中拉回一點點、但還是往臉的方向（' + good.tx.toFixed(2) + '）');
const dBad = hit({ dive: true, py: 0.3, aim: 0 }), dGood = hit({ dive: true, py: 0.3, aim: 1 }), dLate = hit({ dive: true, py: 0.3, aim: 1, late: 0.6 });
assert(dGood.tx < dBad.tx - 1 && dGood.tx > 6, '撲救打得準也拉回一點點');
assert.equal(dLate.tx.toFixed(3), dBad.tx.toFixed(3), '撲太晚＝不準');
for (const [k, r] of Object.entries({ bad, good, flat: hit({ armDeg: 0 }), dBad, dGood })) assert(Math.abs(r.top - 3.5) < 0.05, k + ' 最高約 3.5 m：' + r.top.toFixed(2));
// 面向 4 號位：準不準都照舊送到 4 號位；第一下、噴掉的不受影響
{ const dx = 1.8 - 6, dz = -1.2, l = Math.hypot(dx, dz), r = hit({ armDeg: BEST, face: [dx / l, dz / l] }); assert(Math.abs(r.tx - 1.8) < 0.05 && Math.abs(r.tz + 1.2) < 0.05 && r.T === 1.25, '面向 4 號位照舊'); }
{ const r = hit({ second: false, armDeg: BEST }); assert.equal(r.T, 1.25, '第一下不變'); }
{ const r = hit({ q: 0.2 }); assert.equal(r.T, 0.9, '噴掉的照舊'); }
console.log('PASS 第二下往後追：照臉的方向、最高約 3.5 m，越準越往場中拉（最多 3 成）；面向 4 號位、第一下、噴掉的不變', { 不準: +bad.tx.toFixed(1), 很準: +good.tx.toFixed(1), 撲救準: +dGood.tx.toFixed(1) });

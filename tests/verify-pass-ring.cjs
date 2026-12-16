// 12-16 使用者「練習舉球的時候偶爾沒出現落點圈」→「藍色站位圈」：專項舉球三成故意傳歪、落在 4 m 外，以前超過 4 m 不畫
//   現在自己半場（9 m 內）都畫；帶過去的輔助照舊只管 2.5 m 內；對面場、自己舉出去的、扣過來的球照舊不畫
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); const lines = src.slice(i).split('\n'); for (let n = 1; n < lines.length; n++) { const body = lines.slice(0, n).join('\n'); try { new vm.Script(body); return body; } catch {} } throw name; };
const ctx = { Math, VB: { ts: 0.8, assist: true }, VM: { on: false }, LOBBY_MODE: false, window: {}, performance: { now: () => 1000 },
  walk: { on: true, x: 2, z: 0, yaw: Math.PI / 2 }, camera: { position: { y: 1.62 } }, balls: [],
  vbCourt: () => ({ c: {}, lx: 2, lz: 0 }), toLocalOf: (c, x, z) => [x, z], vbTruePos: (b) => b.p, vbFwd: () => [-1, 0], vbSetPhone: () => false,
  roomSpectator: () => false, vmSecond: () => false, vbIsSetter: () => false,
  THREE: { Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } } };
vm.createContext(ctx);
for (const n of ['vbPredict', 'vbManualSetOn', 'vbManualSetHand', 'vbManualSetLanding', 'vbManualSetMove']) vm.runInContext(fn(n), ctx);
const put = (dx, lk = 'bump', extra = {}) => { ctx.balls.length = 0; const H = ctx.vbManualSetHand(); ctx.balls.push({ p: { x: H.x + dx, y: H.y + 3, z: H.z }, v: { x: 0, y: 0, z: 0 }, rest: 0, lk, ...extra }); };
put(3); assert.ok(ctx.vbManualSetLanding(), '3 m：畫');
put(6); const L = ctx.vbManualSetLanding(); assert.ok(L && L.d > 5, '傳歪 6 m 外：照樣畫（以前 4 m 外不畫）');
assert.strictEqual(ctx.vbManualSetMove(0, 0), null, '太遠照舊不帶過去（2.5 m 內才帶）');
put(-3); assert.strictEqual(ctx.vbManualSetLanding(), null, '對面場不畫');
put(1, 'bump', { mine: true }); assert.strictEqual(ctx.vbManualSetLanding(), null, '自己碰過的不畫');
put(1, 'spike'); assert.strictEqual(ctx.vbManualSetLanding(), null, '扣過來的不畫');
ctx.balls.length = 0; const H = ctx.vbManualSetHand(); ctx.balls.push({ p: { x: H.x + 3, y: H.y + 0.1, z: H.z }, v: { x: 0, y: 10, z: 0 }, rest: 0, lk: 'bump' });
assert.ok(ctx.vbManualSetLanding(), '飛 2.2～3 秒的高球：剛出手就畫（以前 2.2 秒以上不畫）');
console.log('PASS 藍色站位圈：傳歪到自己半場 4 m 外也畫、剛出手就畫；太遠不帶、對面／自己碰過／扣球照舊不畫');

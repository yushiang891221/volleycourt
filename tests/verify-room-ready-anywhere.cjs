// 12-17 使用者「準備了然後走下場，結果被踢掉比賽，只有在場上的人自己進去……要改成不用走上場就可以準備」
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let timers = [];
const ctx = { window: {}, Date, JSON, Math, Number, Object, Array, Set, Map, setTimeout: f => { timers.push(f); return 1; }, clearTimeout() {}, setInterval: () => 2, clearInterval() {} };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../js/room-settings.js', 'utf8'), ctx);
const where = { h: null, a: 'c1', b: null, c: 'c1' };   // h、b 在場邊
const R = ctx.window.createRoomSettings({ id: 'h', creator: true, count: 2, courtOf: id => where[id] ?? null, mainCourt: () => 'c1', sideOf: () => null, send() {}, changed() {} });
timers = []; R.start(); timers.forEach(f => f());
for (const id of ['a', 'b', 'c']) R.join(id);
assert.ok(R.toggleReady(), '房主在場邊也能準備');
for (const id of ['a', 'b', 'c']) R.receive({ e: 'ready' }, id);
assert.deepStrictEqual([...R.snapshot.flow.ready].sort(), ['a', 'b', 'c', 'h'], '場邊的人也算準備');
assert.strictEqual(R.snapshot.flow.court, 'c1');
where.a = null; where.c = null;   // 準備完都走下場
assert.ok(R.begin(), '大家都在場邊也能開始');
assert.deepStrictEqual([...R.snapshot.flow.ready].sort(), ['a', 'b', 'c', 'h'], '走下場不會被踢掉');
assert.strictEqual(R.snapshot.flow.phase, 'pick');
// 館裡沒有球場（mainCourt 回 null）而且自己在場邊：還是不能準備
const R2 = ctx.window.createRoomSettings({ id: 'x', creator: true, count: 2, courtOf: () => null, sideOf: () => null, send() {}, changed() {} });
timers = []; R2.start(); timers.forEach(f => f());
assert.strictEqual(R2.toggleReady(), false);
console.log('PASS 不用走上場就能準備、準備後走下場也不會被踢出比賽');

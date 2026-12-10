// 自訂房間選位（2026-12-11 使用者）：每場都要自己重新選、不先幫忙排；還有真人沒選就不開始；真人都選好倒數 5 秒才開始（倒數中還能換）
//   （12-07 版是「開始選位先照站的半場排好」——等於大家都算選好，有人一點或 15 秒到就直接開打，已改掉）
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let timers = [], now = 1000;
const FakeDate = { now: () => now };
const ctx = { window: {}, Date: FakeDate, JSON, Math, Number, Object, Array, Set, Map, setTimeout: f => { timers.push(f); return 1; }, clearTimeout() {}, setInterval: () => 2, clearInterval() {} };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../js/room-settings.js', 'utf8'), ctx);
function room(side) {
  const R = ctx.window.createRoomSettings({ id: 'h', creator: true, count: 2, courtOf: () => 'c1', sideOf: id => side[id] ?? null, send() {}, changed() {} });
  timers = []; R.start(); timers.forEach(f => f());   // 沒有別人回應 → 自己當房主
  for (const id of ['a', 'b', 'c']) R.join(id);
  for (const id of ['h', 'a', 'b', 'c']) id === 'h' ? R.toggleReady() : R.receive({ e: 'ready' }, id);
  return R;
}
const flow = R => R.snapshot.flow, team = (R, id) => Math.floor(flow(R).picks.indexOf(id) / 2);
const pick = (R, id, slot) => (id === 'h' ? R.pick(slot) : R.receive({ e: 'pick', slot }, id));

// 1. 開始選位：位置全空、沒有時間限制；過很久、有人點了也不會開始
let R = room({ h: 1, a: 0, b: 1, c: 0 });
assert.ok(R.begin());
assert.strictEqual(flow(R).phase, 'pick');
assert.deepStrictEqual(flow(R).picks, [null, null, null, null], '不先幫忙排位置');
assert.strictEqual(flow(R).deadline, 0, '還沒全部選好＝不倒數');
now += 60000; pick(R, 'a', 0); pick(R, 'h', 2); pick(R, 'b', 3);
assert.strictEqual(flow(R).phase, 'pick', '還有人沒選 → 不開始');
assert.strictEqual(flow(R).deadline, 0);
console.log('PASS 每場重新選、還有人沒選就不開始');

// 2. 最後一個人選好 → 倒數 5 秒；倒數中還能換位置；時間到照大家選的開始
pick(R, 'c', 1);
assert.strictEqual(flow(R).phase, 'pick', '選好不是馬上開始');
assert.strictEqual(flow(R).deadline, now + 5000, '全部選好 → 5 秒後開始');
now += 2000; pick(R, 'a', 1) === false; pick(R, 'c', 0);   // c 先換到 0（a 在 0 → 換不了）
assert.strictEqual(team(R, 'c'), 0);
now += 3500; pick(R, 'c', 1);   // 時間到之後的點擊 → 直接開始，不再換
assert.strictEqual(flow(R).phase, 'playing');
assert.deepStrictEqual(['h', 'a', 'b', 'c'].map(id => team(R, id)), [1, 0, 1, 0], '照大家自己選的隊');
console.log('PASS 都選好倒數 5 秒才開始，倒數中可以換');

// 3. 打完回到等待、再開一場：上一場的位置不會留著
R.end(); assert.strictEqual(flow(R).phase, 'waiting');
for (const id of ['h', 'a', 'b', 'c']) id === 'h' ? R.toggleReady() : R.receive({ e: 'ready' }, id);
assert.ok(R.begin());
assert.deepStrictEqual(flow(R).picks, [null, null, null, null], '下一場重新選');
assert.strictEqual(flow(R).deadline, 0);
console.log('PASS 同一間房下一場要重新選');

// 4. 還沒選的人離開、剩下的都選好 → 開始倒數
now = 1000; R = room({});
R.begin(); pick(R, 'h', 0); pick(R, 'a', 1); pick(R, 'b', 2);
assert.strictEqual(flow(R).deadline, 0);
R.leave('c');
assert.strictEqual(flow(R).phase, 'pick');
assert.strictEqual(flow(R).deadline, now + 5000, '沒選的人走了 → 倒數');
console.log('PASS 沒選的人離開後剩下的人開始倒數');

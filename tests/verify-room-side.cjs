// 2026-12-07：自訂房間 4 人開賽——選位一開始先照站的半場排好；沒點位置的人也照半場補（以前一律塞到人少的那隊＝被亂分隊）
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
const team = (R, id) => Math.floor(R.snapshot.flow.picks.indexOf(id) / 2);
// 1. 房主和 b 站右邊、a 和 c 站左邊：開始選位就已經排好，時間到也不變
let R = room({ h: 1, a: 0, b: 1, c: 0 });
assert.ok(R.begin());
assert.strictEqual(R.snapshot.flow.phase, 'pick');
assert.deepStrictEqual(['h', 'a', 'b', 'c'].map(id => team(R, id)), [1, 0, 1, 0], '選位開始時照半場排好');
now += 16000; R.receive({ e: 'pick', slot: 0 }, 'a');   // 時間到 → finishPick
assert.strictEqual(R.snapshot.flow.phase, 'playing');
assert.deepStrictEqual(['h', 'a', 'b', 'c'].map(id => team(R, id)), [1, 0, 1, 0], '時間到後還是同一隊');
console.log('PASS 4 人照站的半場分隊（右：房主＋b，左：a＋c）');
// 2. 自己換位置仍然可以：a 換到右邊空位要先有空位 → 三個人站右邊時第三個人補到左邊
now = 1000; R = room({ h: 1, a: 1, b: 1, c: 0 });
R.begin();
const t = ['h', 'a', 'b', 'c'].map(id => R.snapshot.flow.picks.includes(id) ? team(R, id) : null);
assert.deepStrictEqual(t, [1, 1, null, 0], '右邊滿了，第三個人先不排');
now += 16000; R.receive({ e: 'pick', slot: 1 }, 'c');
assert.strictEqual(team(R, 'b'), 0, '右邊滿 → 補到左邊');
console.log('PASS 一邊站太多人：多的人補到另一隊');
// 3. 沒給 sideOf（舊呼叫）照舊：人少的那隊
now = 1000;
const R2 = ctx.window.createRoomSettings({ id: 'h', creator: true, count: 2, courtOf: () => 'c1', send() {}, changed() {} });
timers = []; R2.start(); timers.forEach(f => f()); R2.join('a'); R2.toggleReady(); R2.receive({ e: 'ready' }, 'a'); R2.begin();
now += 16000; R2.receive({ e: 'pick', slot: 0 }, 'a');
assert.strictEqual(R2.snapshot.flow.phase, 'playing');
console.log('PASS 沒有半場資訊時照舊分配');

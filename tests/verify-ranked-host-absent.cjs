// 12-16 使用者「配對到了但沒辦法打，剩兩個人在裡面」：配對指定開場的人（preferredHost）一直沒進房，
//   其他人以前永遠不選房主 → 沒人開場。現在進房 15 秒還沒房主就照平常規則選一個；開場的人晚到也跟著同一個房主。
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let now = 1000; const timers = [], ticks = [];
const ctx = { window: {}, Date: { now: () => now }, JSON, Math, Number, Object, Array, Set, Map, String,
  setTimeout: (f, ms) => { timers.push({ f, at: now + ms }); return timers.length; }, clearTimeout() {},
  setInterval: (f) => { ticks.push(f); return ticks.length; }, clearInterval() {} };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../js/room-settings.js', 'utf8'), ctx);
const clients = new Map();
function make(id, at) {
  now = at;
  const R = ctx.window.createRoomSettings({ id, preferredHost: 'X', count: 2, courtOf: () => 'c1', sideOf: () => 0,
    send: d => { for (const [o, c] of clients) if (o !== id) c.receive(JSON.parse(JSON.stringify(d)), id); }, changed() {} });
  for (const [o, c] of clients) { c.join(id); } clients.set(id, R); R.start(); return R;
}
function run(to) { while (now < to) { now += 250; for (const t of timers.splice(0)) { if (t.at <= now) t.f(); else timers.push(t); } for (const f of ticks) f(); } }

const A = make('A', 1000), B = make('B', 1500);
run(10000);
assert.ok(!A.isHost && !B.isHost, '開場的人還有機會來：前 15 秒照舊等他');
run(17000);
assert.strictEqual(A.host, B.host, '兩個人認同一個房主');
assert.ok(A.isHost !== B.isHost && (A.isHost || B.isHost), '15 秒後有人當房主（才會代開）');
console.log('PASS 開場的人沒來：15 秒後照常選出房主', A.host);

// 開場的人晚到：跟著已經選好的房主，不會出現兩個房主
const X = make('X', 20000); run(26000);
assert.strictEqual(X.host, A.host, '晚到的開場者跟同一個房主');
assert.ok(!X.isHost, '晚到的開場者不搶房主');
assert.strictEqual([A, B, X].filter(r => r.isHost).length, 1, '只有一個房主');
console.log('PASS 開場的人晚到：只有一個房主');

// 開場的人準時到：還是他當房主（12-02 的規則不變）
clients.clear(); timers.length = 0; ticks.length = 0;
const X2 = make('X', 40000), A2 = make('A', 40300), B2 = make('B', 40600); run(60000);
assert.ok(X2.isHost && A2.host === 'X' && B2.host === 'X', '開場的人在：他當房主');
console.log('PASS 開場的人準時到：照舊他當房主');

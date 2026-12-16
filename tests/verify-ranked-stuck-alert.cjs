// 12-16 使用者「要，加自動寄信通知」：server/rt/server.mjs 的 rankedStuckCheck——積分賽配到了卻一直沒開打 → 發警報（err-log 會寄信）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'server/rt/server.mjs'), 'utf8');
const a = src.indexOf('const STUCK_AFTER'), b = src.indexOf('setInterval(() => { try { rankedStuckCheck');
assert(a > 0 && b > a, '找得到沒開打檢查');
function setup() {
  const rankedRooms = new Map(), hosts = new Map(), alerts = [];
  const f = new Function('rankedRooms', 'hosts', src.slice(a, b) + '; return rankedStuckCheck;')(rankedRooms, hosts);
  const run = (t) => f(t, (msg, info) => alerts.push([msg, JSON.parse(info)]));
  const add = (code, at, h) => { rankedRooms.set(code, { at }); if (h) hosts.set(code, h); };
  return { run, add, alerts, rankedRooms };
}
const T = 1797429600000;   // 12-16 22:00（台灣）
{ // 1. 全部正常開打 → 不警報
  const { run, add, alerts } = setup();
  for (let i = 0; i < 5; i++) add('A' + i, T - 200e3, { running: true });
  assert.equal(run(T), null); assert.equal(alerts.length, 0);
}
{ // 2. 像 21:42 那次：配到的都沒開打 → 警報一次，訊息帶「幾時」；30 分鐘內不再發
  const { run, add, alerts } = setup();
  for (let i = 0; i < 4; i++) add('S' + i, T - 150e3 - i * 10e3, { running: false });
  add('OK', T - 300e3, { running: true });
  const r = run(T);
  assert.equal(r.stuck, 4); assert.equal(r.started, 1);
  assert.equal(alerts.length, 1); assert.match(alerts[0][0], /^\[警報\] 積分賽配到了卻沒開打（22 時）$/);
  run(T + 60e3); run(T + 29 * 60e3); assert.equal(alerts.length, 1, '30 分鐘內不重發');
  add('S9', T + 31 * 60e3 - 150e3, null); add('S8', T + 31 * 60e3 - 160e3, null);
  run(T + 31 * 60e3); assert.equal(alerts.length, 2, '過 30 分鐘還壞 → 再發');
}
{ // 3. 只有 1 場沒開打（玩家自己跑掉）、剛配到不到 2 分鐘、超過 10 分鐘的舊房、已有結果、有人棄權 → 都不算
  const { run, add, alerts, rankedRooms } = setup();
  add('one', T - 200e3, { running: false });
  add('new1', T - 60e3, null); add('new2', T - 90e3, null);
  add('old1', T - 11 * 60e3, null); add('old2', T - 12 * 60e3, null);
  add('done', T - 200e3, null); rankedRooms.get('done').result = {};
  add('ff', T - 200e3, { running: false, forfeitBy: { id: 'q' } });
  assert.equal(run(T), null); assert.equal(alerts.length, 0);
}
{ // 4. 沒開打 2 場但開打 3 場（少數失敗）→ 不警報；沒開打比開打多才警報
  const { run, add, alerts } = setup();
  add('s1', T - 150e3, null); add('s2', T - 150e3, null);
  for (let i = 0; i < 3; i++) add('k' + i, T - 150e3, { running: true });
  assert.equal(run(T), null);
  add('s3', T - 150e3, null); add('s4', T - 150e3, null);
  assert.equal(run(T).stuck, 4); assert.equal(alerts.length, 1);
}
console.log('PASS 積分賽沒開打警報：大部分配到的超過 2 分鐘沒開打才發、帶幾時、30 分鐘內不重發；少數、剛配到、舊房、打完、棄權不算');

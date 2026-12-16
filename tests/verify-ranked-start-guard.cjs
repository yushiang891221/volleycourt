// 12-16 使用者「比賽沒開成是很大的問題，一定要確保比賽能開成」：積分賽任何一個進場的真人，同一個階段等太久都直接請伺服器照配對名單開賽。
//   檢查：正常流程的時間內不送；等待 40 秒／選位 45 秒／比賽中沒開賽 12 秒才送；開打了就不送；每 8 秒最多一次；送的座位照配對名單。
//   另外檢查比賽中找不到球場代號時改找球場（每支手機的球場代號不同）、伺服器開賽失敗會清掉已開賽標記。
const fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../src/gym/game/07-net.js', 'utf8');
const body = src.slice(src.indexOf('function rankedStartGuard'), src.indexOf('function roomReady'));
let now = 0; const sent = [];
const env = { Date: { now: () => now }, VM: { on: false }, NET: { tx: { kind: 'cf', publish: (t, d) => sent.push([t, d]) }, name: '我' }, ROOM: { snapshot: { flow: { phase: 'waiting' }, count: 2 } }, MAPX: { kind: 'arena' }, vmMe: () => 'qa', console: { warn() {} } };
const guard = new Function(...Object.keys(env), body + '; return rankedStartGuard;')(...Object.values(env));
const court = { id: 'i1', x: 0, z: 0, rot: 0 }, plan = { count: 2, lv: 1.35, to: 15, bestOf: 1, picks: ['qa', null, 'qb', null], names: { qa: 'A', qb: 'B' } };
const run = (to) => { while (now < to) { now += 250; guard(court, plan); } };

run(39000); assert.strictEqual(sent.length, 0, '等待 40 秒內不送（正常最多等隊友 30 秒）');
run(41000); assert.strictEqual(sent.length, 1, '等待超過 40 秒：請伺服器開賽');
const [t, d] = sent[0];
assert.strictEqual(t, 'srv-start');
assert.deepStrictEqual(d.seats, [['qa', null], ['qb', null]], '座位照配對名單');
assert.strictEqual(d.count, 2); assert.strictEqual(d.frameAck, 1); assert.strictEqual(d.rules.map, 'arena'); assert.strictEqual(d.rules.lv, 1.35);
run(48000); assert.strictEqual(sent.length, 1, '8 秒內不重送');
run(49000); assert.strictEqual(sent.length, 2, '還沒開：8 秒後再問一次');
console.log('PASS 等待太久：直接請伺服器開賽，8 秒問一次');

sent.length = 0; env.ROOM.snapshot.flow.phase = 'pick'; const t0 = now;
run(t0 + 44000); assert.strictEqual(sent.length, 0, '選位 45 秒內不送（選位 21 秒＋晚到加時）');
run(t0 + 46000); assert.strictEqual(sent.length, 1, '選位卡住超過 45 秒：請伺服器開');
console.log('PASS 選位卡住：45 秒後請伺服器開');

sent.length = 0; env.ROOM.snapshot.flow.phase = 'playing'; const t1 = now;
run(t1 + 11500); assert.strictEqual(sent.length, 0, '比賽中 12 秒內不送（正常 1～4 秒伺服器就開）');
run(t1 + 12500); assert.strictEqual(sent.length, 1, '房間說比賽中、伺服器卻沒開：12 秒後請伺服器開');
console.log('PASS 比賽中沒開賽：12 秒後請伺服器開');

sent.length = 0; env.VM.on = true; run(now + 60000); assert.strictEqual(sent.length, 0, '開打了就不送');
env.VM.on = false; env.NET.tx.kind = 'backup'; run(now + 60000); assert.strictEqual(sent.length, 0, '不是台北伺服器線路不送');
console.log('PASS 開打了、備用線路都不送');

assert.ok(/state\.items\.find\(i => i\.id === f\.court\) \|\| state\.items\.find\(i => i\.type === 'vb'\); if \(!c\) return;/.test(src), '比賽中找不到球場代號要改找球場');
assert.ok(/if \(played\) return;[^\n]*\n\s*rankedStartGuard\(court, plan\);/.test(src), '積分賽計時器要呼叫保險');
const srv = fs.readFileSync(__dirname + '/../server/rt/server.mjs', 'utf8');
assert.ok(/hosts\.delete\(name\);\s*\n\s*if \(rk\) rk\.started = 0;/.test(srv), '伺服器開賽失敗要清掉已開賽標記');
console.log('PASS 找不到球場代號改找球場、伺服器開賽失敗可以再開');

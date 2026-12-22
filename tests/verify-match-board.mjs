// 12-22 詳細對戰紀錄：台北壓縮（server/shared/match-record.mjs boardFor／packPoints）→ 網頁解開（js/match-board.js decodeBoard）要對得上
import assert from 'node:assert/strict';
import { boardFor } from '../server/shared/match-record.mjs';
import { decodeBoard } from '../js/match-board.js';

const ids6 = [['a1', 'a2', 'a3', 'a4', 'a5', 'a6'], ['b1', 'b2', 'b3', 'b4', 'b5', 'b6']];
const all = ids6.flat(), pos = Object.fromEntries(all.map((id, k) => [id, [k < 6 ? 1 + k : -1 - (k - 6), (k % 3) - 1.5]]));
const d = { id: 'room-1#3-abc', team: ids6, six: true, bo: 3, sets: [2, 1], setLog: [[25, 21], [18, 25], [15, 12]], sc: [15, 12], pts: 25, sec: 1500, mvp: 'a2',
  perf: { a2: { k: 7, b: 2, a: 1, as: 0, ra: 3, e: 1 } }, rate: { a2: { rt: 88 } }, roles: { a2: 'OH' } };
const log = [];
const push = (set, w, e) => log.push({ set, w, pos, ...e });
push(1, 0, { kind: 'spike', by: 'a2', hit: [1.2, -2.3], land: [-7.4, 3.1], why: '落地得分' });
push(1, 1, { kind: 'block', by: 'b3', who: null, atk: 'a2', hit: [-0.4, 0.6], land: [1.8, -0.2], why: '落地得分' });
push(1, 1, { who: 'a4', why: '連擊（小美 連續碰兩次）' });
push(1, 0, { kind: 'bump', land: [-12.5, 6], why: 'OUT 出界' });                      // 對方打出界（最後一下是得分隊的人？沒有 by → 文字用說明）
for (let i = 0; i < 40; i++) push(2, i % 2, { kind: 'serve', by: i % 2 ? 'b1' : 'a1', hit: [8.8, 0], land: [-6, 1], why: '落地得分' });
push(3, 0, { kind: 'mystery', by: 'a5', hit: [99, -99], land: null, why: '' });             // 不認得的動作、超出範圍的座標

const raw = boardFor(d, { names: { a2: '小明', b3: '阿華', a4: '小美', b1: '電腦（電腦）' }, ai: ['b1', 'b2'], subbed: new Set(['b2']), map: 'beach', rk: 'room-1', pointLog: log });
const json = JSON.stringify(raw);
const B = decodeBoard(JSON.parse(json));

assert.equal(B.players.length, 12); assert.equal(B.map, 'beach'); assert.deepEqual(B.sets, [2, 1]); assert.deepEqual(B.sl[1], [18, 25]);
const m = B.players[1]; assert.equal(m.n, '小明'); assert.equal(m.k, 7); assert.equal(m.p, 3); assert.equal(m.rt, 88); assert.equal(m.mvp, true); assert.equal(m.role, 'OH');
assert.equal(B.players[6].ai, true); assert.equal(B.players[6].n, '電腦', '名字去掉（電腦）'); assert.equal(B.players[7].sub, true); assert.equal(B.players[7].ai, false);

assert.equal(B.points.length, log.length);
const [p1, p2, p3, p4] = B.points;
assert.equal(p1.text, '小明 扣球得分'); assert.deepEqual(p1.sc, [1, 0]); assert.deepEqual(p1.hit, [1.2, -2.2], '每 0.2 公尺一格');
assert.equal(p2.text, '阿華 攔網得分（攔下小明）'); assert.deepEqual(p2.sc, [1, 1]); assert.equal(p2.atk, 1); assert.equal(p2.who, -1);
assert.equal(p3.text, '連擊（小美 連續碰兩次）'); assert.equal(B.players[p3.who].n, '小美'); assert.equal(p3.by, -1);
assert.equal(p4.text, 'OUT 出界'); assert.equal(p4.hit, null); assert.deepEqual(p4.land, [-12.4, 6]);
assert.ok(Math.abs(p1.pos[0][0] - 1) < 0.11 && Math.abs(p1.pos[11][0] + 6) < 0.11, '站位');
const s2 = B.points.filter((p) => p.set === 2); assert.deepEqual(s2[0].sc, [1, 0], '新的一局從 0:0'); assert.deepEqual(s2.at(-1).sc, [20, 20]);
const last = B.points.at(-1); assert.equal(last.kind, 'other'); assert.deepEqual(last.hit, [25.2, -25.6], '超出範圍夾到邊');
assert.equal(raw.wt.length, 3, '說明文字去重複');

const kb = json.length / 1024;
assert.ok(kb < 7, `6 對 6 三局 ${log.length} 分要小於 7 KB（現在 ${kb.toFixed(1)} KB）`);
// 沒有逐分紀錄（比賽核心還沒記、或舊台北）也要能存、能解
const bare = decodeBoard(boardFor(d, {})); assert.equal(bare.points.length, 0); assert.equal(bare.players.length, 12);
assert.equal(boardFor({ id: 'short', team: ids6 }), null);
console.log(`PASS 詳細對戰紀錄壓縮：12 人 ${log.length} 分 ${kb.toFixed(1)} KB，解回來比分、文字、站位、電腦／代打都對`);

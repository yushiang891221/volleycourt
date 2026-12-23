// 12-17 正式站錯誤紀錄「VM.team[H.team] is not iterable」（自訂房 4v4）：不在場上的人（隊伍 -1）或舊版沒帶隊伍的擊掌，
//   主機收到時不能當掉，在場上的人擊掌照舊會叫電腦隊友過來（12-23 起比賽不等擊掌，見 verify-emote-serve）。
//   用法：node tests/verify-hi5-offcourt.mjs
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import fs from 'node:fs';
import { createGameCore } from '../server/match/game-core.mjs';
const VENUE = JSON.parse(fs.readFileSync(new URL('../server/match/venue-bs-shenjing.json', import.meta.url), 'utf8'));
const g = createGameCore({ env: { performance } });
g.setState(structuredClone(VENUE)); g.walk.x = 40; g.walk.z = 40;
const c = g.state.items.find(i => i.type === 'vb');
const bots = {}; for (const t of [0, 1]) for (let k = 0; k < 2; k++) bots[`ai${t}${k}`] = { name: `AI${t}${k}`, lv: 3 };
g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, bots });
g.vmStart(c, -1, null, [], [[null, null], [null, null]]);
const V = g.VM; V.phase = 'dead';
for (const tm of [-1, undefined, 7]) {
  g.EMO.hi5.clear(); g.NET.peers.set('side' + tm, { x: 0, z: 0 });   // 真的連線中的人（有位置），舊版就是這樣當掉
  assert.doesNotThrow(() => g.netOnMessage('emo', { e: 'hi5', s: 'side' + tm, id: 'side' + tm, tm }, 'side' + tm), `隊伍 ${tm} 的擊掌不能當掉`);
  const H = g.EMO.hi5.get('side' + tm); assert.ok(H, '擊掌還是會舉手'); assert.equal(H.plan.length, 0, '不在場上的人沒有電腦隊友過來');
}
// 在場上的人（電腦 ai00 那隊）擊掌：照舊會排電腦隊友
g.EMO.hi5.clear();
const id0 = [...V.ai.keys()].find(id => V.team[0].includes(id)), mate = V.team[0].find(id => id !== id0);
assert.doesNotThrow(() => g.netOnMessage('emo', { e: 'hi5', s: id0, id: id0, tm: 0 }, id0));
console.log('在場上擊掌：排了', g.EMO.hi5.get(id0)?.plan.length, '個電腦隊友（隊友', mate, '）');
console.log('不在場上的人擊掌：不當掉、不叫電腦、檢查通過');

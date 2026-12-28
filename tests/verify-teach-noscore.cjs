'use strict';
// 12-28 使用者「而且剛剛前面分數沒記這樣 分數跟記分板不合理」：教的時候（VM.noScore）隊伍分數和個人的攻擊得分、助攻、失誤都不記；教完、略過後從下一次發球一起從 0 開始算，兩邊要對得上
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8'), src = rd('13-z-trial-teach.js'), at = src.indexOf('function teachCount()'), body = src.slice(at, src.indexOf('\n}', at) + 2);
(async () => {
  const { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href); let clock = 1e5, said = []; const T = { skip: false, served: false };
  const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'))); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 21;
  g.vmApplyRoomRules({ to: 15, bestOf: 1, lv: 3 }); g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [[null, null], [null, null]]); const V = g.VM, M = g.MREC; V.noScore = true;
  const count = new Function('VM', 'MREC', 'TEACH', 'vmSay', 'vmServer', 'vmMe', body + '; return teachCount;')(V, M, T, (t) => said.push(t), () => 'me', () => 'me');
  let pts = 0, touch = 0, last = V.phase; const tick = () => { clock += 1000 / 60; g.step(1 / 60); if (V.phase === 'dead' && last === 'rally') pts++; last = V.phase; touch += V.hlLast ? 1 : 0; };
  for (let i = 0; i < 60 * 240 && pts < 4; i++) { tick(); assert.deepEqual(V.sc, [0, 0]); assert.deepEqual(M.pf, {}, '教的時候個人數據不能記'); }
  assert(pts >= 4 && touch, '真的有打完幾球'); while (V.phase !== 'rally') tick(); count(); assert.equal(V.noScore, true, '打到一半先不算'); while (V.phase !== 'serve') tick(); assert.deepEqual(M.pf, {}); count(); assert.equal(V.noScore, true, '輪到自己發球、還要補教發球：這球也不算'); T.served = true; count(); assert.equal(V.noScore, false); assert.deepEqual(said, ['現在開始計分']); count(); assert.equal(said.length, 1, '只說一次');
  pts = 0; for (let i = 0; i < 60 * 400 && pts < 8; i++) tick(); const n = Object.values(M.pf), sum = (k) => n.reduce((a, p) => a + (p[k] | 0), 0); assert.equal(V.sc[0] + V.sc[1], pts, '開始計分後每球都算'); assert(n.length && sum('t') > 0, '個人數據開始記'); assert(sum('k') <= pts && sum('e') <= pts, '個人得分、失誤不會比總分多：' + JSON.stringify([V.sc, sum('k'), sum('e')]));
  {   // 「打一球」選的是新手：以前每次擺發球都把教學調強的隊友改回 2 級，他接完球退到邊線就追不到舉球，玩家舉得再準也過不了關
    const k = createGameCore({ env: { performance: { now: () => clock } } }); k.setState(JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'))); k.vmApplyRoomRules({ to: 15, bestOf: 1, lv: 1 }); k.vmStart(k.state.items.find((i) => i.type === 'vb'), -1, null);
    const K = k.VM, lv = () => ['aiT', 'ai1', 'ai2'].map((id) => K.ai.get(id).lv); K.steer = () => {}; for (const a of K.ai.values()) a.lv = 4; k.vmSetupServe(); assert.deepEqual(lv(), [4, 4, 4], '教的時候電腦強度不能被改掉'); K.steer = null; k.vmSetupServe(); assert.deepEqual(lv(), [2, 1, 1], '教完照新手的強度');
  }
  assert(/VM\.noScore \? '教學中，不計分'/.test(rd('13-z-tab-board.js'))); assert(!/noScore = false/.test(rd('13-z-one-rally.js') + src.slice(0, at) + src.slice(at + body.length)), '只有 teachCount 能開始計分');
  console.log(`PASS 教的時候都不記；開始計分後 ${pts} 球、比分 ${V.sc.join('：')}、攻擊得分 ${sum('k')}、失誤 ${sum('e')}`);
})().catch((e) => { console.error(e); process.exit(1); });

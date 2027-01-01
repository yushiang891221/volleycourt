'use strict';
// 對面打過來的重球，負責接的電腦跑不到也要撲出去，不要站著看球落地（2027-01-02 玩家回報、使用者「可以撲但不一定鋪得到」）
//   用真的比賽核心讓電腦互打：撲空的次數夠多、不是每球都撲、一球只有一個人撲、撲空的人碰不到那一球、趴著不能拖到下一次發球
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
  for (const [n, lv, games] of [[6, 2, 4], [4, 2, 5], [2, 2, 5], [6, 5, 8]]) {   // 強度 5 一場只有一兩次撲空，打 2 場會碰運氣過不過 → 8 場
    const R = { near: 0, miss: 0, late: 0, pts: 0 };
    for (let k = 0; k < games; k++) {
      let clock = 1e5, rs = 7 + k; Math.random = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
      const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 101 + k * 977;
      const c = g.state.items.find((i) => i.type === 'vb'), seats = [Array(n).fill(null), Array(n).fill(null)]; g.vmApplyRoomRules({ lv, to: 15, bestOf: 1, tactics: 'roles' }); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
      const was = new Map(); let key = '', miss = new Set(), ph = '', done = false;
      for (let i = 0; i < 60 * 1500 && V.phase !== 'over'; i++) {
        clock += 1000 / 60; g.step(1 / 60); const T = V.touch, b = V.ball, kk = [V.srvSeq, T.team, T.n, T.last, !!T.blk].join('|');
        if (ph === 'serve' && V.phase === 'rally') for (const a of V.ai.values()) assert(!(a.down > 0), '撲空的人到下一次發球還趴著'); ph = V.phase;
        if (kk !== key) { if (T.last && miss.has(T.last)) R.late++; key = kk; miss = new Set(); done = false; }
        for (const a of V.ai.values()) { const wf = a.wf || 0; if (wf > (was.get(a.id) || 0) && T.team >= 0 && T.team !== a.team && !T.blk && b && Math.hypot(b.v.x, b.v.y, b.v.z) > 13) { miss.add(a.id); R.miss++; assert(a.pose >= 10 && a.pose <= 12, '撲空沒有撲的動作'); assert(b.m.position.y > 0.2, '球都落地了才撲'); assert(miss.size === 1, '一球兩個人撲空'); } was.set(a.id, wf); }
        if (b && b.floorHit && !done && V.touch.team >= 0) { done = true; const [lx, lz] = g.vmL(...b.floorHit), t = 1 - T.team; if (Math.sign(lx) === g.vmSide(t) && Math.abs(lx) < 9 && Math.abs(lz) < 4.5 && Math.min(...[...V.ai.values()].filter((a) => a.team === t).map((a) => Math.hypot(a.x - lx, a.z - lz))) < 2.05) R.near++; }
      }
      R.pts += V.sc[0] + V.sc[1];
    }
    console.log(`${n} 對 ${n} 強度 ${lv}：${R.pts} 分，落在人旁邊 2 公尺內 ${R.near} 球，重球撲空 ${R.miss} 次，撲空的人後來又碰到 ${R.late} 次`);
    assert(R.miss >= R.pts * 0.04, '重球落在旁邊還是站著看'); assert(R.miss <= R.pts * 0.35, '撲太多次'); assert.equal(R.late, 0, '撲空了還碰到球');
  }
  console.log('PASS 重球救不到也會撲出去');
})().catch((e) => { console.error(e); process.exit(1); });

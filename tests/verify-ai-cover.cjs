'use strict';
// 扣球被攔回來，電腦不能每球都救、也不能每次都是扣的人自己救完又自己扣（12-28 使用者「現在電腦cover的能力太強了 也都會一直自己接自己打」）
//   以前 2 對 2：球 0.4～0.7 秒就落地，剛扣完還在空中的人不用反應就救起來（新手到球友 81～95%，八九成是扣的人自己）
// TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.resolve(__dirname, '..')), D = path.join(root, 'server/match/');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), R = { back: 0, save: 0, self: 0 };
  for (let gi = 0; gi < 14; gi++) {
    let clock = 1e5, last = '', atk = null, blk = null; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 91 + gi * 7919;
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1 }); g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [[null, null], [null, null]]); for (const a of V.ai.values()) a.lv = 1 + gi % 2;
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; g.step(1 / 60); const T = V.touch, b = V.ball; if (V.phase !== 'rally' || !b) { if (blk) R.back++; blk = atk = null; continue; }
      const k = `${V.srvSeq}|${T.team}|${T.n}|${T.last}|${!!T.blk}`; if (k === last) continue; last = k; const p = b.m.position, v = b.v;
      if (T.blk) { if (atk) { const t = (v.y + Math.sqrt(v.y ** 2 + 19.6 * Math.max(0, p.y - .1))) / 9.8, [x, z] = g.vmL(p.x + v.x * t, p.z + v.z * t), sd = g.vmSide(atk.team); if (x * sd > 0 && x * sd < 9 && Math.abs(z) < 4.5) blk = atk; } continue; }
      if (blk) { R.back++; if (T.team === blk.team) { R.save++; if (T.last === blk.id) R.self++; } blk = null; }
      atk = b.lk === 'spike' || b.lk === 'tip' ? { team: T.team, id: T.last } : null;
    }
  }
  console.log(`2 對 2 扣球被攔回自己場內 ${R.back} 球：救起 ${R.save}（${(100 * R.save / R.back).toFixed(0)}%），其中扣的人自己救 ${R.self}`);
  if (process.env.SHOW) return; assert(R.back >= 50, '球太少'); assert(R.save / R.back <= .45, '被攔回來的球電腦幾乎都救得起來'); assert(R.save >= R.back * .08, '一球都不救也不對'); assert(R.self / Math.max(1, R.save) <= .45, '又變成扣的人自己救、自己再扣');
  console.log('PASS 被攔回來的球：電腦要反應、扣的人要先落地');
})().catch((e) => { console.error(e); process.exit(1); });

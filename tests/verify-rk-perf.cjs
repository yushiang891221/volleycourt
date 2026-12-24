// 2026-12-12 使用者「加扣分要看表現還有牌位」（server/shared/elo.mjs perfFactor／perfDelta、server/shared/ranked-result.mjs）
// - 牌位：分數低的贏分數高的多加、輸了少扣；差不多照常（原本 Elo）
// - 表現：評分比隊上平均高 → 贏多加、輸少扣；低 → 反過來；差 5 分內照常；中離的人不算表現；1 打 1 照常
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const imp = f => import(pathToFileURL(path.join(root, f)).href);
  const { perfFactor, perfDelta, rankedChanges } = await imp('server/shared/elo.mjs');
  const { settleRanked } = await imp('server/shared/ranked-result.mjs');
  // 12-16 使用者「一局最多 35」：表現封頂 ±30% → ±50%（同實力打得最好 +35、輸了表現最差 −35）
  assert.equal(perfFactor(53, 50), 0, '差 5 分內照常'); assert.equal(perfFactor(80, 50), 0.5); assert.equal(perfFactor(20, 50), -0.5); assert.equal(perfFactor(65, 50), 0.25);
  assert.equal(perfDelta(23, true, 0.5), 35); assert.equal(perfDelta(-23, false, 0.5), -15, '表現好輸了少扣'); assert.equal(perfDelta(-23, false, -0.5), -35); assert.equal(perfDelta(23, true, -0.5), 15);
  assert.equal(perfDelta(23, true, 0.3), 30);
  assert.equal(perfDelta(0, true, 0.5), 0, '4500 以上打全 AI 不加分照舊');
  // 12-24 使用者「2 對 2 打得好要多加分」：門檻減半、上限不變；兩個真人對稱（不膨脹）；隊友是電腦只放大打得好的；6 對 6 不變
  const two = { n: 2 }, bot = { n: 2, botMate: true };
  assert.equal(perfFactor(52, 50, two), 0); assert.equal(perfDelta(23, true, perfFactor(60, 50, two)), 28, '跟隊友差 20 分：贏 +5'); assert.equal(perfDelta(23, true, perfFactor(60, 50)), 24 + 2, '以前 +3');
  for (let a = 0; a <= 50; a++) { assert.equal(perfFactor(50 + a, 50, two) + perfFactor(50 - a, 50, two), 0, '一加一減抵銷'); assert(perfFactor(50 + a, 50, two) >= perfFactor(50 + a, 50) && perfFactor(50 + a, 50, two) <= 0.5); assert.equal(perfFactor(50 - a, 50, bot), perfFactor(50 - a, 50), '比電腦隊友差：照舊'); assert.equal(perfFactor(50 + a, 50, bot), perfFactor(50 + a, 50, two)); assert.equal(perfFactor(50 + a, 50, { n: 6 }), perfFactor(50 + a, 50)); }
  const p = (player, rating) => ({ player, rating });
  const by = (c, id) => c.find(x => x.player === id).delta;
  const eq = rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 3, winner: 0 });
  const up = rankedChanges({ teams: [[p('a', 1500)], [p('c', 2500)]], n: 1, lv: 3, winner: 0 });
  const upL = rankedChanges({ teams: [[p('a', 1500)], [p('c', 2500)]], n: 1, lv: 3, winner: 1 });
  assert(by(up, 'a') > by(eq, 'a') && -by(upL, 'a') < -by(eq, 'c'), '牌位低贏多加、輸少扣');
  assert(-by(up, 'c') > by(eq, 'a'), '牌位高輸給低的扣多');
  console.log(`牌位：同分 ±${by(eq, 'a')}；低一段（-1000）贏 +${by(up, 'a')}／輸 ${by(upL, 'a')}；高的輸 ${by(up, 'c')}／贏 +${by(upL, 'c')}`);
  // settleRanked：2v2，第 0 隊 a（表現 80）＋b（40），第 1 隊 c（50）＋d（50）；同分；第 0 隊贏
  const settle = async (winSc, rate, present = ['a', 'b', 'c', 'd']) => {
    const ids = ['a', 'b', 'c', 'd'], rk = { plan: { count: 2, picks: ids, lv: 3 }, byId: new Map(ids.map(i => [i, 'P' + i])) };
    const r = await settleRanked({ code: 'X', rk, d: { sc: winSc, team: [['a', 'b'], ['c', 'd']], rate }, present: new Set(present), ratingsOf: async ps => new Map(ps.map(x => [x, { rating: 1500, games: 20 }])), reportMatch: async () => null });
    return Object.fromEntries(r.changes.map(c => [c.player.slice(1), c.delta]));
  };
  const R = { a: { rt: 80 }, b: { rt: 40 }, c: { rt: 52 }, d: { rt: 48 } };
  const w = await settle([15, 10], R), base = await settle([15, 10], {});
  console.log('表現（2v2 贏）：', JSON.stringify(w), '沒評分：', JSON.stringify(base));
  assert(w.a > base.a && w.b < base.b && w.c === base.c && w.d === base.d, '贏：表現好多加、差少加；對手表現差不多照常');
  const l = await settle([10, 15], R), lb = await settle([10, 15], {});
  console.log('表現（2v2 輸）：', JSON.stringify(l), '沒評分：', JSON.stringify(lb));
  assert(l.a > lb.a && l.b < lb.b, '輸：表現好少扣、差多扣');
  { // 隊友是電腦（只有 a 一個真人）：打得好多加；比電腦差跟以前一樣
    const go = async (rt, ai) => { const rk = { plan: { count: 2, picks: ['a', null, 'c', 'd'], lv: 3 }, byId: new Map(['a', 'c', 'd'].map(i => [i, 'P' + i])) };
      const r = await settleRanked({ code: 'X', rk, d: { sc: [15, 10], team: [['a', 'ai01'], ['c', 'd']], rate: { a: { rt }, ai01: { rt: ai } } }, present: new Set(['a', 'c', 'd']), ratingsOf: async ps => new Map(ps.map(x => [x, { rating: 1500, games: 20 }])), reportMatch: async () => null }); return r.changes.find(c => c.player === 'Pa'); };
    const good = await go(70, 50), bad = await go(50, 70); assert.equal(good.perf, 0.5 * 7.5 / 17.5); assert.equal(bad.perf, -0.125); console.log('隊友是電腦：好', good.base, '→', good.delta, '差', bad.base, '→', bad.delta);
  }
  const left = await settle([10, 15], R, ['b', 'c', 'd']);
  assert.equal(left.a, (await settle([10, 15], {}, ['b', 'c', 'd'])).a, '中離的人表現不算');
  console.log('PASS rk-perf：牌位差＋表現都影響加扣分');
})().catch(e => { console.error(e); process.exit(1); });

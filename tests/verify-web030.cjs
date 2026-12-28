// WEB-030 積分加減（server/shared/elo.mjs）與段位（js/ranks.js）
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { rankedChanges } = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'elo.mjs')).href);
  const R = await import(pathToFileURL(path.join(__dirname, '..', 'js', 'ranks.js')).href);
  const p = (player, rating) => ({ player, rating });
  const by = (list, who) => list.find(c => c.player === who);

  // 實力相當：贏 +23、輸 -23
  let c = rankedChanges({ teams: [[p('a', 1500), p('b', 1500)], [p('c', 1500), p('d', 1500)]], n: 2, lv: 3, winner: 0 });
  assert.equal(by(c, 'a').delta, 23); assert.equal(by(c, 'c').delta, -23); assert.equal(by(c, 'c').won, false);

  // 一場只會加減 15～35（2026-12-13 使用者 15～30；12-16 上限改 35）：打贏強很多的 +35、打贏弱很多的真人 +20（12-16 對手有真人至少 +20）
  c = rankedChanges({ teams: [[p('a', 1000)], [p('c', 9000)]], n: 1, lv: 3, winner: 0 });
  assert.equal(by(c, 'a').delta, 35); assert.equal(by(c, 'c').delta, -35);
  c = rankedChanges({ teams: [[p('a', 9000)], [p('c', 1000)]], n: 1, lv: 3, winner: 0 });
  assert.equal(by(c, 'a').delta, 20); assert.equal(by(c, 'c').delta, -15);
  // 12-16 使用者「跟真人打 15:0 也只加了 20」：1712＋電腦隊友對兩個真人（141、397）——以前 +15（下限）；現在至少 +20，再照比分差加：15:0 +5、15:10 +2
  const vsHum = (sc) => by(rankedChanges({ teams: [[p('a', 141), p('b', 397)], [p('me', 1712)]], n: 2, lv: 3, winner: 1, sc, aiRatings: [[], [1712]] }), 'me');
  assert.equal(vsHum([0, 15]).delta, 25); assert.equal(vsHum([0, 15]).mb, 5); assert.equal(vsHum([10, 15]).delta, 22); assert.ok(vsHum([0, 15]).gap < -1400);
  // 對面全是電腦：不套真人下限、不加比分差（同實力照樣 +23）
  c = rankedChanges({ teams: [[p('me', 1712)], []], n: 2, lv: 3, winner: 0, sc: [15, 0], aiRatings: [[1712], [1712, 1712]] });
  assert.equal(by(c, 'me').delta, 23); assert.equal(by(c, 'me').mb, 0);
  // 分數差、人數、比分、局數、中離、表現怎麼組合，都不會跑出 15～35
  const { perfDelta } = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'elo.mjs')).href);
  for (const a of [0, 500, 3000, 4400, 9000]) for (const b of [0, 2500, 10000]) for (const winner of [0, 1]) for (const sc of [[15, 0], [15, 13], [0, 15], [13, 15]]) for (const foes of [[], [p('c', b)]]) for (const left of [[], ['a']]) for (const f of [-0.5, 0, 0.5]) {
    if ((sc[0] > sc[1] ? 0 : 1) !== winner) continue;
    for (const x of rankedChanges({ teams: [[p('a', a)], foes], n: 2, lv: 3, winner, sc, left, aiRatings: [[a], [b, b]] })) {
      const d = perfDelta(x.delta, x.won, f); if (!d && x.before >= 4500 && !foes.length) continue;
      assert.ok(Math.abs(d) >= 15 && Math.abs(d) <= 35 && (d > 0) === x.won, `超出 15～35：${d}`);
    }
  }

  // 隊伍分數含 AI：AI 的分數＝它的強度對應的積分（1.25 級＝1500 分）；1000 分的人＋AI（平均 1250）對兩個 AI（1500）→ 預期勝率低、加得多；對面全是電腦不打 7 折（2026-12-13）
  c = rankedChanges({ teams: [[p('a', 1000)], []], n: 2, lv: 1.25, winner: 0, aiRatings: [[1500], [1500, 1500]] });   /* 2026-12-06 AI_CURVE 改了，直接指定 AI 1500 分 */
  const E = 1 / (1 + 10 ** ((1500 - 1250) / 2000));
  assert.equal(by(c, 'a').delta, Math.round(45 * (1 - E)));

  // 真人比較多的一隊贏了打 7 折
  const fair = rankedChanges({ teams: [[p('a', 1500), p('b', 1500)], [p('c', 1500), p('d', 1500)]], n: 2, lv: 3, winner: 0 });
  const more = rankedChanges({ teams: [[p('a', 1500), p('b', 1500)], [p('c', 1500)]], n: 2, lv: 1.25, winner: 0, aiRatings: [[], [1500]] });
  assert.equal(by(more, 'a').delta, Math.round(45 * 0.5 * 0.7));   // 12-16 真人下限 20 不套在真人比較多的一隊

  // 4500 以上打贏全 AI 不加分；輸了照扣
  c = rankedChanges({ teams: [[p('a', 4600)], []], n: 2, lv: 5, winner: 0 });
  assert.equal(by(c, 'a').delta, 0);
  c = rankedChanges({ teams: [[p('a', 4600)], []], n: 2, lv: 5, winner: 1 });
  assert.ok(by(c, 'a').delta < 0);

  // 中途離開：隊伍贏了也算輸
  c = rankedChanges({ teams: [[p('a', 1500), p('b', 1500)], [p('c', 1500), p('d', 1500)]], n: 2, lv: 3, winner: 0, left: ['b'] });
  assert.equal(by(c, 'a').won, true); assert.equal(by(c, 'b').won, false); assert.ok(by(c, 'b').delta < 0);

  // 多局輸了但有贏局：少扣一點（三戰兩勝 1:2 少扣 40%）；0:2 照扣；中離的人不補
  const zero = rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sets: [0, 2] });
  const one = rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sets: [1, 2] });
  assert.equal(by(zero, 'a').delta, -23); assert.equal(by(one, 'a').delta, -15); assert.equal(by(one, 'c').delta, 23);
  assert.equal(by(rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sets: [1, 2], left: ['a'] }), 'a').delta, -23);

  // 只打一局：輸得接近少扣（13:15 少扣約 29%、7:15 照扣、平分領先到 24:26 最多少扣約 34%）；贏的一方照加
  const lose = sc => by(rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sc }), 'a').delta;
  assert.equal(lose([7, 15]), -23); assert.equal(lose([3, 15]), -23); assert.equal(lose([13, 15]), -16); assert.equal(lose([24, 26]), -15);
  assert.equal(by(rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sc: [13, 15] }), 'c').delta, 24);   // 12-16：贏真人照比分差多加（15:13 +1）
  assert.equal(by(rankedChanges({ teams: [[p('a', 1500)], [p('c', 1500)]], n: 1, lv: 1.25, winner: 1, sc: [13, 15], left: ['a'] }), 'a').delta, -23);

  // 分數最低 0
  c = rankedChanges({ teams: [[p('a', 20)], [p('c', 20)]], n: 1, lv: 3, winner: 1 });
  assert.equal(by(c, 'a').after, 0);

  // 段位表
  assert.equal(R.tierOf(0), '菜雞'); assert.equal(R.tierOf(1000), '菜雞'); assert.equal(R.tierOf(1001), '新手');
  assert.equal(R.tierOf(5000), '野場NPC'); assert.equal(R.tierOf(5001), '系隊支柱'); assert.equal(R.tierOf(9999), '校隊先發'); assert.equal(R.tierOf(10000), '職業隊');
  assert.deepEqual(R.rankView({ rating: 1200, games: 3 }), { rating: 1200, placed: 3, tier: null, shields: 0 }, '定級中不顯示段位');
  assert.deepEqual(R.rankView({ rating: 1200, games: 10 }), { rating: 1200, placed: 10, tier: '新手', shields: 0 });
  assert.deepEqual(R.rankView({ rating: 1200, games: 10, shields: 2, floor: 1001 }).shields, 2, '保段盾牌');
  assert.equal(R.applyShields({ before: 1010, delta: -40, after: 970 }, { games: 20, shields: 2, floor: 1001 }).after, 1001, '盾牌擋下掉段');
  assert.equal(R.applyShields({ before: 1001, delta: -40, after: 961 }, { games: 20, shields: 0, floor: 1001 }).after, 961, '沒盾牌掉段');
  assert.equal(R.rankedSpeed(5001), 0.7); assert.equal(R.rankedSpeed(4999), 0.7);   // 12-16 全部模式統一 70%
  // 打完結算（server/shared/ranked-result.mjs）：照伺服器裁判送的結果算每個人、寫進資料庫、回傳給畫面
  const { settleRanked } = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'ranked-result.mjs')).href);
  const rk = { plan: { count: 2, lv: 3, picks: ['qa', 'qb', 'qc', null] }, byId: new Map([['qa', 'A'], ['qb', 'B'], ['qc', 'C']]) };
  const ratingsOf = async (ps) => new Map(ps.map(x => [x, { rating: 1500, games: x === 'A' ? 12 : 7 }]));
  let sent = null;
  const reportMatch = async (code, mode, ch) => { sent = { code, mode, ch }; return { ratings: Object.fromEntries(ch.map(x => [x.player, x.after])) }; };
  // 伺服器裡隊伍順序可能跟座位表不一樣：以 d.team 為準（qc 在第 0 隊）
  let r = await settleRanked({ code: 'ROOMX', rk, d: { sc: [25, 20], team: [['qc', 'ai1'], ['qa', 'qb']], six: false, bo: 1 }, present: new Set(['qa', 'qb', 'qc']), ratingsOf, reportMatch });
  assert.equal(sent.code, 'ROOMX'); assert.equal(sent.mode, '2v2');
  assert.equal(r.list.qc.won, true); assert.ok(r.list.qc.delta > 0); assert.equal(r.list.qa.won, false); assert.ok(r.list.qa.delta < 0);
  assert.equal(r.list.qa.tier, '新手', '打滿 5 場顯示段位'); assert.equal(r.list.qc.tier, '新手'); assert.equal(r.saved, true);
  // 中途離開（打完時不在房間）：2026-12-10 使用者規則 A——隊伍贏了＝0 分（不加不扣、不寫進資料庫、場數不變）；隊伍輸了照中離扣
  r = await settleRanked({ code: 'ROOMY', rk, d: { sc: [25, 20], team: [['qa', 'qb'], ['qc', 'ai1']] }, present: new Set(['qa', 'qc']), ratingsOf, reportMatch });
  assert.equal(r.list.qa.won, true); assert.equal(r.list.qb.delta, 0, '斷線但隊伍贏：0 分'); assert.equal(r.list.qb.after, 1500); assert.equal(r.list.qb.placed, 7, '場數不加');
  assert.ok(!sent.ch.some(x => x.player === 'B'), '0 分的人不寫進資料庫'); assert.equal(r.changes.length, 2);
  // 電腦 1500 分、兩隊一樣強（弱隊輸給強隊本來就只扣下限 15，比不出差別）
  r = await settleRanked({ code: 'ROOMY2', rk, botRating: () => 1500, d: { sc: [20, 25], team: [['qa', 'qb'], ['qc', 'ai1']] }, present: new Set(['qa', 'qc']), ratingsOf, reportMatch });
  const fullLoss = r.list.qb.delta;
  r = await settleRanked({ code: 'ROOMY3', rk, botRating: () => 1500, d: { sc: [20, 25], team: [['qa', 'qb'], ['qc', 'ai1']] }, present: new Set(['qa', 'qb', 'qc']), ratingsOf, reportMatch });
  assert.ok(fullLoss < 0 && fullLoss < r.list.qb.delta, '斷線而且隊伍輸：照中離扣（不因比分接近少扣）');
  // 只有一個真人、斷線、電腦幫他打贏：沒有要寫的，不叫資料庫（以前空清單會被資料庫拒絕）
  sent = null;
  r = await settleRanked({ code: 'ROOMU', rk: { plan: { count: 2, lv: 3, picks: ['qa', null, null, null] }, byId: new Map([['qa', 'A']]) }, d: { sc: [15, 9], team: [['qa', 'ai01'], ['ai10', 'ai11']] }, present: new Set(), ratingsOf, reportMatch });
  assert.equal(sent, null); assert.equal(r.saved, true); assert.equal(r.list.qa.delta, 0);
  // 6 對 6／多局看局數；平手不算
  r = await settleRanked({ code: 'ROOMZ', rk, d: { sc: [10, 25], sets: [2, 1], six: true, team: [['qa', 'qb'], ['qc']] }, present: new Set(['qa', 'qb', 'qc']), ratingsOf, reportMatch });
  assert.equal(r.list.qa.won, true);
  assert.equal(await settleRanked({ code: 'ROOMW', rk, d: { sc: [5, 5] }, present: new Set(), ratingsOf, reportMatch }), null);
  // 資料庫寫不進去：saved 是 false，畫面會顯示「這場積分沒有記錄」
  r = await settleRanked({ code: 'ROOMV', rk, d: { sc: [25, 20], team: [['qa', 'qb'], ['qc']] }, present: new Set(['qa', 'qb', 'qc']), ratingsOf, reportMatch: async () => null });
  assert.equal(r.saved, false);
  // 12-28 使用者：定級賽 5 場，贏 +100、輸 -40（「40」）；五場全贏進新手；不看對手和表現；定級完照舊 15～35
  {
    const DB = new Map(), of = async ps => new Map(ps.map(x => [x, DB.get(x) || { rating: 500, games: 0, wins: 0 }]));
    const rk1 = { plan: { count: 2, lv: 1, picks: ['qa', null, null, null] }, byId: new Map([['qa', 'A']]) };
    const play = async (won, o = {}) => { const r = await settleRanked({ code: 'ROOMPL', rk: rk1, botRating: () => 400, d: { sc: won ? [15, 3] : [13, 15], team: [['qa', 'ai1'], ['ai2', 'ai3']], rate: { qa: { rt: 95 }, ai1: { rt: 20 } } }, present: new Set(o.left ? [] : ['qa']), ratingsOf: o.of || of, reportMatch }); const c = r.changes[0]; if (c) DB.set('A', { rating: c.after, games: r.games('A'), wins: r.wins(c), shields: c.shields, floor: c.floor }); return r; };
    for (const [w, end] of [[5, 1001], [4, 860], [3, 720], [2, 580], [1, 440], [0, 300]]) {
      DB.clear(); let last; for (let i = 0; i < 5; i++) { last = (await play(i < w)).list.qa; assert.equal(last.tier, i < 4 ? null : R.tierOf(end)); if (i < 4) { assert.equal(last.delta, i < w ? 100 : -40); assert.equal(last.base, null); } }
      assert.equal(last.after, end, `贏 ${w} 場`); assert.deepEqual([DB.get('A').games, DB.get('A').wins], [5, w]); assert.equal(last.shields, w === 5 ? 2 : 0);
      const six = (await play(true)).list.qa; assert.ok(six.delta >= 15 && six.delta <= 35, '定級完照舊');
    }
    DB.clear(); let q = await play(false, { left: true }); assert.equal(q.list.qa.delta, -40, '中途離開算輸'); DB.clear(); q = await play(true, { left: true }); assert.equal(q.list.qa.delta, 0, '斷線但隊伍贏照舊 0 分');
    DB.clear(); q = await play(true, { of: async ps => Object.assign(await of(ps), { failed: true }) }); assert.ok(q.list.qa.delta <= 35, '查不到場數時不當成新人');
    for (const f of ['js/lobby-new.js', 'js/lobby-ranked.js']) assert.ok(!/placed\) >= 10|\/ ?10`/.test(require('node:fs').readFileSync(path.join(__dirname, '..', f), 'utf8')), f + ' 沒有寫死 10 場');
    const sh = require('node:fs').readFileSync(path.join(__dirname, '..', 'src/gym/shell.html'), 'utf8'), res = require('node:fs').readFileSync(path.join(__dirname, '..', 'js/match-result.js'), 'utf8');
    assert.equal(R.PLACEMENT_GAMES, 5); assert.ok(!sh.includes('placed >= 10') && sh.includes(`placed >= ${R.PLACEMENT_GAMES}`) && sh.includes('定級賽 ${placed}/5') && res.includes('/5`'));
  }
  console.log('WEB-030 積分加減與段位檢查通過');
})().catch(e => { console.error(e); process.exit(1); });

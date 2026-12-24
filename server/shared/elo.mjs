// WEB-030 積分加減（規則見 docs/企劃-積分天梯與快速配對.md 第四節）
// Elo：預期勝率 E = 1/(1+10^((對方−我方)/2000))，加減 K×(結果−E)。
// 2026-12-13 使用者「加減分只能在 15～30 之間」：K=45（同實力 ±23），比分接近、表現、打折全部算完後一律收在範圍內
// 2026-12-16 使用者「一局加減分最多 35 分」「跟真人打每把大概只加 15」→ 上限 35、表現最多 ±50%；對手有真人時贏至少 +20、贏越多加越多（15:0 再 +5）
//   例外只有本來就不算分的：4500 以上打贏全電腦 0 分、斷線但隊伍贏 0 分、隊友棄權不動、保段盾牌停在底分、分數最低 0
import { aiRatingFor } from './matchmaker.mjs';
export const K = 45, MIN_DELTA = 15, MAX_DELTA = 35, BOT_K = 100, SCALE = 2000, AI_FARM_CAP = 4500;   // BOT_K：電腦帳號自己的天梯（玩家看不到），不受 15～35 限制
const inRange = d => Math.max(MIN_DELTA, Math.min(MAX_DELTA, Math.round(d)));   // d：加減多少（正數）

// teams：[[{ player, rating }…], [{…}]]（只有真人）；n：每隊人數；lv：AI 等級；winner：0／1；left：中途離開的帳號（算輸）
// 回傳 [{ player, team, before, delta, after, won }]
// sets：多局時的局數 [a, b]（2026-11-19 使用者：輸了但有贏一局，多少補一點）——輸的一隊每贏一局少扣，贏到差一局就輸（例 1:2、2:3）最多少扣 40%
// sc：只打一局時的比分 [a, b]（2026-11-19 使用者要）——輸得越接近少扣越多：輸的分數是贏的一半以下照扣，13:15 少扣約 29%，最多少扣 40%
// 回傳每人還多帶 gap（對手平均−我方平均，四捨五入）、mb（贏真人的比分差加分），結算畫面拿來拆開寫
export const HUMAN_WIN_MIN = 20, MARGIN_MAX = 5;
export function rankedChanges({ teams, n, lv, winner, left = [], sets = null, sc = null, aiRatings = null }) {
  const ai = aiRatingFor(lv);   // 電腦的分數＝它的強度對應的積分
  // aiRatings：AI 帳號的分數（2026-12-02 AI 天梯）；有幾個就用幾個，其餘 AI 照強度換算
  const aiSum = t => { const rs = (aiRatings && aiRatings[t]) || [], k = n - teams[t].length; return rs.slice(0, k).reduce((s, v) => s + v, 0) + Math.max(0, k - rs.length) * ai; };
  const avg = t => (teams[t].reduce((s, p) => s + p.rating, 0) + aiSum(t)) / n;   // 隊伍分數＝含 AI 的平均
  const out = [];
  for (const t of [0, 1]) {
    const mine = avg(t), opp = avg(1 - t), E = 1 / (1 + 10 ** ((opp - mine) / SCALE));
    const moreHumans = teams[t].length > teams[1 - t].length, oppAllAI = teams[1 - t].length === 0;
    for (const p of teams[t]) {
      const won = winner === t && !left.includes(p.player);
      let delta, mb = 0;
      if (won) {
        delta = K * (1 - E);
        if (moreHumans && !oppAllAI) delta *= 0.7;             // 真人比較多的一隊贏了加分打 7 折（2026-12-13：對面全是電腦不打折，不然同實力也是贏 +35、輸 -50）
        delta = inRange(delta);
        if (!oppAllAI) {   // 2026-12-16：對手有真人——真人天梯分數多半比較低，以前常被壓到下限 +15
          if (!moreHumans) delta = Math.max(delta, HUMAN_WIN_MIN);   // 自己這隊真人比較多（組隊打散人）照 7 折，不拉到 20
          if (Array.isArray(sc) && sc[winner] > 0) { mb = Math.round(MARGIN_MAX * Math.max(0, 1 - sc[1 - winner] / sc[winner])); delta = inRange(delta + mb); }   // 15:0 +5、15:5 +3、15:10 +2、15:13 +1（只打一局才算）
        }
        if (oppAllAI && p.rating >= AI_FARM_CAP) delta = 0;    // 4500 以上打贏全 AI 不加分
      } else {
        const need = Array.isArray(sets) ? Math.max(...sets) : 0, got = need > 1 && !left.includes(p.player) && winner !== t ? Math.min(sets[t], need - 1) : 0;
        const close = !Array.isArray(sets) && Array.isArray(sc) && sc[winner] > 0 && !left.includes(p.player) && winner !== t ? Math.max(0, Math.min(1, (sc[t] / sc[winner] - 0.5) / 0.5)) : 0;
        delta = -inRange(K * E * (1 - 0.4 * got / Math.max(1, need - 1)) * (1 - 0.4 * close));   // 輸了扣 K×E；中離的人就算隊伍贏了也算輸、也不補
      }
      out.push({ player: p.player, team: t, before: p.rating, delta, after: Math.max(0, p.rating + delta), won, gap: Math.round(opp - mine), mb });
    }
  }
  return out;
}

// 2026-12-12 使用者「加扣分要看表現還有牌位」：牌位（分數）差上面 Elo 已經在算；這裡加「表現」——
//   這場評分（rate[id].rt，0～100）跟自己隊上（含電腦隊友）平均比：差 5 分以內照常；高出越多贏了多加、輸了少扣，低越多反過來，到差 25 分封頂 ±50%（12-16 以前 ±30%）
//   1 打 1（隊上只有自己）沒得比，照常
//   2026-12-24 使用者「2 對 2 打得好要多加分嗎？→ 要」：2 對 2 的平均只有兩個人，差距等於先被砍一半（12-16～24 的 3388 場，兩個真人同隊約六成加減一樣）
//     → 2 對 2 差 2.5 分（跟隊友差 5 分）就開始算、差 20 分（跟隊友差 40 分）封頂；上限 ±50%、一局 15～35 不變。跟隊友差 20 分：約 ±5 分（以前 ±3）
//     兩個真人一加一減剛好抵銷，整體分數不膨脹。隊友是電腦：只放大打得好的（拿實際場次估每場多約 0.2 分）；打得比電腦差照舊，不讓新手輸更多
export const PERF_MAX = 0.5, PERF_SPAN = 25, PERF_DEAD = 5, PERF_SPAN2 = 20, PERF_DEAD2 = 2.5;
export function perfFactor(rt, teamAvg, { n = 6, botMate = false } = {}) {
  if (!Number.isFinite(rt) || !Number.isFinite(teamAvg)) return 0;
  const up = rt > teamAvg, two = n === 2 && (up || !botMate), dead = two ? PERF_DEAD2 : PERF_DEAD, span = two ? PERF_SPAN2 : PERF_SPAN, a = Math.abs(rt - teamAvg);
  return a <= dead ? 0 : (up ? 1 : -1) * Math.min(1, (a - dead) / (span - dead)) * PERF_MAX;
}
export function perfDelta(delta, won, f) {
  if (!f || !delta) return delta;
  return won ? inRange(delta * (1 + f)) : -inRange(-delta * (1 - f));
}

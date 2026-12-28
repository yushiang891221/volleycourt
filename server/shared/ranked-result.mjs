// WEB-030 積分賽打完：從伺服器裁判送出的結果 d 算出每個人的加減分並寫進 Supabase（server/rt/server.mjs 呼叫）
// rk：{ plan（座位表）, byId: 房間代號 → 帳號 }；present：打完時還在房間的代號（不在＝中途離開，算輸）
import { rankedChanges, BOT_K, SCALE, perfFactor, perfDelta } from './elo.mjs';
import { rankView, applyShields, placementChange } from '../../js/ranks.js';

export async function settleRanked({ code, rk, d, present, skip = null, ratingsOf, reportMatch, botRating = () => null }) {
  const pl = rk.plan, n = pl.count, mode = `${n}v${n}`;
  const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;
  if (!Array.isArray(A) || A.length !== 2 || A[0] === A[1]) return null;
  const winner = A[0] > A[1] ? 0 : 1;
  const ids = pl.picks.filter(Boolean);
  const teamOf = id => { const t = Array.isArray(d.team) ? d.team.findIndex(x => Array.isArray(x) && x.includes(id)) : -1; return t >= 0 ? t : (pl.picks.indexOf(id) < n ? 0 : 1); };
  const ratings = await ratingsOf(ids.map(id => rk.byId.get(id)), mode);
  const teams = [[], []];
  for (const id of ids) { const player = rk.byId.get(id); teams[teamOf(id)].push({ player, rating: ratings.get(player)?.rating ?? 500, id }); }
  const left = ids.filter(id => !present.has(id)).map(id => rk.byId.get(id));
  const zero = new Set(ids.filter(id => !present.has(id) && teamOf(id) === winner).map(id => rk.byId.get(id)));
  // AI 帳號（2026-12-02）：AI 座位用它自己的分數算隊伍平均；AI 帳號自己也照 Elo 加減分（回傳 botChanges，由伺服器寫進 AI 天梯）
  const aiIds = Array.isArray(d.team) ? d.team.map(t => (Array.isArray(t) ? t : []).filter(id => /^ai/.test(id))) : [[], []];
  const aiR = aiIds.map(t => t.map(id => botRating(id)).filter(Number.isFinite));
  const rtOf = id => Number(d.rate?.[id]?.rt), teamRt = t => { const v = (Array.isArray(d.team?.[t]) ? d.team[t] : []).map(rtOf).filter(Number.isFinite); return v.length > 1 ? v.reduce((s, x) => s + x, 0) / v.length : NaN; };
  const perfOf = player => { const p = teams.flat().find(x => x.player === player); return p ? perfFactor(rtOf(p.id), teamRt(teamOf(p.id)), { n, botMate: aiIds[teamOf(p.id)].length > 0 }) : 0; };   // n＝2：2 對 2 門檻減半（elo.mjs）
  const changes = rankedChanges({ teams, n, lv: pl.lv, winner, left, sets: multi ? A : null, sc: multi ? null : A, aiRatings: aiR })
    .map(c => { const f = left.includes(c.player) ? 0 : perfOf(c.player); return f ? { ...c, base: c.delta, delta: perfDelta(c.delta, c.won, f), after: Math.max(0, c.before + perfDelta(c.delta, c.won, f)), perf: f } : { ...c, base: c.delta }; })   // 2026-12-12 表現：跟隊上平均比（base＝表現加成前，12-16 結算畫面拆開寫）
    .map(c => ratings.failed ? c : placementChange(c, ratings.get(c.player)?.games ?? 0))   // 2026-12-28 定級賽固定贏 +100、輸 -40；查不到場數時照一般算，免得老玩家被當新人
    .map(c => applyShields(c, ratings.get(c.player), left.includes(c.player)))   // 2026-12-07 保段盾牌
    .filter(c => !skip?.has(c.player))   // 2026-12-10：隊友棄權的人不算這場（積分、場數都不動）
    // 2026-12-10 使用者（規則 A）：結算時不在（斷線、電腦代打到最後）但自己那隊贏了 → 這場 0 分：不加不扣、不算場數也不算輸（以前被當中離扣 43～73 分）；那隊輸了照中離扣
    .map(c => zero.has(c.player) ? { ...c, delta: 0, after: c.before, won: false, zero: true, shields: ratings.get(c.player)?.shields, floor: ratings.get(c.player)?.floor, shieldUsed: false, shieldGot: false } : c);
  const record = changes.filter(c => !c.zero);   // 寫進資料庫的（0 分的人不寫：資料庫每筆都會算一場＋勝或敗）
  const tAvg = t => { const rs = teams[t].map(p => p.rating).concat(aiR[t]); return rs.length ? rs.reduce((s, v) => s + v, 0) / rs.length : 500; };
  const botChanges = [];
  for (const t of [0, 1]) { const E = 1 / (1 + 10 ** ((tAvg(1 - t) - tAvg(t)) / SCALE)), won = winner === t; for (const id of aiIds[t]) { if (!rk.aiBots?.has(id)) continue; botChanges.push({ bot: rk.aiBots.get(id), won, delta: won ? Math.max(1, Math.round(BOT_K * (1 - E))) : -Math.max(1, Math.round(BOT_K * E)) }); } }
  const res = record.length ? await reportMatch(code, mode, record, { humans: teams.map(t => t.length), lv: pl.lv, sc: d.sc, sets: d.sets || null, left: left.length - zero.size, zero: zero.size }) : null;
  const saved = record.length ? !!(res && res.ratings) : true;   // 全部都是 0 分（例：只有他一個真人、斷線、電腦幫他打贏）：沒有要寫的
  const idOf = new Map(teams.flat().map(p => [p.player, p.id])), games = p => (ratings.get(p)?.games || 0) + (zero.has(p) ? 0 : 1), wins = c => (ratings.get(c.player)?.wins || 0) + (c.won && !c.zero ? 1 : 0);
  const list = Object.fromEntries(changes.map(c => {
    const after = c.zero ? c.before : res?.ratings ? res.ratings[c.player] ?? c.after : c.after;
    const why = c.zero ? {} : { base: c.base, pf: Math.round((c.perf || 0) * 100) / 100, gap: c.gap, mb: c.mb || 0, left: left.includes(c.player) || undefined };   // 2026-12-16 使用者「各項加總跟積分對不上」：結算畫面拆開寫基本分×表現
    return [idOf.get(c.player), { before: c.before, delta: c.delta, after, won: c.won, shieldUsed: c.shieldUsed, shieldGot: c.shieldGot, ...why, ...rankView({ rating: after, games: games(c.player), shields: c.shields, floor: c.floor }) }];
  }));
  return { mode, saved, list, changes: record, zero: changes.filter(c => c.zero), games, wins, botChanges };
}

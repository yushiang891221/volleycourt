// WEB-029 快速配對：選 2 對 2／6 對 6 → 排隊 → 找真人（兩邊真人數盡量一樣、分數接近）→ 找不到就用 AI 補滿開打。
// createMatchmaker 只管「誰跟誰一場」（純邏輯，方便測試）；createRanked 接大廳連線：排隊訊息、每秒狀態、配到後開隱藏房間。
// 規則見 docs/企劃-積分天梯與快速配對.md 第三節。
import crypto from 'node:crypto';
import { TIERS, PLACEMENT_GAMES } from '../../js/ranks.js';

export const TEAM_SIZE = { '2v2': 2, '4v4': 4, '6v6': 6 };
// 12-28 使用者「就是不是積分但也是用匹配的方式」「沒人就補電腦」「還是只做4VS4的一般模式」：4v4＝一般模式，配對跟積分賽同一套，不算分、不進排行榜、不算定級、沒有盾牌
export const isCasual = mode => mode === '4v4';
export const RANKED_RULES = { to: 15, bestOf: 1 };            // 積分賽固定規則：一局、15 分（使用者 2026-11-19 定）
// 積分 → AI 實力（小數＝兩級之間內插）：1＝新手、2＝球友、3＝高手、4＝校隊、5＝企聯；1 以下＝比新手還弱的「菜鳥」。
// 2026-12-06 使用者：玩家 1000 分開始幾乎全輸（新手電腦 0:15、3:15），掉到 0 分對最弱的電腦還是輸 → 整條往下調：
//   0 分 -1（最菜）、1000 分 0（菜鳥）、2000 分 1（新手）、3000 分 1.7、5000 分 3（高手）、8000 校隊、10000 企聯。
// 一場 ±15～35 分，所以兩邊（含電腦）的強度會跟著分數一點一點往上。
export const AI_CURVE = [[0, 1], [2000, 1.5], [4000, 2], [5200, 2.5], [6800, 3], [7900, 3.5], [8900, 4], [10000, 5]];   // 2026-12-13 使用者「照他分數該有的實力重調」：每半級 2 對 2 對打 60 場量出差距，照比例排到 0～10000（以前 3000 分就遇到高手、3000～8000 只差一級）
function interp(x, a, b) {
  const C = AI_CURVE;
  if (x <= C[0][a]) return C[0][b];
  for (let i = 1; i < C.length; i++) if (x <= C[i][a]) { const [p, q] = [C[i - 1], C[i]], k = (x - p[a]) / (q[a] - p[a]); return p[b] + (q[b] - p[b]) * k; }
  return C[C.length - 1][b];
}
export function aiLevelFor(rating) { return Math.max(1, Math.round(interp(Number.isFinite(rating) ? rating : 500, 0, 1) * 20) / 20); }   // 遊戲的強度（最低 1＝新手；0.05 級一格）
// 12-23 使用者「積分賽改弱」（新手一直打不贏）：1000 分以下的對手電腦在「新手」之下再變弱，分數越低越弱（1000 分＝0、0 分＝ROOKIE_MAX）；連輸 3 場（easyFoes）直接用最弱的 1
//   12-13 重排 AI_CURVE 之後最低就是 1 級，照曲線換算的菜鳥程度永遠是 0，連輸 3 場也幾乎沒變弱；改成不看曲線、直接照分數
export const ROOKIE_MAX = 0.6;
export function rookieFor(rating, easy = false) { if (easy) return 1; const r = Number.isFinite(rating) ? rating : 500; return Math.round(Math.max(0, Math.min(1, 1 - r / EASY_MAX)) * ROOKIE_MAX * 100) / 100; }   // 新手再往下弱多少（0～1，engine/ai-brain.js 的 applyRookie）
// 2026-12-11 使用者：真人的電腦隊友高一階（只限對手全是電腦）：新手以下／新手→球友、球友→高手、高手→校隊、校隊→校隊、企聯→企聯
//   真人強度＝aiLevelFor(積分)，取整數那一階查表；隊友強度不低於真人自己（校隊 4.5 還是 4.5）
export const AI_MATE_UP = { 1: 2, 2: 3, 3: 4, 4: 4, 5: 5 };
//   2026-12-13：兩階之間照比例接起來——以前取整數，2900 分（2.95 級）的隊友只有 3 級、跟對手一樣強，等於沒加強
export function mateLevelFor(rating) { const lv = aiLevelFor(rating), tier = Math.max(1, Math.min(5, Math.floor(lv + 1e-9))), up = k => AI_MATE_UP[k] ?? k, a = up(tier), b = up(Math.min(5, tier + 1)); return Math.max(lv, Math.round((a + (b - a) * (lv - tier)) * 20) / 20); }
export function aiRatingFor(lv) { return Math.round(interp(Number.isFinite(lv) ? lv : 1, 1, 0)); }   // 電腦算積分時當作幾分（只有強度、沒有對應積分時才用）
// 2026-12-13 使用者「電腦的分數跟強度沒什麼關聯」「輸一場扣超多、贏一場加超少」：電腦的三個數字一起算，開房、排隊名單、結算都用這裡的
//   rating＝名單上顯示的分數、lv＝實際強度（就是這個分數換算的）、calc＝結算時當作幾分
//   - 一般（對手、或對面有真人時的隊友）：以那一隊該有的分數 target 為準，照帳號在電腦天梯上的高低散開最多 ±BOT_SPREAD；三個數字一致
//   - boost（對手全是電腦時，真人的隊友高一階）：顯示和強度是高一階的；結算當作跟真人同分——送的幫手不算進隊伍平均，
//     以前算進去（3000 分的人配 8000 分的隊友）系統當你一定贏，贏 +4、輸 -95
// 2026-12-22 使用者（競品分析轉）「連輸3場對新手來說的話就可以遇到最爛的AI」＋選「新手＝天梯 1000 分以下」：
//   1000 分以下、積分賽連輸 3 場（含以上，2v2／6v6 合算）→ 下一場對面如果全是電腦，電腦用最弱（當作 0 分配：強度 1 級、結算也當 0 分，贏了只加下限）；贏一場就恢復
//   對面有真人照舊、電腦隊友照舊；組隊時隊上每個真人都要符合（不然高分的帶新手可以打弱電腦）；盃賽不算；畫面不寫原因
export const EASY_MAX = 1000, EASY_LOSSES = 3;
export function easyFoes(teams, lossOf) {   // 回 [左隊符合, 右隊符合]：符合的那隊，對面的電腦用最弱
  return [0, 1].map(t => teams[t].length > 0 && !teams[1 - t].length && teams[t].every(p => (Number.isFinite(p.rating) ? p.rating : 500) <= EASY_MAX && (Number(lossOf(p.player)) || 0) >= EASY_LOSSES));
}
export function lossRunAfter(run, changes, skip = new Set()) {   // 打完一場更新連輸次數（run：{ player: 連輸幾場 }，只記 >0 的）
  for (const c of changes || []) {
    if (!c || !c.player) continue;
    if (c.won) delete run[c.player];
    else if (!c.zero && !skip.has(c.player)) run[c.player] = Math.min(99, (Number(run[c.player]) || 0) + 1);   // zero＝斷線但隊伍贏、skip＝隊友棄權：都不算輸
  }
  return run;
}
// 2026-12-28 使用者「定級賽應該要只會遇到弱的電腦跟弱的玩家 5場就好 如果一直贏跟一直輸 遇到的對手也會逐步調整」（數字跟電腦球員部門一起定）
//   對手全是電腦：2 對 2 第 1 場就用最弱的 1，每贏一場 -0.15、每輸一場 +0.15（四連贏後 0.4）；6 對 6 從 0.7 開始，一場 0.1（四連贏後 0.3＝500 分）
//   真實紀錄：2 對 2 新玩家碰到 0.3 只贏 6%、碰到（還沒加慢的）1 也只贏 21%，所以從最弱開始；目標第一場贏五成，還沒量到，上線後照紀錄調
//   定級完第 6～10 場慢慢接回照分數配，不會一下變難；只會比照分數弱、不會更強。連輸 3 場（easyFoes）照舊更優先
//   隊上每個真人都要在定級（或剛定級完）才算；有老手隊友就照一般規則
export const PLACE_RK = { '2v2': { start: 1, step: 0.15 }, '4v4': { start: 0.85, step: 0.12 }, '6v6': { start: 0.7, step: 0.1 } }, PLACE_EASE = 5;
const isNew = p => Number.isFinite(p.placed) && p.placed < PLACEMENT_GAMES;
const lossOfP = p => Math.max(0, (p.placed || 0) - (p.wins || 0));
export const placementRk = (p, mode) => { const { start, step } = PLACE_RK[mode] || PLACE_RK['2v2']; return Math.round(Math.max(0, Math.min(1, start + step * (lossOfP(p) - (p.wins || 0)))) * 100) / 100; };
export function placementFoe(team, mode) {   // 回 null（照一般規則）或 { rk, rating }：對面電腦變弱多少、名單和結算當作幾分
  if (!team.length || !team.every(p => Number.isFinite(p.placed) && p.placed < PLACEMENT_GAMES + PLACE_EASE)) return null;
  if (!team.some(p => isNew(p) || placementRk(p, mode) > rookieFor(p.rating))) return null;   // 照分數配就夠弱了
  const rk = Math.round(team.reduce((s, p) => { const base = rookieFor(p.rating), k = Math.max(0, p.placed - PLACEMENT_GAMES + 1) / (PLACE_EASE + 1), v = placementRk(p, mode); return s + (isNew(p) ? v : Math.max(base, v + (base - v) * k)); }, 0) / team.length * 100) / 100;
  return { rk, rating: Math.round(Math.max(0, 1 - rk / ROOKIE_MAX) * EASY_MAX) };
}
//   真人：定級的人只跟定級的人（勝敗差不多）或分數低的人同場；多贏幾場，可以遇到的分數高一點。等的時間不變，沒有就補弱電腦
export const PLACE_CAPS = [300, 350, 400, 450, 500];
const newLead = e => e.players.reduce((s, p) => s + (p.wins || 0) - lossOfP(p), 0) / e.players.length;
// 一般模式沒有自己的分數：用積分賽兩個模式的分數（打得多的比重大）當實力，再加上一般模式打完的輸贏慢慢修正（c：{ g 場數, w 贏, d 修正, l 連輸 }，存 lobby.json）。
//   只拿來挑對手和電腦強度，不給玩家看、不寫資料庫；沒打過積分賽的人照定級的規則先遇到弱的
export const CASUAL_STEP = 60, CASUAL_MAX = 2000;
export function casualRating(two, six, c) {
  const list = [two, six].filter(r => r && r.games > 0 && Number.isFinite(r.rating)), games = list.reduce((s, r) => s + r.games, 0);
  const base = games ? list.reduce((s, r) => s + r.rating * r.games, 0) / games : 500;
  return { rating: Math.max(0, Math.round(base + (c?.d || 0))), placed: games + (c?.g || 0), wins: list.reduce((s, r) => s + (r.wins || 0), 0) + (c?.w || 0), tier: null };
}
export function casualAfter(book, id, won, now = Date.now()) {   // 打完一場：贏 +、輸 -；太久沒打的丟掉，不會一直變大
  const c = book[id] || { g: 0, w: 0, d: 0, l: 0 };
  book[id] = { g: Math.min(999, c.g + 1), w: Math.min(999, c.w + (won ? 1 : 0)), d: Math.max(-CASUAL_MAX, Math.min(CASUAL_MAX, c.d + (won ? CASUAL_STEP : -CASUAL_STEP))), l: won ? 0 : Math.min(99, c.l + 1), at: now };
  const ids = Object.keys(book); if (ids.length > 3000) for (const k of ids.sort((a, b) => book[a].at - book[b].at).slice(0, ids.length - 2500)) delete book[k];
  return book[id];
}
export function placementFits(a, b) {   // 兩隊能不能同場（都不是定級的隊：永遠可以，照原本規則）
  const x = a.players.every(isNew), y = b.players.every(isNew);
  if (x && y) return Math.abs(newLead(a) - newLead(b)) <= 2;
  if (!x && !y) return true;
  const [n, o] = x ? [a, b] : [b, a];
  return avg(o.players) <= PLACE_CAPS[Math.max(0, Math.min(PLACE_CAPS.length - 1, Math.floor(newLead(n))))];
}
export const BOT_SPREAD = 150;
export const MATE_MIN_LV = 2;   // 12-19 使用者「隊友最低球友」：真人的電腦隊友至少球友（2 級）
export function botSeats(target, boost, ladder) {
  const me = Math.round(target), floor = boost ? Math.max(me, aiRatingFor(MATE_MIN_LV)) : 0, base = boost ? Math.max(floor, aiRatingFor(mateLevelFor(target))) : me, mean = ladder.reduce((s, v) => s + v, 0) / Math.max(1, ladder.length);
  return ladder.map(v => {
    const rating = Math.max(floor, Math.round(base + Math.max(-BOT_SPREAD, Math.min(BOT_SPREAD, v - mean))));   // 12-19 真人的電腦隊友最低球友（散開 ±150 也不會掉到新手）
    return { rating, lv: aiLevelFor(rating), calc: boost ? me : rating };
  });
}
// 2026-12-16 使用者「真人變多了，時間拉長：盡量遇到真人，真的等不到才配 AI；盡量遇到同牌位分數接近的人」：
//   前 30 秒只找差 500 內（約同一個牌位，一階約 1000 分）、30 秒後差 1000 內；兩段都只開「全部真人」的場
//   等滿 AI_AFTER（60 秒）才一次決定：有別的真人（差 2000 內、段位最多差一階）就兩邊分、空位補 AI；一個都沒有才全 AI。不再先補電腦隊友再補電腦對手
//   以前：5／10／15 秒放寬到 1000／2000／不限，10 秒起可以真人不一樣多，15 秒就全 AI
export const AI_AFTER = 60, AI_BUTTON = 30;   // 晚上尖峰時段的數字（下面 WAIT.peak）
// 2026-12-22 使用者（競品分析轉）「可以 其他時間改25秒」＋選「晚上 8～11 點維持 60 秒」：等真人多久看時段（台灣時間 UTC+8）
//   尖峰 20:00～23:00 照上面 60 秒；其他時間 25 秒才補 AI，分數放寬、「直接用 AI 開打」、6 對 6 多真人那條照比例縮
//   用「開始排隊那一刻」的時段算，排到一半跨過 20:00／23:00 不會突然改規則
export const PEAK_HOURS = [20, 23];
export const WAIT = {
  peak: { ai: AI_AFTER, button: AI_BUTTON, narrow: 30, six: 90 },   // narrow：前幾秒只找差 500 內；six：6 對 6 有 4 個真人以上等多久
  off: { ai: 25, button: 12, narrow: 12, six: 40 },
};
export const isPeak = t => { const h = new Date(t + 8 * 3600e3).getUTCHours(); return h >= PEAK_HOURS[0] && h < PEAK_HOURS[1]; };
export const waitRule = t => isPeak(t) ? WAIT.peak : WAIT.off;
const windowFor = (s, w) => s < w.narrow ? 500 : s < w.ai ? 1000 : 2000;   // 分數範圍隨等待時間放寬
// 2026-12-16 使用者「等配對的玩家分差兩個段位的話就不要同房，補 AI」：同一場的隊伍（照隊伍平均分）段位最多差一階，不管等多久
export const tierIdx = r => { let k = 0; TIERS.forEach((t, i) => { if (r >= t.min) k = i; }); return k; };
const avg = ps => ps.reduce((n, p) => n + (Number.isFinite(p.rating) ? p.rating : 500), 0) / Math.max(1, ps.length);

// entry：{ key, mode, players: [{ player, name, rating }], since, aiNow }
export function createMatchmaker({ now = Date.now } = {}) {
  const queue = new Map();
  const waited = e => (now() - e.since) / 1000;
  const rule = e => e.rule || waitRule(e.since);
  const aiAfter = e => e.mode === '6v6' && e.players.length >= 4 ? rule(e).six : rule(e).ai;   // 真人多的隊伍可以多等一點（12-16 30→90；12-22 非尖峰 40）
  const late = e => e.aiNow || waited(e) >= aiAfter(e);   // 等夠了（或按了「直接用 AI 開打」）：可以真人不滿、空位補 AI

  function bestSplit(anchor, others) {
    const n = TEAM_SIZE[anchor.mode], full = !late(anchor);   // 還沒等夠：只要兩邊都坐滿真人的場
    const allowed = full ? 0 : anchor.mode === '6v6' ? 2 : 1;   // 4 對 4 也最多差 1 個真人
    const cands = others.slice(0, 9); let best = null;
    const all = [anchor, ...cands], clash = [];   // 12-28 定級的人不能跟太強的人同場：先記下哪兩隊不行
    for (let i = 1; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (!placementFits(all[i], all[j])) clash.push([3 ** (i - 1), 3 ** (j - 1)]);
    const total = 3 ** cands.length;
    for (let code = 0; code < total; code++) {
      let hA = anchor.players.length, hB = 0, x = code, age = 0, lo = tierIdx(avg(anchor.players)), hi = lo; const A = [anchor], B = [];
      for (const c of cands) { const k = x % 3; x = (x - k) / 3; if (k) { const t = tierIdx(avg(c.players)); lo = Math.min(lo, t); hi = Math.max(hi, t); }
        if (k === 1) { A.push(c); hA += c.players.length; age += c.since; } else if (k === 2) { B.push(c); hB += c.players.length; age += c.since; } }
      if (clash.some(([p, q]) => Math.floor(code / p) % 3 && Math.floor(code / q) % 3)) continue;
      if (!hB || hi - lo > 1 || hA > n || hB > n || Math.abs(hA - hB) > allowed || (full && hA + hB < 2 * n)) continue;
      const score = [Math.abs(hA - hB), -(hA + hB), age];
      if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && (score[1] < best.score[1] || (score[1] === best.score[1] && score[2] < best.score[2])))) best = { A, B, hA, hB, score };
    }
    return best;
  }
  function make(mode, A, B) {
    const n = TEAM_SIZE[mode], teams = [A.flatMap(e => e.players), B.flatMap(e => e.players)];
    for (const e of [...A, ...B]) queue.delete(e.key);
    return { mode, n, teams, keys: [...A, ...B].map(e => e.key), lv: aiLevelFor(avg(teams.flat())), ai: [n - teams[0].length, n - teams[1].length] };
  }

  return {
    queue,
    add(entry) { const since = entry.since ?? now(); queue.set(entry.key, { ...entry, since, rule: waitRule(since), aiNow: false }); },
    remove(key) { return queue.delete(key); },
    has: key => queue.has(key),
    aiNow(key) { const e = queue.get(key); if (!e || waited(e) < rule(e).button) return false; e.aiNow = true; return true; },
    button: key => { const e = queue.get(key); return e ? rule(e).button : waitRule(now()).button; },
    status(key) {
      const e = queue.get(key); if (!e) return null;
      const s = waited(e), b = rule(e).button;
      return { seconds: Math.floor(s), canAI: s >= b, aiAt: aiAfter(e), note: s < b ? `正在找 ${e.players.length} 人隊伍` : '正在找對手' };   // aiAt：網頁照這個秒數讓電腦隊友進場（12-22 以前寫死 60／90）
    },
    // 每秒跑一次：回傳這一輪配好的比賽
    tick() {
      const matches = [];
      for (const anchor of [...queue.values()].sort((a, b) => a.since - b.since)) {
        if (!queue.has(anchor.key)) continue;
        const s = waited(anchor), win = windowFor(s, rule(anchor)), n = TEAM_SIZE[anchor.mode], r = avg(anchor.players);
        const others = [...queue.values()].filter(e => e !== anchor && e.mode === anchor.mode && Math.abs(avg(e.players) - r) <= win && Math.abs(tierIdx(avg(e.players)) - tierIdx(r)) <= 1 && placementFits(anchor, e)).sort((a, b) => a.since - b.since);
        const split = bestSplit(anchor, others);
        if (split) { matches.push(make(anchor.mode, split.A, split.B)); continue; }   // 等夠之前 bestSplit 只會給全真人的場
        if (late(anchor)) matches.push(make(anchor.mode, [anchor], []));   // 真的沒有別的真人才全 AI
      }
      return matches;
    },
  };
}

// 接大廳：mm-start／mm-cancel／mm-ai-now；每秒送 mm-status；配到送 mm-found
// openRoom(match) 由 server.mjs 提供：開隱藏房間、記下這場的座位，回傳 { code }
export function createRanked({ send, sockets, parties, openRoom, now = Date.now, ratingOf = () => null, locked = () => null, closed = () => null }) {   // locked()：12-18 維修鎖（server/shared/maint.mjs），回暫停的原因
  const mm = createMatchmaker({ now });
  const live = player => sockets().filter(ws => ws.meta && ws.meta.player === player && ws.meta.name);
  const toPlayer = (player, obj) => { for (const ws of live(player)) send(ws, obj); };
  const keyOf = player => { for (const e of mm.queue.values()) if (e.players.some(p => p.player === player)) return e.key; return null; };
  const roster = new Map();   // 排隊的 key → 當時的隊員（隊伍有變動就取消）

  function cancel(key, reason) {
    const e = mm.queue.get(key); if (!e) return;
    mm.remove(key); roster.delete(key);
    for (const p of e.players) toPlayer(p.player, { k: 'mm-status', state: 'idle', ...(reason ? { reason } : {}) });
  }

  function handle(ws, m) {
    if (!m || typeof m.k !== 'string' || !m.k.startsWith('mm-')) return false;
    const p = ws.meta, fail = reason => { send(ws, { k: 'mm-error', reason }); return true; };
    if (!p || !p.player) return fail(isCasual(m.mode) ? '登入後才能配對' : '登入後才能排積分賽');
    if (m.k === 'mm-start') {
      { const why = locked(); if (why) return fail(why); }   // 12-18 維修前不開始配對
      if (!TEAM_SIZE[m.mode]) return fail('模式不正確');
      { const why = closed(m.mode); if (why) return fail(why); }   // 12-28 一般模式可以單獨關
      const party = parties.partyOf(p.player);
      if (party && party.leader !== p.player) return fail('只有隊長可以開始配對');
      if (party && party.mode !== m.mode) return fail('隊伍模式和選的模式不一樣');
      const players = party ? party.players : [p.player];
      const profiles = new Map(sockets().filter(o => o.meta && players.includes(o.meta.player)).map(o => [o.meta.player, o.meta]));
      const names = new Map([...profiles].map(([player, meta]) => [player, meta.name]));
      if (players.some(x => !names.has(x))) return fail('有隊友不在大廳，等他回來再開始');
      for (const x of players) { const k = keyOf(x); if (k) cancel(k); }
      const key = party ? 'party:' + party.id : 'solo:' + p.player;
      const rv = players.map(x => ratingOf(x, m.mode) || { rating: 500, placed: 0, tier: null });
      const rs = rv.map(r => r.rating);
      if (!isCasual(m.mode) && Math.max(...rs) - Math.min(...rs) > 2000) return fail('隊員分數差超過 2000，不能一起排積分賽（可以去自訂房間一起打）');
      mm.add({ key, mode: m.mode, players: players.map((x, i) => ({ player: x, name: names.get(x), title: profiles.get(x)?.title || '', rating: rs[i], placed: rv[i].placed || 0, wins: rv[i].wins || 0, tier: rv[i].tier || null })) });
      roster.set(key, players.slice().sort().join('|'));
      for (const x of players) toPlayer(x, { k: 'mm-status', state: 'searching', mode: m.mode, ...mm.status(key) });
      return true;
    }
    const key = keyOf(p.player);
    if (m.k === 'mm-cancel') { if (key) cancel(key, `${p.name} 取消了配對`); else send(ws, { k: 'mm-status', state: 'idle' }); return true; }
    if (m.k === 'mm-ai-now') { if (!key || !mm.aiNow(key)) return fail(`等 ${mm.button(key)} 秒後才能直接用 AI 開打`); return true; }
    return fail('不支援的配對訊息');
  }

  function tick() {
    { const why = locked(); if (why) for (const e of [...mm.queue.values()]) cancel(e.key, why); }   // 12-18 維修鎖：排隊中的人取消、看到原因（隊伍空了下面就不會配出新場）
    for (const e of [...mm.queue.values()]) { const why = closed(e.mode); if (why) cancel(e.key, why); }
    // 隊伍有變動、有人離開大廳 → 取消排隊
    for (const e of [...mm.queue.values()]) {
      const party = e.key.startsWith('party:') ? parties.partyOf(e.players[0].player) : null;
      const now2 = party ? party.players.slice().sort().join('|') : roster.get(e.key);
      if (now2 !== roster.get(e.key) || (party && 'party:' + party.id !== e.key)) { cancel(e.key, '隊伍有變動，已取消配對'); continue; }
      if (e.players.some(x => !live(x.player).length)) cancel(e.key, '有人離開大廳，已取消配對');
    }
    for (const match of mm.tick()) {
      for (const k of match.keys) roster.delete(k);
      let room;
      try { room = openRoom(match); } catch (err) { console.warn('[配對] 開房失敗', err && err.message); const reason = String(err && err.message || '').startsWith('AI 名單') ? err.message : '開房失敗，請再按一次開始配對'; for (const p of match.teams.flat()) toPlayer(p.player, { k: 'mm-status', state: 'idle', reason }); continue; }
      for (const p of match.teams.flat()) toPlayer(p.player, { k: 'mm-found', ...room.forPlayer(p.player) });
    }
    for (const e of mm.queue.values()) for (const p of e.players) toPlayer(p.player, { k: 'mm-status', state: 'searching', mode: e.mode, ...mm.status(e.key) });
  }
  const timer = setInterval(tick, 1000); if (timer.unref) timer.unref();
  return { handle, tick, stop: () => clearInterval(timer), mm };
}

// 開一場積分賽要用的座位表：每個真人一個房間用 id（網頁用它當自己在房間裡的代號），AI 位置是 null
export function planFor(match) {
  const n = match.n, ids = new Map(), names = {}, roster = [], casual = !match.cup && isCasual(match.mode);   // 一般模式：名單不帶分數、段位
  const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const picks = [];
  match.teams.forEach((team, t) => {
    const seats = shuffle(team).map(p => { const id = 'q' + crypto.randomBytes(5).toString('hex'); ids.set(p.player, id); names[id] = p.name; roster.push({ name: p.name, title: p.title || '', ...(casual ? {} : { rating: p.rating, placed: p.placed || 0, tier: p.tier || null }) }); return id; });
    while (seats.length < n) { seats.push(null); roster.push(null); }
    picks.push(...seats);
  });
  // 房間流程由排頭那隊的第一個人（通常是隊長）的網頁帶。12-19 盃賽假人：左邊那隊可能一個真人都沒有（測試員補的假人，電腦代打）
  //   → 以前讀 teams[0][0] 直接當掉、房間開不起來、玩家卡在「帶你進場中」；改成找第一個有真人的隊
  const host = ids.get(match.teams.find(tm => tm.length)?.[0]?.player);
  return { count: n, lv: match.lv, ...(casual ? { casual: 1 } : {}), ...RANKED_RULES, picks, names, roster, host, ids };
}

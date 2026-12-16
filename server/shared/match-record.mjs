// 12-05 資安：伺服器裁判的比賽打完，由伺服器替每位真人玩家記戰績（經驗、金幣、勝敗）——玩家網頁不能再自己回報。
// 算法照網頁 src/gym/game/11-volley-control.js 的 vmGotResult（只有玩家電腦才知道的 p、clean、lk 不在這裡，網頁另外用 record_match_extra 補）。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// d：伺服器送出的結算（vm / e:'result'）；roomId：玩家在房間裡的 id。回傳 record_match_for 要的參數，不該記就回 null
// ctx（12-09 七天任務）：{ fun: 房間的娛樂模式, ai: AI 的 id 清單 }——記進 perf.fun（娛樂模式）、perf.vh（對面隊伍有真人）
export function recordFor(d, roomId, ctx = null) {
  if (!d || typeof d.id !== 'string' || !Array.isArray(d.team)) return null;
  const team = d.team.findIndex((t) => Array.isArray(t) && t.includes(roomId)); if (team < 0) return null;   // 觀眾不記
  const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;
  if (!Array.isArray(A) || A.length !== 2 || !A.every(Number.isFinite) || A.some((v) => v < 0) || A[0] + A[1] <= 0) return null;
  const won = A[team] > A[1 - team], sets = multi ? Math.max(1, d.sets[0] + d.sets[1]) : 1;
  const hp = (d.perf && d.perf[roomId]) || {}, my = (d.rate && d.rate[roomId]) || null, mvp = d.mvp === roomId;
  const perf = { rt: my ? clamp(my.rt | 0, 0, 100) : undefined, mvp, k: hp.k | 0, kc: hp.kc | 0, b: hp.b | 0, a: hp.a | 0, e: hp.e | 0, kl: hp.kl | 0, ks: hp.ks | 0, fs: hp.fs | 0, md: hp.md | 0, qk: hp.qk | 0, ss: hp.ss | 0, as: hp.as | 0, wall: !!hp.wall, cb: Array.isArray(d.cb) ? d.cb[team] | 0 : 0 };
  if (perf.rt === undefined) delete perf.rt;
  // 12-16 排行榜「本週紀錄」：這場最快扣球（km/h）、最高打點（公分），伺服器算的才記（supabase/051 從 match_records 取本週最大值）
  const km = Math.round(+hp.km || 0), hh = Math.round(+hp.hh || 0); if (km > 0 && km <= 200) perf.km = km; if (hh >= 150 && hh <= 450) perf.hh = hh;
  // 12-10 個人檔案「對戰紀錄」要顯示：sc＝[我方, 對方]（一局制是比分、多局是贏幾局）、n＝一隊幾個人（2＝2 對 2）
  perf.sc = [A[team] | 0, A[1 - team] | 0]; const n = Array.isArray(d.team[team]) ? d.team[team].length : 0; if (n >= 1 && n <= 6) perf.n = n;
  if (ctx && ['dark', 'cloth', 'items'].includes(ctx.fun)) perf.fun = ctx.fun;
  if (ctx && Array.isArray(ctx.ai)) { const opp = d.team[1 - team]; if (Array.isArray(opp) && opp.some((id) => typeof id === 'string' && id !== roomId && !ctx.ai.includes(id))) perf.vh = true; }
  if (d.six && d.team.every((ids) => ids.length === 6) && ['OH', 'S', 'MB', 'OPP'].includes(d.roles?.[roomId])) perf.role = d.roles[roomId];
  return { p_match: d.id, p_level: [3, 4, 5].includes(d.lv) ? d.lv : 3, p_human: !!d.human, p_won: won, p_sets: sets, p_points: [15, 20, 25].includes(d.pts) ? d.pts : 25, p_seconds: clamp(d.sec | 0, 60, 4 * 3600), p_perf: perf };
}

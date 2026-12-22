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

// ---- 12-22 詳細對戰紀錄（supabase/072）：一場存一份全場計分板＋每一分怎麼得分（站位版），網頁 js/match-board.js 解開 ----
// 使用者 12-22「站位版」「有辦法直接優化流量嗎」：逐分紀錄壓成位元組再轉 base64，一分約 2v2 15 個位元組、6v6 32 個位元組。
// 每一分：b0＝得分隊(bit0)｜動作代碼(bit1～4)｜有擊球點(bit5)｜有落點(bit6)；b1＝得分的人序號+1(低 4 位)｜犯規的人序號+1(高 4 位；攔網得分時是被攔的攻擊手)；
//         b2＝說明文字在 wt 裡的序號（255＝沒有）；b3＝第幾局；接著擊球點 x,z、落點 x,z（有才放）、每個球員站位 x,z（照 pp 順序）。
// 座標：球場本地公尺（x 沿長邊、網在 0；z 沿短邊），每 0.2 公尺一格、128＝0，255＝沒有。比分不存，網頁照每分得分隊從 0:0 推回來。
export const PL_KIND = ['', 'spike', 'tip', 'block', 'stuff', 'serve', 'set', 'bump', 'through', 'overhead', 'hit'];   // 其他動作＝11
const q = (v) => (Number.isFinite(+v) ? clamp(Math.round(+v / 0.2) + 128, 0, 254) : 255);
const xz = (a) => (Array.isArray(a) && a.length >= 2 && Number.isFinite(+a[0]) && Number.isFinite(+a[1]) ? [q(a[0]), q(a[1])] : null);
export function packPoints(log, ids) {
  if (!Array.isArray(log) || !log.length || !Array.isArray(ids) || !ids.length || ids.length > 14) return { pl: '', wt: [] };
  const idx = new Map(ids.map((id, k) => [id, k])), wt = [], wi = new Map(), out = [];
  for (const e of log.slice(0, 400)) {
    if (!e || (e.w !== 0 && e.w !== 1)) continue;
    const kk = PL_KIND.indexOf(e.kind), kind = !e.kind ? 0 : kk > 0 ? kk : 11;
    const hit = xz(e.hit), land = xz(e.land);
    const two = e.kind === 'block' && !idx.has(e.who) ? e.atk : e.who;   // 攔網得分：犯規的人那格放被攔的攻擊手（比賽核心 h.pointLog 的 atk）
    const by = idx.has(e.by) ? idx.get(e.by) + 1 : 0, who = idx.has(two) ? idx.get(two) + 1 : 0;
    let w = 255; const why = typeof e.why === 'string' ? e.why.trim().slice(0, 60) : '';
    if (why) { if (!wi.has(why) && wt.length < 250) { wi.set(why, wt.length); wt.push(why); } if (wi.has(why)) w = wi.get(why); }
    out.push(e.w | (kind << 1) | (hit ? 32 : 0) | (land ? 64 : 0), by | (who << 4), w, clamp(e.set | 0, 0, 255));
    if (hit) out.push(...hit); if (land) out.push(...land);
    for (const id of ids) { const p = xz(e.pos && e.pos[id]); out.push(...(p || [255, 255])); }
  }
  return { pl: out.length ? Buffer.from(out).toString('base64') : '', wt };
}

// d：結算（e:'result'）；ctx：{ names: VM.names, ai: AI id 清單, subbed: 代打 id 的 Set, map, fun, rk: 積分賽代碼, cup, pointLog }。回傳 match_board_save 的 data；不該存就 null
export function boardFor(d, ctx = {}) {
  if (!d || typeof d.id !== 'string' || d.id.length < 8 || !Array.isArray(d.team) || d.team.length !== 2) return null;
  const ids = [...(Array.isArray(d.team[0]) ? d.team[0] : []), ...(Array.isArray(d.team[1]) ? d.team[1] : [])].filter((x) => typeof x === 'string');
  if (!ids.length || ids.length > 14) return null;
  const ai = new Set(Array.isArray(ctx.ai) ? ctx.ai : []), names = ctx.names || {};
  const pp = ids.map((id) => {
    const hp = (d.perf && d.perf[id]) || {}, rt = d.rate && d.rate[id];
    const o = { n: String(names[id] || '球友').replace(/（電腦）$/, '').slice(0, 24), t: d.team[0].includes(id) ? 0 : 1, s: [hp.k | 0, hp.b | 0, hp.a | 0, hp.as | 0, hp.ra | 0, hp.e | 0] };
    if (ctx.subbed?.has?.(id)) o.sub = 1; else if (ai.has(id)) o.ai = 1;   // sub＝真人中途離開、電腦代打到最後
    if (rt && Number.isFinite(+rt.rt)) o.rt = clamp(rt.rt | 0, 0, 100);
    if (d.mvp === id) o.mvp = 1;
    if (typeof d.roles?.[id] === 'string') o.role = d.roles[id].slice(0, 4);
    return o;
  });
  const b = { v: 1, n: Array.isArray(d.team[0]) ? d.team[0].length : 0, six: !!d.six, bo: d.bo | 0 || 1, pts: d.pts | 0, sec: d.sec | 0, sc: Array.isArray(d.sc) ? d.sc.map((v) => v | 0) : null, pp };
  if (Array.isArray(d.sets)) b.sets = d.sets.map((v) => v | 0);
  if (Array.isArray(d.setLog) && d.setLog.length) b.sl = d.setLog.slice(0, 5).map((s) => (Array.isArray(s) ? s.slice(0, 2).map((v) => v | 0) : [0, 0]));
  if (typeof ctx.map === 'string' && /^[a-z0-9_-]{1,16}$/i.test(ctx.map)) b.map = ctx.map;
  if (['dark', 'cloth', 'items'].includes(ctx.fun)) b.fun = ctx.fun;
  if (typeof ctx.rk === 'string' && ctx.rk) b.rk = ctx.rk.slice(0, 64);
  if (ctx.cup) b.cup = 1;
  if (d.forfeit) b.ff = d.forfeit.team === 1 ? 1 : 0;
  const { pl, wt } = packPoints(ctx.pointLog, ids);
  if (pl) { b.pl = pl; b.wt = wt; }
  return b;
}

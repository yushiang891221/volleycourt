// 12-17 辦比賽（盃賽）：台北伺服器這邊。資料在 Supabase（supabase/058_cups.sql），這裡只照時間推進：
//   報到開放 → 提醒在線上、報了名還沒報到的人；開賽前 10 分鐘再提醒一次
//   報到截止（開賽前 5 分鐘）→ 報到的人照報名先後取前 12 人、照 6 對 6 積分蛇形分成兩隊（其他是候補）；報到人數不到下限就取消
//   開賽 → 伺服器自己開房（跟積分賽同一套：只有名單上的人進得去、伺服器當裁判、缺人電腦補、回來接回），把線上的人帶進場
//   打完 → 記結果（冠軍稱號＋獎盃、亞軍獎盃），不算天梯積分
// 伺服器重開也接得下去：狀態都在 Supabase，開賽中的盃賽房間不在記憶裡就重開一間（重開本來就只在沒人比賽時做）
export const CLOSE_MIN = 5, REMIND_MIN = 10, MAX_PLAY = 12;

// 蛇形分隊：分數高到低 A B B A A B B A…，兩隊實力最接近
export function snakeTeams(list) {
  const s = list.slice().sort((a, b) => (b.rating ?? 500) - (a.rating ?? 500)), T = [[], []];
  s.forEach((p, i) => T[[0, 1, 1, 0][i % 4]].push(p));
  return T;
}

// 報到截止時：報到的人照報名先後取前 12 個上場，其他是候補
export function pickPlayers(entries) {
  const ok = entries.filter(e => e.checked).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return { play: ok.slice(0, MAX_PLAY), bench: ok.slice(MAX_PLAY) };
}

// deps：rpc(函式, 參數) → 結果、ratingsOf(帳號[], '6v6') → Map、openRoom(cup, teams) → { code, forPlayer }、
//   push(帳號, 訊息) 送給在線上的那個人、hasRoom(房號) 這台伺服器還有沒有那間、now()、log
export function createCups(deps) {
  const now = deps.now || (() => Date.now()), log = deps.log || ((...a) => console.log('[盃賽]', ...a));
  const done = new Set(), live = new Map(), retry = new Map();   // retry：記結果失敗的（盃賽編號 → 參數），下次讀盃賽時再記   // done：已經提醒過的（盃賽編號:哪一次）；live：房號 → 盃賽
  let list = [], busy = false, lastAt = 0;
  const at = c => Date.parse(c.starts_at), mins = m => m * 60e3;
  const once = (key) => { if (done.has(key)) return false; done.add(key); return true; };
  const info = c => ({ id: c.id, name: c.name, starts_at: c.starts_at });
  const pushAll = (users, msg) => { for (const u of users) deps.push(u, msg); };

  async function step(c) {
    const t = now(), start = at(c), entries = c.entries || [];
    if (c.status === 'open') {
      const notYet = entries.filter(e => !e.checked).map(e => e.u);
      if (t >= start - mins(c.checkin_min) && t < start - mins(CLOSE_MIN) && once(c.id + ':open')) pushAll(notYet, { k: 'cup', e: 'checkin', cup: info(c) });
      if (t >= start - mins(REMIND_MIN) && t < start - mins(CLOSE_MIN) && once(c.id + ':ten')) pushAll(notYet, { k: 'cup', e: 'checkin', cup: info(c), last: 1 });
      if (t < start - mins(CLOSE_MIN)) return;
      const { play } = pickPlayers(entries);
      if (play.length < (c.min_humans || 2)) {
        await deps.rpc('cup_cancel', { p_id: c.id, p_why: '報到人數不夠' });
        log(c.id, '取消：報到人數不夠', play.length);
        pushAll(entries.map(e => e.u), { k: 'cup', e: 'update', cup: info(c) });
        return;
      }
      const r = await deps.ratingsOf(play.map(e => e.u), '6v6');
      const T = snakeTeams(play.map(e => ({ ...e, rating: r.get(e.u)?.rating ?? 500 })));
      const ok = await deps.rpc('cup_set_teams', { p_id: c.id, p_a: T[0].map(e => e.u), p_b: T[1].map(e => e.u) });
      log(c.id, '分隊', JSON.stringify({ ok, a: T[0].map(e => e.name), b: T[1].map(e => e.name) }));
      pushAll(entries.map(e => e.u), { k: 'cup', e: 'update', cup: info(c) });
      return;
    }
    if (c.status === 'playing' && retry.has(c.id)) { await deps.rpc('cup_finish', retry.get(c.id)); retry.delete(c.id); log(c.id, '補記結果成功'); return; }
    // 開賽中的房間不在這台的記憶裡（伺服器重開）：開賽 1 小時內重開一間；超過就取消（不會打到一半又重來好幾次）
    if (c.status === 'playing' && !deps.hasRoom(c.room) && t > start + mins(60)) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '比賽中斷' }); log(c.id, '取消：比賽中斷'); return; }
    if (c.status === 'teams' || (c.status === 'playing' && !deps.hasRoom(c.room))) {
      if (t < start) return;
      const ids = c.teams || {}, byU = new Map(entries.map(e => [e.u, e]));
      const teams = ['a', 'b'].map(k => (ids[k] || []).map(u => byU.get(u)).filter(Boolean));
      if (!teams[0].length && !teams[1].length) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '沒有上場名單' }); return; }
      const r = await deps.ratingsOf(teams.flat().map(e => e.u), '6v6');
      const room = deps.openRoom(c, teams.map(tm => tm.map(e => ({ player: e.u, name: e.name, rating: r.get(e.u)?.rating ?? 500 }))));
      live.set(room.code, c);
      await deps.rpc('cup_set_playing', { p_id: c.id, p_room: room.code });
      log(c.id, c.status === 'playing' ? '比賽房間不見了（伺服器重開），重開一間' : '開賽', room.code);
      for (const e of teams.flat()) deps.push(e.u, { k: 'mm-found', ...room.forPlayer(e.u) });
    }
  }

  async function tick(force = false) {
    if (busy) return; const t = now();
    // 平常每分鐘讀一次；有盃賽快到關鍵時間（報到開放、提醒、截止、開賽）的前後就每 15 秒
    const near = list.some(c => [c.checkin_min, REMIND_MIN, CLOSE_MIN, 0].some(m => Math.abs(at(c) - mins(m) - t) < 90e3));
    if (!force && t - lastAt < (near ? 15e3 : 60e3)) return;
    busy = true; lastAt = t;
    try {
      list = await deps.rpc('cup_server_list', {}) || [];
      for (const c of list) { try { await step(c); } catch (e) { console.warn('[盃賽]', c.id, '處理失敗', e && e.message); } }
    } catch (e) { console.warn('[盃賽] 讀盃賽失敗', e && e.message); }
    finally { busy = false; }
  }

  // 比賽打完（server.mjs 的 rankedResult 遇到盃賽房間時叫）：誰贏、哪些真人有上場（進過房間的）→ 記結果；回傳給房間看的每人結果
  async function finish(code, rk, d) {
    const c = rk.cup; if (!c) return null;
    const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;
    if (!Array.isArray(A) || A.length !== 2 || A[0] === A[1]) return null;
    const win = A[0] > A[1] ? 0 : 1, n = rk.plan.count, side = id => rk.plan.picks.indexOf(id) < n ? 0 : 1;
    const played = [...(rk.came || [])].map(id => rk.byId.get(id)).filter(Boolean);
    let saved = false; const args = { p_id: c.id, p_win: win, p_result: { sets: d.sets, sc: d.sc }, p_played: played };
    try { await deps.rpc('cup_finish', args); saved = true; }
    catch (e) { retry.set(c.id, args); console.warn('[盃賽]', c.id, '記結果失敗，下次再記', e && e.message); }
    live.delete(code);
    log(c.id, '打完', JSON.stringify({ win, A, played: played.length, saved }));
    const list = {};
    for (const [id, pl] of rk.byId) if (played.includes(pl)) list[id] = { cup: 1, place: side(id) === win ? 1 : 2, name: c.name, title: side(id) === win ? c.title : '' };
    return { list, saved, cup: { id: c.id, name: c.name } };
  }

  return { tick, finish, get list() { return list; }, live };
}

// WEB-030 台北伺服器讀寫積分（Supabase 的 ranked_ratings_of／ranked_report，見 supabase/026_ranked.sql）
// 寫入要 service_role 金鑰：放在伺服器的環境變數 SUPABASE_SERVICE_ROLE_KEY（/etc/volleycourt/secrets.env），不能放網頁。
// 沒有金鑰時：查分數照常（用公開金鑰），比賽打完不寫分數（只記一行 log）。
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../js/auth-config.js';

const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export const canWrite = () => !!SERVICE;

async function rpc(fn, args, key) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`${fn} ${res.status} ${(await res.text()).slice(0, 200)}`);
  const txt = await res.text();   // 12-21 回傳 void 的函式（cup_cancel）資料庫回空的：當 null，不要「Unexpected end of JSON input」害後面的紀錄、通知沒做
  return txt ? JSON.parse(txt) : null;
}

// 回傳 Map(帳號 → { rating, games, wins, shields, floor })；查不到（例如 SQL 還沒執行）就全部當 500、0 場（037 沒執行時沒有盾牌）
export async function ratingsOf(players, mode) {
  const out = new Map(players.map(p => [p, { rating: 500, games: 0, wins: 0 }]));
  const ids = players.filter(p => /^[0-9a-f-]{36}$/i.test(p));
  if (!ids.length) return out;
  try {
    for (const r of await rpc('ranked_ratings_of', { p_players: ids, p_mode: mode }, SERVICE || SUPABASE_ANON_KEY)) out.set(r.player, { rating: r.rating, games: r.games, wins: r.wins ?? 0, shields: r.shields ?? 0, floor: r.shield_floor ?? 0 });
  } catch (e) { console.warn('[積分] 查分數失敗', e.message); out.failed = true; }   // 12-16：失敗的（暫當 500 分）server.mjs 不記進記憶
  return out;
}

// 12-17 辦比賽（supabase/058）：盃賽的讀寫都只有伺服器能做（cup_server_list、cup_set_teams、cup_finish…）
export async function cupRpc(fn, args) {
  if (!SERVICE) throw new Error('no service key');
  return rpc(fn, args, SERVICE);
}

// 中途離開：只記這場已經做到的次數與成就（supabase/027 的 record_partial_for）
export async function recordPartial(player, match, seconds, perf) {
  if (!SERVICE || !/^[0-9a-f-]{36}$/i.test(player || '')) return null;
  return rpc('record_partial_for', { p_player: player, p_match: match, p_seconds: seconds, p_perf: perf }, SERVICE);
}

// 12-05：一般比賽的戰績（supabase/035 的 record_match_for）；伺服器打完替玩家記
export async function recordMatchFor(player, args) {
  if (!SERVICE) throw new Error('no service key');
  return rpc('record_match_for', { p_player: player, ...args }, SERVICE);
}

// 12-22 詳細對戰紀錄：一場存一份全場計分板（supabase/072 的 match_board_save）；SQL 還沒貼時安靜略過（10 分鐘才記一次警告）
let boardWarnAt = 0;
export async function saveMatchBoard(match, data) {
  if (!SERVICE || !data) return false;
  try { return await rpc('match_board_save', { p_match: match, p_data: data }, SERVICE); }
  catch (e) { if (Date.now() - boardWarnAt > 600000) { boardWarnAt = Date.now(); console.warn('[對戰紀錄] 計分板存不進去', match, e.message); } return false; }
}

export async function reportMatch(match, mode, changes, data) {
  if (!SERVICE) { console.warn('[積分] 伺服器沒有 SUPABASE_SERVICE_ROLE_KEY，這場不寫分數', match); return null; }
  return rpc('ranked_report', { p_match: match, p_mode: mode, p_changes: changes.map(c => ({ player: c.player, delta: c.delta, won: c.won, ...(Number.isFinite(c.shields) ? { shields: c.shields, floor: c.floor } : {}) })), p_data: data }, SERVICE);
}

// 12-07 省資料庫流量：大廳跑馬燈改由伺服器每分鐘讀一次再推給大廳所有人（以前每個玩家每分鐘各查一次 lobby_feed）
//   lobby_feed() 要登入者才能叫，伺服器用 service_role 直接讀表（跟 lobby_feed() 回傳一樣的格式）；沒有金鑰就回 null，網頁照舊自己查
export async function lobbyFeed(limit = 30) {
  if (!SERVICE) return null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/lobby_feed?select=id,kind,data,created_at&order=id.desc&limit=${limit}`, {
    signal: AbortSignal.timeout(8000), headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE },
  });
  if (!res.ok) throw new Error(`lobby_feed ${res.status}`);
  return (await res.json()).map(f => ({ id: f.id, kind: f.kind, data: f.data, at: f.created_at }));
}

// 12-16 積分賽打完點讚（supabase/048）：記一個讚，回傳收到的人現在的總讚數；查好幾個帳號的讚數（大廳名條）
const UUID = /^[0-9a-f-]{36}$/i;
export async function giveLike(match, giver, receiver) {
  if (!SERVICE || !UUID.test(giver || '') || !UUID.test(receiver || '')) return null;
  return rpc('like_give', { p_match: match, p_giver: giver, p_receiver: receiver }, SERVICE);
}
// 12-22 使用者「讚是每個模式都可以按但是 一天只能對一個人按一次」「對同一個人只能按一次」：資料庫 like_give_day（帳號經濟做）判斷今天讚過沒
//   回 { ok, likes }：ok=false＝今天已經讚過這個人；null＝失敗（伺服器就不回網頁，網頁 6 秒後叫他再按）
//   資料庫還沒建 like_give_day 時退回舊的 like_give（同一場同一人一次），台北先換也不會壞；5 秒沒回當失敗
let likeDayMissing = 0;
export async function giveLikeDay(match, giver, receiver) {
  if (!SERVICE || !UUID.test(giver || '') || !UUID.test(receiver || '') || giver === receiver) return null;
  const call = async () => {
    if (Date.now() - likeDayMissing > 10 * 60e3) {
      try {
        const rows = await rpc('like_give_day', { p_match: match, p_giver: giver, p_receiver: receiver }, SERVICE), r = Array.isArray(rows) ? rows[0] : rows;
        return r && typeof r.ok === 'boolean' ? { ok: r.ok, likes: Number(r.likes) } : null;
      } catch (e) { if (!/PGRST202|like_give_day 404|Could not find the function/.test(e.message)) throw e; likeDayMissing = Date.now(); }   // 函式還沒建：10 分鐘內都用舊的
    }
    const n = await giveLike(match, giver, receiver);
    return Number.isFinite(n) ? { ok: true, likes: n } : null;
  };
  return Promise.race([call(), new Promise(res => { const t = setTimeout(() => res(null), 5000); t.unref?.(); })]);
}
// 12-28 省資料庫（supabase/095）：進大廳要的兩種積分＋讚數一次讀回來。null＝還沒貼 095（10 分鐘內不再試），照舊分開讀；
//   讀不到（斷線、太慢）→ failed，分數先當 500，跟 ratingsOf 一樣不能記進記憶
let cardMissing = 0;
export async function playerCard(player) {
  if (!SERVICE || !UUID.test(player || '') || Date.now() - cardMissing < 10 * 60e3) return null;
  const view = r => ({ rating: r?.rating ?? 500, games: r?.games ?? 0, wins: r?.wins ?? 0, shields: r?.shields ?? 0, floor: r?.shield_floor ?? 0 });
  try {
    const c = await rpc('player_card', { p_player: player }, SERVICE);
    if (!c || !c['2v2'] || !c['6v6']) return null;
    return { ratings: { '2v2': view(c['2v2']), '6v6': view(c['6v6']) }, likes: c.likes | 0 };
  } catch (e) {
    if (/PGRST202|Could not find the function/.test(e.message)) { cardMissing = Date.now(); return null; }
    console.warn('[積分] 查分數失敗', e.message); return { failed: true, ratings: { '2v2': { rating: 500, games: 0, wins: 0 }, '6v6': { rating: 500, games: 0, wins: 0 } } };
  }
}
export async function likesOf(players) {
  const out = new Map(), ids = players.filter(p => UUID.test(p || ''));
  if (!SERVICE || !ids.length) return out;
  for (const r of await rpc('likes_of', { p_players: ids }, SERVICE)) out.set(r.player, r.likes | 0);
  for (const p of ids) if (!out.has(p)) out.set(p, 0);
  return out;
}

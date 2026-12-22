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

// 回傳 Map(帳號 → { rating, games, shields, floor })；查不到（例如 SQL 還沒執行）就全部當 500、0 場（037 沒執行時沒有盾牌）
export async function ratingsOf(players, mode) {
  const out = new Map(players.map(p => [p, { rating: 500, games: 0 }]));
  const ids = players.filter(p => /^[0-9a-f-]{36}$/i.test(p));
  if (!ids.length) return out;
  try {
    for (const r of await rpc('ranked_ratings_of', { p_players: ids, p_mode: mode }, SERVICE || SUPABASE_ANON_KEY)) out.set(r.player, { rating: r.rating, games: r.games, shields: r.shields ?? 0, floor: r.shield_floor ?? 0 });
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
export async function likesOf(players) {
  const out = new Map(), ids = players.filter(p => UUID.test(p || ''));
  if (!SERVICE || !ids.length) return out;
  for (const r of await rpc('likes_of', { p_players: ids }, SERVICE)) out.set(r.player, r.likes | 0);
  for (const p of ids) if (!out.has(p)) out.set(p, 0);
  return out;
}

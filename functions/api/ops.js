// 12-10 手機監控頁（ops.html）的資料：台北伺服器人數、今天比賽、錯誤紀錄、正式站版本、最近部署。
// 只給 Cloudflare Access 登入過的人（Access 只允許使用者自己的信箱）：沒有有效的 Access 憑證一律 403，
// 所以 Access 還沒設定好之前，這支什麼都不會給。只讀不寫。
// 可選的環境變數（在 Cloudflare Pages 設定）：OPS_AUD（Access 應用程式的 AUD，多一層檢查）、
//   CF_API_TOKEN＋CF_ACCOUNT_ID（唯讀 Pages 權限，顯示正式站／測試站最近部署；沒設就不顯示）。
import { SUPABASE_URL } from '../../js/auth-config.js';

const TEAM = 'https://volleycourt-static-pages.cloudflareaccess.com';
const TAIPEI = 'https://130-94-37-34.sslip.io/status';
let certs = null, certsAt = 0;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));

function tokenOf(request) {
  const cookie = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return request.headers.get('Cf-Access-Jwt-Assertion') || (cookie && cookie[1]) || '';
}
async function accessOk(request, env) {
  const token = tokenOf(request);
  if (!token) return false;
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return false;
  try {
    const head = part(h), body = part(p);
    if (head.alg !== 'RS256' || body.iss !== TEAM || !(body.exp * 1000 > Date.now())) return false;
    if (env.OPS_AUD && ![].concat(body.aud).includes(env.OPS_AUD)) return false;
    if (!certs || Date.now() - certsAt > 3600e3) {
      certs = (await (await fetch(`${TEAM}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) })).json()).keys || [];
      certsAt = Date.now();
    }
    const jwk = certs.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(`${h}.${p}`));
  } catch { return false; }
}

const safe = (p) => p.catch((e) => ({ error: String(e && e.message || e).slice(0, 120) }));

async function taipei() {
  const t0 = Date.now();
  const r = await fetch(TAIPEI, { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 0 } });
  const d = await r.json();
  return { ok: !!d.ok, players: d.players ?? null, rooms: d.rooms ?? null, ms: Date.now() - t0 };
}

async function prodVer(origin) {
  const r = await fetch(`${origin}/js/err-report.js`, { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 0 } });
  const m = (await r.text()).match(/let VER = '([^']*)'/);
  return { ver: m ? m[1] : null };
}

function sb(env) {
  const k = env.SUPABASE_SERVICE_ROLE_KEY;
  return { apikey: k, Authorization: `Bearer ${k}` };
}
async function count(env, table, filter) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&limit=1&${filter}`, {
    headers: { ...sb(env), Prefer: 'count=exact', Range: '0-0' }, signal: AbortSignal.timeout(6000)
  });
  if (!r.ok && r.status !== 206) throw new Error(`${table} ${r.status}`);
  const n = (r.headers.get('content-range') || '').split('/')[1];
  return n && n !== '*' ? +n : null;
}

async function today(env) {
  // 台灣時間今天 00:00
  const now = Date.now(), tw = new Date(now + 8 * 3600e3);
  const start = new Date(Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth(), tw.getUTCDate()) - 8 * 3600e3).toISOString();
  const day = new Date(now - 24 * 3600e3).toISOString();
  const [ranked, records, active, fresh] = await Promise.all([
    safe(count(env, 'ranked_matches', `created_at=gte.${start}`)),
    safe(count(env, 'match_records', `created_at=gte.${start}`)),
    safe(count(env, 'profiles', `last_seen_at=gte.${day}`)),
    safe(count(env, 'profiles', `created_at=gte.${start}`))
  ]);
  return { ranked, records, active24h: active, newToday: fresh };
}

async function errors(env) {
  const p = new URLSearchParams({ select: 'fp,src,kind,msg,last_at,hits,users,status,last_ver', order: 'last_at.desc', limit: '12', status: 'neq.ignored' });
  const [list, fresh] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/error_groups?${p}`, { headers: sb(env), signal: AbortSignal.timeout(6000) }).then((r) => r.ok ? r.json() : Promise.reject(new Error(`error_groups ${r.status}`))),
    safe(count(env, 'error_groups', 'status=eq.new'))
  ]);
  return { fresh, list: list.map((g) => ({ src: g.src, kind: g.kind, msg: String(g.msg || '').slice(0, 160), last: g.last_at, hits: g.hits, users: g.users, status: g.status, ver: g.last_ver })) };
}

// 12-10 使用者「想要在手機上看遊玩玩家有誰」：登入的人在大廳、練習、比賽時每 60 秒 online_ping（supabase/037）
//   → player_progress.online_at 在 210 秒內＝現在在線（12-22 心跳改每 3 分鐘，supabase/073）；暱稱另外從 profiles 查（兩張表沒有直接關聯，分兩次查）
// 12-12 使用者「線上人數跟線上玩家人數不一致」：報到紀錄只有「畫面開著」的人，台北算的是「連著」的人 → 兩邊合成一份名單，人數就是名單的長度。
//   on＝台北給的 [{ id, status }]（台北還沒更新時是 null，只看報到紀錄）
async function online(env, on) {
  const now = Date.now(), sel = 'user_id,online_at,online_seconds,exp';
  const read = async (q) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/player_progress?${new URLSearchParams({ select: sel, ...q })}`, { headers: sb(env), signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`player_progress ${r.status}`);
    return r.json();
  };
  const status = new Map((on || []).filter((x) => /^[0-9a-f-]{36}$/i.test(x.id)).map((x) => [x.id, x.status]));
  const rows = await read({ online_at: `gte.${new Date(now - 210e3).toISOString()}`, order: 'online_at.desc', limit: '400' });
  const got = new Set(rows.map((x) => x.user_id)), more = [...status.keys()].filter((id) => !got.has(id)), extra = [];
  for (let i = 0; i < more.length; i += 100) extra.push(...await read({ user_id: `in.(${more.slice(i, i + 100).join(',')})` }));
  for (const x of extra) { got.add(x.user_id); rows.push({ ...x, away: true }); }
  for (const id of more) if (!got.has(id)) rows.push({ user_id: id, away: true });   // 連著但還沒有進度資料的新帳號
  const names = new Map();
  for (let i = 0; i < rows.length; i += 100) {
    const ids = rows.slice(i, i + 100).map((x) => x.user_id).join(',');
    const q = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id,nickname&id=in.(${ids})`, { headers: sb(env), signal: AbortSignal.timeout(6000) });
    if (q.ok) for (const x of await q.json()) names.set(x.id, x.nickname);
  }
  const list = rows.map((x) => ({ name: names.get(x.user_id) || '（還沒取名）', lv: Math.floor((x.exp || 0) / 500) + 1, hours: Math.round((x.online_seconds || 0) / 360) / 10, st: (status.get(x.user_id) || '') + (x.away ? '・切到背景' : '') }))
    .sort((a, b) => b.lv - a.lv || a.name.localeCompare(b.name, 'zh-Hant'));
  return { count: list.length, list, full: !!on };
}

// 12-10 使用者「也要可以看到大廳留言」：台北伺服器 /ops（誰在做什麼、房間、大廳留言），用服務金鑰的雜湊當通關碼
// 12-12 兩邊金鑰不同一直 403 → 一起帶監控頁的登入憑證，台北自己驗簽章
async function taipeiOps(env, token) {
  const raw = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ops:' + env.SUPABASE_SERVICE_ROLE_KEY)));
  const key = [...raw].map((b) => b.toString(16).padStart(2, '0')).join('');
  const r = await fetch(TAIPEI.replace(/\/status$/, '/ops'), { headers: { 'X-Ops-Key': key, 'X-Ops-Jwt': token }, signal: AbortSignal.timeout(5000), cf: { cacheTtl: 0 } });
  if (r.status === 403 || r.status === 404) return { error: '台北伺服器還沒更新（沒人比賽時會自動換）' };
  if (!r.ok) throw new Error(`台北 ${r.status}`);
  const d = await r.json();
  return { players: d.players || [], rooms: d.rooms || [], matches: d.matches ?? null, on: Array.isArray(d.on) ? d.on : null, chats: (d.chats || []).slice(-50).reverse() };
}

// 12-11 使用者「想知道留住多少玩家、多少玩一次就不玩、手機跟電腦留下來的比例」：資料庫裡算好（supabase/045 ops_retention）
//   只回一小包；監控頁每 10 分鐘才讀一次（?stats=1），不跟每 60 秒的一起讀
async function retention(env) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ops_retention`, { method: 'POST', headers: { ...sb(env), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return { error: '還沒執行 045 SQL' };
  if (!r.ok) throw new Error(`留存統計 ${r.status}`);
  return r.json();
}

// 12-24 每日任務（supabase/084 ops_daily_stats）：每天幾人領了、幾人三個都領完、發出多少金幣，只有合計
async function dailyStats(env) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ops_daily_stats`, { method: 'POST', headers: { ...sb(env), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return { error: '還沒執行 084 SQL' };
  if (!r.ok) throw new Error(`每日任務統計 ${r.status}`);
  return { days: await r.json() };
}

// 金幣商店（supabase/087 ops_shop_stats）：每天幾人買、賣幾件、花掉多少金幣，每件賣幾個，只有合計
async function shopStats(env) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/ops_shop_stats`, { method: 'POST', headers: { ...sb(env), 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return { error: '還沒執行 087 SQL' };
  if (!r.ok) throw new Error(`商店統計 ${r.status}`);
  return r.json();
}

async function deploys(env) {
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return { off: true };
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/pages/projects/volleycourt-static/deployments?per_page=12`, {
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` }, signal: AbortSignal.timeout(6000)
  });
  const d = await r.json();
  if (!d.success) throw new Error('Cloudflare API');
  return { list: d.result.map((x) => ({ id: x.short_id, env: x.environment, branch: x.deployment_trigger?.metadata?.branch, commit: (x.deployment_trigger?.metadata?.commit_hash || '').slice(0, 7), msg: String(x.deployment_trigger?.metadata?.commit_message || '').slice(0, 80), at: x.created_on })) };
}

// 12-17 辦比賽（supabase/058）：監控頁「比賽」卡片——列最近 10 場、開比賽、取消比賽。只有 Access 登入的使用者；用 service_role 呼叫
//   開好之後台北伺服器每分鐘讀一次，時間到自己提醒報到、分隊、開房（server/shared/cup.mjs）
async function cupRpc(env, fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...sb(env), 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  if (r.status === 404) throw new Error('還沒執行 058 SQL');
  const t = await r.text();
  if (!r.ok) throw new Error(/bad start/.test(t) ? '開賽時間要在現在之後' : /cup locked/.test(t) ? '已經抽籤，不能改' : /check/.test(t) ? '填的數字超出範圍' : `比賽 ${r.status}`);
  return t ? JSON.parse(t) : null;
}

export async function onRequestGet({ request, env }) {
  if (!(await accessOk(request, env))) return json({ error: 'forbidden' }, 403);
  const url = new URL(request.url), origin = url.origin;
  const hasKey = !!env.SUPABASE_SERVICE_ROLE_KEY;
  const noKey = { error: '沒有 Supabase 金鑰' };
  if (url.searchParams.get('cups') === '1') return json({ cups: hasKey ? await safe(cupRpc(env, 'cup_admin_list', {})) : noKey });
  if (url.searchParams.get('stats') === '1') {
    const [keep, daily, shop] = hasKey ? await Promise.all([safe(retention(env)), safe(dailyStats(env)), safe(shopStats(env))]) : [noKey, noKey, noKey];
    return json({ at: new Date().toISOString(), retention: keep, daily, shop });
  }
  const lobbyP = hasKey ? safe(taipeiOps(env, tokenOf(request))) : Promise.resolve(noKey);
  const [tp, prod, day, err, dep, on, lobby] = await Promise.all([
    safe(taipei()), safe(prodVer(origin)),
    hasKey ? safe(today(env)) : noKey,
    hasKey ? safe(errors(env)) : noKey,
    safe(deploys(env)),
    hasKey ? safe(lobbyP.then((l) => online(env, l.on || null))) : noKey,
    lobbyP
  ]);
  if (lobby.on) delete lobby.on;   // 帳號編號不往外送
  return json({ at: new Date().toISOString(), taipei: tp, prod, today: day, errors: err, deploys: dep, online: on, lobby });
}

// 12-15 使用者「可以讓手機監控也可以回訊息嗎」：監控頁大廳留言下面的輸入框 → POST /api/ops { text }
//   一樣只給 Access 登入的人；另外要帶 X-Ops-Req 標頭＋JSON，別的網站沒辦法借登入狀態偷送（會被瀏覽器擋在跨網域預檢）。
//   轉給台北 /ops/chat，用管理員自己的遊戲暱稱發到大廳；開頭「/公告 」就是全模式公告
export async function onRequestPost({ request, env }) {
  if (request.headers.get('X-Ops-Req') !== '1' || !(request.headers.get('Content-Type') || '').includes('application/json')) return json({ error: 'bad request' }, 400);
  if (!(await accessOk(request, env))) return json({ error: 'forbidden' }, 403);
  let text = '', body = {};
  try { body = await request.json() || {}; text = String(body.text || '').trim(); } catch { return json({ error: '格式不對' }, 400); }
  if (body.cup || body.cupCancel) {   // 12-17 開比賽／取消比賽
    if (!env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: '沒有 Supabase 金鑰' }, 500);
    try {
      if (body.cupCancel) { await cupRpc(env, 'cup_cancel', { p_id: Number(body.cupCancel) | 0, p_why: String(body.why || '主辦取消').slice(0, 40) }); return json({ ok: true }); }
      const c = body.cup, name = String(c.name || '').trim(), title = String(c.title || '').trim();
      if (!name || [...name].length > 20) return json({ error: '比賽名稱 1～20 字' }, 400);
      if ([...title].length > 12) return json({ error: '冠軍稱號最多 12 字' }, 400);
      const id = await cupRpc(env, 'cup_save', { p: { name, title, starts_at: c.starts_at, checkin_min: c.checkin_min, score_to: c.score_to, best_of: c.best_of, min_lv: c.min_lv, max_teams: c.max_teams, min_humans: c.min_humans } });
      return json({ ok: true, id });
    } catch (e) { return json({ error: e.message || '比賽存不進去' }, 400); }
  }
  if (!text || [...text].length > 200) return json({ error: '留言需為 1～200 字' }, 400);
  const headers = { 'Content-Type': 'application/json', 'X-Ops-Jwt': tokenOf(request) };
  if (env.SUPABASE_SERVICE_ROLE_KEY) {
    const raw = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ops:' + env.SUPABASE_SERVICE_ROLE_KEY)));
    headers['X-Ops-Key'] = [...raw].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  try {
    const r = await fetch(TAIPEI.replace(/\/status$/, '/ops/chat'), { method: 'POST', headers, body: JSON.stringify({ text }), signal: AbortSignal.timeout(6000) });
    if (r.status === 404) return json({ error: '台北伺服器還沒更新，暫時不能回留言' }, 503);
    const d = await r.json().catch(() => ({}));
    return json(r.ok ? { ok: true, notice: !!d.notice } : { error: d.error || `台北 ${r.status}` }, r.ok ? 200 : r.status);
  } catch (e) { return json({ error: '連不上台北伺服器' }, 502); }
}

// 12-27 匿名建議的公開議題（使用者「像是公投議題的感覺」「覆議不用理由吧」）：資料庫在 supabase/092，畫面在 js/issues.js
//   GET  /api/issues?sort=top|new&page=0      清單（訪客也能看，網站這層共用 30 秒）
//   GET  /api/issues?id=12[&before=34]        一個議題和下面的話（共用 15 秒）
//        加 &fresh=1 並帶登入憑證＝剛寫完要看到最新的，不用共用的那份
//   POST /api/issues {op, …}                  要登入：me、new、vote、say、unsay、report、flags、manage
//   還沒貼 092 → {off:true}，網頁就照舊只有「只給作者」的信箱。
import { SUPABASE_URL } from '../../js/auth-config.js';
import { verifiedPlayer } from '../../server/shared/verify-player.mjs';
import { hasBad, badSlur } from '../../js/profanity.js';
import { LIMIT, STATUS, clean } from '../../js/issue-rules.js';

const reply = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } });
const no = (error, status = 400) => { throw Object.assign(new Error(error), { status }); };
// 資料庫的錯誤 → 玩家看得懂的話
const SAY = { 'play first': '先打完一場比賽', 'too fast': '等 30 秒再送', 'too many': '今天的次數用完了', 'one a day': '一天只能提一個議題', muted: '你不能在這裡發言', 'not found': '這則已經不在了', already: '你已經異議過了', 'reason required': '請寫異議的理由', 'not maker': '只有作者可以' };
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|tw|io|gg|me|cc|ly|app|xyz|shop|top)\b/i;

async function rpc(env, fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (r.ok) return r.json();
  const e = await r.json().catch(() => ({}));
  if (e.code === 'PGRST202') throw Object.assign(new Error('off'), { off: true });
  const k = Object.keys(SAY).find((x) => (e.message || '').includes(x)); if (k) no(SAY[k]);
  throw new Error(`${fn} ${r.status} ${e.code || ''}`);
}
const whole = (v) => (Number.isSafeInteger(v) && v > 0 ? v : no('資料不對'));
function words(v, [min, max], what, lines = false) {
  const t = clean(v, lines), n = [...t].length;
  if (n < min || n > max) no(`${what}要 ${min}～${max} 字`);
  if (hasBad(t) || badSlur(t)) no('有不能用的字，換個說法');
  if (LINK.test(t)) no('不能放網址');
  return t;
}
const OPS = {
  me: (u, b) => ['issue_me', { p_user: u, p_ids: Array.isArray(b.ids) && b.ids.length <= 200 && b.ids.every((x) => Number.isSafeInteger(x) && x > 0) ? b.ids : no('資料不對') }],
  new: (u, b) => ['issue_new', { p_user: u, p_title: words(b.title, LIMIT.title, '標題'), p_body: words(b.text, LIMIT.body, '內容', true) }],
  vote: (u, b) => ['issue_vote', { p_user: u, p_id: whole(b.id), p_side: [1, -1, 0].includes(b.side) ? b.side : no('資料不對'), p_text: b.side === -1 ? words(b.text, LIMIT.say, '理由', true) : null }],
  say: (u, b) => ['issue_say', { p_user: u, p_id: whole(b.id), p_text: words(b.text, LIMIT.maker, '留言', true) }],   // 一般人 100 字由資料庫再擋一次（只有它知道誰是作者）
  unsay: (u, b) => ['issue_unsay', { p_user: u, p_post: whole(b.post) }],
  report: (u, b) => ['issue_report', { p_user: u, p_kind: b.kind === 'issue' ? 'issue' : 'post', p_ref: whole(b.ref) }],
  flags: (u) => ['issue_flags', { p_user: u }],
  manage: (u, b) => ['issue_manage', { p_user: u, p_op: ['status', 'hide', 'ok', 'mute'].includes(b.do) ? b.do : no('資料不對'), p_kind: b.kind === 'issue' ? 'issue' : 'post', p_ref: whole(b.ref), p_val: b.do === 'status' ? (Object.hasOwn(STATUS, b.val) ? b.val : no('資料不對')) : null }],
};

export async function onRequest({ request, env, waitUntil }) {
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return reply(200, { off: true });
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  try {
    if (request.method === 'GET') {
      const q = new URL(request.url).searchParams, num = (k) => (/^\d{1,15}$/.test(q.get(k) || '') ? Number(q.get(k)) : null), id = num('id');
      const [fn, args, sec] = q.has('id') ? ['issue_get', { p_id: id ?? no('資料不對'), p_before: num('before') }, 15] : ['issue_list', { p_sort: q.get('sort') === 'new' ? 'new' : 'top', p_page: Math.min(num('page') ?? 0, 50) }, 30];
      // 共用的那份用整理過的網址當鑰匙：亂加參數也不會每次都去問資料庫
      const key = new Request(`https://issues.cache/${fn}?${new URLSearchParams(Object.entries(args).map(([k, v]) => [k, String(v)]))}`), store = globalThis.caches?.default;
      const fresh = q.has('fresh') && !!(await verifiedPlayer(token).catch(() => null)), hit = !fresh && await store?.match(key).catch(() => null);
      const data = hit ? await hit.json() : await rpc(env, fn, args), send = () => (data ? reply(200, data) : reply(404, { error: SAY['not found'] })); if (hit) return send();   // 找不到的也記著，一直問同一個號碼不會每次都去問資料庫
      const put = store?.put(key, reply(200, data, `public, max-age=${sec}`)).catch(() => {}); if (put) waitUntil?.(put);
      return send();
    }
    const user = await verifiedPlayer(token); if (!user) return reply(401, { error: '請重新登入' });
    const raw = await request.text(); if (raw.length > 6000) return reply(413, { error: '太長了' });
    let b = null; try { b = JSON.parse(raw); } catch { /* 下面擋 */ }
    if (!b || typeof b !== 'object' || !Object.hasOwn(OPS, b.op)) return reply(400, { error: '資料不對' });
    return reply(200, await rpc(env, ...OPS[b.op](user, b)));
  } catch (e) {
    if (e.off) return reply(200, { off: true });
    if (e.status) return reply(e.status, { error: e.message });
    console.warn('issues failed', String(e.message).slice(0, 120));   // 不記內容和帳號
    return reply(503, { error: '連不上，請再試一次' });
  }
}

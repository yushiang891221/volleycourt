// 12-10 錯誤紀錄：玩家畫面（js/err-report.js）和台北伺服器（server/shared/err-log.mjs）出錯時送到這裡
//   POST /api/log  {ver, dev, env, who, items:[{kind, msg, stack, page, n, ctx}]}
//   存進 Supabase（supabase/043_error_log.sql 的 log_errors）；新錯誤、修好又復發、突然變多 → 寄信到 FEEDBACK_TO（每天最多 6 封）
//   台北伺服器要帶 X-Log-Key＝sha256("errlog:" + SUPABASE_SERVICE_ROLE_KEY)（不用另外設金鑰，金鑰本身也不會被送出去）
//   不存帳號、Email；who＝玩家裝置自己產生的隨機代號（只用來數幾個人遇到）
//   12-23 使用者「加上國家」：只有「比賽順暢度」多記 ctx.cc＝兩碼國家（TW、JP…，Cloudflare 判斷的），看哪一國延遲高；IP、城市都不存
import { SUPABASE_URL } from '../../js/auth-config.js';
import { sha256, fingerprint } from '../../server/shared/err-fp.mjs';

const KINDS = new Set(['js', 'promise', 'res', 'load', 'net', 'game', 'gl', 'server', 'crash']);
const OK_HOST = /(^|\.)playone\.fyi$|(^|\.)volleycourt-static\.pages\.dev$|^volleycourts\.vercel\.app$/;
const done = (status = 204) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
const CTX_MAX = 3000, PERF = '比賽順暢度';
const country = (request) => { const c = request.cf?.country || request.headers.get('cf-ipcountry') || ''; return /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : ''; };   // XX＝不明、T1＝Tor 都留空
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return done(503);
  const key = request.headers.get('x-log-key');
  const server = !!key && key === await sha256('errlog:' + env.SUPABASE_SERVICE_ROLE_KEY);
  if (key && !server) return done(401);
  const origin = request.headers.get('origin');
  if (!server && origin) { try { if (!OK_HOST.test(new URL(origin).hostname)) return done(403); } catch { return done(403); } }
  const raw = await request.text();
  if (raw.length > 40000) return done(413);
  let body; try { body = JSON.parse(raw); } catch { return done(400); }
  if (!body || !Array.isArray(body.items)) return done(400);
  const src = server ? 'server' : 'web';
  const ver = str(body.ver, 40) || '?', dev = server ? 'server' : (['phone', 'pad', 'pc'].includes(body.dev) ? body.dev : '?');
  const site = ['prod', 'test'].includes(body.env) ? body.env : '?', who = /^[A-Za-z0-9_-]{6,40}$/.test(body.who || '') ? body.who : '';
  const rows = [];
  for (const it of body.items.slice(0, 20)) {
    if (!it || !KINDS.has(it.kind) || typeof it.msg !== 'string' || !it.msg.trim()) continue;
    if (!server && (it.kind === 'server' || it.kind === 'crash')) continue;
    const msg = str(it.msg, 500), stack = str(it.stack, 2000);
    let ctx = it.ctx && typeof it.ctx === 'object' && !Array.isArray(it.ctx) ? it.ctx : null;
    if (ctx && it.kind === 'game' && msg === PERF) {   // 玩家端自己填的 cc 一律不採用；台北送來的不加（會變成主機所在地）
      const { cc: _, ...rest } = ctx, cc = server ? '' : country(request), more = { ...rest, cc };
      ctx = cc && JSON.stringify(more).length <= CTX_MAX ? more : rest;   // 加了會超過上限就不加，免得整份補充資料被清空
    }
    if (ctx && JSON.stringify(ctx).length > CTX_MAX) ctx = null;
    rows.push({ fp: await fingerprint(src, it.kind, msg, stack), src, kind: it.kind, msg, stack, ver, dev, env: site, page: str(it.page, 60), who, n: Math.min(Math.max(it.n | 0, 1), 1000), ctx });
  }
  if (!rows.length) return done();
  const sb = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' };
  let res;
  try { res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/log_errors`, { method: 'POST', headers: sb, body: JSON.stringify({ p: rows }), signal: AbortSignal.timeout(6000) }); }
  catch { return done(502); }
  if (!res.ok) return done(502);
  const mail = (await res.json().catch(() => null))?.mail;
  if (Array.isArray(mail) && mail.length && env.RESEND_API_KEY && env.FEEDBACK_FROM && env.FEEDBACK_TO) {
    const WHY = { new: '新錯誤', again: '修好又出現', spike: '一小時超過 30 次' };
    const KIND = { js: '程式錯誤', promise: '程式錯誤', res: '檔案載不到', load: '載入失敗', net: '斷線', game: '遊戲異常', gl: '畫面掉了', server: '台北伺服器', crash: '伺服器當機' };
    const first = mail[0];
    const subject = `Play One｜${first.env === 'test' ? '【測試站】' : ''}${WHY[first.why] || '錯誤'}：${String(first.msg).slice(0, 40)}${mail.length > 1 ? ` 等 ${mail.length} 個` : ''}`;
    const text = mail.map((m) => `【${WHY[m.why] || m.why}】${KIND[m.kind] || m.kind}${m.src === 'server' ? '（伺服器）' : ''}\n${m.msg}\n次數 ${m.hits}（這一小時 ${m.hour}）｜版本 ${m.ver}｜${m.dev}｜${m.env === 'test' ? '測試站' : m.env === 'prod' ? '正式站' : m.env}\n編號 ${m.fp}`).join('\n\n')
      + '\n\n詳細內容：在自己電腦打開管理平台 → 錯誤紀錄（http://127.0.0.1:5300/admin/#errors）\n這封信不包含玩家帳號或 Email。';
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `errlog/${first.fp}/${Date.now() >> 16}` },
        body: JSON.stringify({ from: env.FEEDBACK_FROM, to: [env.FEEDBACK_TO], subject, text })
      });
    } catch { /* 寄信失敗不影響記錄；管理平台一樣看得到 */ }
  }
  return done();
}

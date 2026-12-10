// 12-10 積分補分通知：寄信給 ranked_refunds 裡還沒通知過的人（補分 SQL：D:\開排球場\補分_1210斷線.sql 建的表和兩個函式）
//   POST /api/refund-notify  {dry: true} 只回人數不寄
//   只有管理員能叫：要帶 X-Admin-Key＝sha256("refund-notify:" + SUPABASE_SERVICE_ROLE_KEY)，或一次性通行碼（TOKEN_HASH 是它的雜湊）
//   只能寄下面這一封固定內容的信、只寄給補過分的人，寄過的標 notified_at，重叫不會重寄
//   信箱由資料庫函式 refund_notify_list() 直接給，不經過任何人的電腦；一次最多 100 人（Resend 批次上限）
import { SUPABASE_URL } from '../../js/auth-config.js';
import { sha256 } from '../../server/shared/err-fp.mjs';

const TOKEN_HASH = 'c2ec8afe191e3719a4032b33b6b8c4415b370a4c16f2daf1f8b9a2a701e8e1f6';
const SUBJECT = 'Play One｜你的積分已補回';
const TEXT = `你好：

12/10有幾場積分賽，隊伍最後打贏了，系統卻把你算成「中途離開」並扣了分。
這是我判定錯誤。

被扣的分數已經全部補回，那幾場也不算敗場。
之後如果斷線、但隊伍打贏，這場不加也不扣分。

造成困擾很抱歉，謝謝你來玩 Play One！

By 系統管理員`;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const svc = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!svc || !env.RESEND_API_KEY || !env.FEEDBACK_FROM) return json({ error: '沒有設定金鑰' }, 503);
  const given = request.headers.get('x-admin-key') || '';   // 12-11：Cloudflare 上的伺服器金鑰跟管理平台那把不是同一把 → 另外接受一次性通行碼（程式裡只放它的雜湊，通行碼本身只在使用者電腦上）
  if (!given || (given !== await sha256('refund-notify:' + svc) && await sha256('refund-notify-token:' + given) !== TOKEN_HASH)) return json({ error: 'no' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) { /* 沒帶內容＝真的寄 */ }
  const sb = { apikey: svc, Authorization: `Bearer ${svc}`, 'Content-Type': 'application/json' };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/refund_notify_list`, { method: 'POST', headers: sb, body: '{}', signal: AbortSignal.timeout(8000) });
  if (!r.ok) return json({ error: '讀名單失敗 ' + r.status + ' ' + (await r.text()).slice(0, 200) }, 502);
  const list = (await r.json()).filter(x => x && x.player && typeof x.email === 'string' && x.email.includes('@'));
  const batch = list.slice(0, 100);
  if (body.dry) return json({ dry: true, waiting: list.length, thisRound: batch.length });
  if (!batch.length) return json({ sent: 0, left: 0 });
  const send = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'refund-notify/' + (await sha256(batch.map(x => x.player).sort().join(','))) },
    body: JSON.stringify(batch.map(x => ({ from: env.FEEDBACK_FROM, to: [x.email], subject: SUBJECT, text: TEXT }))),
  });
  if (!send.ok) return json({ error: '寄信失敗 ' + send.status + ' ' + (await send.text()).slice(0, 300) }, 502);
  const m = await fetch(`${SUPABASE_URL}/rest/v1/rpc/refund_notify_done`, { method: 'POST', headers: sb, body: JSON.stringify({ p_players: batch.map(x => x.player) }), signal: AbortSignal.timeout(8000) });
  return json({ sent: batch.length, left: list.length - batch.length, marked: m.ok });
}

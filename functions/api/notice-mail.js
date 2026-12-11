// 12-11 13:10 台北伺服器直接重開，比賽被中斷 → 寄道歉信（使用者「直接重開，要寄信給剛剛被打斷的人」「全寄也可以」，信的內容是使用者自己寫的）
//   POST /api/notice-mail  {dry: true} 只回人數不寄
//   只有管理員能叫：X-Admin-Key＝sha256("notice-mail:" + SUPABASE_SERVICE_ROLE_KEY)，或一次性通行碼（TOKEN_HASH 是它的雜湊，通行碼本身只在使用者電腦）
//   只能寄下面這一封固定內容的信、只寄給 notice_mail_1211 名單（D:\開排球場\道歉信_1211重開.sql），寄過的標 notified_at，重叫不會重寄
//   照 refund-notify.js 的做法；信箱由資料庫函式直接給，一次最多 100 人
import { SUPABASE_URL } from '../../js/auth-config.js';
import { sha256 } from '../../server/shared/err-fp.mjs';

const TOKEN_HASH = 'a4b696294afb99c2671ee21f9b8eda7f899ceba2d677b81bb99cf2437576b6b0';
const SUBJECT = 'Play One｜剛剛的比賽被中斷，跟你說聲抱歉';
const TEXT = `哈囉大家：

感謝大家支持這款遊戲，並且這麼熱情地遊玩！
目前遊戲還在快速開發中，為了提升大家的遊玩品質，更新頻率比較頻繁，導致遊戲中斷，真的很抱歉。
之後會訂好統一的更新時間進行維護。

By 系統管理員`;

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const svc = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!svc || !env.RESEND_API_KEY || !env.FEEDBACK_FROM) return json({ error: '沒有設定金鑰' }, 503);
  const given = request.headers.get('x-admin-key') || '';   // 12-11：Cloudflare 上的伺服器金鑰跟管理平台那把不是同一把 → 另外接受一次性通行碼（程式裡只放它的雜湊，通行碼本身只在使用者電腦上）
  if (!given || (given !== await sha256('notice-mail:' + svc) && await sha256('notice-mail-token:' + given) !== TOKEN_HASH)) return json({ error: 'no' }, 401);
  let body = {}; try { body = await request.json(); } catch (e) { /* 沒帶內容＝真的寄 */ }
  const sb = { apikey: svc, Authorization: `Bearer ${svc}`, 'Content-Type': 'application/json' };
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/notice_mail_1211_list`, { method: 'POST', headers: sb, body: '{}', signal: AbortSignal.timeout(8000) });
  if (!r.ok) return json({ error: '讀名單失敗 ' + r.status + ' ' + (await r.text()).slice(0, 200) }, 502);
  const list = (await r.json()).filter(x => x && x.player && typeof x.email === 'string' && x.email.includes('@'));
  const batch = list.slice(0, 100);
  if (body.dry) return json({ dry: true, waiting: list.length, thisRound: batch.length });
  if (!batch.length) return json({ sent: 0, left: 0 });
  const send = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'notice-mail-1211/' + (await sha256(batch.map(x => x.player).sort().join(','))) },
    body: JSON.stringify(batch.map(x => ({ from: env.FEEDBACK_FROM, to: [x.email], subject: SUBJECT, text: TEXT }))),
  });
  if (!send.ok) return json({ error: '寄信失敗 ' + send.status + ' ' + (await send.text()).slice(0, 300) }, 502);
  const m = await fetch(`${SUPABASE_URL}/rest/v1/rpc/notice_mail_1211_done`, { method: 'POST', headers: sb, body: JSON.stringify({ p_players: batch.map(x => x.player) }), signal: AbortSignal.timeout(8000) });
  return json({ sent: batch.length, left: list.length - batch.length, marked: m.ok });
}

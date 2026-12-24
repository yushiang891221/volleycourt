// 匿名建議信箱（Cloudflare Pages Function 版，取代 Vercel 的 api/feedback.js）
//   POST /api/feedback  玩家送出建議：存進 Supabase（同時發 500 金幣）→ 寄信給營運者
//   GET  /api/feedback  帶 Bearer CRON_SECRET 手動補寄（沒設 CRON_SECRET 就關閉）
// 金鑰放在 Cloudflare Pages 專案設定：RESEND_API_KEY、FEEDBACK_FROM、FEEDBACK_TO、SUPABASE_SERVICE_ROLE_KEY
// Cloudflare 沒有排程：每次有人送出時，順便補寄之前寄失敗的（最舊的 10 封）。
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../js/auth-config.js';
import { verifiedPlayer } from '../../server/shared/verify-player.mjs';
import mail from '../../server/shared/feedback-mail.cjs';
import { DEVICES, MODES, SCREENS, OLD_SCREENS, STARS, MAX_TEXT, composeFeedback } from '../../js/feedback-options.js';

const reply = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export async function onRequest({ request, env }) {
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
  const auth = request.headers.get('authorization') || '';
  try {
    if (request.method === 'GET') {
      if (!env.CRON_SECRET || auth !== `Bearer ${env.CRON_SECRET}`) return reply(401, { error: 'unauthorized' });
      return reply(200, { sent: await mail.deliverFeedback({ url: SUPABASE_URL, env }) });
    }
    const token = /^Bearer (\S+)$/i.exec(auth)?.[1];
    if (!await verifiedPlayer(token)) return reply(401, { error: '請重新登入後再送出。' });
    let body = null;
    try { body = await request.json(); } catch {}
    let text = typeof body?.body === 'string' ? body.body.trim() : '';
    // 12-10 新版面板會帶評分 1～5、裝置（都必填）、模式、介面；舊版網頁（還沒重新整理）只送 body，照舊收
    if (body?.device !== undefined) {
      const list = (v, ok) => Array.isArray(v) && v.length <= ok.length && v.every(x => ok.includes(x)) ? [...new Set(v)] : null;
      const modes = list(body.modes ?? [], MODES), screens = list(body.screens ?? [], [...SCREENS, ...OLD_SCREENS]);
      if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > STARS) return reply(400, { error: '請點星星給遊戲評分。' });
      if (!DEVICES.includes(body.device) || !modes || !screens) return reply(400, { error: '請選擇遊玩裝置。' });
      if ([...text].length < 10 || [...text].length > MAX_TEXT) return reply(400, { error: `描述請填寫 10～${MAX_TEXT} 字。` });
      text = composeFeedback({ rating: body.rating, device: body.device, modes, screens, body: text });
    }
    if ([...text].length < 10 || [...text].length > 2000) return reply(400, { error: '建議內容請填寫 10～2000 字。' });
    if (!mail.configured(env)) return reply(503, { error: '匿名建議信箱尚未開通，請稍後再試。' });
    const result = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_feedback`, {
      method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_body: text }), signal: AbortSignal.timeout(8000)
    });
    if (!result.ok) return reply(503, { error: '暫時無法確認送出結果，請稍後重新開啟建議面板查詢。' });
    const data = await result.json();
    // 資料庫已經收件與發獎；寄信失敗只留待補寄，不讓玩家重領或誤以為建議遺失。
    let mailQueued = false;
    if (data.submitted) {
      try { await mail.deliverFeedback({ url: SUPABASE_URL, env }); }
      catch (error) {
        mailQueued = true;
        // 僅記錯誤階段與狀態，不記金鑰、建議內容或玩家資料。
        console.warn('feedback mail pending', JSON.stringify({ stage: error.stage || 'mail_unknown', status: error.status, code: error.code }));
      }
    }
    return reply(200, { submitted: data.submitted, alreadySubmitted: !!data.alreadySubmitted, reward: data.reward, mailQueued });
  } catch (error) {
    console.warn('feedback request failed', JSON.stringify({ stage: error.stage || 'request_unknown', status: error.status, code: error.code }));
    return reply(503, { error: '暫時無法確認送出結果，請稍後重新開啟建議面板查詢。' });
  }
}

// Cloudflare 版匿名建議（functions/api/feedback.js）：驗證、字數、未開通、收件發獎、寄信失敗留待補寄、補寄端點
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/feedback.js';
const jwt = (who) => [{ alg: 'HS256' }, { sub: who, exp: Math.floor(Date.now() / 1000) + 3000 }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.sig';   // 12-24 起格式要像真的、沒過期，才會去問 Supabase
const OKTK = 'Bearer ' + jwt('player');
const env = { RESEND_API_KEY: 'test-mail', FEEDBACK_FROM: 'Play One <test@example.com>', FEEDBACK_TO: 'owner@example.com', SUPABASE_SERVICE_ROLE_KEY: 'test-service', CRON_SECRET: 'test-cron' };
const ok = v => ({ ok: true, json: async () => v });
let awarded = 0, mails = [], mailFail = true, patched = 0, lastBody = '';
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === OKTK ? ok({ id: 'player', identities: [{ provider: 'google' }] }) : { ok: false };
  if (url.endsWith('/rpc/submit_feedback')) return lastBody = JSON.parse(init.body).p_body, ok(awarded++ ? { submitted: false, alreadySubmitted: true, reward: 0 } : { submitted: true, id: 'r3', reward: 500 });
  if (url.includes('/emails')) { mails.push(JSON.parse(init.body)); return mailFail ? { ok: false, status: 500, json: async () => ({}) } : ok({ id: 'm1' }); }
  if (url.includes('/anonymous_feedback?') && init.method === 'PATCH') { patched++; return ok(null); }
  if (url.includes('/anonymous_feedback?')) return ok(patched ? [] : [{ id: 'r3', body: '希望改善接球教學的提示方式', created_at: 'now' }]);
  throw Error('unexpected ' + url);
};
const call = async (method, auth, body, e = env) => {
  const r = await onRequest({ env: e, request: new Request('https://x/api/feedback', { method, headers: auth ? { authorization: auth } : {}, body: body === undefined ? undefined : JSON.stringify(body) }) });
  return { code: r.status, data: r.status === 405 ? null : await r.json() };
};
assert.equal((await call('PUT')).code, 405);
assert.equal((await call('GET', 'Bearer wrong')).code, 401);
assert.equal((await call('GET', 'Bearer x', undefined, { ...env, CRON_SECRET: '' })).code, 401);
assert.equal((await call('POST', '', {})).code, 401);
assert.equal((await call('POST', 'Bearer ' + jwt('nobody'), { body: '希望改善接球教學的提示方式' })).code, 401);
assert.equal((await call('POST', OKTK, { body: '短' })).code, 400);
assert.equal((await call('POST', OKTK, { body: '希望改善接球教學的提示方式' }, { ...env, RESEND_API_KEY: '' })).code, 503);
assert.equal(awarded, 0, '未開通時不收件不發獎');
const first = await call('POST', OKTK, { body: '希望改善接球教學的提示方式' });
assert.equal(first.code, 200); assert.equal(first.data.reward, 500); assert.equal(first.data.mailQueued, true); assert.equal(patched, 0);
assert.deepEqual(mails[0].to, ['owner@example.com']);
const again = await call('POST', OKTK, { body: '希望改善接球教學的提示方式' });
assert.equal(again.data.alreadySubmitted, true); assert.equal(again.data.reward, 0); assert.equal(mails.length, 1, '已送過不再寄');
// 新版面板：評分和裝置必填、模式／介面只收清單裡的，選項放在內容最上面
assert.equal((await call('POST', OKTK, { device: '手機', body: '希望改善接球教學的提示方式' })).code, 400, '沒評分');
assert.equal((await call('POST', OKTK, { rating: 6, device: '手機', body: '希望改善接球教學的提示方式' })).code, 400);
assert.equal((await call('POST', OKTK, { rating: 3, device: '平板', body: '希望改善接球教學的提示方式' })).code, 400);
assert.equal((await call('POST', OKTK, { rating: 3, device: '手機', modes: ['亂寫'], body: '希望改善接球教學的提示方式' })).code, 400);
assert.equal((await call('POST', OKTK, { rating: 3, device: '手機', screens: '大廳', body: '希望改善接球教學的提示方式' })).code, 400);
assert.equal((await call('POST', OKTK, { rating: 3, device: '手機', body: 'x'.repeat(1801) })).code, 400);
assert.equal((await call('POST', OKTK, { rating: 4, device: '手機', modes: ['積分賽 2v2', '練習模式'], screens: ['大廳'], body: '按跳的時候角色沒有跳起來' })).code, 200);
assert.equal(lastBody, '評分：★★★★☆（4）\n裝置：手機\n模式：積分賽 2v2、練習模式\n有問題的介面：大廳\n\n按跳的時候角色沒有跳起來');
await call('POST', OKTK, { rating: 5, device: '電腦', body: '按跳的時候角色沒有跳起來' });
assert.equal(lastBody, '評分：★★★★★（5）\n裝置：電腦\n\n按跳的時候角色沒有跳起來');
mailFail = false;
const cron = await call('GET', 'Bearer test-cron');
assert.equal(cron.code, 200); assert.equal(cron.data.sent, 1); assert.equal(patched, 1);
console.log('PASS feedback (Cloudflare): auth, validation, not-configured, reward once, mail queue, cron resend');

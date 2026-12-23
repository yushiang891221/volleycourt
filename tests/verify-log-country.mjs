// 12-23 使用者「加上國家」：比賽順暢度多記兩碼國家（ctx.cc），其他紀錄不加；各國延遲查詢（tools/sql/country-latency.sql）算得對
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { onRequest } from '../functions/api/log.js';
import { sha256 } from '../server/shared/err-fp.mjs';
const env = { SUPABASE_SERVICE_ROLE_KEY: 'test-service' };
let sent = null, urls = [];
globalThis.fetch = async (url, init = {}) => { urls.push(String(url)); sent = JSON.parse(init.body).p; return { ok: true, json: async () => ({ mail: [] }) }; };
const PERF = '比賽順暢度', LOG_KEY = await sha256('errlog:' + env.SUPABASE_SERVICE_ROLE_KEY);
// cf＝Cloudflare 判斷的國家（真的站上是 request.cf）；header＝同一個值的標頭
async function post(item, { cf, header, key, ip = '203.0.113.9' } = {}) {
  const headers = { 'Content-Type': 'text/plain', 'cf-connecting-ip': ip, ...(header ? { 'cf-ipcountry': header } : {}), ...(key ? { 'x-log-key': key } : { origin: 'https://playone.fyi' }) };
  const request = new Request('https://playone.fyi/api/log', { method: 'POST', headers, body: JSON.stringify({ ver: 'v1', dev: 'phone', env: 'prod', who: 'abcdef123456', items: [{ kind: 'game', msg: PERF, stack: '', page: 'gym', n: 1, ...item }] }) });
  if (cf !== undefined) Object.defineProperty(request, 'cf', { value: { country: cf, city: 'Taipei', latitude: '25.0', region: 'TPE' } });
  sent = null; const r = await onRequest({ request, env }); assert.equal(r.status, 204); return sent[0];
}
const ctx = { bad: 1, srv: 1, nl: { lat: [40, 90] } };
const tw = await post({ ctx }, { cf: 'TW' });
assert.deepEqual(tw.ctx, { ...ctx, cc: 'TW' }, '有國家：只多一個 cc，城市、經緯度都沒有');
assert.ok(!JSON.stringify(tw).includes('203.0.113.9') && !/Taipei|25\.0|TPE/.test(JSON.stringify(tw)), 'IP、城市不能送進資料庫');
assert.equal((await post({ ctx }, { header: 'JP' })).ctx.cc, 'JP', '沒有 cf 時看標頭');
for (const cf of [undefined, null, '', 'XX', 'T1', 'tw', 'TWN', 5]) assert.ok(!('cc' in (await post({ ctx }, { cf })).ctx), '不明或格式不對就留空：' + cf);
assert.equal((await post({ ctx: { ...ctx, cc: 'US' } }, { cf: 'TW' })).ctx.cc, 'TW', '玩家端亂填：用 Cloudflare 的');
assert.ok(!('cc' in (await post({ ctx: { ...ctx, cc: 'US' } })).ctx), '玩家端亂填又沒有國家：拿掉');
assert.ok(!('cc' in (await post({ ctx }, { cf: 'TW', key: LOG_KEY })).ctx), '台北送來的不加');
for (const it of [{ kind: 'js', msg: 'x is not defined' }, { kind: 'game', msg: '開局停頓' }, { kind: 'js', msg: PERF }]) assert.deepEqual((await post({ ...it, ctx: { a: 1 } }, { cf: 'TW' })).ctx, { a: 1 }, '其他種類不加：' + it.msg);
const jp = await post({ ctx }, { cf: 'JP' });
assert.equal(jp.fp, tw.fp, '不同國家還是同一種紀錄（不會多寄信）'); assert.equal(jp.msg, PERF);
const fit = (n) => { const o = { p: '' }; o.p = 'x'.repeat(n - JSON.stringify(o).length); return o; };
assert.equal((await post({ ctx: fit(2989) }, { cf: 'TW' })).ctx.cc, 'TW', '加完剛好 3000 字：加');
const full = (await post({ ctx: fit(2995) }, { cf: 'TW' })).ctx; assert.ok(full && full.p && !('cc' in full), '加了會超過上限：不加國家，補充資料留著');
assert.equal((await post({ ctx: fit(3001) }, { cf: 'TW' })).ctx, null, '本來就超過上限：照舊清空');
assert.ok(urls.every((u) => u.endsWith('/rpc/log_errors')), '沒有多送別的地方');
console.log('PASS 國家只加在比賽順暢度、只有兩碼');

// 各國延遲查詢：真的在測試資料庫跑一次
const { makeDb } = createRequire(import.meta.url)('./supabase-db.cjs'), db = await makeDb();
if (!db) console.log('SKIP 各國延遲查詢（沒有 PGlite）');
else {
  const add = async (cc, lat, ack, o = {}) => {
    const row = await post({ ctx: { bad: 1, srv: 1, nl: { lat: [lat, 999], ack: [ack, 999, 5, 0] }, ...o.ctx } }, { cf: cc });
    await db.query('select public.log_errors($1::jsonb)', [JSON.stringify([{ ...row, ...o.row }])]);
  };
  for (const [l, a] of [[10, 30], [20, 50], [30, 70]]) await add('TW', l, a);
  await add('TW', 6, 20, { ctx: { bad: 0 } });
  await add('JP', 60, 130); await add('JP', null, null); await add('XX', 200, 400);
  await add('TW', 5000, 5000, { row: { env: 'test' } }); await add('TW', 5000, 5000, { ctx: { srv: 0 } }); await add('TW', 5000, 5000, { row: { msg: '別種' } });
  const rows = (await db.query(readFileSync(new URL('../tools/sql/country-latency.sql', import.meta.url), 'utf8'))).rows.map((r) => Object.values(r).map((v) => v == null ? null : isNaN(v) ? v : +v));
  assert.deepEqual(rows, [['TW', 4, 3, 15, 27, 40, 64, 6], ['JP', 2, 2, 60, 60, 130, 130, null], ['不明', 1, 1, 200, 200, 400, 400, null]]);
  console.log('PASS 各國延遲查詢：場數、中位數、九成值；測試站、不是接台北的、別種紀錄不算');
}
process.exit(0);

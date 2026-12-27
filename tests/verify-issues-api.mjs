// 12-27 公開議題的網站接口（functions/api/issues.js）：看不用登入、寫要登入、髒話網址字數擋在前面、共用快取、還沒貼資料庫就退回信箱、錯誤說人話
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/issues.js';
import { clean } from '../js/issue-rules.js';
const jwt = (who) => [{ alg: 'HS256' }, { sub: who, exp: Math.floor(Date.now() / 1000) + 3000 }].map((o) => Buffer.from(JSON.stringify(o)).toString('base64url')).join('.') + '.sig';
const OK = 'Bearer ' + jwt('player'), env = { SUPABASE_SERVICE_ROLE_KEY: 'svc' };
let calls = [], answer = () => ({ ok: true, json: async () => ({ list: [], more: false }) });
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === OK ? { ok: true, json: async () => ({ id: 'player', identities: [{ provider: 'google' }] }) } : { ok: false };
  const fn = /\/rpc\/(\w+)$/.exec(url)?.[1]; assert(fn, url); assert.equal(init.headers.Authorization, 'Bearer svc');
  calls.push([fn, JSON.parse(init.body)]); return answer(fn);
};
const box = new Map(); globalThis.caches = { default: { match: async (k) => box.get(k.url)?.clone(), put: async (k, r) => { box.set(k.url, r); } } };
const call = async (method, path = '', body, auth = OK, e = env) => {
  const jobs = [], r = await onRequest({ env: e, waitUntil: (p) => jobs.push(p), request: new Request('https://x/api/issues' + path, { method, headers: auth ? { authorization: auth } : {}, body: body === undefined ? undefined : JSON.stringify(body) }) });
  await Promise.all(jobs); return { code: r.status, cc: r.headers.get('cache-control'), data: r.status === 405 ? null : await r.json() };
};
const post = (body, auth) => call('POST', '', body, auth), last = () => calls.at(-1);
assert.equal((await call('PUT')).code, 405);
assert.deepEqual((await call('GET', '', undefined, '', {})).data, { off: true }, '沒設金鑰＝還沒開');

// 看：不用登入；第二次用共用的那份；亂加參數也是同一份；給玩家的回覆不讓瀏覽器自己存
let r = await call('GET', '?sort=top', undefined, ''); assert.equal(r.code, 200); assert.equal(r.cc, 'no-store'); assert.deepEqual(last(), ['issue_list', { p_sort: 'top', p_page: 0 }]);
await call('GET', '?sort=top&x=1', undefined, ''); await call('GET', '?sort=亂寫&page=abc', undefined, ''); assert.equal(calls.length, 1, '同一份不再問資料庫');
await call('GET', '?sort=top&fresh=1', undefined, ''); assert.equal(calls.length, 1, '沒登入不能跳過共用的那份'); await call('GET', '?sort=top&fresh=1'); assert.equal(calls.length, 2);
await call('GET', '?sort=new&page=99999', undefined, ''); assert.deepEqual(last()[1], { p_sort: 'new', p_page: 50 });
assert.equal((await call('GET', '?id=abc', undefined, '')).code, 400);
answer = () => ({ ok: true, json: async () => null }); assert.equal((await call('GET', '?id=7', undefined, '')).code, 404); { const k = JSON.stringify(last()); answer = () => { throw new Error('不該再問'); }; assert.equal((await call('GET', '?id=7', undefined, '')).code, 404, '找不到的短時間不再問'); assert.equal(JSON.stringify(last()), k); answer = () => ({ ok: true, json: async () => null }); } assert.deepEqual(last(), ['issue_get', { p_id: 7, p_before: null }]);
answer = () => ({ ok: true, json: async () => ({ id: 7 }) }); assert.equal((await call('GET', '?id=7&before=5', undefined, '')).code, 200); assert.deepEqual(last()[1], { p_id: 7, p_before: 5 });

// 寫：要登入；帳號只看憑證，網頁自己說的不算
let n = calls.length; for (const a of ['', 'Bearer ' + jwt('nobody'), 'Bearer x']) assert.equal((await post({ op: 'vote', id: 1, side: 1 }, a)).code, 401);
for (const b of [null, {}, { op: 'constructor' }, { op: 'vote', id: '1', side: 1 }, { op: 'vote', id: 1, side: 5 }, { op: 'me', ids: ['a'] }, { op: 'manage', do: 'status', kind: 'issue', ref: 1, val: '亂寫' }, { op: 'manage', do: 'drop', ref: 1 }]) assert.equal((await post(b)).code, 400, JSON.stringify(b));
assert.equal(calls.length, n, '擋掉的不去問資料庫');
await post({ op: 'vote', id: 1, side: 1, p_user: 'other', text: '多寫的理由不收' }); assert.deepEqual(last(), ['issue_vote', { p_user: 'player', p_id: 1, p_side: 1, p_text: null }]);
await post({ op: 'vote', id: 1, side: -1, text: '  一場會\u202e變長\u200b  ' }); assert.equal(last()[1].p_text, '一場會變長');
n = calls.length;
for (const [text, m] of [['', /2～100/], ['x'.repeat(101), /2～100/], ['你去死啦', /不能用的字/], ['看這裡 https://a.b', /網址/], ['加我 abc.com', /網址/]]) { r = await post({ op: 'vote', id: 1, side: -1, text }); assert.equal(r.code, 400); assert.match(r.data.error, m, text); }
assert.match((await post({ op: 'new', title: '太短', text: '十個字以上的內容放在這裡' })).data.error, /標題要 5～20/); assert.match((await post({ op: 'new', title: '夠長的標題啦', text: '短' })).data.error, /內容要 10～300/); assert.equal(calls.length, n);
await post({ op: 'new', title: ' 發球前多\n三秒 ', text: '第一行\n\n\n\n第二行有很多很多字' }); assert.deepEqual(last(), ['issue_new', { p_user: 'player', p_title: '發球前多 三秒', p_body: '第一行\n\n第二行有很多很多字' }]);
await post({ op: 'manage', do: 'status', kind: 'issue', ref: 3, val: 'todo' }); assert.deepEqual(last(), ['issue_manage', { p_user: 'player', p_op: 'status', p_kind: 'issue', p_ref: 3, p_val: 'todo' }]);
assert.equal((await post({ op: 'say', id: 1, text: 'x'.repeat(7000) })).code, 413);
// 正常的話不能誤擋
for (const text of ['三小時打不完一場', '幹部可以先發球嗎', '2.5 秒就好', '版本 v2.21.0 之後變慢']) assert.equal((await post({ op: 'say', id: 1, text })).code, 200, text);

// 資料庫的錯誤
const err = (code, message) => () => ({ ok: false, status: 400, json: async () => ({ code, message }) });
answer = err('P0001', 'too fast'); r = await post({ op: 'say', id: 1, text: '留言留言' }); assert.deepEqual([r.code, r.data.error], [400, '等 30 秒再送']);
answer = err('PGRST202', 'Could not find the function'); assert.deepEqual((await post({ op: 'say', id: 1, text: '留言留言' })).data, { off: true }); assert.deepEqual((await call('GET', '?sort=new&page=3', undefined, '')).data, { off: true });
const warn = console.warn; console.warn = () => {}; answer = err('XX000', 'secret detail'); r = await post({ op: 'say', id: 1, text: '留言留言' }); console.warn = warn; assert.equal(r.code, 503); assert(!JSON.stringify(r.data).includes('secret'));
assert.equal(clean(null), ''); assert.equal(clean('👨‍👩‍👧 好'), '👨‍👩‍👧 好', '玩家打的表情符號照留');
console.log('PASS 公開議題（網站接口）：看不用登入、寫要登入、字數髒話網址、共用快取、還沒貼資料庫、錯誤說明');

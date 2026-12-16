// 12-17 邀請好友送「我的我的」噴漆：資料庫（supabase/055）＋網頁端（js/invite.js）
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { makeDb } = require('./supabase-db.cjs');

async function dbPart() {
  const db = await makeDb();
  if (!db) { console.log('略過資料庫：沒裝 PGlite'); return; }
  await db.exec("alter table auth.users add column if not exists created_at timestamptz not null default now()");
  const A = await db.player('邀請人'), B = await db.player('新朋友'), C = await db.player('老玩家'), D = await db.player('小帳號');
  await db.query("update auth.users set created_at = now() - interval '30 days' where id in ($1, $2)", [A, C]);
  const code = (u) => u.replace(/-/g, '').slice(0, 12);
  const call = async (u, sql, p) => (await db.as(u, sql, p))[0];
  const mine = async (u, dev) => (await call(u, 'select public.my_invite($1) v', [dev])).v;
  const set = async (u, c, dev) => (await call(u, 'select public.set_inviter($1, $2) v', [c, dev])).v;
  const fin = async (u) => (await call(u, 'select public.finish_invite() v')).v;
  const sprays = async (u) => (await db.query('select sprays from public.player_progress where user_id = $1', [u])).rows[0].sprays;

  const m = await mine(A, 'deviceaaaa');
  assert.equal(m.code, code(A)); assert.equal(m.joined, 0); assert.equal(m.got, false);
  assert.equal((await set(C, code(A), 'devicecccc')).why, 'old', '舊帳號不能記邀請人');
  assert.equal((await set(B, code(B), 'devicebbbb')).why, 'self', '自己邀自己不算');
  assert.equal((await set(B, 'zzzz', 'devicebbbb')).why, 'bad');
  assert.equal((await set(D, code(A), 'deviceaaaa')).why, 'device', '同一台裝置（邀請人開過信）不算');
  assert.equal((await fin(B)).why, 'none', '沒邀請人不能完成');
  assert.equal((await set(B, code(A), 'devicebbbb')).ok, true);
  assert.equal((await set(B, code(C), 'devicebbbb')).why, 'already', '邀請人只記一次');
  assert.equal((await mine(A, 'deviceaaaa')).joined, 1);
  assert.ok(!(await sprays(A)).includes('mybad'));
  assert.equal((await fin(B)).ok, true);
  assert.deepEqual((await sprays(A)).filter((s) => s === 'mybad'), ['mybad'], '邀請人拿到噴漆');
  assert.equal((await fin(B)).why, 'done', '只能完成一次');
  const after = await mine(A, 'deviceaaaa'); assert.equal(after.done, 1); assert.equal(after.got, true);
  assert.deepEqual(after.friends, [{ name: '新朋友', done: true }], '056：列出朋友名字和完成了沒');
  assert.equal(after.by, null, '邀請人自己沒被邀');
  assert.equal((await mine(B, 'devicebbbb')).by, '邀請人', '056：朋友看得到誰邀的');
  // 057：只能邀 1 位
  const E = await db.player('朋友二');
  assert.equal((await set(E, code(A), 'deviceeeee')).why, 'full', '057：已經邀過 1 位，第二位不算');
  assert.equal((await sprays(A)).filter((s) => s === 'mybad').length, 1, '噴漆只加一次');
  assert.deepEqual((await mine(A, 'deviceaaaa')).friends, [{ name: '新朋友', done: true }], '名單只有 1 位');
  // 邀請人後來也在朋友的裝置開過信 → 不算
  const G = await db.player('邀請人二'), H = await db.player('朋友三');
  await db.query("update auth.users set created_at = now() - interval '30 days' where id = $1", [G]);
  assert.equal((await set(H, code(G), 'devicehhhh')).ok, true);
  await mine(G, 'devicehhhh');
  assert.equal((await fin(H)).why, 'device');
  assert.ok(!(await sprays(G)).includes('mybad'));
  await assert.rejects(db.as(null, "select public.my_invite('deviceaaaa')"), '沒登入不能叫');
  console.log('PASS 資料庫：只算新帳號、自己不算、同裝置不算、只記一次、完成才送、只送一次、只能邀 1 位、列名字、看得到誰邀的');
}

async function webPart() {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  let href = 'https://playone.fyi/index.html?ref=AAAAaaaa1111&x=1';
  globalThis.location = { get href() { return href; }, hostname: 'playone.fyi' };
  globalThis.history = { state: null, replaceState: (_s, _t, u) => { href = u; } };
  const calls = [];
  let uid = null;
  globalThis.__fakeAuth = { authMode: () => 'account', getAccountService: async () => ({ signedIn: async () => uid, invite: async (op, arg) => { calls.push([op, arg]); return op === 'mine' ? { code: 'bbbbbbbbbbbb', joined: 0, done: 0, got: false } : { ok: true }; } }) };
  // invite.js 動態 import('./auth.js')：換成假的
  const fs = require('node:fs'), os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-'));
  fs.writeFileSync(path.join(dir, 'auth.js'), 'export const authMode = (...a) => globalThis.__fakeAuth.authMode(...a); export const getAccountService = (...a) => globalThis.__fakeAuth.getAccountService(...a);');
  fs.writeFileSync(path.join(dir, 'spray.js'), 'export function addOwnedSpray() {}');
  fs.copyFileSync(path.join(__dirname, '../js/invite.js'), path.join(dir, 'invite.js'));
  const m = await import(pathToFileURL(path.join(dir, 'invite.js')).href);

  m.catchRef();
  assert.equal(href, 'https://playone.fyi/index.html?x=1', '網址上的 ref 拿掉');
  assert.equal(JSON.parse(store.get('vb.ref')).code, 'aaaaaaaa1111');
  await m.syncInvite();   // 沒登入：留著
  assert.ok(store.get('vb.ref')); assert.equal(calls.length, 0);
  uid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await m.syncInvite();
  assert.equal(calls[0][0], 'set'); assert.equal(calls[0][1].code, 'aaaaaaaa1111');
  assert.ok(!store.get('vb.ref')); assert.equal(store.get('vb.ref.ok.' + uid), '1');
  assert.equal(calls.length, 1, '還沒玩完教學不回報');
  store.set('vb.tutorial.graduated', '1');
  await m.syncInvite();
  assert.deepEqual(calls[1], ['finish', undefined]); assert.ok(!store.get('vb.ref.ok.' + uid));
  await m.syncInvite(); assert.equal(calls.length, 2, '平常不連網');
  // 同一台裝置登入過邀請人帳號：不記
  calls.length = 0; store.delete('vb.ref');
  href = 'https://playone.fyi/index.html?ref=bbbbbbbbbbbb';   // 邀請人是剛剛登入過的 bbbb…
  m.catchRef(); uid = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  await m.syncInvite();
  assert.equal(calls.length, 0, '這台裝置登入過邀請人帳號 → 不送'); assert.ok(!store.get('vb.ref'));
  const info = await m.inviteInfo();
  assert.equal(info.url, 'https://playone.fyi/index.html?ref=bbbbbbbbbbbb'); assert.equal(calls[0][0], 'mine');
  console.log('PASS 網頁端：記連結、等登入、玩完教學才回報、同裝置登入過邀請人不算、平常不連網');
}

(async () => { await dbPart(); await webPart(); })().catch((e) => { console.error(e); process.exit(1); });

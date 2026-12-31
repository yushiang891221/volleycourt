// 12-24 訪客模式：哪些網址訪客進得去、哪些功能鎖住（js/guest.js）。改網址、多帶參數都不能進到要登入的模式
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url'), fs = require('node:fs');
const root = path.join(__dirname, '..');
const store = (o = {}) => { const m = new Map(Object.entries(o)); return new Proxy({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }, { ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }); };
let n = 0;
async function load({ host = 'playone.fyi', search = '', path: p = '/', token = false, session = false } = {}) {   // 每次一份新的（像重新開網頁）
  const seen = []; globalThis.localStorage = store(token ? { 'sb-abc-auth-token': '{}' } : {}); globalThis.sessionStorage = store();
  globalThis.location = { hostname: host, search, pathname: p, href: '' }; globalThis.window = globalThis; delete globalThis.VBGuest;
  const cls = new Set(); globalThis.document = { documentElement: { classList: { toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)) } } };
  globalThis.dispatchEvent = (e) => { seen.push([e.type, e.detail]); return true; };
  const src = fs.readFileSync(path.join(root, 'js/guest.js'), 'utf8').replace("import { authMode, getAccountService } from './auth.js';",
    `const authMode = () => 'account', getAccountService = async () => ({ accessToken: async () => { if (!${session}) throw new Error('請先登入'); return 't'; } });`);
  const G = await import('data:text/javascript;base64,' + Buffer.from(src + `\n//${++n}`).toString('base64')); await G.guestReady;
  return { G, cls, seen };
}
(async () => {
  const { G, cls } = await load();
  assert.equal(G.isGuest(), true); assert(cls.has('guest'));
  const ok = { '?site=bs-shenjing&trial=1': 'trial', '?trial=1&openExternalBrowser=1': 'trial', '?site=bs-shenjing&practice=1': 'practice', '?site=x&practice=1&tutorial=1': 'practice', '?practice=1&tutorial=free': 'practice', '?site=bs-shenjing&practice=1&vsai=2v2&lv=1': 'practice', '?site=bs-shenjing&practice=1&vsai=2v2&lv=1&one=1': 'practice', '?practice=1&tutorial=class': 'practice',
    '?site=bs-shenjing&lobby=1': 'lobby', '?site=bs-shenjing&trial=1&gr=G0123456789ABCDEF0123': 'trial' };
  for (const [q, w] of Object.entries(ok)) assert.equal(G.guestPage(q), w, q);
  const no = ['', '?practice=1&one=1', '?', '?site=bs-shenjing', '?room=ABC123', '?gr=G0123456789ABCDEF0123', '?trial=1&gr=ABC123', '?trial=1&gr=', '?trial=1&gr=G0123456789ABCDEF0123&host=1', '?trial=1&gr=G0123456789ABCDEF0123&room=A1', '?trial=1&gr=G0123456789ABCDEF0123&gr=ABC', '?practice=1&gr=G0123456789ABCDEF0123', '?guest=1',
    '?trial=1&ranked=1', '?trial=1&room=ABC123', '?trial=1&practice=1', '?trial=1&trial=1', '?trial=0', '?trial=1&dev=1', '?practice=1&tutorial=drill', '?practice=1&vsai=2v2', '?practice=1&vsai=2v2&lv=6', '?practice=1&vsai=9v9&lv=1', '?vsai=2v2&lv=1', '?practice=1&vsai=2v2&lv=1&room=A1', '?practice=1&vsai=2v2&lv=1&tutorial=drill', '?practice=1&tutorial=toString', '?practice=1&room=A1', '?practice=1&cup=3', '?practice=1&lobby=1', '?lobby=1&ranked=1', '?ranked=1&room=x&me=1', '?watch=1&room=x', '?trial=1&lobby=wss://x'];
  for (const q of no) assert.equal(G.guestPage(q), '', '不該放行：' + q);
  console.log(`PASS 網址：${Object.keys(ok).length} 種可以、${no.length} 種擋`);

  for (const k of Object.keys(G.GUEST_LOCKED)) assert.equal(G.blocked(k), true, k);
  for (const k of Object.keys(G.GUEST_OPEN)) { assert.equal(G.blocked(k), false, k); assert(!(k in G.GUEST_LOCKED), k + ' 兩邊都有'); }
  assert.equal(G.blocked('沒登記的新功能'), true, '沒登記的一律鎖'); assert.equal(G.blocked('toString'), true);
  assert.equal(G.ask('quick'), false); assert.match(G.guestName(), /^訪客\d{4}$/); assert.equal(G.guestName(), G.guestName(), '同一台固定'); assert(G.isGuestName(G.guestName()) && !G.isGuestName('小明'));
  assert.equal(G.guestPage(G.TRIAL_URL.slice(8)), 'trial');
  assert(!/\p{Extended_Pictographic}/u.test(JSON.stringify([G.GUEST_LOCKED, G.GUEST_OPEN, G.LOCK_TEXT, G.LOGIN_TIP, G.LOCK_ICON, G.guestName()])), '不能有 emoji');
  console.log('PASS 鎖住清單：沒登記的功能也鎖、名字固定、沒有 emoji');

  { const { G: a, cls: c } = await load({ token: true, session: true }); assert.equal(a.isGuest(), false); assert(!c.has('guest')); for (const k of Object.keys(a.GUEST_LOCKED)) assert.equal(a.blocked(k), false); assert.equal(a.ask('ranked'), false); }
  { const { G: a } = await load({ token: true, session: false }); assert.equal(a.isGuest(), false, '登入紀錄還在、網路一時不通：不當訪客'); }
  for (const [host, w] of [['playone.fyi', null], ['www.playone.fyi', null], ['private-test.volleycourt-static.pages.dev', 3], ['localhost', 3]]) for (const z of ['4v4', '6v6']) { const { G: a } = await load({ host, search: '' }); assert.equal(a.vsAi(`?site=bs-shenjing&practice=1&vsai=${z}&lv=3`)?.lv ?? null, w, `${host} 的 ${z}：測試站專用，正式站打不開`); }   // 01-01 加 4 對 4
  { const { G: a } = await load({ host: 'localhost', search: '?dev' }); assert.equal(a.isGuest(), false, '本機開發模式'); assert.equal(a.guestPage('?trial=1&lobby=ws://127.0.0.1:1'), 'trial'); }
  { const { G: a } = await load({ path: '/gym.html' }); assert.equal(a.ask('ranked'), true); assert.equal(location.href, 'index.html?login=1#lobby'); assert.equal(a.takeBack(), 'ranked'); assert.equal(a.takeBack(), '', '只接一次'); }
  console.log('PASS 有帳號的人什麼都不鎖；訪客按鎖住的功能會去登入並記得接回來');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

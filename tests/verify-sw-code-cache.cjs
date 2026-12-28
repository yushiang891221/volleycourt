// 12-16 檢查 sw.js 的程式快取：打開頁面只抓一次 code-ver.json，指紋一樣就用存著的 js／css，改版只重抓改到的檔
//   用假的網路、假的 Cache Storage 在 Node 跑 sw.js（瀏覽器預覽窗不跑 Service Worker）
//   node tests/verify-sw-code-cache.cjs
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const src = fs.readFileSync(process.env.SW || path.join(__dirname, '..', 'sw.js'), 'utf8');
const ORIGIN = 'https://playone.fyi';
const h16 = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

function setup(ua = '') {
  const api = { type: 'text/javascript' };   // type＝伺服器回的檔案類型
  const files = {};        // 伺服器上的檔
  let manifest = null;     // null＝沒有 code-ver.json（回 404）；'hang'＝一直沒回
  const net = [];          // 網路請求紀錄
  const store = new Map(); // 假 Cache Storage（只有 po-code-1 會用到）
  const keyOf = (k) => { const u = new URL(typeof k === 'string' ? k : k.url, ORIGIN); u.hash = ''; return u.href; };
  const cache = {
    async match(k) { const r = store.get(keyOf(k)); return r ? r.clone() : undefined; },
    async put(k, r) { store.set(keyOf(k), r.clone()); },
    async keys() { return [...store.keys()].map((url) => ({ url })); },
    async delete(k) { return store.delete(keyOf(k)); },
  };
  const basic = (r) => { Object.defineProperty(r, 'type', { value: 'basic' }); return r; };
  const fetch = async (input) => {
    const u = new URL(typeof input === 'string' ? input : input.url, ORIGIN); api.onFetch?.(u.pathname);
    if (u.pathname !== '/') net.push(u.pathname);   // 頁面本身不算
    if (u.pathname === '/code-ver.json') {
      if (manifest === 'hang') return new Promise(() => {});
      if (!manifest) return basic(new Response('<!doctype html>404', { status: 404, headers: { 'content-type': 'text/html' } }));
      return basic(new Response(JSON.stringify({ files: manifest }), { status: 200, headers: { 'content-type': 'application/json' } }));
    }
    const body = files[u.pathname];
    if (body == null) return basic(new Response('404', { status: 404 }));
    return basic(new Response(body, { status: 200, headers: { 'content-type': api.type } }));
  };
  const handlers = {};
  const self = { navigator: { userAgent: ua }, location: new URL(ORIGIN + '/sw.js'), addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const ctx = vm.createContext({ self, caches: { open: async () => cache, keys: async () => [], delete: async () => true }, fetch, crypto: globalThis.crypto,
    Response, Headers, Request, URL, Promise, setTimeout, clearTimeout, console, Date, Map, Set, JSON, Uint8Array, Object, String, Math });
  vm.runInContext(src, ctx);
  const ev = (url, mode) => {
    const waits = []; let resp = null;
    const e = { request: { url: ORIGIN + url, mode: mode || 'no-cors', method: 'GET', headers: new Headers() }, respondWith(p) { resp = p; }, waitUntil(p) { waits.push(p); } };
    handlers.fetch(e);
    return { resp, waits };
  };
  // 打開一次頁面：先 navigate，再要這些檔；回傳每個檔拿到的內容
  const load = async (list) => {
    ev('/', 'navigate');
    const out = {};
    const rs = list.map((p) => ev(p));
    for (let i = 0; i < list.length; i++) { const r = rs[i]; out[list[i]] = r.resp ? await (await r.resp).text() : null; await Promise.all(r.waits); }
    return out;
  };
  Object.assign(api, { files, setManifest: (m) => { manifest = m; }, net, store, ev, load });
  return api;
}
const mf = (files) => Object.fromEntries(Object.entries(files).map(([k, v]) => [k, h16(v)]));

(async () => {
  const LIST = ['/js/a.js', '/js/b.js?v=1212a', '/css/c.css', '/engine/d.js'];
  {
    const t = setup();
    Object.assign(t.files, { '/js/a.js': 'A1', '/js/b.js': 'B1', '/css/c.css': 'C1', '/engine/d.js': 'D1' });
    t.setManifest(mf(t.files));
    let got = await t.load(LIST);
    ok(got['/js/a.js'] === 'A1' && got['/css/c.css'] === 'C1', '第一次：拿到正確內容');
    ok(t.net.filter((p) => p !== '/code-ver.json').length === 4 && t.store.size === 4, '第一次：4 個檔都抓、都存起來');
    t.net.length = 0;
    got = await t.load(LIST);
    ok(t.net.join(',') === '/code-ver.json' && got['/engine/d.js'] === 'D1' && got['/js/b.js?v=1212a'] === 'B1', '第二次：只問一次清單，4 個檔都用存著的');
    // 部署：只改 a.js
    t.files['/js/a.js'] = 'A2'; t.setManifest(mf(t.files)); t.net.length = 0;
    got = await t.load(LIST);
    ok(got['/js/a.js'] === 'A2' && got['/js/b.js?v=1212a'] === 'B1', '改版：a.js 拿到新的、其他照舊');
    ok(t.net.filter((p) => p !== '/code-ver.json').join(',') === '/js/a.js', '改版：只重抓改到的 a.js');
    ok(t.store.size === 4, '改版：a.js 舊版從裝置刪掉（還是 4 個）');
    // 部署到一半：清單是新的，檔案還是舊的 → 給玩家拿到的內容，但不存
    t.setManifest({ ...mf(t.files), '/css/c.css': h16('C3') }); t.net.length = 0;
    got = await t.load(LIST);
    ok(got['/css/c.css'] === 'C1', '一直對不上：照樣給網路拿到的內容');
    ok(t.net.filter((p) => p === '/css/c.css').length === 4 && !t.net.some((p) => p !== '/css/c.css' && p !== '/code-ver.json'), '一直對不上：最多再抓三次，別的檔不受影響');
    t.net.length = 0; const t1 = Date.now(); await t.load(LIST);
    ok(t.net.filter((p) => p === '/css/c.css').length === 1 && Date.now() - t1 < 250, '一直對不上：沒有存錯、下次還會再抓；一分鐘內不再等');
    // 清單沒列的檔：每次都問
    t.files['/js/new.js'] = 'N'; t.net.length = 0;
    await t.load(['/js/new.js']); await t.load(['/js/new.js']);
    ok(t.net.filter((p) => p === '/js/new.js').length === 2, '清單沒列的檔：每次照舊問伺服器');
  }
  {
    const t = setup();
    Object.assign(t.files, { '/js/a.js': 'A1' }); t.setManifest(null);
    await t.load(['/js/a.js']); await t.load(['/js/a.js']);
    ok(t.net.filter((p) => p === '/js/a.js').length === 2 && t.store.size === 0, '沒有 code-ver.json（舊網站）：照舊每次問、不存');
  }
  {
    const t = setup();
    Object.assign(t.files, { '/js/a.js': 'A1' }); t.setManifest('hang');
    const t0 = Date.now(); const got = await t.load(['/js/a.js']);
    ok(got['/js/a.js'] === 'A1' && Date.now() - t0 < 5000, '清單一直沒回：最多等 4 秒就直接抓檔（' + (Date.now() - t0) + ' ms）');
  }
  {
    // 12-28 v2.23.0 換版那一刻：清單、avatar-real 是新的，jersey-cloth 伺服器先回舊的、過一下才是新的 → 頁面不能拿到一新一舊
    const t = setup(), A = '/js/avatar-real.js', J = '/js/jersey-cloth.js'; Object.assign(t.files, { [A]: 'A1', [J]: 'J1' }); t.setManifest(mf(t.files)); await t.load([A, J]);
    t.files[A] = 'A2'; t.setManifest({ [A]: h16('A2'), [J]: h16('J2') }); let n = 0; t.onFetch = (p) => { if (p === J && ++n === 3) t.files[J] = 'J2'; };
    let got = await t.load([A, J]); ok(got[A] === 'A2' && got[J] === 'J2', `換版那一刻：不會一新一舊（拿到 ${got[A]}、${got[J]}）`);
    t.onFetch = null; t.net.length = 0; got = await t.load([A, J]); ok(got[J] === 'J2' && t.net.join() === '/code-ver.json' && t.store.size === 2, '換版那一刻：等到的新檔有存、舊檔刪掉');
    // 反過來：清單先拿到舊的，檔案已經是新的 → 重抓清單就知道，不用重抓很多次
    t.files[J] = 'J3'; t.net.length = 0; let m = 0; t.onFetch = (p) => { if (p === '/code-ver.json' && ++m === 2) t.setManifest(mf(t.files)); }; t.store.clear();
    got = await t.load([J]); ok(got[J] === 'J3' && t.net.filter((p) => p === J).length === 2 && [...t.store.keys()][0].endsWith('po-h=' + h16('J3')), '清單比檔案舊：重抓清單就對上，存的是新指紋');
  }
  {
    // 12-28 iPhone、iPad：大廳、球館都標「不要留」，Safari 才不會把前兩頁整頁留在記憶體；別的瀏覽器一個字都不改，壞掉的頁面、存著的球館也照樣給
    const IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1', CRI = IP.replace('Version/27.0', 'CriOS/159.0'), PAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15', AND = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36', OLDA = 'Mozilla/5.0 (Linux; U; Android 4.4) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30', PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
    for (const [n, ua, want] of [['iPhone', IP, true], ['iPhone 的 Chrome', CRI, true], ['iPad', PAD, true], ['安卓', AND, false], ['舊安卓', OLDA, false], ['電腦', PC, false]]) {
      const t = setup(ua), ver = 'a'.repeat(24), page = `<meta name="po-page-ver" content="${ver}">球館`; Object.assign(t.files, { '/': '大廳', '/gym': page, '/gym-ver.txt': ver }); t.type = 'text/html; charset=utf-8';
      const nav = async (u) => { const r = t.ev(u, 'navigate'); const x = await r.resp; return [x.status, x.headers.get('cache-control'), await x.text(), x.headers.get('content-type')]; }, C = want ? 'no-store' : null;
      const a = await nav('/'), b = await nav('/gym?x=1'); t.net.length = 0; const c = await nav('/gym?x=2'), d = await nav('/none');
      ok(a[1] === C && b[1] === C && c[1] === C && a[2] === '大廳' && b[2] === page && c[2] === page && /html/.test(a[3]) && !t.net.includes('/gym') && d[0] === 404, `${n}：頁面${want ? '不留在記憶體' : '照舊'}，內容一樣、球館照樣用存著的`);
    }
  }
  {
    // 12-24 js/vendor：存在裝置上，iPhone 不會每次開頁都重抓
    const t = setup(), A = '/js/vendor/three-0.160.0/build/three.module.js', B = '/js/vendor/three-0.160.0/draco.wasm', S = '/js/vendor/supabase-2.49.1/supabase.js', N = '/js/vendor/three-0.161.0/build/three.module.js';
    Object.assign(t.files, { [A]: 'T160', [B]: 'W', [S]: 'S', [N]: 'T161', '/js/vendor/three.module.js': '沒版本' });
    await t.load([A, B, S]); t.net.length = 0;
    const got = await t.load([A, B, S]);
    ok(!t.net.some((p) => p.startsWith('/js/vendor/')) && got[A] === 'T160' && got[B] === 'W' && got[S] === 'S', 'js/vendor：第二次開頁不再下載');
    ok((await t.load([N]))[N] === 'T161' && ![...t.store.keys()].some((k) => k.includes('three-0.160.0')) && [...t.store.keys()].some((k) => k.includes('supabase')), 'js/vendor：套件換版本拿到新的、刪掉舊的，別的套件留著');
    await t.load(['/js/vendor/three.module.js', '/js/vendor/three-9.9/none.js']); t.files['/js/vendor/three-9.9/none.js'] = '補上了';
    const again = await t.load(['/js/vendor/three.module.js', '/js/vendor/three-9.9/none.js']);
    ok(t.net.filter((p) => p === '/js/vendor/three.module.js').length === 2 && again['/js/vendor/three-9.9/none.js'] === '補上了', 'js/vendor：路徑沒版本號的、抓不到的（404）都不存');
    t.type = 'text/html'; t.files['/js/vendor/zz-1.0/x.js'] = '<html>'; await t.load(['/js/vendor/zz-1.0/x.js']);
    ok(![...t.store.keys()].some((k) => k.includes('zz-1.0')), 'js/vendor：回來的是網頁（不是程式）就不存');
  }
  {
    // js/vendor 存在玩家裝置就一直用 → 同一個路徑的內容一個字都不能改。要改套件：換資料夾版本號（three-0.160.1），再把新檔加進 vendor-hash.json
    //   只有新增檔案時才跑：node tests/verify-sw-code-cache.cjs --add（舊檔的指紋不會被改掉）
    const root = path.join(__dirname, '..'), F = path.join(__dirname, 'vendor-hash.json'), want = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}, now = {};
    (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|mjs|wasm)$/.test(e.name)) { const b = fs.readFileSync(p); now[path.relative(root, p).replace(/\\/g, '/')] = h16(e.name.endsWith('.wasm') ? b : b.toString('utf8').replace(/\r\n/g, '\n')); } } })(path.join(root, 'js/vendor'));
    if (process.argv.includes('--add')) { for (const k of Object.keys(now).sort()) want[k] ||= now[k]; for (const k of Object.keys(want)) if (!now[k]) delete want[k]; fs.writeFileSync(F, JSON.stringify(want, null, 1) + '\n'); }
    const changed = Object.keys(now).filter((k) => want[k] && want[k] !== now[k]), fresh = Object.keys(now).filter((k) => !want[k]);
    ok(!changed.length && Object.keys(now).length > 20, 'js/vendor：沒有原地改過的檔（要改就換資料夾版本號，不然玩家一直拿舊的）' + changed.join('、'));
    ok(!fresh.length, 'js/vendor：新檔都登記了（跑 --add）' + fresh.join('、'));
    ok(Object.keys(now).every((k) => /^js\/vendor\/[^/]+-\d[\d.]*\//.test(k)), 'js/vendor：每個套件資料夾都帶版本號');
  }
  console.log(`\n${pass} 過、${fail} 沒過`);
  process.exit(fail ? 1 : 0);
})();

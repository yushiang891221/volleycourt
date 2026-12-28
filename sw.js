// Play One 的 Service Worker（js/mobile-gate.js 註冊，管整個網站）
// 1. 打開頁面：一律走網路（不快取，更新馬上生效）；網路斷掉時給一個簡單的提示頁
// 2. 12-07 省流量：/assets/ 底下的素材（模型、貼圖、音樂、音效、影片）存在玩家自己的裝置（Cache Storage），關掉網頁再開也不用重新下載
//    - 網址有 ?v=數字 的：內容固定，存了就一直用；換數字（素材改版）才抓新的，舊版自動刪掉
//    - 沒有 ?v= 的：先用存著的，超過一天在背景問一次伺服器「有沒有改」（沒改只回一個很小的 304，不會整個重抓）
//    - assets/data/（設定資料）不存，照舊每次問
//    - 本機開發（localhost、127.0.0.1）不存，改素材馬上看得到
//    - 音樂、影片播放器會分段要（Range）：從存著的整個檔切一段給它
//    - 12-11 比賽頁（/gym，約 600 KB）：以前每進一場都整個重抓 → 先問很小的 gym-ver.txt（打包時寫的版本），版本一樣就用存著的；改版才抓新的
// 3. 12-16 程式和樣式（js、css、engine）：以前每個檔都問一次「有沒有改」（大廳約 100 次、球館約 56 次），
//    網路偶爾停 2～3 秒就整頁跟著等 → 打開頁面時只抓一次 code-ver.json（打包時算的每個檔指紋），
//    指紋一樣就用存著的；不一樣才抓新的，而且抓回來算過指紋對得上才存（部署到一半拿到舊檔不會存錯）
// 4. 12-24 js/vendor/（3D 核心、登入程式）：伺服器設了永久快取，但 iPhone 每次開頁、進球館還是整個重抓（一天 1300 多次、每次約 470 KB）
//    → 存在裝置上。路徑本身帶版本號，內容不會變，存了就一直用；套件換版本時把舊版刪掉
const ASSET_CACHE = 'po-assets-1';
const PAGE_CACHE = 'po-pages-1';
const CODE_CACHE = 'po-code-1';
const VENDOR_CACHE = 'po-vendor-1';
const offline = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111B2B;color:#fff;font:700 20px sans-serif">沒有網路：連上網路後再打開 Play One</body>',
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
const RECHECK_MS = 24 * 3600 * 1000;
const DEV = /^(localhost|127\.0\.0\.1)$/.test(self.location.hostname) && !new URL(self.location.href).searchParams.has('cache');   // 本機要測快取：register('/sw.js?cache=1')

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('po-assets-') && k !== ASSET_CACHE) || (k.startsWith('po-pages-') && k !== PAGE_CACHE) || (k.startsWith('po-code-') && k !== CODE_CACHE) || (k.startsWith('po-vendor-') && k !== VENDOR_CACHE)) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.mode === 'navigate') {
    const u = new URL(req.url);
    if (!DEV && u.origin === self.location.origin) codeList(true);   // 打開頁面：順便抓一次程式清單（不用等）
    if (!DEV && u.origin === self.location.origin && u.pathname === '/gym') e.respondWith(gymPage(req).catch(() => fetch(req)).then(noKeep).catch(offline));
    else e.respondWith(fetch(req).then(noKeep).catch(offline));
    return;
  }
  if (DEV || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // 12-07：網域的快取設定讓瀏覽器把 js、css 存 4 小時（max-age=14400），部署後舊程式配新網頁會壞 →
  //   程式和樣式每次都問伺服器有沒有改（沒改只回很小的 304，不會重新下載）；js/vendor 路徑帶版本號，照舊用快取
  //   12-14：engine/（球的物理、電腦打法）漏掉了，有手機拿舊的 ball.js 配新比賽頁 → 進不了球館，一起問
  if (url.pathname.startsWith('/engine/') || (url.pathname.startsWith('/js/') && !url.pathname.startsWith('/js/vendor/')) || url.pathname.startsWith('/css/')) {
    e.respondWith(code(e, req, url).catch(() => fetch(req, { cache: 'no-cache' })).catch(() => fetch(req)));
    return;
  }
  if (url.pathname.startsWith('/js/vendor/')) { e.respondWith(vendor(e, req, url).catch(() => fetch(req))); return; }
  if (!url.pathname.startsWith('/assets/') || url.pathname.startsWith('/assets/data/')) return;
  url.hash = '';
  e.respondWith(asset(e, req, url.href).catch(() => fetch(req)));
});

// 12-28 iPhone、iPad 第二次以後進球館常閃退（幾乎都在第 4 頁以後）：Safari 會把前 2 頁整頁留在記憶體，每次進球館就多留一個大廳
//   → 頁面標「不要留」（no-store），Safari 就不留（看過 WebKit 原始碼 BackForwardCache.cpp）。只改交給頁面的這一份，不多下載。
//   按上一頁照樣回得去，只是大廳會重新打開。iPhone 上每一種瀏覽器都是 Safari 核心；安卓、電腦照舊
const WEBKIT = /iPhone|iPad|iPod|^(?!.*(Chrome|Android)).*Version\/.*Safari/.test(self.navigator?.userAgent || '');
function noKeep(r) {
  if (!WEBKIT || r.status !== 200 || r.redirected) return r;
  const h = new Headers(r.headers); h.set('Cache-Control', 'no-store'); h.delete('content-encoding'); h.delete('content-length');
  return new Response(r.body, { status: 200, statusText: r.statusText, headers: h });
}

// 比賽頁：版本對得上才用存著的。只存「頁面裡寫的版本＝gym-ver.txt」的那份（部署到一半拿到不一致的就不存）；問不到版本就照舊整個抓
async function gymPage(req) {
  const vr = await fetch('/gym-ver.txt', { cache: 'no-store', redirect: 'error' });
  const ver = vr.ok && vr.type === 'basic' ? (await vr.text()).trim() : '';
  if (!/^[0-9a-f]{24}$/.test(ver)) return fetch(req);   // 沒有這個檔（舊版網站會回首頁）→ 照舊
  const cache = await caches.open(PAGE_CACHE), key = '/gym?ver=' + ver;
  const hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.status === 200 && r.type === 'basic' && !r.redirected && /^text\/html/.test(r.headers.get('content-type') || '')) {
    const html = await r.clone().text();
    if (html.includes(`<meta name="po-page-ver" content="${ver}">`)) {
      for (const k of await cache.keys()) await cache.delete(k);   // 舊版刪掉
      await cache.put(key, r.clone());
    }
  }
  return r;
}

// 程式清單 { files: { '/js/lobby.js': '指紋16碼', … } }：打開頁面時重抓；Service Worker 被系統收掉再叫起來（記憶體清空）也會重抓
let codeP = null, codeAt = 0;
function codeList(fresh) {
  if (fresh || !codeP || Date.now() - codeAt > 5 * 60e3) {
    codeAt = Date.now();
    codeP = fetch('/code-ver.json', { cache: 'no-store', redirect: 'error' })
      .then((r) => (r.ok && r.type === 'basic' ? r.json() : null))
      .then((j) => (j && j.files && typeof j.files === 'object' ? j.files : null))
      .catch(() => null);   // 舊版網站沒有這個檔（回 404 頁）→ 照舊每個檔都問
  }
  return codeP;
}
// 套件：/js/vendor/名稱-版本/…，同一個網址內容永遠一樣。只存真的是程式、wasm 的回應；存不進去（空間滿）照樣給頁面用
async function vendor(e, req, url) {
  const cache = await caches.open(VENDOR_CACHE), key = url.origin + url.pathname;
  const hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch(req), dir = url.pathname.split('/')[3] || '', name = dir.replace(/-\d[\d.]*$/, '');
  if (name !== dir && r.status === 200 && r.type === 'basic' && !r.redirected && /^(text|application)\/(javascript|wasm)\b/.test(r.headers.get('content-type') || '')) {
    const keep = r.clone();
    e.waitUntil((async () => {
      await cache.put(key, keep);
      for (const k of await cache.keys()) { const d = new URL(k.url).pathname.split('/')[3] || ''; if (d !== dir && d.replace(/-\d[\d.]*$/, '') === name) await cache.delete(k); }   // 同一個套件的舊版刪掉
    })().catch(() => {}));
  }
  return r;
}
const hex16 = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');

// 內容跟指紋一樣 → 回指紋；不一樣 → false；不是正常的回應（404 之類）→ null，照原本的給頁面
async function matches(r, want) { return r.status === 200 && r.type === 'basic' && !r.redirected ? await hex16(await r.clone().arrayBuffer()) === want && want : null; }
// 12-28 v2.23.0 換版那一分鐘，兩支手機拿到新的 avatar-real.js 配舊的 jersey-cloth.js，進不了球館：以前指紋對不上只是不存，舊檔照樣給頁面用
//   → 清單重抓一次（可能是清單舊），還是不對就避開快取再抓，隔 0.3、1、2 秒最多三次。都不對才照舊給；那之後一分鐘內不再等，免得每個檔都拖
let tired = 0;
async function again(req, url, want) {
  for (const ms of [300, 1000, 2000]) {
    if (Date.now() < tired) return null;
    await new Promise((r) => setTimeout(r, ms));
    try {
      const files = await Promise.race([codeList(Date.now() - codeAt > 250), new Promise((r) => setTimeout(() => r(null), 4000))]); want = (files && files[url.pathname]) || want;
      const r = await fetch(req, { cache: 'reload' }); if (await matches(r, want)) return { r, want };
    } catch (_) { /* 網路斷一下：下一次再試 */ }
  }
  tired = Date.now() + 60e3; return null;
}

async function code(e, req, url) {
  // 清單最多等 4 秒（網路卡住就照舊直接問那個檔）
  const files = await Promise.race([codeList(false), new Promise((r) => setTimeout(() => r(null), 4000))]);
  const want = files && files[url.pathname];
  if (!/^[0-9a-f]{16}$/.test(want || '')) return fetch(req, { cache: 'no-cache' });
  const cache = await caches.open(CODE_CACHE), keyOf = (h) => url.origin + url.pathname + url.search + (url.search ? '&' : '?') + 'po-h=' + h;
  const hit = await cache.match(keyOf(want));
  if (hit) return hit;
  let r = await fetch(req, { cache: 'no-cache' }), good = await matches(r, want);
  if (good === false) { const a = await again(req, url, want); if (a) { r = a.r; good = a.want; } }
  if (good) {
    const keep = r.clone(), key = keyOf(good);
    e.waitUntil((async () => {
      await cache.put(key, keep);
      for (const k of await cache.keys()) { const ku = new URL(k.url); if (ku.pathname === url.pathname && k.url !== key) await cache.delete(k); }   // 同一個檔的舊版刪掉
    })().catch(() => {}));
  }
  return r;
}

const loading = new Map();
const versioned = (href) => new URL(href).searchParams.has('v');

async function asset(e, req, key) {
  const cache = await caches.open(ASSET_CACHE);
  let res = await cache.match(key);
  if (res) {
    if (!versioned(key) && Date.now() - (+res.headers.get('x-po-at') || 0) > RECHECK_MS) e.waitUntil(recheck(cache, key, res.clone()).catch(() => {}));
  } else {
    // 12-24 音樂第一次播：以前要等整首抓完（2.6 MB）才出聲 → 一邊下載一邊給播放器，同一份存起來，只下載一次
    //   iPhone、Mac 的 Safari 會先問前 2 個位元組、對分段很挑，照舊等整首
    if (!loading.has(key) && new URL(key).pathname.startsWith('/assets/bgm/') && /^bytes=0-$/.test(req.headers.get('range') || '')) { const live = await flow(e, cache, key); if (live) return live; }
    // 12-24 大廳背景影片（使用者「影片好像沒有一進去就開始播欸都等很久」）：同樣一邊下載一邊播。跟音樂不同的是要哪一段都給得出來，iPhone 的抓法（先要 2 個位元組、再要整段）也不用等整部
    if (new URL(key).pathname.startsWith('/assets/video/lobby/') && (growing.has(key) || !loading.has(key))) { const live = await grow(e, cache, key, req.headers.get('range')); if (live) return live; }
    // 同一個檔案同時被要好幾次（例如音樂播放器一次要好幾段）→ 只下載一次，大家等同一份
    let p = loading.get(key);
    if (!p) { p = download(cache, key).finally(() => loading.delete(key)); loading.set(key, p); }
    res = await p; if (res) res = res.clone();
    if (!res) return fetch(req);   // 抓失敗、不能存（例如 404）→ 照原本的方式抓
  }
  return req.headers.has('range') ? slice(res, req.headers.get('range')) : res;
}

// 一邊下載一邊播：一份給播放器、一份存起來。伺服器沒說檔案多大就不用這招
async function flow(e, cache, key) {
  let give; const p = new Promise((r) => { give = r; });
  loading.set(key, p.finally(() => loading.delete(key)));   // 這段時間別人要同一個檔，等同一份
  try {
    const r = await fetch(key, { redirect: 'error' }), size = +r.headers.get('content-length');
    if (r.status !== 200 || r.type !== 'basic' || !r.body || !(size > 0) || r.headers.get('content-encoding')) { give(keep(cache, key, r).catch(() => null)); return null; }
    const [a, b] = r.body.tee(), saved = keep(cache, key, r, new Response(b, { status: 200, headers: r.headers })).catch(() => null);
    give(saved); e.waitUntil(saved);
    return new Response(a, { status: 206, statusText: 'Partial Content', headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(size), 'Content-Range': `bytes 0-${size - 1}/${size}`, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' } });
  } catch (_) { give(null); return null; }
}

// 影片邊下載邊播：整部只下載一次，抓到的先放在記憶體；誰要哪一段就從這一份給，還沒到的等它到。抓完整才存
const growing = new Map();
async function grow(e, cache, key, range) {
  let s = growing.get(key);
  if (!s) {
    s = { size: 0, parts: [], got: 0, end: false, bad: false, wait: new Set() }; growing.set(key, s);
    const wake = () => { const w = [...s.wait]; s.wait.clear(); for (const f of w) f(); };
    let give; const saved = new Promise((r) => { give = r; });
    loading.set(key, saved.finally(() => { loading.delete(key); growing.delete(key); })); e.waitUntil(saved);
    s.head = (async () => {
      const r = await fetch(key, { redirect: 'error' }), size = +r.headers.get('content-length');
      if (r.status !== 200 || r.type !== 'basic' || !r.body || !(size > 0) || r.headers.get('content-encoding') || !/^video\/mp4/.test(r.headers.get('content-type') || '')) { give(keep(cache, key, r).catch(() => null)); return false; }
      s.size = size;
      (async () => {
        try {
          for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; s.parts.push({ at: s.got, b: value }); s.got += value.length; wake(); }
          if (s.got !== size) throw new Error('沒抓完整');
          s.end = true; wake(); give(await keep(cache, key, r, new Response(new Blob(s.parts.map((p) => p.b)))));
        } catch (_) { if (!s.end) s.bad = true; wake(); give(null); }
      })();
      return true;
    })().catch(() => { give(null); return false; });
  }
  if (!await s.head) return null;
  const m = /^bytes=(\d+)-(\d*)$/.exec(range || ''); if (range && !m) return null;
  const start = m ? +m[1] : 0, end = m && m[2] ? Math.min(s.size - 1, +m[2]) : s.size - 1;
  if (start > end || start > s.got + 1.5e6) return null;   // 跳到很後面：不等，照原本的方式抓
  let at = start, i = 0;
  const body = new ReadableStream({ async pull(c) {
    while (at >= s.got && !s.bad) await new Promise((r) => s.wait.add(r));
    if (at >= s.got) { c.error(new Error('影片下載中斷')); return; }
    while (s.parts[i].at + s.parts[i].b.length <= at) i++;
    const p = s.parts[i], b = p.b.slice(at - p.at, end + 1 - p.at); c.enqueue(b); at += b.length; if (at > end) c.close();
  } });
  const h = { 'Content-Type': 'video/mp4', 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
  if (m) h['Content-Range'] = `bytes ${start}-${end}/${s.size}`;
  return new Response(body, { status: m ? 206 : 200, statusText: m ? 'Partial Content' : 'OK', headers: h });
}

// 整個檔案抓下來存好；回傳存好的那一份
async function download(cache, key) { return keep(cache, key, await fetch(key, { redirect: 'error' })); }
async function keep(cache, key, r, body = r) {
  if (r.status !== 200 || r.type !== 'basic') return null;
  const saved = await stamp(body, r, key);
  if (!saved) return null;   // 內容跟副檔名對不上 → 不存（頁面照原本的方式抓）
  await cache.put(key, saved.clone());
  if (versioned(key)) prune(cache, key);
  return saved;
}

// 存的時候記下時間（x-po-at）和伺服器給的版本標記，之後問「有沒有改」用
// 資安：只存「內容真的是那種素材」的檔案（看檔頭的固定位元組），HTML、程式、SVG 一律不存；類型照副檔名寫死、不讓瀏覽器猜
async function stamp(r, from, key) {
  const blob = await r.blob(), kind = await sniff(key, blob); if (!kind) return null;
  const h = new Headers(from.headers); h.set('x-po-at', String(Date.now()));
  h.delete('content-encoding'); h.delete('content-length');   // 拿到的已經是解開的內容，長度也不一樣了
  h.set('Content-Type', kind); h.set('X-Content-Type-Options', 'nosniff');
  return new Response(blob, { status: 200, statusText: 'OK', headers: h });
}
const TYPES = {
  glb: ['model/gltf-binary', (b) => asc(b, 0, 'glTF')],
  gz: ['application/gzip', (b) => b[0] === 0x1f && b[1] === 0x8b],
  jpg: ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  png: ['image/png', (b) => b[0] === 0x89 && asc(b, 1, 'PNG')],
  webp: ['image/webp', (b) => asc(b, 0, 'RIFF') && asc(b, 8, 'WEBP')],
  wav: ['audio/wav', (b) => asc(b, 0, 'RIFF') && asc(b, 8, 'WAVE')],
  mp3: ['audio/mpeg', (b) => asc(b, 0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)],
  mp4: ['video/mp4', (b) => asc(b, 4, 'ftyp')],
  json: ['application/json', (b) => { let i = 0; while (i < b.length && /\s/.test(String.fromCharCode(b[i]))) i++; return b[i] === 0x7b || b[i] === 0x5b; }],
};
const asc = (b, at, str) => [...str].every((c, i) => b[at + i] === c.charCodeAt(0));
async function sniff(key, blob) {
  const ext = (/\.([a-z0-9]+)$/i.exec(new URL(key).pathname) || [])[1], t = TYPES[(ext || '').toLowerCase()];
  if (!t || !blob.size) return null;
  return t[1](new Uint8Array(await blob.slice(0, 16).arrayBuffer())) ? t[0] : null;
}

async function recheck(cache, key, old) {
  const h = {}, tag = old.headers.get('etag'), mod = old.headers.get('last-modified');
  if (tag) h['If-None-Match'] = tag; else if (mod) h['If-Modified-Since'] = mod;
  const r = await fetch(key, { headers: h, cache: 'no-store', redirect: 'error' });
  if (r.status === 304) { const k = await stamp(old.clone(), old, key); if (k) await cache.put(key, k); else await cache.delete(key); }   // 沒改：只更新檢查時間
  else if (r.status === 200 && r.type === 'basic') { const k = await stamp(r, r, key); if (k) await cache.put(key, k); else await cache.delete(key); }
}

// 同一個檔案換了 ?v= → 舊版刪掉，不佔玩家空間
async function prune(cache, key) {
  const path = new URL(key).pathname;
  for (const k of await cache.keys()) if (k.url !== key && new URL(k.url).pathname === path) await cache.delete(k);
}

async function slice(res, range) {
  const blob = await res.blob(), size = blob.size, m = /bytes=(\d*)-(\d*)/.exec(range || '');
  let start = 0, end = size - 1;
  if (m) {
    if (m[1] === '' && m[2] !== '') start = Math.max(0, size - +m[2]);   // bytes=-500：最後 500 個位元組
    else { start = +m[1] || 0; if (m[2] !== '') end = Math.min(size - 1, +m[2]); }
  }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const part = blob.slice(start, end + 1);
  return new Response(part, { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': res.headers.get('content-type') || blob.type || 'application/octet-stream',
    'Content-Length': String(part.size), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' } });
}

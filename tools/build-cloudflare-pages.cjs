const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.resolve(root, 'dist-cloudflare');
const relativeOutput = path.relative(root, output);

if (!relativeOutput || relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  throw new Error(`Refusing to build outside the project: ${output}`);
}

const publicDirectories = ['assets', 'css', 'engine', 'js'];
// 12-05：開發用測試頁 avatar-real.html、toy-preview.html 不上線
const publicFiles = [
  'character-creator.html',
  'gym.html',
  'index.html',
  'manifest.webmanifest',
  'ops.html',   // 12-10 手機監控頁（資料 /api/ops 只給 Cloudflare Access 登入的使用者）
  'privacy.html',
  'sw.js'
];
// 12-05 流量：沒有任何頁面用到的檔案不上傳（rally-demo 15.7MB 等，共約 17MB）
const unusedAssets = new Set([
  'assets/video/rally-demo.mp4',
  'assets/img/match-loading-2v2.png',
  'assets/img/match-loading-6v6.png',
  'assets/img/demo-poster.jpg',
  'assets/img/og.jpg',
  'assets/models/hair_strands.png',
  // 原尺寸模型只給開發頁 avatar-real.html 用；遊戲載的是 tools/model-opt 壓過的 *.min.glb
  'assets/models/real_m.glb',
  'assets/models/real_f.glb',
  'assets/models/avatar_0.glb',
  'assets/models/avatar_1.glb'
]);

for (const directory of publicDirectories) {
  if (!fs.existsSync(path.join(root, directory))) {
    throw new Error(`Required public directory is missing: ${directory}`);
  }
}
for (const file of publicFiles) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Required public file is missing: ${file}`);
  }
}

if (fs.existsSync(output)) fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const directory of publicDirectories) {
  fs.cpSync(path.join(root, directory), path.join(output, directory), {
    recursive: true,
    filter: (src) => !unusedAssets.has(path.relative(root, src).split(path.sep).join('/'))
  });
}
for (const file of publicFiles) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}

// 12-10 錯誤紀錄（js/err-report.js）回報的版本：建置時間（台灣）＋提交編號（git archive 匯出的資料夾沒有 git，就只有時間；
//   可以用環境變數 BUILD_COMMIT 指定）。管理平台錯誤紀錄用它對照部署紀錄。
{
  const f = path.join(output, 'js', 'err-report.js');
  let commit = process.env.BUILD_COMMIT || '';
  if (!commit) { try { if (fs.existsSync(path.join(root, '.git'))) commit = require('node:child_process').execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { /* 沒有 git */ } }
  const tw = new Date(Date.now() + 8 * 3600e3).toISOString(), stamp = tw.slice(5, 7) + tw.slice(8, 10) + '-' + tw.slice(11, 13) + tw.slice(14, 16);
  const ver = (stamp + (/^[0-9a-f]{7,12}$/.test(commit) ? '-' + commit : '')).slice(0, 40);
  const src = fs.readFileSync(f, 'utf8');
  if (!src.includes("'@@BUILD_VER@@'")) throw new Error('js/err-report.js 找不到 @@BUILD_VER@@');
  fs.writeFileSync(f, src.replace("'@@BUILD_VER@@'", JSON.stringify(ver).replace(/"/g, "'")));
  console.log('錯誤紀錄版本：' + ver);
}

// 12-25 流量：程式裡的註解不送給玩家（每次改版少下載約 0.5 MB，程式和行號不變，見 tools/strip-comments.cjs）。12-29 多的空白、樣式的註解也不送
//   要放在算指紋、比賽頁版本、程式清單的前面。js/vendor 不動（永久快取，內容不能變）
{
  const { strip, stripHtml, stripCss } = require('./strip-comments.cjs');
  let before = 0, after = 0;
  const put = (p, src, out) => { before += Buffer.byteLength(src); after += Buffer.byteLength(out); if (out !== src) fs.writeFileSync(p, out); };
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (path.relative(output, p) !== path.join('js', 'vendor')) walk(p); }
      else if (/\.m?js$/.test(e.name)) { const src = fs.readFileSync(p, 'utf8'); put(p, src, strip(src, path.relative(output, p))); }
      else if (/\.css$/.test(e.name)) { const src = fs.readFileSync(p, 'utf8'); put(p, src, stripCss(src, path.relative(output, p))); }
    }
  };
  for (const d of ['js', 'engine', 'css']) walk(path.join(output, d));
  const g = path.join(output, 'gym.html'), html = fs.readFileSync(g, 'utf8'); put(g, html, stripHtml(html, 'gym.html'));
  console.log(`拿掉註解和多的空白：${(before / 1048576).toFixed(1)}MB → ${(after / 1048576).toFixed(1)}MB`);
}

// Only API requests invoke Pages Functions. HTML, scripts, models and video
// stay on Cloudflare's static asset path and do not use the Workers quota.
fs.writeFileSync(
  path.join(output, '_routes.json'),
  `${JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }, null, 2)}\n`
);

// 12-09：有 404.html，Pages 找不到檔案時才會回 404；沒有的話會回首頁（200），
// 被 /assets/* 的一天快取存起來，之後檔案上線了也一直拿到假網頁（12-07、12-09 都發生過）。
// 另在 Cloudflare 快取規則設定 404 不快取。
fs.writeFileSync(path.join(output, '404.html'), `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>找不到頁面｜Play One</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d1b2a;color:#fff;font:16px/1.6 system-ui,sans-serif;text-align:center}a{color:#ffd23f}</style></head>
<body><main><h1>找不到這個頁面</h1><p><a href="/">回到 Play One 首頁</a></p></main></body></html>
`);

// 12-05 流量：Cloudflare 不會幫 .glb 壓縮，先壓好 .gz 放旁邊（js/glb-fetch.js 會先抓 .gz、瀏覽器自己解開）。
// VRoid 頭 2～2.7MB → 0.5～1MB，完全無損；*.min.glb 再小 20～30%
const zlib = require('node:zlib');
const gzList = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.glb$/.test(e.name) && (/\.min\.glb$|_cuts\.glb$|_feet\.glb$/.test(e.name) || path.basename(dir) === 'vroid')   /* 12-07：袖型模型也壓（js/avatar-real.js 改用 loadGlb） */) gzList.push(p);
  }
})(path.join(output, 'assets', 'models'));
let gzBefore = 0, gzAfter = 0;
for (const p of gzList) {
  const raw = fs.readFileSync(p), gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(p + '.gz', gz); gzBefore += raw.length; gzAfter += gz.length;
}
console.log(`模型 .gz：${gzList.length} 個，${(gzBefore / 1048576).toFixed(1)}MB → ${(gzAfter / 1048576).toFixed(1)}MB`);

// 12-09 資安：網頁裡直接寫的程式（<script>…</script>）只准跑「建置當下」這幾段 → 每段算指紋（sha256）寫進該頁的 CSP meta。
// 就算哪天名字、聊天之類的地方又有漏洞被塞進程式，瀏覽器也不會執行，偷不到玩家的登入狀態。
// 標頭的 CSP 還留著 'unsafe-inline'（給沒有 meta 的頁面），兩份規則瀏覽器會「都要符合」，所以有 meta 的頁面以 meta 為準。
// 注意：之後在 JS 用 innerHTML 寫 onclick="…" 這種寫法會被擋，要改成 addEventListener。
const crypto = require('node:crypto');
const SCRIPT_HOSTS = "'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://static.cloudflareinsights.com";
let cspPages = 0, cspScripts = 0;
for (const name of fs.readdirSync(output)) {
  if (!name.endsWith('.html')) continue;
  const file = path.join(output, name);
  let html = fs.readFileSync(file, 'utf8');
  const hashes = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]) || [])[1] || '';
    if (type && !/^(module|importmap|text\/javascript)$/i.test(type)) continue;   // application/json 這種是資料，不會執行
    // 瀏覽器讀 HTML 時會把 CRLF 變 LF 再算指紋
    hashes.add(`'sha256-${crypto.createHash('sha256').update(m[2].replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`);
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="script-src ${SCRIPT_HOSTS} ${[...hashes].join(' ')}; script-src-attr 'none'; worker-src 'self' blob:">`;   /* 12-11 沒寫 worker-src 會沿用 script-src、擋掉 blob: 背景程式 → 素材庫模型（Draco 解壓）解不開，球車、記分板等變成程式組的簡易版 */
  // 放在 <meta charset> 後面（charset 要留在檔案最前面）；沒有就放 <head> 後面
  const firstScript = html.search(/<script/i), cs = /<meta\s+charset[^>]*>/i.exec(html), hd = /<head[^>]*>/i.exec(html);
  const anchor = cs && (firstScript < 0 || cs.index < firstScript) ? cs : hd;   // gym.html 的 charset 在程式後面 → 放 <head> 後
  if (!anchor) throw new Error(`${name}：找不到 <head>，CSP 放不進去`);
  const end = anchor.index + anchor[0].length;
  if (html.slice(0, end).search(/<script/i) >= 0) throw new Error(`${name}：<head> 前面就有程式`);
  html = html.slice(0, end) + '\n' + meta + html.slice(end);
  fs.writeFileSync(file, html);
  cspPages++; cspScripts += hashes.size;
}
console.log(`CSP 指紋：${cspPages} 頁、${cspScripts} 段程式`);

// 12-11 比賽頁版本：sw.js 先問 gym-ver.txt，版本一樣就用玩家裝置上存著的比賽頁（每場省約 600 KB）。
//   版本＝最後的 gym.html 內容指紋（要放在所有改 gym.html 的步驟後面）；頁面裡也寫一份，sw.js 確認對得上才存
{
  const f = path.join(output, 'gym.html'), html = fs.readFileSync(f, 'utf8');
  const ver = require('node:crypto').createHash('sha256').update(html).digest('hex').slice(0, 24);
  const out = html.replace(/<head[^>]*>/i, (m) => `${m}<meta name="po-page-ver" content="${ver}">`);
  if (out === html) throw new Error('gym.html 找不到 <head>，比賽頁版本放不進去');
  fs.writeFileSync(f, out);
  fs.writeFileSync(path.join(output, 'gym-ver.txt'), ver + '\n');
  console.log('比賽頁版本：' + ver);
}

// 12-16 程式清單：sw.js 打開頁面時只抓這一個檔，對照每個 js／css／engine 檔的指紋，一樣就用玩家裝置上存著的
//   （以前每個檔都問一次「有沒有改」，大廳約 100 次、球館約 56 次，網路偶爾停 2～3 秒就整頁跟著等）。
//   要放在所有改 js 的步驟（錯誤紀錄版本號等）後面；js/vendor 路徑帶版本號、本來就永久快取，不列
{
  const files = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name), rel = '/' + path.relative(output, p).split(path.sep).join('/');
      if (e.isDirectory()) { if (rel !== '/js/vendor') walk(p); }
      else if (/\.(m?js|css)$/.test(e.name)) files[rel] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16);
    }
  };
  for (const d of ['js', 'css', 'engine']) walk(path.join(output, d));
  for (const d of ['js', 'css', 'engine']) if (!Object.keys(files).some((k) => k.startsWith('/' + d + '/'))) throw new Error('程式清單沒有 ' + d + ' 的檔案');
  fs.writeFileSync(path.join(output, 'code-ver.json'), JSON.stringify({ files }));
  console.log('程式清單：' + Object.keys(files).length + ' 個檔');
}

// 12-05：安全標頭（原本在 vercel.json，搬到 Cloudflare 時漏了）＋快取設定。
// assets：一天內直接用快取、之後背景更新；網址帶 ?v= 的檔案改版時換數字就會馬上抓新的。
// js/vendor：路徑本身帶版本號，永久快取。assets/data 每次都確認（資料常改）。
fs.writeFileSync(path.join(output, '_headers'), [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  // 12-07 資安：程式只能從自己的網站、jsdelivr（Ably 備援有鎖指紋）、cdnjs（地圖，有鎖指紋）、Cloudflare 訪客統計載入；別的網站塞進來的程式瀏覽器拒絕執行
  //   wasm-unsafe-eval＝模型解壓（meshopt、draco）要用 WebAssembly；worker blob:＝draco 解壓在背景執行緒
  "  Content-Security-Policy: script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://static.cloudflareinsights.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  '  X-Frame-Options: SAMEORIGIN',
  '/assets/*',
  '  Cache-Control: public, max-age=86400, stale-while-revalidate=604800',
  '/assets/data/*',
  '  ! Cache-Control',
  '  Cache-Control: public, max-age=0, must-revalidate',
  // 12-10 錯誤紀錄：Android 拿到 12-06 以前的 ball-look.js 配新程式（找不到 BALLS）→ 沒寫規則的 js／css／sw.js 會被給 4 小時快取，
  //   程式和樣式改成每次都問伺服器有沒有改（沒改只回很小的 304），跟 assets/data 一樣
  '/js/*',
  '  Cache-Control: public, max-age=0, must-revalidate',
  '/engine/*',
  '  Cache-Control: public, max-age=0, must-revalidate',
  '/css/*',
  '  Cache-Control: public, max-age=0, must-revalidate',
  '/sw.js',
  '  Cache-Control: public, max-age=0, must-revalidate',
  '/code-ver.json',
  '  Cache-Control: public, max-age=0, must-revalidate',
  '/js/vendor/*',
  '  ! Cache-Control',
  '  Cache-Control: public, max-age=31536000, immutable',
  ''
].join('\n'));

console.log(`Cloudflare Pages output ready: ${output}`);

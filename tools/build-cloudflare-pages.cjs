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
    else if (/\.glb$/.test(e.name) && (/\.min\.glb$|_cuts\.glb$/.test(e.name) || path.basename(dir) === 'vroid')   /* 12-07：袖型模型也壓（js/avatar-real.js 改用 loadGlb） */) gzList.push(p);
  }
})(path.join(output, 'assets', 'models'));
let gzBefore = 0, gzAfter = 0;
for (const p of gzList) {
  const raw = fs.readFileSync(p), gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(p + '.gz', gz); gzBefore += raw.length; gzAfter += gz.length;
}
console.log(`模型 .gz：${gzList.length} 個，${(gzBefore / 1048576).toFixed(1)}MB → ${(gzAfter / 1048576).toFixed(1)}MB`);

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
  '/js/vendor/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  ''
].join('\n'));

console.log(`Cloudflare Pages output ready: ${output}`);

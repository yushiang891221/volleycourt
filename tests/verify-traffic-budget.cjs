'use strict';
// 12-25 流量把關（使用者：「後面加入新的東西時也要確保他們的流量不會耗很多」）。不開瀏覽器，約 3 秒。
//   1. 玩家會下載的單一檔案太大 → 不過（先壓小；真的需要就登記，寫為什麼）
//   2. 玩家每次改版都要重抓的程式變太胖 → 不過（後台和獨立頁面的程式另外一個上限）
//   3. 新的資料庫呼叫、新的 fetch／WebSocket 沒登記 → 不過（登記時寫：多久一次、回多大）
// 名單在 tests/traffic-budget.json。登記用指令，不用手改：
//   node tests/verify-traffic-budget.cjs --add 名字 "多久一次、一次多大、為什麼需要"
//     名字＝畫面上印的那個（資料庫函式或表的名字、程式檔路徑、大檔路徑）
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const root = path.resolve(__dirname, '..'), FILE = path.join(__dirname, 'traffic-budget.json');
const B = JSON.parse(fs.readFileSync(FILE, 'utf8')), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (d, out = []) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/node_modules|^js\/vendor$|cloudflare-legacy/.test(p)) walk(p, out); } else out.push(p); } return out; };
const br = (s) => zlib.brotliCompressSync(Buffer.from(s), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }).length;   // Cloudflare 即時壓縮大約是這個等級
const KB = 1024, bad = [], note = [], reg = (n) => `\n      node tests/verify-traffic-budget.cjs --add ${n} "多久一次、一次多大、為什麼需要"`;

// ── 1. 大檔 ──（數字是 KB；平常的檔都在這以下）
const LIMIT = { '.mp4': 1500, '.webm': 1500, '.mp3': 2300, '.ogg': 2300, '.wav': 150, '.glb': 1500, '.jpg': 400, '.jpeg': 400, '.png': 300, '.webp': 400, '.json': 200, '.woff2': 200 }, OTHER = 300;
const unused = new Set([.../unusedAssets = new Set\(\[([\s\S]*?)\]\)/.exec(read('tools/build-cloudflare-pages.cjs'))[1].matchAll(/^\s*'([^']+)'/gm)].map((m) => m[1]));
const big = walk('assets').filter((f) => !unused.has(f)).map((f) => ({ f, kb: Math.ceil(fs.statSync(path.join(root, f)).size / KB) })).filter((x) => x.kb > (LIMIT[path.extname(x.f).toLowerCase()] || OTHER));
for (const { f, kb } of big) {
  const ok = B.大檔[f];
  if (!ok) bad.push(`${f} 有 ${kb} KB，這種檔平常不超過 ${LIMIT[path.extname(f).toLowerCase()] || OTHER} KB。先把這個檔壓小（影片、圖片、音樂重新存小一點）；壓過還是超過才登記：${reg(f)}`);
  else if (kb > ok.KB * 1.05) bad.push(`${f} 從 ${ok.KB} KB 變成 ${kb} KB 。先把這個檔壓小；真的要這麼大才重新登記：${reg(f)}`);
}

// ── 2. 程式（每次改版每個玩家都重抓）──
const { strip, stripHtml, stripCss } = require('../tools/strip-comments.cjs');
// 12-28 玩家從大廳、比賽都抓不到的程式（只有自己的網頁用）另外算一個上限，不佔「其他程式」。名單在 traffic-budget.json 的「非玩家程式」：檔 → 只有哪一頁用
// 12-29 翻譯（js/i18n/）只有選英文、日文的玩家才下載，另外算一個上限；兩個加起來跟以前的 880 一樣。大小都照打包後的樣子量（拿掉註解和多的空白）
const all = [...walk('js'), ...walk('engine')].filter((f) => /\.m?js$/.test(f)), own = B.非玩家程式, lang = (f) => f.startsWith('js/i18n/'), sizeOf = (l) => l.reduce((t, f) => t + br(strip(read(f), f)), 0);
{ // 從玩家的頁面一路追（名字出現就算抓得到，寧可多算），追到名單裡的檔就要改回去算
  const seen = new Set(), todo = ['index.html', 'gym.html', 'privacy.html', 'sw.js'].map((f) => [f, read(f).replace(/<!--[\s\S]*?-->/g, '')]);
  while (todo.length) { const [from, t] = todo.pop(); for (const page of new Set(Object.values(own))) if (new RegExp(`(?<![\\w-])${page.replace(/\./g, '\\.')}`).test(t)) bad.push(`${from} 連到 ${page}，玩家走得到了。把那一頁用的檔從「非玩家程式」拿掉`); for (const f of all) if (!seen.has(f) && new RegExp(`(?<![\\w-])${path.basename(f).replace(/\./g, '\\.')}`).test(t)) { seen.add(f); if (own[f]) bad.push(`${from} 會用到 ${f}，玩家抓得到了。把它從 tests/traffic-budget.json 的「非玩家程式」拿掉，算回「其他程式」`); todo.push([f, strip(read(f), f)]); } }
  for (const [f, page] of Object.entries(own)) if (!all.includes(f) || !read(page).includes(f)) bad.push(`「非玩家程式」的 ${f} 不見了，或 ${page} 已經不用它。更新 tests/traffic-budget.json 的名單`);
}
const code = { 比賽頁: br(stripHtml(read('gym.html'), 'gym.html')), 其他程式: sizeOf(all.filter((f) => !own[f] && !lang(f))), 翻譯: sizeOf(all.filter(lang)), 非玩家程式: sizeOf(Object.keys(own)), 樣式: walk('css').filter((f) => f.endsWith('.css')).reduce((t, f) => t + br(stripCss(read(f), f)), 0) };
for (const [k, n] of Object.entries(code)) { const kb = Math.round(n / KB); note.push(`${k} ${kb}／${B.程式上限KB[k]} KB`); if (kb > B.程式上限KB[k]) bad.push(`${k} 壓縮後 ${kb} KB，超過上限 ${B.程式上限KB[k]} KB 。這是每個玩家每次改版都要重抓的。看這次加了什麼：長的資料、圖片移到 assets/，要用的時候再載。真的都是必要的程式，請流量部門改 tests/traffic-budget.json 的「程式上限KB」`); }

// ── 3. 連線 ──：資料庫檔案裡有的函式和表，程式裡用字串叫到的
const sql = walk('supabase').filter((f) => f.endsWith('.sql')).map(read).join('\n');
const names = (re) => new Set([...sql.matchAll(re)].map((m) => m[1].toLowerCase()));
const fns = names(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?([a-z_0-9]+)/gi), tables = names(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_0-9]+)/gi);
const src = [...walk('js'), ...walk('src/gym'), ...walk('engine'), ...walk('functions'), ...walk('server')].filter((f) => /\.m?js$/.test(f) && f !== 'server/match/game-core.mjs'), used = new Map(), nets = {};
for (const f of src) {
  const t = strip(read(f), f), add = (n) => { if (!used.has(n)) used.set(n, f); };
  for (const m of t.matchAll(/(['"`])([a-z][a-z_0-9]{3,})\1/g)) if (fns.has(m[2]) && m[2].includes('_')) add(m[2]);
  for (const m of t.matchAll(/\brpc\(\s*['"`]([a-z_0-9]+)/g)) add(m[1]);
  for (const m of t.matchAll(/\bcall\(\s*['"`]([a-z_0-9]+)/g)) if (fns.has(m[1])) add(m[1]);
  for (const m of t.matchAll(/(?:\.from\(\s*['"`]|\/rest\/v1\/|\bdb\(\s*['"`])([a-z_0-9]+)/g)) if (tables.has(m[1])) add('表:' + m[1]);
  const n = (t.match(/(?<![.\w])fetch\(|new WebSocket\(|new EventSource\(|\.sendBeacon\(|\.channel\(/g) || []).length; if (n) nets[f] = n;
}
for (const [n, f] of used) if (!B.資料庫[n]) bad.push(`${f} 多了一種資料庫呼叫 ${n.replace('表:', '資料表 ')}，還沒登記。先想能不能少叫：定時的不要比 2 分鐘快，讀過的先記著。想好再登記：${reg(n)}`);
for (const [f, n] of Object.entries(nets)) if (n > (B.連線[f]?.處 || 0)) bad.push(`${f} 多了 ${n - (B.連線[f]?.處 || 0)} 處會連到網路（fetch、WebSocket 之類），還沒登記。先確認抓過的有存著、不會一直重抓。想好再登記：${reg(f)}`);

if (process.argv[2] === '--add') {
  const [, , , n, why] = process.argv, b = big.find((x) => x.f === n);
  if (!n || !why || [...why].length < 6) { console.log('用法：node tests/verify-traffic-budget.cjs --add 名字 "多久一次、一次多大、為什麼需要"'); process.exit(1); }
  if (b) B.大檔[n] = { KB: b.kb, 為什麼: why }; else if (used.has(n)) B.資料庫[n] = why; else if (nets[n]) B.連線[n] = { 處: nets[n], 做什麼: why }; else { console.log(`找不到 ${n}（名字要跟檢查印的一樣）`); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify(B, null, 1) + '\n'); console.log(`登記好了：${n}。把 tests/traffic-budget.json 一起提交`); process.exit(0);
}
if (process.argv[2] === '--dump') { console.log(JSON.stringify({ big, used: [...used], nets, code })); process.exit(0); }
if (bad.length) { console.log(`FAIL 流量把關：${bad.length} 項會讓玩家多花流量，處理完再推`); bad.forEach((x, i) => console.log(`${i + 1}. ${x}`)); console.log('登記會寫進 tests/traffic-budget.json，跟你改的程式一起提交；提交訊息也寫一句為什麼需要。'); process.exit(1); }
console.log(`NOTE 流量把關：${note.join('、')}；大檔 ${big.length} 個、資料庫呼叫 ${used.size} 種、會連線的檔 ${Object.keys(nets).length} 個都登記過`);
console.log('PASS');

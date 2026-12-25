'use strict';
// 12-25 流量把關（使用者：「後面加入新的東西時也要確保他們的流量不會耗很多」）。不開瀏覽器，約 3 秒。
//   1. 玩家會下載的單一檔案太大 → 不過（先壓小；真的需要就登記，寫為什麼）
//   2. 玩家每次改版都要重抓的程式變太胖 → 不過
//   3. 新的資料庫呼叫、新的 fetch／WebSocket 沒登記 → 不過（登記時寫：多久一次、回多大）
// 名單在 tests/traffic-budget.json。登記用指令，不用手改：
//   node tests/verify-traffic-budget.cjs --add 名字 "多久一次、回多大、為什麼"
//     名字＝畫面上印的那個（資料庫函式或表的名字、程式檔路徑、大檔路徑）
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const root = path.resolve(__dirname, '..'), FILE = path.join(__dirname, 'traffic-budget.json');
const B = JSON.parse(fs.readFileSync(FILE, 'utf8')), read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (d, out = []) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) { if (!/node_modules|^js\/vendor$|cloudflare-legacy/.test(p)) walk(p, out); } else out.push(p); } return out; };
const br = (s) => zlib.brotliCompressSync(Buffer.from(s), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }).length;   // Cloudflare 即時壓縮大約是這個等級
const KB = 1024, bad = [], note = [];

// ── 1. 大檔 ──（數字是 KB；平常的檔都在這以下）
const LIMIT = { '.mp4': 1500, '.webm': 1500, '.mp3': 2300, '.ogg': 2300, '.wav': 150, '.glb': 1500, '.jpg': 400, '.jpeg': 400, '.png': 300, '.webp': 400, '.json': 200, '.woff2': 200 }, OTHER = 300;
const unused = new Set([.../unusedAssets = new Set\(\[([\s\S]*?)\]\)/.exec(read('tools/build-cloudflare-pages.cjs'))[1].matchAll(/^\s*'([^']+)'/gm)].map((m) => m[1]));
const big = walk('assets').filter((f) => !unused.has(f)).map((f) => ({ f, kb: Math.ceil(fs.statSync(path.join(root, f)).size / KB) })).filter((x) => x.kb > (LIMIT[path.extname(x.f).toLowerCase()] || OTHER));
for (const { f, kb } of big) {
  const ok = B.大檔[f];
  if (!ok) bad.push(`${f} 有 ${kb} KB，這種檔平常不超過 ${LIMIT[path.extname(f).toLowerCase()] || OTHER} KB → 先壓小；不能再小就登記`);
  else if (kb > ok.KB * 1.05) bad.push(`${f} 從 ${ok.KB} KB 變成 ${kb} KB → 先壓小；真的要這麼大就重新登記`);
}

// ── 2. 程式（每次改版每個玩家都重抓）──
const { strip, stripHtml } = require('../tools/strip-comments.cjs');
const code = { 比賽頁: br(stripHtml(read('gym.html'), 'gym.html')), 其他程式: [...walk('js'), ...walk('engine')].filter((f) => /\.m?js$/.test(f)).reduce((t, f) => t + br(strip(read(f), f)), 0), 樣式: walk('css').filter((f) => f.endsWith('.css')).reduce((t, f) => t + br(read(f)), 0) };
for (const [k, n] of Object.entries(code)) { const kb = Math.round(n / KB); note.push(`${k} ${kb}／${B.程式上限KB[k]} KB`); if (kb > B.程式上限KB[k]) bad.push(`${k} 壓縮後 ${kb} KB，超過上限 ${B.程式上限KB[k]} KB → 大的資料改放 assets 要用再載；真的該加就請流量部門調上限`); }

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
for (const [n, f] of used) if (!B.資料庫[n]) bad.push(`新的資料庫呼叫 ${n}（${f}）→ 登記多久一次、回多大。定時的不要比 2 分鐘快，能跟心跳一起帶回來更好`);
for (const [f, n] of Object.entries(nets)) if (n > (B.連線[f]?.處 || 0)) bad.push(`${f} 有 ${n} 處會連線（登記 ${B.連線[f]?.處 || 0} 處）→ 登記多久一次、抓多大`);

if (process.argv[2] === '--add') {
  const [, , , n, why] = process.argv, b = big.find((x) => x.f === n);
  if (!n || !why || [...why].length < 6) { console.log('用法：node tests/verify-traffic-budget.cjs --add 名字 "多久一次、回多大、為什麼"'); process.exit(1); }
  if (b) B.大檔[n] = { KB: b.kb, 為什麼: why }; else if (used.has(n)) B.資料庫[n] = why; else if (nets[n]) B.連線[n] = { 處: nets[n], 做什麼: why }; else { console.log(`找不到 ${n}（名字要跟檢查印的一樣）`); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify(B, null, 1) + '\n'); console.log(`登記好了：${n}。把 tests/traffic-budget.json 一起提交`); process.exit(0);
}
if (process.argv[2] === '--dump') { console.log(JSON.stringify({ big, used: [...used], nets, code })); process.exit(0); }
if (bad.length) { console.log(`FAIL 流量把關 ${bad.length} 項：`); for (const x of bad) console.log('  - ' + x); console.log('登記：node tests/verify-traffic-budget.cjs --add 名字 "多久一次、回多大、為什麼"'); process.exit(1); }
console.log(`NOTE 流量把關：${note.join('、')}；大檔 ${big.length} 個、資料庫呼叫 ${used.size} 種、會連線的檔 ${Object.keys(nets).length} 個都登記過`);
console.log('PASS');

'use strict';
// 整個遊戲不准有 emoji（使用者 2026-12-24「整個遊戲嚴禁emoji」）。不開瀏覽器，幾秒跑完。
//   掃會上線的檔案：網頁、js、css、src/gym、伺服器、雲端函式。註解、測試檔、只有自己人用的管理平台（admin）不算。
//   直接寫的、用編碼寫的（\u{1F…}、\uD83D\uDE00、&#128…;、CSS 的 "\1F3D0"）都抓。
//   單色文字符號（✓ ✕ ★ ☆ ☰ ➜）可以用；⚙ ⚠ ⚡ ✉ ☁ ▶ ⏸ ↔ 在手機上會變彩色 → 畫圖示：js/ui-icons.js。
//   真的非留不可（像認舊資料）→ 寫進 js/emoji-compat.js，只有那個檔不檢查。
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const acorn = require(path.resolve(__dirname, '../server/node_modules/acorn'));
const root = path.resolve(__dirname, '..');

const OK = /[0-9#*©®™]/u;   // 這幾個在標準裡也算 emoji，但平常就是字
const isEmoji = (ch) => (/\p{Emoji}/u.test(ch) && !OK.test(ch)) || /[\u{20E3}\u{1F000}-\u{1FAFF}\u{E0020}-\u{E007F}]/u.test(ch);
const SKIP = new Set(['js/emoji-compat.js']);

const blank = (s) => s.replace(/[^\n]/g, ' ');
// 註解換成空白（行數不變）
function noCommentJs(src, name) {
  const out = [], comments = []; let at = 0;
  const opt = { ecmaVersion: 'latest', allowHashBang: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, onComment: comments };
  let ok = false;
  for (const sourceType of ['module', 'script']) { comments.length = 0; try { acorn.parse(src, { ...opt, sourceType }); ok = true; break; } catch { /* 換另一種 */ } }
  if (!ok) {   // src/gym/game 是切成好幾段再接起來的，單獨一段看不懂 → 只拿掉整行註解和行尾「 // 」
    return src.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[\s;{}),])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length)));
  }
  for (const c of comments) { out.push(src.slice(at, c.start), blank(src.slice(c.start, c.end))); at = c.end; }
  return out.join('') + src.slice(at);
}
const noCommentCss = (s) => s.replace(/\/\*[\s\S]*?\*\//g, blank);
function noCommentHtml(s, name) {
  return s.replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, b, c) => a + noCommentCss(b) + c)
    .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, b, c) => a + (b.trim() && !/json|importmap/i.test(a) ? noCommentJs(b, name) : b) + c);
}
// 編碼寫的還原成字（不改行數）
const chr = (n) => { try { return String.fromCodePoint(n); } catch { return ''; } };
const decode = (s, ext) => s
  .replace(/\[(?:\\{1,2}u\{[0-9a-f]+\}-?)+\]/gi, '')   // 「擋掉表情符號」的比對範圍（js/auth.js、js/profanity.js）不算
  .replace(/\\u\{([0-9a-f]+)\}/gi, (m, h) => chr(parseInt(h, 16)))
  .replace(/\\u(d[89ab][0-9a-f]{2})\\u(d[c-f][0-9a-f]{2})/gi, (m, a, b) => String.fromCharCode(parseInt(a, 16), parseInt(b, 16)))
  .replace(/\\u([0-9a-f]{4})/gi, (m, h) => (/^d[89a-f]/i.test(h) ? m : chr(parseInt(h, 16))))
  .replace(/&#x([0-9a-f]+);?/gi, (m, h) => chr(parseInt(h, 16)))
  .replace(/&#(\d{3,});?/g, (m, d) => chr(+d))
  .replace(ext === '.js' ? /(?!)/g : /\\([0-9a-f]{4,6})\b/gi, (m, h) => chr(parseInt(h, 16)));

function scan(rel, src) {
  const ext = path.extname(rel).replace(/^\.[mc]js$/, '.js');
  const text = decode(ext === '.js' ? noCommentJs(src, rel) : ext === '.css' ? noCommentCss(src) : ext === '.html' ? noCommentHtml(src, rel) : src, ext);
  const hits = [];
  text.split('\n').forEach((line, i) => {
    const got = [...line].filter(isEmoji);
    if (got.length) { const at = line.indexOf(got[0]); hits.push({ rel, line: i + 1, got: [...new Set(got)].join(' '), near: line.slice(Math.max(0, at - 40), at + 40).trim() }); }
  });
  return hits;
}
module.exports = { scan, isEmoji };

if (require.main === module) {
  // 先確定檢查本身抓得到
  const must = { 'a.js': ["x='\u{1F3D0}'", "x='\\u{1F3D0}'", "x='\\uD83C\\uDFD0'", "x='&#127952;'", "x='\u2699'", "x='\u25B6'"], 'a.css': ['a{content:"\\1F3D0"}'], 'a.html': ['<b>&#x1F3D0;</b>'] };
  for (const [f, list] of Object.entries(must)) for (const s of list) if (!scan(f, s).length) { console.error('檢查本身壞了，沒抓到：' + s); process.exit(1); }
  for (const s of ["x='✓ ✕ ★ ☆ ☰ ➜ → 123 #'", "x=1 // \u{1F3D0}", "/* \u{1F3D0} */ x=1"]) if (scan('a.js', s).length) { console.error('檢查本身壞了，誤抓：' + s); process.exit(1); }

  let files;
  const want = /^(index|gym|privacy|ops|character-creator|avatar-real|toy-preview)\.html$|^manifest\.webmanifest$|^sw\.js$|^(js|css|src|engine|api|functions|server)\/.*\.(js|mjs|cjs|css|html|json)$|^assets\/.*\.(svg|json|txt)$/;
  try { files = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n'); }
  catch { files = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = d ? d + '/' + e.name : e.name; if (e.isDirectory()) { if (!/^(node_modules|\.git|tests|docs|assets|art|dist.*)$/.test(e.name)) walk(p); } else files.push(p); } }; walk(''); }
  files = files.filter((f) => want.test(f) && !SKIP.has(f) && !/(^|\/)(node_modules|vendor|tests?)\//.test(f) && !/\.test\.|package(-lock)?\.json$/.test(f) && fs.existsSync(path.join(root, f)));
  if (files.length < 150) { console.error('只找到 ' + files.length + ' 個檔，檢查清單不對'); process.exit(1); }
  const hits = files.flatMap((f) => scan(f, fs.readFileSync(path.join(root, f), 'utf8')));
  if (hits.length) {
    console.error(`有 ${hits.length} 行寫了 emoji（遊戲裡一律不准）。拿掉，或改用 js/ui-icons.js 的線條圖示：`);
    for (const h of hits.slice(0, +process.env.MAX || 60)) console.error(`  ${h.rel}:${h.line}  ${h.got}  ${h.near}`);
    process.exit(1);
  }
  console.log(`通過：${files.length} 個檔都沒有 emoji`);
}

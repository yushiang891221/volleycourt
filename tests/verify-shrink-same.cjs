'use strict';
// 12-29 打包時拿掉註解和多的空白（tools/strip-comments.cjs），玩家拿到的要跟原始碼一樣：
//   1. 樣式：css/ 每個檔＋比賽頁裡的 <style>，縮小前後都給真的瀏覽器讀，一條一條規則、一個一個設定比
//   2. 程式：容易黏錯的寫法（+ +、return /x/、1 .toString()…）縮了還是同一件事；行數不變，錯誤紀錄才對得到原始碼
// 用法：node tests/verify-shrink-same.cjs   （會開無畫面瀏覽器約 5 秒，在自己電腦跑要先拿 交接/重工作.lock）
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), { strip, stripHtml, stripCss } = require('../tools/strip-comments.cjs'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// ── 程式 ──
for (const [src, want] of [['x = a + +b - -c', 'x=a+ +b- -c'], ['x = a++ + b', 'x=a++ +b'], ['return /x/.test(y) / 2', 'return/x/.test(y)/ 2'], ['x = /a/ in b', 'x=/a/ in b'], ['1 .toString()', '1 .toString()'],
  ['`a ${ b } c`', '`a ${b} c`'], ["x = 'a  // b'", "x='a  // b'"], ['a // 註\n  ++b', 'a\n++b'], ['return // 註\n  x', 'return\nx'], ['let /* 註 */ a', 'let a'], ['/*! @license A  B */  a', '/*! @license A  B */  a']]) assert.equal(strip(src), want);
assert(/< !/.test(strip('x = a < !--b')) || !strip('x = a < !--b').includes('<!--'), '「<!--」在網頁裡會變成註解');
const gym = read('gym.html'), gym2 = stripHtml(gym, 'gym.html'); assert.equal(gym2.split('\n').length, gym.split('\n').length, '比賽頁行數變了，錯誤紀錄會對不到原始碼');
assert.throws(() => stripCss('a { content: "x'), /讀不懂/); assert.throws(() => stripCss('a { } /* 沒關'), /讀不懂/);

// ── 樣式 ──
const styles = (html) => { const out = []; html.replace(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, t, b) => { if (/style/i.test(t)) out.push(b); return ''; }); return out; };
const pairs = fs.readdirSync(path.join(root, 'css')).filter((f) => f.endsWith('.css')).map((f) => ['css/' + f, read('css/' + f), stripCss(read('css/' + f), f)]);
{ const a = styles(gym), b = styles(gym2); assert(a.length >= 2 && a.length === b.length, '比賽頁的 <style> 少了'); a.forEach((s, i) => pairs.push([`gym.html 第 ${i + 1} 段樣式`, s, b[i]])); }
pairs.push(['容易黏錯的寫法', 'a :hover , b:not( .c ) > d + e{ width : calc( 1px + 2px ) ; --x: ; --y: { p q } ; margin:0 -1px;background:url( a.png ) no-repeat }\n@media ( min-width : 1px ) and ( max-width:2px ){ .\\31 0 { content:"a  ;  /* b */" } }']); pairs.at(-1).push(stripCss(pairs.at(-1)[1]));
const wrong = ['a :hover{color:red}', 'a:hover{color:red}'];   // 故意弄錯的一組：一定要比得出來

const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } }, sl = (ms) => new Promise((r) => setTimeout(r, ms));
// 在瀏覽器裡跑：把規則攤平成一行一條（@media 等照層數往下）。用到 var() 的設定瀏覽器會照原文還回來，所以引號外面逗號旁邊的空白不算
function diff(pairs) {
  const same = (v) => v.split(/("[^"]*"|'[^']*')/).map((s, i) => i % 2 ? s : s.replace(/\s*([{};,])\s*/g, '$1').replace(/\s+/g, ' ')).join('').trim();
  const flat = (css) => { const el = document.createElement('style'); el.textContent = css; document.head.append(el); const out = [];
    (function go(rules, pre) { for (const r of rules) { const head = pre + (r.cssRules && r.cssRules.length ? r.cssText.slice(0, r.cssText.indexOf('{')) : '');
      if (r.style) for (const k of r.style) out.push(`${pre}${r.selectorText || r.keyText || r.cssText.split('{')[0]} | ${k}: ${same(r.style.getPropertyValue(k))} ${r.style.getPropertyPriority(k)}`); else if (!r.cssRules) out.push(pre + r.cssText);
      out.push(pre + '#' + r.constructor.name); if (r.cssRules) go(r.cssRules, head + ' > '); } })(el.sheet.cssRules, ''); el.remove(); return out; };
  return pairs.map(([name, a, b]) => { const x = flat(a), y = flat(b), i = x.findIndex((s, i) => s !== y[i]); return { name, n: x.length, bad: x.length !== y.length || i >= 0 ? [x.length, y.length, x[i], y[i]] : null }; });
}
(async () => {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'shrink-same-')); let br, ws;
  try {
    br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-gpu', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
    if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
    let tg = null; for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(200); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
    if (!tg) throw new Error('無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    const res = await new Promise((r) => { ws.onmessage = (m) => r(JSON.parse(m.data)); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `(${diff})(${JSON.stringify([...pairs, ['故意弄錯', ...wrong]])})` } })); });
    if (res.error || res.result.exceptionDetails) throw new Error(JSON.stringify(res.error || res.result.exceptionDetails).slice(0, 500));
    const list = res.result.result.value; assert(list.pop().bad, '故意弄錯的沒比出來，這支檢查沒用了');
    const total = list.reduce((t, x) => t + x.n, 0), bad = list.filter((x) => x.bad);
    bad.forEach((x) => console.log(`FAIL ${x.name}：`, JSON.stringify(x.bad))); assert(total > 5000, `只比了 ${total} 條，漏了`);
    if (bad.length) { console.log('縮小後樣式不一樣，看 tools/strip-comments.cjs 的 stripCss'); process.exitCode = 1; } else console.log(`PASS 打包縮小前後一樣：樣式 ${list.length} 份、${total} 條設定，程式行數不變`);
  } catch (e) { console.log('FAIL ' + e.message); process.exitCode = 1; } finally { try { ws.close(); } catch (_) { /* 沒開 */ } if (br) kill(br); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) { /* 晚點系統清 */ } }
})();

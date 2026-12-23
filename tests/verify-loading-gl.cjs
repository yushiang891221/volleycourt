'use strict';
// 12-23 手機當掉：進場載入畫面（js/match-loading.js）在手機、平板畫完人物就要把 3D 還給手機（以前跟球場各開一份、疊到進場）
//   無畫面瀏覽器真的開 2 對 2、6 對 6：數還活著的 3D 有幾份；補外觀、轉向後要重畫得出來、顏色一樣、畫完又還掉；電腦照舊留到關掉
//   用法：node tests/verify-loading-gl.cjs [存截圖的資料夾]
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = path.resolve(__dirname, '..'), shots = process.argv[2];
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const im = fs.readFileSync(path.join(root, 'gym.html'), 'utf8').match(/<script type="importmap"[^>]*>[\s\S]*?<\/script>/)[0];
const page = (coarse) => `<!doctype html><meta charset="utf-8">${im}<style>html,body{margin:0;height:100%;background:#111}#r{position:fixed;inset:0}</style><div id="r"></div><script>
const mm = window.matchMedia.bind(window); window.matchMedia = (q) => /pointer:\\s*coarse/.test(q) ? { matches: ${coarse}, addEventListener() {}, addListener() {} } : mm(q);
window.errs = []; addEventListener('error', (e) => errs.push(e.message)); addEventListener('unhandledrejection', (e) => errs.push(String(e.reason)));
window.gls = []; const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = g0.call(this, k, ...a); if (/webgl/.test(k) && c && !gls.includes(c)) gls.push(c); return c; };
window.live = () => gls.filter((c) => !c.isContextLost()).length;
// 兩張人物畫布：有東西的格子數、平均顏色
window.look = () => ['home', 'away'].map((t) => { const c = document.querySelector('.ml-team.' + t), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 28) if (d[i + 3] > 200) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; } return { w: c.width, h: c.height, n: +(n / (d.length / 28) * 100).toFixed(2), rgb: n ? [r / n | 0, g / n | 0, b / n | 0] : null }; });
</script><script type="module">
import { mountMatchLoading } from '/js/match-loading.js'; import { aiLook } from '/js/appearance.js';
window.go = async (n) => { const P = (t, k) => ({ name: '球員' + t + k, look: t && !k ? null : aiLook('t' + t + k), id: 'x' + t + k }); window.ml = await mountMatchLoading(document.getElementById('r'), { teams: [0, 1].map((t) => Array.from({ length: n }, (_, k) => P(t, k))), tips: ['提示一', '提示二'] }); window.lk = aiLook('late'); return 1; };
window.ready = 1;
</script>`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/t-phone' || u === '/t-pc') { r.writeHead(200, { 'content-type': MIME['.html'] }); return r.end(page(u === '/t-phone')); }
  const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
});
function findBrowser() {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) { try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* 找下一個 */ } }
  return null;
}
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
let br, ws, prof;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const exe = findBrowser(); if (!exe) throw Error('找不到 Chrome／Edge（可以用 CHROME_PATH 指定）');
  let tg; for (let n = 0; n < 3 && !tg; n++) {
    prof = fs.mkdtempSync(path.join(os.tmpdir(), 'loading-gl-'));
    const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--window-size=844,390', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true }); try { os.setPriority(br.pid, os.constants.priority.PRIORITY_LOW); } catch { /* 沒關係 */ }
    for (let i = 0; i < 120 && !tg; i++) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* 還沒好 */ } }
    if (!tg) br.kill();
  }
  if (!tg) throw Error('無畫面瀏覽器沒開起來');
  ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (s) => { const r = await cmd('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw Error(r.result.exceptionDetails.exception?.description || '頁面錯誤'); return r.result?.result?.value; };
  const until = async (s, sec = 60) => { for (let i = 0; i < sec * 5; i++) { if (await ev(s)) return true; await sl(200); } return false; };
  await cmd('Page.enable');
  const size = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const shot = async (n) => { if (!shots) return; const r = await cmd('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from(r.result.data, 'base64')); };
  const near = (a, b, d) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= d);
  const open = async (u, n) => { await size(844, 390); await cmd('Page.navigate', { url: base + u }); if (!await until('window.ready === 1')) throw Error('頁面沒載好'); await ev(`go(${n})`); };

  for (const n of process.env.ONLY_FAIL ? [] : [2, 6]) {
    const nm = n === 2 ? '2 對 2' : '6 對 6';
    await open('/t-phone', n); const a = await ev('look()');
    ok(a[0].n > 1 && a[1].n > 0.5, `手機 ${nm}：人物有畫出來 ${JSON.stringify(a)}`);
    ok(await until('live() === 0', 10), `手機 ${nm}：畫完 3D 就還掉（還活著 ${await ev('live()')} 份）`);
    const b = await ev('look()'); ok(JSON.stringify(a) === JSON.stringify(b), '還掉之後畫面還在'); await shot(`phone-${n}-1`);
    await ev('ml.relayout()'); const c = await ev('look()'); ok(near(c[0].rgb, a[0].rgb, 3) && Math.abs(c[0].n - a[0].n) < 0.3, `重開 3D 再畫一次顏色一樣（${a[0].rgb} → ${c[0].rgb}）`);
    await until('live() === 0', 10);
    await ev('ml.setLook(1, 0, lk)'); await until(`look()[1].n > ${a[1].n} + 0.3`, 20); const d = await ev('look()');
    ok(d[1].n > a[1].n + 0.3, `晚到的外觀補得上（對手佔畫面 ${a[1].n}% → ${d[1].n}%）`); ok(await until('live() === 0', 10), '補完又還掉'); await shot(`phone-${n}-2`);
    await size(740, 360); await until('look()[0].w === 740', 15); const e = await ev('look()'); ok(e[0].w === 740 && e[0].n > 1 && near(e[0].rgb, d[0].rgb, 8), '畫面大小變了：重畫、顏色正常'); ok(await until('live() === 0', 10), '重畫完又還掉'); await shot(`phone-${n}-3`);
    await ev('ml.relayout(); ml.destroy(); 1'); await sl(300); ok(await ev('live()') === 0 && await ev(`!document.querySelector('.ml')`), '正在畫的時候關掉：也全部還掉');
    const er = await ev('errs'); ok(!er.length, '沒有錯誤 ' + er.join('｜'));
    console.log('  前後一共開了', await ev('gls.length'), '次 3D');
  }
  // 真的遊戲頁、手機 3D 開不起來：要看得到整句「關掉再開」
  {
    const nm = '體驗場', qs = 'site=bs-shenjing&trial=1';   // 其他模式要登入，開不到；提示是同一塊
    await size(740, 360); await cmd('Page.navigate', { url: base + '/privacy.html' }); await sl(400);
    const sc = await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `const g0 = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g0.call(this, k, ...a); };` });
    await cmd('Page.navigate', { url: base + '/gym.html?' + qs });
    const seen = await until(`(() => { const p = document.getElementById('entry-fail'); if (!p || p.hidden) return false; const r = p.getBoundingClientRect(); return p.textContent.includes('請把瀏覽器整個關掉，再重新打開') && r.width > 200 && r.left >= 0 && r.right <= innerWidth && p.scrollWidth <= p.clientWidth && document.elementFromPoint(innerWidth / 2, innerHeight / 2) === p; })()`, 60);
    ok(seen, `${nm}：3D 開不起來時，整句提示看得到、在最上層`); if (!seen) console.log('  現在', await ev(`location.href + '｜' + (document.getElementById('entry-fail')?.outerHTML || '沒有') + '｜' + document.getElementById('entry-stage')?.textContent`));
    await shot('phone-fail'); await cmd('Page.removeScriptToEvaluateOnNewDocument', { identifier: sc.result.identifier });
  }
  await open('/t-pc', 2); await sl(2500); const p = await ev('look()'); ok(await ev('live()') === 1 && p[0].n > 1, '電腦：照舊留著 3D、人物有畫'); await ev('ml.destroy(); 1'); ok(await ev('live()') === 0 && !(await ev('errs')).length, '電腦：關掉時還掉、沒有錯誤');
})().catch((e) => { console.log('FAIL ' + (e.stack || e)); bad++; }).finally(async () => { try { ws?.close(); } catch { /* 沒關係 */ } try { br?.kill(); } catch { /* 沒關係 */ } server.close(); await sl(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* 沒關係 */ } console.log(bad ? 'FAIL ' + bad : 'PASS verify-loading-gl'); process.exit(bad ? 1 : 0); });

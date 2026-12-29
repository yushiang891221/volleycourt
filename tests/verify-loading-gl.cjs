'use strict';
// 12-23 手機當掉：進場載入畫面（js/match-loading.js）在手機、平板畫完人物就要把 3D 還給手機（以前跟球場各開一份、疊到進場）；12-24 改成場地照片＋兩隊看板，只畫頭像，電腦也畫完就還
//   無畫面瀏覽器真的開 2 對 2、6 對 6：數還活著的 3D 有幾份；晚到的外觀補得上、畫完又還掉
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
// 每個人的頭像：有東西的比例、平均顏色（照隊伍、第幾個排）
window.look = () => [...document.querySelectorAll('.ml-av canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 28) if (d[i + 3] > 200) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; } return { n: +(n / (d.length / 28) * 100).toFixed(1), rgb: n ? [r / n, g / n, b / n].map(Math.round) : null }; });
</script><script type="module">
import { mountMatchLoading, loadingMap, roomLoading } from '/js/match-loading.js'; import { aiLook } from '/js/appearance.js'; window.loadingMap = loadingMap;
window.go = async (n) => { const P = (t, k) => ({ name: '球員' + t + k, look: t && !k ? null : aiLook('t' + t + k), id: 'x' + t + k }); window.ml = await mountMatchLoading(document.getElementById('r'), n ? { map: 'snow', mode: '積分賽', title: '對戰', teams: [0, 1].map((t) => Array.from({ length: n }, (_, k) => P(t, k))), tips: ['提示一', '提示二'] } : { solo: true, code: 'K7Q2', ...roomLoading('K7Q2', null) }); window.lk = aiLook('late'); return 1; };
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

  for (const [u, dev] of process.env.ONLY_FAIL ? [] : [['/t-phone', '手機'], ['/t-pc', '電腦']]) for (const n of [2, 6]) {
    const nm = `${dev} ${n} 對 ${n}`;
    await open(u, n); ok(await ev(`document.querySelectorAll('.ml-plate').length === ${n * 2} && document.querySelector('.ml-title').textContent === '對戰'`), `${nm}：頭像還沒畫，看板和模式介紹就先出來`);
    await ev('ml.heads()'); const a = await ev('look()');
    ok(a.length === n * 2 && a.every((x, i) => (i === n ? x.n === 0 : x.n > 15)), `${nm}：頭像都有畫，還不知道外觀的那個先空著 ${JSON.stringify(a.map((x) => x.n))}`);
    ok(new Set(a.filter((x) => x.rgb).map((x) => x.rgb.join())).size > n, `${nm}：每個人的頭像不一樣`);
    ok(await until('live() === 0', 10), `${nm}：畫完 3D 就還掉（還活著 ${await ev('live()')} 份）`); await shot(`${u.slice(3)}-${n}-1`);
    await ev('ml.setLook(1, 0, lk)'); const d = await ev('look()'); ok(d[n].n > 15 && JSON.stringify(d.filter((_, i) => i !== n)) === JSON.stringify(a.filter((_, i) => i !== n)), `${nm}：晚到的外觀補得上、別人的不變`); ok(await until('live() === 0', 10), '補完又還掉');
    if (n === 2) {   // 12-25 外觀先到、自己的球衣晚到：同一個外觀也要重畫；都一樣就不重畫
      await ev(`window.rankedPeerTj = () => 'j10049h707203'; window.glN = gls.length; ml.setLook(1, 0, lk)`); const j = await ev('look()'); ok(JSON.stringify(j[n]) !== JSON.stringify(d[n]), `${nm}：球衣晚到會重畫`);
      const g1 = await ev('gls.length'); await ev('ml.setLook(1, 0, lk)'); ok(await ev('gls.length') === g1, `${nm}：外觀、球衣都沒變就不再開 3D`); await until('live() === 0', 10);
    }
    await size(740, 360); await sl(300); ok(await ev(`[...document.querySelectorAll('.ml-plate,.ml-head,.ml-pct')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })`), '畫面大小變了：都還在畫面裡');
    await ev('ml.setLook(0, 0, lk); 1'); await until('live() > 0', 10); await ev('ml.destroy(); 1'); await sl(300); ok(await ev('live()') === 0 && await ev(`!document.querySelector('.ml')`), '正在畫的時候關掉：也全部還掉');
    const er = await ev('errs'); ok(!er.length, '沒有錯誤 ' + er.join('｜'));
  }
  if (!process.env.ONLY_FAIL) {
    // 12-25 等太久先用電腦外觀頂替，真人的外觀到了要換回來（shell.html 等連線玩家外觀那一段）
    { const sh = fs.readFileSync(path.join(root, 'src/gym/shell.html'), 'utf8'), body = sh.match(/wait = wait\.filter\(\(w\) => \{.*?return true; \}\);/)[0], got = []; let peer = null, late = false;
      const step = new Function('wait', 'late', 'window', 'ml', 'A', body + 'return wait;'), w = { rankedPeerLook: (id, l) => (peer && (l || peer.tj !== undefined) ? peer.ch : null) }, run = (x) => step(x, late, w, { setLook: (t, k, c) => got.push(c) }, { aiLook: () => '電腦' });
      let x = [[1, 0, 'a']]; x = run(x); const g0 = got.length; late = true; x = run(run(x)); const g1 = got.join(); peer = { ch: '真人' }; x = run(run(x)); const g2 = got.join(), n2 = x.length; peer.tj = null; x = run(x);
      ok(g0 === 0 && g1 === '電腦' && g2 === '電腦,真人' && n2 === 1 && got.join() === '電腦,真人,真人' && x.length === 0, '等太久先頂替，真人到了換回來、球衣到了再補，之後不再等 ' + got.join()); }
    // 自訂房間：不放看板、不開 3D；連上才知道的場地、玩法會補上
    await open('/t-phone', 0); ok(await ev(`!document.querySelector('.ml-plate') && gls.length === 0 && document.querySelector('.ml-title').textContent === '自訂房間'`), '自訂房間：沒有看板、完全不開 3D');
    await ev(`ml.setRoom({ map: 'beach', fun: 'none' })`); ok(await ev(`document.querySelector('.ml-title').textContent === '一般模式' && document.querySelector('.ml-line').textContent.includes('沙灘') && document.querySelector('.ml-pic').src.endsWith('/beach.webp')`), '自訂房間：連上後換成房主選的沙灘');
    await ev(`ml.setRoom({ map: 'snow', fun: 'dark' })`); ok(await ev(`document.querySelector('.ml-title').textContent === '關燈' && document.querySelector('.ml').dataset.map === 'arena'`), '自訂房間：娛樂模式一律室內');
    // 進場前算的場地要跟遊戲真的抽到的一樣（算法各寫一份）
    const src = fs.readFileSync(path.join(root, 'src/gym/game/03-z-map-scene.js'), 'utf8'), pool = src.match(/const MAP_POOL = [^;]*;/)[0], pick = src.match(/function mapRoomPick\(room, [^\n]*\}/)[0];
    const [game, P4] = new Function(`${pool}${pick}return [mapRoomPick, MAP_POOL4];`)(), rooms = Array.from({ length: 300 }, (_, i) => `rk-${(i * 7919).toString(36)}-${i}`);
    const mine = await ev(`${JSON.stringify(rooms)}.map((r) => loadingMap(new URLSearchParams({ ranked: '1', room: r })))`);
    ok(rooms.every((r, i) => (game(r) || 'arena') === mine[i]) && new Set(mine).size === 2, '積分賽：載入畫面的場地跟遊戲抽到的一樣（300 個房號）');
    const four = await ev(`${JSON.stringify(rooms)}.map((r) => loadingMap(new URLSearchParams({ ranked: '1', room: r, mode: '4v4' })))`); ok(rooms.every((r, i) => game(r, P4) === four[i]) && new Set(four).size === 2, '一般 4 對 4：載入畫面的場地跟遊戲抽到的一樣（雪地、稻田）');
    ok(await ev(`loadingMap(new URLSearchParams('ranked=1&room=a&cup=3')) === 'arena' && loadingMap(new URLSearchParams('practice=1')) === 'gym' && loadingMap(new URLSearchParams('trial=1')) === 'arena'`), '盃賽固定體育館、練習是練習館');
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
})().catch((e) => { console.log('FAIL ' + (e.stack || e)); bad++; }).finally(async () => { try { ws?.close(); } catch { /* 沒關係 */ } try { br?.kill(); } catch { /* 沒關係 */ } server.close(); await sl(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* 沒關係 */ } console.log(bad ? 'FAIL ' + bad : 'PASS verify-loading-gl'); process.exit(bad ? 1 : 0); });

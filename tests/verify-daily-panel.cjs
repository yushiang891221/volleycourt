// 12-24 任務面板（js/login-week.js）：在真的新大廳裡打開，每日／新手七天兩個分頁、領取、七天都領完、資料庫還沒貼 084；
//   電腦、手機、最矮的手機、英文、日文都不能要捲、不能截字。資料是假的（__vbWeekApi），對外全部擋掉。
// 用法：node tests/verify-daily-panel.cjs   （SHOT=資料夾 順便拍照）。12-24 起 GitHub 會跑，本機不用排隊跑
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '';
const exe = [process.env.CHROME_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(root)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch { /* 已關 */ } };
// 假資料：照 supabase/041、084 的格式
const FAKE = `(() => { const plan = [[{coins:50},[['login',1],['play',1],['kill',3],['ace',1],['win',1]]],[{spray:'ace'},[['login',1],['play',2],['kill',5],['block',1],['assist',3]]],[{ball:'tricolor'},[['login',1],['play',3],['win',2],['kill',8],['perfect',5]]],
  [{spray:'block'},[['login',1],['play',3],['block',3],['ace',3],['assist',8],['fun',1],['pvp',1]]],[{ball:'molten'},[['login',1],['play',4],['win',2],['kill',12],['mvp',1],['fun',2],['pvp',1]]],[{spray:'veg'},[['login',1],['play',4],['perfect',15],['block',4],['ace',4],['fun',2],['pvp',2]]],[{coins:200},[['login',1],['play',5],['win',3],['kill',20],['mvp',2],['fun',3],['pvp',3]]]];
  const S = window.__S = { claimed: [1], day: 5, daily: { day: '2027-03-01', tasks: [{k:'play',need:2,coins:10,have:2,claimed:false},{k:'perfect',need:3,coins:15,have:3,claimed:false},{k:'fun',need:1,coins:15,have:0,claimed:false}] } }; window.__calls = [];
  window.__vbWeekApi = async (op, arg) => { window.__calls.push(op); if (op === 'tee') return 0; if (op === 'daily') { let c = 0; for (const t of S.daily.tasks) if (!t.claimed && t.have >= t.need) { t.claimed = true; c += t.coins; } return { coins: c }; }
    return JSON.parse(JSON.stringify({ today: '2027-03-01', ...(S.daily && { daily: S.daily }), balls: ['classic'], ball: 'classic', sprays: [], days: plan.map(([gift, t], i) => ({ day: i + 1, open: i < S.day, opens: '2027-03-0' + (i + 1), done: i === 0, claimed: S.claimed.includes(i + 1), gift, tasks: t.map(([k, need]) => ({ k, need, have: i === 0 ? need : i < S.day ? Math.min(1, need) : 0 })) })) })); }; })();`;
// 有不對的先記下來、照樣拍完，一次看齊
const bad = [], A = new Proxy(assert, { get: (o, k) => (...a) => { try { o[k](...a); } catch (e) { bad.push(e.message.slice(0, 700)); } } });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://prod.test:${server.address().port}/`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'daily-panel-'));
  const br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--mute-audio', '--disable-background-networking', '--host-resolver-rules=MAP prod.test 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${base.slice(0, -1)}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
  const stop = setTimeout(() => { console.error('超過 4 分鐘，停'); kill(br); process.exit(1); }, 240000); let code = 0;
  try {
    let tg; for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const p = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${p}/json`)).json()).find((t) => t.type === 'page'); } catch { /* 還沒開好 */ } }
    const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let id = 0, errs = []; const pend = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n')[0]); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, e, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(e)) return; } catch { /* 換頁中 */ } await sl(200); } throw new Error('等不到：' + what + '｜' + errs.slice(-3).join('｜')); };
    const shot = async (n) => { if (!SHOT) return; fs.mkdirSync(SHOT, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' }); await send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
    const KEY = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8').match(/KEY = '([^']+)'/)[1];
    const lobby = async (w, h, phone, lang = 'zh') => {   // 訪客大廳；訪客本來不讀任務，這裡用假資料另外掛上
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: phone, ...(phone && { screenOrientation: { type: 'landscapePrimary', angle: 90 } }) }); await send('Emulation.setTouchEmulationEnabled', { enabled: phone });
      await send('Page.navigate', { url: base + 'privacy.html' }); await until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await ev(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('${KEY}', '${lang}')`);
      await send('Page.navigate', { url: base + 'index.html#lobby' }); await until('訪客大廳', `window.VBIntro?.entered === true && window.VBGuest?.on === true && !!document.querySelector('[data-l2=task]')`); await sl(800);
      errs = []; await ev(`window.VBGuest = { ...window.VBGuest, on: false, blocked: () => false, ask: () => false }; import('/js/login-week.js?panel')`); await until('任務鍵', `!!document.getElementById('login-week-open')`); await sl(300);
    };
    const open = async () => { await ev(`document.getElementById('login-week')?.open && document.getElementById('login-week').close(); document.getElementById('login-week-open').onclick()`); await until('任務面板', `document.getElementById('login-week')?.open`, 8000); await sl(700); };   // 不用 .click()：訪客大廳會把點擊攔下來去登入
    const reload = async () => { await ev(`document.getElementById('login-week')?.close(); document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))`); await sl(400); };
    const look = () => ev(`(() => { const d = document.getElementById('login-week'), q = (s) => [...d.querySelectorAll(s)], b = d.querySelector('.lw7-body'), r = d.getBoundingClientRect();
      const nav = d.querySelector('.lw7-tabs'), hx = d.querySelector('.k-x').getBoundingClientRect(), nr = nav.getBoundingClientRect();
      return { kit: !!nav.closest('.k-h'), tabs: nav.hidden ? [] : q('.lw7-tabs button').map((x) => x.textContent + (x.getAttribute('aria-selected') === 'true' ? '*' : '') + (x.lastChild.hidden ? '' : '!')), top: getComputedStyle(d.querySelector('.lw7-top')).display, navOk: nav.hidden || nr.right <= hx.left,
        rows: q('.lw7-tasks li').map((l) => l.querySelector('.lw7-tn').textContent), cut: q('.lw7-tn, .lw7-claim, .lw7-tabs button, .lw7-dc, .lw7-st').filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent), scroll: b.scrollHeight - b.clientHeight, claim: d.querySelector('.lw7-claim').textContent, off: d.querySelector('.lw7-claim').disabled, out: r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1, h: Math.round(b.clientHeight) }; })()`);
    const good = (s, what) => { A.deepEqual([s.kit, s.top, s.navOk, s.cut, s.out], [true, 'none', true, [], false], what + '：外框、分頁、截字 ' + JSON.stringify(s)); A.ok(s.scroll <= 1, what + '：要捲 ' + s.scroll); };
    const btn = () => ev(`!document.getElementById('login-week-open').hidden`), tab = async (k) => { await ev(`document.querySelector('.lw7-tabs [data-k=${k}]').click()`); await sl(250); };

    await lobby(1280, 720, false); A.equal(await btn(), true); A.equal(await ev(`!document.querySelector('.lw7-dot').hidden`), true, '有東西可以領要亮紅點');
    await open(); let s = await look(); await shot('1-電腦每日'); good(s, '電腦每日'); A.deepEqual(s.tabs, ['每日*!', '新手七天']); A.deepEqual(s.rows, ['打完 2 場比賽', '完美接球 3 次', '玩 1 場娛樂模式']); A.equal(s.claim, '領取 25 金幣');
    await ev(`document.querySelector('.lw7-claim').click()`); await sl(700); s = await look(); await shot('2-電腦領完兩個'); good(s, '領完'); A.deepEqual([s.claim, s.off, s.tabs[0]], ['做完就能領', true, '每日*']); A.equal(await ev(`document.querySelector('.lw7-msg').textContent`), '領到 25 金幣'); A.equal(await ev(`__calls.filter((x) => x === 'daily').length`), 1);
    await tab('week'); s = await look(); await shot('3-電腦七天'); good(s, '電腦七天'); A.deepEqual(s.tabs, ['每日', '新手七天*']);
    await ev(`__S.claimed = [1,2,3,4,5,6,7]`); await reload(); A.equal(await btn(), true, '七天領完，任務鍵還在'); await open(); s = await look(); await shot('4-七天都領完'); good(s, '七天都領完'); A.deepEqual(s.tabs, []); A.equal(s.rows.length, 3);
    await ev(`__S.daily = null`); await reload(); A.equal(await btn(), false, '沒有每日、七天也領完：鍵收起來');
    await ev(`__S.claimed = [1]`); await reload(); A.equal(await btn(), true); await open(); s = await look(); good(s, '資料庫還沒貼 084'); A.deepEqual([s.tabs, s.rows.length], [[], 5], '照舊只有七天'); A.deepEqual(errs, []);
    console.log('過：電腦（每日、領取、七天、七天都領完、還沒貼 084）');
    for (const [w, h, lang] of [[844, 390, 'zh'], [640, 360, 'zh'], [844, 390, 'en'], [844, 390, 'ja'], [1280, 720, 'en'], [1280, 720, 'ja']]) {
      const phone = w < 1000, what = `${phone ? '手機' : '電腦'}${w}x${h}-${lang}`; await lobby(w, h, phone, lang);
      await open(); s = await look(); await shot(`5-${what}-每日`); good(s, what + ' 每日'); if (lang !== 'zh') A.ok(!s.rows.some((x) => /打完|完美接球|娛樂/.test(x)), '要翻譯：' + s.rows);
      await tab('week'); await ev(`document.querySelectorAll('.lw7-day')[4].click()`); s = await look(); await shot(`5-${what}-七天`); A.deepEqual([s.navOk, s.out], [true, false], what + ' 七天'); console.log(`過：${what}（內容高 ${s.h}；七天那頁多 ${s.scroll}${s.cut.length ? '、截字 ' + s.cut : ''}）`);
    }
    A.deepEqual(errs, []); if (bad.length) throw new Error(`${bad.length} 個不對：\n` + bad.join('\n---\n')); console.log('PASS 任務面板');
  } catch (e) { code = 1; console.error('✗', e.message); } finally { clearTimeout(stop); kill(br); server.close(); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* 還在關 */ } process.exit(code); }
})();

'use strict';
// 12-26 使用者「全部拆出來不要選單了」「把LINE跟THREADS也都放在上面那一排」：大廳上面那一排
//   1. 選單沒了，十二顆都在；電腦、手機橫放（844×390、有瀏海、667×375）、中英日文都放得下，不疊到左上的玩家資料，彼此不重疊
//   2. 個人檔案、關於遊戲、匿名建議按了就開；關於遊戲沒有首頁，直接看到創作想法；看過紅點就熄
//   3. 按 Threads 照舊算去過（追蹤送的噴漆），回到遊戲後郵件就能領；LINE 不算
//   用法：node tests/verify-lobby-top.cjs   （SHOT=資料夾 順便拍照）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
const server = http.createServer(async (q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { r.writeHead(404); r.end(); return; }
  const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
  if (path.extname(f) === '.mp3') h['content-type'] = 'audio/mpeg';
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''); let code = 200;
  if (m) { const s = +m[1], e = m[2] ? Math.min(+m[2], d.length - 1) : d.length - 1; h['content-range'] = `bytes ${s}-${e}/${d.length}`; d = d.subarray(s, e + 1); code = 206; }
  h['content-length'] = d.length; r.writeHead(code, h);
  r.end(d);
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function browser(policy, fn) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-top-')); let br = null, ws = null;
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', `--autoplay-policy=${policy}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    let tg = null;
    for (let n = 0; n < 3 && !tg; n++) {
      br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
      if (!tg) kill(br);
    }
    assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0]); };
    const send = (method, params = {}) => new Promise((r, j) => { const i = ++id, tm = setTimeout(() => j(new Error('瀏覽器 60 秒沒回應：' + method)), 60000); pend.set(i, (d) => { clearTimeout(tm); r(d); }); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: false }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (what, x, ms = 20000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(x)) return; } catch (_) { /* 正在換頁 */ } await sl(60); } throw new Error('等不到：' + what); };
    const at = (sel) => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
    const click = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
    const tap = async ([x, y]) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Taipei' });
    await fn({ send, ev, until, at, click, tap, shot, errs });
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* 留給系統清 */ } }
}

const log = (m) => console.log('  過 ' + m);
const ALL = ['task', 'shop', 'mail', 'fr', 'news', 'set', 'me', 'info', 'pen', 'line', 'threads', 'full'];
const SIZES = [['電腦', 1280, 720], ['手機', 844, 390], ['手機瀏海', 844, 390, 47], ['小手機', 667, 375]];
// 最擠的樣子：名字 8 個字、金幣 5 位數、有護盾和讚、人數 3 位數、十二顆全出現
const FULL = `(() => { const q = (s) => document.querySelector(s); document.documentElement.classList.remove('guest'); document.querySelectorAll('.l2-top .g-lk').forEach((e) => e.remove()); document.querySelectorAll('.l2-top .l2-ic').forEach((b) => { b.hidden = false; });
  const L = document.documentElement.lang.slice(0, 2), el = (c, t) => { const e = document.createElement('span'); e.className = c; e.textContent = t; return e; }, st = (k, t) => { const e = el('l2-st ' + k, ''); e.innerHTML = '<svg viewBox="0 0 24 24"></svg>'; e.append(t); return e; };
  const rows = el('l2-rows', ''), r1 = el('l2-r1', ''), r2 = el('l2-r2', ''), pts = document.createElement('strong'); pts.textContent = { en: '2,345 pts', ja: '2,345点' }[L] || '2,345 分';
  r1.append(el('l2-name', '排球場上的小太陽'), st('coin', '99,999')); r2.append(el('l2-tier', { en: 'Diamond', ja: 'ダイヤ' }[L] || '鑽石'), pts, st('shield', '3'), st('like', '128')); rows.append(r1, r2); q('.l2-me').replaceChildren(el('l2-lv', '88'), rows);
  const n = q('#lobby-net'); n.dataset.state = 'online'; n.querySelector('span').textContent = { en: '128 online', ja: '128人オンライン' }[L] || '128 人在線'; const b = n.querySelector('b'); b.hidden = false; b.textContent = '136 ms';
  const who = q('.l2-who').getBoundingClientRect(), t = [...document.querySelectorAll('.l2-top .l2-ic')].map((b) => { const r = b.getBoundingClientRect(), s = b.querySelector('span').getBoundingClientRect(); return { k: b.dataset.l2, text: b.textContent, x: r.x, r: r.right, w: r.width, h: r.height, y: r.y, sx: s.x, sr: s.right }; });
  // 玩家的字型是網路載的 Noto Sans TC；GitHub 那台沒有，會換成寬很多的字，英日文量出來不是玩家看到的樣子
  const g = document.createElement('canvas').getContext('2d'), wide = (f) => { g.font = '900 100px ' + f; return g.measureText('Missions').width; }, font = wide('"Noto Sans TC", monospace') !== wide('monospace');
  return { font, who: who.right, net: n.getBoundingClientRect().width, t, vw: innerWidth }; })()`;
let base = '';
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}/`;
  await browser('no-user-gesture-required', async (b) => {
    const open = async (lang) => {
      await b.send('Page.navigate', { url: base + 'privacy.html' }); await b.until('空白頁', `location.pathname === '/privacy.html' && document.readyState === 'complete'`);
      await b.ev(`localStorage.clear(); localStorage.setItem('vb.trial.done', '1'); localStorage.setItem('vb.guide.lobby', '1'); localStorage.setItem('po.lang', '${lang}'); sessionStorage.setItem('vb.pwa.skip', '1')`);
      await b.send('Page.navigate', { url: base + 'index.html?ui=new' }); await b.until('開始畫面', `document.readyState === 'complete' && document.getElementById('intro')?.open && !!document.querySelector('#start')`); await sl(500);
      await b.ev(`document.querySelector('#start').click()`); await b.until('進大廳', `window.VBIntro?.entered === true && !!document.querySelector('.l2-me .l2-name') && !!document.querySelector('#lobby-net')`); await sl(700);
    };
    const bad = [];
    for (const [name, width, height, notch] of SIZES) {
      const phone = width < 1000;
      await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone });
      await b.send('Emulation.setSafeAreaInsetsOverride', { insets: notch ? { left: notch, right: notch, bottom: 21 } : {} }).catch(() => {});
      for (const lang of name === '手機' ? ['zh'] : ['zh', 'en', 'ja']) {   // 英日文量最擠的兩種手機就好
        await open(lang); const m = await b.ev(FULL), at = `${name}・${lang}`; await b.shot(`${name}-${lang}`);
        assert.deepEqual(m.t.map((x) => x.k).sort(), [...ALL].sort(), at + ' 要剛好這十二顆'); assert.equal(await b.ev(`document.querySelectorAll('.l2-menu, .l2-mi').length`), 0, '選單要拿掉');
        assert.deepEqual(m.t.slice(8).map((x) => x.k), ['info', 'pen', 'line', 'threads'], '線右邊：社群和其他'); assert.equal(await b.ev(`[...document.querySelectorAll('.l2-top .l2-cut')].map((e) => e.dataset.l2).join()`), 'info', '線畫在關於遊戲前面'); { const c = await b.ev(`(() => { const e = document.querySelector('.l2-top .l2-cut'), r = e.getBoundingClientRect(), l = r.x + parseFloat(getComputedStyle(e, '::before').left); return l; })()`), L = c - m.t[7].sr, R = m.t[8].sx - c; if ((m.font || lang === 'zh') && (L < 2 || R < 2)) bad.push(`${at} 線貼到字（左 ${L.toFixed(1)}、右 ${R.toFixed(1)}）`); }
        const gap = Math.round(m.t[0].x - m.who), over = m.t.filter((x, i) => i && x.sx < m.t[i - 1].sr + 1).map((x) => x.text), w = Math.min(...m.t.map((x) => x.w)), y = new Set(m.t.map((x) => Math.round(x.y))).size;
        console.log(`  ${at}：離玩家資料 ${gap}（人數那塊寬 ${m.net.toFixed(0)}），最窄一顆 ${w.toFixed(0)}×${m.t[0].h.toFixed(0)}，右邊界 ${m.t.at(-1).r.toFixed(0)}／${m.vw}${over.length ? '，字疊到：' + over : ''}`);
        if (m.net < 40) bad.push(`${at} 沒看到幾人在線`); const real = m.font || lang === 'zh'; if (!real) console.log(`  ${at}：這台沒有遊戲的字型，寬度不算`); if (real && gap < 6) bad.push(`${at} 疊到玩家資料 ${gap}`); if (real && over.length) bad.push(`${at} 字疊到 ${over}`); if (m.t.at(-1).r > m.vw - (notch || 0)) bad.push(`${at} 超出右邊`); if (y > 1) bad.push(`${at} 不在同一排`); if (w < 24) bad.push(`${at} 太窄 ${w}`);
      }
    }
    assert.deepEqual(bad, []); log('電腦、手機、中英日文都放得下');
    await b.send('Emulation.setSafeAreaInsetsOverride', { insets: {} }).catch(() => {});
    for (const phone of [false, true]) {
      const who = phone ? '手機' : '電腦', press = phone ? b.tap : b.click;
      await b.send('Emulation.setDeviceMetricsOverride', phone ? { width: 844, height: 390, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } } : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await b.send('Emulation.setTouchEmulationEnabled', { enabled: phone });
      await open('zh'); await b.until('訪客', `!!window.VBGuest`);
      const dot = `!document.querySelector('.l2-ic[data-l2=info] .l2-dot').hidden`; assert.equal(await b.ev(dot), true, who + '沒看過創作想法要亮紅點');
      await press(await b.at('.l2-ic[data-l2=info]')); await b.until('關於遊戲', `document.getElementById('about-game')?.open`); await sl(600); await b.shot(who + '-關於遊戲');
      assert.deepEqual(await b.ev(`[...document.querySelectorAll('#about-game .ag-row')].map((r) => [r.dataset.page, r.getAttribute('aria-current')])`), [['promo', 'true'], ['story', null], ['log', null]], who + '打開先看宣傳影片，再來創作想法，沒有首頁'); assert.equal(await b.ev(`[...document.querySelectorAll('#about-game .ag-video')].every((v) => v.querySelector('.ag-say').textContent.length > 10)`), true, '每一部影片都要有解說');
      assert.equal(await b.ev(`!!document.querySelector('#about-game a[href*="threads.com"], #about-game a[href*="line.me"]')`), false, '關於遊戲裡不再放 LINE、Threads');
      // 12-28 更新紀錄改成打開關於遊戲才抓：點那一頁要看到每一條
      await b.ev(`document.querySelector('#about-game .ag-row[data-page=log]').click()`); await b.until('更新紀錄', `document.querySelectorAll('#about-game [data-page-detail=log]:not([hidden]) .ag-log > li').length === ${JSON.parse(fs.readFileSync(path.join(root, 'assets/data/changelog.json'), 'utf8')).list.length}`); await b.shot(who + '-更新紀錄');
      await b.ev(`document.querySelector('#about-game .ag-row[data-page=story]').click()`); await press(await b.at('.l2-ic[data-l2=info]')); await b.until('再按一次關掉', `!document.getElementById('about-game').open`); await b.until('看過紅點要熄', `document.querySelector('.l2-ic[data-l2=info] .l2-dot').hidden`);
      // 連結不真的開出去，只看有沒有算「去過」
      await b.ev(`document.addEventListener('click', (e) => { if (e.target.closest('a.l2-ic')) e.preventDefault(); }, true); Object.defineProperty(document, 'hidden', { configurable: true, get: () => !!window.__away })`);
      const away = async (k) => { await press(await b.at(`.l2-ic[data-l2=${k}]`)); await sl(100); await b.ev(`(() => { const D = Date.now; window.__away = true; document.dispatchEvent(new Event('visibilitychange')); Date.now = () => D() + 6000; window.__away = false; document.dispatchEvent(new Event('visibilitychange')); Date.now = D; })()`); await sl(400); return b.ev(`Object.keys(localStorage).filter((k) => k.startsWith('vb.follow.back2')).length`); };
      assert.equal(await away('line'), 0, who + '按 LINE 不算追蹤'); assert.equal(await away('threads'), 1, who + '按 Threads 再回來要算去過，噴漆才能領');
      assert.deepEqual(await b.ev(`['line', 'threads'].map((k) => { const a = document.querySelector('.l2-ic[data-l2=' + k + ']'); return [a.target, a.rel, new URL(a.href).host]; })`), [['_blank', 'noopener noreferrer', 'line.me'], ['_blank', 'noopener noreferrer', 'www.threads.com']]);
      log(`${who}關於遊戲、紅點、LINE、Threads 都對`);
    }
    // 個人檔案、匿名建議：訪客是鎖住的（按了要登入），這裡看有登入時按的是不是原本那顆
    const hit = await b.ev(`(() => { const got = [], P = HTMLElement.prototype, real = P.click; P.click = function () { got.push(this.id); }; for (const k of ['me', 'pen']) document.querySelector('.l2-ic[data-l2=' + k + ']').onclick(); P.click = real; return got; })()`);
    assert.deepEqual(hit, ['profile-open', 'feedback-open']); log('個人檔案、匿名建議開的是原本那兩頁');
    assert.deepEqual(b.errs, [], '畫面有錯誤');
  });
  console.log('PASS 大廳上面那一排'); server.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

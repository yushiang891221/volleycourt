'use strict';
// 12-23 排球小教室：真的開練習場，從選單點進去、六頁走一遍、答小測驗、離開。電腦 1440×900；PHONE=1 是手機 760×351
//   SHOT=資料夾 會存照片。node tests/verify-classroom-3d.cjs。12-24 起 GitHub 會跑，本機不用排隊跑
//   GitHub 沒有顯示卡 → 用軟體畫（本機 SWIFT=1 也可以），版面大小照舊、只把實際畫的點數變少（這支查的是字、按鈕、流程，不看畫質）
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = path.resolve(__dirname, '..'), phone = !!process.env.PHONE, [W, H] = phone ? [760, 351] : [1440, 900], shotDir = process.env.SHOT, SWIFT = !!process.env.SWIFT || process.platform === 'linux', PICK = (process.env.LESSON || '').split(',').filter(Boolean), only = PICK.length > 0;   // LESSON=課的代號（可以好幾個，逗號分開）只上那幾課
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((q, r) => { const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; } fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(e ? '' : d); }); });
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), K = SWIFT && !shotDir ? 3 : 1;   // K：GitHub 上網頁裡的時間快 3 倍（動畫、計時器、樣式動畫一起），等動作的時間也除以 3
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-')); let br, ws, fails = 0;
  const ok = (c, m, more) => { if (!c) fails++; console.log((c ? '過：' : 'FAIL ') + m, c || more === undefined ? '' : JSON.stringify(more)); };
  try {
    br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(SWIFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11']), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore', windowsHide: true });
    try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
    let tg; for (const t0 = Date.now(); !tg && Date.now() - t0 < 30000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).split('\n').slice(0, 3).join(' ')); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (x, ms = 6000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(x)) return true; } catch (_) { /* 還在載入 */ } await sl(60); } return false; };
    const shot = async (n) => { if (!shotDir) return; const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(path.join(shotDir, `${phone ? 'phone' : 'pc'}-${n}.jpg`), Buffer.from(r.result.data, 'base64')); };
    const press = (k) => ev(`(() => { const b = document.querySelector('.cls-keys [data-k="${k}"]'); b?.click(); return !!b; })()`), say = () => ev(`document.querySelector('.cls-say').textContent`);
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SWIFT && !shotDir ? 0.25 : phone ? 2 : 1, mobile: phone, ...(phone ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) });
    if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/gym.html?pwa=skip&site=bs-shenjing&practice=1&dev&debug` });
    if (!await until(`window.__gym?.walk?.on && window.VBTutorial && document.getElementById('game-loading').hidden`, 90000)) throw new Error('練習場沒載好 ' + errs[0]);
    await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); VBTutorial.open(); void 0`); await until(`document.querySelector('[data-action="classroom"]')`); await sl(700); await shot('0-menu');
    const cards = await ev(`[...document.querySelectorAll('.pt-card')].map((c) => { const r = c.getBoundingClientRect(), b = c.querySelector('b'), q = b.getBoundingClientRect(); return [r.left, r.right, q.right, q.height / parseFloat(getComputedStyle(b).fontSize)]; })`);
    ok(cards.length === 5 && cards.every(([l, r, t, n]) => l >= 0 && r <= W && t <= r && n < 1.6), '選單五張卡都在畫面裡、標題一行', cards);
    // 沒有顯示卡：每 20 格才真的畫一次（動作照真的時間演；每格都畫會慢到演不完）
    if (SWIFT && !shotDir) await ev(`(() => { const r = __gym.renderer, o = r.render; let n = 0, draw = true; r.render = function (sc, cam) { const main = sc === __gym.scene && cam === __gym.camera; if (main) draw = n++ % 20 === 0; if (draw) return o.apply(this, arguments); if (main) { sc.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); } }; })()`);
    if (K > 1) { await send('Animation.enable'); await send('Animation.setPlaybackRate', { playbackRate: K }); await ev(`(() => { const p = performance.now.bind(performance), t0 = p(), R = requestAnimationFrame.bind(window), T = setTimeout.bind(window), I = setInterval.bind(window); performance.now = () => t0 + (p() - t0) * ${K}; window.requestAnimationFrame = (f) => R(() => f(performance.now())); window.setTimeout = (f, ms = 0, ...a) => T(f, ms / ${K}, ...a); window.setInterval = (f, ms = 0, ...a) => I(f, ms / ${K}, ...a); })()`); }
    const wt = (ms) => sl(ms / K);
    const n0 = await ev(`[__gym.REAL_AVS.size, __gym.LIVE_AVS.size, __gym.scene.children.length, __gym.camera.fov]`);
    await ev(`document.querySelector('[data-action="classroom"]').click()`); ok(await until(`VBClassStage.on && !document.getElementById('cls').hidden`, 8000), '點卡片開小教室');
    const fit = async (n) => { const o = await ev(`(() => { const s = document.querySelector('.cls-side'), R = s.getBoundingClientRect(); return [...s.querySelectorAll('button,h2,p')].filter((e) => !e.hidden && e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.slice(0, 8), r.top, r.bottom, r.right]; }).filter((q) => q[1] < 0 || q[2] > innerHeight || q[3] > R.right + 2); })()`); ok(!o.length, `第 ${n} 頁的字和按鈕都在畫面裡`, o); };
    await wt(1500); await shot('0-list'); ok(await ev(`document.querySelectorAll('.cls-les').length`) === 5 && await ev(`[...document.querySelectorAll('.cls-les')].every((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth && b.scrollWidth <= b.clientWidth; })`), '選課畫面五課都在畫面裡'); if (!only || PICK.includes('rotation')) {
    await ev('VBClassroom.start(0)');
    await wt(1700); await shot('1-top'); await fit(1);
    for (const [k, t] of [[1, 2.6], [4, 0], [3, 2.3]]) { await press(k); if (t) await wt(t * 1000); else await until('VBClassStage.hit', 9000); await shot('1-pos' + k); }
    ok(await until(`!VBClassStage.busy`, 9000), '看完一個位置會停');
    await ev('VBClassroom.go(1)'); await wt(1800); await shot('2-front'); await fit(2); await press('back'); await wt(700); await shot('2-back');
    await ev('VBClassroom.go(2)'); await wt(3600); await shot('3-work'); await fit(3);
    for (const [k, t] of [['S', 3.6], ['OH', 0], ['MB', 0], ['OPP', 0]]) { await press(k); if (t) await wt(t * 1000); else await until('VBClassStage.hit', 9000); await shot('3-' + k); }
    await ev('VBClassroom.go(3)'); await wt(1700); await fit(4); await shot('4-arrows'); if (shotDir && !phone) { await ev(`document.getElementById('cls').style.visibility = 'hidden'; document.querySelectorAll('.cls-tag').forEach((e) => { e.hidden = true; }); VBClassStage.off(0); void 0`); await wt(500); await shot('card'); await ev(`document.getElementById('cls').style.visibility = ''; dispatchEvent(new Event('resize')); void 0`); } await press('win'); await wt(900); await shot('4-turn'); await until(`document.querySelector('.cls-say').textContent.includes('號位了')`); ok(await say() === '你轉到 3 號位了', '搶到發球權：從 4 號位轉到 3 號位', await say());
    await press('keep'); await wt(600); ok(await ev('VBClassStage.myPos()') === 3, '自己發球得分：不轉');
    await ev('VBClassroom.go(4)'); await wt(900); await fit(5); await press('go'); await wt(2100 + 3300); await shot('5-serve'); ok(await ev('VBClassStage.myPos()') === 3 && /1 號位的人發球/.test(await say()), '轉一格後 1 號位發球', await say());
    await ev('VBClassroom.go(5)'); await wt(500); await fit(6);
    await press(await ev(`VBClassroom.answer % 6 + 1`)); await wt(500); await shot('6-wrong'); ok(await ev(`document.querySelector('.cls-say').dataset.tone`) === 'no', '答錯會說明');
    for (let i = 0; i < 3; i++) { await until(`!!document.querySelector('.cls-pos')`); await wt(150); const a = await ev('VBClassroom.answer'); await press(a); ok(await ev(`document.querySelector('.cls-say').dataset.tone`) === 'ok', `第 ${i + 1} 題答對（${a}）`); await until(`!!document.querySelector('.cls-keys [data-k="next"]')`, 6000); await press('next'); }
    await wt(1200); await shot('6-end'); ok(/答對 2 題/.test(await ev(`document.querySelector('.cls-text').textContent`)), '答錯過的那題不算');
    }
    // 第二～五課：每一頁每顆按鈕都按過，等動畫演完
    for (const [li, [id, pages]] of (await ev('VBClassroom.lessons')).entries()) {
      if (!li || (only && !PICK.includes(id))) continue; await ev(`VBClassroom.start(${li})`);
      for (let p = 0; p < pages - 1; p++) {
        await ev(`VBClassroom.go(${p})`); await wt(1100); const ks = await ev(`[...document.querySelectorAll('.cls-keys [data-k]')].map((b) => b.dataset.k)`), n = `${li + 1}-${p + 1}`; ok(ks.length > 0, `${n} 有按鈕`); await fit(n);
        for (const k of ks.filter((x) => x !== 'all' || ks.length === 1)) {
          await press(k); const t0 = Date.now(); let i = 0, seen = false; while (Date.now() - t0 < 9500 / K) { await wt(300); const b = await ev('VBClassStage.busy'), h = await ev('VBClassStage.hit'); if (b) seen = true; if (h && i < 1) { i++; await wt(n === '3-3' ? 1300 : 120); await shot(`${n}-${k}`); } if (seen && !b) break; if (!seen && Date.now() - t0 > 3600 / K) break; }
          if (!i) await shot(`${n}-${k}`);
          if (n === '3-3') for (const e of k === 'three' ? ['tip', 'touch'] : ['small', 'tip', 'touch']) { ok(await until('VBClassStage.busy', 5000), `${n} ${k} 接著 ${e}`); await until('VBClassStage.hit'); await wt(700); await shot(`${n}-${k}-${e}`); ok(await until('!VBClassStage.busy', 8000), `${n} ${k} ${e} 演完`); }
        }
        await fit(n + ' 演完');
      }
      await ev(`VBClassroom.go(${pages - 1})`); let q = 0;
      while (!await ev('VBClassroom.last') && q < 6) { await wt(1500); await fit(`${li + 1} 測驗 ${q + 1}`); if (!q) await shot(`${li + 1}-quiz`); const a = await ev('VBClassroom.answer'); await press(a); ok(await ev(`document.querySelector('.cls-say').dataset.tone`) === 'ok', `第 ${li + 1} 課第 ${q + 1} 題（${a}）`); q++; if (!await until(`!!document.querySelector('.cls-keys [data-k="next"]')`, 6000)) break; await press('next'); }
      ok(q === 3, `第 ${li + 1} 課三題`, q);
    }
    if (!only) { await ev(`document.querySelector('[data-go="x"]').click()`); await wt(900); await shot('9-list'); ok(await ev(`document.querySelectorAll('.cls-les.did').length`) === 5, '五課都記成上過'); } else await ev('VBClassroom.home()');
    // 12-28 身體藏起來的頭：三個點縮在同一處的三角形看不到，以前每人約 1.1 萬個照樣送去畫（身體的一半），手機簡化也被它們卡住
    { const q = await ev(`(() => { const L = []; for (const a of __gym.REAL_AVS) a.real?.root.traverse((m) => { if (m.name !== 'Human' || !m.isMesh || m.userData.of) return; const P = m.geometry.attributes.position, I = m.geometry.index, k = (i) => P.getX(i) + ',' + P.getY(i) + ',' + P.getZ(i); let z = 0; for (let i = 0; i < I.count; i += 3) { const x = k(I.getX(i)); if (x === k(I.getX(i + 1)) && x === k(I.getX(i + 2))) z++; } L.push([I.count / 3, z]); }); return L; })()`);
      ok(q.length > 0 && q.every(([n, z]) => z < 300 && n > 8000 && n < 14000), '身體沒有看不到的廢三角形、也沒拿掉太多', q); }
    await ev(`document.querySelector('[data-go="x"]').click()`); await wt(1200); const n1 = await ev(`[__gym.REAL_AVS.size, __gym.LIVE_AVS.size, __gym.scene.children.length, __gym.camera.fov, __gym.camera.view?.enabled || false, __gym.walk.paused, !document.querySelector('.pt-menu').hidden, document.body.className.includes('cls-on')]`);
    ok(n1[0] <= n0[0] && n1[1] <= n0[1] && n1[2] <= n0[2] && Math.abs(n1[3] - n0[3]) < 1 && !n1[4] && !n1[5] && n1[6] && !n1[7], '離開後人、記號、鏡頭都收乾淨，回到練習選單', [n0, n1]);
    ok(!errs.length, '沒有程式錯誤', errs.slice(0, 4));
  } catch (e) { fails++; console.error('FAIL', e.message); }
  finally { try { ws?.close(); } catch (_) { /* 已關 */ } try { execFileSync('taskkill', ['/PID', String(br.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) { try { br.kill(); } catch (_e) { /* 已關 */ } } server.close(); await sl(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) { /* 之後系統會清 */ } }
  console.log(fails ? `${fails} 項沒過` : '全部通過'); process.exit(fails ? 1 : 0);
})();

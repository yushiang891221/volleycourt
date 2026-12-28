'use strict';
// 12-28 使用者「重播按鍵隱藏 但不能壞掉」：真的跟電腦打一場 2 對 2、用遊戲自己的剪片和播放，真的觸控
//   1. 重播中五顆動作鍵、搖桿的圈看不見，☰ 還在、按得到；按到原本是鍵的地方不會動、也不會把精華跳掉
//   2. 播完、點一下跳過、中途硬收、播到一半出錯：鍵都回來，位置大小跟原本一樣（含玩家自己調過的）
//   3. 按著鍵進重播＝放開；手指一直沒離開，播完不會自己動，放開再按馬上有反應；重播中才按住的也一樣
//   4. 按著搖桿進重播：播完手指還在就繼續走，放開就停
// 用法：node tests/verify-replay-pad.cjs   （GPU=1 用顯示卡；SHOT=資料夾 存一張重播中的畫面）
const HOOK = `window.__rp = { ${['RP', 'HL', 'VM', 'hlCut', 'hlAbort', 'vmMe'].map((n) => `get ${n}() { return ${n}; }`).join(', ')} };\n`;
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..'));
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; }
    if (f.endsWith('gym.html')) { d = d.toString('utf8'); const k = 'function closeReplay() {'; if (!d.includes(k)) throw new Error('gym.html 找不到 closeReplay'); d = d.replace(k, HOOK + k); } /* 只在這支檢查：把重播的開關拿出來，才能真的開一段 */ r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-pad-')); let br = null, ws = null, fails = 0;
  const ok = (c, m, more) => { if (c) console.log('過：' + m); else { fails++; console.log('FAIL ' + m, more === undefined ? '' : JSON.stringify(more)); } };
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=844,390', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ...(process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])];
    if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    br = spawn(exe, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true });
    if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 設不了就算了 */ }
    let tg = null; for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } }
    if (!tg) throw new Error('無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || '').split('\n')[0]); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const until = async (expression, ms = 6000) => { for (const t0 = Date.now(); Date.now() - t0 < ms;) { try { if (await ev(expression)) return true; } catch (_) { /* 還在載入 */ } await sl(50); } return false; };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (!process.env.GPU) await send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {};` });   // 12-26 沒有顯示卡：3D 不真的畫。這支只看手指和按鍵，以前在 GitHub 光畫圖就快四分鐘，超過時間被砍
    await send('Page.navigate', { url: base + 'gym.html?pwa=skip&site=bs-shenjing&practice=1&vsai=2v2&lv=3&dev&debug' });
    if (!await until(`window.__rp?.HL && window.__gym?.vm?.on && document.getElementById('game-loading').hidden`, 150000)) throw new Error('比賽沒載好 ' + errs[0]);
    await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); document.querySelector('.pf-ask, #pf-ask')?.remove(); void 0`);
    await ev(`{ window.__notes = []; const R = window.errReport = window.errReport || {}, was = R.note; R.note = function (k, m) { __notes.push(m); return was?.apply(this, arguments); }; } void 0`);
    // 自己調過的位置和大小：舉放大、往上移
    await ev(`localStorage.setItem('vb.touchLayout2', JSON.stringify({ _v: 3, set: [-250, -120, 1.2] })); vbTouchLayoutApply(); void 0`);
    // 比賽停在等下一球（不然打到一半會自己開始別的重播）：下一球一直往後延
    await ev(`{ const { VM, HL } = __rp; setInterval(() => { if (VM.next) VM.next.at = VM.t + 99; }, 50); window.__free = () => { clearTimeout(HL.pendT); const w = __gym.walk; w.hold = null; w.recv = null; w.air = null; w.dive = null; w.down = 0; w.setAim = null; }; } void 0`);
    if (!await until(`__rp.HL.buf.length > 60`, 30000)) throw new Error('沒有錄到可以重播的畫面');
    const F = new Map(), pts = () => [...F].map(([i, q]) => ({ x: q[0], y: q[1], id: i, radiusX: 8, radiusY: 8, force: 1 }));
    const down = async (i, x, y) => { F.set(i, [x, y]); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); };
    const move = async (i, dx, dy = 0) => { const q = [...F.get(i)]; for (let k = 1; k <= 4; k++) { F.set(i, [q[0] + dx * k / 4, q[1] + dy * k / 4]); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); await sl(20); } };
    const up = async (i) => { const q = F.get(i); F.delete(i); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: q[0], y: q[1], id: i }] }); };
    const tap = async (i, x, y) => { const a = down(i, x, y); await sl(40); await Promise.all([a, up(i)]); };
    // 看得到嗎：自己和外面每一層的透明度乘起來
    await ev(`window.__see = (el) => { let a = 1; for (let o = el; o && o.nodeType === 1; o = o.parentElement) { const s = getComputedStyle(o); if (s.display === 'none' || s.visibility === 'hidden') return 0; a *= +s.opacity; } return +a.toFixed(2); };
      window.__pad = () => ['spike', 'dive', 'set', 'bump', 'block'].map((k) => { const b = document.querySelector('#vpad button[data-act="' + k + '"]'); return { k, see: __see(b), gone: b.classList.contains('tgone'), on: b.classList.contains('on'), box: [b.offsetLeft, b.offsetTop, b.offsetWidth, getComputedStyle(b).getPropertyValue('--dx'), getComputedStyle(b).getPropertyValue('--dy'), getComputedStyle(b).getPropertyValue('--k')].join() }; }); void 0`);
    const RP = `__rp.RP.on`, RECV = `!!__gym.walk.recv`, JOY = `Math.hypot(__gym.walk.joy.x, __gym.walk.joy.y)`, pad = () => ev(`__pad()`);
    const back = async () => until(`!${RP} && !document.querySelector('#vpad').classList.contains('rp-hide') && __pad().every((q) => q.see > 0 || q.gone)`, 4000);
    const at = (k) => ev(`(() => { const r = document.querySelector('#vpad button[data-act="${k}"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const calm = async () => { await until(`!${RP} && !__rp.HL.tr && !__gym.walk.paused`, 15000); await ev(`__free(); __rp.VM.phase = 'point'; __rp.VM.sk = null; void 0`); await sl(250); };
    // 真的剪這一球、真的播（跟得分時同一個函式：先甩彩帶再開重播）
    const play = async () => { await until(`__rp.HL.buf.length > 60`, 15000); const r = await ev(`__rp.hlCut(__rp.vmMe(), 'spike')`); if (!r) throw new Error('剪不出重播'); if (!await until(`${RP} && document.querySelector('#vpad').classList.contains('rp-hide')`, 6000)) { ok(false, '重播開始：鍵要藏起來', await ev(`[${RP}, document.querySelector('#vpad').className]`)); } await until(`!__rp.HL.tr`, 6000); };
    const same = (a, b) => a.every((q, i) => q.box === b[i].box);
    await calm(); const p0 = await pad(), JX = [180, 280], bump = await at('bump'), blank = [600, 60];
    ok(p0.every((q) => q.see > 0), '平常五顆鍵都看得到', p0);

    // ---- 按著「接」和搖桿進重播，播到自然結束
    await down(1, ...JX); await move(1, 45); await down(2, ...bump); ok(await until(`${RECV} && ${JOY} > 0.5 && document.querySelector('#vpad .tb-bump').classList.contains('on')`, 3000), '先按住「接」和搖桿');
    await play(); const p1 = await pad();
    ok(p1.every((q) => q.see === 0 && !q.on), '重播中：五顆鍵都看不見、按著的當放開', p1); ok(same(p0, p1), '重播中：位置大小沒動');
    ok(await ev(`__see(document.getElementById('joy')) === 0`), '重播中：搖桿的圈也看不見');
    ok(await ev(`(() => { const m = document.getElementById('tmenu'), r = m.getBoundingClientRect(); return __see(m) > 0 && m.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`), '重播中：☰ 還在、按得到');
    if (process.env.SHOT) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); fs.writeFileSync(path.join(process.env.SHOT, 'replay-pad.jpg'), Buffer.from(r.result.data, 'base64')); }
    ok(await ev(`!document.querySelector('#vpad .on') && !${RECV}`), '重播中：手已經收起來');
    ok(await until(`!${RP}`, 25000), '重播自己播完'); ok(await back(), '播完：鍵都回來', await pad());
    ok(!(await until(`${RECV} || !!document.querySelector('#vpad .on')`, 700)), '播完手指還按在「接」上：不會自己伸手'); ok(await ev(`${JOY} > 0.5`), '播完手指還按著搖桿：接著走');
    await up(2); await up(1); ok(await until(`${JOY} === 0`, 1500), '放開搖桿就停'); await calm(); ok(same(p0, await pad()), '播完：位置大小跟原本一樣');
    await down(2, ...bump); ok(await until(RECV, 1500), '放開再按「接」：馬上有反應'); await up(2); await calm();

    // ---- 重播中亂按鍵、才按住「接」；再點空白處跳過
    await play(); await sl(400); for (const k of ['spike', 'block', 'dive']) await tap(2, ...await at(k)); await sl(150);
    ok(await ev(`${RP} && !__rp.HL.tr && !__gym.walk.air && !__gym.walk.dive && !__gym.walk.jumpPrep`), '重播中按到原本是鍵的地方：不動、也不會把精華跳掉');
    await down(2, ...bump); await sl(80); await tap(3, ...blank); ok(await until(`!${RP}`, 4000), '點空白處照樣跳過'); ok(await back(), '跳過後：鍵都回來', await pad());
    ok(!(await until(RECV, 700)), '重播中才按住的「接」：跳過後不會自己伸手'); await up(2); await calm(); ok(same(p0, await pad()), '跳過後：位置大小跟原本一樣');

    // ---- 12-28 看得到的「跳過」：重播中才出現、按一下就跳過，不蓋到動作鍵和 ☰
    const SK = `(() => { const b = document.getElementById('rp-skip'), r = b.getBoundingClientRect(); return { see: b.hidden ? 0 : __see(b), at: [r.left + r.width / 2, r.top + r.height / 2], top: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, hit: [...document.querySelectorAll('#tmenu, #vpad button[data-act]')].some((q) => { const o = q.getBoundingClientRect(); return o.width && o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; }) }; })()`;
    ok((await ev(SK)).see === 0, '平常沒有「跳過」'); await play(); await until(`!__rp.HL.tr`, 5000); await sl(400); const k0 = await ev(SK); ok(k0.see > 0.9 && k0.top && k0.in && !k0.hit, '重播中：看得到「跳過」、按得到、沒蓋到別的鍵', k0);
    if (process.env.SHOT) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 }); fs.writeFileSync(path.join(process.env.SHOT, 'replay-skip.jpg'), Buffer.from(r.result.data, 'base64')); }
    await tap(3, ...k0.at); ok(await until(`!${RP}`, 4000), '按「跳過」就跳過'); ok(await back() && (await ev(SK)).see === 0, '跳過後：鍵都回來、「跳過」收掉'); await calm();

    // ---- 中途硬收、播到一半出錯
    await play(); await ev(`__rp.hlAbort(); void 0`); ok(await back(), '重播中途硬收：鍵都回來', await pad()); await calm();
    await play(); await ev(`__rp.RP.A = null; void 0`); const t9 = Date.now(), b9 = await back(); ok(b9 && Date.now() - t9 < 1500, '重播播到一半出錯：馬上收掉、鍵都回來', [Date.now() - t9, await pad()]); await sl(400); const g9 = await ev(`__notes.filter((m) => /重播播到一半出錯/.test(m)).length`); ok(g9 === 1 && !errs.length && !await ev(`!!document.getElementById('err-box')`), '出錯只記一筆、沒有紅框蓋住按鍵', [g9, errs.slice(0, 2)]); await calm();
    await down(2, ...bump); ok(await until(RECV, 1500), '出錯之後：按「接」照樣有反應'); await up(2); ok(same(p0, await pad()), '出錯之後：位置大小跟原本一樣');
    // ---- 最後一分：打完了（結算前）才播，也一樣
    await calm(); await ev(`__rp.VM.phase = 'over'; void 0`); await play(); ok((await pad()).every((q) => q.see === 0), '最後一分的精華：鍵藏起來'); await tap(3, ...blank); ok(await until(`!${RP} && !document.querySelector('#vpad').classList.contains('rp-hide')`, 5000), '最後一分的精華收掉：不再藏著');
    ok(!errs.length, '沒有其他網頁錯誤', errs.slice(0, 3));
  } catch (e) { fails++; console.log('FAIL ' + (e.stack || e)); } finally { try { ws && ws.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(400); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 4, retryDelay: 300 }); } catch (_) { /* 還鎖著 */ } }
  console.log(fails ? 'FAIL ' + fails : 'PASS verify-replay-pad'); process.exit(fails ? 1 : 0);
})();

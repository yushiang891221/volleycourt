'use strict';
// 12-23 玩家「手機版很容易卡鍵」：無畫面瀏覽器用真的觸控按手機按鍵，查手指沒離開就不能中斷、手指離開一定要停
//   1. 系統把手指追蹤收走（iPhone 常見的 lostpointercapture）：搖桿、接、空中扣都要繼續，放開才收尾
//   2. 放開的通知整個沒收到：靠觸控事件附的「螢幕上還有哪些手指」收尾，不能一直走、一直伸手
//   3. 倒地、暫停時先按住：恢復後接上；推著跑也不能又撲一次；只點一下就放的不接
//   4. 跳起來舉、還沒離地就被中斷：不能一直舉著手
//   6. 12-26「跳」換成「撲救」：按下去就撲、方向照搖桿（輕推也算）、沒推往球的落點、沒有球往前；點一下扣＝起跳、空中再點＝吊球；以前調過「跳」位置的照用
//   7. 「撲」固定在「接」旁邊；按住「接」滑進「撲」還是接
//   9. 12-30 使用者「我按了那個按鈕啦 去別的方向 要不會按到別的按鈕」：每顆鍵按住、滑過其他每一顆、停在上面、在上面放開，都只算原本那顆，方向照手指；三種舉球、第一和第三人稱都查；搖桿、轉視角的手指滑到鍵上不算按
//   5. 切到別的 App 再回來、整個觸控被系統取消、三根手指照不同順序放：全部要停，而且下一下馬上按得到
// 用法：node tests/verify-touch-hold.cjs   （ROOT=資料夾 可以查別的版本；GPU=1 用顯示卡）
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
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'touch-hold-')); let br = null, ws = null, fails = 0;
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
    // 比遊戲早掛：記下哪根手指按在哪（拿來收走追蹤）、__eat＝把「放開」吃掉
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cap = {}; addEventListener('gotpointercapture', (e) => { __cap[e.target.dataset?.act || 'joy'] = [e.pointerId, e.target]; }, true);
      window.__lose = (k) => { const q = __cap[k]; if (!q || !q[1].hasPointerCapture(q[0])) return false; q[1].releasePointerCapture(q[0]); return true; };
      for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (window.__eat) e.stopImmediatePropagation(); }, true);` });
    if (!process.env.GPU) await send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = function () {};` });   // 12-26 沒有顯示卡：3D 不真的畫。這支只看手指和按鍵，以前在 GitHub 光畫圖就快四分鐘，超過時間被砍
    const load = async (more = '') => {
    await send('Page.navigate', { url: base + 'gym.html?pwa=skip&site=bs-shenjing&practice=1&dev&debug' + more });
    if (!await until(`window.__gym?.walk?.on && document.querySelector('#vpad button') && document.getElementById('game-loading').hidden`, 150000)) throw new Error('練習場沒載好 ' + errs[0]);
    await until(`(() => { const b = [...document.querySelectorAll('button')].find((x) => ['free', 'freeMenu'].includes(x.dataset.action) || x.textContent.includes('開始自由練習')); if (b) b.click(); document.querySelector('[data-action=beginFree]')?.click(); return !!b; })()`, 4000);
    await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close()); void 0`); await sl(1500);
    }; await load();
    const F = new Map(), pts = () => [...F].map(([i, q]) => ({ x: q[0], y: q[1], id: i, radiusX: 8, radiusY: 8, force: 1 }));
    const down = async (i, x, y) => { F.set(i, [x, y]); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); };
    const move = async (i, dx, dy = 0) => { const q = [...F.get(i)]; for (let k = 1; k <= 4; k++) { F.set(i, [q[0] + dx * k / 4, q[1] + dy * k / 4]); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); await sl(20); } };
    const up = async (i) => { const q = F.get(i); F.delete(i); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: q[0], y: q[1], id: i }] }); };
    const cancel = async () => { F.clear(); await send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); };
    const B = {}; for (const a of ['spike', 'dive', 'block', 'bump', 'set']) B[a] = await ev(`(() => { const r = document.querySelector('#vpad button[data-act="${a}"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    // 輕點扣：按下不等網頁處理完就放開（真的手指不會等手機）；FLOAT＝一離地就讓他飄久一點，沒有顯示卡的機器也來得及按
    const tapSpike = async () => { const a = down(2, ...B.spike); await sl(40); await Promise.all([a, up(2)]); }, FLOAT = `(() => { const a = __gym.walk.air; if (!a) return false; a.g = 0.5; a.vy = 0.8; return true; })()`;
    const J = [180, 280], JOY = `Math.hypot(__gym.walk.joy.x, __gym.walk.joy.y)`, RECV = `!!__gym.walk.recv?.hold`, SET = `!!__gym.walk.setAim`;
    const still = async (x, ms = 500) => !(await until(`!(${x})`, ms));   // 這段時間裡一直成立

    // ---- 1. 追蹤被收走
    await down(1, ...J); await move(1, 45); await until(`${JOY} > 0.5`); const l1 = await ev(`__lose('joy')`); await move(1, -90);
    ok(l1 && await until(`__gym.walk.joy.x < -0.5`, 1500), '搖桿：追蹤被收走，手指往左拖還是跟著走'); await up(1); ok(await until(`${JOY} === 0`, 1500), '搖桿：放開就停');
    await down(2, ...B.bump); await move(2, 24); await until(RECV); const l2 = await ev(`__lose('bump')`); await move(2, 10);
    ok(l2 && await still(RECV), '接：追蹤被收走，手還伸著'); await up(2); ok(await until(`!${RECV}`, 1500), '接：放開就收手');
    await tapSpike(); await until(FLOAT); await ev(`__gym.walk.swing = null; void 0`);   /* 起跳那一下的揮手先收掉，這裡只查追蹤被收走 */   /* 飄久一點：沒有顯示卡的機器也來得及按 */ await down(2, ...B.spike); await move(2, 16); const l3 = await ev(`__lose('spike')`); await move(2, 8); await up(2);
    ok(l3 && await until(`!!__gym.walk.swing`, 1000), '空中扣：追蹤被收走，放開還是會揮臂'); await ev(`__gym.walk.air = null; void 0`); await until(`!__gym.walk.air && !__gym.walk.swing`);

    // ---- 2. 放開的通知沒收到
    await ev('window.__eat = true'); await down(1, ...J); await move(1, 45); await down(2, ...B.bump); await until(`${RECV} && ${JOY} > 0.5`); await up(2);
    ok(await until(`!${RECV}`, 1500) && await ev(`${JOY} > 0.5`), '接的放開沒收到：手收起來，搖桿那根手指不受影響'); await up(1); ok(await until(`${JOY} === 0`, 1500), '搖桿的放開沒收到：也會停'); await ev('window.__eat = false');

    if (process.env.CPU) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.CPU });   // 本機模擬慢機器：CPU=6 node tests/verify-touch-hold.cjs
    // ---- 3. 倒地、暫停時先按住
    // 倒地鎖住到檢查說可以站（12-23 GitHub 機器慢：以前只倒 0.8 秒，還沒讀到「倒地時沒伸手」人就站起來了，faa2ec1 紅在這裡）
    const lie = `__gym.walk.dive = null; __gym.walk.air = null; Object.defineProperty(__gym.walk, 'down', { configurable: true, enumerable: true, get: () => 0.8, set() {} }); void 0`;
    const rise = `Object.defineProperty(__gym.walk, 'down', { configurable: true, enumerable: true, writable: true, value: 0.05 }); void 0`, stood = `!(__gym.walk.down > 0)`;
    for (const [k, x, n] of [['bump', RECV, '接'], ['set', SET, '舉']]) { await ev(lie); await down(2, ...B[k]); await sl(80); const early = await ev(x); await ev(rise); await until(stood); const got = await until(x, 4000); ok(!early && got, `倒地時按住「${n}」：站起來就接上`, { 倒地時就伸手: early, 站起來有接上: got }); await up(2); await until(`!${x}`, 2500); await sl(300); }
    await ev(lie); await down(1, ...J); await move(1, 120); await down(2, ...B.bump); await sl(80); await ev(rise); await until(stood); ok(await until(RECV, 4000) && !await ev('!!__gym.walk.dive'), '推著跑、倒地時按住「接」：站起來是接，不會又撲一次'); await up(2); await up(1);
    await ev(lie); await down(2, ...B.bump); await sl(80); await up(2); await ev(rise); await until(stood); ok(await still(`!${RECV}`, 500), '倒地時點一下就放：站起來不會自己伸手');
    const PZ = `Object.defineProperty(__gym.walk, 'paused', { configurable: true, enumerable: true, get: () => true, set() {} }); void 0`, go = `(Object.defineProperty(__gym.walk, 'paused', { configurable: true, enumerable: true, writable: true, value: false }), true)`;   // 鎖住暫停（遊戲看到沒理由的暫停會自己放開）
    await ev(PZ); await down(1, ...J); await move(1, 45); await down(2, ...B.bump); await sl(80); const p0 = await ev(`[${JOY}, ${RECV}, !!__gym.walk.paused]`); await until(go);
    ok(p0[0] === 0 && !p0[1] && p0[2] && await until(`${JOY} > 0.5 && ${RECV}`, 1500), '暫停時先按住搖桿和「接」：恢復後都接上', p0); await up(2); await up(1); ok(await until(`${JOY} === 0 && !${RECV}`, 1500), '接上之後放開：都停');
    await ev(PZ); await down(1, ...J); await down(2, ...B.bump); await sl(80); await up(2); await up(1); await until(go); ok(await still(`${JOY} === 0 && !${RECV}`, 500), '暫停時按了又放：恢復後不會自己動');

    // ---- 4. 跳起來舉、還沒離地就中斷：拿一顆球、按「舉」自己拋出去，再讓它從頭上飛過
    if (!await ev('__gym.balls.length')) { await ev('if (!__gym.walk.hold) __gym.grab(); void 0'); await sl(200); await down(2, ...B.set); await sl(60); await up(2); await until('__gym.balls.length > 0', 3000); }
    await until(`!${SET} && !__gym.walk.air`, 3000);
    if (await ev(`(() => { const w = __gym.walk, b = __gym.balls[0]; if (!b) return false; b.rest = 0; b.m.position.set(w.x - 3.8, 2.9, w.z); b.v.set(9, 1.5, 0); return true; })()`)) { await down(2, ...B.set); const jp = await until(`!!__gym.walk.jumpPrep || !!__gym.walk.air`, 400); await cancel(); await sl(1200); ok(jp && !await ev(SET), '跳起來舉、還沒離地就中斷：不會一直舉著手', { 有起跳: jp }); }
    else ok(false, '沒有球可以測跳起來舉');
    // ---- 5. 切出去、整個取消、多指
    const none = `${JOY} === 0 && !${RECV} && !__gym.walk.keys.has(' ') && !document.querySelectorAll('#vpad button.on').length`;
    const next = async (n) => { await until('!__gym.walk.air && !__gym.walk.jumpPrep', 3000); await down(1, ...J); await move(1, 45); await down(2, ...B.bump); ok(await until(`${JOY} > 0.5 && ${RECV}`, 1500), n + '：下一下馬上按得到'); await up(2); await up(1); ok(await until(none, 1500), n + '：再放開都停'); };
    await down(1, ...J); await move(1, 45); await down(2, ...B.bump); await until(`${JOY} > 0.5 && ${RECV}`); await ev(`dispatchEvent(new Event('blur')); void 0`); ok(await until(none, 1500), '切到別的 App：搖桿和「接」都停'); await up(2); await up(1); await next('切到別的 App 再回來');
    await down(1, ...J); await move(1, 45); await down(2, ...B.bump); await until(`${JOY} > 0.5 && ${RECV}`); await cancel(); ok(await until(none, 1500), '整個觸控被系統取消：都停'); await next('被系統取消後');
    for (const order of [[1, 2, 3], [3, 1, 2], [2, 3, 1]]) { await until('!__gym.walk.air && !__gym.walk.jumpPrep', 3000); await down(1, ...J); await move(1, 45); await down(2, ...B.bump); await down(3, ...B.block); await sl(60); for (const i of order) await up(i); ok(await until(none, 1500), `三根手指照 ${order.join('、')} 的順序放：都停`); }
    await next('三根手指之後');
    // ---- 6. 撲救鍵、點扣起跳
    await until('!__gym.walk.air && !__gym.walk.jumpPrep', 3000);
    const watchDive = () => ev(`(() => { const w = __gym.walk; let d = null; window.__dv = null; Object.defineProperty(w, 'dive', { configurable: true, enumerable: true, get: () => d, set(v) { d = v; if (v && v.vx !== undefined && v !== window.__dvo) { window.__dvo = v; window.__dv = { vx: v.vx, vz: v.vz, yaw: w.yaw, x: w.x, z: w.z, joy: [w.joy.x, w.joy.y] }; } } }); })(); void 0`); await watchDive();
    const calm = async () => { await ev(`__gym.walk.dive = null; __gym.walk.down = 0; __gym.walk.recv = null; __gym.walk.air = null; __gym.balls.forEach((b) => { b.rest = 9; b.v.set(0, 0, 0); }); window.__dv = null; void 0`); await sl(120); };
    const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / Math.hypot(...a) / Math.hypot(...b)))) * 180 / Math.PI;
    const way = (d, jx, jy) => [-Math.sin(d.yaw) * -jy + Math.cos(d.yaw) * jx, -Math.cos(d.yaw) * -jy - Math.sin(d.yaw) * jx];
    await calm(); await down(1, ...J); await move(1, 14, 6); await down(2, ...B.dive); await until('__dv', 1500); let d = await ev('__dv'); await up(2); await up(1);
    ok(d && Math.hypot(...d.joy) < 0.6 && ang([d.vx, d.vz], way(d, ...d.joy)) < 2, '搖桿輕推＋撲：手指還沒放開就撲，方向＝搖桿', d);
    await calm(); await down(2, ...B.dive); await until('__dv', 1500); d = await ev('__dv'); await up(2); ok(d && ang([d.vx, d.vz], way(d, 0, -1)) < 2, '沒推搖桿、沒有球：往前撲', d);
    await calm(); const put = `(() => { const w = __gym.walk, b = __gym.balls[0], c = Math.cos(w.yaw), s = Math.sin(w.yaw); b.rest = 0; b.mine = false; b.m.position.set(w.x + c * 2.5, 6, w.z - s * 2.5); b.v.set(0, 0.01, 0); return true; })()`;   // 右手邊 2.5 公尺、直直掉下來
    await ev(put); await down(2, ...B.dive); await until('__dv', 1500); d = await ev('__dv'); await up(2); ok(d && ang([d.vx, d.vz], way(d, 1, 0)) < 8, '沒推搖桿、球在右邊：往球的落點撲', d);
    await calm(); await ev(put); await down(1, ...J); await move(1, -30); await down(2, ...B.dive); await until('__dv', 1500); d = await ev('__dv'); await up(2); await up(1); ok(d && ang([d.vx, d.vz], way(d, -1, 0)) < 2, '球在右邊、搖桿推左：照搖桿往左撲', d);
    await calm(); await down(1, ...J); await move(1, 120); await until('__gym.walk.joyRun', 1500); await down(2, ...B.bump); ok(await until('__gym.walk.recv && __gym.walk.recv.hold', 1500) && await ev('!__dv && !__gym.walk.dive'), '推著跑按「接」就是接球，不會撲'); await up(2); await up(1);
    await calm(); await tapSpike(); const j1 = await until(FLOAT, 3000), tap = await ev(`!!__gym.walk.swing?.tap`); await ev(`__gym.walk.charge = null; __gym.walk.swing = { t: 0, tip: false, done: false, prev: null, chg: null, dump: false, tap: true }; void 0`);   // 慢機器：手指是輕點就要認得是輕點（tap），再直接擺成「那一下還在等球」
    await down(3, ...B.dive); await sl(40); await up(3); const nd = await ev('!__dv'); await ev(`(() => { const p = document.querySelector('#vpad button[data-act="spike"]'), q = p.getBoundingClientRect(), o = { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'mouse', clientX: q.left + 9, clientY: q.top + 9 }; p.dispatchEvent(new PointerEvent('pointerdown', o)); window.__c1 = !!__gym.walk.charge; p.dispatchEvent(new PointerEvent('pointerup', o)); })(); void 0`);
    ok(j1 && tap && nd && await ev('__c1 && __gym.walk.swing?.tip === true'), '點一下扣＝起跳；空中按撲沒反應；空中再點扣＝吊球', { j1, tap, nd }); await calm();
    const old = await ev(`(() => { const k = 'vb.touchLayout2', was = localStorage.getItem(k); localStorage.setItem(k, JSON.stringify({ _v: 2, jump: [-222, -111, 1.3] })); vbTouchLayoutApply(); const s = document.querySelector('#vpad .tb-dive').style, r = [s.getPropertyValue('--dx'), s.getPropertyValue('--dy'), s.getPropertyValue('--k')]; was == null ? localStorage.removeItem(k) : localStorage.setItem(k, was); vbTouchLayoutApply(); return r; })()`);
    ok(old.join() === '-222px,-111px,1.3', '以前調過「跳」的位置和大小：撲救照用', old);
    // ---- 7. 「撲」固定在「接」旁邊；按住「接」滑進「撲」還是接（12-26～12-29 是會撲，12-30 改掉）
    const pos = (k) => ev(`(() => { const r = document.querySelector('#vpad .tb-${k}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; })()`);
    await sl(300); const b1 = await pos('bump'), d1 = await pos('dive'), room = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2], near = { dive: room(b1, d1) }; for (const k of ['spike', 'set', 'block']) near[k] = room(b1, await pos(k));
    ok(near.dive >= 6 && near.dive <= 40 && near.dive <= near.set && near.dive <= near.block, '「撲」緊鄰「接」，中間有留空', near);
    await calm(); await down(2, b1[0], b1[1]); await until(RECV, 1500); await move(2, 60); await move(2, -110); ok(await ev(`${RECV} && !__dv && Math.abs(__gym.walk.recvAim) > 0.1`), '按住「接」左右拖：轉手臂，不會撲'); await up(2);
    await calm(); await down(2, b1[0], b1[1]); await until(RECV, 1500); await move(2, d1[0] - b1[0], d1[1] - b1[1]); await sl(120); ok(await ev(`${RECV} && !__dv`), '按住「接」滑進「撲」：還是接，不會撲'); await up(2); ok(await until(`!${RECV}`, 1500) && !await ev('!!__dv'), '在「撲」上面放開：收手，也不會撲');
    await calm(); { const q = await pos('spike'), e = Math.hypot(d1[0] - q[0], d1[1] - q[1]), k = q[2] * 0.95 / e; await down(2, q[0] + (d1[0] - q[0]) * k, q[1] + (d1[1] - q[1]) * k); await sl(60); await up(2); ok(await until('!!__gym.walk.air || !!__gym.walk.jumpPrep', 1500) && !await ev('!!__dv'), '按在「扣」靠「撲」的邊邊：是扣，不會撲'); await until('!__gym.walk.air && !__gym.walk.jumpPrep', 3000); }
    await calm(); await down(2, ...B.set); const hs = await until(SET, 1500); await up(2); ok(hs && await until(`!${SET}`, 1500), '「舉」按得到、放開不會卡住');
    const keep = await ev(`(() => { const k = 'vb.touchLayout2', was = localStorage.getItem(k), has = () => document.body.classList.contains('pad-row'), r = [has()]; localStorage.setItem(k, JSON.stringify({ _v: 2, set: [-120, -100, 1] })); vbTouchLayoutApply(); r.push(has()); was == null ? localStorage.removeItem(k) : localStorage.setItem(k, was); vbTouchLayoutApply(); r.push(has()); return r; })()`); ok(keep.join() === 'true,false,true', '以前自己擺過的人照他原本的排法，沒擺過的用新排法', keep);
    await calm();
    // ---- 9. 一根手指只算按下去的那顆鍵（12-30）
    //   只有真的按到才會：鍵變亮（on）、按鍵次數加一（vbTouchStat）、抖一下（animate）→ 三樣都記，別顆一次都不能有
    const watchKeys = () => ev(`(() => { window.__lit = []; window.__shk = []; window.__cnt = {}; const vs = vbTouchStat; globalThis.vbTouchStat = () => { const q = vs(); for (const [k, v] of Object.entries(q || {})) __cnt[k] = (__cnt[k] || 0) + v; return q; };   /* 沒在比賽時遊戲每格清掉次數：先抄一份 */ const K = [...document.querySelectorAll('#vpad button[data-act]')]; for (const b of K) { new MutationObserver(() => { if (b.classList.contains('on')) __lit.push(b.dataset.act); }).observe(b, { attributes: true, attributeFilter: ['class'] }); const a = b.animate.bind(b); b.animate = (...q) => { __shk.push(b.dataset.act); return a(...q); }; } })(); void 0`); await watchKeys();
    const KEYS = ['spike', 'set', 'bump', 'block', 'dive'], NM = { spike: '扣', set: '舉', bump: '接', block: '攔', dive: '撲' }, P9 = {}; for (const k of KEYS) P9[k] = await pos(k);
    const stat = () => ev(`(() => { vbTouchStat(); const s = __cnt; __cnt = {}; const L = [...new Set(__lit)], S = [...new Set(__shk)]; __lit.length = __shk.length = 0; return { n: Object.fromEntries(${JSON.stringify(KEYS)}.filter((k) => s[k]).map((k) => [k, s[k]])), lit: L, shk: S }; })()`);
    const only = (q, k) => Object.keys(q.n).join() === k && q.n[k] === 1 && q.lit.every((x) => x === k) && q.shk.every((x) => x === k);
    const free9 = async () => { await ev(`(() => { const w = __gym.walk; w.air = null; w.jumpPrep = null; w.swing = null; w.charge = null; w.setQ = null; w.blkAim = 0; w.recvAim = 0; w.sta = 1; if (__gym.STA) __gym.STA.v = 1; })(); void 0`); await calm(); await until(`!${SET} && !__gym.walk.air && !document.querySelectorAll('#vpad button.on').length`, 2500); };
    const HOLD = { bump: RECV, set: SET, spike: `!!__gym.walk.charge || !!__gym.walk.chargeArm || !!__gym.walk.jumpPrep`, block: `!!__gym.walk.air?.block || __gym.walk.jumpPrep?.kind === 'block'` };
    // 每顆鍵：按住 → 滑過其他每一顆（停一下）→ 在最後那顆上面放開；四種結尾都走到
    const sweep = async (tag, keys) => {
      const bad = [], cut9 = []; let n = 0;
      for (const k of keys) for (const last of KEYS) { if (last === k) continue; await free9(); await stat(); const via = KEYS.filter((x) => x !== k && x !== last); let x = P9[k][0], y = P9[k][1]; await down(2, x, y); await sl(30); const held = !HOLD[k] || await until(HOLD[k], 700);
        for (const t of [...via, last]) { F.set(2, [P9[t][0], P9[t][1]]); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); await sl(35); }
        const on = await ev(`document.querySelectorAll('#vpad button.on').length === 1 && document.querySelector('#vpad button.on').dataset.act === '${k}'`); if (!held || !on || ((k === 'bump' || k === 'set') && !await ev(HOLD[k]))) cut9.push(NM[k] + '→' + NM[last]);
        await up(2); await sl(30); const q = await stat(); n++; if (!only(q, k)) bad.push({ 按: NM[k], 放在: NM[last], ...q }); }
      ok(!bad.length, `${tag}：每顆鍵滑過其他每一顆、在上面放開 ${n} 種，別顆都沒反應、沒變亮、沒抖`, bad.slice(0, 4)); ok(!cut9.length, `${tag}：滑到別顆上，原本那顆還按著、沒被取消`, cut9);
    };
    const flipView = async () => { await ev(`document.getElementById('tview').click(); void 0`); await sl(300); };
    await sweep('平常的視角', KEYS); await flipView(); await sweep('換另一種視角', KEYS); await flipView();
    await load('&feel=1&setpick=1'); await watchDive(); await watchKeys(); for (const k of KEYS) P9[k] = await pos(k); await sweep('新版第三人稱', KEYS.filter((k) => k !== 'set'));   // 重新開一次：測試站的樣子
    for (const [nm, v] of [['新舉球', { setOld: false, setRaw: false }], ['舊舉球', { setOld: true, setRaw: false }], ['舊舉球・沒有輔助', { setOld: true, setRaw: true }]]) { await ev(`VBSettings.update(${JSON.stringify(v)}); void 0`); await sl(150); await sweep(nm, ['set']); } await ev(`VBSettings.update({ setOld: false, setRaw: false }); void 0`);
    // 方向照手指：接轉手臂、攔移雙手、撲選方向，滑過別顆也一樣
    for (const s9 of [-1, 1]) {
      await free9(); await down(2, ...P9.bump); await until(RECV, 1500); await move(2, s9 * 70); const a = await ev('__gym.walk.recvAim'); await up(2); ok(Math.sign(a) === s9 && Math.abs(a) > 0.2, `接：往${s9 < 0 ? '左' : '右'}滑，手臂轉那邊`, a);
      await free9(); await down(2, ...P9.block); const u = await until('!!__gym.walk.air?.block', 2500); await ev(FLOAT); await move(2, s9 * 60); const bl = await ev('__gym.walk.blkAim'); await up(2); ok(u && Math.sign(bl) === s9 && Math.abs(bl) > 0.1, `攔：往${s9 < 0 ? '左' : '右'}滑，手移那邊`, { u, bl });
    }
    for (const t of KEYS) { if (t === 'dive') continue; await free9(); const v = [P9[t][0] - P9.dive[0], P9[t][1] - P9.dive[1]]; await down(2, ...P9.dive); F.set(2, [P9[t][0], P9[t][1]]); await Promise.all([send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }), sl(40)]); await until('__dv', 1500); const g = await ev(`__gym.walk.dive ? { vx: __gym.walk.dive.vx, vz: __gym.walk.dive.vz, yaw: __dv.yaw } : __dv`); await up(2); ok(g && ang([g.vx, g.vz], way(g, ...v)) < 3, `撲：滑到「${NM[t]}」上，往那個方向撲`, g); }
    // 兩根手指各管各的鍵；搖桿、轉視角的手指滑到鍵上不算按
    await free9(); await stat(); await down(2, ...P9.bump); await until(RECV, 1500); await down(3, ...P9.block); await sl(60); { const q = await stat(); ok(q.n.bump === 1 && q.n.block === 1 && Object.keys(q.n).length === 2, '兩根手指同時按兩顆：兩顆都算', q); } await up(3); await up(2);
    for (const [nm, x, y] of [['搖桿', ...J], ['轉視角', 480, 110]]) { await free9(); await stat(); await down(1, x, y); await move(1, 12, 6); for (const k of KEYS) { F.set(1, [P9[k][0], P9[k][1]]); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); await sl(35); } await up(1); await sl(30); const q = await stat(); ok(!Object.keys(q.n).length && !q.lit.length && !q.shk.length, `${nm}的手指滑過每一顆鍵、在上面放開：都不算按`, q); }
    // 按著「扣」時，搖桿放開不能把球打出去（兩種視角）
    for (const n9 of [1, 2]) { await free9(); await down(1, ...J); await move(1, 30); await down(2, ...P9.spike); const u = await until('!!__gym.walk.air && !!__gym.walk.charge', 2500); await ev(FLOAT); await up(1); await sl(60); const c = await ev('!!__gym.walk.charge && !__gym.walk.swing'); await up(2); ok(u && c && await until('!!__gym.walk.swing || !__gym.walk.charge', 1000), `按著「扣」放開搖桿：不會自己揮（視角 ${n9}）`, { u, c }); await free9(); await flipView(); }
    await free9();
    // ---- 8. 小手機、瀏海手機：按鍵都不互相蓋到、不超出畫面，字放得進圓裡
    const LAY = `(() => { const C = [...document.querySelectorAll('#vpad button[data-act]')].filter((b) => !b.hidden && b.offsetWidth).map((b) => { const r = b.getBoundingClientRect(); return { k: b.dataset.act, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2, box: [r.left, r.top, r.right, r.bottom] }; }), bad = []; let gap = 99;
      for (const e of document.querySelectorAll('#vpad .tt')) { const q = e.getBoundingClientRect(), o = e.parentNode.getBoundingClientRect(); if (o.width && q.width && (q.width > o.width * 0.86 || q.width < 20)) bad.push(e.textContent + ' 的字 ' + Math.round(q.width) + '／' + Math.round(o.width)); }
      for (const a of C) { if (a.box[0] < 0 || a.box[1] < 0 || a.box[2] > innerWidth || a.box[3] > innerHeight) bad.push(a.k + ' 超出 ' + a.box.map(Math.round)); for (const b of C) if (a.k < b.k) { const g = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r; gap = Math.min(gap, g); if (g < -1) bad.push(a.k + '／' + b.k + ' 蓋到 ' + g.toFixed(1)); }
        for (const e of document.querySelectorAll('.tgyro, .tbar button, #touch-top button, .tmenu, .tview')) { const q = e.getBoundingClientRect(); if (!q.width || getComputedStyle(e).visibility === 'hidden') continue; const dx = Math.max(q.left - a.x, 0, a.x - q.right), dy = Math.max(q.top - a.y, 0, a.y - q.bottom); if (Math.hypot(dx, dy) < a.r - 1) bad.push(a.k + ' 蓋到 ' + (e.textContent.trim() || e.className)); } }
      return { n: C.length, gap: +gap.toFixed(1), bad }; })()`;
    for (const [nm, w, h, l] of [['小手機', 568, 320, 0], ['一般手機', 667, 375, 0], ['瀏海手機', 852, 393, 59], ['長手機', 915, 412, 0]]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } }); await send('Emulation.setSafeAreaInsetsOverride', { insets: { left: l, right: l, bottom: l ? 21 : 0 } });
      await sl(450); const q = await ev(LAY); if (l) { const R = await ev(`Math.min(...[...document.querySelectorAll('#vpad button[data-act]')].filter((b) => !b.hidden && b.offsetWidth).map((b) => innerWidth - b.getBoundingClientRect().right))`); ok(R >= 48, '反過來拿、動態島在右邊：壓不到按鍵', R); } ok(q.n >= 5 && !q.bad.length, `${nm} ${w}×${h}：按鍵不互相蓋到、不超出畫面、字放得下`, q);
    }
    ok(!await ev(`document.querySelectorAll('#vpad button.on').length`), '最後沒有按鍵還亮著'); ok(!errs.length, '沒有網頁錯誤', errs.slice(0, 3));
  } catch (e) { fails++; console.log('FAIL ' + (e.stack || e)); } finally { try { ws && ws.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(400); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 4, retryDelay: 300 }); } catch (_) { /* 還鎖著 */ } }
  console.log(fails ? 'FAIL ' + fails : 'PASS verify-touch-hold'); process.exit(fails ? 1 : 0);
})();

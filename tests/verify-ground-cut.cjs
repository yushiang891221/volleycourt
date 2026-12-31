'use strict';
// 使用者 12-30「稻田看不到落點圈 而且球有一半在水下應該要看不到才對 雪地跟沙灘也應該有這個問題…球的光圈也會有些微跑位的問題」
//   真的打開遊戲，沙灘、雪地、稻田（和室內對照）各畫幾張，數畫面上的點：
//   1. 三種落點圈都看得到，而且跟旁邊的地夠分明  2. 沙、雪、水面以下：球和光圈一個點都沒有；上面的照樣有
//   3. 人擋住球時光圈照舊透出來（只有地面以上）  4. 球落地壓扁時光圈跟著球的中心  （室內也要：總機 12-31）  5. 稻田的人水面以下看不到腿  6. 室內光圈照舊整圈、圈底下沒有墊深色
// 用法：node tests/verify-ground-cut.cjs   （會開無畫面瀏覽器約 1～3 分鐘，本機跑要先拿鎖、加 GPU=1；HTML=舊版 gym.html 可以確認這支真的抓得到；
//   SLOW=8000 讓人物「先編譯、送貼圖」那步多花 8 秒、之後每張畫面多花 1.2 秒，照出慢的機器上人先藏著、倒影沒更新那兩段）
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), HTML = process.env.HTML || path.join(root, 'gym.html'), sl = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const SLOW = +process.env.SLOW || 0, slowPrep = (s) => { if (!SLOW) return s; const k = 'setRealPace(5, realPrep)'; assert(s.includes(k), '找不到人物準備那一步'); return s.replace(k, `setRealPace(5, async (o) => { await new Promise((r) => setTimeout(r, ${SLOW})); return realPrep(o); })`); };
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u === '/gym.html' ? HTML : path.join(root, path.normalize(u)); if (u !== '/gym.html' && !f.startsWith(path.resolve(root))) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } if (u === '/gym.html') { const k = 'window.__gym = { THREE,', s = slowPrep(d.toString('utf8')); assert(s.includes(k), '找不到測試入口'); d = Buffer.from(s.replace(k, 'window.__gym = { ev: (s) => eval(s), THREE,')); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });
// 在遊戲裡跑（看得到遊戲自己的變數）
const PAGE = String.raw`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms)), gl = renderer.getContext(), W = renderer.domElement.width, H = renderer.domElement.height, V = THREE.Vector3, soft = mapSoft();
  window.requestAnimationFrame = () => 0; await sl(200); { const t = performance.now(); performance.now = () => t; }   /* 時間停住：稻田的球浮著晃，畫得慢的機器前後兩張會差幾點 */
  if (TP.av) TP.av.g.visible = false; hands.visible = false; for (const a of LIVE_AVS) if (a.g) a.g.visible = false; for (const b of balls) b.m.visible = false;
  const px = () => { vbDraw(); const a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; }, lum = (a, i) => 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2];
  const diff = (A, B, f, th = 10) => { let n = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > th) { n++; f && f((i / 4) % W, (i / 4 / W) | 0, i); } return n; };
  const cam = (x, y, z, tx, ty, tz, fov) => { camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); };
  // 畫面上這一點，在「通過球心、正對鏡頭」那個面上的高度
  const N = new V(), Q = new V(), yAt = (x, y, D) => { Q.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, 0.5).unproject(camera).sub(camera.position); camera.getWorldDirection(N); return camera.position.y + Q.y * (N.dot(new V().subVectors(D, camera.position)) / N.dot(Q)); };
  const o = { kind: MAPX.kind || '室內', px: W * H };
  // ---- 球：釘在沙雪裡／浮在水面上／停在地板上
  const m = newBallMesh(), b = { m, v: new V(), rest: 1 }; m.userData.ball = b; m.position.set(2.5, 0.105, 1.5); if (soft && MAPX.kind !== 'paddy') { m.position.y = 0.03; b.fallV = 16; b.fallD = [3, 0]; b.sink = 0.075; }
  ballsGroup.add(m); balls.push(b); if (soft && MAPX.kind !== 'paddy') { mapMound(b); for (let i = 0; i < 40; i++) mapMoundTick(0.03); } vbTrailStart(b, 1, 'spike'); const T = TRAIL.list[TRAIL.list.length - 1], h = T.halo;
  T.glow.visible = T.core.visible = false; h.visible = true; h.material.opacity = 1; h.scale.setScalar(2 * TRAIL.haloR); h.position.copy(m.position);
  cam(2.5, 1.1, 4.1, 2.5, 0.25, 1.5, 32); vbDraw(); const D = m.userData.drawAt.clone(), R = BALL_R * BALL_VIS, G = soft ? mapGroundY(2.5, 1.5) : 0;
  for (const who of ['沒人擋', '人擋住']) {
    let bx = null; if (who === '人擋住') { bx = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.6, 0.04), new THREE.MeshBasicMaterial({ color: '#335577' })); bx.position.set(2.5, 0.8, 2.6); scene.add(bx); }
    const A = px(); h.visible = false; const B = px(); h.visible = true; let up = 0, down = 0, low = 9; diff(A, B, (x, y) => { const q = yAt(x, y, D); low = Math.min(low, q); if (q < G - 0.012) down++; else up++; }); o[who] = { up, down, low: +(low - G).toFixed(3) }; if (bx) scene.remove(bx);
  }
  { h.visible = false; const A = px(); m.visible = false; const B = px(); m.visible = true; let n = 0, down = 0; const C = camera.position, d = new V();   // 球：每個看得到的點打一條線到球面上，算那一點多高
    diff(A, B, (x, y) => { d.set((x + 0.5) / W * 2 - 1, (y + 0.5) / H * 2 - 1, 0.5).unproject(camera).sub(C).normalize(); const q = new V().subVectors(C, D), k = q.dot(d), s = k * k - q.lengthSq() + R * R; if (s < 0) return; n++; if (C.y + d.y * (-k - Math.sqrt(s)) < G - 0.02) down++; }, 24); o.球 = { n, down, sink: +(G - (D.y - R)).toFixed(3) }; h.visible = true; }
  // ---- 壓扁那一下：光圈的中心＝球的中心（底不動）
  { const at = [], bl = [], o0 = h.onAfterRender, o1 = m.onAfterRender, gap = () => +(at.pop() - bl.pop()).toFixed(4);   // 兩個都量同一格真的畫出來的位置（稻田的球浮著晃，隔一格就不一樣）
    h.onAfterRender = function () { at.push(this.matrixWorld.elements[13]); o0.apply(this, arguments); }; m.onAfterRender = function () { bl.push(this.matrixWorld.elements[13]); o1.apply(this, arguments); };
    o.壓扁 = 0; for (const q of [[1.08, 0.85], [1.264, 0.56], [0.934, 1.11]]) { m.userData.wsq = q; vbDraw(); const g = gap(); if (Math.abs(g) > Math.abs(o.壓扁)) o.壓扁 = g; } /* 輕、室內最重的一下、彈回來拉長 */ m.userData.wsq = null; vbDraw(); o.平常 = gap(); h.onAfterRender = o0; m.onAfterRender = o1; }
  m.visible = h.visible = false; for (const q of SAND.mounds || []) q.m.visible = false;
  // ---- 地上的圈：近（4 公尺）、遠（10 公尺）
  if (!VB.ringLand) vbRingsMake(); if (typeof mapRingLook === 'function') for (const r of [VB.ringLand, VB.ringFar, VB.ringSet]) mapRingLook(r); VB.ringHot.visible = false; o.色 = {}; o.圈 = {};
  for (const [far, y, z] of [['近', 1.9, 5.5], ['遠', 2.4, 11.5]]) { cam(2.5, y, z, 2.5, 0.2, 1.5, 40); const B = px();
    for (const [nm, r] of [['自己這邊', VB.ringLand], ['對面', VB.ringFar], ['攻擊點', VB.ringSet]]) { r.position.set(2.5, 0.02, 1.5); r.scale.setScalar(1); r.visible = true; const A = px(); r.visible = false; let hi = 0, lo = 0, yel = 0; const n = diff(A, B, (x, y2, i) => { const e = lum(A, i) - lum(B, i); hi = Math.max(hi, e); lo = Math.min(lo, e); if (A[i] > 120 && A[i] - A[i + 2] > 60 && A[i + 1] - A[i + 2] > 40 && A[i + 1] < A[i] * 1.05) yel++; }, 6); o.色[nm + far] = yel; o.圈[nm + far] = [n, Math.round(hi - lo)]; } }
  // ---- 人站在水裡：水面以下不能看到腿（黑邊、倒影被腿切出來的形狀都算）；把整個人藏起來再畫一次，水面以下要一模一樣（12-31 使用者看圖說「修」）
  if (TP.av && (MAPX.kind === 'paddy' || !soft)) { const g = TP.av.g, body = []; g.visible = true; g.updateMatrixWorld(true); g.traverse((q) => { if (!q.isMesh || (q.material && q.material.polygonOffsetFactor <= -8)) return; body.push(q); if (q.userData.of) q.visible = q.userData.of.visible; });
    const e = TP.av.real.B.pelvis.matrixWorld.elements, P = new V(e[12], G + 0.03, e[14]), [fx, fz] = vbFwd(); cam(P.x + fx * 2.2, 1.1, P.z + fz * 2.2, P.x, 0.35, P.z, 30);
    if (MAPX.kind === 'paddy') { TP.av._drv = performance.now(); mapStep(0); }   /* 倒影每張畫面更新一次，人超過 1 秒沒更新就不畫；慢的機器一張就超過 1 秒 → 時間停在那一張就是 0（12-31 GitHub 偶發），所以這裡照遊戲每張畫面呼叫的那支（mapStep）再算一次 */
    const A = px(); for (const q of body) q.layers.set(5); const B = px(); for (const q of body) q.layers.set(0); let up = 0, down = 0; diff(A, B, (x, y) => { if (yAt(x, y, P) < G - 0.05) down++; else up++; });
    const ol = body.filter((q) => q.userData.of); for (const q of ol) q.layers.set(5); const C = px(); for (const q of ol) q.layers.set(0); o.腿 = { up, down, line: diff(A, C), 倒影: MAPX.kind === 'paddy' ? PADDY.rf.count : 0 }; g.visible = false; }
  o.墊 = VB.ringLand.userData.base.visible; o.邊 = VB.ringLand.userData.edge.visible; return o;
})()`;
(async () => {
  assert(exe, '找不到 Chrome／Edge（可以用 CHROME_PATH 指定）'); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } }, profs = []; let br = null, tg = null, ws = null; const res = {}, errs = [];
  try {
    for (let n = 0; n < 3 && !tg; n++) { const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ground-cut-')); profs.push(prof); if (br) kill(br);
      br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--ignore-gpu-blocklist', ...(process.env.GPU === '1' ? ['--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), ...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore', windowsHide: true });
      if (process.platform === 'win32') { try { os.setPriority(br.pid, 19); execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${br.pid}).ProcessorAffinity=3`], { stdio: 'ignore' }); } catch (_) { /* 設不了就算了 */ } }
      for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } } }
    assert(tg, '無畫面瀏覽器沒開起來'); ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let id = 0; const pend = new Map();
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') { const t = d.params.args.map((a) => a.value ?? a.description ?? '').join(' '); if (/WebGL|shader|著色/i.test(t)) errs.push(t.slice(0, 300)); } };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 0.75, mobile: false });
    for (const k of ['beach', 'snow', 'paddy', 'gym']) { await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/gym.html?site=bs-shenjing&practice=1&dev&debug${k === 'gym' ? '' : '&map=' + k}` }); const t0 = Date.now(); await sl(1000); let ok = false;
      for (; !ok && Date.now() - t0 < 180000;) { await sl(500); ok = await ev(`!!(window.__gym && __gym.ev && __gym.walk && __gym.walk.on && __gym.TP && __gym.TP.av && __gym.TP.av.real && (${k === 'gym'} || __gym.ev('MAPX.kind') === '${k}' && __gym.ev('!!MAPX.g')))`).catch(() => false); }
      assert(ok, `${k} 沒載好`); const t1 = Date.now();
      // 稻田、室內要量人：遊戲等臉和頭髮下載、編譯好才讓人出現（avatar-real.js root.visible），PAGE 會把時間停住，所以要先等他真的出現。12-31 GitHub 上沒等，人那段全部是 0
      if (k === 'paddy' || k === 'gym') { for (ok = false; !ok && Date.now() - t1 < 90000;) { ok = await ev(`__gym.TP.av.g.visible && __gym.TP.av.real.root.visible`); if (!ok) await sl(250); } assert(ok, `${k}：等了 90 秒，人一直沒有出現在畫面上`); }
      if (SLOW) { await ev('{ const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => r((t) => { const e = performance.now() + 1200; while (performance.now() < e); f(t); }); }'); await sl(5000); }
      await sl(Math.max(300, 2500 - (Date.now() - t1))); const t2 = Date.now(); res[k] = await ev(`__gym.ev(${JSON.stringify(PAGE)})`); console.log(k, `載入 ${((t1 - t0) / 1000).toFixed(1)} 秒、等人 ${((t2 - t1) / 1000).toFixed(1)} 秒、量 ${((Date.now() - t2) / 1000).toFixed(1)} 秒`, JSON.stringify(res[k])); }
  } finally { try { ws.close(); } catch (_) { /* 沒開 */ } if (br) kill(br); server.close(); setTimeout(() => { for (const d of profs) try { fs.rmSync(d, { recursive: true, force: true }); } catch (_) { /* 晚點系統清 */ } }, 500); }
  const bad = [], need = (ok, t) => { if (!ok) bad.push(t); };
  for (const [k, nm] of [['beach', '沙灘'], ['snow', '雪地'], ['paddy', '稻田']]) { const r = res[k], P = r.px / 518400;   // 門檻照 960×540 訂
    for (const w of ['沒人擋', '人擋住']) { need(r[w].down === 0, `${nm} ${w}：地面底下還看得到光圈 ${r[w].down} 點`); need(r[w].up > 700 * P, `${nm} ${w}：地面以上的光圈不見了（${r[w].up} 點）`); }
    need(r.球.down === 0 && r.球.n > 1000 * P, `${nm}：地面底下看得到球 ${r.球.down} 點（球共 ${r.球.n} 點）`); need(r.球.sink > 0.015, `${nm}：球沒有沉下去（${r.球.sink}），這段等於沒量`);
    need(Math.abs(r.壓扁) < 0.002 && Math.abs(r.平常) < 0.002, `${nm}：光圈離球中心 ${r.壓扁}、${r.平常} 公尺`); need(r.墊, `${nm}：圈底下沒有墊深色`);
    for (const [c, [n, d]] of Object.entries(r.圈)) { const far = c.endsWith('遠'); need(n > (far ? 40 : 700) * P && d > (far ? 45 : 60), `${nm} ${c}圈看不清楚：${n} 點、跟旁邊差 ${d}`); } }
  { const a = res.paddy.腿, b = res.gym.腿, k = res.paddy.px / 518400; need(a && a.down === 0, `稻田：水面底下還看得到腿 ${a && a.down} 點`); need(a && a.up > 3000 * k && a.line > 300 * k && a.倒影 > 0, `稻田：水面以上的人、黑邊或倒影不見了（${JSON.stringify(a)}）`); need(b && b.line > 300 * k, `室內：人的黑邊不見了（${JSON.stringify(b)}）`); }
  { const r = res.gym; need(Math.abs(r.壓扁) < 0.002 && Math.abs(r.平常) < 0.002, `室內：光圈離球中心 ${r.壓扁}、${r.平常} 公尺`); need(r.沒人擋.low < -0.03 && r.人擋住.low < -0.03, `室內光圈要照舊整圈（最低 ${r.沒人擋.low}）`); need(!r.墊 && r.邊, '室內的圈：兩邊一道深色細邊，不墊整片'); need(Object.values(r.圈).every(([n]) => n > 20), '室內的圈不見了'); }
  for (const [k, r] of Object.entries(res)) for (const [c, n] of Object.entries(r.色)) need(n > (c.endsWith('遠') ? 12 : 150) * r.px / 518400, `${k} ${c}：落點圈不是黃色（黃的只有 ${n} 點；使用者 12-31「落地圈可以全部用黃色的嗎」）`);
  if (errs.length) bad.push('畫法編譯有錯：' + [...new Set(errs)].slice(0, 2).join('｜'));
  if (bad.length) { console.error('FAIL\n  - ' + bad.join('\n  - ')); process.exit(1); }
  console.log('PASS 沙灘、雪地、稻田：落點圈看得清楚，埋住、水下的球、光圈和腿都沒有露出來，光圈對準球；室內光圈也對準、其他照舊'); setTimeout(() => process.exit(0), 700);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });

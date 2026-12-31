'use strict';
// 2026-12-17 第一人稱看不穿自己的身體（使用者 12-17 電腦錄影＋截圖：攔網手往左右、扣球往下看、什麼都不做往下看都破圖；
//   「這樣改會沒完 有沒有辦法讓我們就是沒辦法看穿身體」「要確保實心 不會造成其他穿模問題 以及所有動作不會壞掉」）
//   規則（src/gym/game/11-z-fp-body.js）：自己的身體是實心的（切口塗自己的顏色、球衣下襬封底）、離眼睛太近的不畫、手臂太近推開
//   這個檢查：無畫面 Chrome 開練習模式（第一人稱「手 新」），三種穿搭 × 站著四處看、接球、舉球、攔網（手往左右）、扣球（蓄力、揮臂、揮完往下看）、撲救，
//     每一格把自己另外畫一張分色圖（外面綠、切口／裡面那一面紅、描邊藍），算各佔畫面幾 %：
//     - 描邊（深色殼）大片＝從切口看到描邊裡面（以前的深咖啡色）
//     - 往前、往上看時有紅色＝手臂被切開、或補色害別處露出裡面那一面（實心造成的新穿模）
//     - 往前、往上看時自己佔太多畫面＝手臂、袖套整片擋住
//     - 第一人稱時球衣要有補底；切回第三人稱要整個換回原本的材質
//   用法：node tests/verify-fp-clip.cjs        （要有 Chrome 或 Edge，CHROME_PATH 可以指定）三種穿搭都跑
//   12-24 起 GitHub 跑（使用者「畫面在排隊的 等太久了」）：拆成 verify-fp-clip-1～3 各一種穿搭，分到不同台同時跑；本機不用排隊跑。FPCLIP_LOOK=0～2 只跑那一種
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');

const repo = path.resolve(__dirname, '..'), rev = process.argv[2];
let root = repo, tmpRoot = null;
if (rev) {   // 匯出某個提交（換行一律 LF，跟 GitHub 上一樣）
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'move-poses-src-'));
  const tar = path.join(tmpRoot, 'src.tar'); root = path.join(tmpRoot, 'src'); fs.mkdirSync(root);
  execFileSync('git', ['-c', 'core.autocrlf=false', 'archive', '--format=tar', '-o', tar, rev], { cwd: repo });
  execFileSync('tar', ['-xf', 'src.tar', '-C', 'src'], { cwd: tmpRoot });   // 用相對路徑：Git Bash 的 tar 會把 C: 當成遠端主機
}

function findBrowser() {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(p => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) { try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 沒有就找下一個 */ } }
  return null;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let u; try { u = decodeURIComponent(q.url.split('?')[0]); } catch (_) { r.writeHead(400); r.end(); return; }
  const f = path.join(root, path.normalize(u === '/' ? '/index.html' : u));
  if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});


const ONE = process.env.FPCLIP_LOOK, L0 = ONE ? +ONE : 0, L1 = ONE ? L0 + 1 : +process.env.FPCLIP_LOOKS || 3;   // 跑第幾種到第幾種穿搭
// 門檻（佔 320×180 原始畫面的 %；實際量到的數字見檢查輸出）
const LIM = { outline: 1.5, inside: 1.0, cover: 30, insideDown: 2, seeSelf: 3, blkCover: 52, blkInside: 2.5 };   // 12-18 攔網鏡頭退 10 cm（使用者「攔網的視角可以再離網子遠一點 然後看到兩隻手嗎」）：兩隻手整隻進畫面本來就佔 45～49 %；畫面下緣兩角看得到袖套上緣一點點（已塗袖套的顏色）最多 2 %   // 12-18 往下看看得到自己的身體（使用者「還是想看到身體」）：往下看時裡面那一面上限 insideDown（本機最多 0.95）、站著往下看自己至少 seeSelf（本機最少 5.29）   // inside：切口已塗自己的顏色，只防大片；GitHub（Linux）比本機多約 1.4 倍（12-17 攔網 0.52 vs 0.38）

const PAGE = String.raw`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const ready = () => window.__gym && window.__gym.TP && window.__gym.TP.av && window.__gym.TP.av.real && window.__gym.TP.av.real.B && window.__gym.walk && window.__gym.walk.on;
  for (let i = 0; i < 240 && !ready(); i++) await sl(500);
  if (!ready()) return { err: '120 秒內練習模式的角色沒載好（__gym.TP.av.real）' };
  // 12-31 跟 verify-move-poses 同一個問題：人站好以後載入畫面還會蓋 2.5 秒，蓋著時遊戲每 0.12 秒才畫一張、手腳也才算一次（14-loop.js entryCovered，玩家看不到）。
  //   以前固定等 2 秒就換假時鐘，之後整段量完載入畫面都收不掉 → 量到的是蓋著的樣子。改成等載入畫面真的收掉（玩家開始玩的那一刻）才量
  const covered = () => { const L = document.getElementById('game-loading'); return !!L && !L.hidden; };
  for (let i = 0; i < 240 && covered(); i++) await sl(250);
  if (covered()) return { err: '人站好以後 60 秒，載入畫面都沒有收掉（量不到；玩家也會卡在載入畫面）' };
  if (!window.__fpb || !window.__fpb.C || !window.__fpb.C.dbg) return { err: '遊戲沒有第一人稱分色開關（__fpb.C.dbg）：這個版本不能量' };
  for (let i = 0; i < 20; i++) { const b = [...document.querySelectorAll('button')].find((x) => ['free', 'freeMenu'].includes(x.dataset.action) || x.textContent.includes('開始自由練習')); if (b) { b.click(); document.querySelector('[data-action=beginFree]')?.click(); break; } await sl(250); }   // 先關練習選單，跟真的玩一樣
  await sl(2000);
  const g = window.__gym, walk = g.walk, T = g.THREE, F = { q: [], t: Math.max(600000, performance.now()) /* 從固定的時間開始：晃動、呼吸的相位每次一樣 */ }, C = window.__fpb.C;
  performance.now = () => F.t; if (window.__gym?.GPUQ) { __gym.GPUQ.on = false; __gym.GPUQ.q.length = 0; } /* 假時鐘快轉，真的顯示卡跟不上：『落後先不畫』（11-z-gpu-queue.js）會一直以為落後 */ window.requestAnimationFrame = (cb) => { F.q.push(cb); return F.q.length; };
  // 12-24 認遊戲主迴圈（14-loop.js 的 tick）排進假時鐘才開始量；以前固定等 0.1 秒，電腦慢一點就全是空跑（原因見 verify-move-poses.cjs）
  { const main = () => F.q.some((cb) => String(cb).includes('drawFrame(')), t1 = Date.now(); while (!main() && Date.now() - t1 < 60000) await sl(5); if (!main()) return { err: '檢查本身的問題：換成假時鐘後 60 秒，遊戲主迴圈都沒有排進來' }; }
  // 量：自己的角色另外畫一張 320×180（只畫自己、分色：外面綠、切口／裡面紅、描邊藍），算各佔畫面幾 %
  const RT = new T.WebGLRenderTarget(320, 180), PX = new Uint8Array(320 * 180 * 4), r = g.renderer, o = r.render, M = { want: false, last: null };
  const FULL = __FULL__;   // 12-24 沒有要量的那些格不畫（只把位置算好）、全畫面效果也不畫：這支只看分色圖，GitHub 沒有顯示卡，全畫要慢好幾倍。FPCLIP_FULL=1 照舊每格都畫
  r.render = function (sc, cam) {
    const main = sc === g.scene && cam === g.camera;
    if (!FULL && !(main && M.want)) { if (main) { sc.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); } return; }
    o.apply(this, arguments);
    if (!M.want || !main) return; M.want = false;   // 只量主畫面那一次（小地圖等也會畫同一個場景）
    const av = g.TP.av, ms = []; av.g.traverse((m) => { if (m.isMesh) { ms.push([m, m.layers.mask]); m.layers.enable(7); } });
    const cm = cam.layers.mask, prt = r.getRenderTarget(), pc = new T.Color(), pa = r.getClearAlpha(); r.getClearColor(pc);
    const bg = sc.background, fog = sc.fog; sc.background = null; sc.fog = null; cam.layers.set(7); C.dbg.value = 1;
    r.setRenderTarget(RT); r.setClearColor(0x000000, 1); r.clear(); o.call(r, sc, cam); r.readRenderTargetPixels(RT, 0, 0, 320, 180, PX);
    C.dbg.value = 0; r.setRenderTarget(prt); r.setClearColor(pc, pa); sc.background = bg; sc.fog = fog; cam.layers.mask = cm; for (const [m, k] of ms) m.layers.mask = k;
    let G = 0, R = 0, B = 0; for (let i = 0; i < PX.length; i += 4) { const a = PX[i], b = PX[i + 1], c = PX[i + 2]; if (a < 30 && b > 225 && c < 30) G++; else if (a > 225 && b < 30 && c < 30) R++; else if (a < 30 && b < 30 && c > 225) B++; }
    const n = 320 * 180; let lid = 0; av.g.traverse((m) => { if (m.name === 'fpcLid' && m.visible) lid++; });
    M.last = [+(G / n * 100).toFixed(2), +(R / n * 100).toFixed(2), +(B / n * 100).toFixed(2), +cam.rotation.x.toFixed(2), lid, window.__fpb.act ? 1 : 0, av.g.visible ? 1 : 0, Math.round(cam.fov)];
  };
  const step = (n, each) => { for (let i = 0; i < n; i++) { F.t += 1000 / 30; const q = F.q; F.q = []; for (const cb of q) cb(F.t); if (each) each(i); } };
  const meas = () => { M.want = true; M.last = null; step(1); return M.last; };
  const key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : '', bubbles: true, cancelable: true }));
  { let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }   // 亂數固定，每次量到的才一樣
  walk.noLock = true; g.TP.manual = false; step(30);
  const AR = await import('/js/avatar-real.js');
  const relook = async (patch) => { const av = g.TP.av, old = av.real; av.g.remove(old.root); old.dead = true; const R2 = AR.attachReal(av, { ...av.look, ...patch }, av.kit, old.ds); await R2.ready; step(10); };
  const x0 = walk.x, z0 = walk.z, yaw0 = walk.yaw, out = {};
  const reset = (x, pitch) => { walk.x = x; walk.z = 0; walk.yaw = -Math.PI / 2; walk.pitch = pitch; walk.vel = [0, 0]; walk.target = null; walk.blkAim = 0; step(15, () => { walk.pitch = pitch; }); };
  const LOOKS = { 女生白袖套: { sex: 1, top: 1, eq: { sleeve: 3 } }, 男生長袖: { sex: 0, top: 2, eq: {} }, 男生黑袖套護肘: { sex: 0, top: 0, eq: { sleeve: 2, elbow: 2, tape: 1 } } };
  for (const [ln, look] of Object.entries(LOOKS).slice(__LOOK0__, __LOOK1__)) {
    await relook(look); const rec = (k, v) => { if (v) (out[ln + '｜' + k] = out[ln + '｜' + k] || []).push(v); };
    for (const p of [-1.5, -1.1, -0.7, -0.4, 0, 0.8]) { reset(-3, p); rec('站著看 ' + p, meas()); }
    for (const p of [-0.8, 0]) { reset(-5, p); key('KeyV'); for (let i = 0; i < 6; i++) { step(2, () => { walk.pitch = p; }); rec('接球 ' + p, meas()); } key('KeyV', false); step(10); }
    for (const p of [0.3, 1.1]) { reset(-3, p); key('KeyQ'); for (let i = 0; i < 5; i++) { step(2, () => { walk.pitch = p; }); rec('舉球 ' + p, meas()); } key('KeyQ', false); for (let i = 0; i < 4; i++) { step(2, () => { walk.pitch = p; }); rec('舉球 ' + p, meas()); } step(10); }
    for (const aim of [-0.5, 0, 0.5]) for (const p of [0, 0.7]) {
      reset(-0.6, p); key('KeyB'); step(1); key('KeyB', false);
      for (let i = 0; i < 9; i++) { step(3, () => { walk.pitch = p; if (walk.air && walk.air.block) walk.blkAim = aim; }); rec('攔網 左右' + aim + ' ' + p, meas()); }
      step(10);
    }
    for (const p of [-0.2, 0.6]) for (const after of [p, -1.1]) {
      reset(-5, p); key('Space'); step(8, () => { walk.pitch = p; }); g.chgStart('jump');
      for (let i = 0; i < 4; i++) { step(2, () => { walk.pitch = p; }); rec('扣球蓄力 ' + p, meas()); }
      g.chgRelease(); for (let i = 0; i < 8; i++) { step(2, () => { walk.pitch = after; }); rec('扣球揮臂 ' + p + (after !== p ? ' 往下看' : ''), meas()); }
      key('Space', false); step(15);
    }
    // 12-30 站在地上按住攻擊、球快到手邊：手先往後拉起來等放開（動作部門 501351635）。只有樣板打開才有，GitHub 開的是樣板關的畫面 → 這一段自己打開，量完關回去
    for (const p of [-0.2, 0.35, 0.9]) {
      const s0 = g.VBSettings.sample; g.VBSettings.sample = true; reset(-5, p);
      const m = g.newBallMesh(), T1 = 1.2, a = [-2.4, 2, 1.2], e = [-4.6, 2.42, 0], b = { m, v: new T.Vector3((e[0] - a[0]) / T1, (e[1] - a[1]) / T1 + 4.9 * T1, (e[2] - a[2]) / T1), rest: 0 }; m.position.set(...a); m.userData.ball = b; g.ballsGroup.add(m); g.balls.push(b);
      const eta = () => { const y = b.v.y, d = y * y + 19.6 * (m.position.y - 2.42); return (d < 0 ? 0 : (y + Math.sqrt(d)) / 9.8) / (g.VB.ts || 1); };   // 球再幾秒到手的高度（練習的球飛得比較慢，要除掉）
      for (let i = 0; i < 90 && eta() > 0.5; i++) step(1, () => { walk.pitch = p; }); walk.chargeArm = 'jump'; walk.chargeArmGround = true; let up = 0;
      for (let i = 0; i < 7; i++) { step(1, () => { walk.pitch = p; }); rec('站著按住攻擊 ' + p, meas()); if (g.TP.av._spk && g.TP.av._spk.pre) up++; }
      walk.chargeArm = null; walk.chargeArmGround = false; g.vbAttack(false);
      for (let i = 0; i < 7; i++) { step(1, () => { walk.pitch = p; }); rec('站著放開揮 ' + p, meas()); }
      out.__gnd = Math.min(out.__gnd ?? 99, up); const k = g.balls.indexOf(b); if (k >= 0) g.balls.splice(k, 1); g.ballsGroup.remove(m); g.VBSettings.sample = s0; step(15);
    }
    for (const p of [-0.3]) { reset(-5, p); if (g.vbDive()) for (let i = 0; i < 15; i++) { step(4, () => { walk.pitch = p; }); rec('撲救 ' + p, meas()); } step(15); }
  }
  // 切回第三人稱：自己的模型要整個換回原本的材質、沒有補底（別人看到的、第三人稱看到的都跟以前一樣）
  g.TP.manual = true; step(30); { const av = g.TP.av; let fpcMat = 0, lid = 0; av.g.traverse((m) => { if (!m.isMesh) return; if (m.name === 'fpcLid' && m.visible) lid++; const k = m.material && m.material.customProgramCacheKey ? String(m.material.customProgramCacheKey()) : ''; if (k.includes('|fpc')) fpcMat++; }); out.__tp = { fpcMat, lid, fpcOn: !!av.real.fpcOn }; }
  return out;
})()`;


(async () => {
  const exe = findBrowser(); assert(exe, '找不到 Chrome／Edge（可以用 CHROME_PATH 指定）');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  // 12-17 GitHub 上偶爾「無畫面瀏覽器沒開起來」（同一個提交 main 那次失敗、game-site 那次過）→ 啟動改穩一點：
  //   連接埠讓 Chrome 自己挑（--remote-debugging-port=0，讀資料夾裡的 DevToolsActivePort，不會撞到別的程式）、
  //   每次最多等 45 秒（以前 15 秒）、開不起來就整個重開，最多 3 次；還是不行就把 Chrome 自己的錯誤訊息印出來
  const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
  const profs = [];
  async function launch() {
    let why = '';
    for (let n = 1; n <= 3; n++) {
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-clip-')); profs.push(prof);
      const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, `--window-size=${process.env.FPCLIP_SIZE || '640,360'}`, '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--mute-audio', `--use-angle=${process.env.FPCLIP_ANGLE || 'swiftshader'}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
      if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
      const p = spawn(exe, [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      let errTxt = '', exited = null; p.stderr.on('data', (d) => { errTxt = (errTxt + d).slice(-2000); }); p.on('exit', (c) => { exited = c; });
      const t0 = Date.now();
      while (Date.now() - t0 < 45000 && exited == null) {
        await new Promise((r) => setTimeout(r, 250));
        try {
          const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); if (!port) continue;
          const tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
          if (tg) return { p, tg };
        } catch (_) { /* 還沒開好 */ }
      }
      why = exited != null ? `Chrome 自己結束了（${exited}）` : '45 秒內沒開好';
      console.log(`無畫面瀏覽器第 ${n} 次沒開起來（${why}），${n < 3 ? '重開' : '放棄'}${errTxt ? '：\n' + errTxt.split('\n').filter((l) => l.trim()).slice(-8).join('\n') : ''}`);
      kill(p);
    }
    throw new Error('無畫面瀏覽器開了 3 次都沒開起來（' + why + '）');
  }
  const errs = [];
  let ws = null, res = null, br = null;
  try {
    const L = await launch(); br = L.p; const tg = L.tg;
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n')[0].slice(0, 200));
      else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') { const t = d.params.args.map((a) => a.value ?? a.description ?? '').join(' '); if (/WebGL|shader|Shader|著色/.test(t)) errs.push(t.slice(0, 200)); }   // 著色器編譯失敗（身體整個畫不出來）
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Page.enable');
    // 12-18 以前視窗 640×360 時網頁可視高度只剩約 265，遊戲畫面是空的 → 身體根本沒畫，往下看的數字一直是 0（量了個空）
    //   → 版面固定 1280×720、像素比 0.5（實際畫 640×360 個點，CPU 不會變重）
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 0.5, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/gym.html?site=bs-shenjing&practice=1&dev&debug&fpb=1${process.env.FPCLIP_Q || ""}` });
    const r = await send('Runtime.evaluate', { expression: PAGE.replace('__LOOK0__', String(L0)).replace('__LOOK1__', String(L1)).replace('__FULL__', process.env.FPCLIP_FULL ? 'true' : 'false'), awaitPromise: true, returnByValue: true, timeout: 900000 });
    if (r.result?.exceptionDetails) throw new Error('網頁裡的量測程式出錯：' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    res = r.result?.result?.value;
  } finally {
    try { ws && ws.close(); } catch (_) { /* 已關 */ }
    if (br) kill(br);
    server.close();
    setTimeout(() => { for (const d of [...profs, tmpRoot]) if (d) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* Windows 檔案還被占著就留著 */ } }, 500);
  }

  assert(res && !res.err, res ? res.err : '量測沒有結果');
  // ---- 判斷：每格 [外面 %, 裡面 %, 描邊 %, 鏡頭俯仰（弧度，負＝往下看）, 補底幾片]
  const fails = [], f = (x) => x.toFixed(2), worst = {};
  for (const [k, rows] of Object.entries(res)) {
    if (k.startsWith('__')) continue;
    for (const [G, R, B, pitch, lid, act, vis, fov] of rows) {
      if (!act || !vis) { fails.push(`${k}：量的時候第一人稱身體沒開（act=${act} 看得到=${vis} fov=${fov}）`); continue; }
      const w = worst[k] || (worst[k] = { g: 0, r: 0, b: 0, n: 0, rd: 0, gd: 99 }); w.n++;
      w.b = Math.max(w.b, B); if (pitch > -0.3) { w.r = Math.max(w.r, R); w.g = Math.max(w.g, G + R); } else { w.rd = Math.max(w.rd, R); w.gd = Math.min(w.gd, G); }
      if (B > LIM.outline) fails.push(`${k}：描邊（深色殼）佔 ${f(B)} %（上限 ${LIM.outline}）`);
      const blk = k.includes('攔網'), li = blk ? LIM.blkInside : LIM.inside, lc = blk ? LIM.blkCover : LIM.cover;
      if (pitch > -0.3 && R > li) fails.push(`${k}：往前看時看到裡面那一面 ${f(R)} %（上限 ${li}）`);
      if (pitch > -0.3 && G + R > lc) fails.push(`${k}：往前看時自己佔畫面 ${f(G + R)} %（上限 ${lc}）`);
      if (pitch <= -0.3 && R > LIM.insideDown) fails.push(`${k}：往下看時看到裡面那一面 ${f(R)} %（上限 ${LIM.insideDown}；長袖往下看那片平的橘色就是這種）`);
      if (k.includes('站著看') && pitch <= -1.05 && G < LIM.seeSelf) fails.push(`${k}：站著往下看只看得到自己 ${f(G)} %（至少 ${LIM.seeSelf}：往下看要看得到胸口、腿、腳）`);
      if (lid < 1) fails.push(`${k}：第一人稱時球衣沒有補底`);
    }
  }
  if (process.env.FPCLIP_DUMP) for (const [k, rows] of Object.entries(res)) if (k.includes(process.env.FPCLIP_DUMP)) console.log(k, JSON.stringify(rows));   // 除錯：印出某幾種情況每一格的原始數字
  for (const [k, w] of Object.entries(worst)) console.log(`${k}（${w.n} 格）：描邊最多 ${f(w.b)} %、往前看時裡面最多 ${f(w.r)} %、自己最多 ${f(w.g)} %` + (w.gd < 99 ? `、往下看時裡面最多 ${f(w.rd)} %、看得到自己最少 ${f(w.gd)} %` : ''));
  const tp = res.__tp; if (!tp || tp.fpcMat || tp.lid || tp.fpcOn) fails.push(`切回第三人稱沒有換回原本的樣子：${JSON.stringify(tp)}`);
  if (!(res.__gnd >= 2)) fails.push(`站著按住攻擊：手沒有先抬起來（量到 ${res.__gnd} 格），這一段等於沒量到`);
  if (Object.keys(worst).length < (L1 - L0) * 15) fails.push(`量到的情況太少（${Object.keys(worst).length}），有動作沒做出來`);
  if (errs.length) fails.push(`網頁有程式錯誤 ${errs.length} 個：${[...new Set(errs)].slice(0, 3).join('｜')}`);
  if (fails.length) { console.error('FAIL 第一人稱看得到身體裡面：\n  - ' + [...new Set(fails)].slice(0, 40).join('\n  - ')); process.exit(1); }
  console.log('PASS 第一人稱：所有動作、視角、穿搭都看不到身體裡面，手臂不會整片擋住畫面；第三人稱照舊');
  setTimeout(() => process.exit(0), 700);
})().catch((e) => { console.error(e); process.exit(1); });

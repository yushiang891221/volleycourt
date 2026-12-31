'use strict';
// 2026-12-17 動作檢查：讓自己的角色真的做撲救、接球、舉球、攔網、扣球，量頭和手的位置（第三人稱、第一人稱都量）
//   為什麼：12-17 效能修改在 realSync 用了 av._ft，跟 avDrive 的撲救計時同名 → 所有人撲救都直挺挺站著（頭停在 1.6 m），
//     其他檢查都只看程式碼文字，沒人發現就上了正式站（修正 501c98a）。這個檢查直接看畫面上的人：動作沒做出來就失敗。
//   怎麼量：開一個本機網頁伺服器 → 無畫面 Chrome（軟體 WebGL）開練習模式 gym.html?practice=1&debug →
//     時鐘換成假的（每格固定 1/30 秒，結果跟電腦快慢無關）→ 按鍵盤／呼叫遊戲函式做動作 → 每格讀自己角色（TP.av）骨頭的世界座標
//   用法：node tests/verify-move-poses.cjs            量目前資料夾的版本
//         node tests/verify-move-poses.cjs 501c98a^   量某個提交（git archive 匯出到暫存資料夾；這個版本撲救壞掉，要失敗）
//   要有 Chrome 或 Edge（CHROME_PATH 可以指定）；GitHub Actions 的 ubuntu 本來就有 google-chrome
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

// 在網頁裡跑：等角色載好 → 假時鐘 → 每個視角做五個動作，每格記頭／左手／右手高度、兩手距離、鏡頭高度
const PAGE = String.raw`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  const ready = () => window.__gym && window.__gym.TP && window.__gym.TP.av && window.__gym.TP.av.real && window.__gym.TP.av.real.B && window.__gym.walk && window.__gym.walk.on;
  for (let i = 0; i < 240 && !ready(); i++) await sl(500);
  if (!ready()) return { err: '120 秒內練習模式的角色沒載好（__gym.TP.av.real）' };
  // 12-31 GitHub e139e297a 沒過（自己的人只更新 325/1382 格）：人站好以後載入畫面還會蓋 2.5 秒，蓋著時遊戲每 0.12 秒才畫一張、手腳也才算一次（14-loop.js entryCovered，玩家看不到）。
  //   以前固定等 2 秒就換假時鐘，之後整段量完載入畫面都收不掉 → 量到的是蓋著的樣子。改成等載入畫面真的收掉（玩家開始玩的那一刻）才量
  const covered = () => { const L = document.getElementById('game-loading'); return !!L && !L.hidden; };
  for (let i = 0; i < 240 && covered(); i++) await sl(250);
  if (covered()) return { err: '人站好以後 60 秒，載入畫面都沒有收掉（量不到；玩家也會卡在載入畫面）' };
  await sl(2000);
  const g = window.__gym, walk = g.walk, F = { q: [], t: performance.now() };
  performance.now = () => F.t; if (window.__gym?.GPUQ) { __gym.GPUQ.on = false; __gym.GPUQ.q.length = 0; } /* 假時鐘快轉，真的顯示卡跟不上：『落後先不畫』（11-z-gpu-queue.js）會一直以為落後 */ window.requestAnimationFrame = (cb) => { F.q.push(cb); return F.q.length; };
  // 12-24 GitHub 第 589、593 次失敗：以前換時鐘後固定等 0.1 秒就開始量。那台一格畫超過 0.1 秒時，遊戲主迴圈（14-loop.js 的 tick）還沒排進假時鐘，
  //   後面每一格都是空跑 → 人一直站著（頭停在 1.64 m），看起來像動作壞了。改成認主迴圈本身：看到它排進來才開始量；等了多久、跑了幾格、人有沒有更新都記下來
  const isMain = (cb) => String(cb).includes('drawFrame('), D = { late: 0, step: 0, main: 0, drive: 0 }, t1 = Date.now();
  while (!F.q.some(isMain) && Date.now() - t1 < 60000) await sl(5);
  D.late = Date.now() - t1; if (!F.q.some(isMain)) return { err: '檢查本身的問題：換成假時鐘後 60 秒，遊戲主迴圈都沒有排進來（量不到，不是動作壞掉）' };
  const step = (n, each, hz = 30) => { for (let i = 0; i < n; i++) { F.t += 1000 / hz; const q = F.q; F.q = []; D.step++; if (q.some(isMain)) D.main++; for (const cb of q) cb(F.t); if (g.TP.av && g.TP.av._rt === F.t) D.drive++; if (each) each(); } };
  const key = (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : '', bubbles: true, cancelable: true }));
  walk.noLock = true; step(10);
  const av = g.TP.av, B = av.real.B, V = new g.THREE.Vector3(), V2 = new g.THREE.Vector3();
  for (const k of ['head', 'hand_l', 'hand_r']) if (!B[k]) return { err: '角色少了骨頭 ' + k };
  const wp = (o, v) => (o.updateWorldMatrix(true, false), v.setFromMatrixPosition(o.matrixWorld));
  const snap = () => { const h = wp(B.head, V).y, l = wp(B.hand_l, V).clone(), r = wp(B.hand_r, V2); return [+h.toFixed(3), +l.y.toFixed(3), +r.y.toFixed(3), +l.distanceTo(r).toFixed(3), +g.camera.position.y.toFixed(3)]; };
  const x0 = walk.x, z0 = walk.z, yaw0 = walk.yaw;
  let rec;
  const R = () => rec.push(snap());
  const acts = {
    dive: () => { const ok = g.vbDive(); step(75, R); return ok; },                                         // 撲出去、趴地、站起來（2.5 秒）
    bump: () => { key('KeyV'); step(20, R); key('KeyV', false); step(10, R); return true; },                  // 按住 V 接球
    set: () => { key('KeyQ'); step(12, R); key('KeyQ', false); step(12, R); return true; },                    // 按住 Q 舉球、放開推出去
    block: () => { key('KeyB'); step(2, R); key('KeyB', false); step(30, R); return true; },                   // B 攔網跳
    spike: () => { key('Space'); step(8, R); g.chgStart('jump'); step(6, R); g.chgRelease(); step(20, R); key('Space', false); step(6, R); return true; },   // 空白鍵起跳、空中左鍵蓄力放開揮臂
  };
  const out = {};
  for (const third of [true, false]) {
    g.TP.manual = third; step(30);
    for (const [k, fn] of Object.entries(acts)) {
      walk.x = x0; walk.z = z0; walk.yaw = yaw0; walk.vel = [0, 0]; walk.target = null; step(45);   // 每個動作前站回原位、站穩
      rec = []; const s0 = snap(), ok = fn(); step(15);
      out[(third ? 'tp' : 'fp') + '_' + k] = { ok: ok !== false, s0, rec, after: snap() };
    }
  }
  // 12-25 起跳、落地每一格都要順（落地原本就順，一起看著）：以前剛離地那一格整個人突然高 9 公分、下一格又掉回來（腳尖太早壓下去、插進地板被往上抬），看起來先沉一下。每秒 60 格才看得到
  g.TP.manual = true; step(30); out.smooth = {};
  const hipY = () => (wp(B.thigh_l, V).y + wp(B.thigh_r, V2).y) / 2;
  for (const [k, code] of [['原地跳', 'Space'], ['攔網', 'KeyB']]) {
    walk.x = x0; walk.z = z0; walk.yaw = yaw0; walk.vel = [0, 0]; walk.target = null; step(45);
    rec = []; key(code); step(80, () => rec.push([walk.air ? 1 : 0, +hipY().toFixed(4)]), 60); key(code, false); step(15); out.smooth[k] = rec;
  }
  out.diag = { ...D, cover: covered(), same: g.TP.av === av, lost: g.renderer.getContext().isContextLost() };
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
      const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'move-poses-')); profs.push(prof);
      const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=640,360', '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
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
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Page.enable');
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/gym.html?site=bs-shenjing&practice=1&dev&debug&fpb=1` });
    const r = await send('Runtime.evaluate', { expression: PAGE, awaitPromise: true, returnByValue: true, timeout: 240000 });
    if (r.result?.exceptionDetails) throw new Error('網頁裡的量測程式出錯：' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    res = r.result?.result?.value;
  } finally {
    try { ws && ws.close(); } catch (_) { /* 已關 */ }
    if (br) kill(br);
    server.close();
    setTimeout(() => { for (const d of [...profs, tmpRoot]) if (d) try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) { /* Windows 檔案還被占著就留著 */ } }, 500);
  }
  assert(res && !res.err, res ? res.err : '量測沒有結果');

  // 失敗時第一行先印這個（GitHub 不登入只看得到前面幾行）：分得出是檢查沒接上、3D 畫面被收回、人被換掉，還是動作真的沒做
  const dg = res.diag, camLow = Math.min(...res.fp_dive.rec.map((s) => s[4]));
  const diag = `主迴圈等 ${dg.late} ms 接上、跑了 ${dg.main}/${dg.step} 格、自己的人更新 ${dg.drive} 格、${dg.same ? '人沒換過' : '量到一半人被換掉'}、3D 畫面${dg.lost ? '被收回' : '正常'}、載入畫面${dg.cover ? '還蓋著' : '收了'}、第一人稱撲救鏡頭最低 ${camLow.toFixed(2)} m`;

  // ---- 判斷（每格 [頭, 左手, 右手, 兩手距離, 鏡頭] 的高度，公尺）
  const fails = [], f2 = (x) => x.toFixed(2);
  const check = (cond, msg) => { if (!cond) fails.push(msg); };
  for (const view of ['tp', 'fp']) {
    const V = view === 'tp' ? '第三人稱' : '第一人稱', col = (k, i) => res[`${view}_${k}`].rec.map((s) => s[i]);
    const max = (a) => Math.max(...a), min = (a) => Math.min(...a);
    { // 撲救：頭要趴到地上（12-17 壞掉時頭一直停在 1.5～1.7 m），之後要站起來；第一人稱鏡頭也要跟著低下去
      const d = res[`${view}_dive`], h = col('dive', 0), cam = col('dive', 4);
      check(d.ok, `${V}撲救：vbDive 沒有撲出去`);
      check(d.s0[0] > 1.4, `${V}撲救前頭要在站著的高度（${f2(d.s0[0])} m）`);
      check(min(h) < 0.3, `${V}撲救：頭最低 ${f2(min(h))} m，要低於 0.3 m（撲救沒趴下去、直挺挺站著）`);
      check(d.after[0] > 1.4, `${V}撲救完頭要回到站著的高度（現在 ${f2(d.after[0])} m）`);
      if (view === 'fp') check(min(cam) < 0.8, `第一人稱撲救：鏡頭最低 ${f2(min(cam))} m，要低於 0.8 m`);
      console.log(`${V}撲救：頭 ${f2(d.s0[0])} → 最低 ${f2(min(h))} → ${f2(d.after[0])} m${view === 'fp' ? `，鏡頭最低 ${f2(min(cam))} m` : ''}`);
    }
    { // 接球：兩手併在一起（前臂平台）、在腰的高度、人蹲低一點
      const d = res[`${view}_bump`], h = col('bump', 0), gap = col('bump', 3), lo = res[`${view}_bump`].rec.map((s) => Math.max(s[1], s[2]));
      const both = res[`${view}_bump`].rec.filter((s) => s[3] < 0.15);
      check(min(gap) < 0.15, `${V}接球：兩手最近 ${f2(min(gap))} m，要併在一起（< 0.15 m）`);
      check(both.length > 0 && max(both.map((s) => Math.max(s[1], s[2]))) < 1.1, `${V}接球：兩手併起來時要在腰的高度（< 1.1 m）`);
      check(d.s0[0] - min(h) > 0.1, `${V}接球：人要蹲低（頭只降了 ${f2(d.s0[0] - min(h))} m）`);
      console.log(`${V}接球：兩手最近 ${f2(min(gap))} m、手最高 ${f2(max(lo))} m、頭降 ${f2(d.s0[0] - min(h))} m`);
    }
    { // 舉球：兩手舉到額頭上方
      const rec = res[`${view}_set`].rec, up = max(rec.map((s) => Math.min(s[1], s[2]) - s[0]));
      check(up > 0.1, `${V}舉球：兩手最多只比頭高 ${f2(up)} m，要舉到頭上（> 0.1 m）`);
      console.log(`${V}舉球：兩手最多比頭高 ${f2(up)} m`);
    }
    { // 攔網：跳起來、兩手都伸到頭上很高
      const rec = res[`${view}_block`].rec, h = col('block', 0), hands = max(rec.map((s) => Math.min(s[1], s[2]))), over = max(rec.map((s) => Math.min(s[1], s[2]) - s[0]));
      check(max(h) > res[`${view}_block`].s0[0] + 0.6, `${V}攔網：頭最高 ${f2(max(h))} m，沒跳起來`);
      check(hands > 2.9, `${V}攔網：兩手最高 ${f2(hands)} m，要超過 2.9 m`);
      check(over > 0.25, `${V}攔網：兩手只比頭高 ${f2(over)} m，手要伸直舉高`);
      console.log(`${V}攔網：頭最高 ${f2(max(h))} m、兩手最高 ${f2(hands)} m（比頭高 ${f2(over)} m）`);
    }
    { // 扣球：跳起來、揮臂那隻手比頭高
      const rec = res[`${view}_spike`].rec, h = col('spike', 0), hand = max(rec.map((s) => Math.max(s[1], s[2]))), over = max(rec.map((s) => Math.max(s[1], s[2]) - s[0]));
      check(max(h) > res[`${view}_spike`].s0[0] + 0.5, `${V}扣球：頭最高 ${f2(max(h))} m，沒跳起來`);
      check(hand > 2.45, `${V}扣球：手最高 ${f2(hand)} m，要超過 2.45 m`);
      check(over > 0.08, `${V}扣球：揮臂的手只比頭高 ${f2(over)} m`);
      console.log(`${V}扣球：頭最高 ${f2(max(h))} m、手最高 ${f2(hand)} m（比頭高 ${f2(over)} m）`);
    }
  }
  for (const [k, r] of Object.entries(res.smooth)) {   // 上升時髖不能往下掉、最後落地前不能往上彈（超過 1 公分）
    const t0 = r.findIndex((x) => x[0]); let te = t0; while (te < r.length && r[te][0]) te++;
    check(t0 >= 0 && te < r.length, `${k}：沒跳起來或沒落地（離地第 ${t0} 格、落地第 ${te} 格）`); if (t0 < 0 || te >= r.length) continue;
    let sink = 0, pop = 0; for (let i = t0 + 1; i < t0 + 10; i++) sink = Math.max(sink, r[i - 1][1] - r[i][1]); for (let i = te - 9; i < te; i++) pop = Math.max(pop, r[i][1] - r[i - 1][1]);
    check(sink < 0.01, `${k}：剛離地身體往下掉 ${(sink * 100).toFixed(1)} 公分，要一路往上`);
    check(pop < 0.01, `${k}：快落地身體往上彈 ${(pop * 100).toFixed(1)} 公分，要一路往下`);
    console.log(`${k}：離地後最多往下掉 ${(sink * 100).toFixed(1)} 公分、落地前最多往上彈 ${(pop * 100).toFixed(1)} 公分`);
  }
  check(dg.main === dg.step, `主迴圈漏了 ${dg.step - dg.main} 格`);
  check(dg.drive > dg.step * 0.9, `自己的人只更新了 ${dg.drive}/${dg.step} 格`);
  if (errs.length) fails.push(`網頁有程式錯誤 ${errs.length} 個：${[...new Set(errs)].slice(0, 3).join('｜')}`);
  if (fails.length) { console.error('FAIL 動作沒做出來（' + diag + '）：\n  - ' + fails.join('\n  - ')); process.exit(1); }
  console.log((dg.late > 100 ? 'NOTE ' : '') + diag);   // 超過 0.1 秒＝照以前的寫法這次會誤判；NOTE 開頭的 run-ci 會標在 GitHub 上
  console.log('PASS 撲救、接球、舉球、攔網、扣球：第三人稱、第一人稱的頭和手都在該在的位置');
  setTimeout(() => process.exit(0), 700);
})().catch((e) => { console.error(e); process.exit(1); });

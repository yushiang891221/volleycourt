'use strict';
// 用法：node shot.cjs <輸出資料夾> <day,night> 　只讀正本，不寫；網頁在記憶體裡改
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = 'D:/開排球場/_wt/map-paddy', OUT = path.resolve(process.argv[2]), MODES = (process.argv[3] || 'day,night').split(',');
fs.mkdirSync(OUT, { recursive: true });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const paddy = '';
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, path.normalize(u));
  if (!f.startsWith(path.normalize(root))) { r.writeHead(403); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; }
    if (u === '/gym.html') { let s = d.toString('utf8'); const k = 'window.__gym = { THREE,'; if (!s.includes(k)) console.log('!! 找不到測試入口'); s = s.replace(k, 'window.__P = { avDrive, driveReal, makeAvatar, encodeReal, randomReal, KITS, renderer, MAPX, PADDY, paddyTick, paddyFall, mapSandParts, moveFxStep, canvasTex, STA_RING, vm6Start, realSync, itemsGroup, zonesGroup, itemObjs, get VM() { return VM; } }; ' + k); if (q.url.includes('lite=1')) { const a = "const MAP_LITE = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW;"; if (!s.includes(a)) console.log('!! 省電版開關'); s = s.replace(a, 'const MAP_LITE = true;'); } s = s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, ''); s = s.replace(/import \{ ([^}]*)\} from '(\.\/js\/avatar-toy\.js)([^']*)'/, (m, a, b, c) => m + `; import { KITS } from '${b}${c}'; import { encodeReal, randomReal } from './js/real-look.js${c}'`); d = Buffer.from(s); }
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const PAGE = () => String.raw`(async () => {
  const sl = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 200 && !(window.__gym && __gym.walk && __gym.walk.on && __gym.TP && __gym.TP.av && __gym.TP.av.real); i++) await sl(200);
  const g = window.__gym, P = window.__P; if (!g || !g.walk.on) return { err: '沒載好' }; await sl(1200); const T = g.THREE, R = g.renderer, sc = g.scene, A = g.AVP;
  const p = (o) => ({ sh: [[-0.05, 0.12], [-0.05, 0.12]], el: [0.2, 0.2], hip: [0.02, 0.02], kn: [0.05, 0.05], hab: [0.06, 0.06], sp: 0.02, tw: 0, arm: 0, gait: 0, ...o });
  const cheer = p({ sh: [[-2.9, 0.35], [-2.8, 0.45]], el: [0.35, 0.5] }), one = p({ sh: [[-0.1, 0.14], [-2.85, 0.3]], el: [0.25, 0.3] }), clap = p({ sh: [[-1.05, -0.22], [-1.05, -0.22]], el: [1.25, 1.25] }), hip = p({ sh: [[0.15, 0.55], [0.15, 0.55]], el: [1.55, 1.55] }), hold = p({ sh: [[-0.75, -0.1], [-0.1, 0.12]], el: [1.7, 0.15] }), lean = p({ hip: [0.08, -0.05], kn: [0.02, 0.2], tw: 0.25 }), fist = p({ sh: [[-1.9, 0.4], [-0.3, 0.2]], el: [1.5, 0.8] });
  // [種子, 性別, 姿勢, 上衣, 褲子]
  const W = [[11, 0, lean, '#E8E3D8', '#2B3550'], [12, 1, clap, '#C94F33', '#33415E'], [13, 0, cheer, '#2B3550', '#5A5348'], [14, 1, one, '#D9A441', '#22262E'], [15, 0, hip, '#5E6B4A', '#1A1C20'], [16, 1, lean, '#F2F0EA', '#4C6A94'], [17, 0, clap, '#1E2126', '#5A5348'], [18, 1, cheer, '#B45A78', '#22262E'],
    [19, 0, fist, '#7FA8C4', '#2B3550'], [20, 1, hold, '#2F6B5E', '#33415E'], [21, 0, hold, '#8A8F98', '#22262E'], [22, 1, fist, '#E8E3D8', '#1A1C20'], [23, 0, one, '#A33B34', '#33415E'], [24, 0, lean, '#2F86D6', '#22262E'], [25, 1, hip, '#2F86D6', '#22262E'], [26, 0, { ...A.sit, arm: 0, gait: 0 }, '#2F86D6', '#22262E']];
  window.requestAnimationFrame = () => 0; await sl(200); try { if (g.BATCH.on) g.batchOff(); } catch (e) {}
  const av = W.map(([s, sx, , top, low], i) => { const k = 'cr' + i; P.KITS[k] = { name: k, label: k, body: top, trim: top, num: top, numEdge: top, shorts: low, accent: top, sleeve: top }; const a = P.makeAvatar('#fff', P.encodeReal({ ...P.randomReal(s, sx), knee: 0 }), -1, k); a.g.position.set(0, 0, 60 + i * 4); sc.add(a.g); return a; });
  for (let i = 0; i < 60 && !av.every((a) => a.real); i++) await sl(200); await Promise.race([Promise.all(av.map((a) => a.real.ready)), sl(40000)]); await sl(500);
  for (let n = 0; n < 45; n++) { av.forEach((a, i) => { a.g.rotation.y = 0; P.avDrive(a, W[i][2], 1, 0, false); P.driveReal(a, 0.03); }); await sl(6); }
  const vis = av.filter((a) => a.real.root.visible).length, S2 = new T.Scene(); S2.environment = null; { const h = new T.HemisphereLight('#DCE8F6', '#A89C80', 2.1), d = new T.DirectionalLight('#FFF0D8', 2.7); S2.add(h, d, d.target); } av.forEach((a) => S2.add(a.g));
  S2.traverse((o) => { if (o.isSprite) o.visible = false; }); R.shadowMap.enabled = false; let sum = 0;
  const CW = 192, CH = 384, S = 3, w = CW * S, h = CH * S, rt = new T.WebGLRenderTarget(w, h, { type: T.FloatType, colorSpace: T.LinearSRGBColorSpace }), buf = new Float32Array(w * h * 4), cv = document.createElement('canvas'); cv.width = CW * 8; cv.height = CH * 2; const cx = cv.getContext('2d'), im = cx.createImageData(CW, CH);
  const cam = new T.OrthographicCamera(-0.61, 0.61, 2.4, -0.04, 0.1, 6); cam.layers.enableAll(); R.setClearColor(0, 0); const dir = S2.children.filter((o) => o.isDirectionalLight); let mx = 0;
  const face = []; av.forEach((a, i) => {
    const q = a.real.root.getWorldQuaternion(new T.Quaternion()), f = new T.Vector3(0, 0, 1).applyQuaternion(q); face.push([+f.x.toFixed(2), +f.z.toFixed(2)]); av.forEach((b) => b.g.visible = b === a);
    const z = a.g.position.z, F = new T.Vector3(Math.sin(a.g.rotation.y), 0, Math.cos(a.g.rotation.y)); dir.forEach((l) => { l.position.set(F.x * 40 + 30, 50, z + F.z * 40); l.target.position.set(0, 0, z); l.target.updateMatrixWorld(true); });
    cam.position.set(F.x * 3, 0, z + F.z * 3); cam.lookAt(0, 0, z); cam.updateMatrixWorld(true); R.setRenderTarget(rt); R.clear(); S2.updateMatrixWorld(true); R.render(S2, cam); R.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { let c = [0, 0, 0], al = 0; for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) { const o = (((CH - 1 - y) * S + j) * w + x * S + k) * 4, v = Math.min(1, buf[o + 3]); al += v; sum += v; for (let n = 0; n < 3; n++) { c[n] += buf[o + n] * v; mx = Math.max(mx, buf[o + n]); } } const o = (y * CW + x) * 4; for (let n = 0; n < 3; n++) { const l = al ? Math.min(1, c[n] / al * 0.6) : 0; im.data[o + n] = 255 * (l < 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055); } im.data[o + 3] = 255 * al / (S * S); }
    cx.putImageData(im, i % 8 * CW, (i / 8 | 0) * CH); });
  return { out: { crowd: cv.toDataURL('image/png') }, real: av.filter((a) => a.real).length, mx, vis, cover: +(sum / (w * h * 16)).toFixed(3), face: face.slice(0, 3), err2: window.__e };
})()`;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'paddy-shot-'));
  const p = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--window-size=1280,720', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--renderer-process-limit=1', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (_) {}
  let ws;
  try {
    let tg; for (let i = 0; i < 120 && !tg; i++) { await new Promise((r) => setTimeout(r, 250)); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) {} }
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') console.log('頁面錯誤', JSON.stringify(d.params.args.map((a) => a.value || a.description)).slice(0, 600)); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (ex) => { const r = await send('Runtime.evaluate', { expression: ex, awaitPromise: true, returnByValue: true, timeout: 150000 }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    await send('Runtime.enable'); await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__e = []; addEventListener('error', (e) => __e.push(String(e.message).slice(0, 200)));" });
    for (const m of MODES) {
      const t0 = Date.now(); await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/gym.html?site=bs-shenjing&practice=1&dev&debug${m === 'lite' ? '&lite=1' : ''}` }); await new Promise((r) => setTimeout(r, 800));
      await ev(paddy + ';1'); const o = await ev(PAGE(m === 'lite')); if (o.err) { console.log(m, o.err); continue; }
      for (const [n, u] of Object.entries(o.out)) fs.writeFileSync(path.join(OUT, `${n}.png`), Buffer.from(u.split(',')[1], 'base64')); delete o.out; console.log(m, ((Date.now() - t0) / 1000).toFixed(0) + ' 秒', JSON.stringify(o));
    }
  } finally { try { ws && ws.close(); } catch (_) {} try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {} server.close(); setTimeout(() => { try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (_) {} process.exit(process.exitCode || 0); }, 600); }
})().catch((e) => { console.error(e); process.exitCode = 1; });

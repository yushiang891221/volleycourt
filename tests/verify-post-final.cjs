'use strict';
// 12-24 畫面最後一段（廣角、關燈變暗、色調、邊緣平滑）合成一段：js/post-final.js 跟以前分開畫的顏色一樣
//   無畫面 Chrome 畫一個小場景（斜線、細格子、亮光、飽和黃球），新舊兩種做法逐點比
const { spawn, execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const root = path.resolve(__dirname, '..');
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
if (!exe) { console.error('找不到 Chrome'); process.exit(1); }
const PAGE = `<!DOCTYPE html><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/js/vendor/three-0.160.0/build/three.module.js","three/addons/":"/js/vendor/three-0.160.0/examples/jsm/"}}</script><script type="module">
import * as T from 'three';
const A = 'three/addons/postprocessing/', [{ EffectComposer }, { RenderPass }, { OutputPass }, { SMAAPass }, { ShaderPass }, { FinalPass }] = await Promise.all([...['EffectComposer', 'RenderPass', 'OutputPass', 'SMAAPass', 'ShaderPass'].map((n) => import(A + n + '.js')), import('/js/post-final.js')]);
const W = 480, H = 270, r = new T.WebGLRenderer(); r.setSize(W, H); r.toneMapping = T.AgXToneMapping; r.toneMappingExposure = 1.05; document.body.append(r.domElement);
const sc = new T.Scene(), cam = new T.PerspectiveCamera(75, W / H, 0.1, 100); sc.background = new T.Color('#F4EFE6'); cam.position.set(0, 1.5, 5); sc.add(new T.HemisphereLight(0xffffff, 0x554433, 1.5));
for (let i = 0; i < 26; i++) { const m = new T.Mesh(new T.BoxGeometry(0.05 + i * 0.01, 2.4, 0.1), new T.MeshStandardMaterial({ color: new T.Color().setHSL(i / 26, 0.9, 0.45) })); m.position.set((i - 13) * 0.42, 1.2, -1); m.rotation.z = i * 0.13; sc.add(m); }
const ball = new T.Mesh(new T.SphereGeometry(0.6, 32, 20), new T.MeshBasicMaterial({ color: new T.Color(6, 4.6, 0) })); ball.position.set(1, 2, 1); sc.add(ball);
const net = new T.GridHelper(8, 60, 0x222222, 0x222222); net.rotation.x = 1.2; net.position.y = 1; sc.add(net);
const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', st = { k: 0, aspect: cam.aspect, dim: 1 };
const lens = new ShaderPass({ uniforms: { tDiffuse: { value: null }, k: { value: 0 }, aspect: { value: cam.aspect } }, vertexShader: vs, fragmentShader: 'uniform sampler2D tDiffuse; uniform float k; uniform float aspect; varying vec2 vUv; void main(){ vec2 p = vUv * 2.0 - 1.0; float r2 = (p.x * p.x * aspect * aspect + p.y * p.y) / (aspect * aspect + 1.0); vec2 s = p * (1.0 + k * r2) / (1.0 + k); gl_FragColor = texture2D(tDiffuse, s * 0.5 + 0.5); }' });
const dim = new ShaderPass({ uniforms: { tDiffuse: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: 'uniform sampler2D tDiffuse; uniform float k; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(c.rgb * k, c.a); }' });
const o = new OutputPass(); o.material.fragmentShader = o.material.fragmentShader.replace('#ifdef SRGB_TRANSFER', 'gl_FragColor.rgb = max( gl_FragColor.rgb, vec3( 0.0 ) );\\n#ifdef SRGB_TRANSFER');
const old = new EffectComposer(r), neu = new EffectComposer(r); const sm = new SMAAPass(1, 1), rdE = 'vec2 e = texture2D( edgesTex, texcoord ).rg;', hasE = sm.materialWeights.fragmentShader.includes(rdE);
// 舊做法讀「這一點有沒有邊緣」用內插，軟體模擬的顯示卡會沾到隔壁點、多算出一些權重（真的顯示晶片幾乎沒有）→ 對照組改成準確讀這一點才公平
sm.materialWeights.fragmentShader = sm.materialWeights.fragmentShader.replace(rdE, 'vec2 e = texelFetch( edgesTex, ivec2( gl_FragCoord.xy ), 0 ).rg;'); if (!hasE) console.warn('[畫面] 對照組沒有套上');
for (const p of [new RenderPass(sc, cam), lens, dim, o, sm]) old.addPass(p); const fin = new FinalPass(() => st); neu.addPass(new RenderPass(sc, cam)); neu.addPass(fin); for (const c of [old, neu]) c.setSize(W, H);
await new Promise((q) => setTimeout(q, 400));
const gl = r.getContext(), rd = () => { const p = new Uint8Array(W * H * 4); r.setRenderTarget(null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; }, out = [];
const cmp = (a, b) => { let far = 0, mx = 0, s = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); s += d; if (d > 3) far++; if (d > mx) mx = d; } return { far: far / (a.length / 4), mx, avg: s / (a.length / 4) }; };
for (const c of [old, neu]) c.setSize(W / 2, H / 2); old.render(); neu.render(); for (const c of [old, neu]) c.setSize(W, H);   // 換過大小還是要對
for (const [n, k, d] of [['一般', 0, 1], ['廣角', 0.35, 1], ['關燈', 0, 0.05], ['廣角＋關燈', 0.35, 0.3]]) {
  Object.assign(st, { k, dim: d }); lens.enabled = k > 0; lens.uniforms.k.value = k; dim.enabled = d < 1; dim.uniforms.k.value = d; r.autoClear = true; r.setClearColor(0x000000, 0);
  old.render(); const a = rd(); r.setClearColor(0x336699, 0.5); neu.render(); const b = rd(); const keep = r.autoClear === true && r.getClearColor(new T.Color()).getHex() === 0x336699 && r.getClearAlpha() === 0.5;
  fin.smooth = false; neu.render(); const c = rd(); fin.smooth = true; let lum = 0; for (let i = 0; i < b.length; i++) lum += b[i]; out.push({ n, same: cmp(a, b), flat: cmp(a, c), keep, lum });
}
window.__out = { out, err: gl.getError() };
</script>`;
const MIME = { '.js': 'text/javascript' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return s.end(PAGE); } const f = path.join(root, path.normalize(u)); if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'post-final-')); let br, ws, bad = 0;
  const kill = () => { try { if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(br.pid), '/T', '/F'], { stdio: 'ignore' }); else br.kill('SIGKILL'); } catch (_) { } };
  try {
    br = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
    let tg; for (let i = 0; i < 160 && !tg; i++) { await sl(250); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { } }
    if (!tg) throw new Error('Chrome 沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const pend = new Map(), errs = []; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && /error|warning/.test(d.params.type)) errs.push(d.params.args.map((a) => a.value).join(' ')); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${web.address().port}/` });
    let v; for (let i = 0; i < 240 && !v; i++) { await sl(250); v = (await send('Runtime.evaluate', { expression: 'window.__out || null', returnByValue: true }))?.result?.value; if (errs.some((e) => /Error|沒有套上/.test(e))) break; }
    const ok = (n, c, x = '') => { console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '：' + x : '')); if (!c) bad++; };
    ok('頁面跑得完、著色程式沒錯', !!v && !errs.some((e) => /Error|error|沒有套上/.test(e)), errs.slice(0, 2).join('｜').slice(0, 400));
    for (const q of v?.out || []) {
      ok(q.n + ' 新舊一樣', q.same.far < 0.03 && q.same.avg < 0.6 && q.lum > 1e6, `差超過 3 的點 ${(q.same.far * 100).toFixed(2)}%，平均差 ${q.same.avg.toFixed(2)}`);
      ok(q.n + ' 邊緣平滑真的有做', q.flat.far > q.same.far * 3 && q.flat.far > 0.005, `不平滑時差 ${(q.flat.far * 100).toFixed(2)}%`);
      ok(q.n + ' 畫完把清除顏色、自動清除還原', q.keep);
    }
  } catch (e) { console.error(e.message || e); bad++; } finally { try { ws?.close(); } catch (_) { } if (br) kill(); web.close(); await sl(400); try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) { } }
  console.log(bad ? 'FAIL verify-post-final' : 'PASS verify-post-final'); process.exit(bad ? 1 : 0);
})();

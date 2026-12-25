'use strict';
// 12-26 盃賽戰術板，兩個隊友一起用：真的 server/rt/server.mjs（假名單）＋兩個真瀏覽器視窗跑 js/cup-room.js、js/cup-room-net.js，另外一個對手只連線
//   按鈕要台北有這個功能才出現、滑鼠真的畫，另一人看到同一條；拖球員、選位置、聊天、語音接通、退一步、清空、關掉再開、斷線重連；對手收不到
//   網頁跟台北之間用跟 js/lobby.js 一樣的接法（state.cr、vb-cr、vb-party-ready），不是整個大廳
// 用法：node tests/verify-cup-room-two.cjs（SHOT=資料夾 拍照；SRV=資料夾 用別版的伺服器，例如台北現在那版）。會開瀏覽器，本機要先拿 交接\重工作.lock
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), SRV = process.env.SRV ? path.resolve(process.env.SRV) : root, SHOT = process.env.SHOT || '';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] })), PORT = 17900 + process.pid % 90, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-two-'));
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = (n) => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
const cup = { id: 7, name: '測試盃', status: 'open', starts_at: new Date(Date.now() + 5 * 3600e3).toISOString(), checkin_min: 30, best_of: 1, score_to: 15 }, ents = [1, 2, 3].map((n) => ({ u: uid(n), name: '球員' + n, team: n < 3 ? 0 : 1, checked: true }));
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `const J = (d, ok = true) => ({ ok, status: ok ? 200 : 400, json: async () => d, text: async () => JSON.stringify(d) }); globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('/auth/v1/user')) { const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return J({ id: p.sub, identities: [{ provider: 'google' }] }); } if (u.includes('/rpc/cup_server_list')) return J(${JSON.stringify([cup])}); if (u.includes('/rpc/cup_server_entries')) return J(${JSON.stringify(ents)}); return J([]); };`);
const lobby = (n) => [`ws://127.0.0.1:${PORT}/lobby?id=lobby-user-${n}&token=token-000000000000000000-${n}&pd=1`, ['volleycourt', tok(n)]];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const links = (fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<link[^>]+rel="stylesheet"[^>]*>/g) || []).filter((x) => !/intro/.test(x)).join('') + '<link rel="stylesheet" href="/css/lobby-new.css"><link rel="stylesheet" href="/css/lobby-kit.css">';
const PAGE = (n) => `<!doctype html><html lang="zh-Hant" class="lb2"><head><meta charset="utf-8"><base href="/">${links}</head><body><div id="l2"></div><script>window.VBLobbyNew=true;window.notes=[];{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...x){super(...x);pcs.push(this);}};}
window.heard=async()=>{let e=0,n=0;for(const c of pcs)if(c.connectionState==='connected')for(const x of (await c.getStats()).values())if(x.type==='inbound-rtp'&&x.kind==='audio'){e+=x.totalAudioEnergy||0;n+=x.packetsReceived||0;}return [n,e];};
const A=${JSON.stringify(lobby(n))};let w=null;window.VBPartyBridge={online:false,send(m){if(w?.readyState!==1)return false;w.send(JSON.stringify(m));return true;},notify:(t)=>notes.push(t)};
window.link=()=>{w=new WebSocket(...A);w.onmessage=(e)=>{if(e.data==='pong')return;const m=JSON.parse(e.data);if(m.k==='state'){const b=VBPartyBridge,first=!b.online;b.cr=!!m.cr;b.online=true;if(first){b.send({k:'hello',name:'球員${n}',status:'大廳中'});dispatchEvent(new Event('vb-party-ready'));}}if(m.k==='cr')dispatchEvent(new CustomEvent('vb-cr',{detail:m}));};w.onclose=()=>{VBPartyBridge.online=false;};};window.cutNet=()=>w.close();link();</script><script type="module" src="/js/cup-room.js"></script></body></html>`;
const web = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (/^\/t[12]$/.test(u)) { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end(PAGE(+u[2])); return; }
  const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
(async () => {
  let code = 1, log = '', srv, ch, foe; const dir = path.join(tmp, 'chrome');
  try {
    const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), MAINT_FILE: path.join(tmp, 'none.json'), SUPABASE_URL: 'http://fake.test', SUPABASE_SERVICE_ROLE_KEY: 'fake', SUPABASE_ANON_KEY: 'fake' }; for (const k of ['CUPROOM_FILE', 'CF_TURN_KEY_ID', 'CF_TURN_TOKEN']) delete env[k];
    srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: SRV, env }); srv.stdout.on('data', (b) => { log += b; }); srv.stderr.on('data', (b) => { log += b; });
    for (let i = 0; i < 200 && !log.includes('listening'); i++) await sl(50); assert.ok(log.includes('listening'), '伺服器沒開 ' + log);
    await new Promise((r) => web.listen(0, '127.0.0.1', r)); const base = `http://localhost:${web.address().port}`;
    ch = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1440,810', 'about:blank'], { stdio: 'ignore' });
    if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=15`], { stdio: 'ignore' }); } catch (_) { /* 降不了優先權就算了 */ }
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], errs = [], http1 = `http://127.0.0.1:${port}/json`;
    const dial = async (url) => { const w = new WS(url), wait = new Map(); let id = 0; await new Promise((r) => w.on('open', r)); w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); }); return (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); }); };
    const top = await dial((await (await fetch(http1 + '/version')).json()).webSocketDebuggerUrl);
    const user = async (n, W, H, phone) => {   // 一個人一個視窗；滑鼠走瀏覽器真的輸入
      const { targetId } = await top('Target.createTarget', { url: 'about:blank', newWindow: true }), cdp = await dial((await (await fetch(http1)).json()).find((x) => x.id === targetId).webSocketDebuggerUrl);
      const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
      const until = async (js, why, ms = 8000) => { const t = Date.now(); while (!(await ev(`return !!(${js})`).catch(() => false))) { if (Date.now() - t > ms) assert.fail(`球員${n}：${why}｜` + JSON.stringify(await ev(`const s=window.VBCupRoom?.state;return s&&{ok:s.ok,why:s.why,n:s.strokes.length,pos:s.pos,tokens:s.tokens,voice:VBCupRoom.voice.peers,cr:VBPartyBridge.cr}`).catch(String))); await sl(60); } return Date.now() - t; };
      const mouse = (type, x, y, down) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !down ? 'none' : 'left', buttons: down ? 1 : 0, clickCount: 1 });
      const path1 = async (pts) => { await mouse('mouseMoved', ...pts[0]); await mouse('mousePressed', ...pts[0], true); for (const p of pts.slice(1)) await mouse('mouseMoved', ...p, true); await mouse('mouseReleased', ...pts.at(-1)); };
      const click = async (css) => { const p = await ev(`const e=document.querySelector(${JSON.stringify(css)}),r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`); await path1([p]); };
      const court = async (pts) => { const r = await ev(`const r=document.querySelector('.cr-court').getBoundingClientRect();return [r.x,r.y,r.width,r.height]`); return pts.map(([x, y]) => [r[0] + r[2] * x / 1000, r[1] + r[3] * y / 1000]); };
      const shot = async (name) => { if (!SHOT) return; fs.mkdirSync(SHOT, { recursive: true }); await sl(300); fs.writeFileSync(path.join(SHOT, name + '.jpg'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 })).data, 'base64')); };
      await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: !!phone }); await cdp('Page.navigate', { url: `${base}/t${n}` });
      await until('window.VBCupBoard&&window.VBCupRoom', '網頁沒開', 15000);
      if (phone) await ev(`const e=document.documentElement;e.classList.add('m-touch');for(const [k,v] of [['w','${W}px'],['h','${H}px'],['pl','8px'],['pr','8px'],['pb','8px']])e.style.setProperty('--m-'+k,v)`);
      await until('VBPartyBridge.cr', '伺服器沒說有戰術板'); await ev(`window.S=VBCupRoom.state;window.ink=(x,y)=>{const c=document.querySelector('.cr-court canvas'),d=c.getContext('2d').getImageData(Math.round(x/1000*c.width)-3,Math.round(y/1000*c.height)-3,7,7).data;return d.some((v,i)=>i%4===3&&v>60);};await VBCupBoard.mine({id:7});return 1`);
      await until(`document.querySelector('.cr-pill')`, '大廳沒有戰術板按鈕'); await click('.cr-pill'); await until(`S.ok&&document.querySelector('#cup-room').open`, '按了沒打開');
      const still = () => until(`!document.querySelector('#cup-room').getAnimations({subtree:true}).some(x=>x.playState==='running')`, '面板一直在動');   // 滑進來停好再按
      await still(); return { ev, until, click, path1, court, shot, still };
    };
    const [a, b] = await Promise.all([user(1, 1440, 810), user(2, 844, 390, true)]);
    const got = []; foe = new WS(...lobby(3), { origin: 'http://localhost' }); foe.on('message', (x) => { x = String(x); if (x !== 'pong') got.push(JSON.parse(x)); }); await new Promise((r, j) => { foe.on('open', r); foe.on('error', j); }); await sl(200); foe.send(JSON.stringify({ k: 'hello', name: '球員3', status: '大廳中' })); foe.send(JSON.stringify({ k: 'cr', e: 'open', id: 7 }));
    for (const t = Date.now(); !got.some((m) => m.k === 'cr' && m.e === 'all');) { assert(Date.now() - t < 5000, '對手打不開自己隊的'); await sl(50); }
    const A = await a.ev('return S.me'), B = await b.ev('return S.me'); assert.notEqual(A, B); for (const u of [a, b]) await u.until(`S.team.length===2&&S.team.every(t=>t.on)`, '兩個人都要亮著'); ok('按鈕出現、兩個人都打得開、看得到對方在');

    await a.click('.cr-c[data-c="2"]'); await a.path1(await a.court(Array.from({ length: 21 }, (_, i) => [350 + i * 15, 380 + i * 5]))); const p0 = await a.ev('return S.strokes[0].p'); assert.ok(p0.length >= 20, '線太短 ' + p0.length);
    let ms = await b.until(`S.strokes.length===1&&S.strokes[0].p.length===${p0.length}`, '看不到隊友的線'); assert.deepEqual(await b.ev('return [S.strokes[0].p,S.strokes[0].c,S.strokes[0].m]'), [p0, 2, A], '兩邊同一條線'); await b.until('ink(500,430)', '有資料沒畫出來'); assert.equal(await b.ev('return ink(500,700)'), false);
    await b.path1(await b.court(Array.from({ length: 12 }, (_, i) => [600 - i * 20, 640 + (i % 2) * 20]))); await a.until('S.strokes.length===2&&S.strokes[1].m!==S.me&&ink(500,650)', '看不到手機畫的線'); ok(`一起畫：兩邊同一張（電腦畫完 ${ms} 毫秒內手機看到）`); await a.shot('two-a'); await b.shot('two-b');

    await b.path1(await b.court([[180, 780], [240, 740], [330, 700]])); const tk = await b.ev('return S.tokens[4]'); assert.ok(Math.abs(tk[0] - 330) < 15 && Math.abs(tk[1] - 700) < 15, '沒拖到 ' + tk); await a.until(`String(S.tokens[4])==='${tk}'`, '看不到隊友拖的球員'); assert.equal(await b.ev('return S.strokes.length'), 2, '拖球員不能多一條線');
    await a.click('.cr-p[data-k="3"]'); await b.until(`S.pos[3]==='${A}'&&document.querySelector('.cr-p[data-k="3"] span').textContent==='球員1'`, '看不到隊友選的位置'); await b.click('.cr-p[data-k="3"]'); await b.click('.cr-p[data-k="0"]'); await a.until(`S.pos[0]==='${B}'&&S.pos[3]==='${A}'`, '位置沒同步、或被搶走'); ok('拖球員、選位置，別人選走的搶不到');
    await a.ev(`const f=document.querySelector('#cup-room form');f.t.value='接四號';f.requestSubmit();return 1`); await b.until(`document.querySelector('.cr-chat ol').innerText.includes('接四號')`, '收不到隊友打的字'); ok('隊伍聊天');

    await a.click('[data-do=mic]'); await b.click('[data-do=mic]'); for (const u of [a, b]) await u.until(`VBCupRoom.voice.micOn&&VBCupRoom.voice.peers.length===1&&VBCupRoom.voice.peers[0].st==='通了'`, '語音沒接通', 15000); for (const u of [a, b]) await u.until(`(await heard())[1]>.05`, '接通了但沒有聲音過來', 8000);   // 量真的收到的聲音；「講話中」的圖示 0.25 秒看一次，假麥克風的短嗶聲常常錯過
    ok('語音：兩邊接通、聲音有過來'); await b.shot('two-voice');
    await a.click('[data-do=mic]'); await a.click('[data-do=ear]'); await b.until(`VBCupRoom.voice.peers.length===0`, '隊友關掉語音還顯示著');

    await a.click('[data-do=undo]'); await b.until(`S.strokes.length===1&&S.strokes[0].m==='${B}'&&!ink(500,430)`, '退一步沒同步'); ok('退一步');
    await b.ev(`cutNet();return 1`); await b.until(`!S.ok&&S.why==='offline'`, '斷線沒寫原因'); await a.path1(await a.court([[300, 300], [420, 300], [560, 300]])); await b.ev('link();return 1'); await b.until(`S.ok&&S.strokes.length===2&&ink(450,300)`, '重連後沒補上斷線時畫的'); ok('斷線重連：補上錯過的線');
    await a.click('.k-x'); await a.until(`!document.querySelector('#cup-room').open`, '關不掉'); await a.click('.cr-pill'); await a.until(`S.ok&&S.strokes.length===2&&String(S.tokens[4])==='${tk}'&&S.pos[3]==='${A}'`, '關掉再開不一樣'); ok('關掉再開還在');
    await a.still(); await a.click('[data-do=clear]'); await a.until(`document.querySelector('[data-do=clear]').classList.contains('arm')`, '按了清空沒有問「再按一次」', 1500); await sl(400); assert.equal(await b.ev('return S.strokes.length'), 2, '按一下不能清'); await a.click('[data-do=clear]'); for (const u of [a, b]) await u.until(`!S.strokes.length&&String(S.tokens[4])==='180,780'&&!ink(450,300)&&S.pos[3]==='${A}'`, '清空沒同步'); ok('清空：兩邊都乾淨、選好的位置留著');
    assert.equal(got.filter((m) => m.k === 'cr' && m.e === 'b' && m.o.some((o) => o[0] !== 'w')).length, 0, '對手收到了我們的東西'); assert.deepEqual(errs, [], '網頁有錯誤'); assert.ok(!/TypeError|ReferenceError|隊伍空間\] /.test(log), log.slice(-800)); ok('對手收不到、沒有錯誤'); console.log('PASS 盃賽戰術板兩人'); code = 0;
  } catch (e) { console.error(e && e.stack || e, log.slice(-600)); } finally { foe?.terminate(); if (ch) kill(ch); srv?.kill(); web.close(); await sl(400); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) { /* 忽略 */ } process.exit(code); }
})();

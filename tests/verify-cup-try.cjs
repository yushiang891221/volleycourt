'use strict';
// 12-26 測試站「盃賽試看」（js/cup-demo.js）：真的大廳（index.html）＋真的盃賽頁、戰術板，假資料；除了本機什麼都連不到
//   四個按鈕都走得到；全程沒有任何 cup／cr 送去台北、不存本機；關掉就換回真的資料；正式站的網址不會載入
// 用法：node tests/verify-cup-try.cjs（SHOT=資料夾 拍照；GAME=1 連比賽頁的主辦判定大字一起跑，本機用）。會開瀏覽器，本機要先拿 交接\重工作.lock
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', GAME = process.env.GAME === '1';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] }));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, path.normalize(u === '/' ? '/index.html' : u)); if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
// 入口平常收起來，只有測試站、本機自己打開才有（12-28）：照 js/cup.js 那一行算
{ const line = fs.readFileSync(path.join(root, 'js/cup.js'), 'utf8').match(/^if \((.*vb\.cup\.try.*)\) import\('\.\/cup-demo\.js'\)/m); assert(line, 'js/cup.js 找不到試看入口');
  const at = (h, v) => new Function('location', 'localStorage', `return ${line[1]}`)({ hostname: h }, { getItem: () => v });
  assert(!at('private-test.volleycourt-static.pages.dev', null)); assert(at('private-test.volleycourt-static.pages.dev', '1')); for (const h of ['playone.fyi', 'www.playone.fyi', 'volleycourt-static.pages.dev', '0a1b2c3d.volleycourt-static.pages.dev']) assert(!at(h, '1'), h + ' 不能有試看'); assert(!at('127.0.0.1', null)); ok('只有測試站、本機自己打開才有入口'); }
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${web.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-try-'));
  const ch = spawn(exe, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', ...(GAME ? [] : ['--disable-gpu']), '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1440,810', 'about:blank'], { stdio: 'ignore' });
  if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=3`], { stdio: 'ignore' }); } catch (_) { /* 降不了優先權就算了 */ }
  let code = 1;
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), w = new WS(tg.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r));
    let id = 0; const wait = new Map(), errs = []; w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const until = async (what, js, ms = 15000) => { for (const t = Date.now(); !(await ev(`return !!(${js})`).catch(() => 0));) { assert(Date.now() - t < ms, '等不到：' + what); await sl(100); } };
    const shot = async (n) => { if (!SHOT) return; await sl(600); fs.writeFileSync(path.join(SHOT, n + '.jpg'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64')); };
    const tap = (s) => ev(`const e=document.querySelector(${JSON.stringify(s)});if(!e)throw new Error('沒有 '+${JSON.stringify(s)});e.click();return 1`), text = (s) => ev(`return (document.querySelector(${JSON.stringify(s)})?.innerText||'').replace(/\\s+/g,' ')`);
    await cdp('Runtime.enable'); await cdp('Page.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('vb.cup.try','1');localStorage.setItem('vb.pwa.skip','1');localStorage.setItem('sb-test-auth-token','x');sessionStorage.setItem('vb.pwa.skip','1');}catch{}window.__leavingOk=true;` });
    const lobby = async (phone) => {   // 沒登入會被訪客鎖擋住：放一個假的登入紀錄
      await cdp('Emulation.setDeviceMetricsOverride', { width: phone ? 844 : 1440, height: phone ? 390 : 810, deviceScaleFactor: 1, mobile: !!phone }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: !!phone });
      await cdp('Page.navigate', { url: `${base}/index.html?dev&pwa=skip${phone ? '&touchsim' : ''}#lobby` }); await until('大廳的試看鈕', `document.getElementById('cup-try')&&window.VBPartyBridge&&window.VBCup`, 30000);
      await ev(`window.OUT=[];window.NETS=[];const f0=window.fetch;window.fetch=(u,o)=>{NETS.push(String(u?.url||u));return f0.call(window,u,o);};const s=VBPartyBridge.send;VBPartyBridge.send=(m)=>{OUT.push(m);return s.call(VBPartyBridge,m);};return 1`); await sl(1500); };
    const clean = async (n) => { assert.deepEqual(await ev(`return NETS.filter(u=>/rpc\\/|rest\\/v1/.test(u)&&/cup|coin|credit|notice/i.test(u))`), [], n + '：不能碰資料庫的盃賽、金幣、信譽、公告'); assert.deepEqual(await ev(`return OUT.filter(m=>/^c(up|r)/.test(m.k))`), [], n + '：不能送去台北'); assert.equal(await ev(`return (localStorage.getItem('vb.cups')||'').includes('試看')||!!sessionStorage.getItem('vb.cup.run')`), false, n + '：不能存本機'); };
    for (const phone of [false, true]) {
      const P = phone ? 'phone-' : 'pc-'; await lobby(phone); await shot(P + '0-lobby'); const seen = () => ev(`return document.getElementById('cup-try').getBoundingClientRect().height>0`); await ev(`document.documentElement.classList.add('l2-teaming');return 1`); assert.equal(await seen(), false, '組隊時藏起來'); await ev(`document.documentElement.classList.remove('l2-teaming');return 1`); assert.equal(await seen(), true);
      await tap('#cup-try > button'); await shot(P + '1-four');
      assert.deepEqual(await ev(`return [...document.querySelectorAll('#cup-try [data-try]')].map(x=>{const r=x.getBoundingClientRect();return [x.textContent,r.width>40&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight]})`), [['戰術板', true], ['自動導播', true], ['選場次', true], ['主辦判定', true]]);
      // 戰術板：畫、選位置、打字、清空
      await tap('[data-try=board]'); await until('戰術板', `document.getElementById('cup-room')?.open&&VBCupRoom.state.ok`); assert.equal(await ev(`return document.getElementById('cup-try').hidden`), true, '面板開著時收起來'); await shot(P + '2-board');
      assert.equal(await ev(`return document.querySelector('#cup-room .cr-why').hidden`), true, '不能寫連不到'); assert.equal(await ev(`return VBCupRoom.state.strokes.length`), 1);
      const at = await ev(`const r=document.querySelector('.cr-court').getBoundingClientRect();return [r.left,r.top,r.width,r.height]`), pt = (x, y) => ({ x: at[0] + at[2] * x, y: at[1] + at[3] * y, button: 'left', buttons: 1, clickCount: 1 });
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...pt(.3, .45) }); for (let k = 1; k < 8; k++) await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...pt(.3 + k * .05, .45 + (k % 2) * .06) }); await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...pt(.65, .5), buttons: 0 });
      assert.equal(await ev(`return VBCupRoom.state.strokes.length`), 2, '畫得上去'); await ev(`VBCupRoom.pick(1);VBCupRoom.token(3,300,400);VBCupRoom.say('收到');return 1`); await sl(1800);
      assert.deepEqual(await ev(`const s=VBCupRoom.state;return [s.pos[1],s.tokens[3],s.chat.at(-1).t]`), ['a', [300, 400], '收到'], '選位置、拖球員、打字都留得住'); await shot(P + '2-board-draw');
      await tap('#cup-room [data-do=clear]'); await tap('#cup-room [data-do=clear]'); await sl(300); assert.equal(await ev(`return VBCupRoom.state.strokes.length`), 0, '清空'); await clean('戰術板');
      await ev(`document.getElementById('cup-room').close();return 1`); await sl(300); assert.equal(await ev(`VBPartyBridge.send({k:'cr',e:'x'});return OUT.at(-1).k`), 'cr', '關掉就接回真的連線'); assert.equal(await ev(`return document.getElementById('cup-try').hidden`), false, '關掉再出現'); await ev(`OUT.length=NETS.length=0;return 1`);
      // 選場次：真的觀眾席，列出 3 場
      await tap('[data-try=pick]'); await until('選場次', `document.querySelectorAll('#cup-panel [data-go-watch]').length===3`); await shot(P + '3-pick'); assert.match(await text('#cup-panel'), /觀眾席.*比賽進行中.*海風|觀眾席.*比賽進行中.*山頂/); await clean('選場次');
      await ev(`document.getElementById('cup-panel').close();return 1`); await sl(300);
      // 主辦判定：有隊沒到 → 按兩次判勝負
      await tap('[data-try=judge]'); await until('主辦判定', `/還沒有人進場/.test(document.getElementById('cup-panel')?.innerText)`); await shot(P + '4-judge');
      const win = '#cup-panel [data-op=win][data-t="0"]'; await tap(win); assert.match(await text(win), /再按一次/); await ev(`window.LEFT='';return 1`); await clean('主辦判定'); await tap(win);
      await until('進比賽看大字', `location.pathname.endsWith('/gym.html')`, 8000); assert.equal(await ev(`return new URLSearchParams(location.search).get('cast')`), '1'); assert.equal(await ev(`return /watch|room|ranked/.test(location.search)`), false, '不能帶房號進真的房間');
      if (GAME) { await ev(`window.__leavingOk=true;location.replace(location.href+'&dev');return 1`);   // 比賽頁要登入才進得去，本機用 dev
        await until('大字', `document.getElementById('cw-gone')`, 120000).catch(async (e) => { await shot(P + '5-stuck'); console.error('畫面上：', await ev(`return location.href+' '+document.body.innerText.slice(0,400)+' '+sessionStorage.getItem('vb.cup.why')`), errs); throw e; }); await shot(P + '5-gone'); assert.match(await text('#cw-gone p'), /^主辦判定北投飛鷹獲勝$/); await until('回大廳', `location.pathname.endsWith('/index.html')`, 12000); }
      // 自動導播、點一場：都進比賽頁的導播示範，不帶房號
      if (!phone) for (const [k, go] of [['cast', ''], ['pick', '#cup-panel [data-go-watch]']]) { await lobby(false); await tap(`[data-try=${k}]`); if (go) { await until('場次', `document.querySelector('${go}')`); await tap(go); } await until(k + ' 進比賽頁', `location.pathname.endsWith('/gym.html')`, 8000); assert.equal(await ev(`return new URLSearchParams(location.search).get('cast')+/[?&](watch|room|ranked)=/.test(location.search)+sessionStorage.getItem('vb.cup.why')`), '1falsenull', k); }
      ok((phone ? '手機' : '電腦') + '：四個按鈕、假資料、關掉就換回來');
      // 12-28 隊長幫你報名的通知會停在大廳：不能擋到右上那排功能鈕
      await lobby(phone); if (!phone) await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await sl(500);
      await ev(`document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.getElementById('cup-try').hidden=true;const at=new Date(Date.now()+26*36e5).toISOString(),c={id:5,name:'週末友誼盃',starts_at:at,signup_until:at,checkin_min:30,score_to:25,best_of:3,min_lv:1,max_teams:8,min_humans:3,fee:0,status:'open',ver:1,roster:8,mode:'team',n:6,nteams:1,hosts:[],host:null,me:{team:0,checked:false},cap:null,now:new Date().toISOString()};window.__vbCupApi=async(op)=>op==='list'?[c]:op==='get'?{...c,squads:[{t:0,name:'北投飛鷹'}],teams:[]}:{};await VBCup.load(true);return 1`);
      await until('報名通知', `document.querySelector('#cup-onair[data-signed]')`); await shot(P + '6-signed');
      const clear = () => ev(`const r=document.getElementById('cup-onair').getBoundingClientRect(),hit=(b)=>b.width&&b.left<r.right&&b.right>r.left&&b.top<r.bottom&&b.bottom>r.top,bs=[...document.querySelectorAll('.l2-top button, .l2-top a')].filter(b=>b.offsetParent);return [bs.length>3,bs.filter(b=>hit(b.getBoundingClientRect())).map(b=>b.textContent),r.left>=0&&r.right<=innerWidth&&r.bottom<innerHeight*.45]`);
      await ev(`const t=document.querySelector('.l2-top'),e=document.getElementById('cup-onair');t.style.display='none';e.style.top='';return 1`); await sl(600);   // 鈕比較晚才出現（慢的電腦，GitHub 上遇過）：也要讓開
      assert.equal((await clear())[0], false); await ev(`document.querySelector('.l2-top').style.display='';return 1`); await sl(900);
      assert.deepEqual(await clear(), [true, [], true], '通知擋到右上功能鈕或超出畫面');
    }
    for (let i = errs.length; i--;) if (/請先登入|WebGL|ERR_|Failed to fetch|Load failed|NetworkError|play\(\)/i.test(errs[i])) errs.splice(i, 1); assert.deepEqual(errs, [], '網頁有錯'); code = 0; console.log('PASS 盃賽試看');
  } catch (e) { console.error('沒過：', e); } finally { kill(ch); web.close(); await sl(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 等一下系統會清 */ } process.exit(code); }
})();

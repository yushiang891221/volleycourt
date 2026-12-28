// 4 對 4 站位表（js/four-guide.js，使用者 12-28）：三張都畫得出來、字放得下、位置跟遊戲用的站位同一份、看過就記得
//   SHOT=資料夾 會順便拍圖
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn, execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] })), SHOT = process.env.SHOT;
const exe = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
// 說明寫的跟程式一樣：前排右舉、同一份站位、4.5 公尺分前後
const F = require('../js/court-formations.js'), CF = F.get ? F : globalThis.CourtFormations;
assert.deepEqual(CF.get(4).map((z) => z.name), ['後排右', '後排左', '前排左', '前排右']); assert.deepEqual(CF.get(4).map((z) => !!z.front), [false, false, true, true]);
{ const z = CF.get(4), first = z.map((q, k) => ({ q, k })).sort((a, b) => Number(b.q.front) - Number(a.q.front) || a.q.L - b.q.L || a.k - b.k).map((o) => o.k); assert.deepEqual(first.slice(0, 2), [3, 2]); ok('誰舉球跟遊戲一樣：前排右，再來前排左'); }
const page = '<!doctype html><meta charset="utf-8">'+(process.env.WIDE ? "<style>@font-face{font-family:\'Noto Sans TC\';src:local(\'Verdana Bold\'),local(\'DejaVu Sans Bold\');font-weight:100 900}</style>" : '')+'<body style="margin:0;background:#33507A"><script src="/js/i18n.js"></script></body>';
const web = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return r.end(page); } const f = path.join(root, path.normalize(u)); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(fs.readFileSync(f)); });
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'four-guide-'));
  const ch = spawn(exe, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-gpu', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=3`], { stdio: 'ignore' }); } catch (_) { /* 降不了就算了 */ }
  let code = 1;
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const tg = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(pf, 'utf8').split('\n')[0]}/json`)).json()).find((x) => x.type === 'page'), w = new WS(tg.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r));
    let id = 0; const wait = new Map(); w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } });
    const cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await cdp('Page.enable');
    await cdp('Page.navigate', { url: `http://127.0.0.1:${web.address().port}/` }); await sl(400);
    const REAL = !!process.env.WIDE || await ev(`const c = document.createElement('canvas').getContext('2d'), w = (f) => { c.font = '700 40px ' + f; return c.measureText('Find players').width; }; return Math.abs(w("'Noto Sans TC', monospace") - w('monospace')) > 1;`); if (!REAL) console.log('  這台沒有 Noto Sans TC：英日文只記錄');
    for (const lang of ['zh', 'en', 'ja']) for (const [size, W, H] of [['pc', 1280, 720], ['phone', 844, 390], ['small', 667, 375], ['tall', 390, 844]]) {
      const name = lang === 'zh' ? size : `${lang}-${size}`; await ev(`localStorage.setItem('po.lang','${lang}');return 1`);
      await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: size === 'phone' ? 2 : 1, mobile: false });
      await cdp('Page.navigate', { url: `http://127.0.0.1:${web.address().port}/` }); await sl(400);
      await ev(`localStorage.clear();window.G=await import('/js/four-guide.js');if(G.seenFourGuide())throw new Error('還沒看就算看過');G.openFourGuide({k:${size === 'tall' ? 'null' : 0}});return 1`);
      if (lang !== 'zh') { for (let t = 0; await ev(`return /[一-鿿]/.test(document.querySelector('#four-guide .fg-b .go').textContent) && ${JSON.stringify(lang)} === 'en' || document.querySelector('#four-guide .fg-b .go').textContent === '下一張'`); t++) { assert(t < 50, name + ' 沒翻'); await sl(100); } await sl(150); }
      for (let i = 1; i <= 3; i++) {
        const bad = await ev(`const d=document.querySelector('#four-guide .fg'),r=d.getBoundingClientRect(),out=[];if(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)out.push('框超出畫面');
          for(const e of d.querySelectorAll('.fg-h,.fg-l div,.fg-tip:not([hidden]),.fg-b button:not([hidden]),.fg-tabs button,svg')){const q=e.getBoundingClientRect();if(q.left<r.left-1||q.right>r.right+1||q.top<r.top-1||q.bottom>r.bottom+1)out.push('超出框：'+(e.textContent||'圖').slice(0,12));}
          const L=[...d.querySelectorAll('svg text')].map(e=>[e.textContent,e.getBoundingClientRect()]),S=d.querySelector('svg').getBoundingClientRect();for(const [t,q] of L){if(q.left<S.left-1||q.right>S.right+1||q.top<S.top-1||q.bottom>S.bottom+1)out.push('字出圖：'+t);}
          for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++){const p=L[a][1],q=L[b][1],x=Math.min(p.right,q.right)-Math.max(p.left,q.left),y=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(x>2&&y>p.height*.3)out.push('字疊字：'+L[a][0]+'／'+L[b][0]);}
          // 字不能被三米線劃過、球路和箭頭不能壓到字（使用者那邊看圖挑出來的）
          for(const e of d.querySelectorAll('svg path')){if(e.closest('defs')||e.classList.contains('net'))continue;const m=e.getScreenCTM(),n=e.getTotalLength(),hit=new Set();for(let k=0;k<=80;k++){const o=e.getPointAtLength(n*k/80),x=o.x*m.a+m.e,y=o.y*m.d+m.f;for(const [t,q] of L){const g=q.height*.18;if(x>q.left-2&&x<q.right+2&&y>q.top+g&&y<q.bottom-g&&!/^[1-4]$|^你$/.test(t))hit.add(t);}}for(const t of hit)out.push((e.classList[0]==='m3'?'三米線':'球路')+'壓到：'+t);}
          return out`);
        const min = await ev(`return Math.round(Math.min(...[...document.querySelectorAll('#four-guide .sy,#four-guide .nm')].map(e=>parseFloat(getComputedStyle(e).fontSize)*e.getScreenCTM().a))*10)/10`);
        console.log(`  ${name} 第 ${i} 張 圖上最小的字 ${min}px`, bad.length ? bad : '');
        if (SHOT) fs.writeFileSync(path.join(SHOT, `${name}-${i}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        if (REAL || lang === 'zh') assert.deepEqual(bad, [], `${name} 第 ${i} 張`);   // 沒有玩家用的字型（GitHub）：英日文字寬不準，只印出來
        if (lang === 'en') assert.equal(await ev(`return (document.querySelector('#four-guide').textContent.match(/[一-鿿]+/g)||[]).join('、')`), '', `${name} 第 ${i} 張還有中文`);
        await ev(`document.querySelector('#four-guide .go').click();return 1`); if (lang !== 'zh') await sl(80);
      }
      assert(await ev(`return document.getElementById('four-guide').hidden&&G.seenFourGuide()`), '最後一張按知道了：收掉、記得看過');
      if (name === 'tall') assert(await ev(`const tipOf=()=>document.querySelector('.fg-tip');G.openFourGuide();if(tipOf().hidden)return false;document.querySelector('#four-guide .z[data-k="1"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));const m=document.querySelectorAll('#four-guide .p.me');return m.length===1&&m[0].dataset.k==='1'&&m[0].textContent.startsWith('你')&&tipOf().hidden`), '點一格就標成你');
    }
    ok('四種畫面、中英日、三張都放得下、沒有字疊字'); console.log('PASS four-guide'); code = 0;
  } catch (e) { console.log(e.stack || e); } finally { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(ch.pid), '/T', '/F'], { stdio: 'ignore' }) : ch.kill('SIGKILL'); } catch (_) { /* 已關 */ } web.close(); process.exit(code); }
})();

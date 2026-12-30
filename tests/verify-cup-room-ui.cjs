'use strict';
// 12-25 盃賽戰術板（js/cup-room.js、css/cup-room.css）：真瀏覽器＋假的同隊（window.VBCupRoom 照 交接\盃賽隊伍空間_格式.md），不連台北
//   畫線、退一步、清空要按兩次、拖球員、點球員選位置（別人的不能搶）、語音、聊天；電腦和手機都不切到、不用捲；大廳的按鈕和紅點
// 用法：node tests/verify-cup-room-ui.cjs（SHOT=資料夾 拍照）。會開瀏覽器，本機要先拿 交接\重工作.lock
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '';
const exe = (() => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((p) => fs.existsSync(p));
  if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
})();
if (!exe) { console.error('找不到 Chrome／Edge'); process.exit(1); }
const WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] }));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const links = (fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<link[^>]+rel="stylesheet"[^>]*>/g) || []).filter((x) => !/intro/.test(x)).join('') + '<link rel="stylesheet" href="/css/lobby-new.css"><link rel="stylesheet" href="/css/lobby-kit.css">';
// 假的同隊：8 個人（最長的名字、電腦、替補都有）、已經有兩條線
const FAKE = `(() => { const fns = [], fire = (k) => fns.forEach((f) => f(k)), N = 8, names = ['小雨打球','阿哲','小晴晴晴晴晴晴','Momo','大熊','阿凱','布丁','WWWWWWWW'];
const s = { ok: true, why: '', me: 'a0', bench: false, team: names.slice(0, N).map((n, i) => ({ m: 'a' + i, n, on: i < 5, bench: i > 5, fake: i === 7 })), strokes: [{ id: 1, m: 'a1', c: 1, p: [820,780,800,600,640,420,480,300,300,220,180,200] }, { id: 2, m: 'a2', c: 3, p: [180,260,300,420,420,520] }], tokens: [[820,780],[820,260],[500,220],[180,260],[180,780],[500,800]], pos: ['a1',null,'a2',null,null,'a7'], chat: ['我站後面','那我舉球','對面中間很高要注意攔網','好','開打前五分鐘集合','收到'].map((t, i) => ({ m: 'a' + (i % 3), n: names[i % 3], t, at: 0 })) };
const v = { listening: false, micOn: false, relay: false, peers: [], on(x) { v.listening = x; v.peers = x ? [{ m: 'a1', st: '通了', talk: true }, { m: 'a2', st: '通了', talk: false }, { m: 'a3', st: '連不到', talk: false }, { m: 'a4', st: '連線中', talk: false }] : []; fire('voice'); }, mic(x) { v.micOn = x; fire('voice'); } };
let cur = null, id = 9; const log = window.__log = [];
window.VBCupRoom = { state: s, voice: v, on: (f) => fns.push(f), open(i) { log.push('open' + i); fire('state'); }, close() { log.push('close'); }, penStart(c) { cur = { id: id++, m: s.me, c, p: [] }; s.strokes.push(cur); }, penMove(x, y) { cur?.p.push(x, y); fire('draw'); }, penEnd() { cur = null; fire('draw'); }, undo() { const i = s.strokes.findLastIndex((x) => x.m === s.me); if (i >= 0) s.strokes.splice(i, 1); fire('draw'); }, clear() { s.strokes = []; s.tokens = [[820,780],[820,260],[500,220],[180,260],[180,780],[500,800]]; fire('draw'); fire('token'); }, token(k, x, y) { s.tokens[k] = [x, y]; fire('token'); }, pick(k) { s.pos = s.pos.map((p) => p === s.me ? null : p); if (k >= 0) s.pos[k] = s.me; fire('pos'); }, say(t) { s.chat.push({ m: s.me, n: names[0], t, at: 0 }); fire('chat'); }, _fire: fire };
})();
`;
const PAGE = `<!doctype html><html lang="zh-Hant" class="lb2"><head><meta charset="utf-8"><base href="/">${links}</head><body><div id="l2"></div><script>window.VBLobbyNew=true;window.VBPartyBridge={online:true,cr:1};${FAKE}</script><script type="module" src="/js/cup-room.js"></script></body></html>`;
const web = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/t') { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end(PAGE); return; }
  if (u === '/js/cup-room-net.js') { r.writeHead(200, { 'content-type': MIME['.js'] }); r.end(''); return; }   // 用下面假的同隊
  const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${web.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-room-'));
  const ch = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1440,810', 'about:blank'], { stdio: 'ignore' });
  if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=15`], { stdio: 'ignore' }); } catch (_) { /* 降不了優先權就算了 */ }
  let code = 1;
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), w = new WS(tg.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r));
    let id = 0; const wait = new Map(), errs = []; w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const until = (js) => ev(`for(const t=Date.now();Date.now()-t<5000;){if(${js})return true;await new Promise(r=>setTimeout(r,50));}return false`);
    const size = (W, H, m) => cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: !!m });
    const shot = async (n) => { if (!SHOT) return; await sl(450); const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); fs.writeFileSync(path.join(SHOT, n + '.jpg'), Buffer.from(r.data, 'base64')); };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    const page = async (W, H, phone) => {
      await size(W, H, phone); await cdp('Page.navigate', { url: base + '/t' }); for (const t = Date.now(); !(await ev('return !!window.VBCupBoard').catch(() => 0));) { assert(Date.now() - t < 15000, '網頁沒開'); await sl(100); }
      await ev(`${phone ? `const e=document.documentElement;e.classList.add('m-touch');for(const [k,v] of [['w','${W}px'],['h','${H}px'],['pl','8px'],['pr','8px'],['pb','8px']])e.style.setProperty('--m-'+k,v);` : ''}
        window.tick=(ms=60)=>new Promise(r=>setTimeout(r,ms));window.S=VBCupRoom.state;window.q=(s)=>document.querySelector('#cup-room '+s);
        window.P=(t,ty,x,y,id=5)=>{const r=q('.cr-court').getBoundingClientRect();t.dispatchEvent(new PointerEvent(ty,{bubbles:true,cancelable:true,pointerId:id,button:0,clientX:r.left+r.width*x/1000,clientY:r.top+r.height*y/1000}));};
        window.tap=(k)=>{const [x,y]=S.tokens[k],c=q('.cr-court');P(q('.cr-p[data-k="'+k+'"]'),'pointerdown',x,y);P(c,'pointerup',x,y);};
        await VBCupBoard.mine({id:7});await tick(100);document.querySelector('.cr-pill').click();await tick(500);return 1`);
    };
    // 畫面上的每顆按鈕、每個字都在框裡、沒有整頁捲動；隊友名字太長才能用省略號
    const cut = () => ev(`const D=document.getElementById('cup-room'),R=D.getBoundingClientRect(),bad=[],k=q('.k-b');if(k.scrollHeight>k.clientHeight+1)bad.push('要捲');if(R.bottom>innerHeight+1||R.right>innerWidth+1)bad.push('整個框超出');
      for(const e of D.querySelectorAll('button,li,small,span,p,input,b,em')){const r=e.getBoundingClientRect(),n=(e.className||e.tagName)+' '+(e.textContent||'').trim().slice(0,12);if(!r.width||e.closest('ol'))continue;if(r.left<R.left-12||r.right>R.right+12||r.bottom>R.bottom+1)bad.push('超出 '+n);if(e.dataset.raw===undefined&&!e.matches('.cr-p')&&e.clientWidth&&e.scrollWidth>e.clientWidth+1)bad.push('切到 '+n);}
      const c=q('.cr-court').getBoundingClientRect(),o=q('.cr-chat ol').getBoundingClientRect(),d=q('.cr-side').getBoundingClientRect();if(Math.abs(c.width-c.height)>2)bad.push('球場不是正方形');if(o.height<30)bad.push('聊天太矮 '+o.height);if(c.right>d.left+1)bad.push('球場蓋到右邊');
      const T=[...D.querySelectorAll('.cr-p')].map((e)=>e.getBoundingClientRect());if(T.some((a,i)=>T.some((b,j)=>j>i&&Math.hypot(a.x-b.x,a.y-b.y)<a.width)))bad.push('球員疊在一起');for(const e of D.querySelectorAll('.cr-p,.cr-p span')){const r=e.getBoundingClientRect();if(r.left<c.left-1||r.right>c.right+1||r.top<c.top-1||r.bottom>c.bottom+1)bad.push('跑出球場 '+e.textContent);}
      for(const b of D.querySelectorAll('.cr-tools button'))if(b.getBoundingClientRect().height<26)bad.push('工具太小');return bad`);

    // 1. 操作（電腦）
    await page(1440, 810); assert.deepEqual(await ev('return __log'), ['open7']); await shot('pc');
    await ev(`q('.cr-c[data-c="2"]').click();const c=q('.cr-court');P(c,'pointerdown',400,600);for(let i=1;i<=20;i++)P(c,'pointermove',400+i*15,600);P(c,'pointermove',10,10,9);P(c,'pointerup',700,600);return 1`);
    const st = await ev('return S.strokes.at(-1)'); assert.equal(st.c, 2); assert.equal(st.m, 'a0'); assert.ok(st.p.length >= 30 && st.p.every((v) => Number.isInteger(v) && v >= 0 && v <= 1000) && Math.abs(st.p.at(-2) - 700) < 8 && st.p.at(-1) > 590, '線要從頭到尾、都是 0～1000 的整數，別根手指不能插進來');
    // 12-26 退一步的鈕等下一格畫面才亮／變灰，GitHub 的機器慢：等到了再按、再看（最多 5 秒）
    assert.equal(await until(`!q('[data-do=undo]').disabled`), true, '畫了自己的線：退一步要能按'); await ev(`q('[data-do=undo]').click();return 1`); assert.equal(await ev('return S.strokes.length'), 2, '退掉自己那一筆'); assert.equal(await until(`q('[data-do=undo]').disabled`), true, '沒有自己的線就不能退');
    ok('畫線、選顏色、退自己的一筆');
    await ev(`const c=q('.cr-court');P(q('.cr-p[data-k="4"]'),'pointerdown',180,780);P(c,'pointermove',260,700);P(c,'pointermove',330,640);P(c,'pointerup',330,640);return 1`);
    const tk = await ev('return S.tokens[4]'); assert.ok(Math.abs(tk[0] - 330) < 3 && Math.abs(tk[1] - 640) < 3); assert.equal(await ev('return S.pos[4]'), null, '拖不是選'); assert.equal(await ev('return S.strokes.length'), 2, '拖球員不能畫出線');
    await ev('tap(1);return 1'); assert.equal(await ev('return S.pos.indexOf("a0")'), 1); await ev('tap(3);return 1'); assert.equal(await ev('return S.pos.join()'), 'a1,,a2,a0,,a7', '換位置：原本那個讓出來');
    await ev('tap(0);return 1'); assert.equal(await ev('return S.pos.join()'), 'a1,,a2,a0,,a7', '別人選走的不能搶'); assert.match(await ev(`return q('.cr-team .me').innerText.replace(/\\s+/g,' ')`), /小雨打球 4 舉對/); await ev('tap(3);return 1'); assert.equal(await ev('return S.pos.includes("a0")'), false, '再點一次不選');
    assert.deepEqual(await ev(`S.bench=true;VBCupRoom._fire('state');tap(3);await tick();const o=[S.pos.includes('a0'),getComputedStyle(q('.cr-p[data-k="3"]')).borderTopStyle];S.bench=false;VBCupRoom._fire('state');o.push(getComputedStyle(q('.cr-p[data-k="3"]')).borderTopStyle);return o`), [false, 'solid', 'dashed'], '替補不能選位置');
    ok('拖球員、選位置、別人的不能搶');
    assert.deepEqual(await ev(`q('[data-do=clear]').click();return [S.strokes.length,q('[data-do=clear]').classList.contains('arm')]`), [2, true], '第一下只問'); await shot('pc-clear'); assert.deepEqual(await ev(`q('[data-do=clear]').click();return [S.strokes.length,S.tokens[4]]`), [0, [180, 780]]);
    ok('清空要按兩次、球員回原位');
    assert.deepEqual(await ev(`const v=VBCupRoom.voice,o=[v.listening,v.micOn];q('[data-do=mic]').click();o.push(v.listening,v.micOn);q('[data-do=ear]').click();o.push(v.listening,v.micOn);return o`), [false, false, true, true, false, false], '一開始都關；開麥克風會一起開聽；關聽會一起關麥克風');
    await ev(`q('[data-do=ear]').click();return 1`); assert.match(await ev(`return q('.cr-net-why').textContent`), /不能直接連/); assert.equal(await ev(`return document.querySelectorAll('#cup-room .cr-team em.talk').length`), 1);
    assert.deepEqual(await ev(`const f=q('form');f.t.value='  大家加油 ';f.requestSubmit();f.t.value=f.t.value||'   ';const n=S.chat.length;f.requestSubmit();return [S.chat.at(-1).t,S.chat.length-n,[...document.querySelectorAll('#cup-room .cr-chat li.me')].at(-1).innerText.includes('大家加油')&&q('.cr-chat li:last-child').className==='cr-net-why']`), ['大家加油', 0, true], '空白的不送');
    ok('語音開關、連不到的原因、隊伍聊天');
    assert.deepEqual(await ev(`__log.length=0;q('.k-x').click();await tick(80);const a=[...__log];VBCupRoom._fire('hint');const p=document.querySelector('.cr-pill');return [a,!p.querySelector('i').hidden,!!p.querySelector('em svg')]`), [[], true, true], '語音開著關畫面：不斷線；有人在用亮紅點');
    assert.deepEqual(await ev(`document.querySelector('.cr-pill').click();await tick(200);const r=document.querySelector('.cr-pill i').hidden;VBCupRoom.voice.on(false);__log.length=0;q('.k-x').click();await tick(80);const a=[...__log];await VBCupBoard.mine(null);return [r,a,!!document.querySelector('.cr-pill')]`), [true, ['close'], false], '沒有盃賽就沒有按鈕');
    for (const [why, re] of [['not-member', /同隊/], ['ended', /結束/], ['offline', /重試/], ['old-server', /還不能用/]]) assert.match(await ev(`S.ok=false;S.why='${why}';await VBCupBoard.open(7);await tick(80);const t=q('.cr-why').textContent,h=getComputedStyle(q('.cr')).display;q('.k-x').click();return h==='none'?t:'還看得到'`), re);
    assert.deepEqual(await ev(`await VBCupBoard.mine({id:7});await VBCupBoard.open(7);S.ok=false;S.why='ended';VBCupRoom._fire('gone');await tick(80);const o=[!!document.querySelector('.cr-pill'),q('.cr-why').textContent];q('.k-x').click();return o`), [false, '比賽結束了']);
    for (const [W, H, ph] of [[1440, 810, false], [844, 390, true]]) {   // 12-26 看得到但按不到過（pointer-events 被關掉）：用真的位置問瀏覽器按到誰
      await page(W, H, ph); await ev(`document.querySelector('#cup-room .k-x').click();return 1`); await until(`document.querySelector('.cr-pill')?.getBoundingClientRect().width>0`);
      assert.equal(await ev(`const p=document.querySelector('.cr-pill'),r=p.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p.contains(h)&&r.width>0?'按得到':'按到 '+(h?.className||h?.tagName)`), '按得到', `${W}×${H} 大廳的戰術板按鈕`);
    }
    ok('大廳按鈕、紅點、用不了的時候說原因');

    // 12-30 幾人制：4 對 4 四顆、2 對 2 兩顆，名稱照比賽的位置；回到 6 對 6 照舊
    for (const [N, tk, want] of [[4, [[750, 750], [250, 750], [250, 250], [750, 250]], ['後排右', '後排左', '前排左', '前排右']], [2, [[750, 600], [250, 600]], ['右邊', '左邊']]]) {
      await page(1440, 810, false); await ev(`S.tokens=${JSON.stringify(tk)};S.pos=Array(${N}).fill(null);VBCupRoom._fire('state');await tick(80);return 1`);
      assert.deepEqual(await ev(`return [...document.querySelectorAll('#cup-room .cr-p')].filter(b=>b.getBoundingClientRect().width>0).map(b=>b.querySelector('span').textContent)`), want, N + ' 人制的球員'); await shot('size' + N);
    }
    ok('2、4 人制的戰術板');

    // 2. 各種大小都不切到、不用捲（語音開著、有連不到的人＝最擠）
    const fails = [];
    for (const [W, H, m] of [[1920, 950], [1440, 810], [1366, 650], [1280, 620], [932, 430, 1], [844, 390, 1], [740, 360, 1], [667, 375, 1]]) { await page(W, H, m); await ev(`VBCupRoom.voice.on(true);VBCupRoom.pick(1);await tick();return 1`); const b = await cut(); if (b.length) fails.push([W, H, b.slice(0, 5)]); await shot(`s${W}`); }
    assert.deepEqual(fails, [], '有東西被切到'); ok('八種視窗大小：不切到、不用捲');
    assert.deepEqual(errs, [], '網頁沒有錯誤'); code = 0; console.log('PASS 盃賽戰術板');
  } catch (e) { console.error(e); } finally { kill(ch); web.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 還在寫 */ } process.exit(code); }
})();

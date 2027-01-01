'use strict';
// 12-24 盃賽彈性安排的畫面（js/cup.js、js/cup-flex.js、js/cup-rules.js）：真瀏覽器＋假資料，不連台北、不連資料庫
//   辦比賽三頁表單送出去的內容、預估時間、改天檢查；單淘汰／循環／分組的畫面；主辦面板（公告、時間、暫停、改判、退賽、取消要按兩次）；等候室倒數到下一場；沒貼 081 時不出現新設定
// 用法：node tests/verify-cup-flex-ui.cjs（SHOT=資料夾 拍照）。會開瀏覽器，本機要先拿 交接\重工作.lock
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
const links = (fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<link[^>]+rel="stylesheet"[^>]*>/g) || []).filter((x) => !/intro/.test(x)).join(''), imap = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<script type="importmap">.*?<\/script>/s)[0];
// 假的大廳＋假資料庫：CUPS 由下面的情境放進去，CALLS 記按了什麼
const PAGE = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">${links}${imap}</head><body><nav class="lobby-tabs"><button id="tab-team">球隊</button></nav><script>
window.CALLS=[];window.SENT=[];window.CUPS=[];window.ME={tester:true,sched:true};window.VBPartyBridge={send(m){SENT.push(m);return true;}};
window.__vbCupApi=async(op,id,arg)=>{if(!['list','get','me'].includes(op))CALLS.push([op,id,arg]);const c=CUPS.find(x=>x.id===id),now=new Date().toISOString();
if(op==='me')return ME;if(op==='list')return CUPS.map(({teams,bracket,...x})=>({...x,now}));if(op==='get')return structuredClone({...c,now});
if(op==='host'){const n={id:99,status:'open',ver:1,now,checkin_min:30,teams:[],hosts:[],n:0,nteams:0,host:'lead',signup_until:arg.starts_at,...arg};CUPS.push(n);return n;}
if(op==='plan')Object.assign(c,arg);if(op==='stop'){c.status='cancelled';c.why='主辦取消';}return {...c,now};};</script><script type="module" src="/js/cup.js"></script></body></html>`;
const web = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/t') { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end(PAGE); return; }
  if (u === '/gym.html') { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end('<!doctype html><title>game</title>'); return; }   // 進比賽：只看網址，不真的開遊戲
  const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${web.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-ui-'));
  const ch = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1440,810', 'about:blank'], { stdio: 'ignore' });
  if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=3`], { stdio: 'ignore' }); } catch (_) { /* 降不了優先權就算了 */ }
  let code = 1;
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), w = new WS(tg.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r));
    let id = 0; const wait = new Map(), errs = []; w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const size = (W, H, m) => cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: !!m });
    const shot = async (n) => { if (!SHOT) return; await sl(350); fs.writeFileSync(path.join(SHOT, n + '.txt'), (await ev(`const o=[],w=document.createTreeWalker(document.getElementById('cup-panel'),4);while(w.nextNode()){const t=w.currentNode.data.trim();if(t&&!w.currentNode.parentElement.closest('[data-raw]'))o.push(t)}for(const e of document.querySelectorAll('#cup-panel [placeholder],#cup-panel [title],#cup-panel [aria-label]'))for(const k of ['placeholder','title','aria-label'])if(e.getAttribute(k))o.push(e.getAttribute(k));return o`)).join('\n')); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    const bigShot = async (n) => { if (SHOT) fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    const page = async (phone) => { await size(phone ? 844 : 1440, phone ? 390 : 810, phone); await cdp('Page.navigate', { url: base + '/t' }); for (const t = Date.now(); !(await ev('return !!window.VBCup').catch(() => 0));) { assert(Date.now() - t < 15000, '頁面沒好'); await sl(100); }
      await ev(`${phone ? "document.documentElement.classList.add('m-touch');" : ''} window.R=await import('/js/cup-rules.js');
        window.q=(s)=>document.querySelector('#cup-panel '+s);window.tx=(s='')=>(s?q(s):document.querySelector('#cup-panel'))?.innerText.replace(/\\s+/g,' ')||'';
        window.op=(o,x='')=>q('[data-op="'+o+'"]'+x).click();window.tick=(ms=60)=>new Promise(r=>setTimeout(r,ms));window.setv=(n,v)=>{const i=q('[name="'+n+'"]');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));};
        window.mk=(o)=>{const n=o.teamsN||8,now=Date.now(),NM=['北投飛鷹','海風','山頂','晨曦','老街','雷霆','木棉花','白浪'],st=now+(o.inMin??-90)*6e4;
          const c={id:o.id||1,name:'週末友誼盃',starts_at:new Date(st).toISOString(),signup_until:new Date(st-3e5).toISOString(),checkin_min:30,score_to:25,best_of:3,min_lv:5,max_teams:n,min_humans:3,title:'友誼盃冠軍',fee:100,trophy:'cup',about:'',status:'open',ver:1,now:new Date().toISOString(),roster:8,mode:'team',team_fee:300,format:'ko',third:false,best_final:null,draw:'rand',courts:0,rest_min:10,wait_min:10,plan:{},notice:'',max_lv:null,locked:false,code:null,ended_at:null,n:n*6,nteams:n,hosts:[{name:'小宇',ok:true,lead:true}],host:'lead',me:{team:0,checked:true},cap:null,...o.c};
          c.squads=Array.from({length:n},(_,t)=>({t,name:NM[t]}));c.teams=Array.from({length:n},(_,t)=>({t,names:Array.from({length:6},(_,k)=>({name:'球員'+(t*10+k),checked:true,me:t===0&&k===0}))}));
          if(o.done!=null){c.bracket=R.drawBracket([...Array(n).keys()],[],()=>0,{order:true,format:c.format,third:c.third,bo:c.best_of});let e=st,k=0;
            while(k<o.done){const x=R.allMatches(c.bracket).find(({m})=>m.st==='wait'&&m.a>=0&&m.b>=0&&m.a!=null&&m.b!=null);if(!x)break;const aw=k%3!==1;Object.assign(x.m,{st:'done',w:aw?x.m.a:x.m.b,at:e,end:e+=12e5,sets:aw?[2,k%2]:[1,2],log:aw?[[25,20],[k%2?20:25,k%2?25:18]]:[[20,25],[25,23],[10,15]]});R.advance(c.bracket);k++;}
            for(let p=0;p<(o.play||0);p++){const x=R.allMatches(c.bracket).find(({m})=>m.st==='wait'&&m.a>=0&&m.b>=0);if(x)Object.assign(x.m,{st:'play',room:'R'+p,at:now-6e5});}
            if(o.hold)c.bracket.hold=o.hold;}
          CUPS.length=0;CUPS.push(c);return c;};window.openC=async()=>{VBCup.open(CUPS[0].id);await tick(150);};window.reply=(op,err)=>dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'run',op,cup:{id:CUPS[0].id},...(err?{err}:{ok:1})}}));return 1`); };
    await page();

    // 0. 信譽分數（supabase/091）：不夠的人報名鈕變灰、隊長選人變灰寫分數；沒貼 091 照舊；個人檔案看得到分數和被扣的那一場
    { const solo = (me, x = '') => ev(`ME=${JSON.stringify({ tester: false, sched: true, late: true, ...me })};CALLS=[];mk({inMin:600,teamsN:4,c:{mode:'solo',max_teams:4,min_lv:1,host:null,me:null${x}}});CUPS[0].squads=[];CUPS[0].teams=[{t:0,names:[{name:'別人'}]}];await openC();q('.ct[data-team="0"]').click();await tick(120);const b=q('.cup-ros .go');return [b.innerText,b.disabled,!!q('.cup-ros .jn')]`);
      const fresh = async (me, x) => { await page(); return solo(me, x); };
      assert.deepEqual(await fresh({}), ['加入這隊（100 金幣）', false, false], '沒貼 091：照舊能報名'); assert.deepEqual(await fresh({ need: 90, credit: 90 }), ['加入這隊（100 金幣）', false, false]);
      assert.deepEqual(await fresh({ need: 90, credit: 89 }, ',locked:true'), ['信譽 89，要 90 才能報名', true, false]); await shot('credit-low'); assert.deepEqual(await fresh({ need: 90, credit: null }), ['加入這隊（100 金幣）', false, false], '測試帳號不擋');
      const pk = (need, crs) => ev(`const old=__vbCupApi;window.__vbCupApi=async(o,i,a)=>o==='tpick'?{team:'我的球隊',slot:0,need:${need},members:${JSON.stringify(crs)}.map((cr,k)=>({u:'u'+k,name:'隊員'+k,lv:9,role:k?'member':'owner',cr,pick:k===3?1:null}))}:old(o,i,a);mk({inMin:600,c:{min_lv:1,me:null,cap:{name:'我的球隊',slot:0}}});await openC();op('tpick');await tick(150);return [...document.querySelectorAll('.pk')].map(x=>[x.innerText.replace(/\\s+/g,' ').trim(),x.disabled])`);
      await page(); const r = await pk(90, [100, 90, 89, 60, null]); await shot('credit-pick'); assert.deepEqual(r.map((x) => x[1]), [false, false, true, false, false], '89 分選不了；已經在名單裡的可以留著'); assert.match(r[2][0], /隊員2 信譽 89/);
      await page(); assert.deepEqual((await pk('undefined', [undefined, undefined])).map((x) => x[1]), [false, false], '沒貼 091 都能選');
      const prof = async (credit, self) => { await page(); return ev(`window.VBSettings={values:{nickname:${self ? "'小雨'" : "'別人'"}}};window.__vbProfileFake={online:0,data:{nickname:'小雨',appearance:'',exp:900,title:null,achievements:[],wins:3,losses:2${credit ? ',credit:' + JSON.stringify(credit) : ''}}};const M=await import('/js/public-profile.js');M.openPublicProfile('小雨');for(let i=0;i<60&&!document.querySelector('#profile-panel .pf-stats');i++)await tick(100);return (document.querySelector('#profile-panel .pf-info')||document.querySelector('#profile-panel')||document.body).innerText.replace(/\\s+/g,' ')`); };
      let t = await prof({ score: 60, need: 90, log: [{ d: -40, name: '聖誕節歡樂盃' }] }, true); assert.match(t, /信譽分數 60/); assert.match(t, /信譽 -40 ?聖誕節歡樂盃 ?沒報到/);
      if (SHOT) { await sl(600); fs.writeFileSync(path.join(SHOT, 'credit-profile.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
      t = await prof({ score: 60, need: 90 }, false); assert.match(t, /信譽分數 60/); assert.doesNotMatch(t, /沒報到/); assert.doesNotMatch(await prof(null, true), /信譽/, '沒貼 091 不顯示');
      await page(); for (let i = errs.length; i--;) if (/WebGL/i.test(errs[i])) errs.splice(i, 1); ok('信譽分數：不夠不能報名、選人變灰、個人檔案'); }

    // 1. 辦比賽表單
    await ev(`CUPS=[];VBCup.open();await tick();q('[data-go="host"]').click();await tick(150);return 1`);
    assert.deepEqual(await ev(`return [...document.querySelectorAll('[data-ft]')].map(x=>x.innerText)`), ['基本', '賽程', '報名']); await shot('form-base');
    await ev(`setv('cupname','彈性盃');setv('max_teams','8');q('[data-ft="plan"]').click();return 1`);
    assert.match(await ev(`return tx('.cx-est')`), /報滿 8 隊共 7 場 約 2 小時.*預計 .* 打完/); assert.deepEqual(await ev(`return [...document.querySelectorAll('.cx-daygrid label')].map(x=>x.innerText.trim())`), ['準決賽', '決賽']);
    await ev(`setv('format','gko');setv('rest_min','15');setv('courts','1');return 1`); assert.match(await ev(`return tx('.cx-est')`), /共 15 場.*分 2 組.*一天打不完可以分天/);
    assert.deepEqual(await ev(`return [...document.querySelectorAll('.cx-daygrid label')].map(x=>x.innerText.trim())`), ['分組賽第 2 輪', '分組賽第 3 輪', '準決賽', '決賽']);
    const D = new Date(Date.now() + 3 * 864e5); D.setHours(20, 0, 0, 0); const lt = `${D.getFullYear()}-${String(D.getMonth() + 1).padStart(2, '0')}-${String(D.getDate()).padStart(2, '0')}T20:00`;
    await ev(`setv('plan_ko','${lt}');setv('third','1');setv('best_final','5');return 1`); await shot('form-plan'); assert.match(await ev(`return tx('.cx-est')`), new RegExp(`共 16 場 預計 ${D.getMonth() + 1}/${D.getDate()} 2\\d:\\d\\d 打完`));
    await ev(`setv('format','rr');return 1`); assert.match(await ev(`return tx('.cx-est')`), /循環賽最多 6 隊/); await ev(`q('.cup-form [type=submit]').click();await tick();return 1`); assert.match(await ev(`return tx('.cup-msg')`), /循環賽最多 6 隊/); assert.equal(await ev(`return CALLS.length`), 0);
    await ev(`setv('format','gko');setv('plan_ko','${lt}');q('[data-ft="join"]').click();setv('code','ab12');setv('close_min','1440');return 1`); await shot('form-join');
    const md = () => ev(`return [q('[name=mode]').value,[...q('[name=mode]').options].map(o=>o.value).join(),!!q('[name=team_fee]'),!!q('[name=fee]')]`);
    assert.deepEqual(await md(), ['team', 'team,solo', true, false], '12-31 使用者「個人報名也可以好了」：主辦選，新辦的先選球隊賽'); await ev(`setv('mode','solo');await tick();return 1`); assert.deepEqual(await md(), ['solo', 'team,solo', false, true], '換個人賽：報名費欄跟著換'); await ev(`setv('mode','team');await tick();return 1`); assert.deepEqual(await md(), ['team', 'team,solo', true, false], '換回來'); assert.equal(await ev(`return q('[name=plan_ko]').value`), lt, '填過的都在'); assert.equal(await ev(`return q('[name=code]').value`), 'ab12');
    await ev(`q('.cup-form [type=submit]').click();await tick(120);return 1`);
    const [op, , p] = (await ev('return CALLS'))[0]; assert.equal(op, 'host'); assert.deepEqual([p.format, p.third, p.best_final, p.rest_min, p.courts, p.code, p.close_min, p.mode, p.draw, p.plan.ko], ['gko', true, 5, 15, 1, 'AB12', 1440, 'team', 'rand', D.toISOString()]);
    ok('辦比賽：三頁表單、預估時間、改天、送出去的內容');

    // 2. 單淘汰：分天打、暫停、主辦面板
    await ev(`CALLS.length=SENT.length=0;const d=new Date(Date.now()+864e5);d.setHours(20,0,0,0);mk({done:4,c:{status:'playing',third:true,notice:'決賽改到明天晚上，大家記得回來',plan:{k0:d.toISOString()}}});await openC();q('[data-side="games"]').click();return 1`);
    assert.match(await ev(`return tx('.cg-list')`), /^準決賽 .*開打.*季軍戰.*決賽 \d+\/\d+ 20:00 起.*\d+\/\d+ 20:00 開打.*已打完/); assert.match(await ev(`return tx('.cup-notice')`), /決賽改到明天/); await shot('ko');
    await ev(`q('[data-game="1:0"]').click();await tick();return 1`); assert.match(await ev(`return tx('.cx-run')`), /準決賽 第 1 場.*現在開打.*判 .* 獲勝/); await shot('game');
    await ev(`op('now');await tick();return 1`); assert.equal(await ev('return SENT.filter(x=>x.k==="cup-run").length'), 0, '按一次不做'); assert.match(await ev(`return tx('[data-op="now"]')`), /再按一次/);
    await ev(`op('now');await tick();return 1`); assert.deepEqual(await ev('return SENT.filter(x=>x.k==="cup-run")'), [{ k: 'cup-run', id: 1, op: 'now', r: 1, i: 0 }]); await ev(`reply('now','賽程暫停中，先按繼續');await tick();return 1`); assert.match(await ev(`return tx('.cup-msg')`), /先按繼續/);
    await ev(`q('[data-side="games"]').click();q('[data-side="run"]').click();await tick();setv('hold_why','設備');setv('notice','等一下');return 1`); await shot('run');
    await ev(`dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'wait',cup:{id:1}}}));q('[name=rest_min]').value='20';op('plansave');await tick(150);reply('sync');await tick();return 1`);
    const pl = (await ev('return CALLS')).find((x) => x[0] === 'plan')[2]; assert.equal(pl.rest_min, 20); assert.deepEqual(Object.keys(pl.plan), ['k0']); assert.equal(await ev(`return q('[name=notice]').value`), '等一下', '存時間時打到一半的公告還在');
    await ev(`SENT.length=0;op('hold');await tick();reply('hold');await tick(80);return 1`); assert.deepEqual(await ev('return SENT[0]'), { k: 'cup-run', id: 1, op: 'hold', min: 0, why: '設備' }); assert.match(await ev(`return tx('.cup-msg')`), /暫停了/);
    await ev(`CUPS[0].bracket.hold={until:0,why:'設備',at:Date.now()};CUPS[0].ver++;await openC();q('[data-side="run"]').click();return 1`); assert.match(await ev(`return tx('.cup-state')+tx('.cx-hold')`), /賽程暫停・設備.*賽程暫停・設備/); assert.ok(await ev(`return !!q('[data-op="resume"]')`));
    await ev(`op('stop');await tick();return 1`); assert.ok(!(await ev('return CALLS')).some((x) => x[0] === 'stop')); await ev(`op('stop');await tick(120);return 1`); assert.ok((await ev('return CALLS')).some((x) => x[0] === 'stop'));
    ok('單淘汰：分天、暫停、公告、現在開打、取消要按兩次');

    // 3. 循環賽、分組賽
    await ev(`mk({teamsN:5,done:6,play:1,c:{status:'playing',format:'rr',me:{team:2,checked:true}}});await openC();return 1`); assert.equal(await ev(`return document.querySelectorAll('.cx-tb tbody tr').length`), 5); await shot('rr'); await ev(`q('[data-side="games"]').click();return 1`); assert.match(await ev(`return tx('.cg-list')`), /^循環賽 第 4 輪.*比賽中.*已打完/);
    await ev(`q('.cx-tb tr[data-team="1"]').click();await tick();return 1`); assert.match(await ev(`return tx('.cup-ros')`), /海風.*這隊退賽/);
    await ev(`SENT.length=0;op('tout');await tick();op('tout');await tick();reply('out');return 1`); assert.deepEqual(await ev('return SENT[0]'), { k: 'cup-run', id: 1, op: 'out', t: 1 });
    await ev(`mk({done:12,play:2,inMin:-200,c:{status:'playing',format:'gko',third:true}});await openC();return 1`); assert.match(await ev(`return tx('.cup-br')`), /準決賽.*決賽.*季軍戰/); await shot('gko'); await ev(`q('[data-main="pre"]').click();return 1`); assert.equal(await ev(`return document.querySelectorAll('.cx-tb tr.up').length`), 4); await shot('gko-table');
    await ev(`mk({inMin:600,c:{format:'gko',mode:'solo',locked:true,code:null,host:null,me:null,max_teams:8}});ME={tester:false,sched:true};await openC();return 1`); assert.match(await ev(`return tx()`), /8 隊分 2 組.*要邀請碼|要邀請碼.*8 隊分 2 組/); await shot('gko-open');
    ok('循環賽、分組賽：積分表、場次、退賽、抽籤前說明');

    // 4. 個人加入要邀請碼（帶出去）、抽籤前移人
    await page(); await ev(`mk({inMin:600,c:{mode:'solo',locked:true,me:null}});CUPS[0].teams=[{t:0,names:[{name:'甲'},{name:'乙'}]}];CUPS[0].squads=[];await openC();q('[data-team="0"].ct').click();await tick();setv('code','zz99');return 1`); await shot('roster');
    await ev(`op('join');await tick(120);return 1`); assert.deepEqual((await ev('return CALLS')).pop(), ['join', 1, { t: 0, code: 'zz99' }]);
    await ev(`setv('put_who','乙');setv('put_to','3');op('put');await tick(120);return 1`); assert.deepEqual((await ev('return CALLS')).pop(), ['put', 1, { name: '乙', t: 3 }]); await ev(`setv('put_who','甲');op('putout');await tick();op('putout');await tick(120);return 1`); assert.deepEqual((await ev('return CALLS')).pop(), ['put', 1, { name: '甲', t: null }]);
    ok('邀請碼、移人、請出去');

    // 5. 等候室：休息中倒數到自己下一場；暫停寫暫停
    await ev(`mk({done:4,inMin:-45,c:{status:'playing',rest_min:10,me:{team:0,checked:true}}});await openC();op('wait');await tick();return 1`); assert.match(await ev(`return tx('.wr-clock')`), /距離你的下一場 0\d:\d\d/); assert.match(await ev(`return tx('.wr-mid')`), /準決賽/); await shot('wait');
    await ev(`CUPS[0].bracket.hold={until:0,why:'',at:Date.now()};CUPS[0].ver++;op('leave-wait');await openC();op('wait');return 1`); assert.match(await ev(`return tx('.wr-clock')`), /賽程暫停 暫停中/);
    await ev(`op('leave-wait');dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'soon',cup:{id:1,name:'週末友誼盃'},at:Date.now()+18e5,round:'準決賽 第 1 場'}}));return 1`); assert.match(await ev(`return document.getElementById('cup-onair').innerText.replace(/\\s+/g,' ')`), /快開打了.*準決賽 第 1 場.*開打/);
    ok('等候室倒數到下一場、暫停、快開打橫幅');
    // 12-26 判定的時候不在比賽裡的人：回大廳跳一次（同一場不再跳），直播橫幅不會蓋掉；比賽頁說過的不跳
    const OV = (room) => `dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'over',cup:{id:1,name:'週末友誼盃'},room:'${room}',round:'準決賽 第 1 場',why:'主辦判定B 隊獲勝'}}));`, bar = () => ev(`return document.getElementById('cup-onair')?.innerText.replace(/\\s+/g,' ')||''`);
    await ev(`localStorage.removeItem('vb.cup.over');${OV('OVER1')}return 1`); assert.match(await bar(), /比賽結束.*週末友誼盃.*準決賽 第 1 場.*主辦判定B 隊獲勝/); assert(await ev(`const r=document.querySelector('#cup-onair .oa-go').getBoundingClientRect();return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('#cup-onair')`), '盃賽頁開著也看得到、按得到'); await shot('over'); await ev(`document.getElementById('cup-panel').close();await tick();return 1`); assert.match(await bar(), /比賽結束/, '關掉盃賽頁還在');
    await ev(`dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'onair',cup:{id:1,name:'週末友誼盃'},room:'AIR9',a:0,b:1}}));return 1`); assert.match(await bar(), /比賽結束/);
    await ev(`document.querySelector('#cup-onair .oa-x').click();${OV('OVER1')}return 1`); assert.equal(await bar(), ''); await ev(`localStorage.setItem('vb.cup.over','OVER2');${OV('OVER2')}return 1`); assert.equal(await bar(), ''); ok('回大廳才知道那場結束：跳一次就好');

    // 5b. 12-28 隊長幫隊員報名：隊員大廳跳一次通知，按了到那場盃賽；換掉、取消就收掉；說過的不再跳；隊長自己不跳、會請台北轉告
    const SG = `window.GETS=0;const o=window.__vbCupApi;window.__vbCupApi=async(...a)=>{if(a[0]==='get')GETS++;return o(...a)};localStorage.setItem('vb.account.owner','u1');`, fresh = `await VBCup.load(true);await tick();`;
    const sgn = (x = '') => `mk({inMin:300,c:{me:{team:0,checked:false},host:null,cap:null${x}}});`;
    for (const phone of [false, true]) { await page(phone); await ev(`localStorage.clear();${SG}${sgn()}${fresh}return 1`); await sl(300);
      assert.match(await bar(), /^盃賽報名 週末友誼盃 北投飛鷹 幫你報名了 .*開打，沒報到由替補或電腦代打，扣信譽分數 查看 ✕$/); assert(await ev(`const r=document.getElementById('cup-onair').getBoundingClientRect(),g=document.querySelector('#cup-onair .oa-go').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&g.width>40&&!!document.elementFromPoint(g.x+g.width/2,g.y+g.height/2)?.closest('.oa-go')`), '放得下、按得到'); await bigShot(phone ? 'signed-phone' : 'signed'); }
    await page(); await ev(`localStorage.clear();${SG}${sgn()}${fresh}return 1`); assert.match(await bar(), /幫你報名了/); await ev(`${fresh}${fresh}return 1`); assert.equal(await ev('return GETS'), 1, '只讀那場一次');
    await ev(`dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'onair',cup:{id:9,name:'別場'},room:'AIR8',a:0,b:1}}));return 1`); assert.match(await bar(), /幫你報名了/, '直播不蓋掉');
    await ev(`localStorage.removeItem('vb.cup.over');${OV('OVER7')}return 1`); assert.match(await bar(), /比賽結束/); await page(); await ev(`${SG}${sgn()}${fresh}return 1`); await sl(200); assert.match(await bar(), /幫你報名了/, '沒按就被蓋掉、離開：下次再說');
    await ev(`dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'soon',cup:{id:1,name:'週末友誼盃'},at:Date.now()+18e5,round:'決賽'}}));document.querySelector('#cup-onair .oa-x').click();const d=document.createElement('dialog');d.id='other';document.body.append(d);d.showModal();${fresh}return 1`); await sl(200); assert.equal(await bar(), '', '有面板開著先不說'); await ev(`document.getElementById('other').close();return 1`); await sl(700); assert.match(await bar(), /幫你報名了/, '關掉面板就說');
    await ev(`CUPS[0].me=null;dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'team',cup:{id:1}}}));return 1`); await sl(2300); assert.equal(await bar(), '', '被換掉：收掉');
    await ev(`CUPS[0].me={team:0,checked:false};dispatchEvent(new CustomEvent('vb-cup',{detail:{e:'team',cup:{id:1}}}));return 1`); await sl(2300); assert.match(await bar(), /幫你報名了/, '又報進去：再說一次');
    await ev(`document.querySelector('#cup-onair .oa-go').click();await tick(200);return 1`); assert.equal(await bar(), ''); assert.equal(await ev(`return document.getElementById('cup-panel').open&&q('.cup-back').hidden===false&&/週末友誼盃/.test(tx())`), true, '到那一場');
    await page(); await ev(`${SG}${sgn()}${fresh}return 1`); await sl(200); assert.equal(await bar(), '', '重新整理不再跳'); assert.equal(await ev('return GETS'), 0);
    await ev(`localStorage.setItem('vb.account.owner','u2');${fresh}return 1`); await sl(200); assert.match(await bar(), /幫你報名了/, '換一個帳號另外算');
    for (const [x, why] of [[`,me:{team:0,checked:true}`, '報到過'], [`,status:'cancelled'`, '取消'], [`,mode:'solo'`, '個人賽'], [`,starts_at:new Date(Date.now()+2e5).toISOString()`, '報到截止']]) { await page(); await ev(`localStorage.clear();${SG}${sgn(x)}${fresh}return 1`); await sl(150); assert.equal(await bar(), '', why); }
    await page(); await ev(`localStorage.clear();${SG}${sgn()}localStorage.setItem('vb.cups',JSON.stringify({at:Date.now(),skew:0,list:CUPS.map(({teams,bracket,...x})=>x)}));CUPS[0].me=null;await VBCup.load();await tick(200);return 1`); assert.equal(await bar(), '', '存著的舊清單：先確認還在名單上才說');
    for (const ct of [true, false]) { await page(); await ev(`localStorage.clear();${SG}window.SENT=[];window.VBPartyBridge={ct:${ct},send:m=>{SENT.push(m);return true}};${sgn(`,me:null,cap:{name:'北投飛鷹',slot:null}`)}const b=window.__vbCupApi;window.__vbCupApi=async(op,id,a)=>{if(op==='tpick')return{team:'北投飛鷹',slot:null,need:0,members:[{u:'u1',name:'我',lv:50,role:'owner',pick:null,other:false}]};if(op==='team'){CUPS[0].me={team:0,checked:false};CUPS[0].cap.slot=0;CUPS[0].ver++;return structuredClone({...CUPS[0],now:new Date().toISOString()})}return b(op,id,a)};await openC();op('tpick');await tick(150);q('[data-pk]').click();op('tsave');await tick(200);return 1`);
      assert.equal(await bar(), '', '隊長自己不跳'); assert.deepEqual(await ev('return SENT.filter(m=>m.k==="cup-team")'), ct ? [{ k: 'cup-team', id: 1 }] : [], '舊的台北不送'); }
    ok('隊長幫隊員報名：隊員跳一次、換掉收掉、隊長不跳');

    // 6. 打完再辦一場；沒貼 081：不出現新設定
    await ev(`mk({teamsN:4,done:9,c:{status:'done',format:'rr',rest_min:15}});await openC();return 1`); assert.match(await ev(`return tx('.cup-state')`), /奪冠/); await ev(`op('copy');await tick();return 1`); assert.deepEqual(await ev(`return [q('[name=cupname]').value,q('[name=format]').value,q('[name=rest_min]').value]`), ['週末友誼盃', 'rr', '15']);
    await page(); await ev(`ME={tester:true};mk({done:4,c:{status:'playing',format:undefined,rest_min:undefined,plan:undefined}});await openC();return 1`); assert.equal(await ev(`return !!q('[data-side="run"]')`), false); await ev(`q('.cup-back').click();q('[data-go="host"]').click();await tick(120);return 1`); assert.equal(await ev(`return !!q('[name=format]')`), false); assert.equal(await ev(`return document.querySelectorAll('[data-ft]').length`), 2);
    await ev(`setv('cupname','舊');q('.cup-form [type=submit]').click();await tick(120);return 1`); assert.equal('format' in (await ev('return CALLS')).pop()[2], false);
    ok('再辦一場、資料庫還沒更新時照舊');

    // 7. 手機橫放：表單每一頁都一個畫面放得下、沒有左右超出
    // 12-30 幾人制（supabase/097；使用者「盃賽是不是要可以選2vs2 4vs4 6vs6」）：資料庫和台北都換好才出現；換了幾人制，每隊人數、至少報到跟著換；打好的字不掉
    { await page(); const go = `CUPS.length=0;CALLS.length=0;VBCup.open();await tick();q('[data-go="host"]').click();await tick(150);`, opt = (n) => `[...q('[name=${n}]').options].map(o=>+o.value)`;
      assert.equal(await ev(`ME={tester:true,sched:true,size:true};${go}return !!q('[name=size]')`), false, '台北還沒換：不出現'); await ev(`q('.cup-back').click();return 1`);
      await ev(`VBPartyBridge.cz=true;ME={tester:true,sched:true,size:true};${go}return 1`); assert.deepEqual(await ev(`return [+q('[name=size]').value,${opt('roster')},${opt('min_humans')},+q('[name=roster]').value,+q('[name=min_humans]').value]`), [6, [6, 7, 8], [1, 2, 3, 4, 5, 6], 8, 3]);
      await ev(`setv('cupname','元旦盃');setv('code','zz99');setv('size','4');await tick(150);return 1`); assert.deepEqual(await ev(`return [q('[name=cupname]').value+q('[name=code]').value,+q('[name=size]').value,${opt('roster')},${opt('min_humans')},+q('[name=roster]').value,+q('[name=min_humans]').value]`), ['元旦盃zz99', 4, [4, 5, 6], [1, 2, 3, 4], 6, 2]);
      await ev(`q('[data-ft="join"]').click();setv('roster','5');setv('size','2');await tick(150);return 1`); assert.deepEqual(await ev(`return [${opt('roster')},${opt('min_humans')},+q('[name=roster]').value]`), [[2, 3, 4], [1, 2], 3], '替補幾位照舊'); await ev(`setv('size','4');await tick(150);setv('min_humans','3');setv('mode','solo');await tick(150);return 1`);
      assert.deepEqual(await ev(`return [+q('[name=roster]').value,+q('[name=min_humans]').value,q('[name=code]').value]`), [5, 3, 'zz99'], '換報名方式：填過的都在'); await ev(`setv('fee','0');setv('max_teams','16');return 1`);
      await ev(`q('.cup-form [type=submit]').click();await tick(150);return 1`); const p = (await ev('return CALLS')).pop()[2]; assert.deepEqual([p.size, p.roster, p.min_humans, 'sizeWas' in p, p.mode, p.fee, 'team_fee' in p, p.max_teams], [4, 5, 3, false, 'solo', 0, false, 16]);
      // 4 對 4 個人賽、16 隊：點一隊加入；第 5 個人是替補、滿 5 個不能進；已經有隊的寫換到這隊
      for (const ph of [false, true]) { await page(ph); const who = (me) => ev(`VBPartyBridge.cz=true;ME={tester:false,sched:true,size:true};mk({teamsN:16,inMin:600,c:{size:4,roster:5,max_teams:16,mode:'solo',fee:0,min_lv:1,host:null,me:${me}}});CUPS[0].squads=[];CUPS[0].teams=[3,4,5].map((n,t)=>({t,names:Array.from({length:n},(_,k)=>({name:'球員'+t+k}))}));await openC();const r=[document.querySelectorAll('#cup-panel button.ct').length];for(const t of [0,1,2,15]){q('.ct[data-team="'+t+'"]').click();await tick(80);const b=q('.cup-ros .go');r.push(b.innerText+(b.disabled?'×':''));if(t<15){q('[data-ros]').click();await tick(80);}}return r`);
        assert.deepEqual(await who('null'), [16, '加入這隊', '加入這隊・替補', '這隊滿了×', '加入這隊']); await bigShot('solo-join' + (ph ? '-phone' : '')); await ev(`q('[data-ros]').click();await tick(80);return 1`); await bigShot('solo-teams' + (ph ? '-phone' : ''));
        await page(ph); assert.deepEqual(await who('{team:9,checked:false}'), [16, '換到這隊', '換到這隊・替補', '這隊滿了×', '換到這隊']); }
      await page();
      await ev(`ME={tester:true,sched:true,size:true};mk({teamsN:4,inMin:600,c:{size:4,roster:5,max_teams:4,mode:'solo',me:null,host:null}});CUPS[0].squads=[];CUPS[0].teams=[0,1,2,3].map(t=>({t,names:[0,1,2,3,4].map(k=>({name:'球員'+t+k,checked:true}))}));VBCup.open();await tick(150);return 1`); assert.match(await ev(`return tx()`), /4 對 4/, '清單寫幾對幾'); await shot('size-list'); await bigShot('size-list');
      await ev(`await openC();return 1`); assert.match(await ev(`return tx()`), /4 對 4/); await bigShot('size-cup'); await ev(`q('[data-side="teams"]')?.click();await tick();q('[data-ros]')?.click();await tick();return 1`); await bigShot('size-roster');
      assert.equal(await ev(`return document.querySelectorAll('#cup-panel .cup-ros .rm').length?[...document.querySelectorAll('#cup-panel .cup-ros .rm')][0].querySelectorAll('li').length:5`), 5);
      for (const ph of [false, true]) { await page(ph); await ev(`VBPartyBridge.cz=true;ME={tester:true,sched:true,size:true};${go}setv('size','4');await tick(150);return 1`); await bigShot(ph ? 'size-form-phone' : 'size-form'); const m = await ev(`const b=q('.cup-in');return b.scrollWidth-b.clientWidth`); assert.ok(m <= 1, '表單沒有超出去'); await ev(`q('[data-ft="join"]').click();return 1`); await bigShot(ph ? 'size-join-phone' : 'size-join'); }
      // 12-30 取消的盃賽不佔大卡片（使用者「先把這個刪掉」）：沒人報名過的不列，有人報名過的留在右邊；都沒有＝空白狀態
      for (const ph of [false, true]) { await page(ph); const none = (tester, n, extra = '') => ev(`ME={tester:${tester},sched:true};mk({teamsN:8,inMin:600,c:{status:'cancelled',n:${n},nteams:${n},me:null,host:null}});CUPS[0].teams=[];CUPS[0].squads=[];${extra}VBCup.open();await tick(150);return [!!q('button.cph'),q('.cph-name')?.textContent,document.querySelectorAll('#cup-panel .cl').length,!!q('.cpl-none')]`);
        assert.deepEqual(await none(false, 0), [false, '目前沒有比賽', 0, true], '沒人報名過就取消：不列'); await bigShot('none' + (ph ? '-phone' : '')); await page(ph) /* 是不是主辦，一個網頁只問一次：換身分要重開 */; assert.deepEqual(await none(true, 0), [false, '目前沒有比賽', 0, false]); await bigShot('none-host' + (ph ? '-phone' : ''));
        await page(ph); assert.deepEqual(await none(false, 3), [false, '目前沒有比賽', 1, false], '有人報名過：留在右邊，不放大'); await bigShot('none-old' + (ph ? '-phone' : ''));
        assert.deepEqual(await none(false, 0, `CUPS.push({...CUPS[0],id:2,name:'打完的',status:'done'});`), [true, '打完的', 0, false], '打完的照舊放大'); }
      // 12-31 前 4 名獎品（supabase/099；使用者「獎品是球衣」「前4名有」）：貼好才出現、辦好那場才送、編輯改了才送、大卡片和規則看得到
      for (const ph of [false, true]) { await page(ph); assert.equal(await ev(`ME={tester:true,sched:true,size:true};${go}return !!q('[name=gift]')`), false, '沒貼 099：不出現'); await page(ph);
        await ev(`VBPartyBridge.cz=true;ME={tester:true,sched:true,size:true,gift:true};${go}setv('cupname','元旦盃');setv('gift','tee2027');await tick(150);return 1`); await bigShot('gift-form' + (ph ? '-phone' : '')); const m = await ev(`const b=q('.cup-in'),B=b.getBoundingClientRect();return [b.scrollWidth-b.clientWidth,[...b.querySelectorAll('button,input,select,textarea')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&(r.bottom>B.bottom+1||r.right>B.right+1);}).length]`); assert.ok(m[0] <= 1 && m[1] === 0, `獎品那格擠出去 ${m}`);
        await ev(`q('.cup-form [type=submit]').click();await tick(200);return 1`); const C = (await ev('return CALLS')).filter((x) => ['host', 'gift'].includes(x[0])); assert.equal(C[0][0], 'host'); assert.ok(!('gift' in C[0][2])); assert.deepEqual([C[1]?.[0], C[1]?.[2]], ['gift', 'tee2027'], JSON.stringify(C));
        await page(ph); await ev(`ME={tester:true,sched:true,size:true,gift:true};mk({teamsN:16,inMin:600,c:{size:4,roster:5,max_teams:16,mode:'team',gift:'tee2027',me:null,host:null,name:'元旦四打四',title:'元旦四打四冠軍'}});CUPS[0].squads=[];CUPS[0].teams=[];VBCup.open();await tick(400);return 1`); assert.match(await ev('return tx()'), /前 4 名：2027 球衣/); assert.equal(await ev(`const h=q('.cph'),g=q('.cph-gift').getBoundingClientRect(),H=h.getBoundingClientRect();return h.scrollHeight<=h.clientHeight+1&&g.width>0&&g.right<=H.right&&q('.cph-gift img').naturalWidth>0`), true, '大卡片放得下、圖有出來'); await bigShot('gift-list' + (ph ? '-phone' : '')); }
      // 12-31 第 1～4 名獎金（supabase/100；使用者「整隊平分」）＋沒報到的說明（「在比賽上面寫說明」「扣信譽 -10」）：只有測試帳號有格子、改了才送、大卡片和規則看得到、手機電腦都放得下
      const fit = (sel) => ev(`const e=q('${sel}'),B=q('.cup-in').getBoundingClientRect(),r=e?.getBoundingClientRect();return !!r&&r.width>0&&r.height>0&&r.right<=B.right+1&&r.bottom<=B.bottom+1&&e.scrollWidth<=e.clientWidth+1`);
      for (const ph of [false, true]) { const nm = ph ? '-phone' : ''; await page(ph); await ev(`VBPartyBridge.cz=true;ME={tester:true,sched:true,size:true,gift:true};${go}return 1`); assert.equal(await ev(`return !!q('[name=cash1]')`), false, '還沒貼 100：沒有獎金格'); await page(ph);
        await ev(`VBPartyBridge.cz=true;ME={tester:true,sched:true,size:true,gift:true,prize:true,need:90,noshow:10};${go}setv('cupname','元旦盃');setv('gift','tee2027');setv('size','4');await tick(150);return 1`); await ev(`[5000,3000,2000,1000].forEach((v,i)=>setv('cash'+(i+1),v));setv('mode','solo');await tick(150);return 1`);
        assert.deepEqual(await ev(`return [1,2,3,4].map(k=>+q('[name=cash'+k+']').value)`), [5000, 3000, 2000, 1000], '重畫後填過的都在'); await bigShot('cash-form' + nm); assert.ok(await fit('.cup-cash'), '獎金那排放得下'); { const m = await ev(`const b=q('.cup-in'),B=b.getBoundingClientRect();return [b.scrollWidth-b.clientWidth,[...b.querySelectorAll('button,input,select,textarea')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&(r.bottom>B.bottom+1||r.right>B.right+1);}).length]`); assert.ok(m[0] <= 1 && m[1] === 0, `有格子擠出去 ${m}`); }
        await ev(`CALLS.length=0;q('.cup-form [type=submit]').click();await tick(250);return 1`); const C = (await ev('return CALLS')).filter((x) => ['host', 'gift', 'prize'].includes(x[0])); assert.deepEqual(C.map((x) => x[0]), ['host', 'gift', 'prize']); assert.ok(!('cash1' in C[0][2])); assert.deepEqual(C[2][2], [5000, 3000, 2000, 1000]);
        await page(ph); await ev(`ME={tester:true,sched:true,size:true,gift:true,prize:true,need:90,noshow:10};mk({teamsN:0,inMin:600,c:{size:4,roster:5,max_teams:16,mode:'solo',prize:[1,2,3,4],me:null,host:'lead',name:'元旦4vs4'}});CUPS[0].teams=[];VBCup.open();await tick(300);return 1`); await ev(`await openC();q('[data-op="edit"]').click();await tick(300);return 1`);   // 已經辦好的在「編輯」補填
        assert.deepEqual(await ev(`return [1,2,3,4].map(k=>+q('[name=cash'+k+']').value)`), [1, 2, 3, 4], '編輯：帶出原本的'); await bigShot('cash-edit' + nm); await ev(`setv('cash1',5000);CALLS.length=0;q('.cup-form [type=submit]').click();await tick(250);return 1`); assert.deepEqual((await ev('return CALLS')).filter((x) => x[0] === 'prize').map((x) => x[2]), [[5000, 2, 3, 4]]);
        const mk2 = (x, me = '') => ev(`ME={tester:false,sched:true,size:true,gift:true,prize:false,need:90,noshow:10,credit:100${me}};mk({teamsN:16,inMin:600,c:{size:4,roster:5,max_teams:16,mode:'team',gift:'tee2027',prize:[5000,3000,2000,1000],me:null,host:null,name:'元旦4vs4',title:'元旦盃冠軍',...${x}}});CUPS[0].squads=[];CUPS[0].teams=[];VBCup.open();await tick(400);return 1`);
        await page(ph); await mk2('{}'); assert.match(await ev('return tx()'), /第 1 名 5000・第 2 名 3000・第 3、4 名各 1500（有進場的人平分）/, '沒打季軍戰：並列'); assert.equal(await ev(`const h=q('.cph'),H=h.getBoundingClientRect(),g=q('.cph-cash').getBoundingClientRect(),y=q('.cph-gift').getBoundingClientRect();return h.scrollHeight<=h.clientHeight+1&&g.right<=H.right&&y.bottom<=H.bottom&&g.bottom<=y.top+9`), true, '大卡片放得下'); { const w = await ev(`const e=q('.cph-cash'),r=document.createRange();r.selectNodeContents(e);const H=q('.cph').getBoundingClientRect(),R=r.getBoundingClientRect();return [(R.right-H.left)/H.width,getComputedStyle(e).maxWidth,getComputedStyle(e).whiteSpace]`); assert.ok(w[0] < .72, '獎金的字不蓋到獎盃 ' + w); } await bigShot('cash-list' + nm);
        await ev(`await openC();await tick(200);return 1`); assert.match(await ev(`return tx('.cup-ns')`), /^每隊至少 \d 人報到，不夠直接棄權；沒報到的位子由替補或最弱電腦代打，本人扣信譽 10 分$/); assert.ok(await fit('.cup-ns'), '說明看得到'); await bigShot('noshow' + nm); if (ph) await ev(`q('[data-side="rules"]').click();await tick(100);return 1`); assert.match(await ev('return tx()'), /（有進場的人平分）/); await bigShot('cash-rules' + nm);
        await page(ph); await mk2('{third:true,roster:4}', ',noshow:undefined'); await ev(`await openC();return 1`); assert.match(await ev(`return tx('.cup-ns')`), /沒報到的位子由最弱電腦代打，本人扣信譽分數$/, '還沒貼 100：不寫幾分；沒有替補不寫替補'); if (!ph) assert.match(await ev('return tx()'), /第 3 名 2000・第 4 名 1000（有進場的人平分）/); }
      // 12-31 開 16 隊、每輪隔一小時，結果只來 8 隊：沒有複賽那輪，主辦把準決賽改 18:00、決賽改 19:00 要存得進去（以前留著複賽 18:00，資料庫當成時間重複）
      await page(); await ev(`ME={tester:true,sched:true,size:true};const h=(n)=>new Date(Math.floor((Date.now()+36e5*n)/6e4)*6e4).toISOString();mk({teamsN:8,inMin:-3,done:0,c:{status:'playing',mode:'solo',size:4,roster:5,max_teams:16,host:'lead',plan:{k2:h(1),k1:h(2),k0:h(3)}}});window.H=[1,2,3].map(h);CALLS.length=0;await openC();q('[data-side="run"]').click();await tick();return 1`);
      assert.deepEqual(await ev(`return [...document.querySelectorAll('.cup-side [name^=plan_]')].map(x=>x.name)`), ['plan_k1', 'plan_k0']); await bigShot('small-plan');
      await ev(`const L=(x)=>{const d=new Date(x),p=(n)=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());};setv('plan_k1',L(H[0]));setv('plan_k0',L(H[1]));op('plansave');await tick(150);return 1`);
      assert.deepEqual(await ev(`const c=CALLS.find(x=>x[0]==='plan');return [Object.keys(c[2].plan).sort().join(),c[2].plan.k1===H[0],c[2].plan.k0===H[1]]`), ['k0,k1', true, true], '用不到的那一輪不送');
      ok('幾人制：換好才出現，每隊人數和至少報到跟著換，清單和名單照人數'); if (process.env.ONLY === 'size') { assert.deepEqual(errs, []); code = 0; return; } }
    await page(true); await ev(`CUPS=[];VBCup.open();await tick();q('[data-go="host"]').click();await tick(150);return 1`);
    for (const k of ['base', 'plan', 'join']) { await ev(`q('[data-ft="${k}"]').click();return 1`); await shot('phone-form-' + k); const m = await ev(`const b=q('.cup-in');return [b.scrollHeight-b.clientHeight,b.scrollWidth-b.clientWidth]`); assert.ok(m[1] <= 1, `${k} 左右超出 ${m}`); if (m[0] > 2) console.log(`  手機 ${k} 要往下捲 ${m[0]}px`); }
    await ev(`mk({done:12,play:2,inMin:-200,c:{status:'playing',format:'gko',third:true}});await openC();return 1`); await shot('phone-gko'); await ev(`q('[data-side="run"]').click();return 1`); await shot('phone-run'); assert.ok((await ev(`const b=q('.cup-in');return b.scrollWidth-b.clientWidth`)) <= 1);
    ok('手機橫放');

    // 8. 12-25 使用者「不想要會捲動到頁面」：一場的頁面每種情況都一個畫面，放不下的清單用翻頁
    for (const phone of [true, false]) {
      await page(phone);
      for (const [nm, o, go] of [['報名', '{inMin:600,teamsN:16,c:{me:null}}'], ['名單', '{inMin:600,c:{me:null}}', '.ct'], ['賽程', '{done:4,play:1,c:{status:"playing",third:true}}'], ['場次', '{teamsN:16,done:4,play:1,c:{status:"playing"}}', '[data-side="games"]'], ['主辦', '{done:4,c:{status:"playing",format:"gko"}}', '[data-side="run"]'], ['積分表', '{teamsN:16,done:4,c:{status:"playing",format:"gko"}}'], ['打完', '{done:9,c:{status:"done"}}']]) {
        const m = await ev(`mk(${o});await openC();${go ? `q('${go}').click();await tick();` : ''}const b=q('.cup-in'),B=b.getBoundingClientRect();return [b.scrollHeight-b.clientHeight,getComputedStyle(b).overflowY,[...b.querySelectorAll('button,input,select,.cup-svg')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&(r.bottom>B.bottom+1||r.right>B.right+1);}).length]`);
        assert.ok(m[0] <= 1 && m[1] === 'hidden' && m[2] === 0, `${phone ? '手機' : '電腦'} ${nm} 一個畫面放不下：${m}`);
      }
    }
    // 12-25「電腦版的盃賽也不想要太多捲動」：辦比賽三頁、選手等候室、觀眾席也一個畫面，按鈕都看得到
    for (const phone of [true, false]) {
      await page(phone); const fit = async (nm) => { const m = await ev(`const b=q('.cup-in'),B=b.getBoundingClientRect();return [b.scrollHeight-b.clientHeight,[...b.querySelectorAll('button,input,select,textarea,.wr-team li')].filter(x=>{const r=x.getBoundingClientRect();return r.width&&(r.bottom>B.bottom+1||r.right>B.right+1);}).length]`); await shot(`fit-${phone ? 'p' : 'd'}-${nm}`); assert.deepEqual([Math.max(0, m[0] - 1), m[1]], [0, 0], `${phone ? '手機' : '電腦'} ${nm} 一個畫面放不下：${m}`); };
      await ev(`CUPS=[];VBCup.open();await tick();q('[data-go="host"]').click();await tick(150);return 1`); await fit('form1');
      await ev(`setv('max_teams','16');q('[data-ft="plan"]').click();setv('format','gko');return 1`); await fit('form2'); await ev(`q('[data-ft="join"]').click();return 1`); await fit('form3');
      await ev(`mk({done:4,inMin:-45,c:{status:'playing',rest_min:10,notice:'決賽改到明天晚上',me:{team:0,checked:true}}});await openC();op('wait');await tick();return 1`); await fit('wait'); await ev(`op('leave-wait');return 1`);
      await ev(`mk({teamsN:16,done:0,play:8,c:{status:'playing',me:null}});await openC();op('watch');await tick();return 1`); await fit('watch'); await ev(`op('leave-wait');return 1`);
    }
    await page(true); await ev(`mk({teamsN:16,done:4,c:{status:'playing',format:'gko'}});await openC();q('[data-side="games"]').click();await tick();return 1`);
    const p1 = await ev(`return tx('.cg-list')`); await ev(`q('.cup-pg button:last-child').click();return 1`); assert.notEqual(await ev(`return tx('.cg-list')`), p1, '翻頁換下一批'); await ev(`CUPS[0].ver++;q('[data-side="games"]').click();await tick();return 1`); assert.match(await ev(`return tx('.cup-pg')`), /2／/, '重畫停在原本那一頁');
    ok('一場的頁面不用捲，時間表可以翻頁');
    // 9. 12-25 使用者「看不懂這頁」：時間表一輪一排（輪名在左、場次在右），沒有問號、寫得出這隊從哪來，字不會被切
    for (const phone of [true, false]) {
      await page(phone);
      for (const [nm, o, want] of [['4', '{inMin:600,teamsN:4,c:{me:null,max_teams:4}}', /^準決賽 第 1 場 .*開打 抽籤後決定 第 2 場 .*決賽 .*準決賽贏的兩隊$/], ['8', '{inMin:600,teamsN:8,c:{me:null,third:true}}', /^預賽 .*準決賽 .*預賽第 1、2 場贏的隊/], ['16', '{teamsN:16,done:5,play:1,c:{status:"playing"}}', /贏家/], ['play', '{teamsN:8,done:3,play:1,c:{status:"playing",third:true}}', /對 預賽第 4 場贏家/], ['rr', '{teamsN:5,done:3,play:1,c:{status:"playing",format:"rr"}}', /^循環賽 第/], ['gko', '{teamsN:8,done:4,c:{status:"playing",format:"gko"}}', /^分組賽 第 2 輪 第 1 組/]]) {
        await ev(`mk(${o});await openC();q('[data-side="games"]').click();await tick();return 1`); await shot(`t${phone ? 'p' : 'd'}-${nm}`);
        const m = await ev(`const R=[...document.querySelectorAll('.cg-r')].filter(x=>!x.hidden);return [tx('.cg-list'),R.filter(r=>{const h=r.querySelector('h5').getBoundingClientRect(),d=r.lastElementChild.getBoundingClientRect();return h.right>d.left+1||h.bottom<d.top;}).length,[...document.querySelectorAll('.cg-r:not([hidden]) :is(.unk,h5,.cg-t)')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.innerText)]`);
        assert.match(m[0], want, nm); assert.doesNotMatch(m[0], /？/, '沒有問號'); assert.equal(m[1], 0, '輪名跟那一輪在同一排'); assert.deepEqual(m[2], [], `${phone ? '手機' : '電腦'} ${nm} 字被切`);
      }
    }
    ok('時間表一輪一排、看得懂誰從哪來');
    // 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：報到不夠、比賽房等不到人，主辦有鈕可以按；別人看到「等主辦決定」
    const ASK = `const c=mk({teamsN:4,inMin:4,c:{mode:'solo',third:true,...X}});c.squads=[];for(const t of c.teams){t.names=t.names.slice(0,t.t%3?1:4);if(t.t===2)t.names[0].checked=false;}`;
    for (const phone of [0, 1]) {
      await page(phone); await ev(`ME={tester:false,sched:true,late:true};const X={};${ASK}await openC();await tick(200);return 1`); await shot((phone ? 'phone-' : '') + 'ask');
      assert.deepEqual(await ev(`return [...document.querySelectorAll('#cup-panel .cup-bar [data-op]')].map(x=>x.dataset.op).filter(x=>/draw|delay/.test(x))`), ['draw1', 'draw0', 'delay']); assert.match(await ev(`return tx('.cup-state')`), /B 隊、C 隊報到不到 3 人・由你決定/);
      await ev(`op('draw1');await tick();return 1`); assert.equal(await ev(`return SENT.filter(m=>m.k==='cup-run').length`), 0, '要按兩次'); await ev(`op('draw1');await tick();reply('draw');await tick(150);return 1`); assert.deepEqual(await ev(`const m=SENT.filter(m=>m.k==='cup-run').pop();return [m.op,m.t]`), ['draw', 1]);
      await ev(`op('delay');await tick(150);return 1`); assert.notEqual((await ev('return CALLS')).pop()?.[0], 'delay', '延長也要按兩次'); assert.match(await ev(`return tx('.cup-bar [data-op="delay"]')`), /再按一次/); await ev(`op('delay');await tick(150);return 1`); assert.deepEqual((await ev('return CALLS')).pop(), ['delay', 1, 10]);
      await ev(`CUPS[0].me={team:0,checked:true};CUPS[0].ver++;VBCup.open(1);await tick(150);op('wait');await tick(200);return 1`); await shot((phone ? 'phone-' : '') + 'ask-wait');
      await ev(`await tick(1300);return 1`);   // 每秒跳一次的倒數不能蓋掉「等待中」
      assert.match(await ev(`return tx('.wr-clock')`), /報到人數不夠 等待中 等主辦決定/); assert.equal(await ev(`return document.querySelectorAll('#cup-panel .wr-ask [data-op]').length`), 3);
      assert.ok(await ev(`const b=q('.cup-in');return b.scrollHeight<=b.clientHeight+1`), '等候室不用捲');
      await page(phone); await ev(`ME={tester:false,sched:true,late:true};const X={host:null,me:{team:2,checked:false}};${ASK}await openC();await tick(200);return 1`);
      assert.deepEqual(await ev(`return [...document.querySelectorAll('#cup-panel .cup-bar [data-op]')].map(x=>x.dataset.op).filter(x=>/draw|delay|checkin/.test(x))`), ['checkin'], '選手還能報到，不能替主辦決定'); assert.match(await ev(`return tx('.cup-state')`), /你還沒報到/);
      await page(phone); await ev(`const c=mk({teamsN:4,inMin:-15,done:0,play:2,c:{status:'playing',third:true,me:null}});c.bracket.rounds[0][0].ask=2;await VBCup.load(true);dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'ask',cup:{id:1},r:0,i:0}}));await tick(500);return 1`); await shot((phone ? 'phone-' : '') + 'ask-room');
      assert.deepEqual(await ev(`return [...document.querySelectorAll('#cup-panel .cup-side .cx-btns [data-op]')].map(x=>x.textContent)`), ['直接開打', '再等一次', '判 北投飛鷹 獲勝', '判 晨曦 獲勝']); assert.equal(await ev(`return tx('.cx-gone')`), '晨曦還沒有人進場', '寫出是哪一隊沒來'); assert.match(await ev(`return document.getElementById('tab-cup').getAttribute('aria-label')`), /等你決定/);
      await ev(`op('watch');await tick(200);dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'ask',cup:{id:1},r:0,i:0}}));await tick(200);return 1`); assert.equal(await ev(`return q('.wr-ask').textContent`), '有一場等你決定', '看過又進觀眾席：留一顆鈕'); await ev(`op('ask-go');await tick(300);return 1`); assert.equal(await ev(`return tx('.cx-gone')`), '晨曦還沒有人進場');
      await ev(`op('watch');await tick(200);dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'ask',cup:{id:1},r:0,i:0,n:9}}));await tick(500);return 1`); assert.equal(await ev(`return tx('.cx-gone')`), '晨曦還沒有人進場', '在觀眾席收到新的一次：直接打開那一場'); await ev(`op('start');await tick();op('start');await tick();return 1`); assert.deepEqual(await ev(`const m=SENT.filter(m=>m.k==='cup-run').pop();return [m.op,m.r,m.i]`), ['start', 0, 0]);
      // 主辦自己也是選手、在選手等候室：收到就打開那一場
      await page(phone); await ev(`const c=mk({teamsN:4,inMin:-15,done:1,play:1,c:{status:'playing',third:true}});c.bracket.rounds[0][1].ask=1;await VBCup.load(true);await openC();await tick(200);op('wait');await tick(300);return 1`); assert.match(await ev(`return tx('.wr-tag')`), /選手等候室/);
      await ev(`dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'ask',cup:{id:1},r:0,i:1,n:5}}));await tick(600);return 1`); assert.match(await ev(`return tx('.cx-gone')`), /還沒有人進場/, '選手等候室收到通知：打開那一場'); await shot((phone ? 'phone-' : '') + 'ask-from-wait');
    }
    ok('時間到有人沒到：主辦決定的按鈕（報到不夠、等候室、比賽房）');
    // 12-26 使用者「要」：同時打兩場以上，觀眾自己選看哪一場；只有一場照舊自動帶進去
    { const LIVE = (i, room, e = 'live') => `dispatchEvent(new CustomEvent('vb-cup',{detail:{k:'cup',e:'${e}',cup:{id:1,name:'週末友誼盃'},room:'${room}',r:0,i:${i},round:'準決賽 第 ${i + 1} 場',teams:[${i ? '1,2' : '0,3'}],a:${i ? 1 : 0},b:${i ? 2 : 3}}}));`;
      const seat = async (phone) => { await page(phone); await ev(`ME={tester:false,sched:true};mk({teamsN:4,inMin:-0.2,done:0,play:0,c:{status:'drawn',me:null,host:null}});await VBCup.load(true);await openC();op('watch');await tick(150);return 1`); };
      const start = (rooms) => `CUPS[0].status='playing';CUPS[0].ver++;${rooms.map(([i, room]) => `Object.assign(CUPS[0].bracket.rounds[0][${i}],{st:'play',room:'${room}',at:Date.now()});`).join('')}`;
      const went = async () => { for (const t = Date.now(); Date.now() - t < 7000; await sl(150)) { const u = await ev('return location.pathname+location.search').catch(() => ''); if (u.startsWith('/gym.html')) return new URLSearchParams(u.split('?')[1]); } return null; };
      const games = () => ev(`return [...document.querySelectorAll('#cup-panel [data-go-watch]')].map(x=>[x.dataset.goWatch,x.innerText.replace(/\\s+/g,' ')])`);
      for (const phone of [0, 1]) {
        await seat(phone); await ev(`${LIVE(0, 'AAA1')}await tick(700);${start([[0, 'AAA1'], [1, 'BBB2']])}${LIVE(1, 'BBB2')}return 1`); await sl(5200);
        assert.equal(await ev('return location.pathname'), '/t', '兩場一起開打：不自動帶進去'); assert.deepEqual(await games(), [['AAA1', '準決賽 第 1 場 北投飛鷹 對 晨曦・進觀眾席'], ['BBB2', '準決賽 第 2 場 海風 對 山頂・進觀眾席']]); assert.match(await ev(`return tx('.wr-clock')`), /比賽進行中 直播中 點一場進觀眾席/); await shot((phone ? 'phone-' : '') + 'two-live');
        await ev(`setTimeout(()=>q('[data-go-watch="BBB2"]').click(),50);return 1`); const g = await went(); assert.equal(g?.get('room'), 'BBB2', '點哪一場就進哪一場'); assert.equal(g.get('watch'), '1');
      }
      await seat(0); await ev(`${start([[0, 'AAA1']])}${LIVE(0, 'AAA1')}return 1`); assert.equal((await went())?.get('room'), 'AAA1', '只有一場：照舊自動帶進去');
      // 前一場剛打完、這頁還沒讀到：不能當成兩場
      await seat(0); await ev(`${start([[0, 'AAA1']])}op('leave-wait');await VBCup.open(1);await tick(150);op('watch');await tick(150);Object.assign(CUPS[0].bracket.rounds[0][0],{st:'done',w:0,sets:[2,0]});Object.assign(CUPS[0].bracket.rounds[0][1],{st:'play',room:'BBB2'});CUPS[0].ver++;${LIVE(1, 'BBB2')}return 1`); assert.equal((await went())?.get('room'), 'BBB2', '前一場打完了：帶進新的那場');
      // 讀不到資料庫：照台北說的列出來，照樣能選
      await seat(0); await ev(`const old=__vbCupApi;window.__vbCupApi=async(o,...a)=>{if(o==='get')throw new Error('連不上');return old(o,...a)};${LIVE(0, 'AAA1')}${LIVE(1, 'BBB2')}return 1`); await sl(5000); assert.deepEqual((await games()).map((x) => x[0]), ['AAA1', 'BBB2'], '讀不到也列得出來');
      // 大廳橫幅：一場照舊「觀賽」，兩場合成一條「選一場看」
      for (const phone of [0, 1]) {
        await page(phone); await ev(`ME={tester:false,sched:true};mk({teamsN:4,inMin:-1,done:0,play:2,c:{status:'playing',me:null,host:null}});await VBCup.load(true);${LIVE(0, 'AIR0', 'onair')}return 1`); const air = () => ev(`return [...document.querySelectorAll('#cup-onair')].map(x=>x.innerText.replace(/\\s+/g,' '))`);
        assert.match((await air())[0], /準決賽 第 1 場.*觀賽/); await ev(`${LIVE(1, 'AIR1', 'onair')}return 1`); const two = await air(); assert.equal(two.length, 1); assert.match(two[0], /週末友誼盃.*2 場同時開打.*選一場看/); if (SHOT) fs.writeFileSync(path.join(SHOT, `air-${phone}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        await ev(`document.querySelector('#cup-onair .oa-go').click();await tick(400);return 1`); assert.match(await ev(`return tx('.wr-tag')`), /觀眾席/); assert.deepEqual((await games()).map((x) => x[0]), ['R0', 'R1'], '到觀眾席自己選');
      }
      ok('同時打兩場：觀眾自己選；一場照舊帶進去'); }
    // 10. 12-25 使用者「這個是怎樣 被壓縮成這樣」（D 隊名單第二排名字被切掉一半）：每一頁、每一種視窗高度，沒有任何字或按鈕被切到；整隊 8 個人一頁看完
    const CUT = `const B=q('.cup-in'),bad=[];for(const e of B.querySelectorAll('li,button,input,select,textarea,h3,h4,h5,p,tr,svg,.cup-state,.ct :is(b,small),.cg-t,.rh b')){const r=e.getBoundingClientRect();if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')continue;
      for(let a=e.parentElement;a&&a!==B.parentElement;a=a.parentElement){const o=getComputedStyle(a).overflowY;if(o==='auto'||o==='scroll')break;if(o==='visible')continue;const A=a.getBoundingClientRect();if(r.bottom>A.bottom+1.5||r.top<A.top-1.5){bad.push((e.innerText||e.name||e.className||e.tagName).toString().slice(0,14).replace(/\\n/g,' ')+' '+Math.round(r.bottom-A.bottom));break;}}}
      return {bad:[...new Set(bad)].slice(0,6),roll:[...B.querySelectorAll('[data-pg].tall')].map(x=>x.dataset.pg),li:[...document.querySelectorAll('.cup-ros .rm li')].filter(x=>!x.hidden).length,full:!!q('.cup-body.full'),h:Math.round(B.clientHeight)}`;
    const NAMES = ['系統管理員', '對面都低端殘障', '湯77', '黃世昌最狗啦啦', '小雨打球喔', '後排中間的人', '替補一號選手', '替補二號選手'];
    const sizes = [[1920, 940], [1440, 810], [1366, 620], [1280, 560], [1100, 480], [844, 390, 1], [667, 360, 1]], fails = [];
    for (const [W, H, ph] of sizes) {
      await page(ph); await size(W, H, ph);
      const look = async (nm, js, one) => { await ev(js + ';await tick(120);return 1'); const m = await ev(CUT); await shot(`cut-${W}x${H}-${nm}`); if (process.env.MEASURE) console.log(`  ${W}x${H} ${nm} ${JSON.stringify(m)}`); if (m.bad.length) fails.push(`${W}x${H} ${nm} 被切到：${m.bad.join('、')}`); if (one && m.li !== 8) fails.push(`${W}x${H} ${nm} 一頁只看到 ${m.li} 人`); if (m.roll.length && H >= 560) fails.push(`${W}x${H} ${nm} 要捲：${m.roll}`); };
      for (const [k, who, c] of [[1, '主辦', "host:'lead'"], [4, '主辦', "host:'lead'"], [8, '主辦', "host:'lead'"], [4, '選手', 'host:null'], [8, '選手', 'host:null'], [8, '路人', 'host:null,me:null']])
        await look(`${k}人${who}`, `ME={tester:${who === '主辦'},sched:true};mk({inMin:600,teamsN:4,c:{mode:'solo',max_teams:4,${c}}});CUPS[0].squads=[];CUPS[0].teams=[0,1,2,3].map(t=>({t,names:${JSON.stringify(NAMES)}.slice(0,${k}).map((name,i)=>({name:t?name+t:name,checked:i%2===0,me:!t&&!i&&!!CUPS[0].me}))}));await openC();q('[data-ros]')?.click();await tick();q('.ct[data-team="0"]').click()`, 1);
      await look('打到一半的隊', `ME={tester:true,sched:true};mk({done:4,play:1,c:{status:'playing'}});await openC();q('.cg-list,.ct');q('[data-side="teams"]').click();await tick();q('.ct').click()`);
      await look('四隊', `q('[data-ros]')?.click()`); await look('時間表', `mk({teamsN:16,done:5,play:2,c:{status:'playing'}});await openC();q('[data-side="games"]').click()`); await look('一場', `q('[data-game]').click()`); await look('主辦面板', `q('[data-side="games"]').click();await tick();q('[data-side="run"]').click()`);
      await look('規則', `mk({inMin:600,c:{about:'${'比賽當天請提早十五分鐘進來，遲到就由電腦代打。'.repeat(4)}'}});await openC();q('[data-side="rules"]').click()`); await look('積分表', `mk({teamsN:16,done:6,c:{status:'playing',format:'gko'}});await openC()`); await look('循環賽', `mk({teamsN:6,done:6,c:{status:'playing',format:'rr'}});await openC()`);
      await look('等候室', `mk({done:4,inMin:-45,c:{status:'playing',notice:'決賽改到明天晚上'}});for(const x of CUPS[0].teams)x.names=${JSON.stringify(NAMES)}.map((name,i)=>({name:name+x.t,checked:true,me:!x.t&&!i}));await openC();op('wait')`); await ev(`op('leave-wait');return 1`);
      await look('觀眾席', `mk({teamsN:16,play:8,done:0,c:{status:'playing',me:null}});await openC();op('watch')`); await ev(`op('leave-wait');return 1`);
      await look('等主辦', `ME={tester:false,sched:true,late:true};{const X={};${ASK}}await openC()`); await look('等主辦等候室', `op('wait')`); await ev(`op('leave-wait');return 1`);
      await look('等主辦比賽房', `const c=mk({teamsN:4,inMin:-15,done:0,play:2,c:{status:'playing',third:true}});c.bracket.rounds[0][0].ask=2;await openC();q('[data-side="games"]').click();await tick();q('[data-game]').click()`);
      await look('清單', `mk({inMin:600});for(let i=2;i<9;i++)CUPS.push({...CUPS[0],id:i,name:'第'+i+'盃'});q('.cup-back').click();VBCup.open()`);
    }
    assert.deepEqual(fails, [], '有字或按鈕被切到'); ok('七種視窗大小：沒有切到的名字，整隊 8 人一頁看完');
    assert.deepEqual(errs, [], '網頁沒有錯誤'); code = 0; console.log('PASS 盃賽彈性安排畫面');
  } catch (e) { console.error(e); } finally { kill(ch); web.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 還在寫 */ } process.exit(code); }
})();

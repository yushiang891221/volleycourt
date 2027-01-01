'use strict';
// 2027-01-01 使用者「免費給一次改的機會」（js/account-flow.js offerRename、supabase/102）：真瀏覽器＋假資料，不連台北、不連資料庫
//   個人檔案和設定看得到「改名字（剩 1 次）」、要再確認一次、存失敗不扣、改完大廳名字跟著換、用掉就不見；沒貼 102、比賽頁看不到
// 用法：node tests/verify-rename-ui.cjs（SHOT=資料夾 拍照）。會開瀏覽器，本機要先拿 交接\重工作.lock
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
// 帳號服務用真的程式，只把連資料庫的那一層換成假的
const AUTH = fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8').replace(/export async function getAccountService\(\) \{/, '$&\n  return window.SVC ||= createAccountService(window.DB);');
const PAGE = `<!doctype html><html lang="zh-Hant" class="lb2"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><script src="/js/mobile-gate.js" data-fit="820" data-fit-h="360"></script><script src="/js/lobby-pick.js"></script>${links}${imap}<base href="/"><script>VBLobbyPick.tail()</script></head><body><script>
const P=new URLSearchParams(location.search),U='11111111-1111-4111-8111-111111111111';window.NAME=P.has('long')?'球場邊邊的大明星':'小明';window.LEFT=1;window.CALLS=[];window.SENT=[];window.TOAST=[];window.FAIL=null;
localStorage.clear();sessionStorage.clear();localStorage.setItem('vb.settings',JSON.stringify({nickname:NAME}));localStorage.setItem('vb.mp.name',NAME);localStorage.setItem('vb.account.owner',U);localStorage.setItem('po.lang',P.get('lang')||'zh');
sessionStorage.setItem('vb.account.synced',JSON.stringify({uid:U,at:Date.now(),profile:{id:U,nickname:NAME,appearance:'r1000000000000'}}));
if(!P.has('gym'))window.VBPartyBridge={send(m){SENT.push(m);return true;},notify(t){TOAST.push(t);}};
const user={id:U,email:'a@test.test',identities:[{provider:'google'}]};
window.DB={auth:{getSession:async()=>({data:{session:{access_token:'x',user}}})},from:()=>({upsert:async()=>({}),select(){return this;},eq(){return this;},single:async()=>({data:{id:U,nickname:NAME,appearance:null}}),maybeSingle:async()=>({data:null})}),
rpc:async(n,a={})=>{if(n==='rename_me'){CALLS.push(a.p_name||'');if(P.has('old'))return{error:{code:'PGRST202',message:'no function'}};if(FAIL&&a.p_name){const e=FAIL;FAIL=null;return{error:e};}if(a.p_name&&a.p_name!==NAME){if(!LEFT)return{error:{code:'P0001',message:'locked nickname'}};NAME=a.p_name;LEFT=0;}return{data:{nickname:NAME,left:LEFT}};}
if(n==='public_profile')return{data:a.p_nickname===NAME?{nickname:NAME,appearance:'',exp:3200,title:P.has('long')?'cannon5':null,achievements:P.has('long')?['cannon5']:[],wins:3,losses:1}:null};return{data:null,error:{code:'X',message:'none'}};}};
</script><script src="/js/i18n.js"></script><script src="/js/settings.js"></script><script type="module" src="/js/lobby-kit.js"></script></body></html>`;
const web = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/t') { r.writeHead(200, { 'content-type': MIME['.html'] }); r.end(PAGE); return; }
  if (u === '/js/auth.js') { r.writeHead(200, { 'content-type': MIME['.js'] }); r.end(AUTH); return; }
  const f = path.join(root, path.normalize(u)); if (!f.startsWith(root)) { r.writeHead(404); r.end(); return; }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };
const sl = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (t) => console.log('過：' + t);
(async () => {
  if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
  await new Promise((r) => web.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${web.address().port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rename-ui-'));
  const ch = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1440,810', 'about:blank'], { stdio: 'ignore' });
  if (process.platform === 'win32') try { execFileSync('powershell', ['-NoProfile', '-Command', `$p=Get-Process -Id ${ch.pid};$p.PriorityClass='BelowNormal';$p.ProcessorAffinity=3`], { stdio: 'ignore' }); } catch (_) { /* 降不了優先權就算了 */ }
  let code = 1;
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (const t = Date.now(); !fs.existsSync(pf) || !fs.readFileSync(pf, 'utf8').includes('\n');) { assert(Date.now() - t < 20000, '瀏覽器沒開'); await sl(100); }
    const port = fs.readFileSync(pf, 'utf8').split('\n')[0], tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), w = new WS(tg.webSocketDebuggerUrl); await new Promise((r) => w.on('open', r));
    let id = 0; const wait = new Map(), errs = []; w.on('message', (b) => { const m = JSON.parse(b); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const cdp = (method, params = {}) => new Promise((r, j) => { const n = ++id; wait.set(n, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))); w.send(JSON.stringify({ id: n, method, params })); });
    const ev = async (js) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const size = (W, H, m) => cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: !!m, ...(m ? { screenOrientation: { type: 'landscapePrimary', angle: 90 } } : {}) });
    const shot = async (n) => { if (!SHOT) return; await sl(300); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
    await cdp('Runtime.enable'); await cdp('Page.enable');
    const page = async (qs = '', phone = false) => {
      await size(...(typeof phone === 'number' ? [phone, 375] : phone ? [844, 390] : [1440, 810]), phone); await cdp('Emulation.setTouchEmulationEnabled', { enabled: !!phone, maxTouchPoints: phone ? 5 : 1 }); await cdp('Page.navigate', { url: base + '/t?pwa=skip&' + qs }); for (const t = Date.now(); !(await ev('return !!window.VBSettings').catch(() => 0));) { assert(Date.now() - t < 15000, '頁面沒開'); await sl(100); }
      await ev(`window.$$=(s)=>[...document.querySelectorAll(s)];window.tick=(ms=60)=>new Promise(r=>setTimeout(r,ms));window.until=async(f)=>{for(let i=0;i<100;i++){if(f())return true;await tick(50);}return false;};
        window.A=await import('/js/account-flow.js');await A.accountGate();window.box=()=>document.querySelector('.acct-box');window.say=()=>box()?.innerText.replace(/\\s+/g,' ');window.type=(v)=>{box().querySelector('input').value=v;box().querySelector('form').requestSubmit();};
        window.prof=async()=>{const m=await import('/js/public-profile.js');m.openPublicProfile(VBSettings.values.nickname);return until(()=>document.querySelector('.pf-nick'));};`);
    };
    for (const phone of [false, true]) {
      const d = phone ? '手機' : '電腦'; await page('', phone);
      assert(await ev('return prof()'), '個人檔案沒開'); assert(await ev("return until(()=>document.querySelector('.k-ex [data-rename]'))"), '個人檔案沒有改名字'); assert.equal(await ev("return $$('.k-ex [data-rename]').at(-1).textContent"), phone ? '改名字' : '改名字（剩 1 次）'); await shot(d + '1_個人檔案');
      await ev("$$('dialog[open]').forEach(x=>x.close());VBSettings.open();$$('.vb-settings [data-tab]').at(-1).click();"); assert(await ev("return until(()=>document.querySelector('.settings-account [data-rename]'))"), '設定沒有改名字'); await shot(d + '2_設定');
      assert.deepEqual(await ev('return CALLS'), [''], '同一頁只問一次還剩幾次');
      await ev("document.querySelector('.settings-account [data-rename] button').click()"); assert.equal(await ev("return $$('dialog[open]').length"), 0, '大視窗要先關，不然蓋住'); await shot(d + '3_改名字');
      await ev("type('小明')"); assert.match(await ev('return say()'), /跟現在的名字一樣/); await ev("type('小 明')"); assert.match(await ev('return say()'), /只能用文字和數字/); await ev("type('一')"); assert.match(await ev('return say()'), /2～8/);
      await ev("type('大明')"); assert.match(await ev('return say()'), /大明.*改了就不能再改.*確定改名/); assert.deepEqual(await ev('return CALLS'), [''], '還沒確認不送'); await shot(d + '4_再確認');
      await ev("box().querySelector('.acct-skip').click()"); assert.match(await ev('return say()'), /只能改這一次/, '上一步'); await ev("box().querySelector('.acct-skip').click()"); assert.deepEqual(await ev('return [!!box(),VBSettings.isOpen]'), [false, true], '取消：回到設定'); assert.equal(await ev('return NAME'), '小明');
      // 撞名、盃賽中、斷線：留在這一頁、機會還在
      await ev("VBSettings.close();await prof();await until(()=>$$('.k-ex [data-rename]').length);$$('.k-ex [data-rename]')[0].click()");
      for (const [e, re] of [["{code:'23505'}", /已有人使用/], ["{code:'P0001',message:'cup nickname'}", /盃賽打完/], ["{message:'fetch'}", /網路/]]) { await ev(`FAIL=${e};type('大明');await tick();box().querySelector('form').requestSubmit();await tick(150);`); assert.match(await ev('return say()'), re); assert.equal(await ev('return VBSettings.values.nickname'), '小明'); }
      await ev("type('大明');await tick();const f=box().querySelector('form');f.requestSubmit();f.requestSubmit();await until(()=>!box());await until(()=>document.querySelector('.pf-nick'));"); assert.equal(await ev("return document.querySelector('.pf-nick')?.textContent"), '大明', '改完回到個人檔案，已經是新名字'); await ev("$$('dialog[open]').forEach(x=>x.close())"); assert.deepEqual(await ev('return [NAME,VBSettings.values.nickname,localStorage.getItem("vb.mp.name"),A.currentProfile().nickname,JSON.parse(sessionStorage.getItem("vb.account.synced")).profile.nickname]'), ['大明', '大明', '大明', '大明', '大明']);
      assert.deepEqual(await ev('return [SENT.at(-1).k,TOAST.at(-1),$$("[data-rename]").length]'), ['party-sync', '名字改好了', 0], '隊友跟著換、用掉就不見');
      await ev("const n=CALLS.length;await prof();await tick(300);window.N=CALLS.length-n"); assert.deepEqual(await ev("return [document.querySelector('.pf-nick').textContent,N,$$('.k-ex [data-rename]').length]"), ['大明', 0, 0]); console.log(`過：${d}`);
    }
    for (const [qs, why] of [['old', '沒貼 102'], ['gym', '比賽頁']]) { await page(qs); await ev('await prof();await tick(400);'); assert.equal(await ev("return $$('.k-ex [data-rename]').length"), 0, why + '看不到'); }
    // 小手機＋最長的名字（8 個全形字）＋稱號：名字和按鈕在同一排、不超出去
    for (const lang of ['zh', 'en', 'ja']) { await page('long&lang=' + lang, 667); await ev('await prof();await until(()=>$$(".k-ex [data-rename]").length);await tick(300)'); await shot('小手機_' + lang);
      const r = await ev(`const t=document.querySelector('#profile-panel .k-h').getBoundingClientRect(),b=document.querySelector('.k-ex [data-rename]').getBoundingClientRect(),h=document.querySelector('#profile-panel .k-nav').lastElementChild.getBoundingClientRect(),a=document.querySelector('.pf-id'),R=[...a.children].map(x=>x.getBoundingClientRect()),o=a.getBoundingClientRect();const X=document.querySelector('#profile-panel .k-x').getBoundingClientRect(),H=document.querySelector('#profile-panel .k-h h2').getBoundingClientRect();return {x:X.width>20&&X.right<=innerWidth-4,ttl:Math.round(H.width),mid:R.map(x=>Math.round(x.top+x.height/2)),out:Math.round(Math.max(...R.map(x=>x.right))-o.right),w:R.map(x=>Math.round(x.width)),box:Math.round(o.width),vw:innerWidth,btn:b.left>=h.right-2&&b.right<=document.querySelector('#profile-panel .k-x').getBoundingClientRect().left+2&&b.height>20&&b.height<50&&b.bottom<=t.bottom+4&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===document.querySelector('.k-ex [data-rename]'),h:Math.round(h.right),bx:[Math.round(b.left),Math.round(b.right)],by:Math.round(b.height)}`); console.log(lang, JSON.stringify(r)); assert.equal(r.vw, 667, '假頁面要照手機寬度'); assert.ok(r.out <= 0 && Math.max(...r.mid) - Math.min(...r.mid) < 8, `${lang} 名字那一排擠到換行`); assert.ok(r.x, `${lang} 關閉鍵被擠出畫面`); assert.ok(r.btn, `${lang} 改名字的按鈕擠到標題或跑出去`);
      await ev('$$(".k-ex [data-rename]")[0].click();await tick(200);type("排球少年阿凱好強");await tick(300)'); await shot('小手機_確認_' + lang); }
    assert.deepEqual(errs, [], '畫面有錯誤'); code = 0; console.log('PASS 改名字：看得到、要確認、失敗不扣、改完全部換、用掉不見、沒貼和比賽頁看不到');
    w.close();
  } catch (e) { console.error(e); }
  kill(ch); web.close(); await sl(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* 還沒放開 */ } process.exit(code);
})();

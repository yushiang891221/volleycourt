'use strict';
// 12-30 使用者「重作我的選位面板」「自訂房間按開始遊戲的地方新增一個按鈕叫隨機分隊 按下去就隨機分」
//   一、規則（js/room-settings.js）：人數差最多 1、再按一定不一樣、分完才準備補少的那隊、有人走會補平、開始後先坐好 10 秒內能換、積分賽和盃賽沒有
//   二、畫面（js/room-flow-ui.js、css/room-flow.css）：2 對 2～6 對 6 × 自訂（橫）／積分賽（直）× 手機、平板、電腦 × 中英日：不出畫面、不相疊、字不被切、手機按得到
//   三、按得到：倒數重畫中按下去也算、換空位、別人的格子按不動、對手怎麼選看不到
//   用法：node tests/verify-room-pick.cjs   （SHOT=資料夾 拍照；PART=rule 只跑規則，不開瀏覽器）
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), SHOT = process.env.SHOT || '', rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const log = (m) => console.log('  過 ' + m), sl = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 一、規則 ----------
function rules() {
  let now = 1e6; const W = { VB_MAINT: null }, c = { window: W, Date: class extends Date { static now() { return now; } }, setTimeout: (f) => (W.boot = f, 1), clearTimeout() {}, setInterval: (f) => (W.tick = f, 1), clearInterval() {}, JSON, Object, Array, Math, Number, Set, Map };
  vm.runInNewContext(rd('js/room-settings.js'), c);
  const mk = (n = 6, o = {}) => { const R = W.createRoomSettings({ id: 'h', creator: true, count: n, mainCourt: () => 'c1', send: (d) => { R.last = JSON.parse(JSON.stringify(d)); }, changed() {}, ...o }); R.start(); W.boot(); R.beat = W.tick; return R; };
  const F = (R) => R.snapshot.flow, ready = (R, ...ids) => ids.forEach((x) => { if (x !== 'h') R.join(x); x === 'h' ? R.toggleReady() : R.receive({ e: 'ready' }, x); }), size = (R) => [0, 1].map((t) => F(R).ready.filter((x) => F(R).split[x] === t).length);
  let R = mk(); assert.equal(R.shuffle(), false, '沒人準備：不分'); assert.equal(F(R).split, undefined);
  ready(R, 'h'); assert(R.shuffle()); const one = F(R).split.h; assert(R.shuffle()); assert.equal(F(R).split.h, 1 - one, '只有一個人：每按一次換一邊');
  for (let n = 2; n <= 12; n++) { R = mk(); const ids = ['h', ...Array.from({ length: n - 1 }, (_, i) => 'p' + i)]; ready(R, ...ids); const seen = new Set(); let was = ''; for (let i = 0; i < 40; i++) { assert(R.shuffle()); const [a, b] = size(R), k = ids.map((x) => F(R).split[x]).join(''); assert.equal(a + b, n); assert(Math.abs(a - b) <= 1, `${n} 人分成 ${a}：${b}`); assert.notEqual(k, was, '再按一次不會一樣'); was = k; seen.add(k); } assert(n < 4 || seen.size > 4, '真的有在亂數'); }
  R = mk(); ready(R, 'h', 'a', 'b'); R.shuffle(); ready(R, 'c', 'd', 'e'); assert.deepEqual(size(R), [3, 3], '分完才準備：補到少的那隊');
  const left = F(R).ready.filter((x) => F(R).split[x] === 0 && x !== 'h').slice(0, 2); for (const x of left) R.receive({ e: 'ready' }, x); { const [a, b] = size(R); assert(Math.abs(a - b) <= 1, '取消準備後補平'); } assert.equal(Object.keys(F(R).split).length, 4);
  R = mk(); ready(R, 'h', 'a', 'b', 'c', 'd', 'e'); R.shuffle(); for (const x of F(R).ready.filter((q) => q !== 'h' && F(R).split[q] === F(R).split.h)) R.leave(x); { const [a, b] = size(R); assert(Math.abs(a - b) <= 1 && a + b === 4, '離開後補平'); }
  R.setCount(1); assert.equal(F(R).ready.length, 2); assert.deepEqual(size(R).sort(), [1, 1], '每隊人數改少');
  R = mk(); ready(R, 'h'); R.shuffle(); R.toggleReady(); assert.equal(F(R).split, undefined, '都取消準備：分隊收掉');
  for (const n of [1, 2, 3, 4, 5, 6]) for (const tac of ['roles', 'rotation']) {   // 開始：坐在分好的隊
    R = mk(n); if (n === 6) R.setTactics(tac); const ids = ['h', 'a', 'b', 'c', 'd'].slice(0, Math.min(5, n * 2)); ready(R, ...ids); R.shuffle(); const sp = { ...F(R).split }; assert(R.begin()); const f = F(R); assert.equal(f.phase, 'pick'); assert.equal(f.split, undefined); assert.equal(f.deadline, now + 10000);
    for (const x of ids) { assert.equal(f.picks.filter((q) => q === x).length, 1); assert.equal(Math.floor(f.picks.indexOf(x) / n), sp[x], '坐在分好的隊'); }
    if (n < 6) continue; now += 8000; const free = f.picks.indexOf(null); assert(R.pick(free), '還能換空位'); assert.equal(F(R).phase, 'pick', '換了不會馬上開打'); assert.equal(F(R).deadline, now + 4000, '最後才換的再給 4 秒'); now += 4100; W.tick(); assert.equal(F(R).phase, 'playing'); assert.equal(F(R).picks[free], 'h'); now -= 12100;
  }
  assert.equal(R.shuffle(), false, '開打了不能分'); R.end(); assert.equal(F(R).split, undefined);
  R = mk(2); ready(R, 'h', 'a'); R.begin(); assert(F(R).picks.every((x) => !x) && F(R).deadline === 0, '沒按隨機分隊：照舊自己選');
  R = mk(2, { preferredHost: 'h' }); ready(R, 'h'); assert.equal(R.shuffle(), false, '積分賽、盃賽沒有');
  // 別人收到：看得到分隊；亂寫的不收；不是房主按了沒用
  const G = W.createRoomSettings({ id: 'g', send() {}, changed() {} }), st = (split, ready = ['h', 'g']) => ({ e: 'state', term: 0, cr: 1, order: ['h', 'g'], speed: .7, count: 2, revision: st.r = (st.r || 0) + 1, flow: { phase: 'waiting', ready, picks: [], court: 'c1', deadline: 0, round: 0, split } });
  G.receive(st({ h: 0, g: 1 }), 'h'); assert.deepEqual({ ...F(G).split }, { h: 0, g: 1 }); assert.equal(G.shuffle(), false, '不是房主'); G.receive(st({ h: 7, x: 1 }), 'h'); assert.equal(F(G).split, undefined); G.receive(st('亂寫'), 'h'); assert.equal(F(G).split, undefined); G.receive(st(undefined), 'h'); assert.equal(F(G).phase, 'waiting');
  G.receive(st({ h: 0, g: 1 }), 'h'); G.leave('h'); assert(G.isHost); assert.deepEqual(Object.keys(F(G).split), ['g'], '房主走了：新房主接著用');
  log('隨機分隊的規則');
}

// ---------- 二、三：畫面 ----------
const exe = () => {
  const c = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find((p) => fs.existsSync(p)); if (c) return c;
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) try { return execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) { /* 找下一個 */ }
  return null;
};
const shell = rd('src/gym/shell.html').split(/\r?\n/), line = (id) => shell.find((l) => l.includes(`<div id="${id}"`)), INK = 'background:linear-gradient(180deg,#5b7898,#9a5a45 62%,#7c4030)';
// 真的房間規則＋真的介面＋真的樣式，只是沒有 3D 球場；每個人一份 createRoomSettings，互相送訊息
const page = (touch) => `<!doctype html><html lang="zh-Hant" class="${touch ? 'phone-walk m-touch' : ''}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script src="js/i18n.js"></script><link rel="stylesheet" href="css/ui-base.css"><link rel="stylesheet" href="css/theme-playone-dialogs.css"><link rel="stylesheet" href="css/room-flow.css"><link rel="stylesheet" href="src/gym/style.css"><style>html,body{margin:0;height:100%;overflow:hidden}body{${INK};font-family:'Noto Sans TC',sans-serif}</style><body class="${touch ? 'touch-ui' : ''}"><div class="app" data-mode="walk" style="position:fixed;inset:0;display:block"><div class="walk-ui" style="position:absolute;inset:0;display:block"><button id="w-host"></button><i id="room-title"></i>${line('room-panel')}${line('room-flow')}</div></div>
<script src="js/room-settings.js"></script><script src="js/court-formations.js"></script><script src="js/room-flow-ui.js"></script><script>
const slow = setTimeout; window.setTimeout = (f, t, ...a) => slow(f, t === 1200 ? 5 : t, ...a);   // 選房主本來要等 1.2 秒，檢查不用等
const NM = { h: '小太陽', a: '阿志', b: '超級無敵排球小子', c: 'Volley', d: '小晴', e: '大砲哥', f: '隊長我來了', g: '木木', i: '阿哲', j: '柚子茶', k: '老王', l: '山豬' };
let R = {}, ME = 'h', UI = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function room({ n = 6, ids = ['h', 'a', 'b', 'c'], me = 'h', tactics = 'roles', fun = 'none', ranked = false } = {}) {
  for (const x of Object.values(R)) x.close(); R = {}; ME = me; for (const id of ids) R[id] = createRoomSettings({ id, creator: id === 'h', preferredHost: ranked ? 'h' : '', count: n, mainCourt: () => 'c1', send: (d) => { const t = JSON.stringify(d); for (const o of ids) if (o !== id && R[o]) R[o].receive(JSON.parse(t), id); }, changed: () => { if (id === ME) UI?.render(); } });
  for (const id of ids) R[id].start(); for (let i = 0; i < 40 && !ids.every((x) => R[x].snapshot.order.length === ids.length); i++) await wait(60);
  if (n === 6) R.h.setTactics(tactics); if (fun !== 'none') R.h.setFun(fun); UI ||= createRoomFlowUI({ getRoom: () => R[ME], me: () => ME, name: (x) => NM[x] || x, release() {}, ready: () => R[ME].toggleReady(), start: () => R[ME].begin() }); UI.render();
}
const lock = (ids, n) => Object.fromEntries(ids.map((x, i) => [x, i % 2]));
// 量：出畫面、相疊、字被切、太小
function bad() {
  const P = document.getElementById('room-pick'), out = [], say = (t) => out.push(t), r = (e) => e.getBoundingClientRect(), W = innerWidth, H = innerHeight, touch = document.body.classList.contains('touch-ui'), see = (e) => e.checkVisibility();
  const d = r(P); if (!P.open) return ['沒打開']; if (d.left < 0 || d.right > W || d.bottom > H || r(P.querySelector('.pk-ic')).top < 0 || d.top < 4) say('面板出畫面 ' + [d.left, d.top, d.right, d.bottom].map(Math.round) + ' / ' + W + 'x' + H);
  const ft = r(P.querySelector('.pick-foot')); if (ft.bottom > d.bottom + 1) say('最下面那行出框'); const hd = [...P.querySelectorAll('header > h2, header > .pk-tags > span, #pick-clock')].map(r); hd.forEach((a, i) => { const b = hd[i + 1]; if (b && a.right > b.left + 1) say('標題列擠在一起 ' + i); });
  const tg = P.querySelector('.pk-tags'); if (tg.scrollWidth > tg.clientWidth + 1) say('標籤被切 ' + tg.scrollWidth + '>' + tg.clientWidth);
  for (const h of P.querySelectorAll('.pick-half')) { const q = r(h), B = [...h.querySelectorAll('.pick-slot')], opp = h.dataset.side === 'opp', t = r(h.querySelector('.pk-team')); if (t.top < r(P.querySelector('header')).bottom - 1) say('隊名壓到標題列');
    B.forEach((b, i) => { const a = r(b); if (a.left < q.left || a.right > q.right || a.top < q.top - 1 || a.bottom > q.bottom + 1) say('格子出半場 ' + b.textContent); if (opp) return; if (touch && (a.height < 44 || a.width < 84)) say('格子太小 ' + Math.round(a.width) + 'x' + Math.round(a.height)); if (h.dataset.side && a.left < t.right && a.right > t.left && a.top < t.bottom - 3 && a.bottom > t.top) say('格子蓋到隊名 ' + b.textContent); for (const c of B.slice(i + 1).map(r)) if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) say('格子相疊 ' + b.textContent);
      for (const it of b.querySelectorAll('.pk-tx i')) if (see(it) && r(it).right > r(it.parentElement).right + 1) say('字：' + it.textContent + ' ' + it.style.transform); if (r(b.querySelector('.pk-tx')).height > a.height) say('字太高 ' + b.textContent); }); }
  return out;
}
const slot = (k) => document.querySelector('.pick-slot[data-slot="' + k + '"]'), look = (k) => { const b = slot(k); return [b.className.replace('pick-slot', '').trim(), b.querySelector('.pick-person').textContent, b.disabled].join('|'); };
</script>`;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/pick.html') { s.writeHead(200, { 'content-type': MIME['.html'] }); s.end(page(/touch=1/.test(q.url))); return; } const f = path.join(root, path.normalize(u)); let d; try { if (!f.startsWith(root)) throw 0; d = fs.readFileSync(f); } catch (_) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); });
const kill = (p) => { try { process.platform === 'win32' ? execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }) : p.kill('SIGKILL'); } catch (_) { /* 已關 */ } };

async function screens() {
  const bin = exe(); if (!bin) throw new Error('找不到 Chrome／Edge');
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/pick.html`, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'room-pick-')); let br, ws;
  try {
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-gpu', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']; if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
    br = spawn(bin, [...args, 'about:blank'], { stdio: 'ignore', windowsHide: true }); if (process.platform === 'win32') try { os.setPriority(br.pid, 19); } catch (_) { /* 算了 */ }
    let tg; for (const t0 = Date.now(); !tg && Date.now() - t0 < 45000;) { await sl(200); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch (_) { /* 還沒開好 */ } } assert(tg, '無畫面瀏覽器沒開起來');
    ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let id = 0; const pend = new Map(), errs = [];
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { pend.get(d.id)?.(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text || '').split('\n').slice(0, 2).join(' ')); };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };
    const shot = async (n) => { if (!SHOT) return; const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(SHOT, { recursive: true }); fs.writeFileSync(path.join(SHOT, n + '.png'), Buffer.from(r.result.data, 'base64')); };
    const down = async (sel) => { const [x, y] = await ev(`const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]`); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); return () => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); }, tap = async (sel) => (await down(sel))();
    const open = async (w, h, touch, lang, ranked) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: SHOT ? 2 : 1, mobile: !!touch }); await send('Page.navigate', { url: base + `?touch=${touch ? 1 : 0}${ranked ? '&ranked=1' : ''}` }); for (let i = 0; i < 100; i++) { try { if (await ev(`return typeof room==='function' && document.readyState==='complete' && location.search.includes('touch=${touch ? 1 : 0}')`)) break; } catch (_) { /* 換頁中 */ } await sl(50); } if (await ev(`return localStorage.getItem('po.lang')||'zh'`) !== lang) { await ev(`localStorage.setItem('po.lang','${lang}')`); return open(w, h, touch, lang, ranked); } await sl(lang === 'zh' ? 60 : 400); };
    await send('Runtime.enable'); await send('Page.enable');
    await open(844, 390, 1, 'zh');
    const REAL = await ev(`const c=document.createElement('canvas').getContext('2d'),w=(f)=>{c.font='700 40px '+f;return c.measureText('Find players').width};return Math.abs(w("'Noto Sans TC', monospace")-w('monospace'))>1`); if (!REAL) log('這台沒有 Noto Sans TC：字有沒有被切只記錄');
    const ONLY = process.env.ONLY === 'wide', SIZES = ONLY ? [] : [['電腦', 1920, 950, 0, 'zh'], ['小電腦', 1280, 620, 0, 'zh'], ['平板', 1180, 820, 1, 'zh'], ['大手機', 932, 430, 1, 'zh'], ['手機', 844, 390, 1, 'zh'], ['小手機', 667, 375, 1, 'zh'], ['小手機有網址列', 667, 331, 1, 'zh'], ['小手機', 667, 375, 1, 'en'], ['小手機', 667, 375, 1, 'ja'], ['電腦', 1366, 700, 0, 'en'], ['電腦', 1366, 700, 0, 'ja']], fails = [], wide = [], keep = (at, b) => { const cut = b.filter((t) => t.startsWith('字：')); if (cut.length && !REAL) log('（字型不同，只記錄）' + at + ' ' + cut.join('、')); b = b.filter((t) => REAL || !t.startsWith('字：')); if (b.length) fails.push(at + '：' + b.join('、')); };
    for (const [name, w, h, touch, lang] of SIZES) {
      for (const ranked of [false, true]) {
        await open(w, h, touch, lang, ranked);
        for (const n of [1, 2, 3, 4, 5, 6]) for (const tactics of n === 6 ? ['roles', 'rotation'] : ['roles']) {
          if (ranked && ![2, 3, 4, 5, 6].includes(n)) continue;
          const ids = ['h', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].slice(0, Math.min(8, n * 2)), at = `${name}${w}x${h}_${lang}_${ranked ? '直' : '橫'}_${n}${tactics === 'rotation' ? '輪轉' : ''}`;
          await ev(`await room({n:${n},ids:${JSON.stringify(ids)},tactics:'${tactics}',ranked:${ranked},fun:'${n === 6 && !ranked ? 'cloth' : 'none'}'});` + (ranked ? `R.h.startPlannedPick({lock:lock(${JSON.stringify(ids)}),court:'c1',count:${n},lv:3,to:15,bestOf:1,secs:21});R.h.pick(0);${ids.length > 2 && n > 1 ? `R.b?.pick(1);` : ''}` : `for(const x of ${JSON.stringify(ids)})R[x].toggleReady();R.h.begin();R.h.pick(${n - 1});R.b?.pick(0);R.a.pick(${n});`));
          await sl(lang === 'zh' ? 40 : 300); keep(at, await ev('return bad()')); if (n === 6 || n === 2 || n === 4) await shot(at);
        }
      }
      log(`${name} ${w}x${h} ${lang}`);
    }
    if (fails.length) throw new Error(fails.length + ' 種不對：\n' + fails.slice(0, 40).join('\n'));

    // 字型比較寬的手機（GitHub 那台、有些安卓）：英日文的標題列照樣放得下，不能剛剛好
    for (const lang of ['en', 'ja']) for (const tactics of ['roles', 'rotation']) for (const [fun, view] of [['cloth', 'free'], ['dark', 'third'], ['items', 'first']]) {
      await open(667, 375, 1, lang); await ev(`const s=document.createElement('style');s.textContent='*{font-family:Verdana,"DejaVu Sans",sans-serif!important}';document.head.append(s);await room({n:6,ids:['h','a','b','c','d','e','f','g'],tactics:'${tactics}',fun:'${fun}'});R.h.setView('${view}');for(const x of 'habcdefg')R[x].toggleReady();R.h.begin();R.h.pick(5);R.b.pick(0)`); await sl(400);
      const m = await ev(`const t=document.querySelector('.pk-tags'),l=t.lastElementChild.getBoundingClientRect().right,c=document.getElementById('pick-clock').getBoundingClientRect().left;return {need:t.scrollWidth,have:t.clientWidth,gap:Math.round(c-l),bad:bad().filter((x)=>!x.startsWith('字：'))}`); await shot(`寬字型_${lang}_${tactics}_${fun}`);
      console.log('  寬字型', lang, tactics, fun, JSON.stringify(m)); if (m.need > m.have + 1 || m.gap < 18 /* 標準間隔 10，再留 8 */ || m.bad.length) wide.push(`${lang}_${tactics}_${fun} ${JSON.stringify(m)}`);
    }
    assert.deepEqual(wide, [], '寬字型的標題列放不下'); log('字型比較寬也放得下');

    // 按得到：開著倒數、每 0.2 秒重畫
    await open(844, 390, 1, 'zh');
    await ev(`await room({n:3,ids:['h','a','b'],me:'b'});for(const x of 'hab')R[x].toggleReady();R.h.begin()`); await sl(250);
    assert.equal(await ev(`return document.getElementById('pick-clock').textContent`), '3人還沒選'); assert.equal(await ev(`return document.querySelectorAll('.pick-slot.bot').length`), 0, '還有人沒選：空位先不說是電腦');
    const up = await down('.pick-slot[data-slot="4"]'); assert.equal(await ev('return look(4)'), 'mine on|超級無敵排球小子|false', '按下去就選到，不等放開'); await sl(450); await up(); assert.equal(await ev('return R.h.snapshot.flow.picks[4]'), 'b');
    await tap('.pick-slot[data-slot="0"]'); await sl(250); assert.deepEqual(await ev('return [look(4),look(0),R.h.snapshot.flow.picks.filter(Boolean).length]'), ['|' + '|false', 'mine on|超級無敵排球小子|false', 1], '換到另一隊'); assert.deepEqual(await ev(`return [...document.querySelectorAll('.pick-half')].map((h)=>[h.classList.contains('here'),h.classList.contains('away'),h.querySelector('.pk-team').textContent])`), [[true, false, '左隊1/3'], [false, true, '右隊0/3']]);
    await ev('R.h.pick(1);R.a.pick(5)'); await sl(250); await tap('.pick-slot[data-slot="1"]'); await sl(120); assert.equal(await ev('return R.h.snapshot.flow.picks.join()'), 'b,h,,,,a', '別人的格子按不動'); assert.equal(await ev('return look(1)'), 'on|小太陽|true'); assert.equal(await ev(`return document.querySelectorAll('.pick-slot.bot').length`), 3, '都選好：空位是電腦'); assert.match(await ev(`return document.getElementById('pick-clock').textContent`), /^[45]秒$/);
    await tap('.pick-slot[data-slot="2"]'); await sl(250); assert.equal(await ev('return R.h.snapshot.flow.picks[2]'), 'b', '倒數中還能換空位'); await ev(`R.h.pick(0);UI.render()`); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', windowsVirtualKeyCode: 27 }); await sl(100); assert(await ev('return UI.picking'), '按 Esc 不會關掉'); await sl(5200); assert.equal(await ev('return R.h.snapshot.flow.phase+UI.picking'), 'playingfalse', '時間到：面板收起來'); log('選位按得到');
    await open(844, 390, 1, 'zh', true); await ev(`await room({n:4,ids:['h','a','b','c'],me:'b',ranked:true});R.h.startPlannedPick({lock:lock(['h','a','b','c']),court:'c1',count:4,lv:3,to:15,bestOf:1,secs:21});R.a.pick(5);R.h.pick(2)`); await sl(250);
    assert.equal(await ev(`return document.querySelector('[data-side=opp]').textContent.includes('阿志')`), false, '對手怎麼選看不到'); assert(await ev(`return [...document.querySelectorAll('[data-side=opp] .pick-slot')].every((b)=>b.disabled&&!b.classList.contains('on'))`)); assert.equal(await ev('return look(2)'), 'on|小太陽|true'); await tap('.pick-slot[data-slot="0"]'); await sl(200); assert.equal(await ev('return R.h.snapshot.flow.picks[0]'), 'b'); assert.equal(await ev(`return document.querySelectorAll('.bot').length`), 2); assert.equal(await ev(`return getComputedStyle(document.getElementById('room-shuffle')).display`), 'none', '積分賽沒有隨機分隊'); log('積分賽');

    // 電腦：滑鼠點完還停在上面，自己那格照樣是黃底黑字（12-30 真的房間拍到變黑、名字看不見）；面板沒有一圈白框
    await open(1366, 700, 0, 'zh'); await ev(`await room({n:6,ids:['h','a']});R.h.toggleReady();R.a.toggleReady();R.h.begin()`); await sl(150); await tap('.pick-slot[data-slot="0"]'); await sl(250);
    assert.deepEqual(await ev(`const b=slot(0),s=getComputedStyle(b,'::before');return [b.matches(':hover'),s.backgroundColor,getComputedStyle(b).color]`), [true, 'rgb(255, 184, 28)', 'rgb(16, 23, 35)'], '滑鼠停在自己那格：顏色要對');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', windowsVirtualKeyCode: 16 }); assert.equal(await ev(`const P=document.getElementById('room-pick');P.focus();return getComputedStyle(P).outlineStyle`), 'none', '面板沒有外框'); await shot('電腦_滑鼠停在上面'); log('滑鼠停在自己那格');

    // 隨機分隊
    for (const [w, h, touch, lang] of [[1366, 700, 0, 'zh'], [844, 390, 1, 'zh'], [667, 375, 1, 'zh'], [667, 375, 1, 'en'], [667, 375, 1, 'ja'], [1366, 700, 0, 'en']]) {
      await open(w, h, touch, lang); await ev(`await room({n:6,ids:[...'habcdefgijkl']})`); await tap('#room-shuffle'); await sl(lang === 'zh' ? 60 : 200);
      if (lang === 'zh') assert.equal(await ev(`return document.getElementById('room-flow-note').textContent`), '有人準備才能分隊'); await ev(`for(const x of 'habcd')R[x].toggleReady()`); await tap('#room-shuffle'); await sl(150);
      const out = `const box=[...document.querySelectorAll('#room-flow,#room-flow button,#room-split,#room-split>div')].filter((e)=>e.checkVisibility()).map((e)=>[e.id||e.textContent,e.getBoundingClientRect()]);const o=box.filter(([,b])=>b.left<0||b.right>innerWidth||b.top<0||b.bottom>innerHeight).map(([t])=>t);const B=[...document.querySelectorAll('#room-flow button')].filter((e)=>e.checkVisibility());for(const e of B)if(e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().height<${touch ? 34 : 40})o.push('鈕 '+e.textContent);for(const d of document.querySelectorAll('#room-split>div')){const q=d.getBoundingClientRect();for(const e of d.querySelectorAll('b,span')){const r=e.getBoundingClientRect();if(r.left<q.left||r.right>q.right||r.bottom>q.bottom+1)o.push('名字出框 '+e.textContent);}}return o`;
      assert.deepEqual(await ev(out), [], '準備列出畫面'); await shot(`分隊5人_${w}_${lang}`); assert.equal(await ev(`return document.querySelectorAll('#room-split p span').length`), 5); assert.equal(await ev(`return document.querySelectorAll('#room-split .me').length`), 1);
      const a = await ev(`return JSON.stringify(R.h.snapshot.flow.split)`); await tap('#room-shuffle'); await sl(60); assert.notEqual(await ev(`return JSON.stringify(R.h.snapshot.flow.split)`), a, '再按重分'); await ev(`for(const x of 'efgijkl')R[x].toggleReady()`); await sl(120); assert.equal(await ev(`return document.querySelectorAll('#room-split p span').length`), 12); assert.deepEqual(await ev(out), [], '12 人出畫面'); await shot(`分隊12人_${w}_${lang}`);
      await ev(`ME='b';UI.render()`); assert.equal(await ev(`return document.getElementById('room-shuffle').checkVisibility()`), false, '不是房主沒有這顆'); assert(await ev(`return document.getElementById('room-split').checkVisibility()`), '每個人都看得到分隊'); await ev(`ME='h';UI.render()`);
      const sp = await ev(`return R.h.snapshot.flow.split`); await tap('#room-start'); await sl(250); assert(await ev('return UI.picking')); assert.equal(await ev(`return document.getElementById('room-split').hidden`), true); assert(await ev(`const s=${JSON.stringify(sp)};return R.h.snapshot.flow.picks.every((x,k)=>s[x]===Math.floor(k/6))`), '開始後先坐在分好的隊'); await shot(`分隊後選位_${w}_${lang}`);
    }
    await open(844, 390, 1, 'zh'); await ev(`await room({n:2,ids:['h']});R.h.toggleReady()`); await tap('#room-shuffle'); await sl(80); assert.equal(await ev(`return [document.querySelectorAll('#room-split .me').length,document.querySelectorAll('#room-split .ai').length].join()`), '1,1', '只有我：另一隊是電腦'); log('隨機分隊的畫面');
    assert.deepEqual(errs, [], '頁面有錯');
  } finally { try { ws?.close(); } catch (_) { /* 已關 */ } if (br) kill(br); server.close(); await sl(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (_) { /* 留給系統清 */ } }
}
(async () => { rules(); if (process.env.PART !== 'rule') await screens(); console.log('PASS 選位面板、隨機分隊'); process.exit(0); })().catch((e) => { console.error('FAIL ' + (e.stack || e)); process.exit(1); });

'use strict';
// 12-23 手機當掉：把 js/err-report.js 原樣放進假的手機瀏覽器跑，查「疑似閃退」只在真的閃退時才送
//   閃退（畫面開著、沒有正常離開）→ 下次打開送一筆；正常離開、切到背景後被關、別的分頁還開著、電腦 → 都不送
//   另外查：3D 開不起來的提示、比賽中停住、大廳被收回的紀錄都接上了
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const src = read('js/err-report.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const store = (o) => new Proxy(o, { get: (t, k) => k === 'getItem' ? (n) => (n in t ? t[n] : null) : k === 'setItem' ? (n, v) => { t[n] = String(v); } : k === 'removeItem' ? (n) => { delete t[n]; } : t[k] });
const T = { now: 1.8e12 };
// 開一頁：ls＝這台手機的 localStorage（跨頁留著）、ss＝這個分頁的 sessionStorage
function open(ls, ss, { coarse = true, app = false, video = false, ready = 'complete', url = 'https://playone.fyi/gym.html?ranked=1' } = {}) {
  const u = new URL(url), H = {}, sent = [], iv = [], to = [];
  const on = (k, f) => (H[k] ||= []).push(f), fire = (k, e = {}) => (H[k] || []).forEach((f) => f(e));
  class D extends Date { static now() { return T.now; } }
  const doc = { visibilityState: 'visible', readyState: ready, querySelectorAll: () => (video ? [{ currentTime: 3 }] : []), addEventListener: on, getElementById: () => null };
  const ctx = { console, URL, URLSearchParams, Date: D, JSON, Math, Map, Set, Object, String, Number, Infinity, RegExp, Blob: class { constructor(p) { this.p = p; } },
    location: { hostname: u.hostname, pathname: u.pathname, search: u.search, origin: u.origin, href: u.href }, document: doc, screen: { width: 400, height: 850 }, innerWidth: 850, innerHeight: 400,
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile', onLine: true, maxTouchPoints: 5, sendBeacon: (_, b) => { sent.push(...JSON.parse(b.p[0]).items); return true; } },
    matchMedia: (q) => ({ matches: q.includes('coarse') && coarse || q.includes('standalone') && app }), localStorage: store(ls), sessionStorage: store(ss),
    fetch: (_, o) => { sent.push(...JSON.parse(o.body).items); return Promise.resolve(); },
    setTimeout: (f) => { to.push(f); return to.length; }, clearTimeout() {}, setInterval: (f) => { iv.push(f); return iv.length; }, addEventListener: on };
  ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx);
  const page = { ctx, sent, run(sec) { for (let t = 0; t < sec; t += 5) { T.now += 5000; iv.forEach((f) => f()); } }, hide() { doc.visibilityState = 'hidden'; fire('visibilitychange'); }, show() { doc.visibilityState = 'visible'; fire('visibilitychange'); }, leave(persisted) { fire('pagehide', { persisted }); page.hide(); },
    crash() { to.splice(0).forEach((f) => f()); return sent.filter((i) => /疑似閃退/.test(i.msg)); } };
  return page;
}
{ // 閃退：同一個分頁自動重新載入
  const ls = {}, ss = {}, a = open(ls, ss); a.ctx.errReport.ctx = () => ({ ph: 'rally', sc: '3:5', map: 'snow' }); a.ctx.errReport.more = () => ({ gn: 3, gs: 240, gl: 1, gm: [200, 90] }); a.ctx.errReport.note('game', '別的錯', {}); a.run(60);
  T.now += 2000; const c = open(ls, ss).crash(), w = c[0]?.ctx.was;
  ok(c.length === 1 && w.page === 'gym-ranked' && w.sec === 60 && w.ago === 2 && w.ph === 'rally' && w.sc === '3:5' && w.map === 'snow', '閃退後重新打開：送一筆，帶哪個畫面、開多久、比賽到哪、地圖 ' + JSON.stringify(w));
  ok(w.gn === 3 && w.gs === 240 && w.gl === 1 && w.gm.join() === '200,90', '當掉那筆多記：這一頁第幾場、打了幾秒、降過幾級、顯示卡裡的東西');
  a.crash(); ok(a.sent.length && a.sent.every((i) => !('gn' in i.ctx)), '其他紀錄不帶這四樣');
  ok(+ss['vb.crashAt'] === T.now, '球館剛閃退、馬上重開：記下來，清晰度先低一點');
  ok(JSON.stringify(c[0]?.ctx || {}).length < 1200, '這一筆很小（上限 3000 字）');
  const n = Object.keys(ls).filter((k) => k.startsWith('vb.alive.')).length; ok(n === 1, '舊記號清掉、只剩現在這頁');
}
{ // 12-28 省後台次數：不急的先放著，跟下一包或離開時一起送；比賽順暢度的重複次數不送
  const packs = (p) => { let n = 0; const f = p.ctx.fetch, b = p.ctx.navigator.sendBeacon; p.ctx.fetch = (...x) => { n++; return f(...x); }; p.ctx.navigator.sendBeacon = (...x) => { n++; return b(...x); }; return () => n; };
  const a = open({}, {}), na = packs(a); a.ctx.errReport.note('game', '開局卡頓', { worst: 300 }, true); a.crash(); ok(a.sent.length === 0 && na() === 0, '不急的紀錄：先不送');
  a.ctx.errReport.note('game', '比賽順暢度', { fps: 50 }); a.crash(); ok(na() === 1 && a.sent.map((i) => i.msg).join() === '開局卡頓,比賽順暢度' && a.sent[0].ctx.worst === 300, '打完：兩筆合成一包，內容都在');
  a.ctx.errReport.note('game', '比賽順暢度', { fps: 50 }); a.ctx.errReport.note('game', '別的', {}); a.crash(); a.ctx.errReport.note('game', '別的', {}); a.leave(); const g = a.sent.filter((i) => i.ctx.again); ok(g.length === 1 && g[0].msg === '別的', '離開時：比賽順暢度的重複次數不送，其他照送');
  const b = open({}, {}); b.ctx.errReport.note('game', '開局卡頓', {}, true); b.leave(); ok(b.sent.length === 1, '沒打完就離開：離開時送出，不會漏'); b.hide(); ok(b.sent.length === 1, '不會重複送');
}
{ // 閃退後換一個新分頁打開
  const ls = {}, a = open(ls, {}); a.run(30); T.now += 60000; ok(open(ls, {}).crash().length === 1, '閃退後從新分頁打開：也送');
}
{ const ls = {}, ss = {}; for (const kept of [true, false, true]) { const a = open(ls, ss); a.run(10); a.leave(kept); } open(ls, ss).run(10); const w = open(ls, ss).crash()[0]?.ctx.was; ok(w?.kp === 2 && w.pg === 4, '閃退時帶「瀏覽器留了幾頁」 ' + JSON.stringify(w)); }
{ const ls = {}, ss = {}, a = open(ls, ss); a.run(30); a.leave(); ok(open(ls, ss).crash().length === 0, '正常離開（回大廳、重新整理）：不送'); }
{ const ls = {}, ss = {}, a = open(ls, ss); a.run(30); a.hide(); T.now += 3600e3; ok(open(ls, ss).crash().length === 0, '切到背景後被手機關掉：不送'); }
{ const ls = {}, ss = {}, a = open(ls, ss); a.run(30); a.hide(); T.now += 60e3; a.show(); a.run(20); T.now += 3000; ok(open(ls, ss).crash().length === 1, '切回來之後才閃退：送'); }
{ const ls = {}, a = open(ls, {}); a.run(30); T.now += 3000; ok(open(ls, {}).crash().length === 0 && Object.keys(ls).filter((k) => k.startsWith('vb.alive.')).length === 2, '另一個分頁還開著：不送、不清掉它的記號'); }
{ const ls = {}, ss = {}, a = open(ls, ss, { coarse: false }); a.run(30); ok(!Object.keys(ls).some((k) => k.startsWith('vb.alive.')), '電腦：不記'); }

// 12-26 有的瀏覽器離開時不送離開訊號：換頁不能算閃退，同一頁馬上重開才算
const LOBBY = 'https://playone.fyi/index.html', GYM = 'https://playone.fyi/gym.html?ranked=1';
{ const ls = {}, ss = {}; open(ls, ss, { url: GYM }).run(100); T.now += 2000; ok(open(ls, ss, { url: LOBBY }).crash().length === 0, '沒送離開訊號的瀏覽器：球館回大廳不送'); T.now += 8000; ok(open(ls, ss, { url: GYM }).crash().length === 0, '沒送離開訊號的瀏覽器：大廳進球館不送'); }
{ const ls = {}, ss = {}; open(ls, ss, { url: 'https://playone.fyi/gym.html?room=A' }).run(30); T.now += 2000; ok(open(ls, ss, { url: GYM }).crash().length === 1, '球館重開還是球館（網址參數不同）：照送'); }
{ const ls = {}, ss = {}; open(ls, ss).run(30); ss['vb.glReloadAt'] = String(T.now + 3000); T.now += 5000; ok(open(ls, ss).crash().length === 0, '畫面被收回、遊戲自己重新整理：不算閃退'); }
{ const ls = {}, ss = {}; open(ls, ss).run(5); ss['vb.loadRetry'] = JSON.stringify({ '/gym.html': T.now + 1000 }); T.now += 3000; ok(open(ls, ss).crash().length === 0, '程式沒載到、遊戲自己重新整理：不算閃退'); }
{ const ls = {}, ss = {}; ss['vb.glReloadAt'] = String(T.now); T.now += 60000; open(ls, ss).run(120); T.now += 2000; ok(open(ls, ss).crash().length === 1, '很久以前自己重新整理過、後來才閃退：照送'); }
{ // 找共同點的欄位
  const ls = {}, ss = {}, a = open(ls, ss, { url: LOBBY, video: true, app: true }); a.run(40); a.leave(); open(ls, ss, { url: GYM, app: true }).run(20); T.now += 2000;
  const w = open(ls, ss, { url: GYM, app: true }).crash()[0]?.ctx.was; ok(w && w.pg === 2 && w.lb === 40 && w.lv === 1 && w.sa === 1 && w.nl === undefined, '帶：開過 2 頁、大廳 40 秒、影片放過、主畫面開的 ' + JSON.stringify(w));
  const l2 = {}, s2 = {}; open(l2, s2, { url: GYM, ready: 'loading' }); T.now += 3000; const w2 = open(l2, s2, { url: GYM }).crash()[0]?.ctx.was; ok(w2 && w2.nl === 1 && w2.lv === undefined && w2.sa === undefined, '網頁還沒載完就沒了：看得出來');
}

const sh = read('src/gym/shell.html'), lp = read('src/gym/game/14-loop.js'), lc = read('js/lobby-court.js'), g = read('gym.html');
ok(/creating WebGL context/.test(sh) && /noGlFail\(\)/.test(sh) && /請把瀏覽器整個關掉，再重新打開/.test(sh), '3D 開不起來：提示整個關掉再開');
ok(/live && dt > 1000 && dt < 15000/.test(lp) && /M\.frz \? \{ frz:/.test(lp) && /M\.frz > 0/.test(lp), '比賽中停 1 秒以上：有記、會送');
ok(/webglcontextlost', \(\) => \{ if \(!dead\)/.test(lc), '大廳畫面被收回：有記，自己關掉的不算');
ok(g.includes('請把瀏覽器整個關掉，再重新打開') && g.includes('M.frzMax'), 'gym.html 已重新打包');
process.exit(bad ? 1 : 0);

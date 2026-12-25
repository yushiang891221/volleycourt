'use strict';
// 12-26 精華轉場「丙 彩帶切開」；使用者「不能像現在一樣會卡卡的不流暢 可以放慢沒關係但是不能卡」：
//   動畫交給瀏覽器自己跑（只動位置）、全程都有東西在動（不定格）、縫藏在彩帶底下、不為了轉場多畫一次 3D、彩帶甩進來時 3D 休息、中途收掉和出錯都掀得開
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'src/gym/game', f), 'utf8'), code = rd('09-y-hl-wipe.js');
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
function world() {
  const log = [], A = [], t0 = performance.now(), at = (n) => log.push([n, performance.now() - t0]);
  const node = () => { const e = { style: { cssText: '' }, append() { }, remove() { at('拿掉'); this.gone = true; },
    getContext: () => ({ beginPath() { }, moveTo() { }, lineTo() { }, closePath() { }, clip() { }, drawImage() { at('剪'); } }),
    animate(f, o) { assert(f.every((k) => Object.keys(k).every((p) => p === 'transform')), '只動位置，才能交給瀏覽器自己跑'); const d = o.delay || 0; A.push({ a: performance.now() - t0 + d, b: performance.now() - t0 + d + o.duration, f, out: !!c.HL.tr?.go }); at('動'); return { finished: sl(d + o.duration) }; } }; return e; };
  const c = { performance, setTimeout, clearTimeout, console, Promise, Math, Object, Array, requestAnimationFrame: (f) => setTimeout(f, 16),
    document: { createElement: node, body: { appendChild() { at('放上'); } } }, HL: { tr: null }, RP: { on: false }, walk: { on: false }, tpBegin: () => false, tpEnd() { }, camera: {}, scene: { traverseVisible() { } }, vbWarmRT: () => null, hlCss() { }, renderScene() { at('多畫'); },
    renderer: { domElement: { width: 1600, height: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }) }, getRenderTarget: () => null, setRenderTarget() { }, compile() { at('卡住編'); }, compileAsync() { at('編'); return sl(120); } } };
  vm.createContext(c); vm.runInContext(code + '\n;globalThis.M={hlWipe,hlShot,hlCovered,HL_TR_OUT,HL_IN_MS,HL_HOLD_MS};', c); return { c, M: c.M, log, A, at, loop: null };
}
(async () => {
  await Promise.all(['REPLAY', 'LIVE'].map(async (word) => {
    const { c, M, log, A, at } = world(), paints = []; let t1 = 0;
    M.hlWipe(() => { at('換'); assert(M.hlCovered(), '換畫面時蓋著、3D 不畫'); if (word === 'REPLAY') c.RP.on = true; }, word);
    const T = c.HL.tr; assert(T && T.enter === (word === 'REPLAY') && !T.go, '進場時先停在第一格'); assert(!log.length, '按下去那一刻不做重的');
    M.hlShot(); t1 = log.find((q) => q[0] === '放上')[1]; assert.equal(log.filter((q) => q[0] === '剪').length, 2);   // 主迴圈畫完那一格就剪
    while (c.HL.tr) { if (!M.hlCovered()) paints.push(log.t = performance.now()); if (T.go) assert(!M.hlCovered(), '掀開時 3D 已經在畫'); await sl(5); }
    const n = log.map((q) => q[0]), of = (k) => log.find((q) => q[0] === k)[1], end = of('拿掉');
    assert(n.indexOf('動') < n.indexOf('換') && of('換') - t1 > 15, '彩帶先動起來才換'); assert(T.el.gone && !n.includes('卡住編') && !n.includes('多畫'), '不多畫一次 3D');
    if (word === 'REPLAY') assert(n.indexOf('編') > n.indexOf('換'));
    // 上下兩半：從頭到尾都在動，不會定格
    const hv = A.filter((q) => q.f.some((k) => /translateY/.test(k.transform))); assert.equal(hv.length, 4); const out = Math.min(...hv.filter((q) => q.out).map((q) => q.a)), dr = hv.filter((q) => !q.out);
    assert(dr.every((q) => q.a - t1 < 200 && q.b >= out), '掀開之前兩半也一直慢慢分開'); assert(dr.every((q) => Math.abs(parseFloat(q.f[1].transform.slice(11))) <= 0.12 * 400), '縫藏在彩帶底下（彩帶半高 0.125）');
    assert(end - t1 > 1100, '放慢一點'); const ms = M.HL_IN_MS + M.HL_HOLD_MS + Math.max(...A.filter((q) => q.out).map((q) => q.b)) - out; assert(ms <= 1500, `不能拖太久：${ms}`);
    assert(ms / 1000 <= M.HL_TR_OUT + 0.15, '回到現場等的時間要包含掀完');
  }));
  { const { c, M, log } = world(); M.hlWipe(() => { }, 'LIVE'); await sl(400); assert.equal(log.filter((q) => q[0] === '多畫').length, 1, '主迴圈沒在畫（背景）：自己畫一張，不會一直等'); while (c.HL.tr) await sl(20); }
  { const { c, M, log, at } = world(); M.hlWipe(() => at('換'), 'REPLAY'); M.hlShot(); await sl(5); c.HL.tr.el.remove(); c.HL.tr = null; await sl(900); assert(!log.some((q) => q[0] === '換'), '中途收掉就不再換畫面'); assert(!M.hlCovered()); }
  { const { c, M, log } = world(); M.hlWipe(() => { }, 'REPLAY'); c.HL.tr = null; M.hlShot(); await sl(200); assert(!log.length, '還沒剪就收掉：什麼都不做'); }
  { const { c, M } = world(); c.console = { ...console, error() { } }; M.hlWipe(() => { throw new Error('壞'); }, 'LIVE'); M.hlShot(); await sl(1900); assert(!c.HL.tr && !M.hlCovered(), '出錯也會掀開，畫面不會一直蓋著'); }
  const lp = rd('14-loop.js'); assert(/!hlCovered\(\)/.test(lp) && lp.indexOf('hlShot()') > lp.indexOf('PROBE.pre(); renderScene()'), '主迴圈畫完 3D 才剪');
  console.log('PASS 精華轉場（彩帶切開）：只動位置、全程不定格、不多畫 3D、甩進來時 3D 休息、中途收掉和出錯都掀得開');
})().catch((e) => { console.error('FAIL', e.stack); process.exit(1); });

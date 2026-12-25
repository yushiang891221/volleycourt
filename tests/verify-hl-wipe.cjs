'use strict';
// 12-26 使用者「Highlight 轉場的橫幕…好像都會有點卡 想要讓他流暢」：橫幕交給瀏覽器自己跑、重的準備排在蓋住之後、蓋住時 3D 不畫、中途收掉不會卡住
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', 'src/gym/game', f), 'utf8'), code = rd('09-y-hl-wipe.js');
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
function world(search) {
  const log = [], t0 = performance.now(), at = (n) => log.push([n, performance.now() - t0]);
  const node = () => { const e = { style: { cssText: '' }, kids: [], append(k) { this.kids.push(k); }, getContext: () => ({ drawImage() { at('拍'); } }), set innerHTML(_) { }, remove() { at('拿掉'); this.gone = true; },
    animate(f, o) { assert(f.every((k) => Object.keys(k).every((p) => ['transform', 'opacity', 'offset'].includes(p))), '只動位置和透明度，才能交給瀏覽器自己跑'); log.end = Math.max(log.end || 0, (o.delay || 0) + o.duration); if (c.HL.tr?.go) log.out = Math.max(log.out || 0, (o.delay || 0) + o.duration); at('動'); return { finished: sl((o.delay || 0) + o.duration) }; } }; return e; };
  const c = { performance, setTimeout, clearTimeout, console, Promise, URLSearchParams, Math, Object, Array, location: { search }, requestAnimationFrame: (f) => setTimeout(f, 16),
    document: { createElement: node, body: { appendChild() { at('放上'); } } }, HL: { tr: null }, RP: { on: false }, walk: { on: false }, tpBegin: () => false, tpEnd() { }, camera: {}, scene: { traverseVisible() { } }, vbWarmRT: () => null, hlCss() { }, renderScene() { at('畫'); },
    renderer: { domElement: { width: 80, height: 40, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }) }, getRenderTarget: () => null, setRenderTarget() { }, compile() { at('卡住編'); }, compileAsync() { at('編'); return sl(120); } } };
  vm.createContext(c); vm.runInContext(code + '\n;globalThis.M={hlWipe,hlCovered,HL_WIPES,HL_WIPE,HL_TR_OUT};', c); return { c, M: c.M, log, at };
}
(async () => {
  const kinds = Object.keys(world('').M.HL_WIPES); assert(kinds.length >= 1);
  await Promise.all(kinds.flatMap((k) => ['REPLAY', 'LIVE'].map(async (word) => {
    const { c, M, log, at } = world(`?debug&wipe=${k}`); assert.equal(M.HL_WIPE, k);
    M.hlWipe(() => { at('換'); assert(M.hlCovered(), '換畫面時橫幕蓋著、3D 不畫'); if (word === 'REPLAY') c.RP.on = true; }, word);
    const T = c.HL.tr; assert(T && T.enter === (word === 'REPLAY') && !T.go, '進場時先停在第一格'); assert(!log.some((q) => q[0] === '換'), '按下去那一刻不做重的');
    while (c.HL.tr) { if (T.go) assert(!M.hlCovered(), '掀開前 3D 已經開始畫'); await sl(5); }
    const n = log.map((q) => q[0]), swapAt = log.find((q) => q[0] === '換')[1], X = T.X;
    assert(n.indexOf('動') < n.indexOf('換'), '橫幕先動起來才換'); if (X.cover == null) assert(swapAt >= X.inMs, '蓋滿了才換'); assert(T.el.gone && !n.includes('卡住編'));
    if (word === 'REPLAY') assert(n.includes('編') && n.indexOf('編') > n.indexOf('換'));
    const ms = X.inMs + X.hold + log.out; assert(ms <= 1200, `${k} ${word} 比以前的 1.2 秒長：${ms}`); assert(X.hold + log.out <= M.HL_TR_OUT * 1000 + 250, '回現場後很快掀完');
  })));
  { const { c, M, log, at } = world(''); M.hlWipe(() => at('換'), 'REPLAY'); await sl(60); c.HL.tr.el.remove(); c.HL.tr = null; await sl(900); assert(!log.some((q) => q[0] === '換'), '中途收掉就不再換畫面'); assert(!M.hlCovered()); }
  { const { c, M } = world(''), er = console.error; c.console = { ...console, error() { } }; M.hlWipe(() => { throw new Error('壞'); }, 'LIVE'); await sl(1400); assert(!c.HL.tr && !M.hlCovered(), '出錯也會掀開，畫面不會一直蓋著'); console.error = er; }
  assert(/!hlCovered\(\)/.test(rd('14-loop.js')) && !/hlWipeStep/.test(rd('09-replay.js')));
  console.log(`PASS 精華轉場：${kinds.length} 種都只動位置和透明度、蓋住才換、不卡住編譯、中途收掉和出錯都掀得開`);
})().catch((e) => { console.error('FAIL', e.stack); process.exit(1); });

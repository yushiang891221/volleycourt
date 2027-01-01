'use strict';
// 27-01-01 手機打到一半換清晰度會頓一下：升、降、退回都等死球才換；一次換只重新配置一次畫布（smooth-5）
//   把 02-render-setup.js 的 watchPerf、applyGameLite 和 14-loop.js 的 resize 原樣抽出來，用假時鐘跑（不開瀏覽器）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const DIR = process.env.GYM_SRC || path.join(__dirname, '..', 'src/gym/game'), rd = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const loop = rd('14-loop.js'), rs = rd('02-render-setup.js');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) { console.log('FAIL 找不到', a); process.exit(1); } return s.slice(i, j); };
const code = cut(rs, 'const perf = {', 'let gameFast') + cut(rs, 'function applyGameLite()', '\n// 12-18 使用者「測試的') + cut(rs, 'function watchPerf(dt)', 'const buildingGroup') + cut(loop, 'function resize()', 'new ResizeObserver')
  + '\nglobalThis.watchPerf = watchPerf; globalThis.perf = perf; globalThis.applyGameLite = applyGameLite; globalThis.resize = resize;';
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
function world() {
  const S = { now: 100000, sets: 0, log: [] };
  const cv = { _w: 1, _h: 1, style: {}, get width() { return this._w; }, set width(v) { this._w = v; S.sets++; }, get height() { return this._h; }, set height(v) { this._h = v; } };
  const R = { domElement: cv, _p: 1, _w: 800, _h: 400, getPixelRatio() { return this._p; }, setPixelRatio(v) { this._p = v; this.setSize(this._w, this._h, false); }, getSize(t) { t.x = this._w; t.y = this._h; return t; }, setSize(w, h) { this._w = w; this._h = h; cv.width = Math.floor(w * this._p); cv.height = Math.floor(h * this._p); }, shadowMap: {} };   // 跟 three.js 一樣：設倍率也會重設一次畫布
  const non = () => {}, x = { S, performance: { now: () => S.now }, PHONE_VIEW: true, BIG_TOUCH: false, PHONE_DIRECT: true, GL_LOW_PR: 1, gameLowRes: false, document: { hidden: false }, RP: { on: false }, walk: { on: true }, VM: { on: true, phase: 'rally', whT: 0 }, syncGameFast: non, gameFast: true, gameLite: 0, LITE_MAX: () => 3, hallSlow: non, toast: non, quality: 'low',
    prFor: () => 3, PHONE_PR: { high: [2, 2, 1.75, 1.4], low: [1.75, 1.6, 1.4, 1.2] }, sun: { shadow: { mapSize: { x: 1024, set() {} } } }, renderer: R, HOST_BOX: {}, host: { clientWidth: 800, clientHeight: 400 }, CREATOR_SHOT: false, RSZ: { x: 0, y: 0 }, labelRenderer: { setSize: non }, composer: { setPixelRatio: non, setSize: non }, gtao: { setSize: non }, camera: { updateProjectionMatrix: non }, window: {} };
  x.globalThis = x; vm.createContext(x); vm.runInContext(code, x); const f = x.applyGameLite; f(); S.sets = 0;
  let last = x.gameLite; x.step = (dt) => { S.now += dt * 1000; const n0 = S.sets; x.watchPerf(dt); if (x.gameLite !== last || S.sets !== n0) { S.log.push({ phase: x.VM.phase, white: S.now < x.VM.whT, from: last, to: x.gameLite, sets: S.sets - n0 }); last = x.gameLite; } };
  return { x, S };
}
// 一局一局打：來回 9 秒 → 死球 3 秒 → 等發球（吹哨前 1 秒、吹哨後 2 秒）；dtOf(第幾階, 秒, 階段)＝這一格多久
function play(sec, dtOf) {
  const { x, S } = world(); const t0 = S.now; let base = S.now;
  while (S.now - t0 < sec * 1000) { const t = (S.now - base) / 1000, p = t < 9 ? 'rally' : t < 12 ? 'dead' : 'serve'; if (t >= 15) { base = S.now; continue; } if (p === 'serve' && x.VM.phase !== 'serve') x.VM.whT = S.now + 1000; x.VM.phase = p; x.step(dtOf(x.gameLite, (S.now - t0) / 1000, p)); }
  return { log: S.log, lite: x.gameLite };
}
const busy = (l) => l.phase === 'rally' || (l.phase === 'serve' && !l.white), show = (L) => L.map((l) => `${l.phase} ${l.from}→${l.to}`).join('、') || '沒換';
{ const { log, lite } = play(60, (n) => 0.026 - n * 0.003); ok(log.length && !log.some(busy), `慢一點的手機（一格 26 毫秒）：${show(log)}`); ok(lite >= 2, `照舊會降（最後第 ${lite} 階）`); ok(log.every((l) => l.sets <= 1), `每次換只重設畫布 ${Math.max(...log.map((l) => l.sets))} 次`); }
{ const { log } = play(600, (n, t) => (t > 20 && t < 60) || n === 0 && t > 60 ? 0.0215 : 1 / 60); ok(log.some((l) => l.to < l.from) && !log.some(busy), `剛好在邊緣、會來回試升的手機 10 分鐘：打球中換 ${log.filter(busy).length} 次（共 ${log.length} 次）`); }
{ const { log } = play(60, () => 0.0334); ok(log.length && !log.some(busy), `手機自己鎖 30 張：${show(log)}`); }
{ const { log } = play(8, () => 0.045); ok(log.length && log[0].phase === 'rally', `真的很卡（一格 45 毫秒）：馬上換（${show(log)}）`); }
{ const { log } = play(30, (n, t) => (t > 2 && t < 4.5 ? 0.024 : 1 / 60)); ok(!log.length, '打球中慢了兩秒就好了：死球時不降清晰度'); }
{ const { x, S } = world(); x.VM.on = false; for (let i = 0; i < 400; i++) x.step(0.026); ok(S.log.length > 0, '沒有比賽（練習）：照舊馬上換'); }
{ const { x, S } = world(); S.sets = 0; x.resize(); x.applyGameLite(); ok(S.sets === 0, '大小、清晰度都沒變：畫布不重設'); x.host.clientWidth = 700; x.resize(); ok(S.sets === 1 && x.renderer.domElement.width === 1225, '視窗大小變了：照舊重設一次'); }
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); }
console.log('PASS 手機換清晰度只在死球、吹哨前；真的很卡才馬上換；每次只重設畫布一次');

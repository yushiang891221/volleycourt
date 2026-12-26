// 體育館過年換裝（2026-12-24）：照台灣日期換上、收掉；只有「剛好多一分」才灑紙花，下一球開打就收；不開瀏覽器
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const real = fs.readFileSync(path.join(__dirname, '../src/gym/game/03-z-map-arena-ny.js'), 'utf8'), src = real.replace(/const ARENA_NY_LIVE = (true|false);/, 'const ARENA_NY_LIVE = true;');   // 日期照「正式站打開以後」檢查
const load = (hostname, search, now, code = src) => {
  const D = class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  const x = { location: { hostname, search }, URLSearchParams, Date: D, Math, ARENA: {}, VM: { on: true, phase: 'dead', sc: [0, 0] } }; vm.createContext(x);
  vm.runInContext(code + '\n;globalThis.API = { on: ARENA_NY_ON, tick: arenaNyTick };', x); return x;
};
const tw = (s) => Date.parse(s + '+08:00'), site = (s, h = 'playone.fyi', q = '') => load(h, q, tw(s)).API.on;
assert.equal(site('2027-01-27T23:59:59'), false, '1/27 還沒換'); assert.equal(site('2027-01-28T00:00:00'), true, '1/28 半夜換上');
assert.equal(site('2027-02-06T12:00:00'), true, '初一'); assert.equal(site('2027-02-21T23:59:59'), true, '2/21 最後一天'); assert.equal(site('2027-02-22T00:00:00'), false, '2/22 收掉');
assert.equal(site('2026-12-25T12:00:00', 'playone.fyi', '?ny=1'), false, '正式站不能用網址偷開'); assert.equal(site('2026-12-25T12:00:00', 'private-test.volleycourt-static.pages.dev'), false, '12-26 起測試站看平常的樣子'); assert.equal(site('2026-12-25T12:00:00', 'private-test.volleycourt-static.pages.dev', '?ny=1'), true, '測試站加參數看過年的');
assert.equal(site('2026-12-25T12:00:00', '127.0.0.1'), false, '本機平常不開'); assert.equal(site('2026-12-25T12:00:00', '127.0.0.1', '?ny=1'), true, '本機加參數才開');
// 12-24 使用者「這個先不能上正式」：開關沒打開時，正式站連過年那幾天也不能出現；測試站照樣看得到
if (/const ARENA_NY_LIVE = false;/.test(real)) { assert.equal(load('playone.fyi', '', tw('2027-02-06T12:00:00'), real).API.on, false, '正式站先不開'); assert.equal(load('private-test.volleycourt-static.pages.dev', '?ny=1', tw('2026-12-25T12:00:00'), real).API.on, true, '測試站加參數照開'); } else assert(/const ARENA_NY_LIVE = true;/.test(real));
console.log('PASS 日期：2027-01-28～02-21（台灣時間）自動換上、收掉');
const x = load('playone.fyi', '', tw('2027-02-06T12:00:00')), N = x.ARENA.ny = { t: -1, a: 1, sum: null, m: { visible: false, material: { uniforms: { uT: { value: 0 }, uA: { value: 1 } } } } }, run = (s) => { for (let i = 0; i < s * 60; i++) x.API.tick(1 / 60); };
x.VM.sc = [7, 5]; run(1); assert.equal(N.m.visible, false, '中途加入不灑');
x.VM.sc = [8, 5]; run(0.1); assert.equal(N.m.visible, true, '得分要灑'); run(7); assert.equal(N.m.visible, false, '灑完自己收');
x.VM.sc = [8, 6]; run(1); assert.equal(N.m.visible, true); x.VM.phase = 'rally'; run(0.4); assert.equal(N.m.visible, false, '下一球開打馬上收'); x.VM.phase = 'dead';
x.VM.sc = [0, 0]; run(0.5); assert.equal(N.m.visible, false, '重新開局不灑');
console.log('PASS 紙花：得分才灑、開打就收、中途加入和重新開局不灑');

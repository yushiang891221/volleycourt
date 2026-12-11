// 2026-12-12 使用者「提前跳 game、對方繼續打、被電腦接管，回來卻不能接手只能站旁邊看，電腦輸了還被扣分」（台北 7899050F：開賽座位沒有他）
// 一、server/rt/server.mjs rankedSeatAll：房主送來的座位少了配對名單上的真人 → 放回自己隊上（優先原位置、被占就第一個空位）；本來就在的不動
// 二、server/match/host.mjs：開賽時人不在 → 馬上電腦代打（不用等暫停）；他回來（room-match-sync）→ 換回本人
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8'), i = src.indexOf('function rankedSeatAll('), j = src.indexOf('\n}\n', i);
  const seatAll = new Function(src.slice(i, j + 3) + 'return rankedSeatAll;')();
  assert.deepEqual(seatAll([['a', null], [null, 'b']], [[null, 'a'], [null, null]]), [[null, 'a'], [null, 'b']], '7899050F：b 沒座位 → 放回原位置');
  assert.deepEqual(seatAll([['a', null], ['b', null]], [['a', null], [null, null]]), [['a', null], ['b', null]]);
  assert.deepEqual(seatAll([['a', 'c'], [null, null]], [['c', null], [null, null]]), [['c', 'a'], [null, null]], '原位置被隊友占了 → 第一個空位');
  assert.deepEqual(seatAll([['a', 'b'], [null, null]], [['b', 'a'], [null, null]]), [['b', 'a'], [null, null]], '都在：不動');

  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const out = [], subs = [], backs = [];
  const h = new MatchHost((t, d) => out.push([t, d]), () => {}); h.onSub = id => subs.push(id); h.onUnsub = id => backs.push(id);
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [[null, 'a'], [null, 'b']], names: { a: '甲', b: '乙' }, rules: { speed: 0.7 }, requireFrameAck: true });
  clearInterval(h.timer);
  h.subAi('b');   // server.mjs：開賽時 b 不在房間
  assert(h.g.VM.ai.has('b') && h.subbed.has('b') && subs[0] === 'b', '一開賽 b 就由電腦代打');
  assert(out.some(([t, d]) => t === 'vm' && d.e === 'sub' && d.id === 'b'), '告訴大家 b 是電腦');
  for (let k = 0; k < 60 * 8; k++) { T += 1000 / 60; h.frameAcks?.set('a', T); h.tick(); }
  assert(!h.paused, '不會因為 b 沒回畫格而暫停');
  const n = out.length; h.receive('room-match-sync', {}, 'b');
  assert(out.slice(n).some(([t, d]) => t === 'vm' && d.e === 'unsub' && d.id === 'b') && !h.g.VM.ai.has('b') && backs[0] === 'b', 'b 回來 → 換回本人');
  console.log('PASS rk-seat-all：配對名單上的真人一律有座位；開賽不在先電腦代打、回來換回本人');
})().catch(e => { console.error(e); process.exit(1); });

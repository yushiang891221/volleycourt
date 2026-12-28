// 12-28 一般模式打完（server.mjs rankedResult／casualResult）：不結算積分、不動電腦天梯、不記連輸，只記輸贏拿來挑對手
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../server/rt/server.mjs'), 'utf8').replace(/\r\n/g, '\n'), cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, a); return src.slice(i, j); };
(async () => {
  const { casualAfter } = await import(require('node:url').pathToFileURL(path.join(__dirname, '../server/shared/matchmaker.mjs')).href), hit = [], no = n => (...a) => { hit.push(n); return Promise.resolve(null); };
  const L = { data: { lossRun: { P1: 2 } }, save: () => hit.push('save'), sockets: () => [] };
  const code = cut('async function rankedResult', '\n// 配到一場');
  const f = new Function('L', 'casualAfter', 'againTeam', 'againFinish', 'againCheck', 'AGAIN_MS', 'settleRanked', 'cast', 'cups', 'ladder', 'console', code + ';return rankedResult')(L, casualAfter, (rk, id) => { const i = rk.plan.picks.indexOf(id); return i < 0 ? -1 : i < 4 ? 0 : 1; }, () => {}, () => {}, 1, no('settle'), no('cast'), { finish: no('cup') }, { apply: no('ladder') }, { log() {}, warn() {} });
  const rk = { plan: { count: 4, casual: 1, picks: ['a', 'b', null, null, 'c', 'd', null, null] }, byId: new Map([['a', 'P1'], ['b', 'P2'], ['c', 'P3'], ['d', 'P4']]) };
  await f('R', rk, { six: true, sc: [15, 9], sets: [1, 0] }, new Set(), null, new Set(['d']));
  assert.deepEqual(hit, ['save'], '不結算積分、不動電腦天梯'); assert.deepEqual(L.data.lossRun, { P1: 2 }, '積分賽的連輸不動');
  const B = L.data.casual; assert.deepEqual([B.P1.w, B.P2.w, B.P3.w, B.P3.l], [1, 1, 0, 1]); assert.equal(B.P4, undefined, '打完還是電腦代打的不記'); assert.ok(rk.result, '打完可以跟隊友繼續');
  await f('R', rk, { six: true, sc: [15, 9], sets: [1, 0] }, new Set()); assert.equal(B.P1.g, 1, '同一場只記一次');
  // 分出勝負後才離開（後來也變成電腦代打）：輸贏照記；戰績只送整場那一筆，不同一秒送兩筆（12-28 正式站第一場）
  await f('R2', { ...rk, reported: false, result: null }, { six: true, sc: [15, 10], sets: [1, 0] }, new Set(), new Map([['d', 'P4']]), new Set(['d'])); assert.equal(B.P4.l, 1, '分出勝負後才離開的照記');
  {
    const U = '00000000-0000-4000-8000-00000000000', full = [], part = [], rec = new Function('recorded', 'saveMatchBoard', 'boardFor', 'recordFor', 'recordMatchFor', 'recordPartial', 'HOST_ID', 'console', cut('function partialFromResult', '\n// 2026-12-09') + cut('function serverRecord', '\n// ---- 大廳') + ';return serverRecord');
    const S = rec(new Map(), () => {}, () => {}, (d, id) => ({ id }), p => { full.push(p.slice(-1)); return Promise.resolve({}); }, p => { part.push(p.slice(-1)); return Promise.resolve({}); }, 'h', { log() {}, warn() {} });
    const perf = { a: {}, b: {}, c: {} }, byId = new Map([['a', U + 1], ['b', U + 2], ['c', U + 3]]), ws = (id, n) => ({ readyState: 1, send() {}, meta: { id, player: U + n } });
    S('R', { id: 'm1', perf }, new Set([ws('a', 1)]), { byId, subbed: new Set(['b', 'c']), late: new Map([['b', U + 2]]) }); assert.deepEqual([full, part], [['1', '2'], ['3']], '打完才離開＝整場一筆；中途離開＝只記做到的');
    full.length = part.length = 0; S('R', { id: 'm2', perf }, new Set([ws('b', 2)]), { byId, subbed: new Set(['b']), late: new Map([['b', U + 2]]) }); assert.deepEqual([full, part], [[], ['2']], '又回來、還是電腦代打：不會兩筆都沒有');
  }
  assert.match(src, /rk: rk && !rk\.cup && !rk\.plan\.casual \? name : null/, '對戰紀錄不連到積分');
  console.log('PASS casual-result');
})().catch(e => { console.error(e); process.exit(1); });

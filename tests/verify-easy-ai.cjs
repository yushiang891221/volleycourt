'use strict';
// 12-23 使用者「有人覺得對面的 AI 還是太強了」→「積分賽改弱，然後自訂要新增新手等級，然後訪客模式比賽的 AI 要把球速改到最慢」「但是訪客打是正常的」
//   1. 積分賽 1000 分以下對手電腦再變弱、越低越弱；連輸 3 場真的用最弱（12-13 重排曲線後曾經永遠是 0，等於沒變弱）
//   2. 自訂房間選「新手」：真人的電腦隊友球友級、對面電腦新手再弱 0.3；別的等級、有真人對手、積分賽都不受影響
//   3. 體驗場對面的電腦（a.slow）扣球、發球都很慢；整場球速沒動，所以真人打的不變
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), load = (f) => import(pathToFileURL(path.join(root, f)).href);
(async () => {
  const M = await load('server/shared/matchmaker.mjs'), { applyRookie } = await load('engine/ai-brain.js'), { createGameCore } = await load('server/match/game-core.mjs');
  for (let r = 0, last = 9; r <= 1000; r += 50) { const k = M.rookieFor(r); assert(k <= last); last = k; }
  assert(M.rookieFor(500) >= 0.2 && M.rookieFor(500) <= 0.4); assert.equal(M.rookieFor(1000), 0); assert.equal(M.rookieFor(6000), 0); assert.equal(M.rookieFor(NaN), M.rookieFor(500));
  assert.equal(M.rookieFor(900, true), 1, '連輸 3 場用最弱'); assert(read('server/rt/server.mjs').includes('mateUp[t] || extra?.cup ? 0 : rookieFor(r, easy[1 - t])'), '連輸的那隊，對面用最弱；盃賽不變弱');
  { const L = { speed: 4.2, react: 0.3, passErr: 0.22, setErr: 0.11, spike: [12, 15], out: 0.03, net: 0.015, tip: 0.15, miss: 0.04, blockSkill: 0.4, judge: 0.75, aim: 0, serve: { float: 0.3 } }, W = applyRookie(L, 1);
    assert(W.speed < L.speed * 0.7 && W.react > 0.6 && W.spike[1] < 11, '弱在跑慢、反應慢、球輕'); assert(W.miss <= 0.12 && W.out + W.net < 0.1, '不靠一直失誤（使用者 12-13）'); }
  console.log('PASS 積分賽低分電腦變弱、連輸 3 場最弱');

  const venue = read('server/match/venue-bs-shenjing.json');
  function start(rules, seats, n = 2) {
    let clock = 100000; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 11;
    for (const id of seats.flat()) if (id) g.NET.peers.set(id, { x: 0, z: 0, ball: null });
    const c = g.state.items.find((i) => i.type === 'vb'); g.vmApplyRoomRules({ to: 15, bestOf: 1, ...rules });
    if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    return { g, tick: () => { clock += 1000 / 60; g.step(1 / 60); } };
  }
  const ais = (o, t) => [...o.g.VM.ai.values()].filter((a) => a.team === t), A = [['m', null], [null, null]];
  for (const n of [2, 6]) { const s = [['m', ...Array(n - 1).fill(null)], Array(n).fill(null)], o = start({ lv: 1 }, s, n);
    assert(ais(o, 0).length === n - 1 && ais(o, 0).every((a) => a.lv === 2 && !(a.rk > 0)), `${n} 對 ${n}：隊友強一級`); assert(ais(o, 1).length === n && ais(o, 1).every((a) => a.rk === 0.3 && a.lv === 1), `${n} 對 ${n}：對手再弱一點`); }
  for (const [why, r, s] of [['高手', { lv: 3 }, A], ['兩邊都有真人', { lv: 1 }, [['m', null], ['q', null]]], ['積分賽', { lv: 1, bots: { ai1: { name: 'x', lv: 1 } } }, A]]) {
    const o = start(r, s); assert([...o.g.VM.ai.values()].every((a) => !(a.rk > 0) && a.lv !== 2), why + '：不受影響'); }
  for (const f of ['js/room-options.js', 'js/room-flow-ui.js']) assert(/\[3, ?'高手'\], ?\[1, ?'新手'\]\]/.test(read(f)), f + ' 有新手可以選');
  console.log('PASS 自訂房間新手等級');

  function speeds(slow) {   // 每次電腦發球、扣球出手那一格的球速（m/s）
    const o = start({ lv: 3 }, [[null, null], [null, null]]), V = o.g.VM, out = { serve: [], spike: [] };
    for (const a of V.ai.values()) { a.lv = 1; a.slow = slow; }
    for (let i = 0; i < 60 * 600 && V.phase !== 'over'; i++) { const ph = V.phase, hit = new Map([...V.ai.values()].map((a) => [a, a.swingT])); o.tick();
      for (const a of V.ai.values()) if (a.pose === 4 && a.swingT > hit.get(a) && a.swingT > 0.3 && V.ball) { const v = V.ball.v; out[ph === 'serve' ? 'serve' : 'spike'].push([v.length(), V.ball.shot]); } }
    return { serve: out.serve.map((x) => x[0]), spike: out.spike.filter((x) => x[1] === 'hard').map((x) => x[0]) };
  }
  const slow = speeds(true), norm = speeds(false), avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`扣球 ${(avg(slow.spike) * 3.6).toFixed(0)} km/h（原本 ${(avg(norm.spike) * 3.6).toFixed(0)}）、發球 ${(avg(slow.serve) * 3.6).toFixed(0)} km/h（原本 ${(avg(norm.serve) * 3.6).toFixed(0)}）；${slow.serve.length} 球發球、${slow.spike.length} 球扣球`);
  assert(slow.serve.length > 4 && slow.spike.length > 20 && norm.spike.length > 20, '真的有打到'); assert(Math.max(...slow.spike) < 10.5, '扣球都很慢'); assert(avg(slow.spike) < avg(norm.spike) * 0.8 && avg(slow.serve) < avg(norm.serve));
  const T = read('src/gym/game/13-z-trial.js'); assert(/for \(const a of VM\.ai\.values\(\)\) a\.slow = a\.team === 1;/.test(T)); assert(!/VB\.ts\s*=/.test(T), '不能用整場球速調慢：訪客自己打的要正常');
  assert(!/\.slow\b/.test(read('src/gym/game/11-volley-control.js')), '真人的擊球不看 slow');
  console.log('PASS 體驗場電腦球速最慢、真人不變');
})().catch((e) => { console.error(e); process.exit(1); });

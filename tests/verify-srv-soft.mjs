// 12-26 伺服器裁判遇到小錯不停整場（79ed446d：真人蹲著舉球，更新人形那步出錯，整場積分賽停掉不計分）
//   一格六步各自故意弄錯：體力、別人的畫面、表情 → 只略過那一步，比賽和球照走、寫紀錄；判定、球、送畫格 → 照舊停場並通知
import assert from 'node:assert/strict';
import { MatchHost } from '../server/match/host.mjs';
const real = performance.now.bind(performance); let skew = 5000; performance.now = () => real() + skew;   // 自己撥時鐘：不用真的等
const boom = (k) => () => { throw new Error('故意弄錯 ' + k); };
function open(ids = ['p1', 'p2']) {
  const out = [], log = [], warn = [];
  const h = new MatchHost((t, d) => out.push([t, d]), (...a) => log.push(a.join(' ')), (...a) => warn.push(a));
  h.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, seats: [[ids[0], null], [ids[1], null]], rules: { speed: 0.7 } });
  clearInterval(h.timer); h.timer = 1;   // 自己一格一格叫；timer 留著＝還在比賽（running）
  const st = (id, more) => { const t = h.g.VM.team[0].includes(id) ? 0 : 1, [x, z] = h.g.vmW(h.g.vmSide(t) * 4.5, 0); h.receive('st', { x, z, y: 0, yaw: 0, p: 0, ...more }, id); };
  const run = (n, more) => { for (let i = 0; i < n; i++) { skew += 1000 / 60; if (i % 4 === 0) for (const id of ids) st(id, more?.[id]); h.tick(); if (!h.timer) return i + 1; } return n; };
  run(30);
  return { h, g: h.g, out, log, warn, run, failed: () => out.some(([t]) => t === 'srv-fail'), frames: () => out.filter(([t]) => t === 'match-frame').length };
}
// 放一顆飛著的球：略過的那一步不能讓球停在空中
function fly(m) {
  const g = m.g, G = g.VM.ai.values().next().value.av.g, o = new G.constructor(), V = G.position.constructor; o.position.set(-3, 4, -3);
  const b = { m: o, v: new V(0.5, 6, 0.5), rest: 0 };
  g.balls.push(b); g.VM.ball = b; return b;
}
const getter = (o, k, f) => Object.defineProperty(o, k, { configurable: true, get: f, set() {} });
const SOFT = {
  sta: ['體力', (m) => getter(m.g.walk, 'vel', () => { if (/staTick/.test(new Error().stack)) boom('體力')(); return [0, 0]; })],
  net: ['連線畫面', (m) => getter(m.g.NET, 'pingT', boom('連線'))],
  peer: ['別人的畫面', (m) => getter(m.g.NET.peers.get('p1'), 'av', boom('人形'))],
  emo: ['表情', (m) => { m.g.EMO.hi5 = { [Symbol.iterator]: boom('表情'), values: () => [], get: () => null, has: () => false, delete() {}, set() {}, size: 0 }; }]
};
for (const [k, [name, hurt]] of Object.entries(SOFT)) {
  const m = open(); hurt(m); assert.throws(() => m.g.hostStep(1 / 60), /故意弄錯/, name + '：直接叫 hostStep（檢查用的）一定要丟出來，不能默默吞掉');
  const b = fly(m), y = b.m.position.y, t = m.g.VM.t, f = m.frames();
  m.run(12); assert(Math.abs(b.m.position.y - y) > 0.2, name + '出錯時球要照飛');
  m.run(588);   // 連錯 10 秒
  assert(m.h.timer && !m.failed(), name + '出錯：比賽不能停、不能通知出錯'); assert(m.g.VM.t - t > 9.5, name + '出錯：比賽時間照走 ' + (m.g.VM.t - t)); assert(m.frames() - f > 15, name + '出錯：比賽畫格照送');
  const w = m.warn.filter(a => String(a[0]).includes('小錯略過（' + name)); assert.equal(w.length, 1, name + '：同一種錯進錯誤紀錄一次、不能沒有 ' + JSON.stringify(m.warn.map(a => a[0])));
  assert(w[0][1] instanceof Error && /故意弄錯/.test(w[0][1].stack), '錯誤紀錄要帶哪裡出錯');
  assert(m.h.softs.get([...m.h.softs.keys()][0]) >= 590, name + '：之後只計次'); m.h.stop();
  assert(m.log.some(l => l.startsWith('soft errors') && l.includes('故意弄錯')), name + '：比賽停的時候寫總數');
}
{ // 一個人的畫面壞掉，不影響另一個人
  const m = open(); SOFT.peer[1](m); const q = m.g.NET.peers.get('p2'), x = q.x; m.run(90, { p2: { x: x + 1.5 } });
  assert(Math.abs(q.x - x) > 1, 'p1 壞掉時 p2 的位置照樣更新 ' + (q.x - x)); m.h.stop();
}
{ // 位置還沒算出來就出錯：裁判用的位置要跟著他最後送來的走（站位犯規、同時碰球靠它），不能凍住；別人照常
  const m = open(), p = m.g.NET.peers.get('p1'), q = m.g.NET.peers.get('p2'), x = p.x, z = p.z, qx = q.x;
  Object.defineProperty(p, 'keyPose', { configurable: true, get: () => null, set: boom('算位置之前') });
  assert.throws(() => m.g.hostStep(1 / 60), /故意弄錯/, '沒給 soft 照樣丟出來');
  m.run(90, { p1: { x: x + 1.5, z: z + 1 }, p2: { x: qx + 1.5 } });
  assert(Math.abs(p.x - x - 1.5) < 1e-6 && Math.abs(p.z - z - 1) < 1e-6, '位置跟著最後送來的 ' + [p.x - x, p.z - z]); assert(Math.abs(q.x - qx) > 1, '別人照常更新');
  assert(m.h.timer && !m.failed() && m.warn.length === 1); m.h.stop();
}
const HARD = {
  '判定': (m) => { m.g.VM.next = { at: 0, fn: boom('判定') }; },
  '球': (m) => { fly(m); getter(m.g.VM.ball, 'v', boom('球')); },
  '送畫格': (m) => { m.g.VM.wire.history = { push: boom('送畫格'), length: 0 }; fly(m); }
};
for (const [name, hurt] of Object.entries(HARD)) {
  const m = open(), sc = [...m.g.VM.sc]; hurt(m); const n = m.run(60);
  assert(!m.h.timer && n <= 2, name + '出錯：照舊馬上停場'); assert.equal(m.out.filter(([t]) => t === 'srv-fail').length, 1, name + '出錯：通知大家一次');
  assert(!m.out.some(([t, d]) => t === 'vm' && d?.e === 'result') && !m.h.result, name + '出錯：沒有結算＝不計分'); assert.deepEqual([...m.g.VM.sc], sc, name + '出錯：比分不動');
  assert(m.warn.some(a => String(a[0]).includes('出錯停場') && /故意弄錯/.test(a[1].message)), name + '出錯：要進錯誤紀錄'); assert.equal(m.warn.filter(a => String(a[0]).includes('小錯')).length, 0);
}
{ // 正常打不能有任何小錯；真人每種姿勢也不行（保護不能把真的錯藏起來）
  const m = open(); for (let p = 0; p <= 40; p++) for (const rt of [undefined, 0.5, 1]) m.run(4, { p1: { p, rt } });
  assert.deepEqual([...m.h.softs], [], '正常打不能有小錯'); assert.deepEqual(m.warn, []); m.h.stop();
}
{ // 每次訊息都不一樣也不會灌爆紀錄
  const m = open(); let i = 0; getter(m.g.NET, 'pingT', () => { throw new Error('第 ' + (++i) + ' 次'); }); m.run(100); assert.equal(m.warn.length, 20); assert.equal(m.h.softMore, 80); m.h.stop();
}
console.log('PASS 體力、別人的畫面、表情出錯只略過那一步並寫紀錄；判定、球、送畫格出錯照舊停場、不計分');
process.exit(0);

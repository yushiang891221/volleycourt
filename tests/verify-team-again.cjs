// 2026-12-09 積分賽打完「跟隊友繼續／離開隊伍」：server/rt/server.mjs 的 againVote／againCheck／againResolve（抽出來配假的房間、隊伍跑）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'server/rt/server.mjs'), 'utf8');
const body = src.slice(src.indexOf('const AGAIN_MS'), src.indexOf('// 比賽是不是已經分出勝負'));
assert(body.includes('function againResolve'), '找得到投票程式');
function setup() {
  const log = { cast: [], form: [], drop: [], sent: [] };
  const rankedRooms = new Map(), hosts = new Map(), HOST_ID = 'srv';
  const parties = { formTeam: (list, mode) => { log.form.push([list.map(x => x.id), mode]); return { leader: list[0].player }; }, drop: p => log.drop.push(p), partyOf: () => null };
  const cast = (set, ws, m) => log.cast.push(m.d);
  const f = new Function('rankedRooms', 'hosts', 'parties', 'cast', 'HOST_ID', body + '; return { againVote, againCheck, againResolve, againTeam };')(rankedRooms, hosts, parties, cast, HOST_ID);
  const ws = id => ({ readyState: 1, meta: { id }, send: s => log.sent.push([id, JSON.parse(s).d]) });
  const set = new Set(['a', 'b', 'c', 'x', 'y'].map(ws));
  const rk = { plan: { count: 3, picks: ['a', 'b', 'c', 'x', 'y', null], names: { a: '甲', b: '乙', c: '丙' } }, byId: new Map(['a', 'b', 'c', 'x', 'y'].map(id => [id, 'P' + id])) };
  rankedRooms.set('R', rk);
  const of = id => [...set].find(o => o.meta.id === id);
  return { f, log, rk, set, of, hosts };
}
{ // 1. 結算前就按：先記著，結算出來才決定；同隊都選好立刻決定
  const { f, log, rk, set, of } = setup();
  f.againVote('R', set, of('a'), { go: 1 });
  assert.deepEqual(log.cast.at(-1), { votes: { a: true } }, '廣播誰選了什麼');
  rk.result = { sc: [25, 20] }; f.againCheck('R', set, rk, 0);
  assert.equal(log.form.length, 0, '同隊還有人沒選：先等');
  f.againVote('R', set, of('b'), { go: 1 }); assert.equal(log.form.length, 0, '丙還沒選');
  f.againVote('R', set, of('c'), { go: 0 });
  assert.deepEqual(log.form, [[['a', 'b'], '6v6']], '甲乙組隊（3 人制用 6v6 隊伍）');
  assert.deepEqual(log.drop, ['Pc'], '按離開的移出隊伍');
  assert.deepEqual(log.sent.map(([id, d]) => [id, d.party, d.leader]), [['a', true, true], ['b', true, false]], '通知繼續的人、第一個按的當隊長');
  f.againVote('R', set, of('a'), { go: 0 }); assert.equal(log.drop.length, 1, '決定後不能再改');
  // 另一隊（x、y）不受影響
  assert.equal(log.sent.some(([id]) => id === 'x'), false);
}
{ // 2. 只有一個人要繼續 → 不組隊，通知他自己回大廳
  const { f, log, rk, set, of } = setup(); rk.result = {};
  f.againVote('R', set, of('x'), { go: 1 }); f.againVote('R', set, of('y'), { go: 0 });
  assert.equal(log.form.length, 0); assert.deepEqual(log.sent, [['x', { party: false, leader: false, mode: '6v6' }]]); assert.deepEqual(log.drop, ['Py']);
}
{ // 3. 沒選就關掉：不用等他；沒選的人隊伍照舊（不移出）
  const { f, log, rk, set, of } = setup(); rk.result = {};
  f.againVote('R', set, of('a'), { go: 1 }); f.againVote('R', set, of('b'), { go: 1 });
  set.delete(of('c')); f.againCheck('R', set, rk, 0);
  assert.deepEqual(log.form, [[['a', 'b'], '6v6']], '丙關掉了：甲乙直接組隊'); assert.deepEqual(log.drop, [], '沒選的不移出');
}
{ // 4. 時間到（againResolve）：沒選的不算繼續；被電腦接手的人不能投
  const { f, log, rk, set, of, hosts } = setup(); rk.result = {};
  hosts.set('R', { subbed: new Set(['b']) });
  f.againVote('R', set, of('a'), { go: 1 }); f.againVote('R', set, of('b'), { go: 1 });
  f.againResolve('R', set, rk, 0);
  assert.equal(log.form.length, 0, '乙被電腦接手（中離）不算'); assert.deepEqual(log.sent, [['a', { party: false, leader: false, mode: '6v6' }]]);
}
{ // 12-11：重送的票回他目前大家的選擇；已經決定了才選繼續 → 馬上回他（不讓他一直等）
  const { f, log, rk, set, of } = setup();
  f.againVote('R', set, of('a'), { go: 1 }); log.sent.length = 0;
  f.againVote('R', set, of('a'), { go: 1 });
  assert.deepEqual(log.sent, [['a', { votes: { a: true } }]], '重送：只回他一個人大家的選擇');
  rk.result = { sc: [25, 20] }; f.againResolve('R', set, rk, 0); log.sent.length = 0;
  f.againVote('R', set, of('b'), { go: 1 });
  assert.deepEqual(log.sent, [['b', { party: false, leader: false, late: true, mode: '6v6' }]], '太晚選繼續：馬上通知回大廳');
}
console.log('PASS team-again：等同隊都選好、按離開移出、單人不組隊、關掉的不用等、時間到照當下決定');

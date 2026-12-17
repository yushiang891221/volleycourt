// 12-17 辦比賽（server/shared/cup.mjs）：時間到提醒報到、報到截止分隊（蛇形、前 12 人、人不夠取消）、開賽開房帶人進場、
//   伺服器重開後接得下去（1 小時內重開房、超過取消）、打完記冠亞軍（只算有上場的人）、記結果失敗下次補記
import assert from 'node:assert/strict';
import { createCups, snakeTeams, pickPlayers } from '../server/shared/cup.mjs';

const MIN = 60e3, T0 = Date.parse('2026-12-20T12:00:00Z');   // 開賽時間
let clock = 0;
const U = (i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
const mkCup = (over = {}) => ({ id: 7, name: '試辦盃', title: '試辦盃冠軍', status: 'open', starts_at: new Date(T0).toISOString(), checkin_min: 30, min_humans: 4, score_to: 25, best_of: 3, entries: [], ...over });
const entry = (i, checked, at = i) => ({ u: U(i), name: '球員' + i, at: new Date(T0 - 3 * 3600e3 + at * 1000).toISOString(), checked, side: null });

function setup(cupsFn) {
  const calls = [], pushes = [], rooms = new Set();
  let cur = cupsFn();
  const deps = {
    now: () => clock, log() {},
    rpc: async (fn, a) => {
      calls.push([fn, a]);
      if (fn === 'cup_server_list') return cur;
      if (fn === 'cup_set_teams') { cur = cur.map((c) => c.id === a.p_id ? { ...c, status: 'teams', teams: { a: a.p_a, b: a.p_b } } : c); return true; }
      if (fn === 'cup_set_playing') { cur = cur.map((c) => c.id === a.p_id ? { ...c, status: 'playing', room: a.p_room } : c); return true; }
      if (fn === 'cup_cancel') { cur = cur.filter((c) => c.id !== a.p_id); return null; }
      if (fn === 'cup_finish') { if (deps.failFinish) { deps.failFinish--; throw new Error('網路斷了'); } cur = cur.filter((c) => c.id !== a.p_id); return 1; }
      return null;
    },
    ratingsOf: async (ids) => new Map(ids.map((u) => [u, { rating: 1000 + Number(u.slice(-4)) * 100 }])),
    openRoom: (cup, teams) => { const code = 'ROOM' + (rooms.size + 1); rooms.add(code); deps.opened = { cup, teams }; return { code, forPlayer: (p) => ({ room: code, me: 'q' + p.slice(-2), plan: { cup: { id: cup.id } } }) }; },
    hasRoom: (code) => rooms.has(code),
    push: (u, m) => pushes.push([u, m]),
  };
  return { deps, calls, pushes, rooms, cur: () => cur, set: (v) => { cur = v; } };
}

// 蛇形分隊、前 12 人
{
  const T = snakeTeams([1, 2, 3, 4, 5, 6, 7, 8].map((r) => ({ rating: r * 100 })));
  assert.deepEqual(T.map((t) => t.map((p) => p.rating / 100)), [[8, 5, 4, 1], [7, 6, 3, 2]], '蛇形：兩隊實力接近');
  const { play, bench } = pickPlayers([...Array(14)].map((_, i) => entry(14 - i, i !== 3, 14 - i)));
  assert.equal(play.length, 12); assert.equal(bench.length, 1, '13 人報到：12 上場 1 候補');
  assert.equal(play[0].name, '球員1', '照報名先後');
}

// 一整場：報到提醒 → 截止分隊 → 開賽開房 → 打完
{
  const E = [...Array(13)].map((_, i) => entry(i + 1, i < 2));   // 13 人報名，只有 2 人先報到
  const S = setup(() => [mkCup({ entries: E })]); const C = createCups(S.deps);
  clock = T0 - 40 * MIN; await C.tick(true);
  assert.equal(S.pushes.length, 0, '報到還沒開放不提醒');
  clock = T0 - 30 * MIN; await C.tick(true);
  assert.equal(S.pushes.length, 11, '報到開放：提醒還沒報到的 11 人');
  assert.ok(S.pushes.every(([, m]) => m.k === 'cup' && m.e === 'checkin'));
  await C.tick(true); assert.equal(S.pushes.length, 11, '同一次提醒只送一次');
  clock = T0 - 10 * MIN; await C.tick(true);
  assert.equal(S.pushes.length, 22, '開賽前 10 分鐘再提醒一次');
  // 大家報到了（第 13 人沒報到）
  S.set(S.cur().map((c) => ({ ...c, entries: c.entries.map((e, i) => ({ ...e, checked: i < 12 })) })));
  clock = T0 - 5 * MIN; await C.tick(true);
  const st = S.calls.find(([f]) => f === 'cup_set_teams')[1];
  assert.equal(st.p_a.length, 6); assert.equal(st.p_b.length, 6, '12 人分成 6 對 6');
  assert.ok(!st.p_a.includes(U(13)) && !st.p_b.includes(U(13)), '沒報到的沒上場');
  assert.equal(S.cur()[0].status, 'teams');
  clock = T0 - 1 * MIN; await C.tick(true);
  assert.ok(!S.deps.opened, '還沒開賽不開房');
  const before = S.pushes.length;
  clock = T0; await C.tick(true);
  assert.equal(S.deps.opened.teams.flat().length, 12, '開賽：12 人進房');
  assert.equal(S.cur()[0].status, 'playing'); assert.equal(S.cur()[0].room, 'ROOM1');
  const found = S.pushes.slice(before).filter(([, m]) => m.k === 'mm-found');
  assert.equal(found.length, 12, '把 12 人帶進場（mm-found）');
  await C.tick(true); assert.equal(S.rooms.size, 1, '房間還在就不重開');

  // 打完：白隊（第 1 隊）2：1 贏；橘隊有一人從沒進房
  const pl = S.cur()[0], picks = [...pl.teams.a, ...pl.teams.b].map((u) => 'q' + u.slice(-2));
  const rk = { cup: { id: 7, name: '試辦盃', title: '試辦盃冠軍' }, plan: { count: 6, picks }, byId: new Map(picks.map((id, i) => [id, [...pl.teams.a, ...pl.teams.b][i]])), came: new Set(picks.slice(1)) };
  S.deps.failFinish = 1;
  const r = await C.finish('ROOM1', rk, { six: true, sets: [1, 2], sc: [20, 25] });
  assert.equal(r.saved, false, '第一次寫入失敗');
  assert.equal(Object.keys(r.list).length, 11, '從沒進房的人沒有結果');
  assert.equal(r.list[picks[6]].place, 1); assert.equal(r.list[picks[6]].title, '試辦盃冠軍', '白隊冠軍＋稱號');
  assert.equal(r.list[picks[2]].place, 2); assert.equal(r.list[picks[2]].title, '', '橘隊亞軍沒有稱號');
  const fin = S.calls.filter(([f]) => f === 'cup_finish');
  assert.equal(fin[0][1].p_win, 1); assert.equal(fin[0][1].p_played.length, 11);
  await C.tick(true);
  assert.equal(S.calls.filter(([f]) => f === 'cup_finish').length, 2, '下次讀盃賽時補記結果');
  assert.equal(S.cur().length, 0, '補記成功就結束');
}

// 報到人數不夠 → 取消
{
  const S = setup(() => [mkCup({ entries: [entry(1, true), entry(2, true), entry(3, true), entry(4, false)] })]); const C = createCups(S.deps);
  clock = T0 - 5 * MIN; await C.tick(true);
  const c = S.calls.find(([f]) => f === 'cup_cancel'); assert.ok(c, '3 人報到、下限 4 人 → 取消'); assert.equal(c[1].p_why, '報到人數不夠');
  assert.equal(S.pushes.filter(([, m]) => m.e === 'update').length, 4, '通知所有報名的人');
}

// 伺服器重開：比賽中的房間不見了 → 1 小時內重開一間；超過 1 小時取消
{
  const base = mkCup({ status: 'playing', room: 'OLD', teams: { a: [U(1), U(2)], b: [U(3), U(4)] }, entries: [1, 2, 3, 4].map((i) => ({ ...entry(i, true), side: i < 3 ? 0 : 1 })) });
  let S = setup(() => [base]), C = createCups(S.deps);
  clock = T0 + 20 * MIN; await C.tick(true);
  assert.equal(S.rooms.size, 1, '重開一間'); assert.equal(S.deps.opened.teams[0].length, 2);
  S = setup(() => [base]); C = createCups(S.deps);
  clock = T0 + 70 * MIN; await C.tick(true);
  assert.equal(S.rooms.size, 0, '超過 1 小時不重開'); assert.equal(S.calls.find(([f]) => f === 'cup_cancel')[1].p_why, '比賽中斷');
}

// 平常每分鐘才讀一次；快到關鍵時間（前後 90 秒）每 15 秒
{
  const S = setup(() => [mkCup({ entries: [entry(1, false)] })]); const C = createCups(S.deps);
  const reads = () => S.calls.filter(([f]) => f === 'cup_server_list').length;
  clock = T0 - 120 * MIN; await C.tick(); clock += 20e3; await C.tick();
  assert.equal(reads(), 1, '離關鍵時間很遠：20 秒內不再讀');
  clock = T0 - 30 * MIN - 60e3; await C.tick(); clock += 20e3; await C.tick();
  assert.equal(reads(), 3, '報到開放前後：每 15 秒讀');
}
console.log('PASS 辦比賽伺服器：報到提醒兩次、截止蛇形分隊 6 對 6、人不夠取消、開賽帶 12 人進場、重開接得下去、冠亞軍只算有上場的、記結果失敗會補記');

// 12-17 辦比賽（server/shared/cup.mjs）：提醒報到、報到截止棄權＋抽籤排賽程（輪空）、開賽每場開房帶人進場、
//   一場打完贏的隊進下一格、兩場都打完等 1 分鐘開下一場、決賽記冠亞軍（只算有上場的人）、伺服器重開接得下去、存檔失敗下次補存
import assert from 'node:assert/strict';
import { createCups, seedOrder, drawBracket, closeSignup, roundName, letter, NEXT_GAP, matchLabel, podiumOf } from '../server/shared/cup.mjs';
import * as PD from '../js/cup-podium.js';

const MIN = 60e3, T0 = Date.parse('2026-12-20T12:00:00Z');   // 開賽時間
let clock = 0;
const U = (i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`;
const mkCup = (over = {}) => ({ id: 7, name: '試辦盃', title: '試辦盃冠軍', status: 'open', starts_at: new Date(T0).toISOString(), checkin_min: 30, min_humans: 3, max_teams: 8, score_to: 25, best_of: 3, entries: [], ...over });
const entry = (i, team, checked = true) => ({ u: U(i), name: '球員' + i, team, at: new Date(T0 - 3 * 3600e3 + i * 1000).toISOString(), checked, look: 'look' + i });

// 籤位、輪名
assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
assert.deepEqual(seedOrder(2), [1, 2]);
assert.deepEqual([0, 1, 2, 3].map((r) => roundName(r, 4)), ['預賽', '複賽', '準決賽', '決賽']);
assert.deepEqual([0, 1].map((r) => roundName(r, 2)), ['準決賽', '決賽']);
assert.equal(letter(0), 'A'); assert.equal(letter(15), 'P');
{ // 5 隊 → 8 籤、3 場輪空，輪空的隊直接進下一輪；每支隊伍剛好出現一次
  const br = drawBracket([0, 1, 2, 3, 4], [], () => 0.5);
  assert.equal(br.size, 8); assert.equal(br.rounds.length, 3);
  assert.equal(br.rounds[0].filter((m) => m.st === 'bye').length, 3, '3 場輪空');
  const first = br.rounds[0].flatMap((m) => [m.a, m.b]).filter((t) => t != null).sort();
  assert.deepEqual(first, [0, 1, 2, 3, 4]);
  for (const [i, m] of br.rounds[0].entries()) if (m.st === 'bye') assert.equal(br.rounds[1][i >> 1][i & 1 ? 'b' : 'a'], m.w, '輪空的隊進下一格');
  assert.equal(br.rounds[1].filter((m) => m.a >= 0 && m.b >= 0).length, 1, '第二輪有一場兩隊都是輪空上來的');
  const b2 = drawBracket([3, 5], [1], () => 0.1); assert.equal(b2.rounds.length, 1); assert.deepEqual(b2.out, [1]);
}
{ // 報到截止：每隊報到至少 3 人才能比
  const c = mkCup({ entries: [...[0, 1, 2].map((i) => entry(i, 0)), entry(3, 1), entry(4, 1), entry(5, 1, false), ...[6, 7, 8, 9].map((i) => entry(i, 2))] });
  const r = closeSignup(c, () => 0);
  assert.deepEqual(r.ok, [0, 2]); assert.deepEqual(r.out, [1], 'B 隊只報到 2 人：棄權'); assert.ok(r.bracket);
  assert.equal(closeSignup(mkCup({ entries: [0, 1, 2].map((i) => entry(i, 0)) })).bracket, null, '只有一隊不能比');
}

function setup(cupsFn) {
  const calls = [], pushes = [], rooms = new Map();
  let cur = cupsFn();
  const deps = {
    now: () => clock, log() {}, rand: () => 0.5,
    rpc: async (fn, a) => {
      calls.push([fn, a]);
      if (fn === 'cup_server_list') return JSON.parse(JSON.stringify(cur.map(({ entries, ...c }) => c)));   // 跟資料庫一樣：清單不帶名單
      if (fn === 'cup_server_entries') return JSON.parse(JSON.stringify(cur.find((c) => c.id === a.p_id)?.entries || []));
      if (fn === 'cup_set_bracket') { if (deps.failSave) { deps.failSave--; throw new Error('網路斷了'); } cur = cur.map((c) => (c.id === a.p_id ? { ...c, status: a.p_status, bracket: JSON.parse(JSON.stringify(a.p_bracket)) } : c)); return true; }
      if (fn === 'cup_cancel') { cur = cur.filter((c) => c.id !== a.p_id); return null; }
      if (fn === 'cup_finish') { if (deps.failFinish) { deps.failFinish--; throw new Error('網路斷了'); } cur = cur.filter((c) => c.id !== a.p_id); return 1; }
      return null;
    },
    ratingsOf: async (ids) => new Map(ids.map((u) => [u, { rating: 1000 }])),
    openRoom: (cup, teams, m) => { const code = 'ROOM' + (rooms.size + 1); rooms.set(code, { cup, teams, m }); return { code, forPlayer: (p) => ({ room: code, me: 'q' + p.slice(-2), plan: { cup: { id: cup.id } } }) }; },
    hasRoom: (code) => rooms.has(code),
    push: (u, m) => pushes.push([u, m]),
  };
  return { cups: createCups(deps), deps, calls, pushes, rooms, cur: () => cur };
}
// 假的房間結果：rk.plan.picks 前 count 個是左邊（a 隊）；cameN＝每隊前幾個人有進場
const rkOf = (S, code, winSide, cameN = 99) => {
  const R = S.rooms.get(code), ids = new Map(), picks = [], came = [];
  R.teams.forEach((tm, s) => tm.forEach((p, k) => { const id = `p${s}${k}`; ids.set(id, p.player); picks.push(id); if (k < cameN) came.push(id); }));
  return [code, { cup: { id: R.cup.id, name: R.cup.name, title: R.cup.title, m: { r: R.m.r, i: R.m.i } }, plan: { count: R.teams[0].length, picks }, byId: ids, came },
    { sets: winSide ? [1, 2] : [2, 1], sc: [20, 25], six: 1 }];
};

// ---- 5 隊（A～E）＋F 隊報到不夠：抽籤、3 場輪空、一場一場打到決賽 ----
const ENT = [];
for (let t = 0; t < 5; t++) for (let k = 0; k < 4; k++) ENT.push(entry(t * 10 + k, t));
ENT.push(entry(50, 5), entry(51, 5, false));
const S = setup(() => [mkCup({ entries: ENT })]);
clock = T0 - 30 * MIN + 1000; await S.cups.tick(true);
assert.equal(S.pushes.length, 1, '報到開放：提醒沒報到的那一個'); assert.equal(S.pushes[0][0], U(51));
clock = T0 - 5 * MIN; await S.cups.tick(true);
let br = S.cur()[0].bracket;
assert.equal(S.cur()[0].status, 'drawn'); assert.deepEqual(br.out, [5], 'F 隊棄權'); assert.equal(br.size, 8);
assert.ok(S.pushes.some(([, m]) => m.e === 'update'), '抽好籤通知大家');
clock = T0 - MIN; await S.cups.tick(true); assert.equal(S.rooms.size, 0, '還沒開賽不開房');
clock = T0 + 1000; await S.cups.tick(true);
assert.equal(S.cur()[0].status, 'playing');
assert.equal(S.rooms.size, 2, '開賽：第一輪只有一場（其他輪空），第二輪兩隊都輪空上來的那場也開');
const rooms0 = [...S.rooms.entries()];
const [r1, R1] = rooms0.find(([, R]) => R.m.r === 0);
assert.equal(R1.m.round, '預賽', '第一輪只有一場真的打（其他輪空）：不加第幾場'); assert.equal(R1.teams[0].length, 4, '只帶有報到的人');
assert.equal(S.pushes.filter(([, m]) => m.k === 'mm-found').length, 16, '兩場 4 隊 16 人收到進場');

// 伺服器重開：記憶清掉、房間不見 → 從 Supabase 的賽程表接回去，重開那兩場
const S2 = setup(() => S.cur());
clock += 2 * MIN; await S2.cups.tick(true);
assert.equal(S2.rooms.size, 2, '重開後兩場都重開房');

// 用原本那台打完：第一輪左邊贏
const res = await S.cups.finish(...rkOf(S, r1, 0));
const winT = R1.m.teams[0];
assert.equal(res.list.p00.won, true); assert.equal(res.list.p00.round, '預賽'); assert.equal(res.list.p00.next, '準決賽');
assert.equal(res.list.p10.won, false); assert.equal(res.list.p10.next, undefined);
br = S.cups.bracketOf(7);
assert.equal(br.rounds[0][R1.m.i].w, winT); assert.equal(br.rounds[1][R1.m.i >> 1][R1.m.i & 1 ? 'b' : 'a'], winT, '贏的隊進下一格');
assert.equal(await S.cups.finish(...rkOf(S, r1, 0)), null, '同一場只算一次');
// 剛打完：下一場要等 1 分鐘
clock += 1000; await S.cups.tick(true);
const before = S.rooms.size;
assert.equal(before, 2, '剛打完不馬上開');
clock += NEXT_GAP; await S.cups.tick(true);
assert.equal(S.rooms.size, 3, '等 1 分鐘開下一場');
// 打完剩下的直到決賽（每隊只有前 3 人進場）
let finRes = null;
for (let guard = 0; guard < 10 && S.cups.bracketOf(7); guard++) {
  for (const [code, R] of S.rooms) { const m = S.cups.bracketOf(7)?.rounds[R.m.r][R.m.i]; if (m && m.st === 'play' && m.room === code) { const rr = await S.cups.finish(...rkOf(S, code, 1, 3)); if (rr?.cup?.podium) finRes = rr; } }
  clock += NEXT_GAP + 1000; await S.cups.tick(true);
}
const fin = S.calls.find(([fn]) => fn === 'cup_finish');
assert.ok(fin, '決賽打完記冠亞軍');
const f = fin[1].p_bracket.rounds[2][0];
assert.ok(f.w >= 0 && f.st === 'done');
assert.equal(fin[1].p_first.length, 3, '冠軍只算有上場的 3 人');
{ // 12-20 頒獎畫面：決賽結果帶名次（冠、亞、準決賽輸的兩隊季軍）＋每隊報到的隊員、冠軍稱號
  const P = finRes.cup.podium; assert.deepEqual(P.map(x => x.p), [1, 2, 3, 3]); assert.equal(P[0].t, f.w); assert.equal(finRes.cup.title, '試辦盃冠軍'); assert.equal(finRes.cup.trophy, 'cup', '沒選獎盃＝大獎盃（065）');
  assert.ok(P.every(x => x.names.length >= 1 && x.names.length <= 6)); assert.ok(P[0].names.every(n => /^球員/.test(n)));
  assert.ok(P.every(x => x.looks.length === x.names.length && x.looks.every((l, k) => l === 'look' + x.names[k].slice(2))), '頒獎台帶每個人的外觀（064）');
  assert.match(Object.values(finRes.list)[0].round, /^決賽$/);
}
{ // 「預賽 第 2 場」：同一輪兩場以上才加，輪空不算；大廳 js/cup-podium.js 跟台北算法一樣
  const b = { rounds: [[{ a: 0, b: 1, st: 'done' }, { a: 2, b: null, st: 'bye' }, { a: 3, b: 4, st: 'wait' }, { a: 5, b: 6, st: 'wait' }], [{}, {}], [{}]] };
  for (const fn of [matchLabel, PD.matchLabel]) { assert.equal(fn(b, 0, 0), '預賽 第 1 場'); assert.equal(fn(b, 0, 2), '預賽 第 2 場'); assert.equal(fn(b, 0, 3), '預賽 第 3 場'); assert.equal(fn(b, 1, 1), '準決賽 第 2 場'); assert.equal(fn(b, 2, 0), '決賽'); }
  const b2 = { rounds: [[{ a: 0, b: 1, st: 'done', w: 1 }, { a: 2, b: 3, st: 'done', w: 2, ff: 1 }], [{ a: 1, b: 2, st: 'done', w: 2 }]] };
  for (const fn of [podiumOf, PD.podiumOf]) assert.deepEqual(fn(b2), [{ p: 1, t: 2 }, { p: 2, t: 1 }, { p: 3, t: 0 }, { p: 3, t: 3 }]);
  assert.deepEqual(podiumOf({ rounds: [[{ a: 0, b: 1, st: 'play' }]] }), [], '決賽還沒打完沒有名次');
} assert.ok(fin[1].p_second.length >= 3);
assert.ok(fin[1].p_first.every((u) => ENT.find((e) => e.u === u).team === f.w), '冠軍名單都是贏的那隊');
assert.equal(S.cur().length, 0); assert.equal(S.cups.bracketOf(7), undefined, '打完清掉記憶');

// ---- 報到隊伍不夠：取消 ----
const S3 = setup(() => [mkCup({ entries: [0, 1, 2].map((i) => entry(i, 0)).concat([entry(3, 1)]) })]);
clock = T0 - 4 * MIN; await S3.cups.tick(true);
assert.deepEqual(S3.calls.find(([fn]) => fn === 'cup_cancel')[1], { p_id: 7, p_why: '報到隊伍不夠' });

// ---- 抽籤存檔失敗：下次再存同一張（不會重抽） ----
const S4 = setup(() => [mkCup({ entries: ENT })]);
S4.deps.failSave = 1; S4.deps.rand = Math.random;
clock = T0 - 5 * MIN; await S4.cups.tick(true);
assert.equal(S4.cur()[0].status, 'open', '存失敗');
const keep = JSON.stringify(S4.cups.bracketOf(7));
await S4.cups.tick(true);
assert.equal(S4.cur()[0].status, 'drawn'); assert.equal(JSON.stringify(S4.cur()[0].bracket), keep, '補存的是同一張籤');

// ---- 房間不見超過 90 分鐘：取消 ----
const S5 = setup(() => [mkCup({ status: 'playing', entries: ENT, bracket: { size: 2, out: [], rounds: [[{ a: 0, b: 1, st: 'play', room: 'GONE', at: T0 }]] } })]);
clock = T0 + 91 * MIN; await S5.cups.tick(true);
assert.deepEqual(S5.calls.find(([fn]) => fn === 'cup_cancel')[1], { p_id: 7, p_why: '比賽中斷' });

// ---- 決賽記結果失敗：下次補記 ----
const S6 = setup(() => [mkCup({ entries: ENT.filter((e) => e.team < 2) })]);
clock = T0 - 5 * MIN; await S6.cups.tick(true);
clock = T0 + 1000; await S6.cups.tick(true);
S6.deps.failFinish = 1;
const code6 = [...S6.rooms.keys()][0];
const r6 = await S6.cups.finish(...rkOf(S6, code6, 0));
assert.equal(r6.saved, false); assert.equal(r6.list.p00.place, 1); assert.equal(r6.list.p00.title, '試辦盃冠軍'); assert.equal(r6.list.p10.place, 2);
await S6.cups.tick(true);
assert.equal(S6.calls.filter(([fn]) => fn === 'cup_finish').length, 2, '補記'); assert.equal(S6.cur().length, 0);
assert.equal(S6.rooms.size, 1, '補記時不會重開決賽');

// ---- 開房 10 分鐘兩隊都沒人來：籤位前面的隊晉級（不戰），決賽就直接結束 ----
const S7 = setup(() => [mkCup({ entries: ENT.filter((e) => e.team < 2) })]);
S7.deps.roomIdle = () => true;
clock = T0 - 5 * MIN; await S7.cups.tick(true);
clock = T0 + 1000; await S7.cups.tick(true);
clock = T0 + 9 * MIN; await S7.cups.tick(true); assert.equal(S7.calls.filter(([fn]) => fn === 'cup_finish').length, 0, '9 分鐘還在等');
clock = T0 + 11 * MIN; await S7.cups.tick(true);
const f7 = S7.calls.find(([fn]) => fn === 'cup_finish')[1];
assert.equal(f7.p_bracket.rounds[0][0].ff, 1); assert.deepEqual(f7.p_first, [], '沒上場沒有獎盃');

// ---- 12-20 開房 10 分鐘還沒開打：看誰在房間裡（roomPresence）——有真人的隊一個都不在＝棄賽、另一隊晉級、房間裡的人回大廳；兩隊都有人就不判（比賽頁會開） ----
{
  const mk = (pres) => { const S = setup(() => [mkCup({ id: 12, min_humans: 1, entries: [entry(1, 0), entry(2, 0), entry(3, 1)] })]); const closed = [];
    S.deps.roomPresence = () => pres(); S.deps.closeRoom = (code, why) => closed.push([code, why]); return { S, closed }; };
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 0]] }));   // A 隊在 1 個、B 隊（1 個真人）不在
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    const fm = S.cur()[0].bracket.rounds[0][0], code = fm.room, [aT, bT] = [fm.a, fm.b];
    clock = T0 + 9 * MIN; await S.cups.tick(true); assert.equal(closed.length, 0, '9 分鐘還在等');
    clock = T0 + 11 * MIN; await S.cups.tick(true);
    const f = S.calls.find(([fn]) => fn === 'cup_finish')?.[1].p_bracket.rounds[0][0];
    const absentTeam = aT === 0 ? bT : aT;   // 隊伍 1（B）不在
    assert.ok(f && f.ff === 1 && f.w === 0 && absentTeam === 1, '沒進場的隊棄賽、另一隊晉級');
    assert.equal(closed[0][0], code); assert.match(closed[0][1], /B 隊沒有進場，棄賽/); }
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 0]] }));   // 12-21 主辦按了「不等了」（roomGo）：不用等滿 10 分鐘就判
    let go = false; S.deps.roomGo = () => go;
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    clock = T0 + 3 * MIN; await S.cups.tick(true); assert.equal(closed.length, 0, '沒按：3 分鐘還在等');
    go = true; clock = T0 + 3 * MIN + 15e3; await S.cups.tick(true);
    assert.equal(closed.length, 1, '主辦按了不等了：沒來的隊馬上棄賽'); assert.match(closed[0][1], /B 隊沒有進場，棄賽/); }
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 1]] }));   // 按了不等了、兩隊都有人：不判，等比賽頁開打
    S.deps.roomGo = () => true;
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true); clock = T0 + 2 * MIN; await S.cups.tick(true);
    assert.equal(closed.length, 0); assert.equal(S.cur()[0].bracket.rounds[0][0].st, 'play'); }
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 1]] }));   // 兩隊都有人：不判
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    clock = T0 + 11 * MIN; await S.cups.tick(true);
    assert.equal(closed.length, 0); assert.equal(S.cur()[0].bracket.rounds[0][0].st, 'play', '兩隊都有人：等比賽頁開打'); }
  { const { S, closed } = mk(() => ({ started: true, side: [[2, 0], [1, 0]] }));   // 已經開打（中途斷線＝電腦代打）：不判
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    clock = T0 + 11 * MIN; await S.cups.tick(true); assert.equal(closed.length, 0, '開打後斷線不算棄賽'); }
  { // 真人隊 對 假人隊，真人一個都沒來：真人隊棄賽、假人隊晉級（假人隊不算缺席）
    const fk = { u: null, name: '假人1', team: 1, at: new Date(T0).toISOString(), checked: true, fake: true };
    const S = setup(() => [mkCup({ id: 13, min_humans: 1, entries: [entry(1, 0), fk] })]); const closed = [];
    S.deps.roomPresence = () => ({ started: false, side: S.cur()[0]?.bracket?.rounds[0][0].a === 0 ? [[1, 0], [0, 0]] : [[0, 0], [1, 0]] }); S.deps.closeRoom = (c, w) => closed.push(w);
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    clock = T0 + 11 * MIN; await S.cups.tick(true);
    const f = S.calls.find(([fn]) => fn === 'cup_finish')?.[1].p_bracket.rounds[0][0];
    assert.ok(f && f.w === 1 && f.ff === 1, '真人隊沒來：假人隊晉級'); }
}

// ---- 籌備中到了報到時間還沒湊齊主辦：取消 ----
const S8 = setup(() => [mkCup({ status: 'draft' })]);
clock = T0 - 31 * MIN; await S8.cups.tick(true); assert.equal(S8.calls.filter(([fn]) => fn === 'cup_cancel').length, 0);
clock = T0 - 30 * MIN; await S8.cups.tick(true);
assert.deepEqual(S8.calls.find(([fn]) => fn === 'cup_cancel')[1], { p_id: 7, p_why: '主辦沒湊齊三人' });

// ---- 省流量：報名期間平常不讀名單；附近沒比賽 5 分鐘才讀一次清單 ----
{
  const S9 = setup(() => [mkCup({ entries: ENT, starts_at: new Date(T0 + 5 * 3600e3).toISOString() })]);
  clock = T0; await S9.cups.tick(true);
  assert.equal(S9.calls.filter(([fn]) => fn === 'cup_server_entries').length, 0, '還沒到提醒時間不讀名單');
  const n0 = S9.calls.length;
  clock = T0 + 2 * MIN; await S9.cups.tick(); assert.equal(S9.calls.length, n0, '附近沒比賽：2 分鐘不讀');
  clock = T0 + 6 * MIN; await S9.cups.tick(); assert.equal(S9.calls.length, n0 + 1, '5 分鐘讀一次');
}

// ---- 12-18 測試員的假人（supabase/061）：報到算人數；開房時不放進名單（電腦補）、不送通知；兩隊都只有假人的那場不開房、直接判 ----
{
  const fake = (k, team) => ({ u: null, name: '假人' + k, team, at: new Date(T0 - 3600e3 + k * 1000).toISOString(), checked: true, fake: true });
  const E = [entry(1, 0), fake(1, 1), fake(2, 2), fake(3, 3)];   // A 隊一個真人；B、C、D 都是假人
  assert.deepEqual(closeSignup(mkCup({ min_humans: 1 }), () => 0, E).ok, [0, 1, 2, 3], '假人算報到人數');
  const SF = setup(() => [mkCup({ id: 8, min_humans: 1, entries: E })]);
  clock = T0 - 30 * MIN + 1000; await SF.cups.tick(true);
  assert.ok(SF.pushes.every(([u]) => u), '提醒報到不送給假人');
  clock = T0 - 5 * MIN; await SF.cups.tick(true); assert.equal(SF.cur()[0].status, 'drawn');
  clock = T0 + 1000; await SF.cups.tick(true);
  let fb = SF.cur()[0].bracket;
  assert.equal(SF.rooms.size, 1, '只有真人那場開房');
  const [fr, FR] = [...SF.rooms.entries()][0];
  assert.ok(FR.teams.flat().every((p) => p.player), '房間名單裡沒有假人（電腦補）');
  assert.equal(FR.teams.flat().length, 1);
  const ff = fb.rounds[0].find((m) => m.fake);
  assert.ok(ff && ff.st === 'done' && [ff.a, ff.b].includes(ff.w), '假人對假人：直接判一隊贏');
  assert.ok(SF.pushes.every(([u]) => u), '不送給假人');
  // 真人那場打完 → 決賽（真人隊 對 假人隊）照常開房
  await SF.cups.finish(...rkOf(SF, fr, FR.teams[0].length ? 0 : 1));
  clock += NEXT_GAP + 1000; await SF.cups.tick(true);
  assert.equal(SF.rooms.size, 2, '決賽有真人那隊：開房');
}
{ // 決賽兩隊都是假人：不開房、直接結束
  const fake = (k, team) => ({ u: null, name: '假人' + k, team, at: new Date(T0).toISOString(), checked: true, fake: true });
  const SG = setup(() => [mkCup({ id: 9, min_humans: 1, entries: [fake(1, 0), fake(2, 1)] })]);
  clock = T0 - 5 * MIN; await SG.cups.tick(true);
  clock = T0 + 1000; await SG.cups.tick(true);
  assert.equal(SG.rooms.size, 0); assert.ok(SG.calls.some(([fn]) => fn === 'cup_finish'), '假人決賽直接結束');
  assert.equal(SG.cur().length, 0);
}

// ---- 12-19 每局比分存進賽程表（面板顯示 2：1＋每局）；開賽 5 小時還沒打完＝中斷取消 ----
{
  const SL = setup(() => [mkCup({ id: 10, min_humans: 1, best_of: 3, entries: [entry(1, 0), entry(2, 1)] })]);
  clock = T0 - 5 * MIN; await SL.cups.tick(true);
  clock = T0 + 1000; await SL.cups.tick(true);
  const [code] = [...SL.rooms.keys()], args = rkOf(SL, code, 0);
  args[2] = { ...args[2], setLog: [[25, 20], [18, 25], [15, 12], 'x', [1, 2, 3]] };
  await SL.cups.finish(...args);
  const fm = SL.calls.filter(([fn]) => fn === 'cup_finish').pop()[1].p_bracket.rounds[0][0];
  assert.deepEqual(fm.log, [[25, 20], [18, 25], [15, 12]], '每局比分存進賽程表（壞的丟掉）');
  const SS = setup(() => [mkCup({ id: 11, min_humans: 1, entries: [entry(1, 0), entry(2, 1)] })]);
  clock = T0 - 5 * MIN; await SS.cups.tick(true);
  clock = T0 + 1000; SS.deps.openRoom = () => { throw new Error('開房壞了'); }; await SS.cups.tick(true);
  clock = T0 + 4 * 3600e3; await SS.cups.tick(true); assert.ok(!SS.calls.some(([fn]) => fn === 'cup_cancel'), '4 小時還不取消');
  clock = T0 + 5 * 3600e3 + 1000; await SS.cups.tick(true);
  assert.deepEqual(SS.calls.find(([fn]) => fn === 'cup_cancel')?.[1], { p_id: 11, p_why: '比賽中斷' }, '開賽 5 小時還沒打完：取消退費');
}

// ---- 12-22 每隊最多 6～8 人（071）：照報名順序有報到的前 6 位上場、後面有報到的是替補（帶進觀眾席）；球隊賽寫隊名 ----
{
  const E = [];
  for (let k = 0; k < 8; k++) E.push({ ...entry(100 + k, 0, k !== 1 && k !== 3), sq: '一號球隊' });   // A 隊 8 人：第 2、4 位沒報到
  for (let k = 0; k < 7; k++) E.push(entry(200 + k, 1));   // B 隊（個人報名的 A、B 隊寫法）7 人都報到
  const SB = setup(() => [mkCup({ id: 12, min_humans: 1, max_teams: 2, entries: E })]);
  clock = T0 - 5 * MIN; await SB.cups.tick(true);
  clock = T0 + 1000; await SB.cups.tick(true);
  const [code, R] = [...SB.rooms.entries()][0];
  assert.deepEqual(R.teams[0].map((p) => p.name), ['球員100', '球員102', '球員104', '球員105', '球員106', '球員107'], '前面沒報到的位子由後面報到的人遞補');
  assert.deepEqual(R.m.bench[0], [], 'A 隊報到的剛好 6 人：沒有替補');
  assert.deepEqual(R.teams[1].map((p) => p.name), ['球員200', '球員201', '球員202', '球員203', '球員204', '球員205'], 'B 隊前 6 位上場');
  assert.deepEqual(R.m.bench[1].map((p) => p.name), ['球員206'], 'B 隊第 7 位是替補');
  assert.deepEqual(R.m.tn, ['一號球隊', 'B 隊'], '隊名：球隊賽寫球隊名字、個人賽寫 B 隊');
  const bp = SB.pushes.filter(([, m]) => m.e === 'bench');
  assert.deepEqual(bp.map(([u, m]) => [u, m.room]), [[U(206), code]], '替補收到房號（進觀眾席）');
  assert.ok(!SB.pushes.some(([u, m]) => u === U(206) && m.k === 'mm-found'), '替補不會被帶上場');
  assert.ok(!SB.pushes.some(([u]) => u === U(101) || u === U(103)) || SB.pushes.filter(([u]) => u === U(101)).every(([, m]) => m.e !== 'bench' && m.k !== 'mm-found'), '沒報到的人不上場也不當替補');
  // 決賽（只有一場）打完：頒獎資料帶隊名
  const fin = await SB.cups.finish(...rkOf(SB, code, 0));
  assert.deepEqual(fin.cup.podium.map((x) => [x.p, x.tn]), [[1, '一號球隊'], [2, 'B 隊']], '頒獎資料帶隊名');
}
{ // 頒獎台：有隊名就寫隊名，沒有寫「A 隊」
  const html = PD.podiumHtml([{ p: 1, t: 0 }, { p: 2, t: 1 }], new Map([[0, ['甲']], [1, ['乙']]]), { name: '球隊盃', tn: ['一號球隊', ''] });
  assert.ok(html.includes('一號球隊') && html.includes('B 隊') && !html.includes('A 隊'), '頒獎台照隊名');
}

console.log('PASS 盃賽伺服器（假人）：報到算人數、不進房間、不送通知、假人對假人直接判');
console.log('PASS 盃賽伺服器：提醒報到、棄權、抽籤輪空、一輪一輪開房、贏的進下一格、等 1 分鐘、決賽冠亞軍只算有上場的、重開接回、補存、兩隊都沒來不打、主辦沒湊齊取消、平常不讀名單');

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

// ---- 房間不見超過 90 分鐘（12-24 以前是取消整場）：有主辦的先暫停等主辦按繼續；沒有主辦的官方比賽直接重開 ----
{
  const mk = (over) => setup(() => [mkCup({ status: 'playing', rest_min: 1, entries: ENT, bracket: { size: 2, out: [], rounds: [[{ a: 0, b: 1, st: 'play', room: 'GONE', at: T0 }]] }, ...over })]);
  const S5 = mk({ host: 'x' }); clock = T0 + 91 * MIN; await S5.cups.tick(true);
  assert.ok(!S5.calls.some(([fn]) => fn === 'cup_cancel')); assert.equal(S5.rooms.size, 0, '暫停中不開房');
  assert.equal(S5.cur()[0].bracket.hold.until, 0); assert.equal(S5.cur()[0].bracket.rounds[0][0].st, 'wait');
  assert.deepEqual(await S5.cups.run(7, 'resume'), { ok: 1 }); assert.equal(S5.rooms.size, 1, '主辦按繼續就開打');
  const S5h = mk({ host: 'x' }); await S5h.cups.tick(true); clock = T0 + 91 * MIN + 23 * 60 * MIN; await S5h.cups.tick(true); assert.ok(!S5h.calls.some(([fn]) => fn === 'cup_cancel'), '23 小時還等');
  clock = T0 + 91 * MIN + 24 * 60 * MIN + 1000; await S5h.cups.tick(true); assert.deepEqual(S5h.calls.find(([fn]) => fn === 'cup_cancel')?.[1], { p_id: 7, p_why: '比賽中斷' }, '一天都沒人按繼續：取消退費');
  const S5b = mk({}); clock = T0 + 91 * MIN; await S5b.cups.tick(true); assert.equal(S5b.rooms.size, 1, '官方比賽沒有主辦：直接重開');
}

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
    clock = T0 + 30e3; await S.cups.tick(true); assert.equal(closed.length, 0, '半分鐘還在等');
    clock = T0 + 2 * MIN; await S.cups.tick(true); assert.equal(closed.length, 0, '時間到：等他們的網頁開打，不馬上判'); clock += 3 * MIN; await S.cups.tick(true);   // 沒有主辦的比賽：一直開不成才判棄賽
    const f = S.calls.find(([fn]) => fn === 'cup_finish')?.[1].p_bracket.rounds[0][0];
    const absentTeam = aT === 0 ? bT : aT;   // 隊伍 1（B）不在
    assert.ok(f && f.ff === 1 && f.w === 0 && absentTeam === 1, '沒進場的隊棄賽、另一隊晉級');
    assert.equal(closed[0][0], code); assert.match(closed[0][1], /B 隊沒有進場，棄賽/); assert.match(closed[0][1], /獲勝$/, '決賽、季軍戰棄賽寫獲勝，不寫晉級'); }
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 0]] }));   // 12-21 主辦按了「不等了」（roomGo）：不用等滿 10 分鐘就判
    let go = ''; S.deps.roomGo = () => go;
    clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true);
    clock = T0 + 3 * MIN; await S.cups.tick(true); assert.equal(closed.length, 0, '沒按：3 分鐘還在等');
    go = 'ff'; clock = T0 + 3 * MIN + 15e3; await S.cups.tick(true);
    assert.equal(closed.length, 1, '主辦按了不等了：沒來的隊馬上棄賽'); assert.match(closed[0][1], /B 隊沒有進場，棄賽/); }
  { const { S, closed } = mk(() => ({ started: false, side: [[2, 1], [1, 1]] }));   // 按了不等了、兩隊都有人：不判，等比賽頁開打
    S.deps.roomGo = () => 'ff';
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

// ---- 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：有主辦的比賽，報到夠的不到兩隊、比賽房等不到人都停下來等主辦 ----
//      12-31 使用者「用最爛的電腦補 不足2人報到直接棄權」：有兩隊以上夠人就不問，不夠的隊直接棄權
{
  const E4 = [...[0, 1, 2, 3].map((i) => entry(i, 0)), entry(4, 1), entry(5, 2), ...[6, 7, 8, 9].map((i) => entry(i, 3)), entry(10, 4, false)], E1 = E4.filter((e) => e.u !== U(8) && e.u !== U(9));   // E4：兩隊夠人（要 3 人）；E1：只有 A 隊夠
  const mk = (E = E4) => { let live = E, st = T0; const S = setup(() => [mkCup({ id: 30, host: U(99), rest_min: 1, wait_min: 10, third: true, entries: E })]);
    const rpc = S.deps.rpc; S.deps.rpc = async (fn, a) => (fn === 'cup_server_entries' ? JSON.parse(JSON.stringify(live)) : fn === 'cup_server_list' ? (await rpc(fn, a)).map((c) => ({ ...c, starts_at: new Date(st).toISOString() })) : rpc(fn, a));
    S.set = (e) => { live = e; }; S.move = (x) => { st = x; }; S.asks = () => S.pushes.filter(([u, m]) => u === U(99) && m.e === 'ask').map(([, m]) => m); S.cancelled = () => S.calls.filter(([fn]) => fn === 'cup_cancel').map(([, a]) => a.p_why); return S; };
  { const S = mk(); clock = T0 - 5 * MIN - 1000; await S.cups.tick(true); assert.equal(S.cur()[0].status, 'open', '還沒截止不抽'); clock = T0 - 5 * MIN; await S.cups.tick(true);
    assert.equal(S.cur()[0].status, 'drawn', '不夠的隊直接棄權，不等主辦'); assert.deepEqual(S.cups.bracketOf(30).out, [1, 2, 4]); assert.deepEqual([S.asks().length, S.cancelled().length], [0, 0]); }
  for (const size of [2, 4, 6]) { const S = setup(() => [mkCup({ id: 30, host: U(99), rest_min: 1, wait_min: 10, size, min_humans: 2, entries: [entry(0, 0), entry(1, 0), entry(2, 0, false), entry(3, 1), entry(4, 1), entry(5, 2), entry(6, 2, false)] })]);   // 他問的「3 人報名 2 人報到」：照打，沒報到的不進場
    clock = T0 - 4 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true); assert.deepEqual(S.cups.bracketOf(30).out, [2], '只報到 1 人：棄權'); const R = [...S.rooms.values()]; assert.equal(R.length, 1); assert.deepEqual(R[0].teams.map((x) => x.map((e) => e.player).sort()), [[U(0), U(1)], [U(3), U(4)]]); assert.ok(!S.pushes.some(([, m]) => m.e === 'ask')); }
  { const S = mk(E1); clock = T0 - 4 * MIN; for (let k = 0; k < 3; k++) await S.cups.tick(true);
    assert.equal(S.cur()[0].status, 'open', '只有一隊夠人：不抽籤'); assert.deepEqual(S.cancelled(), [], '不取消'); assert.equal(S.asks().length, 3, '還在等就每次檢查都送（比賽頁也連著大廳，只送一次會被吃掉）'); assert.equal(new Set(S.asks().map((m) => m.n)).size, 1, '同一次用同一個 n，網頁只跳一次');
    assert.deepEqual(await S.cups.run(30, 'draw', { t: 1 }), { ok: 1 }); const br = S.cups.bracketOf(30);
    assert.deepEqual(br.out, [4], '四隊剛好：一個都沒報到的第五隊棄權，不補（補了反而有人輪空）'); assert.equal(br.rounds[0].length, 2, 'A、B、C、D 四隊都打'); assert.equal(S.rooms.size, 0, '還沒到開賽時間');
    clock = T0 + 1000; await S.cups.tick(true); assert.equal(S.rooms.size, 2); assert.deepEqual([...S.rooms.values()].flatMap((r) => r.teams.map((x) => x.length)).sort(), [1, 1, 2, 4]);
    assert.match((await S.cups.run(30, 'draw', { t: 1 })).err, /已經抽籤/); }
  // 12-25 使用者「要，整隊電腦補」：三隊有來、第四隊報名沒報到 → 整隊電腦，四隊照打、沒有人輪空；季軍戰、結算都照常
  { const E3 = [entry(0, 0), entry(1, 1, false), entry(2, 1, false), entry(3, 2), entry(4, 2), entry(5, 3), entry(6, 3)], S = mk(E3); clock = T0 - 4 * MIN; await S.cups.tick(true); assert.equal(S.cur()[0].status, 'open', '先問主辦');
    assert.deepEqual(await S.cups.run(30, 'draw', { t: 1 }), { ok: 1 }); let br = S.cups.bracketOf(30); assert.deepEqual(br.out, []); assert.ok(br.rounds[0].length === 2 && br.rounds[0].every((m) => m.st === 'wait'), '四隊都排進去、沒有輪空');
    clock = T0 + 1000; await S.cups.tick(true); assert.equal(S.rooms.size, 2, '兩場一起開'); const R = [...S.rooms.values()]; assert.deepEqual(R.flatMap((r) => r.teams.map((x) => x.length)).sort(), [0, 1, 2, 2], '沒報到的隊整隊電腦、沒報到的人不會被拉進去');
    const lose = (r, i) => { const m = r < 0 ? br.third : br.rounds[r][i], [code, room] = [...S.rooms].find(([c]) => c === m.room); return S.cups.finish(...rkOf(S, code, room.teams[0].length ? 0 : 1)); };
    br = S.cups.bracketOf(30); await lose(0, 0); await lose(0, 1); clock += 2 * MIN; await S.cups.tick(true); br = S.cups.bracketOf(30); assert.ok(br.rounds[1][0].st === 'play' && br.third.st === 'play', '電腦隊輸了照樣打季軍戰'); assert.ok([br.third.a, br.third.b].includes(1));
    await lose(1, 0); await lose(-1, 0); await S.cups.tick(true); const f = S.calls.find(([fn]) => fn === 'cup_finish')?.[1]; assert.ok(f && f.p_first.length && f.p_second.length && f.p_third.length, '冠亞季都發'); assert.ok(![...f.p_first, ...f.p_second, ...f.p_third].some((u) => u === U(1) || u === U(2)), '沒報到的人沒有獎盃'); }
  { const no = (k, t) => entry(k, t, false), n = (E, over = {}) => { const r = closeSignup(mkCup({ min_humans: 1, max_teams: 16, ...over }), () => 0, E, true); return [r.ok, r.out]; };
    assert.deepEqual(n([entry(0, 0), entry(1, 1), entry(2, 2), no(3, 3), no(4, 4)]), [[0, 1, 2, 3], [4]], '只補到四隊'); assert.deepEqual(n([entry(0, 0), entry(1, 1), no(2, 2)]), [[0, 1], [2]], '兩隊剛好打決賽，不補');
    assert.deepEqual(n([entry(0, 0), no(1, 1), no(2, 2)]), [[0], [1, 2]], '只有一隊有來：不補，不能一隊打電腦拿冠軍'); assert.deepEqual(n([entry(0, 0), entry(1, 1), entry(2, 2), no(3, 3), no(4, 4)], { format: 'rr' }), [[0, 1, 2, 3], [4]], '循環賽補成雙數');
    assert.deepEqual(closeSignup(mkCup({ min_humans: 1 }), () => 0, [entry(0, 0), entry(1, 1), entry(2, 2), no(3, 3)]).out, [3], '沒按（或按棄權）照舊'); }
  { const S = mk(); clock = T0 + 6 * MIN; await S.cups.tick(true); await S.cups.tick(true);   // 伺服器到開賽後才活過來：一樣自動棄權，接著開打
    assert.deepEqual(S.cups.bracketOf(30).out, [1, 2, 4]); assert.equal(S.rooms.size, 1, '馬上開打'); }
  { const S = mk(E1); clock = T0 - 4 * MIN; await S.cups.tick(true); assert.equal(S.cur()[0].status, 'open'); S.set(E4.filter((e) => e.team === 0 || e.team === 3)); clock += MIN; await S.cups.tick(true); assert.equal(S.cur()[0].status, 'drawn', '人補齊了自動抽籤'); }
  { const S = mk(E4.slice(0, 5)); S.set(E4.slice(0, 4)); clock = T0 - 4 * MIN; await S.cups.tick(true); assert.deepEqual(S.cancelled(), []);   // 只有一隊
    assert.match((await S.cups.run(30, 'draw', { t: 1 })).err, /不到兩隊/); assert.match((await S.cups.run(30, 'draw', { t: 0 })).err, /不到兩隊/);
    S.move(clock + 15 * MIN); await S.cups.tick(true); clock += 11 * MIN; await S.cups.tick(true); assert.equal(new Set(S.asks().map((m) => m.n)).size, 2, '延長之後還是不夠：算新的一次，網頁再跳'); assert.deepEqual(S.cancelled(), []);
    clock += 60 * MIN; await S.cups.tick(true); assert.deepEqual(S.cancelled(), []); clock += 6 * MIN; await S.cups.tick(true); assert.deepEqual(S.cancelled(), ['主辦沒有處理'], '開賽時間過 1 小時沒人處理才退費取消'); }
  { const S = mk(); clock = T0 - 6 * MIN; await S.cups.tick(true); assert.match((await S.cups.run(30, 'draw', { t: 1 })).err, /還沒截止/); }
  // 比賽房等不到人
  const two = [...[0, 1, 2].map((i) => entry(i, 0)), ...[3, 4, 5].map((i) => entry(i, 1))];
  const room = async () => { const S = mk(two); S.pr = { started: false, side: [[3, 2], [3, 0]] }; S.go = ''; S.closed = []; S.started = [];
    S.deps.roomPresence = () => S.pr; S.deps.roomGo = () => S.go; S.deps.closeRoom = (c, w) => S.closed.push(w); S.deps.roomStart = (c) => { S.started.push(c); S.go = 'go'; return ''; };
    clock = T0 - 4 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true); S.m = () => S.cups.bracketOf(30)?.rounds[0][0]; S.slow = async () => { clock = T0 + 11 * MIN; await S.cups.tick(true); clock += 3 * MIN; await S.cups.tick(true); }; return S; };   // slow：有一隊在等、可是 3 分鐘都沒開成 → 才問主辦
  // 2027-01-01 使用者「強制之後就是改1分鐘」、選「直接開打，整隊由電腦補」：資料庫寫 10 分鐘也只等 1 分鐘；一隊整隊沒來不問主辦、不判棄賽
  { const S = await room(); assert.equal([...S.rooms.values()][0].m.wait, MIN, '固定 1 分鐘，不看 wait_min'); clock = T0 + 2 * MIN; for (let k = 0; k < 3; k++) { await S.cups.tick(true); clock += 50e3; } assert.ok(S.m().st === 'play' && !S.m().ask && !S.m().ff); assert.deepEqual([S.asks().length, S.closed.length, S.cancelled().length], [0, 0, 0], '不問、不判');
    S.pr = { started: true, side: [[3, 2], [3, 0]] }; clock += 20 * MIN; await S.cups.tick(true); assert.ok(!S.m().ask, '開打了：整隊電腦照打'); }
  { const S = await room(); S.pr = { started: false, side: [[3, 0], [3, 0]] }; clock = T0 + 2 * MIN; await S.cups.tick(true); assert.equal(S.m().ask, 3, '兩隊都沒有人：沒有人能開打，照舊問主辦'); S.pr = { started: false, side: [[3, 1], [3, 0]] }; clock += MIN; await S.cups.tick(true); assert.ok(!S.m().ask, '有一個人進來就不用問，直接開打'); }
  { const S = await room(); S.pr = { started: false, side: [[3, 0], [0, 0]] }; clock = T0 + 2 * MIN; await S.cups.tick(true); assert.equal(S.m().ask, 1, '對整隊電腦、自己也沒人來：問主辦'); }
  { const S = await room(); await S.slow(); await S.cups.tick(true);
    assert.equal(S.m().st, 'play', '不自動判棄賽'); assert.equal(S.m().ask, 2); assert.equal(S.closed.length, 0); assert.deepEqual(S.asks().map((m) => [m.r, m.i, m.n]), [[0, 0, clock], [0, 0, clock]], '每次檢查都送、n 一樣'); assert.equal(S.cur()[0].bracket.rounds[0][0].ask, 2, '網頁看得到是右邊那隊沒來');
    S.pr = { started: false, side: [[3, 2], [3, 1]] }; await S.cups.tick(true); assert.ok(!S.m().ask, '有人來了就不用決定'); }
  { const S = await room(); await S.slow(); assert.deepEqual(await S.cups.run(30, 'start', { r: 0, i: 0 }), { ok: 1 }); assert.equal(S.started.length, 1); await S.cups.tick(true); assert.ok(S.m().st === 'play' && !S.m().ask, '按了直接開打：不判、不再問'); }
  { const S = await room(); clock = T0 + 3 * MIN; S.go = 'ff'; const a = S.m().a, m = S.m(); await S.cups.tick(true); assert.equal(m.ff, 1, '主辦判棄賽'); assert.equal(m.w, a); assert.match(S.closed[0], /沒有進場，棄賽/); }
  { const S = await room(); clock = T0 + 11 * MIN; await S.cups.tick(true); assert.deepEqual(await S.cups.run(30, 'redo', { r: 0, i: 0 }), { ok: 1 }); assert.ok(S.rooms.size === 2 && !S.m().ask && S.m().at === clock, '再等一次：重開房間重新等'); }
  { const S = await room(); S.pr = { started: false, side: [[3, 0], [3, 0]] }; clock = T0 + 11 * MIN; await S.cups.tick(true); assert.equal(S.m().st, 'play', '兩隊都沒來也等主辦'); assert.equal(S.m().ask, 3); }
  { const S = mk(E1); S.deps.push = ((p) => (u, m) => { p(u, m); return u === U(99) ? S.on : 1; })(S.deps.push); S.on = 0; clock = T0 - 4 * MIN; await S.cups.tick(true); await S.cups.tick(true); assert.equal(S.asks().length, 2, '主辦不在線：下次再送'); S.on = 1; await S.cups.tick(true); await S.cups.tick(true); assert.equal(S.asks().length, 4, '主辦不在線、回來都收得到');
    const n = createCups(S.deps); await n.tick(true); assert.equal(S.cur()[0].status, 'open'); assert.equal(S.asks().length, 5, '台北重開：照樣等主辦、再通知'); assert.deepEqual(await n.run(30, 'draw', { t: 1 }), { ok: 1 }); }
  { const S = await room(); await S.slow(); assert.equal(S.m().ask, 2); S.rooms.clear(); const n = createCups(S.deps); clock += MIN; await n.tick(true); let m = n.bracketOf(30).rounds[0][0]; assert.ok(m.st === 'play' && !m.ask && m.at === clock && S.rooms.size === 1, '等主辦時台北重開：房間重開、大家再進場');
    clock += 11 * MIN; await n.tick(true); clock += 3 * MIN; await n.tick(true); m = n.bracketOf(30).rounds[0][0]; assert.equal(m.ask, 2, '還是開不成就再等主辦');
    clock += 58 * MIN; await n.tick(true); assert.deepEqual(S.cancelled(), []); clock += 3 * MIN; await n.tick(true); assert.deepEqual(S.cancelled(), ['主辦沒有處理'], '等主辦滿 1 小時沒人按才取消退費'); }
  // 2027-01-01 使用者「真的進場打過的人才發」：打的時候就記進賽程表；伺服器重開、主辦判定、被替補換下場都不會漏，沒進場的不算
  { const S = await room(), m0 = S.m(), sd = (t) => (m0.a === t ? 0 : 1); S.deps.roomCame = () => S.came; S.came = []; S.pr = { started: true, side: [[3, 1], [3, 1]] }; clock += MIN; await S.cups.tick(true); assert.ok(!S.cur()[0].bracket.came, '沒有人進場就不記');
    S.came = [[U(1), sd(0)], [U(4), sd(1)], ['陌生人', 0]]; await S.cups.tick(true); assert.deepEqual(S.cur()[0].bracket.came, { 0: [1], 1: [1] }, '打的時候就存進資料庫（隊伍 → 名單第幾個）');
    S.came = []; S.rooms.clear(); const n = createCups(S.deps); clock += MIN; await n.tick(true); const br = n.bracketOf(30), m = br.rounds[0][0], rk = rkOf(S, m.room, 0, 1); rk[1].cameP = new Map([[U(m.a * 3 + 2), 'p00']]);   // 重開後：每隊第一個人進場；左隊第三個人打過、後來被替補換下場
    await n.finish(...rk); const f = S.calls.find(([fn]) => fn === 'cup_finish')[1]; assert.deepEqual([...f.p_first].sort(), [0, 1, 2].map((i) => U(m.a * 3 + i)).sort(), '重開前打過的、換下場的都在'); assert.deepEqual([...f.p_second].sort(), [0, 1].map((i) => U(m.b * 3 + i)).sort(), '沒進場的不算'); assert.deepEqual([...f.p_bracket.came[m.a]].sort(), [0, 1, 2], '資料庫發獎看得到同一份'); }
  { const S = await room(), m = S.m(); S.deps.roomCame = () => [[U(m.a * 3), 0], [U(m.b * 3 + 1), 1]]; S.pr = { started: true, side: [[3, 1], [3, 1]] }; assert.deepEqual(await S.cups.run(30, 'win', { r: 0, i: 0, w: m.b }), { ok: 1 }); const f = S.calls.find(([fn]) => fn === 'cup_finish')[1]; assert.deepEqual([f.p_first, f.p_second], [[U(m.b * 3 + 1)], [U(m.a * 3)]], '打到一半主辦判定：打過的人照算'); }
  // 12-25 審查補的：按了直接開打人又走光、滿 1 小時前一刻有人處理、季軍戰沒人來不拖累冠軍
  { const S = await room(); S.reset = 0; S.deps.roomReset = () => { S.reset++; S.go = ''; }; clock = T0 + 3 * MIN; S.go = 'go'; S.pr = { started: false, goAt: clock, side: [[3, 0], [3, 0]] };
    clock += 30e3; await S.cups.tick(true); assert.equal(S.reset, 0, '剛按的一分鐘內不動'); clock += 40e3; await S.cups.tick(true); assert.equal(S.reset, 1, '按了直接開打，人又全走光：當作沒按過'); assert.equal(S.m().ask, 3, '1 分鐘早就到了：馬上問主辦'); }
  { const S = await room(); await S.slow(); assert.equal(S.m().ask, 2); S.pr = { started: true, side: [[3, 2], [3, 0]] }; clock += 61 * MIN; await S.cups.tick(true); assert.deepEqual(S.cancelled(), [], '滿 1 小時前一刻開打了：不取消'); assert.ok(!S.m().ask); }
  { const S = await room(); await S.slow(); assert.deepEqual(await S.cups.run(30, 'hold', {}), { ok: 1 }); clock += 61 * MIN; assert.deepEqual(await S.cups.run(30, 'resume', {}), { ok: 1 }); await S.cups.tick(true); assert.deepEqual(S.cancelled(), [], '按繼續比賽：1 小時重新算'); clock += 61 * MIN; await S.cups.tick(true); assert.deepEqual(S.cancelled(), ['主辦沒有處理']); }
  for (const none of [false, true]) {   // 季軍戰一隊沒來／兩隊都沒來：決賽打完就照舊自動判，冠軍照樣拿獎
    const S = mk([0, 1, 2, 3].flatMap((k) => [0, 1, 2].map((i) => entry(k * 3 + i, k)))), closed = []; let thirdRoom = '';
    S.deps.roomPresence = (c) => (c === thirdRoom ? { started: false, side: [[3, none ? 0 : 3], [3, 0]] } : { started: true, side: [[3, 3], [3, 3]] }); S.deps.closeRoom = (c, w) => closed.push(w);
    clock = T0 - 4 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true); for (const c of [...S.rooms.keys()]) await S.cups.finish(...rkOf(S, c, 0));
    clock += 2 * MIN; await S.cups.tick(true); await S.cups.tick(true); const br = S.cups.bracketOf(30); assert.equal(br.third.st, 'play'); thirdRoom = br.third.room; const fin = br.rounds[1][0].room;
    clock += 11 * MIN; await S.cups.tick(true); assert.equal(br.third.ask, none ? 3 : undefined, '決賽還在打：兩隊都沒來先等主辦，一隊沒來等他們開打');
    clock += 5 * MIN; await S.cups.finish(...rkOf(S, fin, 0)); await S.cups.tick(true); const f = S.calls.find(([fn]) => fn === 'cup_finish')?.[1]; assert.ok(f, '決賽打完：季軍戰自動判，整場正常結束'); assert.deepEqual([...f.p_first].sort(), [0, 1, 2].map((i) => U(br.rounds[1][0].w * 3 + i)), '冠軍拿得到獎'); assert.deepEqual(S.cancelled(), []); assert.ok(br.third.st === 'done' && br.third.ff && !br.third.ask); assert.equal(closed.length, 1); }
  console.log('PASS 盃賽等主辦決定：報到不夠、比賽房等不到人都不自動取消、不自動判棄賽');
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

// ================================ 12-24 各種比賽方式、休息、改天、主辦工具（js/cup-rules.js） ================================
import * as RU from '../js/cup-rules.js';
{ // 循環賽：每兩隊剛好打一次、同一輪每隊最多一場；分組：每隊只在一組、前兩名進淘汰賽、同組分兩邊
  for (let n = 3; n <= 6; n++) { const c = RU.circle([...Array(n).keys()]), seen = new Set(c.flat().map((x) => [...x].sort().join('-'))); assert.equal(seen.size, n * (n - 1) / 2); assert.ok(c.every((rd) => new Set(rd.flat()).size === rd.length * 2)); }
  for (let n = 2; n <= 16; n++) for (const format of ['ko', 'rr', 'gko']) for (const third of [false, true]) {
    if (format === 'rr' && n > 6) continue;
    // 每一種隊數、賽制都自動打到完：不會卡住、名次剛好、每隊都有打到
    const br = RU.drawBracket([...Array(n).keys()], [], Math.random, { format, third, bo: 3 }); let guard = 0;
    while (!RU.isDone(br) && guard++ < 200) { const x = RU.allMatches(br).find(({ m }) => m.st === 'wait' && m.a >= 0 && m.b >= 0 && m.a != null && m.b != null); assert.ok(x, `卡住 ${n} ${format} ${third}`);
      Object.assign(x.m, { w: Math.random() < 0.5 ? x.m.a : x.m.b, st: 'done', end: guard }); x.m.sets = x.m.w === x.m.a ? [2, 1] : [0, 2]; RU.advance(br); }
    const pod = RU.podiumOf(br), real = RU.realFormat(n, format); assert.equal(br.fmt, real); assert.equal(pod[0].p, 1); assert.equal(pod[1].p, 2); assert.equal(new Set(pod.map((x) => x.t)).size, pod.length, '名次不重複');
    if (real === 'rr' || (third && n > 2)) assert.deepEqual(pod.map((x) => x.p), [1, 2, 3], `${n} ${format} 一隊季軍`);
    const all = RU.allMatches(br).flatMap(({ m }) => [m.a, m.b]); for (let t = 0; t < n; t++) assert.ok(all.includes(t));
    if (real === 'gko') { assert.equal(br.groups.flat().length, n); assert.ok(br.groups.every((g) => g.length >= 3)); for (const g of br.groups) { const side = br.rounds[0].flatMap((m, i) => [m.a, m.b].filter((t) => g.includes(t)).map(() => (br.rounds[0].length === 1 ? 0 : i < br.rounds[0].length / 2 ? 0 : 1))); assert.deepEqual(side.sort(), [0, 1], '同一組的兩隊在不同半邊'); } }
  }
  // 名次：勝場 → 得失局 → 得失分 → 對戰；退賽排最後
  const g = { bo: 3, groups: [[0, 1, 2]], rounds: [], pre: [[{ a: 0, b: 1, w: 0, st: 'done', sets: [2, 0], log: [[25, 20], [25, 20]] }], [{ a: 1, b: 2, w: 1, st: 'done', sets: [2, 1], log: [[25, 20], [20, 25], [15, 10]] }], [{ a: 2, b: 0, w: 2, st: 'done', sets: [2, 1], log: [[25, 23], [20, 25], [15, 13]] }]] };
  assert.deepEqual(RU.standings(g).map((x) => [x.t, x.w, x.sd]), [[0, 1, 1], [2, 1, 0], [1, 1, -1]]);
  assert.deepEqual(RU.standings({ ...g, wd: [0] }).map((x) => x.t), [2, 1, 0]);
}
const TEAMS = (n, k = 1) => Array.from({ length: n }, (_, t) => Array.from({ length: k }, (_, i) => entry(t * 10 + i, t))).flat();
const begin = async (n, over = {}) => { const S = setup(() => [mkCup({ min_humans: 1, max_teams: 16, host: 'x', rest_min: 1, entries: TEAMS(n), ...over })]); const closed = []; S.closed = closed; S.deps.closeRoom = (code, why) => { closed.push([code, why]); S.rooms.delete(code); };
  clock = T0 - 5 * MIN; await S.cups.tick(true); clock = T0 + 1000; await S.cups.tick(true); return S; };
const playing = (S) => { const br = S.cups.bracketOf(7); return br ? RU.allMatches(br).filter((x) => x.m.st === 'play') : []; };
const win = (S, x, side = 0) => S.cups.finish(...rkOf(S, x.m.room, side));
const label = (S, x) => RU.matchLabel(S.cups.bracketOf(7), x.r, x.i);
{ // 循環賽 4 隊、休息 10 分鐘、同時最多 1 場：一場接一場、每隊都打 3 場、第三名有獎盃
  const S = await begin(4, { format: 'rr', courts: 1, rest_min: 10 }); let games = 0, last = null; const at = [];
  for (let k = 0; k < 2000 && S.cups.bracketOf(7); k++) {
    const p = playing(S); assert.ok(p.length <= 1, '同時最多一場');
    if (p.length) { at.push(clock); assert.match(label(S, p[0]), /^循環賽 第 [1-6] 場$/); clock += 20 * MIN; last = await win(S, p[0], games % 2); games++; } else { clock += 15e3; await S.cups.tick(true); }
  }
  assert.equal(games, 6); assert.deepEqual(last.cup.podium.map((x) => x.p), [1, 2, 3]);
  const f = S.calls.find(([fn]) => fn === 'cup_finish')[1]; assert.equal(f.p_first.length, 1); assert.equal(f.p_third.length, 1, '循環賽第三名有獎盃');
  assert.equal(S.pushes.filter(([, m]) => m.e === 'update').length > 0, true);
}
{ // 循環賽結果：輸了不是「止步」（stay），寫下一場
  const S = await begin(4, { format: 'rr' }), p = playing(S); assert.equal(p.length, 2, '沒設同時場數：同一輪一起打');
  const res = await win(S, p[0], 0); assert.equal(res.list.p10.won, false); assert.equal(res.list.p10.stay, 1); assert.equal(res.list.p10.next, '循環賽 第 2 輪'); assert.equal(res.list.p10.place, undefined);
}
{ // 分組 8 隊＋季軍戰：分組打完才排淘汰賽；季軍戰跟決賽同時開打（12-25 使用者）；決賽可以多打幾局
  const S = await begin(8, { format: 'gko', third: true, best_of: 1, best_final: 5 }), seq = []; let fin = null;
  for (let k = 0; k < 3000 && S.cups.bracketOf(7); k++) { const p = playing(S); if (p.length) { seq.push(label(S, p[0])); const bo = S.rooms.get(p[0].m.room).m.bo; assert.equal(bo, label(S, p[0]) === '決賽' ? 5 : 1); clock += 5 * MIN; const r = await win(S, p[0], k % 2); if (r?.cup.podium) fin = r; if (label(S, p[0]) === '季軍戰') assert.equal(p.length, 2, '季軍戰、決賽同時在打'), assert.ok(Object.values(r.list).some((x) => x.place === 3)); } else { clock += 15e3; await S.cups.tick(true); } }
  assert.equal(seq.length, 12 + 2 + 2); assert.match(seq[0], /^分組賽 第 [12] 組 第 \d 場$/); assert.deepEqual(seq.slice(-4), ['準決賽 第 1 場', '準決賽 第 2 場', '季軍戰', '決賽']); assert.deepEqual(fin.cup.podium.map((x) => x.p), [1, 2, 3]);
}
for (const first of ['決賽', '季軍戰']) {   // 12-25 使用者「季軍戰跟冠軍戰同時打啊」：4 隊，兩場一起開；哪一場先打完都要對，整場等兩場都打完才結束
  const S = await begin(4, { third: true, best_of: 1 }); await win(S, playing(S)[0], 0); clock += 90e3; await S.cups.tick(true); assert.deepEqual(playing(S).map((x) => label(S, x)), ['準決賽 第 2 場'], '另一場準決賽還沒打完：都不開');
  await win(S, playing(S)[0], 1); clock += 30e3; await S.cups.tick(true); assert.equal(playing(S).length, 0, '還在休息 1 分鐘'); clock += 45e3; await S.cups.tick(true);
  const two = playing(S); assert.deepEqual(two.map((x) => label(S, x)), ['季軍戰', '決賽']); assert.equal(two[0].m.at, two[1].m.at, '同一時間開打');
  const T3 = [two[0].m.a, two[0].m.b], T1 = [two[1].m.a, two[1].m.b]; assert.equal(new Set([...T3, ...T1]).size, 4);
  const x1 = two.find((x) => label(S, x) === first), x2 = two.find((x) => x !== x1), r1 = await win(S, x1, 0); clock += 5 * MIN; await S.cups.tick(true);
  assert.ok(S.cups.bracketOf(7), '還有一場在打：整場還沒結束'); assert.ok(!S.calls.some(([fn]) => fn === 'cup_finish'));
  const places = (r) => [...new Set(Object.values(r.list).map((x) => x.place || 0))].sort();
  if (first === '決賽') { assert.deepEqual(places(r1), [1, 2], '決賽先打完：馬上知道冠亞軍'); assert.deepEqual(r1.cup.podium.map((x) => x.p), [1, 2]); } else { assert.deepEqual(places(r1), [0, 3]); assert.equal(r1.cup.podium, undefined, '季軍戰先打完：等決賽才頒獎'); }
  const r2 = await win(S, x2, 0); assert.deepEqual(places(r2), first === '決賽' ? [0, 3] : [1, 2]); assert.deepEqual(r2.cup.podium.map((x) => x.p), [1, 2, 3]);
  assert.equal(S.calls.filter(([fn]) => fn === 'cup_finish').length, 1, '兩場都打完才發獎，只發一次'); const [, fin] = S.calls.find(([fn]) => fn === 'cup_finish'); assert.ok(fin.p_first.length && fin.p_second.length && fin.p_third.length); assert.ok(!S.cups.bracketOf(7));
}
{ // 同時只能打一場：季軍戰先打、決賽壓軸；決賽改天打的話季軍戰跟著改到同一天
  const S = await begin(4, { third: true, best_of: 1, courts: 1 }), seq = []; for (let k = 0; k < 400 && S.cups.bracketOf(7); k++) { const p = playing(S); assert.ok(p.length <= 1); if (p.length) { seq.push(label(S, p[0])); await win(S, p[0], 0); } else { clock += 15e3; await S.cups.tick(true); } } assert.deepEqual(seq.slice(-2), ['季軍戰', '決賽']);
  const D1 = clock + 24 * 60 * MIN, Q = await begin(4, { third: true, best_of: 1, plan: { k0: new Date(D1).toISOString() } }); for (const x of playing(Q)) await win(Q, x); clock = D1 - 60 * MIN; await Q.cups.tick(true); assert.equal(playing(Q).length, 0); clock = D1 + 1000; await Q.cups.tick(true); assert.deepEqual(playing(Q).map((x) => label(Q, x)), ['季軍戰', '決賽']);
}
{ // 改天：準決賽隔天才打。隔天之前不開、不會被當成中斷取消；開打前 30、5 分鐘提醒；剛好那時候開
  const D1 = T0 + 24 * 60 * MIN, S = await begin(8, { plan: { k1: new Date(D1).toISOString() } });
  for (const x of playing(S)) await win(S, x);
  clock = T0 + 60 * MIN; await S.cups.tick(true); assert.equal(playing(S).length, 0, '準決賽要等到隔天');
  clock = D1 - 60 * MIN; await S.cups.tick(true); assert.ok(!S.calls.some(([fn]) => fn === 'cup_cancel'), '隔 23 小時不取消'); assert.equal(S.pushes.filter(([, m]) => m.e === 'soon').length, 0);
  clock = D1 - 29 * MIN; await S.cups.tick(true); await S.cups.tick(true); assert.equal(S.pushes.filter(([, m]) => m.e === 'soon' && m.at === D1).length, 4, '準決賽四隊各提醒一次');
  clock = D1 - 4 * MIN; await S.cups.tick(true); assert.equal(S.pushes.filter(([, m]) => m.e === 'soon').length, 8);
  clock = D1 + 1000; await S.cups.tick(true); assert.equal(playing(S).length, 2);
  // 伺服器重開：賽程表從資料庫接回來，照樣記得隔天才打
  const S2 = setup(() => [mkCup({ status: 'playing', host: 'x', rest_min: 1, entries: TEAMS(4), plan: { k0: new Date(D1).toISOString() }, bracket: RU.advance({ size: 4, out: [], rounds: [[{ a: 0, b: 1, w: 0, st: 'done', end: T0 }, { a: 2, b: 3, w: 2, st: 'done', end: T0 }], [{ a: -1, b: -1, st: 'wait' }]] }) })]);
  clock = T0 + 20 * 60 * MIN; await S2.cups.tick(true); assert.equal(S2.rooms.size, 0); assert.ok(!S2.calls.some(([fn]) => fn === 'cup_cancel')); clock = D1 + 1; await S2.cups.tick(true); assert.equal(S2.rooms.size, 1);
}
{ // 省流量：分好幾天打，下一場還很久時 5 分鐘才讀一次
  const S = await begin(4, { plan: { k0: new Date(T0 + 24 * 60 * MIN).toISOString() } }); for (const x of playing(S)) await win(S, x);
  clock = T0 + 5 * 60 * MIN; await S.cups.tick(true); const n = S.calls.filter(([f]) => f === 'cup_server_list').length; for (let k = 0; k < 20; k++) { clock += 15e3; await S.cups.tick(); } assert.equal(S.calls.filter(([f]) => f === 'cup_server_list').length, n + 1);
}
{ // 主辦：暫停 → 打完也不開下一場 → 繼續；現在開打（不等休息）；重打；改判；後面開打了就不能改
  const S = await begin(4, { rest_min: 30 }), [x, y] = playing(S);
  assert.deepEqual(await S.cups.run(7, 'hold', { min: 0, why: '設備問題' }), { ok: 1 }); await win(S, x); await win(S, y);
  clock += 60 * MIN; await S.cups.tick(true); assert.equal(playing(S).length, 0, '暫停中'); assert.equal(S.cur()[0].bracket.hold.why, '設備問題');
  assert.match((await S.cups.run(7, 'now', { r: 1, i: 0 })).err, /先按繼續/);
  assert.deepEqual(await S.cups.run(7, 'redo', { r: 0, i: 0 }), { ok: 1 }); let br = S.cups.bracketOf(7); assert.equal(br.rounds[0][0].st, 'wait'); assert.equal(br.rounds[1][0].a, -1, '決賽那格清回還不知道'); assert.equal(br.rounds[1][0].b, y.m.a);
  await S.cups.run(7, 'resume'); assert.equal(playing(S).length, 1, '重打那場馬上開（第一輪不用休息）'); const r2 = playing(S)[0]; clock += 10 * MIN;
  const loser = r2.m.b; assert.deepEqual(await S.cups.run(7, 'win', { r: 0, i: 0, w: loser }), { ok: 1 }); assert.match(S.closed.at(-1)[1], /主辦判定.*獲勝/); br = S.cups.bracketOf(7); assert.equal(br.rounds[1][0].a, loser); assert.equal(br.rounds[0][0].adj, 1);
  assert.equal(playing(S).length, 0, '還在休息'); assert.deepEqual(await S.cups.run(7, 'now', { r: 1, i: 0 }), { ok: 1 }); assert.equal(playing(S).length, 1);
  assert.match((await S.cups.run(7, 'redo', { r: 0, i: 1 })).err, /後面的比賽已經開打/); assert.match((await S.cups.run(7, 'win', { r: 0, i: 0, w: 9 })).err, /沒有這一隊/);
  clock += 5 * MIN; const f = await win(S, playing(S)[0]); assert.equal(f.cup.podium.length >= 2, true); assert.match((await S.cups.run(7, 'hold', {})).err, /已經結束/);
}
{ // 暫停到指定時間：時間到自己繼續
  const S = await begin(4); for (const x of playing(S)) await win(S, x); await S.cups.run(7, 'hold', { min: 40 }); clock += 39 * MIN; await S.cups.tick(true); assert.equal(playing(S).length, 0); clock += 2 * MIN; await S.cups.tick(true); assert.equal(playing(S).length, 1);
}
{ // 退賽：正在打的判對手贏、後面的場次直接算對手贏；只剩一隊也會結束
  const S = await begin(4, { format: 'rr' }), x = playing(S)[0], T = x.m.a; assert.deepEqual(await S.cups.run(7, 'out', { t: T }), { ok: 1 }); assert.equal(x.m.w, x.m.b); assert.match(S.closed[0][1], /退賽/);
  for (let k = 0; k < 500 && S.cups.bracketOf(7); k++) { const p = playing(S); if (p.length) { assert.ok(![p[0].m.a, p[0].m.b].includes(T)); await win(S, p[0]); } clock += 30e3; await S.cups.tick(true); }
  const f = S.calls.find(([fn]) => fn === 'cup_finish')[1].p_bracket; assert.equal(RU.standings(f).at(-1).t, T, '退賽排最後'); assert.equal(RU.allMatches(f).filter(({ m }) => m.ff).length, 3);
}
{ // 主辦在比賽中取消整場：還在打的房間請大家回大廳
  const S = await begin(4); let gone = false; const rpc = S.deps.rpc; S.deps.rpc = async (fn, a) => (fn === 'cup_server_list' && gone ? [] : rpc(fn, a)); gone = true; await S.cups.run(7, 'sync'); assert.equal(S.closed.length, 2); assert.equal(S.cups.bracketOf(7), undefined);
}
{ // 12-24 檢查：讀清單途中決賽剛好打完 → 手上的舊清單不能把賽程表裝回來、也不能誤報「主辦取消了」
  const S = await begin(2), rpc = S.deps.rpc; let open; const gate = new Promise((r) => { open = r; });
  S.deps.rpc = async (fn, a) => { const v = await rpc(fn, a); if (fn === 'cup_server_list') await gate; return v; };
  const p = S.cups.tick(true); await win(S, playing(S)[0]); assert.equal(S.calls.filter(([fn]) => fn === 'cup_finish').length, 1); open(); await p; S.deps.rpc = rpc;
  assert.equal(S.cups.bracketOf(7), undefined); const n = S.closed.length, k = S.rooms.size; clock += 61e3; await S.cups.tick(true); assert.equal(S.closed.length, n, '沒有誤報取消'); assert.equal(S.rooms.size, k, '沒有重開決賽');
}
{ // 清單讀壞（不是陣列、裡面有空的、時間怪怪的）：不丟錯、不當成全部取消，下次照常
  const S = await begin(4), rpc = S.deps.rpc, br = S.cups.bracketOf(7);
  for (const bad of [null, {}, 'x', 5]) { S.deps.rpc = async (fn, a) => (fn === 'cup_server_list' ? bad : rpc(fn, a)); clock += 61e3; await S.cups.tick(true); assert.equal(S.closed.length, 0); assert.equal(S.cups.bracketOf(7), br); }
  S.deps.rpc = async (fn, a) => (fn === 'cup_server_list' ? [null, {}, ...(await rpc(fn, a))] : rpc(fn, a)); await S.cups.tick(true); await S.cups.tick(); assert.equal(S.closed.length, 0); assert.equal(S.cups.bracketOf(7), br);
  for (const t of [-1, 1.5, undefined, 99]) assert.match((await S.cups.run(7, 'out', { t })).err, /沒有這一隊/); assert.equal(br.wd, undefined);
}
{ // 開打超過 90 分鐘才發現房間不見：有 081 → 暫停等主辦；沒貼 081（主辦沒有「繼續」可以按）→ 照以前取消、退報名費
  for (const rest of [1, undefined]) { const S = await begin(4, { rest_min: rest, host: U(0) }); S.rooms.clear(); clock += 100 * MIN; await S.cups.tick(true); const br = S.cups.bracketOf(7), stop = S.calls.filter(([fn]) => fn === 'cup_cancel'); assert.equal(S.rooms.size, 0); if (rest) { assert.ok(br.hold); assert.equal(stop.length, 0); } else { assert.equal(br, undefined); assert.equal(stop.length, 1); assert.equal(stop[0][1].p_why, '比賽中斷'); } }
}
{ // 還沒貼 081：清單沒有新欄位 → 跟以前一樣（單淘汰、休息 1 分鐘、等 10 分鐘、不會把不在清單上的當取消）
  const S = await begin(4, { rest_min: undefined, host: undefined }); assert.equal(S.rooms.values().next().value.m.wait, MIN); for (const x of playing(S)) await win(S, x); clock += 61e3; await S.cups.tick(true); assert.equal(playing(S).length, 1); assert.equal(RU.podiumOf(S.cups.bracketOf(7)).length, 0);
}
{ // 12-28 隊長幫隊員報名：送一次盃賽編號 → 只叫名單有變的人重讀；換掉的人也叫（收掉舊通知）；沒變、個人賽、抽籤後都不叫；剛辦的盃賽先讀清單；連按只讀一次
  let mode = 'team', status = 'open', ents = [entry(1, 0, false), entry(2, 0, false)], on = false;
  const S = setup(() => []), rpc = S.deps.rpc; S.deps.sleep = async (ms) => { clock += ms; };
  S.deps.rpc = async (fn, a) => (S.calls.push([fn, a]), fn === 'cup_server_list' ? (on ? [{ ...mkCup({ mode, status }), entries: undefined }] : []) : fn === 'cup_server_entries' ? structuredClone(ents) : rpc(fn, a));
  const got = async () => { S.pushes.length = 0; await S.cups.teamNews(7); assert.ok(S.pushes.every(([, m]) => m.k === 'cup' && m.e === 'team' && m.cup.id === 7)); return S.pushes.map(([u]) => u).sort(); };
  clock = T0 - 5 * 3600e3; await S.cups.tick(true); on = true; clock += 20e3;
  assert.deepEqual(await got(), [U(1), U(2)], '剛辦好的盃賽也說得到'); assert.deepEqual(await got(), [], '沒變就不說');
  ents = [entry(1, 0, false), entry(3, 0, false)]; assert.deepEqual(await got(), [U(2), U(3)], '換上來的、換掉的都說');
  S.calls.length = 0; await Promise.all([1, 2, 3, 4].map(() => S.cups.teamNews(7))); assert.equal(S.calls.filter(([fn]) => fn === 'cup_server_entries').length, 1, '連按只讀一次');
  ents = []; assert.deepEqual(await got(), [U(1), U(3)], '球隊退出');
  ents = [entry(4, 0, false)]; mode = 'solo'; clock += 1e3; await S.cups.tick(true); assert.deepEqual(await got(), [], '個人賽不說');
  mode = 'team'; status = 'done'; await S.cups.tick(true); assert.deepEqual(await got(), [], '不是報名中不說');
  for (const x of [0, -1, NaN, '7', null, 1.5]) assert.equal(await S.cups.teamNews(x), 0);
}
{ // 預估時間：8 隊單淘汰三局兩勝約 2 小時多（12-25 真人盃賽實際一場 31～53 分鐘）；同時一場就要將近 5 小時；改天的照改天算
  const c = { starts_at: new Date(T0).toISOString(), score_to: 25, best_of: 3, rest_min: 5, format: 'ko' }, h = (x) => (x.end - T0) / 36e5;
  const a = RU.estimate(c, 8), b = RU.estimate({ ...c, courts: 1 }, 8), d = RU.estimate({ ...c, plan: { k0: new Date(T0 + 24 * 36e5).toISOString() } }, 8);
  assert.equal(a.games, 7); assert.ok(h(a) > 2 && h(a) < 2.5, String(h(a))); assert.ok(h(b) > 4.4 && h(b) < 5.4, String(h(b))); assert.ok(h(d) > 24 && h(d) < 25);
}
console.log('PASS 盃賽各種賽制：2～16 隊單淘汰／循環／分組＋淘汰／季軍戰都打得完；休息、改天、提醒、同時場數、暫停、重打、改判、退賽、取消、預估時間');

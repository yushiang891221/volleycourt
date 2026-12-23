// WEB-029 快速配對：server/shared/matchmaker.mjs 的配對規則（假時鐘，不開伺服器）
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const { pathToFileURL } = require('node:url');

(async () => {
  const M = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'matchmaker.mjs')).href);
  const T0 = Date.UTC(2026, 11, 22, 13);   // 12-22 等待看時段：下面原本的檢查都在晚上尖峰（台灣 21:00，60 秒）跑
  let t = T0;
  const mk = () => M.createMatchmaker({ now: () => t });
  const ppl = (tag, n, rating = 1000) => Array.from({ length: n }, (_, i) => ({ player: `${tag}${i}`, name: `${tag}${i}`, rating }));
  const step = (mm, sec) => { const out = []; for (let i = 0; i < sec; i++) { t += 1000; out.push(...mm.tick()); } return out; };
  const humans = m => m.teams.map(x => x.length);

  // AI 強度照積分內插（曲線使用者會在管理平台調，所以照 AI_CURVE 本身檢查，不寫死數字）
  for (const [r, lv] of M.AI_CURVE) { assert.equal(M.aiLevelFor(r), Math.max(1, lv)); assert.equal(M.aiRatingFor(lv), r); }
  for (let r = 100, last = 0; r <= 12000; r += 100) { const lv = M.aiLevelFor(r); assert.ok(lv >= last, '分數越高電腦越強'); last = lv; }
  // 電腦隊友高一階：不比真人弱、分數越高不會反而變弱
  for (let r = 0, last = 0; r <= 12000; r += 100) { const lv = M.mateLevelFor(r); assert.ok(lv >= M.aiLevelFor(r) && lv >= last && lv <= 5); last = lv; }

  // 2026-12-13 使用者「電腦的分數跟強度沒什麼關聯」：名單分數＝實際強度＝算分；帳號自己的天梯分數再怎麼亂，也只在目標上下 150
  for (const target of [0, 500, 3000, 6000]) for (const x of M.botSeats(target, false, [200, 9000, 2500])) {
    assert.ok(Math.abs(x.rating - target) <= M.BOT_SPREAD); assert.equal(x.lv, M.aiLevelFor(x.rating)); assert.equal(x.calc, x.rating);
  }
  assert.deepEqual(M.botSeats(3000, false, [9000]).map(x => x.rating), [3000]);
  // 12-19 使用者「隊友最低球友＋一律高一階」：真人的電腦隊友最低 2 級（散開 ±150 也不掉到新手），算分照真人分數
  for (const r of [0, 300, 500, 1500, 3000]) for (const x of M.botSeats(r, true, [0, 9000, 2500])) { assert.ok(x.lv >= M.MATE_MIN_LV, `${r} 分的隊友 ${x.lv}`); assert.equal(x.calc, r); }
  { const src = fs.readFileSync(path.join(__dirname, '../server/rt/server.mjs'), 'utf8'); assert.ok(src.includes('const mateUp = [0, 1].map(t => match.teams[t].length > 0);'), '對面有真人也高一階'); }
  // 2026-12-13 使用者「輸一場扣超多、贏一場加超少」：對手全是電腦、隊友高一階時，隊友不算進隊伍平均 → 同實力贏 +23、輸 -23
  const { rankedChanges } = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'elo.mjs')).href);
  for (const n of [2, 6]) for (const r of [500, 1000, 2900, 3000, 4000]) {
    const mates = M.botSeats(r, true, Array(n - 1).fill(1234)), foes = M.botSeats(r, false, Array(n).fill(7777));
    assert.ok(mates.every(x => x.lv > foes[0].lv && x.rating > r), '隊友比對手強、分數也寫得比較高');
    const play = (winner, sc) => rankedChanges({ teams: [[{ player: 'a', rating: r }], []], n, lv: 3, winner, sc, aiRatings: [mates.map(x => x.calc), foes.map(x => x.calc)] })[0].delta;
    assert.equal(play(0, [15, 8]), 23); assert.equal(play(1, [7, 15]), -23); assert.equal(play(1, [13, 15]), -16);
  }
  assert.deepEqual(M.RANKED_RULES, { to: 15, bestOf: 1 });

  // 2026-12-16 使用者「盡量遇到真人，真的等不到才配 AI」：單人 2v2，沒人 → 60 秒後才 AI 補位
  t = T0; let mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) });
  assert.equal(step(mm, 59).length, 0);
  let got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [1, 0]); assert.deepEqual(got[0].ai, [1, 2]);

  // 兩個單人 2v2：60 秒內等第 3、4 個真人；等不到才同一場各在一邊、空位補 AI（不會兩人一隊打電腦）
  t = T0; mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) }); mm.add({ key: 's2', mode: '2v2', players: ppl('b', 1) });
  assert.equal(step(mm, 59).length, 0);
  got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [1, 1]);
  // 四個單人 2v2 → 馬上 2 對 2 全真人
  t = T0; mm = mk(); for (const k of 'abcd') mm.add({ key: k, mode: '2v2', players: ppl(k, 1) });
  got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [2, 2]);

  // 2v2：組隊 2 人 ＋ 兩個單人 → 2 對 2 全真人
  t = T0; mm = mk(); mm.add({ key: 'p1', mode: '2v2', players: ppl('p', 2) }); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) }); mm.add({ key: 's2', mode: '2v2', players: ppl('b', 1) });
  got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [2, 2]);

  // 6v6：4 人隊 vs 2 人隊＋2 單排 → 湊成 4 對 4（隊伍不拆開）
  t = T0; mm = mk(); mm.add({ key: 'p4', mode: '6v6', players: ppl('x', 4) }); mm.add({ key: 'p2', mode: '6v6', players: ppl('y', 2) });
  mm.add({ key: 's1', mode: '6v6', players: ppl('a', 1) }); mm.add({ key: 's2', mode: '6v6', players: ppl('b', 1) });
  assert.equal(step(mm, 59).length, 0, '6v6 60 秒內只開 12 個真人的場');
  got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [4, 4]);
  const teamOf = p => got[0].teams.findIndex(team => team.some(x => x.player === p));
  assert.ok(['x0', 'x1', 'x2', 'x3'].every(p => teamOf(p) === teamOf('x0')), '組隊的人在同一邊');
  assert.equal(teamOf('y0'), teamOf('y1'));

  // 4 人隊 vs 1 人：差 3 超過 6v6 允許的 2 → 不配；4 人以上 90 秒後 AI 補
  t = T0; mm = mk(); mm.add({ key: 'p4', mode: '6v6', players: ppl('x', 4) }); mm.add({ key: 's1', mode: '6v6', players: ppl('a', 1), since: T0 + 20000 });
  assert.equal(step(mm, 89).filter(m => m.keys.includes('p4')).length, 0);
  got = step(mm, 1).filter(m => m.keys.includes('p4')); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [4, 0]);

  // 60 秒前要全真人；60 秒後 2v2 允許差 1
  t = T0; mm = mk(); mm.add({ key: 'p2', mode: '2v2', players: ppl('x', 2) }); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) });
  assert.equal(step(mm, 59).length, 0);
  got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [2, 1]);

  // 分數範圍：前 30 秒差 500 內、30 秒後差 1000 內（都要全真人）、60 秒後差 2000 內
  const four = (rs) => { t = T0; const m = mk(); rs.forEach((r, i) => m.add({ key: 'k' + i, mode: '2v2', players: ppl('r' + i, 1, r) })); return m; };
  mm = four([1000, 1000, 1000, 1400]); assert.equal(step(mm, 1).length, 1, '差 400 馬上配');
  mm = four([1000, 1000, 1000, 1800]); assert.equal(step(mm, 29).length, 0); assert.equal(step(mm, 1).length, 1, '差 800 等 30 秒');
  t = T0; mm = mk(); mm.add({ key: 'lo', mode: '2v2', players: ppl('l', 1, 1500) }); mm.add({ key: 'hi', mode: '2v2', players: ppl('h', 1, 2900) });
  assert.equal(step(mm, 59).length, 0); got = step(mm, 1); assert.equal(got.length, 1); assert.deepEqual(humans(got[0]), [1, 1], '新手 vs 野場小白差 1400 等 60 秒才一起打');
  // 段位差兩階（菜雞 1000 vs 野場小白 2500）：分數雖在 2000 內也不同房，各自補 AI
  t = T0; mm = mk(); mm.add({ key: 'lo', mode: '2v2', players: ppl('l', 1, 1000) }); mm.add({ key: 'hi', mode: '2v2', players: ppl('h', 1, 2500) });
  got = step(mm, 60); assert.equal(got.length, 2); assert.ok(got.every(m => m.teams.flat().length === 1), '段位差兩階各自打電腦');
  // 三人：中間的人不會把差兩階的兩邊拉進同一場
  t = T0; mm = mk(); mm.add({ key: 'a', mode: '2v2', players: ppl('a', 1, 900) }); mm.add({ key: 'b', mode: '2v2', players: ppl('b', 1, 1500) }); mm.add({ key: 'c', mode: '2v2', players: ppl('c', 1, 2100) });
  got = step(mm, 60); assert.ok(got.every(m => { const ts = m.teams.flat().map(p => M.tierIdx(p.rating)); return Math.max(...ts) - Math.min(...ts) <= 1; }));
  t = T0; mm = mk(); mm.add({ key: 'lo', mode: '2v2', players: ppl('l', 1, 1000) }); mm.add({ key: 'hi', mode: '2v2', players: ppl('h', 1, 3500) });
  got = step(mm, 60); assert.equal(got.length, 2, '差 2500 各自打電腦');

  // 不同模式不會配在一起
  t = T0; mm = mk(); mm.add({ key: 'a', mode: '2v2', players: ppl('a', 1) }); mm.add({ key: 'b', mode: '6v6', players: ppl('b', 1) });
  assert.equal(step(mm, 3).length, 0);

  // 直接用 AI 開打：30 秒前無效、30 秒後下一輪就開
  t = T0; mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) });
  step(mm, 29); assert.equal(mm.aiNow('s1'), false); assert.equal(mm.status('s1').canAI, false); step(mm, 1); assert.equal(mm.status('s1').canAI, true); assert.equal(mm.aiNow('s1'), true); assert.equal(step(mm, 1).length, 1);

  // 取消後不會被配到
  t = T0; mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) }); mm.remove('s1'); mm.add({ key: 's2', mode: '2v2', players: ppl('b', 1) });
  got = step(mm, 1); assert.equal(got.length, 0);

  // 座位表：每邊 n 格、AI 是 null、真人有自己的房間 id 和暱稱、房主是第一隊的人
  const plan = M.planFor({ n: 6, lv: 3, teams: [ppl('x', 4), ppl('y', 2)] });
  assert.equal(plan.picks.length, 12); assert.equal(plan.picks.slice(0, 6).filter(Boolean).length, 4); assert.equal(plan.picks.slice(6).filter(Boolean).length, 2);
  assert.equal(Object.keys(plan.names).length, 6); assert.ok(plan.picks.slice(0, 6).includes(plan.host)); assert.equal(plan.ids.get('x0').length, 11);
  { // 12-19 盃賽假人：左邊那隊一個真人都沒有（全是測試員補的假人）→ 房主是右邊那隊的人，不可以當掉（台北以前卡在「帶你進場中」）
    const p2 = M.planFor({ n: 6, lv: 3, teams: [[], ppl('y', 1)] });
    assert.equal(p2.host, p2.ids.get('y0')); assert.ok(p2.picks.slice(0, 6).every(x => x === null));
  }

  // 接大廳：隊長才能開始、狀態每秒送、配到送 mm-found、隊伍變動取消
  t = T0; const inbox = new Map(), socks = [];
  const sock = (id, player, name) => { const ws = { meta: { id, player, name } }; socks.push(ws); inbox.set(player, []); return ws; };
  let party = { id: 'P', mode: '2v2', leader: 'A', players: ['A', 'B'] };
  const R = M.createRanked({ send: (ws, o) => inbox.get(ws.meta.player).push(o), sockets: () => socks, parties: { partyOf: p => party && party.players.includes(p) ? party : null }, now: () => t,
    openRoom: m => { const pl = M.planFor(m); return { forPlayer: p => ({ room: 'ROOM1', mode: m.mode, me: pl.ids.get(p), host: pl.host === pl.ids.get(p) }) }; } });
  const a = sock('ca', 'A', '阿明'), b = sock('cb', 'B', '小晴'), c = sock('cc', 'C', '阿哲');
  const lastOf = (p, k) => inbox.get(p).filter(o => o.k === k).pop();
  R.handle(b, { k: 'mm-start', mode: '2v2' }); assert.equal(lastOf('B', 'mm-error').reason, '只有隊長可以開始配對');
  R.handle(a, { k: 'mm-start', mode: '6v6' }); assert.equal(lastOf('A', 'mm-error').reason, '隊伍模式和選的模式不一樣');
  R.handle(a, { k: 'mm-start', mode: '2v2' }); assert.equal(lastOf('B', 'mm-status').state, 'searching');
  party = { ...party, players: ['A'] }; t += 1000; R.tick();
  assert.equal(lastOf('A', 'mm-status').state, 'idle'); assert.equal(lastOf('A', 'mm-status').reason, '隊伍有變動，已取消配對');
  party = { id: 'P', mode: '2v2', leader: 'A', players: ['A', 'B'] };
  R.handle(a, { k: 'mm-start', mode: '2v2' }); R.handle(c, { k: 'mm-start', mode: '2v2' });
  t += 1000; R.tick(); assert.equal(lastOf('C', 'mm-found'), undefined, '2 人對 1 人：60 秒內不配');
  assert.equal(lastOf('C', 'mm-status').note, '正在找 1 人隊伍');
  t += 58000; R.tick(); assert.equal(lastOf('C', 'mm-found'), undefined);
  t += 1000; R.tick();
  for (const p of ['A', 'B', 'C']) { const f = lastOf(p, 'mm-found'); assert.ok(f && f.room === 'ROOM1' && /^q[0-9a-f]{10}$/.test(f.me), p + ' 收到 mm-found'); }
  assert.equal(['A', 'B', 'C'].filter(p => lastOf(p, 'mm-found').host).length, 1, '只有一個人帶房間流程');
  R.handle(c, { k: 'mm-cancel' }); assert.equal(lastOf('C', 'mm-status').state, 'idle');
  R.stop();

  // 12-22 使用者「可以 其他時間改25秒」＋「晚上 8～11 點維持 60 秒」：台灣時間看時段
  const TW = (h, m = 0, sec = 0) => Date.UTC(2026, 11, 22, h - 8, m, sec);   // 台灣幾點
  assert.equal(M.isPeak(TW(19, 59)), false); assert.equal(M.isPeak(TW(20)), true); assert.equal(M.isPeak(TW(22, 59)), true); assert.equal(M.isPeak(TW(23)), false); assert.equal(M.isPeak(TW(9)), false);
  assert.equal(M.isPeak(Date.UTC(2026, 11, 22, 12, 30)), true, 'UTC 12:30＝台灣 20:30');
  { // 非尖峰（下午 3 點）：單人 25 秒補 AI、12 秒可以按直接用 AI、前 12 秒只找差 500
    const OFF = TW(15); t = OFF; mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) });
    assert.equal(mm.status('s1').aiAt, 25); assert.equal(step(mm, 24).length, 0, '非尖峰 25 秒內不補 AI'); assert.equal(step(mm, 1).length, 1, '非尖峰 25 秒補 AI');
    t = OFF; mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) });
    step(mm, 11); assert.equal(mm.aiNow('s1'), false); step(mm, 1); assert.equal(mm.status('s1').canAI, true); assert.equal(mm.aiNow('s1'), true);
    t = OFF; mm = mk(); [1000, 1000, 1000, 1800].forEach((r, i) => mm.add({ key: 'k' + i, mode: '2v2', players: ppl('r' + i, 1, r) }));
    assert.equal(step(mm, 11).length, 0); assert.equal(step(mm, 1).length, 1, '非尖峰差 800 等 12 秒');
    t = OFF; mm = mk(); mm.add({ key: 'p4', mode: '6v6', players: ppl('x', 4) });
    assert.equal(mm.status('p4').aiAt, 40); assert.equal(step(mm, 39).length, 0); assert.equal(step(mm, 1).length, 1, '非尖峰 6 對 6 四人隊 40 秒');
    t = TW(21); mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) }); assert.equal(mm.status('s1').aiAt, 60, '尖峰 60 秒');
    t = TW(19, 59, 50); mm = mk(); mm.add({ key: 's1', mode: '2v2', players: ppl('a', 1) }); assert.equal(step(mm, 25).length, 1, '19:59 開始排的照非尖峰，跨過 20:00 不改規則');
  }

  // 12-23 使用者「積分賽改弱」：1000 分以下對手電腦再變弱，0 分最弱、慢慢接到 1000 分剛好恢復正常；連輸 3 場用最弱的 1
  for (let r = 0, last = Infinity; r <= 1000; r += 100) { const k = M.rookieFor(r); assert.ok(k < last, `${r} 分要比低分的強`); last = k; }
  for (const r of [1000, 1001, 3000, 9000]) assert.equal(M.rookieFor(r), 0);
  assert.equal(M.rookieFor(500, true), 1); assert.ok(M.rookieFor(0) < 1);
  // 12-22 使用者「連輸3場對新手來說的話就可以遇到最爛的AI」＋「新手＝天梯 1000 分以下」
  {
    const run = {};
    const lose = (...ps) => M.lossRunAfter(run, ps.map(player => ({ player, won: false })));
    lose('n'); lose('n'); assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 800 }], []], p => run[p]), [false, false], '連輸 2 場還沒');
    lose('n'); assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 800 }], []], p => run[p]), [true, false], '連輸 3 場對面電腦最弱');
    assert.deepEqual(M.easyFoes([[], [{ player: 'n', rating: 1000 }]], p => run[p]), [false, true], '1000 分剛好也算');
    assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 1001 }], []], p => run[p]), [false, false], '1000 分以上不算');
    assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 800 }], [{ player: 'x', rating: 800 }]], p => run[p]), [false, false], '對面有真人照舊');
    assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 800 }, { player: 'f', rating: 900 }], []], p => run[p]), [false, false], '組隊時隊友沒連輸不算');
    M.lossRunAfter(run, [{ player: 'n', won: false, zero: true }, { player: 'q', won: false }], new Set(['q'])); assert.equal(run.n, 3, '斷線但隊伍贏不算輸'); assert.equal(run.q, undefined, '隊友棄權不算輸');
    M.lossRunAfter(run, [{ player: 'n', won: true }]); assert.equal(run.n, undefined, '贏一場就恢復');
    assert.deepEqual(M.easyFoes([[{ player: 'n', rating: 800 }], []], p => run[p]), [false, false]);
    assert.ok(M.botSeats(0, false, [100, 5000, 200]).every(x => x.lv < 1.1 && x.calc <= M.BOT_SPREAD), '最弱電腦：強度約 1 級、結算當 0 分附近');
  }
  console.log('WEB-029 配對規則檢查通過');
})().catch(e => { console.error(e); process.exit(1); });

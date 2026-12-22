// 2026-12-10 積分賽棄權／斷線代打的結算（server/rt/server.mjs serverRecord、rankedQuit、rankedActiveFor；server/shared/ranked-result.mjs skip）
// - 棄權的人：只記成就（recordPartial）、積分算輸（中離：不減輕）
// - 他的隊友：只記成就、積分不動（不在 ranked-result 的變動裡）
// - 對手：照常記戰績、贏
// - 打完時還是電腦代打的人（人不在）：只記成就；連回來換回本人的照常記
// - 大廳：還有沒打完的積分賽、人不在場上 → 送 rk-active；人在場上、比賽結束、棄權過的不送
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return src.slice(i, j); };
  const code = cut('function partialFromResult', '\n}\n') + '\n}\n' + cut('function rankedActiveFor', '// ---- 大廳：照 rt-worker');
  const calls = [], sent = [];
  const env = {
    HOST_ID: 'srv', console: { log() {}, warn() {} },
    recordFor: (d, id) => ({ p_match: d.id, p_won: d.team[d.sc[0] > d.sc[1] ? 0 : 1].includes(id) }),
    recordMatchFor: (player, args) => { calls.push(['full', player, args.p_won]); return Promise.resolve({}); },
    recordPartial: (player) => { calls.push(['partial', player]); return Promise.resolve(null); },
    boardFor: (d) => ({ v: 1, id: d.id }), saveMatchBoard: () => Promise.resolve(true),   // 12-22 詳細對戰紀錄：結算時順便存計分板（這裡不測）
    rankedRooms: new Map(), hosts: new Map(), rooms: new Map(), L: { send: (ws, m) => sent.push(m) },
  };
  const fn = new Function(...Object.keys(env), code + '\nreturn { serverRecord, rankedQuit, rankedActiveFor, matchDecided };');
  const S = fn(...Object.values(env));
  const U = n => `00000000-0000-0000-0000-00000000000${n}`;
  // 12-21 matchDecided 跟 engine/rules.js 一致：2 對 2 Deuce 打到贏 2 分（17:16 還沒分出勝負、19:17 才算）
  { const D = sc => S.matchDecided({ phase: 'dead', sc, to: 15, six: false, bestOf: 1 }); assert.equal(D([17, 16]), false, '17:16 還沒結束'); assert.equal(D([15, 14]), false); assert.equal(D([19, 17]), true); assert.equal(D([15, 3]), true); }
  const ws = (id, player) => ({ readyState: 1, meta: { id, player }, send() {} });
  // 棄權：qa（第 0 隊）主動離開；qb 是隊友；qc、qd 是對手
  const d = { e: 'result', id: 'M1', sc: [10, 11], team: [['qa', 'qb'], ['qc', 'qd']], perf: { qa: { t: 3 }, qb: { t: 4 }, qc: { t: 5 }, qd: { t: 1 } }, sec: 200 };
  const set = new Set([ws('qa', U(1)), ws('qb', U(2)), ws('qc', U(3)), ws('qd', U(4))]);
  S.serverRecord('R1', d, set, { forfeit: { id: 'qa', team: 0 }, subbed: new Set(), byId: new Map() });
  await new Promise(r => setTimeout(r, 10));
  const by = p => calls.filter(c => c[1] === p).map(c => c[0] + (c[0] === 'full' ? (c[2] ? '贏' : '輸') : ''));
  assert.deepEqual(by(U(1)), ['partial'], '棄權的人只記成就'); assert.deepEqual(by(U(2)), ['partial'], '隊友只記成就、不算輸贏');
  assert.deepEqual(by(U(3)), ['full贏'], '對手照常記、贏'); assert.deepEqual(by(U(4)), ['full贏']);
  // 打完時 qd 還是電腦代打（人不在 set 裡）→ 只記成就；qc 照常
  calls.length = 0;
  const d2 = { ...d, id: 'M2', sc: [25, 20] }, set2 = new Set([ws('qa', U(1)), ws('qb', U(2)), ws('qc', U(3))]);
  S.serverRecord('R2', d2, set2, { subbed: new Set(['qd']), byId: new Map([['qd', U(4)]]) });
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(by(U(4)), ['partial'], '代打到最後的人只記成就'); assert.deepEqual(by(U(1)), ['full贏']); assert.deepEqual(by(U(3)), ['full輸']);
  // 積分：skip 的人不在變動裡；棄權的人（不在 present）算輸
  const { settleRanked } = await import(pathToFileURL(path.join(root, 'server/shared/ranked-result.mjs')).href);
  const rk = { plan: { count: 2, lv: 3, picks: ['qa', 'qb', 'qc', 'qd'] }, byId: new Map([['qa', 'A'], ['qb', 'B'], ['qc', 'C'], ['qd', 'D']]) };
  let rep = null;
  const r = await settleRanked({ code: 'R1', rk, d, present: new Set(['qb', 'qc', 'qd']), skip: new Set(['B']), ratingsOf: async ps => new Map(ps.map(x => [x, { rating: 1000, games: 20 }])), reportMatch: async (c, m, ch) => { rep = ch; return { ratings: Object.fromEntries(ch.map(x => [x.player, x.after])) }; } });
  assert(!r.list.qb && !rep.some(c => c.player === 'B'), '隊友積分不動、不寫進資料庫');
  assert(r.list.qa.won === false && r.list.qa.delta < 0, '棄權的人扣分'); assert(r.list.qc.won && r.list.qc.delta > 0 && r.list.qd.won, '對手加分');
  // 棄權：還沒分出勝負才收；分出勝負、被代打中、不是這場的人都不理
  const mk = (over = false) => { const h = { running: true, subbed: new Set(), g: { VM: { phase: over ? 'over' : 'rally', sc: [3, 4], to: 15, team: [['qa'], ['qc']] } }, quit: [], forfeit(id) { this.quit.push(id); } }; return h; };
  env.rankedRooms.set('R3', rk); const h3 = mk(); env.hosts.set('R3', h3);
  S.rankedQuit('R3', { id: 'qz' }); S.rankedQuit('R3', { id: 'qa' }); assert.deepEqual(h3.quit, ['qa'], '這場的人才能棄權');
  h3.g.VM.sc = [15, 3]; h3.g.VM.phase = 'dead'; h3.quit.length = 0; S.rankedQuit('R3', { id: 'qa' }); assert.deepEqual(h3.quit, [], '分出勝負後不算棄權');
  // 大廳帶回比賽
  rk.plan.ids = new Map([['A', 'qa']]); h3.g.VM.sc = [3, 4]; h3.g.VM.on = true;
  const lobbyWs = player => ({ meta: { player } });
  S.rankedActiveFor(lobbyWs('A')); assert.equal(sent.at(-1)?.k, 'rk-active'); assert.equal(sent.at(-1).me, 'qa'); assert.equal(sent.at(-1).room, 'R3'); assert(!('ids' in sent.at(-1).plan), '不送 ids');
  sent.length = 0; env.rooms.set('R3', new Set([{ readyState: 1, meta: { id: 'qa' } }])); S.rankedActiveFor(lobbyWs('A')); assert.equal(sent.length, 0, '人已經在場上不送');
  env.rooms.clear(); h3.forfeitBy = { id: 'qc' }; S.rankedActiveFor(lobbyWs('A')); assert.equal(sent.length, 0, '有人棄權（打完了）不送');
  h3.forfeitBy = null; S.rankedActiveFor(lobbyWs('Z')); assert.equal(sent.length, 0, '不是這場的人不送');
  console.log('PASS rk-forfeit：棄權的人只記成就＋扣分、隊友積分不動、對手贏；代打到最後只記成就；大廳帶回比賽');
  process.exit(0);
})().catch(e => { console.error('FAIL rk-forfeit', e); process.exit(1); });

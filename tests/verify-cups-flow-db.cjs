// 12-24 真的資料庫函式（PGlite 跑 supabase/*.sql）＋真的台北盃賽程式（server/shared/cup.mjs）一起跑完整場：
//   分組循環＋淘汰＋季軍戰、一次 2 場、休息 10 分、淘汰賽改到隔天；中間伺服器重開、主辦暫停、改時間、判退賽；最後看獎盃、稱號、分錢。再跑一場主辦中途取消的
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec('grant usage on schema public to service_role');
  const { createCups } = await import('../server/shared/cup.mjs'), RU = await import('../js/cup-rules.js');
  const MIN = 60e3, one = async (u, sql, params) => (await db.as(u, `select ${sql} as v`, params))[0].v;
  const T = await db.player('主辦人', { exp: 0, coins: 0 }); await db.query('insert into public.cup_testers(user_id) values ($1)', [T]);
  const coins = async (u) => Number((await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins);
  const P = []; for (let i = 0; i < 8; i++) P.push(await db.player('隊員' + i, { exp: 5000, coins: 1000 }));
  const rpc = async (fn, args) => {
    const k = Object.keys(args), list = k.map((x, i) => `${x} => $${i + 1}${/^p_(first|second|third)$/.test(x) ? '::uuid[]' : ''}`).join(', ');
    await db.exec('begin; set local role service_role;');
    try { const r = await db.query(`select public.${fn}(${list}) as v`, k.map((x) => (x === 'p_bracket' ? JSON.stringify(args[x]) : args[x]))); await db.exec('commit'); return r.rows[0].v; } catch (e) { await db.exec('rollback'); throw e; }
  };
  const world = async (name, over) => {   // 開一場、8 隊各一人報名報到，回控制它的東西
    let clock = Date.now(), n = 0, C = null; const start = clock + 60 * MIN, rooms = new Map(), pushes = [], closed = [], id = Number((await one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ name, starts_at: new Date(start).toISOString(), co: [], min_lv: 1, min_humans: 1, max_teams: 8, roster: 6, fee: 100, best_of: 3, ...over(start) })])).id);
    for (let i = 0; i < 8; i++) await one(P[i], 'public.cup_join($1, $2)', [id, i]);
    await db.query('update public.cup_entries set checked_at = now() where cup_id = $1', [id]);
    const boot = () => { rooms.clear(); C = createCups({ rpc, log() {}, now: () => clock, rand: () => 0.4, ratingsOf: async () => new Map(), hasRoom: (r) => rooms.has(r), push: (u, m) => pushes.push([u, m]), closeRoom: (r, why) => { closed.push(why); rooms.delete(r); },
      openRoom: (c, teams, m) => { const code = 'ROOM' + ++n; rooms.set(code, { teams, m, cup: { id: c.id, name: c.name, title: c.title, m: { r: m.r, i: m.i } } }); return { code, forPlayer: () => ({ room: code }) }; } }); };
    boot();
    const W = { id, start, rooms, pushes, closed, boot, run: async (ms) => { clock += ms; await C.tick(true); }, to: async (ms) => { clock = ms; await C.tick(true); }, now: () => clock, op: (o, x) => C.run(id, o, x), row: async () => (await db.query('select * from public.cups where id = $1', [id])).rows[0],
      play: async (win = 0) => { const [code, R] = [...rooms][0], ps = R.teams.map((t) => t.map((p) => p.player)), byId = new Map(ps.flat().map((u, k) => ['q' + k, u])), picks = [...byId.keys()]; rooms.delete(code); clock += 5 * MIN;
        return C.finish(code, { cup: R.cup, plan: { count: ps[0].length, picks }, byId, came: new Set(picks) }, { six: true, bo: R.m.bo, sets: win ? [1, 2] : [2, 0], setLog: win ? [[25, 20], [20, 25], [10, 15]] : [[25, 20], [25, 18]] }); } };
    return W;
  };

  const W = await world('跨天盃', (s) => ({ format: 'gko', third: true, best_final: 5, courts: 2, rest_min: 10, plan: { ko: new Date(s + 24 * 60 * MIN).toISOString() } }));
  await W.to(W.start - 5 * MIN + 1000); let c = await W.row(); assert.equal(c.status, 'drawn', '開賽前 5 分鐘抽籤'); assert.equal(c.bracket.fmt, 'gko'); assert.equal(c.bracket.pre.flat().length, 12);
  await W.to(W.start + 1000); assert.equal(W.rooms.size, 2, '一次兩場');
  let games = 0; for (let k = 0; k < 400 && games < 8; k++) { if (W.rooms.size) { await W.play(games % 3 === 1 ? 1 : 0); games++; } else await W.run(30e3); assert.ok(W.rooms.size <= 2); }
  // 分組打到一半：主辦暫停、把淘汰賽再延 2 小時、伺服器重開；都要記得
  assert.deepEqual(await W.op('hold', { min: 0, why: '停電' }), { ok: 1 }); const day2 = W.start + 26 * 60 * MIN;
  await one(T, 'public.cup_plan($1, $2::jsonb)', [W.id, JSON.stringify({ plan: { ko: new Date(day2).toISOString() }, rest_min: 5, notice: '明天晚上見' })]);
  W.boot(); await W.run(30 * MIN); assert.equal(W.rooms.size, 0, '重開後還是暫停'); c = await W.row(); assert.equal(c.bracket.hold.why, '停電'); assert.equal(c.rest_min, 5);
  assert.deepEqual(await W.op('resume'), { ok: 1 }); for (let k = 0; k < 400 && games < 12; k++) { if (W.rooms.size) { await W.play(games % 3 === 1 ? 1 : 0); games++; } else await W.run(30e3); }
  assert.equal(games, 12); c = await W.row(); assert.ok(c.bracket.rounds[0].every((m) => m.a >= 0 && m.b >= 0 && m.st === 'wait'), '準決賽排好了'); const pub = await one(P[0], 'public.cup_get($1)', [W.id]); assert.equal(pub.notice, '明天晚上見'); assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}/.test(JSON.stringify(pub.bracket)), '賽程表裡沒有帳號編號');
  W.boot(); await W.to(day2 - 10 * MIN); assert.equal(W.rooms.size, 0, '隔天時間還沒到'); assert.equal((await W.row()).status, 'playing', '隔一天不會被取消'); assert.ok(W.pushes.some(([, m]) => m.e === 'soon'), '開打前提醒');
  await W.to(day2 + 1000); assert.equal(W.rooms.size, 2); await W.play(); await W.play(1);
  // 季軍戰其中一隊退賽 → 另一隊季軍；決賽五局、打完發獎
  const br = (await W.row()).bracket, gone = br.third.a, third = br.third.b; assert.deepEqual(await W.op('out', { t: gone }), { ok: 1 }); assert.equal((await W.row()).bracket.third.w, third);
  for (let k = 0; k < 60 && !W.rooms.size; k++) await W.run(30e3); const [R] = W.rooms.values(); assert.equal(R.m.round, '決賽'); assert.equal(R.m.bo, 5); const f = await W.play(); assert.deepEqual(f.cup.podium.map((x) => x.p), [1, 2, 3]);
  c = await W.row(); assert.equal(c.status, 'done'); assert.ok(c.ended_at); const pod = RU.podiumOf(c.bracket), tro = (await db.query('select user_id, place from public.cup_trophies where cup_id = $1 order by place', [W.id])).rows;
  assert.deepEqual(tro.map((x) => [x.place, x.user_id]), pod.map((x) => [x.p, P[x.t]]), '冠亞季軍獎盃（季軍的比賽都在伺服器重開前打的也有）');
  assert.ok((await db.query('select achievements from public.player_progress where user_id = $1', [P[pod[0].t]])).rows[0].achievements.includes('cup' + W.id)); assert.equal(await coins(T), 800, '報名費給主辦');
  assert.deepEqual((await db.query('select count(*)::int n from public.cup_entries where cup_id = $1 and paid > 0', [W.id])).rows[0].n, 0);

  const X = await world('取消盃', () => ({ format: 'ko' })); await X.to(X.start - 5 * MIN + 1000); await X.to(X.start + 1000); assert.equal(X.rooms.size, 4); const b = await coins(P[0]);
  await one(T, 'public.cup_stop($1, $2)', [X.id, '人不夠']); await X.op('sync'); assert.equal(X.rooms.size, 0); assert.equal(X.closed.length, 4, '四間房的人都回大廳'); assert.equal(await coins(P[0]), b + 100, '退報名費');
  console.log('PASS 盃賽整場（真資料庫函式＋台北程式）：跨天、一次 2 場、暫停、改時間、重開兩次、退賽、季軍戰、獎盃、分錢、中途取消');
})().catch((e) => { console.error(e); process.exit(1); });

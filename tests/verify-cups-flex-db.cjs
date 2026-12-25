// 12-24 盃賽彈性安排（supabase/081）：賽制、休息、改天、報名截止、邀請碼、等級上限、撞期、主辦移人／請出去／整隊退出、比賽中改時間、取消退費、季軍獎盃、清單
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/081_cup_flex.sql'), 'utf8'));   // 可以重貼
  await db.exec('grant usage on schema public to service_role');
  const srv = async (sql, params) => { await db.exec('begin; set local role service_role;'); try { const r = await db.query(sql, params); await db.exec('commit'); return r.rows; } catch (e) { await db.exec('rollback'); throw e; } };
  const one = async (u, sql, params) => (await db.as(u, `select ${sql} as v`, params))[0].v;
  const inMin = (m) => new Date(Date.now() + m * 60e3).toISOString(), min = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 60e3);
  const wait3 = () => db.query("update public.cup_moves set last_at = now() - interval '1 minute'");
  const coins = async (u) => Number((await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins);
  const T = await db.player('主辦人', { exp: 0 }); await db.query('insert into public.cup_testers(user_id) values ($1)', [T]);
  const P = []; for (let i = 0; i < 10; i++) P.push(await db.player('球員' + i, { exp: 3000, coins: 1000 }));
  const host = (p) => one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ co: [], min_lv: 1, min_humans: 1, ...p })]);
  const edit = (id, p) => one(T, 'public.cup_edit($1, $2::jsonb)', [id, JSON.stringify(p)]);
  const join = async (u, id, t, code) => { await wait3(); return code === undefined ? one(u, 'public.cup_join(p_id => $1, p_team => $2)', [id, t]) : one(u, 'public.cup_join($1, $2, $3)', [id, t, code]); };
  const plan = (id, p, u = T) => one(u, 'public.cup_plan($1, $2::jsonb)', [id, JSON.stringify(p)]);
  assert.equal((await one(T, 'public.cup_me()')).sched, true);

  // 舊網頁送的表單（沒有新欄位）：跟以前一樣
  const old = await host({ name: '舊表單', starts_at: inMin(60) });
  assert.deepEqual([old.format, old.third, old.best_final, old.draw, old.courts, old.rest_min, old.wait_min, old.plan, old.max_lv, old.locked, old.notice], ['ko', false, null, 'rand', 0, 1, 10, {}, null, false, '']);
  assert.equal(min(old.starts_at, old.signup_until), 5);
  // 新設定
  const full = { name: '彈性盃', starts_at: inMin(24 * 60 * 20), format: 'gko', third: true, best_final: 5, draw: 'order', courts: 2, rest_min: 15, wait_min: 5, plan: { ko: inMin(24 * 60 * 21), k0: inMin(24 * 60 * 22) }, max_lv: 50, checkin_min: 60, close_min: 1440, code: ' ab12 ', fee: 100, max_teams: 8 };
  const c = await host(full);
  assert.deepEqual([c.format, c.third, c.best_final, c.draw, c.courts, c.rest_min, c.wait_min, c.max_lv, c.checkin_min, c.locked, c.code], ['gko', true, 5, 'order', 2, 15, 5, 50, 60, true, 'AB12'], '20 天後的比賽也能辦');
  assert.equal(min(c.starts_at, c.signup_until), 1440, '報名提早一天截止'); assert.deepEqual(Object.keys(c.plan).sort(), ['k0', 'ko']);
  const bad = async (p, re) => assert.rejects(host({ name: '壞', starts_at: inMin(120), ...p }), re, JSON.stringify(p));
  await bad({ format: 'abc' }, /bad format/); await bad({ format: 'rr', max_teams: 8 }, /too many for round robin/); await bad({ rest_min: 90 }, /bad schedule/); await bad({ courts: 9 }, /bad schedule/); await bad({ wait_min: 1 }, /bad schedule/);
  await bad({ plan: { k0: inMin(60) } }, /bad plan/); await bad({ plan: { k1: inMin(400), k0: inMin(300) } }, /bad plan/); await bad({ plan: { x: inMin(400) } }, /bad plan/); await bad({ plan: { k0: '亂寫' } }, /bad plan/);
  for (const k0 of ['261226', 'tomorrow', 'infinity', '2026-12-26', ' '.repeat(5000) + inMin(1500), inMin(1500).slice(0, -1), 20261226, null, {}]) await bad({ plan: { k0 } }, /bad plan/);
  await bad({ code: '中文碼' }, /bad code/); await bad({ min_lv: 20, max_lv: 10 }, /bad level/); await bad({ close_min: 200 }, /bad signup/); await bad({ checkin_min: 5 }, /bad checkin/); await bad({ starts_at: inMin(31 * 1440) }, /bad start/);
  // 修改：只改有送的；開賽時間改了、報名截止跟著移
  let e = await edit(c.id, { starts_at: inMin(24 * 60 * 20 + 60) }); assert.equal(min(e.starts_at, e.signup_until), 1440); assert.equal(e.rest_min, 15); assert.equal(e.code, 'AB12');
  e = await edit(c.id, { best_final: null, max_lv: null, code: '', close_min: 30 }); assert.deepEqual([e.best_final, e.max_lv, e.locked, min(e.starts_at, e.signup_until)], [null, null, false, 30]);
  await edit(c.id, { code: 'AB12', max_lv: 2 });
  // 等級上限、邀請碼、撞期；邀請碼只有主辦看得到
  await assert.rejects(join(P[0], c.id, 0, 'AB12'), /level too high/); await edit(c.id, { max_lv: 50 });
  await assert.rejects(join(P[0], c.id, 0), /wrong code/); { const w = await join(P[0], c.id, 0, 'zzzz'); assert.equal(w.err, 'wrong code'); assert.equal(w.me, null, '沒有加入'); assert.equal(w.code, null); assert.equal(await coins(P[0]), 1000); }
  let v = await join(P[0], c.id, 0, 'ab12'); assert.equal(v.code, null, '一般人看不到邀請碼'); assert.equal(v.locked, true); assert.equal(await coins(P[0]), 900);
  assert.equal((await db.query('select n from public.cup_moves where cup_id = $1 and user_id = $2', [c.id, P[0]])).rows[0].n, 1, '邀請碼打錯不算次數');
  v = await join(P[0], c.id, 1); assert.equal(v.me.team, 1, '換隊不用再打邀請碼');
  // 邀請碼 10 分鐘內猜錯 5 次就擋（猜對的也擋）、10 分鐘後再開；沒填不算；別人不受影響
  for (let i = 0; i < 7; i++) await assert.rejects(join(P[9], c.id, 0), /wrong code/);
  for (let i = 0; i < 5; i++) assert.equal((await join(P[9], c.id, 0, 'ZZZ' + i)).err, 'wrong code');
  await assert.rejects(join(P[9], c.id, 0, 'AB12'), /too many tries/); await assert.rejects(db.as(P[9], 'select * from public.cup_code_tries'), /permission denied/, '玩家看不到、改不了次數'); await assert.rejects(one(P[9], "public.cup_code_ok($1, 'AB12', 'AB12')", [P[9]]), /permission denied/);
  await db.query("update public.cup_code_tries set last_at = now() - interval '11 minutes' where user_id = $1", [P[9]]); assert.equal((await join(P[9], c.id, 0, 'ZZZZ')).err, 'wrong code'); v = await join(P[9], c.id, 0, 'AB12'); assert.equal(v.me.team, 0); assert.equal(v.err, undefined);
  const near = await host({ name: '撞期盃', starts_at: inMin(24 * 60 * 20 + 120) }); await assert.rejects(join(P[0], near.id, 0), /cup clash/); await join(P[1], near.id, 0);
  // 主辦移人、請出去、整隊退出
  await join(P[1], old.id, 0); await join(P[2], old.id, 0);
  await db.query('update public.cup_entries set paid = 50 where cup_id = $1', [old.id]);
  await assert.rejects(one(P[3], 'public.cup_put($1, $2, 1)', [old.id, '球員1']), /not host/);
  v = await one(T, 'public.cup_put($1, $2, 1)', [old.id, '球員1']); assert.deepEqual(v.teams.map((t) => t.t), [0, 1]);
  const b2 = await coins(P[1]); v = await one(T, 'public.cup_put($1, $2, null)', [old.id, '球員1']); assert.equal(await coins(P[1]), b2 + 50, '請出去退報名費'); assert.equal(v.n, 1);
  await assert.rejects(join(P[1], old.id, 0), /too many changes/, '被請出去這場不能再報'); await assert.rejects(one(T, 'public.cup_put($1, $2, null)', [old.id, '沒這人']), /not joined/);
  const b3 = await coins(P[2]); v = await one(T, 'public.cup_drop_team($1, 0)', [old.id]); assert.equal(await coins(P[2]), b3 + 50); assert.equal(v.n, 0);
  // 比賽中：改休息、改天、公告；報到截止後不能移人
  await db.query("update public.cups set status = 'playing', starts_at = now() - interval '30 hours', plan = jsonb_build_object('k1', now() - interval '6 hours') where id = $1", [near.id]);
  await assert.rejects(one(T, 'public.cup_put($1, $2, null)', [near.id, '球員1']), /cup locked/); await assert.rejects(plan(near.id, {}, P[1]), /not host/);
  const k1 = (await one(T, 'public.cup_get($1)', [near.id])).plan.k1;
  v = await plan(near.id, { rest_min: 20, courts: 1, notice: '決賽改到晚上', plan: { k1, k0: inMin(300) } }); assert.deepEqual([v.rest_min, v.courts, v.notice, Object.keys(v.plan).length], [20, 1, '決賽改到晚上', 2]);
  await assert.rejects(plan(near.id, { plan: { k0: inMin(-10) } }), /bad plan/, '新的時間要在現在之後'); await assert.rejects(plan(near.id, { rest_min: 0 }), /bad schedule/);
  // 台北清單：開賽 30 小時還在打的要在、不帶邀請碼
  let S = (await srv('select public.cup_server_list() as v'))[0].v, n = S.find((x) => x.id === near.id); assert.ok(n, '分好幾天打的還在清單'); assert.equal(n.rest_min, 20); assert.equal('code' in n, false); assert.equal('notice' in n, false);
  // 取消：退費、寫原因、記結束時間；三天前開賽、剛結束的留在清單
  await db.query('update public.cup_entries set paid = 70 where cup_id = $1', [near.id]); const b1 = await coins(P[1]);
  await assert.rejects(one(P[1], 'public.cup_stop($1, $2)', [near.id, '']), /not host/); v = await one(T, 'public.cup_stop($1, $2)', [near.id, '人數不夠']);
  assert.deepEqual([v.status, v.why], ['cancelled', '主辦取消：人數不夠']); assert.ok(v.ended_at); assert.equal(await coins(P[1]), b1 + 70); await assert.rejects(one(T, 'public.cup_stop($1, $2)', [near.id, '']), /cup closed/);
  await db.query("update public.cups set starts_at = now() - interval '9 days' where id = $1", [near.id]); assert.ok((await one(P[0], 'public.cup_list()')).some((x) => x.id === near.id), '結束 7 天內留在清單');
  // 季軍獎盃（新台北送 5 個、舊台北送 4 個都可以）
  const g = await host({ name: '季軍盃', starts_at: inMin(60) }); for (let i = 3; i < 6; i++) await join(P[i], g.id, i - 3);
  await db.query("update public.cups set status = 'playing' where id = $1", [g.id]);
  assert.equal((await srv('select public.cup_finish(p_id => $1, p_bracket => $2, p_first => $3::uuid[], p_second => $4::uuid[], p_third => $5::uuid[]) as n', [g.id, '{}', [P[3]], [P[4]], [P[5]]]))[0].n, 3);
  assert.deepEqual((await db.query('select place from public.cup_trophies where cup_id = $1 order by place', [g.id])).rows.map((x) => x.place), [1, 2, 3]);
  const g2 = await host({ name: '舊台北', starts_at: inMin(60) }); await db.query("update public.cups set status = 'playing' where id = $1", [g2.id]);
  await srv('select public.cup_finish(p_id => $1, p_bracket => $2, p_first => $3::uuid[], p_second => $4::uuid[]) as n', [g2.id, '{}', [], []]);
  // 球隊賽：邀請碼、撞期
  const tid = (await db.query("insert into public.teams(code, name, owner) values ('T00001', '一號隊', $1) returning id", [P[6]])).rows[0].id;
  await db.query("insert into public.team_members(user_id, team_id, role) values ($1, $2, 'owner'), ($3, $2, 'member')", [P[6], tid, P[7]]);
  const tc = await host({ name: '球隊盃', starts_at: inMin(600), mode: 'team', team_fee: 300, code: 'TEAM1' });
  const tj = async (...a) => { await wait3(); return one(P[6], `public.cup_team_join($1, $2::uuid[]${a.length > 1 ? ', $3' : ''})`, [tc.id, ...a]); };
  await assert.rejects(tj([P[6], P[7]]), /wrong code/); v = await tj([P[6], P[7]], 'team1'); assert.equal(v.squads.length, 1); assert.equal(await coins(P[6]), 700);
  await tj([P[6]]);   // 改名單不用再打
  const t2 = await host({ name: '撞期二', starts_at: inMin(630) }); await assert.rejects(join(P[6], t2.id, 0), /cup clash/);
  v = await one(T, 'public.cup_drop_team($1, 0)', [tc.id]); assert.equal(v.squads.length, 0); assert.equal(await coins(P[6]), 1000, '整隊退出：退球隊報名費');
  for (const f of ['cup_extra(bigint, jsonb)', 'cup_server_list()', 'cup_finish(bigint, jsonb, uuid[], uuid[], uuid[])', 'cup_plan_ok(jsonb, timestamptz)']) assert.equal((await db.query("select has_function_privilege('authenticated', $1, 'execute') as x", ['public.' + f])).rows[0].x, false, f + ' 玩家不能叫');
  for (const f of ['cup_plan(bigint, jsonb)', 'cup_stop(bigint, text)', 'cup_put(bigint, text, integer)', 'cup_drop_team(bigint, integer)', 'cup_join(bigint, integer, text)']) assert.equal((await db.query("select has_function_privilege('anon', $1, 'execute') as x", ['public.' + f])).rows[0].x, false, f + ' 沒登入不能叫');
  // 12-25 supabase/089：報到截止後還沒抽籤＝等主辦決定：還能報到、主辦能延長；抽籤後都不行
  { for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/089_cup_wait_host.sql'), 'utf8'));
    const me = await one(T, 'public.cup_me()'); assert.deepEqual([me.sched, me.late, me.tester], [true, true, true]);
    const w = await host({ name: '等主辦', starts_at: inMin(60), min_humans: 3, fee: 50 }), A = await db.player('晚到的', { exp: 3000, coins: 1000 }), B = await db.player('沒報名', { exp: 3000 });
    await join(A, w.id, 0); const chk = (u) => one(u, 'public.cup_checkin($1)', [w.id]), delay = (u, m) => one(u, 'public.cup_delay($1, $2)', [w.id, m]);
    await assert.rejects(chk(A), /checkin not open/); await assert.rejects(delay(T, 10), /cup locked/, '報到還沒截止不能延長');
    await db.query("update public.cups set starts_at = now() + interval '2 minutes', signup_until = now() - interval '3 minutes' where id = $1", [w.id]);
    await assert.rejects(delay(A, 10), /not host/); await assert.rejects(delay(T, 1), /bad schedule/); await assert.rejects(chk(B), /not joined/);
    assert.equal((await chk(A)).me.checked, true, '等主辦的時候還能報到');
    const d = await delay(T, 10); assert.equal(min(d.starts_at, d.now), 15); assert.equal(min(d.signup_until, d.now), 10, '重新開放 10 分鐘'); assert.equal(await coins(A), 950, '報名費不變');
    await join(B, w.id, 1).catch(() => {}); await one(T, 'public.cup_edit($1, $2::jsonb)', [w.id, JSON.stringify({ min_humans: 1 })]);
    await srv('select public.cup_set_bracket($1, $2, $3::jsonb)', [w.id, 'drawn', JSON.stringify({ size: 2, out: [], rounds: [[{ a: 0, b: 1, st: 'wait' }]] })]);
    await assert.rejects(chk(A), /cup closed/); await assert.rejects(delay(T, 10), /cup locked/); }
  console.log('PASS 盃賽彈性安排資料表：賽制、休息、改天、報名截止、邀請碼、等級上限、撞期、移人、請出去、整隊退出、比賽中改設定、取消退費、季軍獎盃、清單、重貼');
})().catch((e) => { console.error(e); process.exit(1); });

// 12-24 每日任務（supabase/084）：每天三個、照伺服器記的比賽算、半夜 12 點換、做完才能領、同一天不能重領、金幣只加一次、玩家不能自己改
const assert = require('node:assert/strict');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP daily-missions-db（沒有 PGlite）'); return; }
  const one = async (sql, a) => (await db.query(sql, a)).rows[0];
  const day = (d) => db.exec(`create or replace function public.team_today() returns date language sql stable set search_path = '' as $$ select date '${d}' $$`);
  await day('2027-03-01');
  const me = await db.player('小明', { coins: 10 }), pal = await db.player('小華', { coins: 0 });
  const get = async (who = me, dry = false) => (await db.as(who, 'select public.my_missions($1) as r', [dry]))[0].r;
  const claim = async (who = me) => (await db.as(who, 'select public.claim_daily() as r'))[0].r;
  const coins = async (who = me) => (await one('select coins from public.player_progress where user_id = $1', [who])).coins;
  let n = 0; const match = (who, at, perf, won = true, more = {}) => db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at) values ($1, $2, $3::jsonb, 10, 3, $4::timestamptz)`,
    [who, `daily-${String(++n).padStart(6, '0')}`, JSON.stringify({ won, perf, ...more }), at]);

  // 一整年每天都要：三個任務、種類不重複、至少兩個不用贏、金幣 40、網頁都有名字
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/login-week.js'), 'utf8');
  const kinds = new Set();
  for (const { p } of (await db.query(`select public.daily_plan(date '2026-12-24' + i) p from generate_series(0, 400) i`)).rows) {
    assert.equal(p.length, 3); assert.equal(new Set(p.map((x) => x[0])).size, 3, '同一天任務種類不能重複：' + JSON.stringify(p));
    assert.ok(p.filter((x) => !['win', 'mvp'].includes(x[0])).length >= 2, '至少兩個不用贏'); assert.equal(p.reduce((a, x) => a + x[2], 0), 40);
    for (const x of p) { kinds.add(x[0]); assert.ok(x[1] >= 1 && x[2] > 0); }
  }
  for (const k of kinds) assert.match(src, new RegExp(`\\b${k}: \\(`), `網頁沒有「${k}」的說明`);
  // 固定今天的三個，下面才好算
  await db.exec(`create or replace function public.daily_plan(p_day date) returns jsonb language sql immutable set search_path = '' as $$ select '[["play",2,10],["kill",4,15],["win",1,15]]'::jsonb $$`);

  let r = await get(me, true); assert.equal(r.days.length, 7, '七天任務一起回來'); assert.equal(r.daily.tasks.length, 3); assert.equal(r.daily.day, '2027-03-01');
  assert.equal((await one('select week_start from public.player_progress where user_id = $1', [me])).week_start, null, '只讀模式不寫入');
  assert.equal((await claim()).coins, 0, '沒做完領不到'); assert.equal(await coins(), 10); assert.equal((await one('select count(*)::int c from public.daily_claims')).c, 0);
  await match(me, '2027-02-28 23:59+08', { k: 9 });   // 昨天最後一分鐘打的，不算今天
  await match(me, '2027-03-01 09:00+08', { k: 9 }, true, { partial: true });   // 中途離開的不算
  await match(pal, '2027-03-01 09:00+08', { k: 9 });   // 別人的不算
  assert.deepEqual((await get()).daily.tasks.map((t) => t.have), [0, 0, 0]);
  await match(me, '2027-03-01 00:01+08', { k: 5 }, false);
  assert.deepEqual((await get()).daily.tasks.map((t) => t.have), [1, 4, 0], '超過的只算到目標');
  r = await claim(); assert.equal(r.coins, 15); assert.equal(r.total, 25); assert.deepEqual(r.daily.tasks.map((t) => t.claimed), [false, true, false], '輸球也能領扣球那個');
  assert.equal((await claim()).coins, 0, '不能重領'); assert.equal(await coins(), 25);
  await match(me, '2027-03-01 20:00+08', { k: 0 }, true);
  const two = await Promise.all([claim(), claim()]).catch(async () => [await claim(), await claim()]); assert.equal(two.reduce((a, x) => a + x.coins, 0), 25, '連按兩下只加一次'); assert.equal(await coins(), 50);
  const row = await one('select slots, coins from public.daily_claims where user_id = $1', [me]); assert.deepEqual([...row.slots].map(Number).sort(), [1, 2, 3]); assert.equal(row.coins, 40);
  // 半夜 12 點換新的；中間漏好幾天沒關係
  await day('2027-03-05'); r = await get(); assert.deepEqual(r.daily.tasks.map((t) => [t.have, t.claimed]), [[0, false], [0, false], [0, false]]);
  await match(me, '2027-03-05 12:00+08', { k: 4 }, false); assert.equal((await claim()).coins, 15); assert.equal(await coins(), 65);
  // 玩家不能直接改表、不能叫內部函式、沒登入不行
  for (const q of [`insert into public.daily_claims(user_id, day) values ('${me}', '2027-03-06')`, `delete from public.daily_claims`, `select * from public.daily_claims`, `select public.daily_state('${pal}')`, 'select public.ops_daily_stats()'])
    await assert.rejects(() => db.as(me, q), /permission denied/, q);
  await assert.rejects(() => db.as(null, 'select public.claim_daily()'), /not signed in/); await assert.rejects(() => db.as(null, 'select public.my_missions(true)'), /not signed in/);
  // 監控：只有合計
  assert.deepEqual((await one('select public.ops_daily_stats() r')).r, [{ d: '2027-03-01', any: 1, all: 1, coins: 40 }, { d: '2027-03-05', any: 1, all: 0, coins: 15 }]);
  console.log('PASS daily-missions-db: 每天三個不重複、至少兩個不用贏、照台灣時間換、昨天／中途離開／別人的不算、做完才能領、連按不重複加、玩家不能自己改、監控只有合計');
})().catch((e) => { console.error(e); process.exit(1); });

// 12-05 資安（supabase/035）：一般比賽的經驗金幣只能由伺服器（service_role）記；玩家自己呼叫 record_match 會被擋；
// record_match_extra 只能補伺服器已記過的那場、只能一次、不給經驗金幣。
const assert = require('node:assert/strict');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb();
  if (!db) { console.log('SKIP server-record-db（沒有 PGlite）'); return; }
  await db.exec('grant usage on schema public to service_role; grant usage on schema auth to service_role; grant execute on function auth.uid() to service_role;');
  const me = await db.player('小明');
  const perf = JSON.stringify({ rt: 80, mvp: true, k: 5, p: 99, clean: true, lk: 1 });
  // 1. 玩家自己記：被擋
  await assert.rejects(() => db.as(me, `select public.record_match('match-0001', 4, false, true, 1, 25, 300, $1::jsonb)`, [perf]), /permission denied/);
  // 2. 伺服器替玩家記：有經驗金幣，p／clean／lk 不會被伺服器帶進去
  await db.exec('begin; set local role service_role;');
  const r = (await db.query(`select public.record_match_for($1::uuid, 'match-0001', 4, false, true, 1, 25, 300, $2::jsonb) as r`, [me, perf])).rows[0].r;
  await db.exec('commit');
  assert(r.exp > 0 && r.coins > 0, '伺服器記的有經驗金幣');
  let p = (await db.query('select exp, perfects, achievements, kills from public.player_progress where user_id = $1', [me])).rows[0];
  assert.equal(p.exp, r.exp); assert.equal(p.kills, 5); assert.equal(p.perfects, 0);
  assert(!p.achievements.includes('setter') && !p.achievements.includes('langzi'));
  // 3. 玩家補只有自己知道的三項：只加完美接球與成就，不加經驗
  const ex = (await db.as(me, `select public.record_match_extra('match-0001', $1::jsonb) as r`, [perf]))[0].r;
  assert.equal(ex.ok, true);
  p = (await db.query('select exp, perfects, achievements from public.player_progress where user_id = $1', [me])).rows[0];
  assert.equal(p.exp, r.exp); assert.equal(p.perfects, 99);
  assert(p.achievements.includes('setter') && p.achievements.includes('langzi'));
  // 4. 同一場不能補第二次、沒記過的場不能補
  assert.equal((await db.as(me, `select public.record_match_extra('match-0001', $1::jsonb) as r`, [perf]))[0].r.dup, true);
  assert.equal((await db.as(me, `select public.record_match_extra('match-9999', $1::jsonb) as r`, [perf]))[0].r.ok, false);
  // 5. 玩家不能自己呼叫 record_match_for
  await assert.rejects(() => db.as(me, `select public.record_match_for($1::uuid, 'match-0002', 4, false, true, 1, 25, 300, '{}'::jsonb)`, [me]), /permission denied/);
  console.log('PASS server-record-db: 玩家不能自己記經驗金幣，伺服器記得到，extra 只補一次且不加經驗');
})().catch((e) => { console.error(e); process.exit(1); });

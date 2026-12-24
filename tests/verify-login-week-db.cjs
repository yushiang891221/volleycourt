// 12-06 七天任務（supabase/036）：第一次進大廳開始、第 N 天才打開、任務照伺服器記的比賽算、全部完成才能領、第 3 天送紅白藍球、只能換有的球
const assert = require('node:assert/strict');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb();
  if (!db) { console.log('SKIP login-week-db（沒有 PGlite）'); return; }
  // 082（12-24 使用者選「新手固定有」）：全部 SQL 依序跑完後，沒有截止日
  assert.equal((await db.query(`select public.week_end() > date '9000-01-01' as r`)).rows[0].r, true, '082 之後沒有截止日');
  const WEEK_END = require('node:fs').readFileSync(require('node:path').join(__dirname, '../js/ball-look.js'), 'utf8').match(/export const WEEK_END = '([^']+)'/)[1];
  assert.equal((await db.query('select public.week_end()::text as r')).rows[0].r, WEEK_END, '網頁和資料庫的截止日要一樣');
  const realEnd = (await db.query(`select pg_get_functiondef('public.week_end()'::regprocedure) as r`)).rows[0].r;
  // 12-08 管理平台可以改正式的任務表（supabase/041 之後），測試固定用 038 那一版、活動還沒結束，才不會跟著變
  await db.exec(`create or replace function public.week_plan() returns jsonb
language sql immutable set search_path = '' as $$ select '[
  {"gift":{"coins":50},   "tasks":[["login",1],["play",1],["kill",3],["ace",1],["win",1]]},
  {"gift":{"spray":"ace"}, "tasks":[["login",1],["play",2],["kill",5],["block",1],["assist",3]]},
  {"gift":{"ball":"tricolor"}, "tasks":[["login",1],["play",3],["win",2],["kill",8],["perfect",5]]},
  {"gift":{"spray":"block"}, "tasks":[["login",1],["play",3],["block",3],["ace",3],["assist",8]]},
  {"gift":{"ball":"molten"}, "tasks":[["login",1],["play",4],["win",2],["kill",12],["mvp",1]]},
  {"gift":{"spray":"veg"}, "tasks":[["login",1],["play",4],["perfect",15],["block",4],["ace",4]]},
  {"gift":{"coins":200},  "tasks":[["login",1],["play",5],["win",3],["kill",20],["mvp",2]]}
]'::jsonb $$;
    create or replace function public.week_end() returns date language sql immutable set search_path = '' as $$ select date '2999-12-31' $$;`);
  const me = await db.player('小明', { coins: 10 });
  const week = async () => (await db.as(me, 'select public.login_week() as r'))[0].r;   // 不帶參數＝正式（會寫入）
  const claim = (d) => db.as(me, 'select public.claim_week_day($1) as r', [d]).then((x) => x[0].r);
  let n = 0;
  const match = (perf, won = true, ago = '0 days') => db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at)
    values ($1, $2, $3::jsonb, 10, 3, now() - $4::interval)`, [me, `match-${String(++n).padStart(6, '0')}`, JSON.stringify({ won, perf }), ago]);

  // 只讀（測試站）：算得出來但不寫入，不會替帳號開始計天
  const dry = (await db.as(me, 'select public.login_week(true) as r'))[0].r;
  assert.equal(dry.days[0].open, true);
  assert.equal((await db.query('select week_start from public.player_progress where user_id = $1', [me])).rows[0].week_start, null, '只讀模式不能寫入');
  let w = await week();
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].open, true); assert.equal(w.days[1].open, false);
  assert.equal(w.days[0].tasks.length, 5); assert.equal(w.days[0].tasks[0].have, 1, '進大廳算完成');
  await assert.rejects(() => claim(1), /not yet/);
  // 開始之前打的不算
  await match({ k: 10, a: 5 }, true, '3 days');
  assert.equal((await week()).days[0].tasks[1].have, 0);
  await match({ k: 3, a: 1 });
  w = await week();
  assert.equal(w.days[0].done, true);
  const r = await claim(1); assert.equal(r.ok, true); assert.equal(r.gift.coins, 50);
  assert.equal((await claim(1)).dup, true, '同一天不能領兩次');
  assert.equal((await db.query('select coins from public.player_progress where user_id = $1', [me])).rows[0].coins, 60);
  // 第 3 天：把開始日往前推兩天，第 3 天打開；任務完成 → 拿到球
  await db.query(`update public.player_progress set week_start = week_start - 2 where user_id = $1`, [me]);
  w = await week(); assert.equal(w.days[2].open, true); assert.equal(w.days[3].open, false);
  await assert.rejects(() => db.as(me, `select public.set_ball('tricolor')`), /locked/);
  for (let i = 0; i < 3; i++) await match({ k: 3 }, i < 2);
  await db.query(`update public.match_records set payload = payload || '{"extra":{"p":5}}' where match_id = $1`, [`match-${String(n).padStart(6, '0')}`]);
  w = await week(); assert.equal(w.days[2].done, true, JSON.stringify(w.days[2].tasks));
  assert.equal((await claim(3)).gift.ball, 'tricolor');
  await db.as(me, `select public.set_ball('tricolor')`);
  w = await week(); assert.equal(w.ball, 'tricolor'); assert.deepEqual(w.balls, ['classic', 'tricolor']);
  await assert.rejects(() => claim(4), /not yet/, '還沒打開的不能領');
  // 038：第 2 天送噴漆 ACE（攔網 1、助攻 3）
  assert.deepEqual(w.sprays, [], '一開始沒有噴漆'); assert.equal(w.days[1].gift.spray, 'ace'); assert.equal(w.days[3].gift.spray, 'block'); assert.equal(w.days[5].gift.spray, 'veg');
  await match({ b: 1, as: 3 });
  assert.equal((await claim(2)).gift.spray, 'ace');
  w = await week(); assert.deepEqual(w.sprays, ['ace']);
  // 12-07：進度是「那天打開後一直累積」——第 3 天打開後打的同一場，第 1～3 天都算（不用當天做完）
  const before = (await week()).days.map((d) => d.tasks.find((t) => t.k === 'play')?.have);
  await match({});
  const after = (await week()).days.map((d) => d.tasks.find((t) => t.k === 'play')?.have);
  for (const i of [0, 1, 2]) assert.ok(after[i] >= Math.min(before[i] + 1, w.days[i].tasks.find((t) => t.k === 'play').need), `第 ${i + 1} 天也要算到`);
  // 039：噴漆放進 T 輪盤（sp＋噴漆代號），要有那張噴漆才行
  await assert.rejects(() => db.as(me, `select public.set_wheel(array['spblock','hi5'])`), /locked emote/);
  await db.as(me, `select public.set_wheel(array['space','hi5'])`);
  assert.deepEqual((await db.query('select wheel from public.player_progress where user_id = $1', [me])).rows[0].wheel, ['space', 'hi5']);
  // 077：輪盤 8 格（兩頁）、中間可以有空格；超過 8 格、重複、沒解鎖的不行
  const w8 = ['taunt', '', 'thumb', 'clap', '', 'bonk', 'hi5', 'space'];
  await db.as(me, 'select public.set_wheel($1)', [w8]);
  assert.deepEqual((await db.query('select wheel from public.player_progress where user_id = $1', [me])).rows[0].wheel, w8);
  await assert.rejects(() => db.as(me, 'select public.set_wheel($1)', [[...w8, '']]), /bad wheel/);
  await assert.rejects(() => db.as(me, `select public.set_wheel(array['hi5','','hi5'])`), /bad wheel/);
  await assert.rejects(() => db.as(me, `select public.set_wheel(array['hi5',null])`), /bad wheel/);
  await assert.rejects(() => db.as(me, `select public.set_wheel(array['hi5','','crown'])`), /locked emote/);
  // 041：娛樂模式（fun＝dark／cloth／items）和跟真人對戰（vh）照伺服器記的 perf 算
  const met0 = (await db.query(`select public.week_metrics($1, current_date - 30) as r`, [me])).rows[0].r;
  await match({ fun: 'items', vh: true }); await match({ fun: 'dark' }); await match({ fun: 'none', vh: false });
  const met1 = (await db.query(`select public.week_metrics($1, current_date - 30) as r`, [me])).rows[0].r;
  assert.equal(met1.fun - met0.fun, 2, '娛樂模式算 2 場（none 不算）'); assert.equal(met1.pvp - met0.pvp, 1, '跟真人對戰算 1 場');
  // 044：限量 T 恤四款只能選一款——要領過第 7 天、選了就不能換
  const tee = (n) => db.as(me, 'select public.pick_week_tee($1) as r', [n]).then((x) => x[0].r);
  assert.equal(await tee(null), -1, '還沒選');
  await assert.rejects(() => tee(1), /not yet/, '沒領第 7 天不能選');
  await db.query(`update public.player_progress set week_claimed = array_append(week_claimed, 7) where user_id = $1`, [me]);
  await assert.rejects(() => tee(9), /bad tee/);
  assert.equal(await tee(1), 1); assert.equal(await tee(2), 1, '選過就不能換'); assert.equal(await tee(null), 1);
  // 082：過了 2027/1/1 才加入的新玩家，一樣從自己的第一天開始、領得到；領過的不能重領
  const todayDef = (await db.query(`select pg_get_functiondef('public.team_today()'::regprocedure) as r`)).rows[0].r;
  await db.exec(realEnd);
  await db.exec(`create or replace function public.team_today() returns date language sql stable set search_path = '' as $$ select date '2027-03-01' $$`);
  const late = await db.player('新來的', { coins: 0 }), lateClaim = (d) => db.as(late, 'select public.claim_week_day($1) as r', [d]).then((x) => x[0].r);
  const lw = (await db.as(late, 'select public.login_week() as r'))[0].r;
  assert.equal(lw.days[0].open, true); assert.equal(lw.days[1].open, false); assert.equal(lw.days[0].claimed, false);
  await assert.rejects(() => lateClaim(1), /not yet/, '沒做完還是不能領（不是活動結束）');
  await db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at) values ($1, 'late-000001', $2::jsonb, 10, 3, timestamptz '2027-03-01 12:00+08')`, [late, JSON.stringify({ won: true, perf: { k: 3, a: 1 } })]);
  assert.equal((await lateClaim(1)).ok, true, '1/1 之後也領得到');
  assert.equal((await lateClaim(1)).dup, true, '領過的不能重領');
  assert.equal((await db.query('select coins from public.player_progress where user_id = $1', [late])).rows[0].coins, 50, '金幣只加一次');
  assert.equal((await claim(1)).dup, true, '舊玩家以前領過的，1/1 之後也不能重領');
  await db.exec(todayDef);
  // 040：之後要是再辦限時的（week_end 改回真的日期），過了就不能領
  await db.query(`create or replace function public.week_end() returns date language sql immutable set search_path = '' as $$ select date '2000-01-01' $$`);
  await assert.rejects(() => claim(4), /event over/);
  console.log('PASS login-week-db: 只讀模式不寫入、七天任務照天打開、照比賽算、完成才能領、第 3 天拿到紅白藍球、第 2 天拿到噴漆、打開後一直累積、噴漆可放輪盤、娛樂模式和真人對戰有算、T 恤只能選一款、沒有截止日（2027/3/1 才來的新玩家也領得到、不能重領）、設了截止日過了就不能領');
})().catch((e) => { console.error(e); process.exit(1); });

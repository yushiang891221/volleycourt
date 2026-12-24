// 12-25 同一場只算一次（supabase/088）：中途離開又回來打完，次數、遊玩時間、週發球榜、成就都不能算兩次；只離開的照算；記不成不能動到原本的
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP record-once-db（沒有 PGlite）'); return; }
  await db.exec('grant usage on schema public to service_role; grant usage on schema auth to service_role; grant execute on function auth.uid() to service_role;');
  const srv = async (sql, a) => { await db.exec('begin; set local role service_role;'); try { const r = (await db.query(sql, a)).rows[0].r; await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; } };
  const left = (u, id, sec, perf) => srv('select public.record_partial_for($1::uuid, $2, $3, $4::jsonb) r', [u, id + ':left', sec, JSON.stringify(perf)]);
  const full = (u, id, sec, perf, sets = 1) => srv('select public.record_match_for($1::uuid, $2, 4, true, true, $5, 25, $3, $4::jsonb) r', [u, id, sec, JSON.stringify(perf), sets]);
  const KEYS = 'kills,blocks,aces,cannon_kills,kills_line,kills_steep,saves_far,dumps,quicks,self_spikes,assists,play_seconds,exp,coins,stats,streak,achievements';
  const got = async (u) => { const r = (await db.query(`select ${KEYS} from public.player_progress where user_id = $1`, [u])).rows[0]; r?.achievements.sort(); return r; };
  const rows = async (u) => (await db.query('select match_id from public.match_records where user_id = $1 order by 1', [u])).rows.map((x) => x.match_id);
  const ace = async (u) => (await db.as(u, "select public.leaderboard_board('week', 'ace', 'all') r"))[0].r.me.v, daily = async (u) => (await db.as(u, 'select public.my_missions(true) r'))[0].r.daily.tasks;
  const half = { k: 60, kc: 55, b: 3, a: 4, kl: 2, ks: 2, fs: 6, md: 6, qk: 1, ss: 6, as: 5 }, all = { k: 90, kc: 80, b: 5, a: 6, kl: 3, ks: 3, fs: 9, md: 9, qk: 2, ss: 9, as: 9, rt: 70, mvp: true };

  // 對照：從頭打到尾的人。同一場有人中途離開又回來，結果要一模一樣
  const base = await db.player('一直在'), back = await db.player('離開又回來'); await full(base, 'room-aaaa-0001', 600, all);
  const run = async (u, id) => { await left(u, id, 300, half); return full(u, id, 600, all); };
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/035_server_match_record.sql'), 'utf8')); await db.exec('drop trigger partial_after_full on public.match_records');   // 先用舊的重現
  const old = await db.player('舊版本'); await run(old, 'room-aaaa-0001'); const o = await got(old), b = await got(base);
  assert.equal(o.kills, 150, '舊的真的會算兩次'); assert.equal(o.play_seconds, 900); assert.ok(o.achievements.includes('cannon1') && !b.achievements.includes('cannon1'), '舊的會提早拿到成就'); assert.equal(await ace(old), 10); assert.equal(o.coins, b.coins, '金幣本來就只有一次'); assert.equal(o.exp, b.exp); assert.deepEqual(o.stats, b.stats); assert.deepEqual((await daily(old)).map((t) => t.have), (await daily(base)).map((t) => t.have), '每日任務本來就不算中途那筆');
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/088_record_once.sql'), 'utf8'); await db.exec(sql); await db.exec(sql);   // 可重複貼
  const cnt = (await db.query(sql.slice(sql.lastIndexOf('select count(*)')))).rows[0]; assert.equal(Object.values(cnt).join(), '1,1,60', '數得出以前重複的');
  assert.equal((await got(old)).kills, 150, '以前多算的不扣回');

  const r = await run(back, 'room-aaaa-0001'); assert.ok(r.coins > 0); assert.deepEqual(await got(back), b, '離開又回來＝從頭打到尾'); assert.deepEqual(await rows(back), ['room-aaaa-0001']); assert.equal(await ace(back), 6);
  assert.equal((await full(back, 'room-aaaa-0001', 600, all)).dup, true); assert.equal((await left(back, 'room-aaaa-0001', 600, all)).dup, true, '整場記過，中途那筆不收'); assert.deepEqual(await got(back), b); assert.deepEqual(await rows(back), ['room-aaaa-0001']);

  // 只離開沒回來：照算；別場、別人的不受影響
  const gone = await db.player('沒回來'); await left(gone, 'room-bbbb-0002', 300, half); let g = await got(gone); assert.equal(g.kills, 60); assert.equal(g.play_seconds, 300); assert.equal(g.coins, 0);
  await full(gone, 'room-cccc-0003', 600, all); g = await got(gone); assert.equal(g.kills, 150, '不同場兩筆都算'); assert.deepEqual(await rows(gone), ['room-bbbb-0002:left', 'room-cccc-0003']);
  await full(back, 'room-bbbb-0002', 600, all); assert.equal((await got(gone)).kills, 150, '別人記整場不會動到我的');
  // 換了座位、次數重新算：留比較多的，不會變少也不會變負
  const seat = await db.player('換座位'); await left(seat, 'room-dddd-0004', 300, half); await full(seat, 'room-dddd-0004', 600, { k: 10, a: 9 }); g = await got(seat); assert.equal(g.kills, 60); assert.equal(g.aces, 9); assert.equal(g.blocks, 3); assert.equal(g.play_seconds, 600);
  // 整場記不成（規則不對、時間太短）：中途那筆原封不動
  const bad = await db.player('記不成'); await left(bad, 'room-eeee-0005', 300, half); const before = await got(bad);
  await assert.rejects(full(bad, 'room-eeee-0005', 600, all, 9), /bad rules/); await assert.rejects(full(bad, 'room-eeee-0005', 5, all), /bad duration/); assert.deepEqual(await got(bad), before); assert.deepEqual(await rows(bad), ['room-eeee-0005:left']);
  await assert.rejects(db.as(bad, "select public.record_match_for($1::uuid, 'room-ffff-0006', 4, true, true, 1, 25, 600, '{}'::jsonb)", [bad]), /permission denied/);
  console.log('PASS 同一場只算一次：離開又回來跟從頭打到尾一樣，只離開的照算，記不成不動'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

// 12-16 排行榜改版（supabase/051）：本週紀錄（扣球／打點／ACE，只算這週一以後）、生涯（勝場／最長連勝／等級）、好友範圍、自己名次
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明', { exp: 1600 }), b = await db.player('小華', { exp: 400 }), c = await db.player('阿強', { exp: 900 });
  const rec = (u, id, perf, ago = '1 minute') => db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at) values ($1, $2, jsonb_build_object('perf', $3::jsonb), 0, 0, now() - interval '${ago}')`, [u, id, JSON.stringify(perf)]);
  await rec(a, 'match-a-0001', { km: 112, hh: 321, a: 2 });
  await rec(a, 'match-a-0002', { km: 98, hh: 300, a: 3 });
  await rec(b, 'match-b-0001', { km: 120, hh: 999, a: 1 });   // 打點超出範圍不算
  await rec(c, 'match-c-0001', { km: 150, a: 9 }, '8 days');   // 上週的不算
  const board = async (u, tab, kind, scope = 'all') => (await db.as(u, 'select public.leaderboard_board($1, $2, $3) as r', [tab, kind, scope]))[0].r;
  let r = await board(a, 'week', 'km');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小華', 120], ['小明', 112]], '本週最快扣球：上週的不算');
  assert.equal(r.me.rank, 2);
  r = await board(a, 'week', 'hh');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小明', 321]], '打點超出 150～450 不算');
  r = await board(a, 'week', 'ace');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小明', 5], ['小華', 1]], 'ACE 本週累計');
  r = await board(c, 'week', 'ace');
  assert.equal(r.me.rank, null, '這週沒打：沒有名次'); assert.equal(Number(r.me.v), 0);
  // 生涯：勝場（stats.w 各難度加總）、最長連勝（連勝斷掉也留最高）、等級
  await db.query(`update public.player_progress set stats = '{"w":{"3":4,"h":2},"l":{"3":1}}', streak = 5 where user_id = $1`, [a]);
  await db.query(`update public.player_progress set streak = 0 where user_id = $1`, [a]);
  await db.query(`update public.player_progress set stats = '{"w":{"4":9}}', streak = 3 where user_id = $1`, [b]);
  r = await board(a, 'career', 'wins');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小華', 9], ['小明', 6]], '總勝場');
  r = await board(a, 'career', 'streak');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小明', 5], ['小華', 3]], '最長連勝：斷掉也留 5');
  r = await board(b, 'career', 'level');
  assert.deepEqual(r.rows.map((x) => [x.name, Number(x.v)]), [['小明', 4], ['阿強', 2], ['小華', 1]], '等級');
  assert.equal(r.me.rank, 3, '自己第 3');
  // 好友範圍：只有自己和好友
  await db.as(b, "select public.friend_request('小明')"); await db.as(a, "select public.friend_request('小華')");
  r = await board(c, 'career', 'level', 'friends');
  assert.deepEqual(r.rows.map((x) => x.name), ['阿強'], '沒好友：只有自己');
  await assert.rejects(board(a, 'week', 'bad'), /bad board/);
  await assert.rejects(db.as(null, "select public.leaderboard_board('week','km','all')"), /not signed in|permission denied/, '沒登入不能叫');
  console.log('PASS 排行榜分頁：本週扣球／打點／ACE（只算這週、範圍外不算）、生涯勝場／最長連勝／等級、好友範圍、自己名次');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

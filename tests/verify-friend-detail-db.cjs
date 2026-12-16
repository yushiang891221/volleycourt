// 12-16 好友卡片（supabase/054 friend_detail）：一起打幾場、同隊勝率、最常幾對幾、最近 5 場；不是好友讀不到
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明', { exp: 1600 }), b = await db.player('小華', { exp: 11600 }), c = await db.player('阿強');
  await db.as(a, "select public.friend_request('小華')"); await db.as(b, "select public.friend_request('小明')");
  const rec = (u, id, won, sc, n, partial = false) => db.query('insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain) values ($1, $2, $3::jsonb, 0, 0)',
    [u, id, JSON.stringify(partial ? { partial: true, perf: { sc, n } } : { won, perf: { sc, n } })]);
  await rec(a, 'match-0000001', true, [15, 10], 2); await rec(b, 'match-0000001', true, [15, 10], 2);    // 同隊贏
  await rec(a, 'match-0000002', false, [11, 15], 2); await rec(b, 'match-0000002', false, [11, 15], 2);  // 同隊輸
  await rec(a, 'match-0000003', true, [15, 13], 6); await rec(b, 'match-0000003', false, [13, 15], 6);   // 對手
  await rec(a, 'match-0000004', true, [15, 9], 2); await rec(b, 'match-0000004', null, [15, 9], 2, true); // 小華中途離開：不算
  await rec(a, 'match-0000005', true, [15, 9], 2);                                                        // 小華沒打
  const d = (await db.as(a, 'select public.friend_detail($1) as r', [b]))[0].r;
  assert.equal(d.name, '小華'); assert.equal(d.level, 24); assert.equal(d.aff, 3 + 3 + 1);
  assert.equal(d.games, 3, '一起打 3 場（中途離開、沒打的不算）'); assert.equal(d.same, 2); assert.equal(d.sameWins, 1); assert.equal(d.mode, 2);
  assert.equal(d.recent.length, 3); assert.deepEqual(d.recent.map((x) => x.same), [false, true, true]);
  await assert.rejects(db.as(a, 'select public.friend_detail($1)', [c]), /not friend/, '不是好友讀不到');
  await assert.rejects(db.as(null, 'select public.friend_detail($1)', [b]), /not signed in|permission denied/);
  console.log('PASS 好友卡片：等級、默契、一起打 3 場、同隊 2 場贏 1、最常 2 對 2、最近 3 場；不是好友讀不到');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

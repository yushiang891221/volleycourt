// 12-16 好友默契值（supabase/052）：好友一起打完一場，同隊 +3、對手 +1；不是好友、中途離開不算
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華'), c = await db.player('阿強'), d = await db.player('阿美');
  await db.as(a, "select public.friend_request('小華')"); await db.as(b, "select public.friend_request('小明')");
  await db.as(a, "select public.friend_request('阿強')"); await db.as(c, "select public.friend_request('小明')");
  await db.as(a, "select public.friend_request('阿美')");   // 阿美還沒接受：不算
  const rec = (u, id, won, sc, partial = false) => db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain) values ($1, $2, $3::jsonb, 0, 0)`,
    [u, id, JSON.stringify(partial ? { partial: true, perf: { sc } } : { won, perf: { sc } })]);
  const aff = async (u) => Object.fromEntries((await db.as(u, 'select public.friend_names() as r'))[0].r.map((x) => [x.n, x.aff]));
  // 小明、小華同隊贏；阿強對手輸；阿美對手
  await rec(a, 'match-0000001', true, [15, 10]); await rec(b, 'match-0000001', true, [15, 10]); await rec(c, 'match-0000001', false, [10, 15]); await rec(d, 'match-0000001', false, [10, 15]);
  assert.deepEqual(await aff(a), { 小華: 3, 阿強: 1 }, '同隊 +3、對手 +1、還沒接受的不算');
  assert.deepEqual(await aff(b), { 小明: 3 }, '兩邊看到同一個數字');
  // 中途離開不算
  await rec(a, 'match-0000002', true, [15, 12]); await rec(b, 'match-0000002', null, [15, 12], true);
  assert.deepEqual(await aff(a), { 小華: 3, 阿強: 1 }, '中途離開不算');
  const fl = (await db.as(a, 'select public.friend_list() as r'))[0].r;
  assert.equal(fl.find((x) => x.nickname === '小華').aff, 3, '好友清單帶默契值');
  assert.equal(fl.find((x) => x.nickname === '阿美').aff, 0, '邀請中是 0');
  await assert.rejects(db.as(null, 'select public.friend_names()'), /not signed in|permission denied/, '沒登入不能叫');
  console.log('PASS 好友默契值：同隊 +3、對手 +1、沒接受／中途離開不算、好友清單與成績面板讀得到');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

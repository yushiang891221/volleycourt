// 12-22 詳細對戰紀錄（supabase/072）：計分板一場一份、只到最近 20 場（超過自動刪）、列表一次 10 場、好友能看、隱藏後好友看不到、積分賽加減分
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華'), c = await db.player('阿強');
  await db.as(a, "select public.friend_request('小華')"); await db.as(b, "select public.friend_request('小明')");
  const id = (k) => 'match-' + String(k).padStart(7, '0');
  const board = (k) => db.query('select public.match_board_save($1, $2::jsonb)', [id(k), JSON.stringify({ v: 1, n: 2, pp: [{ n: '小明', t: 0, s: [k, 0, 0, 0, 0, 0] }], ...(k === 25 ? { rk: 'room-25' } : {}) })]);
  const rec = (u, k, won) => db.query("insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at) values ($1, $2, $3::jsonb, 10, 3, now() - make_interval(mins => $4))",
    [u, id(k), JSON.stringify({ won, perf: { sc: won ? [25, 20] : [20, 25], n: 2, rt: 60 + (k % 10), mvp: k % 5 === 0 } }), 25 - k]);

  // 只有台北（service_role）能存計分板
  await assert.rejects(db.as(a, "select public.match_board_save('match-xxxxxxx', '{}'::jsonb)"), /permission denied/, '玩家不能自己存計分板');

  // 小明打 25 場；第 1～3 場小華也有打（小華只有這 3 場 → 還在小華的最近 20 場裡，計分板要留）
  await db.query("insert into public.ranked_matches(id, mode, data) values ('room-25', '2v2', $1::jsonb)", [JSON.stringify({ changes: [{ player: a, delta: 18, won: true }] })]);
  for (let k = 1; k <= 25; k++) { await board(k); await rec(a, k, k % 2 === 1); if (k <= 3) await rec(b, k, k % 2 === 1); }
  const left = (await db.query('select match_id from public.match_boards order by match_id')).rows.map((r) => r.match_id);
  assert.deepEqual(left, [1, 2, 3, ...Array.from({ length: 20 }, (_, i) => i + 6)].map(id), '第 4、5 場只有小明、又不在最近 20 場 → 刪掉；1～3 場小華還看得到 → 留');

  // 自己的列表：最近 20 場、一次 10 場
  const p1 = (await db.as(a, 'select public.match_list() as r'))[0].r;
  assert.equal(p1.rows.length, 10); assert.equal(p1.more, true); assert.equal(p1.hidden, false);
  assert.equal(p1.rows[0].id, id(25)); assert.equal(p1.rows[0].rd, 18, '積分賽加減分'); assert.equal(p1.rows[0].b, true); assert.equal(p1.rows[0].exp, 10);
  assert.equal(p1.stats.n, 20); assert.equal(p1.stats.w + p1.stats.l, 20); assert.equal(p1.stats.mvp, 4);
  const p2 = (await db.as(a, 'select public.match_list(null, $1::timestamptz) as r', [p1.rows[9].at]))[0].r;
  assert.equal(p2.rows.length, 10); assert.equal(p2.more, false, '只到 20 場'); assert.equal(p2.stats, undefined); assert.equal(p2.rows[9].id, id(6));

  // 點開一場
  const bd = (await db.as(a, 'select public.match_board_get($1) as r', [id(20)]))[0].r;
  assert.equal(bd.pp[0].s[0], 20);
  assert.equal((await db.as(a, 'select public.match_board_get($1) as r', [id(3)]))[0].r, null, '第 3 場不在小明的最近 20 場 → 小明看不到');

  // 好友看得到；不是好友看不到
  const f1 = (await db.as(b, "select public.match_list('小明') as r"))[0].r;
  assert.equal(f1.rows.length, 10); assert.equal(f1.hidden, undefined); assert.equal(f1.rows[0].exp, null, '好友看不到經驗金幣');
  assert.equal((await db.as(b, "select public.match_board_get($1, '小明') as r", [id(25)]))[0].r.v, 1);
  await assert.rejects(db.as(c, "select public.match_list('小明')"), /not friend/);
  await assert.rejects(db.as(c, "select public.match_board_get($1, '小明')", [id(25)]), /not friend/);
  await assert.rejects(db.as(b, "select public.match_list('沒有這個人')"), /no user/);

  // 隱藏：好友看不到、自己照樣看得到
  await db.as(a, 'select public.match_privacy_set(true)');
  const f2 = (await db.as(b, "select public.match_list('小明') as r"))[0].r;
  assert.equal(f2.hidden, true); assert.equal(f2.rows.length, 0);
  await assert.rejects(db.as(b, "select public.match_board_get($1, '小明')", [id(25)]), /not friend/);
  assert.equal((await db.as(a, 'select public.match_list() as r'))[0].r.hidden, true);
  await db.as(a, 'select public.match_privacy_set(false)');
  assert.equal((await db.as(b, "select public.match_list('小明') as r"))[0].r.rows.length, 10);
  await assert.rejects(db.as(null, 'select public.match_list()'), /not signed in|permission denied/);

  console.log('PASS 詳細對戰紀錄：只有台北能存、超過 20 場自動刪、一次 10 場、積分加減分、好友能看、隱藏後好友看不到');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

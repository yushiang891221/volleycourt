// 12-16 合併心跳（supabase/050）在資料庫裡真的跑：時數累加、最後上線＋今天裝置、回登記的裝置代碼、好友紅點；沒登入不能叫
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華');
  await db.as(a, "insert into public.active_sessions(user_id, session_id) values (auth.uid(), 'sid-aaaaaaaa')");
  await db.as(b, "select public.friend_request('小明')");
  const r1 = (await db.as(a, "select public.heartbeat('phone') as r"))[0].r;
  assert.equal(r1.s, 'sid-aaaaaaaa', '帶回現在登記的裝置');
  assert.equal(r1.b.incoming, 1, '好友邀請 1'); assert.equal(r1.b.total, 1, '紅點 1');
  assert.equal(Number(r1.t), 0, '第一次心跳時數 0');
  const days = await db.query('select dev from public.player_days where user_id = $1', [a]);
  assert.deepEqual(days.rows.map((x) => x.dev), ['phone'], '記今天用手機');
  const seen = await db.query('select last_seen_at from public.profiles where id = $1', [a]);
  assert.ok(seen.rows[0].last_seen_at, '最後上線有記');
  await db.query("update public.player_progress set online_at = now() - interval '100 seconds' where user_id = $1", [a]);
  const r2 = (await db.as(a, "select public.heartbeat('phone') as r"))[0].r;
  assert.ok(Number(r2.t) >= 99 && Number(r2.t) <= 101, '隔 100 秒：時數加 100');
  const rb = (await db.as(b, "select public.heartbeat('pc') as r"))[0].r;
  assert.equal(rb.s, null, '沒登記裝置：s 是 null'); assert.equal(rb.b.total, 0);
  await assert.rejects(db.as(null, "select public.heartbeat('pc')"), /not signed in|permission denied/, '沒登入不能叫');
  console.log('PASS 合併心跳：時數、最後上線＋裝置、登記裝置、好友紅點一次帶回；沒登入不能叫');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

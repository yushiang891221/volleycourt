// 12-22 心跳改每 3 分鐘（supabase/073，使用者「1要做」）：
//   資料庫隔 210 秒內都算連續上線、心跳帶 w；網頁看到 w 才改 3 分鐘，073 還沒執行照舊 2 分鐘（時數不能少算）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
(async () => {
  const src = read('js/online-time.js'), sql = read('supabase/073_heartbeat_3min.sql');
  const every = Number(src.match(/const EVERY = (\d+);/)[1]), long = Number(src.match(/EVERY_LONG = (\d+)/)[1]);
  const gap037 = Number(read('supabase/037_online_time.sql').match(/gap > (\d+) then gap := 0/)[1]);
  const gap073 = Number(sql.match(/gap > (\d+) then gap := 0/)[1]);
  assert(every < gap037 * 1000 - 20000, '沒執行 073：2 分鐘要比 150 秒短');
  assert(long < gap073 * 1000 - 20000, '執行過 073：3 分鐘要比 210 秒短（留 20 秒網路延遲）');
  assert(/Number\(sessionStorage\.getItem\(W\)\) >= 200 \? EVERY_LONG : EVERY/.test(src), '看到 w 才改長間隔');
  assert(/sessionStorage\.setItem\(W, String\(Number\(r\?\.w\) \|\| 0\)\)/.test(src), '每次心跳都更新 w（舊函式沒有 w → 0 → 2 分鐘）');
  assert(/Date\.now\(\) - lastAt >= every\(\) - 5000/.test(src), '定時器照 every() 決定打不打');
  assert(read('js/friends.js').includes('lastCountsAt < 190000'), '好友面板：3 分鐘內的心跳紅點照用');
  assert(read('functions/api/ops.js').includes('now - 210e3'), '監控頁在線＝210 秒內有心跳');

  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明');
  const beat = async () => (await db.as(a, "select public.heartbeat('phone') as r"))[0].r;
  const back = (sec) => db.query(`update public.player_progress set online_at = now() - interval '${sec} seconds' where user_id = $1`, [a]);
  const r0 = await beat(); assert.equal(Number(r0.w), 210, '執行過 073：心跳帶 w=210');
  await back(185); const r1 = await beat(); assert.ok(Number(r1.t) - Number(r0.t) >= 184 && Number(r1.t) - Number(r0.t) <= 186, '隔 185 秒照算');
  await back(300); const r2 = await beat(); assert.equal(Number(r2.t), Number(r1.t), '隔 5 分鐘不算');
  // 073 還沒執行（050＋037 的舊版）：沒有 w，網頁維持 2 分鐘
  await db.exec(read('supabase/037_online_time.sql')); await db.exec(read('supabase/050_heartbeat.sql'));
  const r3 = await beat(); assert.equal(r3.w, undefined, '舊版心跳沒有 w');
  await db.exec(sql); await db.exec(sql);   // 可重複執行
  assert.equal(Number((await beat()).w), 210, '重跑 073 照樣');
  console.log('PASS 心跳 3 分鐘：資料庫 210 秒內算連續、帶 w；沒執行 073 網頁照舊 2 分鐘；好友面板與監控頁門檻跟著放寬');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

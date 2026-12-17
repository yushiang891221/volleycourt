// 12-07 遊玩時數（supabase/037）：上線就算，秒數由資料庫用「距離上次回報多久」算；隔超過 150 秒不算；別人查得到
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/online-time.js'), 'utf8');
  // 12-17 修檢查：12-07 省資料庫流量回報間隔 60 → 120 秒（提交 1e9ff4a）。真正要守的是「間隔要比資料庫的 150 秒斷線門檻短」，
  //   否則每次回報都被當成重新上線、時數永遠不會加 → 改成讀出 EVERY 跟 037 的門檻比
  const every = Number((src.match(/const EVERY = (\d+);/) || [])[1]);
  const gapMax = Number((fs.readFileSync(path.join(__dirname, '../supabase/037_online_time.sql'), 'utf8').match(/gap > (\d+) then gap := 0/) || [])[1]);
  assert(every >= 30000 && gapMax > 0 && every < gapMax * 1000 - 20000, `網頁回報間隔 ${every} 毫秒要比資料庫斷線門檻 ${gapMax} 秒短（留 20 秒網路延遲）`);
  assert(/visibilityState !== 'visible'/.test(src), '背景分頁不回報');
  assert(fs.readFileSync(path.join(__dirname, '../js/session-guard.js'), 'utf8').includes("import('./online-time.js')"), '大廳和球場頁都要開始計時');
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華');
  await db.query('update public.player_progress set play_seconds = 900 where user_id = $1', [a]);
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/037_online_time.sql'), 'utf8'));   // 重複執行：不能把已經累積的時數洗掉、也不重設
  const ping = async (uid) => Number((await db.as(uid, 'select public.online_ping() as t'))[0].t);
  const back = (uid, sec) => db.query(`update public.player_progress set online_at = now() - interval '${sec} seconds' where user_id = $1`, [uid]);
  // 註：上面 PGlite 先跑過一次 037（makeDb 依序執行所有 sql），那時小明的 play_seconds 還是 0
  await db.query('update public.player_progress set online_seconds = 900, online_at = null where user_id = $1', [a]);
  assert.equal(await ping(a), 900, '第一次回報（剛上線）不加秒數');
  await back(a, 60); assert.equal(await ping(a), 960, '隔 60 秒加 60 秒');
  await back(a, 149); assert.equal(await ping(a), 1109, '149 秒內照算');
  await back(a, 600); assert.equal(await ping(a), 1109, '隔 10 分鐘（關掉分頁、背景）那段不算');
  await assert.rejects(db.as(null, 'select public.online_ping()'), /not signed in/, '沒登入不能回報');
  await assert.rejects(db.as(a, "update public.player_progress set online_seconds = 999999 where user_id = auth.uid()"), /permission denied/, '玩家不能直接改時數');
  assert.equal(Number((await db.as(b, "select public.public_online_time('小明') as t"))[0].t), 1109, '別人看得到小明的時數');
  assert.equal((await db.as(b, "select public.public_online_time('沒有這個人') as t"))[0].t, null, '找不到暱稱回 null');
  // 已經玩過的人：第一次建欄位時用比賽時數當起點
  const db2 = await makeDb(); const c = await db2.player('老玩家');
  await db2.query('alter table public.player_progress drop column online_seconds, drop column online_at');
  await db2.query('update public.player_progress set play_seconds = 7200 where user_id = $1', [c]);
  await db2.exec(fs.readFileSync(path.join(__dirname, '../supabase/037_online_time.sql'), 'utf8'));
  assert.equal(Number((await db2.query('select online_seconds from public.player_progress where user_id = $1', [c])).rows[0].online_seconds), 7200, '以前的比賽時數當起點');
  console.log('PASS 遊玩時數：每 2 分鐘回報、隔太久不算、不能自己改、別人看得到、老玩家從比賽時數起算');
})().catch((e) => { console.error(e); process.exit(1); });

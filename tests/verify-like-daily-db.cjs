// 12-22 點讚一天一次（supabase/074 like_give_day）：每個模式都能讚、同一對台灣日期一天一次、回傳有沒有算＋總讚數、舊讚數不歸零、只有伺服器能寫
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華'), c = await db.player('小美');
  await db.exec('grant usage on schema public to service_role');
  const srv = async (sql, params) => { await db.exec('begin; set local role service_role;'); try { const r = await db.query(sql, params); await db.exec('commit'); return r.rows; } catch (e) { await db.exec('rollback'); throw e; } };
  const day = async (m, g, r) => (await srv('select * from public.like_give_day($1, $2, $3)', [m, g, r]))[0] || null;
  // 舊讚數：昨天以前累積的（直接寫進舊表，模擬 074 之前）
  await db.query("insert into public.player_like_totals(player, likes) values ($1, 7)", [b]);
  await db.query("insert into public.player_likes(match, giver, receiver, created_at) values ('OLD:1', $1, $2, now() - interval '2 days')", [c, b]);
  assert.deepEqual(await day('ROOM1:1', a, b), { ok: true, likes: 8 }, '小明讚小華：舊的 7 讚加 1');
  assert.deepEqual(await day('ROOM1:1', a, b), { ok: false, likes: 8 }, '同一場再按：不算');
  assert.deepEqual(await day('PARTY9:2', a, b), { ok: false, likes: 8 }, '同一天換一場、換一個模式：還是不算');
  assert.deepEqual(await day('ROOM1:1', a, c), { ok: true, likes: 1 }, '小明讚另一個人小美：可以');
  assert.deepEqual(await day('ROOM1:1', c, b), { ok: true, likes: 9 }, '小美讚小華：可以（她兩天前讚過，跟今天無關）');
  assert.equal(await day('ROOM1:1', a, a), null, '不能讚自己');
  assert.equal(await day('', a, b), null, '場次代碼不對');
  // 舊函式（台北換好前還在用）也照一天一次，新舊兩邊不會各算一次
  assert.equal((await srv('select public.like_give($1, $2, $3) as n', ['ROOM3:1', a, b]))[0].n, 9, '舊函式今天再讚：不加、回總數');
  // 昨天讚過 → 今天可以再讚（把今天那列改成昨天）
  await db.query("update public.player_like_days set day = day - 1 where giver = $1 and receiver = $2", [a, b]);
  assert.deepEqual(await day('ROOM4:1', a, b), { ok: true, likes: 10 }, '隔天可以再讚同一個人');
  // 同時送兩次只算一次（主鍵擋住）
  const [x, y] = await Promise.all([day('ROOM5:1', b, a), day('ROOM5:2', b, a)]);
  assert.equal([x.ok, y.ok].filter(Boolean).length, 1, '同時兩次只算一次');
  // 重新貼 074 不會歸零、今天讚過的還是擋著
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/074_like_daily.sql'), 'utf8'));
  assert.deepEqual(await day('ROOM6:1', b, a), { ok: false, likes: 1 }, '重貼 074 後今天讚過的照樣不算、讚數沒變');
  assert.equal(Number((await db.as(c, "select public.public_likes('小華') as n"))[0].n), 10, '個人檔案讚數');
  await assert.rejects(db.as(a, 'select * from public.like_give_day($1, $2::uuid, $3::uuid)', ['X:1', a, c]), /permission denied/, '玩家不能自己叫');
  await assert.rejects(db.as(a, 'select * from public.player_like_days'), /permission denied/, '玩家不能讀寫新表');
  console.log('PASS 點讚一天一次：每個模式合算、同一對一天一次、隔天可以再讚、讚不同人可以、同時送兩次只算一次、舊讚數不歸零、只有伺服器能寫');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

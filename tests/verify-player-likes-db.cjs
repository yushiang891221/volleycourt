// 12-16 積分賽點讚（supabase/048；12-22 起 074 改一天一次）：伺服器記讚、同一天同一對只算一次、不能點自己、玩家不能自己寫；個人檔案看得到讚數
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明'), b = await db.player('小華'), c = await db.player('小美');
  const srv = async (sql, params) => { await db.exec('begin; set local role service_role;'); try { const r = await db.query(sql, params); await db.exec('commit'); return r.rows; } catch (e) { await db.exec('rollback'); throw e; } };
  await db.exec('grant usage on schema public to service_role');
  const give = async (m, g, r) => (await srv('select public.like_give($1, $2, $3) as n', [m, g, r]))[0].n;
  assert.equal(await give('ROOM1:1', a, b), 1, '小明讚小華：1');
  assert.equal(await give('ROOM1:1', a, b), 1, '同一場再按一次不加');
  assert.equal(await give('ROOM1:1', c, b), 2, '小美也讚小華：2');
  assert.equal(await give('ROOM2:5', a, b), 2, '12-22 起一天一次（supabase/074）：同一天下一場再讚小華不加');
  assert.equal(await give('ROOM2:5', a, a), null, '不能讚自己');
  const of = await srv('select * from public.likes_of($1)', [[a, b, c]]);
  assert.deepEqual(Object.fromEntries(of.map((r) => [r.player, r.likes])), { [b]: 2 }, '伺服器查讚數');
  assert.equal(Number((await db.as(c, "select public.public_likes('小華') as n"))[0].n), 2, '個人檔案看得到小華 2 讚');
  assert.equal(Number((await db.as(c, "select public.public_likes('小明') as n"))[0].n), 0, '沒被讚過是 0');
  await assert.rejects(db.as(null, "select public.public_likes('小華')"), /not signed in/, '沒登入不能看');
  await assert.rejects(db.as(a, "select public.like_give('X', $1::uuid, $2::uuid)", [a, c]), /permission denied/, '玩家不能自己叫記讚');
  await assert.rejects(db.as(a, 'select public.likes_of(array[$1::uuid])', [a]), /permission denied/, '玩家不能叫伺服器用的查詢');
  await assert.rejects(db.as(a, 'update public.player_like_totals set likes = 999'), /permission denied/, '玩家不能改讚數');
  await assert.rejects(db.as(a, "insert into public.player_likes(match, giver, receiver) values ('Y', $1, $2)", [c, a]), /permission denied/, '玩家不能直接寫讚');
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/048_player_likes.sql'), 'utf8'));
  assert.equal(Number((await db.as(c, "select public.public_likes('小華') as n"))[0].n), 2, '重複執行 048 不會洗掉讚數');
  console.log('PASS 積分賽點讚：同場同人一次、不能讚自己、只有伺服器能寫、個人檔案看得到、重跑 SQL 不歸零');
})().catch((e) => { console.error(e); process.exit(1); });

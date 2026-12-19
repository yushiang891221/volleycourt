// 12-19 挑戰模式排行榜（supabase/062_challenge.sql）：送分、上限、太快、本週／歷史排名、名次
const assert = require('node:assert');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb();
  if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('阿明'), b = await db.player('小花'), c = await db.player('大雄');
  const send = async (uid, kind, score) => { await db.query('delete from public.challenge_last where user_id = $1', [uid]); return (await db.as(uid, 'select public.challenge_submit($1, $2) as r', [kind, score]))[0].r; };
  const board = async (uid, kind, per = 'week') => (await db.as(uid, 'select public.challenge_board($1, $2) as r', [kind, per]))[0].r;
  let r = await send(a, 'atk', 7); assert.strictEqual(r.week_best, 7); assert.strictEqual(r.rank, 1);
  r = await send(b, 'atk', 9); assert.strictEqual(r.rank, 1);
  r = await send(a, 'atk', 5); assert.strictEqual(r.week_best, 7, '比較低的分數不蓋掉最佳'); assert.strictEqual(r.rank, 2);
  await send(c, 'atk', 0);
  // 上週的紀錄：只算歷史、不算本週
  await db.query("insert into public.challenge_scores (user_id, kind, week, best) values ($1, 'atk', date '2026-01-05', 20)", [c]);
  let w = await board(a, 'atk'); assert.deepStrictEqual(w.rows.map((x) => x.name), ['小花', '阿明'], '本週：0 分不上榜、上週不算'); assert.strictEqual(w.me.rank, 2);
  let all = await board(a, 'atk', 'all'); assert.deepStrictEqual(all.rows.map((x) => x.name), ['大雄', '小花', '阿明']); assert.strictEqual(all.rows[0].v, 20);
  // 攻擊的球速、打點：記最大值、不合理的當 0
  await db.query('delete from public.challenge_last where user_id = $1', [a]);
  r = (await db.as(a, "select public.challenge_submit('atk', 3, 112, 338) as r"))[0].r; assert.strictEqual(r.all_km, 112); assert.strictEqual(r.all_hh, 338);
  await db.query('delete from public.challenge_last where user_id = $1', [a]);
  r = (await db.as(a, "select public.challenge_submit('atk', 3, 999, 900) as r"))[0].r; assert.strictEqual(r.all_km, 112, '超過上限不收'); assert.strictEqual(r.all_hh, 338);
  // 上限、太快、亂傳
  await assert.rejects(send(a, 'atk', 31), /bad score/);
  await assert.rejects(send(a, 'nope', 1), /bad kind/);
  await db.as(a, "select public.challenge_submit('block', 3)").catch(() => {});
  await db.query('delete from public.challenge_last where user_id = $1', [a]);
  await db.as(a, "select public.challenge_submit('block', 3)");
  await assert.rejects(db.as(a, "select public.challenge_submit('set', 3)"), /too fast/, '兩次送分要隔 50 秒');
  // 沒登入不能用、不能直接讀表
  await assert.rejects(db.as(null, "select public.challenge_board('atk')"), /not signed in/);
  await assert.rejects(db.as(a, 'select * from public.challenge_scores'), /permission denied/);
  console.log('PASS 挑戰排行榜：送分、上限、太快、本週／歷史排名');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

// 12-17 辦比賽（supabase/058）：管理員開盃賽、玩家報名／退出／報到、伺服器分隊／記結果、冠軍拿稱號＋獎盃；玩家不能自己寫
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec('grant usage on schema public to service_role');
  const srv = async (sql, params) => { await db.exec('begin; set local role service_role;'); try { const r = await db.query(sql, params); await db.exec('commit'); return r.rows; } catch (e) { await db.exec('rollback'); throw e; } };
  const P = [];
  for (let i = 0; i < 14; i++) P.push(await db.player('球員' + i, { exp: 3000 }));
  const low = await db.player('新手', { exp: 0 });
  const inMin = (m) => new Date(Date.now() + m * 60e3).toISOString();

  // 管理員開比賽：開賽前 40 分鐘，報到 30 分鐘前開放
  const id = Number((await srv('select public.cup_save($1::jsonb) as id', [JSON.stringify({ name: '試辦盃', starts_at: inMin(40), title: '試辦盃冠軍', min_lv: 5, max_entries: 13 })]))[0].id);
  assert.ok(id > 0, '開好比賽');
  await assert.rejects(db.as(P[0], 'select public.cup_save($1::jsonb)', ['{}']), /permission denied/, '玩家不能開比賽');
  await assert.rejects(srv('select public.cup_save($1::jsonb)', [JSON.stringify({ name: 'x', starts_at: inMin(-5), title: 'x' })]), /bad start/, '不能開過去的比賽');

  const list = async (u) => (await db.as(u, 'select public.cup_list() as l'))[0].l;
  let L = await list(P[0]);
  assert.equal(L.length, 1); assert.equal(L[0].name, '試辦盃'); assert.equal(L[0].me, null, '還沒報名');
  assert.equal(L[0].score_to, 25); assert.equal(L[0].best_of, 3);

  // 報名
  await assert.rejects(db.as(low, 'select public.cup_join($1)', [id]), /level too low/, 'Lv1 不能報 Lv5 的比賽');
  for (let i = 0; i < 13; i++) await db.as(P[i], 'select public.cup_join($1)', [id]);
  await db.as(P[0], 'select public.cup_join($1)', [id]);   // 重複報名不出錯
  await assert.rejects(db.as(P[13], 'select public.cup_join($1)', [id]), /cup full/, '滿 13 人就不能報');
  L = await list(P[0]); assert.equal(L[0].n, 13); assert.equal(L[0].me.checked, false, '報名不等於報到');
  await db.as(P[12], 'select public.cup_leave($1)', [id]);
  assert.equal((await list(P[0]))[0].n, 12, '退出後少一人');
  await assert.rejects(db.as(P[0], 'select public.cup_checkin($1)', [id]), /checkin not open/, '報到時間還沒到');
  await assert.rejects(db.as(P[0], "insert into public.cup_entries(cup_id, user_id, checked_at) values ($1, $2, now())", [id, P[13]]), /permission denied/, '玩家不能直接寫報名表');

  // 時間快轉到報到時間（開賽前 20 分鐘）
  await db.query("update public.cups set starts_at = now() + interval '20 minutes', signup_until = now() + interval '15 minutes' where id = $1", [id]);
  for (let i = 0; i < 11; i++) await db.as(P[i], 'select public.cup_checkin($1)', [id]);
  await assert.rejects(db.as(P[13], 'select public.cup_checkin($1)', [id]), /not joined/, '沒報名不能報到');
  await db.as(P[13], 'select public.cup_join($1)', [id]);
  assert.equal((await list(P[13]))[0].me.checked, true, '報到時間內報名直接算報到');
  L = await list(P[0]); assert.equal(L[0].checked, 12);

  // 伺服器讀名單、分隊
  const S = (await srv('select public.cup_server_list() as s'))[0].s;
  assert.equal(S.length, 1); assert.equal(S[0].entries.length, 13); assert.equal(S[0].entries.filter((e) => e.checked).length, 12);
  await assert.rejects(db.as(P[0], 'select public.cup_server_list()'), /permission denied/, '玩家不能讀伺服器名單');
  const A = P.slice(0, 6), B = [...P.slice(6, 11), P[13]];
  assert.equal((await srv('select public.cup_set_teams($1, $2::uuid[], $3::uuid[]) as ok', [id, A, B]))[0].ok, true);
  assert.equal((await srv('select public.cup_set_teams($1, $2::uuid[], $3::uuid[]) as ok', [id, A, B]))[0].ok, false, '分過就不再分');
  await assert.rejects(db.as(P[0], 'select public.cup_leave($1)', [id]), /cup locked/, '分隊後不能退出');
  L = await list(P[0]); assert.equal(L[0].status, 'teams'); assert.equal(L[0].me.side, 0);
  assert.equal(L[0].list.filter((x) => x.side === 1).length, 6, '名單看得到兩隊');
  assert.equal((await list(P[11]))[0].me.side, null, '沒報到的人沒分到隊');

  assert.equal((await srv('select public.cup_set_playing($1, $2) as ok', [id, 'ROOMX']))[0].ok, true);
  // 打完：白隊（b）贏，A 隊的球員5 沒上場
  const played = [...A.slice(0, 5), ...B];
  assert.equal((await srv('select public.cup_finish($1, 1::smallint, $2::jsonb, $3::uuid[]) as n', [id, '{"sets":[1,2]}', played]))[0].n, 11);
  assert.equal((await srv('select public.cup_finish($1, 1::smallint, $2::jsonb, $3::uuid[]) as n', [id, '{}', played]))[0].n, 0, '同一場只記一次');
  L = await list(P[0]); assert.equal(L[0].status, 'done'); assert.equal(L[0].result.win, 1);
  const ach = async (u) => (await db.query('select achievements from public.player_progress where user_id = $1', [u])).rows[0].achievements;
  assert.ok((await ach(P[13])).includes('cup' + id), '冠軍拿到稱號');
  assert.ok(!(await ach(P[0])).includes('cup' + id), '亞軍沒有稱號');
  await db.as(P[13], 'select public.set_title($1)', ['cup' + id]);
  const T = await db.as(P[0], 'select * from public.cup_titles($1::text[])', [['cup' + id, 'oh10']]);
  assert.deepEqual(T.map((r) => [r.code, r.title]), [['cup' + id, '試辦盃冠軍']], '查得到稱號字');
  const tro = async (n) => (await db.as(P[0], 'select public.cup_trophies_of($1) as t', [n]))[0].t;
  assert.deepEqual((await tro('球員13')).map((x) => [x.name, x.place]), [['試辦盃', 1]], '冠軍獎盃');
  assert.deepEqual((await tro('球員0')).map((x) => x.place), [2], '亞軍獎盃');
  assert.deepEqual(await tro('球員5'), [], '沒上場沒有獎盃');
  assert.deepEqual(await tro('球員11'), [], '沒報到沒有獎盃');

  // 取消
  const id2 = Number((await srv('select public.cup_save($1::jsonb) as id', [JSON.stringify({ name: '第二場', starts_at: inMin(90) })]))[0].id);
  await srv('select public.cup_cancel($1, $2)', [id2, '報到人數不夠']);
  const c2 = (await list(P[0])).find((c) => c.id === id2); assert.equal(c2.status, 'cancelled'); assert.equal(c2.why, '報到人數不夠');
  assert.equal((await list(P[0])).find((c) => c.id === id2).title, '第二場冠軍', '沒填稱號就用「盃名＋冠軍」');
  const adm = (await srv('select public.cup_admin_list() as l'))[0].l; assert.equal(adm.length, 2);

  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/058_cups.sql'), 'utf8'));
  assert.equal((await tro('球員13')).length, 1, '重跑 058 不會洗掉資料');
  console.log('PASS 辦比賽資料表：開賽、報名限制、報到時間、分隊、結果只記一次、冠軍稱號＋獎盃、只有伺服器能寫');
})().catch((e) => { console.error(e); process.exit(1); });

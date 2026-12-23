// 12-23 玩家統計（supabase/075 ops_play_stats）：每天人數、新玩家、回頭率、只打一場、只留 50 場的補法、測試員不算、玩家叫不到、沒有個資
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const at = (ago) => `(((now() at time zone 'Asia/Taipei')::date - ${ago}) + time '12:00') at time zone 'Asia/Taipei'`;   // 台灣幾天前的中午
  const day = async (ago) => (await db.query(`select ((now() at time zone 'Asia/Taipei')::date - ${ago})::text d`)).rows[0].d;
  let k = 0;
  const play = (id, ago, o = {}) => db.query(`insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain, created_at) values ($1, $2, '{}', 0, 0, ${o.at || at(ago)})`, [id, (o.m || 'match-' + String(++k).padStart(6, '0')) + (o.left ? ':left' : '')]);
  const ranked = (ids, ago) => db.query(`insert into public.ranked_matches(id, mode, created_at, data) values ($1, '2v2', ${at(ago)}, $2)`, ['ranked-' + ++k, JSON.stringify({ changes: ids.map((player) => ({ player, delta: 5 })) })]);
  const stat = async () => (await db.query('select public.ops_play_stats() s')).rows[0].s;
  const empty = await stat(); assert.equal(empty.players, 0); assert.deepEqual(empty.daily, []); assert.deepEqual(empty.sum.all.d1, [0, 0], '沒有資料也不會壞');

  const P = []; for (const n of ['甲', '乙', '丙', '丁', '戊', '己', '庚']) P.push(await db.player('玩家' + n));
  const [a, b, c, d, e, f, g] = P;
  // 甲：10 天前第一次，隔天、第 3 天、第 7 天都有回來（第 3 天只有積分賽紀錄）
  await play(a, 10); await play(a, 10); await play(a, 9); await ranked([a], 7); await play(a, 3);
  // 乙：10 天前打一場就走；丙：10 天前一場沒打完就離開
  await play(b, 10); await play(c, 10, { left: true });
  // 丁：昨天第一次、今天回來 → 今天還沒過完，隔天回頭率還不知道
  await play(d, 1); await play(d, 0);
  // 戊：只留 50 場，帳號 20 天前建立、舊紀錄被刪（累計 80 場），剩最近 2 天
  await db.query(`update public.profiles set created_at = ${at(20)} where id = $1`, [e]);
  await db.query(`update public.player_progress set stats = '{"w":{"3":30,"h":20},"l":{"5":30}}' where user_id = $1`, [e]);
  for (let i = 0; i < 50; i++) await play(e, 2);
  // 己＝測試員：完全不算。庚：同一場先離開又打完＝一場；同一場積分賽兩張表都有＝一場
  await db.query('insert into public.cup_testers(user_id) values ($1)', [f]); await play(f, 10); await ranked([f], 10);
  await play(g, 5, { m: 'same-room-1', left: true }); await play(g, 5, { m: 'same-room-1' }); await ranked([g], 5);
  // 台灣時間的界線：台灣 5 天前 00:30＝世界時間前一天 → 要算 5 天前
  await play(g, 5, { at: at(5).replace('12:00', '00:30') });
  await db.query(`insert into public.player_days(user_id, d, dev) values ($1, $4, 'phone'), ($2, $5, 'pc'), ($3, $6, 'pad'), ($3, $6, 'pc'), ($1, $6, 'pc')`, [a, b, d, await day(3), await day(10), await day(0)]);

  const s = await stat(), D = async (ago) => { const x = await day(ago); return s.daily.find((r) => r.d === x); }, B = async (ago) => { const x = await day(ago); return s.back.find((r) => r.d === x); };
  assert.equal(s.players, 6, '測試員不算'); assert.equal(s.skip, 1);
  assert.deepEqual([(await D(10)).people, (await D(10)).plays, (await D(10)).new], [3, 4, 3]);
  assert.deepEqual([(await D(7)).people, (await D(7)).new], [1, 0], '只有積分賽紀錄的日子也算有打');
  assert.deepEqual([(await D(5)).people, (await D(5)).plays], [1, 2], '離開又打完＝一場、積分賽不重複加、00:30 算台灣當天');
  assert.deepEqual([(await D(4)).people, (await D(4)).plays, (await D(4)).new], [0, 0, 0], '沒人打的日子也要有一列');
  assert.equal(s.daily.length, 11, '從第一筆紀錄那天到今天');
  assert.deepEqual(await B(10), { d: await day(10), n: 3, d1: 1, d3: 1, d7: 1, d7plus: 1 });
  assert.deepEqual(await B(1), { d: await day(1), n: 1, d1: null, d3: null, d7: null, d7plus: null }, '今天還沒過完＝還不知道，不是 0');
  assert.deepEqual([(await B(5)).d1, (await B(5)).d3, (await B(5)).d7], [0, 0, null]);
  assert.equal((await B(20)).n, 1, '滿 50 場的人用建立帳號那天當第一次'); assert.equal((await B(20)).d7plus, 1);
  assert.deepEqual([s.capped, s.lost], [1, 30]);
  assert.deepEqual(s.sum.two, { d1: [1, 4], d3: [1, 4], d7: [1, 3], d7plus: [1, 3] }); assert.deepEqual(s.sum.all.d1, [1, 5]);
  assert.deepEqual([s.m3, s.once, s.once_quit, s.ten], [5, 2, 1, 1]);
  assert.deepEqual(s.devs, { mobile: 1, pc: 1, both: 1 });
  const txt = JSON.stringify(s); assert.ok(!P.some((id) => txt.includes(id)) && !txt.includes('玩家'), '沒有帳號編號、名字');
  await assert.rejects(db.as(a, 'select public.ops_play_stats()'), /permission denied/, '玩家叫不到');
  console.log(`PASS 玩家統計：每天人數、回頭率、還不知道、50 場上限、測試員、台灣時間、權限、沒有個資（${txt.length} 字）`);
})().then(() => process.exit(0)).catch((e) => { console.error('FAIL', e); process.exit(1); });

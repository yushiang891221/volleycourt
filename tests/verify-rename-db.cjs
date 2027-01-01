// 2027-01-01 使用者「免費給一次改的機會」（supabase/102）：每個帳號改一次、資料庫擋；沒換成不扣；舊名字保留 90 天；直接改 profiles 照舊擋
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const file = fs.readFileSync(path.join(__dirname, '../supabase/102_rename_once.sql'), 'utf8'), me = async (u, ...a) => (await db.as(u, `select public.rename_me(${a.length ? '$1' : ''}) as v`, a))[0].v, q = async (s, p) => (await db.query(s, p)).rows;
  const A = await db.player('小明'), B = await db.player('小華'), C = await db.player('阿凱'), nameOf = async (u) => (await q('select nickname from public.profiles where id = $1', [u]))[0].nickname;
  const bad = async (u, n, re, why) => { const was = await me(u); await assert.rejects(me(u, n), re, why); assert.deepEqual(await me(u), was, `${why}：不扣機會、名字不變`); };
  const feed = async () => (await q('select count(*)::int as n from public.lobby_feed'))[0].n;

  assert.deepEqual(await me(A), { nickname: '小明', left: 1 }); assert.equal((await me(A, '小明')).left, 1, '名字沒變不扣'); assert.equal((await me(A, '  小明 ')).left, 1); assert.equal((await me(A, '   ')).left, 1, '空白＝只問');
  await bad(A, '小華', (e) => e.code === '23505', '跟別人重複'); await bad(A, '一', /long nickname/, '太短'); await bad(A, '一二三四五六七八九', /long nickname/, '太長');
  await bad(A, '小 明', /symbol nickname/, '空格'); await bad(A, '小明!', /symbol nickname/, '符號'); await bad(A, '小明😀', /emoji nickname|symbol nickname/, '表情符號'); await bad(A, 'fuck你', /bad nickname/, '髒話');
  await assert.rejects(db.as(A, 'update public.profiles set nickname = $1 where id = $2', ['偷改', A]), /locked nickname/, '沒用過機會也不能直接改');
  // 盃賽：抽籤後到打完之前不能改；報名中、打完了可以
  const T = await db.player('主辦人'); await q('insert into public.cup_testers(user_id) values ($1)', [T]);
  const cup = (await db.as(T, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ co: [], min_lv: 1, name: '元旦盃', size: 4, roster: 5, min_humans: 1, fee: 0, starts_at: new Date(Date.now() + 86400e3).toISOString() })]))[0].v.id;
  await q('insert into public.cup_entries(cup_id, user_id, team) values ($1, $2, 0)', [cup, A]);
  for (const s of ['drawn', 'playing']) { await q('update public.cups set status = $2 where id = $1', [cup, s]); await bad(A, '大明', /cup nickname/, '盃賽中'); }
  await q("update public.cups set status = 'open' where id = $1", [cup]);

  const f0 = await feed(); assert.deepEqual(await me(A, ' 大明 '), { nickname: '大明', left: 0 }, '改好了'); assert.equal(await nameOf(A), '大明'); assert.deepEqual(await me(A, '大明'), { nickname: '大明', left: 0 }, '回應沒收到、同一個名字再送一次：照樣成功');
  await bad(A, '明明', /locked nickname/, '第二次'); await bad(A, '小明', /locked nickname/, '改回舊名字也不行'); assert.equal(await feed(), f0, '改名不會被當成新玩家加入');
  // 別的地方照帳號找，名字跟著變；用舊名字找不到人
  assert.equal((await db.as(B, 'select public.public_profile($1) as v', ['大明']))[0].v.nickname, '大明'); assert.equal((await db.as(B, 'select public.public_profile($1) as v', ['小明']))[0].v, null);
  await db.as(B, 'select public.friend_request($1)', ['大明']); assert.ok(JSON.stringify((await q('select public.cup_server_entries($1) as v', [cup]))[0].v).includes('大明'));
  // 舊名字：別人 90 天內不能拿（改名、第一次取名都擋），過了就放出來
  await bad(B, '小明', (e) => e.code === '23505', '別人的舊名字'); const N = (await q('insert into auth.users default values returning id'))[0].id; await q('insert into public.profiles(id) values ($1) on conflict do nothing', [N]);
  await assert.rejects(db.as(N, 'update public.profiles set nickname = $1 where id = $2', ['小明', N]), (e) => e.code === '23505'); assert.deepEqual(await me(N), { nickname: null, left: 0 }); await assert.rejects(me(N, '新人一'), /no nickname/);
  await db.as(N, 'update public.profiles set nickname = $1 where id = $2', ['新人一', N]); assert.equal((await me(N)).left, 1, '第一次取名不算');
  await q("update public.name_changes set at = now() - interval '91 days' where user_id = $1", [A]); assert.equal((await me(B, '小明')).nickname, '小明', '90 天後放出來'); assert.equal((await me(A)).left, 0, '過 90 天不會多一次');
  // 管理員改不算；重貼不會多給機會；刪帳號舊名字放出來
  await q('update public.profiles set nickname = $1 where id = $2', ['凱凱', C]); assert.equal((await me(C)).left, 1, '管理員改不算'); await db.exec(file); await db.exec(file); assert.equal((await me(A)).left, 0); assert.equal((await me(C)).left, 1);
  await q('delete from auth.users where id = $1', [B]); assert.equal((await me(C, '小華')).nickname, '小華', '刪掉的帳號用過的名字可以取');
  await assert.rejects(me(null, '訪客'), /not signed in|permission denied/); await assert.rejects(db.as(A, 'select * from public.name_changes'), /permission denied/); await assert.rejects(db.as(A, 'delete from public.name_changes'), /permission denied/);
  const r = (await db.exec(file)).at(-1).rows[0]; assert.deepEqual([r.改名功能, r.舊名字保留, Number(r.改過名的人數)], [true, true, 2]);
  console.log('PASS 改名一次：只能成功一次、沒換成不扣、直接改照舊擋、盃賽中不能改、舊名字保留 90 天、第一次取名和管理員改不算、可重複貼');
})().catch((e) => { console.error(e); process.exit(1); });

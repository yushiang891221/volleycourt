// 12-27 匿名建議的公開議題（supabase/092）：一人一票、異議要理由、改票理由一起拿掉、洗版上限、3 人檢舉先藏、作者的權限、帳號不會跑出來
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP issues-db（沒有 PGlite，cd server && npm install）'); return; }
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/092_issues.sql'), 'utf8'));   // 重貼不會壞
  await db.exec('grant usage on schema public, auth to service_role');
  const q = async (s, a) => (await db.query(s, a)).rows;
  const seen = [];
  const srv = async (s, a) => { await db.exec('begin; set local role service_role;'); try { const v = (await db.query(`select ${s} as v`, a)).rows[0].v; await db.exec('commit'); seen.push(JSON.stringify(v)); return v; } catch (e) { await db.exec('rollback'); throw e; } };
  const later = () => q("update public.issue_who set created_at = created_at - interval '31 seconds'");
  const pl = async (n, played = true) => { const id = await db.player(n); if (played) await q("insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain) values ($1, 'match-0001', '{}', 0, 0)", [id]); return id; };
  const [a, b, c, d, e] = await Promise.all([]).then(async () => [await pl('甲甲'), await pl('乙乙'), await pl('丙丙'), await pl('丁丁'), await pl('新來的', false)]), M = await pl('作者', false);
  await q('insert into public.issue_makers(user_id) values ($1)', [M]);
  const add = (u, t = '發球前多三秒看站位') => srv('public.issue_new($1, $2, $3)', [u, t, '輪轉之後還沒看清楚就發球了，希望多三秒。']);
  const vote = (u, id, s, t = null) => srv('public.issue_vote($1, $2, $3, $4)', [u, id, s, t]), say = (u, id, t) => srv('public.issue_say($1, $2, $3)', [u, id, t]);
  const list = (s = 'top', p = 0) => srv('public.issue_list($1, $2)', [s, p]), get = (id, before = null) => srv('public.issue_get($1, $2)', [id, before]), me = (u, ids) => srv('public.issue_me($1, $2)', [u, ids]);
  const rep = (u, k, r) => srv('public.issue_report($1, $2, $3)', [u, k, r]), man = (u, op, k, r, v = null) => srv('public.issue_manage($1, $2, $3, $4, $5)', [u, op, k, r, v]);

  // 玩家不能直接碰
  for (const s of ['select * from public.issues', 'select * from public.issue_who', "select public.issue_list('top', 0)", `select public.issue_me('${a}', '{1}')`, `select public.issue_manage('${M}', 'hide', 'issue', 1, null)`]) await assert.rejects(db.as(a, s), /permission denied/, s);

  // 提議題：打過比賽才行；自己算一票；一天一個；太短擋
  await assert.rejects(add(e), /play first/); await assert.rejects(add(a, '太短'), /check/);
  const one = await add(a); assert.deepEqual([one.y, one.n, one.r, one.s], [1, 0, 0, 'talk']);
  await assert.rejects(add(a), /too fast/);
  // 一天一個（台灣半夜 12 點換日）：時間由檢查自己指定，不看電腦時鐘 → 剛好在半夜跑也一樣（12-27 GitHub 23:52～00:02 那次誤報：把紀錄往前調 31 秒，剛好調到昨天）
  { const f = await pl('換日的'), raw = []; await add(f, '這個人今天的第一個');
    for (const n of ['issue_new(uuid,text,text)', 'issue_can_write(uuid)']) { const t = (await q('select pg_get_functiondef($1::regprocedure) t', ['public.' + n]))[0].t; assert(t.includes('now()'), n); raw.push(t); await db.exec(t.replaceAll('now()', "current_setting('test.now')::timestamptz")); }
    for (const [last, now, want] of [
      ['2026-12-27 12:00:00', '2026-12-27 12:00:31', /one a day/], ['2026-12-27 00:00:00', '2026-12-27 23:59:59', /one a day/], ['2026-12-27 07:59:00', '2026-12-27 08:01:00', /one a day/],   // 早上 8 點是格林威治換日，不能算新的一天
      ['2026-12-27 23:59:50', '2026-12-28 00:00:10', /too fast/], ['2026-12-27 23:59:39', '2026-12-28 00:00:10', null], ['2026-12-27 23:59:59', '2026-12-28 00:00:40', null]]) {
      await q('update public.issue_who set created_at = $2::timestamptz where user_id = $1', [f, last + '+08']); await q("select set_config('test.now', $1, false)", [now + '+08']);
      if (want) await assert.rejects(add(f), want, `${last} 提過，${now} 再提`);
      else { const r = await add(f, '隔天可以再提一個'); await q("delete from public.issue_who where kind = 'issue' and ref = $1", [r.id]); }
    }
    for (const t of raw) await db.exec(t); await q('delete from public.issues where id <> $1', [one.id]); await later(); }

  // 附議不用理由；連按不會多一票；收回
  assert.equal((await vote(b, one.id, 1)).y, 2); assert.equal((await vote(b, one.id, 1)).y, 2); assert.equal((await vote(b, one.id, 0)).y, 1); await vote(b, one.id, 1);
  await assert.rejects(vote(e, one.id, 1), /play first/); await assert.rejects(vote(b, one.id, 2), /bad side/); await assert.rejects(vote(b, 999, 1), /not found/);
  // 異議要理由；從附議改過來票數對；理由看得到；不能再送一次；改回附議理由不見
  await assert.rejects(vote(b, one.id, -1), /reason required/); await assert.rejects(vote(b, one.id, -1, 'x'.repeat(101)), /reason required/);
  assert.deepEqual((({ y, n, r, v }) => [y, n, r, v])(await vote(b, one.id, -1, '一場會變長')), [1, 1, 1, -1]);
  await later(); await assert.rejects(vote(b, one.id, -1, '再一次理由'), /already/);
  let g = await get(one.id); assert.deepEqual(g.posts.map((p) => [p.k, p.b]), [['no', '一場會變長']]);
  assert.deepEqual((({ y, n, r }) => [y, n, r])(await vote(b, one.id, 1)), [2, 0, 0]); assert.equal((await get(one.id)).posts.length, 0);
  // 改來改去也算次數
  await assert.rejects((async () => { await vote(b, one.id, -1, '理由一號'); await vote(b, one.id, 1); await vote(b, one.id, -1, '理由二號'); })(), /too fast/); await later();

  // 留言：不用先投票；30 秒一則；一天 20 則；自己的能收回、別人的不行
  const s1 = await say(c, one.id, '手機太趕了'); assert.equal(s1.post.k, 'say'); await assert.rejects(say(c, one.id, '馬上再一則'), /too fast/); await later();
  assert.deepEqual((await me(c, [one.id])).mine, [s1.post.id]); await assert.rejects(srv('public.issue_unsay($1, $2)', [b, s1.post.id]), /not found/);
  assert.equal((await srv('public.issue_unsay($1, $2)', [c, s1.post.id])).r, 0);
  for (let i = 0; i < 19; i++) { await say(c, one.id, '第 ' + i + ' 則'); await later(); } await assert.rejects(say(c, one.id, '第 21 則'), /too many/);
  // 同時送兩則：只有一則過（PGlite 一次一個交易，這裡只確認規則在寫入前就擋）
  // 一次 20 則、再往下抓
  g = await get(one.id); assert.equal(g.posts.length, 19); assert.equal(g.r, 19); assert.equal((await get(one.id, g.posts[9].id)).posts.length, 9);

  // 作者：回覆固定放在另一格、不限速、字數多一點；改狀態；一般人不行
  await say(M, one.id, '先在新手場試'); await say(M, one.id, '字'.repeat(300)); g = await get(one.id); assert.equal(g.maker.length, 2); assert.equal(g.maker[0].k, 'maker'); assert(!g.posts.some((p) => p.k === 'maker'));
  assert.equal((await man(M, 'status', 'issue', one.id, 'todo')).s, 'todo'); await assert.rejects(man(M, 'status', 'issue', one.id, '亂寫'), /check/); await assert.rejects(man(a, 'hide', 'issue', one.id), /not maker/); await assert.rejects(srv('public.issue_flags($1)', [a]), /not maker/);
  await assert.rejects(rep(a, 'post', g.maker[0].id), /not found/, '作者的回覆不能檢舉');

  // 檢舉：同一人按三次算一次；第 3 個人才藏；作者看得到、放回來後不會再自動藏
  const p0 = g.posts[0].id; for (let i = 0; i < 3; i++) await rep(a, 'post', p0); assert((await get(one.id)).posts.some((p) => p.id === p0)); assert.equal((await me(M, [])).flags, 1); assert.equal((await me(a, [])).flags, 0);
  await rep(b, 'post', p0); await rep(d, 'post', p0); assert(!(await get(one.id)).posts.some((p) => p.id === p0)); assert.equal((await get(one.id)).r, 20);
  let f = await srv('public.issue_flags($1)', [M]); assert.deepEqual([f.length, f[0].ref, f[0].hidden, Number(f[0].c)], [1, p0, true, 3]);
  await man(M, 'ok', 'post', p0); assert((await get(one.id)).posts.some((p) => p.id === p0)); assert.equal((await srv('public.issue_flags($1)', [M])).length, 0); assert.equal((await me(M, [])).flags, 0);
  // 停發言：那則藏起來，之後不能寫，附議照樣可以
  await man(M, 'mute', 'post', p0); await q('delete from public.issue_who where user_id = $1', [c]); await assert.rejects(say(c, one.id, '還想講'), /muted/); await assert.rejects(add(c), /muted/); assert.equal((await vote(c, one.id, 1)).v, 1);
  // 被檢舉過的理由不能靠改票毀掉
  await later(); const bad = await vote(d, one.id, -1, '難聽的理由'); await rep(a, 'post', bad.post); await vote(d, one.id, 1); f = await srv('public.issue_flags($1)', [M]); assert(f.some((x) => Number(x.ref) === bad.post && x.hidden));

  // 清單：最多附議、最新、藏起來的看不到、分頁
  await later(); const two = await add(d, '沙灘加一個夜晚版'); assert.deepEqual((await list()).list.map((x) => x.id), [one.id, two.id]); assert.deepEqual((await list('new')).list.map((x) => x.id), [two.id, one.id]);
  await man(M, 'hide', 'issue', two.id); assert.deepEqual((await list('new')).list.map((x) => x.id), [one.id]); assert.equal(await get(two.id), null); await assert.rejects(vote(a, two.id, 1), /not found/);
  await q("insert into public.issues(title, body) select '第幾個議題' || g, '十個字以上的內容放在這裡' from generate_series(1, 25) g");
  const l0 = await list('new', 0), l1 = await list('new', 1), l2 = await list('new', 2); assert.deepEqual([l0.list.length, l0.more, l1.list.length, l1.more, l2.list.length, l2.more], [20, true, 6, false, 0, false]); assert.equal(new Set([...l0.list, ...l1.list].map((x) => x.id)).size, 26);
  assert.equal((await list(null, null)).list.length, 20, '亂給的參數不會壞');

  // 傳出去的東西都沒有帳號
  const ids = (await q('select id from auth.users')).map((r) => r.id); assert(!seen.some((s) => ids.some((id) => (s || '').includes(id))), '不能把帳號傳出去');
  // 刪帳號：票數馬上重算、異議的理由一起不見（被檢舉過的藏著留給作者）、整個議題刪掉也不會壞
  { const u = []; for (const n of ['刪一', '刪二', '刪三', '刪四']) u.push(await pl(n)); const it = await add(u[0], '刪帳號之後票要對'); await vote(u[1], it.id, 1); const w = await vote(u[2], it.id, -1, '沒被檢舉的理由'), z = await vote(u[3], it.id, -1, '被檢舉的理由'); await rep(b, 'post', z.post);
    await vote(u[1], it.id, 1); await vote(b, it.id, 0); g = await get(it.id); assert.deepEqual([g.y, g.n, g.r], [2, 2, 2], '重按同一邊、沒投過就收回：都沒有變');
    for (const x of u.slice(1)) await q('delete from auth.users where id = $1', [x]); g = await get(it.id); assert.deepEqual([g.y, g.n, g.r, g.posts.length], [1, 0, 0, 0], '刪帳號後票數和理由');
    assert.equal((await q('select count(*)::int n from public.issue_posts where id = $1', [w.post]))[0].n, 0); assert.equal((await q('select hidden from public.issue_posts where id = $1', [z.post]))[0].hidden, true);
    await q('delete from public.issues where id = $1', [it.id]); assert.equal(await get(it.id), null); }
  await q('delete from auth.users where id = $1', [a]); assert.equal((await q('select count(*)::int n from public.issue_who where user_id = $1', [a]))[0].n, 0);
  console.log('PASS 公開議題（資料庫）：一人一票、異議要理由、改票、洗版上限、檢舉先藏、作者權限、帳號不外流');
})().catch((e) => { console.error(e); process.exit(1); });

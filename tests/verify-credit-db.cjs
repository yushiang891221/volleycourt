// 12-25 信譽分數（supabase/091、100）：報名盃賽沒報到扣 10 分（12-31 使用者「扣除些許信譽分數 -10」；以前是直接剩 60）、不到標準不能報（自己、球隊、替補都擋）、正常打完積分賽加回來；同一場只算一次
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP credit-db（沒有 PGlite，cd server && npm install）'); return; }
  const SQL = fs.readFileSync(path.join(__dirname, '../supabase/091_credit.sql'), 'utf8');
  const NEW = fs.readFileSync(path.join(__dirname, '../supabase/100_cup_prize.sql'), 'utf8'); await db.exec(SQL); await db.exec(NEW); await db.exec('grant usage on schema public to service_role; grant usage on schema auth to service_role; grant execute on function auth.uid() to service_role;');
  const q = async (sql, a) => (await db.query(sql, a)).rows, one = async (u, sql, a) => (await db.as(u, `select ${sql} as v`, a))[0].v;
  const srv = async (sql, a) => { await db.exec('begin; set local role service_role;'); try { const r = (await db.query(`select ${sql} as v`, a)).rows[0].v; await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; } };
  const inMin = (m) => new Date(Date.now() + m * 60e3).toISOString();
  const score = async (u) => (await q('select public.credit_score($1) s', [u]))[0].s, set = (u, s) => q('insert into public.player_credit(user_id, score) values ($1, $2) on conflict (user_id) do update set score = $2', [u, s]);
  const T = await db.player('主辦人'); await q('insert into public.cup_testers(user_id) values ($1)', [T]);
  const pl = (n) => db.player(n, { exp: 3000, coins: 1000 });
  const host = (p = {}) => one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ name: '盃', co: [], min_lv: 1, min_humans: 1, starts_at: inMin(60), ...p })]);
  const wait = () => q("update public.cup_moves set last_at = now() - interval '1 minute'");
  const join = async (u, id, t = 0) => { await wait(); return one(u, 'public.cup_join(p_id => $1, p_team => $2)', [id, t]); };
  const checked = (id, u) => q('update public.cup_entries set checked_at = now() where cup_id = $1 and user_id = $2', [id, u]);
  const finish = async (id, first = []) => { await q("update public.cups set status = 'playing' where id = $1 and status in ('open', 'drawn')", [id]); return srv("public.cup_finish(p_id => $1, p_bracket => '{}', p_first => $2::uuid[], p_second => '{}'::uuid[], p_third => '{}'::uuid[])", [id, first]); };
  const logs = async (u) => (await q('select kind, ref, delta, score from public.credit_log where user_id = $1 order by created_at', [u]));

  // 一開始滿分，表裡不佔位置；100、90 可以報，89 不行
  const a = await pl('滿分'), b = await pl('剛好'), c = await pl('差一分'); await set(b, 90); await set(c, 89);
  assert.deepEqual([await score(a), await score(b), await score(c)], [100, 90, 89]);
  let cup = await host(); await join(a, cup.id); await join(b, cup.id); await assert.rejects(join(c, cup.id), /credit too low: 89\/90/);
  assert.equal((await q('select coins from public.player_progress where user_id = $1', [c]))[0].coins, 1000, '沒報成不扣報名費');
  // 已經報名的人後來分數變低：換隊、主辦移人照舊；沒報名的人主辦也加不進去
  await set(b, 50); assert.equal((await join(b, cup.id, 1)).me.team, 1); await one(T, 'public.cup_put($1, $2, 0)', [cup.id, '剛好']); await set(b, 90);
  await assert.rejects(one(T, 'public.cup_put($1, $2, 0)', [cup.id, '差一分']), /not joined/); await assert.rejects(q('insert into public.cup_entries(cup_id, user_id, team) values ($1, $2, 0)', [cup.id, c]), /member credit too low: 差一分/, '以後別的加人方式也繞不過去');
  // 測試帳號不擋
  await set(T, 10); assert.equal((await join(T, cup.id, 1)).me.team, 1);

  // 打完：沒報到的扣 10，有報到的、測試帳號不扣；重複跑不再扣
  await checked(cup.id, a); await finish(cup.id, [a]);
  assert.deepEqual([await score(a), await score(b), await score(T)], [100, 80, 10]); assert.deepEqual(await logs(b), [{ kind: 'noshow', ref: String(cup.id), delta: -10, score: 80 }]);
  assert.equal((await q('select public.credit_noshow($1) n', [cup.id]))[0].n, 0); await finish(cup.id); await q("update public.cups set status = 'playing' where id = $1", [cup.id]); await finish(cup.id); assert.equal(await score(b), 80, '同一場只扣一次');
  assert.equal((await q("select count(*)::int n from public.cup_trophies where cup_id = $1", [cup.id]))[0].n, 1, '獎盃照發');
  // 每次沒來扣 10，最低 0；0 分的不變，但還是記一筆（重跑才不會再算）
  const low = await pl('一直不來'), miss = async (from) => { await set(low, from); const x = await host(); await q('alter table public.cup_entries disable trigger credit_gate'); await join(low, x.id); await q('alter table public.cup_entries enable trigger credit_gate'); await finish(x.id); const l = (await logs(low)).at(-1); assert.equal((await q('select public.credit_noshow($1) n', [x.id]))[0].n, 0); return [l.score - l.delta, l.score, await score(low), l.ref === String(x.id)]; };
  assert.deepEqual([await miss(100), await miss(75), await miss(60), await miss(5), await miss(0)], [[100, 90, 90, true], [75, 65, 65, true], [60, 50, 50, true], [5, 0, 0, true], [0, 0, 0, true]]); assert.deepEqual((await one(low, 'public.credit_of()')).log.map((x) => x.d), [-5, -10, -10], '沒真的扣到的不列給玩家看');

  // 不扣：取消、自己退出、被請出去、主辦清掉沒報到的、提早開始
  const d = await pl('不該扣'), nope = async (why, fn) => { const x = await host(); await join(d, x.id); await fn(x); assert.equal(await score(d), 100, why); };
  await nope('主辦取消', (x) => one(T, 'public.cup_stop($1, $2)', [x.id, '']));
  await nope('人數不夠取消', async (x) => { await srv('public.cup_cancel($1, $2)', [x.id, '人數不夠']); await finish(x.id); });
  await nope('自己退出', async (x) => { await wait(); await one(d, 'public.cup_leave($1)', [x.id]); await finish(x.id); });
  await nope('主辦請出去', async (x) => { await one(T, 'public.cup_put($1, $2, null)', [x.id, '不該扣']); await finish(x.id); });
  const open = (x) => q("update public.cups set starts_at = now() + interval '15 minutes', signup_until = now() + interval '5 minutes', checkin_min = 30 where id = $1", [x.id]);
  await nope('主辦清掉沒報到的', async (x) => { await open(x); await one(T, 'public.cup_kick_unchecked($1)', [x.id]); await finish(x.id); });
  await nope('主辦提早開始', async (x) => { await open(x); for (const [t, n] of [[0, 6], [1, 6]]) await one(T, 'public.cup_fake($1, $2, $3)', [x.id, t, t ? n : n - 1]); await one(T, 'public.cup_start_now($1)', [x.id]); assert.equal((await q('select count(*)::int n from public.credit_skip where cup_id = $1', [x.id]))[0].n, 1); await finish(x.id); });
  // 延長報到不算提早：照扣
  { const e = await pl('延長也沒來'), x = await host(); await join(e, x.id); await q("update public.cups set starts_at = now() + interval '2 minutes', signup_until = now() - interval '3 minutes' where id = $1", [x.id]); await one(T, 'public.cup_delay($1, 10)', [x.id]); await finish(x.id); assert.equal(await score(e), 90); }

  // 12-26 過了原本的報到截止還沒報到，延長後才被拿掉名單：一樣算沒來。會把人從名單刪掉的路一條一條試
  { let k = 0; const past = async (x) => { await q('alter table public.cups disable trigger credit_on_cup'); await q("update public.cups set starts_at = now() + interval '2 minutes', signup_until = now() - interval '3 minutes', checkin_min = 30 where id = $1", [x.id]); await q('alter table public.cups enable trigger credit_on_cup'); },   // 假裝時間過了（不是主辦改時間）
      delay = (x) => one(T, 'public.cup_delay($1, 10)', [x.id]), chk = (u, x) => one(u, 'public.cup_checkin($1)', [x.id]);
    const cup1 = async () => { const u = await pl('遲到' + ++k), x = await host(); await join(u, x.id); return [u, x, '遲到' + k]; };
    const kick = { 清掉沒報到的: (u, x) => one(T, 'public.cup_kick_unchecked($1)', [x.id]), 請出單人: (u, x, nm) => one(T, 'public.cup_put($1, $2, null)', [x.id, nm]), 請出整隊: (u, x) => one(T, 'public.cup_drop_team($1, 0)', [x.id]), 自己退出: async (u, x) => { await wait(); await one(u, 'public.cup_leave($1)', [x.id]); } };
    const gone = async (u, x) => (await q('select count(*)::int n from public.cup_entries where cup_id = $1 and user_id = $2', [x.id, u]))[0].n === 0;
    for (const [nm, f] of Object.entries(kick)) {
      let [u, x, n1] = await cup1(); await open(x); await f(u, x, n1); assert.ok(await gone(u, x), nm); await finish(x.id); assert.equal(await score(u), 100, nm + '：截止前不扣');
      [u, x, n1] = await cup1(); await past(x); await assert.rejects(f(u, x, n1), /checkin over|cup locked/, nm + '：截止後沒延長時本來就按不了'); await delay(x); await f(u, x, n1); assert.ok(await gone(u, x), nm); assert.equal(await score(u), 100, '打完才結算'); await finish(x.id); assert.equal(await score(u), 90, nm + '：過了原本截止才拿掉，一樣算沒來');
      assert.equal((await q('select public.credit_noshow($1) n', [x.id]))[0].n, 0); assert.equal((await logs(u)).length, 1, '只算一次');
      [u, x, n1] = await cup1(); await past(x); await delay(x); await f(u, x, n1); await one(T, 'public.cup_stop($1, $2)', [x.id, '']); assert.equal(await score(u), 100, nm + '：最後取消不扣');
      if (nm !== '清掉沒報到的') { [u, x, n1] = await cup1(); await past(x); await delay(x); await chk(u, x); await f(u, x, n1); assert.ok(await gone(u, x)); await finish(x.id); assert.equal(await score(u), 100, nm + '：延長時報到過，之後才拿掉不扣'); }
    }
    // 延長時才報名的新人：截止還沒到，被請出去不扣；清掉後又回來報到的不扣；延長兩次照算
    { const [u, x] = await cup1(), w = await pl('新來的'); await past(x); await delay(x); await join(w, x.id, 1); await open(x); await one(T, 'public.cup_kick_unchecked($1)', [x.id]); await join(u, x.id, 1); await chk(u, x); await finish(x.id); assert.deepEqual([await score(u), await score(w)], [100, 100]); }
    { const [u, x] = await cup1(); await past(x); await delay(x); await past(x); await delay(x); await one(T, 'public.cup_kick_unchecked($1)', [x.id]); await finish(x.id); assert.equal(await score(u), 90); }
    // 延長後提早開始：錯過原本截止的照算，延長時才報名的不扣
    { const [u, x] = await cup1(), w = await pl('新來的二'); await past(x); await delay(x); await join(w, x.id, 1); await open(x); for (const t of [0, 1]) await one(T, 'public.cup_fake($1, $2, 5)', [x.id, t]); await one(T, 'public.cup_start_now($1)', [x.id]); await finish(x.id); assert.deepEqual([await score(u), await score(w)], [90, 100]); }
    // 提早開始後又延長：原本的時間沒到過，不扣
    { const [u, x] = await cup1(); await open(x); for (const t of [0, 1]) await one(T, 'public.cup_fake($1, $2, 5)', [x.id, t]); await one(T, 'public.cup_start_now($1)', [x.id]); await delay(x); await one(T, 'public.cup_kick_unchecked($1)', [x.id]); await finish(x.id); assert.equal(await score(u), 100); }
    // 主辦在截止前改時間：不算錯過；測試帳號不扣；整隊沒來由電腦補（名單還在）照扣
    { const [u, x] = await cup1(); await one(T, 'public.cup_edit($1, $2::jsonb)', [x.id, JSON.stringify({ starts_at: inMin(200) })]); await one(T, 'public.cup_put($1, $2, null)', [x.id, '遲到' + k]); await finish(x.id); assert.equal(await score(u), 100); }
    { const x = await host(), was = await score(T); await join(T, x.id); await past(x); await delay(x); await one(T, 'public.cup_kick_unchecked($1)', [x.id]); await finish(x.id); assert.equal(await score(T), was); }
    { const [u, x] = await cup1(); await past(x); await finish(x.id); assert.equal(await score(u), 90, '電腦補位：沒來的人還在名單上，照扣'); }
    // 球隊賽：隊長換名單、整隊退出（隊長按、主辦按）
    const tm = []; for (let i = 0; i < 4; i++) tm.push(await pl('球隊人' + i));
    const td = (await q("insert into public.teams(code, name, owner) values ('T00092', '遲到隊', $1) returning id", [tm[0]]))[0].id; for (const [i, u] of tm.entries()) await q('insert into public.team_members(user_id, team_id, role) values ($1, $2, $3)', [u, td, i ? 'member' : 'owner']);
    const tj = async (x, us) => { await wait(); return one(tm[0], 'public.cup_team_join($1, $2::uuid[])', [x.id, us]); }, all = () => Promise.all(tm.map(score)), reset = async () => { for (const u of tm) await set(u, 100); };
    for (const [nm, f] of [['隊長換名單', (x) => tj(x, [tm[0], tm[3]])], ['隊長整隊退出', async (x) => { await wait(); await one(tm[0], 'public.cup_team_leave($1)', [x.id]); }], ['主辦請出整隊', (x) => one(T, 'public.cup_drop_team($1, 0)', [x.id])]]) {
      await reset(); let x = await host({ mode: 'team', roster: 8 }); await tj(x, tm.slice(0, 3)); await open(x); await chk(tm[0], x); await f(x); if (nm === '隊長換名單') await chk(tm[3], x); await finish(x.id); assert.deepEqual(await all(), [100, 100, 100, 100], nm + '：截止前不扣');
      x = await host({ mode: 'team', roster: 8 }); await tj(x, tm.slice(0, 3)); await open(x); await chk(tm[0], x); await past(x); await delay(x); await chk(tm[1], x); await f(x); if (nm === '隊長換名單') await chk(tm[3], x); await finish(x.id); assert.deepEqual(await all(), [100, 100, 90, 100], nm + '：只有截止還沒來的那個人扣'); }
    // 以後有新的刪名單方式要回來補這裡
    const dels = fs.readdirSync(path.join(__dirname, '../supabase')).filter((f) => /^\d+_.*\.sql$/.test(f)).flatMap((f) => { let fn = ''; return fs.readFileSync(path.join(__dirname, '../supabase', f), 'utf8').split('\n').flatMap((l) => { fn = l.match(/function public\.(\w+)\(/)?.[1] || fn; return /delete from public\.cup_entries/.test(l) ? [fn] : []; }); });
    assert.deepEqual([...new Set(dels)].sort(), ['cup_drop_team', 'cup_kick_unchecked', 'cup_leave', 'cup_put', 'cup_team_join', 'cup_team_leave'], '有新的刪名單方式，要加進上面試'); }

  // 積分賽：戰績、計分板、積分三筆，不管誰先到都剛好加 1；只有一兩筆不加
  let n = 0; const win = { k: 5, rt: 60 };
  const rec = (u, m) => srv('public.record_match_for($1::uuid, $2, 4, true, true, 1, 15, 600, $3::jsonb)', [u, m, JSON.stringify(win)]);
  const board = (m, rk, more = {}) => srv('public.match_board_save($1, $2::jsonb)', [m, JSON.stringify({ v: 1, ...(rk ? { rk } : {}), ...more })]);
  const rank = (rk, us) => srv("public.ranked_report($1, '2v2', $2::jsonb, '{}'::jsonb)", [rk, JSON.stringify(us.map((u) => ({ player: u, delta: 5, won: true })))]);
  const e = await pl('加回來');
  for (const order of ['mbr', 'mrb', 'bmr', 'brm', 'rmb', 'rbm']) { await set(e, 80); const m = `match-${++n}-000`, rk = `RANKCODE${n}`; let i = 0;
    for (const s of order) { assert.equal(await score(e), 80, order); await (s === 'm' ? rec(e, m) : s === 'b' ? board(m, rk) : rank(rk, [e])); i++; }
    assert.equal(await score(e), 81, order); await rec(e, m); await board(m, rk); await rank(rk, [e]); assert.equal(await score(e), 81, '同一場重送不再加'); }
  assert.deepEqual((await logs(e)).map((x) => [x.kind, x.delta, x.score]), Array(6).fill(['ranked', 1, 81]));
  const play = async (us, { gone = [], rk = true, cup = false } = {}) => { const m = `match-${++n}-000`, code = `RANKCODE${n}`; for (const u of us) await rec(u, m); for (const u of gone) await srv('public.record_partial_for($1::uuid, $2, 300, $3::jsonb)', [u, m + ':left', JSON.stringify(win)]); await board(m, rk ? code : null, cup ? { cup: 1 } : {}); if (rk) await rank(code, [...us, ...gone]); return m; };
  const f = await pl('中離'), g = await pl('回來打完'); await set(f, 80); await set(g, 80); await set(e, 80);
  await play([e], { gone: [f] }); assert.deepEqual([await score(e), await score(f)], [81, 80], '中途離開、棄權的那場不加');
  { const m = `match-${++n}-000`; await srv('public.record_partial_for($1::uuid, $2, 300, $3::jsonb)', [g, m + ':left', JSON.stringify(win)]); await rec(g, m); await board(m, `RANKCODE${n}`); await rank(`RANKCODE${n}`, [g]); assert.equal(await score(g), 81, '斷線又回來打完：照加'); }
  await play([e], { rk: false }); assert.equal(await score(e), 81, '自訂房間不加'); await play([e], { cup: true }); assert.equal(await score(e), 81, '盃賽不加');
  await play([a, e]); assert.equal(await score(a), 100); assert.equal((await q('select count(*)::int n from public.player_credit where user_id = $1', [a]))[0].n, 0, '滿分的人不寫任何東西');
  await set(e, 99); await play([e]); await play([e]); assert.equal(await score(e), 100, '最高 100');
  { await set(e, 60); const x = await host(); await assert.rejects(join(e, x.id), /60\/90/); for (let k = 0; k < 29; k++) { if (k % 9 === 0) await q("update public.match_records set created_at = created_at - interval '2 days'"); await play([e]); } await assert.rejects(join(e, x.id), /89\/90/); await play([e]); assert.equal(await score(e), 90); assert.equal((await join(e, x.id)).me.team, 0, '從 60 打 30 場就能報'); }

  // 球隊報名：名單有人不到標準就報不進去（第 7 個替補也一樣），講得出是誰；選人畫面看得到分數
  const M = []; for (let i = 0; i < 8; i++) M.push(await pl('隊員' + i));
  const tid = (await q("insert into public.teams(code, name, owner) values ('T00091', '信譽隊', $1) returning id", [M[0]]))[0].id;
  for (const [i, u] of M.entries()) await q('insert into public.team_members(user_id, team_id, role) values ($1, $2, $3)', [u, tid, i ? 'member' : 'owner']);
  await set(M[6], 89); await set(M[5], 90); cup = await host({ mode: 'team', roster: 8 });
  const tj = async (us) => { await wait(); return one(M[0], 'public.cup_team_join($1, $2::uuid[])', [cup.id, us]); };
  await assert.rejects(tj(M.slice(0, 7)), /member credit too low: 隊員6/); assert.equal((await one(M[0], 'public.cup_get($1)', [cup.id])).squads.length, 0, '整隊沒報成');
  await tj(M.slice(0, 6)); await assert.rejects(tj([...M.slice(0, 6), M[6]]), /隊員6/); await tj([...M.slice(0, 6), M[7]]);
  await set(M[1], 60); await tj([M[1], M[0], ...M.slice(2, 6)]);   // 已經在名單裡的人改順序不擋
  const pk = await one(M[0], 'public.cup_team_pick($1)', [cup.id]); assert.equal(pk.need, 90); assert.deepEqual(['隊員0', '隊員1', '隊員5', '隊員6'].map((x) => pk.members.find((y) => y.name === x).cr), [100, 60, 90, 89]);
  await set(M[0], 30); const other = await host({ mode: 'team', roster: 8, starts_at: inMin(600) }); await assert.rejects(one(M[0], 'public.cup_team_join($1, $2::uuid[])', [other.id, [M[0], M[2]]]), /credit too low: 30\/90/);
  await q('update public.cup_entries set checked_at = now() where cup_id = $1 and user_id <> $2', [cup.id, M[3]]); await finish(cup.id); assert.deepEqual([await score(M[3]), await score(M[2])], [90, 100], '球隊報名的人沒來也扣他自己');

  // 給網頁看的：自己看得到哪一場被扣，別人只看到分數
  assert.deepEqual(await one(b, 'public.cup_me()'), { tester: false, sched: true, late: true, size: true, gift: true, prize: false, need: 90, noshow: 10, credit: 80 }); assert.equal((await one(T, 'public.cup_me()')).credit, null);
  const mine = await one(b, 'public.credit_of()'); assert.deepEqual([mine.score, mine.need, mine.log.length, mine.log[0].d, mine.log[0].name], [80, 90, 1, -10, '盃']);
  assert.deepEqual(await one(a, 'public.credit_of($1)', ['剛好']), { score: 80, need: 90 }); await assert.rejects(one(a, 'public.credit_of($1)', ['沒這人']), /no user/); assert.equal((await one(e, 'public.credit_of()')).log.length, 0);
  // 玩家改不了、看不到別人的紀錄
  for (const t of ['player_credit', 'credit_log', 'credit_skip', 'credit_late']) { await assert.rejects(db.as(b, `select * from public.${t}`), /permission denied/); await assert.rejects(db.as(b, `delete from public.${t}`), /permission denied/); }
  for (const x of ['credit_add(uuid, text, text)', 'credit_noshow(bigint)', 'credit_ranked(text, uuid)', 'credit_score(uuid)', 'credit_rules()', 'credit_on_checkin()']) for (const r of ['anon', 'authenticated']) assert.equal((await q('select has_function_privilege($1, $2, $3) x', [r, 'public.' + x, 'execute']))[0].x, false, x);
  assert.equal((await q("select has_function_privilege('anon', 'public.credit_of(text)', 'execute') x"))[0].x, false);

  // 專扣第 7 場的那一段：檔案在交接資料夾（本機才有），名單對不上就不扣、跑兩次只扣一次
  const file = process.env.CUP7_SQL || path.join(__dirname, '../../../交接/貼到Supabase/091之後貼_扣第7場沒報到的人.sql');
  if (fs.existsSync(file)) { const one7 = fs.readFileSync(file, 'utf8'), z = await db.player('第七場沒來'), y = await db.player('第七場有來');
    await q("update public.cups set name = '別場' where id = 7"); await assert.rejects(db.exec(one7), /對不上/); await db.exec('rollback').catch(() => {});
    await q('alter table public.cups disable trigger credit_on_cup'); await q("update public.cups set name = '聖誕節歡樂盃', status = 'done' where id = 7"); await q('delete from public.cup_entries where cup_id = 7'); await q("delete from public.credit_log where ref = '7' and kind = 'noshow'"); await q('delete from public.credit_skip where cup_id = 7');
    await q('insert into public.cup_entries(cup_id, user_id, team, checked_at) values (7, $1, 0, null), (7, $2, 0, now()), (7, $3, 0, null)', [z, y, T]); await q('alter table public.cups enable trigger credit_on_cup');
    const run = async () => { const r = (await db.exec(one7)).filter((x) => x.fields.length); return [r[0].rows[0], r[1].rows[0]].map((x) => Object.values(x)); };
    assert.deepEqual(await run(), [[1], [2, 1, 1]]); assert.deepEqual(await run(), [[0], [2, 1, 1]], '跑第二次不再扣'); assert.deepEqual([await score(z), await score(y)], [60, 100]); }
  // 重貼不會重算、不會重複扣
  await db.exec(NEW); assert.deepEqual([await score(b), await score(M[3])], [80, 90]);
  console.log('PASS 信譽分數：沒報到扣 10、不到 90 不能報（個人／球隊／替補）、打完積分賽加、同一場只算一次、玩家改不了');
})().catch((e) => { console.error(e); process.exit(1); });

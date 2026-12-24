// 12-17 辦比賽（supabase/058）：管理員開盃賽、玩家加入 A/B/C… 隊／換隊／退出／報到、伺服器寫賽程表／記結果、冠軍隊拿稱號＋獎盃；玩家不能自己寫
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb({ upto: 80 });   // 這支會重貼 058～071 的舊檔；081（12-24 彈性安排）在 verify-cups-flex-db.cjs
  if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/059_cup_testers.sql'), 'utf8'));   // 12-19：makeDb 已跑到 063（只給測試帳號辦）→ 先換回 059 的辦比賽規則測一般玩家，最後 063 那段再換回來
  await db.exec('grant usage on schema public to service_role');
  const srv = async (sql, params) => { await db.exec('begin; set local role service_role;'); try { const r = await db.query(sql, params); await db.exec('commit'); return r.rows; } catch (e) { await db.exec('rollback'); throw e; } };
  const P = [];
  for (let i = 0; i < 14; i++) P.push(await db.player('球員' + i, { exp: 3000 }));
  const low = await db.player('新手', { exp: 0 });
  const inMin = (m) => new Date(Date.now() + m * 60e3).toISOString();
  const wait3 = () => db.query("update public.cup_moves set last_at = now() - interval '1 minute'");   // 測試裡不用真的等 3 秒
  const join = async (u, id, t) => { await wait3(); return db.as(u, 'select public.cup_join($1, $2) as v', [id, t]); };

  // 管理員開比賽：開賽前 40 分鐘，報到 30 分鐘前開放，最多 3 隊
  const id = Number((await srv('select public.cup_save($1::jsonb) as id', [JSON.stringify({ name: '試辦盃', starts_at: inMin(40), title: '試辦盃冠軍', min_lv: 5, max_teams: 3 })]))[0].id);
  assert.ok(id > 0, '開好比賽');
  await assert.rejects(db.as(P[0], 'select public.cup_save($1::jsonb)', ['{}']), /permission denied/, '玩家不能開比賽');
  await assert.rejects(srv('select public.cup_save($1::jsonb)', [JSON.stringify({ name: 'x', starts_at: inMin(-5), title: 'x' })]), /bad start/, '不能開過去的比賽');

  const list = async (u) => (await db.as(u, 'select public.cup_list() as l'))[0].l;
  const get = async (u, cid = id) => (await db.as(u, 'select public.cup_get($1) as v', [cid]))[0].v;
  let L = await list(P[0]);
  assert.equal(L.length, 1); assert.equal(L[0].name, '試辦盃'); assert.equal(L[0].me, null, '還沒報名');
  assert.equal(L[0].score_to, 25); assert.equal(L[0].best_of, 3); assert.equal(L[0].max_teams, 3); assert.equal(L[0].min_humans, 3);
  assert.equal(L[0].teams, undefined, '清單不帶名單（省流量）');

  // 加入隊伍：A 隊 6 人、B 隊 5 人、C 隊 2 人
  await assert.rejects(join(low, id, 0), /level too low/, 'Lv1 不能報 Lv5 的比賽');
  await assert.rejects(join(P[0], id, 3), /bad team/, '只有 A～C 隊');
  for (let i = 0; i < 6; i++) await join(P[i], id, 0);
  await join(P[0], id, 0);   // 重複加入同一隊不出錯
  await assert.rejects(join(P[6], id, 0), /team full/, '一隊最多 6 人');
  for (let i = 6; i < 11; i++) await join(P[i], id, 1);
  await join(P[11], id, 2); await join(P[12], id, 2);
  L = await list(P[0]); assert.equal(L[0].n, 13); assert.equal(L[0].nteams, 3); assert.deepEqual(L[0].me, { team: 0, checked: false }, '報名不等於報到');
  let V = await get(P[0]);
  assert.deepEqual(V.teams.map((t) => [t.t, t.names.length]), [[0, 6], [1, 5], [2, 2]], '每隊的人');
  assert.equal(V.teams[0].names[0].me, true); assert.equal(V.teams[0].names[0].name, '球員0');
  // 換隊：A 隊的球員5 換到 C 隊，A 隊空出位子
  await join(P[5], id, 2);
  V = await get(P[0]); assert.deepEqual(V.teams.map((t) => t.names.length), [5, 5, 3], '換隊');
  await join(P[5], id, 0);
  await wait3(); await db.as(P[12], 'select public.cup_leave($1)', [id]);
  assert.equal((await list(P[0]))[0].n, 12, '退出後少一人');
  await assert.rejects(db.as(P[0], 'select public.cup_checkin($1)', [id]), /checkin not open/, '報到時間還沒到');
  await assert.rejects(db.as(P[0], "insert into public.cup_entries(cup_id, user_id, team, checked_at) values ($1, $2, 0, now())", [id, P[13]]), /permission denied/, '玩家不能直接寫報名表');
  await assert.rejects(srv('select public.cup_save($1::jsonb)', [JSON.stringify({ id, name: '試辦盃', starts_at: inMin(40), max_teams: 2 })]), /teams in use/, 'C 隊有人就不能改成最多 2 隊');

  // 時間快轉到報到時間（開賽前 20 分鐘）
  await db.query("update public.cups set starts_at = now() + interval '20 minutes', signup_until = now() + interval '15 minutes' where id = $1", [id]);
  for (let i = 0; i < 11; i++) await db.as(P[i], 'select public.cup_checkin($1)', [id]);
  await assert.rejects(db.as(P[13], 'select public.cup_checkin($1)', [id]), /not joined/, '沒報名不能報到');
  await join(P[13], id, 2);
  assert.equal((await list(P[13]))[0].me.checked, true, '報到時間內加入直接算報到');
  await join(P[13], id, 1); assert.equal((await list(P[13]))[0].me.checked, true, '換隊保留報到');

  // 伺服器讀名單、寫賽程表
  const S = (await srv('select public.cup_server_list() as s'))[0].s;
  assert.equal(S.length, 1); assert.equal(S[0].entries, undefined, '清單不帶名單（省流量）');
  const E = (await srv('select public.cup_server_entries($1) as e', [id]))[0].e;
  assert.equal(E.length, 13); assert.equal(E.filter((e) => e.checked).length, 12); assert.equal(E.find((e) => e.u === P[13]).team, 1);
  // 版本號：沒變就不重傳
  const v0 = (await get(P[0])).ver;
  assert.deepEqual(Object.keys((await db.as(P[0], 'select public.cup_get($1, $2) as v', [id, v0]))[0].v).sort(), ['id', 'now', 'same', 'ver'], '版本一樣只回一行');
  await db.as(P[11], 'select public.cup_checkin($1)', [id]); await db.query('update public.cup_entries set checked_at = null where cup_id = $1 and user_id = $2', [id, P[11]]);
  assert.ok((await get(P[0])).ver > v0, '有人報到版本就變');
  await assert.rejects(db.as(P[0], 'select public.cup_server_list()'), /permission denied/, '玩家不能讀伺服器名單');
  const br = { size: 2, out: [2], rounds: [[{ a: 0, b: 1, st: 'wait' }]] };
  assert.equal((await srv('select public.cup_set_bracket($1, $2, $3::jsonb) as ok', [id, 'drawn', JSON.stringify(br)]))[0].ok, true);
  await assert.rejects(db.as(P[0], 'select public.cup_leave($1)', [id]), /cup locked/, '抽籤後不能退出');
  await assert.rejects(join(P[0], id, 1), /cup closed/, '抽籤後不能換隊');
  V = await get(P[0]); assert.equal(V.status, 'drawn'); assert.deepEqual(V.bracket.out, [2], '看得到賽程表');
  br.rounds[0][0].st = 'play';
  assert.equal((await srv('select public.cup_set_bracket($1, $2, $3::jsonb) as ok', [id, 'playing', JSON.stringify(br)]))[0].ok, true);
  assert.equal((await srv('select public.cup_set_bracket($1, $2, $3::jsonb) as ok', [id, 'drawn', JSON.stringify(br)]))[0].ok, false, '開打後不會退回抽籤');

  // 決賽打完：B 隊贏；A 隊的球員5 沒上場
  br.rounds[0][0] = { a: 0, b: 1, w: 1, st: 'done', sets: [1, 2] };
  const first = [...P.slice(6, 11), P[13]], second = P.slice(0, 5);
  assert.equal((await srv('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[]) as n', [id, JSON.stringify(br), first, second]))[0].n, 11);
  assert.equal((await srv('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[]) as n', [id, JSON.stringify(br), first, second]))[0].n, 0, '同一場只記一次');
  V = await get(P[0]); assert.equal(V.status, 'done'); assert.equal(V.bracket.rounds[0][0].w, 1);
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
  assert.deepEqual(await tro('球員11'), [], '棄權的隊沒有獎盃');

  // 取消
  const id2 = Number((await srv('select public.cup_save($1::jsonb) as id', [JSON.stringify({ name: '第二場', starts_at: inMin(90) })]))[0].id);
  await srv('select public.cup_cancel($1, $2)', [id2, '報到隊伍不夠']);
  const c2 = (await list(P[0])).find((c) => c.id === id2); assert.equal(c2.status, 'cancelled'); assert.equal(c2.why, '報到隊伍不夠');
  assert.equal(c2.title, '第二場冠軍', '沒填稱號就用「盃名＋冠軍」'); assert.equal(c2.max_teams, 8, '預設最多 8 隊');
  const adm = (await srv('select public.cup_admin_list() as l'))[0].l; assert.equal(adm.length, 2);

  // ---------- 玩家辦比賽：三位主辦、開辦費、報名費 ----------
  const coins = async (u) => (await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins;
  const H = [await db.player('主辦甲', { exp: 4500, coins: 2000 }), await db.player('主辦乙', { exp: 4500, coins: 500 }), await db.player('主辦丙', { exp: 4500, coins: 500 })];
  const mid = await db.player('九等', { exp: 4000, coins: 5000 });
  const Q = []; for (let i = 0; i < 8; i++) Q.push(await db.player('玩家' + i, { exp: 2000, coins: 300 }));
  const host = (u, over = {}) => db.as(u, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ name: '朋友盃', starts_at: inMin(60), fee: 200, max_teams: 2, min_humans: 2, co: ['主辦乙', '主辦丙'], ...over })]);
  await assert.rejects(host(mid, { co: ['主辦乙', '主辦丙'] }), /host level too low/, '9 等不能辦');
  await assert.rejects(host(H[0], { co: ['主辦乙', '九等'] }), /co-host level too low/, '一起主辦的也要 10 等');
  await assert.rejects(host(H[0], { co: ['主辦乙', '沒這人'] }), /co-host not found/);
  await assert.rejects(host(H[0], { co: ['主辦乙', '主辦乙'] }), /co-host not found/, '不能同一人兩次');
  await assert.rejects(host(H[0], { name: '幹你娘盃' }), /bad words/, '名字不能有髒話');
  await assert.rejects(host(H[0], { starts_at: inMin(5) }), /bad start/, '至少 15 分鐘後');
  let hv = (await host(H[0]))[0].v; const hid = hv.id;
  assert.equal(hv.status, 'draft'); assert.equal(hv.host, 'lead'); assert.equal(await coins(H[0]), 2000 - 334, '發起人付 334');
  assert.deepEqual(hv.hosts[0], { name: '主辦甲', ok: true, lead: true }, '發起人排第一'); assert.deepEqual(hv.hosts.slice(1).map((h) => h.name).sort(), ['主辦丙', '主辦乙'].sort()); assert.ok(hv.hosts.slice(1).every((h) => !h.ok));
  await assert.rejects(host(H[0]), /already hosting/, '同時只能辦一場');
  assert.ok(!(await list(Q[0])).some((c) => c.id === hid), '籌備中別人看不到');
  assert.equal((await list(H[1])).find((c) => c.id === hid).host, 'ask', '被邀請的人看得到');
  await assert.rejects(join(Q[0], hid, 0), /cup closed/, '籌備中不能報名');
  await db.as(H[1], 'select public.cup_host_answer($1, true)', [hid]);
  assert.equal(await coins(H[1]), 500 - 333); assert.equal((await get(H[0], hid)).status, 'draft', '還差一位');
  hv = (await db.as(H[2], 'select public.cup_host_answer($1, true) as v', [hid]))[0].v;
  assert.equal(hv.status, 'open', '三位都同意就公開'); assert.equal(hv.fee, 200);
  // 報名費
  await join(Q[0], hid, 0); assert.equal(await coins(Q[0]), 100, '加入付 200');
  await join(Q[0], hid, 1); assert.equal(await coins(Q[0]), 100, '換隊不用再付');
  await wait3(); await db.as(Q[0], 'select public.cup_leave($1)', [hid]); assert.equal(await coins(Q[0]), 300, '退出全退');
  await db.query('update public.player_progress set coins = 100 where user_id = $1', [Q[7]]);
  await assert.rejects(join(Q[7], hid, 0), /not enough coins/, '金幣不夠不能報');
  for (let i = 0; i < 6; i++) await join(Q[i], hid, i < 3 ? 0 : 1);
  // 主辦退出：整場取消、全部退
  await db.as(H[1], 'select public.cup_host_quit($1)', [hid]);
  assert.equal((await get(H[0], hid)).status, 'cancelled'); assert.equal((await get(H[0], hid)).why, '有主辦退出');
  assert.deepEqual([await coins(H[0]), await coins(H[1]), await coins(H[2]), await coins(Q[0])], [2000, 500, 500, 300], '開辦費、報名費全退');
  // 有人拒絕：取消、全退
  const h2 = (await host(H[0], { name: '第二次' }))[0].v.id;
  await db.as(H[2], 'select public.cup_host_answer($1, false)', [h2]);
  assert.equal((await get(H[0], h2)).why, '有主辦拒絕'); assert.equal(await coins(H[0]), 2000);
  // 辦成：抽籤時棄權隊有報到的退費、沒報到的不退；打完主辦平分（最多 3000）
  const h3 = (await host(H[0], { name: '第三次' }))[0].v.id;
  await db.as(H[1], 'select public.cup_host_answer($1, true)', [h3]); await db.as(H[2], 'select public.cup_host_answer($1, true)', [h3]);
  for (let i = 0; i < 7; i++) await join(Q[i], h3, i < 3 ? 0 : i < 6 ? 1 : 1);
  await db.query("update public.cups set starts_at = now() + interval '20 minutes', signup_until = now() + interval '15 minutes', max_teams = 3 where id = $1", [h3]);
  await db.query('update public.cup_entries set team = 2 where cup_id = $1 and user_id = $2', [h3, Q[6]]);
  for (let i = 0; i < 7; i++) if (i !== 5) await db.as(Q[i], 'select public.cup_checkin($1)', [h3]);
  // C 隊（只有玩家6，報到了）棄權 → 退 200；B 隊的玩家5 沒報到 → 不退
  await srv('select public.cup_set_bracket($1, $2, $3::jsonb)', [h3, 'drawn', JSON.stringify({ size: 2, out: [2], rounds: [[{ a: 0, b: 1, st: 'wait' }]] })]);
  assert.equal(await coins(Q[6]), 300, '棄權隊有報到的人退費'); assert.equal(await coins(Q[5]), 100, '沒報到的不退');
  const before = await Promise.all(H.map(coins));
  await srv('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[])', [h3, JSON.stringify({ size: 2, out: [2], rounds: [[{ a: 0, b: 1, w: 0, st: 'done' }]] }), Q.slice(0, 3), Q.slice(3, 5)]);
  const after = await Promise.all(H.map(coins));
  assert.deepEqual(after.map((v, i) => v - before[i]), [400, 400, 400], '報名費 6×200＝1200 三位主辦平分');
  assert.equal(await coins(Q[0]), 100, '冠軍沒拿到報名費（沒超過 3000）');
  { // 報名費超過 3000：超過的給冠軍隊
    await db.query('update public.player_progress set coins = 0 where user_id = any($1)', [H]);
    const h4 = (await host(H[0], { name: '大獎盃' }).catch(() => null));
    assert.equal(h4, null, '開辦費不夠');
    await db.query('update public.player_progress set coins = 1000 where user_id = any($1)', [H]);
    const id4 = (await host(H[0], { name: '大獎盃', fee: 500 }))[0].v.id;
    await db.as(H[1], 'select public.cup_host_answer($1, true)', [id4]); await db.as(H[2], 'select public.cup_host_answer($1, true)', [id4]);
    await db.query('update public.player_progress set coins = 1000 where user_id = any($1)', [Q]);
    for (let i = 0; i < 8; i++) await join(Q[i], id4, i < 4 ? 0 : 1);   // 8×500＝4000
    await db.query('update public.cups set status = $2 where id = $1', [id4, 'playing']);
    const hb = await Promise.all(H.map(coins)), qb = await coins(Q[0]);
    await srv('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[])', [id4, '{}', Q.slice(0, 4), Q.slice(4, 8)]);
    assert.deepEqual((await Promise.all(H.map(coins))).map((v, i) => v - hb[i]), [1000, 1000, 1000], '主辦最多合計 3000');
    assert.equal(await coins(Q[0]) - qb, 250, '超過的 1000 分給冠軍 4 人');
  }

  { // 防反覆報名：3 秒內不能再動、每場最多 12 次
    const id5 = Number((await srv('select public.cup_save($1::jsonb) as id', [JSON.stringify({ name: '洗版盃', starts_at: inMin(90) })]))[0].id);
    const u = Q[0];
    await db.query('update public.player_progress set coins = 1000 where user_id = $1', [u]);
    await db.as(u, 'select public.cup_join($1, 0)', [id5]);
    await assert.rejects(db.as(u, 'select public.cup_join($1, 1)', [id5]), /too fast/, '3 秒內不能換隊');
    for (let k = 1; k < 12; k++) { await wait3(); await db.as(u, k % 2 ? 'select public.cup_leave($1)' : 'select public.cup_join($1, 0)', [id5]); }
    await wait3(); await assert.rejects(db.as(u, 'select public.cup_join($1, 1)', [id5]), /too many changes/, '一場最多 12 次');
  }

  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/058_cups.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/059_cup_testers.sql'), 'utf8'));   // 059 也要能重貼
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/060_cup_edit.sql'), 'utf8'));
  assert.equal((await tro('球員13')).length, 1, '重跑 058 不會洗掉資料');
  { // 059 測試員：不限等級、不收錢、主辦可以只有自己、可以同時辦好幾場、6 分鐘後就能開賽、換隊不限次數
    const T = await db.player('測試員', { exp: 0, coins: 50 }), coins = async (u) => Number((await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins);
    const host = (u, p) => db.as(u, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    await assert.rejects(host(T, { name: '還不是', starts_at: inMin(60), co: ['', ''] }), /host level too low/, '不是測試員照規則');
    assert.equal((await db.as(T, 'select public.cup_me() as v'))[0].v.tester, false);
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T]);
    assert.equal((await db.as(T, 'select public.cup_me() as v'))[0].v.tester, true);
    const a = await host(T, { name: '測一', starts_at: inMin(7), fee: 300, co: ['', '測試員'] });
    assert.equal(a.status, 'open', '只有自己當主辦：直接公開'); assert.equal(a.hosts.length, 1); assert.equal(await coins(T), 50, '不收開辦費');
    const b = await host(T, { name: '測二', starts_at: inMin(30), co: [] });
    assert.equal(b.status, 'open', '可以同時辦第二場');
    const c3 = await host(T, { name: '測三', starts_at: inMin(30), co: ['主辦乙'] });
    assert.equal(c3.status, 'draft', '填了別人就要等他同意');
    await db.as(T, 'select public.cup_join($1, 0)', [a.id]);
    assert.equal(await coins(T), 50, '測試員報名不收錢');
    for (let k = 1; k <= 14; k++) await db.as(T, 'select public.cup_join($1, $2)', [a.id, k % 3]);   // 不隔 3 秒、超過 12 次都可以
    await db.as(T, 'select public.cup_leave($1)', [a.id]);
    assert.equal(await coins(T), 50);
    await assert.rejects(host(H[2], { name: '一般', starts_at: inMin(60), co: ['主辦甲'] }), /need two co-hosts/, '一般玩家還是要兩位');
  }

  { // 060 主辦修改設定
    const E = await db.player('改設定', { exp: 0, coins: 0 }); await db.query('insert into public.cup_testers(user_id) values ($1)', [E]);
    const host = (u, p) => db.as(u, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const edit = (u, id, p) => db.as(u, 'select public.cup_edit($1, $2::jsonb) as v', [id, JSON.stringify(p)]).then((r) => r[0].v);
    const c = await host(E, { name: '可改盃', starts_at: inMin(60), max_teams: 8, fee: 100, co: [] });
    let v = await edit(E, c.id, { max_teams: 2, name: '兩隊盃', score_to: 15, best_of: 1, min_humans: 1, fee: 0 });
    assert.deepEqual([v.max_teams, v.name, v.score_to, v.best_of, v.min_humans, v.fee, v.title], [2, '兩隊盃', 15, 1, 1, 0, '可改盃冠軍'], '只改給的欄位');
    v = await edit(E, c.id, { starts_at: inMin(120), title: '' });
    assert.equal(v.title, '兩隊盃冠軍'); assert.ok(Math.abs(Date.parse(v.signup_until) - (Date.parse(v.starts_at) - 5 * 60e3)) < 1000, '截止跟著開賽時間');
    await assert.rejects(edit(Q[1], c.id, { name: 'x' }), /not host/, '不是主辦不能改');
    await db.as(Q[1], 'select public.cup_join($1, 1)', [c.id]);
    await assert.rejects(edit(E, c.id, { max_teams: 2, fee: 50 }), /fee locked/, '有人報名就不能改報名費');
    await edit(E, c.id, { max_teams: 3 }); await db.query('update public.cup_entries set team = 2 where cup_id = $1', [c.id]);
    await assert.rejects(edit(E, c.id, { max_teams: 2 }), /teams in use/, '不能少於已經有人的隊');
    await assert.rejects(edit(E, c.id, { max_teams: 17 }), /bad teams/);
  }

  { // 061 測試員加假人：一律已報到、名單／隊伍數算進去、伺服器名單 u＝null；只有測試員能加；一隊真人＋假人最多 6
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/061_cup_fakes.sql'), 'utf8'));
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/061_cup_fakes.sql'), 'utf8'));   // 可以重貼
    const F = await db.player('假人主辦', { exp: 0, coins: 0 }); await db.query('insert into public.cup_testers(user_id) values ($1)', [F]);
    const c = (await db.as(F, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ name: '假人盃', starts_at: inMin(60), max_teams: 4, min_humans: 1, co: [] })]))[0].v;
    const fk = (u, t, n) => db.as(u, 'select public.cup_fake($1, $2, $3) as v', [c.id, t, n]).then((r) => r[0].v);
    await db.as(F, 'select public.cup_join($1, 0)', [c.id]);
    await db.as(Q[1], 'select public.cup_join($1, 1)', [c.id]);
    await assert.rejects(fk(Q[1], 1, 1), /not tester/, '一般玩家不能加假人');
    let v = await fk(F, 1, 5);
    const B = v.teams.find((x) => x.t === 1).names;
    assert.equal(B.length, 6); assert.equal(B[0].fake, undefined, '真人排前面'); assert.ok(B.slice(1).every((x) => x.fake && x.checked), '假人一律已報到');
    assert.equal(v.n, 7); assert.equal(v.nteams, 2);
    await assert.rejects(fk(F, 1, 1), /team full/, '一隊最多 6 個');
    await assert.rejects(fk(F, 4, 1), /bad team/);
    v = await fk(F, 2, 2); assert.equal(v.nteams, 3, '只有假人的隊也算一隊');
    const SE = (await srv('select public.cup_server_entries($1) as e', [c.id]))[0].e;
    assert.equal(SE.filter((e) => e.fake && e.u === null && e.checked).length, 7, '伺服器名單：假人 u＝null、已報到');
    assert.equal(SE.filter((e) => e.u).length, 2);
    v = await fk(F, 1, 0); assert.equal(v.teams.find((x) => x.t === 1).names.length, 1, '清掉假人只留真人');
    await assert.rejects(db.as(F, 'select * from public.cup_fakes'), /permission denied/, '假人表不能直接讀寫');
    await db.query("update public.cups set starts_at = now() + interval '4 minutes' where id = $1", [c.id]);
    await assert.rejects(fk(F, 3, 1), /checkin over/, '報到截止後不能改');
  }

  { // 063 目前只有測試帳號可以辦比賽＋卡住超過 6 小時的盃賽取消退費
    const G = await db.player('一般高手', { exp: 999999, coins: 5000 }), T2 = await db.player('測試員二', { exp: 0, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T2]);
    const host = (u, p) => db.as(u, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const old = (await host(T2, { name: '卡住盃', starts_at: inMin(60), max_teams: 2, min_humans: 1, fee: 100, co: [] }));
    await db.as(G, 'select public.cup_join($1, 0)', [old.id]);
    const c0 = Number((await db.query('select coins from public.player_progress where user_id = $1', [G])).rows[0].coins);
    await db.query("update public.cups set status = 'drawn', starts_at = now() - interval '7 hours' where id = $1", [old.id]);
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/063_cup_testers_only.sql'), 'utf8'));   // 可以重貼
    await assert.rejects(host(G, { name: '一般人辦', starts_at: inMin(60), co: ['主辦甲', '主辦乙'] }), /testers only/, '一般玩家不能辦');
    assert.equal((await host(T2, { name: '測試員辦', starts_at: inMin(30), co: [] })).status, 'open', '測試員照常');
    const st = (await db.query('select status, why from public.cups where id = $1', [old.id])).rows[0];
    assert.deepEqual([st.status, st.why], ['cancelled', '比賽中斷'], '卡住超過 6 小時：取消');
    assert.equal(Number((await db.query('select coins from public.player_progress where user_id = $1', [G])).rows[0].coins), c0 + 100, '報名費退回');
  }

  { // 064 名單帶角色外觀：點進一場每個真人有 look（帳號外觀），台北名單也有；假人沒有
    const T3 = await db.player('測試員三', { exp: 0, coins: 0 }), A1 = await db.player('外觀甲', { exp: 999999, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T3]);
    const code = (await db.query("select appearance from public.profiles where appearance is not null limit 1")).rows[0]?.appearance || null;
    await db.query('update public.profiles set appearance = $2 where id = $1', [A1, code]);
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/064_cup_looks.sql'), 'utf8'));   // 可以重貼
    const c = (await db.as(T3, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ name: '外觀盃', starts_at: inMin(60), max_teams: 2, min_humans: 1, fee: 0, co: [] })]))[0].v;
    await db.as(A1, 'select public.cup_join($1, 0)', [c.id]);
    await db.as(T3, 'select public.cup_fake($1, 1, 2)', [c.id]);
    const v = (await db.as(A1, 'select public.cup_get($1) as v', [c.id]))[0].v, me = v.teams.find((x) => x.t === 0).names[0];
    assert.ok('look' in me, '點進一場：真人有 look'); assert.equal(me.look, code);
    assert.ok(v.teams.find((x) => x.t === 1).names.every((n) => n.fake && !('look' in n)), '假人沒有 look');
    const SE = (await db.query('select public.cup_server_entries($1) as e', [c.id])).rows[0].e;
    assert.equal(SE.find((e) => e.u).look, code, '台北名單也有 look');
  }

  { // 065 主辦選獎盃種類（cup／ball）＋參加等級（5～100）；已經有人報名不能改等級，獎盃可以改；等級不夠報不了名
    const T4 = await db.player('測試員四', { exp: 0, coins: 0 }), low = await db.player('低等小明', { exp: 0, coins: 0 }), hi = await db.player('高等阿華', { exp: 999999, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T4]);
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/065_cup_trophy_level.sql'), 'utf8'));   // 可以重貼
    const host = (p) => db.as(T4, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const edit = (id, p) => db.as(T4, 'select public.cup_edit($1, $2::jsonb) as v', [id, JSON.stringify(p)]).then((r) => r[0].v);
    const d = await host({ name: '預設盃', starts_at: inMin(60), co: [] }); assert.deepEqual([d.trophy, d.min_lv], ['cup', 5], '沒選＝大獎盃、5 等');
    const c = await host({ name: '排球盃', starts_at: inMin(60), co: [], trophy: 'ball', min_lv: 20 }); assert.deepEqual([c.trophy, c.min_lv], ['ball', 20]);
    await assert.rejects(host({ name: '壞盃', starts_at: inMin(60), co: [], trophy: 'gold' }), /bad trophy/);
    await assert.rejects(host({ name: '壞盃', starts_at: inMin(60), co: [], min_lv: 3 }), /bad level/);
    const L = (await db.as(T4, 'select public.cup_list() as v'))[0].v, item = (L.list || L).find?.((x) => x.id === c.id) || JSON.stringify(L).includes('"trophy": "ball"') || JSON.stringify(L).includes('"trophy":"ball"');
    assert.ok(item, '清單有 trophy');
    await assert.rejects(db.as(low, 'select public.cup_join($1, 0)', [c.id]), /level too low/, '等級不夠報不了名');
    assert.equal((await edit(c.id, { min_lv: 10, trophy: 'cup' })).min_lv, 10, '還沒人報名可以改等級');
    await db.as(hi, 'select public.cup_join($1, 0)', [c.id]);
    await assert.rejects(edit(c.id, { min_lv: 30 }), /level locked/, '有人報名就不能改等級');
    assert.equal((await edit(c.id, { trophy: 'ball' })).trophy, 'ball', '獎盃有人報名也能改');
  }
  { // 066 測試帳號有人報名後也能改參加等級（一般主辦照 065 鎖住）
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/066_cup_tester_level.sql'), 'utf8'));   // 可以重貼
    const T6 = await db.player('測試員六', { exp: 0, coins: 0 }), hi6 = await db.player('高等阿六', { exp: 999999, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T6]);
    const edit = (id, p) => db.as(T6, 'select public.cup_edit($1, $2::jsonb) as v', [id, JSON.stringify(p)]).then((r) => r[0].v);
    const c = (await db.as(T6, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ name: '可改等級盃', starts_at: inMin(60), co: [], min_lv: 10 })]))[0].v;
    await db.as(hi6, 'select public.cup_join($1, 0)', [c.id]);
    assert.equal((await edit(c.id, { min_lv: 30 })).min_lv, 30, '測試帳號有人報名也能改等級');
    await assert.rejects(edit(c.id, { fee: 50 }), /fee locked/, '報名費照樣鎖');
    const sql = fs.readFileSync(path.join(__dirname, '../supabase/066_cup_tester_level.sql'), 'utf8');
    assert.ok(/not tester and exists \(select 1 from public\.cup_entries/.test(sql), '一般主辦還是鎖等級');
  }
  { // 067 參加等級 1～100（使用者想開 3 等）
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/067_cup_level_from_1.sql'), 'utf8'));   // 可以重貼
    const T7 = await db.player('測試員七', { exp: 0, coins: 0 }), lv3 = await db.player('三等小華', { exp: 0, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T7]);
    const host = (p) => db.as(T7, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const c = await host({ name: '三等盃', starts_at: inMin(60), co: [], min_lv: 3 }); assert.equal(c.min_lv, 3, '可以開 3 等');
    assert.equal((await host({ name: '預設盃七', starts_at: inMin(60), co: [] })).min_lv, 5, '沒選還是 5 等');
    await assert.rejects(host({ name: '壞盃', starts_at: inMin(60), co: [], min_lv: 0 }), /bad level/);
    assert.equal((await db.as(T7, 'select public.cup_edit($1, $2::jsonb) as v', [c.id, JSON.stringify({ min_lv: 1 })]))[0].v.min_lv, 1, '可以改成不限等級');
    await db.as(lv3, 'select public.cup_join($1, 0)', [c.id]);   // 0 經驗的新手也能報 1 等的比賽
  }
  { // 069 比賽說明（選填、200 字內、擋髒話；改設定沒送就不動）
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/069_cup_about.sql'), 'utf8'));   // 可以重貼
    const T8 = await db.player('測試員八', { exp: 0, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T8]);
    const host = (p) => db.as(T8, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const edit = (id, p) => db.as(T8, 'select public.cup_edit($1, $2::jsonb) as v', [id, JSON.stringify(p)]).then((r) => r[0].v);
    assert.equal((await host({ name: '沒說明盃', starts_at: inMin(60), co: [] })).about, '', '沒填＝空白');
    const c = await host({ name: '一週年盃', starts_at: inMin(60), co: [], about: '  慶祝球隊成立一週年  ' }); assert.equal(c.about, '慶祝球隊成立一週年', '前後空白去掉');
    assert.equal((await edit(c.id, { min_lv: 3 })).about, '慶祝球隊成立一週年', '改別的不動說明');
    assert.equal((await edit(c.id, { about: '新手友善' })).about, '新手友善', '可以改說明');
    await assert.rejects(host({ name: '長盃', starts_at: inMin(60), co: [], about: '字'.repeat(201) }), /bad about/, '超過 200 字');
    await assert.rejects(edit(c.id, { about: '幹你娘' }), /bad words/, '擋髒話');
  }

  { // 070 主辦工具：報到時間內踢掉沒報到的人（退報名費）、報到夠人的隊有兩隊就能現在開始；只有主辦或測試員；台北伺服器查 cup_can_run
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/070_cup_host_tools.sql'), 'utf8'));   // 可以重貼
    const T9 = await db.player('測試員九', { exp: 0, coins: 0 }), p1 = await db.player('早到', { exp: 3000 }), p2 = await db.player('遲到', { exp: 3000, coins: 100 });
    const p3 = await db.player('沒來', { exp: 3000 }), p4 = await db.player('補位', { exp: 3000 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [T9]);
    const c = (await db.as(T9, 'select public.cup_host($1::jsonb) as v', [JSON.stringify({ name: '踢人盃', starts_at: inMin(60), co: [], min_lv: 1, min_humans: 1 })]))[0].v;
    const run = (u, fn) => db.as(u, `select public.${fn}($1) as v`, [c.id]).then((r) => r[0].v);
    for (const [u, t] of [[p1, 0], [p2, 0], [p3, 1]]) await join(u, c.id, t);
    await db.query('update public.cup_entries set paid = 50 where cup_id = $1 and user_id = $2', [c.id, p2]);
    await assert.rejects(run(T9, 'cup_kick_unchecked'), /checkin not open/, '報到還沒開放不能踢');
    await assert.rejects(run(T9, 'cup_start_now'), /checkin not open/);
    await db.query("update public.cups set starts_at = now() + interval '20 minutes' where id = $1", [c.id]);
    await assert.rejects(run(p1, 'cup_kick_unchecked'), /not host/, '一般玩家不能踢人');
    await assert.rejects(run(p1, 'cup_start_now'), /not host/, '一般玩家不能提早開');
    await db.as(p1, 'select public.cup_checkin($1)', [c.id]);
    await assert.rejects(run(T9, 'cup_start_now'), /not enough teams/, '報到夠人的只有一隊：不能現在開始（開了會被取消）');
    let v = await run(T9, 'cup_kick_unchecked');
    assert.equal(v.n, 1, '沒報到的兩位被踢掉、報到的留下');
    assert.equal((await db.query('select coins from public.player_progress where user_id = $1', [p2])).rows[0].coins, 150, '踢掉的人退報名費');
    assert.equal((await db.query('select count(*)::int n from public.cup_entries where cup_id = $1 and user_id = $2', [c.id, p1])).rows[0].n, 1);
    await join(p4, c.id, 1); await db.as(p4, 'select public.cup_checkin($1)', [c.id]);
    v = await run(T9, 'cup_start_now');
    const st = (await db.query('select starts_at, signup_until, now() as t from public.cups where id = $1', [c.id])).rows[0];
    assert.ok(st.starts_at - st.t > 50e3 && st.starts_at - st.t < 70e3, '1 分鐘後開打');
    assert.ok(st.signup_until <= st.t, '報名馬上截止');
    await assert.rejects(run(T9, 'cup_start_now'), /checkin over/, '已經按過：報到截止了');
    await assert.rejects(run(T9, 'cup_kick_unchecked'), /checkin over/);
    assert.equal((await srv('select public.cup_can_run($1, $2) as v', [c.id, T9]))[0].v, true, '測試員可以按不等了');
    assert.equal((await srv('select public.cup_can_run($1, $2) as v', [c.id, p1]))[0].v, false, '選手不行');
    await assert.rejects(db.as(p1, 'select public.cup_can_run($1, $2)', [c.id, p1]), /permission denied/, '只有伺服器能查');
  }

  { // 071 球隊報名、每隊 6～8 人、遞補順序（12-22 使用者「用球隊名義報名、替補球員」「每隊可以報7-8個」「前面報的人沒報到就會再開賽前遞補上去後面的人」）
    for (let k = 0; k < 2; k++) await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/071_cup_squads.sql'), 'utf8'));   // 可以重貼
    const TT = await db.player('測試員十', { exp: 0, coins: 0 });
    await db.query('insert into public.cup_testers(user_id) values ($1)', [TT]);
    const host = (p) => db.as(TT, 'select public.cup_host($1::jsonb) as v', [JSON.stringify(p)]).then((r) => r[0].v);
    const coins = async (u) => Number((await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins);
    let tn = 0;
    const team = async (name, owner, members) => {   // 直接建一支球隊（隊長 owner＋隊員）
      const id = (await db.query('insert into public.teams(code, name, owner) values ($1, $2, $3) returning id', ['T' + String(++tn).padStart(5, '0'), name, owner])).rows[0].id;
      await db.query("insert into public.team_members(user_id, team_id, role) values ($1, $2, 'owner')", [owner, id]);
      for (const u of members) await db.query("insert into public.team_members(user_id, team_id, role) values ($1, $2, 'member')", [u, id]);
      return id;
    };
    const tj = async (u, cid, users) => { await wait3(); return (await db.as(u, 'select public.cup_team_join($1, $2::uuid[]) as v', [cid, users]))[0].v; };
    // 個人賽：沒送 roster＝8 人；第 9 個加不進去
    const solo = await host({ name: '八人盃', starts_at: inMin(60), co: [], min_lv: 1, min_humans: 1 });
    assert.deepEqual([solo.roster, solo.mode, solo.team_fee], [8, 'solo', 0], '預設：個人賽、一隊 8 人');
    const Q = []; for (let i = 0; i < 9; i++) Q.push(await db.player('八人' + i, { exp: 3000 }));
    for (let i = 0; i < 8; i++) await join(Q[i], solo.id, 0);
    await assert.rejects(join(Q[8], solo.id, 0), /team full/, '一隊最多 8 人');
    await assert.rejects(db.as(TT, 'select public.cup_edit($1, $2::jsonb)', [solo.id, JSON.stringify({ roster: 7 })]), /roster in use/, '已經有 8 人的隊：不能改成 7 人');
    await assert.rejects(db.as(TT, 'select public.cup_edit($1, $2::jsonb)', [solo.id, JSON.stringify({ mode: 'team' })]), /mode locked/, '有人報名就不能改成球隊賽');
    await join(Q[0], solo.id, 1); await join(Q[0], solo.id, 0);   // 換隊再換回來＝排到最後
    let names = (await get(Q[1], solo.id)).teams.find((t) => t.t === 0).names.map((x) => x.name);
    assert.equal(names[7], '八人0', '換回來的人排到最後（遞補順序）');
    await assert.rejects(host({ name: '壞盃', starts_at: inMin(60), co: [], roster: 9 }), /bad roster/);
    await assert.rejects(host({ name: '壞盃', starts_at: inMin(60), co: [], mode: 'club' }), /bad mode/);

    // 球隊賽：一隊 7 人、球隊報名費 300（隊長付）
    const cup = await host({ name: '球隊盃', starts_at: inMin(60), co: [], min_lv: 1, min_humans: 1, max_teams: 3, roster: 7, mode: 'team', team_fee: 300, fee: 99 });
    assert.deepEqual([cup.roster, cup.mode, cup.team_fee, cup.fee], [7, 'team', 300, 0], '球隊賽：個人報名費一律 0');
    const O1 = await db.player('隊長一', { exp: 3000, coins: 1000 }), O2 = await db.player('隊長二', { exp: 3000, coins: 1000 }), M1 = [], M2 = [];
    for (let i = 0; i < 8; i++) M1.push(await db.player('一隊員' + i, { exp: 3000 }));
    for (let i = 0; i < 6; i++) M2.push(await db.player('二隊員' + i, { exp: 3000 }));
    const t1 = await team('一號球隊', O1, M1), t2 = await team('二號球隊', O2, M2);
    await db.query("update public.team_members set role = 'vice' where user_id = $1", [M2[0]]);   // 副隊長也能報
    await assert.rejects(join(M1[0], cup.id, 0), /team cup/, '球隊賽不能個人加入');
    await assert.rejects(tj(M1[0], cup.id, [M1[0]]), /not team manager/, '一般隊員不能報');
    await assert.rejects(tj(O1, cup.id, M1), /bad roster/, '8 人超過這場的 7 人');
    await assert.rejects(tj(O1, cup.id, [M1[0], M2[1]]), /not team member/, '只能勾自己球隊的人');
    await assert.rejects(tj(O1, cup.id, [M1[0], M1[0]]), /bad roster/, '重複的人');
    let v = await tj(O1, cup.id, [O1, ...M1.slice(0, 6)]);
    assert.equal(await coins(O1), 700, '隊長付球隊報名費 300');
    assert.deepEqual(v.squads, [{ t: 0, name: '一號球隊' }], '拿到第一隊');
    assert.deepEqual(v.cap, { name: '一號球隊', slot: 0 }, '卡片：我的球隊報了第一隊');
    assert.deepEqual(v.teams[0].names.map((x) => x.name), ['隊長一', '一隊員0', '一隊員1', '一隊員2', '一隊員3', '一隊員4', '一隊員5'], '照勾的順序');
    await assert.rejects(tj(M2[0], cup.id, M2.slice(0, 6)), /not enough coins/, '副隊長錢不夠付球隊報名費');
    await db.query('update public.player_progress set coins = 300 where user_id = $1', [M2[0]]);
    v = await tj(M2[0], cup.id, M2.slice(0, 6));
    assert.equal(v.squads[1].name, '二號球隊'); assert.equal(await coins(M2[0]), 0, '副隊長付了 300');
    // 改名單：拿掉隊長、加一隊員6 排第二；已經報到的保留報到
    await db.query("update public.cups set starts_at = now() + interval '20 minutes', signup_until = now() + interval '15 minutes' where id = $1", [cup.id]);
    await db.as(M1[2], 'select public.cup_checkin($1)', [cup.id]);
    v = await tj(O1, cup.id, [M1[0], M1[6], M1[1], M1[2], M1[3], M1[4], M1[5]]);
    assert.deepEqual(v.teams[0].names.map((x) => x.name), ['一隊員0', '一隊員6', '一隊員1', '一隊員2', '一隊員3', '一隊員4', '一隊員5'], '換名單照新順序');
    assert.equal(v.teams[0].names.find((x) => x.name === '一隊員2').checked, true, '已經報到的保留');
    assert.equal(await coins(O1), 700, '改名單不用再付');
    assert.equal((await get(O1, cup.id)).nteams, 2, '兩支球隊');
    const pick = (await db.as(O1, 'select public.cup_team_pick($1) as v', [cup.id]))[0].v;
    assert.equal(pick.team, '一號球隊'); assert.equal(pick.slot, 0); assert.equal(pick.members.length, 9, '隊長＋8 位隊員');
    assert.equal(pick.members[0].name, '隊長一', '隊長排第一'); assert.equal(pick.members[0].pick, null, '隊長沒勾');
    assert.equal(pick.members.find((m) => m.name === '一隊員6').pick, 2, '一隊員6 勾在第 2 個');
    await assert.rejects(db.as(M1[0], 'select public.cup_team_pick($1)', [cup.id]), /not team manager/);
    const SE = (await srv('select public.cup_server_entries($1) as e', [cup.id]))[0].e;
    assert.ok(SE.filter((e) => e.team === 0).every((e) => e.sq === '一號球隊'), '台北名單帶隊名');
    assert.deepEqual(SE.filter((e) => e.team === 0).map((e) => e.name).slice(0, 2), ['一隊員0', '一隊員6'], '台北名單也照順序（遞補用）');
    // 球隊退出：退隊長的錢；再報拿回空出來的第二隊
    await db.query('update public.player_progress set coins = 1000 where user_id = $1', [M2[0]]);
    await db.query("update public.cup_squads set paid = 300 where cup_id = $1 and slot = 1", [cup.id]);
    v = (await db.as(O2, 'select public.cup_team_leave($1) as v', [cup.id]))[0].v;
    assert.deepEqual(v.squads.map((s) => s.t), [0], '二號球隊退出');
    assert.equal(await coins(M2[0]), 1300, '報名費退給付錢的副隊長');
    assert.equal(v.teams.some((t) => t.t === 1), false, '名單也刪掉');
    await db.query("update public.cups set team_fee = 0 where id = $1", [cup.id]);
    v = await tj(O2, cup.id, [O2, ...M2.slice(0, 3)]);
    assert.equal(v.squads[1].t, 1, '再報拿回第二隊');
    // 假球隊（測試員）：在空的隊伍加假人＝開一支假球隊；清掉就收掉
    v = (await db.as(TT, 'select public.cup_fake($1, 2, 7) as v', [cup.id]))[0].v;
    assert.deepEqual(v.squads.map((s) => s.name), ['一號球隊', '二號球隊', '假球隊C']);
    await assert.rejects(db.as(TT, 'select public.cup_fake($1, 2, 1)', [cup.id]), /team full/, '假人也照 7 人上限');
    v = (await db.as(TT, 'select public.cup_fake($1, 2, 0) as v', [cup.id]))[0].v;
    assert.equal(v.squads.length, 2, '假人清掉、假球隊收掉');
    // 取消：球隊報名費退給隊長
    await db.query("update public.cup_squads set paid = 300 where cup_id = $1 and slot = 0", [cup.id]);
    const before = await coins(O1);
    await srv('select public.cup_cancel($1, $2)', [cup.id, '測試']);
    assert.equal(await coins(O1), before + 300, '取消：隊長拿回球隊報名費');
    // 決賽打完：球隊報名費算進給主辦的錢
    const H = await db.player('有錢主辦', { exp: 999999, coins: 0 });
    const c2 = await host({ name: '分錢盃', starts_at: inMin(60), co: [], min_lv: 1, min_humans: 1, max_teams: 2, mode: 'team' });
    await db.query('update public.cup_hosts set user_id = $2 where cup_id = $1', [c2.id, H]);
    await db.query("insert into public.cup_squads(cup_id, slot, team_id, name, captain, paid) values ($1, 0, $2, '一號球隊', $3, 400)", [c2.id, t1, O1]);
    await db.query("update public.cups set status = 'playing' where id = $1", [c2.id]);
    await srv('select public.cup_finish($1, null, $2::uuid[], $3::uuid[])', [c2.id, [], []]);
    assert.equal(await coins(H), 400, '球隊報名費給主辦');
    assert.equal(Number((await db.query('select paid from public.cup_squads where cup_id = $1', [c2.id])).rows[0].paid), 0);
    assert.ok(t2);
  }

  console.log('PASS 辦比賽資料表：開賽、加入／換隊／一隊 6 人、報到時間、賽程表、結果只記一次、冠軍稱號＋獎盃、只有伺服器能寫、三位主辦、開辦費、報名費、退費、分錢');
})().catch((e) => { console.error(e); process.exit(1); });

// 12-31 盃賽獎品球衣（supabase/099；使用者「前4名有」）：前 4 名算得跟網頁一樣、只發給有報到的人、不重複發、只有主辦能改、打完不能改、可以重貼
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const SQL = (f) => fs.readFileSync(path.join(__dirname, '../supabase', f), 'utf8'); for (let i = 0; i < 2; i++) for (const f of ['100_cup_prize.sql', '101_cup_came.sql']) await db.exec(SQL(f));   // 100 包含 099 的全部；重貼不會壞；101＝進場打過的才發
  { const old = await makeDb({ upto: 98 }); for (const x of fs.readdirSync(path.join(__dirname, '../supabase')).filter((x) => /^\d+_.*\.sql$/.test(x) && parseInt(x, 10) >= 100).sort((x, y) => parseInt(x, 10) - parseInt(y, 10))) await old.exec(SQL(x));   /* 100 以後的全部照編號貼，以後加新檔不用改這裡 */ const f = async (d) => (await d.query("select proname, md5(regexp_replace(prosrc, '--[^\n]*', '', 'g')) h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1, 2")).rows; assert.deepEqual(await f(old), await f(db), '沒貼過 099 直接貼 100，結果一樣'); }
  const RU = await import('../js/cup-rules.js'), one = async (u, sql, p) => (await db.as(u, `select ${sql} as v`, p))[0].v, sort = (a) => [...a].sort((x, y) => x - y);
  const top4 = async (br) => sort((await db.query('select public.cup_top4($1::jsonb) as v', [JSON.stringify(br)])).rows[0].v);

  // 各種隊數、賽制隨機打完：有淘汰賽＝準決賽那幾隊；全部互打＝名次表前 4
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, play = (n, format, bo) => {
    const br = RU.drawBracket([...Array(n).keys()], [], rnd, { format, third: true, bo }), set = () => { const l = Math.floor(rnd() * 24); return rnd() < 0.5 ? [25, l] : [l, 25]; };
    for (let g = 0; !RU.isDone(br) && g < 99; g++) for (const { m } of RU.allMatches(br)) {
      if (m.st !== 'wait' || !(m.a >= 0) || !(m.b >= 0)) continue;
      if (rnd() < 0.1) Object.assign(m, { st: 'done', ff: 1, w: rnd() < 0.5 ? m.a : m.b });
      else { const log = [], s = [0, 0]; while (Math.max(...s) < (bo + 1) / 2) { const x = set(); log.push(x); s[x[0] > x[1] ? 0 : 1]++; } Object.assign(m, { st: 'done', log, w: s[0] > s[1] ? m.a : m.b }, bo > 1 ? { sets: s } : { sc: log[0] }); }
      RU.advance(br);
    }
    assert.ok(RU.isDone(br), `${n} 隊 ${format} 沒打完`); return br;
  };
  let N = 0;
  for (const n of [2, 3, 4, 5, 6, 8, 10, 16]) for (const f of ['ko', 'rr', 'gko']) for (const bo of [1, 3]) for (let k = 0; k < 3; k++) {
    if (f === 'rr' && n > 6) continue; const br = play(n, f, bo), R = br.rounds.length; if (!R && k === 2) br.wd = [br.groups[0][0]];
    const want = R ? [...new Set(br.rounds[Math.max(0, R - 2)].flatMap((m) => [m.a, m.b]).filter((t) => t >= 0 && t != null))] : RU.standings(br, 0).filter((x) => !x.out).slice(0, 4).map((x) => x.t), got = await top4(br);
    assert.deepEqual(got, sort(want), `${n} 隊 ${f} ${bo} 局`); if (!br.wd) assert.equal(got.length, Math.min(4, n)); for (const p of RU.podiumOf(br)) assert.ok(got.includes(p.t) || br.wd?.includes(p.t), '前三名一定在裡面'); N++;
  }
  console.log(`過：${N} 種賽程的前 4 名跟網頁算的一樣`);

  // 真的走一次：辦比賽 → 選獎品 → 打完自動發
  const T = await db.player('主辦人'); await db.query('insert into public.cup_testers(user_id) values ($1)', [T]); const P = []; for (let i = 0; i < 12; i++) P.push(await db.player('球員' + i, { exp: 3000, coins: 1000 }));
  assert.equal((await one(T, 'public.cup_me()')).gift, true); assert.equal((await one(T, 'public.cup_me()')).size, true, '097 的還在');
  const host = () => one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ co: [], min_lv: 1, name: '元旦盃', size: 4, roster: 5, min_humans: 1, fee: 0, starts_at: new Date(Date.now() + 86400e3).toISOString() })]), gift = (u, id, g) => one(u, 'public.cup_gift($1, $2)', [id, g]);
  let c = await host(); assert.equal(c.gift, null, '沒選就是不送'); await assert.rejects(gift(P[0], c.id, 'tee2027'), /not a host/); await assert.rejects(gift(T, c.id, 'gold'), /bad gift/);
  c = await gift(T, c.id, 'tee2027'); assert.equal(c.gift, 'tee2027'); c = await gift(T, c.id, ''); assert.equal(c.gift, null, '可以拿掉'); await gift(T, c.id, 'tee2027');
  for (let i = 0; i < 12; i++) await db.query('insert into public.cup_entries(cup_id, user_id, team, checked_at) values ($1, $2, $3, $4)', [c.id, P[i], i >> 1, i === 1 ? null : new Date().toISOString()]);   // 6 隊各 2 人；球員1 沒報到
  const br = play(6, 'ko', 1), win = await top4(br), done = (id) => db.query("update public.cups set status = 'playing' where id = $1", [id]).then(() => db.query('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[], $5::uuid[])', [id, JSON.stringify(br), [], [], []]));
  await done(c.id); const has = async (i) => (await one(P[i], 'public.my_looks()')).own.includes('tee2027');
  for (let i = 0; i < 12; i++) assert.equal(await has(i), win.includes(i >> 1) && i !== 1, `球員${i}（隊 ${i >> 1}）`);
  assert.equal((await db.query('select public.cup_give($1) as v', [c.id])).rows[0].v, 0, '再發一次不會重複'); await assert.rejects(gift(T, c.id, ''), /cup closed/);
  await assert.rejects(db.as(P[0], 'select * from public.cup_gifts'), /permission denied/); await assert.rejects(db.as(P[0], 'select public.cup_give($1)', [c.id]), /permission denied/);
  await db.query("insert into public.shop_owned(user_id, item, price) values ($1, 'band6', 200)", [P[win[0] * 2]]); assert.deepEqual((await one(P[win[0] * 2], 'public.my_looks()')).own, ['band6', 'tee2027'], '商店買的照樣在');
  const before = (await db.query('select count(*)::int as n from public.cup_gifts')).rows[0].n, d = await host(); await db.query('insert into public.cup_entries(cup_id, user_id, team, checked_at) values ($1, $2, 0, now())', [d.id, P[[0, 1, 2, 3, 4, 5].find((t) => t && !win.includes(t)) * 2]]); await done(d.id);
  assert.equal((await db.query('select count(*)::int as n from public.cup_gifts')).rows[0].n, before, '沒選獎品的盃賽不發');

  // 12-31 使用者「個人報名也可以好了」「16隊單淘汰」：4 對 4 個人賽、16 隊，照真的步驟走：自己點隊伍 → 換隊 → 報到 → 抽籤 → 打完 → 前 4 名都拿到、沒來的扣信譽
  { const { closeSignup } = await import('../server/shared/cup.mjs'), Q = []; for (let i = 0; i < 38; i++) Q.push(await db.player('個人' + i, { exp: 3000, coins: 500 }));
    const free = () => db.query("update public.cup_moves set last_at = now() - interval '1 minute'"), join = async (u, id, t) => { await free(); return one(u, 'public.cup_join(p_id => $1, p_team => $2)', [id, t]); };
    let x = await one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ co: [], min_lv: 1, name: '個人盃', mode: 'solo', format: 'ko', size: 4, roster: 5, min_humans: 2, max_teams: 16, fee: 0, score_to: 21, starts_at: new Date(Date.now() + 86400e3).toISOString() })]); assert.deepEqual([x.mode, x.size, x.roster, x.max_teams], ['solo', 4, 5, 16]); await gift(T, x.id, 'tee2027');
    for (let i = 0; i < 32; i++) await join(Q[i], x.id, i >> 1);   // 16 隊各 2 人
    for (let i = 32; i < 35; i++) await join(Q[i], x.id, 0); await assert.rejects(join(Q[35], x.id, 0), /team full/, '4 人＋1 替補滿了'); await assert.rejects(join(Q[35], x.id, 16), /bad team/);
    x = await join(Q[34], x.id, 1); assert.equal(x.me.team, 1, '換隊'); x = await join(Q[35], x.id, 0); assert.equal(x.me.team, 0, '空出來的位子補得進去');
    await db.query("update public.cups set starts_at = now() + interval '20 minutes', signup_until = now() + interval '15 minutes', checkin_min = 30 where id = $1", [x.id]);
    const no = new Set([3, 30]); for (let i = 0; i < 36; i++) if (!no.has(i)) await one(Q[i], 'public.cup_checkin($1)', [x.id]);   // 3 號（隊 1）、30 號（隊 15）沒來；隊 0 五個都來，第 5 個是替補
    x = await join(Q[36], x.id, 15); assert.equal(x.me.checked, true, '報到開始後才加入的直接算報到');
    const E = (await db.query('select public.cup_server_entries($1) as v', [x.id])).rows[0].v, c1 = closeSignup({ ...x }, rnd, E); assert.deepEqual([c1.ok.length, c1.out.length, c1.bracket.rounds.map((r) => r.length).join()], [16, 0, '8,4,2,1']);
    const b = c1.bracket; for (let g = 0; !RU.isDone(b) && g < 9; g++) { for (const { m } of RU.allMatches(b)) if (m.st === 'wait' && m.a >= 0 && m.b >= 0) Object.assign(m, { st: 'done', sets: [2, 0], log: [[21, 9], [21, 9]], w: [0, 1].includes(m.a) || [0, 1].includes(m.b) ? ([0, 1].includes(m.a) ? m.a : m.b) : m.a }); RU.advance(b); }
    const W = await top4(b); assert.equal(W.length, 4); assert.ok(W.includes(0), '有替補的隊要在前 4 名'); await db.query("update public.cups set status = 'playing' where id = $1", [x.id]); await db.query('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[], $5::uuid[])', [x.id, JSON.stringify(b), [], [], []]);
    let k = 0; for (const [i, e] of Q.slice(0, 37).entries()) { const team = i < 32 ? i >> 1 : i === 34 ? 1 : i === 36 ? 15 : 0, want = W.includes(team) && !no.has(i); assert.equal((await one(e, 'public.my_looks()')).own.includes('tee2027'), want, `個人${i} 隊${team}`); k += want; }
    assert.ok(k >= 8); for (const i of [0, 3, 30, 35]) assert.equal((await db.query('select public.credit_score($1) as v', [Q[i]])).rows[0].v, no.has(i) ? 90 : 100, '沒報到的扣 10'); console.log(`過：個人賽 16 隊，前 4 名隊裡有報到的 ${k} 人都拿到（替補也有）、沒來的扣信譽`); }

  // 12-31 獎金（supabase/100；使用者「5000 3000 2000 1000」「整隊平分」）：名次對、有報到的真人平分、零頭捨去、不重發、只有測試帳號能設
  { const prize = (u, id, g) => one(u, 'public.cup_prize($1, $2::int[])', [id, g]), PZ = [5000, 3000, 2000, 1000], coins = async (u) => (await db.query('select coins from public.player_progress where user_id = $1', [u])).rows[0].coins;
    const mk = async () => one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ co: [], min_lv: 1, name: '獎金盃', size: 4, roster: 6, min_humans: 1, fee: 0, starts_at: new Date(Date.now() + 86400e3).toISOString() })]);
    let y = await mk(); assert.equal(y.prize, null); for (const g of [[5000], [1, 2, 3], [-1, 0, 0, 0], [10001, 0, 0, 0], [1, null, 0, 0]]) await assert.rejects(prize(T, y.id, g), /bad prize/, JSON.stringify(g));
    await assert.rejects(prize(P[0], y.id, PZ), /testers only/); await db.query('insert into public.cup_hosts(cup_id, user_id, accepted_at, paid) values ($1, $2, now(), 0)', [y.id, P[0]]); await assert.rejects(prize(P[0], y.id, PZ), /testers only/, '一般的共同主辦也不能設');
    y = await prize(T, y.id, PZ); assert.deepEqual([y.prize, y.won], [PZ, null]); assert.equal((await prize(T, y.id, [0, 0, 0, 0])).prize, null, '都是 0＝沒有獎金'); await prize(T, y.id, null); y = await one(T, 'public.cup_edit($1, $2::jsonb)', [y.id, '{"name":"改名"}']); assert.equal(y.prize, null);
    const pl = (await Promise.all([db.query('select public.cup_places($1::jsonb) v', ['{}']), db.query('select public.cup_prize_pay($1) v', [y.id])])).map((r) => r.rows); assert.deepEqual([pl[0].length, pl[1][0].v], [0, 0], '沒打完不發');
    const places = async (b) => (await db.query('select team, lo, hi from public.cup_places($1::jsonb)', [JSON.stringify(b)])).rows, cut = (b) => { const x = structuredClone(b); delete x.third; return x; }; let K = 0;
    for (const n of [2, 3, 4, 5, 7, 8, 16]) for (const f of ['ko', 'rr', 'gko']) { if (f === 'rr' && n > 6) continue; for (const b0 of [play(n, f, 3), play(n, f, 1)]) for (const b of b0.rounds.length > 1 ? [b0, cut(b0)] : [b0]) {   // 跟網頁算的名次一樣；沒有季軍戰＝並列
      const R = await places(b), by = new Map(R.map((x) => [x.team, x])); assert.equal(by.size, R.length, '一隊只有一個名次'); for (const p of RU.podiumOf(b)) assert.equal(by.get(p.t)?.lo, p.p, `${n} 隊 ${f} 第 ${p.p} 名`);
      assert.deepEqual(sort(R.map((x) => x.team)), await top4(b), '拿獎金的隊＝拿球衣的隊'); const sum = R.reduce((v, x) => v + PZ.slice(x.lo - 1, x.hi).reduce((p, q) => p + q, 0) / (x.hi - x.lo + 1), 0); assert.equal(sum, PZ.slice(0, Math.min(4, n)).reduce((p, q) => p + q, 0), '發出去的加起來對'); K++; } }
    // 一整場：8 隊，隊 t 有 (t%3)+1 人報到，每隊再多一個沒報到的；另有假人
    const run = async (third) => { const c = await mk(); await gift(T, c.id, 'tee2027'); await prize(T, c.id, PZ); const U = [], b = third ? play(8, 'ko', 3) : cut(play(8, 'ko', 3)), pay = await places(b), want = new Map(), none = new Set(), base = (u) => (none.has(u) ? 0 : 7);
      for (let t = 0; t < 8; t++) for (let k = 0; k <= t % 3 + 1; k++) { const u = await db.player(`獎${third ? 1 : 0}${t}${k}`, { coins: 7 }), on = k <= t % 3; U.push(u); await db.query('insert into public.cup_entries(cup_id, user_id, team, checked_at) values ($1, $2, $3, $4)', [c.id, u, t, on ? new Date().toISOString() : null]); const p = pay.find((x) => x.team === t); if (k === 0) none.add(u), await db.query('delete from public.player_progress where user_id = $1', [u]); want.set(u, on && p ? Math.floor(PZ.slice(p.lo - 1, p.hi).reduce((x, y) => x + y, 0) / (p.hi - p.lo + 1) / (t % 3 + 1)) : 0); }
      await db.query("insert into public.cup_fakes(cup_id, team, name) values ($1, $2, '假人')", [c.id, pay[0].team]);
      await db.query("update public.cups set status = 'playing' where id = $1", [c.id]); await db.query('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[], $5::uuid[])', [c.id, JSON.stringify(b), [], [], []]);
      for (const u of U) { assert.equal(await coins(u), base(u) + want.get(u), '沒有存檔那一列的人也領得到'); assert.equal((await one(u, 'public.my_looks()')).own.includes('tee2027'), want.get(u) > 0, '有獎金的都有球衣'); assert.equal((await one(u, 'public.cup_get($1)', [c.id])).won, want.get(u) || null, '自己看得到分到多少'); }
      assert.equal((await db.query('select public.cup_prize_pay($1) v', [c.id])).rows[0].v, 0); await db.query("update public.cups set status = 'playing' where id = $1", [c.id]); await db.query("update public.cups set status = 'done' where id = $1", [c.id]); for (const u of U) assert.equal(await coins(u), base(u) + want.get(u), '再打完一次也不重發');
      await assert.rejects(prize(T, c.id, [0, 0, 0, 0]), /cup closed/); return [...want.values()].filter(Boolean).length; };
    const w1 = await run(true), w2 = await run(false);
    const z = await mk(); await prize(T, z.id, PZ); await db.query('insert into public.cup_entries(cup_id, user_id, team, checked_at) values ($1, $2, 0, now())', [z.id, P[11]]); const had = await coins(P[11]); await one(T, 'public.cup_stop($1, $2)', [z.id, '']); assert.equal(await coins(P[11]), had, '取消不發');
    await assert.rejects(db.as(P[0], 'select * from public.cup_prizes'), /permission denied/); await assert.rejects(db.as(P[0], 'select public.cup_prize_pay($1)', [z.id]), /permission denied/);
    assert.ok(z.id <= 9, '上面都是 9 號以前：照舊有報到就發'); await db.exec('alter table public.cups alter column id restart with 10');
    // 2027-01-01 使用者「真的進場打過的人才發」（supabase/101）：10 號起只看賽程表的 came；每隊四個人：0 號報到沒進場、1 號沒報到、2 和 3 號報到
    for (const third of [true, false]) { const c = await mk(), G = [6000, 4000, 3000, 2000], b = third ? play(8, 'ko', 3) : cut(play(8, 'ko', 3)), pay = await places(b), ghost = pay.find((x) => x.lo === 2).team, W = []; assert.ok(c.id >= 10); await gift(T, c.id, 'tee2027'); await prize(T, c.id, G); b.came = {};
      for (let t = 0; t < 8; t++) { if (t !== ghost) b.came[t] = t % 2 ? [3] : [3, 2]; for (const k of [3, 1, 0, 2]) { const u = await db.player(`場${third ? 1 : 0}${t}${k}`, { coins: 7 }); await db.query('insert into public.cup_entries(cup_id, user_id, team, checked_at, created_at) values ($1, $2, $3, $4, $5)', [c.id, u, t, k === 1 ? null : new Date().toISOString(), new Date(Date.now() - 9e5 + k * 1000).toISOString()]);   // 存進去的順序跟報名順序不同：第幾個人要照報名順序算
        const p = pay.find((x) => x.team === t), L = b.came[t] || []; W.push([u, p && L.includes(k) ? Math.floor(G.slice(p.lo - 1, p.hi).reduce((x, y) => x + y, 0) / (p.hi - p.lo + 1) / L.length) : 0]); } }
      await db.query("update public.cups set status = 'playing' where id = $1", [c.id]); await db.query('select public.cup_finish($1, $2::jsonb, $3::uuid[], $4::uuid[], $5::uuid[])', [c.id, JSON.stringify(b), [], [], []]);
      for (const [u, n] of W) { assert.equal(await coins(u), 7 + n, '只有進場打過的人平分'); assert.equal((await one(u, 'public.my_looks()')).own.includes('tee2027'), n > 0, '球衣跟獎金同一份名單'); }
      assert.equal(pay.filter((x) => x.team === ghost).length, 1); assert.ok(W.some(([, n]) => n > 0)); assert.equal((await db.query('select count(*)::int n from public.cup_prizes where cup_id = $1 and place = 2', [c.id])).rows[0].n, 0, '整隊沒進場：那一份不發'); assert.deepEqual((await db.query('select public.cup_prize_pay($1) a, public.cup_give($1) b', [c.id])).rows[0], { a: 0, b: 0 }, '不重發'); }
    for (const old of [c.id]) { assert.deepEqual((await db.query('select public.cup_prize_pay($1) a, public.cup_give($1) b', [old])).rows[0], { a: 0, b: 0 }, '9 號以前打完的：貼了 101 再跑也不會改'); } await assert.rejects(db.as(P[0], 'select * from public.cup_came($1)', [c.id]), /permission denied/);
    console.log('過：10 號起只有進場打過的人拿得到獎金和球衣，整隊沒進場不發，9 號以前照舊');
    console.log(`過：獎金 ${K} 種賽程的名次對；整場有季軍戰 ${w1} 人、沒季軍戰 ${w2} 人分到，不重發`); }
  console.log('PASS cup-gift-db');
})().catch((e) => { console.error(e); process.exit(1); });

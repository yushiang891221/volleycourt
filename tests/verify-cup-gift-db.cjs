// 12-31 盃賽獎品球衣（supabase/099；使用者「前4名有」）：前 4 名算得跟網頁一樣、只發給有報到的人、不重複發、只有主辦能改、打完不能改、可以重貼
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/099_cup_gift.sql'), 'utf8'));   // 重貼一次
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
  console.log('PASS cup-gift-db');
})().catch((e) => { console.error(e); process.exit(1); });

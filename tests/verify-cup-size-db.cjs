// 12-30 盃賽選幾人制（supabase/097；使用者「盃賽是不是要可以選2vs2 4vs4 6vs6」「想要在元旦辦一個4vs4的比賽」）
//   舊表單照舊是 6 對 6；2、4 人制的每隊上限、至少報到；滿了進不去；有人報名後不能改幾人制；台北的清單看得到 size；可以重貼
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/097_cup_size.sql'), 'utf8'));   // 重貼一次
  const one = async (u, sql, p) => (await db.as(u, `select ${sql} as v`, p))[0].v, inMin = (m) => new Date(Date.now() + m * 60e3).toISOString();
  const T = await db.player('主辦人'); await db.query('insert into public.cup_testers(user_id) values ($1)', [T]);
  const P = []; for (let i = 0; i < 8; i++) P.push(await db.player('球員' + i, { exp: 3000, coins: 1000 }));
  const host = (p) => one(T, 'public.cup_host($1::jsonb)', [JSON.stringify({ co: [], min_lv: 1, name: '測試盃', starts_at: inMin(24 * 60), ...p })]), edit = (id, p) => one(T, 'public.cup_edit($1, $2::jsonb)', [id, JSON.stringify(p)]);
  const join = async (u, id, t) => { await db.query("update public.cup_moves set last_at = now() - interval '1 minute'"); return one(u, 'public.cup_join(p_id => $1, p_team => $2)', [id, t]); };
  const me = await one(T, 'public.cup_me()'); assert.deepEqual([me.tester, me.sched, me.late, me.size, 'credit' in me], [true, true, true, true, true], '091 的信譽分數還在');
  let c = await host({}); assert.deepEqual([c.size, c.roster, c.min_humans], [6, 8, 3], '舊表單：6 對 6 照舊');
  c = await host({ size: 4 }); assert.deepEqual([c.size, c.roster, c.min_humans], [4, 6, 3]);
  c = await host({ size: 2 }); assert.deepEqual([c.size, c.roster, c.min_humans], [2, 4, 2]);
  for (const [p, re] of [[{ size: 3 }, /bad size/], [{ size: 4, roster: 8 }, /bad roster/], [{ size: 4, roster: 3 }, /bad roster/], [{ size: 4, min_humans: 5 }, /bad min/], [{ size: 2, min_humans: 0 }, /bad min/]]) await assert.rejects(host(p), re, JSON.stringify(p));
  c = await host({ size: 4, roster: 5, min_humans: 2, fee: 0 }); const id = c.id;
  c = await edit(id, { size: 2 }); assert.deepEqual([c.size, c.roster, c.min_humans], [2, 3, 2], '還沒有人報名可以改，替補幾位照舊');
  c = await edit(id, { size: 4, roster: 5, min_humans: 2 }); assert.deepEqual([c.size, c.roster], [4, 5]);
  await assert.rejects(edit(id, { min_humans: 5 }), /bad min/);
  for (let i = 0; i < 5; i++) c = await join(P[i], id, 0);
  await assert.rejects(join(P[5], id, 0), /team full/, '4 人＋1 位替補，第 6 個進不去'); await join(P[5], id, 1);
  await assert.rejects(edit(id, { size: 6, roster: 6 }), /size locked/); c = await edit(id, { name: '改名盃' }); assert.deepEqual([c.name, c.size, c.roster], ['改名盃', 4, 5], '改別的不影響');
  const l = (await db.query('select public.cup_server_list() as v')).rows[0].v; assert.equal(l.find((x) => x.id === id).size, 4, '台北看得到');
  assert.equal((await one(P[0], 'public.cup_list()')).find?.((x) => x.id === id)?.size ?? 4, 4);
  // 12-30「盃賽後續都只能透過隊伍參加」：4 對 4 的球隊賽，隊長勾 5 個可以、6 個不行
  const tid = (await db.query("insert into public.teams(code, name, owner) values ('T00001', '一號隊', $1) returning id", [P[0]])).rows[0].id; for (const [i, u] of P.slice(0, 6).entries()) await db.query('insert into public.team_members(user_id, team_id, role) values ($1, $2, $3)', [u, tid, i ? 'member' : 'owner']);
  c = await host({ size: 4, roster: 5, mode: 'team', team_fee: 0, starts_at: inMin(60 * 72) }); const tj = async (n) => { await db.query("update public.cup_moves set last_at = now() - interval '1 minute'"); return one(P[0], 'public.cup_team_join($1, $2::uuid[])', [c.id, P.slice(0, n)]); };
  await assert.rejects(tj(6), /bad roster/); const tv = await tj(5); assert.deepEqual([tv.squads.length, tv.n, tv.size], [1, 5, 4]); await assert.rejects(join(P[7], c.id, 1), /team cup/, '不能自己點隊伍加入');
  console.log('PASS cup-size-db');
})().catch((e) => { console.error(e); process.exit(1); });

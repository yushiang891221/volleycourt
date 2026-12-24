// 球隊系統 T1（supabase/019_team_guild.sql）：在測試資料庫（PGlite）裡真的執行全部 SQL，再用不同玩家的身分把每個功能走一遍
const assert = require('node:assert');
const { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb();
  if (!db) { console.log('略過：沒有安裝測試資料庫（cd server && npm install）'); return; }
  const ok = (m) => console.log('PASS ' + m);
  const call = (uid, fn, args = []) => db.as(uid, `select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as r`, args).then((r) => r[0].r);
  const fails = async (uid, fn, args, msg) => { await assert.rejects(call(uid, fn, args), (e) => (e.message.includes(msg) ? true : assert.fail(`${fn} 應該因為「${msg}」失敗，結果是：${e.message}`))); };
  const coins = async (uid) => (await db.query('select coins from public.player_progress where user_id = $1', [uid])).rows[0].coins;
  const LV10 = 4500;

  // ---------- 建隊 ----------
  const cap = await db.player('隊長阿翔', { exp: LV10, coins: 1500 });
  const low = await db.player('新手', { exp: 500, coins: 5000 });   // Lv2：不能加入也不能建隊
  const mid = await db.player('四等', { exp: 1500, coins: 5000 });   // Lv4：可以加入、不能建隊
  const poor = await db.player('沒錢', { exp: LV10, coins: 999 });
  await fails(low, 'create_team', ['低等隊'], 'level');
  await fails(mid, 'create_team', ['四等隊'], 'level');
  await fails(poor, 'create_team', ['窮隊'], 'coins');
  assert.equal(await coins(poor), 999, '沒建成不能扣錢');
  await fails(cap, 'create_team', ['幹你'], 'bad name');
  await fails(cap, 'create_team', ['A'], 'bad name');
  for (const n of ['台北⚽', '😱😱', '❤️隊', '★星星隊']) await fails(cap, 'create_team', [n], 'emoji name');   // 12-24 名字不能有表情符號（supabase/079）
  const t = await call(cap, 'create_team', ['台北排球']);
  assert.equal(t.name, '台北排球'); assert.equal(await coins(cap), 500, '建隊扣 1000 金幣');
  await fails(cap, 'create_team', ['第二隊'], 'already in team');
  const rich = await db.player('有錢人', { exp: LV10, coins: 5000 });
  await fails(rich, 'create_team', ['台北排球'], 'name taken');
  ok('建隊：Lv5＋1000 金幣、扣錢跟建隊一起成功、隊名檢查（字數、不雅字、重複）');

  // ---------- 加入、人數上限、職位 ----------
  let my = await call(cap, 'my_team');
  assert.equal(my.myRole, 'owner'); assert.equal(my.level, 1); assert.equal(my.cap, 10); assert.equal(my.next, 3000); assert.equal(my.members.length, 1);
  const players = [];
  for (let i = 0; i < 9; i++) players.push(await db.player('隊員' + i, { exp: LV10 }));
  for (const p of players) await call(p, 'join_team', [my.code.toLowerCase()]);
  my = await call(cap, 'my_team'); assert.equal(my.members.length, 10);
  const extra = await db.player('第十一人', { exp: LV10 });
  await fails(extra, 'join_team', [my.code], 'full');
  await fails(low, 'join_team', [my.code], 'level');
  await fails(extra, 'join_team', ['ZZZZZZ'], 'no team');
  ok('加入：邀請碼（大小寫都可以）、Lv1 球隊最多 10 人、等級不夠不能加入');

  const [p0, p1, p2, p3] = players;
  await call(cap, 'set_member_role', [p0, 'vice']); await call(cap, 'set_member_role', [p1, 'vice']);
  await fails(cap, 'set_member_role', [p2, 'vice'], 'too many vice');
  await fails(p0, 'set_member_role', [p2, 'vice'], 'not owner');
  await fails(p0, 'kick_member', [p1], 'no permission');   // 副隊長不能踢副隊長
  await fails(p2, 'kick_member', [p3], 'no permission');   // 隊員不能踢人
  await fails(p0, 'kick_member', [cap], 'no permission');
  await call(p0, 'kick_member', [p3]);                      // 副隊長可以踢隊員
  my = await call(cap, 'my_team'); assert.equal(my.members.length, 9);
  assert.deepEqual(my.members.slice(0, 3).map((m) => m.role), ['owner', 'vice', 'vice'], '成員照職位排');
  const hist = await call(p3, 'my_team_history'); assert.equal(hist.length, 1); assert.equal(hist[0].team, '台北排球'); assert.equal(hist[0].how, 'kick');
  await fails(p3, 'join_team', [my.code], 'cooldown');      // 被踢 24 小時內不能再加入
  ok('職位：副隊長最多 2 個、只有隊長能升降；踢人權限（副隊長只能踢隊員）；被踢會留紀錄、24 小時冷卻');

  // ---------- 申請、審核 ----------
  const a1 = await db.player('申請者', { exp: LV10 });
  const list = await call(a1, 'team_list', ['台北']);
  assert.equal(list.length, 1); assert.equal(list[0].members, 9); assert.equal(list[0].cap, 10); assert(!('code' in list[0]), '列表不能看到邀請碼');
  await call(a1, 'apply_team', [t.id]);
  assert.equal((await call(a1, 'team_list', ['']))[0].applied, true);
  await fails(p2, 'team_applications', [], 'not manager');
  const apps = await call(p0, 'team_applications'); assert.equal(apps.length, 1); assert.equal(apps[0].nickname, '申請者');
  await call(p0, 'decide_application', [a1, true]);
  my = await call(cap, 'my_team'); assert.equal(my.members.length, 10); assert.equal(my.applications, 0);
  const a2 = await db.player('又一個', { exp: LV10 });
  await fails(a2, 'apply_team', [t.id], 'full');
  await call(cap, 'set_team_open', [false]);
  const a3 = await db.player('關門', { exp: LV10 });
  await fails(a3, 'apply_team', [t.id], 'closed');
  await call(cap, 'set_team_open', [true]);
  ok('申請：球隊列表（不露邀請碼）、申請→副隊長同意就加入、滿了不能申請、關閉申請');

  // ---------- 公佈欄 ----------
  await fails(p2, 'post_notice', ['隊員不能發', false], 'not manager');
  await fails(cap, 'post_notice', ['', false], 'bad notice');
  await fails(cap, 'post_notice', ['x'.repeat(201), false], 'bad notice');
  await fails(cap, 'post_notice', ['去死啦', false], 'bad notice');
  for (let i = 0; i < 12; i++) await call(i % 2 ? cap : p0, 'post_notice', ['公告 ' + i, false]);
  await call(cap, 'post_notice', ['置頂：週六練球', true]);
  my = await call(cap, 'my_team');
  assert.equal(my.board.length, 10, '最多留 10 則'); assert.equal(my.board[0].body, '置頂：週六練球'); assert.equal(my.board[0].pinned, true);
  await call(cap, 'post_notice', ['新的置頂', true]);
  my = await call(cap, 'my_team'); assert.equal(my.board.filter((b) => b.pinned).length, 1, '置頂只能 1 則');
  await call(p0, 'delete_notice', [my.board[1].id]);
  assert.equal((await call(cap, 'my_team')).board.length, 9);
  ok('公佈欄：只有隊長／副隊長能發、1～200 字、擋不雅字、最多 10 則、置頂只有 1 則、可以刪');

  // ---------- 捐金幣、比賽經驗、升級 ----------
  await fails(p2, 'donate_coins', [100], 'coins');
  await db.query('update public.player_progress set coins = 4000 where user_id = $1', [p2]);
  const d = await call(p2, 'donate_coins', [2900]);
  assert.equal(d.coins, 1100); assert.equal(d.funds, 2900);
  const rec = (uid, id, xp) => db.query("insert into public.match_records(user_id, match_id, payload, exp_gain, coin_gain) values ($1, $2, '{}', $3, 0)", [uid, id, xp]);
  await rec(p2, 'match-0001', 200); await rec(p2, 'match-0002', 200);   // 第二場只算 100（每天上限 300）
  await rec(extra, 'match-0003', 999);                                    // 沒有球隊：不影響
  my = await call(cap, 'my_team');
  assert.equal(my.exp, 2900 + 300); assert.equal(my.level, 2); assert.equal(my.cap, 15); assert.equal(my.next, 8000); assert.equal(my.funds, 2900);
  assert.equal(my.members.find((m) => m.id === p2).contrib, 3200);
  assert(my.log.some((l) => l.kind === 'levelup' && l.data.level === 2), '升級記在動態');
  await db.query("update public.team_members set day = public.team_today() - 1 where user_id = $1", [p2]);
  await rec(p2, 'match-0004', 50);
  assert.equal((await call(cap, 'my_team')).exp, 3250, '隔天上限重算');
  ok('經驗：捐金幣 1:1 變資金＋經驗、隊員比賽經驗自動算進球隊（每人每天 300）、升到 Lv2 人數上限變 15');

  // ---------- 轉讓、離開、解散、紀念 ----------
  await fails(p0, 'transfer_owner', [p2], 'not owner');
  await call(cap, 'transfer_owner', [p2]);
  my = await call(p2, 'my_team'); assert.equal(my.myRole, 'owner'); assert.equal(my.owner, p2);
  assert.equal(my.members.find((m) => m.id === cap).role, 'vice', '舊隊長變副隊長');
  await call(p2, 'leave_team');   // 隊長離開：交給最早加入的副隊長
  my = await call(cap, 'my_team'); assert.equal(my.myRole, 'owner', '副隊長裡最早加入的接隊長');
  await fails(p2, 'create_team', ['新隊'], 'cooldown');
  await fails(cap, 'set_team_name', ['台北排球🏐'], 'emoji name');
  await db.query("alter table public.teams disable trigger vb_teams_emoji_guard"); await db.query("update public.teams set name = '舊隊⚽' where id = $1", [t.id]); await db.query("alter table public.teams enable trigger vb_teams_emoji_guard");
  await db.query("update public.teams set name = name, exp = exp where id = $1", [t.id]);   // 以前取的名字：不改、不擋別的功能
  await call(cap, 'set_team_name', ['台北排球隊']);
  await fails(p0, 'set_team_name', ['亂改'], 'not owner');
  await fails(p0, 'disband_team', [], 'not owner');
  const before = (await call(cap, 'my_team')).members.map((m) => m.id);
  await call(cap, 'disband_team');
  for (const id of before) { const h = await call(id, 'my_team_history'); assert.equal(h[0].team, '台北排球隊'); assert.equal(h[0].how, 'disband'); assert.equal(await call(id, 'my_team'), null); }
  assert.equal((await db.query('select count(*)::int n from public.team_board')).rows[0].n, 0, '解散後公佈欄一起刪');
  await db.query("update public.player_progress set coins = 1000 where user_id = $1", [p0]);
  await call(p0, 'create_team', ['新的開始']);   // 解散不算冷卻
  ok('轉讓隊長、隊長離開自動交給副隊長、改隊名、解散（每個人都留紀念、解散不算冷卻）');

  // ---------- T3 球隊球衣、選穿、紀念 ----------
  {
    const J = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../js/jersey.js')).href);
    const o = await db.player('球衣隊長', { exp: LV10, coins: 1000 }), v = await db.player('球衣副隊', { exp: LV10 }), m = await db.player('球衣隊員', { exp: LV10 });
    const tj = await call(o, 'create_team', ['球衣測試隊']);
    for (const u of [v, m]) await call(u, 'join_team', [tj.code]);
    await call(o, 'set_member_role', [v, 'vice']);
    const c1 = J.encodeJersey(J.applyPreset({ style: 4, front: '球衣隊', back: 'ONE' }, 1)), c2 = J.encodeJersey(J.applyPreset({ style: 11, cut: 3 }, 2));
    await fails(m, 'set_team_jerseys', [[c1]], 'not manager');
    await fails(o, 'set_team_jerseys', [[c1, c2]], 'too many jerseys');   // Lv1 只能 1 件
    await fails(o, 'set_team_jerseys', [[J.encodeJersey({ front: '' }).replace('~~', '~幹你~')]], 'bad jersey');
    await call(v, 'set_team_jerseys', [[c1]]);                             // 副隊長可以設計
    assert.deepEqual((await call(m, 'my_team')).jerseys, [c1]);
    await fails(m, 'set_team_wear', [1], 'bad wear');
    await call(m, 'set_team_wear', [0]); assert.equal(await call(m, 'my_team_wear'), 0);
    await db.query('update public.teams set exp = 3000 where id = $1', [tj.id]);   // 升到 Lv2：可以 2 件
    await call(o, 'set_team_jerseys', [[c2, c1]]);
    await call(o, 'set_team_jerseys', [[c2]]);                            // 刪掉第 2 件：穿第 1 件（index 0）的人不受影響
    assert.equal(await call(m, 'my_team_wear'), 0);
    await call(m, 'set_team_wear', [-1]); assert.equal(await call(m, 'my_team_wear'), -1);
    await call(m, 'leave_team');
    const h = (await call(m, 'my_team_history'))[0];
    assert.equal(h.team, '球衣測試隊'); assert.deepEqual(h.jerseys, [c2], '退隊時存一份當時的球衣');
    await call(o, 'set_team_jerseys', [[c1]]);
    assert.deepEqual((await call(m, 'my_team_history'))[0].jerseys, [c2], '球隊之後改球衣，紀念不會跟著變');
    assert.equal(await call(m, 'my_team_wear'), -1, '沒有球隊＝沒穿球隊球衣');
    ok('T3 球衣：件數＝球隊等級、隊長／副隊長才能設計、格式與不雅字檢查、選穿、退隊留下當時的紀念球衣');
  }

  // ---------- T4 聊天室 ----------
  {
    const o = await db.player('聊天隊長', { exp: LV10, coins: 1000 }), m = await db.player('聊天隊員', { exp: LV10 }), x = await db.player('外人', { exp: LV10 });
    const tc = await call(o, 'create_team', ['聊天測試隊']); await call(m, 'join_team', [tc.code]);
    await fails(x, 'send_team_chat', ['我不是隊員'], 'not in team');
    await fails(x, 'team_chat_since', [0], 'not in team');
    await fails(o, 'send_team_chat', [''], 'bad chat'); await fails(o, 'send_team_chat', ['x'.repeat(201)], 'bad chat'); await fails(o, 'send_team_chat', ['靠北喔'], 'bad chat');
    const id1 = await call(o, 'send_team_chat', ['大家好']);
    await fails(o, 'send_team_chat', ['連發'], 'too fast');
    await call(m, 'send_team_chat', ['隊長好！']);
    let msgs = await call(m, 'team_chat_since', [0]);
    assert.deepEqual(msgs.map((c) => c.body), ['大家好', '隊長好！']); assert.equal(msgs[0].name, '聊天隊長'); assert.equal(msgs[1].mine, true); assert.equal(msgs[0].mine, false);
    assert.deepEqual((await call(o, 'team_chat_since', [id1])).map((c) => c.body), ['隊長好！'], '只抓比上次新的');
    await db.query("update public.team_chat set created_at = now() - interval '5 seconds'");
    for (let i = 0; i < 105; i++) await db.query("insert into public.team_chat(team_id, author, body) values ($1, $2, $3)", [tc.id, m, 'm' + i]);
    await db.query("update public.team_chat set created_at = now() - interval '5 seconds'");
    await call(o, 'send_team_chat', ['最新的']);
    msgs = await call(o, 'team_chat_since', [0]);
    assert.equal(msgs.length, 100, '每隊只留最近 100 則'); assert.equal(msgs[99].body, '最新的');
    await assert.rejects(db.as(x, 'select * from public.team_chat'), /permission denied/);
    ok('T4 聊天：只有隊員能看能說、1～200 字、擋不雅字、1 秒內不能連發、只抓新的、每隊留 100 則');
  }

  // ---------- T5 球隊商店 ----------
  {
    const J = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../js/jersey.js')).href);
    const o = await db.player('商店隊長', { exp: LV10, coins: 30000 }), v = await db.player('商店副隊', { exp: LV10 });
    const ts = await call(o, 'create_team', ['商店測試隊']); await call(v, 'join_team', [ts.code]); await call(o, 'set_member_role', [v, 'vice']);
    await fails(o, 'team_buy', ['gold', null], 'shop locked');                  // Lv1 還不能買
    await call(o, 'donate_coins', [20000]);                                       // 經驗 20000 → Lv4、資金 20000
    let t = await call(o, 'my_team'); assert.equal(t.level, 4); assert.equal(t.cap, 25); assert.equal(t.jerseyCap, 4);
    await fails(v, 'team_buy', ['gold', null], 'not owner');
    await fails(o, 'team_buy', ['帽子', null], 'bad item'); await fails(o, 'team_buy', ['badge', '💩'], 'bad item');
    await call(o, 'team_buy', ['jersey_slot', null]); await call(o, 'team_buy', ['cap5', null]); await call(o, 'team_buy', ['badge', '🔥']); await call(o, 'team_buy', ['gold', null]);
    t = await call(o, 'my_team');
    assert.equal(t.funds, 20000 - 2000 - 3000 - 1000 - 5000); assert.equal(t.cap, 30); assert.equal(t.jerseyCap, 5); assert.equal(t.badge, '🔥'); assert.equal(t.gold_name, true);
    await fails(o, 'team_buy', ['gold', null], 'max owned'); await fails(o, 'team_buy', ['badge', '🔥'], 'max owned');
    for (const [item, arg] of [['cap5', null], ['jersey_slot', null], ['jersey_slot', null], ['badge', '⚡'], ['badge', '🦅']]) await call(o, 'team_buy', [item, arg]);   // 9000 花光
    await fails(o, 'team_buy', ['cap5', null], 'max owned'); await fails(o, 'team_buy', ['jersey_slot', null], 'max owned');
    await fails(o, 'team_buy', ['badge', '🐯'], 'funds');
    t = await call(o, 'my_team'); assert.equal(t.funds, 0); assert.equal(t.cap, 35); assert.equal(t.jerseyCap, 7); assert.deepEqual(t.badges, ['🔥', '⚡', '🦅']);
    const listed = (await call(v, 'team_list', ['商店']))[0]; assert.equal(listed.badge, '🦅'); assert.equal(listed.gold, true); assert.equal(listed.cap, 35);
    const c = J.encodeJersey({ front: '' }); await call(v, 'set_team_jerseys', [Array(7).fill(c)]);   // 等級 4＋買的 3＝7 件
    await fails(v, 'set_team_jerseys', [Array(8).fill(c)], 'too many jerseys');
    await fails(v, 'set_team_badge', ['⭐'], 'bad item'); await call(v, 'set_team_badge', ['🔥']); assert.equal((await call(o, 'my_team')).badge, '🔥'); await call(v, 'set_team_badge', [null]); assert.equal((await call(o, 'my_team')).badge, null);
    assert((await call(o, 'my_team')).log.some((l) => l.kind === 'buy'));
    ok('T5 商店：Lv2 開放、只有隊長能買、扣球隊資金、球衣格／人數／徽章／金色隊名都生效、買到上限、徽章只能用買過的');
    // 12-24 使用者「可以讓大家自己畫或是自己設計」→「只要拼的」：隊徽（supabase/080）
    const code = (g, n = 0) => `c1.shield.half.teal.navy.cream.${g}.own.none.${n}`;
    await fails(v, 'set_team_crest', [`c1.<svg>.half.teal.navy.cream.ball.own.none.0`], 'bad crest'); await fails(v, 'set_team_crest', [null], 'bad crest'); await fails(v, 'set_team_crest', ['🔥'], 'bad crest');
    assert.equal((await call(v, 'set_team_crest', [code('eagle')])).price, 0, '買過舊徽章的球隊第一次免費（資金 0 也可以）');
    t = await call(o, 'my_team'); assert.equal(t.badge, code('eagle')); assert.deepEqual(t.badges, ['🔥', '⚡', '🦅', code('eagle')], '舊徽章還在');
    assert.equal((await call(v, 'team_list', ['商店']))[0].badge, code('eagle'), '找球隊列表看得到');
    await fails(o, 'set_team_crest', [code('eagle')], 'same crest'); await fails(o, 'set_team_crest', [code('wolf', 1)], 'funds');
    await db.query('update public.teams set funds = 1500 where id = $1', [ts.id]);
    assert.deepEqual(await call(o, 'set_team_crest', [code('wolf', 1)]), { funds: 500, price: 1000 });
    t = await call(o, 'my_team'); assert.equal(t.funds, 500); assert.deepEqual(t.badges, ['🔥', '⚡', '🦅', code('wolf', 1)], '只留最新的一個設計');
    await call(v, 'set_team_badge', ['⚡']); await call(v, 'set_team_badge', [code('wolf', 1)]); assert.equal((await call(o, 'my_team')).funds, 500, '換來換去不用錢');
    await fails(o, 'team_buy', ['badge', code('ball')], 'bad item');
    const m = await db.player('商店隊員', { exp: LV10 }); await call(m, 'join_team', [ts.code]); await fails(m, 'set_team_crest', [code('ball')], 'not manager');
    const n = await db.player('新隊隊長', { exp: LV10, coins: 9000 }); await call(n, 'create_team', ['新隊徽隊']); await fails(n, 'set_team_crest', [code('ball')], 'shop locked');
    await call(n, 'donate_coins', [4000]); assert.equal((await call(n, 'set_team_crest', [code('ball')])).price, 1000, '沒買過舊徽章的照收');
    ok('T5 隊徽：隊長、副隊長能設計，2 級開放，一次 1000，買過舊徽章的第一次免費，沒改不扣錢，亂寫的代碼擋掉');
  }

  // ---------- T6 球隊戰 ----------
  {
    const mk = async (name, exp) => { const o = await db.player(name + '隊長', { exp: LV10, coins: 1000 }); const t = await call(o, 'create_team', [name]); await db.query('update public.teams set exp = $2 where id = $1', [t.id, exp]); return { o, t }; };
    const A = await mk('戰隊甲', 8000), B = await mk('戰隊乙', 9000), C = await mk('戰隊丙', 25000), D = await mk('戰隊丁', 3000);
    const am = await db.player('甲隊員', { exp: LV10 }); await call(am, 'join_team', [A.t.code]);
    await fails(D.o, 'war_join_queue', [], 'war locked');                                     // Lv2 還不能打
    await fails(am, 'war_join_queue', [], 'not manager');
    await call(C.o, 'war_join_queue'); await call(A.o, 'war_join_queue');
    let sa = await call(A.o, 'war_status'); assert.equal(sa.queued, true); assert.equal(sa.war, null, 'Lv3 和 Lv5 差 2：剛排隊時不配');
    await call(B.o, 'war_join_queue');
    const sb = await call(B.o, 'war_status');                                                  // 乙（Lv3）跟先排的甲（Lv3）配到
    assert.equal(sb.war.opponent, '戰隊甲'); assert.equal(sb.war.side, 'b'); assert.equal(sb.war.host, false); assert.match(sb.war.room, /^TW[0-9A-F]{10}$/);
    sa = await call(am, 'war_status'); assert.equal(sa.war.opponent, '戰隊乙'); assert.equal(sa.war.host, true); assert.equal(sa.war.room, sb.war.room, '一般隊員也看得到房間代碼');
    assert.equal(sa.queued, false);
    await fails(A.o, 'war_join_queue', [], 'in war');
    await fails(am, 'war_report', [true], 'not manager');
    let r = await call(A.o, 'war_report', [true]); assert.equal(r.status, 'reported');
    r = await call(B.o, 'war_report', [false]); assert.equal(r.status, 'done');                // 兩隊說法一致：甲贏
    let rec = (await call(A.o, 'war_status')).record; assert.deepEqual(rec, { wins: 1, losses: 0, points: 1025 });
    assert.deepEqual((await call(B.o, 'war_status')).record, { wins: 0, losses: 1, points: 990 });
    assert.equal((await call(A.o, 'my_team')).exp, 8000 + 500); assert.equal((await call(B.o, 'my_team')).exp, 9000 + 100);
    assert.equal((await call(A.o, 'war_status')).recent[0].won, true);
    // 丙（Lv5）等了 3 分鐘：可以跟 Lv3 配
    await db.query("update public.team_war_queue set created_at = now() - interval '3 minutes' where team_id = $1", [C.t.id]);
    await call(B.o, 'war_join_queue'); await db.query("update public.team_war_queue set created_at = now() - interval '3 minutes' where team_id = $1", [B.t.id]);
    assert.equal((await call(B.o, 'war_status')).war.opponent, '戰隊丙');
    await call(B.o, 'war_report', [true]); r = await call(C.o, 'war_report', [true]);       // 兩隊都說自己贏
    assert.equal(r.status, 'disputed'); assert.equal((await call(C.o, 'war_status')).record.points, 1000, '有爭議不給獎勵');
    // 只有一隊回報、30 分鐘後照那隊結算
    await call(A.o, 'war_join_queue'); await call(B.o, 'war_join_queue');
    const w3 = (await call(A.o, 'war_status')).war; assert.equal(w3.opponent, '戰隊乙');
    await call(B.o, 'war_report', [true]);
    await db.query("update public.team_wars set first_report_at = now() - interval '31 minutes' where id = $1", [w3.id]);
    const sa3 = await call(A.o, 'war_status'); assert.equal(sa3.war, null); assert.deepEqual(sa3.record, { wins: 1, losses: 1, points: 1015 });
    await call(A.o, 'war_join_queue'); await call(A.o, 'war_leave_queue'); assert.equal((await call(A.o, 'war_status')).queued, false);
    await assert.rejects(db.as(A.o, 'select * from public.team_wars'), /permission denied/);
    ok('T6 球隊戰：Lv3 開放、隊長／副隊長排隊、等級相近才配（等越久越寬）、同一個房間代碼、兩隊回報一致才結算、爭議不給獎勵、30 分鐘只有一隊回報照它結算');
  }

  // ---------- 權限：表格不能直接改、沒登入不能用 ----------
  await assert.rejects(db.as(p0, "update public.teams set funds = 999999"), /permission denied/);
  await assert.rejects(db.as(p0, "insert into public.team_board(team_id, body) select id, 'x' from public.teams limit 1"), /permission denied/);
  await assert.rejects(db.as(p0, 'select * from public.team_history'), /permission denied/);
  await assert.rejects(db.as(p0, "select public.team_add_exp(id, 99999) from public.teams limit 1"), /permission denied/);
  await assert.rejects(call(null, 'my_team'), /not signed in/);
  ok('權限：表格不能直接改、內部小工具不能從外面呼叫、沒登入不能用');

  // ---------- 每個資料庫錯誤都有中文訊息 ----------
  const { teamError } = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../js/auth.js')).href);
  const sql019 = ['019_team_guild.sql', '020_team_jerseys.sql', '021_team_chat.sql', '022_team_shop.sql', '023_team_war.sql'].map((f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../supabase/' + f), 'utf8')).join(String.fromCharCode(10));
  const codes = [...new Set([...sql019.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]))];
  for (const c of codes) assert(!teamError({ message: c }).startsWith('球隊操作失敗'), `資料庫錯誤「${c}」沒有中文訊息`);
  assert.equal(teamError({ code: 'PGRST202', message: '' }).includes('019'), true);
  ok(`資料庫的 ${codes.length} 種錯誤都有中文訊息`);

  // ---------- 網頁的等級表＝資料庫的等級規則 ----------
  const TP = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../js/team-panel.js')).href);
  for (const L of TP.TEAM_LEVELS) {
    const r = (await db.query('select public.team_level($1) lv, public.team_cap($1) cap, public.team_level($2) below', [L.exp, Math.max(0, L.exp - 1)])).rows[0];
    assert.equal(r.lv, L.lv); assert.equal(r.cap, L.cap); if (L.exp > 0) assert.equal(r.below, L.lv - 1);
  }
  assert.equal(TP.TEAM_CREATE_COST, 1000); assert.equal(TP.TEAM_LEVEL_REQ, 3); assert.equal(TP.TEAM_CREATE_LV, 5);
  for (const k of ['create', 'join', 'leave', 'kick', 'vice', 'member', 'owner', 'rename', 'levelup', 'donate', 'jersey', 'buy', 'warmatch', 'warwin', 'warloss']) assert(!TP.logText({ kind: k, actor: 'A', target: 'B', data: { level: 2, amount: 5, name: 'X' } }).includes(k), k);
  ok('球隊主頁的等級表、人數上限、建隊條件跟資料庫一樣；每種動態都有中文');

  // ---------- 舊球隊（004 建的）升級後隊長補上職位 ----------
  const old = await db.player('老隊長', { exp: LV10 });
  const ot = (await db.query("insert into public.teams(code, name, owner) values ('OLD123', '老球隊', $1) returning id", [old])).rows[0].id;
  await db.query("insert into public.team_members(user_id, team_id) values ($1, $2)", [old, ot]);
  await db.exec(require('node:fs').readFileSync(require('node:path').join(__dirname, '../supabase/019_team_guild.sql'), 'utf8'));   // 可重複執行
  assert.equal((await call(old, 'my_team')).myRole, 'owner');
  ok('019 可以重複執行；舊球隊的隊長自動變成隊長職位');
})().catch((e) => { console.error(e); process.exit(1); });

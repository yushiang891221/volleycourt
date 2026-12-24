// 髒話過濾（js/profanity.js）：聊天打星號、暱稱擋下、正常詞不誤殺；Supabase 暱稱檢查（supabase/046）跟網頁同一套結果
// 執行：node tests/verify-profanity.cjs（有 server/node_modules 的 PGlite 才會測 SQL，沒有就略過那段）
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

// 要被打星號的（左＝輸入、右＝應該顯示）
const MASK = [
  ['幹你娘', '***'], ['幹', '*'], ['幹！', '*！'], ['幹幹幹幹', '****'], ['幹 你 娘', '* * *'], ['幹1你2娘', '*****'], ['幹.你.娘', '*****'],
  ['干你娘', '***'], ['操你妈', '***'], ['草泥馬', '***'], ['幹恁娘', '***'], ['幹你老師', '****'], ['淦', '*'],
  ['靠北喔', '**喔'], ['靠杯', '**'], ['哭夭', '**'], ['靠么', '**'], ['衝三小', '衝**'], ['啥小啦', '**啦'],
  ['你是白痴嗎', '你是**嗎'], ['白癡', '**'], ['北七', '**'], ['北7', '**'], ['智障', '**'], ['腦殘', '**'], ['去死', '**'], ['雞掰', '**'], ['機掰人', '**人'],
  ['你很機八', '你很**'], ['傻逼', '**'], ['傻B', '**'], ['王八蛋', '**蛋'], ['他媽的', '***'],
  ['ㄍㄢˋ', '**ˋ'], ['ㄍㄋㄋ', '***'], ['ㄎㄅ', '**'],
  ['fuck', '****'], ['FUCK', '****'], ['ｆｕｃｋ', '****'], ['Ｆｕｃｋ you', '**** you'], ['fuuuuck', '*******'], ['f u c k', '* * * *'], ['f.u.c.k', '*******'],
  ['f*ck', '****'], ['fvck', '****'], ['sh1t', '****'], ['sh!t', '****'], ['a$$hole', '*******'], ['wtf', '***'], ['bitch', '*****'], ['motherfucker', 'mother****er'],
  ['nigger', '******'], ['NIGGA', '*****'], ['n1gger', '******'], ['n!gger', '******'], ['nigg3r', '******'], ['niggr', '*****'], ['ni99er', '******'], ['nigguh', '******'],
  ['n i g g e r', '* * * * * *'], ['n.i.g.g.e.r', '***********'], ['ｎｉｇｇｅｒ', '******'], ['niiigggerrr', '***********'], ['you nigga', 'you *****'],
  ['ass', '***'], ['你是sb', '你是**'], ['SB', '**'],
  ['9487', '****'], ['你9487', '你****'],
  ['我說幹部幹你娘', '我說幹部***'], ['幹幹部', '*幹部']
];
// 正常字：不能變
const OK = [
  '幹部', '幹部開會', '你在幹嘛', '幹麼啦', '幹什麼', '你想幹啥', '能幹', '樹幹', '骨幹', '幹線道路', '幹得好', '把他幹掉', '幹細胞', '幹勁十足', '他很能幹',
  '死角', '那是死球', '去死角那邊', '三小時', '三小姐', '娘家', '體操你看', '做體操', '操場', '操作', '回去你的位置', '狗屎運', '低能見度',
  '擊敗對手', '機車', '很屌', '好屌你看', '靠近', '可靠', '雞腿', '巴士',
  'class', 'nice assist', 'pass', 'his hit', 'push it', 'bass', 'cockpit', 'document', 'Niger', 'Nigeria', 'Nigerian', 'niger river', 'night', 'Niigata', 'gg 9', '99分', 'hello', 'Scunthorpe'.replace('cunt', 'xxxx'),
  '19487', '94870', '2026', '87分', 'gg', 'ok', '好球！', '😀👍', '', '   '
];
// 暱稱
const BAD_NAME = ['幹你娘', '幹 你 娘', '小幹', '白痴王', 'Ｆ.U.C.K', 'fuck123', 'f u c k', '靠北哥', '王八蛋', 'ㄍㄋㄋ', '9487', '機掰', '雞巴人', 'SB', '屌你老母', 'nigger', 'N1GGA', 'n.i.g.g.a', 'ni99er'];
const GOOD_NAME = ['小明', '幹部', '能幹哥', '排球少年', 'Ace王', '球場殺手', 'gg', '老司機', '死忠球迷', '幹嘛啦', 'Bass手', '阿操場', 'Niger', 'Nigeria'];
// 12-24 使用者選「要擋」：拿身心障礙罵人的詞，只管名字（暱稱、隊名、房名、盃賽名稱），聊天照舊
const SLUR_NAME = ['殘障', '殘障隊', '殘 障', '殘.障', '殘-_-障', '殘1障', 'ａ殘Ａ障', '残障', '残废', '殘廢', '腦殘哥', '脑残', '脑瘫', '智障', '弱智隊', '低能兒', '白癡', '智能不足', '啟智班', '启智班', '唐氏症', '瘸子', '聋子', '哑巴', '神經病', '神经病', '精神病'];
const SLUR_OK_NAME = ['聽障排球隊', '視障朋友', '身障排球', '自閉一下', '無障礙', '心智障礙協會', '電腦癱瘓中', '低能量模式', '殘影', '殘響', '障礙王', '保障', '神經刀', '精神隊長', '啟智', '聾啞學校', '小明', '白吃白喝', '經典', '不殘的障壁'];

async function serverCheck() {
  const fs = require('node:fs'), os = require('node:os'), { spawn } = require('node:child_process');
  if (!/from '\.\.\/\.\.\/js\/profanity\.js'/.test(require('node:fs').readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8'))) { console.log('（server/rt/server.mjs 還沒接上髒話過濾，略過伺服器測試）'); return; }
  let WS; try { WS = require(require.resolve('ws', { paths: [path.join(root, 'server')] })); } catch { console.log('（沒有 ws 套件，略過伺服器測試）'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'profanity-')), file = path.join(dir, 'lobby.json'), port = 19430 + Math.floor(Math.random() * 400);
  fs.writeFileSync(file, JSON.stringify({ next: 101, rooms: [], chats: [] }));
  const p = spawn(process.execPath, [path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(port), LOBBY_FILE: file, ALLOW_DEV_TOKEN: '1', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', b => out += b); p.stderr.on('data', b => out += b);
  try {
    const t0 = Date.now(); while (!/listening/.test(out) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
    assert.match(out, /listening/, '伺服器沒開起來：' + out);
    const ws = new WS(`ws://127.0.0.1:${port}/lobby?id=profanity01&token=${'t'.repeat(30)}`, ['volleycourt', 'dev.local.token'], { origin: 'http://localhost' });
    const got = []; ws.on('message', b => got.push(JSON.parse(String(b))));
    await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); });
    const wait = async (f, what) => { const t = Date.now(); while (Date.now() - t < 5000) { const m = got.find(f); if (m) return m; await new Promise(r => setTimeout(r, 30)); } throw new Error('等不到 ' + what + '：' + JSON.stringify(got.slice(-3))); };
    ws.send(JSON.stringify({ k: 'hello', name: '測試員', status: '大廳中' }));
    await new Promise(r => setTimeout(r, 200));
    ws.send(JSON.stringify({ k: 'chat', text: '幹你娘 好球' }));
    const c = await wait(m => m.k === 'chat', '大廳留言');
    assert.equal(c.chat.text, '*** 好球', '伺服器轉發的大廳留言要打星號');
    ws.send(JSON.stringify({ k: 'create', name: '靠北⚽房🏐', mode: '2v2' }));
    await wait(m => JSON.stringify(m).includes('**房'), '打星號的房名');
    assert.doesNotMatch(JSON.stringify(got), /⚽|🏐/u, '房名的表情符號要拿掉（12-24）');
    await new Promise(r => setTimeout(r, 1100));   // 留言每秒最多一則
    ws.send(JSON.stringify({ k: 'chat', text: '殘障停車位在哪' }));
    await wait(m => m.k === 'chat' && m.chat.text === '殘障停車位在哪', '聊天照舊（不打星號）');
    assert.ok(!JSON.stringify(got).includes('靠北'), '送出去的東西不能有房名原文');
    await new Promise(r => setTimeout(r, 1500));
    const saved = fs.readFileSync(file, 'utf8');
    assert.ok(!saved.includes('幹你娘') && !saved.includes('靠北'), '存檔裡不能有原文');
    ws.close();
    console.log('台北伺服器：大廳留言、房名打星號（送出去、存檔都沒有原文）');
  } finally { p.kill(); await new Promise(r => p.once('exit', r)); fs.rmSync(dir, { recursive: true, force: true }); }
}

(async () => {
  const P = await import(pathToFileURL(path.join(root, 'js/profanity.js')).href);
  for (const [i, o] of MASK) assert.equal(P.maskText(i), o, `聊天「${i}」應該是「${o}」`);
  for (const t of OK) assert.equal(P.maskText(t), t, `正常字「${t}」不該被改`);
  for (const n of BAD_NAME) assert.equal(P.badName(n), true, `暱稱「${n}」應該擋`);
  for (const n of GOOD_NAME) assert.equal(P.badName(n), false, `暱稱「${n}」不該擋`);
  for (const n of SLUR_NAME) { assert.equal(P.badSlur(n), true, `名字「${n}」應該擋`); assert.equal(P.badName(n), true, `暱稱「${n}」應該擋`); assert.equal(P.badSlur(P.maskName(n)), false, `房名「${n}」台北存的要打星號：${P.maskName(n)}`); assert.match(P.maskName(n), /\*/); }
  for (const n of SLUR_OK_NAME) { assert.equal(P.badSlur(n), false, `名字「${n}」不該擋`); assert.equal(P.maskName(n), n, `房名「${n}」不該變`); }
  for (const t of ['殘障停車位', '他是啞巴', '你神經病喔']) assert.equal(P.maskText(t), t, `聊天「${t}」照舊`);
  assert.equal(P.maskName('殘 障 A 隊'), '* * A 隊'); assert.equal(P.maskName('靠北殘障房'), '****房');
  assert.equal(P.maskText(null), null); assert.equal(P.badName(undefined), false);
  assert.equal(typeof globalThis.VBProfanity?.maskText, 'function', '要掛在 globalThis.VBProfanity 給一般 <script> 用');
  // 長訊息不會卡（防故意貼很長的東西拖慢）
  const t0 = Date.now(); P.maskText('幹'.repeat(100) + 'f.'.repeat(50) + '你'.repeat(50)); P.maskText(('a!$ ' + '你 ').repeat(40));
  assert.ok(Date.now() - t0 < 200, '200 字要在 0.2 秒內');
  console.log(`網頁端：${MASK.length} 句打星號、${OK.length} 句正常字、${BAD_NAME.length + GOOD_NAME.length} 個暱稱 都對`);

  // 台北伺服器：大廳留言、房名存進去之前就打星號（改網頁送出原文也繞不過）
  await serverCheck();

  // Supabase：同一批暱稱，SQL 跟網頁結果要一樣；觸發器擋新名字、不擋舊名字改外觀
  const { makeDb } = require('./supabase-db.cjs');
  const db = await makeDb();
  if (!db) { console.log('（沒有 PGlite，略過 SQL 測試：cd server && npm install）'); return; }
  const names = [...BAD_NAME, ...GOOD_NAME, ...MASK.map(m => m[0]), ...OK].filter(n => n.trim());
  for (const n of names) {
    const r = (await db.query('select public.vb_bad_name($1) as b', [n])).rows[0].b;
    assert.equal(r, P.badName(n), `SQL 跟網頁對「${n}」的判斷不一樣（SQL ${r}）`);
  }
  for (const n of [...SLUR_NAME, ...SLUR_OK_NAME, ...names]) assert.equal((await db.query('select public.vb_slur_name($1) as b', [n])).rows[0].b, P.badSlur(n), `083 跟網頁對「${n}」的判斷不一樣`);
  assert.equal((await db.query(`select public.vb_bad_name('殘障朋友也歡迎') as b`)).rows[0].b, false, '盃賽介紹文不受影響');
  const id = await db.player('乾淨名字');
  const admin = (sql) => db.query(sql);   // 12-24 起玩家自己不能改名（supabase/078），這裡用管理員身分測髒話檢查
  await assert.rejects(admin(`update public.profiles set nickname = '幹你娘' where id = '${id}'`), /bad nickname/, '改成髒話要被擋');
  await admin(`update public.profiles set nickname = '幹部小明' where id = '${id}'`);
  await assert.rejects(db.query(`insert into auth.users(id) values (gen_random_uuid()) returning id`).then(r => db.query(`insert into public.profiles(id, nickname) values ($1, 'ｆｕｃｋ')`, [r.rows[0].id])), /bad nickname/, '新帳號取髒話要被擋');
  // 083：暱稱、隊名、盃賽名稱都擋；以前取的不動、照樣能改別的
  await assert.rejects(admin(`update public.profiles set nickname = '殘1障' where id = '${id}'`), /bad nickname/);
  await assert.rejects(admin(`insert into public.teams(name, owner, code) values ('殘障 隊', '${id}', 'AAAAAA')`), /bad name/);
  await admin(`insert into public.teams(name, owner, code) values ('聽障排球隊', '${id}', 'BBBBBB')`);
  await assert.rejects(admin(`update public.teams set name = '脑 残' where owner = '${id}'`), /bad name/);
  await db.exec(`alter table public.teams disable trigger vb_teams_slur_guard; update public.teams set name = '殘障舊隊' where owner = '${id}'; alter table public.teams enable trigger vb_teams_slur_guard; update public.teams set name = name, owner = owner where owner = '${id}'`);
  const cup = (n, t) => admin(`insert into public.cups(name, title, starts_at, signup_until) values ('${n}', '${t}', now() + interval '1 day', now())`);
  await assert.rejects(cup('殘障盃', '冠軍'), /bad words/); await assert.rejects(cup('週末盃', '智障王'), /bad words/); await cup('週末盃', '冠軍');
  // 舊名字（觸發器之前就取的）照樣能改外觀
  await db.exec(`alter table public.profiles disable trigger vb_profiles_name_guard; alter table public.profiles disable trigger vb_profiles_slur_guard; update public.profiles set nickname = '白痴王' where id = '${id}'; alter table public.profiles enable trigger vb_profiles_name_guard; alter table public.profiles enable trigger vb_profiles_slur_guard;`);
  await db.as(id, `update public.profiles set appearance = null where id = '${id}'`);
  console.log(`SQL：${names.length} 個名字跟網頁判斷一樣；改名擋、新帳號擋、舊名字改外觀不擋`);
})().catch(e => { console.error('✗', e.message); process.exit(1); });

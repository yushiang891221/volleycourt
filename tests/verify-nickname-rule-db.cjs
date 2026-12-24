// 12-24 使用者：「名字都要限制在8個字不能用符號不能髒話這樣」「不行有空格」「取好就不准再改」：網頁（js/profanity.js、js/auth.js、js/settings.js）和資料庫（supabase/078）同一套規則
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { pathToFileURL } = require('node:url'), { makeDb } = require('./supabase-db.cjs');
const root = path.resolve(__dirname, '..');
const GOOD = ['小明', '一二三四五六七八', 'Ace王', '球友123', 'ㄅㄆ', '𠮷𠮷', 'José', 'さくら', 'ラーメン', '민수', 'KobeB', '佐々木', 'Ｚ９'];
const SYMBOL = ['a_b', '小.明', '~小明~', '小-明', '*小明*', '【小明】', '「小明」', '小明！', '小，明', '小・明', '→小明', '█小明', '小\u3164明', '\u3164\u3164', '小\u200b明', '小\u3000明', '小  明', 'Kobe B', '小 明', '★小明', '㊣小明', '小明$', '<b>明', "小'明"];
(async () => {
  const P = await import(pathToFileURL(path.join(root, 'js/profanity.js')).href);
  // auth.js 會讀登入設定，這裡只要 cleanNickname
  const auth = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8')
    .replace("import { SUPABASE_URL, SUPABASE_ANON_KEY } from './auth-config.js';", "const SUPABASE_URL = '', SUPABASE_ANON_KEY = '';")
    .replace("from './profanity.js'", `from '${pathToFileURL(path.join(root, 'js/profanity.js')).href}'`)).toString('base64'));
  const src = fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8').match(/function nicknameError\(n, max=8\) \{.*\}/)[0];
  const settingsError = vm.runInNewContext(`(${src.replace(/\/\*.*?\*\//g, '')})`, { window: { VBProfanity: P } });

  for (const n of GOOD) { assert.equal(auth.cleanNickname(n), n, `「${n}」應該可以用`); assert.equal(settingsError(n), '', `設定裡「${n}」應該可以用`); }
  for (const n of SYMBOL) { assert.throws(() => auth.cleanNickname(n), /文字和數字|表情符號/, `「${n}」要擋`); assert.match(settingsError(n), /文字和數字/, `設定裡「${n}」要擋`); }
  for (const n of ['一二三四五六七八九', 'abcdefghi', '一']) { assert.throws(() => auth.cleanNickname(n), /2～8 字/); assert.match(settingsError(n), /2～8 字/); }
  assert.throws(() => auth.cleanNickname('幹你娘'), /不能用/); assert.match(settingsError('幹你娘'), /不能用/);
  for (const n of ['一二三四五六七八九', '小_明']) assert.equal(settingsError(n, 12), '', '讀舊名字照用：' + n);
  console.log(`PASS 網頁：${GOOD.length} 個能用、${SYMBOL.length} 個符號名字都擋、超過 8 字擋、舊名字讀得進來`);

  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  // 每一個字都比：網頁說能用的，資料庫也要說能用（反過來也一樣）
  const sql = new Set((await db.query("select i from generate_series(1, 1114111) i where i not between 55296 and 57343 and not public.vb_symbol_name(chr(i))")).rows.map(r => r.i));
  let web = 0;
  for (let c = 1; c <= 0x10ffff; c++) { if (c >= 0xd800 && c <= 0xdfff) continue; const ok = !P.badNickChars(String.fromCodePoint(c)); web += ok; assert.equal(sql.has(c), ok, `U+${c.toString(16)} 網頁和資料庫不一樣`); }
  assert.equal(sql.size, web);
  const id = await db.player('老玩家'), mine = (uid, n) => db.as(uid, 'update public.profiles set nickname = $1 where id = $2', [n, uid]);
  // 第一次取名：新帳號的名字是空的
  const fresh = async () => { const u = (await db.query('insert into auth.users default values returning id')).rows[0].id; await db.query('insert into public.profiles(id) values ($1) on conflict do nothing', [u]); return u; };
  const A = await fresh(), rename = n => mine(A, n);
  for (const n of SYMBOL) await assert.rejects(rename(n), /symbol nickname|emoji nickname/, `資料庫要擋「${n}」`);
  await assert.rejects(rename('一二三四五六七八九'), /long nickname/); await assert.rejects(rename('一'), /long nickname/);
  await assert.rejects(rename('幹你娘'), /bad nickname/);
  for (const n of GOOD) await mine(await fresh(), n);
  // 取好就不准再改：玩家自己改不了，也不能清空；同一個名字再存一次不擋；管理員可以改
  await rename('第一次'); await rename('第一次');
  await assert.rejects(rename('第二次'), /locked nickname/); await assert.rejects(rename(null), /locked nickname/);
  await db.query('update public.profiles set nickname = $1 where id = $2', ['管理員改', A]);
  // 舊名字（規則之前取的）：照樣能改外觀、原名再存一次也不擋
  await db.exec(`alter table public.profiles disable trigger user; update public.profiles set nickname = '~老玩家的長名字~' where id = '${id}'; alter table public.profiles enable trigger user;`);
  await db.as(id, 'update public.profiles set appearance = null where id = $1', [id]); await mine(id, '~老玩家的長名字~');
  await assert.rejects(mine(id, '新名字'), /locked nickname/);
  await db.exec(fs.readFileSync(path.join(root, 'supabase/078_nickname_rule.sql'), 'utf8'));   // 重貼一次不會出錯
  console.log(`PASS 資料庫：全部 ${web} 個可用字跟網頁一樣；符號、超過 8 字、髒話都擋；取好不能再改；舊名字不受影響；可重複執行`);
})().catch(e => { console.error('FAIL', e); process.exit(1); });

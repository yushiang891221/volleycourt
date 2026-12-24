// 12-16 暱稱不能用表情符號（supabase/053）：新取、改名時擋；一般中英文、注音照常（12-24 起底線等符號也擋，見 verify-nickname-rule-db）
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明');
  const rename = (n) => db.query('update public.profiles set nickname = $1 where id = $2', [n, a]);
  for (const n of ['😱😱😱', '小明⚽', '❤️阿美', '🇹🇼台灣', '阿強★', '#️⃣號']) await assert.rejects(rename(n), /emoji nickname/, '要擋：' + n);
  for (const n of ['小華', 'Amy99', 'ㄅㄆ', '球友123']) await rename(n);
  const q = await db.query("select public.vb_emoji_name('😱') as x"), bad = (q.rows || q)[0].x; assert.equal(bad, true);
  // 網頁的 hasEmoji（隊名、房名、盃賽名也用）跟資料庫同一份範圍：每個字比一次
  const P = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../js/profanity.js')).href);
  const row = await db.query("select string_agg(chr(i), '' order by i) s from generate_series(33, 1114111) i where i not between 55296 and 57343 and public.vb_emoji_name(chr(i))"), sql = (row.rows || row)[0].s;
  let web = ''; for (let i = 33; i <= 0x10ffff; i++) if ((i < 0xd800 || i > 0xdfff) && P.hasEmoji(String.fromCodePoint(i))) web += String.fromCodePoint(i);
  assert.equal(web, sql); assert.equal(P.stripEmoji('😱 小明⚽'), '小明'); assert.equal(P.stripEmoji('😱⚽'), '');
  console.log('PASS 暱稱表情符號：😱⚽❤️🇹🇼★#️⃣ 都擋、中英文注音數字照常');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

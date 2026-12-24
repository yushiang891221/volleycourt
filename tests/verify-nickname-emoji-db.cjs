// 12-16 暱稱不能用表情符號（supabase/053）：新取、改名時擋；一般中英文、注音照常（12-24 起底線等符號也擋，見 verify-nickname-rule-db）
const assert = require('node:assert/strict'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  const a = await db.player('小明');
  const rename = (n) => db.query('update public.profiles set nickname = $1 where id = $2', [n, a]);
  for (const n of ['😱😱😱', '小明⚽', '❤️阿美', '🇹🇼台灣', '阿強★', '#️⃣號']) await assert.rejects(rename(n), /emoji nickname/, '要擋：' + n);
  for (const n of ['小華', 'Amy99', 'ㄅㄆ', '球友123']) await rename(n);
  const q = await db.query("select public.vb_emoji_name('😱') as x"), bad = (q.rows || q)[0].x; assert.equal(bad, true);
  console.log('PASS 暱稱表情符號：😱⚽❤️🇹🇼★#️⃣ 都擋、中英文注音數字照常');
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

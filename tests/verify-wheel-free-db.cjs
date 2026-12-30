// 12-30 八個新炫技（supabase/098）：一開始就有的都存得進輪盤、沒解鎖的照樣擋；名單要跟 js/progress.js EMOTES 一致（以後加新的免費炫技忘了寫資料庫會在這裡擋下來）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { makeDb } = require('./supabase-db.cjs');
(async () => {
  const src = fs.readFileSync(path.join(__dirname, '../js/progress.js'), 'utf8'), blk = /export const EMOTES = \{([\s\S]*?)\n\};/.exec(src)[1];
  const all = [...blk.matchAll(/^ {2}(\w+): \{(.*?)\},?/gm)].map((m) => [m[1], /mail|lv|ach/.test(m[2])]), free = all.filter((q) => !q[1]).map((q) => q[0]), lock = all.filter((q) => q[1]).map((q) => q[0]);
  for (const k of ['nono', 'shh', 'dust', 'point', 'sorry', 'towel', 'lie', 'chest']) assert.ok(free.includes(k), k);
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）'); return; }
  await db.exec(fs.readFileSync(path.join(__dirname, '../supabase/098_wheel_new_eight.sql'), 'utf8'));   // 可以重貼
  const u = await db.player('新玩家'), set = (w) => db.as(u, 'select public.set_wheel($1::text[])', [w]);
  for (let i = 0; i < free.length; i += 8) { await set(free.slice(i, i + 8)); assert.deepEqual((await db.query('select wheel from public.player_progress where user_id = $1', [u])).rows[0].wheel, free.slice(i, i + 8)); }
  for (const k of lock) await assert.rejects(set([k]), /locked emote/, k);
  await assert.rejects(set(['nono', 'nono']), /bad wheel/); await assert.rejects(set(['nosuch']), /locked emote/);
  console.log('PASS 免費炫技', free.length, '個都存得進輪盤，沒解鎖的', lock.length, '個照樣擋');
})().catch((e) => { console.error(e); process.exit(1); });

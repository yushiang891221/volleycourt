// 管理平台「七天任務」存檔後的檢查：用測試資料庫（PGlite）依序執行 supabase/*.sql（含剛產生的那個），
// 確定 SQL 跑得動、玩家看到的七天內容跟平台填的一樣、截止日對、領取不會出現資料庫錯誤。
// 用法：node admin/week-check.cjs <預期內容.json>   （{ plan, end }）  結果印一行 JSON
const fs = require('node:fs');
const { makeDb } = require('../tests/supabase-db.cjs');
const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const out = (o) => { console.log(JSON.stringify(o)); process.exit(o.ok ? 0 : 1); };
(async () => {
  const want = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const db = await makeDb();
  if (!db) return out({ ok: true, skipped: '沒有測試資料庫（server/node_modules 沒裝），略過檢查' });
  const end = (await db.query('select public.week_end()::text as d')).rows[0].d;
  if (end !== want.end) return out({ ok: false, error: `截止日是 ${end}，不是 ${want.end}` });
  const me = await db.player('檢查員', { coins: 0 });
  const w = (await db.as(me, 'select public.login_week() as r'))[0].r;
  if (!w || w.days?.length !== 7) return out({ ok: false, error: '玩家看到的不是 7 天' });
  for (let i = 0; i < 7; i++) {
    const d = w.days[i], p = want.plan[i];
    if (JSON.stringify(canon(d.gift)) !== JSON.stringify(canon(p.gift))) return out({ ok: false, error: `第 ${i + 1} 天禮物對不上：${JSON.stringify(d.gift)}` });
    const got = d.tasks.map((t) => [t.k, t.need]);
    if (JSON.stringify(got) !== JSON.stringify(p.tasks)) return out({ ok: false, error: `第 ${i + 1} 天任務對不上：${JSON.stringify(got)}` });
  }
  // 領第 1 天：任務還沒做完應該是「not yet」（或活動已結束「event over」），其他錯誤＝SQL 有問題
  try { await db.as(me, 'select public.claim_week_day(1)'); } catch (e) { if (!/not yet|event over/.test(e.message)) return out({ ok: false, error: '領取時資料庫出錯：' + e.message }); }
  out({ ok: true });
})().catch((e) => out({ ok: false, error: String(e.message || e) }));

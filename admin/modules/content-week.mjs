// 內容庫 → 七天任務：改每天的任務、禮物、活動截止日
//   任務和禮物在資料庫（public.week_plan()）、截止日在資料庫（public.week_end()）＋網頁（js/ball-look.js 的 WEEK_END）。
//   平台不能直接改正式資料庫（沒有那把鑰匙也不該有），所以：產生一個新的 supabase/0NN_week_plan.sql → 測試資料庫先跑過 →
//   你貼到 Supabase → SQL Editor 執行。平台用公開金鑰讀線上的 week_plan()／week_end()，看得出你執行了沒有。
//   任務進度是即時算的（week_metrics），活動中途改任務：已領的天數不受影響，還沒領的照新任務算。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { REPO, ADMIN, DATA, readText, readJson, writeJson, backup, touch, patchFile, log, run, fetchJson, SUPABASE_URL, SUPABASE_REF } from '../lib.mjs';
import { othersGet } from './content-misc.mjs';

const SQL_DIR = path.join(REPO, 'supabase'), STATE = path.join(DATA, '七天任務.json');
export const TASK_TYPES = ['login', 'play', 'win', 'kill', 'block', 'ace', 'assist', 'perfect', 'mvp', 'fun', 'pvp'];   // 12-09 fun 娛樂模式、pvp 跟真人對戰（supabase/041）
const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const sqlFiles = () => fs.readdirSync(SQL_DIR).filter((f) => /^\d+_.*\.sql$/.test(f)).sort();

// 本機 SQL 裡最後一次定義的任務表、截止日
function fromSql() {
  let plan = null, planFile = null, end = null, endFile = null;
  for (const f of sqlFiles()) {
    const t = readText(path.join(SQL_DIR, f));
    const m = t.match(/function public\.week_plan\(\)[\s\S]*?select '(\[[\s\S]*?\])'::jsonb/);
    if (m) { try { plan = JSON.parse(m[1].replace(/''/g, "'")); planFile = f; } catch { /* 讀不懂 */ } }
    const e = t.match(/function public\.week_end\(\)[\s\S]*?date '(\d{4}-\d{2}-\d{2})'/); if (e) { end = e[1]; endFile = f; }
  }
  return { plan, planFile, end, endFile };
}
const webEnd = () => (readText(path.join(REPO, 'js/ball-look.js')).match(/export const WEEK_END = '([^']+)'/) || [])[1] || null;

// 線上（玩家現在看到的）：week_plan()、week_end() 沒鎖權限，用網頁本來就公開的金鑰讀得到
async function live() {
  const key = (readText(path.join(REPO, 'js/auth-config.js')).match(/SUPABASE_ANON_KEY = '([^']+)'/) || [])[1];
  if (!key) return { error: '找不到網頁的公開金鑰（js/auth-config.js）' };
  const call = (fn) => fetchJson(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: '{}' });
  const [p, e] = await Promise.all([call('week_plan'), call('week_end')]);
  if (!p.ok) return { error: '讀不到線上任務表：' + p.error };
  return { plan: p.json, end: e.ok ? e.json : null };
}

export async function weekGet() {
  const s = fromSql(), L = await live(), st = readJson(STATE, null), { sprays, balls } = othersGet();
  const applied = (x) => !L.error && same(L.plan, x.plan) && L.end === x.end;
  let pending = null;
  if (st?.file && fs.existsSync(path.join(SQL_DIR, st.file)) && !applied(st)) pending = { file: st.file, at: st.at, sql: readText(path.join(SQL_DIR, st.file)) };
  return {
    plan: s.plan, planFile: s.planFile, end: s.end, endFile: s.endFile, webEnd: webEnd(),
    live: L, liveSame: !L.error && same(L.plan, s.plan) && L.end === s.end,
    pending, sqlEditor: `https://supabase.com/dashboard/project/${SUPABASE_REF}/sql/new`,
    sprays, balls: balls.filter((b) => b.key !== 'classic'), types: TASK_TYPES,
  };
}

function clean(plan) {
  if (!Array.isArray(plan) || plan.length !== 7) throw new Error('要剛好 7 天');
  const { sprays, balls } = othersGet(), SP = new Set(sprays.map((s) => s.key)), BA = new Set(balls.map((b) => b.key));
  return plan.map((d, i) => {
    const day = `第 ${i + 1} 天`, g = d?.gift || {}, gift = {};
    const coins = Number(g.coins || 0);
    if (!Number.isInteger(coins) || coins < 0 || coins > 100000) throw new Error(`${day}：金幣要是 0～100000 的整數`);
    if (coins) gift.coins = coins;
    if (g.spray) { if (!SP.has(g.spray)) throw new Error(`${day}：沒有「${g.spray}」這個噴漆`); gift.spray = g.spray; }
    if (g.ball) { if (!BA.has(g.ball) || g.ball === 'classic') throw new Error(`${day}：沒有「${g.ball}」這顆球`); gift.ball = g.ball; }
    if (!Object.keys(gift).length) throw new Error(`${day}：至少要送一樣東西`);
    const tasks = d?.tasks;
    if (!Array.isArray(tasks) || tasks.length < 1 || tasks.length > 8) throw new Error(`${day}：任務要 1～8 個`);
    const seen = new Set();
    const out = tasks.map((t) => {
      const [type, n] = [t?.[0], Number(t?.[1])];
      if (!TASK_TYPES.includes(type)) throw new Error(`${day}：不認得任務「${type}」`);
      if (seen.has(type)) throw new Error(`${day}：同一種任務出現兩次`); seen.add(type);
      if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error(`${day}：任務次數要是 1～999 的整數`);
      return [type, type === 'login' ? 1 : n];   // 進入大廳只看有沒有進過（week_metrics 的 login 最多 1）
    });
    return { gift, tasks: out };
  });
}

function makeSql(num, plan, end, endChanged, oldEnd) {
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const rows = plan.map((x) => '  ' + JSON.stringify(x).replace(/'/g, "''")).join(',\n');
  return `-- ${num}（${today}，管理平台產生）：七天任務的任務和禮物${endChanged ? `；活動截止日 ${oldEnd || '?'} → ${end}（台北時間，當天還能領）` : ''}
--   在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。要先執行過 036、038、040。
--   任務進度是即時算的：活動中途改任務，已經領過的天數不受影響，還沒領的天數照新任務重新算。
begin;

create or replace function public.week_plan() returns jsonb
language sql immutable set search_path = '' as $$ select '[
${rows}
]'::jsonb $$;
${endChanged ? `
create or replace function public.week_end() returns date
language sql immutable set search_path = '' as $$ select date '${end}' $$;
` : ''}
commit;
`;
}

export async function weekSave({ plan, end }) {
  plan = clean(plan);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end || '') || Number.isNaN(Date.parse(end))) throw new Error('截止日格式不對');
  const s = fromSql(), web = webEnd(), st = readJson(STATE, null), L = await live();
  if (same(plan, s.plan) && end === s.end && end === web) throw new Error('跟現在的一樣，沒有要改的');
  // 上一次產生的 SQL 還沒在線上執行 → 直接改那個檔（不要一直多出新檔）；執行過了 → 開新號碼
  const reuse = st?.file && fs.existsSync(path.join(SQL_DIR, st.file)) && !(!L.error && same(L.plan, st.plan) && L.end === st.end);
  const prevEnd = reuse ? fromSqlExcept(st.file).end : s.end;
  let file = reuse ? st.file : null;
  if (!file) { const n = Math.max(0, ...sqlFiles().map((f) => parseInt(f, 10))) + 1; file = `${String(n).padStart(3, '0')}_week_plan.sql`; }
  const rel = 'supabase/' + file, full = path.join(REPO, rel), old = fs.existsSync(full) ? readText(full) : null;
  if (old != null) backup(rel); else touch(rel);
  fs.writeFileSync(full, makeSql(file.slice(0, 3), plan, end, end !== prevEnd, prevEnd));
  // 測試資料庫先跑過，失敗就把檔案放回原樣
  const tmp = path.join(os.tmpdir(), `week-check-${process.pid}.json`); fs.writeFileSync(tmp, JSON.stringify({ plan, end }));
  const r = await run(process.execPath, [path.join(ADMIN, 'week-check.cjs'), tmp], { timeout: 90000 });
  fs.rmSync(tmp, { force: true });
  let res = null; try { res = JSON.parse(r.out.trim().split('\n').pop()); } catch { /* 沒印出結果 */ }
  if (!res?.ok) {
    if (old != null) fs.writeFileSync(full, old); else fs.rmSync(full, { force: true });
    throw new Error('測試資料庫跑不過，沒有存：' + (res?.error || r.err.slice(0, 300) || '不明原因'));
  }
  if (end !== web) patchFile('js/ball-look.js', /export const WEEK_END = '[^']+'/, `export const WEEK_END = '${end}'`);
  writeJson(STATE, { file, plan, end, at: Date.now() });
  log('content', `七天任務改好（${file}${end !== web ? `、截止日 ${end}` : ''}），等貼到 Supabase 執行`);
  return { ...(await weekGet()), checked: res.skipped || '測試資料庫跑過了' };
}
// 不算某個檔（要重寫的那個）時的截止日
function fromSqlExcept(skip) {
  let end = null;
  for (const f of sqlFiles()) { if (f === skip) continue; const e = readText(path.join(SQL_DIR, f)).match(/function public\.week_end\(\)[\s\S]*?date '(\d{4}-\d{2}-\d{2})'/); if (e) end = e[1]; }
  return { end };
}

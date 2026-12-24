// 從 js/profanity.js 的 SLUR（只管名字的字）產生 supabase/083_name_slur.sql。用法：node tools/gen-slur-sql.mjs（字改了就重跑，整份重貼）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { slurSqlParts } = await import(pathToFileURL(path.join(root, 'js/profanity.js')).href);
const p = slurSqlParts(), q = s => "'" + s.replace(/'/g, "''") + "'";
const guard = (table, cols, err) => `
create or replace function public.vb_${table}_slur_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if ${cols.map(c => `((tg_op = 'INSERT' or new.${c} is distinct from old.${c}) and public.vb_slur_name(new.${c}))`).join('\n     or ')} then
    raise exception '${err}' using errcode = 'P0001';
  end if;
  return new;
end $fn$;
drop trigger if exists vb_${table}_slur_guard on public.${table};
create trigger vb_${table}_slur_guard before insert or update of ${cols.join(', ')} on public.${table}
  for each row execute function public.vb_${table}_slur_guard();
`;
const out = `-- 083（2026-12-24 使用者選「要擋」）：暱稱、隊名、盃賽名稱和冠軍稱號，不能有拿身心障礙罵人的詞。
-- 在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行）。這份是 tools/gen-slur-sql.mjs 產生的，別手改。
-- 中間夾空格、符號、英文數字也擋得到；盃賽介紹文、聊天不受影響。房名在台北伺服器擋。
-- 已經取好的名字不會被改，也不影響其他功能；只有「取新名字、換名字」時檢查。
begin;
create or replace function public.vb_slur_name(t text) returns boolean
language sql immutable parallel safe set search_path = '' as $fn$
  select t is not null and regexp_replace(
    regexp_replace(translate(lower(normalize(t, NFKC)), ${q(p.from)}, ${q(p.to)}), '\\s', '', 'g'),
    ${q(p.allow)}, ${q(p.place)}, 'g'
  ) ~ ${q(p.bad)}
$fn$;
${guard('profiles', ['nickname'], 'bad nickname')}${guard('teams', ['name'], 'bad name')}${guard('cups', ['name', 'title'], 'bad words')}commit;

-- 執行完下面會列出：以前取的名字裡，各有幾個（只數數量，不改任何人的名字）
select (select count(*) from public.profiles where public.vb_slur_name(nickname)) as "暱稱有這類詞",
       (select count(*) from public.teams where public.vb_slur_name(name)) as "隊名有這類詞",
       (select count(*) from public.cups where public.vb_slur_name(name) or public.vb_slur_name(title)) as "盃賽有這類詞",
       (select count(*) from public.profiles where public.vb_emoji_name(nickname)) as "暱稱有表情符號",
       (select count(*) from public.teams where public.vb_emoji_name(name)) as "隊名有表情符號",
       (select count(*) from public.cups where public.vb_emoji_name(name) or public.vb_emoji_name(title)) as "盃賽有表情符號";
`;
fs.writeFileSync(path.join(root, 'supabase/083_name_slur.sql'), out);
console.log('寫好 supabase/083_name_slur.sql（' + Buffer.byteLength(out) + ' bytes）');

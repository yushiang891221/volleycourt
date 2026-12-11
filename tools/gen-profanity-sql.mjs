// 從 js/profanity.js（網頁和台北伺服器共用的髒話字庫）產生 Supabase 的暱稱檢查 SQL。
// 用法：node tools/gen-profanity-sql.mjs   → 寫到 supabase/046_bad_nickname.sql
// 字庫改了就重跑一次，再把新的 SQL 貼到 Supabase SQL Editor（整份重貼就好，函式會被換掉）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { sqlParts } = await import(pathToFileURL(path.join(root, 'js/profanity.js')).href);
const p = sqlParts(), q = s => "'" + s.replace(/'/g, "''") + "'";
const out = `-- 暱稱不能取髒話（2026-12-11 使用者）：新取、改名時含髒話就擋（錯誤訊息 bad nickname，網頁顯示「這個名字不能用」）。
-- 這份是 tools/gen-profanity-sql.mjs 從 js/profanity.js 產生的，別手改；字庫改了重跑再整份重貼。
-- 規則跟網頁一樣：全形半形（NFKC）、大小寫、簡體異體、空白全部拿掉、正常詞（幹部、幹嘛…）先換掉，再比對髒話。
-- 已經取好的名字不會被改，也不會擋住他改外觀；只有「換成新名字」時檢查。
begin;
create or replace function public.vb_bad_name(t text) returns boolean
language sql immutable parallel safe set search_path = '' as $fn$
  select t is not null and regexp_replace(
    regexp_replace(translate(lower(normalize(t, NFKC)), ${q(p.from)}, ${q(p.to)}), '\\s', '', 'g'),
    ${q(p.allow)}, ${q(p.place)}, 'g'
  ) ~ ${q(p.bad)}
$fn$;

create or replace function public.vb_profiles_name_guard() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if new.nickname is not null and (tg_op = 'INSERT' or new.nickname is distinct from old.nickname)
     and public.vb_bad_name(new.nickname) then
    raise exception 'bad nickname' using errcode = 'P0001';
  end if;
  return new;
end $fn$;

drop trigger if exists vb_profiles_name_guard on public.profiles;
create trigger vb_profiles_name_guard before insert or update of nickname on public.profiles
  for each row execute function public.vb_profiles_name_guard();
commit;

-- 想看現在有哪些人的名字會被擋（不會改他們的名字，只是列出來）：
-- select id, nickname from public.profiles where public.vb_bad_name(nickname);
`;
fs.writeFileSync(path.join(root, 'supabase/046_bad_nickname.sql'), out);
console.log('寫好 supabase/046_bad_nickname.sql（' + Buffer.byteLength(out) + ' bytes）');

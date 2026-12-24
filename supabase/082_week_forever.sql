-- 082（2026-12-24）：七天任務改成新手固定有，沒有截止日（使用者選「新手固定有」）
--   每個人從自己第一次進大廳那天開始算，第 N 天的任務第 N 天打開，之後都能補做、補領。
--   已經領過的那幾天不能重領；任務和禮物都不變。只改截止日，不動任何人的進度。
--   要先執行過 040。在 Supabase → SQL Editor 貼上整段執行一次即可（可重複執行），早貼晚貼都可以，2027/1/1 之前要貼。
begin;
create or replace function public.week_end() returns date
language sql immutable set search_path = '' as $$ select date '9999-12-31' $$;
commit;

-- 執行完應該看到：沒有截止日 = true
select public.week_end() > date '9000-01-01' as "沒有截止日";
